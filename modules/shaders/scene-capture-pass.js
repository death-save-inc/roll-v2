import * as THREE from "three";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";

const protectionChannels = { card: "x", dice: "y", label: "z" };
const emptyMask = new Float32Array(4);

export class SceneCapturePass extends RenderPass {
    constructor(scene, camera) {
        super(scene, camera);
        this.capture = new THREE.WebGLRenderTarget(1, 1, {
            count: 3,
            type: THREE.HalfFloatType,
            minFilter: THREE.NearestFilter,
            magFilter: THREE.NearestFilter,
        });
        this.capture.textures[0].name = "Scene HDR";
        this.capture.textures[1].name = "Bloom-eligible HDR";
        this.capture.textures[2].name = "Role, selection and card surface coverage";
        this.capture.textures[2].type = THREE.UnsignedByteType;
        this.protection = new THREE.Uniform(new THREE.Vector3());
        this.bloom = new THREE.Uniform(false);
        this.variants = new WeakMap();
        this.originals = [];
        this.usedMaterials = new Set();
        this.selection = new Set();
        this.savedClearColor = new THREE.Color();
    }

    configure(preferences, selectedObjects, bloom, useCapture) {
        this.useCapture = useCapture;
        this.bloom.value = bloom;
        this.protection.value.set(+preferences.protectCards, +preferences.protectDice, +preferences.protectLabels);
        this.selection.clear();
        for (const object of selectedObjects) this.selection.add(object);
    }

    setSize(width, height) {
        this.capture.setSize(Math.floor(width), Math.floor(height));
    }

    materialFor(source, role, excluded, selected) {
        let variants = this.variants.get(source);
        if (!variants) {
            variants = new Map();
            this.variants.set(source, variants);
            source.addEventListener("dispose", () => {
                for (const material of variants.values()) material.dispose();
                variants.clear();
            });
        }
        const channel = protectionChannels[source.userData.renderRole ?? role];
        const cardCoverage = source.userData.cardCoverage ?? 0;
        const key = `${channel ?? "none"}:${+excluded}:${+selected}:${cardCoverage}`;
        let material = variants.get(key);
        if (!material) {
            material = source.clone();
            material.captureSourceVersion = source.version;
            material.onBeforeRender = (...args) => source.onBeforeRender.call(material, ...args);
            material.customProgramCacheKey = () => `${source.customProgramCacheKey()}:scene-capture:${key}`;
            material.onBeforeCompile = (shader, renderer) => {
                source.onBeforeCompile.call(material, shader, renderer);
                shader.uniforms.roleProtection = this.protection;
                shader.uniforms.captureBloom = this.bloom;
                const protection = channel ? `roleProtection.${channel}` : "0.0";
                const ink = shader.uniforms.cardLettering ? " * cardLetteringAlpha" : "";
                // The original shader still owns texture alpha, cutouts, depth
                // and shading. Each attachment uses the original blend state.
                shader.fragmentShader = /* glsl */ `
                    layout(location = 1) out vec4 eligibleColor;
                    layout(location = 2) out vec4 objectCoverage;
                    uniform vec3 roleProtection;
                    uniform bool captureBloom;
                ` + shader.fragmentShader.replace(/void\s+main\s*\(/, "void shadeScene(") + /* glsl */ `
                    void main() {
                        shadeScene();
                        eligibleColor = vec4(
                            ${excluded ? "vec3(0.0)" : "captureBloom ? gl_FragColor.rgb : vec3(0.0)"},
                            gl_FragColor.a
                        );
                        vec3 coverage = vec3(
                            ${protection}${ink}, ${selected ? "1.0" : "0.0"}, ${cardCoverage.toFixed(1)}
                        );
                        #ifdef PREMULTIPLIED_ALPHA
                            coverage *= gl_FragColor.a;
                        #endif
                        objectCoverage = vec4(coverage, gl_FragColor.a);
                    }
                `;
            };
            variants.set(key, material);
        }
        if (!this.usedMaterials.has(material)) {
            this.usedMaterials.add(material);
            if (!source.isShaderMaterial || material.captureSourceVersion !== source.version) {
                material.copy(source);
            }
            if (source.isShaderMaterial) material.uniforms = source.uniforms;
            if (material.captureSourceVersion !== source.version) {
                material.captureSourceVersion = source.version;
                material.needsUpdate = true;
            }
        }
        return material;
    }

    prepareObjects(object, role, excluded, selected) {
        if (!object.visible) return;
        role = object.userData.renderRole ?? role;
        excluded ||= object.userData.excludeFromBloom === true;
        selected ||= this.selection.has(object);
        const source = object.material;
        if (source) {
            this.originals.push(object, source);
            object.material = Array.isArray(source)
                ? source.map(material => this.materialFor(material, role, excluded, selected))
                : this.materialFor(source, role, excluded, selected);
        }
        for (const child of object.children) this.prepareObjects(child, role, excluded, selected);
    }

    render(renderer, writeBuffer, readBuffer) {
        if (!this.useCapture) {
            super.render(renderer, writeBuffer, readBuffer);
            return;
        }

        const { scene, camera } = this;
        const background = scene.background;
        const previousTarget = renderer.getRenderTarget();
        const autoClear = renderer.autoClear;
        const alpha = renderer.getClearAlpha();
        renderer.getClearColor(this.savedClearColor);
        try {
            this.prepareObjects(scene, null, false, false);
            renderer.autoClear = false;
            renderer.setRenderTarget(this.capture);
            const clearColor = background?.isColor ? background : this.savedClearColor;
            renderer.setClearColor(clearColor, background?.isColor ? 1 : alpha);
            if (background?.isColor) scene.background = null;
            renderer.clear();
            if (clearColor.r !== 0 || clearColor.g !== 0 || clearColor.b !== 0) {
                const gl = renderer.getContext();
                gl.clearBufferfv(gl.COLOR, 1, emptyMask);
                gl.clearBufferfv(gl.COLOR, 2, emptyMask);
            }
            renderer.render(scene, camera);
        } finally {
            for (let index = 0; index < this.originals.length; index += 2) {
                this.originals[index].material = this.originals[index + 1];
            }
            this.originals.length = 0;
            this.usedMaterials.clear();
            scene.background = background;
            renderer.setRenderTarget(previousTarget);
            renderer.setClearColor(this.savedClearColor, alpha);
            renderer.autoClear = autoClear;
        }
    }

    dispose() {
        this.capture.dispose();
    }
}
