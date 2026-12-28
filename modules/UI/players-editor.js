import { LoadTemplate } from "../lib/template.js";
import { EventBus } from "../lib/eventbus.js";
import { compress } from "../lib/compress.js";

export class PlayersEditor {
    constructor(roster) {
        this.roster = roster;
    }

    async init() {
        const [template, playerItem] = await Promise.all([
            LoadTemplate("players-editor.html"),
            LoadTemplate("player-item.html"),
        ]);
        this.playerItem = playerItem;
        this.element = document.createElement("div");
        this.element.innerHTML = template;
        this.element.className = "players-editor";
        document.body.appendChild(this.element);

        this.playersListEl = this.element.querySelector(".players-editor__list");
        this.addButtonEl = this.element.querySelector(".players-editor__add");
        this.addButtonEl.addEventListener("click", async () => {
            this.addButtonEl.disabled = true;
            try {
                await Promise.all(EventBus.emit("player:add", {}));
            } finally {
                this.addButtonEl.disabled = false;
            }
        });
        this.element.addEventListener("click", (event) => {
            if (event.target === this.element) this.hide();
        });
        EventBus.on("playersEditor:show", () => this.show());
        EventBus.on("playersEditor:rosterChanged", () => this.render());
    }

    show() {
        this.render();
        this.element.classList.add("players-editor__active");
    }

    hide() {
        this.element.classList.remove("players-editor__active");
    }

    renderPlayerItem(player) {
        const template = document.createElement("template");
        template.innerHTML = this.playerItem;
        const item = template.content.firstElementChild;
        const name = document.createElement("input");
        name.type = "text";
        name.className = "player-name";
        name.setAttribute("aria-label", "Player name");
        name.value = player.name;
        name.addEventListener("change", () => {
            this.roster.editPlayer(player, { name: name.value });
            name.value = player.name;
        });
        item.querySelector(".player-item__name").appendChild(name);

        const portrait = document.createElement("img");
        portrait.alt = "";
        portrait.src = player.imageSrc || "assets/models/textures/dragon.jpg";
        item.querySelector(".player-item__image").appendChild(portrait);

        const imageInput = document.createElement("input");
        imageInput.type = "file";
        imageInput.accept = "image/*";
        imageInput.className = "player-image";
        imageInput.setAttribute("aria-label", "Player portrait");
        imageInput.addEventListener("change", async () => {
            imageInput.disabled = true;
            try {
                const imageSrc = await compress(imageInput.files[0], 140);
                if (imageSrc && this.roster.editPlayer(player, { imageSrc })) {
                    portrait.src = player.imageSrc;
                }
            } catch (error) {
                console.error("Failed to load player image", error);
            } finally {
                imageInput.value = "";
                imageInput.disabled = false;
            }
        });

        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "player-controls__delete";
        remove.textContent = "Delete";
        remove.addEventListener("click", () => EventBus.emit("player:delete", player));
        item.querySelector(".player-item__controls").append(imageInput, remove);
        return item;
    }

    render() {
        if (this.roster.players.length) {
            this.playersListEl.replaceChildren(
                ...this.roster.players.map((player) => this.renderPlayerItem(player))
            );
        } else {
            this.playersListEl.textContent = "No players found. Click 'Add Player' to create one.";
        }
    }
}
