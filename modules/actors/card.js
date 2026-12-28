import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { Actor } from "./actor.js";
import { Interaction } from "../lib/interaction.js";
import { CardUI } from "../UI/card.js";
import { ALTAR_SURFACE_Y } from "../lib/altar-surface.js";
import { YELLOW_ACCENT } from "../lib/rendering-palette.js";

const cardRotation = new THREE.Matrix4();
const cardFace = "#1c1b19";
const patternGray = "#82796b";
const rankFont = "144px jacquard12, sans-serif";
const patternFont = "240px lithops, sans-serif";
let cardModel;
let cardFontLoad;
let stippleTile;
export const CARD_STACK_BASE_Y = ALTAR_SURFACE_Y + 0.05;
export const CARD_STACK_ROTATION = new THREE.Quaternion().setFromAxisAngle(
  new THREE.Vector3(1, 0, 0), -Math.PI / 2
);

function drawCardPattern(context, name, width, height) {
  const initials = Array.from(name.replace(/\s/g, "").toUpperCase()).slice(0, 4);

  if (!stippleTile) {
    stippleTile = document.createElement("canvas");
    stippleTile.width = stippleTile.height = 36;
    const tile = stippleTile.getContext("2d");
    let seed = 41;
    for (let y = 0; y < 36; y += 4) {
      for (let x = 0; x < 36; x += 4) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        tile.fillStyle = seed & 0x80000000 ? patternGray : "#504a40";
        tile.fillRect(x, y, 3, seed & 0x40000000 ? 3 : 4);
      }
    }
  }

  context.font = patternFont;
  context.fillStyle = patternGray;
  const rows = Math.max(1, Math.ceil(initials.length / 2));
  const cellWidth = (width - 72) / 2;
  const cellHeight = (height - 160) / rows;
  initials.forEach((letter, index) => {
    const row = Math.floor(index / 2);
    const columns = Math.min(2, initials.length - row * 2);
    const x = width / 2 + (index % 2 - (columns - 1) / 2) * cellWidth;
    const y = 38 + (row + 0.5) * cellHeight;
    const { actualBoundingBoxLeft, actualBoundingBoxRight,
      actualBoundingBoxAscent, actualBoundingBoxDescent } = context.measureText(letter);
    const glyphWidth = actualBoundingBoxLeft + actualBoundingBoxRight;
    const glyphHeight = actualBoundingBoxAscent + actualBoundingBoxDescent;
    context.save();
    context.translate(x, y);
    context.scale((cellWidth - 8) / Math.max(1, glyphWidth),
      (cellHeight - 9) / Math.max(1, glyphHeight));
    context.fillText(letter, (actualBoundingBoxLeft - actualBoundingBoxRight) / 2,
      (actualBoundingBoxAscent - actualBoundingBoxDescent) / 2);
    context.restore();
  });

  // Use the glyph silhouettes to mask the grain before laying down the card stock color.
  context.globalCompositeOperation = "source-in";
  context.fillStyle = context.createPattern(stippleTile, "repeat");
  context.fillRect(0, 0, width, height);
  context.globalCompositeOperation = "destination-over";
  context.fillStyle = cardFace;
  context.fillRect(0, 0, width, height);
  context.globalCompositeOperation = "source-over";
}

async function loadCardModel(controller) {
  const { model } = await controller.loadModel("assets/models/moonwell-card.glb");
  const parts = [];
  model.traverse((object) => {
    if (object.isMesh) parts.push(object);
  });

  // Keep the Blender material slots on a single mesh so every surface shares one pick target.
  const geometry = mergeGeometries(parts.map((part) => part.geometry), true);
  const materials = parts.map((part) => part.material);
  parts.forEach((part) => part.geometry.dispose());
  if (!geometry || !materials.some((material) => material.name === "Portrait")) {
    throw new Error("The Moonwell card needs compatible geometry and a Portrait material");
  }
  geometry.computeBoundingBox();
  return { geometry, materials };
}

export class Card extends Actor {
  constructor(controller, player) {
    super(controller, "card", 0);
    this.player = player;
    this.desiredPosition = null;
    this.desiredRotation = null;
    this.rank = 1;
    this.textureVersion = 0;
  }

  get uuid() { return this.player.uuid; }

  async init() {
    await this.generateCard();
  }

  register() {
    this.controller.scene.add(this.mesh);
    this.interaction = new Interaction(
      this.mesh.uuid, this.onClick.bind(this), this.onHover.bind(this)
    );
    this.controller.interactions.push(this.interaction);
    this.renderAction = this.controller.registerRenderAction("card", 0, () => this.update());
    this.controller.cardManager.registerCard(this);
  }

  onClick() {
    this.showUI();
  }

  showUI() {
    if (!this.cardUI) {
      this.cardUI = new CardUI(this.player, this.controller.dungeonManager);
    }
    this.cardUI.show();
  }

  onHover() {
    this.controller.setSelectedObjects([this.mesh]);
  }

  update() {
    if (!this.mesh) return;

    if (this.desiredRotation) {
      this.mesh.quaternion.slerp(this.desiredRotation, 0.02);
    }

    if (this.desiredPosition) {
      this.mesh.position.lerp(this.desiredPosition, 0.05);

      // While turning between stack and fan, keep the lowest corner above the seal.
      const { x, y, z } = this.mesh.geometry.boundingBox.max;
      const rotation = cardRotation.makeRotationFromQuaternion(this.mesh.quaternion).elements;
      const halfHeight = Math.abs(rotation[1]) * x + Math.abs(rotation[5]) * y
        + Math.abs(rotation[9]) * z;
      this.mesh.position.y = Math.max(this.mesh.position.y, ALTAR_SURFACE_Y + 0.02 + halfHeight);
    }
  }

  delete() {
    this.cardUI?.hide();
    if (this.interaction) {
      this.controller.interactions = this.controller.interactions.filter(
        (entry) => entry !== this.interaction
      );
      this.controller.unregisterRenderAction(this.renderAction);
      this.controller.cardManager.unregisterCard(this);
      this.controller.setSelectedObjects([]);
    }

    if (this.mesh) {
      this.controller.scene.remove(this.mesh);
      this.mesh.geometry.dispose();
      this.frontMaterial.map.dispose();
      this.mesh.material.forEach((material) => material.dispose());
      this.lettering.value.dispose();
      this.mesh = null;
      this.frontMaterial = null;
      this.lettering = null;
    }
  }

  async generateCardTextures(rank) {
    cardFontLoad ??= Promise.all([document.fonts.load(rankFont), document.fonts.load(patternFont)]);
    await cardFontLoad;
    const defaultImage = "assets/models/textures/dragon.jpg";
    const { name, imageSrc } = this.player;
    let portrait;
    try {
      portrait = await this.controller.loadTexture(imageSrc || defaultImage);
    } catch (error) {
      if (!imageSrc || imageSrc === defaultImage) throw error;
      portrait = await this.controller.loadTexture(defaultImage);
    }

    try {
      const width = 512;
      const height = 768;
      const padding = 20;
      const art = document.createElement("canvas");
      const text = document.createElement("canvas");
      art.width = text.width = width;
      art.height = text.height = height;
      const artwork = art.getContext("2d");
      const lettering = text.getContext("2d");

      drawCardPattern(artwork, name, width, height);

      const portraitWidth = width - 68;
      const portraitHeight = height - 80;
      const portraitTop = padding + 8;
      const portraitWindow = new Path2D();
      portraitWindow.ellipse(width / 2, portraitTop + portraitHeight / 2, portraitWidth / 2,
        portraitHeight / 2, 0, 0, Math.PI * 2);

      const scale = Math.max(portraitWidth / portrait.image.width, portraitHeight / portrait.image.height);
      const imageWidth = portrait.image.width * scale;
      const imageHeight = portrait.image.height * scale;
      artwork.save();
      artwork.clip(portraitWindow);
      artwork.drawImage(portrait.image, (width - imageWidth) / 2,
        portraitTop + (portraitHeight - imageHeight) / 2, imageWidth, imageHeight);
      artwork.restore();

      // Shade the inside of the frame and give the name a dark footing.
      artwork.shadowColor = "#08090b";
      artwork.shadowBlur = 20;
      artwork.lineWidth = 12;
      artwork.strokeStyle = "#101115";
      artwork.strokeRect(0, 0, width, height);
      artwork.shadowBlur = 0;
      const footer = artwork.createLinearGradient(0, height - 154, 0, height - 16);
      footer.addColorStop(0, "transparent");
      footer.addColorStop(1, cardFace);
      artwork.fillStyle = footer;
      artwork.fillRect(0, height - 154, width, 154);

      lettering.fillStyle = YELLOW_ACCENT;
      lettering.font = rankFont;
      const order = String(rank | 0);
      const rankInk = lettering.measureText(order);
      lettering.fillText(order, padding + rankInk.actualBoundingBoxLeft,
        padding + rankInk.actualBoundingBoxAscent, width - padding * 2);

      lettering.font = "86px jacquard12, sans-serif";
      lettering.textAlign = "center";
      const nameInk = lettering.measureText(name);
      lettering.fillText(name, width / 2, height - 48 - nameInk.actualBoundingBoxDescent,
        width - padding * 3);

      const artworkTexture = new THREE.CanvasTexture(art);
      artworkTexture.colorSpace = THREE.SRGBColorSpace;
      return { artwork: artworkTexture, lettering: new THREE.CanvasTexture(text) };
    } finally {
      portrait.dispose();
    }
  }

  async generateCard() {
    cardModel ??= loadCardModel(this.controller).catch((error) => {
      cardModel = null;
      throw error;
    });
    const model = await cardModel;
    const { artwork, lettering } = await this.generateCardTextures(this.rank);
    this.lettering = new THREE.Uniform(lettering);
    const front = new THREE.MeshBasicMaterial({ map: artwork });
    this.frontMaterial = front;
    front.userData.cardCoverage = 0.5;
    front.userData.renderRole = "card";
    front.onBeforeCompile = (shader) => {
      shader.uniforms.cardLettering = this.lettering;
      // Use the surface's own UVs and depth for both artwork and lettering.
      shader.fragmentShader = /* glsl */ `
        uniform sampler2D cardLettering;
        float cardLetteringAlpha;
      ` + shader.fragmentShader.replace("#include <map_fragment>", /* glsl */ `
        #include <map_fragment>
        vec4 lettering = texture2D(cardLettering, vMapUv);
        cardLetteringAlpha = lettering.a;
        diffuseColor.rgb = mix(diffuseColor.rgb, lettering.rgb, cardLetteringAlpha);
      `);
    };
    const materials = model.materials.map((source) => {
      if (source.name === "Portrait") return front;
      const material = source.clone();
      material.userData.cardCoverage = source.name === "Edge" ? 1 : 0.5;
      return material;
    });
    this.mesh = new THREE.Mesh(model.geometry.clone(), materials);
    this.mesh.position.y = CARD_STACK_BASE_Y;
    this.mesh.quaternion.copy(CARD_STACK_ROTATION);
    this.mesh.userData.excludeFromBloom = true;
  }

  async updateCardImage(rank = this.rank) {
    if (!this.mesh) return;
    this.rank = rank;
    const version = ++this.textureVersion;
    const { artwork, lettering } = await this.generateCardTextures(rank);
    if (!this.mesh || version !== this.textureVersion) {
      artwork.dispose();
      lettering.dispose();
      return;
    }
    const front = this.frontMaterial;
    front.map.dispose();
    this.lettering.value.dispose();
    front.map = artwork;
    this.lettering.value = lettering;
  }
}
