import * as THREE from 'three';
import { Physics } from '../engine/Physics.js';
import { piece, hasProp } from '../props/Props.js';
import { Smash } from '../props/Smash.js';
import { Space, KORUGAR } from './Space.js';

// The lane to Korugar (Part Nine, `convoy`): open space in Sector 1417, where the escort drops out of the jump a few
// hours short of Korugar. Ours. Korugar ahead to the north (-Z), lit by its white-gold sun, the galaxy's band behind;
// the rubble of a broken moon drifting across the lane, rocks big enough to take cover behind and small ones loose to
// throw. No ground anywhere: Hal flies all of it. The convoy comes in from the south along the lane's line (x = 0).
// (The sky, the planet and its sun are Space's, scenes/Space.js, built here on their own.)
const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const LANE_PROPS = ['rocks'];
// Korugar as Space draws it from orbit, pushed out so the fight's few hundred metres don't move it about
const KOR_SCALE = 3.2;

let seed = 61;
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

export class Lane {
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
    // the sky and Korugar (Space's own builders, on this scene)
    const before = s.children.length;
    Space.prototype.buildBackdrop.call(this);
    this.sky = s.children[before];
    Space.prototype.buildKorugar.call(this);
    const k = this.korugar;
    k.scale.setScalar(KOR_SCALE);
    // (its sun kept inside the sky: in the group's frame, scaled with it)
    const sun = k.children.find((c) => c.geometry?.type === 'SphereGeometry' && c.geometry.parameters.radius === 70);
    sun?.position.copy(this.kSun).multiplyScalar(4400 / KOR_SCALE);
    this.planetAt = KORUGAR.center.clone().multiplyScalar(KOR_SCALE);
    this.planetR = KORUGAR.radius * KOR_SCALE;
    // its sun's light; a cool fill from the galaxy behind; the planet's own warm light from below and ahead
    this.key = new THREE.DirectionalLight(0xffe6c0, 2.1);
    this.key.position.copy(this.kSun).multiplyScalar(100);
    this.rim = new THREE.DirectionalLight(0xd08a50, 0.5);
    this.rim.position.copy(this.planetAt).normalize().multiplyScalar(100);
    this.hemi = new THREE.HemisphereLight(0x22283a, 0x120c08, 0.42);
    s.add(this.key, this.key.target, this.rim, this.rim.target, this.hemi);
    this.smash = new Smash(this.physics, s);
    this.smash.bits.gravity = 0; // (chips in space drift)
    this.smash.water.gravity = 0;
    this.rock = new THREE.MeshStandardMaterial({ color: 0x3a3430, roughness: 0.9, metalness: 0.03 });
    this.rockDark = new THREE.MeshStandardMaterial({ color: 0x241f1c, roughness: 0.92, metalness: 0.03 });
    this.buildRubble();
    this.buildDust();
    return this;
  }

  // The broken moon: big rocks in a loose band across the lane (east to west, a little below the line) and round its
  // edges, none within 30 m of the convoy's way; small ones loose among them, drifting and turning.
  buildRubble() {
    const s = this.scene;
    this.rocks = [];
    this.loose = [];
    if (!hasProp('rocks')) return;
    const names = [2, 3, 4, 5, 6, 7, 8, 9].map((n) => new RegExp(`^Object_${n}$`));
    const big = (at, scale, i) => {
      const g = new THREE.Group(), rk = piece('rocks', names[i % names.length], { root: true });
      rk.traverse((m) => { if (m.isMesh) { m.material = i % 3 ? this.rock : this.rockDark; m.castShadow = m.receiveShadow = true; } });
      g.add(rk);
      g.position.copy(at);
      g.rotation.set(rnd() * 6.28, rnd() * 6.28, rnd() * 6.28);
      g.scale.setScalar(scale);
      s.add(g);
      this.smash.solid(g, { stuff: 'stone', mesh: true });
      this.rocks.push({ at: at.clone(), r: scale * 0.9 });
    };
    for (let i = 0; i < 40; i++) {
      const x = (rnd() - 0.5) * 520, side = Math.sign(x) || 1;
      const at = V(Math.abs(x) < 34 ? side * (34 + rnd() * 30) : x, -24 + (rnd() - 0.5) * 70, -140 + (rnd() - 0.5) * 220);
      big(at, 4 + rnd() * rnd() * 16, i);
    }
    for (let i = 0; i < 60; i++) {
      const at = V((rnd() - 0.5) * 260, -10 + (rnd() - 0.5) * 60, -120 + (rnd() - 0.5) * 200);
      if (Math.abs(at.x) < 12 && Math.abs(at.y) < 12) at.x += Math.sign(at.x || 1) * 14;
      const rk = piece('rocks', names[i % names.length], { root: true });
      rk.traverse((m) => { if (m.isMesh) { m.material = i % 2 ? this.rock : this.rockDark; m.castShadow = true; } });
      const sc = 0.35 + rnd() * 0.9;
      rk.scale.multiplyScalar(sc);
      rk.position.copy(at);
      rk.rotation.set(rnd() * 6.28, rnd() * 6.28, rnd() * 6.28);
      s.add(rk);
      const it = this.smash.add(rk, { kind: 'loose', mass: 900 * sc * sc * sc, stuff: 'stone', glass: false, shrink: 0.8 });
      it.body.setLinearDamping(0.02);
      it.body.setAngularDamping(0.02);
      it.body.setLinvel({ x: (rnd() - 0.5) * 0.6, y: (rnd() - 0.5) * 0.3, z: (rnd() - 0.5) * 0.6 }, true);
      it.body.setAngvel({ x: (rnd() - 0.5) * 0.3, y: (rnd() - 0.5) * 0.3, z: (rnd() - 0.5) * 0.3 }, true);
      this.loose.push(it);
    }
  }

  // dust motes round the camera, to sell speed against the far sky
  buildDust(count = 700) {
    const geo = new THREE.BufferGeometry();
    this.dustPos = new Float32Array(count * 3).map(() => (Math.random() - 0.5) * 80);
    geo.setAttribute('position', new THREE.BufferAttribute(this.dustPos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
    this.dust = new THREE.Points(geo, new THREE.PointsMaterial({ color: new THREE.Color(0.6, 0.6, 0.62), size: 0.05, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.dust.frustumCulled = false;
    this.scene.add(this.dust);
  }

  // nowhere to land: the ring keeps him flying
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

// (Space's atmosphere shell, for its Korugar)
Lane.prototype.atmosphere = Space.prototype.atmosphere;
