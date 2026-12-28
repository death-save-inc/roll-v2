//https://freestylized.com/rock/
import * as THREE from "three";
import { RenderAction } from "./lib/renderable.js";
import { ModelLoader } from "./lib/model-loader.js";
import { Brazier } from "./actors/brazier.js";
import { LightningEffect } from "./effects/lightning-effect.js";
import { RainEffect } from "./effects/rain-effect.js";
import { Wall } from "./actors/wall.js";
import { TextLoader } from "./lib/text-loader.js";
import { TextureLoader } from "./lib/texture-loader.js";
import { Raycaster } from "./lib/raycaster.js";
import { CardManager } from "./managers/card-manager.js";
import { CameraController } from "./lib/camera-controller.js";
import { DieManager } from "./managers/die-manager.js";
import { DungeonManager } from "./managers/dungeon-manager.js";
import { SpellVfxPipeline } from "./managers/spell-vfx-pipeline.js";
import { TreeBillboard } from "./actors/tree.js";
import { SceneRenderer } from "./lib/scene-renderer.js";
import { SettingsUI } from "./UI/settings.js";

export class Controller {
  constructor() {
    this.renderActions = [];
    this.interactions = [];
    this.selectedObjects = [];
    this.scene = new THREE.Scene();
  }

  registerRenderAction(name, order, callback) {
    const renderAction = new RenderAction(name, order, callback);
    this.renderActions.push(renderAction);
    this.renderActions.sort((a, b) => {
      return a.order - b.order;
    });
    return renderAction;
  }

  unregisterRenderAction(action) {
    this.renderActions = this.renderActions.filter((entry) => entry !== action);
  }

  async loadModel(path) {
    const model = await this.modelLoader.loadModel(path);
    return model;
  }

  async loadText(text) {
    return this.textLoader.createText(
      "./modules/RuneScape_UF_Regular.json",
      "0xffffff",
      text
    );
  }

  async loadTexture(text) {
    return this.textureLoader.load(text);
  }

  async init() {
    this.rendering = new SceneRenderer(this.scene);
    this.renderer = this.rendering.renderer;
    this.cameraController = new CameraController(this, this.renderer.domElement);
    this.rendering.init(this.cameraController.camera);

    this.modelLoader = new ModelLoader();
    this.textLoader = new TextLoader(this);
    this.textureLoader = new TextureLoader(this);
    this.raycaster = new Raycaster(this);

    this.cardManager = new CardManager(this);
    this.dieManager = new DieManager(this);
    this.dungeonManager = new DungeonManager(this);
    this.spellVfxPipeline = new SpellVfxPipeline(this);
    this.settingsUI = new SettingsUI(this.rendering);

    this.registerRenderAction("dice", 4, () => this.dieManager.update());
    this._addEffects();
    this._createExampleWorld();
    await this.dungeonManager.init();
    document.body.appendChild(this.renderer.domElement);
  }

  start() {
    if (this.clock) return;
    this.clock = new THREE.Clock();
    this.delta = 0;
    this.interval = 1 / 60;

    this.renderer.setAnimationLoop(this._update.bind(this));
    this.dungeonManager.rollUI.show();
  }

  _update() {
    this.delta += this.clock.getDelta();
    if (this.delta > this.interval) {
      this.renderActions.forEach((action) => action.render());
      this.cameraController.controls.update();
      this.raycaster.update();
      this.rendering.render(this.selectedObjects);
      this.delta %= this.interval;
    }
    this.modelLoader.update(this.delta);
    this.cameraController.update();
  }

  _addEffects() {
    const loader = new THREE.CubeTextureLoader();
    const skyboxTexture = loader.load([
      "assets/models/textures/skybox/bw_px.png", // right
      "assets/models/textures/skybox/bw_nx.png", // left
      "assets/models/textures/skybox/bw_py.png", // top
      "assets/models/textures/skybox/bw_ny.png", // bottom
      "assets/models/textures/skybox/bw_pz.png", // front
      "assets/models/textures/skybox/bw_nz.png", // back
    ]);

    // Set it as the scene background
    // this.scene.background = skyboxTexture;

    const lightning = new LightningEffect(this.scene, 2, 0);
    const rain = new RainEffect(this.scene, 2000);
    this.registerRenderAction("lightning", 9, () => lightning.update());
    this.registerRenderAction("rain", 10, () => rain.update());
  }

  _createExampleWorld() {
    const brazier1 = new Brazier(
      this,
      "brazierLeft",
      1,
      new THREE.Vector3(-9, 2, 0),
      new THREE.Vector3(1.5, 1.5, 1.5)
    );

    const brazier2 = new Brazier(
      this,
      "brazierLeft",
      1,
      new THREE.Vector3(9, 2, 0),
      new THREE.Vector3(1.5, 1.5, 1.5)
    );

    const wall = new Wall(
      this,
      "wall",
      1,
      new THREE.Vector3(0, 0, 8),
      new THREE.Vector3(3, 3, 3)
    );

    // random trees minimum distance from camera
    for (let i = 0; i < 100; i++) {
      const x = Math.random() * 1000 - 500;
      const z = Math.random() * 100 + 50;

      // keep aspect ratio of tree consistent by using same random value for x and z scale
      const randomScale = 10 + Math.random() * 100;
      const scaleX = randomScale;
      const scaleY = randomScale;
      const scaleZ = randomScale;
      new TreeBillboard(
        this,
        `tree${i}`,
        1,
        new THREE.Vector3(x, 50 * Math.random(), 20 + z),
        new THREE.Vector3(scaleX, scaleY, scaleZ)
      );
    }

    // const skeleton = new Skeleton(this, "skeleton", 1, new THREE.Vector3(0, 4, 0), new THREE.Vector3(4,4, 4));
  }

  setSelectedObjects(obj) {
    this.selectedObjects = obj;
  }
}
