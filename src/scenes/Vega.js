import * as THREE from 'three';
import { Physics } from '../engine/Physics.js';
import { Smash } from '../props/Smash.js';
import { Space, OKAARA } from './Space.js';

// The Vega system (Part Nine, `vega`): open space at the system's edge, where the Corps comes out of the jump. Ours, on the
// comics' pact (the Guardians stayed out of the Vega system, and the orange light stayed in it): Okaara ahead to the north
// (-Z) under Vega's blue-white light, and across the way in, the Guardians' markers of the pact, a line of colossal pylons
// dark for billions of years, a ring of their light gone dim at each crown. No ground anywhere: Hal flies all of it. The
// Corps comes in from the south (+Z) through the line (z = MARKERS.z).
const V = (x, y, z) => new THREE.Vector3(x, y, z);
// Okaara as Space draws it from orbit, pushed out (as scenes/Lane.js does Korugar)
const OK_SCALE = 3.2;
// (a gap down the middle, x = 0, where the Corps comes through: with one there the way in flew into it; as wide as Okaara
// is seen across from the way in, so the two either side of it frame the planet)
export const MARKERS = { z: -70, xs: [-265, -165, -65, 65, 165, 265], h: 74, w: 7 };
export const ARRIVE = V(0, 6, 140);

let seed = 23;
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

export class Vega {
  constructor({ engine }) {
    this.engine = engine;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x000000);
    this.physics = new Physics();
    this.physics.world.gravity = { x: 0, y: 0, z: 0 };
    this.interactables = [];
    this.updaters = [];
    this.time = { value: 0 };
  }

  build() {
    const s = this.scene;
    s.userData.exposure = 1.0;
    s.userData.near = 0.1;
    s.userData.far = 9000;
    s.environment = this.engine.envMap;
    s.environmentIntensity = 0.16;
    const before = s.children.length;
    Space.prototype.buildBackdrop.call(this);
    this.sky = s.children[before];
    Space.prototype.buildOkaara.call(this);
    const k = this.okaara;
    k.scale.setScalar(OK_SCALE);
    const sun = k.children.find((c) => c.geometry?.type === 'SphereGeometry' && c.geometry.parameters.radius === 90);
    sun?.position.copy(this.oSun).multiplyScalar(4400 / OK_SCALE);
    this.planetAt = OKAARA.center.clone().multiplyScalar(OK_SCALE);
    this.planetR = OKAARA.radius * OK_SCALE;
    // Vega's light, hard and blue-white; a warm bounce off the planet; the galaxy's cool fill
    this.key = new THREE.DirectionalLight(0xe2ecff, 2.3);
    this.key.position.copy(this.oSun).multiplyScalar(100);
    this.rim = new THREE.DirectionalLight(0xd08040, 0.45);
    this.rim.position.copy(this.planetAt).normalize().multiplyScalar(100);
    this.hemi = new THREE.HemisphereLight(0x222a3e, 0x140c06, 0.42);
    s.add(this.key, this.key.target, this.rim, this.rim.target, this.hemi);
    this.smash = new Smash(this.physics, s);
    this.smash.bits.gravity = 0;
    this.smash.water.gravity = 0;
    this.buildMarkers();
    this.buildDust();
    return this;
  }

  // The pact's markers: each a tall dark pylon of the Guardians' make, tapering, banded, its crown a ring of their light
  // (dim, flickering: `markerLight(k)`), one of them broken off halfway. Boxes for colliders.
  buildMarkers() {
    const s = this.scene, M = MARKERS;
    const metal = new THREE.MeshStandardMaterial({ color: 0x23262b, roughness: 0.55, metalness: 0.7 });
    const band = new THREE.MeshStandardMaterial({ color: 0x3a4048, roughness: 0.4, metalness: 0.8 });
    this.ringMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.1, 0.8, 0.32), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false });
    this.markers = [];
    M.xs.forEach((x, i) => {
      const g = new THREE.Group(), broken = i === 4, h = broken ? M.h * 0.55 : M.h;
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(M.w * 0.32, M.w * 0.5, h, 8, 1), metal);
      shaft.position.y = h / 2;
      g.add(shaft);
      for (let b = 0; b < 4; b++) {
        const y = h * (0.15 + 0.22 * b);
        if (y > h - 2) continue;
        const r = M.w * (0.5 - 0.18 * (y / h)) + 0.25;
        const ring = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1.4, 8, 1), band);
        ring.position.y = y;
        g.add(ring);
      }
      if (!broken) {
        const crown = new THREE.Mesh(new THREE.TorusGeometry(M.w * 0.9, 0.35, 8, 40), this.ringMat);
        crown.position.y = h + 3;
        crown.rotation.x = Math.PI / 2;
        g.add(crown);
        const cap = new THREE.Mesh(new THREE.ConeGeometry(M.w * 0.32, 4, 8), metal);
        cap.position.y = h + 2;
        g.add(cap);
      } else {
        // (its top end ragged: a few shards)
        for (let k = 0; k < 4; k++) {
          const sh = new THREE.Mesh(new THREE.TetrahedronGeometry(1.6 + rnd() * 1.4), metal);
          sh.position.set((rnd() - 0.5) * 3, h + rnd() * 1.5, (rnd() - 0.5) * 3);
          sh.rotation.set(rnd() * 6, rnd() * 6, rnd() * 6);
          g.add(sh);
        }
      }
      g.position.set(x, -h * 0.45, M.z);
      g.rotation.y = rnd() * 6.28;
      g.traverse((o) => { if (o.isMesh) { o.castShadow = o.material !== this.ringMat; o.receiveShadow = true; } });
      s.add(g);
      // (a box round the shaft: nothing flies through one)
      const box = new THREE.Mesh(new THREE.BoxGeometry(M.w * 0.8, h, M.w * 0.8));
      box.position.set(x, -h * 0.45 + h / 2, M.z);
      box.visible = false;
      s.add(box);
      this.smash.solid(box, { stuff: 'metal', shrink: 1 });
      this.markers.push({ g, x, top: -h * 0.45 + h + 3, broken });
    });
  }

  // the markers' crowns: how lit (0 dead, 1 their old light), flickering
  markerLight(k) { this.ringMat.opacity = 0.08 + 0.55 * k; }

  buildDust(count = 700) {
    const geo = new THREE.BufferGeometry();
    this.dustPos = new Float32Array(count * 3).map(() => (Math.random() - 0.5) * 80);
    geo.setAttribute('position', new THREE.BufferAttribute(this.dustPos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
    this.dust = new THREE.Points(geo, new THREE.PointsMaterial({ color: new THREE.Color(0.62, 0.6, 0.58), size: 0.05, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.dust.frustumCulled = false;
    this.scene.add(this.dust);
  }

  airBounds() {
    return { ground: () => -1e5, floor: () => -1e5, canLand: () => false, center: V(0, 0, -150), radius: 1e5, ceiling: 1e5 };
  }

  update(dt, t, camera) {
    this.physics.step(dt);
    this.smash.update(dt, t, camera, this.engine.renderer);
    this.time.value = t;
    this.sky.position.copy(camera.position);
    const p = this.dustPos, c = camera.position;
    for (let i = 0; i < p.length; i += 3) for (let k = 0; k < 3; k++) {
      const rel = p[i + k] - c.getComponent(k);
      if (rel > 40) p[i + k] -= 80; else if (rel < -40) p[i + k] += 80;
    }
    this.dust.geometry.attributes.position.needsUpdate = true;
    for (const u of this.updaters) u(dt, t);
  }

  dispose() {
    this.physics.dispose();
    this.scene.traverse((o) => { if (o.isMesh || o.isPoints || o.isSprite) o.geometry?.dispose?.(); });
  }
}

// (Space's atmosphere shell, for its Okaara)
Vega.prototype.atmosphere = Space.prototype.atmosphere;
