import { FireEffect } from "../effects/fire-effect.js";
import * as THREE from "three";
import { Actor } from "./actor.js";

export class Brazier extends Actor {
  constructor(controller) {
    super(controller, "braziers", 1);
    this.fires = [];
  }

  async init() {
    const { model } = await this.controller.loadModel(new URL("../../assets/models/moonwell-braziers.glb", import.meta.url).href);
    model.name = "moonwellBraziers";
    model.traverse((object) => {
      if (!object.isMesh) return;
      object.castShadow = true;
      object.receiveShadow = true;
    });

    const emitters = ["FireWest", "FireEast"].map((name) => {
      const locator = model.getObjectByName(name);
      if (!locator) throw new Error(`Missing brazier locator ${name}`);
      return locator;
    });
    this.controller.scene.add(model);
    for (const locator of emitters) {
      const position = locator.getWorldPosition(new THREE.Vector3());
      this.fires.push(new FireEffect(this.controller, position, 0.5, 6, 400, 0.5, 0.0125));
    }
    this.register();
  }

  update() {
    for (const fire of this.fires) fire.update();
  }
}
