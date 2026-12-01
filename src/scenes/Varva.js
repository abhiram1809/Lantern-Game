import * as THREE from 'three';
import { Physics } from '../engine/Physics.js';
import { createSky } from '../fx/Sky.js';
import { pbrMaterial } from '../fx/Textures.js';
import { Fire } from '../fx/Particles.js';
import { prop, piece, hasProp } from '../props/Props.js';
import { Smash } from '../props/Smash.js';

// Varva, Sector 786 (Part Nine's `remnants`): Ke'Haan's world. The comics': where Laira and the Lanterns came to tell his
// family he had fallen in the war, and found them murdered by Amon Sur. Ours: a high steppe at dusk, the grass gone grey
// with the cold, under a ringed moon; mesas of banded rock round a long shallow valley; the Haan homestead at its west end
// (domed houses of plastered stone round a walled yard, a well, a fire pit), smoke still coming out of the big house's door;
// and three hundred metres east, a ring of boulders where Amon Sur waits. The valley floor is flat (y 0) round both, for the
// duel (enemies/Sinestro.js keeps to the ground at 0); the hills rise beyond it. North is -Z, the sun low in the west.
const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const VARVA_PROPS = ['cliff', 'rocks', 'plant_bulbs'];
export const HOME = V(0, 0, 0); // the yard's middle
export const HOUSE = V(0, 0, -5.5); // the big house, its door to the yard (south)
export const DOOR = V(0, 0, -1.7); // in front of its door
export const GATE = V(0, 0, 12.5); // the yard's gate, in its south wall
export const ROCKS = V(300, 0, -60); // the ring of boulders east
export const ARENA = 44; // the duel's room inside them
const SIZE = 1400;

let seed = 786;
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// value noise, for the hills
const hash = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
function noise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz, u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz), b = hash(ix + 1, iz), c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
// how far (x, z) is from the valley's line, the homestead to the rocks
function fromValley(x, z) {
  const ax = HOME.x, az = HOME.z, bx = ROCKS.x, bz = ROCKS.z, dx = bx - ax, dz = bz - az;
  const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(x - ax - dx * t, z - az - dz * t);
}
// the ground's height: the valley floor at 0, the hills rising beyond 110 m of its line (a little roll on the floor's
// edges, none where the homestead and the duel are)
export function varvaGround(x, z) {
  const d = fromValley(x, z), rise = smooth(110, 300, d);
  if (rise <= 0) return 0;
  const n = noise(x * 0.008, z * 0.008) * 0.65 + noise(x * 0.021 + 7, z * 0.021) * 0.25 + noise(x * 0.06, z * 0.06 + 3) * 0.1;
  return rise * (14 + n * 52);
}

export class Varva {
  constructor({ engine }) {
    this.engine = engine;
    this.scene = new THREE.Scene();
    this.physics = new Physics();
    this.interactables = [];
    this.updaters = [];
    this.fires = [];
  }

  build() {
    const s = this.scene;
    s.fog = new THREE.FogExp2(0x5a4a40, 0.0016);
    s.environment = this.engine.envMap;
    s.environmentIntensity = 0.2;
    s.userData.exposure = 1.05;
    s.userData.far = 2400;
    s.userData.near = 0.1;
    this.sky = createSky('varva', 1100);
    s.add(this.sky);
    const sunDir = this.sky.userData.uniforms.uSunDir.value;
    this.hemi = new THREE.HemisphereLight(0x5f7890, 0x3a2a1c, 0.7);
    s.add(this.hemi);
    const sun = (this.sun = new THREE.DirectionalLight(0xffb27a, 2.0));
    sun.position.copy(sunDir).multiplyScalar(150);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, near: 1, far: 400 });
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.05;
    s.add(sun, sun.target);
    this.buildGround();
    this.smash = new Smash(this.physics, s);
    this.buildMoon();
    this.buildMesas();
    this.buildHomestead();
    this.buildRocks();
    this.buildScrub();
    return this;
  }

  // the steppe: one mesh of the ground's heights, its grass and its rock told apart by the slope (vertex colours over
  // the sand's texture); its collider the same heights every 5 m
  buildGround() {
    const n = 280, geo = new THREE.PlaneGeometry(SIZE, SIZE, n, n).rotateX(-Math.PI / 2);
    const P = geo.attributes.position, col = new Float32Array(P.count * 3);
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), z = P.getZ(i), y = varvaGround(x, z);
      P.setY(i, y);
      const sl = Math.hypot(varvaGround(x + 2, z) - y, varvaGround(x, z + 2) - y) / 2;
      const rock = smooth(0.35, 0.8, sl), patch = noise(x * 0.05, z * 0.05), dry = noise(x * 0.013 + 4, z * 0.013);
      // grey-gold grass on the flats, patches of it darker; banded ochre rock on the slopes
      const g = [0.62 + dry * 0.12, 0.56 + dry * 0.08, 0.42], dk = 0.75 + patch * 0.35, rk = [0.55, 0.42, 0.33];
      for (let k = 0; k < 3; k++) col[i * 3 + k] = (g[k] * dk) * (1 - rock) + rk[k] * (0.8 + 0.2 * noise(y * 0.3, x * 0.01)) * rock;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.computeVertexNormals();
    const mat = pbrMaterial('gravelly_sand', { repeat: [260, 260], tint: new THREE.Color(0.92, 0.88, 0.8) });
    mat.vertexColors = true;
    const ground = (this.ground = new THREE.Mesh(geo, mat));
    ground.receiveShadow = true;
    this.scene.add(ground);
    this.physics.fixedHeights(SIZE - 10, SIZE - 10, 270, 270, (x, z) => varvaGround(x, z));
  }

  // the moon over the hills to the north-east: a great banded sphere with its ring, far off (drawn past the fog)
  buildMoon() {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 256;
    const g = c.getContext('2d');
    for (let y = 0; y < 256; y++) {
      const b = 0.5 + 0.25 * Math.sin(y * 0.11) + 0.15 * Math.sin(y * 0.37 + 1) + 0.1 * Math.sin(y * 0.9);
      g.fillStyle = `rgb(${Math.round(150 + 70 * b)},${Math.round(140 + 55 * b)},${Math.round(150 + 40 * b)})`;
      g.fillRect(0, y, 512, 1);
    }
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    const dir = V(0.42, 0.24, -0.88).normalize(), at = dir.clone().multiplyScalar(900);
    const moon = new THREE.Mesh(new THREE.SphereGeometry(70, 48, 24), new THREE.MeshLambertMaterial({ map, fog: false }));
    moon.position.copy(at);
    moon.rotation.set(0.35, 0, 0.25);
    const ringMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.55, 0.48, 0.44), transparent: true, opacity: 0.45, side: THREE.DoubleSide, fog: false, depthWrite: false });
    const ring = new THREE.Mesh(new THREE.RingGeometry(95, 150, 96), ringMat);
    ring.rotation.set(-1.25, 0.15, 0.3);
    moon.add(ring);
    this.scene.add(moon);
    this.moon = moon;
  }

  // mesas of banded rock round the valley, out where the hills rise
  buildMesas() {
    if (!hasProp('cliff')) return;
    let mat = null;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + rnd() * 0.25, r = 330 + rnd() * 140;
      const x = (HOME.x + ROCKS.x) / 2 + Math.sin(a) * r * 1.25, z = (HOME.z + ROCKS.z) / 2 + Math.cos(a) * r;
      const c = prop('cliff', { ownMaterials: !mat });
      c.traverse((m) => { if (!m.isMesh) return; if (!mat) { mat = m.material; mat.color.setRGB(0.66, 0.48, 0.36); } m.material = mat; m.castShadow = m.receiveShadow = true; });
      c.position.set(x, varvaGround(x, z) - 3, z);
      c.rotation.y = rnd() * 6.28;
      c.scale.set(3 + rnd() * 2.5, 2.4 + rnd() * 2.5, 3 + rnd() * 2.5);
      this.scene.add(c);
      this.smash.solid(c, { stuff: 'stone', mesh: true });
    }
  }

  // The Haan homestead: three domed houses of plastered stone round a yard walled to the waist, its gate south, a well and
  // a fire pit in it; the big house's doorway scorched round, its smoke still rising; no light in any of them.
  buildHomestead() {
    const s = this.scene;
    const plaster = pbrMaterial('red_brick_plaster_patch_02', { repeat: [3, 2], tint: new THREE.Color(0.86, 0.72, 0.58) });
    plaster.side = THREE.DoubleSide;
    plaster.vertexColors = true;
    const wallMat = pbrMaterial('gravelly_sand', { repeat: [2, 1], tint: new THREE.Color(0.62, 0.55, 0.48), normalScale: 1.6 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x0d0a08, roughness: 1 });
    const wood = pbrMaterial('brown_planks_05', { repeat: [1, 1], tint: new THREE.Color(0.5, 0.4, 0.32) });
    // (a dome, its door cut out of it: the triangles in the door's angle and under its height dropped; the scorch round
    // the big one's door in its vertex colours)
    const dome = (at, r, doorYaw, scorch = 0) => {
      const geo = new THREE.SphereGeometry(r, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2).toNonIndexed();
      const P = geo.attributes.position, keep = [], col = [];
      const dw = Math.min(0.42, 0.72 / r), dh = Math.min(2.15, r * 0.6);
      for (let t = 0; t < P.count; t += 3) {
        let cx = 0, cy = 0, cz = 0;
        for (let k = 0; k < 3; k++) { cx += P.getX(t + k) / 3; cy += P.getY(t + k) / 3; cz += P.getZ(t + k) / 3; }
        const ang = Math.atan2(Math.sin(Math.atan2(cx, cz) - doorYaw), Math.cos(Math.atan2(cx, cz) - doorYaw));
        if (Math.abs(ang) < dw && cy < dh) continue;
        for (let k = 0; k < 3; k++) {
          const x = P.getX(t + k), y = P.getY(t + k), z = P.getZ(t + k);
          keep.push(x, y, z);
          const a2 = Math.abs(Math.atan2(Math.sin(Math.atan2(x, z) - doorYaw), Math.cos(Math.atan2(x, z) - doorYaw)));
          const burn = scorch * (1 - smooth(dw, dw + 0.7, a2)) * (1 - smooth(dh, dh + r * 0.45, y));
          const v = 1 - 0.85 * burn - 0.12 * smooth(0.3 * r, 0, y);
          col.push(v, v * (1 - 0.1 * burn), v * (1 - 0.2 * burn));
        }
      }
      const g2 = new THREE.BufferGeometry();
      g2.setAttribute('position', new THREE.Float32BufferAttribute(keep, 3));
      g2.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g2.computeVertexNormals();
      // (UVs round the dome, for the plaster)
      const uv = [];
      for (let i = 0; i < keep.length; i += 3) uv.push((Math.atan2(keep[i], keep[i + 2]) / (Math.PI * 2) + 0.5) * r * 1.2, keep[i + 1] / 1.6);
      g2.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      const m = new THREE.Mesh(g2, plaster);
      m.position.copy(at);
      m.castShadow = m.receiveShadow = true;
      s.add(m);
      this.physics.fixedTrimesh(m);
      // its floor, and the dark inside
      const floor = new THREE.Mesh(new THREE.CircleGeometry(r * 0.97, 32).rotateX(-Math.PI / 2), dark);
      floor.position.copy(at).y += 0.02;
      s.add(floor);
      // the door's frame of old wood (posts and a lintel, standing a little proud of the plaster), and the dome's footing
      const fw = Math.sin(dw) * r, fz = Math.cos(dw) * r, fwd = V(Math.sin(doorYaw), 0, Math.cos(doorYaw)), rt = V(fwd.z, 0, -fwd.x);
      for (const k of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, dh + 0.1, 0.32), wood);
        post.position.copy(at).addScaledVector(fwd, fz + 0.06).addScaledVector(rt, k * fw).setY((dh + 0.1) / 2);
        post.rotation.y = doorYaw;
        post.castShadow = true;
        s.add(post);
        this.physics.fixedBox(post.position, V(0.11, (dh + 0.1) / 2, 0.16), post.quaternion);
      }
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(fw * 2 + 0.5, 0.24, 0.34), wood);
      lintel.position.copy(at).addScaledVector(fwd, fz + 0.06).setY(dh + 0.1);
      lintel.rotation.y = doorYaw;
      lintel.castShadow = true;
      s.add(lintel);
      this.physics.fixedBox(lintel.position, V(fw + 0.25, 0.12, 0.17), lintel.quaternion);
      const foot = new THREE.Mesh(new THREE.TorusGeometry(r, 0.22, 6, 48, Math.PI * 2 - dw * 2.2).rotateX(Math.PI / 2), wallMat);
      foot.rotation.y = doorYaw + Math.PI / 2 + dw * 1.1;
      foot.position.copy(at).setY(0.1);
      foot.receiveShadow = true;
      s.add(foot);
      // a sill of stone across the door
      const sill = new THREE.Mesh(new THREE.BoxGeometry(dw * r * 2.1, 0.12, 0.5), wallMat);
      sill.position.copy(at).add(V(Math.sin(doorYaw) * r, 0.06, Math.cos(doorYaw) * r));
      sill.rotation.y = doorYaw;
      sill.receiveShadow = true;
      s.add(sill);
      return m;
    };
    dome(HOUSE, 4.2, 0, 1);
    dome(V(-8.5, 0, 2.5), 3.1, Math.PI / 2 + 0.2);
    dome(V(8.2, 0, 3.2), 2.6, -Math.PI / 2 - 0.3);
    // the yard's wall: dry stone to the waist round a 13 m ring, its gate south, flat stones on its top
    const R = 13.5, capMat = pbrMaterial('concrete_pavement', { repeat: [1, 0.3], tint: new THREE.Color(0.7, 0.63, 0.55) });
    for (let i = 0; i < 30; i++) {
      const a0 = (i / 30) * Math.PI * 2, a1 = ((i + 1) / 30) * Math.PI * 2, am = (a0 + a1) / 2;
      if (Math.abs(Math.atan2(Math.sin(am), Math.cos(am))) < 0.2) continue; // (the gate, south: +z)
      const len = 2 * R * Math.sin((a1 - a0) / 2) + 0.1, h = 0.95 + rnd() * 0.25;
      const b = new THREE.Mesh(new THREE.BoxGeometry(len, h, 0.7), wallMat);
      b.position.set(HOME.x + Math.sin(am) * R, h / 2, HOME.z + Math.cos(am) * R);
      b.rotation.y = am; // (its length along the ring)
      b.castShadow = b.receiveShadow = true;
      s.add(b);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(len + 0.04, 0.12, 0.82), capMat);
      cap.position.copy(b.position).setY(h + 0.06);
      cap.rotation.y = am;
      cap.castShadow = true;
      s.add(cap);
      this.physics.fixedBox(b.position, V(len / 2, h / 2, 0.35), b.quaternion);
    }
    // the well: a ring of stone with a beam over it
    const well = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.95, 0.9, 20, 1, true), wallMat);
    well.position.set(-3.4, 0.45, 5.5);
    well.material = wallMat;
    well.castShadow = true;
    s.add(well);
    const water = new THREE.Mesh(new THREE.CircleGeometry(0.8, 20).rotateX(-Math.PI / 2), dark);
    water.position.set(-3.4, 0.5, 5.5);
    s.add(water);
    this.physics.fixedBox(V(-3.4, 0.45, 5.5), V(0.85, 0.45, 0.85));
    for (const dx of [-0.95, 0.95]) { const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 1.8, 8), wood); post.position.set(-3.4 + dx, 0.9, 5.5); post.castShadow = true; s.add(post); this.physics.fixedBox(post.position, V(0.07, 0.9, 0.07)); }
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.1, 8).rotateZ(Math.PI / 2), wood);
    beam.position.set(-3.4, 1.75, 5.5);
    s.add(beam);
    this.physics.fixedBox(beam.position, V(1.05, 0.06, 0.06));
    // the fire pit, long cold: a ring of stones
    if (hasProp('rocks')) {
      const names = [2, 3, 4, 5, 6, 7, 8, 9].map((n) => new RegExp(`^Object_${n}$`));
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2, o = piece('rocks', names[i % 8], { root: true });
        o.scale.setScalar(0.14 + rnd() * 0.06);
        o.position.set(3.8 + Math.sin(a) * 0.9, 0, 4.2 + Math.cos(a) * 0.9);
        o.rotation.y = rnd() * 6.28;
        o.traverse((m) => { if (m.isMesh) m.castShadow = true; });
        s.add(o);
        this.smash.add(o, { kind: 'loose', mass: 8, stuff: 'stone', glass: false });
      }
    }
    // smoke out of the big house's door, and the embers' glow inside
    const smoke = new Fire(HOUSE.clone().add(V(0, 0.15, 1.2)), { radius: 0.55, rate: 18, height: 0.6, smoke: true, embers: false });
    smoke.intensity = 0.18;
    smoke.light.intensity = 0;
    smoke.light.distance = 9;
    s.add(smoke.group);
    this.fires.push(smoke);
    this.doorGlow = smoke;
  }

  // the ring of boulders east, where Amon waits: big rocks round the duel's room, gaps between them; the duel's blocks
  buildRocks() {
    this.blocks = [];
    if (!hasProp('rocks')) return;
    const names = [2, 3, 4, 5, 6, 7, 8, 9].map((n) => new RegExp(`^Object_${n}$`));
    let mat = null;
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + rnd() * 0.2, r = ARENA + 4 + rnd() * 10, sc = 5 + rnd() * 6;
      const o = piece('rocks', names[i % 8], { root: true });
      o.traverse((m) => { if (!m.isMesh) return; if (!mat) { mat = m.material.clone(); mat.color.setRGB(0.6, 0.47, 0.38); } m.material = mat; m.castShadow = m.receiveShadow = true; });
      o.scale.setScalar(sc);
      o.position.set(ROCKS.x + Math.sin(a) * r, -0.4, ROCKS.z + Math.cos(a) * r);
      o.rotation.y = rnd() * 6.28;
      this.scene.add(o);
      this.smash.solid(o, { stuff: 'stone', mesh: true });
      this.blocks.push({ x: o.position.x, z: o.position.z, r: sc * 0.9, h: sc * 1.1 });
    }
    // a few inside, low, to fight round
    for (let i = 0; i < 4; i++) {
      const a = rnd() * Math.PI * 2, r = 12 + rnd() * 18, sc = 1.6 + rnd() * 1.8;
      const o = piece('rocks', names[(i + 3) % 8], { root: true });
      o.traverse((m) => { if (m.isMesh) { m.material = mat ?? m.material; m.castShadow = m.receiveShadow = true; } });
      o.scale.setScalar(sc);
      o.position.set(ROCKS.x + Math.sin(a) * r, -0.2, ROCKS.z + Math.cos(a) * r);
      o.rotation.y = rnd() * 6.28;
      this.scene.add(o);
      this.smash.solid(o, { stuff: 'stone', mesh: true });
      this.blocks.push({ x: o.position.x, z: o.position.z, r: sc * 0.9, h: sc * 1.1 });
    }
  }

  // the steppe's scrub (the alien bulb-plant, dulled to the cold's grey-green and cut down to a shrub), in clumps along
  // the valley, none in the yard or the duel's room
  buildScrub() {
    if (!hasProp('plant_bulbs')) return;
    let mats = null;
    for (let i = 0; i < 46; i++) {
      const x = -60 + rnd() * 430, z = -90 + rnd() * 160;
      if (Math.hypot(x - HOME.x, z - HOME.z) < 20 || Math.hypot(x - ROCKS.x, z - ROCKS.z) < ARENA + 16) continue;
      if (fromValley(x, z) > 100) continue;
      const o = prop('plant_bulbs', { ownMaterials: !mats });
      o.traverse((m) => { if (!m.isMesh) return; mats ??= new Map(); m.material = mats.get(m.material) ?? mats.set(m.material, (() => { const c = m.material.clone(); c.color.multiplyScalar(0.55).lerp(new THREE.Color(0.42, 0.44, 0.32), 0.5); if (c.emissive) c.emissive.setRGB(0, 0, 0); return c; })()).get(m.material); m.castShadow = true; });
      o.scale.setScalar(0.32 + rnd() * 0.2);
      o.position.set(x, varvaGround(x, z), z);
      o.rotation.y = rnd() * 6.28;
      this.scene.add(o);
      this.smash.solid(o, { stuff: 'wood' });
    }
  }

  interact(def) {
    const it = { radius: 1.4, key: 'E', enabled: true, ...def };
    this.interactables.push(it);
    return it;
  }

  update(dt, t, camera, renderer) {
    this.physics.step(dt);
    this.smash.update(dt, t, camera, renderer);
    this.sky.position.copy(camera.position);
    this.sky.userData.uniforms.uTime.value = t;
    for (const f of this.fires) if (f.intensity > 0) f.update(dt, t, camera, renderer);
    for (const u of this.updaters) u(dt, t);
  }

  dispose() {
    this.physics.dispose();
    this.scene.traverse((o) => { if (o.isMesh || o.isPoints || o.isSprite) o.geometry?.dispose?.(); });
  }
}
