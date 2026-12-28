import * as THREE from "three";
import { Actor } from "./actor.js";
import { Interaction } from "../lib/interaction.js";
import { CardUI } from "../UI/card.js";

export class Card extends Actor {
  constructor(controller, player) {
    super(controller, "card", 0);
    this.player = player;
    this.position = new THREE.Vector3(0, -2, 0);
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
      this.mesh.material[5].map.dispose();
      new Set(this.mesh.material).forEach((material) => material.dispose());
      this.mesh = null;
    }
  }

  async generateCardTexture(idx) {
    const defaultImage = "assets/models/textures/dragon.jpg";
    const { name, imageSrc } = this.player;
    let texture;
    try {
      texture = await this.controller.loadTexture(imageSrc || defaultImage);
    } catch (error) {
      if (!imageSrc || imageSrc === defaultImage) throw error;
      texture = await this.controller.loadTexture(defaultImage);
    }

    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 768;
    const ctx = canvas.getContext("2d");

    //Background
    ctx.fillStyle = "rgb(0, 0, 0)";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const padding = 25;
    const glyphX = padding / 2;
    const glyphY = padding;
    const glyphWidth = canvas.width - padding;
    const glyphHeight = canvas.height - padding * 2;

    //Glyph Background Rect
    ctx.fillStyle = "#1A1B20";
    ctx.fillRect(glyphX, glyphY, glyphWidth, glyphHeight);

    //Inner Padded Rect
    const innerPadding = padding / 2;
    const innerX = glyphX + innerPadding;
    const innerY = glyphY + innerPadding;
    const innerWidth = glyphWidth - innerPadding * 2;
    const innerHeight = glyphHeight - innerPadding * 2;

    //Glyph Text (with clipping and Y-centering)
    const text = name.length > 4 ? name.slice(0, 4) : name;
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "#595959";

    // Use large font size
    let fontSize = innerHeight * 1.4;
    ctx.font = `${fontSize}px lithops, sans-serif`;

    const centerX = innerX + innerWidth / 2;

    // Measure for vertical alignment
    const metrics = ctx.measureText(text);
    const textHeight =
      metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent;
    const centerY =
      innerY +
      innerHeight / 2 +
      (metrics.actualBoundingBoxAscent - textHeight / 2);

    //Clip to padded box
    ctx.save();
    ctx.beginPath();
    ctx.rect(innerX, innerY, innerWidth, innerHeight);
    ctx.clip();

    ctx.fillText(text, centerX, centerY);
    ctx.restore();

    //Optional Debug (Visual Aid for Alignment)
    // ctx.strokeStyle = 'red';
    // ctx.strokeRect(glyphX, glyphY, glyphWidth, glyphHeight);
    // ctx.strokeStyle = 'lime';
    // ctx.strokeRect(innerX, innerY, innerWidth, innerHeight);

    //Oval Clipping Path for Character Image
    const xRadius = canvas.width / 2 - padding * 2;
    const yRadius = canvas.height / 2 - padding * 2;

    ctx.save();
    ctx.beginPath();
    ctx.ellipse(
      canvas.width / 2,
      canvas.height / 2,
      xRadius + 20,
      yRadius,
      0,
      0,
      Math.PI * 2
    );
    ctx.closePath();
    ctx.clip();

    ctx.drawImage(texture.image, 30, 50, 452, 668);
    texture.dispose();
    ctx.restore();

    //Top-left index number
    ctx.fillStyle = "yellow";
    ctx.font = "bold 250px jacquard12, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    const size = ctx.measureText(idx | 0);
    ctx.fillText(
      idx | 0,
      padding,
      size.actualBoundingBoxAscent + padding * 1.5
    );

    //Bottom Name Centered
    ctx.font = "bold 120px jacquard12, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.fillText(name, canvas.width / 2, canvas.height - padding * 2);

    return new THREE.CanvasTexture(canvas);
  }

  async generateCard() {
    const frontTexture = await this.generateCardTexture(this.rank);

    // const link = document.createElement('a');
    // link.download = `${this.name}.png`
    // link.href = frontTexture.image.toDataURL('image/png');
    // link.click();

    const frontMaterial = new THREE.MeshBasicMaterial({
      map: frontTexture,
      transparent: true,
    });

    const backMaterial = new THREE.MeshBasicMaterial({ color: 0x000000 });
    const sideMaterial = new THREE.MeshBasicMaterial({ color: 0xaaaaaa });

    const materials = [
      sideMaterial,
      sideMaterial,
      sideMaterial,
      sideMaterial,
      backMaterial,
      frontMaterial,
    ];

    materials.forEach((mat) => {
      mat.reflectivity = 0;
      mat.emissiveIntensity = 0.0;
    });
    const height = 5;
    const ratio = 2 / 3;
    const geometry = new THREE.BoxGeometry(height * ratio, height, 0.02);
    this.mesh = new THREE.Mesh(geometry, materials);
    this.mesh.position.copy(this.position);

    // Mark this mesh as excluded from bloom effect
    this.mesh.userData.isCard = true;
    this.mesh.userData.excludeFromBloom = true;
  }

  async updateCardImage(rank = this.rank) {
    if (!this.mesh) return;
    this.rank = rank;
    const version = ++this.textureVersion;
    const frontTexture = await this.generateCardTexture(rank);
    if (!this.mesh || version !== this.textureVersion) {
      frontTexture.dispose();
      return;
    }
    const frontMaterial = this.mesh.material[5];
    frontMaterial.map.dispose();
    frontMaterial.map = frontTexture;
    frontMaterial.needsUpdate = true;
  }
}
