import { EventBus } from "../lib/eventbus.js";
import { LoadTemplate } from "../lib/template.js";

export class RollUI {
  async init() {
    const template = await LoadTemplate("roll-button.html");
    this.element = document.createElement("div");
    this.element.className = "roll-actions";
    this.element.innerHTML = template;
    this.rollBtn = this.element.querySelector(".roll-actions__button-main");
    this.hide();
    this.rollBtn.addEventListener("click", () => EventBus.emit("spell:cast", {}));
    EventBus.on("roll:finished", () => this.show());
    EventBus.on("roll:busy", () => this.hide());
    document.querySelector(".hud").appendChild(this.element);
  }

  setAvailable(available) {
    this.available = available;
    if (this.element.style.display !== "none") this.rollBtn.disabled = !available;
  }

  hide() {
    this.rollBtn.disabled = true;
    this.element.style.display = "none";
  }

  show() {
    this.rollBtn.disabled = !this.available;
    this.element.style.display = "";
  }
}
