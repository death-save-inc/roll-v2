import * as THREE from "three";
import { Pass, FullScreenQuad } from "three/addons/postprocessing/Pass.js";
import { ditherFragmentShader, screenVertexShader } from "./dither-shader.js";
import { YELLOW_ACCENT } from "../lib/rendering-palette.js";

export class DitherPass extends Pass {
    constructor(scenePass, bloomPass) {
        super();
        this.needsSwap = false;
        this.scenePass = scenePass;
        this.bloomPass = bloomPass;
        this.uniforms = {
            sceneColor: { value: null },
            coverage: { value: scenePass.capture.textures[2] },
            bloomColor: { value: bloomPass.texture },
            resolution: { value: new THREE.Vector2() },
            pixelSize: { value: 1 },
            colorSteps: { value: 0 },
            ditherAmount: { value: 0 },
            printGrade: { value: 0 },
            bloomStrength: { value: 0 },
            toneMappingExposure: { value: 1 },
            outlineWidth: { value: 1 },
            accentColor: { value: new THREE.Color(YELLOW_ACCENT).convertLinearToSRGB() },
            protectObjects: { value: false },
            hasSelection: { value: false },
            protectOutlines: { value: true },
        };
        this.quad = new FullScreenQuad(new THREE.ShaderMaterial({
            uniforms: this.uniforms,
            vertexShader: screenVertexShader,
            fragmentShader: ditherFragmentShader,
            toneMapped: false,
            depthTest: false,
            depthWrite: false,
            blending: THREE.NoBlending,
        }));
    }

    setSize(width, height) {
        this.uniforms.resolution.value.set(Math.floor(width), Math.floor(height));
    }

    configure(preferences, pixelRatio, hasSelection, protectObjects) {
        this.uniforms.pixelSize.value = preferences.pixelSize > 1
            ? Math.max(1, preferences.pixelSize * pixelRatio)
            : 1;
        this.uniforms.colorSteps.value = preferences.colorSteps;
        this.uniforms.ditherAmount.value = preferences.ditherAmount / 100;
        this.uniforms.printGrade.value = preferences.printGrade / 100;
        this.uniforms.bloomStrength.value = this.bloomPass.enabled ? preferences.bloomStrength : 0;
        this.uniforms.toneMappingExposure.value = preferences.exposure;
        this.uniforms.outlineWidth.value = Math.max(1, Math.round(2 * pixelRatio));
        this.uniforms.protectObjects.value = protectObjects;
        this.uniforms.hasSelection.value = hasSelection;
        this.uniforms.protectOutlines.value = preferences.protectOutlines;
    }

    render(renderer, writeBuffer, readBuffer) {
        this.uniforms.sceneColor.value = this.scenePass.useCapture ? this.scenePass.capture.texture : readBuffer.texture;
        renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
        this.quad.render(renderer);
    }

    dispose() {
        this.quad.material.dispose();
        this.quad.dispose();
    }
}
