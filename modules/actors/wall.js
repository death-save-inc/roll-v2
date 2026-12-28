import { CourtyardAtmosphere } from "../effects/courtyard-atmosphere.js";
import { WoodlandWatchers } from "../effects/woodland-watchers.js";

export class Wall {
  constructor(controller) {
    this.controller = controller;
  }

  async init() {
    const [{ model: altar }, { model: ruins }, { model: woodland }] = await Promise.all([
      this.controller.loadModel(new URL("../../assets/models/moonwell-altar.glb", import.meta.url).href),
      this.controller.loadModel(new URL("../../assets/models/moonwell-ruins.glb", import.meta.url).href),
      this.controller.loadModel(new URL("../../assets/models/moonwell-woodland.glb", import.meta.url).href),
    ]);

    altar.name = "altarPlatform";
    ruins.name = "moonwellRuins";
    woodland.name = "moonwellWoodland";
    const { scene } = this.controller;
    const atmosphere = new CourtyardAtmosphere(scene);
    const watchers = new WoodlandWatchers(scene, atmosphere);
    for (const root of [altar, ruins, woodland]) {
      atmosphere.addFog(root, { weathered: true });
    }
    for (const root of [altar, ruins]) {
      root.traverse(object => {
        if (!object.isMesh) return;
        object.castShadow = true;
        object.receiveShadow = true;
      });
    }
    this.controller.registerRenderAction("courtyard atmosphere", 8, () => {
      watchers.update(atmosphere.update());
    });
    scene.add(altar, ruins, woodland);
  }
}
