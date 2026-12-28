import { Player } from "../actors/player.js";
import { RollUI } from "../UI/roll.js";
import { PlayersEditor } from "../UI/players-editor.js";
import { EventBus } from "../lib/eventbus.js";
import { LocalStorageManager } from "../lib/manage-local-storage.js";
import { PlayerEditorHud } from "../UI/players-editor-hud.js";

export class DungeonManager {
  constructor(controller) {
    this.controller = controller;
    this.players = [];
    this.storage = LocalStorageManager.getInstance();
    this.slot = this.storage.getCurrentSave();
  }

  async init() {
    this.playersEditor = new PlayersEditor(this);
    this.rollUI = new RollUI();
    const savedPlayers = this.slot.data?.players;
    const records = Array.isArray(savedPlayers) ? savedPlayers : [];
    for (const record of records) {
      // Older records may identify the Dungeon Master by name alone.
      const type = record.type ?? (record.name === "Dungeon master" ? "dm" : "player");
      const player = new Player(this.controller, { ...record, type });
      await player.init();
      this.players.push(player);
      player.register();
    }

    EventBus.on("player:add", () => this.addPlayer());
    EventBus.on("player:delete", (player) => this.deletePlayer(player));

    await Promise.all([this.playersEditor.init(), this.rollUI.init()]);
    this.rollUI.setAvailable(this.players.length > 0);
    await new PlayerEditorHud().init();
  }

  async addPlayer() {
    if (this.controller.spellVfxPipeline.rolling) return false;

    const player = new Player(this.controller, {
      name: "New Player",
      uuid: `player-${crypto.randomUUID()}`,
    });
    try {
      await player.init();
    } catch (error) {
      console.error("Failed to initialize new player", error);
      return false;
    }

    if (this.controller.spellVfxPipeline.rolling ||
        !this.savePlayers([...this.players.map((entry) => entry.toJSON()), player.toJSON()])) {
      player.delete();
      return false;
    }

    this.players.push(player);
    player.register();
    this.rosterChanged();
    return true;
  }

  editPlayer(player, changes) {
    if (this.controller.spellVfxPipeline.rolling || !this.players.includes(player)) return false;

    const fields = player.toJSON();
    if (changes.name !== undefined) fields.name = changes.name.trim() || fields.name;
    if (changes.imageSrc !== undefined) fields.imageSrc = changes.imageSrc;
    if (changes.modifier !== undefined) fields.modifier = parseInt(changes.modifier, 10) || 0;
    if (changes.color !== undefined) fields.color = changes.color;
    const records = this.players.map((entry) => entry === player ? fields : entry.toJSON());
    if (!this.savePlayers(records)) return false;

    player.apply(fields);
    return true;
  }

  deletePlayer(player) {
    const index = this.players.indexOf(player);
    if (this.controller.spellVfxPipeline.rolling || index === -1) return false;

    const records = this.players.filter((entry) => entry !== player).map((entry) => entry.toJSON());
    if (!this.savePlayers(records)) return false;

    this.players.splice(index, 1);
    player.delete();
    this.rosterChanged();
    return true;
  }

  savePlayers(records) {
    return this.storage.savePlayers(this.slot, records);
  }

  rosterChanged() {
    this.rollUI.setAvailable(this.players.length > 0);
    EventBus.emit("playersEditor:rosterChanged");
  }
}
