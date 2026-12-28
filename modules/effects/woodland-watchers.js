import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const sightings = [
    { x: 14.5, z: 18.5, stride: -2.3, scale: 1, eyes: 0xffaa52 },
    { x: -17, z: 23, stride: 2.6, scale: 1.18, eyes: 0xcdf9a7 },
    { x: 0, z: 31, stride: 1.5, scale: 1.36, eyes: 0xff724e },
];
const sightingDuration = 5.4;

function makeSilhouette() {
    const pieces = [];
    function piece(geometry, x, y, z, scale, tilt = 0) {
        geometry.scale(...scale);
        geometry.rotateZ(tilt);
        geometry.translate(x, y, z);
        pieces.push(geometry.index ? geometry.toNonIndexed() : geometry);
        if (geometry.index) geometry.dispose();
    }

    piece(new THREE.IcosahedronGeometry(1, 0), 0, 3.6, 0, [1.32, 1.48, 0.72]);
    piece(new THREE.IcosahedronGeometry(1, 0), 0, 4.77, 0.3, [0.76, 0.73, 0.59]);
    for (const side of [-1, 1]) {
        piece(new THREE.ConeGeometry(0.35, 1.38, 4), side * 0.59, 5.32, 0.22, [1, 1, 1], -side * 0.43);
        piece(new THREE.IcosahedronGeometry(1, 0), side * 1.22, 3.15, 0.05, [0.45, 1.42, 0.45], side * 0.36);
        piece(new THREE.IcosahedronGeometry(1, 0), side * 0.49, 1.56, 0, [0.46, 1.68, 0.49], side * 0.14);
    }
    const silhouette = mergeGeometries(pieces);
    for (const piece of pieces) piece.dispose();
    return silhouette;
}

export class WoodlandWatchers {
    constructor(scene, atmosphere) {
        this.group = new THREE.Group();
        this.group.name = "Woodland watchers";
        const silhouette = makeSilhouette();
        const eyeShape = new THREE.SphereGeometry(1, 6, 4);
        this.watchers = sightings.map(sighting => {
            const root = new THREE.Group();
            root.name = "Woodland silhouette";
            root.scale.setScalar(sighting.scale);
            root.visible = false;
            const body = new THREE.Mesh(silhouette, new THREE.MeshBasicMaterial({
                color: 0x090d14,
                alphaHash: true,
            }));
            const eyeMaterial = new THREE.MeshBasicMaterial({ color: sighting.eyes });
            const eyeColor = eyeMaterial.color.clone();
            const eyes = new THREE.Group();
            eyes.position.set(0, 4.82, 0.825);
            for (const side of [-1, 1]) {
                const eye = new THREE.Mesh(eyeShape, eyeMaterial);
                eye.position.x = side * 0.28;
                eye.scale.set(0.14, 0.088, 0.076);
                eye.rotation.z = side * 0.24;
                eyes.add(eye);
            }
            root.add(body, eyes);
            this.group.add(root);
            return { ...sighting, root, body, eyes, eyeMaterial, eyeColor };
        });

        atmosphere.addFog(this.group);
        scene.add(this.group);
        this.active = -1;
        this.nextSighting = 3.5;
    }

    update(time) {
        this.startedAt ??= time;
        const elapsed = time - this.startedAt;
        if (this.active < 0 && elapsed < this.nextSighting) return;

        if (this.active < 0) {
            this.lastSighting = this.lastSighting === undefined
                ? 0
                : (this.lastSighting + 1 + Math.floor(Math.random() * (this.watchers.length - 1))) % this.watchers.length;
            this.active = this.lastSighting;
            this.sightingStartedAt = elapsed;
        }

        const watcher = this.watchers[this.active];
        const age = elapsed - this.sightingStartedAt;
        if (age >= sightingDuration) {
            watcher.root.visible = false;
            this.active = -1;
            this.nextSighting = elapsed + THREE.MathUtils.randFloat(7, 13);
            return;
        }

        const presence = THREE.MathUtils.smoothstep(age, 0.1, 1.3)
            * (1 - THREE.MathUtils.smoothstep(age, 3.7, sightingDuration));
        const travel = THREE.MathUtils.smoothstep(age, 0, sightingDuration);
        const blink = THREE.MathUtils.smoothstep(Math.abs(age - 2.8), 0.045, 0.17);
        const { root, body, eyes, eyeMaterial, eyeColor } = watcher;
        root.visible = presence > 0;
        root.position.set(watcher.x + travel * watcher.stride, 0.16 + 0.09 * Math.sin(age * 3), watcher.z);
        root.lookAt(0, root.position.y, -7);
        root.rotateZ(0.045 * Math.sin(age * 1.6));
        body.material.opacity = presence;
        eyes.visible = presence > 0.14 && blink > 0.05;
        eyes.scale.y = 0.65 + 0.35 * blink;
        eyeMaterial.color.copy(eyeColor).multiplyScalar(5.5 * presence * blink);
    }
}
