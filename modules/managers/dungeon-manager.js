import { Player } from "../actors/player.js";

export class DungeonManager {
  constructor(controller) {
    this.controller = controller;
    this.players = [];
    this.syncing = false;
  }

  async setRoster(records) {
    const existing = new Map(this.players.map((player) => [player.uuid, player]));
    const added = [];
    const next = records.map((record) => {
      const player = existing.get(record.uuid);
      if (player) return player;

      const newPlayer = new Player(this.controller, record);
      added.push(newPlayer);
      return newPlayer;
    });

    this.syncing = true;
    try {
      const initialized = await Promise.allSettled(added.map((player) => player.init()));
      const failed = initialized.find((result) => result.status === "rejected");
      if (failed) {
        added.forEach((player, index) => {
          if (initialized[index].status === "fulfilled") player.delete();
        });
        throw failed.reason;
      }

      const retained = new Set(next);
      this.players.filter((player) => !retained.has(player)).forEach((player) => player.delete());
      records.forEach((record, index) => next[index].apply(record));
      this.players = next;
      added.forEach((player) => player.register());
    } finally {
      this.syncing = false;
    }
  }
}
