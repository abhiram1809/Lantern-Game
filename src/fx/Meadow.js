// The grass and the flowers of a stretch of ground, as Part Ten's death and life take them (fx/Field.js; the user's ask,
// 2026-12-11: "grass and flowers like dying, colour flooding back"). Two instanced draws: clumps of blades, and flowers
// (a stem, a head of petals, a centre). Each reads the field where it stands, in its vertex shader: under death the blades
// go to straw and then to char and lie down, the flowers close, droop on their stems and shrivel dark; under life the
// blades stand taller and greener and the flowers open (at night they're half shut) and glow a little, and the dormant
// ones (in the street's cracks, on the pavement, everywhere a flower can't be now) push up out of the ground. The wind
// moves what's alive. Nothing casts a shadow; everything takes the scene's light.
import * as THREE from 'three';
import { FIELD_GLSL } from './Field.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

// the flowers' colours: the spectrum's seven and white (each patch one kind)
const FLOWER_COLOURS = [[0.95, 0.92, 0.85], [1.0, 0.78, 0.12], [0.92, 0.16, 0.08], [1.0, 0.42, 0.06], [0.22, 0.42, 1.0], [0.36, 0.22, 0.85], [0.68, 0.24, 0.9], [0.98, 0.98, 0.96], [0.98, 0.55, 0.7]];

function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }

// a clump of blades: each a tapered strip of three segments, `aBlade` = (how far up it, its bend's direction, its own seed)
function clumpGeometry(blades = 6, seed = 3) {
  const r = rng(seed), pos = [], nrm = [], bl = [], idx = [];
  for (let b = 0; b < blades; b++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 0.19, ox = Math.cos(a) * d, oz = Math.sin(a) * d;
    const h = 0.45 + r() * 0.55, w = 0.008 + r() * 0.007, face = r() * Math.PI, bend = r() * Math.PI * 2, own = r();
    const fx = Math.cos(face), fz = Math.sin(face);
    const base = pos.length / 3;
    for (const t of [0, 0.5]) {
      const ww = w * (1 - t * 0.7);
      for (const s of [-1, 1]) { pos.push(ox + fx * ww * s, t * h, oz + fz * ww * s); bl.push(t, bend, own); nrm.push(-fz * 0.35, 1, fx * 0.35); }
    }
    pos.push(ox, h, oz); bl.push(1, bend, own); nrm.push(0, 1, 0);
    idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2, base + 2, base + 3, base + 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('aBlade', new THREE.Float32BufferAttribute(bl, 3));
  g.setIndex(idx);
  g.boundingSphere = new THREE.Sphere(V(0, 0.4, 0), 1.2);
  return g;
}

// a flower: its stem a thin strip up to 1 (scaled per flower), its leaves along it, its petals laid out about the head's
// centre (the shader turns them to close them and carries the head on the stem's tip), a centre. Two kinds, a draw each: a
// daisy (fourteen narrow petals, a domed gold centre) and a cup (five broad petals curved up, a dark eye). `aPart` = (0 stem,
// 1 petal, 2 centre, 3 leaf; how far along the stem it is (a leaf: where it's joined); the piece's angle), `aSub` = (how far
// along the piece, how far across it, -1 to 1)
const KINDS = {
  daisy: { petals: 14, len: 0.03, wid: 0.0062, rise: 0.003, cup: 0.0012, profile: [0.4, 0.85, 1, 1, 0.9, 0.5], centre: 0.0085, dome: 0.0048 },
  cup: { petals: 5, len: 0.033, wid: 0.0235, rise: 0.011, cup: 0.0045, profile: [0.22, 0.62, 0.92, 1, 0.92, 0.62], centre: 0.0068, dome: 0.003 },
};
const ALONG = [0, 0.2, 0.45, 0.7, 0.88, 1];
function flowerGeometry(kind) {
  const K = KINDS[kind];
  const pos = [], nrm = [], part = [], sub = [], idx = [];
  const add = (p, n, a, b) => { pos.push(...p); nrm.push(...n); part.push(...a); sub.push(...b); return pos.length / 3 - 1; };
  // a strip of rows (each row three vertices: left, middle, right) joined into quads
  const strip = (rows) => { for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j < 2; j++) { const a = rows[i][j], b = rows[i][j + 1], c = rows[i + 1][j], d = rows[i + 1][j + 1]; idx.push(a, c, b, b, c, d); } };
  // the stem: two crossed strips, tapering
  for (const [fx, fz] of [[1, 0], [0, 1]]) {
    const rows = [];
    for (const t of [0, 0.25, 0.5, 0.75, 1]) { const w = 0.0034 - 0.0016 * t; rows.push([-1, 0, 1].map((sd) => add([fx * w * sd, t, fz * w * sd], [-fz, 0.3, fx], [0, t, 0], [t, sd]))); }
    strip(rows);
  }
  // the leaves: two low on the stem (long, from near its foot) and one higher; each a lance arching out and down, folded
  // a little along its rib
  for (const [t, a, L, W] of [[0.03, 0.3, 0.075, 0.0105], [0.05, 2.9, 0.066, 0.0095], [0.34, 4.6, 0.046, 0.0075]]) {
    const c = Math.cos(a), s = Math.sin(a), px = -s, pz = c;
    const rows = ALONG.map((u, i) => {
      const w = W * [0.18, 0.75, 1, 0.78, 0.42, 0.04][i], r = L * u, y = L * (0.55 * u - 0.62 * u * u);
      return [-1, 0, 1].map((sd) => add([c * r + px * w * sd, y + Math.abs(sd) * 0.0024, s * r + pz * w * sd], [-c * 0.2, 1, -s * 0.2], [3, t, a], [u, sd]));
    });
    strip(rows);
  }
  // the petals: each a blade from the centre out, its tip and its edges curved up a little (more for a cup)
  for (let i = 0; i < K.petals; i++) {
    const a = (i / K.petals) * Math.PI * 2 + (kind === 'daisy' ? (i % 2) * 0.07 : 0), c = Math.cos(a), s = Math.sin(a), px = -s, pz = c;
    const own = 0.9 + 0.2 * ((i * 7) % 5) / 4;
    const rows = ALONG.map((u, j) => {
      const r = 0.003 + K.len * own * u, w = K.wid * K.profile[j] * (kind === 'cup' ? 1 : own), y = K.rise * u * u;
      return [-1, 0, 1].map((sd) => add([c * r + px * w * sd, y + K.cup * sd * sd * u + (i % 2) * 0.0007, s * r + pz * w * sd], [-c * K.rise * 30 * u, 1, -s * K.rise * 30 * u], [1, u, a], [u, sd]));
    });
    strip(rows);
  }
  // the centre: a dome in two rings
  const c0 = add([0, K.dome, 0], [0, 1, 0], [2, 0, 0], [0, 0]);
  const rings = [0.55, 1].map((rr) => { const ring = []; for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; ring.push(add([Math.cos(a) * K.centre * rr, K.dome * (1 - rr * rr) + 0.001, Math.sin(a) * K.centre * rr], [Math.cos(a) * rr, 1, Math.sin(a) * rr], [2, rr, a], [rr, 0])); } return ring; });
  for (let i = 0; i < 10; i++) { const j = (i + 1) % 10; idx.push(c0, rings[0][j], rings[0][i], rings[0][i], rings[0][j], rings[1][i], rings[0][j], rings[1][j], rings[1][i]); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 3));
  g.setAttribute('aSub', new THREE.Float32BufferAttribute(sub, 2));
  g.setIndex(idx);
  g.boundingSphere = new THREE.Sphere(V(0, 0.4, 0), 1.0);
  return g;
}
// which kind each colour grows as: the creams, golds, whites and violets as daisies (asters), the reds, oranges, blues and
// pinks as cups (poppies, flax, cosmos)
const CUP_KIND = [false, false, true, true, true, true, false, false, true];

export class Meadow {
  // `areas`: [{ x0, x1, z0, z1, grass (clumps a square metre), flowers (a square metre), dormant (flowers that only grow
  // with life, a square metre), avoid (its own) }]; `avoid(x, z)` true where nothing grows (paths, walls); `groundAt(x, z)`
  // its height
  constructor({ field, areas, avoid = () => false, groundAt = () => 0, seed = 11, height = 0.2 }) {
    this.field = field;
    this.time = { value: 0 };
    this.group = new THREE.Group();
    const r = rng(seed);
    // ---- the grass
    const clumps = [];
    for (const a of areas) {
      const n = Math.round((a.x1 - a.x0) * (a.z1 - a.z0) * (a.grass ?? 0));
      for (let i = 0; i < n; i++) {
        const x = a.x0 + r() * (a.x1 - a.x0), z = a.z0 + r() * (a.z1 - a.z0);
        if ((a.avoid ?? avoid)(x, z)) continue;
        clumps.push([x, groundAt(x, z), z, r() * Math.PI * 2, (0.7 + r() * 0.6) * height * (a.tall ?? 1), r()]);
      }
    }
    const fu = field?.uniforms ?? { uField: { value: null }, uFieldRect: { value: new THREE.Vector4(0, 0, 1, 0) } };
    const grassMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0, side: THREE.DoubleSide });
    grassMat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, fu, { uTime: this.time });
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>
          ${FIELD_GLSL}
          attribute vec3 aBlade; attribute float aSeed; uniform float uTime;
          varying vec3 vG; varying float vSeed;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vec3 gBase = vec3(0.0);
          #ifdef USE_INSTANCING
            gBase = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
          #endif
          vec2 gF = fieldAt(gBase.xz);
          float gD = gF.x, gL = gF.y, gH = aBlade.x;
          // (death: shorter and lying down, each blade its own way; life: taller and upright)
          transformed.y *= mix(1.0, 0.7, gD) * (1.0 + 0.3 * gL);
          vec2 gDir = vec2(cos(aBlade.y), sin(aBlade.y));
          float gBend = (0.1 + 0.22 * aBlade.z) * (1.0 - 0.6 * gL) + gD * (1.15 + 0.3 * aBlade.z);
          float gA = gBend * gH;
          float gY = transformed.y;
          transformed.xz += gDir * gY * sin(gA);
          transformed.y = gY * cos(gA);
          vG = vec3(gD, gL, gH);
          vSeed = aSeed + aBlade.z * 0.37;`)
        .replace('#include <project_vertex>', `
          vec4 mvPosition = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            mvPosition = instanceMatrix * mvPosition;
          #endif
          float gW = (1.0 - gD) * gH * gH * (0.045 + 0.03 * gL);
          mvPosition.x += gW * sin(uTime * 1.6 + gBase.x * 0.45 + gBase.z * 0.3);
          mvPosition.z += gW * 0.6 * sin(uTime * 1.3 + gBase.x * 0.3 - gBase.z * 0.5);
          mvPosition = modelViewMatrix * mvPosition;
          gl_Position = projectionMatrix * mvPosition;`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vG; varying float vSeed;')
        .replace('#include <color_fragment>', `#include <color_fragment>
          {
            float d = vG.x, l = vG.y, h = vG.z, sd = fract(vSeed * 7.31);
            vec3 root = vec3(0.018, 0.034, 0.012), tip = mix(vec3(0.07, 0.12, 0.035), vec3(0.1, 0.14, 0.045), sd) * (0.85 + 0.3 * fract(sd * 13.7));
            vec3 c = mix(root, tip, smoothstep(0.0, 1.0, h));
            // (life: a deeper, brighter green, the tips catching gold)
            c = mix(c, mix(vec3(0.04, 0.14, 0.025), vec3(0.2, 0.32, 0.07), h), l);
            // (death: to straw, then to char)
            vec3 straw = mix(vec3(0.12, 0.09, 0.04), vec3(0.32, 0.26, 0.13), h) * (0.8 + 0.4 * sd);
            vec3 charr = vec3(0.025, 0.024, 0.026) + vec3(0.05) * h * sd;
            c = mix(c, straw, smoothstep(0.05, 0.45, d));
            c = mix(c, charr, smoothstep(0.45, 0.95, d));
            diffuseColor.rgb = c;
          }`);
    };
    const cg = clumpGeometry(13, seed);
    const seeds = new Float32Array(clumps.length);
    const grass = new THREE.InstancedMesh(cg, grassMat, Math.max(1, clumps.length));
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = V(1, 1, 1), p = V(0, 0, 0), UP = V(0, 1, 0);
    clumps.forEach(([x, y, z, yaw, h, sd], i) => { q.setFromAxisAngle(UP, yaw); s.set(1, h, 1); p.set(x, y, z); m.compose(p, q, s); grass.setMatrixAt(i, m); seeds[i] = sd; });
    grass.count = clumps.length;
    cg.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 1));
    grass.receiveShadow = true;
    grass.castShadow = false;
    grass.frustumCulled = false; // (spread over the whole ground: its bounds are its clump's)
    this.grass = grass;
    this.group.add(grass);
    // ---- the flowers: in patches of one kind, and the dormant ones
    const flowers = [];
    for (const a of areas) {
      const area = (a.x1 - a.x0) * (a.z1 - a.z0);
      const patches = Math.round(area * (a.flowers ?? 0) / 8);
      for (let i = 0; i < patches; i++) {
        const cx = a.x0 + r() * (a.x1 - a.x0), cz = a.z0 + r() * (a.z1 - a.z0), kind = Math.floor(r() * FLOWER_COLOURS.length), n = 4 + Math.floor(r() * 9), spread = 0.3 + r() * 0.6;
        for (let j = 0; j < n; j++) {
          const x = cx + (r() - 0.5) * spread * 2, z = cz + (r() - 0.5) * spread * 2;
          if ((a.avoid ?? avoid)(x, z) || x < a.x0 || x > a.x1 || z < a.z0 || z > a.z1) continue;
          flowers.push([x, groundAt(x, z), z, r() * Math.PI * 2, 0.22 + r() * 0.26, kind, 0, r()]);
        }
      }
      const dn = Math.round(area * (a.dormant ?? 0));
      for (let i = 0; i < dn; i++) {
        const x = a.x0 + r() * (a.x1 - a.x0), z = a.z0 + r() * (a.z1 - a.z0);
        if ((a.avoid ?? avoid)(x, z)) continue;
        flowers.push([x, groundAt(x, z), z, r() * Math.PI * 2, 0.09 + r() * 0.17, Math.floor(r() * FLOWER_COLOURS.length), 0.15 + r() * 0.7, r()]);
      }
    }
    const flowerMat = (cup) => {
      const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.62, metalness: 0, side: THREE.DoubleSide, emissive: 0xffffff });
      mat.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, fu, { uTime: this.time });
        sh.defines = { ...(sh.defines ?? {}), FL_CUP: cup ? 1 : 0 };
        sh.vertexShader = sh.vertexShader
          .replace('#include <common>', `#include <common>
            ${FIELD_GLSL}
            attribute vec3 aPart; attribute vec2 aSub; attribute vec3 aCol; attribute vec3 aFl; uniform float uTime;
            varying vec3 vF; varying vec3 vCol; varying float vPart; varying vec2 vSub;
            // a point turned about an axis through the origin (Rodrigues)
            vec3 fTurn(vec3 v, vec3 k, float a) { float c = cos(a), s = sin(a); return v * c + cross(k, v) * s + k * dot(k, v) * (1.0 - c); }`)
          .replace('#include <begin_vertex>', `#include <begin_vertex>
            vec3 fBase = vec3(0.0);
            #ifdef USE_INSTANCING
              fBase = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
            #endif
            vec2 fF = fieldAt(fBase.xz);
            float fD = fF.x, fL = fF.y;
            // (a dormant flower is there only with life past its threshold: its stem comes up out of the ground with a bud on
            // it, then the bud opens)
            float fG0 = aFl.x > 0.0 ? smoothstep(aFl.x, aFl.x + 0.14, fL) : 1.0;
            float fG1 = aFl.x > 0.0 ? smoothstep(aFl.x + 0.08, aFl.x + 0.24, fL) : 1.0;
            // the stem's droop: a curve over in the flower's own x, more the deader it is
            float fDroop = 0.14 + 0.22 * aFl.y + fD * 1.75 - fL * 0.08;
            float fLen = aFl.z * fG0;
            float fT = aPart.x < 0.5 || aPart.x > 2.5 ? aPart.y : 1.0;
            // (the stem's point at fT along: an arc of angle fDroop * fT)
            float fA = fDroop * fT;
            float fRad = fLen / max(fDroop, 1e-3);
            vec3 tipPos = vec3((1.0 - cos(fA)) * fRad, sin(fA) * fRad, 0.0);
            if (fDroop < 1e-3) tipPos = vec3(0.0, fT * fLen, 0.0);
            if (aPart.x < 0.5) {
              // (the stem's width kept at its point)
              transformed = tipPos + vec3(0.0, 0.0, position.z) + vec3(position.x, 0.0, 0.0) * cos(fA);
            } else if (aPart.x > 2.5) {
              // a leaf: from its joint, lying lower the deader it is and shrivelling, standing up a little with life, turned as
              // the stem's turned there
              vec3 lp = position - vec3(0.0, 0.0, 0.0);
              vec3 laxis = vec3(-sin(aPart.z), 0.0, cos(aPart.z));
              lp = fTurn(lp, laxis, (0.18 * fL - 0.85 * fD) * (0.4 + aSub.x));
              lp *= (1.0 - 0.4 * fD) * fG0;
              transformed = tipPos + fTurn(lp, vec3(0.0, 0.0, 1.0), -fA);
            } else {
              // the head: its petals turned up to close (half shut at night and as a bud, open with life), hanging and
              // shrivelled with death, then carried on the stem's tip, turned as the stem's turned and a little more
              vec3 hp = position;
              float open = clamp(0.5 + 0.5 * fL, 0.0, 1.0) * fG1;
              if (aPart.x < 1.5) {
                vec3 axis = vec3(-sin(aPart.z), 0.0, cos(aPart.z));
                hp = fTurn(hp, axis, ((1.0 - open) * 1.25 - fD * 1.3) * (0.25 + aPart.y));
                hp *= 1.0 - 0.45 * fD;
              }
              hp *= (1.0 + 0.2 * fL) * mix(0.42, 1.0, fG1) * fG0;
              hp = fTurn(hp, vec3(0.0, 0.0, 1.0), -fDroop - 0.2 * aFl.y);
              transformed = tipPos + hp * (0.8 + 0.5 * aFl.y);
            }
            vF = vec3(fD, fL, aPart.y);
            vCol = aCol;
            vPart = aPart.x;
            vSub = aSub;`)
          .replace('#include <project_vertex>', `
            vec4 mvPosition = vec4(transformed, 1.0);
            #ifdef USE_INSTANCING
              mvPosition = instanceMatrix * mvPosition;
            #endif
            float fW = (1.0 - fD) * fT * 0.03;
            mvPosition.x += fW * sin(uTime * 1.5 + fBase.x * 0.5 + fBase.z * 0.27);
            mvPosition.z += fW * 0.6 * sin(uTime * 1.2 + fBase.x * 0.31 - fBase.z * 0.45);
            mvPosition = modelViewMatrix * mvPosition;
            gl_Position = projectionMatrix * mvPosition;`);
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vF; varying vec3 vCol; varying float vPart; varying vec2 vSub;')
          .replace('#include <color_fragment>', `#include <color_fragment>
            float fD = vF.x, fL = vF.y, fu = vSub.x, fs = vSub.y;
            vec3 fc;
            if (vPart < 0.5) fc = mix(vec3(0.03, 0.07, 0.02), vec3(0.07, 0.15, 0.04), fu) * (0.85 + 0.15 * (1.0 - abs(fs)));
            else if (vPart > 2.5) {
              // (a leaf: its rib lighter, its edges darker)
              fc = mix(vec3(0.035, 0.085, 0.022), vec3(0.06, 0.13, 0.035), fu) * (0.8 + 0.2 * (1.0 - abs(fs)));
              fc += vec3(0.03, 0.05, 0.015) * (1.0 - smoothstep(0.0, 0.18, abs(fs))) * (1.0 - fu);
            } else if (vPart < 1.5) {
              // (a petal: its own colour, deeper at its foot and lighter at its tip, veined along)
              fc = vCol * (0.55 + 0.45 * smoothstep(0.0, 0.5, fu));
              fc = mix(fc, min(vCol * 1.12 + 0.05, vec3(1.0)), smoothstep(0.6, 1.0, fu) * 0.45);
              fc *= 1.0 - 0.13 * (1.0 - smoothstep(0.0, 0.1, abs(fs))) - 0.07 * smoothstep(0.75, 1.0, abs(sin(fs * 6.5 + fu * 1.5)));
              #if FL_CUP == 1
                // (a cup's dark eye at the petals' feet)
                fc = mix(fc, vec3(0.025, 0.015, 0.03), (1.0 - smoothstep(0.1, 0.26, fu)) * 0.85);
              #endif
            } else {
              // (the centre: a daisy's gold dome, darker to its rim; a cup's dark knot ringed by its stamens' pollen)
              #if FL_CUP == 1
                fc = mix(vec3(0.02, 0.025, 0.02), vec3(0.42, 0.34, 0.08), smoothstep(0.6, 0.95, fu));
              #else
                fc = mix(vec3(0.62, 0.42, 0.05), vec3(0.36, 0.2, 0.02), smoothstep(0.2, 1.0, fu));
              #endif
            }
            vec3 fDead = vPart < 0.5 || vPart > 2.5 ? vec3(0.06, 0.05, 0.03) : vec3(0.05, 0.03, 0.025);
            fc = mix(fc, fDead, smoothstep(0.1, 0.85, fD));
            diffuseColor.rgb = fc;`)
          .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
            // (with life the petals glow a little, their own shading kept)
            totalEmissiveRadiance = vPart > 0.5 && vPart < 2.5 ? fc * 0.4 * fL * fL * (1.0 - fD) : vec3(0.0);`);
      };
      // (the two kinds' programs differ by their define: their shared hook's source alone would give both one program)
      mat.customProgramCacheKey = () => `meadow-flower-${cup ? 1 : 0}`;
      return mat;
    };
    this.flowers = [];
    for (const cup of [false, true]) {
      const mine = flowers.filter((f) => CUP_KIND[f[5]] === cup);
      const fg = flowerGeometry(cup ? 'cup' : 'daisy');
      const cols = new Float32Array(Math.max(1, mine.length) * 3), fl = new Float32Array(Math.max(1, mine.length) * 3);
      const fmesh = new THREE.InstancedMesh(fg, flowerMat(cup), Math.max(1, mine.length));
      mine.forEach(([x, y, z, yaw, h, kind, dormant, sd], i) => {
        q.setFromAxisAngle(UP, yaw); s.set(1, 1, 1); p.set(x, y, z); m.compose(p, q, s); fmesh.setMatrixAt(i, m);
        const c = FLOWER_COLOURS[kind], v = 0.85 + sd * 0.3;
        cols.set([c[0] * v, c[1] * v, c[2] * v], i * 3);
        fl.set([dormant, sd, h], i * 3);
      });
      fmesh.count = mine.length;
      fg.setAttribute('aCol', new THREE.InstancedBufferAttribute(cols, 3));
      fg.setAttribute('aFl', new THREE.InstancedBufferAttribute(fl, 3));
      fmesh.receiveShadow = true;
      fmesh.castShadow = false;
      fmesh.frustumCulled = false;
      this.flowers.push(fmesh);
      this.group.add(fmesh);
    }
    this.counts = { clumps: clumps.length, flowers: flowers.length };
  }

  update(dt) { this.time.value += dt; }

  dispose() { for (const o of [this.grass, ...this.flowers]) { o.geometry.dispose(); o.material.dispose(); } }
}
