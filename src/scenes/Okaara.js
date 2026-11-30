import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Physics } from '../engine/Physics.js';
import { createSky } from '../fx/Sky.js';
import { pbrMaterial, glowTexture } from '../fx/Textures.js';
import { prop, hasProp } from '../props/Props.js';
import { Smash } from '../props/Smash.js';
import { mergeByMaterial, simplified, sloppy } from '../city/Lod.js';
import { createOrangeBattery } from '../characters/Characters.js';

// Okaara, the Vega system (Part Nine's `okaara`): Larfleeze's world. The comics' (GL vol. 4 #40-41): the planet he keeps
// everything he has taken on, his palace under it, the Orange Lantern's battery inside. Ours: a dry plain of rust-coloured
// dust under Vega's blue-white sun, heaped with the hoard: hills of it (`HEAPS`, part of the ground: the sand turns to
// piled junk where one rises), spires of it, stolen things big and small lying in it and on it (`HOARD`, downloaded props
// instanced), and to the north his house, the great heap (`GREAT`): a mountain of it, hollow, its mouth on the south
// side (`MOUTH`), a tunnel in, and the palace inside (`CAVE`): a cave of the hoard round a mound of gold, the battery on it
// (`DAIS`). North is -Z. Nothing here has no collider: the ground and its heaps are one heightfield, the great heap,
// its tunnel and its cave trimeshes, each spire a hull, every big stolen thing a box, the small ones in the palace loose.
const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const GREAT = V(0, 0, -340);
export const SHELL = { rx: 100, ry: 78, rz: 100 }; // the great heap's outside, about GREAT
export const CAVE = { r: 42, h: 30 }; // the palace inside it
export const DOOR = { w: 13, h: 15 }; // the mouth and the tunnel's arch
export const MOUTH = V(0, 0, GREAT.z + SHELL.rz + 6); // in front of the mouth
export const DAIS = V(GREAT.x, 3.2, GREAT.z - 4); // the top of the battery's mound
export const ARRIVE = V(0, 95, 520); // where the squad comes down out of the sky
const SIZE = 2000;
// (the great heap's own spires: bumps out of its dome toward these)
const TIPS = [V(0.25, 0.9, -0.2), V(-0.4, 0.8, 0.3), V(0.55, 0.7, 0.35), V(-0.6, 0.65, -0.4), V(0.1, 0.75, -0.65)].map((v) => v.normalize());
const _gd = V(0, 0, 0), _hs = V(0, 0, 0), _hc = V(0, 0, 0), _hu = V(0, 0, 0), _hv = V(0, 0, 0), _hw = V(0, 0, 0), _hm = new THREE.Matrix4();
const HAL_SPOT = V(GREAT.x + 6, 0, GREAT.z + 17);
const _warm = new THREE.Color(0xd89a50); // (the palace's own fill: its gold's light) // (where Hal stands in the palace: kept clear)

// The hoard's props (tools/build-props.mjs, all downloaded: CREDITS.md): `role` small (lying about by the hundred, on the
// heaps, the plain and the palace's floor), mid (statues and the like, half buried in the slopes), big (the towers'
// pieces, the wrecks); `w` how often it's picked within its role, `s` a scale range (some of it stolen from giants)
export const HOARD = [
  { name: 'coins_wide', role: 'small', w: 9, s: [1.4, 3.4] }, { name: 'roman_coins', role: 'small', w: 5, s: [1.4, 3] },
  { name: 'coins_stacks', role: 'small', w: 3, s: [2, 4] }, { name: 'treasure_chest', role: 'small', w: 5, s: [1, 2.2] },
  { name: 'brass_goblets', role: 'small', w: 2, s: [1.4, 3] }, { name: 'golden_goblet', role: 'small', w: 2, s: [1.5, 3.5] },
  { name: 'golden_crown', role: 'small', w: 2, s: [2, 4] }, { name: 'brass_candleholders', role: 'small', w: 2, s: [1, 2] },
  { name: 'ding_censer', role: 'small', w: 1, s: [1, 2] }, { name: 'globe', role: 'small', w: 1.2, s: [1, 3] },
  { name: 'gramophone', role: 'small', w: 1.2, s: [1, 2] }, { name: 'chandelier', role: 'small', w: 1, s: [1, 2] },
  { name: 'ornate_mirror', role: 'small', w: 1.4, s: [1, 2.5] }, { name: 'brass_vase', role: 'small', w: 1.6, s: [1, 3] },
  { name: 'porcelain_vase', role: 'small', w: 1.6, s: [1, 3] }, { name: 'amphora', role: 'small', w: 1.6, s: [1.5, 3.5] },
  { name: 'lion_head', role: 'small', w: 0.8, s: [2, 4] }, { name: 'marble_bust', role: 'small', w: 1, s: [1.5, 3.5] },
  { name: 'ship_bell', role: 'small', w: 0.8, s: [2, 4] }, // (the cannon's gone: its merge came out empty, 123 invisible copies with colliders)
  { name: 'gothic_statue', role: 'mid', w: 2, s: [1, 2.4] }, { name: 'apollo_statue', role: 'mid', w: 2, s: [1, 2.6] },
  { name: 'ramesses_bust', role: 'mid', w: 1.5, s: [1, 2.2] }, { name: 'buddha_gilt', role: 'mid', w: 1.2, s: [1, 2] },
  { name: 'lion_serpent', role: 'mid', w: 1.2, s: [1, 2] }, { name: 'horse_armour', role: 'mid', w: 1.2, s: [1, 1.6] },
  { name: 'old_car', role: 'mid', w: 1.5, s: [1, 1] }, { name: 'apollo_capsule', role: 'mid', w: 1, s: [1, 1] },
  { name: 'aztec_throne', role: 'mid', w: 0.6, s: [1, 1.6] },
  { name: 'hoard_container', role: 'big', w: 4, s: [1, 1] }, { name: 'moai', role: 'big', w: 3, s: [0.8, 1.6] },
  { name: 'sphinx', role: 'big', w: 1, s: [0.8, 1.3] }, { name: 'lamassu', role: 'big', w: 0.8, s: [1, 1.3] },
  { name: 'dutch_ship', role: 'wreck' }, { name: 'space_shuttle', role: 'wreck' }, { name: 'alien_cruiser', role: 'wreck' },
];
// how far off each role is drawn (`DRAW`), and within what it's its whole self (`NEAR`: beyond, a simplified copy, `FAR` its
// share of the triangles); what casts a shadow, a shadow-only copy of the simplified one, within `SHADE` of the camera (the
// sun's box is 120 m across). (2026-11-30, the user: Okaara ran at 19-20 fps: the hoard was 24.6 M triangles a frame and
// 11 M in the shadows, every copy whole out to 1.6 km: 217 moai and 274 containers stacked in the spires alone 7.3 M)
const DRAW = { small: 90, mid: 380, big: 1100, wreck: 2000 };
const NEAR = { small: 22, mid: 55, big: 80, wreck: 220 };
const FAR = { small: 0.18, mid: 0.08, big: 0.05, wreck: 0.12 };
const CAP = { small: 6000, mid: 14000, big: 22000, wreck: 50000 }; // (the whole copy's triangles at most: two coin piles came out of the build at 47 k and 78 k)
const SHADE = 75;
export const OKAARA_PROPS = () => HOARD.map((h) => h.name);

let seed = 2828;
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
function noise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz, u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz), b = hash(ix + 1, iz), c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const fbm = (x, z) => noise(x, z) * 0.55 + noise(x * 2.1 + 5, z * 2.1) * 0.28 + noise(x * 4.3, z * 4.3 + 9) * 0.17;

// the hills of the hoard: [x, z, radius, height]; a line of them either side of the way north, more out on the plain
export const HEAPS = (() => {
  const out = [[-70, 250, 34, 16], [80, 210, 40, 22], [-110, 120, 46, 26], [95, 60, 30, 14], [-60, -40, 38, 19], [120, -110, 52, 30],
    [-140, -190, 48, 28], [70, -200, 26, 12], [-30, 330, 22, 9], [160, 330, 44, 18], [-200, 300, 50, 24], [230, 120, 58, 30]];
  for (let i = 0; i < 46; i++) {
    const a = rnd() * Math.PI * 2, d = 260 + rnd() * 600;
    out.push([Math.sin(a) * d, Math.cos(a) * d - 120, 25 + rnd() * 55, 8 + rnd() * 30]);
  }
  return out.filter(([x, z, r]) => Math.hypot(x - GREAT.x, z - GREAT.z) > SHELL.rx + r * 0.6 + 20 && Math.abs(x) > r * 0.45 + 18 - Math.min(0, z) * 0);
})();
// the spires: [x, z, base radius, height]
export const SPIRES = [[-150, 30, 13, 92], [140, -30, 11, 74], [-95, -150, 15, 118], [110, -230, 12, 86], [210, 40, 10, 66], [-230, 160, 14, 104],
  [-40, 120, 7, 48], [52, -95, 8, 58], [-300, -80, 16, 130], [320, -180, 15, 122], [260, 310, 10, 70], [-330, 360, 12, 88]];

// one heap's rise at a point (0 off it)
const heapAt = (x, z, [hx, hz, r, h]) => {
  const d = Math.hypot(x - hx, z - hz) / r;
  if (d >= 1) return 0;
  const k = Math.pow(1 - d * d, 0.8);
  return h * k * (0.82 + 0.36 * fbm(x * 0.05 + hx, z * 0.05 + hz));
};
// how much of the ground at a point is the hoard (for its colours): 0 bare dust, 1 heaped
function junkAt(x, z) {
  let j = 0;
  for (const H of HEAPS) { const d = Math.hypot(x - H[0], z - H[1]) / H[2]; if (d < 1.25) j = Math.max(j, 1 - smooth(0.82, 1.22, d)); }
  // (and strewn round the great heap's foot and down the way in)
  const g = Math.hypot(x - GREAT.x, z - GREAT.z) / SHELL.rx;
  j = Math.max(j, 1 - smooth(1.0, 1.5, g));
  return Math.max(j, 0.35 * smooth(0.55, 0.85, fbm(x * 0.02, z * 0.02)));
}
// the ground's height: low dunes of dust, the heaps on them, flat under the great heap and in its palace
export function okGround(x, z) {
  const g = Math.hypot(x - GREAT.x, z - GREAT.z), flat = smooth(SHELL.rx * 0.9, SHELL.rx + 70, g);
  let y = flat * (fbm(x * 0.006, z * 0.006) * 9 - 2);
  for (const H of HEAPS) y += heapAt(x, z, H);
  return y;
}

// The hoard seen as one surface: a canvas of stolen things piled (coins, plates, boxes, rods, in gold, bronze, rust,
// grey, a little paint), and a bump from the same shapes. `gold`: coins only. Tiles.
function hoardTexture(gold = false, size = 1024) {
  const c = document.createElement('canvas'), b = document.createElement('canvas');
  c.width = c.height = b.width = b.height = size;
  const g = c.getContext('2d'), h = b.getContext('2d');
  g.fillStyle = gold ? '#8a6420' : '#1e150c'; g.fillRect(0, 0, size, size);
  h.fillStyle = '#000'; h.fillRect(0, 0, size, size);
  const COL = gold ? ['#d8a84a', '#c4902e', '#e8c470', '#a8781e', '#f0d68a'] : ['#9a7a44', '#7a5430', '#5e3a22', '#8a8c88', '#505450', '#a88a50', '#3e4648', '#6a3424', '#948c78', '#3a3a30', '#b09460'];
  const n = gold ? 5200 : 3800;
  // each shape drawn where it lands and again across the edges it runs over, so the canvas tiles
  const draw = (fn, x, y, r) => { for (const ox of [0, -size, size]) for (const oy of [0, -size, size]) { const X = x + ox, Y = y + oy; if (X < -r || X > size + r || Y < -r || Y > size + r) continue; fn(X, Y); } };
  for (let i = 0; i < n; i++) {
    const t = i / n, kind = gold ? 0 : rnd() < 0.5 ? 0 : rnd() < 0.7 ? 1 : 2;
    const x = rnd() * size, y = rnd() * size, col = COL[Math.floor(rnd() * COL.length)], a = rnd() * Math.PI;
    // (the big things first, the small ones over them)
    const scale = (1 - t * 0.6) * (gold ? 1.4 : 2.4);
    if (kind === 0) {
      const r = (gold ? 5 + rnd() * 9 : 4 + rnd() * 10) * scale, sq = 0.45 + rnd() * 0.55;
      draw((X, Y) => {
        g.save(); g.translate(X + r * 0.25, Y + r * 0.3); g.rotate(a); g.scale(1, sq);
        g.fillStyle = 'rgba(0,0,0,0.55)'; g.beginPath(); g.arc(0, 0, r * 1.08, 0, Math.PI * 2); g.fill(); g.restore();
        g.save(); g.translate(X, Y); g.rotate(a); g.scale(1, sq);
        const sg = g.createLinearGradient(-r, -r, r, r); sg.addColorStop(0, shade(col, 1.25)); sg.addColorStop(1, shade(col, 0.6));
        g.fillStyle = sg; g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fill();
        g.strokeStyle = 'rgba(255,240,200,0.35)'; g.lineWidth = Math.max(1, r * 0.18); g.beginPath(); g.arc(0, 0, r * 0.82, Math.PI * 1.1, Math.PI * 1.9); g.stroke();
        g.strokeStyle = 'rgba(0,0,0,0.45)'; g.beginPath(); g.arc(0, 0, r, 0.1, Math.PI * 0.9); g.stroke();
        g.restore();
        h.save(); h.translate(X, Y); h.rotate(a); h.scale(1, sq);
        const gr = h.createRadialGradient(0, -r * 0.2, 0, 0, 0, r); gr.addColorStop(0, `rgba(255,255,255,${0.55 + t * 0.45})`); gr.addColorStop(1, `rgba(120,120,120,${0.4 + t * 0.4})`);
        h.fillStyle = gr; h.beginPath(); h.arc(0, 0, r, 0, Math.PI * 2); h.fill(); h.restore();
      }, x, y, r);
    } else {
      const w = (kind === 1 ? 14 + rnd() * 40 : 40 + rnd() * 70) * scale, hh = kind === 1 ? w * (0.4 + rnd() * 0.8) : 3 + rnd() * 5;
      draw((X, Y) => {
        const off = Math.min(w, hh) * 0.3 + 2;
        g.save(); g.translate(X + off, Y + off); g.rotate(a);
        g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(-w / 2 - 1, -hh / 2 - 1, w + 2, hh + 2); g.restore();
        g.save(); g.translate(X, Y); g.rotate(a);
        const sg = g.createLinearGradient(0, -hh / 2, 0, hh / 2); sg.addColorStop(0, shade(col, 1.2)); sg.addColorStop(1, shade(col, 0.65));
        g.fillStyle = sg; g.fillRect(-w / 2, -hh / 2, w, hh);
        g.fillStyle = 'rgba(255,240,210,0.25)'; g.fillRect(-w / 2, -hh / 2, w, Math.max(1, hh * 0.15));
        g.fillStyle = 'rgba(0,0,0,0.4)'; g.fillRect(-w / 2, hh / 2 - Math.max(1, hh * 0.15), w, Math.max(1, hh * 0.15));
        g.restore();
        h.save(); h.translate(X, Y); h.rotate(a);
        h.fillStyle = `rgba(${200 + t * 55 | 0},${200 + t * 55 | 0},${200 + t * 55 | 0},0.9)`; h.fillRect(-w / 2, -hh / 2, w, hh); h.restore();
      }, x, y, Math.max(w, hh));
    }
  }
  const map = new THREE.CanvasTexture(c), bump = new THREE.CanvasTexture(b);
  map.colorSpace = THREE.SRGBColorSpace;
  for (const t of [map, bump]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; }
  return { map, bump };
}

// a #rrggbb colour lightened or darkened
function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16), c = (v) => Math.max(0, Math.min(255, Math.round(v * k)));
  return `rgb(${c(n >> 16)},${c((n >> 8) & 255)},${c(n & 255)})`;
}

// a material of the hoard (the junk, or the coins), its colour varied by the vertices'
function hoardMaterial(tex, { gold = false, repeat = 1 } = {}) {
  tex.map.repeat.set(repeat, repeat);
  tex.bump.repeat.set(repeat, repeat);
  return new THREE.MeshStandardMaterial({ map: tex.map, bumpMap: tex.bump, bumpScale: gold ? 1.4 : 2.2, metalness: gold ? 0.85 : 0.5, roughness: gold ? 0.34 : 0.55, vertexColors: true });
}

// A tube along z of an arch's cross-section (`pts`, x and y, the arch from its left foot over to its right), from z0 to z1
function archTube(pts, z0, z1, rings = 12) {
  const pos = [], uv = [], idx = [];
  for (let r = 0; r <= rings; r++) {
    const z = z0 + ((z1 - z0) * r) / rings;
    let run = 0;
    pts.forEach(([x, y], i) => { if (i) run += Math.hypot(x - pts[i - 1][0], y - pts[i - 1][1]); pos.push(x, y, z); uv.push(run / 6, z / 6); });
  }
  const n = pts.length;
  for (let r = 0; r < rings; r++) for (let i = 0; i < n - 1; i++) { const a = r * n + i, b = a + n; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

export class Okaara {
  constructor({ engine }) {
    this.engine = engine;
    this.scene = new THREE.Scene();
    this.physics = new Physics();
    this.interactables = [];
    this.updaters = [];
    this.inside = 0; // how far the camera's into the great heap (its light damped in there)
  }

  build() {
    const s = this.scene;
    s.fog = new THREE.FogExp2(0xb48c60, 0.0011);
    this.fogBase = s.fog.color.clone();
    s.environment = this.engine.envMap;
    s.environmentIntensity = 0.32;
    s.userData.exposure = 1.0;
    s.userData.far = 3200;
    s.userData.near = 0.1;
    this.sky = createSky('okaara', 1500);
    s.add(this.sky);
    const sunDir = (this.sunDir = this.sky.userData.uniforms.uSunDir.value);
    this.hemi = new THREE.HemisphereLight(0x8aa4c8, 0x5a3a1c, 0.75);
    this.hemiSky = this.hemi.color.clone();
    s.add(this.hemi);
    const sun = (this.sun = new THREE.DirectionalLight(0xeef2ff, 2.6));
    sun.position.copy(sunDir).multiplyScalar(200);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 1, far: 600 });
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.06;
    sun.shadow.radius = 2;
    s.add(sun, sun.target);
    this.lightBase = { hemi: this.hemi.intensity, sun: sun.intensity, env: s.environmentIntensity };
    this.junkTex = hoardTexture(false);
    this.goldTex = hoardTexture(true);
    this.junk = hoardMaterial(this.junkTex, { repeat: 1 });
    this.gold = hoardMaterial(this.goldTex, { gold: true, repeat: 1 });
    this.smash = new Smash(this.physics, s);
    this.buildGround();
    this.buildSpires();
    this.buildGreat();
    this.buildPalace();
    this.buildHoard();
    return this;
  }

  // The plain and its heaps: one mesh of the ground's heights, its dust (the sand's texture, rust-coloured) turned to the
  // hoard's texture where `junkAt` says the hoard is (a blend in its shader by a vertex weight); the same heights its
  // collider, every 5 m.
  buildGround() {
    const n = 400, geo = new THREE.PlaneGeometry(SIZE, SIZE, n, n).rotateX(-Math.PI / 2);
    geo.translate(0, 0, -150);
    const P = geo.attributes.position, col = new Float32Array(P.count * 3), jk = new Float32Array(P.count);
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), z = P.getZ(i), y = okGround(x, z);
      P.setY(i, y);
      const j = junkAt(x, z), patch = fbm(x * 0.03, z * 0.03);
      jk[i] = j;
      // rust and ochre dust, darker in its hollows; the hoard's own colours from its texture, shaded a little by height
      const dust = [0.86 + patch * 0.12, 0.6 + patch * 0.1, 0.42 + patch * 0.06], sh = 0.78 + 0.22 * smooth(-2, 12, y);
      for (let k = 0; k < 3; k++) col[i * 3 + k] = (dust[k] * (1 - j) + (0.9 + patch * 0.2) * j) * sh;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aJunk', new THREE.BufferAttribute(jk, 1));
    geo.computeVertexNormals();
    const mat = this.dustMaterial(500, true);
    const ground = (this.ground = new THREE.Mesh(geo, mat));
    ground.receiveShadow = true;
    this.scene.add(ground);
    this.physics.fixedHeights(SIZE - 10, SIZE - 10, 400, 400, (x, z) => okGround(x, z), 0, -150);
  }

  // The ground's material: its dust (the sand's texture, rust-coloured, `rep` tiles over its uvs) turned to the hoard's
  // texture by a vertex weight (`aJunk`), the junk's colour, shine and bump blended in its shader; `world`: the junk laid
  // by the world's x and z (the ground), or by the mesh's own uvs in metres (the great heap's sides)
  dustMaterial(rep, world, max = 0.55) {
    const mat = pbrMaterial('gravelly_sand', { repeat: [rep, rep], tint: new THREE.Color(0.95, 0.72, 0.52) });
    mat.vertexColors = true;
    const u = { uJunk: { value: this.junkTex.map }, uJunkBump: { value: this.junkTex.bump }, uJunkRep: { value: 0.14 }, uJunkMax: { value: max } };
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aJunk;\nvarying float vJunk;\nvarying vec2 vJuv;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>\nvJunk = aJunk;\nvJuv = ${world ? '(modelMatrix * vec4(position, 1.0)).xz' : 'uv * 2000.0'};`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uJunk, uJunkBump;\nuniform float uJunkRep, uJunkMax;\nvarying float vJunk;\nvarying vec2 vJuv;')
        // (the hoard over the dust: its colour, a shine, its shapes' bump in the normal)
        .replace('#include <map_fragment>', `#include <map_fragment>
          float jk = smoothstep(0.15, 0.85, vJunk) * uJunkMax;
          vec3 junkCol = texture2D(uJunk, vJuv * uJunkRep).rgb;
          diffuseColor.rgb = mix(diffuseColor.rgb, junkCol * 0.72, jk);`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.55, jk);')
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, 0.5, jk);')
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          { vec2 q = vJuv * uJunkRep; float e = 1.0 / 1024.0;
            float h0 = texture2D(uJunkBump, q).r, hx = texture2D(uJunkBump, q + vec2(e, 0.0)).r, hz = texture2D(uJunkBump, q + vec2(0.0, e)).r;
            vec3 bn = normalize(vec3((h0 - hx) * 3.0, 1.0, (h0 - hz) * 3.0));
            normal = normalize(mix(normal, normalize((viewMatrix * vec4(bn, 0.0)).xyz), jk * 0.7)); }`);
    };
    mat.customProgramCacheKey = () => `okaara-dust-${world ? 'w' : 'u'}`;
    return mat;
  }

  // The spires: the hoard piled up into towers, each a lumpy cone of it leaning a little, its colours by height (the
  // dust settled at its foot), all in one mesh; a hull each for its collider.
  buildSpires() {
    const geos = [];
    for (const [x, z, r, h] of SPIRES) {
      const y0 = okGround(x, z) - 2, lean = V((rnd() - 0.5) * 0.12, 1, (rnd() - 0.5) * 0.12).normalize();
      const geo = new THREE.CylinderGeometry(r * 0.1, r * 0.6, h * 0.95, 28, 24, true);
      geo.translate(0, h * 0.475, 0);
      const P = geo.attributes.position, col = [];
      for (let i = 0; i < P.count; i++) {
        const px = P.getX(i), py = P.getY(i), pz = P.getZ(i), a = Math.atan2(px, pz), k = py / h;
        // (lumps of it bulging out, smaller up the spire)
        const bulge = 1 + 0.32 * (fbm(a * 2.2 + x, py * 0.08 + z) - 0.45) + 0.18 * Math.sin(py * 0.21 + a * 3 + x);
        P.setX(i, px * bulge); P.setZ(i, pz * bulge);
        P.setY(i, py);
        const dust = 1 - smooth(0, 0.25, k);
        col.push(0.62 - dust * 0.1, 0.56 - dust * 0.14, 0.5 - dust * 0.18);
      }
      geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), lean);
      geo.applyQuaternion(q);
      geo.translate(x, y0, z);
      // (its uvs round it)
      const uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * r * 0.9, uv.getY(i) * h * 0.14);
      geos.push(geo);
      // the collider: a hull of the cone's points
      const pts = new Float32Array(P.count * 3);
      for (let i = 0; i < P.count; i++) { pts[i * 3] = P.getX(i); pts[i * 3 + 1] = P.getY(i); pts[i * 3 + 2] = P.getZ(i); }
      const hull = RAPIER.ColliderDesc.convexHull(pts);
      if (hull) this.physics.fixedCollider(hull.setFriction(0.8));
    }
    const geo = mergeGeometries(geos, false);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, this.junkFor(0.11));
    mesh.castShadow = mesh.receiveShadow = true;
    this.scene.add(mesh);
    this.spireMesh = mesh;
  }

  // a copy of the junk's material at another tiling (its own textures' repeat)
  junkFor(rep, gold = false) {
    const src = gold ? this.goldTex : this.junkTex, t = { map: src.map.clone(), bump: src.bump.clone() };
    for (const k of ['map', 'bump']) { t[k].needsUpdate = true; t[k].repeat.set(rep, rep); }
    return hoardMaterial(t, { gold, repeat: rep });
  }

  // The great heap: an ellipsoid of the hoard, lumped and spired, its mouth cut in the south face; a tunnel of the arch's
  // section from the mouth to the palace. Trimeshes for both.
  buildGreat() {
    const geo = new THREE.SphereGeometry(1, 200, 100, 0, Math.PI * 2, 0, Math.PI * 0.53).toNonIndexed();
    const P = geo.attributes.position, v = V(0, 0, 0);
    for (let i = 0; i < P.count; i++) { this.greatShape(v.set(P.getX(i), P.getY(i), P.getZ(i)), v); P.setXYZ(i, v.x, v.y, v.z); }
    const keep = this.cutDoor(geo, (c) => c.z > 0 && Math.abs(c.x) < DOOR.w / 2 && c.y < DOOR.h);
    // (the biggest of the heaps: in the ground's own material, dust over the hoard, its uvs the ground's (by x and z,
    // by height on the steep), the junk a little stronger up its slopes)
    const uvs = [], cols = [], jks = [];
    for (let i = 0; i < keep.length; i += 3) {
      const x = keep[i], y = keep[i + 1], z = keep[i + 2], wx = x + GREAT.x, wz = z + GREAT.z;
      const top = smooth(0.62, 0.8, y / SHELL.ry), round = Math.atan2(x, z) * SHELL.rx;
      uvs.push((round * (1 - top) + x * top) / 2000, (y * (1 - top) + z * top) / 2000);
      const patch = fbm(wx * 0.03, wz * 0.03 + y * 0.03), sh = 0.8 + 0.2 * smooth(0, 40, y);
      cols.push((0.86 + patch * 0.12) * sh, (0.6 + patch * 0.1) * sh, (0.42 + patch * 0.06) * sh);
      jks.push(0.45 + 0.55 * smooth(3, 22, y) * (0.5 + 0.5 * fbm(wx * 0.04, wz * 0.04)));
    }
    const shell = this.meshOf(keep, uvs, cols, this.dustMaterial(500, false, 0.9), GREAT);
    shell.geometry.setAttribute('aJunk', new THREE.Float32BufferAttribute(jks, 1));
    shell.castShadow = shell.receiveShadow = true;
    this.great = shell;
    this.physics.fixedTrimesh(shell);
    // the tunnel: an arch (straight sides, a round top) from inside the palace's wall out past the mouth
    const w = DOOR.w / 2, top = DOOR.h - w, pts = [];
    pts.push([-w, -1], [-w, top]);
    for (let i = 1; i < 16; i++) { const a = Math.PI - (i / 16) * Math.PI; pts.push([Math.cos(a) * w, top + Math.sin(a) * w]); }
    pts.push([w, top], [w, -1]);
    const tgeo = archTube(pts, CAVE.r - 9, SHELL.rz + 5, 16);
    const tc = [];
    for (let i = 0; i < tgeo.attributes.position.count; i++) { const z = tgeo.attributes.position.getZ(i), k = smooth(CAVE.r, SHELL.rz, z); tc.push(0.55 + 0.35 * k, 0.5 + 0.3 * k, 0.45 + 0.25 * k); }
    tgeo.setAttribute('color', new THREE.Float32BufferAttribute(tc, 3));
    const tunnel = new THREE.Mesh(tgeo, this.junkFor(0.16));
    tunnel.material.side = THREE.DoubleSide;
    tunnel.position.copy(GREAT);
    tunnel.castShadow = tunnel.receiveShadow = true;
    this.scene.add(tunnel);
    this.tunnel = tunnel;
    this.physics.fixedTrimesh(tunnel);
  }

  // the great heap's outside along a direction from its middle (in its own frame): an ellipsoid lumped by noise, the top's
  // own spires bumped out of it
  greatShape(dir, out) {
    const d = _gd.copy(dir).normalize();
    let k = 1 + 0.3 * (fbm(d.x * 1.3 + 3, d.z * 1.3 + d.y) - 0.45) + 0.13 * (fbm(d.x * 3.2 + 1, d.z * 3.2 + d.y * 2) - 0.45) + 0.06 * (noise(d.x * 9, d.z * 9 + d.y * 5) - 0.5);
    for (const t of TIPS) k += 0.1 * Math.exp(-d.distanceToSquared(t) / 0.05);
    k += 0.05 * (noise(d.x * 7 + 5, d.z * 7 + d.y * 6) - 0.5);
    return out.set(d.x * SHELL.rx * k, Math.max(-3, d.y * SHELL.ry * k), d.z * SHELL.rz * k);
  }

  // a sphere's triangles with those whose middle passes `cut` dropped (in its own frame), as a flat list of positions
  cutDoor(geo, cut) {
    const P = geo.attributes.position, keep = [], c = V(0, 0, 0);
    for (let t = 0; t < P.count; t += 3) {
      c.set(0, 0, 0);
      for (let k = 0; k < 3; k++) c.x += P.getX(t + k) / 3, c.y += P.getY(t + k) / 3, c.z += P.getZ(t + k) / 3;
      if (cut(c)) continue;
      for (let k = 0; k < 3; k++) keep.push(P.getX(t + k), P.getY(t + k), P.getZ(t + k));
    }
    return keep;
  }

  meshOf(pos, uv, col, mat, at) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat);
    m.position.copy(at);
    this.scene.add(m);
    return m;
  }

  // The palace: the inside of the great heap, a cave of the hoard (the dome's inside, lumpier than its out, darker toward
  // the top), its floor heaped with gold, the battery's mound in the middle; its light the battery's and a warm fill.
  buildPalace() {
    const geo = new THREE.SphereGeometry(1, 140, 60, 0, Math.PI * 2, 0, Math.PI * 0.5).toNonIndexed();
    const P = geo.attributes.position, d = V(0, 0, 0);
    for (let i = 0; i < P.count; i++) {
      d.set(P.getX(i), P.getY(i), P.getZ(i)).normalize();
      const k = 1 + 0.12 * (fbm(d.x * 3.1 + 11, d.z * 3.1 + d.y * 2) - 0.45) + 0.05 * (noise(d.x * 11, d.z * 11 + d.y * 7) - 0.5);
      P.setXYZ(i, d.x * CAVE.r * k, d.y * CAVE.h * k, d.z * CAVE.r * k);
    }
    const keep = this.cutDoor(geo, (c) => c.z > 0 && Math.abs(c.x) < DOOR.w / 2 && c.y < DOOR.h);
    // (inward: each triangle turned over)
    for (let i = 0; i < keep.length; i += 9) for (let k = 0; k < 3; k++) { const t = keep[i + 3 + k]; keep[i + 3 + k] = keep[i + 6 + k]; keep[i + 6 + k] = t; }
    const uvs = [], cols = [];
    for (let i = 0; i < keep.length; i += 3) {
      const x = keep[i], y = keep[i + 1], z = keep[i + 2];
      uvs.push((Math.atan2(x, z) / (Math.PI * 2) + 0.5) * 34, y * 0.12);
      const c = 0.85 - 0.45 * smooth(4, CAVE.h, y);
      cols.push(c, c * 0.92, c * 0.84);
    }
    const dome = this.meshOf(keep, uvs, cols, this.junkFor(1), GREAT);
    dome.receiveShadow = true;
    this.dome = dome;
    this.physics.fixedTrimesh(dome);
    // the floor's gold: drifts of coin against the walls and round the mound, the mound itself (both in the coins'
    // material, one mesh: a grid over the floor raised by them)
    const n = 120, fg = new THREE.PlaneGeometry(CAVE.r * 2, CAVE.r * 2, n, n).rotateX(-Math.PI / 2);
    const FP = fg.attributes.position, fc = [];
    for (let i = 0; i < FP.count; i++) {
      const x = FP.getX(i), z = FP.getZ(i);
      FP.setY(i, this.palaceFloor(x + GREAT.x, z + GREAT.z) + 0.02);
      const g = 0.8 + 0.25 * fbm(x * 0.2, z * 0.2);
      fc.push(g, g * 0.95, g * 0.88);
    }
    fg.setAttribute('color', new THREE.Float32BufferAttribute(fc, 3));
    fg.computeVertexNormals();
    const floor = new THREE.Mesh(fg, this.junkFor(0.6, true));
    floor.material.roughness = 0.5; // (as a mirror it caught the palace's lights and bloomed white)
    floor.position.set(GREAT.x, 0, GREAT.z);
    floor.receiveShadow = true;
    this.scene.add(floor);
    this.floor = floor;
    this.physics.fixedHeights(CAVE.r * 2, CAVE.r * 2, 60, 60, (x, z) => this.palaceFloor(x, z), GREAT.x, GREAT.z);
    // the battery on the mound, and the palace's light
    const battery = (this.battery = createOrangeBattery());
    battery.position.copy(DAIS);
    battery.rotation.y = 0;
    this.scene.add(battery);
    // (from high in the dome, and by the way in: from low over the mound it whited the gold out under the bloom)
    this.caveLight = new THREE.PointLight(0xffa24a, 0, 90, 1.4);
    this.caveLight.position.copy(GREAT).add(V(0, CAVE.h - 6, 0));
    this.caveFill = new THREE.PointLight(0xffb878, 0, 60, 1.6);
    this.caveFill.position.copy(GREAT).add(V(-6, 22, 30));
    this.scene.add(this.caveLight, this.caveFill);
  }

  // the palace's floor: the gold mound in the middle and drifts against the wall (0 outside the cave)
  palaceFloor(x, z) {
    const lx = x - GREAT.x, lz = z - GREAT.z, d = Math.hypot(lx, lz);
    if (d > CAVE.r + 2) return 0;
    const mound = 3.2 * Math.pow(Math.max(0, 1 - (Math.hypot(lx - (DAIS.x - GREAT.x), lz - (DAIS.z - GREAT.z)) / 9) ** 2), 0.75);
    const drift = 5 * smooth(CAVE.r * 0.55, CAVE.r * 0.98, d) * (0.6 + 0.6 * fbm(lx * 0.08, lz * 0.08));
    // (the way in from the tunnel kept clear)
    const lane = 1 - smooth(DOOR.w * 0.4, DOOR.w * 0.9, Math.abs(lx)) * (lz > 0 ? 1 : 0);
    return Math.max(mound, drift * (lz > CAVE.r * 0.4 ? 1 - lane : 1)) + 0.25 * fbm(lx * 0.5, lz * 0.5);
  }

  // ---- The hoard: each downloaded thing merged by material and drawn instanced, one draw a material for all its copies,
  // the copies within its role's distance of the camera; each copy a box on one fixed body for its collider.
  buildHoard() {
    const kinds = (this.kinds = {});
    for (const h of HOARD) if (hasProp(h.name)) { const k = this.kindOf(h); if (k.parts.length) kinds[h.name] = k; } // (nothing to draw, no copies: no colliders for nothing)
    if (!Object.keys(kinds).length) return;
    this.hoardBody = this.physics.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    const pick = (role) => { const ks = HOARD.filter((h) => h.role === role && kinds[h.name]); let r = rnd() * ks.reduce((a, h) => a + h.w, 0); for (const h of ks) if ((r -= h.w) <= 0) return kinds[h.name]; return kinds[ks[0]?.name]; };
    const near = (x, z) => Math.abs(x) < 240 && z > -260 && z < 480; // (the way in, where the camera goes)
    // on the heaps: small things all over them, a few big ones out of their sides
    for (const H of HEAPS) {
      const [hx, hz, r, h] = H, dense = near(hx, hz) ? 2.6 : 0.9;
      const nSmall = Math.round(Math.min(90, r * h * 0.05 * dense)), nMid = Math.round(Math.min(6, r * h * 0.004 * dense + rnd())), nBig = r > 40 && rnd() < 0.6 ? 1 : 0;
      for (let i = 0; i < nSmall; i++) this.onGround(pick('small'), hx, hz, r * 0.95, { sink: 0.3 });
      for (let i = 0; i < nMid; i++) this.onGround(pick('mid'), hx, hz, r * 0.75, { sink: 0.35, tilt: 0.5 });
      for (let i = 0; i < nBig; i++) this.onGround(pick('big'), hx, hz, r * 0.6, { sink: 0.4, tilt: 0.6 });
    }
    // strewn on the plain along the way in, and here and there further out
    for (let i = 0; i < 260; i++) { const x = (rnd() - 0.5) * 420, z = -230 + rnd() * 700; this.onGround(pick('small'), x, z, 0, { sink: 0.2 }); }
    for (let i = 0; i < 60; i++) { const x = (rnd() - 0.5) * 460, z = -220 + rnd() * 680; this.onGround(pick('mid'), x, z, 0, { sink: 0.25, tilt: 0.9 }); }
    for (let i = 0; i < 18; i++) { const a = rnd() * 6.28, d = 280 + rnd() * 520; this.onGround(pick('big'), Math.sin(a) * d, Math.cos(a) * d - 150, 0, { sink: 0.3, tilt: 0.5 }); }
    // the wrecks: the ship on its side in the dust west of the way in, the cruiser crashed far to the east, the shuttle
    // nose down in the heap by the second spire, a second ship out on the plain
    const wreck = (name, x, z, yaw, tilt, roll, sink, s = 1) => { const k = kinds[name]; if (k) this.put(k, V(x, okGround(x, z), z), { yaw, pitch: tilt, roll, sink, scale: s }); };
    wreck('dutch_ship', -150, 160, 0.5, 0.08, 1.0, 0.18);
    wreck('dutch_ship', 330, 240, -2.1, -0.1, -0.9, 0.2, 0.9);
    wreck('alien_cruiser', 420, -60, 2.4, 0.22, 0.3, 0.22);
    wreck('space_shuttle', 128, -18, -0.6, 1.15, 0.2, 0.3);
    // the great heap: its outside stuck through with things, the mouth's two guardians
    this.onGreat(kinds, pick);
    // the towers: what the spires are piled of
    this.onSpires(pick);
    // the palace: its floor's treasure, its walls' heaps, the throne behind the battery's mound
    this.onPalace(kinds, pick);
    for (const k of Object.values(kinds)) this.instance(k);
    this.hoardAt = V(1e9, 0, 0);
  }

  // a downloaded thing, merged by material (its parts and their materials, its box at rest)
  kindOf(h) {
    const src = prop(h.name);
    src.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(src), merged = mergeByMaterial(src);
    const tri = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3;
    const total = merged.children.reduce((a, m) => a + (m.isMesh ? tri(m.geometry) : 0), 0), cap = CAP[h.role] ?? 20000;
    const parts = merged.children.filter((m) => m.isMesh).map((m) => {
      // (a map on the second uvs the merge dropped: the cruiser's occlusion)
      if (m.material.aoMap && !m.geometry.attributes.uv1) { m.material = m.material.clone(); m.material.aoMap = null; }
      // (the relief's scan came out rose: weathered stone)
      if (h.name === 'lamassu') { m.material = m.material.clone(); m.material.color.setRGB(0.78, 0.8, 0.84); }
      m.updateMatrix();
      // (its whole self cut to the cap, and a copy of a share of it for far off and for its shadow)
      const multi = Array.isArray(m.material); // (a part in several materials keeps its groups: not simplified)
      let geo = !multi && total > cap ? simplified(m.geometry, cap / total, 0.02) : m.geometry;
      if (!multi && total > cap && tri(geo) > (cap / total) * tri(m.geometry) * 1.4) geo = sloppy(m.geometry, cap / total); // (pieces it couldn't join: the coins)
      const far = multi ? m.geometry : sloppy(geo, (FAR[h.role] ?? 0.1) * Math.min(1, tri(m.geometry) / tri(geo))); // (a share of the whole, from its capped self)
      for (const g of [geo, far]) g.computeBoundingSphere();
      return { geo, far, mat: m.material, local: m.matrix.clone() };
    });
    return { ...h, parts, box, size: box.getSize(V(0, 0, 0)), list: [], near: [], far: [], shade: [] };
  }

  // one copy of a thing at a point (its foot there, sunk `sink` of its height), turned (`yaw`, then `pitch` and `roll`),
  // scaled; its collider a box (skipped for the tiny ones, under 15 cm)
  put(k, at, { yaw = rnd() * 6.28, pitch = 0, roll = 0, sink = 0, scale = 1 } = {}) {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ'));
    const s = scale, size = _hs.copy(k.size).multiplyScalar(s), c = k.box.getCenter(_hc).multiplyScalar(s);
    const pos = at.clone().add(_hu.set(0, -size.y * sink - k.box.min.y * s, 0).applyQuaternion(q).add(_hv.set(0, 0, 0)));
    const M = new THREE.Matrix4().compose(pos, q, _hw.set(s, s, s));
    const centre = c.clone().applyQuaternion(q).add(pos);
    k.list.push({ M, pos: centre, r: size.length() / 2 });
    if (size.y > 0.15 || size.x > 0.6) {
      const desc = RAPIER.ColliderDesc.cuboid(size.x / 2, size.y / 2, size.z / 2).setTranslation(centre.x, centre.y, centre.z).setRotation(q).setFriction(0.8);
      this.physics.world.createCollider(desc, this.hoardBody);
    }
    return centre;
  }

  // a copy on the ground within `r` of (x, z) (the heaps are the ground), leaning with the slope and a little more
  onGround(k, x, z, r, { sink = 0.25, tilt = 0.25 } = {}) {
    if (!k) return;
    const a = rnd() * 6.28, d = Math.sqrt(rnd()) * r, px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d;
    // (none in the way in's lane, nor in the great heap's mouth)
    if (Math.abs(px) < 7 && pz > MOUTH.z - 5 && pz < MOUTH.z + 30) return;
    const y = okGround(px, pz), gx = okGround(px + 1, pz) - y, gz = okGround(px, pz + 1) - y;
    const [s0, s1] = k.s ?? [1, 1];
    this.put(k, V(px, y, pz), { pitch: Math.atan(gz) * 0.8 + (rnd() - 0.5) * tilt, roll: -Math.atan(gx) * 0.8 + (rnd() - 0.5) * tilt, sink: sink * (0.6 + rnd() * 0.8), scale: s0 + rnd() * (s1 - s0) });
  }

  // the great heap's outside: things sticking out of it all over (not in its mouth), and the two lamassu either side of
  // the mouth facing out, a sphinx on the slope over it
  onGreat(kinds, pick) {
    const d = V(0, 0, 0), p = V(0, 0, 0);
    const out = (role, n, sink) => {
      for (let i = 0; i < n; i++) {
        d.set(rnd() * 2 - 1, 0.05 + rnd() * 0.95, rnd() * 2 - 1).normalize();
        this.greatShape(d, p);
        // (none in the mouth, nor over it where Larfleeze stands: `PERCH`)
        if (p.z > SHELL.rz * 0.6 && Math.abs(p.x) < DOOR.w * 1.6 && p.y < DOOR.h + 12) continue;
        if (p.z > SHELL.rz * 0.6 && Math.abs(p.x) < 14 && p.y < 52) continue;
        const k = pick(role);
        if (!k) continue;
        const [s0, s1] = k.s ?? [1, 1], n2 = d.clone(), tiltK = 0.6;
        const yaw = Math.atan2(n2.x, n2.z), pitch = Math.acos(Math.min(1, n2.y)) * tiltK;
        this.put(k, p.clone().add(GREAT), { yaw, pitch, roll: (rnd() - 0.5) * 0.6, sink, scale: s0 + rnd() * (s1 - s0) });
      }
    };
    out('small', 420, 0.35);
    out('mid', 110, 0.4);
    out('big', 40, 0.45);
    const lm = kinds.lamassu;
    if (lm) for (const sx of [-1, 1]) this.put(lm, V(sx * (DOOR.w / 2 + 1.6), okGround(sx * 10, MOUTH.z), MOUTH.z + 1), { yaw: -sx * Math.PI / 2, sink: 0.02, scale: 1.25 });
    const sp = kinds.sphinx;
    if (sp) { d.set(0.35, 0.55, 0.76).normalize(); this.greatShape(d, p); this.put(sp, p.clone().add(GREAT), { yaw: 0.4, pitch: -0.3, sink: 0.3, scale: 1.2 }); }
  }

  // the spires piled of the big things: round each, up its height, at its side and turned every way
  onSpires(pick) {
    for (const [x, z, r, h] of SPIRES) {
      let y = okGround(x, z) - 1;
      while (y < h * 0.92) {
        const k = y > h * 0.55 && rnd() < 0.5 ? pick('mid') : pick('big');
        if (!k) break;
        const t = y / h, rr = r * (1 - t * 0.8) * (0.55 + rnd() * 0.4), a = rnd() * 6.28;
        const [s0, s1] = k.s ?? [1, 1], sc = (s0 + rnd() * (s1 - s0)) * (k.role === 'big' ? 0.9 - t * 0.3 : 1.4);
        this.put(k, V(x + Math.sin(a) * rr, y, z + Math.cos(a) * rr), { yaw: rnd() * 6.28, pitch: (rnd() - 0.5) * 1.2, roll: (rnd() - 0.5) * 1.2, sink: 0.2, scale: sc });
        y += Math.min(k.size.y, k.size.z, k.size.x) * sc * (0.5 + rnd() * 0.35);
      }
      // a crown on each: one of the statues or a capsule up top
      const k = pick('mid');
      if (k) this.put(k, V(x, okGround(x, z) + h * 0.96, z), { yaw: rnd() * 6.28, pitch: (rnd() - 0.5) * 0.4, sink: 0.25, scale: 1.6 });
    }
  }

  // the palace's floor and walls (inside CAVE): gold heaped up the walls, the chests and the crowns about the mound,
  // statues standing round, the throne behind the battery
  onPalace(kinds, pick) {
    const P = (a, d) => [GREAT.x + Math.sin(a) * d, GREAT.z + Math.cos(a) * d];
    for (let i = 0; i < 220; i++) {
      const a = rnd() * 6.28, d = CAVE.r * (0.55 + rnd() * 0.42);
      // (the way in from the tunnel kept clear)
      if (Math.abs(Math.sin(a) * d) < DOOR.w * 0.6 && Math.cos(a) > 0) continue;
      const [x, z] = P(a, d), k = pick('small');
      if (!k) continue;
      const [s0, s1] = k.s ?? [1, 1];
      this.put(k, V(x, this.palaceFloor(x, z), z), { pitch: (rnd() - 0.5) * 0.5, roll: (rnd() - 0.5) * 0.5, sink: 0.25, scale: s0 + rnd() * (s1 - s0) });
    }
    // round the mound: what he likes best, close by
    for (let i = 0; i < 40; i++) {
      const a = rnd() * 6.28, d = 8 + rnd() * 9, [x, z] = P(a, d);
      const k = [kinds.treasure_chest, kinds.golden_crown, kinds.golden_goblet, kinds.coins_wide, kinds.globe][i % 5];
      if (!k || (Math.abs(x - HAL_SPOT.x) < 4 && Math.abs(z - HAL_SPOT.z) < 4)) continue;
      const [s0, s1] = k.s ?? [1, 1];
      this.put(k, V(x, this.palaceFloor(x, z), z), { pitch: (rnd() - 0.5) * 0.3, roll: (rnd() - 0.5) * 0.3, sink: 0.15, scale: s0 + rnd() * (s1 - s0) });
    }
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * 6.28 + 0.2, d = CAVE.r * 0.82, [x, z] = P(a, d);
      if (Math.cos(a) > 0.75) continue;
      const k = pick('mid');
      if (k) this.put(k, V(x, this.palaceFloor(x, z), z), { yaw: Math.atan2(GREAT.x - x, GREAT.z - z), pitch: (rnd() - 0.5) * 0.2, sink: 0.15, scale: 1.2 + rnd() * 0.8 });
    }
    const th = kinds.aztec_throne;
    if (th) this.put(th, V(DAIS.x, this.palaceFloor(DAIS.x, DAIS.z - 7.5), DAIS.z - 7.5), { yaw: 0, sink: 0.05, scale: 1.6 });
  }

  // a thing's copies made into one instanced mesh a material (their matrices the copy's times the part's own)
  instance(k) {
    if (!k.list.length) return;
    const n = k.list.length, cast = k.role !== 'small';
    const make = (geo, mat, local, out, shade = false) => {
      const im = new THREE.InstancedMesh(geo, mat, n);
      im.castShadow = shade;
      im.receiveShadow = !shade;
      im.frustumCulled = true;
      im.count = 0;
      im.visible = false;
      im.userData.local = local;
      if (shade) im.layers.set(1); // (shadow-only: every shadow camera sees layer 1, the camera never does)
      this.scene.add(im);
      out.push(im);
    };
    for (const part of k.parts) {
      make(part.geo, part.mat, part.local, k.near);
      make(part.far, part.mat, part.local, k.far);
      if (cast) make(part.far, part.mat, part.local, k.shade, true);
    }
  }

  // each thing's copies within its distance of the camera (again when the camera's moved 4 m)
  updateHoard(cam) {
    if (!this.kinds || cam.distanceToSquared(this.hoardAt) < 16) return;
    this.hoardAt.copy(cam);
    const m = _hm;
    for (const k of Object.values(this.kinds)) {
      if (!k.near.length) continue;
      const draw = DRAW[k.role] ** 2, near = NEAR[k.role] ** 2, shade = SHADE * SHADE;
      let a = 0, b = 0, c = 0;
      for (const e of k.list) {
        const d = e.pos.distanceToSquared(cam), r2 = e.r * e.r * 4;
        if (d > draw + r2) continue;
        const set = d < near + r2 ? k.near : k.far, i = set === k.near ? a++ : b++;
        for (const im of set) im.setMatrixAt(i, m.multiplyMatrices(e.M, im.userData.local));
        if (k.shade.length && d < shade + r2) { for (const im of k.shade) im.setMatrixAt(c, m.multiplyMatrices(e.M, im.userData.local)); c++; }
      }
      for (const [list, count] of [[k.near, a], [k.far, b], [k.shade, c]]) for (const im of list) { im.count = count; im.visible = count > 0; if (count) { im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); } }
    }
  }

  // the first fixed thing under a point, from high up (a heap, the great heap's back, a spire)
  topAt(x, z, from = 400) {
    const hit = this.physics.world.castRay(new RAPIER.Ray({ x, y: from, z }, { x: 0, y: -1, z: 0 }), from + 50, true);
    return hit ? from - hit.timeOfImpact : okGround(x, z);
  }

  // The mouth caves in (Part Nine's `okaara`, behind Hal): the hoard over it coming down, a plug of it filling the tunnel
  // at `at` (and its collider), dust out of it both ways. `quiet`: the plug only, where it came to rest (a chapter
  // started after it, `avarice`).
  collapse(at, { quiet = false } = {}) {
    if (this.plug) return;
    const s = this.scene;
    // the plug: a heap of the junk across the arch, dropped in from above
    const geo = new THREE.SphereGeometry(1, 40, 24);
    const P = geo.attributes.position, col = [];
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = 1 + 0.28 * (fbm(x * 2 + 3, z * 2 + y * 1.5) - 0.45);
      P.setXYZ(i, x * DOOR.w * 0.62 * k, Math.max(-0.2, y) * DOOR.h * 0.72 * k, z * 6 * k);
      col.push(0.8, 0.74, 0.66);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.computeVertexNormals();
    const plug = (this.plug = new THREE.Mesh(geo, this.junkFor(0.5)));
    plug.castShadow = plug.receiveShadow = true;
    plug.position.set(at.x, DOOR.h + 6, at.z);
    s.add(plug);
    this.plugBody = this.physics.fixedBox(V(at.x, DOOR.h / 2, at.z), V(DOOR.w / 2 + 0.5, DOOR.h / 2 + 0.5, 4));
    if (quiet) { plug.position.y = 0; plug.userData.down = true; return; }
    const t0 = this.time ?? 0;
    let t = 0;
    const fall = (dt) => {
      t += dt;
      const k = Math.min(1, t / 0.9);
      plug.position.y = (DOOR.h + 6) * (1 - k * k);
      return k >= 1;
    };
    this.updaters.push((dt) => { if (plug.userData.down) return; if (fall(dt)) plug.userData.down = true; });
    // what comes down over the mouth, loose (boxes of the junk if no props)
    const box = new THREE.BoxGeometry(1, 1, 1), mat = this.junkFor(0.9);
    for (let i = 0; i < 26; i++) {
      const m = new THREE.Mesh(box, mat), sz = 0.6 + rnd() * 1.6;
      m.scale.set(sz * (0.7 + rnd() * 0.8), sz * (0.5 + rnd() * 0.6), sz * (0.7 + rnd() * 0.8));
      m.position.set(at.x + (rnd() - 0.5) * DOOR.w, DOOR.h + 4 + rnd() * 14, MOUTH.z - 6 + rnd() * 10);
      m.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
      m.castShadow = m.receiveShadow = true;
      s.add(m);
      this.smash.add(m, { kind: 'loose', mass: 60 * sz, stuff: 'metal' });
    }
    // dust
    if (!this.dust) {
      const puff = glowTexture('rgba(150,118,88,0.9)', 'rgba(120,92,66,0.35)');
      this.dust = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ color: 0xb08a66, map: puff, size: 1.6, transparent: true, opacity: 0.0, depthWrite: false }));
      const n = 320, pos = new Float32Array(n * 3), vel = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { pos.set([at.x + (rnd() - 0.5) * DOOR.w, rnd() * DOOR.h, at.z + (rnd() - 0.5) * 6], i * 3); vel.set([(rnd() - 0.5) * 3, rnd() * 1.5, (rnd() - 0.5) * 9], i * 3); }
      this.dust.geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      this.dust.frustumCulled = false;
      s.add(this.dust);
      let dt0 = 0;
      this.updaters.push((dt) => {
        dt0 += dt;
        const o = this.dust.material;
        o.opacity = Math.max(0, Math.min(0.4, dt0 * 2) - Math.max(0, dt0 - 2.5) * 0.1);
        for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { pos[i * 3 + k] += vel[i * 3 + k] * dt; vel[i * 3 + k] *= 1 - dt * 0.8; }
        this.dust.geometry.attributes.position.needsUpdate = true;
      });
    }
    void t0;
  }

  // the plug blown out of the tunnel (Part Nine's `avarice`: the squad coming through): gone, its collider with it
  unplug() {
    if (!this.plug) return;
    this.plug.removeFromParent();
    this.plug.geometry.dispose();
    this.plug = null;
    if (this.plugBody) this.physics.world.removeRigidBody(this.plugBody);
    this.plugBody = null;
  }

  airBounds() {
    return { ground: (x, z) => this.floorAt(x, z), floor: (x, z) => this.floorAt(x, z), canLand: () => true, center: V(0, 0, -150), radius: 950, ceiling: 420, water: -200 };
  }
  // what's under a point: the palace's floor inside the great heap, the plain outside
  floorAt(x, z) {
    return Math.hypot(x - GREAT.x, z - GREAT.z) < CAVE.r ? this.palaceFloor(x, z) : okGround(x, z);
  }
  // inside the great heap (the palace or the tunnel)
  within(p) {
    const lx = p.x - GREAT.x, lz = p.z - GREAT.z;
    if (Math.hypot(lx, lz) < CAVE.r && p.y < CAVE.h) return true;
    return Math.abs(lx) < DOOR.w / 2 && lz > 0 && lz < SHELL.rz + 2 && p.y < DOOR.h;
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
    this.updateHoard(camera.position);
    // inside the great heap the sky's light goes: the hemisphere and the image light damped, the palace's own lit
    const k = (this.inside = THREE.MathUtils.damp(this.inside, this.within(camera.position) ? 1 : 0, 3, dt));
    const B = this.lightBase;
    // (the sun's shadow box round the camera, moved in whole texels: 120 m across in 2048)
    const step = 120 / 2048, c = camera.position, sun = this.sun;
    sun.target.position.set(Math.round(c.x / step) * step, Math.round(c.y / step) * step, Math.round(c.z / step) * step);
    sun.position.copy(sun.target.position).addScaledVector(this.sunDir, 260);
    sun.intensity = B.sun * (1 - 0.92 * k);
    this.hemi.intensity = B.hemi * (1 - 0.55 * k);
    this.hemi.color.copy(this.hemiSky).lerp(_warm, k);
    this.scene.environmentIntensity = B.env * (1 - 0.4 * k);
    this.scene.fog.color.copy(this.fogBase).lerp(new THREE.Color(0x1a0e06), k);
    for (const u of this.updaters) u(dt, t);
  }

  dispose() {
    this.physics.dispose();
    this.scene.traverse((o) => { if (o.isMesh || o.isPoints || o.isSprite) o.geometry?.dispose?.(); });
  }
}
