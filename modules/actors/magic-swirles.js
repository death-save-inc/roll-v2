import * as THREE from "three";
import { SimplexNoise } from "three/examples/jsm/math/SimplexNoise.js";
import { ALTAR_SURFACE_Y } from "../lib/altar-surface.js";

const STRIKE_DURATION = 0.48;
const FLASH_DURATION = 0.55;
const BOLT_SEGMENTS = 96;
const BOLT_SIDES = 8;

class LightningCurve extends THREE.Curve {
  constructor(height, angle, spread) {
    super();
    this.height = height;
    this.angle = angle;
    this.spread = spread;
    this.noise = new SimplexNoise();
  }

  getPoint(progress, target = new THREE.Vector3()) {
    const height = 1 - progress;
    const radius = this.spread * height;
    const jitter = Math.min(1, height * 8) * 0.58;
    const x = Math.cos(this.angle) * radius;
    const z = Math.sin(this.angle) * radius;
    return target.set(
      x + this.noise.noise3d(x, progress * 18, 0) * jitter,
      this.height * height,
      z + this.noise.noise3d(z, progress * 18, 17) * jitter
    );
  }
}

export class MagicSwirles {
  constructor(controller) {
    this.vfx = new THREE.Group();
    this.vfx.position.y = ALTAR_SURFACE_Y + 0.07;
    this.vfx.visible = false;
    controller.scene.add(this.vfx);
    this.clock = new THREE.Clock();

    this.pointlight = new THREE.PointLight(0xa6ffba, 0);
    this.pointlight.position.set(0, 3.2, 0);
    this.pointlight.castShadow = true;
    this.vfx.add(this.pointlight);

    this.bolts = [
      { height: 13, angle: 0, spread: 1.6, radius: 0.07, color: 0xc8ffd0, brightness: 2.5 },
      { height: 10, angle: 2.1, spread: 3.8, radius: 0.035, color: 0x51f9a0, brightness: 1.7 },
      { height: 9, angle: 4.2, spread: 3.4, radius: 0.035, color: 0x51f9a0, brightness: 1.7 },
    ].map(({ height, angle, spread, radius, color, brightness }) => {
      const curve = new LightningCurve(height, angle, spread);
      const geometry = new THREE.TubeGeometry(curve, BOLT_SEGMENTS, radius, BOLT_SIDES, false);
      const material = new THREE.MeshBasicMaterial({
        color: new THREE.Color(color).multiplyScalar(brightness),
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geometry, material);
      this.vfx.add(mesh);
      return mesh;
    });

    controller.registerRenderAction("spellLightning", 5, () => this.update());
  }

  show() {
    this.hide();
    this.startedAt = this.clock.getElapsedTime();
    this.impactAt = null;
    this.vfx.rotation.y = Math.random() * Math.PI * 2;
    this.vfx.visible = true;

    for (const bolt of this.bolts) {
      bolt.geometry.setDrawRange(0, 0);
      bolt.material.opacity = 1;
      bolt.visible = true;
    }

    return new Promise(resolve => {
      this.resolveImpact = resolve;
    });
  }

  hide() {
    this.resolveImpact?.(false);
    this.resolveImpact = null;
    this.pointlight.intensity = 0;
    this.vfx.visible = false;
  }

  update() {
    if (!this.vfx.visible) return;
    const now = this.clock.getElapsedTime();

    if (this.impactAt === null) {
      const progress = Math.min(1, (now - this.startedAt) / STRIKE_DURATION);
      const segments = Math.floor(progress ** 1.5 * BOLT_SEGMENTS);
      for (const bolt of this.bolts) {
        bolt.geometry.setDrawRange(0, segments * BOLT_SIDES * 6);
      }
      if (progress < 1) return;

      this.impactAt = now;
      this.resolveImpact(true);
      this.resolveImpact = null;
    }

    const age = now - this.impactAt;
    const flash = 1 - THREE.MathUtils.smoothstep(age, 0, FLASH_DURATION);
    this.pointlight.intensity = 105 * flash ** 2;
    for (const bolt of this.bolts) {
      bolt.material.opacity = 1 - THREE.MathUtils.smoothstep(age, 0.035, 0.18);
      bolt.visible = bolt.material.opacity > 0;
    }
    if (age >= FLASH_DURATION) this.hide();
  }
}
