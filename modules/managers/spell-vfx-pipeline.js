import { FlyingRunes } from "../actors/flying-runes.js";
import { MagicCircleBase } from "../actors/magic-circle-base.js";
import { MagicSwirles } from "../actors/magic-swirles.js";
import { delayAndAWait } from "../utils/utils.js";
import { EventBus } from "../lib/eventbus.js";

export class SpellVfxPipeline {
  constructor(controller) {
    this.controller = controller;
    this.rolling = false;
    this.baseCircle = new MagicCircleBase(controller);
    this.runes = new FlyingRunes(controller);
    this.swirles = new MagicSwirles(controller);

    EventBus.on("spell:cast", () => this.cast());
    EventBus.on("roll:complete", () => this.hideEffects());
  }

  async cast() {
    const dungeon = this.controller.dungeonManager;
    if (this.rolling || dungeon.syncing || !dungeon.players.length) return;
    this.rolling = true;
    const { cardManager, dieManager } = this.controller;

    try {
      EventBus.emit("roll:busy");
      cardManager.setStackShape();
      this.runes.show();
      const hitAltar = await delayAndAWait(() => this.swirles.show(), 400);
      if (!hitAltar) {
        cardManager.restoreLayout();
        return;
      }
      this.baseCircle.show();
      EventBus.emit("roll:start", {});
      await dieManager.showDice();

      const players = await dieManager.roll();
      const completion = EventBus.emit("roll:complete", players);
      await Promise.all([
        ...completion,
        delayAndAWait(() => dieManager.hideDice(), 1000),
      ]);
    } catch (error) {
      console.error("Failed to roll initiative", error);
      cardManager.restoreLayout();
    } finally {
      this.hideEffects();
      dieManager.hideDice();
      this.rolling = false;
      document.dispatchEvent(new CustomEvent("raycaster:active", { bubbles: true }));
      EventBus.emit("roll:finished");
    }
  }

  hideEffects() {
    this.baseCircle.hide();
    this.runes.hide();
    this.swirles.hide();
  }
}
