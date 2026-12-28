import { Controller } from "./modules/controller.js";
import { Config } from "./modules/lib/config.js";

export const app = async () => {
    await Config.load();
    const controller = new Controller();
    await controller.init();
    controller.start();
    return controller;
};

await app();
