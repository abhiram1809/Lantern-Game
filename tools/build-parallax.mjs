// Parallax, fear's entity (Part Eight): the user's model (assets/raw/Parallax.glb, 2026-11-25: a coiled gold body, a
// horned head with its jaws open, insect wings and two pairs of clawed arms; 90 rigid parts in 13 materials, 1.07 M
// triangles, no rig) cut into the pieces that move, each joined by what it's made of, for characters/Parallax.js:
//
//   body                                 the coil, its plates and barbs, the filaments (bent in the shader)
//   neck > jaw                           the head turns on its neck, the lower jaw on its hinge
//   wing_L, wing_R                       each about its root
//   armA_L > foreA_L > clawA_L (and _R)  the front pair: shoulder, elbow, wrist; armB_... the pair behind
//
// Each piece is a node at its joint (no turn: the model's own frame, 12.4 across, the head toward +Z, standing on
// y = 0), its mesh a child of it (where the quantization's scale and offset go). At most three materials a piece: the
// gold (one material, each part's colour in its vertices), the dark of the mouth and the eye sockets, and the eyes'
// light. Simplified to about `TRIS`, no tangents (three works them out), quantized (KHR_mesh_quantization).
// Left is the creature's own (+X: it faces +Z).
//
// The original is over the repo's 25 MB a file, so it's kept out of git: the tool works from a compressed copy of it
// (assets/raw/Parallax-meshopt.glb: the same triangles, quantized and meshopt-compressed), made again whenever the
// original is newer.
//
//   node tools/build-parallax.mjs        (DEBUG=1 lists each piece's parts and the joints)
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { quantize, meshopt, prune, dequantize } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { stat } from 'node:fs/promises';

const ORIGINAL = 'assets/raw/Parallax.glb', COPY = 'assets/raw/Parallax-meshopt.glb', OUT = 'public/models/parallax.glb';
const TRIS = 420000;
const DEBUG = !!process.env.DEBUG;
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });

// ---- the compressed copy
const mtime = async (p) => (await stat(p).catch(() => null))?.mtimeMs ?? 0;
if ((await mtime(ORIGINAL)) > (await mtime(COPY))) {
  const d = await io.read(ORIGINAL);
  for (const m of d.getRoot().listMeshes()) for (const p of m.listPrimitives()) p.setAttribute('TANGENT', null);
  await d.transform(prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 16, quantizeNormal: 12, quantizeTexcoord: 14 }));
  await io.write(COPY, d);
  console.log(`${COPY}: ${((await stat(COPY)).size / 1e6).toFixed(1)} MB (from ${((await stat(ORIGINAL)).size / 1e6).toFixed(1)})`);
}

// ---- the parts, in the model's frame
const src = await io.read(COPY);
await src.transform(dequantize());
const DARK = /Inner mouth|Orbital sockets/, GLOW = /amber eyes|White-hot iris/;
const BODY = /abdominal|chitin core|scutes|segment ribs|dorsal barbs|filaments/i;
const JAW = /^(Lower needle teeth|Continuous armored mandible|Raised lower golden lip|Lower gumline|Tapered chin spike|Mandible armor ridges|Dark tongue|Swept jaw hinge)/;
const WING = /wing ribs|wing veining|primary vanes|wing vein chitin|wing edge barbs/i;
const CLAW = /talons|claw fingers|knuckle plates|claw palm|palm armor seams|claw spines/i;
const LIMB = /limb exoskeleton|upper limb|limb segmentation|forearm|limb ridges|articulation nodes/i;
const mul = (m, x, y, z, w) => [m[0] * x + m[4] * y + m[8] * z + m[12] * w, m[1] * x + m[5] * y + m[9] * z + m[13] * w, m[2] * x + m[6] * y + m[10] * z + m[14] * w];
const parts = [];
for (const node of src.getRoot().listNodes()) {
  const mesh = node.getMesh();
  if (!mesh) continue;
  const M = node.getWorldMatrix(), name = node.getName();
  for (const prim of mesh.listPrimitives()) {
    const mat = prim.getMaterial(), mname = mat?.getName() ?? '';
    const pos = prim.getAttribute('POSITION'), nor = prim.getAttribute('NORMAL'), uv = prim.getAttribute('TEXCOORD_0'), idx = prim.getIndices();
    const n = pos.getCount(), P = new Float32Array(n * 3), N = new Float32Array(n * 3), T = new Float32Array(n * 2), e = [0, 0, 0];
    for (let i = 0; i < n; i++) {
      pos.getElement(i, e); P.set(mul(M, e[0], e[1], e[2], 1), i * 3);
      nor.getElement(i, e); const q = mul(M, e[0], e[1], e[2], 0), l = Math.hypot(...q) || 1; N.set([q[0] / l, q[1] / l, q[2] / l], i * 3);
      if (uv) { uv.getElement(i, e); T.set([e[0], e[1]], i * 2); }
    }
    const I = idx ? Uint32Array.from(idx.getArray()) : Uint32Array.from({ length: n }, (_, i) => i);
    const cls = DARK.test(mname) ? 'dark' : GLOW.test(mname) ? 'glow' : 'gold';
    const colour = cls === 'glow' ? mat.getEmissiveFactor() : mat.getBaseColorFactor().slice(0, 3);
    parts.push({ name, mname, cls, colour, P, N, T, I, pair: /\.001$/.test(name) ? 'B' : 'A' });
  }
}

// ---- the joints
const verts = (re, side = 0) => {
  const out = [];
  for (const p of parts) if (re.test(p.name)) for (let i = 0; i < p.P.length; i += 3) if (!side || Math.sign(p.P[i]) === side) out.push([p.P[i], p.P[i + 1], p.P[i + 2]]);
  return out;
};
const box = (vs) => { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const v of vs) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], v[k]); hi[k] = Math.max(hi[k], v[k]); } return { lo, hi }; };
// a limb part's two ends: along its longest axis (by power iteration), the mean of the 5% of points at each end
function ends(vs) {
  const c = [0, 1, 2].map((k) => vs.reduce((s, v) => s + v[k], 0) / vs.length);
  const C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (const v of vs) for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) C[a][b] += (v[a] - c[a]) * (v[b] - c[b]);
  let d = [1, 0.3, 0.2];
  for (let it = 0; it < 50; it++) { const nd = [0, 1, 2].map((a) => C[a][0] * d[0] + C[a][1] * d[1] + C[a][2] * d[2]); const l = Math.hypot(...nd); d = nd.map((x) => x / l); }
  const t = vs.map((v) => (v[0] - c[0]) * d[0] + (v[1] - c[1]) * d[1] + (v[2] - c[2]) * d[2]).sort((a, b) => a - b);
  const q = (f) => t[Math.floor(f * (t.length - 1))];
  const lo = vs.filter((v) => (v[0] - c[0]) * d[0] + (v[1] - c[1]) * d[1] + (v[2] - c[2]) * d[2] <= q(0.05)), hi = vs.filter((v) => (v[0] - c[0]) * d[0] + (v[1] - c[1]) * d[1] + (v[2] - c[2]) * d[2] >= q(0.95));
  const mean = (a) => [0, 1, 2].map((k) => a.reduce((s, v) => s + v[k], 0) / a.length);
  return [mean(lo), mean(hi)];
}
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const lerp = (a, b, k) => a.map((x, i) => x + (b[i] - x) * k);
const J = {};
for (const pair of ['A', 'B']) for (const side of [1, -1]) {
  const only = (re) => new RegExp(`${re.source}${pair === 'B' ? '\\.001$' : '(\\.002)?$'}`);
  const up = ends(verts(only(/^Muscular upper limb/), side)), fo = ends(verts(only(/^Angular forearm/), side));
  // the shoulder: the upper limb's end nearer the body's middle line; the elbow between it and the forearm's near
  // end; the wrist the forearm's other end
  const [sh, el0] = Math.abs(up[0][0]) < Math.abs(up[1][0]) ? up : [up[1], up[0]];
  const [fe, wr] = dist(fo[0], el0) < dist(fo[1], el0) ? fo : [fo[1], fo[0]];
  J[`${pair}${side > 0 ? 'L' : 'R'}`] = { shoulder: sh, elbow: lerp(el0, fe, 0.5), wrist: wr };
}
// the neck: behind the head where the lamellae meet the coil; the jaw's hinge at the top of its rear
const lam = box(verts(/^Neck lamellae/)), hingeB = box(verts(/^Swept jaw hinge/));
J.neck = [0, (lam.lo[1] + lam.hi[1]) / 2, lam.lo[2] + 0.05];
J.hinge = [0, hingeB.hi[1] - 0.18, hingeB.lo[2] + 0.12];
// each wing's root: the inner end of its shoulder casing
for (const side of [1, -1]) {
  const c = box(verts(/^Shoulder wing casing/, side));
  J[`wing${side > 0 ? 'L' : 'R'}`] = [side > 0 ? c.lo[0] + 0.15 : c.hi[0] - 0.15, (c.lo[1] + c.hi[1]) / 2, (c.lo[2] + c.hi[2]) / 2];
}

// ---- each triangle to its piece
const segDist = (p, a, b) => {
  const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], ap = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
  const t = Math.max(0, Math.min(1, (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / (ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2)));
  return dist(p, [a[0] + ab[0] * t, a[1] + ab[1] * t, a[2] + ab[2] * t]);
};
// the mouth's inside and its palate are one surface over both jaws: below the line halfway between the upper jaw's
// and the lower's (about the hinge), it goes with the jaw
const UPPER = -0.16, LOWER = -1.05; // (the angles below the horizontal, about the hinge, of each jaw's line)
function piece(part, c) {
  const n = part.name;
  if (BODY.test(n) || /Shoulder wing casing/.test(n)) return 'body';
  if (WING.test(n)) return c[0] > 0 ? 'wing_L' : 'wing_R';
  const side = c[0] > 0 ? 'L' : 'R';
  if (CLAW.test(n)) return `claw${part.pair}_${side}`;
  if (LIMB.test(n)) {
    const j = J[`${part.pair}${side}`];
    return segDist(c, j.shoulder, j.elbow) < segDist(c, j.elbow, j.wrist) ? `arm${part.pair}_${side}` : `fore${part.pair}_${side}`;
  }
  if (JAW.test(n)) return 'jaw';
  if (/oral cavity|Palate folds/.test(n)) {
    const a = Math.atan2(c[1] - J.hinge[1], c[2] - J.hinge[2]);
    return a < (UPPER + LOWER) / 2 ? 'jaw' : 'neck';
  }
  return 'neck';
}
const groups = new Map();
const gather = (key, part) => {
  if (!groups.has(key)) groups.set(key, { P: [], N: [], T: [], C: [], I: [], names: new Set() });
  return groups.get(key);
};
for (const part of parts) {
  const remap = new Map();
  for (let t = 0; t < part.I.length; t += 3) {
    const a = part.I[t], b = part.I[t + 1], d = part.I[t + 2];
    const c = [0, 1, 2].map((k) => (part.P[a * 3 + k] + part.P[b * 3 + k] + part.P[d * 3 + k]) / 3);
    const pc = piece(part, c), key = `${pc}|${part.cls}`, g = gather(key, part);
    g.names.add(part.name);
    for (const v of [a, b, d]) {
      const rk = `${key}|${v}`;
      let ni = remap.get(rk);
      if (ni === undefined) {
        ni = g.P.length / 3;
        remap.set(rk, ni);
        g.P.push(part.P[v * 3], part.P[v * 3 + 1], part.P[v * 3 + 2]);
        g.N.push(part.N[v * 3], part.N[v * 3 + 1], part.N[v * 3 + 2]);
        g.T.push(part.T[v * 2], part.T[v * 2 + 1]);
        g.C.push(...part.colour);
      }
      g.I.push(ni);
    }
  }
}

// ---- simplified, each to its share of TRIS
const total = [...groups.values()].reduce((s, g) => s + g.I.length / 3, 0);
const ratio = Math.min(1, TRIS / total);
let after = 0;
for (const [key, g] of groups) {
  const P = new Float32Array(g.P), I = new Uint32Array(g.I);
  // (the eyes and the small dark parts kept whole: a few thousand triangles, and they're what's looked at)
  const keep = key.endsWith('|glow') || key.endsWith('|dark') ? 1 : ratio;
  let out = I;
  if (keep < 1) {
    const target = Math.floor((I.length * keep) / 3) * 3;
    [out] = MeshoptSimplifier.simplify(I, P, 3, target, 0.0025, ['LockBorder']);
  }
  // drop the vertices nothing uses
  const used = new Map(), P2 = [], N2 = [], T2 = [], C2 = [], I2 = new Uint32Array(out.length);
  for (let i = 0; i < out.length; i++) {
    let ni = used.get(out[i]);
    if (ni === undefined) { ni = P2.length / 3; used.set(out[i], ni); const v = out[i]; P2.push(g.P[v * 3], g.P[v * 3 + 1], g.P[v * 3 + 2]); N2.push(g.N[v * 3], g.N[v * 3 + 1], g.N[v * 3 + 2]); T2.push(g.T[v * 2], g.T[v * 2 + 1]); C2.push(g.C[v * 3], g.C[v * 3 + 1], g.C[v * 3 + 2]); }
    I2[i] = ni;
  }
  Object.assign(g, { P: P2, N: N2, T: T2, C: C2, I: I2 });
  after += I2.length / 3;
}

// ---- the game's model
const { Document } = await import('@gltf-transform/core');
const doc = new Document();
const buffer = doc.createBuffer();
const grain = src.getRoot().listTextures()[0];
const tex = doc.createTexture('grain').setImage(grain.getImage()).setMimeType(grain.getMimeType());
const MATS = {
  gold: doc.createMaterial('gold').setBaseColorFactor([1, 1, 1, 1]).setRoughnessFactor(0.34).setMetallicFactor(0.62).setNormalTexture(tex).setNormalScale(0.32),
  dark: doc.createMaterial('dark').setBaseColorFactor([0.05, 0.01, 0.0, 1]).setRoughnessFactor(0.42).setMetallicFactor(0.3),
  glow: doc.createMaterial('glow').setBaseColorFactor([1, 1, 1, 1]).setEmissiveFactor([1, 1, 1]).setRoughnessFactor(0.24).setMetallicFactor(0.1),
};
const acc = (type, arr) => doc.createAccessor().setType(type).setArray(arr).setBuffer(buffer);
// the pieces' parents and joints
const PIECES = [
  ['body', null, [0, 0, 0]], ['neck', 'body', J.neck], ['jaw', 'neck', J.hinge],
  ['wing_L', 'body', J.wingL], ['wing_R', 'body', J.wingR],
];
for (const pair of ['A', 'B']) for (const s of ['L', 'R']) {
  const j = J[`${pair}${s}`];
  PIECES.push([`arm${pair}_${s}`, 'body', j.shoulder], [`fore${pair}_${s}`, `arm${pair}_${s}`, j.elbow], [`claw${pair}_${s}`, `fore${pair}_${s}`, j.wrist]);
}
const root = doc.createNode('parallax'), nodes = {};
doc.createScene('parallax').addChild(root);
for (const [name, parent, at] of PIECES) {
  const node = doc.createNode(name);
  const pAt = parent ? PIECES.find((p) => p[0] === parent)[2] : [0, 0, 0];
  node.setTranslation(at.map((x, i) => x - pAt[i]));
  (parent ? nodes[parent] : root).addChild(node);
  nodes[name] = node;
  const mesh = doc.createMesh(name);
  for (const cls of ['gold', 'dark', 'glow']) {
    const g = groups.get(`${name}|${cls}`);
    if (!g) continue;
    const P = new Float32Array(g.P.length);
    for (let i = 0; i < g.P.length; i++) P[i] = g.P[i] - at[i % 3];
    const prim = doc.createPrimitive().setMaterial(MATS[cls])
      .setAttribute('POSITION', acc('VEC3', P)).setAttribute('NORMAL', acc('VEC3', new Float32Array(g.N)))
      .setAttribute('TEXCOORD_0', acc('VEC2', new Float32Array(g.T))).setAttribute('COLOR_0', acc('VEC3', new Float32Array(g.C)))
      .setIndices(acc('SCALAR', P.length / 3 > 65535 ? g.I : Uint16Array.from(g.I)));
    mesh.addPrimitive(prim);
    if (DEBUG) console.log(`${name.padEnd(9)} ${cls.padEnd(5)} ${String(g.I.length / 3).padStart(7)} tris  ${[...g.names].join(', ')}`);
  }
  if (mesh.listPrimitives().length) node.addChild(doc.createNode(`${name}_mesh`).setMesh(mesh));
  else mesh.dispose();
}
if (DEBUG) for (const [k, v] of Object.entries(J)) console.log(k, JSON.stringify(v, (_, x) => (typeof x === 'number' ? +x.toFixed(3) : x)));
await doc.transform(quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12, quantizeColor: 8 }));
await io.write(OUT, doc);
const mb = (await stat(OUT)).size / 1e6;
if (mb > 25) throw new Error(`${OUT} is ${mb.toFixed(1)} MB: over the repo's 25 MB a file`);
console.log(`${OUT}: ${after.toLocaleString()} triangles (from ${total.toLocaleString()}), ${[...groups.keys()].length} draws, ${mb.toFixed(1)} MB`);
