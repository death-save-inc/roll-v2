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
      new URL("./RuneScape_UF_Regular.json", import.meta.url).href,
      "0xffffff",
      text
    );
  }

  async loadTexture(text) {
    return this.textureLoader.load(text);
  }

  async init(roster) {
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
    await Promise.all([this._createExampleWorld(), this.dungeonManager.setRoster(roster)]);
    document.body.appendChild(this.renderer.domElement);
    return this.dungeonManager;
  }

  start() {
    if (this.clock) return;
    this.clock = new THREE.Clock();
    this.delta = 0;
    this.interval = 1 / 60;

    this._renderFrame();
    this.renderer.setAnimationLoop(this._update.bind(this));
  }

  _update() {
    this.delta += this.clock.getDelta();
    if (this.delta > this.interval) {
      this._renderFrame();
      this.delta %= this.interval;
    }
    this.modelLoader.update(this.delta);
    this.cameraController.update();
  }

  _renderFrame() {
    this.renderActions.forEach((action) => action.render());
    this.cameraController.controls.update();
    this.raycaster.update();
    this.rendering.render(this.selectedObjects);
  }

  _addEffects() {
    const lightning = new LightningEffect(this.scene, 2, 0);
    const rain = new RainEffect(this.scene, 2000);
    this.registerRenderAction("lightning", 9, () => lightning.update());
    this.registerRenderAction("rain", 10, () => rain.update());
  }

  _createExampleWorld() {
    const wall = new Wall(this);
    const braziers = new Brazier(this);
    return Promise.all([wall.init(), braziers.init()]);
  }

  setSelectedObjects(obj) {
    this.selectedObjects = obj;
  }
}
