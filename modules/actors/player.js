import { Die } from "./die.js";
import { Card } from "./card.js";

export class Player {
    constructor(controller, {
        name, uuid, imageSrc = null, type = "player", modifier = 0, color = 0xff00ff,
    }) {
        this.name = name;
        this.uuid = uuid;
        this.imageSrc = imageSrc;
        this.type = type;
        this.modifier = modifier ?? 0;
        this.color = color ?? 0xff00ff;
        this.roll = null;
        this.reroll = null;
        this.die = new Die(controller, this);
        this.card = new Card(controller, this);
    }

    async init() {
        const results = await Promise.allSettled([this.die.init(), this.card.init()]);
        const failed = results.find((result) => result.status === "rejected");
        if (failed) {
            this.delete();
            throw failed.reason;
        }
    }

    register() {
        this.die.register();
        this.card.register();
    }

    toJSON() {
        return {
            name: this.name,
            uuid: this.uuid,
            imageSrc: this.imageSrc,
            type: this.type,
            modifier: this.modifier,
            color: this.color,
        };
    }

    apply(fields) {
        const updateName = fields.name !== this.name;
        const updatePicture = fields.imageSrc !== this.imageSrc;
        const updateColor = fields.color !== this.color;
        Object.assign(this, fields);
        if (updateName) this.die.updateName();
        if (updateColor) this.die.updateColor();
        if (updateName || updatePicture) {
            this.card.updateCardImage().catch((error) => console.error("Failed to redraw card", error));
        }
    }

    delete() {
        this.die.delete();
        this.card.delete();
    }
}
