import * as THREE from 'three';
import { Physics } from '../engine/Physics.js';
import { createSky } from '../fx/Sky.js';
import { pbrMaterial } from '../fx/Textures.js';
import { prop, hasProp } from '../props/Props.js';
import { Smash } from '../props/Smash.js';
import { powerBattery } from './Battery.js';

// Ryut, Sector 666 (Part Nine's sting): the comics' (the prelude to Blackest Night) dead world where Ash and Saarek
// find the Black Central Battery, in the sector the Manhunters emptied. Ours: a plain of grey ash under a black sky,
// cliffs of black rock round it, the dead Manhunters lying where they fell, and in a crater in its middle the battery,
// sunk to its globe in the ash, its lens to the south. North is -Z.
const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const RYUT_PROPS = ['cliff', 'rocks', 'stel'];
export const CRATER = { x: 0, z: -20, r: 16, depth: 4.5 };
export const BATTERY_SCALE = 0.034;
export const BATTERY_R = 75 * BATTERY_SCALE; // (its globe's radius: 2.6 m)
export const BATTERY_AT = V(CRATER.x, -CRATER.depth + BATTERY_R * 0.55, CRATER.z - 2); // the globe's middle, sunk in the floor
// where a hand on its lens goes: its front, at the middle
export const LENS_AT = BATTERY_AT.clone().add(V(0.2, 0.15, BATTERY_R * 0.97));
export const ARRIVE = V(0, 0, 4); // where they come down, by the crater's rim
const SIZE = 900;

let seed = 666;
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
function noise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz, u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz), b = hash(ix + 1, iz), c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
// the ground: the plain's low swells, the crater (its rim raised, its floor flat), rising toward the cliffs far out
export function ryutGround(x, z) {
  const d = Math.hypot(x - CRATER.x, z - CRATER.z), r = CRATER.r;
  const crater = -CRATER.depth * (1 - smooth(r * 0.55, r, d)) + 1.4 * Math.exp(-((d - r) ** 2) / 18);
  const far = smooth(160, 380, Math.hypot(x, z));
  const n = noise(x * 0.02, z * 0.02) * 1.6 + noise(x * 0.07 + 3, z * 0.07) * 0.4;
  return crater + n * (0.4 + 0.6 * smooth(r, r + 30, d)) + far * (10 + noise(x * 0.01, z * 0.01) * 30);
}

export class Ryut {
  constructor({ engine }) {
    this.engine = engine;
    this.scene = new THREE.Scene();
    this.physics = new Physics();
    this.interactables = [];
    this.updaters = [];
    this.time = { value: 0 };
  }

  build() {
    const s = this.scene;
    s.fog = new THREE.FogExp2(0x24212a, 0.0045);
    s.environment = this.engine.envMap;
    s.environmentIntensity = 0.16;
    s.userData.exposure = 1.2;
    s.userData.far = 1600;
    s.userData.near = 0.1;
    this.sky = createSky('ryut', 800);
    s.add(this.sky);
    const sunDir = this.sky.userData.uniforms.uSunDir.value;
    this.hemi = new THREE.HemisphereLight(0x5a586c, 0x1a171c, 1.1);
    s.add(this.hemi);
    const sun = (this.sun = new THREE.DirectionalLight(0xc8ccd8, 1.7));
    sun.position.copy(sunDir).multiplyScalar(150);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -50, right: 50, top: 50, bottom: -50, near: 1, far: 400 });
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.05;
    sun.shadow.radius = 2;
    s.add(sun, sun.target);
    this.smash = new Smash(this.physics, s);
    this.buildGround();
    this.buildCliffs();
    this.buildRocks();
    this.buildDead();
    this.buildBattery();
    return this;
  }

  buildGround() {
    const n = 260, geo = new THREE.PlaneGeometry(SIZE, SIZE, n, n).rotateX(-Math.PI / 2);
    const P = geo.attributes.position, col = new Float32Array(P.count * 3);
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), z = P.getZ(i), y = ryutGround(x, z);
      P.setY(i, y);
      // grey ash, darker in the crater and toward its middle (scorched), patches of it paler
      const d = Math.hypot(x - CRATER.x, z - CRATER.z), patch = noise(x * 0.06, z * 0.06), burn = 1 - smooth(4, CRATER.r * 1.3, d);
      const g = (0.42 + patch * 0.16) * (1 - 0.55 * burn);
      col[i * 3] = g; col[i * 3 + 1] = g * 0.98; col[i * 3 + 2] = g * 1.04;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.computeVertexNormals();
    const mat = pbrMaterial('gravelly_sand', { repeat: [220, 220], tint: new THREE.Color(0.55, 0.54, 0.56) });
    mat.vertexColors = true;
    const ground = (this.ground = new THREE.Mesh(geo, mat));
    ground.receiveShadow = true;
    this.scene.add(ground);
    this.physics.fixedHeights(SIZE - 10, SIZE - 10, 220, 220, (x, z) => ryutGround(x, z));
  }

  // black cliffs in a broken ring far out
  buildCliffs() {
    if (!hasProp('cliff')) return;
    let mat = null;
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + rnd() * 0.3, r = 260 + rnd() * 120, x = Math.sin(a) * r, z = Math.cos(a) * r;
      const c = prop('cliff', { ownMaterials: !mat });
      c.traverse((m) => { if (!m.isMesh) return; if (!mat) { mat = m.material; mat.color.setRGB(0.16, 0.15, 0.17); } m.material = mat; m.castShadow = m.receiveShadow = true; });
      c.position.set(x, ryutGround(x, z) - 4, z);
      c.rotation.y = rnd() * 6.28;
      c.scale.set(3 + rnd() * 3, 2.5 + rnd() * 3.5, 3 + rnd() * 3);
      this.scene.add(c);
      this.smash.solid(c, { stuff: 'stone', mesh: true });
    }
  }

  buildRocks() {
    if (!hasProp('rocks')) return;
    let mat = null;
    for (let i = 0; i < 34; i++) {
      const a = rnd() * 6.28, r = 22 + rnd() * 140, x = Math.sin(a) * r, z = Math.cos(a) * r - 10;
      // (none round where they come down and walk, nor in the crater: a boulder at 2x swallowed the cameras there)
      if (Math.hypot(x - ARRIVE.x, z - ARRIVE.z) < 34 || Math.hypot(x - CRATER.x, z - CRATER.z) < CRATER.r + 8) continue;
      const k = prop('rocks', { ownMaterials: !mat });
      k.traverse((m) => { if (!m.isMesh) return; if (!mat) { mat = m.material; mat.color.setRGB(0.22, 0.21, 0.24); } m.material = mat; m.castShadow = m.receiveShadow = true; });
      k.position.set(x, ryutGround(x, z) - 0.3, z);
      k.rotation.y = rnd() * 6.28;
      k.scale.setScalar(0.8 + rnd() * 2.2);
      this.scene.add(k);
      this.smash.solid(k, { stuff: 'stone' });
    }
  }

  // the Manhunters, dead where they fell: Stel's robot blackened, rust and red under the soot, lying in the ash
  buildDead() {
    if (!hasProp('stel')) return;
    const mat = new THREE.MeshStandardMaterial({ color: 0x2a1410, metalness: 0.8, roughness: 0.62 });
    const red = new THREE.MeshStandardMaterial({ color: 0x5a1208, metalness: 0.6, roughness: 0.55 });
    this.dead = [];
    const spots = [[-10, 16, 1.4, 0.3], [12, 12, -1.2, -0.4], [-24, -6, 2.6, 0.2], [26, -28, 0.6, 1.1], [-14, -42, -2.2, -0.2], [16, 30, 2.9, 0.5], [-38, 22, 1.0, -1.0], [40, 6, -2.0, 0.6]];
    for (const [x, z, yaw, roll] of spots) {
      const r = prop('stel');
      r.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(r), sz = box.getSize(V(0, 0, 0));
      let i = 0;
      r.traverse((m) => { if (!m.isMesh) return; m.material = i++ % 4 === 0 ? red : mat; m.castShadow = m.receiveShadow = true; });
      const g = new THREE.Group();
      // (on its back or its side, sunk a little)
      r.rotation.set(-Math.PI / 2, 0, roll);
      r.position.y = sz.z * 0.35;
      g.add(r);
      g.position.set(x, ryutGround(x, z) - 0.2, z);
      g.rotation.y = yaw;
      g.scale.setScalar(0.9);
      this.scene.add(g);
      this.smash.solid(g, { stuff: 'metal' });
      this.dead.push(g);
    }
  }

  // the battery, sunk in the crater to its globe, its lens toward the south (+Z); a little light off its seams
  buildBattery() {
    const b = (this.battery = powerBattery({ time: this.time, palette: 'black' }));
    b.scale.setScalar(BATTERY_SCALE);
    b.position.copy(BATTERY_AT);
    b.rotation.x = -0.12;
    b.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    const lamp = b.userData.lamp;
    if (lamp) { lamp.intensity = 0; lamp.removeFromParent(); }
    this.scene.add(b);
    this.glowLight = new THREE.PointLight(0xa8a8c0, 0, 26, 1.6);
    this.glowLight.position.copy(BATTERY_AT).add(V(0, 1.5, 6));
    this.scene.add(this.glowLight);
    // its collider: a ball round the globe
    const R = 75 * BATTERY_SCALE;
    const ball = new THREE.Mesh(new THREE.SphereGeometry(R, 16, 12));
    ball.position.copy(BATTERY_AT);
    ball.visible = false;
    this.scene.add(ball);
    this.smash.solid(ball, { stuff: 'metal', shrink: 1 });
  }

  // the battery's lens waking: 0 dead, 1 its black light up
  wake(k) {
    this.glowLight.intensity = 3 * k;
    this.battery.traverse((o) => { if (o.isSprite) o.material.opacity = 0.12 * k; });
  }

  interact(def) {
    const it = { radius: 1.4, key: 'E', enabled: true, ...def };
    this.interactables.push(it);
    return it;
  }

  airBounds() { return { ground: ryutGround, floor: ryutGround, canLand: () => true, center: V(0, 0, 0), radius: 400, ceiling: 200, water: -200 }; }

  update(dt, t, camera, renderer) {
    this.physics.step(dt);
    this.smash.update(dt, t, camera, renderer);
    this.time.value = t;
    this.sky.position.copy(camera.position);
    this.sky.userData.uniforms.uTime.value = t;
    for (const u of this.updaters) u(dt, t);
  }

  dispose() {
    this.physics.dispose();
    this.scene.traverse((o) => { if (o.isMesh || o.isPoints || o.isSprite) o.geometry?.dispose?.(); });
  }
}
