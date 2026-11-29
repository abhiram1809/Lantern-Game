import * as THREE from 'three';
import { Physics, RAPIER } from '../engine/Physics.js';
import { createSky } from '../fx/Sky.js';
import { pbrMaterial, glowTexture } from '../fx/Textures.js';
import { prop, piece, hasProp } from '../props/Props.js';
import { Smash } from '../props/Smash.js';
import { powerBattery } from './Battery.js';

// Odym, Sector 1 (Part Nine's `odym`): the Blue Lanterns' world, where Ganthet and Sayd went when the Guardians put them out
// (Part Eight's `laws`). The comics': a world of hope, its Central Power Battery a lantern of blue light on the rocks above
// the clouds. Ours: a plateau high over a sea of cloud, a grove of quiver trees grown tall and blue on it, ferns and
// calatheas under them, mossy stone; the battery on its summit at the north end, a terrace of pale stone at its foot, a path
// of stones up to it from the south edge, where he lands; spires out of the clouds all round, the same grove on them. The
// plateau is flat round the path, the terrace and the battery (y 0); the ground rolls a little elsewhere and falls away at
// its rim. North is -Z, the sun high in the north-east.
const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const ODYM_PROPS = ['quiver_tree', 'quiver_tree_b', 'fern', 'shrub', 'calathea', 'moss_rocks', 'boulder', 'mountainside'];
export const BATTERY = V(0, 0, -44); // the battery's base, its globe 26 m over it
export const TERRACE = V(0, 0, -22); // the terrace's middle, before the base
export const LANDING = V(0, 0, 36); // where the path starts, by the south edge
export const BATTERY_SCALE = 0.11; // (Oa's battery is 420 m from its foot to its handle: this one 46)
export const CLOUDS_Y = -58;
const RIM = 78;

let seed = 1;
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
function noise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz, u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz), b = hash(ix + 1, iz), c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
// A material's colour map painted again in a colour of ours by its brightness (its own hue gone): Odym's leaves and moss
// are blue, and a green texture tinted blue only goes olive. `k` how much (1 all of it), `gain` the brightness.
export function hueTo(mat, colour, { k = 1, gain = 1.6 } = {}) {
  const c = new THREE.Color(colour), base = mat.onBeforeCompile, key = mat.customProgramCacheKey?.bind(mat);
  mat.userData.hue = { uHue: { value: c }, uHueK: { value: k }, uHueGain: { value: gain } };
  mat.onBeforeCompile = (sh, r) => {
    base?.call(mat, sh, r);
    Object.assign(sh.uniforms, mat.userData.hue);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uHue;\nuniform float uHueK, uHueGain;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        float hL = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
        diffuseColor.rgb = mix(diffuseColor.rgb, uHue * hL * uHueGain, uHueK);`);
  };
  mat.customProgramCacheKey = () => `${key?.() ?? ''}-hue`;
  mat.needsUpdate = true;
  return mat;
}

// the plateau's edge at an angle (from the middle), ragged
export const rimAt = (a) => RIM * (0.9 + 0.12 * Math.sin(a * 3 + 0.7) + 0.06 * Math.sin(a * 7 + 2.1) + 0.04 * Math.sin(a * 13));
// how far (x, z) is from what has to stay flat: the path's line, the terrace, the battery's base
function fromFlat(x, z) {
  const path = Math.abs(x) + Math.max(0, z - LANDING.z - 4) + Math.max(0, TERRACE.z - z);
  return Math.min(path, Math.hypot(x - TERRACE.x, z - TERRACE.z) - 14, Math.hypot(x - BATTERY.x, z - BATTERY.z) - 18);
}
// the ground's height: flat (y 0) by the path, the terrace and the battery; low rolls of moss elsewhere; down past the rim
export function odymGround(x, z) {
  const r = Math.hypot(x, z), edge = rimAt(Math.atan2(x, z));
  const roll = smooth(3, 14, fromFlat(x, z)) * (noise(x * 0.06, z * 0.06) * 1.6 + noise(x * 0.17 + 3, z * 0.17) * 0.5 - 0.5);
  const fall = smooth(edge - 8, edge + 6, r);
  return roll * (1 - fall) - fall * 70;
}

export class Odym {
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
    s.fog = new THREE.FogExp2(0xb6d2e4, 0.0012);
    s.environment = this.engine.envMap;
    s.environmentIntensity = 0.45;
    s.userData.exposure = 1.0;
    s.userData.far = 3200;
    s.userData.near = 0.1;
    this.sky = createSky('odym', 1500);
    s.add(this.sky);
    const sunDir = this.sky.userData.uniforms.uSunDir.value;
    this.hemi = new THREE.HemisphereLight(0xb4d4ff, 0x31513e, 0.95);
    s.add(this.hemi);
    const sun = (this.sun = new THREE.DirectionalLight(0xfff1dc, 2.5));
    sun.position.copy(sunDir).multiplyScalar(160);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 420 });
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.05;
    sun.shadow.radius = 3;
    s.add(sun, sun.target);
    this.smash = new Smash(this.physics, s);
    this.buildGround();
    this.buildClouds();
    this.buildPlanet();
    this.buildBattery();
    this.buildTerrace();
    this.buildRim();
    this.buildGrove();
    this.buildSpires();
    return this;
  }

  // the plateau: one mesh of the ground's heights, moss and grass told apart from bare rock by the slope (vertex colours
  // over the grass's texture, turned to the blue-green of Odym's moss); its collider the same heights
  buildGround() {
    const size = 2 * RIM + 60, n = 200, geo = new THREE.PlaneGeometry(size, size, n, n).rotateX(-Math.PI / 2);
    const P = geo.attributes.position, col = new Float32Array(P.count * 3);
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), z = P.getZ(i), y = odymGround(x, z);
      P.setY(i, y);
      const sl = Math.hypot(odymGround(x + 1, z) - y, odymGround(x, z + 1) - y);
      const rock = smooth(0.5, 1.2, sl), patch = noise(x * 0.09, z * 0.09), blue = noise(x * 0.03 + 9, z * 0.03);
      const g = [0.16 - 0.04 * blue, 0.36 + 0.05 * patch, 0.42 + 0.14 * blue], dk = 0.7 + patch * 0.45, rk = [0.4, 0.44, 0.52];
      for (let k = 0; k < 3; k++) col[i * 3 + k] = g[k] * dk * (1 - rock) + rk[k] * rock;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.computeVertexNormals();
    const mat = pbrMaterial('grass_ground', { repeat: [90, 90] });
    mat.vertexColors = true;
    hueTo(mat, 0xffffff, { k: 0.8, gain: 1.7 });
    const ground = (this.ground = new THREE.Mesh(geo, mat));
    ground.receiveShadow = true;
    this.scene.add(ground);
    this.physics.fixedHeights(size - 4, size - 4, 180, 180, (x, z) => odymGround(x, z));
  }

  // the sea of cloud under the plateau: a plane kilometres wide, its billows a noise drifting in the shader, lit from the
  // sun's side, paler toward the horizon (the fog takes it there)
  buildClouds() {
    const u = { uTime: this.time, uSun: { value: this.sky.userData.uniforms.uSunDir.value } };
    const mat = new THREE.ShaderMaterial({
      uniforms: { ...u, ...THREE.UniformsLib.fog },
      fog: true,
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */`
        #include <fog_pars_vertex>
        varying vec3 vW;
        void main() {
          vec4 w = modelMatrix * vec4(position, 1.0);
          vW = w.xyz;
          vec4 mvPosition = viewMatrix * w;
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */`
        uniform float uTime; uniform vec3 uSun;
        varying vec3 vW;
        #include <fog_pars_fragment>
        float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + vec2(1.0, 1.0)), f.x), f.y); }
        float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * n(p); p = p * 2.03 + 7.1; a *= 0.5; } return s; }
        void main() {
          vec2 p = vW.xz * 0.006 + vec2(uTime * 0.004, uTime * 0.0015);
          float c = fbm(p), d = fbm(p * 2.3 + c * 1.6 - uTime * 0.003);
          float billow = smoothstep(0.32, 0.78, c * 0.7 + d * 0.5);
          // (lit on the sun's side of each billow: the slope of the noise toward the sun)
          float lit = clamp(0.62 + (fbm(p + uSun.xz * 0.02) - c) * -6.0, 0.25, 1.0);
          vec3 col = mix(vec3(0.62, 0.72, 0.84), vec3(1.0, 0.99, 0.97), lit) * (0.82 + 0.18 * billow);
          gl_FragColor = vec4(col, 0.72 + 0.28 * billow);
          #include <fog_fragment>
        }`,
    });
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000, 1, 1).rotateX(-Math.PI / 2), mat);
    sea.position.y = CLOUDS_Y;
    sea.renderOrder = -1;
    this.scene.add(sea);
    this.clouds = sea;
    // and a floor of cloud's colour under it, so nothing shows through its thin places
    const under = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x9fb4c8 }));
    under.position.y = CLOUDS_Y - 6;
    this.scene.add(under);
  }

  // Odym's moon over the clouds to the west: a great pale sphere, banded faintly, half lit (drawn past the fog)
  buildPlanet() {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 256;
    const g = c.getContext('2d');
    for (let y = 0; y < 256; y++) {
      const b = 0.5 + 0.2 * Math.sin(y * 0.07) + 0.15 * Math.sin(y * 0.23 + 2) + 0.08 * Math.sin(y * 0.71);
      g.fillStyle = `rgb(${Math.round(170 + 40 * b)},${Math.round(190 + 40 * b)},${Math.round(215 + 30 * b)})`;
      g.fillRect(0, y, 512, 1);
    }
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    const dir = V(-0.9, 0.2, -0.38).normalize();
    const moon = new THREE.Mesh(new THREE.SphereGeometry(110, 48, 24), new THREE.MeshLambertMaterial({ map, fog: false }));
    moon.position.copy(dir).multiplyScalar(1300);
    moon.rotation.set(0.4, 0, -0.3);
    this.scene.add(moon);
    this.moon = moon;
  }

  // The Blue Lanterns' Central Power Battery (scenes/Battery.js in their colours), its foot on the summit; its base's tiers
  // as two boxes each (their union the octagon), its globe a ball: nothing of it to walk or fly through
  buildBattery() {
    const b = (this.battery = powerBattery({ time: this.time, palette: 'blue' }));
    const k = BATTERY_SCALE;
    b.scale.setScalar(k);
    b.position.copy(BATTERY).setY(240 * k);
    b.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
    this.scene.add(b);
    // (its lamp with a falloff: the light of Oa's lights a citadel and has none)
    const lamp = b.userData.lamp;
    lamp.intensity = 40; lamp.distance = 70; lamp.decay = 1.6;
    lamp.position.set(0, 0, 75 + 40);
    const P = this.physics;
    const tiers = [[0, 5.5, 100], [5.5, 9.9, 96], [9.9, 13.4, 87], [13.4, 15.4, 73], [15.4, 16.7, 91]];
    for (const [y0, y1, r] of tiers) {
      const a = r * k * Math.cos(Math.PI / 8);
      for (const turn of [0, Math.PI / 4]) P.fixedBox(V(BATTERY.x, (y0 + y1) / 2, BATTERY.z), V(a, (y1 - y0) / 2, a), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), turn + Math.PI / 8));
    }
    P.fixedCollider(RAPIER.ColliderDesc.ball(77 * k), { x: BATTERY.x, y: 240 * k, z: BATTERY.z });
    P.fixedCollider(RAPIER.ColliderDesc.ball(46 * k), { x: BATTERY.x, y: 240 * k + 118 * k, z: BATTERY.z });
    this.lensAt = V(BATTERY.x, 240 * k, BATTERY.z + 76 * k);
  }

  // the terrace before the battery's foot: a disc of pale stone, a ring of standing stones round its back, two lit
  // crystals at its front where the path comes up; and the path, flat stones from the landing
  buildTerrace() {
    const s = this.scene;
    const stone = hueTo(pbrMaterial('concrete_pavement', { repeat: [5, 5] }), 0xc6d2e4, { k: 0.85, gain: 1.25 });
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(13, 13.4, 0.4, 48), stone);
    disc.position.copy(TERRACE).setY(-0.15);
    disc.receiveShadow = true;
    s.add(disc);
    const edge = new THREE.Mesh(new THREE.TorusGeometry(13.1, 0.16, 6, 64).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x9ec4ff, emissive: 0x3a7cff, emissiveIntensity: 0.6, roughness: 0.4 }));
    edge.position.copy(TERRACE).setY(0.06);
    s.add(edge);
    this.physics.fixedBox(V(TERRACE.x, -0.15, TERRACE.z), V(9.2, 0.2, 9.2));
    // the standing stones: slabs round the terrace's north half, each touchable, solid
    const slab = hueTo(pbrMaterial('concrete_pavement', { repeat: [1, 2], normalScale: 1.5 }), 0xa9b6cc, { k: 0.85, gain: 1.15 });
    for (let i = 0; i < 9; i++) {
      const a = Math.PI * (0.62 + (i / 8) * 0.76), h = 2.4 + rnd() * 1.4;
      const m = new THREE.Mesh(new THREE.BoxGeometry(1.1, h, 0.55), slab);
      m.position.set(TERRACE.x + Math.sin(a) * 15, h / 2 - 0.1, TERRACE.z + Math.cos(a) * 15);
      m.rotation.set((rnd() - 0.5) * 0.08, a, (rnd() - 0.5) * 0.08);
      m.castShadow = m.receiveShadow = true;
      s.add(m);
      this.smash.solid(m, { stuff: 'stone', shrink: 1 });
    }
    // the crystals at the path's head, the battery's light in them
    const glow = glowTexture('rgba(255,255,255,1)', 'rgba(90,160,255,0.4)');
    this.crystals = [];
    for (const sx of [-1, 1]) {
      const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0).scale(0.8, 2.2, 0.8), new THREE.MeshStandardMaterial({ color: 0xbfe0ff, emissive: 0x4f9cff, emissiveIntensity: 1.1, roughness: 0.15, metalness: 0.1 }));
      c.position.set(TERRACE.x + sx * 3.2, 1.1, TERRACE.z + 13.6);
      c.castShadow = true;
      s.add(c);
      const h = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0x7ab4ff, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.5 }));
      h.scale.setScalar(3.2);
      h.position.copy(c.position);
      s.add(h);
      this.physics.fixedBox(c.position, V(0.35, 1.0, 0.35));
      this.crystals.push(c);
    }
    // the path: flat stones every metre or so, set a little crooked, from the landing to the terrace's edge
    const flag = hueTo(pbrMaterial('concrete_pavement', { repeat: [0.6, 0.6] }), 0xb8c4d6, { k: 0.85, gain: 1.1 });
    const flags = [];
    for (let z = LANDING.z + 2; z > TERRACE.z + 12.8; z -= 1.15 + rnd() * 0.2) {
      const w = 1.2 + rnd() * 0.5, d = 0.8 + rnd() * 0.25;
      const g = new THREE.BoxGeometry(w, 0.14, d).rotateY((rnd() - 0.5) * 0.4).translate((rnd() - 0.5) * 0.5, 0.02, z);
      flags.push(g);
    }
    const path = new THREE.Mesh(mergeAll(flags), flag);
    path.receiveShadow = true;
    s.add(path);
  }

  // the rim: the mountainside's rock set round the plateau's edge, leaning out, so the ground ends in crags, not a seam;
  // mossy rocks and boulders on the near side of it
  buildRim() {
    if (!hasProp('mountainside')) return;
    let mat = null;
    const n = 30;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + (rnd() - 0.5) * 0.08, r = rimAt(a) + 3;
      const o = prop('mountainside', { ownMaterials: !mat });
      o.traverse((m) => { if (!m.isMesh) return; if (!mat) { mat = m.material; mat.color.setRGB(0.62, 0.68, 0.76); } m.material = mat; m.castShadow = m.receiveShadow = true; });
      // (its top a few metres over the plateau's edge, the rest of it down into the cloud: the crags the plateau ends in, and
      // from the air the cliffs under it)
      const sc = 3.4 + rnd() * 1.8, sy = sc * (1.5 + rnd() * 0.6), top = 0.5 + rnd() * 5;
      o.scale.set(sc, sy, sc);
      o.position.set(Math.sin(a) * r, top - sy * 10.4, Math.cos(a) * r);
      o.rotation.y = a + Math.PI + (rnd() - 0.5) * 0.6;
      this.scene.add(o);
      this.smash.solid(o, { stuff: 'stone', mesh: true });
    }
    const rocks = hasProp('moss_rocks') ? [1, 2, 3, 4, 5, 6].map((k) => new RegExp(`rock0${k}$`)) : [];
    for (let i = 0; i < 26 && rocks.length; i++) {
      const a = rnd() * Math.PI * 2, r = (0.35 + rnd() * 0.55) * rimAt(a);
      const x = Math.sin(a) * r, z = Math.cos(a) * r;
      if (fromFlat(x, z) < 4) continue;
      const o = piece('moss_rocks', rocks[i % 6], { root: true });
      o.scale.setScalar(0.8 + rnd() * 1.6);
      o.position.set(x, odymGround(x, z) - 0.2, z);
      o.rotation.y = rnd() * 6.28;
      o.traverse((m) => { if (m.isMesh) { m.castShadow = m.receiveShadow = true; m.material = this.mossSlate ??= hueTo(m.material.clone(), 0x9fb6cc, { k: 0.6, gain: 1.35 }); } });
      this.scene.add(o);
      this.smash.solid(o, { stuff: 'stone', mesh: true });
    }
    for (let i = 0; i < 6 && hasProp('boulder'); i++) {
      const a = rnd() * Math.PI * 2, r = rimAt(a) - 6 - rnd() * 6, x = Math.sin(a) * r, z = Math.cos(a) * r;
      const o = prop('boulder');
      o.scale.setScalar(1.8 + rnd() * 1.6);
      o.position.set(x, odymGround(x, z) - 0.3, z);
      o.rotation.y = rnd() * 6.28;
      o.traverse((m) => { if (m.isMesh) { m.castShadow = m.receiveShadow = true; m.material = this.slate ??= hueTo(m.material.clone(), 0xb4c0d4, { k: 0.75, gain: 1.4 }); } });
      this.scene.add(o);
      this.smash.solid(o, { stuff: 'stone', mesh: true });
    }
  }

  // The grove: quiver trees grown tall, their bark a pale blue-grey and their rosettes Odym's teal, in loose stands over
  // the plateau, none on the path or the terrace; ferns, calatheas and shrubs under them. A tree's collider is its trunk.
  buildGrove() {
    const s = this.scene, tint = new Map();
    // (the materials once each: the bark paler and bluer, the leaves teal, the undergrowth toward blue-green)
    const recolour = (m) => {
      if (tint.has(m)) return tint.get(m);
      const c = m.clone(), n = m.name.toLowerCase();
      // (the rosettes a deep teal-blue, the bark a pale blue-grey, the ferns and the rest a blue-green)
      if (/leaf/.test(n)) { c.color.setRGB(1, 1, 1); hueTo(c, 0x3f8fe0, { gain: 1.9 }); }
      else if (/quiver_tree_02/.test(n)) { c.color.setRGB(1, 1, 1); hueTo(c, 0x6c9ed8, { k: 0.85, gain: 1.6 }); }
      else if (/trunk|quiver/.test(n)) { c.color.setRGB(1, 1, 1); hueTo(c, 0xc4cfe4, { k: 0.7, gain: 1.25 }); }
      else { c.color.setRGB(1, 1, 1); hueTo(c, 0x3fa2c0, { gain: 1.8 }); }
      tint.set(m, c);
      return c;
    };
    const place = (name, x, z, sc, yaw) => {
      const o = prop(name);
      o.traverse((m) => { if (!m.isMesh) return; m.material = recolour(m.material); m.castShadow = true; m.receiveShadow = true; });
      o.scale.setScalar(sc);
      o.position.set(x, odymGround(x, z) - 0.05, z);
      o.rotation.y = yaw;
      s.add(o);
      return o;
    };
    this.trees = [];
    const tries = 260;
    for (let i = 0; i < tries && this.trees.length < 34; i++) {
      // (in stands: a centre, and up to four round it)
      const a = rnd() * Math.PI * 2, r = (0.18 + rnd() * 0.72) * rimAt(a), x = Math.sin(a) * r, z = Math.cos(a) * r;
      if (fromFlat(x, z) < 7 || this.trees.some((t) => Math.hypot(t.x - x, t.z - z) < 7)) continue;
      const big = rnd() < 0.6, sc = big ? 2.8 + rnd() * 1.4 : 3.6 + rnd() * 1.6;
      const o = place(big ? 'quiver_tree' : 'quiver_tree_b', x, z, sc, rnd() * 6.28);
      // (the trunk's box: the model's own trunk is under 40 cm across at its foot)
      const w = 0.22 * sc, hh = (big ? 1.9 : 1.0) * sc;
      this.smash.add(o, { kind: 'solid', shrink: 1, stuff: 'wood', glass: false, box: new THREE.Box3(V(-w, 0, -w), V(w, hh, w)) });
      this.trees.push({ x, z, o });
    }
    const low = ['fern', 'calathea', 'shrub'].filter(hasProp);
    for (let i = 0; i < 170 && low.length; i++) {
      const t = this.trees[i % this.trees.length], a = rnd() * Math.PI * 2, r = 1.5 + rnd() * 6;
      const x = (t ? t.x : 0) + Math.sin(a) * r, z = (t ? t.z : 0) + Math.cos(a) * r;
      if (fromFlat(x, z) < 2.5 || Math.hypot(x, z) > rimAt(Math.atan2(x, z)) - 10) continue;
      const name = low[i % low.length], o = place(name, x, z, name === 'shrub' ? 0.5 + rnd() * 0.35 : 1.4 + rnd() * 1.0, rnd() * 6.28);
      o.traverse((m) => { if (m.isMesh) m.castShadow = name === 'shrub'; });
    }
  }

  // Spires out of the cloud all round, kilometres off: the mountainside's rock made huge, a stand of the grove on each top
  // (seen far off only: no colliders, no shadows)
  buildSpires() {
    if (!hasProp('mountainside')) return;
    this.spires = new THREE.Group();
    let mat = null, leafMat = null;
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + rnd() * 0.5, r = 420 + rnd() * 700;
      const o = prop('mountainside', { ownMaterials: !mat });
      o.traverse((m) => { if (!m.isMesh) return; if (!mat) { mat = m.material.clone(); mat.color.setRGB(0.6, 0.66, 0.76); } m.material = mat; });
      const sc = 9 + rnd() * 8, top = 10 + rnd() * 50;
      o.scale.set(sc, sc * 5.2, sc);
      o.position.set(Math.sin(a) * r, top - sc * 5.2 * 10.5, Math.cos(a) * r);
      o.rotation.y = rnd() * 6.28;
      this.spires.add(o);
      for (let k = 0; k < 5 && hasProp('quiver_tree'); k++) {
        const t = prop('quiver_tree');
        t.traverse((m) => { if (!m.isMesh) return; if (/leaf/i.test(m.material.name)) { leafMat ??= hueTo(m.material.clone(), 0x3f8fe0, { gain: 1.9 }); m.material = leafMat; } else m.material = mat; });
        t.scale.setScalar(5 + rnd() * 4);
        t.position.set(o.position.x + (rnd() - 0.5) * sc * 6, top - 2, o.position.z + (rnd() - 0.5) * sc * 6);
        this.spires.add(t);
      }
    }
    this.scene.add(this.spires);
  }

  interact(def) {
    const it = { radius: 1.6, key: 'E', enabled: true, ...def };
    this.interactables.push(it);
    return it;
  }

  update(dt, t, camera, renderer) {
    this.time.value = t;
    this.physics.step(dt);
    this.smash.update(dt, t, camera, renderer);
    this.sky.position.copy(camera.position);
    this.sky.userData.uniforms.uTime.value = t;
    for (const c of this.crystals ?? []) c.rotation.y += dt * 0.3;
    for (const u of this.updaters) u(dt, t);
  }

  dispose() {
    this.physics.dispose();
    this.scene.traverse((o) => { if (o.isMesh || o.isPoints || o.isSprite) o.geometry?.dispose?.(); });
  }
}

// the path's flat stones in one geometry
function mergeAll(geos) {
  const out = new THREE.BufferGeometry(), pos = [], nrm = [], uv = [], idx = [];
  let base = 0;
  for (const g of geos) {
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
    for (let i = 0; i < P.count; i++) { pos.push(P.getX(i), P.getY(i), P.getZ(i)); nrm.push(N.getX(i), N.getY(i), N.getZ(i)); uv.push(U.getX(i), U.getY(i)); }
    for (const i of g.index.array) idx.push(i + base);
    base += P.count;
    g.dispose();
  }
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  out.setIndex(idx);
  return out;
}
