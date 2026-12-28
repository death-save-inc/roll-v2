import { Color } from "three";
import { compress } from "../lib/compress.js";
import { EventBus } from "../lib/eventbus.js";
import { LoadTemplate } from "../lib/template.js";

export class CardUI {
    constructor(player, roster) {
        this.player = player;
        this.roster = roster;
    }

    async show() {
        if (this.element || this.opening) return;
        this.opening = true;
        try {
            const template = await LoadTemplate("card.html");
            if (!this.roster.players.includes(this.player)) return;

            this.element = document.createElement("div");
            this.element.className = "modal";
            this.element.innerHTML = template;
            document.body.appendChild(this.element);
            this.findElements();
            this.bindEvents();
            this.render();
            document.dispatchEvent(new CustomEvent("raycaster:inactive", { bubbles: true }));
        } catch (error) {
            console.error("Failed to open character sheet", error);
        } finally {
            this.opening = false;
        }
    }

    hide() {
        if (!this.element) return;
        this.element.remove();
        this.element = null;
        setTimeout(() => {
            document.dispatchEvent(new CustomEvent("raycaster:active", { bubbles: true }));
        }, 500);
    }

    findElements() {
        this.imageEl = this.element.querySelector(".card-editor__image");
        this.inputNameEl = this.element.querySelector(".card-editor__input-name");
        this.closeBtnEl = this.element.querySelector(".card-editor__close");
        this.inputImageEl = this.element.querySelector(".card-editor__input-image");
        this.inputModifierEl = this.element.querySelector(".card-editor__modifier");
        this.inputRollEl = this.element.querySelector(".card-editor__roll");
        this.inputRerollEl = this.element.querySelector(".card-editor__reroll");
        this.deleteBtnEl = this.element.querySelector(".card-editor__delete");
        this.colorPicker = this.element.querySelector(".card-editor__color");
    }

    bindEvents() {
        this.closeBtnEl.addEventListener("click", () => this.hide());
        this.inputNameEl.addEventListener("change", () => this.edit({ name: this.inputNameEl.value }));
        this.inputModifierEl.addEventListener("change", () => this.edit({ modifier: this.inputModifierEl.value }));
        this.colorPicker.addEventListener("change", () => this.edit({ color: this.colorPicker.value }));
        this.deleteBtnEl.addEventListener("click", () => EventBus.emit("player:delete", this.player));
        this.inputImageEl.addEventListener("change", (event) => this.onImageChange(event.target));
    }

    edit(fields) {
        this.roster.editPlayer(this.player, fields);
        if (this.element) this.render();
    }

    async onImageChange(input) {
        input.disabled = true;
        try {
            const imageSrc = await compress(input.files[0], 140);
            if (imageSrc) this.edit({ imageSrc });
        } catch (error) {
            console.error("Failed to load player image", error);
        } finally {
            input.value = "";
            input.disabled = false;
        }
    }

    render() {
        const { name, imageSrc, modifier, color, roll, reroll } = this.player;
        this.inputNameEl.value = name;
        this.imageEl.src = imageSrc || "assets/models/textures/dragon.jpg";
        this.inputModifierEl.value = modifier;
        this.colorPicker.value = `#${new Color(color).getHexString()}`;
        this.inputRollEl.value = roll === null ? "" : roll - modifier;
        this.inputRerollEl.value = reroll === null ? "x" : reroll - modifier;
    }
}
