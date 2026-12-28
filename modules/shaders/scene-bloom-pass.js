import * as THREE from "three";
import { Pass, FullScreenQuad } from "three/addons/postprocessing/Pass.js";
import { screenVertexShader } from "./dither-shader.js";

const extractShader = /* glsl */ `
    uniform sampler2D hdrColor;
    uniform vec2 texel;
    uniform float threshold;
    varying vec2 vUv;

    vec3 brightAt(vec2 uv) {
        vec3 color = texture2D(hdrColor, uv).rgb;
        float brightness = dot(color, vec3(0.2126, 0.7152, 0.0722));
        return color * smoothstep(threshold, threshold + 0.35, brightness);
    }

    void main() {
        vec2 delta = texel * 0.5;
        vec3 color = brightAt(vUv + delta) + brightAt(vUv - delta)
            + brightAt(vUv + vec2(delta.x, -delta.y)) + brightAt(vUv + vec2(-delta.x, delta.y));
        gl_FragColor = vec4(color * 0.25, 1.0);
    }
`;

const blurShader = /* glsl */ `
    uniform sampler2D inputColor;
    uniform vec2 direction;
    varying vec2 vUv;

    void main() {
        vec3 color = texture2D(inputColor, vUv).rgb * 0.227027;
        color += 0.316216 * (texture2D(inputColor, vUv + direction * 1.384615).rgb
                            + texture2D(inputColor, vUv - direction * 1.384615).rgb);
        color += 0.070270 * (texture2D(inputColor, vUv + direction * 3.230769).rgb
                            + texture2D(inputColor, vUv - direction * 3.230769).rgb);
        gl_FragColor = vec4(color, 1.0);
    }
`;

function material(fragmentShader, uniforms) {
    return new THREE.ShaderMaterial({
        uniforms,
        vertexShader: screenVertexShader,
        fragmentShader,
        toneMapped: false,
        depthTest: false,
        depthWrite: false,
        blending: THREE.NoBlending,
    });
}

export class SceneBloomPass extends Pass {
    constructor(scenePass) {
        super();
        this.needsSwap = false;
        this.targets = ["Bloom extracted and blurred", "Bloom horizontal blur"].map(name => {
            const target = new THREE.WebGLRenderTarget(1, 1, {
                type: THREE.HalfFloatType,
                depthBuffer: false,
            });
            target.texture.name = name;
            return target;
        });
        this.texture = this.targets[0].texture;
        this.extract = material(extractShader, {
            hdrColor: { value: scenePass.capture.textures[1] },
            texel: { value: new THREE.Vector2() },
            threshold: { value: 0 },
        });
        this.blur = material(blurShader, {
            inputColor: { value: null },
            direction: { value: new THREE.Vector2() },
        });
        this.quad = new FullScreenQuad(this.extract);
    }

    setSize(width, height) {
        for (const target of this.targets) {
            target.setSize(Math.max(1, Math.ceil(width / 2)), Math.max(1, Math.ceil(height / 2)));
        }
        this.extract.uniforms.texel.value.set(1 / width, 1 / height);
    }

    configure(preferences, pixelRatio) {
        this.enabled = preferences.bloom && preferences.bloomStrength > 0;
        this.extract.uniforms.threshold.value = preferences.bloomThreshold;
        this.radius = preferences.bloomRadius * pixelRatio;
    }

    render(renderer) {
        const [result, scratch] = this.targets;
        this.quad.material = this.extract;
        renderer.setRenderTarget(result);
        this.quad.render(renderer);
        if (this.radius === 0) return;

        this.quad.material = this.blur;
        this.blur.uniforms.inputColor.value = result.texture;
        this.blur.uniforms.direction.value.set(this.radius / result.width, 0);
        renderer.setRenderTarget(scratch);
        this.quad.render(renderer);

        this.blur.uniforms.inputColor.value = scratch.texture;
        this.blur.uniforms.direction.value.set(0, this.radius / result.height);
        renderer.setRenderTarget(result);
        this.quad.render(renderer);
    }

    dispose() {
        for (const target of this.targets) target.dispose();
        this.extract.dispose();
        this.blur.dispose();
        this.quad.dispose();
    }
}
