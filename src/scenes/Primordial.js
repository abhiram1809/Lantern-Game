import * as THREE from 'three';
import { Physics, RAPIER } from '../engine/Physics.js';
import { pbrMaterial, glowTexture } from '../fx/Textures.js';
import { prop, hasProp } from '../props/Props.js';
import { Particles } from '../fx/Particles.js';
import { MeshoptSimplifier } from 'meshoptimizer';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { sliced } from '../engine/Slice.js';

// Part Ten's flashback (Atrocitus's telling of the Guardians' lie): the young Earth, four billion years ago, where the first
// light of life rose out of the planet and the Guardians hid it in a tear inside the world, writing in the Book of Oa that
// life began on Oa. The story stages the figures and the camera; this is the place, in two sets shown one at a time
// (`view`):
//   'orbit': the Hadean Earth from space: dark green seas (iron in them), a few small black continents of basalt and
//            island arcs, the night side's volcanoes and rifts burning, a thick orange haze and heavy bands of cloud
//            (the day was a few hours long); the Moon enormous and close, as it was then, heavily cratered. The first
//            light is a point on the night side (`ORBIT.light`) that grows into a beam out into space (`firstLight`).
//   'shore': down at that place, a shore of black basalt at a red dusk: a shelf of cooled lava stepping down to a steaming
//            sea that's dark and oily and holds the sky, tide pools in the rock, the lava field behind it cracked and
//            glowing, a lava river from a spatter cone into the sea (steam where it meets the water), an escarpment of
//            basalt columns, a causeway of columns into the water, sea stacks off the headland, volcanoes on every horizon
//            erupting under their plumes, the Moon huge and low over the sea, ash and embers in the air. In the middle, on
//            the crest of a low lava blister (a tumulus: they crack along their tops), the fissure the light pours up out
//            of (`fissureLight`), and round it, in the shallow water, the first life (`motes`).
// North is -Z; the sea is north and west, the land rises south. The fissure is at the origin.
const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const PRIMORDIAL_PROPS = ['boulder'];

let seed = 4031;
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
function noise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz, u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz), b = hash(ix + 1, iz), c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const fbm = (x, z, n = 4) => { let s = 0, a = 0.5; for (let i = 0; i < n; i++) { s += a * noise(x, z); x = x * 2.03 + 17.1; z = z * 2.03 + 5.3; a *= 0.5; } return s / (1 - 0.5 ** n); };
// the nearest of a jittered grid's points (Worley's F1), for the lava's pillowed lobes
function cells(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  let m = 9;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const cx = ix + i + 0.15 + 0.7 * hash(ix + i, iz + j), cz = iz + j + 0.15 + 0.7 * hash(iz + j + 31.7, ix + i - 4.1);
    m = Math.min(m, (x - cx) ** 2 + (z - cz) ** 2);
  }
  return Math.sqrt(m);
}
const softplus = (v, k) => (v * k > 30 ? v : Math.log1p(Math.exp(k * v)) / k);

// ---------------------------------------------------------------------------------------------------------------- the shore
export const WATER_Y = 0;
// the shore's lights (the sun low in the west through the haze, the red sky's fill, the lava's, the fissure's at full)
const LIGHT = { hemi: 0.55, sun: 2.6, env: 0.65, lava: 30, entry: 26, fissure: 18 };
// the fissure: 6 m along the crest of the tumulus, a little off east-west, jagged, widest (some 70 cm) in its middle
const AXIS = -0.16;
const ALONG = V(Math.cos(AXIS), 0, Math.sin(AXIS)), ACROSS = V(-Math.sin(AXIS), 0, Math.cos(AXIS));
const CRACK = Array.from({ length: 25 }, (_, i) => {
  const s = i / 24, u = (s - 0.5) * 6.2, v = 0.11 * Math.sin(s * 17 + 1) + 0.07 * Math.sin(s * 41 + 2) + 0.04 * Math.sin(s * 83);
  const w = 0.03 + 0.33 * Math.sin(Math.PI * s) ** 0.8 * (0.82 + 0.18 * Math.sin(s * 29 + 0.5));
  return { x: ALONG.x * u + ACROSS.x * v, z: ALONG.z * u + ACROSS.z * v, w, s };
});
// the coast's line: z of the water's edge at x (the sea north of it): a headland out to the west, the bay's shore falling back
// to the east, and on north-west far off
function coastZ(x) {
  return -11.5 + 4.5 * Math.sin(x / 27 + 0.4) + 2.5 * Math.sin(x / 11 + 1.7) + 1.2 * Math.sin(x / 5.3 + 4.1)
    - 58 * Math.exp(-(((x + 105) / 42) ** 2)) + 280 * smooth(70, 900, x) - 120 * smooth(-200, -1400, x);
}
// the tide pools in the shelf round the tumulus: x, z, radius, depth
const POOLS = [[-5.6, -5.0, 2.3, 0.72], [3.9, -5.4, 1.9, 0.6], [8.6, -3.4, 1.5, 0.5], [-0.8, -7.0, 1.6, 0.55], [-9.8, -2.4, 1.9, 0.6], [11.5, -6.5, 2.2, 0.6], [-14, -6.5, 2.4, 0.5]];
// the spatter cone the lava river comes out of, and its way down to the sea
export const VENT = V(48, 0, 30);
const RIVER_PATH = [[48, 30], [45.5, 22], [41.5, 13], [37.5, 5], [33, -3], [28.5, -10], [25.5, -15.5], [24, -19.5]];
// the causeway of columns stepping into the sea west of the fissure, and the sea stacks off the headland
const CAUSEWAY = { x0: -27, x1: -12.5, z0: -16, z1: -2.5 };
const STACKS = [[-128, -98, 4.6, 16], [-104, -114, 3.4, 11], [-152, -82, 3.0, 8], [-90, -96, 2.0, 5]];

// the escarpment's face: how far inland from the coast's line (L) at x, wandering
function scarpFace(x) { return 64 - 10 * (noise(x * 0.025, 3.3) - 0.5) - 4 * (noise(x * 0.09 + 5, 1.1) - 0.5) - 1.2 * (noise(x * 0.4 + 2, 0.3) - 0.5); }
// local frame about the fissure (u along it, v across it, toward the sea negative)
const local = (x, z) => [x * ALONG.x + z * ALONG.z, x * ACROSS.x + z * ACROSS.z];
// how far (x, z) is from the crack's line and its lips (negative inside)
function crackDist(x, z) {
  let best = 9;
  for (let i = 0; i + 1 < CRACK.length; i++) {
    const a = CRACK[i], b = CRACK[i + 1], dx = b.x - a.x, dz = b.z - a.z;
    const t = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(x - a.x - dx * t, z - a.z - dz * t) - (a.w + (b.w - a.w) * t));
  }
  return best;
}

// the lava river: its line every half metre, the surface's height along it (falling all the way to the sea), its width
let river = null;
function riverLine() {
  if (river) return river;
  const pts = [];
  for (let i = 0; i + 1 < RIVER_PATH.length; i++) {
    const [ax, az] = RIVER_PATH[i], [bx, bz] = RIVER_PATH[i + 1], n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.5);
    for (let k = 0; k < n; k++) {
      // (a Catmull-Rom through the path's points, so it bends rather than kinks)
      const t = k / n, p0 = RIVER_PATH[Math.max(0, i - 1)], p3 = RIVER_PATH[Math.min(RIVER_PATH.length - 1, i + 2)];
      const cr = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t);
      pts.push({ x: cr(p0[0], ax, bx, p3[0]), z: cr(p0[1], az, bz, p3[1]) });
    }
  }
  pts.push({ x: RIVER_PATH.at(-1)[0], z: RIVER_PATH.at(-1)[1] });
  let s = 0;
  pts.forEach((p, i) => { if (i) s += Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z); p.s = s; });
  const len = s;
  for (const p of pts) {
    p.y = baseHeight(p.x, p.z) + 0.12;
    // (wider as it spreads into a fan where it meets the sea, a little wider and narrower along the way)
    p.w = 1.5 + 0.35 * Math.sin(p.s * 0.31) + 0.9 * smooth(len - 9, len, p.s);
  }
  // (the surface falls all the way from the vent to the sea: lava doesn't climb)
  for (let i = pts.length - 2; i >= 0; i--) pts[i].y = Math.max(pts[i].y, pts[i + 1].y + 0.035);
  for (let pass = 0; pass < 6; pass++) for (let i = 1; i + 1 < pts.length; i++) pts[i].y = Math.max(pts[i + 1].y + 0.035, (pts[i - 1].y + pts[i].y * 2 + pts[i + 1].y) / 4);
  // (the last stretch runs down into the water: the glow seen under it)
  for (const p of pts) p.y = Math.min(p.y, 0.15 + (len - p.s) * 0.4) - 0.6 * smooth(len - 4, len, p.s);
  const box = { x0: Math.min(...pts.map((p) => p.x)) - 8, x1: Math.max(...pts.map((p) => p.x)) + 8, z0: Math.min(...pts.map((p) => p.z)) - 8, z1: Math.max(...pts.map((p) => p.z)) + 8 };
  return (river = { pts, len, box });
}
function riverNear(x, z) {
  const R = river;
  if (!R || x < R.box.x0 || x > R.box.x1 || z < R.box.z0 || z > R.box.z1) return null;
  let best = 1e9, bi = 0, bt = 0;
  for (let i = 0; i + 1 < R.pts.length; i += 1) {
    const a = R.pts[i], b = R.pts[i + 1], dx = b.x - a.x, dz = b.z - a.z;
    const t = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)));
    const d = (x - a.x - dx * t) ** 2 + (z - a.z - dz * t) ** 2;
    if (d < best) { best = d; bi = i; bt = t; }
  }
  const a = R.pts[bi], b = R.pts[bi + 1];
  return { d: Math.sqrt(best), y: a.y + (b.y - a.y) * bt, w: a.w + (b.w - a.w) * bt, s: a.s + (b.s - a.s) * bt };
}

// The ground before the river's channel: the shelf, the lava field, the escarpment and the plateau by distance inland from
// the coast's line, the sea's floor shelving away north; the lava's lobes and pressure ridges, the tumulus with its crest
// grooved where it cracks, the tide pools, the vent's cone. Calm (no small relief) round the fissure, where the six stand.
function baseHeight(x, z) {
  const L = z - coastZ(x);
  const [u, v] = local(x, z);
  const rF = Math.hypot(u / 1.35, v);
  const calm = smooth(4.5, 8.5, rF);
  let y;
  if (L < 0) {
    y = 0.07 * L - 9 * smooth(-18, -220, L) - 0.012 * Math.max(0, -L - 220);
    // (reefs of the same black rock just off the shore; the floor's swell further out)
    y += (0.5 * (1 - cells(x * 0.16, z * 0.16) ** 2) - 0.25) * (1 - smooth(-6, -40, L)) * smooth(0, -3, L) * calm;
    y += (noise(x * 0.01, z * 0.01) - 0.5) * 6 * smooth(-20, -120, L);
  } else {
    y = 0.07 * (L - softplus(L - 16, 0.4) + softplus(-16, 0.4));
    y += 3.2 * smooth(14, 56, L);
    // the escarpment: a talus leaning on its foot, then its face, near sheer (the columns stand in it: buildColumns)
    const face = scarpFace(x);
    y += 2.4 * smooth(face - 12, face - 0.6, L) + 12.6 * smooth(face - 0.9, face + 2.6, L);
    // (the face broken and lumped above the columns: the entablature, its rock jointed every which way)
    const band = smooth(face - 1.2, face + 0.2, L) * (1 - smooth(face + 2.2, face + 4.5, L));
    y += ((noise(x * 0.3, z * 0.3) - 0.5) * 2.2 + (noise(x * 0.8 + 3, z * 0.8) - 0.5) * 0.35) * band;
    y += 0.03 * softplus(L - face - 20, 0.2) * (1 - smooth(300, 900, L)) + 26 * smooth(250, 1800, L);
    y += (fbm(x * 0.0035, z * 0.0035, 3) - 0.5) * 70 * smooth(220, 900, L);
    y += (fbm(x * 0.02, z * 0.02, 3) - 0.5) * 3.5 * smooth(12, 60, L) * (1 - smooth(face - 14, face - 4, L) * (1 - smooth(face + 4, face + 30, L)));
    // the lava's lobes, pillowed, and its pressure ridges across the field
    const field = smooth(9, 22, L) * (1 - smooth(face - 16, face - 6, L));
    y += 0.42 * (1 - cells(x * 0.13, z * 0.13) ** 2) * field * calm;
    y += 0.22 * (1 - cells(x * 0.31 + 4, z * 0.31) ** 2) * smooth(4, 14, L) * calm;
    const ridge = 1 - Math.abs(2 * noise(x * 0.045 + 9, z * 0.045) - 1);
    y += 0.9 * ridge ** 4 * field * calm;
    // (the plateau's own lobes past the escarpment)
    y += 0.8 * (1 - cells(x * 0.06, z * 0.06) ** 2) * smooth(face + 8, face + 30, L) * (1 - smooth(200, 400, L));
  }
  // small relief everywhere, less round the fissure (where the six stand: the ground's grain is in its material there)
  const fine = 0.35 + 0.65 * calm;
  y += (noise(x * 0.9, z * 0.9) - 0.5) * 0.07 * fine + (noise(x * 2.3 + 7, z * 2.3) - 0.5) * 0.035 * fine;
  // the tumulus: a low blister of the shelf, cracked along its crest
  const ta = Math.atan2(v, u), tr = 1 + 0.16 * (noise(Math.cos(ta) * 1.3 + 4, Math.sin(ta) * 1.3) - 0.5) * 2;
  y += 1.0 * Math.exp(-((u / (6.6 * tr)) ** 2) - (v / (4.3 * tr)) ** 2);
  y += 0.14 * (1 - cells(x * 0.45 + 2, z * 0.45) ** 2) * smooth(4.6, 6.5, rF) * (1 - smooth(9, 12, rF));
  y -= 0.09 * Math.exp(-((v / 0.55) ** 2)) * Math.exp(-((u / 3.4) ** 4));
  // the tide pools (their outlines ragged)
  for (const [px, pz, r, d] of POOLS) {
    const dx = x - px, dz = z - pz, dd = Math.hypot(dx, dz);
    if (dd > r * 1.4) continue;
    const rr = r * (0.78 + 0.44 * noise(dx / (dd + 1e-6) * 1.6 + px, dz / (dd + 1e-6) * 1.6 + pz));
    const q = dd / rr;
    if (q < 1) y -= d * (1 - q * q) ** 2;
  }
  // the vent's cone
  const rv = Math.hypot(x - VENT.x, z - VENT.z);
  if (rv < 9) y += 2.6 * Math.max(0, 1 - rv / 7) ** 1.4 - 1.7 * Math.exp(-((rv / 1.35) ** 2));
  // the causeway's ground and the stacks' ground: under water, their columns stand out of it
  return y;
}
// the ground's height at (x, z), the lava river's channel cut into it (its levees either side)
export function shoreHeight(x, z) {
  let y = baseHeight(x, z);
  const r = riverNear(x, z);
  if (r && r.d < r.w + 6) {
    const lev = Math.exp(-(((r.d - r.w - 0.9) / 1.15) ** 2));
    const out = Math.max(y, r.y - 1.5 + 1.95 * lev);
    y = out + (r.y - 0.35 - out) * (1 - smooth(r.w - 0.3, r.w + 0.2, r.d));
  }
  return y;
}
riverLine();

export const FISSURE = V(0, shoreHeight(0, 0), 0);
export const FISSURE_ALONG = ALONG.clone(); // (the fissure's direction, east-south-east: its ends are 3.1 m each way)
// six places to stand round it, on the tumulus's flanks: two either side, one at each end, each facing the crack
export const STANDS = [[-1.95, -2.6], [1.95, -2.6], [-1.95, 2.55], [1.95, 2.55], [-4.35, 0.1], [4.35, -0.1]].map(([u, v]) => {
  const x = ALONG.x * u + ACROSS.x * v, z = ALONG.z * u + ACROSS.z * v;
  const tx = ALONG.x * u * 0.55, tz = ALONG.z * u * 0.55; // (looking at the part of the crack before them)
  return { at: V(x, shoreHeight(x, z), z), yaw: Math.atan2(tx - x, tz - z) };
});
const eyeOf = (i, h = 1.0) => STANDS[i].at.clone().setY(STANDS[i].at.y + h);
// camera places: `pos` and what it looks at
export const SHORE_CAMS = {
  // over the fissure and the six, north over the sea: the Moon low ahead, the volcano across the bay to the right, the lava
  // river's mouth steaming at the right edge, the causeway at the left
  wide: { pos: V(-5, shoreHeight(-5, 15) + 4.6, 15), look: V(8, 6, -60) },
  // low by the crack (between the two on its landward side), across it to the two beyond, the sea and the Moon
  low: { pos: V(0.25, shoreHeight(0.25, 1.6) + 0.5, 1.6), look: V(-0.66, FISSURE.y + 0.25, -5.97) },
  // a figure's eyes (the one on the sea side, west), on the crack
  eye: { pos: eyeOf(0), look: FISSURE.clone().setY(FISSURE.y - 0.2) },
  // a figure's eyes down into the tide pool before it, where the first life is
  motes: { pos: eyeOf(0, 1.05), look: V(-5.0, 0, -4.6) },
  // from out over the shallows back at the shore: the six on the tumulus, the escarpment and a volcano behind
  sea: { pos: V(-6, 1.6, -20), look: V(1, 3.2, 8) },
  // the river's mouth, its steam, the sea
  river: { pos: V(12, 3.4, -4), look: V(25, 0.5, -17) },
  // west along the shore from the causeway, toward the sun low in the haze: the sea stacks off the headland against it
  dusk: { pos: V(-14, shoreHeight(-14, -4) + 1.8, -4), look: V(-110, 5, -40) },
};

// ---------------------------------------------------------------------------------------------------------------- the orbit
// The young Earth from space at the origin of its own set, 300 units across its radius; the Sun to the right. The first light
// on the night side, near the dawn.
const EARTH_R = 300;
// (the first light high on the globe as the cameras see it, so its beam goes up in a level frame; the sun from the right and
// a little under, the light's place in the night a little short of the dawn)
const ORBIT_SUN = V(0.95, -0.2, -0.05).normalize();
const LIGHT_N = V(-0.12, 0.94, 0.32).normalize();
export const ORBIT = {
  center: V(0, 0, 0), radius: EARTH_R, sun: ORBIT_SUN,
  light: LIGHT_N.clone().multiplyScalar(EARTH_R), // the first light's place on the surface
  normal: LIGHT_N.clone(),
  moon: V(-560, 300, 820), moonRadius: EARTH_R * 0.273,
};
export const orbitLightAt = ORBIT.light;
// (toward the dawn along the surface from the first light)
const FRONT = V(0, 0, 1).addScaledVector(LIGHT_N, -LIGHT_N.z).normalize(); // (along the ground from the light, toward the cameras' side)
export const ORBIT_CAMS = {
  // both of them: the Earth more than half in night, the Moon enormous to the upper left, nearer
  wide: { pos: V(-200, 260, 1700), look: V(-337, 204, 711) },
  // close over the night side, the first light's place low in the middle, its beam rising up the frame into space, the limb
  // and its haze curving away behind (the sun off to the right, under the limb)
  night: { pos: ORBIT.light.clone().addScaledVector(LIGHT_N, 160).addScaledVector(FRONT, 420), look: ORBIT.light.clone().addScaledVector(LIGHT_N, 95) },
  // low over the night side, the Moon rising over its limb
  limb: { pos: V(-146, 236, -239), look: V(-216, 208, 51) },
};

// ------------------------------------------------------------------------------------------------------------------- shaders
const NOISE = /* glsl */ `
  float hh2(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
  vec2 hh22(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
  vec3 hh33(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
  float vn2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hh2(i), hh2(i + vec2(1.0, 0.0)), f.x), mix(hh2(i + vec2(0.0, 1.0)), hh2(i + vec2(1.0, 1.0)), f.x), f.y); }
  float fbm2(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * vn2(p); p = p * 2.03 + 17.1; a *= 0.5; } return s / 0.97; }
  float h3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float vn3(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(h3(i), h3(i + vec3(1, 0, 0)), f.x), mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), f.x), f.y),
               mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), f.x), mix(h3(i + vec3(0, 1, 1)), h3(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
  float fbm3(vec3 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * vn3(p); p = p * 2.02 + 7.3; a *= 0.5; } return s / 0.97; }
  // the nearest two of a jittered grid's points (Worley's F1 and F2): cracks are where they're equal
  vec2 worley2(vec2 p) {
    vec2 i = floor(p), f = fract(p); float m1 = 9.0, m2 = 9.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(float(x), float(y)), r = g + hh22(i + g) * 0.9 + 0.05 - f; float d = dot(r, r);
      if (d < m1) { m2 = m1; m1 = d; } else if (d < m2) m2 = d;
    }
    return vec2(sqrt(m1), sqrt(m2));
  }
  // (and the nearest point's own hash, to choose among them without the grid's squares showing)
  vec3 worley3h(vec3 p) {
    vec3 i = floor(p), f = fract(p); float m1 = 9.0, m2 = 9.0, id = 0.0;
    for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec3 g = vec3(float(x), float(y), float(z)), o = hh33(i + g), r = g + o - f; float d = dot(r, r);
      if (d < m1) { m2 = m1; m1 = d; id = fract(o.x * 7.31 + o.y * 3.17 + o.z * 1.93); } else if (d < m2) m2 = d;
    }
    return vec3(sqrt(m1), sqrt(m2), id);
  }
  vec3 worley2h(vec2 p) {
    vec2 i = floor(p), f = fract(p); float m1 = 9.0, m2 = 9.0, id = 0.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(float(x), float(y)), o = hh22(i + g), r = g + o * 0.9 + 0.05 - f; float d = dot(r, r);
      if (d < m1) { m2 = m1; m1 = d; id = fract(o.x * 7.31 + o.y * 3.17); } else if (d < m2) m2 = d;
    }
    return vec3(sqrt(m1), sqrt(m2), id);
  }
  vec2 worley3(vec3 p) {
    vec3 i = floor(p), f = fract(p); float m1 = 9.0, m2 = 9.0;
    for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec3 g = vec3(float(x), float(y), float(z)), r = g + hh33(i + g) - f; float d = dot(r, r);
      if (d < m1) { m2 = m1; m1 = d; } else if (d < m2) m2 = d;
    }
    return vec2(sqrt(m1), sqrt(m2));
  }
`;

// The shore's sky, which its haze, its water and its far things all take their colour from: a thick red haze low down, a
// dark maroon overhead, the sun's glow wide round it, the volcanoes' fires low on the horizon where they are.
const SKY_UNIFORMS = /* glsl */ `
  uniform float uTime; uniform vec3 uSunDir, uSunCol, uMoonDir, uMoonTint; uniform float uMoonR; uniform vec4 uVolc[5]; uniform vec3 uHaze;
`;
const SKY_BASE = /* glsl */ `
  vec3 skyBase(vec3 d) {
    float h = d.y, hp = max(h, 0.0);
    vec2 df = normalize(d.xz + vec2(1e-5, 0.0)), sf = normalize(uSunDir.xz);
    float az = dot(df, sf) * 0.5 + 0.5;
    float sd = max(dot(d, uSunDir), 0.0);
    vec3 hor = mix(vec3(0.30, 0.085, 0.04), vec3(0.95, 0.34, 0.105), az * az * az);
    vec3 mid = mix(vec3(0.10, 0.03, 0.02), vec3(0.30, 0.09, 0.038), az * az);
    vec3 col = mix(hor, mid, smoothstep(0.0, 0.2, hp));
    col = mix(col, vec3(0.024, 0.009, 0.011), smoothstep(0.14, 0.85, hp));
    col += uSunCol * (pow(sd, 5.0) * 0.26 + pow(sd, 34.0) * 0.75);
    // the volcanoes' fire in the haze round each one's crater, and along the horizon under it
    for (int i = 0; i < 5; i++) {
      float c = max(dot(d, uVolc[i].xyz), 0.0), a = max(dot(df, normalize(uVolc[i].xz)), 0.0);
      col += vec3(0.75, 0.16, 0.03) * uVolc[i].w * (pow(c, 1400.0) * 0.5 + pow(c, 160.0) * 0.22 + pow(a, 40.0) * exp(-abs(h) * 25.0) * 0.08);
    }
    if (h < 0.0) col = mix(col, vec3(0.045, 0.016, 0.011), smoothstep(0.0, 0.1, -h));
    return col;
  }
  // the haze laid over something at wp: thick low down, thinner with height; its colour the sky's at the horizon that way
  float hazeAmount(vec3 wp) {
    vec3 v = wp - cameraPosition; float d = length(v);
    float yAvg = max(0.0, 0.5 * (wp.y + cameraPosition.y));
    return min(uHaze.z, 1.0 - exp(-d * uHaze.x * exp(-yAvg * uHaze.y)));
  }
  vec3 hazeOf(vec3 col, vec3 wp) {
    vec3 dir = normalize(wp - cameraPosition);
    vec3 hc = skyBase(normalize(vec3(dir.x, max(dir.y, 0.0) * 0.35 + 0.012, dir.z)));
    return mix(col, hc, hazeAmount(wp));
  }
`;
const CLOUDS = /* glsl */ `
  // bands of ash and vapour, drifting, dark against the haze, their edges lit gold toward the sun and red over the fires
  // (full false: the water's reflection of them, its warp left out: half the work, and the swell blurs it anyway)
  vec3 cloudsOver(vec3 d, vec3 col, bool full) {
    float h = d.y;
    if (h < -0.01) return col;
    vec2 uv = d.xz / (h + 0.11);
    vec2 q = vec2(uv.x * 0.5 + uv.y * 0.3, uv.y * 1.25 - uv.x * 0.12) + vec2(uTime * 0.004, uTime * 0.0012);
    vec2 wq = full ? vec2(fbm2(q * 0.35 + 3.0), fbm2(q * 0.35 + 9.0)) : vec2(0.5);
    float n = fbm2(q * 0.85 + wq * 1.5);
    float n2 = full ? vn2(q * 4.0 + 5.0) * 0.6 + vn2(q * 9.0) * 0.4 : 0.5;
    float c = smoothstep(0.4, 0.74, n + (n2 - 0.5) * 0.18);
    c *= smoothstep(-0.01, 0.06, h) * (0.6 + 0.4 * smoothstep(0.03, 0.3, h));
    float sd = max(dot(d, uSunDir), 0.0);
    float thin = 1.0 - smoothstep(0.46, 0.66, n);
    vec3 under = mix(vec3(0.05, 0.018, 0.016), vec3(0.2, 0.06, 0.028), 1.0 - smoothstep(0.0, 0.3, h));
    vec3 cc = under + vec3(1.1, 0.48, 0.17) * (pow(sd, 4.0) * 1.3 + 0.05) * (0.35 + thin);
    vec2 df = normalize(d.xz + vec2(1e-5, 0.0));
    for (int i = 0; i < 5; i++) {
      float vc = max(dot(d, uVolc[i].xyz), 0.0);
      cc += vec3(0.45, 0.09, 0.02) * uVolc[i].w * pow(vc, 40.0) * (0.4 + thin);
    }
    return mix(col, cc, c * 0.92);
  }
`;
// The Moon's face: basins and craters at four sizes (each a bowl, a rim and its ejecta, worked out as the slope it gives the
// surface, so the light picks them out), the young Moon's few dark basins, the fresh craters' bright ejecta. A size goes
// smooth once its craters are a few pixels across (`px`, a pixel in moon radii).
const MOON = /* glsl */ `
  void craterScale(vec3 p, float sc, float seed, float k, float keep, inout vec3 g, inout float bright) {
    if (k <= 0.0) return;
    vec3 q = p * sc, ci = floor(q);
    for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec3 c = ci + vec3(float(x), float(y), float(z));
      vec3 r = hh33(c + seed);
      if (r.z > keep) continue;
      vec3 cen = c + 0.2 + 0.6 * r;
      float rad = 0.18 + 0.34 * fract(r.x * 13.7 + r.y * 7.1);
      vec3 dv = q - cen;
      float d3 = length(dv), d = d3 / rad;
      if (d > 2.4) continue;
      vec3 t = dv - dot(dv, p) * p; float dt = length(t);
      // (a bowl, its rim, the ejecta falling away outside: the slope each gives, older ones softer)
      float age = 0.45 + 0.55 * fract(r.y * 17.3);
      float rr = (d - 1.0) / 0.28;
      float s = (d < 1.0 ? 0.48 * d * d * d * (1.0 + 0.5 * (1.0 - d)) : 0.0) - 0.07 * 2.0 * rr / 0.28 * exp(-rr * rr) - (d > 1.0 ? 0.08 * 2.2 * exp(-(d - 1.0) * 2.2) : 0.0);
      g += (t / max(dt, 1e-5)) * s * (dt / max(d3, 1e-5)) * k * age;
      float fresh = step(0.9, fract(r.y * 31.3));
      bright += fresh * k * (d < 1.0 ? 0.03 : 0.09 * exp(-(d - 1.0) * 1.6)) - (d < 0.85 ? 0.012 * k : 0.0);
    }
  }
  float moonFade(float px, float sc) { return 1.0 - smoothstep(0.03, 0.1, px * sc); }
  vec3 moonSurf(vec3 p, float px, out float alb) {
    vec3 g = vec3(0.0); float bright = 0.0;
    craterScale(p, 2.2, 1.0, 0.45 * moonFade(px, 2.2), 0.45, g, bright);
    craterScale(p, 5.0, 7.0, 0.5 * moonFade(px, 5.0), 0.55, g, bright);
    craterScale(p, 11.0, 13.0, 0.5 * moonFade(px, 11.0), 0.65, g, bright);
    craterScale(p, 24.0, 23.0, 0.45 * moonFade(px, 24.0), 0.7, g, bright);
    craterScale(p, 52.0, 37.0, 0.4 * moonFade(px, 52.0), 0.75, g, bright);
    craterScale(p, 110.0, 41.0, 0.35 * moonFade(px, 110.0), 0.8, g, bright);
    // (the regolith's own unevenness, finer than any crater)
    float e = 0.004;
    float r0 = fbm3(p * 70.0), rx = fbm3((p + vec3(e, 0.0, 0.0)) * 70.0), ry = fbm3((p + vec3(0.0, e, 0.0)) * 70.0), rz = fbm3((p + vec3(0.0, 0.0, e)) * 70.0);
    g += (vec3(rx, ry, rz) - r0) / e * 0.004 * moonFade(px, 70.0);
    float maria = smoothstep(0.55, 0.66, fbm3(p * 1.3 + 4.0));
    float tone = fbm3(p * 4.0 + 2.0) * 0.6 + fbm3(p * 16.0) * 0.4;
    alb = mix(0.17, 0.075, maria * 0.9) * (0.75 + 0.5 * tone) + bright;
    vec3 gt = g - dot(g, p) * p;
    return normalize(p - gt * 0.55);
  }
  vec3 moonShade(vec3 n, vec3 L, vec3 Vv, float alb) {
    float mu0 = max(dot(n, L), 0.0), mu = max(dot(n, Vv), 0.05);
    return vec3(alb * (0.35 * mu0 + 2.6 * mu0 / (mu0 + mu)));
  }
  // the Moon as the sky shows it, along d: its colour and how much of the pixel it covers (its sphere found by the ray, so
  // it's lit and cratered as the mesh in orbit is)
  vec4 moonDisc(vec3 d, bool detail) {
    float c = dot(d, uMoonDir);
    if (c < cos(uMoonR * 1.02)) return vec4(0.0);
    vec3 tx = normalize(cross(uMoonDir, vec3(0.0, 1.0, 0.0))), ty = cross(tx, uMoonDir);
    vec2 q = vec2(dot(d, tx), dot(d, ty)) / sin(uMoonR);
    float r = length(q), aa = fwidth(r) + 1e-4;
    float cover = 1.0 - smoothstep(1.0 - aa * 1.5, 1.0, r);
    if (cover <= 0.0) return vec4(0.0);
    float z = sqrt(max(0.0, 1.0 - r * r));
    vec3 n = normalize(tx * q.x + ty * q.y - uMoonDir * z);
    float alb = 0.15;
    vec3 nn = n;
    if (detail) nn = moonSurf(n, aa, alb);
    else alb = mix(0.17, 0.08, smoothstep(0.55, 0.66, fbm3(n * 1.3 + 4.0)));
    vec3 lit = moonShade(nn, uSunDir, -d, alb) + alb * 0.08;
    return vec4(lit * uMoonTint, cover);
  }
`;

// The basalt: one material for the ground and the columns (and the boulders' own, below). Its colour comes from the build
// (`aCol`: fresh black, weathered, rust, ash on the flats, black sand), the grain from Poly Haven's asphalt laid on three
// ways (so the escarpment's faces aren't smeared), two scales of it so it doesn't repeat; wet by the water (dark, glossy:
// it holds the red sky); the lava's cracks glowing in it where the field's still hot (`aSurf.y`), dim red in the rock beside
// them; the fissure's lips cut away (its walls are their own mesh) and lit when the light comes; the haze over it all.
const CRACK_SDF = /* glsl */ `
  uniform vec4 uCrack[25]; uniform float uFisK;
  float crackSdf(vec2 p) {
    float best = 9.0;
    for (int i = 0; i < 24; i++) {
      vec2 a = uCrack[i].xy, b = uCrack[i + 1].xy, ab = b - a;
      float t = clamp(dot(p - a, ab) / dot(ab, ab), 0.0, 1.0);
      best = min(best, length(p - a - ab * t) - mix(uCrack[i].z, uCrack[i + 1].z, t));
    }
    return best;
  }
`;
function basaltMaterial(u, tex, kind) {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 });
  mat.fog = false;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u, { tDif: { value: tex.map }, tNor: { value: tex.normalMap }, tRough: { value: tex.roughnessMap } });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec3 aCol; attribute vec3 aSurf;
        varying vec3 vCol, vSurf, vPW, vNW;`)
      .replace('#include <fog_vertex>', `#include <fog_vertex>
        vCol = aCol; vSurf = aSurf;
        #ifdef USE_INSTANCING
          vPW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
          vNW = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal);
        #else
          vPW = (modelMatrix * vec4(transformed, 1.0)).xyz;
          vNW = normalize(mat3(modelMatrix) * objectNormal);
        #endif`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        ${SKY_UNIFORMS}${NOISE}${SKY_BASE}${CRACK_SDF}
        uniform sampler2D tDif, tNor, tRough;
        varying vec3 vCol, vSurf, vPW, vNW;
        const float TEXK = 0.15, TEXMEAN = 0.2;`)
      .replace('#include <map_fragment>', /* glsl */ `
        vec3 nW = normalize(vNW);
        float camD = length(vPW - cameraPosition);
        float fis = 9.0;
        if (abs(vPW.x - uCrack[12].x) < 4.5 && abs(vPW.z - uCrack[12].y) < 2.5) fis = crackSdf(vPW.xz);
        if (fis < 0.0) discard;
        vec3 bw = pow(abs(nW), vec3(6.0)); bw /= bw.x + bw.y + bw.z;
        vec2 uvX = vPW.zy * TEXK, uvY = vPW.xz * TEXK + vec2(0.31, 0.17), uvZ = vPW.xy * TEXK + vec2(0.57, 0.0);
        vec3 td = texture2D(tDif, uvX).rgb * bw.x + texture2D(tDif, uvY).rgb * bw.y + texture2D(tDif, uvZ).rgb * bw.z;
        vec3 td2 = texture2D(tDif, vPW.xz * TEXK * 0.19 + 0.37).rgb;
        const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);
        float detail = dot(td, LUMA) / TEXMEAN * mix(1.0, dot(td2, LUMA) / TEXMEAN, 0.45);
        detail = mix(detail, 1.0, smoothstep(140.0, 900.0, camD));
        float macro = vn2(vPW.xz * 0.037) * 0.55 + vn2(vPW.xz * 0.19 + 7.0) * 0.45;
        vec3 alb = vCol * (0.72 + 0.56 * macro) * clamp(pow(detail, 1.25), 0.2, 2.6);
        // wet below the tide's line (it laps), and wherever the build says
        float tide = 0.12 + 0.05 * sin(uTime * 0.55 + vPW.x * 0.21 + vPW.z * 0.13);
        float pWet = max(vSurf.x, 1.0 - smoothstep(tide, tide + 0.4, vPW.y));
        float pUnder = smoothstep(-0.03, -0.15, vPW.y);
        alb *= mix(1.0, 0.42, pWet) * mix(vec3(1.0), vec3(0.75, 0.9, 0.85), pUnder);
        // the cooling joints: a net of dark cracks over the flats, where the crust shrank as it cooled
        float joint = 0.0;
        if (camD < 110.0) {
          vec2 jw = worley2(vPW.xz * 0.7 + 11.0);
          float je = jw.y - jw.x, jfw = fwidth(je) + 1e-4;
          joint = (1.0 - smoothstep(0.018 - jfw, 0.018 + jfw, je)) * min(1.0, 0.018 / jfw) * smoothstep(0.5, 0.85, nW.y) * (1.0 - pUnder) * smoothstep(0.25, 0.5, vn2(vPW.xz * 0.06 + 3.0));
          alb *= 1.0 - 0.8 * joint;
        }
        // the lava's cracks: two networks (big plates, small ones in them), their heat drifting and breathing
        vec3 lavaEm = vec3(0.0);
        if (vSurf.y > 0.02 && camD < 900.0) {
          // (each plate's edges hot or not by the plate: the net glows in broken stretches, not everywhere)
          vec2 wq = vPW.xz + (vec2(vn2(vPW.xz * 1.1), vn2(vPW.xz * 1.1 + 5.0)) - 0.5) * 0.9;
          vec3 cw = worley2h(wq * 0.55), cw2 = worley2h(wq * 1.6 + 3.1);
          float e = cw.y - cw.x, e2 = cw2.y - cw2.x, fw = fwidth(e) + 1e-4, fw2 = fwidth(e2) + 1e-4;
          float wd = 0.025 + 0.03 * vSurf.y;
          float line = (1.0 - smoothstep(wd - fw, wd + fw, e)) * min(1.0, wd / fw) * smoothstep(0.45, 0.8, cw.z);
          float line2 = (1.0 - smoothstep(wd * 0.6 - fw2, wd * 0.6 + fw2, e2)) * min(1.0, wd * 0.6 / fw2) * smoothstep(0.5, 0.9, vSurf.y) * step(0.6, cw2.z);
          float temp = vn2(vPW.xz * 0.11 + uTime * 0.02) * 0.65 + vn2(vPW.xz * 0.5 - uTime * 0.04) * 0.35;
          temp = smoothstep(0.38, 0.85, temp) * vSurf.y;
          float pulse = 0.8 + 0.2 * sin(uTime * 0.85 + temp * 9.0 + vPW.x * 0.23 + vPW.z * 0.11);
          vec3 lc = mix(vec3(0.55, 0.05, 0.0), vec3(2.3, 0.7, 0.11), temp);
          float l = max(line, line2 * 0.75) * smoothstep(0.04, 0.35, temp);
          lavaEm = lc * l * pulse * 1.25;
          float nearC = exp(-e / 0.1) * temp;
          lavaEm += vec3(0.16, 0.016, 0.0) * nearC * pulse;
          alb *= 1.0 - 0.55 * nearC;
        }
        diffuseColor.rgb = alb;
        // the fissure's lips catch its light, and the ground round them
        vec3 rimEm = uFisK * (vec3(1.0, 0.95, 0.86) * exp(-fis / 0.05) * 0.08 + vec3(0.9, 0.86, 0.78) * exp(-fis / 0.7) * 0.015);
      `)
      .replace('#include <color_fragment>', '')
      .replace('#include <roughnessmap_fragment>', /* glsl */ `
        float rT = texture2D(tRough, uvY).g * bw.y + texture2D(tRough, uvX).g * bw.x + texture2D(tRough, uvZ).g * bw.z;
        // (young lava's skin is glassy: it holds a sheen of the sky; the ash on the flats is dull)
        float roughnessFactor = mix(clamp(0.34 + (rT - 0.6) * 0.8 - vSurf.y * 0.1 - vSurf.z * 0.08 + dot(vCol, vec3(4.0)), 0.3, 1.0), 0.13 + 0.12 * rT, pWet);
        roughnessFactor = mix(roughnessFactor, 0.85, pUnder);
      `)
      .replace('#include <normal_fragment_maps>', /* glsl */ `
        {
          vec3 n1 = texture2D(tNor, uvX).xyz * 2.0 - 1.0, n2 = texture2D(tNor, uvY).xyz * 2.0 - 1.0, n3 = texture2D(tNor, uvZ).xyz * 2.0 - 1.0;
          float ns = 1.6 * (1.0 - smoothstep(50.0, 420.0, camD)) * (1.0 - 0.4 * pWet);
          n1.xy *= ns; n2.xy *= ns; n3.xy *= ns;
          n1 = vec3(n1.xy + nW.zy, abs(n1.z) * nW.x);
          n2 = vec3(n2.xy + nW.xz, abs(n2.z) * nW.y);
          n3 = vec3(n3.xy + nW.xy, abs(n3.z) * nW.z);
          vec3 nw = normalize(n1.zyx * bw.x + n2.xzy * bw.y + n3.xyz * bw.z);
          // the lava's skin lumped at two sizes (small pillows and blisters), close to
          if (camD < 80.0) {
            vec2 pp = vPW.xz; float e = 0.05;
            float b0 = vn2(pp * 1.3) * 0.6 + vn2(pp * 3.7 + 5.0) * 0.4;
            float bx = vn2((pp + vec2(e, 0.0)) * 1.3) * 0.6 + vn2((pp + vec2(e, 0.0)) * 3.7 + 5.0) * 0.4;
            float bz = vn2((pp + vec2(0.0, e)) * 1.3) * 0.6 + vn2((pp + vec2(0.0, e)) * 3.7 + 5.0) * 0.4;
            vec2 bg = vec2(bx - b0, bz - b0) / e * 0.07 * (1.0 - smoothstep(30.0, 80.0, camD)) * (1.0 - 0.6 * pUnder);
            nw = normalize(nw - vec3(bg.x, 0.0, bg.y) * nW.y);
          }
          // pahoehoe's ropes: tight wrinkles across the way it flowed, bent into arcs, in narrow bands on the flats
          if (vSurf.z > 0.02 && camD < 16.0) {
            vec2 p = vPW.xz;
            float fa = vn2(p * 0.04 + 2.0) * 8.0;
            vec2 f = vec2(cos(fa), sin(fa)), pr = vec2(-f.y, f.x);
            float tt = dot(p, pr), wob = vn2(p * 0.22 + 5.0) * 5.0;
            float ph = (dot(p, f) + 0.45 * sin(tt * 1.1 + wob)) * 70.0;
            float fwp = fwidth(ph);
            float band = 1.0 - smoothstep(0.03, 0.11, abs(vn2(p * 0.32 + 9.0) - 0.5));
            float ra = vSurf.z * band * smoothstep(1.6, 0.6, fwp) * (1.0 - smoothstep(9.0, 16.0, camD)) * smoothstep(0.7, 0.95, nW.y) * (1.0 - pWet);
            vec2 grad = f + pr * 0.5 * cos(tt * 1.1 + wob);
            float sl = (cos(ph) + 0.35 * cos(ph * 2.0 + 1.3)) * 0.2 * ra;
            nw = normalize(nw - vec3(grad.x, 0.0, grad.y) * sl);
          }
          normal = normalize(mat3(viewMatrix) * nw);
        }
      `)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += lavaEm + rimEm;')
      .replace('#include <fog_fragment>', '#include <fog_fragment>\n gl_FragColor.rgb = hazeOf(gl_FragColor.rgb, vPW);');
  };
  mat.customProgramCacheKey = () => `primordial-basalt-${kind}`;
  return mat;
}

// A downloaded rock (Poly Haven's boulder) made basalt: its own map's grain kept, its colour taken to black rock's, wet and
// glossy low by the water, the haze over it. Drawn instanced.
function boulderMaterial(src, u) {
  const mat = src.clone();
  mat.fog = false;
  mat.color.setRGB(1, 1, 1);
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPW;')
      .replace('#include <fog_vertex>', `#include <fog_vertex>
        #ifdef USE_INSTANCING
          vPW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
        #else
          vPW = (modelMatrix * vec4(transformed, 1.0)).xyz;
        #endif`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${SKY_UNIFORMS}${NOISE}${SKY_BASE}\nvarying vec3 vPW;`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        float bl = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
        float bWet = 1.0 - smoothstep(0.1, 0.6, vPW.y);
        diffuseColor.rgb = vec3(0.105, 0.098, 0.094) * pow(bl * 2.4, 1.3) * (0.8 + 0.4 * vn2(vPW.xz * 0.7)) * mix(1.0, 0.45, bWet);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(max(roughnessFactor, 0.55), 0.18, bWet);')
      .replace('#include <fog_fragment>', '#include <fog_fragment>\n gl_FragColor.rgb = hazeOf(gl_FragColor.rgb, vPW);');
  };
  mat.customProgramCacheKey = () => 'primordial-boulder';
  return mat;
}

export class Primordial {
  constructor({ engine }) {
    this.engine = engine;
    this.scene = new THREE.Scene();
    this.physics = new Physics();
    this.interactables = [];
    this.updaters = [];
    this.set = null;
    this.k = { fissure: 0, motes: 0, first: 0 };
    this.groundAt = shoreHeight;
    const sunDir = V(-0.955, 0.125, 0.27).normalize();
    // (the uniforms every one of the shore's materials shares: the sky's, the haze's, the time)
    this.u = {
      uTime: { value: 0 },
      uSunDir: { value: sunDir },
      uSunCol: { value: new THREE.Color(1.0, 0.42, 0.14) },
      uMoonDir: { value: V(-0.12, 0.2, -0.972).normalize() },
      uMoonR: { value: 0.095 },
      uMoonTint: { value: new THREE.Color(1.0, 0.6, 0.4).multiplyScalar(1.05) },
      uVolc: { value: Array.from({ length: 5 }, () => new THREE.Vector4()) },
      uHaze: { value: V(0.0009, 0.011, 0.93) },
      uFisK: { value: 0 },
      uCrack: { value: CRACK.map((c) => new THREE.Vector4(c.x, c.z, c.w, 0)) },
    };
  }

  async build({ onProgress = null } = {}) {
    const s = this.scene;
    await MeshoptSimplifier.ready;
    s.userData.near = 0.12;
    this.shore = new THREE.Group();
    this.orbit = new THREE.Group();
    s.add(this.shore, this.orbit);
    // (the lights both sets keep, so a change of set never changes the scene's count of lights: that recompiles every
    // material. Only the shore uses them: the orbit's materials light themselves)
    this.hemi = new THREE.HemisphereLight(0x7a2c18, 0x0c0605, LIGHT.hemi);
    const sun = (this.sun = new THREE.DirectionalLight(0xff8c55, LIGHT.sun));
    sun.position.copy(this.u.uSunDir.value).multiplyScalar(160);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -55, right: 55, top: 55, bottom: -55, near: 1, far: 400 });
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.06;
    sun.shadow.radius = 3;
    this.fisLight = new THREE.PointLight(0xfff4e4, 0, 26, 2);
    this.fisLight.position.copy(FISSURE).add(V(0, 1.8, 0));
    this.lavaLight = new THREE.PointLight(0xff6a22, LIGHT.lava, 42, 2);
    this.entryLight = new THREE.PointLight(0xff7a30, LIGHT.entry, 36, 2);
    s.add(this.hemi, sun, sun.target, this.fisLight, this.lavaLight, this.entryLight);
    await sliced(this.steps(), 14, { key: 'primordial', expect: 40, onProgress });
    this.view('shore');
    return this;
  }

  *steps() {
    this.buildSky();
    yield 'sky';
    yield* this.buildTerrain();
    this.buildWater();
    yield 'water';
    this.buildColumns();
    yield 'columns';
    this.buildBoulders();
    yield 'rocks';
    this.buildRiver();
    this.buildVolcanoes();
    yield 'volcanoes';
    this.buildFissure();
    this.buildMotes();
    this.buildAir();
    yield 'air';
    this.buildStars();
    this.buildEarth();
    this.buildMoon();
    this.buildFirstLight();
    this.buildMeteors();
    yield 'orbit';
  }

  // ------------------------------------------------------------------------------------------------------------ the shore
  // The sky dome: the haze, the clouds, the sun's swollen disc low in the west through bands of haze, the Moon (its sphere
  // in the shader, lit and cratered: see MOON). Lit from (fx/SkyEnv.js: `isSky`, its `uDisc`), so the wet rock holds it.
  buildSky() {
    const u = { ...this.u, uDisc: { value: 1 } };
    const mat = new THREE.ShaderMaterial({
      uniforms: u, side: THREE.BackSide, depthWrite: false,
      vertexShader: 'varying vec3 vDir; void main() { vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }',
      fragmentShader: /* glsl */ `
        ${SKY_UNIFORMS}
        uniform float uDisc;
        varying vec3 vDir;
        ${NOISE}${SKY_BASE}${CLOUDS}${MOON}
        void main() {
          vec3 d = normalize(vDir);
          vec3 col = skyBase(d);
          // the sun: a disc swollen by the haze, cut by its bands
          float sc = dot(d, uSunDir);
          float disc = smoothstep(cos(0.0175), cos(0.0158), sc);
          float strata = 0.5 + 0.5 * smoothstep(0.25, 0.75, vn2(vec2(d.y * 300.0, atan(d.x, d.z) * 6.0)));
          col += vec3(2.6, 0.8, 0.22) * disc * strata * uDisc * smoothstep(-0.005, 0.03, d.y);
          // the Moon, behind the haze: the sky's own light in front of it, so its dark side is the sky's colour
          vec4 m = moonDisc(d, true);
          col += m.rgb * m.a * (0.55 + 0.45 * smoothstep(0.02, 0.3, d.y));
          col = cloudsOver(d, col, true);
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    const dome = (this.sky = new THREE.Mesh(new THREE.SphereGeometry(8000, 64, 32), mat));
    dome.frustumCulled = false;
    dome.renderOrder = -10;
    dome.userData.isSky = true;
    dome.userData.uniforms = u;
    this.scene.add(dome);
  }

  // The ground: one mesh whose grid is half a metre apart for 80 m round the fissure and opens out to 4 km at its edge (the
  // haze has it long before), the heights and the build's colours at each corner; its collider the same heights over the
  // middle 160 m.
  *buildTerrain() {
    const coords = (() => {
      const out = [], inner = 160, outer = 128, step = 0.5, g = 1.0465;
      for (let i = 0; i <= inner; i++) out.push(i * step);
      let x = inner * step, d = step;
      for (let i = 0; i < outer; i++) { d *= g; x += d; out.push(x); }
      return [...out.slice(1).reverse().map((v) => -v), ...out];
    })();
    this.gridX = coords;
    const n = coords.length, pos = new Float32Array(n * n * 3), col = new Float32Array(n * n * 3), surf = new Float32Array(n * n * 3);
    const H = (this.heights = new Float32Array(n * n));
    for (let j = 0; j < n; j++) {
      const z = coords[j];
      for (let i = 0; i < n; i++) {
        const x = coords[i], k = j * n + i;
        H[k] = shoreHeight(x, z);
        pos[k * 3] = x; pos[k * 3 + 1] = H[k]; pos[k * 3 + 2] = z;
      }
      if (j % 24 === 0) yield;
    }
    // colours and surfaces from the heights' slopes and the places
    const at = (i, j) => H[Math.min(n - 1, Math.max(0, j)) * n + Math.min(n - 1, Math.max(0, i))];
    for (let j = 0; j < n; j++) {
      const z = coords[j];
      for (let i = 0; i < n; i++) {
        const x = coords[i], k = j * n + i, y = H[k];
        const dx = coords[Math.min(n - 1, i + 1)] - coords[Math.max(0, i - 1)], dz = coords[Math.min(n - 1, j + 1)] - coords[Math.max(0, j - 1)];
        const sl = Math.hypot((at(i + 1, j) - at(i - 1, j)) / dx, (at(i, j + 1) - at(i, j - 1)) / dz);
        const c = this.groundColour(x, z, y, sl);
        col.set(c.col, k * 3);
        surf.set(c.surf, k * 3);
      }
      if (j % 24 === 0) yield;
    }
    const idx = new Uint32Array((n - 1) * (n - 1) * 6);
    let p = 0;
    for (let j = 0; j + 1 < n; j++) for (let i = 0; i + 1 < n; i++) {
      const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
      idx.set([a, c, b, b, c, d], p);
      p += 6;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aCol', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aSurf', new THREE.BufferAttribute(surf, 3));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.computeVertexNormals();
    yield 'terrain normals';
    const tex = pbrMaterial('asphalt_02', { repeat: [1, 1] });
    this.basalt = basaltMaterial(this.u, tex, 'ground');
    const ground = (this.ground = new THREE.Mesh(geo, this.basalt));
    ground.receiveShadow = ground.castShadow = true;
    ground.frustumCulled = false;
    this.shore.add(ground);
    // (the collider's corners are the mesh's own over its even middle: read back, not worked out again)
    const mid = coords.indexOf(0);
    this.gridHeight = (x, z) => {
      const i = mid + Math.round(x * 2), j = mid + Math.round(z * 2);
      return Math.abs(x) <= 80 && Math.abs(z) <= 80 && Math.abs(coords[i] - x) < 1e-4 && Math.abs(coords[j] - z) < 1e-4 ? H[j * n + i] : shoreHeight(x, z);
    };
    this.physics.fixedHeights(160, 160, 320, 320, this.gridHeight);
    yield 'terrain collider';
  }

  // the ground's colour and surface at a place: fresh black basalt, weathered and rusted where it's older, grey ash
  // settled on the flats, black sand along the water, the escarpment's faces darker; `surf` is (wet, lava, ropes: the
  // wrinkled skin of young pahoehoe on the flats)
  groundColour(x, z, y, slope) {
    const L = z - coastZ(x), n1 = noise(x * 0.07, z * 0.07), n2 = noise(x * 0.23 + 4, z * 0.23), n3 = noise(x * 0.012, z * 0.012);
    const face = scarpFace(x);
    let r = 0.02, g = 0.019, b = 0.019;
    // weathered and rusted
    const old = smooth(0.45, 0.8, n1) * smooth(-2, 6, L);
    r += 0.02 * old; g += 0.012 * old; b += 0.007 * old;
    const rust = smooth(0.62, 0.85, n2 * 0.6 + n3 * 0.6) * smooth(0, 8, L);
    r += 0.028 * rust; g += 0.009 * rust;
    // ash on the flats away from the shore, and thick on the plateau over the escarpment
    const ash = (smooth(0.25, 0.05, slope) * smooth(10, 40, L) * smooth(0.35, 0.7, n3 + n2 * 0.3) * 0.8 + smooth(face + 3, face + 12, L) * 0.6) * smooth(0.5, 0.2, slope);
    r += 0.04 * ash; g += 0.037 * ash; b += 0.035 * ash;
    // black sand at the water's line, and under the shallows (with a glint of green: olivine)
    const sand = smooth(2.2, 0.2, y) * smooth(-30, -4, L) * smooth(0.3, 0.12, slope) * smooth(0.3, 0.55, noise(x * 0.05 + 3, z * 0.05));
    r = r * (1 - sand) + 0.022 * sand; g = g * (1 - sand) + 0.024 * sand; b = b * (1 - sand) + 0.02 * sand;
    // the steep faces, darker; under the water, darker still
    const steep = smooth(0.6, 1.4, slope);
    r *= 1 - 0.3 * steep; g *= 1 - 0.3 * steep; b *= 1 - 0.28 * steep;
    // the lava: hot where the field's young (patches), round the vent and along the river's banks, never near the fissure
    let lava = smooth(0.55, 0.78, noise(x * 0.025 + 11, z * 0.025)) * smooth(14, 26, L) * (1 - smooth(face - 14, face - 4, L));
    const rv = Math.hypot(x - VENT.x, z - VENT.z);
    lava = Math.max(lava, smooth(16, 4, rv));
    const rn = riverNear(x, z);
    if (rn) lava = Math.max(lava, smooth(rn.w + 7, rn.w + 0.5, rn.d) * smooth(-1, 1.5, y) * 0.9);
    lava *= smooth(9, 16, Math.hypot(x, z));
    const wet = smooth(0.3, -0.05, y);
    // the ropes: on the flats of the shelf and the field, in patches, and all over the tumulus's crust
    const [u, v] = local(x, z);
    const ropes = Math.max(smooth(0.3, 0.1, slope) * smooth(0.4, 0.62, noise(x * 0.06 + 20, z * 0.06)) * smooth(-0.5, 1, y) * (1 - smooth(face - 20, face - 8, L)),
      Math.exp(-((u / 6.5) ** 2) - (v / 4.4) ** 2) * 0.9);
    return { col: [r, g, b], surf: [wet, lava, ropes * (1 - sand)] };
  }

  // The sea: dark, a little green (iron in it), oily; slow swells, the sky in it (its haze, its clouds, the Moon and the
  // sun's road, the volcanoes' fires as streaks), the black rock showing through the shallows (a map of the water's depth
  // over the middle of it), a lap of light at the rock's edge, the lava glowing under it at the river's mouth, the fissure's
  // light in it, and in the shallows round the fissure the first life (`motes`).
  buildWater() {
    const N = 320, span = 320, data = new Uint8Array(N * N * 4);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = -span / 2 + (i + 0.5) * (span / N), z = -span / 2 + (j + 0.5) * (span / N);
      const d = Math.max(0, WATER_Y - this.gridHeight(x, z));
      data[(j * N + i) * 4] = Math.min(255, Math.round((d / 8) * 255));
      data[(j * N + i) * 4 + 3] = 255;
    }
    const depth = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
    depth.magFilter = depth.minFilter = THREE.LinearFilter;
    depth.needsUpdate = true;
    const end = river.pts.at(-1);
    this.water = { uMotesK: { value: 0 }, uFisP: { value: FISSURE.clone().setY(FISSURE.y + 0.6) }, tDepth: { value: depth }, uDepthRect: { value: new THREE.Vector4(-span / 2, -span / 2, span, span) }, uEntry: { value: new THREE.Vector4(end.x, end.z, 9, 1) } };
    const mat = new THREE.ShaderMaterial({
      uniforms: { ...this.u, ...this.water },
      transparent: true, depthWrite: false,
      vertexShader: 'varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: /* glsl */ `
        ${SKY_UNIFORMS}
        uniform float uMotesK, uFisK; uniform vec3 uFisP; uniform sampler2D tDepth; uniform vec4 uDepthRect, uEntry;
        varying vec3 vW;
        ${NOISE}${SKY_BASE}${CLOUDS}${MOON}
        float depthAt(vec2 xz) {
          vec2 uv = (xz - uDepthRect.xy) / uDepthRect.zw;
          if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return 8.0;
          return texture2D(tDepth, uv).r * 8.0;
        }
        float swell(vec2 p) {
          float t = uTime;
          return vn2(p * 0.16 + vec2(t * 0.05, t * 0.02)) * 0.5 + vn2(p * 0.43 - vec2(t * 0.045, -t * 0.06)) * 0.26
            + vn2(p * 1.25 + vec2(t * 0.12, t * 0.08)) * 0.1 + vn2(p * 3.6 - vec2(t * 0.2, t * 0.23)) * 0.035;
        }
        // the first life: pale motes in the shallows, two layers under the surface (seen through it, the deeper shifted)
        vec3 motesIn(vec2 p, vec3 Vv, float depth) {
          float r = length(p - uFisP.xz);
          // (thickest in the pools by the fissure and the shallows just off it, in drifting patches)
          float near = (1.0 - smoothstep(3.0, 17.0, r)) * smoothstep(0.03, 0.14, depth) * (1.0 - smoothstep(0.8, 2.6, depth));
          near *= 0.25 + 0.75 * smoothstep(0.35, 0.7, vn2(p * 0.45 + uTime * 0.02));
          if (near * uMotesK <= 0.0) return vec3(0.0);
          vec3 acc = vec3(0.0);
          for (int l = 0; l < 3; l++) {
            float fl = float(l), dl = 0.04 + 0.11 * fl;
            vec2 q = (p - Vv.xz / max(Vv.y, 0.25) * dl) * (6.0 + fl * 2.5);
            vec2 c = floor(q), f = fract(q);
            float rank = hh2(c * 1.7 + 3.0 + fl * 9.1);
            if (rank > uMotesK * near * 0.45) continue;
            vec2 o = 0.25 + 0.5 * hh22(c + fl * 17.0) + 0.14 * vec2(sin(uTime * 0.6 + rank * 40.0), cos(uTime * 0.5 + rank * 31.0));
            float fw = length(fwidth(q));
            float d = length(f - o);
            float tw = 0.55 + 0.45 * sin(uTime * (1.3 + rank * 2.5) + rank * 60.0);
            acc += vec3(0.62, 1.0, 0.88) * (smoothstep(0.05 + fw, 0.0, d) + 0.25 * smoothstep(0.2 + fw, 0.0, d)) * min(1.0, 0.05 / (0.02 + fw)) * tw * (1.2 - fl * 0.35);
          }
          return acc * 1.5 + vec3(0.03, 0.09, 0.075) * near * uMotesK * 0.12 * smoothstep(0.3, 0.8, vn2(p * 0.8 - uTime * 0.05));
        }
        void main() {
          vec3 Vv = cameraPosition - vW; float dist = length(Vv); Vv /= dist;
          vec2 p = vW.xz;
          float e = 0.06 + dist * 0.0025;
          float h0 = swell(p), hx = swell(p + vec2(e, 0.0)), hz = swell(p + vec2(0.0, e));
          float amp = 0.5 * (1.0 - 0.8 * smoothstep(30.0, 1800.0, dist));
          float depth = depthAt(p);
          amp *= smoothstep(0.0, 0.6, depth) * 0.7 + 0.3;
          vec3 N = normalize(vec3(-(hx - h0) / e * amp, 1.0, -(hz - h0) / e * amp));
          vec3 R = reflect(-Vv, N);
          R.y = max(R.y, 0.003);
          vec3 refl = skyBase(R);
          vec4 m = moonDisc(R, false);
          refl += m.rgb * m.a * 0.7;
          refl = cloudsOver(R, refl, false);
          refl += uSunCol * (pow(max(dot(R, uSunDir), 0.0), 90.0) * 2.2 + pow(max(dot(R, uSunDir), 0.0), 10.0) * 0.12);
          refl += uMoonTint * pow(max(dot(R, uMoonDir), 0.0), 300.0) * 0.5;
          vec2 rf = normalize(R.xz + vec2(1e-5, 0.0));
          for (int i = 0; i < 5; i++) {
            float a = max(dot(rf, normalize(uVolc[i].xz)), 0.0);
            refl += vec3(0.85, 0.18, 0.035) * uVolc[i].w * pow(a, 1400.0) * exp(-abs(R.y - uVolc[i].y * 0.7) * 22.0) * 0.6;
          }
          float fres = 0.02 + 0.98 * pow(1.0 - max(dot(N, Vv), 0.0), 5.0);
          float deep = smoothstep(0.0, 1.8, depth);
          vec3 body = mix(vec3(0.010, 0.014, 0.011), vec3(0.0035, 0.0065, 0.0055), deep);
          // the lava glowing under the water at the river's mouth, and the steam's warmth over it
          float de = length(p - uEntry.xy);
          vec3 under = vec3(1.4, 0.3, 0.05) * exp(-de / 3.0) * uEntry.w * (0.75 + 0.25 * vn2(p * 2.0 + uTime * 0.5)) + vec3(0.25, 0.05, 0.01) * exp(-de / 12.0) * uEntry.w;
          body += under;
          vec3 col = mix(body, refl, fres);
          float alpha = mix(0.28, 1.0, max(deep, fres));
          // an oily film in streaks, catching the sky
          float film = smoothstep(0.55, 0.8, vn2(p * 0.08 + vec2(uTime * 0.01, 0.0))) * smoothstep(0.6, 0.85, vn2(p * vec2(0.6, 0.15) + 3.0));
          col += vec3(0.07, 0.04, 0.05) * film * fres * 2.0;
          // the lap at the rock's edge
          float lap = (1.0 - smoothstep(0.0, 0.05, depth)) * smoothstep(0.35, 0.75, vn2(p * 1.7 + uTime * 0.25)) * (0.5 + 0.5 * sin(uTime * 1.1 + p.x * 0.6 + p.y * 0.4));
          col += vec3(0.16, 0.07, 0.045) * lap * 0.12;
          alpha = max(alpha, lap * 0.3);
          // the fissure's light in the water: its column's road across the swell toward the eye (the column a line of light
          // from the crack up, so the nearest point of it to the reflected ray)
          vec2 dC = uFisP.xz - vW.xz, rh = R.xz;
          float tH = max(dot(dC, rh) / max(dot(rh, rh), 1e-4), 0.0);
          float off = length(dC - rh * tH), hgt = vW.y + R.y * tH - uFisP.y;
          float road = exp(-off * off / 0.45) * smoothstep(-0.6, 0.4, hgt) * exp(-max(hgt, 0.0) * 0.07);
          col += vec3(1.0, 0.96, 0.88) * uFisK * road * fres * 5.0;
          col += motesIn(p, Vv, depth);
          float hz2 = hazeAmount(vW);
          col = hazeOf(col, vW);
          alpha = mix(alpha, 1.0, hz2);
          gl_FragColor = vec4(col, alpha);
        }`,
    });
    const sea = (this.sea = new THREE.Mesh(new THREE.PlaneGeometry(24000, 24000).rotateX(-Math.PI / 2), mat));
    sea.position.y = WATER_Y;
    sea.renderOrder = 1;
    sea.frustumCulled = false;
    this.shore.add(sea);
  }

  // Columns of basalt: the escarpment's face (the lava's cooling joints, standing in it: the front rows its face, broken off
  // in places where a group of them has come down, the rows behind showing as a pavement of hexagons along its top), the
  // talus at its foot (broken lengths lying in it), the causeway stepping down into the sea west of the fissure, the sea
  // stacks off the headland. Each an irregular hexagon with a chamfered, cracked top, all of them one mesh in the basalt's
  // material; the ones that can be reached each with a box collider.
  buildColumns() {
    const pos = [], col = [], surf = [], P = this.physics, M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = V();
    // one prism along its own +y from 0 to h, put where M says
    const prism = (r, h, { shade = 1, wet = 0, collide = false } = {}) => {
      const k = [], ch = Math.min(0.07, h * 0.15), yaw = rnd() * 6.28;
      for (let i = 0; i < 6; i++) { const a = yaw + (i / 6) * Math.PI * 2 + (rnd() - 0.5) * 0.2, rr = r * (0.88 + rnd() * 0.2); k.push([Math.cos(a) * rr, Math.sin(a) * rr]); }
      const tops = k.map(() => h + (rnd() - 0.5) * Math.min(0.12, h * 0.1)), mid = h + (rnd() - 0.5) * 0.05;
      const c = [0.021 * shade + rnd() * 0.004, 0.02 * shade + rnd() * 0.0035, 0.02 * shade + rnd() * 0.003];
      const at = (i, y, inset = 1) => v.set(k[i][0] * inset, y, k[i][1] * inset).applyMatrix4(M).toArray();
      const tri = (a, b, cc) => { pos.push(...a, ...b, ...cc); for (let n = 0; n < 3; n++) { col.push(...c); surf.push(wet, 0, 0); } };
      for (let i = 0; i < 6; i++) {
        const j = (i + 1) % 6;
        tri(at(i, 0), at(j, 0), at(j, tops[j] - ch)); tri(at(i, 0), at(j, tops[j] - ch), at(i, tops[i] - ch));
        tri(at(i, tops[i] - ch), at(j, tops[j] - ch), at(j, tops[j], 0.86)); tri(at(i, tops[i] - ch), at(j, tops[j], 0.86), at(i, tops[i], 0.86));
        tri(at(i, tops[i], 0.86), at(j, tops[j], 0.86), v.set(0, mid, 0).applyMatrix4(M).toArray());
      }
      if (collide) {
        const ctr = V(0, h / 2, 0).applyMatrix4(M);
        P.fixedBox(ctr, V(r * 0.8, h / 2, r * 0.8), new THREE.Quaternion().setFromRotationMatrix(M));
      }
    };
    const upright = (x, z, r, y0, y1, { lean = 0.01, ...o } = {}) => {
      e.set((rnd() - 0.5) * lean, 0, (rnd() - 0.5) * lean);
      M.compose(V(x, y0, z), q.setFromEuler(e), V(1, 1, 1));
      prism(r, y1 - y0, o);
    };
    // the escarpment's face: its colonnade, rows in a hexagonal packing from its foot back into it, between x -85 and 85;
    // as high as half to three quarters of the face (the entablature's broken rock over it: the ground's own), lower where
    // a group has broken away, the colonnade dying out at its ends into the bare face
    const SP = 0.9;
    for (let row = 0; row < 4; row++) {
      for (let x = -86 + (row % 2) * SP / 2; x < 86; x += SP * (0.97 + rnd() * 0.06)) {
        const face = scarpFace(x), L = face - 0.9 + row * SP * 0.866 + (rnd() - 0.5) * 0.16, z = coastZ(x) + L;
        const rn = riverNear(x, z);
        if (rn && rn.d < rn.w + 4) continue;
        const foot = shoreHeight(x, coastZ(x) + face - 1.4) - 1.0, plat = shoreHeight(x, coastZ(x) + face + 5), H = plat - foot;
        let k = (0.42 + 0.34 * fbm(x * 0.02 + 4, 7.7, 3) + 0.12 * (noise(x * 0.13, 2.2) - 0.5)) * smooth(88, 60, Math.abs(x));
        k -= smooth(0.6, 0.78, noise(x * 0.07 + 3, 0.5)) * 0.25 + smooth(0.72, 0.9, noise(x * 0.33, row * 0.7)) * 0.08;
        const top = foot + H * k + (rnd() - 0.5) * 0.3 + (noise(x * 0.8, row * 1.3) - 0.5) * 0.5;
        const ground = shoreHeight(x, z);
        if (top < ground + 0.25) continue;
        upright(x + (rnd() - 0.5) * 0.12, z, SP * 0.5 * (0.84 + rnd() * 0.24), foot, top, { lean: 0.03, shade: 0.8 + rnd() * 0.4, collide: row < 2 });
      }
    }
    // the talus: broken lengths lying in the rubble at the face's foot, and stumps
    for (let i = 0; i < 90; i++) {
      const x = -84 + rnd() * 168, face = scarpFace(x), z = coastZ(x) + face - 1.5 - rnd() ** 1.5 * 9;
      const rn = riverNear(x, z);
      if (rn && rn.d < rn.w + 3) continue;
      const g = shoreHeight(x, z), r = 0.4 + rnd() * 0.12, len = 0.8 + rnd() * 2.4;
      if (rnd() < 0.3) { upright(x, z, r, g - 0.5, g + 0.3 + rnd() * 1.2, { lean: 0.5, shade: 0.95, collide: true }); continue; }
      const dir = V(Math.cos(rnd() * 6.28), (rnd() - 0.5) * 0.3, Math.sin(rnd() * 6.28)).normalize();
      q.setFromUnitVectors(V(0, 1, 0), dir);
      M.compose(V(x, g + r * 0.55, z).addScaledVector(dir, -len / 2), q, V(1, 1, 1));
      prism(r, len, { shade: 0.95, collide: true });
    }
    // the causeway: a hexagonal packing stepping down into the sea, gaps where the water stands
    for (let j = 0; j < 30; j++) for (let i = 0; i < 22; i++) {
      const x = CAUSEWAY.x0 + i * SP + (j % 2) * SP / 2, z = CAUSEWAY.z0 + j * SP * 0.866;
      if (x > CAUSEWAY.x1 || z > CAUSEWAY.z1) continue;
      const edgeK = Math.min(x - CAUSEWAY.x0, CAUSEWAY.x1 - x, z - CAUSEWAY.z0, CAUSEWAY.z1 - z);
      const g = shoreHeight(x, z), keep = noise(x * 0.5, z * 0.5);
      if (keep < 0.22 || (edgeK < 2 && rnd() < 0.35)) continue;
      const L = z - coastZ(x);
      const top = 0.55 + L * 0.05 + (noise(x * 0.35 + 2, z * 0.35) - 0.5) * 0.8 + (rnd() - 0.5) * 0.18 - (edgeK < 1.5 ? 0.25 : 0);
      if (top < g + 0.08) continue;
      upright(x, z, SP * 0.48, Math.min(g, top) - 1.5, top, { lean: 0.01, shade: 0.85 + rnd() * 0.25, wet: top < 0.35 ? 1 : 0, collide: true });
    }
    // the sea stacks: clusters of tall ones standing in the water off the headland, their tops uneven
    for (const [cx, cz, cr, ch] of STACKS) {
      for (let j = -8; j <= 8; j++) for (let i = -8; i <= 8; i++) {
        const x = cx + i * 0.95 + (j % 2) * 0.47, z = cz + j * 0.82, d = Math.hypot(x - cx, z - cz) / cr;
        if (d > 1 + (noise(x, z) - 0.5) * 0.4) continue;
        // (pointed and ragged, as the sea leaves them: tallest at a crest off their middle, broken all round it)
        const crest = Math.hypot(x - cx - cr * 0.25, z - cz + cr * 0.15) / cr;
        const top = ch * 0.6 * Math.max(0.05, 1 - crest ** 1.3 * 0.85) * (0.55 + 0.6 * noise(x * 0.9, z * 0.9)) + (rnd() - 0.5) * 1.2;
        if (top < 0.3) continue;
        upright(x, z, 0.46, shoreHeight(x, z) - 1, top, { lean: 0.05, shade: 0.95 });
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('aCol', new THREE.Float32BufferAttribute(col, 3));
    geo.setAttribute('aSurf', new THREE.Float32BufferAttribute(surf, 3));
    geo.computeVertexNormals();
    const m = (this.columns = new THREE.Mesh(geo, this.basalt));
    m.castShadow = m.receiveShadow = true;
    this.shore.add(m);
    this.buildStones();
  }

  // Stones: cobbles and rubble of basalt over the shelf and the field, a few hundred, two shapes of a lumpy ball (made, not
  // downloaded: at this size a shape is enough), instanced, in the basalt's material; the bigger ones solid.
  buildStones() {
    // (faceted, as broken basalt is: each corner pushed in or out by the noise at its place, so the faces stay shut)
    const shapes = [11, 37].map((sd) => {
      const g = new THREE.IcosahedronGeometry(1, 1);
      g.deleteAttribute('uv');
      const p = g.attributes.position, w = V();
      for (let i = 0; i < p.count; i++) {
        w.fromBufferAttribute(p, i);
        const n = noise(w.x * 1.7 + sd, w.z * 1.7 + w.y * 0.9) * 0.6 + noise(w.x * 3.3 - sd, w.y * 3.3 + w.z) * 0.4;
        w.multiplyScalar(0.7 + 0.6 * n);
        w.y = w.y > 0 ? w.y * 0.7 : w.y * 0.5;
        p.setXYZ(i, w.x, w.y, w.z);
      }
      g.computeVertexNormals();
      const n = p.count;
      g.setAttribute('aCol', new THREE.BufferAttribute(new Float32Array(n * 3).fill(0.024), 3));
      g.setAttribute('aSurf', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
      return g;
    });
    const spots = [[], []];
    for (let i = 0; i < 3000 && spots[0].length + spots[1].length < 520; i++) {
      const x = (rnd() - 0.5) * 120, z = coastZ(x) - 6 + rnd() * 60, r = Math.hypot(x, z);
      if (r < 3.2 || STANDS.some((s) => Math.hypot(s.at.x - x, s.at.z - z) < 0.9)) continue;
      const rn = riverNear(x, z);
      if (rn && rn.d < rn.w + 0.5) continue;
      // (more of them by the shore and round the pools, smaller toward the tumulus)
      const g = shoreHeight(x, z);
      if (g < -0.6 || rnd() > 0.25 + 0.75 * smooth(1.4, -0.2, g) + (r > 12 ? 0.2 : 0)) continue;
      const k = (0.08 + 0.32 * rnd() ** 2.2) * (r < 7 ? 0.6 : 1) * (g < 0.4 ? 1.3 : 1);
      spots[i % 2].push({ x, z, k, g });
    }
    // (and rubble round the tumulus and its pools, where the camera's closest: small, clear of where the six stand)
    for (let i = 0; i < 2000 && spots[0].length + spots[1].length < 780; i++) {
      const a = rnd() * Math.PI * 2, r = 3.6 + 11 * rnd(), x = Math.cos(a) * r * 1.2, z = Math.sin(a) * r;
      if (STANDS.some((st) => Math.hypot(st.at.x - x, st.at.z - z) < 1.0) || crackDist(x, z) < 0.6) continue;
      const g = shoreHeight(x, z);
      if (g < -0.4) continue;
      spots[i % 2].push({ x, z, k: 0.05 + 0.2 * rnd() ** 2.5, g });
    }
    const Mx = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    shapes.forEach((geo, si) => {
      const list = spots[si], im = new THREE.InstancedMesh(geo, this.basalt, list.length);
      list.forEach((s, i) => {
        e.set((rnd() - 0.5) * 0.5, rnd() * 6.28, (rnd() - 0.5) * 0.5);
        q.setFromEuler(e);
        const sc = V(s.k * (0.8 + rnd() * 0.5), s.k * (0.6 + rnd() * 0.5), s.k * (0.8 + rnd() * 0.5));
        Mx.compose(V(s.x, s.g - s.k * 0.05, s.z), q, sc);
        im.setMatrixAt(i, Mx);
        if (s.k > 0.22) this.physics.fixedCollider(RAPIER.ColliderDesc.ball(s.k * 0.7), { x: s.x, y: s.g + s.k * 0.1, z: s.z });
      });
      im.castShadow = im.receiveShadow = true;
      im.computeBoundingSphere();
      this.shore.add(im);
    });
  }

  // Boulders of basalt over the lava field, along the shore (some in the water), at the escarpment's foot (rockfall) and a few
  // round the tumulus: the downloaded boulder simplified, drawn in one instanced mesh, each with its own hull as a collider.
  buildBoulders() {
    if (!hasProp('boulder')) return;
    let src = null;
    prop('boulder').traverse((m) => { if (m.isMesh && !src) src = m; });
    // (its attributes copied out first: the decoded file's are interleaved, which the simplifier can't read)
    const plain = new THREE.BufferGeometry();
    for (const name of ['position', 'normal', 'uv']) {
      const a = src.geometry.attributes[name];
      if (!a) continue;
      const out = new Float32Array(a.count * a.itemSize);
      for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) out[i * a.itemSize + c] = a.getComponent(i, c);
      plain.setAttribute(name, new THREE.BufferAttribute(out, a.itemSize));
    }
    if (src.geometry.index) plain.setIndex(Array.from(src.geometry.index.array));
    // (a tenth of its triangles: the scan's many UV islands lock an ordinary simplify at their seams, so it's let across
    // them; its normal map keeps the surface's detail)
    const geo = mergeVertices(plain, 1e-4);
    if (MeshoptSimplifier.supported) {
      const ix = new Uint32Array(geo.index.array), target = Math.floor(ix.length / 3 * 0.1) * 3;
      const [out] = MeshoptSimplifier.simplify(ix, geo.attributes.position.array, 3, target, 0.05, ['Permissive']);
      if (out.length < ix.length) geo.setIndex(new THREE.BufferAttribute(out, 1));
    }
    geo.computeBoundingBox();
    // (the hulls from every sixth corner: the collider's shape the same to a centimetre, a sixth of the work)
    const pts = geo.attributes.position, hull = new Float32Array(Math.ceil(pts.count / 6) * 3);
    for (let i = 0, k = 0; i < pts.count; i += 6, k++) hull.set([pts.getX(i), pts.getY(i), pts.getZ(i)], k * 3);
    const spots = [];
    const ok = (x, z, r) => Math.hypot(x, z) > 6.5 && STANDS.every((s) => Math.hypot(s.at.x - x, s.at.z - z) > r + 1.2)
      && !(riverNear(x, z) && riverNear(x, z).d < riverNear(x, z).w + r + 1) && !(x > CAUSEWAY.x0 - 2 && x < CAUSEWAY.x1 + 1 && z > CAUSEWAY.z0 - 2 && z < CAUSEWAY.z1 + 2)
      && Math.hypot(x - VENT.x, z - VENT.z) > 8 && spots.every((s) => Math.hypot(s.x - x, s.z - z) > (s.k + r) * 0.9)
      && POOLS.every(([px, pz, pr]) => Math.hypot(px - x, pz - z) > pr + r + 0.8);
    const place = (x, z, k) => { if (ok(x, z, k)) spots.push({ x, z, k }); };
    for (let i = 0; i < 260 && spots.length < 30; i++) { const x = (rnd() - 0.5) * 140, z = coastZ(x) + 10 + rnd() * 48; place(x, z, 0.9 + rnd() * 2.2); }
    for (let i = 0; i < 120 && spots.length < 44; i++) { const x = (rnd() - 0.5) * 120, z = coastZ(x) - 3 + rnd() * 9; place(x, z, 0.6 + rnd() * 1.5); }
    for (let i = 0; i < 120 && spots.length < 58; i++) { const x = (rnd() - 0.5) * 150; place(x, coastZ(x) + scarpFace(x) - 3 - rnd() * 8, 1.0 + rnd() * 2.4); }
    for (let i = 0; i < 60 && spots.length < 66; i++) { const a = rnd() * 6.28, r = 7 + rnd() * 6; place(Math.cos(a) * r, Math.sin(a) * r, 0.5 + rnd() * 0.7); }
    // the sea stacks' pinnacles: the same rock stood up and stretched tall (its grain runs down it in streaks, as the sea
    // leaves basalt), two or three to a stack, out of their columns
    for (const [cx, cz, cr, ch] of STACKS) {
      const n = cr > 4 ? 3 : 2;
      for (let i = 0; i < n; i++) {
        const a = rnd() * 6.28, d = cr * 0.3 * rnd(), h = ch * (i === 0 ? 1 : 0.55 + rnd() * 0.3);
        spots.push({ x: cx + cr * 0.25 + Math.cos(a) * d, z: cz - cr * 0.15 + Math.sin(a) * d, k: 1, sc: V(cr * (0.6 + rnd() * 0.3), h / 0.9, cr * (0.5 + rnd() * 0.3)), sink: 1.5 });
      }
    }
    const mat = boulderMaterial(src.material, this.u);
    const im = (this.boulders = new THREE.InstancedMesh(geo, mat, spots.length));
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    spots.forEach((sp, i) => {
      const y = shoreHeight(sp.x, sp.z) - (sp.sink ?? 0.18 * sp.k);
      e.set((rnd() - 0.5) * (sp.sc ? 0.12 : 0.4), rnd() * 6.28, (rnd() - 0.5) * (sp.sc ? 0.12 : 0.4));
      q.setFromEuler(e);
      const sc = sp.sc ?? V(sp.k * (0.9 + rnd() * 0.3), sp.k * (0.7 + rnd() * 0.4), sp.k * (0.9 + rnd() * 0.3));
      M.compose(V(sp.x, y, sp.z), q, sc);
      im.setMatrixAt(i, M);
      const h = new Float32Array(hull.length);
      for (let j = 0; j < hull.length; j += 3) h.set([hull[j] * sc.x, hull[j + 1] * sc.y, hull[j + 2] * sc.z], j);
      const desc = RAPIER.ColliderDesc.convexHull(h);
      if (desc) this.physics.fixedCollider(desc.setFriction(0.9), { x: sp.x, y, z: sp.z }, q);
    });
    im.castShadow = im.receiveShadow = true;
    im.computeBoundingSphere();
    this.shore.add(im);
  }

  // The lava river: a ribbon on its channel from the vent to the sea, its crust in plates carried down it, the molten lava
  // showing between them and along its middle, hotter at the vent; the vent's cone glowing at its mouth; two lights for it.
  buildRiver() {
    const R = river, across = 9, rows = R.pts.length, pos = [], uv = [], idx = [];
    R.pts.forEach((p, i) => {
      const a = R.pts[Math.max(0, i - 1)], b = R.pts[Math.min(rows - 1, i + 1)], tx = b.x - a.x, tz = b.z - a.z, tl = Math.hypot(tx, tz) || 1;
      const nx = -tz / tl, nz = tx / tl;
      for (let k = 0; k < across; k++) {
        const t = (k / (across - 1)) * 2 - 1;
        // (a little proud in the middle: it runs full)
        pos.push(p.x + nx * p.w * t, p.y + 0.06 + 0.12 * (1 - t * t), p.z + nz * p.w * t);
        uv.push(p.s, t);
      }
    });
    for (let i = 0; i + 1 < rows; i++) for (let k = 0; k + 1 < across; k++) {
      const a = i * across + k, b = a + 1, c = a + across, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    const mat = new THREE.ShaderMaterial({
      uniforms: { ...this.u, uLen: { value: R.len } },
      side: THREE.DoubleSide,
      vertexShader: 'varying vec2 vUv; varying vec3 vW; void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: /* glsl */ `
        ${SKY_UNIFORMS}
        uniform float uLen;
        varying vec2 vUv; varying vec3 vW;
        ${NOISE}${SKY_BASE}
        void main() {
          float t = vUv.y, s = vUv.x, mid = 1.0 - abs(t);
          // (faster in the middle: the crust's rafts there carried down past the ones at the banks)
          float speed = 0.36 * (1.0 - 0.6 * t * t);
          vec2 p = vec2(s - uTime * speed, t * 2.2);
          float src = 1.0 - smoothstep(0.0, uLen * 0.7, s);
          // the crust: rafts of it, more and thicker toward the banks, torn open in the middle and near the vent
          float n = fbm2(p * vec2(0.5, 0.8) + vec2(0.0, 3.0)), n2 = vn2(p * 2.6 + 9.0);
          float crustK = smoothstep(0.5, 0.66, n + (1.0 - mid) * 0.45 - src * 0.25 + (n2 - 0.5) * 0.16);
          // cracks across the rafts, glowing
          vec2 w = worley2(p * 1.3);
          float e = w.y - w.x, fw = fwidth(e) + 1e-4;
          float crack = (1.0 - smoothstep(0.025 - fw, 0.06 + fw, e)) * min(1.0, 0.04 / fw) * crustK * smoothstep(0.95, 0.6, abs(t));
          // the molten lava between them: yellow where it's hottest (the middle, near the vent), red as it cools
          float heat = clamp(mid * 0.8 + src * 0.25 + (n2 - 0.5) * 0.3, 0.0, 1.0);
          vec3 molten = mix(vec3(0.85, 0.11, 0.014), vec3(1.75, 0.6, 0.12), heat) * (0.82 + 0.3 * vn2(p * 4.0 + uTime * 0.7));
          float lit = max(uSunDir.y, 0.0);
          vec3 crust = vec3(0.028, 0.021, 0.019) * (0.5 + 0.7 * n2) * (0.6 + lit * 2.0) + vec3(0.12, 0.015, 0.0) * heat * (1.0 - smoothstep(0.55, 0.8, crustK));
          vec3 col = mix(molten, crust, crustK) + mix(vec3(0.7, 0.1, 0.01), vec3(1.8, 0.55, 0.1), heat) * crack;
          // (its edges chilled to the levees' black)
          col *= 0.2 + 0.8 * smoothstep(1.0, 0.72, abs(t));
          // (under the water's surface at its mouth: dimmed by the water, quenched)
          col *= mix(1.0, 0.12, smoothstep(0.02, -0.35, vW.y));
          float glow = (1.0 - crustK) * smoothstep(1.0, 0.72, abs(t));
          col = mix(col, hazeOf(col, vW), 1.0 - 0.55 * glow);
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    const ribbon = (this.riverMesh = new THREE.Mesh(geo, mat));
    ribbon.receiveShadow = false;
    this.shore.add(ribbon);
    // the vent's mouth, glowing (a disc of molten lava in the cone's crater), and its light
    const mouth = new THREE.Mesh(new THREE.CircleGeometry(0.75, 32).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      uniforms: { uTime: this.u.uTime },
      vertexShader: 'varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform float uTime; varying vec2 vP;
        ${NOISE}
        void main() {
          float r = length(vP) / 0.75;
          float churn = vn2(vP * 3.0 + vec2(uTime * 0.4, -uTime * 0.3)) * 0.6 + vn2(vP * 7.0 - uTime * 0.6) * 0.4;
          float crust = smoothstep(0.55, 0.8, churn + r * 0.45);
          vec3 hot = mix(vec3(2.2, 0.75, 0.13), vec3(1.0, 0.16, 0.02), r);
          gl_FragColor = vec4(mix(hot, vec3(0.05, 0.02, 0.015), crust) * (1.0 - smoothstep(0.85, 1.0, r) * 0.7), 1.0);
        }`,
    }));
    // (down in the crater: seen from above it, its rim hides it from the side)
    mouth.position.set(VENT.x, shoreHeight(VENT.x, VENT.z) + 0.12, VENT.z);
    this.shore.add(mouth);
    this.vent = mouth.position.clone();
    const mid = R.pts[Math.floor(R.pts.length * 0.45)], end = R.pts.at(-1);
    this.lavaLight.position.set(mid.x, mid.y + 2.2, mid.z);
    this.entryLight.position.set(end.x, 1.8, end.z + 1.5);
    this.entry = V(end.x, 0.05, end.z);
  }

  // The volcanoes on every horizon: cones of black rock rising out of the haze (across the bay, the big one erupting; an
  // island off to the north-west; inland behind), their flanks cut by gullies and lumped with old flows, a crater breached
  // on one side, a parasitic cone or two; lava running down them in broken streams, their craters lit; over the active
  // ones, plumes of ash leaning away on the wind, lit red from under, lightning in them now and then. One mesh for the cones,
  // one draw of points for the plumes.
  buildVolcanoes() {
    const V5 = [
      { at: V(2450, -70, -3700), h: 1350, r: 3000, act: 1.0, plume: 1.0, breach: 2.2 },
      { at: V(4100, -50, -1500), h: 520, r: 1500, act: 0.5, plume: 0.45, breach: 3.6 },
      { at: V(-1700, 20, 3100), h: 900, r: 2300, act: 0.75, plume: 0.7, breach: 4.9 },
      { at: V(2100, 10, 2500), h: 430, r: 1300, act: 0.4, plume: 0, breach: 1.0 },
      { at: V(-3300, -50, -4200), h: 380, r: 1300, act: 0.65, plume: 0.4, breach: 0.3 },
    ];
    this.volcanoes = V5;
    const pos = [], aV = [], idx = [];
    const segs = 160, rings = 72;
    V5.forEach((v, vi) => {
      const base = pos.length / 3, c = 0.05 + vi * 0.004;
      // (a parasitic cone on one flank)
      const pa = vi * 2.1 + 0.7, pr = 0.42, px = Math.cos(pa) * pr, pz = Math.sin(pa) * pr;
      for (let j = 0; j <= rings; j++) {
        const rho = (j / rings) ** 1.3;
        for (let i = 0; i < segs; i++) {
          const a = (i / segs) * Math.PI * 2, ux = Math.cos(a) * rho, uz = Math.sin(a) * rho;
          let y;
          if (rho < c) y = 1 - 0.075 * (1 - (rho / c) ** 2) - 0.012;
          else y = (1 - (rho - c) / (1 - c)) ** 1.65;
          // the crater's rim lower where it's breached
          const ad = Math.abs(((a - v.breach + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
          y -= 0.045 * Math.exp(-((ad / 0.35) ** 2)) * smooth(c * 3.5, c * 0.5, rho);
          // gullies down the flanks (ridged, sharper toward the top), old flows lumped on them, the whole a little uneven
          const gul = 1 - Math.abs(2 * noise(a * 7 + vi * 13, rho * 2.5) - 1), gul2 = 1 - Math.abs(2 * noise(a * 19 + vi * 3, rho * 6) - 1);
          y -= (0.035 * gul ** 3 + 0.012 * gul2 ** 4) * smooth(c, 0.3, rho) * (1 - smooth(0.6, 1, rho));
          y += (fbm(ux * 3 + vi * 9, uz * 3, 4) - 0.5) * 0.1 * smooth(0.05, 0.4, rho);
          y += 0.09 * Math.exp(-(((ux - px) ** 2 + (uz - pz) ** 2) / 0.006)) - 0.02 * Math.exp(-(((ux - px) ** 2 + (uz - pz) ** 2) / 0.0006));
          y = y * v.h - smooth(0.85, 1, rho) * 60;
          const rr = rho * v.r * (1 + 0.14 * (noise(Math.cos(a) * 1.2 + vi, Math.sin(a) * 1.2) - 0.5) * smooth(0.1, 0.6, rho));
          pos.push(v.at.x + Math.cos(a) * rr, v.at.y + y, v.at.z + Math.sin(a) * rr);
          aV.push(a, rho, vi * 13.37 + 1, v.act);
        }
      }
      for (let j = 0; j < rings; j++) for (let i = 0; i < segs; i++) {
        const a = base + j * segs + i, b = base + j * segs + ((i + 1) % segs), cc = a + segs, d = b + segs;
        idx.push(a, cc, b, b, cc, d);
      }
      // (the sky's glow over it: its crater's direction from the fissure, how high, how strong)
      const top = V(v.at.x, v.at.y + v.h, v.at.z), dir = top.clone().normalize();
      this.u.uVolc.value[vi].set(dir.x, dir.y, dir.z, v.act);
      v.top = top;
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('aV', new THREE.Float32BufferAttribute(aV, 4));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const mat = new THREE.ShaderMaterial({
      uniforms: { ...this.u },
      vertexShader: /* glsl */ `
        attribute vec4 aV; varying vec4 vV; varying vec3 vW, vN;
        void main() { vV = aV; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normal; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `
        ${SKY_UNIFORMS}
        varying vec4 vV; varying vec3 vW, vN;
        ${NOISE}${SKY_BASE}
        float adiff(float a, float b) { return abs(mod(a - b + 3.14159265, 6.2831853) - 3.14159265); }
        void main() {
          vec3 N = normalize(vN);
          float a = vV.x, rho = vV.y, sd = vV.z, act = vV.w;
          float ndl = max(dot(N, uSunDir), 0.0);
          float rk = fbm2(vec2(a * 9.0, rho * 14.0) + sd);
          vec3 alb = vec3(0.026, 0.021, 0.02) * (0.55 + 0.9 * rk);
          vec3 col = alb * (vec3(1.0, 0.5, 0.25) * ndl * 2.8 + vec3(0.3, 0.11, 0.07) * (0.35 + 0.65 * N.y));
          // lava down the flanks: streams wandering from the crater, broken where it's crusted over, dimming as they go
          vec3 em = vec3(0.0);
          for (int i = 0; i < 7; i++) {
            float fi = float(i);
            float a0 = hh2(vec2(sd, fi)) * 6.2831853 + sin(rho * 9.0 + fi * 2.0 + sd) * 0.14 + sin(rho * 31.0 + fi) * 0.03;
            float len = (0.18 + 0.55 * hh2(vec2(fi, sd + 3.0))) * act;
            float w = 0.0042 / max(rho, 0.05) * (0.8 + 0.4 * hh2(vec2(fi * 3.0, sd)));
            float s = exp(-pow(adiff(a, a0) / w, 2.0)) * smoothstep(len, len * 0.75, rho) * smoothstep(0.045, 0.07, rho);
            s *= smoothstep(0.38, 0.62, vn2(vec2(rho * 30.0 + fi * 7.0, fi))) * (0.5 + 0.5 * smoothstep(0.2, 0.7, vn2(vec2(rho * 90.0, fi * 2.0))));
            em += mix(vec3(0.5, 0.06, 0.008), vec3(1.25, 0.3, 0.045), smoothstep(len, 0.06, rho)) * s * (0.75 + 0.25 * vn2(vec2(rho * 60.0 - uTime * 0.25, fi)));
          }
          // the crater's fire, its rim lit from inside
          em += vec3(1.6, 0.45, 0.07) * smoothstep(0.075, 0.035, rho) * (0.75 + 0.25 * sin(uTime * 1.3 + sd));
          em *= act;
          float hz = hazeAmount(vW);
          col = hazeOf(col, vW) + em * (1.0 - hz * 0.7);
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    const cones = (this.cones = new THREE.Mesh(geo, mat));
    cones.frustumCulled = false;
    this.shore.add(cones);
    this.buildPlumes(V5);
  }

  // The plumes: each a column of ash puffs from its crater, rising and spreading as it goes, bent away downwind into an
  // umbrella; each puff a soft lumpy ball lit on its sun side, the low ones red from the crater's fire, the high ones grey in
  // the dusk; the lightning lights a few at a time.
  buildPlumes(V5) {
    const pos = [], aP = [], aS = [], wind = V(0.82, 0, -0.42).normalize();
    V5.forEach((v, vi) => {
      if (!v.plume) return;
      const H = 2400 + 2600 * v.plume, n = Math.round(120 + 460 * v.plume);
      for (let i = 0; i < n; i++) {
        const h = rnd() ** 0.8, r = 110 + 380 * v.plume * h ** 0.7 + 1700 * v.plume * h ** 2.3;
        const a = rnd() * 6.28, d = Math.sqrt(rnd()) * r * 0.75;
        const c = v.top.clone().addScaledVector(wind, 3600 * v.plume * h ** 2.2).add(V(Math.cos(a) * d, H * h + (rnd() - 0.5) * r * 0.25, Math.sin(a) * d * 0.8));
        pos.push(c.x, c.y, c.z);
        aP.push(h, rnd() * 100, v.act, vi);
        aS.push(r * (0.75 + rnd() * 0.6) * (h < 0.08 ? 0.7 : 1));
      }
    });
    // (camera-facing quads, instanced: points are held to 511 pixels across here, and a puff near the camera is more)
    const geo = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(2, 2);
    geo.setAttribute('position', quad.attributes.position);
    geo.setIndex(quad.index);
    geo.setAttribute('aC', new THREE.InstancedBufferAttribute(new Float32Array(pos), 3));
    geo.setAttribute('aP', new THREE.InstancedBufferAttribute(new Float32Array(aP), 4));
    geo.setAttribute('aS', new THREE.InstancedBufferAttribute(new Float32Array(aS), 1));
    geo.instanceCount = aS.length;
    this.plumeU = { uFlash: { value: new THREE.Vector4(-1, 0, 0, 0) }, uSunV: { value: V() } };
    const mat = new THREE.ShaderMaterial({
      uniforms: { ...this.u, ...this.plumeU },
      transparent: true, depthWrite: false,
      vertexShader: /* glsl */ `
        attribute vec3 aC; attribute vec4 aP; attribute float aS; uniform float uTime;
        varying vec4 vP; varying vec3 vW; varying vec2 vQ;
        void main() {
          vP = aP; vQ = position.xy;
          vec3 p = aC + vec3(0.82, 0.0, -0.42) * uTime * 6.0 * aP.x + vec3(0.0, sin(uTime * 0.05 + aP.y) * 20.0, 0.0);
          vec4 w = modelMatrix * vec4(p, 1.0); vW = w.xyz;
          vec4 mv = viewMatrix * w;
          mv.xy += position.xy * aS;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        ${SKY_UNIFORMS}
        uniform vec4 uFlash; uniform vec3 uSunV;
        varying vec4 vP; varying vec3 vW; varying vec2 vQ;
        ${NOISE}${SKY_BASE}
        void main() {
          vec2 c = vQ;
          // (a lumpy ball: cauliflower edges from three sizes of noise, lit on its sun side as a sphere would be)
          float n = vn2(c * 2.2 + vP.y) * 0.45 + vn2(c * 5.0 - vP.y * 1.7) * 0.3 + vn2(c * 11.0 + vP.y) * 0.17 + vn2(c * 23.0 - vP.y) * 0.08;
          float r2 = dot(c, c) + (n - 0.5) * 0.9;
          float a = smoothstep(0.98, 0.45, r2);
          if (a < 0.01) discard;
          float h = vP.x, act = vP.z;
          vec3 nrm = normalize(vec3(c, sqrt(max(0.0, 1.0 - min(dot(c, c), 1.0)))));
          float lit = max(dot(nrm, uSunV), 0.0);
          vec3 col = vec3(0.026, 0.02, 0.018) * (0.5 + 1.0 * n);
          col += vec3(0.8, 0.32, 0.12) * pow(lit, 1.5) * 0.16 * smoothstep(0.05, 0.5, h);
          // red from the crater's fire under it: the low puffs, their undersides most
          col += vec3(0.95, 0.24, 0.045) * act * exp(-h * 15.0) * 0.7 * (0.5 + 0.5 * (1.0 - c.y)) * (0.6 + 0.5 * n);
          // lightning
          float fl = abs(vP.w - uFlash.x) < 0.5 ? uFlash.y * exp(-abs(h - uFlash.z) * 40.0) * step(fract(vP.y * 7.31), 0.3) : 0.0;
          col += vec3(0.75, 0.72, 1.0) * fl * (0.3 + n) * 0.5;
          float hz = hazeAmount(vW);
          col = hazeOf(col, vW);
          gl_FragColor = vec4(col, a * 0.6 * smoothstep(0.0, 0.03, h) * (1.0 - smoothstep(0.75, 1.0, h)) * (1.0 - hz * 0.4));
        }`,
    });
    const plumes = (this.plumes = new THREE.Mesh(geo, mat));
    plumes.frustumCulled = false;
    plumes.renderOrder = 0;
    this.shore.add(plumes);
    // (now and then a flash in one of them: which, how bright, how high)
    let next = 3, flash = 0;
    this.updaters.push((dt, t, camera, renderer) => {
      const f = this.plumeU.uFlash.value;
      next -= dt;
      if (next <= 0) { next = 1.5 + rnd() * 5; flash = 1; const lit = V5.map((v, i) => (v.plume ? i : -1)).filter((i) => i >= 0); f.x = lit[Math.floor(rnd() ** 2 * lit.length)]; f.z = 0.05 + rnd() * 0.3; }
      flash = Math.max(0, flash - dt * 5);
      f.y = flash > 0 ? flash * (0.55 + 0.45 * Math.sin(flash * 50)) * 1.6 : 0;
      if (camera) this.plumeU.uSunV.value.copy(this.u.uSunDir.value).transformDirection(camera.matrixWorldInverse);
    });
  }

  // The fissure: its walls going down into the rock from the jagged lips the ground is cut away to (see CRACK_SDF), drawing
  // in as they go, ledged and broken; dark when the light isn't there; when it is, lit more the deeper they go and a seam of
  // light at the bottom. Over it a soft column of light rising out of it into the sky: a volume (each pixel's light is how
  // much of the column the eye looks through there, so it's soft at its sides and thick along its length), motes of light
  // rising in it.
  buildFissure() {
    // (its line four times finer than the crack's own points, the lip on the line the ground's cut to)
    const line = [];
    for (let i = 0; i + 1 < CRACK.length; i++) for (let q = 0; q < 4; q++) {
      const a = CRACK[i], b = CRACK[i + 1], t = q / 4;
      line.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, w: a.w + (b.w - a.w) * t, s: a.s + (b.s - a.s) * t });
    }
    line.push({ ...CRACK.at(-1) });
    const levels = 14, rows = line.length, pos = [], dep = [], lip = [], idx = [];
    for (const side of [-1, 1]) {
      const base = pos.length / 3;
      line.forEach((c, i) => {
        const a = line[Math.max(0, i - 1)], b = line[Math.min(rows - 1, i + 1)], tx = b.x - a.x, tz = b.z - a.z, tl = Math.hypot(tx, tz);
        const nx = -tz / tl, nz = tx / tl, depth = 1.1 + 1.8 * Math.sin(Math.PI * c.s) ** 0.7;
        const y0 = shoreHeight(c.x + nx * side * c.w, c.z + nz * side * c.w);
        for (let k = 0; k <= levels; k++) {
          const f = k / levels, inner = k > 0 && k < levels ? 1 : 0;
          // (ledges and spalls: the wall steps in and out as it goes down, at two scales; the sides close to a seam)
          const ledge = 1 + (0.3 * (noise(i * 0.35 + side * 7, k * 0.7) - 0.5) * 2 + 0.18 * (noise(i * 1.3 - side * 3, k * 1.9 + 5) - 0.5) * 2 + 0.12 * (noise(i * 3.1 + side, k * 3.7) - 0.5) * 2) * inner;
          const w = c.w * (1 - 0.9 * f ** 0.65) * ledge;
          const along = (noise(i * 0.7, k * 1.3 + side * 3) - 0.5) * 0.06 * inner;
          const drop = (noise(i * 0.5 + side, k * 0.6) - 0.5) * 0.08 * inner;
          pos.push(c.x + nx * side * w + tx / tl * along, y0 + 0.005 - depth * f ** 1.15 + drop, c.z + nz * side * w + tz / tl * along);
          dep.push(f);
          lip.push(y0);
        }
      });
      for (let i = 0; i + 1 < rows; i++) for (let k = 0; k < levels; k++) {
        const a = base + i * (levels + 1) + k, b = a + 1, c = a + levels + 1, d = c + 1;
        if (side > 0) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('aDepth', new THREE.Float32BufferAttribute(dep, 1));
    geo.setAttribute('aLip', new THREE.Float32BufferAttribute(lip, 1));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const walls = (this.crackWalls = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      uniforms: { ...this.u },
      side: THREE.DoubleSide,
      vertexShader: 'attribute float aDepth, aLip; varying float vD, vLip; varying vec3 vW, vN; void main() { vD = aDepth; vLip = aLip; vN = normal; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: /* glsl */ `
        ${SKY_UNIFORMS}
        uniform float uFisK;
        varying float vD, vLip; varying vec3 vW, vN;
        ${NOISE}
        void main() {
          // the rock: jointed and pitted, its crevices darker (three scales of it), facing the light or away (its slope)
          float rk = vn2(vW.xz * 9.0 + vW.y * 6.0) * 0.5 + vn2(vW.xz * 27.0 - vW.y * 19.0) * 0.3 + vn2(vec2(vW.x + vW.z, vW.y) * 70.0) * 0.2;
          float crev = smoothstep(0.25, 0.5, vn2(vec2(vW.x * 4.0 - vW.z * 3.0, vW.y * 13.0)));
          float face = 0.55 + 0.45 * abs(normalize(vN).y);
          vec3 rock = vec3(0.02, 0.018, 0.017) * (0.35 + 1.3 * rk * rk) * (0.35 + 0.65 * crev);
          // the sky's red down the top of it, then dark
          vec3 col = rock * vec3(0.45, 0.18, 0.11) * (1.0 - smoothstep(0.0, 0.35, vD));
          // the light from below: the rock lit more the deeper it is, and at the bottom a seam of the light itself
          float shim = 0.85 + 0.15 * vn2(vW.xz * 11.0 + vec2(0.0, uTime * 1.3)) + 0.08 * sin(uTime * 2.3 + vW.x * 2.7);
          vec3 L = vec3(1.0, 0.96, 0.88);
          col += rock * L * uFisK * (0.6 + 6.0 * pow(vD, 1.5) + 150.0 * pow(vD, 5.0)) * face * shim;
          col += L * uFisK * smoothstep(0.84, 1.0, vD) * (2.6 + 1.6 * rk) * shim;
          // the crack full of the light: a glowing mist in it, seen through from the lip down to the rock (so the further in
          // and down the eye looks, the brighter: a seam of light along it from any side)
          vec3 dir = normalize(vW - cameraPosition);
          float path = min(3.0, max(0.0, vLip - vW.y) / max(-dir.y, 0.07));
          float stir = 0.55 + 0.9 * vn2(vW.xz * 7.0 + vec2(vW.y * 3.0, uTime * 0.7)) * vn2(vW.xz * 2.3 - vec2(uTime * 0.3, vW.y));
          float mist = (1.0 - exp(-path * uFisK * (0.3 + 3.0 * vD * vD) * stir)) * smoothstep(0.05, 0.55, vD);
          col = mix(col, L * (0.75 + 0.6 * rk), mist * 0.6);
          gl_FragColor = vec4(col, 1.0);
        }`,
    })));
    this.shore.add(walls);
    // the column of light: a glow rising off the crack, thin and bright along it at the foot, spreading and fading as it goes
    // up, drawing in toward the middle, wisps of it moving up. Drawn by the far side of a tube round it, each pixel's light
    // gathered along the eye's way through the tube (marched in steps: the light is a density, not a surface)
    const ring = 40, hs = 24, H = 42, cpos = [], cidx = [];
    for (let j = 0; j <= hs; j++) {
      const h = (j / hs) ** 1.5, ax = 3.6 + 5.4 * h, az = 0.6 + 7.0 * h;
      for (let i = 0; i <= ring; i++) {
        const a = (i / ring) * Math.PI * 2, u = Math.cos(a) * ax, v = Math.sin(a) * az;
        cpos.push(FISSURE.x + ALONG.x * u + ACROSS.x * v, FISSURE.y - 0.3 + h * H, FISSURE.z + ALONG.z * u + ACROSS.z * v);
      }
    }
    for (let j = 0; j < hs; j++) for (let i = 0; i < ring; i++) {
      const a = j * (ring + 1) + i, b = a + 1, c = a + ring + 1, d = c + 1;
      cidx.push(a, c, b, b, c, d);
    }
    const cg = new THREE.BufferGeometry();
    cg.setAttribute('position', new THREE.Float32BufferAttribute(cpos, 3));
    cg.setIndex(cidx);
    // (the crack's line across the axis and its width at each of its points, for the light to hug it at its foot)
    const off = CRACK.map((c) => c.x * ACROSS.x + c.z * ACROSS.z), wid = CRACK.map((c) => c.w);
    this.column = new THREE.Mesh(cg, new THREE.ShaderMaterial({
      uniforms: { uTime: this.u.uTime, uFisK: this.u.uFisK, uAxis: { value: ALONG.clone() }, uAcross: { value: ACROSS.clone() }, uC: { value: FISSURE.clone().setY(FISSURE.y - 0.3) }, uH: { value: H }, uOff: { value: off }, uWid: { value: wid } },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.FrontSide,
      vertexShader: 'varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: /* glsl */ `
        uniform float uTime, uFisK, uH; uniform vec3 uAxis, uAcross, uC; uniform float uOff[25], uWid[25];
        varying vec3 vW;
        ${NOISE}
        // the light's density at a place: over the crack (its own line and width at the foot), spreading and drawing in as it
        // rises, thinning up it, in wisps
        float dens(vec3 p) {
          vec3 q = p - uC;
          float y = q.y - 0.3, hf = q.y / uH;
          if (y < 0.0 || hf > 1.0) return 0.0;
          float u = dot(q, uAxis), v = dot(q, uAcross);
          float fi = clamp((u + 3.1) / 6.2 * 24.0, 0.0, 23.999), f = fract(fi);
          int i = int(fi);
          float vc = mix(uOff[i], uOff[i + 1], f), w = mix(uWid[i], uWid[i + 1], f);
          float foot = exp(-y * 2.6);
          float sig = mix(0.13, 0.16 + 1.5 * hf, 1.0 - foot * 0.9);
          float c = mix(0.0, vc, foot);
          float hl = 2.6 * (1.0 - 0.55 * hf);
          float along = mix(exp(-pow(abs(u) / (hl + sig * 0.8), 3.0)), smoothstep(0.0, 0.25, w), foot);
          // (rays rising in it, and wisps)
          float ray = vn2(vec2(u * 3.4 + v * 1.1, q.y * 0.1 - uTime * 0.2)) * 0.6 + vn2(vec2(u * 7.0 - v * 2.0 + 3.0, q.y * 0.18 - uTime * 0.35)) * 0.4;
          float wisp = (0.5 + 0.9 * ray * ray) * (0.7 + 0.6 * vn2(vec2(v * 1.3 - u * 0.2 + 7.0, q.y * 0.6 - uTime * 0.8)));
          return exp(-(v - c) * (v - c) / (sig * sig)) * along * pow(1.0 - hf, 1.7) * (0.3 + 1.6 * foot) * wisp / (0.6 + sig);
        }
        void main() {
          // (the eye's ray from where it enters the tube to where it leaves: the ellipse at the entry's height)
          float hf = clamp((vW.y - uC.y) / uH, 0.0, 1.0);
          vec2 ax = vec2(3.6 + 5.4 * hf, 0.6 + 7.0 * hf);
          vec3 dir = normalize(vW - cameraPosition), pw = vW - uC;
          vec2 e2 = vec2(dot(pw, uAxis), dot(pw, uAcross)) / ax, d2 = vec2(dot(dir, uAxis), dot(dir, uAcross)) / ax;
          float A = max(dot(d2, d2), 1e-6), B = 2.0 * dot(e2, d2), Cc = dot(e2, e2) - 1.0, disc = max(B * B - 4.0 * A * Cc, 0.0);
          float len = clamp((-B + sqrt(disc)) / (2.0 * A), 0.0, 30.0);
          float sum = 0.0;
          float jit = hh2(gl_FragCoord.xy + fract(uTime) * 61.0);
          for (int k = 0; k < 22; k++) sum += dens(vW + dir * len * ((float(k) + jit) / 22.0));
          sum *= len / 22.0;
          // (as the light it scatters: it thickens toward white, never past it)
          float a = 0.62 * (1.0 - exp(-uFisK * sum * 0.6));
          vec3 col = mix(vec3(1.0, 0.95, 0.86), vec3(0.86, 0.91, 1.0), smoothstep(0.1, 0.6, hf));
          gl_FragColor = vec4(col * a, 1.0);
        }`,
    }));
    this.column.renderOrder = 3;
    this.column.frustumCulled = false;
    this.column.visible = false;
    this.shore.add(this.column);
    // the motes of light rising in it
    this.rising = new Particles(500, { additive: true, soft: 0.0, drag: 0.15, turbulence: 0.6 });
    this.rising.points.renderOrder = 4;
    this.shore.add(this.rising.points);
    let acc = 0;
    this.updaters.push((dt, t, camera, renderer) => {
      acc += dt * 60 * this.k.fissure;
      const n = Math.floor(acc);
      acc -= n;
      if (n) this.rising.emit(n, (p, v) => {
        const c = CRACK[2 + Math.floor(rnd() * (CRACK.length - 4))];
        p[0] = c.x + (rnd() - 0.5) * c.w; p[1] = FISSURE.y - 0.1; p[2] = c.z + (rnd() - 0.5) * c.w;
        v[0] = (rnd() - 0.5) * 0.3; v[1] = 1.2 + rnd() * 2.4; v[2] = (rnd() - 0.5) * 0.3;
      }, { life: 7, size: [0.022, 0.008], color: [[1.05, 1.02, 0.95, 1], [0.7, 0.75, 0.9, 0]] });
      this.rising.update(dt, t, camera, renderer);
    });
  }

  // The first life: motes floating at and under the water's surface in the shallows round the fissure, drifting, slowly
  // pulsing; `motes(k)` how many are lit. (The water shows more of them, finer: its own motes, `uMotesK`.)
  buildMotes() {
    const n = 700, pos = new Float32Array(n * 3), rank = new Float32Array(n), ph = new Float32Array(n);
    let made = 0;
    for (let tries = 0; made < n && tries < 80000; tries++) {
      const a = rnd() * Math.PI * 2, r = 2.5 + 9 * rnd() ** 1.3, x = Math.cos(a) * r, z = Math.sin(a) * r;
      const d = WATER_Y - shoreHeight(x, z);
      if (d < 0.06 || d > 1.2 || noise(x * 0.45 + 7, z * 0.45) < 0.38) continue;
      pos.set([x, WATER_Y - Math.min(d * 0.7, 0.03 + rnd() * 0.22), z], made * 3);
      rank[made] = rnd() * (0.35 + r / 10);
      ph[made] = rnd() * 100;
      made++;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos.subarray(0, made * 3), 3));
    geo.setAttribute('aRank', new THREE.BufferAttribute(rank.subarray(0, made), 1));
    geo.setAttribute('aPh', new THREE.BufferAttribute(ph.subarray(0, made), 1));
    this.moteU = { uK: { value: 0 }, uTime: this.u.uTime, uScale: { value: 800 } };
    const pts = (this.motePoints = new THREE.Points(geo, new THREE.ShaderMaterial({
      uniforms: this.moteU,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute float aRank, aPh; uniform float uK, uTime, uScale; varying float vA;
        void main() {
          vec3 p = position + vec3(sin(uTime * 0.21 + aPh) * 0.12, sin(uTime * 0.5 + aPh * 3.0) * 0.015, cos(uTime * 0.17 + aPh * 1.3) * 0.12);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          float on = smoothstep(aRank, aRank + 0.06, uK);
          vA = on * (0.55 + 0.45 * sin(uTime * (0.9 + fract(aPh) * 1.6) + aPh)) * (1.0 - smoothstep(0.0, 0.28, -position.y) * 0.5);
          gl_PointSize = on <= 0.0 ? 0.0 : clamp(0.05 * uScale / max(0.1, -mv.z), 2.0, 18.0);
        }`,
      fragmentShader: /* glsl */ `
        varying float vA;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          float a = exp(-d * d * 7.0) * 0.45 + exp(-d * d * 60.0);
          if (a * vA < 0.003) discard;
          gl_FragColor = vec4(vec3(0.6, 1.0, 0.86) * a * vA * 0.9, 1.0);
        }`,
    })));
    pts.frustumCulled = false;
    pts.renderOrder = 2;
    pts.visible = false;
    this.shore.add(pts);
  }

  // The air: ash falling and drifting round the camera, embers off the hot cracks, the vent's spatter, steam off the river's
  // mouth and wisps of it drifting low over the warm sea, smoke off the vent. All of it about wherever the camera is.
  buildAir() {
    const wind = V(0.5, 0, -0.25);
    this.ash = new Particles(1400, { additive: false, soft: 0.25, gravity: -0.12, drag: 0.5, turbulence: 0.5, wind: wind.clone().multiplyScalar(0.6) });
    this.embers = new Particles(600, { additive: true, soft: 0.0, gravity: 0.3, drag: 0.35, turbulence: 1.6, wind: wind.clone() });
    this.steam = new Particles(320, { additive: false, soft: 0.15, puffy: true, drag: 0.12, turbulence: 0.35, wind: V(0.7, 0.35, -0.3) });
    this.wisps = new Particles(260, { additive: false, soft: 0.2, puffy: true, drag: 0.3, turbulence: 0.25, wind: V(0.35, 0.02, -0.15) });
    this.smoke = new Particles(160, { additive: false, soft: 0.2, puffy: true, drag: 0.1, turbulence: 0.3, wind: V(0.9, 0.3, -0.4) });
    for (const p of [this.ash, this.embers, this.steam, this.wisps, this.smoke]) this.shore.add(p.points);
    this.steam.points.renderOrder = this.wisps.points.renderOrder = this.smoke.points.renderOrder = 2;
    // (where the hot cracks are: embers come off them)
    this.hot = [];
    for (let i = 0; i < 4000 && this.hot.length < 400; i++) {
      const x = (rnd() - 0.5) * 150, z = (rnd() - 0.4) * 120, y = shoreHeight(x, z);
      if (y < 0.3) continue;
      if (this.groundColour(x, z, y, 0.1).surf[1] > 0.45) this.hot.push(V(x, y + 0.05, z));
    }
    this.lastCam = V(1e9, 0, 0);
  }

  // the air's particles for a frame, about the camera (a cut far from where it was fills the air there at once)
  airUpdate(dt, t, camera, renderer) {
    const c = camera.position;
    if (c.distanceTo(this.lastCam) > 25) { this.lastCam.copy(c); for (let i = 0; i < 150; i++) this.airStep(1 / 10, t, c, null, null); }
    this.lastCam.copy(c);
    this.airStep(dt, t, c, camera, renderer);
  }
  airStep(dt, t, c, camera, renderer) {
    const emit = (sys, rate, init, opts) => { sys.acc = (sys.acc ?? 0) + dt * rate; const n = Math.floor(sys.acc); sys.acc -= n; if (n) sys.emit(n, init, opts); };
    emit(this.ash, 90, (p, v) => {
      p[0] = c.x + (rnd() - 0.5) * 40; p[1] = c.y + rnd() * 14 - 3; p[2] = c.z + (rnd() - 0.5) * 40;
      v[0] = (rnd() - 0.5) * 0.3; v[1] = -0.2 - rnd() * 0.3; v[2] = (rnd() - 0.5) * 0.3;
    }, { life: 12, lifeJitter: 0.5, size: [0.03, 0.026], color: [[0.05, 0.04, 0.035, 0.9], [0.06, 0.045, 0.04, 0.0]] });
    // (some catch the red light)
    emit(this.ash, 25, (p, v) => {
      p[0] = c.x + (rnd() - 0.5) * 30; p[1] = c.y + rnd() * 10 - 2; p[2] = c.z + (rnd() - 0.5) * 30;
      v[0] = (rnd() - 0.5) * 0.3; v[1] = -0.15 - rnd() * 0.2; v[2] = (rnd() - 0.5) * 0.3;
    }, { life: 10, size: [0.022, 0.02], color: [[0.34, 0.14, 0.08, 0.8], [0.3, 0.12, 0.07, 0.0]] });
    const near = this.hot.filter((h) => Math.abs(h.x - c.x) < 45 && Math.abs(h.z - c.z) < 45);
    if (near.length) emit(this.embers, 26, (p, v) => {
      const h = near[Math.floor(rnd() * near.length)];
      p[0] = h.x + (rnd() - 0.5) * 2; p[1] = h.y + 0.05; p[2] = h.z + (rnd() - 0.5) * 2;
      v[0] = (rnd() - 0.5) * 0.6; v[1] = 0.6 + rnd() * 1.6; v[2] = (rnd() - 0.5) * 0.6;
    }, { life: 4, lifeJitter: 0.6, size: [0.04, 0.012], color: [[3.0, 1.1, 0.25, 1], [1.4, 0.22, 0.03, 0]] });
    // the vent: spatter flung up out of its mouth, falling back
    emit(this.embers, 40, (p, v) => {
      p[0] = this.vent.x + (rnd() - 0.5) * 0.8; p[1] = this.vent.y + 0.2; p[2] = this.vent.z + (rnd() - 0.5) * 0.8;
      v[0] = (rnd() - 0.5) * 2.4; v[1] = 3 + rnd() * 5; v[2] = (rnd() - 0.5) * 2.4;
    }, { life: 1.6, size: [0.12, 0.05], color: [[3.2, 1.2, 0.3, 1], [1.6, 0.2, 0.02, 0]] });
    // steam off the river's mouth: a column of it, warm at its foot
    emit(this.steam, 14, (p, v) => {
      p[0] = this.entry.x + (rnd() - 0.5) * 5; p[1] = 0.3; p[2] = this.entry.z + (rnd() - 0.5) * 4;
      v[0] = (rnd() - 0.5) * 0.6; v[1] = 1.8 + rnd() * 2.2; v[2] = (rnd() - 0.5) * 0.6;
    }, { life: 11, lifeJitter: 0.4, size: [2.5, 15], color: [[0.62, 0.26, 0.16, 0.5], [0.3, 0.16, 0.14, 0.0]] });
    // wisps over the warm sea about the camera
    emit(this.wisps, 9, (p, v) => {
      for (let k = 0; k < 6; k++) {
        p[0] = c.x + (rnd() - 0.5) * 120; p[2] = c.z - rnd() * 80 + 15;
        if (shoreHeight(p[0], p[2]) < -0.15) break;
      }
      p[1] = 0.4 + rnd() * 1.2;
      v[0] = (rnd() - 0.5) * 0.2; v[1] = 0.15 + rnd() * 0.25; v[2] = (rnd() - 0.5) * 0.2;
    }, { life: 16, lifeJitter: 0.4, size: [2, 7], color: [[0.5, 0.25, 0.18, 0.0], [0.42, 0.22, 0.17, 0.0]] });
    // (they fade in and out: Particles ramps colour from the first to the second, so their middle is set by hand)
    this.wispFade(this.wisps);
    emit(this.smoke, 6, (p, v) => {
      p[0] = this.vent.x; p[1] = this.vent.y + 1.5; p[2] = this.vent.z;
      v[0] = (rnd() - 0.5) * 0.4; v[1] = 1.5 + rnd(); v[2] = (rnd() - 0.5) * 0.4;
    }, { life: 12, size: [1.5, 9], color: [[0.12, 0.05, 0.035, 0.55], [0.08, 0.05, 0.045, 0.0]] });
    for (const p of [this.ash, this.embers, this.steam, this.wisps, this.smoke]) p.update(dt, t, camera, renderer);
  }
  // a wisp's opacity rises and falls over its life (Particles ramps one way only)
  wispFade(sys) {
    for (let i = 0; i < sys.count; i++) {
      if (sys.life[i] <= 0) continue;
      const k = 1 - sys.life[i] / sys.maxLife[i];
      sys.col0[i * 4 + 3] = sys.col1[i * 4 + 3] = 0.16 * Math.sin(Math.PI * k) ** 1.5;
    }
  }

  // ------------------------------------------------------------------------------------------------------------ the orbit
  // the stars behind (and a faint band of the galaxy), always at the far plane, about the camera
  buildStars() {
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false,
      vertexShader: 'varying vec3 vDir; void main() { vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }',
      fragmentShader: /* glsl */ `
        varying vec3 vDir;
        ${NOISE}
        float stars(vec3 d, float scale, float thresh) {
          vec3 sp = d * scale, cell = floor(sp);
          float h = h3(cell);
          return step(thresh, h) * smoothstep(0.5, 0.0, length(fract(sp) - 0.5)) * (0.3 + 2.0 * h3(cell + 7.0));
        }
        void main() {
          vec3 d = normalize(vDir);
          float b = dot(d, normalize(vec3(0.3, 0.8, -0.5)));
          float band = exp(-b * b / 0.04), cloud = fbm3(d * 3.0 + 2.0);
          vec3 col = vec3(0.001, 0.0012, 0.002) + vec3(0.03, 0.03, 0.04) * band * (0.4 + cloud);
          col += vec3(0.75, 0.85, 1.0) * stars(d, 480.0, 0.975 - band * 0.02) * 0.25;
          col += vec3(1.0, 0.94, 0.86) * stars(d, 190.0, 0.993) * 0.5;
          col += vec3(0.8, 0.85, 1.0) * stars(d, 80.0, 0.998) * 0.85;
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    const sky = (this.stars = new THREE.Mesh(new THREE.SphereGeometry(9000, 48, 24), mat));
    sky.frustumCulled = false;
    sky.renderOrder = -10;
    this.orbit.add(sky);
    // the sun, off to the right: a glow where it is, if a camera turns to it
    const glow = glowTexture('rgba(255,255,255,1)', 'rgba(255,200,140,0.25)');
    this.orbitSun = new THREE.Group();
    for (const [sc, c, op] of [[160, [5, 4.4, 3.6], 1], [700, [1.0, 0.7, 0.45], 0.45], [2400, [0.4, 0.28, 0.16], 0.25]]) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: new THREE.Color(...c), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: op }));
      sp.scale.setScalar(sc);
      this.orbitSun.add(sp);
    }
    this.orbitSun.position.copy(ORBIT_SUN).multiplyScalar(7000);
    this.orbit.add(this.orbitSun);
  }

  // The Hadean Earth: its seas dark and green with iron, a few small black continents and island arcs of basalt, heavy bands
  // of cloud (a day a few hours long) stained by the haze; an orange-brown veil of haze over the day side and thick at the
  // limb, the terminator wide and red; on the night side, its fires: rifts and the arcs' volcanoes burning, lava in cracks,
  // fresh impact craters still molten; the clouds lit red from under over them. And its air, a shell glowing past the limb.
  buildEarth() {
    this.earthU = { uSun: { value: ORBIT_SUN }, uTime: this.u.uTime };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.earthU,
      vertexShader: 'varying vec3 vObj, vN, vW; void main() { vObj = position; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: /* glsl */ `
        uniform vec3 uSun; uniform float uTime;
        varying vec3 vObj, vN, vW;
        ${NOISE}
        void main() {
          vec3 d = normalize(vObj);
          float c1 = fbm3(d * 2.1 + 3.0), c2 = fbm3(d * 6.5 + 11.0), c3 = fbm3(d * 24.0);
          float landN = c1 * 0.62 + c2 * 0.38 + (c3 - 0.5) * 0.14;
          float land = smoothstep(0.6, 0.612, landN);
          // the island arcs: chains of small islands along the plates' edges
          float arcN = fbm3(d * 2.7 + 20.0), arcL = 1.0 - abs(arcN * 2.0 - 1.0);
          float isles = smoothstep(0.93, 0.96, arcL) * smoothstep(0.52, 0.62, fbm3(d * 30.0 + 5.0));
          land = max(land, isles);
          vec3 rock = mix(vec3(0.03, 0.026, 0.024), vec3(0.06, 0.038, 0.025), smoothstep(0.4, 0.7, c3));
          vec3 ocean = mix(vec3(0.004, 0.016, 0.013), vec3(0.01, 0.036, 0.027), smoothstep(0.48, 0.6, landN));
          ocean = mix(ocean, vec3(0.014, 0.046, 0.031), smoothstep(0.86, 0.93, arcL) * 0.6);
          vec3 surf = mix(ocean, rock, land);
          vec3 N = normalize(vN), Vv = normalize(cameraPosition - vW);
          float ndl = dot(N, uSun);
          float day = smoothstep(-0.12, 0.2, ndl), twi = smoothstep(-0.25, 0.0, ndl) * (1.0 - smoothstep(0.0, 0.32, ndl));
          // the clouds: swirled by the young Earth's fast spin into bands and storms, drifting at their latitudes' speeds
          float lat = d.y;
          float sp = uTime * 0.006 * (1.0 + 0.5 * sin(lat * 8.0));
          vec3 cd = vec3(d.x * cos(sp) - d.z * sin(sp), d.y, d.x * sin(sp) + d.z * cos(sp));
          vec3 wq = vec3(fbm3(cd * 1.8 + 1.0), fbm3(cd * 1.8 + 7.0), fbm3(cd * 1.8 + 13.0)) - 0.5;
          vec3 sq = cd * vec3(3.4, 6.0, 3.4) + wq * vec3(2.6, 1.0, 2.6);
          float cl = fbm3(sq) * 0.75 + fbm3(sq * 2.6 + 4.0) * 0.25;
          float band = sin(lat * 13.0 + wq.x * 5.0);
          float cloud = smoothstep(0.5, 0.68, cl + band * 0.05) * 0.92;
          vec3 col = surf * max(ndl, 0.0) * 2.2;
          col += vec3(1.0, 0.72, 0.45) * pow(max(dot(N, normalize(uSun + Vv)), 0.0), 60.0) * (1.0 - land) * (1.0 - cloud) * day * 0.5;
          vec3 cc = vec3(0.5, 0.4, 0.3) * max(ndl, 0.0) * 1.7 * (0.82 + 0.18 * fbm3(sq * 4.0));
          cc = mix(cc, vec3(0.9, 0.3, 0.09) * 0.35, twi * 0.75);
          col = mix(col, cc, cloud);
          // the haze: an orange-brown veil, thin over the middle of the disc, thick toward the limb, red at the terminator
          float mu = max(dot(N, Vv), 0.0);
          float veil = 0.1 + 0.9 * pow(1.0 - mu, 3.0);
          vec3 hz = vec3(0.55, 0.27, 0.09) * smoothstep(-0.15, 0.45, ndl) * 1.1;
          col = mix(col, hz, veil * 0.75 * smoothstep(-0.1, 0.2, ndl));
          // (the dusk's red in the haze along the terminator, seen through any depth of it)
          col += vec3(0.5, 0.11, 0.025) * twi * (0.35 + 0.65 * pow(1.0 - mu, 2.0)) * 0.5;
          // the night side's fires: rifts burning along stretches of their lines, the arcs' volcanoes, a few fresh craters
          float night = 1.0 - smoothstep(-0.14, 0.06, ndl);
          if (night > 0.0) {
            // (the rifts: where a smooth noise crosses its middle, long gentle lines, burning only along stretches of them)
            vec3 rq = d * 2.3 + 7.0;
            float rn = vn3(rq) * 0.76 + vn3(rq * 2.1 + 3.0) * 0.17 + vn3(rq * 5.3 + 9.0) * 0.07;
            float rl = abs(rn - 0.5), rfw = fwidth(rn) + 1e-5;
            float on = smoothstep(0.5, 0.66, fbm3(d * 2.4 + 40.0)) * smoothstep(0.35, 0.65, vn3(d * 26.0)) * (0.5 + 0.5 * vn3(d * 90.0));
            // (fissure eruptions along them: dashes of fire, a soft red glow round the line)
            float rw = 0.0007;
            float dash = smoothstep(0.5, 0.75, vn3(d * 150.0)) * (0.6 + 0.4 * vn3(d * 400.0));
            float rift = (1.0 - smoothstep(rw, rw + rfw * 1.5, rl)) * min(1.0, rw * 2.0 / rfw) * on * dash;
            float riftGlow = exp(-rl / 0.01) * on;
            float spark = 0.0;
            vec3 wv = worley3h(d * 55.0 + 3.0);
            float arcs = smoothstep(0.86, 0.95, arcL) * step(0.78, wv.z);
            float vol = arcs * (exp(-wv.x * wv.x * 90.0) * 1.8 + exp(-wv.x * wv.x * 40.0) * 0.06);
            vec3 wi = worley3h(d * 6.0 + 31.0);
            float ir = 0.13 + 0.025 * (vn3(d * 90.0) - 0.5);
            float imp = step(0.84, wi.z) * (exp(-pow((wi.x - ir) / 0.01, 2.0)) * 0.45 * (0.5 + vn3(d * 60.0)) + exp(-wi.x * wi.x * 300.0) * 0.4);
            float flick = 0.85 + 0.15 * sin(uTime * 1.7 + c3 * 30.0);
            vec3 fc = vec3(1.0, 0.3, 0.05);
            col += fc * (rift * 1.6 + spark * 0.9 + vol + imp) * night * (1.0 - cloud * 0.8) * flick * 1.2;
            col += vec3(0.6, 0.1, 0.02) * riftGlow * 0.09 * night * (1.0 - cloud * 0.5);
            col += vec3(0.35, 0.06, 0.015) * cloud * night * (riftGlow * 0.5 + arcs * 0.3) * 0.25;
            col += (surf * 0.2 + vec3(0.008, 0.007, 0.009) * cloud) * night * 0.3;
          }
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    const earth = (this.earth = new THREE.Mesh(new THREE.SphereGeometry(EARTH_R, 256, 128), mat));
    this.orbit.add(earth);
    // the air's shell: brightest just off the limb, orange-brown on the day side, red at the terminator, thick
    const inner = 1 / 1.06;
    const air = new THREE.Mesh(new THREE.SphereGeometry(EARTH_R * 1.06, 160, 80), new THREE.ShaderMaterial({
      uniforms: { uSun: { value: ORBIT_SUN }, uEdge: { value: Math.sqrt(1 - inner * inner) } },
      side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec3 vN, vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: /* glsl */ `
        uniform vec3 uSun; uniform float uEdge;
        varying vec3 vN, vW;
        void main() {
          vec3 N = normalize(vN), Vv = normalize(cameraPosition - vW);
          float t = clamp(-dot(N, Vv) / uEdge, 0.0, 1.0);
          float glow = pow(t, 2.4);
          float lit = smoothstep(-0.35, 0.4, dot(N, uSun));
          float fwd = pow(max(dot(-Vv, uSun), 0.0), 6.0);
          vec3 col = mix(vec3(0.9, 0.22, 0.05), vec3(1.0, 0.55, 0.22), lit) * glow * (lit * 0.55 + fwd * 0.8 + 0.02);
          // (and on the night side a faint red glow of its own: the haze over the fires)
          col += vec3(0.3, 0.05, 0.015) * glow * (1.0 - lit) * 0.05;
          gl_FragColor = vec4(col, 1.0);
        }`,
    }));
    this.orbit.add(air);
  }

  // the Moon, near: cratered (MOON's surface on its own sphere), lit by the sun, the Earth's orange light faint on its night side
  buildMoon() {
    const toEarth = ORBIT.center.clone().sub(ORBIT.moon).normalize();
    const mat = new THREE.ShaderMaterial({
      uniforms: { ...this.u, uOSun: { value: ORBIT_SUN }, uToEarth: { value: toEarth } },
      vertexShader: 'varying vec3 vObj, vN, vW; void main() { vObj = position; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: /* glsl */ `
        ${SKY_UNIFORMS}
        uniform vec3 uOSun, uToEarth;
        varying vec3 vObj, vN, vW;
        ${NOISE}${MOON}
        void main() {
          vec3 p = normalize(vObj);
          float px = length(fwidth(p));
          float alb; vec3 n = moonSurf(p, px, alb);
          vec3 Vv = normalize(cameraPosition - vW);
          vec3 col = moonShade(n, uOSun, Vv, alb) * vec3(1.0, 0.96, 0.92) * 0.9;
          col += alb * vec3(0.06, 0.03, 0.015) * max(dot(n, uToEarth), 0.0);
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    const moon = (this.orbitMoon = new THREE.Mesh(new THREE.SphereGeometry(ORBIT.moonRadius, 128, 64), mat));
    moon.position.copy(ORBIT.moon);
    this.orbit.add(moon);
  }

  // The first light on the night side: a point (white, a halo round it) that grows, and a beam out of it into space along the
  // surface's normal, soft, fading out as it goes; `firstLight(k)`.
  buildFirstLight() {
    const g = (this.first = new THREE.Group());
    g.position.copy(ORBIT.light).addScaledVector(LIGHT_N, 0.4);
    const glow = glowTexture('rgba(255,255,255,1)', 'rgba(220,235,255,0.3)');
    this.firstSprites = [[2.2, [1.8, 1.76, 1.68], 1], [8, [0.8, 0.84, 0.9], 0.5], [30, [0.3, 0.33, 0.4], 0.35], [90, [0.12, 0.13, 0.16], 0.3]].map(([sc, c, op]) => {
      // (not depth tested: a flat glow standing on the curve of the ground is cut off by it in a hard line; faded instead
      // when its place turns away from the camera, `firstFacing`)
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: new THREE.Color(...c), blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true, opacity: 0 }));
      sp.renderOrder = 5;
      sp.userData = { sc, op };
      g.add(sp);
      return sp;
    });
    // (two: a narrow bright core and a wide soft sheath round it, both fading out along their length and at their sides)
    const beamMat = (bright, widen, sharp) => new THREE.ShaderMaterial({
      uniforms: { uK: { value: 0 }, uTime: this.u.uTime },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        uniform float uK; varying float vH; varying vec3 vW, vN;
        void main() {
          vH = position.y;
          vec3 p = position;
          p.xz *= mix(1.0, ${widen.toFixed(1)}, pow(vH, 0.7));
          vec4 w = modelMatrix * vec4(p, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * vec3(normal.x, 0.0, normal.z));
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uK, uTime; varying float vH; varying vec3 vW, vN;
        ${NOISE}
        void main() {
          vec3 Vv = normalize(cameraPosition - vW);
          float edge = pow(abs(dot(normalize(vN), Vv)), ${sharp.toFixed(1)});
          float grow = smoothstep(0.2, 1.0, uK);
          float reach = 1.0 - smoothstep(grow * 0.55, grow * 1.02, vH);
          float wisp = 0.75 + 0.25 * vn2(vec2(vH * 9.0 - uTime * 0.6, atan(vN.x, vN.z) * 3.0));
          float a = edge * reach * pow(1.0 - vH, 2.2) * grow * wisp * smoothstep(0.0, 0.035, vH);
          gl_FragColor = vec4(mix(vec3(1.0, 0.98, 0.94), vec3(0.8, 0.88, 1.0), vH) * a * ${bright.toFixed(2)}, 1.0);
        }`,
    });
    const tube = new THREE.CylinderGeometry(1, 1, 1, 40, 24, true).translate(0, 0.5, 0);
    this.firstBeams = [[2.6, 3.5, 3.2, 0.34], [10, 4.5, 1.6, 0.17]].map(([r, widen, sharp, bright]) => {
      const beam = new THREE.Mesh(tube, beamMat(bright, widen, sharp));
      beam.scale.set(r, EARTH_R * 1.1, r);
      beam.quaternion.setFromUnitVectors(V(0, 1, 0), LIGHT_N);
      beam.frustumCulled = false;
      g.add(beam);
      return beam;
    });
    g.visible = false;
    this.orbit.add(g);
  }

  // A few meteors coming down on the night side (it was still being bombarded): streaks with a bright head, now and then.
  buildMeteors() {
    const n = 3, geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 4 * 3), 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aT', new THREE.BufferAttribute(new Float32Array(n * 4 * 2), 2).setUsage(THREE.DynamicDrawUsage));
    const idx = [];
    for (let i = 0; i < n; i++) idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2);
    geo.setIndex(idx);
    const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: 'attribute vec2 aT; varying vec2 vT; void main() { vT = aT; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        varying vec2 vT;
        void main() {
          float along = vT.x, across = abs(vT.y * 2.0 - 1.0);
          float a = pow(along, 3.0) * (1.0 - across * across) * vT.y * (1.0 - vT.y) * 4.0;
          vec3 col = mix(vec3(1.0, 0.45, 0.12), vec3(1.6, 1.3, 0.9), pow(along, 8.0));
          gl_FragColor = vec4(col * a, 1.0);
        }`,
    }));
    mesh.frustumCulled = false;
    this.orbit.add(mesh);
    const ms = Array.from({ length: n }, (_, i) => ({ t: -1 - i * 2.5, life: 1.4 }));
    const P = geo.attributes.position, T = geo.attributes.aT, side = V(), head = V(), tail = V();
    this.meteors = { ms, mesh };
    this.meteorUpdate = (dt, camera) => {
      for (let i = 0; i < n; i++) {
        const m = ms[i];
        m.t += dt;
        if (m.t > m.life) {
          // a new one, somewhere on the night side the camera looks at, coming in slant
          const look = V(0, 0, -1).applyQuaternion(camera.quaternion), toward = camera.position.clone().addScaledVector(look, camera.position.length() * 0.8);
          const at = toward.normalize().add(V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(0.7)).normalize();
          if (at.dot(ORBIT_SUN) > -0.15) at.addScaledVector(ORBIT_SUN, -0.6).normalize();
          m.p0 = at.clone().multiplyScalar(EARTH_R * 1.09);
          m.dir = V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).cross(at).normalize().addScaledVector(at, -0.35).normalize();
          m.t = -rnd() * 6;
          m.life = 0.9 + rnd() * 0.9;
          m.len = 18 + rnd() * 16;
        }
        const k = Math.max(0, m.t) / m.life, on = m.t > 0 ? Math.sin(Math.PI * Math.min(1, k)) : 0;
        if (!m.p0) { for (let v = 0; v < 4; v++) P.setXYZ(i * 4 + v, 0, 0, 0); continue; }
        head.copy(m.p0).addScaledVector(m.dir, 60 * k);
        tail.copy(head).addScaledVector(m.dir, -m.len * (0.3 + 0.7 * on));
        side.subVectors(camera.position, head).cross(m.dir).normalize().multiplyScalar(0.9 * on + 0.001);
        P.setXYZ(i * 4, tail.x - side.x, tail.y - side.y, tail.z - side.z);
        P.setXYZ(i * 4 + 1, tail.x + side.x, tail.y + side.y, tail.z + side.z);
        P.setXYZ(i * 4 + 2, head.x - side.x, head.y - side.y, head.z - side.z);
        P.setXYZ(i * 4 + 3, head.x + side.x, head.y + side.y, head.z + side.z);
        T.setXY(i * 4, 0, 0); T.setXY(i * 4 + 1, 0, 1); T.setXY(i * 4 + 2, 1, 0); T.setXY(i * 4 + 3, 1, 1);
      }
      P.needsUpdate = T.needsUpdate = true;
    };
  }

  // ------------------------------------------------------------------------------------------------------------ the story's
  // Which set is shown: 'orbit' or 'shore'. The scene's background, fog, lights, exposure and the camera's reach go with it.
  view(name) {
    const shore = name === 'shore', s = this.scene;
    this.set = name;
    this.shore.visible = shore;
    this.sky.visible = shore;
    this.orbit.visible = !shore;
    s.background = shore ? null : new THREE.Color(0x000000);
    s.fog = shore ? (this.fog ??= new THREE.FogExp2(0x5a2214, 0.0012)) : null;
    this.hemi.intensity = shore ? LIGHT.hemi : 0;
    this.sun.intensity = shore ? LIGHT.sun : 0;
    this.lavaLight.intensity = shore ? LIGHT.lava : 0;
    this.entryLight.intensity = shore ? LIGHT.entry : 0;
    this.fisLight.intensity = shore ? this.k.fissure * LIGHT.fissure : 0;
    // (the shore lit and reflected by its own sky, fx/SkyEnv.js, drawn once; back from the orbit, that again)
    s.userData.skyEnv = shore;
    s.environmentIntensity = shore ? LIGHT.env : 0.1;
    const skyEnv = s.userData.skyEnvState?.rt?.texture;
    if (shore && skyEnv) s.environment = skyEnv;
    else if (!shore && this.engine?.envMap) s.environment = this.engine.envMap;
    s.userData.exposure = shore ? 1.05 : 1.0;
    s.userData.near = shore ? 0.12 : 1;
    s.userData.far = shore ? 12000 : 14000;
    s.userData.ao = shore ? 0.45 : 0;
    // (if it's the scene being drawn, the camera and the exposure now, as Story.show sets them)
    const e = this.engine;
    if (e?.scene === s) {
      e.renderer.toneMappingExposure = s.userData.exposure;
      e.camera.near = s.userData.near; e.camera.far = s.userData.far; e.camera.updateProjectionMatrix();
    }
    if (shore) this.lastCam?.set(1e9, 0, 0);
  }

  // the first light on the night side, 0 (none) .. 1 (a bright point and its beam out into space)
  firstLight(k) {
    this.k.first = k;
    this.first.visible = k > 0;
    const grow = Math.min(1, k / 0.3);
    for (const sp of this.firstSprites) { sp.material.opacity = sp.userData.op * grow * (this.firstFacing ?? 1); sp.scale.setScalar(sp.userData.sc * (0.3 + 0.7 * grow) * (1 + k * 0.8)); }
    for (const b of this.firstBeams) b.material.uniforms.uK.value = k;
  }

  // the light in the fissure, 0 (a dark crack) .. 1 (its walls lit from below, the column of light, the ground round it lit)
  fissureLight(k) {
    this.k.fissure = k;
    this.u.uFisK.value = k;
    this.column.visible = k > 0;
    if (this.set === 'shore') this.fisLight.intensity = k * LIGHT.fissure;
  }

  // how many of the first life's motes are lit, 0 .. 1
  motes(k) {
    this.k.motes = k;
    this.moteU.uK.value = k * 1.2;
    this.water.uMotesK.value = k;
    this.motePoints.visible = k > 0;
  }

  update(dt, t, camera, renderer) {
    this.u.uTime.value = t;
    this.physics.step(dt);
    if (this.set === 'shore') {
      this.sky.position.copy(camera.position);
      this.moteU.uScale.value = renderer.getDrawingBufferSize(_size).y / (2 * Math.tan((camera.fov * Math.PI) / 360));
      this.airUpdate(dt, t, camera, renderer);
      // (the lava's lights breathing)
      this.lavaLight.intensity = LIGHT.lava * (0.85 + 0.1 * Math.sin(t * 2.3) + 0.05 * Math.sin(t * 7.1));
      this.entryLight.intensity = LIGHT.entry * (0.85 + 0.12 * Math.sin(t * 1.7 + 1) + 0.04 * Math.sin(t * 9.3));
      this.fisLight.intensity = this.k.fissure * LIGHT.fissure * (0.94 + 0.06 * Math.sin(t * 2.1));
    } else {
      this.stars.position.copy(camera.position);
      this.meteorUpdate(dt, camera);
      // (the first light's glow fades as its place turns away over the limb)
      const f = THREE.MathUtils.smoothstep(_v.subVectors(camera.position, this.first.position).normalize().dot(LIGHT_N), -0.04, 0.08);
      if (f !== this.firstFacing) { this.firstFacing = f; if (this.k.first > 0) this.firstLight(this.k.first); }
    }
    for (const u of this.updaters) u(dt, t, camera, renderer);
  }

  dispose() {
    this.physics.dispose();
    this.scene.traverse((o) => { if (o.isMesh || o.isPoints || o.isSprite) o.geometry?.dispose?.(); });
  }
}
const _size = new THREE.Vector2(), _v = new THREE.Vector3();
