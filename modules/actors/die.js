import * as THREE from "three";
import { TextRenderer } from "../lib/text-renderer.js";
import { YELLOW_ACCENT } from "../lib/rendering-palette.js";
import { delayAndAWait } from "../utils/utils.js";

export class Die {
  constructor(controller, player) {
    this.controller = controller;
    this.player = player;
    this.textures = [];
    this.textRenderer = new TextRenderer(this.controller);
    this.number = 0;
    this.targetOpacity = 0; //0
    this.markForDeletion = false;
  }

  show() {
    this.targetOpacity = 1;
  }
  hide() {
    this.targetOpacity = 0;
  }

  generateNumberTextures() {
    for (let i = 1; i <= 20; i++) {
      const texture = this.textRenderer.createTextTexture(
        `${i}`,
        new THREE.Vector3(4, 4, 4),
        1024,
        250,
        '"Jacquard 12"'
      );
      texture.flipX = true;
      texture.flipY = false; // Flip the texture vertically
      texture.needsUpdate = true; // Ensure the texture is updated
      texture.wrapS = THREE.RepeatWrapping;
      texture.wrapT = THREE.RepeatWrapping;
      texture.repeat.set(-1, -1); // Adjust the repeat if necessary
      texture.rotation = Math.PI; // Rotate the texture by 180 degrees
      texture.colorSpace = THREE.SRGBColorSpace;
      this.textures.push(texture);
    }
  }

  async init() {
    this.generateNumberTextures();
    await this.createCompleteDie();
    this.updateColor();
    this.dieParent.traverse((child) => {
      if (child.material) child.material.opacity = 0;
    });
  }

  register() {
    this.controller.scene.add(this.dieParent);
    this.controller.dieManager.registerDie(this);
  }

  lerpOpacity() {
    if (this.dieParent) {
      this.dieParent.traverse((child) => {
        if (child.material && child.material.opacity !== undefined) {
          const distanceToTargetOpacity = Math.abs(
            child.material.opacity - this.targetOpacity
          );
          if (distanceToTargetOpacity > 0.01) {
            child.material.opacity = THREE.MathUtils.lerp(
              child.material.opacity,
              this.targetOpacity,
              0.1
            );
            child.material.transparent = true;
          }
        }
      });
    } else {
      console.warn("Die parent not initialized yet.");
    }
  }

  async roll() {
    for (let i = 0; i < 20; i++) {
      const num = this.generateNumber();
      await delayAndAWait(() => {
        this.updateNumberText(num);
      }, 50);
    }
    this.number = this.generateNumber();
    this.highlightResult(this.number);
    return this.number + (parseInt(this.player.modifier, 10) || 0);
  }

  delete() {
    this.markForDeletion = true;
    this.controller.dieManager.unregisterDie(this);

    if (this.dieParent) this.controller.scene.remove(this.dieParent);
    for (const mesh of [this.dieMesh, this.nameMesh, this.numberMesh]) {
      if (!mesh) continue;
      mesh.geometry.dispose();
      if (mesh !== this.numberMesh) mesh.material.map.dispose();
      mesh.material.dispose();
    }
    this.textures.forEach((texture) => texture.dispose());
    this.dieParent = null;
  }

  generateNumber() {
    const randomNumber = parseInt(Math.floor(Math.random() * 20) + 1);
    this.updateNumberText(randomNumber);
    return randomNumber;
  }

  async createCompleteDie() {
    this.dieParent = new THREE.Object3D();
    this.dieParent.userData.renderRole = "dice";

    await this.createDieMesh();
    await this.createNameMesh();
    await this.createNumberMesh(Math.floor(Math.random() * 20) + 1);

    this.dieParent.add(this.dieMesh);
    this.dieParent.add(this.nameMesh);
    this.dieParent.add(this.numberMesh);

    this.nameMesh.position.set(0, 1.8, 0.2);
    this.dieMesh.position.set(0, 0, 0);
    this.numberMesh.position.set(0, 0, -0.1);

    this.dieParent.name = "die-parent";
  }

  async createNumberMesh(number) {
    const texture = this.textures[number - 1];
    this.numberMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2, 2),

      new THREE.MeshStandardMaterial({
        map: texture,
        transparent: true,
        emissive: new THREE.Color(YELLOW_ACCENT),
        emissiveIntensity: 1,
        side: THREE.DoubleSide,
      })
    );

    this.numberMesh.rotation.x = -Math.PI;
  }

  async createDieMesh() {
    const texture = await this.controller.loadTexture(
      new URL("../../assets/models/textures/d20-inverted.png", import.meta.url).href
    );
    this.dieMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(2.8, 2.8, 2.8),
      new THREE.MeshBasicMaterial({
        map: texture,
        transparent: true,
        side: THREE.DoubleSide,
      })
    );

    this.dieMesh.rotation.x = -Math.PI;
  }

  createNameTexture() {
    const texture = this.textRenderer.createTextTexture(
      this.player.name,
      new THREE.Vector3(4, 1, 4),
      1024,
      250,
      '"Jacquard 12"',
      "#00000000",
      "#1a1008"
    );

    texture.flipX = true;
    texture.flipY = false; // Flip the texture vertically
    texture.needsUpdate = true; // Ensure the texture is updated
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(-1, -1); // Adjust the repeat if necessary
    texture.rotation = Math.PI; // Rotate the texture by 180 degrees
    texture.colorSpace = THREE.SRGBColorSpace; // Ensure the texture uses sRGB color space

    return texture;
  }

  updateName() {
    this.nameMesh.material.map.dispose();
    this.nameMesh.material.map = this.createNameTexture();
  }

  updateColor() {
    const { color } = this.player;
    // The legacy numeric default uses the original, untinted die texture.
    this.dieMesh.material.color.set(color === 0xff00ff ? 0xffffff : color);
  }

  createNameMesh() {
    this.nameMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(4, 1, 4),
      new THREE.MeshBasicMaterial({
        map: this.createNameTexture(),
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );

    this.nameMesh.userData.renderRole = "label";
    this.nameMesh.rotation.x = -Math.PI;
  }

  setPosition(position) {
    if (this.dieParent) {
      this.dieParent.position.set(position.x, position.y, position.z);
    } else {
      console.warn("Die parent not initialized yet.");
    }
  }

  updateNumberText(number) {
    if (!this.dieParent) {
      console.warn("Die parent not initialized yet.");
      return;
    }
    this.numberMesh.material.map = this.textures[number - 1];
  }

  highlightResult(number) {
    if (number === 20) {
      this.numberMesh.material.emissive.setHex(0xa6c17d);
    } else if (number === 1) {
      this.numberMesh.material.emissive.setHex(0xe17e67);
    } else {
      this.numberMesh.material.emissive.set(YELLOW_ACCENT);
    }
  }

  update() {
    if (this.dieParent) {
      this.dieParent.lookAt(this.controller.cameraController.camera.position);
      this.dieParent.quaternion.copy(
        this.controller.cameraController.camera.quaternion
      );
      this.lerpOpacity(); // Rotate the die parent for a spinning effect
    } else if (!this.markForDeletion) {
      console.warn("Die parent not initialized yet.");
    }
  }
}
