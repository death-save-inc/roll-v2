import * as THREE from "three";
import { EventBus } from "../lib/eventbus.js";
import { delayAndAWait } from "../utils/utils.js";

export class CardManager {
  constructor(controller) {
    this.controller = controller;
    this.cards = [];

    this.rankedCards = [];
    EventBus.on("roll:complete", (players) =>
      delayAndAWait(() => this.displayResults(players), 1000));
  }

  registerCard(card) {
    this.cards.push(card);
    this.restoreLayout();
  }

  unregisterCard(card) {
    this.cards = this.cards.filter((entry) => entry !== card);
    this.rankedCards = this.rankedCards.filter((entry) => entry !== card);
    this.restoreLayout();
  }

  async displayResults(players) {
    const byId = new Map(this.cards.map((card) => [card.uuid, card]));
    const rankedCards = players.map((player) => byId.get(player.uuid)).filter(Boolean);
    const updates = await Promise.allSettled(
      rankedCards.map((card, index) => card.updateCardImage(index + 1))
    );
    const failed = updates.find((update) => update.status === "rejected");
    if (failed) throw failed.reason;

    this.rankedCards = rankedCards;
    this.restoreLayout();
  }

  restoreLayout() {
    this.setStackShape();
    if (this.rankedCards.length) this.setFanShape(this.rankedCards);
  }

  setStackShape() {
    for (let i = 0; i < this.cards.length; i++) {
      this.cards[i].desiredPosition = new THREE.Vector3(0, i * -0.2 + 4, 0);
      // this.cards[i].desiredPosition = new THREE.Vector3(0, 3, 0);

      this.cards[i].desiredRotation = new THREE.Quaternion().setFromEuler(
        new THREE.Euler(-90 * (Math.PI / 180), 0, 0, "XYZ")
      );
    }
  }

  setFanShape(rankedCards) {
    const cardCount = rankedCards.length;
    const fanAngle = Math.PI / 3; // 60-degree spread
    const cardWidth = 3; // Width of each card
    const radius = (cardCount * cardWidth) / fanAngle; // Adjust radius dynamically
    const cards = [...rankedCards].reverse();
    for (let i = 0; i < cardCount; i++) {
      // Compute angle for this card
      const angle = cardCount === 1 ? 0 : -fanAngle / 2 + (i / (cardCount - 1)) * fanAngle;

      // Position the card along a **horizontal arc** (X-axis spread, Y-axis curve)
      const x = Math.sin(angle) * radius; // Spread out left to right (X)
      const y = Math.cos(angle) * (radius / 4) + 6;  // Slight curve upward (Y), smaller radius to keep low
      cards[i].desiredPosition = new THREE.Vector3(x, y + 2, -0.5 * i);
      cards[i].desiredRotation = new THREE.Quaternion().setFromEuler(
        new THREE.Euler(0, 0, -angle)
      );
    }
  }
}
