import defaultConfig from "../../dungeon.json";

export class Config {
  static instance = null;
  data = null;

  static async load() {
    if (Config.instance) return Config.instance;

    let data = defaultConfig;
    if (import.meta.env.DEV) {
      try {
        const response = await fetch("./config.local.json", { credentials: "same-origin" });
        if (response.ok && response.headers.get("content-type")?.includes("json")) {
          data = await response.json();
        }
      } catch {
        // The bundled config also works without a local override.
      }
    }

    const config = new Config();
    config.data = data;
    Config.instance = config;
    return config;
  }

  get(key) {
    if (!this.data) throw new Error("Config not loaded yet");
    return this.data[key];
  }
}
