import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { DitherPass } from "../shaders/dither-pass.js";
import { SceneBloomPass } from "../shaders/scene-bloom-pass.js";
import { SceneCapturePass } from "../shaders/scene-capture-pass.js";
import {
    CLEAR_VIEW_EFFECTS, COURTYARD_EFFECTS, DEFAULT_RENDERING, DOS_EFFECTS,
    loadRenderingPreferences, renderingPreferences, saveRenderingPreferences,
} from "./rendering-preferences.js";

export class SceneRenderer {
    #ambient;
    #moon;
    #background;
    #scenePass;
    #dither;
    #bloom;

    constructor(scene) {
        this.scene = scene;
        this.debug = false;
        this.renderer = new THREE.WebGLRenderer({ antialias: true });
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        this.renderer.outputColorSpace = THREE.SRGBColorSpace;
        // The composer holds linear HDR. The last pass owns display conversion.
        this.renderer.toneMapping = THREE.NoToneMapping;
        this.preferences = loadRenderingPreferences();
    }

    init(camera) {
        this.camera = camera;
        this.#ambient = new THREE.HemisphereLight(0xa6ac93, 0x52493b);
        this.#moon = new THREE.DirectionalLight(0xd0d5bb);
        this.#moon.position.set(-12, 16, 19);
        this.#moon.target.position.set(0, 4, 2);
        this.#moon.castShadow = true;
        this.#moon.shadow.mapSize.set(1024, 1024);
        const shadowCamera = this.#moon.shadow.camera;
        Object.assign(shadowCamera, { left: -12, right: 12, top: 12, bottom: -12, far: 46 });
        shadowCamera.updateProjectionMatrix();
        this.#moon.shadow.normalBias = 0.045;
        // The courtyard architecture and braziers are static.
        this.#moon.shadow.autoUpdate = false;
        this.#moon.shadow.needsUpdate = true;
        this.#background = new THREE.DirectionalLight(0xd0c3aa);
        this.#background.position.set(-8, 20, -10);
        this.#background.target.position.set(0, 4, 2);
        this.scene.add(this.#ambient, this.#moon, this.#moon.target,
            this.#background, this.#background.target);
        this.#applyLighting();

        const target = new THREE.WebGLRenderTarget(1, 1, {
            type: THREE.HalfFloatType,
            minFilter: THREE.NearestFilter,
            magFilter: THREE.NearestFilter,
        });
        this.composer = new EffectComposer(this.renderer, target);
        this.#scenePass = new SceneCapturePass(this.scene, camera);
        this.#bloom = new SceneBloomPass(this.#scenePass);
        this.#dither = new DitherPass(this.#scenePass, this.#bloom);
        this.composer.addPass(this.#scenePass);
        this.composer.addPass(this.#bloom);
        this.composer.addPass(this.#dither);

        this.resize();
        window.addEventListener("resize", () => this.resize());
        window.addEventListener("keydown", (event) => {
            if (event.key === "d" && !event.repeat && !event.defaultPrevented
                && !(event.target instanceof Element && event.target.closest("input, textarea, select, [contenteditable]"))) {
                this.debug = !this.debug;
            }
        });
    }

    resize(width = window.innerWidth, height = window.innerHeight) {
        this.width = Math.max(1, width);
        this.height = Math.max(1, height);
        this.pixelRatio = window.devicePixelRatio || 1;
        this.camera.aspect = this.width / this.height;
        this.camera.updateProjectionMatrix();
        this.renderer.setPixelRatio(this.pixelRatio);
        this.renderer.setSize(this.width, this.height);
        // The composer uses physical pixels, just like gl_FragCoord.
        const drawingBuffer = this.renderer.getDrawingBufferSize(new THREE.Vector2());
        this.composer.setSize(drawingBuffer.x, drawingBuffer.y);
        this.renderer.initRenderTarget(this.composer.readBuffer);
        this.renderer.initRenderTarget(this.#scenePass.capture);
        for (const target of this.#bloom.targets) this.renderer.initRenderTarget(target);
    }

    render(selectedObjects = []) {
        // Moving between displays or changing zoom may change DPR on its own.
        if (this.pixelRatio !== (window.devicePixelRatio || 1)) this.resize(this.width, this.height);

        const preferences = this.debug ? { ...this.preferences, ...CLEAR_VIEW_EFFECTS } : this.preferences;
        const hasSelection = selectedObjects.length > 0;
        const retro = preferences.pixelSize > 1 || preferences.colorSteps >= 2
            || preferences.ditherAmount > 0 || preferences.printGrade > 0;
        this.#bloom.configure(preferences, this.pixelRatio);
        const protectObjects = (retro || this.#bloom.enabled)
            && (preferences.protectCards || preferences.protectDice || preferences.protectLabels);
        this.#scenePass.configure(preferences, selectedObjects, this.#bloom.enabled,
            this.#bloom.enabled || protectObjects || hasSelection || preferences.pixelSize > 1);
        this.#dither.configure(preferences, this.pixelRatio, hasSelection, protectObjects);
        this.composer.render();
    }

    updatePreferences(changes) {
        this.preferences = renderingPreferences({ ...this.preferences, ...changes });
        this.#applyLighting();
        saveRenderingPreferences(this.preferences);
    }

    applyPreset(preset) {
        const presets = { courtyard: COURTYARD_EFFECTS, dos: DOS_EFFECTS, clear: CLEAR_VIEW_EFFECTS };
        this.updatePreferences(presets[preset]);
    }

    resetPreferences() {
        this.updatePreferences(DEFAULT_RENDERING);
    }

    #applyLighting() {
        this.#ambient.intensity = this.preferences.ambientLight;
        this.#moon.intensity = this.preferences.moonLight;
        this.#background.intensity = this.preferences.backgroundLight;
    }
}
