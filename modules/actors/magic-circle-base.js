import * as THREE from "three";
import { Line2 } from "three/addons/lines/Line2.js";
import { LineMaterial } from "three/addons/lines/LineMaterial.js";
import { LineGeometry } from "three/addons/lines/LineGeometry.js";
import { ALTAR_SURFACE_Y } from "../lib/altar-surface.js";
import { YELLOW_ACCENT } from "../lib/rendering-palette.js";

const RUNES = [
  "ᚠ",
  "ᚢ",
  "ᚦ",
  "ᚨ",
  "ᚱ",
  "ᚲ",
  "ᚷ",
  "ᚹ",
  "ᚺ",
  "ᚾ",
  "ᛁ",
  "ᛃ",
  "ᛈ",
  "ᛇ",
  "ᛉ",
  "ᛊ",
];

const COLORS = {
  circle: YELLOW_ACCENT,
  star: 0xff8a30,
  ring: 0xfcad27,
  glyph: 0x65ff99,
};

const SCORCH_SIZE = 10;

export class MagicCircleBase {
  constructor(controller) {
    this.controller = controller;
    this.group = new THREE.Group();
    this.glyphItems = [];
    this.clock = new THREE.Clock();

    // fade state
    this.fade = 0;
    this.targetFade = 0;

    this.baseYPosition = ALTAR_SURFACE_Y + 0.05;

    // add our group
    controller.scene.add(this.group);

    // build everything
    this.init();

    controller.registerRenderAction("MagicCircleFade", /*order=*/ 1, () =>
      this.update()
    );
  }

  init() {
    this.createScorchMark();
    this.makeLineMats();
    this.addPentagramWithCircles(this.group, 4, 0.5, 512);
    this.buildVFX(this.group, 4, 3);
    this.scorchMaterial.map.needsUpdate = true;
  }

  // fade controls
  show() {
    this.impactAt = this.clock.getElapsedTime();
    this.targetFade = 1;
  }
  hide() {
    this.targetFade = 0;
  }

  update() {
    this.fade += (this.targetFade - this.fade) * 0.17;
    this.scorchMaterial.opacity = this.fade;
    const age = this.clock.getElapsedTime() - (this.impactAt ?? 0);
    const heat = 1 - THREE.MathUtils.smoothstep(age, 0.4, 1.8);
    for (const mat of [this.circleMat, this.starMat, this.ringMat]) {
      mat.opacity = this.fade * (0.008 + 0.992 * heat);
    }
    for (const { mesh } of this.glyphItems) {
      mesh.material.opacity = this.fade;
    }
  }

  createScorchMark() {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 512;
    const ctx = canvas.getContext("2d");
    const center = canvas.width / 2;
    const impact = ctx.createRadialGradient(center, center, 0, center, center, 52);
    impact.addColorStop(0, "#100a08");
    impact.addColorStop(0.35, "#24140ed9");
    impact.addColorStop(1, "#28140d00");
    ctx.fillStyle = impact;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.lineJoin = "round";
    ctx.lineCap = "round";

    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    this.scorchMaterial = new THREE.MeshBasicMaterial({
      map,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const mark = new THREE.Mesh(new THREE.PlaneGeometry(SCORCH_SIZE, SCORCH_SIZE), this.scorchMaterial);
    mark.rotation.x = -Math.PI / 2;
    mark.position.y = this.baseYPosition;
    mark.renderOrder = -1;
    mark.userData.excludeFromBloom = true;
    this.group.add(mark);
  }

  makeLineMaterial(color, linewidth) {
    const mat = new LineMaterial({
      color: new THREE.Color(color).multiplyScalar(4),
      linewidth,
      transparent: true,
      depthWrite: false,
      opacity: 0,
      blending: THREE.AdditiveBlending,
    });
    mat.resolution.set(window.innerWidth, window.innerHeight);
    return mat;
  }

  addScorchedLine(parent, points, mat) {
    const geo = new LineGeometry();
    geo.setPositions(points);
    parent.add(new Line2(geo, mat));

    const canvas = this.scorchMaterial.map.image;
    const ctx = canvas.getContext("2d");
    const center = canvas.width / 2;
    const scale = canvas.width / SCORCH_SIZE;
    ctx.beginPath();
    ctx.moveTo(center + points[0] * scale, center + points[2] * scale);
    for (let i = 3; i < points.length; i += 3) {
      ctx.lineTo(center + points[i] * scale, center + points[i + 2] * scale);
    }
    ctx.lineWidth = Math.min(26, mat.linewidth * 6.5);
    ctx.strokeStyle = "#41271ca0";
    ctx.shadowColor = "#25140de0";
    ctx.shadowBlur = 12;
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.lineWidth *= 0.6;
    ctx.strokeStyle = "#170d09f5";
    ctx.stroke();
  }

  makeLineMats() {
    this.circleMat = this.makeLineMaterial(COLORS.circle, 5);
    this.starMat = this.makeLineMaterial(COLORS.star, 4);
    this.ringMat = this.makeLineMaterial(COLORS.ring, 3);
  }

  addPentagramWithCircles(parent, R, rSmall, segs) {
    this.circleRadius = R;

    // 1) Outer circle
    const outer = [];
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      outer.push(R * Math.cos(a), this.baseYPosition, R * Math.sin(a));
    }
    this.addScorchedLine(parent, outer, this.circleMat);

    // 2) Pentagram
    const tips = [];
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + Math.PI / 2;
      tips.push(
        new THREE.Vector3(R * Math.cos(a), this.baseYPosition, R * Math.sin(a))
      );
    }
    const order = [0, 2, 4, 1, 3, 0],
      star = [];
    order.forEach((i) => {
      const v = tips[i];
      star.push(v.x, this.baseYPosition, v.z);
    });
    this.addScorchedLine(parent, star, this.starMat);

    // 3) Small rings
    const ringSegs = Math.floor(segs / 4);
    tips.forEach((v) => {
      const ring = [];
      for (let j = 0; j <= ringSegs; j++) {
        const t = (j / ringSegs) * Math.PI * 2;
        ring.push(
          v.x + rSmall * Math.cos(t),
          this.baseYPosition,
          v.z + rSmall * Math.sin(t)
        );
      }
      this.addScorchedLine(parent, ring, this.ringMat);
    });
  }

  buildVFX(parent, R, ringCount) {
    const group = new THREE.Group();
    const h = this.baseYPosition,
      segs = 256,
      denom = ringCount + 1;
    parent.add(group);

    // outline circles
    for (let i = 1; i <= ringCount; i++) {
      const r = R * (i / denom),
        pts = [];
      for (let j = 0; j <= segs; j++) {
        const a = (j / segs) * Math.PI * 2;
        pts.push(r * Math.cos(a), h, r * Math.sin(a));
      }
      this.addScorchedLine(group, pts, this.ringMat);
    }

    // glyph rings
    const hex = COLORS.glyph.toString(16).padStart(6, "0");
    const css = `#${hex}`;
    for (let i = 1; i <= denom; i++) {
      if (i === 1 || i === denom) continue; // skip first and last
      const r = R * ((i - 0.5) / denom);
      RUNES.forEach((ch, idx) => {
        const c = document.createElement("canvas");
        c.width = c.height = 128;
        const ctx = c.getContext("2d");
        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;

        const mat = new THREE.MeshBasicMaterial({
          map: tex,
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          opacity: 0,
        });

        const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
        m.rotation.x = -Math.PI / 2;
        m.renderOrder = 1;
        m.userData.excludeFromBloom = true;
        const a = (idx / RUNES.length) * Math.PI * 2;
        m.position.set(Math.cos(a) * r, h + 0.02, Math.sin(a) * r);
        group.add(m);
        this.glyphItems.push({ mesh: m, ctx, tex, char: ch });
      });
    }

    this._updateGlyphTextures(css);
  }

  _updateGlyphTextures(css) {
    this.glyphItems.forEach(({ ctx, tex, char }) => {
      const s = ctx.canvas.width;
      ctx.clearRect(0, 0, s, s);
      ctx.fillStyle = css;
      ctx.strokeStyle = "#07351f";
      ctx.lineWidth = 10;
      ctx.lineJoin = "round";
      ctx.font = "bold 80px serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.strokeText(char, s / 2, s / 2);
      ctx.fillText(char, s / 2, s / 2);
      tex.needsUpdate = true;
    });
  }
}
