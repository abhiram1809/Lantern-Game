import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { Physics } from '../engine/Physics.js';
import { LifeField, FIELD_GLSL } from '../fx/Field.js';

// Part Ten's last fight: Nekron and the Life Entity grown to the size of galaxies, Hal among them. The trick is the
// universe made small, not the fighters made big: Hal stays 1.85 m and flies as he always does, Nekron is about 8 m,
// and the Milky Way is a disc 36 m across at the origin (its plane xz, y up), Andromeda a hundred metres off, the
// rest of the universe a few hundred metres out. Ours.
//
// Each galaxy near (the Milky Way, Andromeda and its two companions, Triangulum, the Magellanic Clouds) is its glow, a
// draw of its own, and its share of the stars, one draw for all of them. The glow is the galaxy's unresolved light,
// what a photograph of one is mostly made of: a map of the disc baked once
// on the GPU (old light, young light, dust, star-forming knots: `spiralMap`) and a shader that marches each pixel's
// ray through the disc's thickness, its light and dust integrated exactly in height (erf) and stepped across the
// disc, with the bulge and bar as gaussians integrated along the ray in closed form. So it reads from any angle:
// face on, the arms and their dust lanes; edge on, a thin bright band split by its dust; from inside, around you.
// The stars are one draw for every galaxy (`Points`, positions in each galaxy's own frame, its matrix a uniform),
// placed by the same baked map read back, each dimmed by the dust between it and the camera.
//
// Death and life (fx/Field.js): every star, the glow and the far galaxies read the field where they are. Under
// death a star reddens and dims, flares once as death crosses it, and is gone; under life the stars brighten and go
// blue-white, and dormant ones (stars that are there but dark) catch. A galaxy can also be put out or lit whole
// (`dim`, `bloom`), and `wave` sends a ring of light out across everything that relights what death put out.
//
// The far universe: forty galaxies as sprites, their pictures marched through the same model at their own
// inclinations into an atlas (spirals, edge-on discs with their dust lanes, ellipticals, a ring galaxy, two pairs
// in collision, a compact group), the cosmic web's faint threads behind them, and a dust of very far galaxies.
// No ground anywhere: the ring keeps Hal flying.
//
// For the story: `new Cosmos({ engine }).build()`, shown like any scene (its `userData` has the exposure, near and far);
// `update(dt, t, camera, renderer)` each frame. `field` is the LifeField over the local galaxies (x and z from -160 to
// 160): add death and life to it (`field.add({ at, r, death, life })`, a source's `at` and `r` may be functions); what
// it kills stays dead until life or the wave brings it back. `dim(name, k)`, `bloom(name, k)` for a galaxy whole,
// `wave(at, r)` for the finale, `sol()` for where the Sun is now, `center(name)`, `spin` (0 stops the Milky Way's turn).
// `FIGHT` has where Hal and Nekron can start, `airBounds()` the ring's bounds (no ground).
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const D = Math.PI / 180;
export const MILKY_WAY_R = 18;
const CANON = 18; // every galaxy's map is drawn as if it were the Milky Way's size, and scaled to its own
const SPIN = 0.0025; // the Milky Way's turn, radians a second (about forty minutes a turn)

// The Milky Way's arms: two major (Scutum-Centaurus and Perseus) off the bar's ends and two minor between them
// (Sagittarius and Norma), log spirals at a pitch of 16 degrees; the bar 5 m long a side.
const MW_PITCH = Math.tan(16 * D), MW_R0 = 5, MW_BAR = -38 * D;
// The Sun: 0.53 of the way out, between Perseus (outside it) and Sagittarius (inside), in the Orion spur.
const SOL_R = 0.53 * MILKY_WAY_R;
const SOL_TH = MW_BAR + Math.log(SOL_R / MW_R0) / MW_PITCH + Math.PI / 4;
export const SOL = V(SOL_R * Math.cos(SOL_TH), 0.02, SOL_R * Math.sin(SOL_TH));
export const ANDROMEDA = V(75, 14, -60);
export const TRIANGULUM = V(36, 33, -112);
export const LMC = V(-13, -8, 21);
export const SMC = V(-4, -11.5, 28);
// Where the fight can start: Nekron standing in the disc across the core from Hal, its plane at his thighs (his feet
// 3.2 m under it), Hal 3.2 m over the disc, the bright core between them. (The Sun's place is `sol()`, (-6.9, 0, 6.6)
// at the start: Hal can be put over it instead, V(-7.1, 3, 6.9), with Nekron at V(7, -3.2, -6.8) across the core.)
export const FIGHT = { nekron: V(-5.5, -3.2, -8.5), hal: V(5.0, 3.2, 9.5) };

let seed = 1;
const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const gauss = () => { let u = 0; while (u === 0) u = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(6.2831853 * rnd()); };
const mix = (a, b, k) => a + (b - a) * k;

// ------------------------------------------------------------------------------------------------- shaders
const NOISE_GLSL = /* glsl */ `
  #ifndef PI
  #define PI 3.14159265
  #endif
  #define TAU 6.28318531
  float gHash(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
  float gNoise(vec3 x) {
    vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(gHash(i), gHash(i + vec3(1.0, 0.0, 0.0)), f.x), mix(gHash(i + vec3(0.0, 1.0, 0.0)), gHash(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
               mix(mix(gHash(i + vec3(0.0, 0.0, 1.0)), gHash(i + vec3(1.0, 0.0, 1.0)), f.x), mix(gHash(i + vec3(0.0, 1.0, 1.0)), gHash(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z);
  }
  float gFbm(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * gNoise(p); p = p * 2.07 + vec3(13.1, 7.7, 3.3); a *= 0.5; } return s / 0.97; }
  float gRidge(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * (1.0 - abs(gNoise(p) * 2.0 - 1.0)); p = p * 2.13 + 5.3; a *= 0.5; } return s / 0.94; }
`;

// erf, to a part in ten thousand (Winitzki's): the gaussians' integrals along a ray
const ERF_GLSL = /* glsl */ `
  #ifndef PI
  #define PI 3.14159265
  #endif
  float erfA(float x) { float x2 = x * x, ax = 0.147 * x2; return sign(x) * sqrt(max(0.0, 1.0 - exp(-x2 * (1.2732395 + ax) / (1.0 + ax)))); }
`;

// A disc's map, seen from above, in the canonical galaxy's metres: r old light (its structure: the exponential
// fall from the middle is the glow shader's), g young light, b dust, a star-forming knots. Arms as log spirals with
// their dust lanes on the inner (concave) edge and their knots just downstream of it, spurs and feathers off the
// arms' outer sides at a steeper pitch, a bar's leading-edge dust lanes, a ring, flocculent patches and filaments
// between the arms, and for the irregulars, clumps instead of arms.
const MAP_GLSL = /* glsl */ `
  uniform float uR0, uTanP, uTh0, uArmW, uYoung, uDust, uHii, uFloc, uIrr, uWarp, uSeed, uSpurTan, uArmEnd;
  uniform vec4 uArms, uArmOld, uArmStart, uBar, uKnot;
  uniform vec3 uRing;
  uniform vec2 uOff;
  uniform vec4 uSpur[10];
  uniform float uSpurS[10];
  uniform int uSpurN;
  const float CR = 18.0;
  vec4 spiralMap(vec2 p0) {
    vec3 sd = vec3(uSeed * 3.1, uSeed * 1.7, uSeed * 2.3);
    // the arms wander: a warp of the disc's plane before they're drawn
    vec2 wv = vec2(gFbm(vec3(p0 * 0.11, 0.0) + sd), gFbm(vec3(p0 * 0.11, 3.7) + sd)) - 0.5;
    vec2 p = p0 + wv * uWarp;
    float r = length(p), th = atan(p.y, p.x), rn = r / CR;
    float lr = log(max(r, 0.05) / uR0);
    float sinp = uTanP / sqrt(1.0 + uTanP * uTanP);
    float young = 0.0, dust = 0.0, hii = 0.0, arm = 0.0;
    for (int k = 0; k < 4; k++) {
      float amp = uArms[k];
      if (amp <= 0.0) continue;
      float fk = float(k);
      // no arm is a true spiral: its pitch wanders along it (kinks), its width too
      float kink = (gFbm(vec3(lr * 1.15, fk * 5.1, uSeed + 9.0)) - 0.5) * 1.1;
      float ph = th - uTh0 - fk * 1.5707963 - lr / uTanP - kink;
      ph = mod(ph + PI, TAU) - PI;
      float d = ph * r * sinp; // (across the arm, positive inward)
      float sig = uArmW * (0.55 + 1.1 * rn) * (0.7 + 0.6 * gNoise(vec3(lr * 3.0, fk * 2.3, uSeed + 2.0)));
      // sharp on its inner edge, where the gas is shocked into stars; the young stars drift out across the outer
      float sw = d > 0.0 ? sig * 0.7 : sig * 1.35;
      float rs = uR0 * uArmStart[k];
      float runs = smoothstep(rs * 0.8, rs * 1.25, r) * (1.0 - smoothstep(CR * 0.72 * uArmEnd, CR * 1.06 * uArmEnd, r));
      // an arm's brightness wanders along it: segments, a gap now and then
      float seg = smoothstep(0.12, 0.75, gFbm(vec3(lr * 2.2 + fk * 7.3, fk * 3.1, uSeed)));
      float core = exp(-0.5 * d * d / (sw * sw)), wing = exp(-0.5 * d * d / (sw * sw * 6.0));
      young += (core + 0.3 * wing) * runs * amp * (0.25 + seg);
      arm += wing * runs * uArmOld[k];
      float dl = (d - 0.8 * sig) / (0.34 * sig + 0.04);
      dust += (exp(-0.5 * dl * dl) + 0.35 * wing * smoothstep(0.55, 0.9, gRidge(vec3(p * 1.5, fk + 30.0)))) * runs * amp * (0.35 + seg * 0.8);
      float hl = (d - 0.3 * sig) / (0.95 * sig);
      hii += exp(-0.5 * hl * hl) * runs * amp * seg;
    }
    // the young light falls off outward with the disc (a galaxy's outer arms are faint and broken, not a bright rim)
    float fall = exp(-1.5 * rn) * 1.9;
    young *= fall; hii *= fall; dust *= exp(-1.1 * rn) * 1.5;
    // spurs and feathers (the Orion spur among them), drawn on the plane as it is so the Sun stays in its own
    float r0l = length(p0), th0l = atan(p0.y, p0.x);
    float sins = uSpurTan / sqrt(1.0 + uSpurTan * uSpurTan);
    for (int k = 0; k < 10; k++) {
      if (k >= uSpurN) break;
      vec4 s = uSpur[k];
      float ph = th0l - s.x - log(max(r0l, 0.05) / s.y) / uSpurTan;
      ph = mod(ph + PI, TAU) - PI;
      float d = ph * r0l * sins;
      float al = r0l - s.y;
      float win = smoothstep(-s.z - 0.4, -s.z + 0.8, al) * (1.0 - smoothstep(s.w * 0.3, s.w + 0.4, al));
      float sig = uArmW * 0.55 * (0.5 + rn);
      float a = exp(-0.5 * d * d / (sig * sig)) * win * uSpurS[k];
      young += a * (0.55 + 0.6 * gNoise(vec3(p0 * 1.1, 21.0 + float(k))));
      hii += a * 0.8;
      float dl = (d - 0.8 * sig) / (0.35 * sig + 0.03);
      dust += exp(-0.5 * dl * dl) * win * uSpurS[k] * 0.55;
    }
    // a ring (Andromeda's, at ten kiloparsecs)
    float rg = (r - uRing.y) / uRing.z;
    float ring = exp(-0.5 * rg * rg) * uRing.x * (0.4 + 0.95 * gFbm(vec3(p * 0.5, 11.0 + uSeed)));
    young += ring; arm += ring * 0.6;
    dust += ring * (0.45 + 0.8 * gRidge(vec3(p * 1.3, 13.0))) * 0.9;
    hii += ring * 0.7;
    // clumps along the arms, and the knots in them
    float clump = gNoise(vec3(p * 1.1, 1.0 + uSeed)) * 0.55 + gNoise(vec3(p * 2.7, 2.0 + uSeed)) * 0.3 + gNoise(vec3(p * 6.1, 3.0 + uSeed)) * 0.15;
    // (and grainy: the young light is in clusters)
    young *= (0.3 + 1.1 * clump) * (0.45 + 1.1 * pow(gNoise(vec3(p * 6.5, 12.0 + uSeed)), 1.6));
    // the knots: small and bright, a few in complexes, strung along the arms' inner edges; dark between (glowing gas
    // is a small share of a galaxy's light, all of it in these)
    float knots = smoothstep(0.74, 0.93, gNoise(vec3(p * 5.2, 9.0 + uSeed))) * 6.0 * (0.4 + gNoise(vec3(p * 0.9, 14.0 + uSeed)))
                + smoothstep(0.76, 0.95, gNoise(vec3(p * 2.2, 4.0 + uSeed))) * 5.0 * pow(gNoise(vec3(p * 9.0, 15.0 + uSeed)), 2.0);
    hii *= knots * uHii;
    dust *= 0.35 + 1.0 * gRidge(vec3(p * 1.6, 5.0 + uSeed));
    // between the arms: patches of young light and feathery dust (more of both in a flocculent galaxy)
    float inner = smoothstep(uR0 * 0.6, uR0 * 1.2, r) * (1.0 - smoothstep(CR * 0.45, CR * 1.0, r));
    float fl = gFbm(vec3(p * 0.42, 2.0 + uSeed));
    young += uFloc * smoothstep(0.48, 0.8, fl) * inner * (0.35 + clump);
    float fil = gRidge(vec3(p * 0.75, 7.0 + uSeed));
    dust += (uFloc * 0.6 + 0.12) * smoothstep(0.58, 0.93, fil) * inner;
    // the bar's dust lanes, along its leading edges
    float ca = cos(uBar.y), sa = sin(uBar.y), L = max(uBar.x, 0.01);
    vec2 q = vec2(ca * p.x + sa * p.y, -sa * p.x + ca * p.y);
    float lo = -sign(q.x) * (0.2 * L + 0.16 * q.x * q.x / L);
    float bl = (q.y - lo) / (0.05 * L + 0.04);
    float lanes = exp(-0.5 * bl * bl) * (1.0 - smoothstep(L * 0.35, L * 1.1, abs(q.x))) * smoothstep(0.08 * L, 0.3 * L, abs(q.x));
    dust += uBar.z * lanes * (0.55 + 0.7 * gRidge(vec3(p * 2.2, 3.0)));
    float old = (0.62 + 0.38 * min(arm, 1.4) / 1.4) * (0.82 + 0.36 * gFbm(vec3(p * 0.35, 8.0 + uSeed))) * (1.0 - 0.3 * min(dust, 1.0));
    float er = r + (gFbm(vec3(p * 0.2, 6.0 + uSeed)) - 0.5) * 3.0;
    float erY = r + (gFbm(vec3(p * 0.33, 16.0 + uSeed)) - 0.5) * 5.0;
    float edge = 1.0 - smoothstep(CR * 0.72, CR * 1.06, er), edgeY = 1.0 - smoothstep(CR * 0.6, CR * 1.02, erY);
    if (uIrr > 0.5) {
      // an irregular: young light in clumps over a ragged outline, a bar off its middle, one big knot
      float n1 = gFbm(vec3(p * 0.14, uSeed)), n2 = gFbm(vec3(p * 0.45, uSeed + 2.0)), n3 = gNoise(vec3(p * 1.3, uSeed + 7.0));
      float re = length((p - uOff) * vec2(1.0, 1.45)) + (gFbm(vec3(p * 0.08, uSeed + 4.0)) - 0.5) * 16.0;
      edge = 1.0 - smoothstep(CR * 0.25, CR * 0.95, re);
      float barI = exp(-0.5 * (q.x * q.x / (L * L * 0.22) + q.y * q.y / (L * L * 0.03)));
      young = (pow(smoothstep(0.45, 0.85, n1), 1.4) * (0.4 + n2) * 1.7 * (0.5 + n3) + barI * 0.3 + young * 0.6) * edge;
      old = (0.3 + 0.7 * smoothstep(0.25, 0.75, n1)) * edge * 0.8 + barI * 1.7;
      hii = young * knots * uHii * 0.5;
      float kd = length(p - uKnot.xy) / uKnot.z;
      float kn = exp(-kd * kd) * uKnot.w;
      hii += kn * (0.6 + 0.7 * gNoise(vec3(p * 2.0, 3.0)));
      young += kn * 0.6;
      dust = smoothstep(0.55, 0.9, gRidge(vec3(p * 0.6, uSeed + 6.0))) * edge * 0.7 + dust * 0.3 * edge;
      edgeY = 1.0;
    }
    return max(vec4(old * edge, young * uYoung * edgeY, dust * uDust * edgeY, hii * edgeY), 0.0);
  }
`;

// The march through a galaxy (its glow, and the far galaxies' pictures). `ro`, `rd` in the galaxy's own metres;
// `foot0 + t * pix` the width of a pixel at t (for the map's filtering). The disc is a slab |y| < uDiscY within uDiscR,
// stepped across with its four layers (the old thin disc, the young, the dust, the thick disc: gaussians in height of
// their own sigmas) integrated exactly in height per step; the gaussians of the bulge and bar (an elliptical's whole
// light) in closed form along the ray, split at each step so the dust in front of them takes its share. Needs
// `fxDisc(p, fo, fy)` defined before it: what death and life make of the light at p (the old, the young).
const MARCH_UNIFORMS = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uExt, uCanon, uTexel, uHOld, uDiscY, uDiscR;
  uniform vec3 uColOld, uColYoung, uColHii;
  uniform vec4 uSig, uGain; // (sigmas: the old thin disc, the young, the dust, the thick disc)
  uniform int uGN;
  uniform vec4 uGS[3], uGC[3];
`;
const MARCH_GLSL = /* glsl */ `
  vec4 mapAt(vec2 c, float lod) { return textureLod(uMap, c / (2.0 * uExt) + 0.5, max(lod, 0.0)); }
  vec3 marchGalaxy(vec3 ro, vec3 rd, float foot0, float pix) {
    vec3 col = vec3(0.0), T = vec3(1.0);
    const vec3 REDDEN = vec3(0.84, 1.0, 1.2);
    // the gaussians along this ray: each exp(-(a (t - ts)^2 + b) / 2), integrated with erf
    float gk[3], gs[3], gt[3], ge[3];
    for (int g = 0; g < 3; g++) {
      gk[g] = 0.0; gs[g] = 1.0; gt[g] = 0.0; ge[g] = 0.0;
      if (g >= uGN) continue;
      vec4 S = uGS[g];
      float c = cos(S.w), s = sin(S.w);
      vec3 o = vec3(c * ro.x + s * ro.z, ro.y, -s * ro.x + c * ro.z) / S.xyz;
      vec3 d = vec3(c * rd.x + s * rd.z, rd.y, -s * rd.x + c * rd.z) / S.xyz;
      float a = dot(d, d), od = dot(o, d);
      gt[g] = -od / a;
      gk[g] = uGC[g].w * exp(-0.5 * max(dot(o, o) - od * od / a, 0.0)) * sqrt(PI / (2.0 * a));
      gs[g] = sqrt(0.5 * a);
      ge[g] = erfA(gs[g] * (0.0 - gt[g]));
    }
    // where the ray comes closest to the galaxy's middle: what death and life make of the light off the disc (the
    // bulge's; a point that moves smoothly across the picture, so its death is a pattern on the bulge, not rays)
    float a2 = dot(rd.xz, rd.xz);
    vec3 fb, fo, fy;
    fxDisc(ro + rd * max(-dot(ro, rd), 0.0), fb, fy);
    float t0 = 0.0, t1 = -1.0;
  #if DISC
    // the slab, and the cylinder it's cut to
    t1 = 1e5;
    if (abs(rd.y) > 1e-6) { float ta = (-uDiscY - ro.y) / rd.y, tb = (uDiscY - ro.y) / rd.y; t0 = max(t0, min(ta, tb)); t1 = min(t1, max(ta, tb)); }
    else if (abs(ro.y) > uDiscY) t1 = -1.0;
    float b2 = dot(ro.xz, rd.xz), c2 = dot(ro.xz, ro.xz) - uDiscR * uDiscR, h = b2 * b2 - a2 * c2;
    if (a2 < 1e-9) { if (c2 > 0.0) t1 = -1.0; }
    else if (h < 0.0) t1 = -1.0;
    else { float sq = sqrt(h); t0 = max(t0, (-b2 - sq) / a2); t1 = min(t1, (-b2 + sq) / a2); }
  #endif
    bool disc = t1 > t0;
    // in front of the disc: the gaussians' light, nothing in its way
    float tEnd = disc ? t0 : 1e6;
    for (int g = 0; g < 3; g++) { if (g >= uGN) break; float e1 = erfA(gs[g] * (tEnd - gt[g])); col += uGC[g].rgb * gk[g] * (e1 - ge[g]) * fb; ge[g] = e1; }
  #if DISC
    if (disc) {
      // the steps: dense through the thin layers (old, young, dust: |y| under 3.3 of the old's sigma), a few through
      // the thick disc on either side of them, so the light that's there gets the detail
      float Yt = 3.3 * max(uSig.x, max(uSig.y, uSig.z));
      float a0 = t1, a1 = t1;
      if (abs(rd.y) > 1e-6) { float ta = (-Yt - ro.y) / rd.y, tb = (Yt - ro.y) / rd.y; a0 = max(t0, min(ta, tb)); a1 = min(t1, max(ta, tb)); }
      else if (abs(ro.y) < Yt) { a0 = t0; a1 = t1; }
      if (a1 <= a0) { a0 = t1; a1 = t1; }
      float axz = sqrt(a2), foot = foot0 + a0 * pix;
      float nA = a1 > a0 ? clamp(ceil((a1 - a0) * axz / max(0.15 / uCanon, foot * 1.5)), 1.0, 36.0) : 0.0;
      float nB = a0 > t0 ? clamp(ceil((a0 - t0) * axz / max(0.9 / uCanon, foot * 3.0)), 1.0, 5.0) : 0.0;
      float nC = t1 > a1 ? clamp(ceil((t1 - a1) * axz / max(0.9 / uCanon, foot * 3.0)), 1.0, 5.0) : 0.0;
      float nAll = nB + nA + nC;
      vec4 kS = 0.70710678 / uSig;
      float ay = abs(rd.y), tp = t0, y0 = ro.y + rd.y * t0;
      vec4 eY0 = vec4(erfA(y0 * kS.x), erfA(y0 * kS.y), erfA(y0 * kS.z), erfA(y0 * kS.w));
      // (a thin disc is many times brighter edge on than face on; held to a few times, or every low view whites out)
      float slantK = 1.0 / (1.0 + 0.045 * (min(1.0 / max(ay, 1e-3), 80.0) - 1.0));
      // where in each step the map is read, a pixel's own (interleaved gradient noise): read at the middle, the steps'
      // places jump where their count does, and a grazing view shows contour bands
      float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      for (int i = 0; i < 46; i++) {
        float fi = float(i);
        if (fi >= nAll) break;
        float tb = fi < nB ? mix(t0, a0, (fi + 1.0) / nB) : fi < nB + nA ? mix(a0, a1, (fi + 1.0 - nB) / nA) : mix(a1, t1, (fi + 1.0 - nB - nA) / nC);
        float dt = tb - tp, tm = tp + jit * dt, yc = ro.y + rd.y * (tp + 0.5 * dt);
        tp = tb;
        vec3 pm = ro + rd * tm;
        float yb = ro.y + rd.y * tb;
        vec4 eY1 = vec4(erfA(yb * kS.x), erfA(yb * kS.y), erfA(yb * kS.z), erfA(yb * kS.w));
        // each layer's share of this step: its normalised vertical profile integrated over the step's run in height
        vec4 w = ay > 2e-3 ? abs(eY1 - eY0) / (2.0 * ay) : exp(-yc * yc * kS * kS) * kS * 0.5641896 * dt;
        eY0 = eY1;
        vec2 c = pm.xz * uCanon;
        float lod = log2(max(dt * axz * 0.5, foot0 + tm * pix) * uCanon / uTexel);
        vec4 m = mapAt(c, lod);
        fxDisc(pm, fo, fy);
        float rc = length(c);
        // (the old disc thins inside the bar's reach: a barred galaxy's middle is its bulge and bar. And the young light
        // and the knots fade in the last few metres to the camera, where the map's texels are magnified into blots:
        // there the stars are the detail)
        float nearK = smoothstep(0.4, 3.0, tm * uCanon);
        vec3 e = ((exp(-rc / uHOld) * (0.35 + 0.65 * smoothstep(0.0, 5.5, rc)) * w.x + 0.2 * exp(-rc / (uHOld * 1.1)) * w.w) * m.r * uGain.x * uColOld * fo + (m.g * uGain.y * uColYoung + m.a * uGain.z * uColHii) * w.y * fy * nearK) * slantK;
        for (int g = 0; g < 3; g++) { if (g >= uGN) break; float e1 = erfA(gs[g] * (tb - gt[g])); e += uGC[g].rgb * gk[g] * (e1 - ge[g]) * fb; ge[g] = e1; }
        col += T * e;
        T *= exp(-m.b * uGain.w * w.z * REDDEN);
        if (T.g < 0.004) break;
      }
      // behind the disc: what's left of the gaussians' light, through its dust
      for (int g = 0; g < 3; g++) { if (g >= uGN) break; col += T * uGC[g].rgb * gk[g] * (1.0 - ge[g]) * fb; }
    }
  #endif
    return col;
  }
`;

// What death and life do to a galaxy's glow at a place in the world: `f` the field there (death, life), `sd` the
// galaxy's own death there (`stateDeath` of its `dim`), `uState.y` its bloom, the wave's ring (`uWave`: its centre
// and radius; `uWaveP`: width, strength, the afterglow's length, on). Death reddens the light as it comes and puts it
// out; life lifts it, the young light most, a little bluer; behind the wave death counts for nothing. (`uLive` 0:
// nothing has touched any of it, and the sums are skipped.)
const LIFE_GLSL = /* glsl */ `
  uniform vec4 uState, uWave, uWaveP;
  uniform float uTime, uLive;
  float waveRing(vec3 wp, out float behind, out float glow) {
    float dw = length(wp - uWave.xyz);
    behind = smoothstep(uWave.w + uWaveP.x, uWave.w - uWaveP.x, dw) * uWaveP.w;
    glow = behind * exp(-max(uWave.w - dw, 0.0) / uWaveP.z) * uWaveP.y * 0.3;
    float x = (dw - uWave.w) / uWaveP.x;
    return exp(-x * x) * uWaveP.y * uWaveP.w;
  }
  // a galaxy put out whole goes raggedly, not all at once: its own death (k) a front across its plane by a noise of
  // where (c, in the canonical galaxy's metres), so as k climbs it's taken a region at a time, a red edge on each
  float stateDeath(vec2 c, float k) {
    if (k <= 0.0) return 0.0;
    float n = fFbm(c * 0.11 + 3.7) * 0.8 + fNoise(c * 0.6) * 0.2;
    float front = k * 1.3 - 0.12;
    return smoothstep(n - 0.1, n + 0.1, front);
  }
  void lifeDeath(vec3 wp, vec2 f, float sd, out vec3 fo, out vec3 fy) {
    fo = fy = vec3(1.0);
    if (uLive < 0.5) return;
    float behind, glow, ring = waveRing(wp, behind, glow);
    float d = max(f.x, sd) * (1.0 - behind), l = max(f.y, uState.y);
    float gone = smoothstep(0.1, 0.75, d);
    // (what's left where death has been: a cold ash of light, a few hundredths of what was there; the red of dying
    // light only where death is coming, not where life is driving it back)
    vec3 dying = mix(mix(vec3(1.0), vec3(1.28, 0.56, 0.38), smoothstep(0.0, 0.3, d) * (1.0 - smoothstep(0.0, 0.12, l))), vec3(0.045, 0.06, 0.088), gone);
    // (the old light, bulge and all, lifted less than the young: a bright core lifted much blooms to white)
    fo = dying * (1.0 + 0.45 * l) * (1.0 + ring * 0.8 + glow * 0.6) * mix(vec3(1.0), vec3(0.94, 0.98, 1.08), l);
    fy = dying * (1.0 + 1.8 * l) * (1.0 + ring * 1.6 + glow) * mix(vec3(1.0), vec3(0.92, 0.98, 1.08), l);
  }
`;

const QUAD_VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

// the map's bake (once a galaxy): written straight, or scaled to fit eight bits for the stars' placing (`uEncode`)
const BAKE_FRAG = /* glsl */ `
  uniform float uExt; uniform vec4 uEncode;
  varying vec2 vUv;
  ${NOISE_GLSL}
  ${MAP_GLSL}
  void main() { gl_FragColor = spiralMap((vUv * 2.0 - 1.0) * uExt) * uEncode; }
`;

// a far galaxy's picture: the march, orthographic, through its disc at its inclination (`uXf` this layer's place in
// its cell: offset, scale, turn, so a cell can hold a pair or a group), faded to nothing at the cell's edge
const IMAGE_FRAG = /* glsl */ `
  uniform float uIncl, uImgR, uCell; uniform vec4 uXf;
  varying vec2 vUv;
  ${ERF_GLSL}
  ${MARCH_UNIFORMS}
  void fxDisc(vec3 p, out vec3 fo, out vec3 fy) { fo = vec3(1.0); fy = vec3(1.0); }
  ${MARCH_GLSL}
  void main() {
    vec2 uv = vUv * 2.0 - 1.0;
    vec2 q = (uv - uXf.xy) / uXf.z;
    float c = cos(uXf.w), s = sin(uXf.w);
    q = vec2(c * q.x + s * q.y, -s * q.x + c * q.y);
    float ci = cos(uIncl), si = sin(uIncl);
    vec3 up = vec3(0.0, si, ci), w = vec3(0.0, -ci, si);
    vec3 ro = (vec3(q.x, 0.0, 0.0) + q.y * up) * uImgR - w * 80.0;
    vec3 col = marchGalaxy(ro, w, 2.0 * uImgR / (uCell * uXf.z), 0.0);
    float edge = 1.0 - smoothstep(0.84, 0.97, max(abs(uv.x), abs(uv.y)));
    gl_FragColor = vec4(col * edge, 1.0);
  }
`;

// tidal tails, for the colliding pairs' pictures: a quadratic curve from a to b bent toward c, a stream of light
// fading along it, clumped, with young knots in it
const TAIL_FRAG = /* glsl */ `
  uniform vec4 uTa, uTb; uniform vec3 uTCol; uniform float uTSeed;
  varying vec2 vUv;
  ${NOISE_GLSL}
  void main() {
    vec2 uv = vUv * 2.0 - 1.0, a = uTa.xy, b = uTa.zw, c = uTb.xy;
    float best = 1e9, bs = 0.0;
    for (int i = 0; i <= 48; i++) {
      float s = float(i) / 48.0;
      vec2 p = mix(mix(a, c, s), mix(c, b, s), s);
      float d = length(uv - p);
      if (d < best) { best = d; bs = s; }
    }
    float w = uTb.z * (0.6 + 0.9 * bs);
    float k = exp(-0.5 * best * best / (w * w)) * pow(1.0 - bs, 1.3) * smoothstep(0.0, 0.08, bs);
    float n = gFbm(vec3(uv * 9.0, uTSeed));
    vec3 col = uTCol * k * (0.4 + 0.9 * n) * uTb.w;
    float kn = smoothstep(0.75, 0.95, gNoise(vec3(uv * 30.0, uTSeed + 3.0))) * k;
    col += vec3(0.5, 0.62, 1.0) * kn * uTb.w * 0.8 + vec3(1.0, 0.35, 0.55) * kn * kn * uTb.w * 0.3;
    float edge = 1.0 - smoothstep(0.84, 0.97, max(abs(uv.x), abs(uv.y)));
    gl_FragColor = vec4(col * edge, 1.0);
  }
`;

// a galaxy's glow, as the scene draws it: its hull's surface tells the march where to start looking
const HAZE_VERT = /* glsl */ `
  varying vec3 vPos;
  void main() { vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;
const HAZE_FRAG = /* glsl */ `
  uniform vec3 uCam; uniform mat4 uModel; uniform float uPix, uInside;
  varying vec3 vPos;
  ${FIELD_GLSL}
  ${ERF_GLSL}
  ${LIFE_GLSL}
  ${MARCH_UNIFORMS}
  void fxDisc(vec3 p, out vec3 fo, out vec3 fy) {
    fo = fy = vec3(1.0);
    if (uLive < 0.5) return;
    vec3 wp = (uModel * vec4(p, 1.0)).xyz;
    lifeDeath(wp, fieldAt(wp.xz), stateDeath(p.xz * uCanon, uState.x), fo, fy);
  }
  ${MARCH_GLSL}
  void main() {
    // (the near side of the hull from outside it, the far side from inside: either way the march starts where it should)
    if ((uInside > 0.5) == gl_FrontFacing) discard;
    vec3 col = marchGalaxy(uCam, normalize(vPos - uCam), 0.0, uPix);
    gl_FragColor = vec4(min(col, vec3(8.0)), 1.0);
  }
`;

// Every galaxy's stars, one draw. Each a soft sprite of its own size in metres (so its light falls off as it should
// with distance), never under a pixel and a half across (a smaller one is drawn at that size and dimmed for the
// difference: no shimmer); dimmed by the dust between it and the camera (the dust layer's share on
// the camera's side of it, longer the more slanting the line), and given what death and life do to it.
const STAR_VERT = /* glsl */ `
  attribute vec3 aCol;
  attribute vec4 aInfo; // brightness, size (m), dust column, galaxy
  attribute vec4 aLife; // kind (0 a star, 1 dormant, 2 a knot of glowing gas, 3 gas), the death it goes at, a phase
  uniform mat4 uGal[8];
  uniform vec4 uGalCam[8];   // the camera in each galaxy's frame, its dust layer's sigma
  uniform vec4 uGalState[8]; // dim, bloom, dust gain, canonical metres a metre
  uniform float uGalKeep[8]; // the share of its stars a galaxy draws, by how big it is on the screen
  uniform vec4 uWave, uWaveP;
  uniform float uProj, uTime;
  varying vec3 vCol;
  varying float vI;
  ${FIELD_GLSL}
  ${ERF_GLSL}
  void main() {
    int g = int(aInfo.w + 0.5);
    // (seen from far off a galaxy is a few hundred pixels, and all its stars blended into them cost more than the rest
    // of the frame: it draws a share of them, a little brighter, and its glow carries the light)
    float keep = uGalKeep[g];
    if (fract(aLife.z * 13.7) > keep) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); gl_PointSize = 0.0; vCol = vec3(0.0); vI = 0.0; return; }
    vec4 wp = uGal[g] * vec4(position, 1.0);
    vec4 mv = viewMatrix * wp;
    gl_Position = projectionMatrix * mv;
    float dist = max(-mv.z, 0.01);
    vec4 cam = uGalCam[g], st = uGalState[g];
    float sd = cam.w * 1.4142136;
    float fr = 0.5 * abs(erfA(cam.y / sd) - erfA(position.y / sd));
    vec3 dir = cam.xyz - position;
    float slant = length(dir) / max(abs(dir.y), length(dir) * 0.12);
    vec3 col = aCol * exp(-aInfo.z * st.z * fr * slant * vec3(0.84, 1.0, 1.2));
    // the wave: a ring of light, and behind it death undone
    float dw = length(wp.xyz - uWave.xyz);
    float behind = smoothstep(uWave.w + uWaveP.x, uWave.w - uWaveP.x, dw) * uWaveP.w;
    float wx = (dw - uWave.w) / uWaveP.x;
    float ring = exp(-wx * wx) * uWaveP.y * uWaveP.w;
    float glow = behind * exp(-max(uWave.w - dw, 0.0) / uWaveP.z) * uWaveP.y * 0.5;
    vec2 f = fieldAt(wp.xz);
    // (a galaxy's own death goes across it raggedly, as its glow's does: Cosmos's stateDeath)
    float own = 0.0;
    if (st.x > 0.0) {
      vec2 c = position.xz * st.w;
      float n = fFbm(c * 0.11 + 3.7) * 0.8 + fNoise(c * 0.6) * 0.2;
      own = smoothstep(n - 0.1, n + 0.1, st.x * 1.3 - 0.12);
    }
    float death = max(f.x, own) * (1.0 - behind), life = max(f.y, st.y);
    float th = aLife.y, I = aInfo.x;
    // death: it dims and reddens as death comes, flares once as death crosses it, and is gone
    float pre = smoothstep(0.02, th, death) * (1.0 - smoothstep(0.0, 0.12, life));
    col = mix(col, vec3(1.0, 0.4, 0.22) * dot(col, vec3(0.35, 0.5, 0.15)) * 1.7, pre * 0.8);
    I *= 1.0 - 0.6 * pre;
    float fx = (death - th) / 0.045;
    float flare = exp(-fx * fx) * step(0.03, death) * (0.85 + 0.45 * sin(uTime * 19.0 + aLife.z * 40.0));
    // (a third of them leave an ember: a faint cold speck, the dead star's remnant)
    float out_ = smoothstep(th, th + 0.07, death), ember = step(0.67, fract(aLife.z * 7.31)) * 0.06;
    I = I * (1.0 - out_ * (1.0 - ember)) + flare * (0.6 + aInfo.x * 1.2);
    col = mix(col, vec3(0.62, 0.68, 0.85) * 0.8, out_);
    col = mix(col, vec3(1.0, 0.72, 0.55), min(flare, 1.0) * 0.7);
    // life: brighter, bluer
    I *= 1.0 + 1.4 * life;
    col = mix(col, vec3(0.78, 0.88, 1.0) * max(dot(col, vec3(0.3, 0.55, 0.15)), 0.5), life * 0.4);
    if (aLife.x > 0.5 && aLife.x < 1.5) {
      // the dormant catch under life (a flash as they do), and show for a moment in the wave's ring
      float lt = 0.15 + th * 0.8, lx = (life - lt) / 0.05;
      I = aInfo.x * (smoothstep(lt, lt + 0.08, life) * (1.0 - smoothstep(0.1, 0.4, death)) + ring * 0.8) + exp(-lx * lx) * step(0.02, life) * 1.3;
    }
    I *= 1.0 + 1.5 * ring + glow;
    float px = aInfo.y * uProj / dist, shown = max(px, 1.5);
    // (a star under a pixel keeps a little more than its share of light, or a galaxy seen from across the room would
    // lose its sparkle; one passing close is a soft blur, not a disc: faded, and held to a few pixels)
    I *= pow(min(1.0, px * px / (shown * shown)), 0.7) * smoothstep(0.2, 2.6, dist) * inversesqrt(keep);
    vCol = col;
    vI = I;
    // (a star stays a point however close; a knot or a wisp of gas is a soft blot of its own size)
    gl_PointSize = min(shown, aLife.x > 2.5 ? 32.0 : aLife.x > 1.5 ? 18.0 : 6.0);
    if (I < 0.0004) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
  }
`;
const STAR_FRAG = /* glsl */ `
  varying vec3 vCol;
  varying float vI;
  void main() {
    vec2 c = gl_PointCoord * 2.0 - 1.0;
    float r2 = dot(c, c);
    if (r2 > 1.0) discard;
    gl_FragColor = vec4(vCol * vI * exp(-r2 * 4.5) * (1.0 - r2), 1.0);
  }
`;

// The far galaxies: camera-facing pictures turned so each one's long axis keeps its direction in the world, read
// from the atlas; death takes one across (a ragged front through its picture, a red rim on it), life lifts it.
const FAR_VERT = /* glsl */ `
  attribute vec3 aCenter, aAxis, aTint;
  attribute float aSize, aCell, aSeed;
  attribute vec2 aState;
  uniform vec4 uWave, uWaveP;
  varying vec2 vUv, vCell, vSt;
  varying vec3 vTint;
  varying float vSeed, vLift;
  ${FIELD_GLSL}
  void main() {
    vec4 mv = viewMatrix * vec4(aCenter, 1.0);
    vec3 ax = (viewMatrix * vec4(aAxis, 0.0)).xyz;
    vec2 a = normalize(ax.xy + vec2(1e-4, 0.0)), b = vec2(-a.y, a.x);
    mv.xy += (position.x * a + position.y * b) * aSize * 2.0;
    gl_Position = projectionMatrix * mv;
    vUv = position.xy + 0.5;
    vCell = vec2(mod(aCell, 4.0), floor(aCell / 4.0));
    float dw = length(aCenter - uWave.xyz);
    float behind = smoothstep(uWave.w + uWaveP.x * 1.5, uWave.w - uWaveP.x * 1.5, dw) * uWaveP.w;
    float wx = (dw - uWave.w) / (uWaveP.x * 1.5);
    vec2 f = fieldAt(aCenter.xz);
    vSt = vec2(max(aState.x, f.x) * (1.0 - behind), max(aState.y, f.y));
    vLift = 1.0 + exp(-wx * wx) * uWaveP.y * uWaveP.w * 1.4 + behind * exp(-max(uWave.w - dw, 0.0) / uWaveP.z) * uWaveP.y * 0.5;
    vTint = aTint;
    vSeed = aSeed;
  }
`;
const FAR_FRAG = /* glsl */ `
  uniform sampler2D uAtlas;
  varying vec2 vUv, vCell, vSt;
  varying vec3 vTint;
  varying float vSeed, vLift;
  ${NOISE_GLSL}
  void main() {
    vec3 c = texture2D(uAtlas, (vCell + 0.015 + vUv * 0.97) * 0.25).rgb * vTint;
    float d = vSt.x, l = vSt.y;
    if (d > 0.001) {
      float n = 0.06 + 0.88 * gFbm(vec3(vUv * 4.0, vSeed));
      float alive = smoothstep(d - 0.06, d + 0.06, n * 1.08 - 0.04);
      float rx = (n * 1.08 - 0.04 - d) / 0.05;
      float lum = dot(c, vec3(0.3, 0.55, 0.15));
      c = c * alive * mix(vec3(1.0), vec3(1.3, 0.55, 0.35), smoothstep(0.0, 0.4, d)) + vec3(1.0, 0.3, 0.15) * lum * exp(-rx * rx) * 2.0 * step(0.02, d) * (1.0 - smoothstep(0.92, 1.0, d));
    }
    c = mix(c, vec3(0.8, 0.9, 1.05) * dot(c, vec3(0.3, 0.55, 0.15)), l * 0.5) * (1.0 + 1.3 * l) * vLift;
    gl_FragColor = vec4(c, 1.0);
  }
`;

// The cosmic web's threads and the dust of very far galaxies (one draw, in the world's frame)
const WEB_VERT = /* glsl */ `
  attribute vec3 aCol;
  attribute vec3 aInfo; // size (m), brightness, seed
  uniform vec4 uState, uWave, uWaveP;
  uniform float uProj;
  varying vec3 vCol;
  varying float vI;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    float dist = max(-mv.z, 0.1);
    float dw = length(position - uWave.xyz);
    float behind = smoothstep(uWave.w + uWaveP.x, uWave.w - uWaveP.x, dw) * uWaveP.w;
    float wx = (dw - uWave.w) / uWaveP.x;
    float I = aInfo.y * (1.0 - smoothstep(0.1, 0.8, uState.x * (1.0 - behind))) * (1.0 + uState.y * 1.2) * (1.0 + exp(-wx * wx) * uWaveP.y * uWaveP.w * 2.0);
    float px = aInfo.x * uProj / dist, shown = max(px, 1.3);
    vI = I * min(1.0, px * px / (shown * shown));
    vCol = mix(aCol, vec3(0.8, 0.9, 1.0), uState.y * 0.5);
    gl_PointSize = min(shown, 40.0);
  }
`;

// The Sun's place: a warm point with a slow pulse, and a faint halo round it
const SOL_VERT = /* glsl */ `
  uniform float uProj, uTime;
  uniform vec4 uState;
  varying float vI, vCore;
  ${FIELD_GLSL}
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vec4 mv = viewMatrix * wp;
    gl_Position = projectionMatrix * mv;
    float dist = max(-mv.z, 0.05);
    vec2 f = fieldAt(wp.xz);
    float d = max(f.x, uState.x), l = max(f.y, uState.y);
    float px = 0.7 * uProj / dist, shown = clamp(px, 7.0, 90.0);
    vI = (0.78 + 0.22 * sin(uTime * 1.3)) * (1.0 - smoothstep(0.15, 0.7, d)) * (1.0 + 0.8 * l) * smoothstep(0.1, 0.6, dist);
    vCore = max(0.09 * px / shown, 1.1 / shown);
    gl_PointSize = shown;
  }
`;
const SOL_FRAG = /* glsl */ `
  varying float vI, vCore;
  void main() {
    float r = length(gl_PointCoord * 2.0 - 1.0);
    if (r > 1.0) discard;
    float core = exp(-r * r / (vCore * vCore)), halo = exp(-r * 5.0) * (1.0 - r) * 0.06;
    gl_FragColor = vec4(vec3(1.0, 0.8, 0.52) * (core * 0.95 + halo) * vI, 1.0);
  }
`;

// --------------------------------------------------------------------------------------------- the galaxies
// A spiral's look: its map (canonical metres, as if it were 18 m across) and its glow (its own metres).
const SPIRAL = {
  R0: 4.5, tanP: Math.tan(13 * D), th0: 0, armW: 0.5, arms: [1, 0.45, 1, 0.45], armOld: [1, 0.3, 1, 0.3], armStart: [1, 1.35, 1, 1.35],
  young: 1, dust: 1, hii: 1, floc: 0.25, irr: 0, warp: 1.1, seed: 1, ring: [0, 9, 1], bar: [0.01, 0, 0], spurs: [], spurTan: Math.tan(30 * D),
  knot: [0, 0, 1, 0], off: [0, 0], armEnd: 1,
  hOld: 3.8, sig: [0.18, 0.08, 0.11, 0.5], gain: [0.42, 0.16, 0.19, 4.0],
  colOld: [1.0, 0.76, 0.52], colYoung: [0.52, 0.68, 1.0], colHii: [1.0, 0.3, 0.5], discY: 1.35, discR: 20.5,
  gauss: [],
};

// feathers off a spiral's major arms: anchors on the arm at random radii, each running out at a steeper pitch
function feathers(p, n, strength = 0.5) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const ra = mix(p.R0 * 1.4, CANON * 0.8, rnd()), k = rnd() < 0.5 ? 0 : 2;
    out.push({ th: p.th0 + k * Math.PI / 2 + Math.log(ra / p.R0) / p.tanP, r: ra, back: 0, out: 1.2 + rnd() * 2.2, s: strength * (0.5 + rnd() * 0.7) });
  }
  return out;
}

const milkyWay = () => {
  const p = {
    ...SPIRAL, R0: MW_R0, tanP: MW_PITCH, th0: MW_BAR, seed: 3.7, bar: [MW_R0 * 0.95, MW_BAR, 0.9], floc: 0.22, ring: [0.2, 5.3, 0.55], arms: [1, 0.32, 1, 0.32], hOld: 4.0,
    gauss: [
      { s: [0.3, 0.25, 0.3], a: 0, A: 0.95, col: [1.0, 0.86, 0.68] }, // the core
      { s: [0.9, 0.72, 0.9], a: 0, A: 0.12, col: [1.0, 0.74, 0.47] }, // the bulge
      { s: [2.7, 0.5, 0.62], a: MW_BAR, A: 0.5, col: [1.0, 0.77, 0.5] }, // the bar, boxy
    ],
  };
  // the Orion spur through the Sun, and feathers
  p.spurs = [{ th: SOL_TH, r: SOL_R, back: 2.6, out: 2.2, s: 0.75 }, ...feathers(p, 9)];
  return p;
};

// Andromeda: an Sb, its arms tightly wound into what reads as rings from our side, the big ring of dust and young
// stars at ten kiloparsecs, a large old bulge
const andromeda = () => ({
  ...SPIRAL, R0: 3.6, tanP: Math.tan(8 * D), th0: 0.7, seed: 8.2, arms: [0.85, 0, 0.85, 0], armOld: [0.6, 0, 0.6, 0], armW: 0.36, floc: 0.35,
  ring: [0.75, 9.6, 0.75], dust: 1.25, hii: 0.65, young: 0.8, hOld: 3.9, warp: 1.5, armEnd: 0.84,
  sig: [0.22, 0.1, 0.13, 0.6], gain: [0.6, 0.26, 0.12, 3.6], colOld: [1.0, 0.75, 0.5], discY: 1.7, discR: 27,
  spurs: [], gauss: [
    { s: [0.38, 0.32, 0.38], a: 0, A: 0.9, col: [1.0, 0.85, 0.66] },
    { s: [1.7, 1.25, 1.7], a: 0, A: 0.1, col: [1.0, 0.75, 0.48] },
    { s: [4.2, 2.2, 4.2], a: 0, A: 0.014, col: [1.0, 0.8, 0.6] },
  ],
});

// Triangulum: flocculent, blue, hardly a bulge
const triangulum = () => ({
  ...SPIRAL, R0: 2.2, tanP: Math.tan(22 * D), th0: 2.1, seed: 5.3, arms: [1, 0.7, 1, 0.5], armOld: [0.4, 0.2, 0.4, 0.2], armStart: [1, 1.6, 1, 1.9], armW: 0.5,
  floc: 0.75, young: 1.2, hii: 1.4, dust: 0.7, warp: 2.0, hOld: 4.2,
  sig: [0.32, 0.16, 0.18, 0.8], gain: [0.32, 0.22, 0.16, 2.6], colOld: [1.0, 0.8, 0.6], discY: 1.8, discR: 20.5,
  gauss: [{ s: [0.2, 0.18, 0.2], a: 0, A: 1.0, col: [1.0, 0.9, 0.75] }, { s: [0.6, 0.45, 0.6], a: 0, A: 0.1, col: [1.0, 0.82, 0.62] }],
});

// The Magellanic Clouds: irregulars. The Large with its bar off its middle, one stubby arm and the Tarantula (the
// biggest star-forming knot near us, pink); the Small a ragged elongated cloud.
const largeCloud = () => ({
  ...SPIRAL, irr: 1, seed: 6.1, R0: 3, tanP: Math.tan(25 * D), th0: 1.0, arms: [0.7, 0, 0, 0], armOld: [0.3, 0, 0, 0], armStart: [1.4, 1, 1, 1],
  bar: [6.0, 0.35, 0], off: [2.5, -1.5], knot: [-4.5, 3.5, 1.4, 2.2], young: 1.2, hii: 1.3, dust: 0.6, warp: 2.5, hOld: 30,
  sig: [0.55, 0.32, 0.28, 1.1], gain: [0.14, 0.15, 0.08, 1.5], colOld: [1.0, 0.82, 0.64], colYoung: [0.5, 0.66, 1.0], discY: 5.5, discR: 20.5,
  gauss: [],
});
const smallCloud = () => ({
  ...largeCloud(), seed: 9.4, arms: [0, 0, 0, 0], bar: [7.5, -0.6, 0], off: [0, 0], knot: [3, -2, 1.2, 0.9], hii: 0.9,
  sig: [0.7, 0.4, 0.34, 1.4], discY: 5, gain: [0.1, 0.14, 0.08, 1.2],
});

// The far galaxies' pictures: sixteen cells of the atlas, each one layer or a few
const FAR_CELLS = [
  // 0: a grand design spiral, nearly face on (like M51 or M74)
  [{ p: { seed: 11, tanP: Math.tan(16 * D), arms: [1, 0, 1, 0], armOld: [1, 0, 1, 0], floc: 0.15, young: 1.25, hii: 1.4, gauss: [{ s: [0.5, 0.4, 0.5], a: 0, A: 2.2, col: [1, 0.85, 0.66] }, { s: [1.4, 1, 1.4], a: 0, A: 0.25, col: [1, 0.76, 0.5] }] }, incl: 22 }],
  // 1: a barred spiral
  [{ p: { seed: 12, tanP: Math.tan(17 * D), R0: 5.5, arms: [1, 0, 1, 0], armOld: [1, 0, 1, 0], bar: [5.2, 0, 0.45], gauss: [{ s: [0.45, 0.35, 0.45], a: 0, A: 2.5, col: [1, 0.86, 0.66] }, { s: [2.6, 0.5, 0.75], a: 0, A: 1.1, col: [1, 0.78, 0.52] }] }, incl: 42 }],
  // 2: a many-armed spiral, inclined
  [{ p: { seed: 13, tanP: Math.tan(14 * D), arms: [1, 0.9, 1, 0.9], armOld: [0.7, 0.6, 0.7, 0.6], armStart: [1, 1.1, 1, 1.1], floc: 0.5, gauss: [{ s: [0.5, 0.4, 0.5], a: 0, A: 2.4, col: [1, 0.85, 0.66] }, { s: [1.5, 1.1, 1.5], a: 0, A: 0.3, col: [1, 0.76, 0.5] }] }, incl: 62 }],
  // 3: an early spiral, steeply inclined, its bulge big and its arms tight (an Sa)
  [{ p: { seed: 14, tanP: Math.tan(7 * D), arms: [0.6, 0, 0.6, 0], armOld: [0.5, 0, 0.5, 0], young: 0.6, hii: 0.4, dust: 1.4, ring: [0.4, 8, 0.8], gauss: [{ s: [0.55, 0.45, 0.55], a: 0, A: 3, col: [1, 0.84, 0.64] }, { s: [2.4, 1.8, 2.4], a: 0, A: 0.4, col: [1, 0.74, 0.48] }] }, incl: 73 }],
  // 4: edge on, its dust lane down the middle (like NGC 891)
  [{ p: { seed: 15, sig: [0.5, 0.2, 0.13], dust: 1.6, gauss: [{ s: [0.5, 0.45, 0.5], a: 0, A: 1.6, col: [1, 0.84, 0.64] }, { s: [1.6, 1.1, 1.6], a: 0, A: 0.25, col: [1, 0.76, 0.5] }] }, incl: 88 }],
  // 5: the Sombrero: a huge bulge, a dusty ring seen almost edge on
  [{ p: { seed: 16, arms: [0.3, 0, 0.3, 0], young: 0.4, hii: 0.3, ring: [1.2, 11, 1.1], dust: 1.8, sig: [0.35, 0.18, 0.15], gauss: [{ s: [0.7, 0.6, 0.7], a: 0, A: 3, col: [1, 0.85, 0.66] }, { s: [3.4, 2.6, 3.4], a: 0, A: 0.42, col: [1, 0.78, 0.54] }, { s: [7, 5, 7], a: 0, A: 0.04, col: [1, 0.8, 0.6] }] }, incl: 84 }],
  // 6: a flocculent spiral, face on, blue (like NGC 2403)
  [{ p: { ...triangulum(), seed: 17, discY: 1.35, sig: [0.28, 0.09, 0.1, 0.6] }, incl: 30 }],
  // 7: a barred, ringed spiral (like NGC 1300): a long bar, two sweeping arms
  [{ p: { seed: 18, R0: 7, tanP: Math.tan(20 * D), arms: [1.1, 0, 1.1, 0], armOld: [1, 0, 1, 0], armStart: [0.95, 1, 0.95, 1], bar: [7, 0, 0.5], ring: [0.3, 6.8, 0.6], gauss: [{ s: [0.45, 0.35, 0.45], a: 0, A: 2.6, col: [1, 0.86, 0.66] }, { s: [3.4, 0.5, 0.8], a: 0, A: 1.1, col: [1, 0.78, 0.52] }] }, incl: 35 }],
  // 8: a round elliptical
  [{ p: { elliptical: true, gauss: [{ s: [0.8, 0.8, 0.8], a: 0, A: 2.4, col: [1, 0.82, 0.6] }, { s: [2.6, 2.6, 2.6], a: 0, A: 0.32, col: [1, 0.76, 0.52] }, { s: [6.5, 6.5, 6.5], a: 0, A: 0.035, col: [1, 0.78, 0.58] }] }, incl: 0 }],
  // 9: an elongated elliptical
  [{ p: { elliptical: true, gauss: [{ s: [0.9, 0.55, 0.9], a: 0, A: 2.4, col: [1, 0.8, 0.58] }, { s: [3.2, 1.7, 3.2], a: 0, A: 0.3, col: [1, 0.75, 0.5] }, { s: [7.5, 3.6, 7.5], a: 0, A: 0.03, col: [1, 0.78, 0.58] }] }, incl: 80 }],
  // 10: a lenticular: a disc with no arms, a faint dust ring
  [{ p: { seed: 20, arms: [0, 0, 0, 0], young: 0, hii: 0, floc: 0, ring: [0.0, 7, 0.6], dust: 0.6, gain: [1.5, 0, 0, 1.5], hOld: 3.0, sig: [0.4, 0.1, 0.07], gauss: [{ s: [0.6, 0.5, 0.6], a: 0, A: 2.6, col: [1, 0.84, 0.63] }, { s: [2.2, 1.4, 2.2], a: 0, A: 0.35, col: [1, 0.76, 0.52] }] }, incl: 74 }],
  // 11: the Mice: two spirals pulling long tails out of each other
  [
    { p: { seed: 21, tanP: Math.tan(18 * D), arms: [1, 0, 1, 0], warp: 3, gauss: [{ s: [0.6, 0.5, 0.6], a: 0, A: 2.2, col: [1, 0.84, 0.64] }, { s: [1.8, 1.2, 1.8], a: 0, A: 0.3, col: [1, 0.76, 0.5] }] }, incl: 55, xf: [-0.3, 0.22, 0.42, 0.6] },
    { p: { seed: 22, tanP: Math.tan(20 * D), arms: [1, 0, 1, 0], warp: 3, gauss: [{ s: [0.6, 0.5, 0.6], a: 0, A: 2.2, col: [1, 0.84, 0.64] }, { s: [1.8, 1.2, 1.8], a: 0, A: 0.3, col: [1, 0.76, 0.5] }] }, incl: 70, xf: [0.28, -0.2, 0.4, -0.9] },
    { tail: [-0.3, 0.22, 0.25, 0.9, -0.75, 0.75, 0.1, 0.016], col: [0.75, 0.8, 1.0] },
    { tail: [0.28, -0.2, -0.2, -0.88, 0.75, -0.75, 0.09, 0.014], col: [0.75, 0.8, 1.0] },
  ],
  // 12: the Antennae: two discs merging, two long arcing tails
  [
    { p: { seed: 23, irr: 1, knot: [2, 1, 2, 1.5], hii: 2, young: 1.5, gauss: [{ s: [0.7, 0.6, 0.7], a: 0, A: 1.6, col: [1, 0.82, 0.62] }] }, incl: 40, xf: [-0.08, 0.06, 0.32, 0.2] },
    { p: { seed: 24, irr: 1, knot: [-2, -1, 2, 1.5], hii: 2, young: 1.5, gauss: [{ s: [0.7, 0.6, 0.7], a: 0, A: 1.6, col: [1, 0.82, 0.62] }] }, incl: 50, xf: [0.1, -0.06, 0.3, 1.3] },
    { tail: [-0.12, 0.1, -0.55, -0.9, -0.95, 0.35, 0.09, 0.013], col: [0.8, 0.85, 1.0] },
    { tail: [0.12, -0.08, 0.6, 0.85, 0.95, -0.4, 0.09, 0.013], col: [0.8, 0.85, 1.0] },
  ],
  // 13: a ring galaxy (like the Cartwheel): a ring of young stars round a yellow nucleus, a companion nearby
  [
    { p: { seed: 25, arms: [0, 0, 0, 0], ring: [0.9, 13, 1.7], young: 1.2, hii: 0.5, floc: 0.35, hOld: 6, gain: [0.36, 0.26, 0.1, 2.5], gauss: [{ s: [0.6, 0.5, 0.6], a: 0, A: 2.0, col: [1, 0.82, 0.62] }, { s: [2.2, 1.6, 2.2], a: 0, A: 0.12, col: [1, 0.78, 0.56] }] }, incl: 35, xf: [-0.05, 0.0, 0.8, 0.3] },
    { p: { elliptical: true, gauss: [{ s: [0.8, 0.7, 0.8], a: 0, A: 2.0, col: [1, 0.82, 0.62] }, { s: [2.4, 2.0, 2.4], a: 0, A: 0.25, col: [1, 0.78, 0.56] }] }, incl: 0, xf: [0.72, -0.62, 0.22, 0] },
  ],
  // 14: an irregular blue dwarf, clumpy, pink knots
  [{ p: { ...largeCloud(), seed: 26, knot: [3, 2, 2.2, 1.6], gain: [0.08, 0.15, 0.12, 1.0], colOld: [0.85, 0.82, 0.86] }, incl: 30 }],
  // 15: a compact group: two ellipticals, a lenticular and a small spiral
  [
    { p: { elliptical: true, gauss: [{ s: [0.8, 0.7, 0.8], a: 0, A: 2.2, col: [1, 0.82, 0.6] }, { s: [2.6, 2.2, 2.6], a: 0, A: 0.3, col: [1, 0.76, 0.52] }] }, incl: 0, xf: [-0.42, 0.3, 0.3, 0] },
    { p: { elliptical: true, gauss: [{ s: [0.8, 0.5, 0.8], a: 0, A: 2.2, col: [1, 0.8, 0.58] }, { s: [2.6, 1.6, 2.6], a: 0, A: 0.3, col: [1, 0.75, 0.5] }] }, incl: 70, xf: [0.12, 0.42, 0.26, 0.8] },
    { p: { seed: 27, tanP: Math.tan(18 * D), arms: [1, 0, 1, 0], gauss: [{ s: [0.5, 0.4, 0.5], a: 0, A: 2.2, col: [1, 0.85, 0.66] }] }, incl: 50, xf: [0.35, -0.3, 0.34, -0.5] },
    { p: { seed: 28, arms: [0, 0, 0, 0], young: 0, hii: 0, floc: 0, gain: [1.4, 0, 0, 1.2], gauss: [{ s: [0.6, 0.5, 0.6], a: 0, A: 2.4, col: [1, 0.84, 0.63] }, { s: [2, 1.2, 2], a: 0, A: 0.3, col: [1, 0.76, 0.52] }] }, incl: 78, xf: [-0.3, -0.42, 0.24, 2.2] },
  ],
];
const CELL_WEIGHTS = [5, 5, 4, 3, 3, 1.2, 3, 2.5, 3, 3, 2.2, 1, 1, 1, 2, 1];

// the galaxies' slots in the stars' draw (each one's frame and state a uniform)
const G = { milkyway: 0, andromeda: 1, m32: 2, m110: 3, triangulum: 4, lmc: 5, smc: 6, stream: 7 };

export class Cosmos {
  constructor({ engine }) {
    this.engine = engine;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x000000);
    this.physics = new Physics();
    this.physics.world.gravity = { x: 0, y: 0, z: 0 };
    this.interactables = [];
    this.updaters = [];
    this.time = { value: 0 };
    this.spin = SPIN; // (the story can stop it: the field is the world's, so stars turning out of a dead patch light again)
    this.galaxies = {};
  }

  build() {
    const s = this.scene;
    s.userData.exposure = 1.0;
    s.userData.near = 0.1;
    s.userData.far = 2600;
    s.userData.ao = 0;
    s.environment = this.engine.envMap;
    s.environmentIntensity = 0.06;
    seed = 20261211;
    this.field = new LifeField(this.engine, { x0: -160, z0: -160, size: 320, res: 512 });
    this.waveU = { uWave: { value: new THREE.Vector4(0, 0, 0, -1e4) }, uWaveP: { value: new THREE.Vector4(10, 0, 25, 0) }, uLive: { value: 0 } };
    // (whether anything has touched the field since it was last cleared: until then the shaders skip death and life)
    const reset = this.field.reset.bind(this.field);
    this.field.reset = (death = 0, life = 0) => { this.fieldUsed = death > 0 || life > 0; return reset(death, life); };
    this.fieldUsed = false;
    this.buildLights();
    this.stars = { pos: [], col: [], info: [], life: [] };
    this.galU = {
      uGal: { value: Array.from({ length: 8 }, () => new THREE.Matrix4()) },
      uGalCam: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) },
      uGalState: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, 1, 0)) },
      uGalKeep: { value: new Array(8).fill(1) },
    };
    this.bakeTools();
    // the Milky Way at the origin, in its plane
    this.spiral('milkyway', milkyWay(), { R: MILKY_WAY_R, at: V(0, 0, 0), res: 2048, counts: { old: 22000, young: 22000, knots: 1700, dormant: 12000 }, gcounts: [3500, 6500, 6000] });
    // Andromeda, seen from here about 75 degrees from face on, and its two companions
    const toM31 = ANDROMEDA.clone().normalize();
    const side = new THREE.Vector3(0, 1, 0).addScaledVector(toM31, -toM31.y).normalize().applyAxisAngle(toM31, 52 * D);
    const n31 = toM31.clone().multiplyScalar(Math.cos(75 * D)).addScaledVector(side, Math.sin(75 * D)).normalize();
    this.spiral('andromeda', andromeda(), { R: 24, at: ANDROMEDA, normal: n31, twist: 0.6, res: 1024, counts: { old: 9000, young: 7500, knots: 900, dormant: 5000 }, gcounts: [2500, 4500, 1200], spin: SPIN * 0.7 });
    const m31 = this.galaxies.andromeda.group;
    this.elliptical('m32', { at: m31.localToWorld(V(2.6, 3.6, -1.5)), gauss: [{ s: [0.32, 0.28, 0.3], a: 0, A: 0.95, col: [1, 0.84, 0.64] }, { s: [0.85, 0.72, 0.78], a: 0.4, A: 0.11, col: [1, 0.78, 0.55] }], count: 1800 });
    this.elliptical('m110', { at: m31.localToWorld(V(-7.5, -6.5, 6.0)), gauss: [{ s: [0.7, 0.45, 0.5], a: 1.1, A: 0.22, col: [1, 0.82, 0.6] }, { s: [2.4, 1.4, 1.6], a: 1.1, A: 0.04, col: [1, 0.78, 0.56] }], count: 2600 });
    // Triangulum, further off, more face on to us
    const toM33 = TRIANGULUM.clone().normalize();
    const n33 = toM33.clone().multiplyScalar(-Math.cos(55 * D)).addScaledVector(new THREE.Vector3(1, 0.2, 0.3).cross(toM33).normalize(), Math.sin(55 * D)).normalize();
    this.spiral('triangulum', triangulum(), { R: 9, at: TRIANGULUM, normal: n33, twist: 1.9, res: 512, counts: { old: 2600, young: 4200, knots: 900, dormant: 1800 }, gcounts: [300, 400], spin: SPIN * 1.4 });
    // the Magellanic Clouds, under the Milky Way's plane off its edge, and the gas and stars strung between them
    this.spiral('lmc', largeCloud(), { R: 4.6, at: LMC, normal: V(0.35, 1, -0.25).normalize(), twist: 0.4, res: 512, counts: { old: 2600, young: 1800, knots: 500, dormant: 700 }, gcounts: [], spin: 0 });
    this.spiral('smc', smallCloud(), { R: 3.0, at: SMC, normal: V(-0.4, 1, 0.5).normalize(), twist: 2.2, res: 512, counts: { old: 1500, young: 1000, knots: 260, dormant: 400 }, gcounts: [], spin: 0 });
    this.galaxies.stream = { index: G.stream, group: new THREE.Group(), state: this.galU.uGalState.value[G.stream] };
    this.galaxies.stream.state.set(0, 0, 0, 1);
    this.buildStream();
    this.buildStars();
    this.buildFar();
    this.buildWeb();
    this.buildSol();
    this.disposeBake();
    return this;
  }

  // No sun out here. The fighters are lit by the galaxy itself: a warm light up from the Milky Way's core and its
  // disc (from below when they're above it, above when below), a cool rim from Andromeda's way, a dim fill.
  buildLights() {
    const s = this.scene;
    this.core = new THREE.PointLight(0xffc488, 9, 0, 1.0);
    this.core.position.set(0, 0.3, 0);
    this.rim = new THREE.DirectionalLight(0x9db4ff, 1.15);
    this.rim.position.copy(ANDROMEDA).normalize().multiplyScalar(100);
    this.discLight = new THREE.DirectionalLight(0xffd6a6, 0.32);
    this.discLight.position.set(0, -100, 0);
    this.fill = new THREE.HemisphereLight(0x1c2236, 0x241a12, 0.42);
    s.add(this.core, this.rim, this.rim.target, this.discLight, this.discLight.target, this.fill);
    this.lights = { core: this.core, rim: this.rim, disc: this.discLight, fill: this.fill };
    this.lightBase = { core: 9, disc: 0.32 };
  }

  // ------------------------------------------------------------------------------------------- the bakes
  bakeTools() {
    const r = this.engine.renderer;
    this.bakeMat = new THREE.ShaderMaterial({ uniforms: this.mapUniforms(), vertexShader: QUAD_VERT, fragmentShader: BAKE_FRAG, depthTest: false, depthWrite: false });
    this.bakeMat.uniforms.uExt = { value: 21 };
    this.bakeMat.uniforms.uEncode = { value: new THREE.Vector4(1, 1, 1, 1) };
    this.quad = new FullScreenQuad(this.bakeMat);
    this.saved = { target: r.getRenderTarget(), clear: r.getClearColor(new THREE.Color()), alpha: r.getClearAlpha(), auto: r.autoClear };
    r.setClearColor(0x000000, 0);
    this.temps = [];
  }

  mapUniforms() {
    return {
      uR0: { value: 4.5 }, uTanP: { value: 0.23 }, uTh0: { value: 0 }, uArmW: { value: 0.4 }, uYoung: { value: 1 }, uDust: { value: 1 }, uHii: { value: 1 },
      uFloc: { value: 0 }, uIrr: { value: 0 }, uWarp: { value: 1 }, uSeed: { value: 1 }, uSpurTan: { value: 0.5 }, uArmEnd: { value: 1 },
      uArms: { value: new THREE.Vector4() }, uArmOld: { value: new THREE.Vector4() }, uArmStart: { value: new THREE.Vector4() }, uBar: { value: new THREE.Vector4() },
      uKnot: { value: new THREE.Vector4() }, uRing: { value: new THREE.Vector3() }, uOff: { value: new THREE.Vector2() },
      uSpur: { value: Array.from({ length: 10 }, () => new THREE.Vector4()) }, uSpurS: { value: new Array(10).fill(0) }, uSpurN: { value: 0 },
    };
  }

  setMap(u, p) {
    u.uR0.value = p.R0; u.uTanP.value = p.tanP; u.uTh0.value = p.th0; u.uArmW.value = p.armW; u.uYoung.value = p.young; u.uDust.value = p.dust;
    u.uHii.value = p.hii; u.uFloc.value = p.floc; u.uIrr.value = p.irr; u.uWarp.value = p.warp; u.uSeed.value = p.seed; u.uSpurTan.value = p.spurTan; u.uArmEnd.value = p.armEnd;
    u.uArms.value.fromArray(p.arms); u.uArmOld.value.fromArray(p.armOld); u.uArmStart.value.fromArray(p.armStart);
    u.uBar.value.set(p.bar[0], p.bar[1], p.bar[2], 0); u.uKnot.value.fromArray(p.knot); u.uRing.value.fromArray(p.ring); u.uOff.value.fromArray(p.off);
    const sp = p.spurs.slice(0, 10);
    sp.forEach((q, i) => { u.uSpur.value[i].set(q.th, q.r, q.back, q.out); u.uSpurS.value[i] = q.s; });
    u.uSpurN.value = sp.length;
  }

  // a map baked into a target of its own (half floats, mipmapped: the glow reads it at the blur its step needs), or
  // in eight bits to be read back
  bakeMap(p, res, { readable = false, ext = 21 } = {}) {
    const r = this.engine.renderer;
    const rt = new THREE.WebGLRenderTarget(res, res, readable
      ? { type: THREE.UnsignedByteType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }
      : { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true });
    rt.texture.wrapS = rt.texture.wrapT = THREE.ClampToEdgeWrapping;
    this.setMap(this.bakeMat.uniforms, p);
    this.bakeMat.uniforms.uExt.value = ext;
    this.bakeMat.uniforms.uEncode.value.set(...(readable ? [1, 0.5, 0.25, 0.5] : [1, 1, 1, 1]));
    this.quad.material = this.bakeMat;
    r.setRenderTarget(rt);
    r.clear();
    this.quad.render(r);
    r.setRenderTarget(this.saved.target);
    if (!readable) return rt;
    const px = new Uint8Array(res * res * 4);
    r.readRenderTargetPixels(rt, 0, 0, res, res, px);
    rt.dispose();
    // (decoded: old structure, young, dust, knots)
    const out = new Float32Array(res * res * 4), dec = [1 / 255, 2 / 255, 4 / 255, 2 / 255];
    for (let i = 0; i < px.length; i++) out[i] = px[i] * dec[i & 3];
    return { data: out, res, ext };
  }

  // the march's uniforms for a galaxy's look (shared by its glow and the far galaxies' pictures)
  marchUniforms(p, R, map, ext, res) {
    const k = R / CANON; // (local metres a canonical one)
    const g = p.gauss.slice(0, 3);
    return {
      uMap: { value: map }, uExt: { value: ext }, uCanon: { value: 1 / k }, uTexel: { value: (2 * ext) / res }, uHOld: { value: p.hOld },
      uDiscY: { value: p.discY * k }, uDiscR: { value: p.discR * k },
      uSig: { value: new THREE.Vector4(p.sig[0], p.sig[1], p.sig[2], p.sig[3] ?? p.sig[0] * 2.6).multiplyScalar(k) }, uGain: { value: new THREE.Vector4(...p.gain) },
      uColOld: { value: new THREE.Color(...p.colOld) }, uColYoung: { value: new THREE.Color(...p.colYoung) }, uColHii: { value: new THREE.Color(...p.colHii) },
      uGN: { value: g.length },
      uGS: { value: [0, 1, 2].map((i) => (g[i] ? new THREE.Vector4(g[i].s[0] * k, g[i].s[1] * k, g[i].s[2] * k, g[i].a) : new THREE.Vector4(1, 1, 1, 0))) },
      uGC: { value: [0, 1, 2].map((i) => (g[i] ? new THREE.Vector4(...g[i].col, g[i].A) : new THREE.Vector4())) },
    };
  }

  // the hull the glow is drawn on: a lens round the disc and its bulge, far enough out that what's left of the
  // gaussians' light at its surface can't be seen
  // gaussians' light at its surface can't be seen. Convex (an ellipse turned about the axis, through the disc's rim
  // and over the bulge's top), so no ray crosses it twice and nothing's drawn twice.
  hull(p, k) {
    const gs = p.gauss.map((g) => ({ rx: 4.6 * Math.max(g.s[0], g.s[2]) * k, ry: 4.6 * g.s[1] * k }));
    const Rm = Math.max(p.elliptical ? 0 : p.discR * k, ...gs.map((g) => g.rx)) + 0.02;
    const Y = p.elliptical ? 0 : p.discY * k + 0.02, Yb = Math.max(Y * 1.6, ...gs.map((g) => g.ry + 0.02));
    // through (0, Yb) and (Rm, Y): y^2 = Yb^2 - (Yb^2 - Y^2)(r / Rm)^2, which runs out past Rm when there's a disc
    const B = (Yb * Yb - Y * Y) / (Rm * Rm), Rx = Math.sqrt((Yb * Yb) / B);
    const yAt = (r) => Math.sqrt(Math.max(0, Yb * Yb - B * r * r));
    const N = 48, pts = [];
    for (let i = 0; i <= N; i++) { const a = (Math.PI * i) / N, r = Rx * Math.sin(a), y = -Yb * Math.cos(a); pts.push(new THREE.Vector2(Math.max(r, 1e-4), y)); }
    return { geo: new THREE.LatheGeometry(pts, 64), Rm: Rx, yAt };
  }

  // A galaxy's glow, as a mesh in its group, with the uniforms it reads each frame
  glow(name, p, R, map, ext, res) {
    const gal = this.galaxies[name], k = R / CANON;
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        ...this.field.uniforms, ...this.waveU, uTime: this.time,
        ...this.marchUniforms(p, R, map, ext, res),
        uCam: { value: new THREE.Vector3() }, uModel: { value: new THREE.Matrix4() }, uPix: { value: 0.001 }, uState: { value: gal.state }, uInside: { value: 0 },
      },
      defines: { DISC: p.elliptical ? 0 : 1 },
      vertexShader: HAZE_VERT, fragmentShader: HAZE_FRAG,
      transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
    const h = this.hull(p, k);
    const mesh = new THREE.Mesh(h.geo, mat);
    mesh.frustumCulled = true;
    mesh.renderOrder = 2;
    gal.group.add(mesh);
    gal.haze = { mesh, mat, Rm: h.Rm, yAt: h.yAt };
  }

  // A spiral (or an irregular): its group placed and turned, its map baked, its glow, and its stars placed by the map
  spiral(name, p, { R, at, normal = V(0, 1, 0), twist = 0, res, counts, gcounts, spin = SPIN }) {
    const group = new THREE.Group();
    group.position.copy(at);
    group.quaternion.setFromUnitVectors(V(0, 1, 0), normal).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), twist));
    group.updateMatrixWorld(true);
    this.scene.add(group);
    const index = G[name];
    const gal = (this.galaxies[name] = { name, index, group, R, spin, state: this.galU.uGalState.value[index], params: p, twist });
    gal.state.z = p.gain[3];
    gal.state.w = CANON / R;
    gal.dustSig = p.sig[2] * (R / CANON);
    const ext = 21;
    const map = this.bakeMap(p, res, { ext });
    this.temps.push(map);
    gal.map = map;
    this.glow(name, p, R, map.texture, ext, res);
    const read = this.bakeMap(p, 512, { readable: true, ext });
    this.placeStars(gal, p, read, counts, gcounts);
  }

  // An elliptical: its gaussians only, its stars drawn from them
  elliptical(name, { at, gauss: gs, count }) {
    const group = new THREE.Group();
    group.position.copy(at);
    this.scene.add(group);
    const index = G[name];
    const p = { ...SPIRAL, elliptical: true, gauss: gs, discY: 0, discR: 0 };
    const gal = (this.galaxies[name] = { name, index, group, R: 3, spin: 0, state: this.galU.uGalState.value[index], params: p });
    gal.state.z = 0;
    gal.state.w = 1;
    gal.dustSig = 0.1;
    if (!this.blank) { this.blank = new THREE.DataTexture(new Uint8Array(4), 1, 1); this.blank.needsUpdate = true; }
    this.glow(name, p, CANON, this.blank, 21, 1);
    const lum = gs.map((g) => g.A * g.s[0] * g.s[1] * g.s[2]), tot = lum.reduce((a, b) => a + b, 0);
    gs.forEach((g, i) => {
      for (let j = 0, n = Math.round((count * lum[i]) / tot); j < n; j++) {
        const x = gauss() * g.s[0], y = gauss() * g.s[1], z = gauss() * g.s[2], c = Math.cos(g.a), sn = Math.sin(g.a);
        const w = 0.85 + rnd() * 0.15;
        this.addStar(index, c * x - sn * z, y, sn * x + c * z, [1.0, 0.72 + rnd() * 0.12, 0.48 + rnd() * 0.12].map((v) => v * w), 0.18 + 0.55 * rnd() ** 3, 0.02 + rnd() * 0.012, 0, rnd() < 0.1 ? 1 : 0);
      }
    });
  }

  addStar(g, x, y, z, col, I, size, dust, kind = 0) {
    const st = this.stars;
    st.pos.push(x, y, z);
    st.col.push(col[0], col[1], col[2]);
    st.info.push(I, size, dust, g);
    st.life.push(kind, 0.25 + rnd() * 0.5, rnd(), 0);
  }

  // The stars by the map read back: the old disc by its structure and its exponential, the young light along the
  // arms, the glowing knots where the map has them, the dormant (dark until life) mostly where young stars are born;
  // the bulge's and bar's from their gaussians. Each takes the map's dust where it stands.
  placeStars(gal, p, read, counts, gcounts) {
    const { data, res, ext } = read, k = gal.R / CANON, n = res * res;
    const texel = (2 * ext) / res;
    const cdf = (fn) => {
      const c = new Float64Array(n);
      let sum = 0;
      for (let j = 0; j < res; j++) for (let i = 0; i < res; i++) {
        const o = j * res + i, x = -ext + (i + 0.5) * texel, z = -ext + (j + 0.5) * texel;
        sum += Math.max(0, fn(data, o * 4, Math.hypot(x, z)));
        c[o] = sum;
      }
      return c;
    };
    const pick = (c) => {
      const u = rnd() * c[n - 1];
      let lo = 0, hi = n - 1;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (c[mid] < u) lo = mid + 1; else hi = mid; }
      const i = lo % res, j = (lo / res) | 0;
      return { x: (-ext + (i + rnd()) * texel) * k, z: (-ext + (j + rnd()) * texel) * k, o: lo * 4 };
    };
    const dustAt = (x, z) => {
      const i = Math.floor((x / k + ext) / texel), j = Math.floor((z / k + ext) / texel);
      if (i < 0 || j < 0 || i >= res || j >= res) return 0;
      return data[(j * res + i) * 4 + 2];
    };
    const [sO, sY] = [p.sig[0] * k, p.sig[1] * k];
    const idx = gal.index;
    const oldC = cdf((d, o, r) => d[o] * Math.exp(-r / p.hOld));
    for (let i = 0; i < counts.old; i++) {
      const q = pick(oldC), giant = rnd() < 0.07, w = 0.8 + rnd() * 0.2;
      const col = giant ? [1.0, 0.56 + rnd() * 0.1, 0.34] : [1.0, 0.8 + rnd() * 0.12, 0.6 + rnd() * 0.18];
      this.addStar(idx, q.x, gauss() * sO, q.z, col.map((v) => v * w), giant ? 0.6 + rnd() * 0.5 : 0.18 + 0.6 * rnd() ** 3, giant ? 0.035 : 0.02 + rnd() * 0.012, data[q.o + 2]);
    }
    const youngC = cdf((d, o) => d[o + 1]);
    for (let i = 0; i < counts.young; i++) {
      const q = pick(youngC), big = rnd() < 0.05;
      const col = big ? [0.7, 0.8, 1.0] : [0.6 + rnd() * 0.25, 0.72 + rnd() * 0.18, 1.0];
      this.addStar(idx, q.x, gauss() * sY, q.z, col, big ? 0.85 + rnd() * 0.6 : 0.26 + 0.7 * rnd() ** 3, big ? 0.04 : 0.02 + rnd() * 0.015, data[q.o + 2]);
    }
    const knotC = cdf((d, o) => d[o + 3] ** 1.5);
    for (let i = 0; i < counts.knots; i++) {
      const q = pick(knotC), y = gauss() * sY * 0.8;
      this.addStar(idx, q.x, y, q.z, [1.0, 0.34 + rnd() * 0.1, 0.55 + rnd() * 0.12], 0.1 + rnd() * 0.11, (0.045 + rnd() * 0.07) * Math.max(0.6, k), data[q.o + 2] * 0.6, 2);
      if (rnd() < 0.25) this.addStar(idx, q.x, y, q.z, [0.72, 0.82, 1.0], 0.6 + rnd() * 0.5, 0.032, data[q.o + 2] * 0.6);
    }
    for (let i = 0; i < counts.dormant; i++) {
      const q = pick(rnd() < 0.7 ? youngC : oldC);
      this.addStar(idx, q.x, gauss() * sY * 1.5, q.z, [0.7 + rnd() * 0.15, 0.82 + rnd() * 0.1, 1.0], 0.5 + rnd() * 0.55, 0.022 + rnd() * 0.02, data[q.o + 2], 1);
    }
    p.gauss.forEach((g, gi) => {
      const c = Math.cos(g.a), sn = Math.sin(g.a);
      for (let j = 0; j < (gcounts[gi] ?? 0); j++) {
        const x = gauss() * g.s[0] * k, y = gauss() * g.s[1] * k, z = gauss() * g.s[2] * k;
        const wx = c * x - sn * z, wz = sn * x + c * z; // (out of the gaussian's frame, the march's turn undone)
        const w = 0.85 + rnd() * 0.15;
        this.addStar(idx, wx, y, wz, [1.0, 0.7 + rnd() * 0.14, 0.42 + rnd() * 0.14].map((v) => v * w), 0.18 + 0.55 * rnd() ** 3, 0.02 + rnd() * 0.01, dustAt(wx, wz), rnd() < 0.08 ? 1 : 0);
      }
    });
  }

  // The Magellanic Bridge between the clouds and the Stream trailing from them under the Milky Way: thin gas and a
  // few young stars, faint
  buildStream() {
    const idx = G.stream;
    const bridge = new THREE.QuadraticBezierCurve3(LMC.clone(), LMC.clone().lerp(SMC, 0.5).add(V(1.5, -1.2, -0.5)), SMC.clone());
    const stream = new THREE.CatmullRomCurve3([SMC.clone(), V(4, -14, 26), V(14, -16.5, 17), V(21, -17, 5), V(22, -16, -8), V(17, -14, -18)]);
    const lay = (curve, n, spread, I) => {
      for (let i = 0; i < n; i++) {
        const t = rnd(), p = curve.getPoint(t), sp = spread * (0.6 + 0.8 * Math.sin(t * 9.0 + 1.3) ** 2);
        p.add(V(gauss() * sp, gauss() * sp * 0.6, gauss() * sp));
        // (the gas many faint soft points, so it's a wisp and not a trail of dots)
        const gas = rnd() < 0.8;
        this.addStar(idx, p.x, p.y, p.z, gas ? [0.55, 0.62, 1.0] : [0.7, 0.8, 1.0], gas ? I * 0.011 : I, gas ? 0.5 + rnd() * 0.7 : 0.022, 0, gas ? 3 : rnd() < 0.15 ? 1 : 0);
      }
    };
    lay(bridge, 3000, 0.7, 0.8);
    lay(stream, 6000, 1.2, 0.4);
  }

  buildStars() {
    const st = this.stars, geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(st.pos, 3));
    geo.setAttribute('aCol', new THREE.Float32BufferAttribute(st.col, 3));
    geo.setAttribute('aInfo', new THREE.Float32BufferAttribute(st.info, 4));
    geo.setAttribute('aLife', new THREE.Float32BufferAttribute(st.life, 4));
    geo.boundingSphere = new THREE.Sphere(V(0, 0, 0), 1e5);
    this.starCount = st.pos.length / 3;
    this.stars = null;
    this.starMat = new THREE.ShaderMaterial({
      uniforms: { ...this.field.uniforms, ...this.waveU, ...this.galU, uProj: { value: 900 }, uTime: this.time },
      vertexShader: STAR_VERT, fragmentShader: STAR_FRAG,
      transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(geo, this.starMat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 3;
    this.scene.add(this.points);
  }

  // ------------------------------------------------------------------------------------------- far away
  // The atlas: each cell's layers marched into it (a disc's map baked first, at 512), then mipmapped
  bakeAtlas() {
    const r = this.engine.renderer, SIZE = 2048, CELL = 512;
    // (mipmapped from the start: a target's storage is made with the levels it asks for then, and three makes them again
    // after each draw into it)
    const atlas = new THREE.WebGLRenderTarget(SIZE, SIZE, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true });
    const mk = (disc) => new THREE.ShaderMaterial({
      uniforms: { ...this.marchUniforms(SPIRAL, CANON, null, 21, 512), uIncl: { value: 0 }, uImgR: { value: 24 }, uCell: { value: CELL }, uXf: { value: new THREE.Vector4(0, 0, 1, 0) } },
      defines: { DISC: disc ? 1 : 0 }, vertexShader: QUAD_VERT, fragmentShader: IMAGE_FRAG, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const imgDisc = mk(true), imgBulge = mk(false);
    const tail = new THREE.ShaderMaterial({
      uniforms: { uTa: { value: new THREE.Vector4() }, uTb: { value: new THREE.Vector4() }, uTCol: { value: new THREE.Color() }, uTSeed: { value: 0 } },
      vertexShader: QUAD_VERT, fragmentShader: TAIL_FRAG, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    r.setRenderTarget(atlas);
    r.clear();
    r.autoClear = false;
    FAR_CELLS.forEach((layers, ci) => {
      const cx = ci % 4, cy = Math.floor(ci / 4);
      for (const L of layers) {
        let mat, layerMap = null;
        if (L.tail) {
          mat = tail;
          tail.uniforms.uTa.value.set(L.tail[0], L.tail[1], L.tail[4], L.tail[5]);
          tail.uniforms.uTb.value.set(L.tail[2], L.tail[3], L.tail[6], L.tail[7] * 6);
          tail.uniforms.uTCol.value.setRGB(...L.col);
          tail.uniforms.uTSeed.value = ci * 3.7 + L.tail[0];
        } else {
          const p = { ...SPIRAL, ...L.p };
          p.gauss = p.gauss.map((g) => ({ ...g, A: g.A * 0.42 })); // (the cells' bulges were written brighter than the discs' new gains)
          mat = p.elliptical ? imgBulge : imgDisc;
          const u = this.marchUniforms(p, CANON, null, 21, 512);
          if (!p.elliptical) {
            layerMap = this.bakeMap(p, 512, { ext: 21 });
            u.uMap.value = layerMap.texture;
          }
          for (const key of Object.keys(u)) mat.uniforms[key].value = u[key].value;
          mat.uniforms.uIncl.value = L.incl * D;
          mat.uniforms.uXf.value.fromArray(L.xf ?? [0, 0, 1, 0]);
        }
        atlas.viewport.set(cx * CELL, cy * CELL, CELL, CELL);
        atlas.scissor.copy(atlas.viewport);
        atlas.scissorTest = true;
        r.setRenderTarget(atlas);
        this.quad.material = mat;
        this.quad.render(r);
        layerMap?.dispose();
      }
    });
    atlas.viewport.set(0, 0, SIZE, SIZE);
    atlas.scissorTest = false;
    r.autoClear = this.saved.auto;
    r.setRenderTarget(this.saved.target);
    imgDisc.dispose(); imgBulge.dispose(); tail.dispose();
    return atlas;
  }

  // Forty galaxies 150 to 450 m out, every way but where Andromeda and Triangulum are
  buildFar() {
    seed = 4242;
    this.atlas = this.bakeAtlas();
    const N = 40, total = CELL_WEIGHTS.reduce((a, b) => a + b, 0);
    const geo = new THREE.InstancedBufferGeometry();
    const plane = new THREE.PlaneGeometry(1, 1);
    geo.index = plane.index;
    geo.setAttribute('position', plane.getAttribute('position'));
    const a = { aCenter: [], aAxis: [], aTint: [], aSize: [], aCell: [], aSeed: [], aState: [] };
    const avoid = [ANDROMEDA.clone().normalize(), TRIANGULUM.clone().normalize()];
    const used = new Set();
    this.far = [];
    for (let i = 0; i < N; i++) {
      let dir;
      for (let tries = 0; tries < 50; tries++) {
        dir = V(gauss(), gauss() * 0.8, gauss()).normalize();
        if (avoid.every((v) => v.dot(dir) < 0.9) && this.far.every((f) => f.dir.dot(dir) < 0.985)) break;
      }
      // (every kind once, the rest by weight)
      let cell = i < FAR_CELLS.length ? i : 0;
      if (i >= FAR_CELLS.length) { let u = rnd() * total; while (u > CELL_WEIGHTS[cell]) u -= CELL_WEIGHTS[cell++]; cell = Math.min(cell, FAR_CELLS.length - 1); }
      used.add(cell);
      const dist = 150 + 300 * rnd() ** 0.8, R = (3 + 15 * rnd() ** 1.6) * (cell >= 11 && cell !== 14 ? 1.6 : 1);
      const at = dir.clone().multiplyScalar(dist);
      const axis = V(gauss(), gauss(), gauss()).normalize();
      const warm = rnd(), b = (0.6 + 0.5 * rnd()) * (1 - 0.3 * (dist - 150) / 300);
      a.aCenter.push(at.x, at.y, at.z);
      a.aAxis.push(axis.x, axis.y, axis.z);
      a.aTint.push(...[mix(0.92, 1.06, warm), mix(0.96, 1.0, warm), mix(1.06, 0.9, warm)].map((v) => v * b));
      a.aSize.push(R * (24 / CANON));
      a.aCell.push(cell);
      a.aSeed.push(rnd() * 50);
      a.aState.push(0, 0);
      this.far.push({ dir, at, R, cell });
    }
    for (const [k, v] of Object.entries(a)) {
      const size = { aCenter: 3, aAxis: 3, aTint: 3, aState: 2 }[k] ?? 1;
      const attr = new THREE.InstancedBufferAttribute(new Float32Array(v), size);
      if (k === 'aState') attr.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute(k, attr);
    }
    geo.instanceCount = N;
    geo.boundingSphere = new THREE.Sphere(V(0, 0, 0), 1e5);
    this.farState = geo.getAttribute('aState');
    const mat = new THREE.ShaderMaterial({
      uniforms: { ...this.field.uniforms, ...this.waveU, uAtlas: { value: this.atlas.texture } },
      vertexShader: FAR_VERT, fragmentShader: FAR_FRAG,
      transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending,
    });
    this.farMesh = new THREE.Mesh(geo, mat);
    this.farMesh.frustumCulled = false;
    this.farMesh.renderOrder = 1;
    this.scene.add(this.farMesh);
  }

  // The cosmic web: nodes 600 to 1500 m out joined to their nearest neighbours by sagging threads, each a loose
  // stream of faint soft points thickening into the nodes; and behind all of it, very far galaxies as specks
  buildWeb() {
    seed = 9191;
    const pos = [], col = [], info = [];
    const nodes = [];
    for (let i = 0; i < 46; i++) nodes.push(V(gauss(), gauss() * 0.85, gauss()).normalize().multiplyScalar(600 + 900 * rnd()));
    const put = (p, c, size, I) => { pos.push(p.x, p.y, p.z); col.push(...c); info.push(size, I, rnd()); };
    const tint = () => (rnd() < 0.7 ? [0.5 + rnd() * 0.15, 0.55 + rnd() * 0.15, 1.0] : [0.85, 0.62 + rnd() * 0.1, 1.0]);
    const links = new Set();
    nodes.forEach((a, i) => {
      const near = nodes.map((b, j) => ({ j, d: a.distanceTo(b) })).filter((e) => e.j !== i).sort((x, y) => x.d - y.d).slice(0, 3);
      for (const { j, d } of near) {
        const key = i < j ? `${i}-${j}` : `${j}-${i}`;
        if (links.has(key) || d > 760) continue;
        links.add(key);
        const b = nodes[j], mid = a.clone().lerp(b, 0.5).add(V(gauss(), gauss(), gauss()).multiplyScalar(d * 0.18));
        const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
        const n = Math.round(d * 1.4), w = 4 + rnd() * 7;
        for (let k = 0; k < n; k++) {
          const t = rnd(), p = curve.getPoint(t), sp = w * (0.5 + 0.8 * Math.sin(t * Math.PI) ** 0.5);
          p.add(V(gauss(), gauss(), gauss()).multiplyScalar(sp));
          put(p, tint(), 9 + rnd() * 14, 0.0022 + 0.004 * rnd() ** 2);
        }
      }
    });
    for (const a of nodes) {
      for (let k = 0; k < 220; k++) {
        const p = a.clone().add(V(gauss(), gauss(), gauss()).multiplyScalar(8 + rnd() * 20));
        put(p, tint(), 10 + rnd() * 14, 0.004 + 0.007 * rnd() ** 2);
      }
    }
    // the very far galaxies: specks, warm and white, a few blue, clustered a little toward the nodes
    for (let i = 0; i < 9000; i++) {
      const toward = rnd() < 0.35 ? nodes[(rnd() * nodes.length) | 0] : null;
      const d = (toward ? toward.clone().normalize().add(V(gauss(), gauss(), gauss()).multiplyScalar(0.06)) : V(gauss(), gauss(), gauss())).normalize();
      const p = d.multiplyScalar(1650 + 500 * rnd()), w = rnd();
      const c = w < 0.55 ? [1.0, 0.85, 0.66] : w < 0.85 ? [1.0, 0.95, 0.88] : [0.72, 0.82, 1.0];
      put(p, c, 1.6 + 2.6 * rnd() ** 2, 0.25 + 0.5 * rnd() ** 2);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('aCol', new THREE.Float32BufferAttribute(col, 3));
    geo.setAttribute('aInfo', new THREE.Float32BufferAttribute(info, 3));
    geo.boundingSphere = new THREE.Sphere(V(0, 0, 0), 1e5);
    this.webState = new THREE.Vector4();
    this.webMat = new THREE.ShaderMaterial({
      uniforms: { ...this.waveU, uState: { value: this.webState }, uProj: { value: 900 } },
      vertexShader: WEB_VERT, fragmentShader: STAR_FRAG,
      transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending,
    });
    this.web = new THREE.Points(geo, this.webMat);
    this.web.frustumCulled = false;
    this.web.renderOrder = 0;
    this.scene.add(this.web);
  }

  buildSol() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([SOL.x, SOL.y, SOL.z], 3));
    geo.boundingSphere = new THREE.Sphere(SOL.clone(), 1);
    this.solMat = new THREE.ShaderMaterial({
      uniforms: { ...this.field.uniforms, uProj: { value: 900 }, uTime: this.time, uState: { value: this.galaxies.milkyway.state } },
      vertexShader: SOL_VERT, fragmentShader: SOL_FRAG,
      transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending,
    });
    this.solPoint = new THREE.Points(geo, this.solMat);
    this.solPoint.renderOrder = 4;
    this.galaxies.milkyway.group.add(this.solPoint);
  }

  disposeBake() {
    const r = this.engine.renderer;
    r.setClearColor(this.saved.clear, this.saved.alpha);
    r.autoClear = this.saved.auto;
    r.setRenderTarget(this.saved.target);
    this.bakeMat.dispose();
    this.quad.dispose();
    // (the far pictures' maps were only for their bakes; the galaxies' own are kept for their glow)
    const keep = new Set(Object.values(this.galaxies).map((g) => g.map).filter(Boolean));
    for (const t of this.temps) if (!keep.has(t)) t.dispose();
    this.temps = [...keep];
  }

  // ------------------------------------------------------------------------------------------- the story's
  // Where the Sun is now (it turns with the Milky Way)
  sol(out = new THREE.Vector3()) {
    const g = this.galaxies.milkyway.group;
    g.updateMatrixWorld(true);
    return out.copy(SOL).applyMatrix4(g.matrixWorld);
  }

  // a galaxy's centre in the world
  center(name, out = new THREE.Vector3()) { return out.copy(this.galaxies[name]?.group.position ?? V(0, 0, 0)); }

  // A galaxy put out by death (k 0 to 1: 1 is dark), or lit past itself by life. `name`: 'milkyway', 'andromeda',
  // 'm32', 'm110', 'triangulum', 'lmc', 'smc', 'stream', 'magellanic' (both clouds and the stream), 'local' (every
  // galaxy near), 'far' (the forty far ones) or 'far:i' one of them, 'web' (the cosmic web and the far specks), 'all'.
  dim(name, k) { this.setState(name, 0, k); }
  bloom(name, k) { this.setState(name, 1, k); }
  setState(name, which, k) {
    const near = ['milkyway', 'andromeda', 'm32', 'm110', 'triangulum', 'lmc', 'smc', 'stream'];
    const names = name === 'all' ? [...near, 'far', 'web'] : name === 'local' ? near : name === 'magellanic' ? ['lmc', 'smc', 'stream'] : [name];
    for (const n of names) {
      if (n === 'web') this.webState.setComponent(which, k);
      else if (n === 'far' || n.startsWith('far:')) {
        const only = n === 'far' ? null : Number(n.slice(4));
        for (let i = 0; i < this.far.length; i++) if (only == null || only === i) this.farState.setComponent(i, which, k);
        this.farState.needsUpdate = true;
      } else if (this.galaxies[n]) this.galaxies[n].state.setComponent(which, k);
    }
  }

  // The life wave: a ring of light out from `at` to `r` metres, `speed` metres a second, relighting what death put
  // out as it passes (the field's death undone behind it; when it's done the field and every galaxy's dimming are
  // cleared). Resolves when it's reached `r`. (Take death's sources off first, or they put it out again.)
  // It grows with its radius (`speed` m/s to begin with, faster by `growth` of its radius a second), so it takes the
  // Milky Way in a few seconds and the far universe in ten more; its ring widens as it goes.
  wave(at, r = 2200, { speed = 4, growth = 0.35, width = 1.2, strength = 1 } = {}) {
    this.waveRun?.done?.();
    const run = (this.waveRun = { at: at.clone(), r, speed, growth, width, cur: 0, done: null, fade: 0 });
    this.waveU.uWave.value.set(at.x, at.y, at.z, 0);
    this.waveU.uWaveP.value.set(width, strength, 3, 1);
    return new Promise((res) => { run.done = res; });
  }

  updateWave(dt) {
    const w = this.waveRun, P = this.waveU.uWaveP.value;
    if (!w) return;
    if (w.cur < w.r) {
      w.cur = Math.min(w.r, w.cur + (w.speed + w.growth * w.cur) * dt);
      this.waveU.uWave.value.w = w.cur;
      P.x = w.width + 0.1 * w.cur;
      P.z = 3 + 0.35 * w.cur;
      if (w.cur >= w.r) {
        this.field.reset(0, 0);
        this.setState('all', 0, 0);
        w.done?.();
        w.done = null;
      }
    } else {
      // (the field's reset is in; the afterglow fades)
      w.fade += dt;
      P.w = Math.max(0, 1 - w.fade / 2.5);
      if (P.w <= 0) { this.waveRun = null; this.waveU.uWave.value.w = -1e4; }
    }
  }

  anyState() {
    for (const v of this.galU.uGalState.value) if (v.x > 0 || v.y > 0) return true;
    if (this.webState.x > 0 || this.webState.y > 0) return true;
    const a = this.farState.array;
    for (let i = 0; i < a.length; i++) if (a[i] > 0) return true;
    return false;
  }

  // nowhere to land: the ring keeps him flying
  airBounds() {
    return { ground: () => -1e5, floor: () => -1e5, canLand: () => false, center: V(0, 0, 0), radius: 1e5, ceiling: 1e5 };
  }

  // ------------------------------------------------------------------------------------------- each frame
  update(dt, t, camera, renderer) {
    this.physics.step(dt);
    if (this.field.sources.some((src) => src.on)) this.fieldUsed = true;
    this.field.update(dt);
    this.time.value = t;
    this.updateWave(dt);
    this.waveU.uLive.value = this.fieldUsed || this.waveRun || this.anyState() ? 1 : 0;
    const r = renderer ?? this.engine.renderer;
    const h = r.getDrawingBufferSize(_v2).y;
    const proj = h / (2 * Math.tan((camera.fov * D) / 2));
    this.starMat.uniforms.uProj.value = this.webMat.uniforms.uProj.value = this.solMat.uniforms.uProj.value = proj;
    const cam = camera.position;
    for (const gal of Object.values(this.galaxies)) {
      const g = gal.group;
      if (gal.spin) g.quaternion.multiply(_q.setFromAxisAngle(_up, gal === this.galaxies.milkyway ? this.spin * dt : gal.spin * dt));
      g.updateMatrixWorld(true);
      this.galU.uGal.value[gal.index].copy(g.matrixWorld);
      const local = _c.copy(cam).applyMatrix4(_m.copy(g.matrixWorld).invert());
      this.galU.uGalCam.value[gal.index].set(local.x, local.y, local.z, gal.dustSig ?? 0.1);
      // (all of them within four of its radii, down to an eighth from far off)
      this.galU.uGalKeep.value[gal.index] = gal.group.parent ? THREE.MathUtils.clamp((4 * gal.R) / Math.max(1, local.length()), 0.12, 1) : 1;
      const hz = gal.haze;
      if (hz) {
        const u = hz.mat.uniforms;
        u.uCam.value.copy(local);
        u.uModel.value.copy(g.matrixWorld);
        u.uPix.value = 1 / proj;
        const rr = Math.hypot(local.x, local.z);
        u.uInside.value = rr < hz.Rm && Math.abs(local.y) < hz.yAt(rr) + 0.03 ? 1 : 0;
      }
    }
    // the galaxy's own light on the fighters goes with its stars: out where death has the core, brighter with life
    const f = this.field.at(0, 0, _f), st = this.galaxies.milkyway.state;
    const dead = Math.max(f.death, st.x), live = Math.max(f.life, st.y);
    const k = (1 - THREE.MathUtils.smoothstep(dead, 0.1, 0.8)) * (1 + 0.8 * live);
    this.core.intensity = this.lightBase.core * k;
    this.discLight.intensity = this.lightBase.disc * k;
    this.discLight.position.set(0, cam.y > 0 ? -100 : 100, 0);
    for (const u of this.updaters) u(dt, t);
  }

  dispose() {
    this.physics.dispose();
    this.field.dispose();
    this.atlas?.dispose();
    for (const t of this.temps) t.dispose();
    this.blank?.dispose();
    this.scene.traverse((o) => { if (o.isMesh || o.isPoints) { o.geometry?.dispose(); o.material?.dispose(); } });
  }
}

const _v2 = new THREE.Vector2(), _q = new THREE.Quaternion(), _up = new THREE.Vector3(0, 1, 0), _c = new THREE.Vector3(), _m = new THREE.Matrix4(), _f = { death: 0, life: 0 };
