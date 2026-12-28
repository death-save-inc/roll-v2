import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { OutlinePass } from "three/addons/postprocessing/OutlinePass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { Pass, FullScreenQuad } from "three/addons/postprocessing/Pass.js";
import { DitherPassGen } from "../shaders/dither-pass.js";

const DitherPass = DitherPassGen({ THREE, Pass, FullScreenQuad });

export class SceneRenderer {
    #ambient;
    #moon;
    #background;
    #outline;
    #dither;
    #bloom;

    constructor(scene) {
        this.scene = scene;
        this.renderer = new THREE.WebGLRenderer({ antialias: true });
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        this.renderer.outputColorSpace = THREE.SRGBColorSpace;
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1;
        this.debug = false;
    }

    init(camera) {
        this.camera = camera;
        this.#ambient = new THREE.HemisphereLight(0x8899aa, 0x332211, 15);
        this.#moon = new THREE.DirectionalLight(0xaabbff, 2);
        this.#moon.position.set(8, 20, 10);
        this.#moon.target.position.set(0, 4, 2);
        this.#background = new THREE.DirectionalLight(0xaabbff, 0.5);
        this.#background.position.set(-8, 20, -10);
        this.#background.target.position.set(0, 4, 2);
        this.scene.add(this.#ambient, this.#moon, this.#moon.target,
            this.#background, this.#background.target);

        const resolution = new THREE.Vector2(window.innerWidth, window.innerHeight);
        this.composer = new EffectComposer(this.renderer);
        this.#outline = new OutlinePass(resolution, this.scene, camera);
        this.#outline.edgeStrength = 2;
        this.#outline.edgeGlow = 1;
        this.#outline.edgeThickness = 1;
        this.#outline.pulsePeriod = 0;
        this.#outline.usePatternTexture = false;
        this.#outline.visibleEdgeColor.set("#ffff00");
        this.#outline.hiddenEdgeColor.set("#ffff00");

        this.#dither = new DitherPass({
            bias: 0.0005,
            excludedColor: new THREE.Vector3(1, 0, 0),
            tolerance: 0.1,
            pixelSize: 2.5,
            scanlineStrength: 0.17,
            scanlineDensity: 0.01,
        });
        this.#bloom = new UnrealBloomPass(resolution, 1, 1, 0.5);

        this.composer.addPass(new RenderPass(this.scene, camera));
        this.composer.addPass(this.#outline);
        this.composer.addPass(this.#dither);
        this.composer.addPass(this.#bloom);

        this.resize();
        window.addEventListener("resize", () => this.resize());
        window.addEventListener("keydown", (event) => {
            if (event.key === "d") this.debug = !this.debug;
        });
    }

    resize(width = window.innerWidth, height = window.innerHeight) {
        this.camera.aspect = width / height;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(width, height);
        this.composer.setSize(width, height);
    }

    render(selectedObjects) {
        this.#outline.selectedObjects = selectedObjects;
        if (this.debug) {
            this.renderer.render(this.scene, this.camera);
        } else {
            this.composer.render();
        }
    }

    get ambientLight() { return this.#ambient.intensity; }
    set ambientLight(value) { this.#ambient.intensity = value; }
    get moonLight() { return this.#moon.intensity; }
    set moonLight(value) { this.#moon.intensity = value; }
    get backgroundLight() { return this.#background.intensity; }
    set backgroundLight(value) { this.#background.intensity = value; }

    get ditherBias() { return this.#dither.bias; }
    set ditherBias(value) { this.#dither.bias = value; }
    get colorTolerance() { return this.#dither.tolerance; }
    set colorTolerance(value) { this.#dither.tolerance = value; }
    get pixelSize() { return this.#dither.pixelSize; }
    set pixelSize(value) { this.#dither.pixelSize = value; }
    get scanlineStrength() { return this.#dither.scanlineStrength; }
    set scanlineStrength(value) { this.#dither.scanlineStrength = value; }
    get scanlineDensity() { return this.#dither.scanlineDensity; }
    set scanlineDensity(value) { this.#dither.scanlineDensity = value; }

    get bloomThreshold() { return this.#bloom.threshold; }
    set bloomThreshold(value) { this.#bloom.threshold = value; }
    get bloomStrength() { return this.#bloom.strength; }
    set bloomStrength(value) { this.#bloom.strength = value; }
    get bloomRadius() { return this.#bloom.radius; }
    set bloomRadius(value) { this.#bloom.radius = value; }
}
