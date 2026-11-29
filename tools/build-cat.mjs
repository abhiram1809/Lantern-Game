// Dex-Starr (Part Nine's cold open): guillaume bolis's model of his cat Fripouille (CC BY 4.0, assets/props/cat.glb, credited
// in CREDITS.md through tools/build-props.mjs's list) made into a game-ready, world-aligned rig in public/models/dexstarr.glb.
//
// The download's skeleton stands right (Y up, the paws on the floor) but its body and whiskers were bound in another frame
// (their inverse binds don't match their vertices: skinned as given, by three.js too, they fly off thousands of units).
// So each mesh is fitted back onto the bones: every bone's weighted centroid of the mesh's own vertices against the middle
// of that bone in the rest pose (a scaled rotation and a shift, Umeyama's method), and the fit put into the vertices. Then
// the whole is turned to face +Z, its paws on y = 0, scaled to a real cat (46 cm from the nose to the root of the tail) and
// re-skinned onto translation-only bones at the same joints (the rest pose is the bind pose, every bone's rest rotation
// identity), named for what they are, so the procedural gait (characters/Cat.js) turns them about the world's axes.
//
//   node tools/build-cat.mjs        (DEBUG=1 prints each mesh's fit)
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, textureCompress } from '@gltf-transform/functions';
import * as THREE from 'three';
import sharp from 'sharp';

const SRC = 'assets/props/cat.glb', OUT = 'public/models/dexstarr.glb';
const NOSE_TO_TAIL = 0.46;
const WHISKERS = [-0.007, -0.011]; // (the whiskers' middle from the nose's tip: down, back; in metres)
const WHISKER_SPAN = 0.17, EYE = 1.2; // (their tips' span; an eyeball's radius to its socket's)
const EYE_SIZE = 1.35; // (the sockets spread to this, and the eyes in them)
const SCOWL = [0.18, 0.5, 0.28]; // (each upper lid pulled down at its outer corner and its inner, and brought forward: of the eye's radius)
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hsl = (r, g, b) => {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), sat = mx ? (mx - mn) / mx : 0;
  let h = 0;
  if (mx !== mn) h = mx === r ? ((g - b) / (mx - mn)) % 6 : mx === g ? (b - r) / (mx - mn) + 2 : (r - g) / (mx - mn) + 4;
  return { h: (h * 60 + 360) % 360, sat, l: 0.3 * r + 0.59 * g + 0.11 * b };
};
const mix3 = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
const noseX = (a) => { let n = null; for (let i = 0; i < a.pos.length; i += 3) if (!n || a.pos[i + 2] > n[1]) n = [a.pos[i], a.pos[i + 2]]; return n[0]; };
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(SRC);
const root = doc.getRoot();
const skin = root.listSkins()[0];
const joints = skin.listJoints();
const world = joints.map((j) => new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().fromArray(j.getWorldMatrix())));
const parentOf = joints.map((j) => joints.indexOf(j.getParentNode()));
const kids = joints.map((_, i) => parentOf.map((p, k) => (p === i ? k : -1)).filter((k) => k >= 0));
// the middle of each bone: halfway to its child (to the mean of its children for a fork)
const mid = joints.map((_, i) => {
  if (!kids[i].length) return world[i].clone();
  const c = kids[i].reduce((a, k) => a.add(world[k]), new THREE.Vector3()).multiplyScalar(1 / kids[i].length);
  return world[i].clone().lerp(c, 0.5);
});

// Umeyama: s, R, t with s R a + t ≈ b, weighted
function fit(as, bs, ws) {
  const W = ws.reduce((a, w) => a + w, 0);
  const ma = new THREE.Vector3(), mb = new THREE.Vector3();
  as.forEach((a, i) => { ma.addScaledVector(a, ws[i] / W); mb.addScaledVector(bs[i], ws[i] / W); });
  const S = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  let va = 0;
  as.forEach((a, i) => {
    const x = a.clone().sub(ma), y = bs[i].clone().sub(mb), w = ws[i] / W;
    va += w * x.lengthSq();
    const xa = x.toArray(), ya = y.toArray();
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) S[r][c] += w * ya[r] * xa[c];
  });
  // the rotation from the cross-covariance by polar decomposition (Newton's iteration on R = S (S^T S)^-1/2)
  let R = new THREE.Matrix3().set(...S[0], ...S[1], ...S[2]);
  const det = R.determinant();
  for (let k = 0; k < 60; k++) {
    const inv = R.clone().invert().transpose();
    const e = R.elements, f = inv.elements;
    R = new THREE.Matrix3().fromArray(e.map((v, j) => 0.5 * (v + f[j])));
  }
  const Sm = new THREE.Matrix3().set(...S[0], ...S[1], ...S[2]);
  // s = tr(R^T S) / var(a)
  const RtS = R.clone().transpose().multiply(Sm).elements;
  const s = (RtS[0] + RtS[4] + RtS[8]) / va;
  const t = mb.clone().sub(ma.clone().applyMatrix3(R).multiplyScalar(s));
  return { s, R, t, mirror: det < 0 };
}

const prims = root.listMeshes().flatMap((m) => m.listPrimitives().map((p) => ({ mesh: m, p })));
for (const { mesh, p } of prims) {
  const P = p.getAttribute('POSITION'), J = p.getAttribute('JOINTS_0'), Wt = p.getAttribute('WEIGHTS_0');
  const sums = joints.map(() => ({ c: new THREE.Vector3(), w: 0 }));
  const v = new THREE.Vector3(), e4 = [0, 0, 0, 0], w4 = [0, 0, 0, 0], e3 = [0, 0, 0];
  for (let i = 0; i < P.getCount(); i++) {
    v.fromArray(P.getElement(i, e3)); J.getElement(i, e4); Wt.getElement(i, w4);
    for (let k = 0; k < 4; k++) if (w4[k] > 0) { sums[e4[k]].c.addScaledVector(v, w4[k]); sums[e4[k]].w += w4[k]; }
  }
  const used = sums.map((s, i) => ({ ...s, i })).filter((s) => s.w > 3);
  // the body: fitted onto the bones; the eyes and whiskers (all on the head) by their own skinning, which keeps their
  // shape and turn (the eyes come out in their sockets; the whiskers 30 cm off, moved onto the muzzle below)
  const f = used.length >= 3
    ? fit(used.map((s) => s.c.clone().multiplyScalar(1 / s.w)), used.map((s) => mid[s.i]), used.map((s) => s.w))
    : { own: true };
  if (process.env.DEBUG && !f.own) {
    let err = 0, W = 0;
    for (const s of used) { const a = s.c.clone().multiplyScalar(1 / s.w).applyMatrix3(f.R).multiplyScalar(f.s).add(f.t); err += a.distanceTo(mid[s.i]) * s.w; W += s.w; }
    console.log(mesh.getName(), 'bones', used.length, 'scale', f.s.toFixed(3), 'mirror', f.mirror, 'mean miss', (err / Math.max(W, 1)).toFixed(2), 'of a body', world[0].distanceTo(world[world.length - 1]).toFixed(0));
  }
  p.setExtras({ fit: f });
}
const ownM = (() => {
  const ibm = skin.getInverseBindMatrices();
  return joints.map((j, i) => new THREE.Matrix4().fromArray(j.getWorldMatrix()).multiply(new THREE.Matrix4().fromArray(ibm.getElement(i, []))));
})();

// our frame: up is the skeleton's, the front the way from the hips to the head, the paws on y = 0
const J = (re) => joints.findIndex((j) => re.test(j.getName()));
const iHips = J(/^Bone_01$/), iHead = J(/^Bone\.004_05$/), iTail = J(/^Bone\.005_014$/), iNoseEnd = J(/^Bone\.004_end/);
const fwd = world[iHead].clone().sub(world[iHips]).setY(0).normalize();
const yaw = Math.atan2(fwd.x, fwd.z);
const turn = new THREE.Matrix4().makeRotationY(-yaw);

// every mesh's vertices into the world (the fit), then our frame
const allP = [];
for (const { p } of prims) {
  const f = p.getExtras().fit;
  const P = p.getAttribute('POSITION'), N = p.getAttribute('NORMAL'), T = p.getAttribute('TANGENT'), Jn = p.getAttribute('JOINTS_0');
  const R4 = f.own ? null : new THREE.Matrix4().setFromMatrix3(f.R), e3 = [0, 0, 0], e4 = [0, 0, 0, 0];
  const pos = new Float32Array(P.getCount() * 3), nrm = new Float32Array(P.getCount() * 3), tan = T ? new Float32Array(P.getCount() * 4) : null;
  const v = new THREE.Vector3();
  for (let i = 0; i < P.getCount(); i++) {
    // (own skinning: one bone each, so the bone's matrix whole)
    const M = f.own ? ownM[Jn.getElement(i, e4)[0]] : null;
    const toWorld = (x, dir) => (f.own ? (dir ? x.transformDirection(M) : x.applyMatrix4(M)) : (dir ? x.applyMatrix4(R4) : x.applyMatrix4(R4).multiplyScalar(f.s).add(f.t)));
    toWorld(v.fromArray(P.getElement(i, e3)), false).applyMatrix4(turn).toArray(pos, i * 3);
    toWorld(v.fromArray(N.getElement(i, e3)), true).applyMatrix4(turn).normalize().toArray(nrm, i * 3);
    if (T) { T.getElement(i, e4); toWorld(v.set(e4[0], e4[1], e4[2]), true).applyMatrix4(turn).normalize(); tan.set([v.x, v.y, v.z, f.mirror ? -e4[3] : e4[3]], i * 4); }
  }
  // (a mirrored fit turns every triangle inside out: wind them the other way)
  if (f.mirror) {
    const I = p.getIndices(), idx = I.getArray().slice();
    for (let k = 0; k < idx.length; k += 3) { const a = idx[k + 1]; idx[k + 1] = idx[k + 2]; idx[k + 2] = a; }
    p.setIndices(doc.createAccessor().setType('SCALAR').setArray(idx).setBuffer(root.listBuffers()[0]));
  }
  allP.push({ p, pos, nrm, tan, name: p.getMaterial()?.getName() });
}
const jw = world.map((w) => w.clone().applyMatrix4(turn));
// scale and place: the nose (the body's front-most vertex) to the tail's root
const body = allP.find((a) => a.p.getMaterial()?.getName() === 'SHD_frip') ?? allP[0];
let noseZ = -Infinity, minY = Infinity;
for (let i = 0; i < body.pos.length; i += 3) { noseZ = Math.max(noseZ, body.pos[i + 2]); minY = Math.min(minY, body.pos[i + 1]); }
const scale = NOSE_TO_TAIL / (noseZ - jw[iTail].z);
const origin = new THREE.Vector3((jw[iHips].x + jw[J(/^Bone\.002_03$/)].x) / 2, minY, (jw[iHips].z + jw[J(/^Bone\.002_03$/)].z) / 2);
const place = (v) => v.sub(origin).multiplyScalar(scale);
for (const a of allP) for (let i = 0; i < a.pos.length; i += 3) {
  const v = place(new THREE.Vector3(a.pos[i], a.pos[i + 1], a.pos[i + 2]));
  a.pos.set([v.x, v.y, v.z], i);
}
const jp = jw.map((w) => place(w.clone()));
// The eyes and whiskers, placed by their own skinning, come out the wrong size (the eyes a third too big and in front of
// the face, the whiskers half a metre across): each eye into its socket (a hole in the body, found as a loop of the
// welded body's open edges), the whiskers to a real span with their middle on the muzzle.
const pieces = (a) => {
  // connected pieces of a mesh, by position (its UV seams welded)
  const idx = a.p.getIndices().getArray(), n = a.pos.length / 3, key = new Map(), w = new Int32Array(n);
  for (let i = 0; i < n; i++) { const k = `${a.pos[i * 3].toFixed(5)},${a.pos[i * 3 + 1].toFixed(5)},${a.pos[i * 3 + 2].toFixed(5)}`; if (!key.has(k)) key.set(k, i); w[i] = key.get(k); }
  const par = Int32Array.from({ length: n }, (_, i) => i), f = (x) => { while (par[x] !== x) x = par[x] = par[par[x]]; return x; };
  for (let t = 0; t < idx.length; t += 3) { const r = f(w[idx[t]]); par[f(w[idx[t + 1]])] = r; par[f(w[idx[t + 2]])] = r; }
  const out = new Map();
  for (let i = 0; i < n; i++) { const r = f(w[i]); (out.get(r) ?? out.set(r, []).get(r)).push(i); }
  return { list: [...out.values()], weld: w, idx };
};
const centre = (a, vs) => vs.reduce((c, i) => c.add(new THREE.Vector3(a.pos[i * 3], a.pos[i * 3 + 1], a.pos[i * 3 + 2])), new THREE.Vector3()).multiplyScalar(1 / vs.length);
const radius = (a, vs, c) => Math.max(...vs.map((i) => c.distanceTo(new THREE.Vector3(a.pos[i * 3], a.pos[i * 3 + 1], a.pos[i * 3 + 2]))));
const moveAbout = (a, vs, from, k, to) => { for (const i of vs) for (let d = 0; d < 3; d++) a.pos[i * 3 + d] = (a.pos[i * 3 + d] - from.getComponent(d)) * k + to.getComponent(d); };
{
  // the sockets: the body's vertices round the eyes are painted near black (the texture's dark eye holes), two clusters
  // on the face
  const tex = body.p.getMaterial().getBaseColorTexture();
  const { data, info } = await sharp(Buffer.from(tex.getImage())).raw().toBuffer({ resolveWithObject: true });
  const uv = body.p.getAttribute('TEXCOORD_0'), e2 = [0, 0], dark = [[], []];
  const headZ = jp[iHead].z, headY = jp[iHead].y;
  for (let i = 0; i < body.pos.length / 3; i++) {
    const [x, y, z] = [body.pos[i * 3], body.pos[i * 3 + 1], body.pos[i * 3 + 2]];
    if (z < headZ || y < headY - 0.02 || Math.abs(x) < 0.006) continue;
    uv.getElement(i, e2);
    const px = Math.min(info.width - 1, Math.max(0, Math.round(e2[0] * (info.width - 1)))), py = Math.min(info.height - 1, Math.max(0, Math.round(e2[1] * (info.height - 1))));
    const o = (py * info.width + px) * info.channels, lum = (data[o] * 0.3 + data[o + 1] * 0.59 + data[o + 2] * 0.11) / 255;
    if (lum < 0.16) dark[x < 0 ? 0 : 1].push(i);
  }
  const findSockets = () => dark.map((vs) => { const c = vs.length ? centre(body, vs) : null; return c && { c, r: radius(body, vs, c), n: vs.length }; }).filter(Boolean);
  // The comics' face: the eyes bigger (the skin round each socket spread out from its middle, the socket with it, by
  // EYE_SIZE at the middle and nothing past a couple of its widths), and a scowl (each upper lid pulled down, most at the
  // corner by the nose, and the brow over it with it, the lid brought forward over the eyeball).
  for (const s of findSockets()) {
    const R = s.r * 2.1, mid = noseX(body), inward = Math.sign(mid - s.c.x);
    for (let i = 0; i < body.pos.length / 3; i++) {
      const x = body.pos[i * 3], y = body.pos[i * 3 + 1], z = body.pos[i * 3 + 2];
      const dx = x - s.c.x, dy = y - s.c.y, dz = z - s.c.z, rho = Math.hypot(dx, dy);
      if (rho > R * 1.25 || dz < -s.r * 1.4 || Math.sign(x - mid) !== Math.sign(s.c.x - mid)) continue;
      const w = 1 - ss(0.55 * R, R, rho);
      body.pos[i * 3] = s.c.x + dx * (1 + (EYE_SIZE - 1) * w);
      body.pos[i * 3 + 1] = s.c.y + dy * (1 + (EYE_SIZE - 1) * w);
    }
    const r = s.r * EYE_SIZE;
    for (let i = 0; i < body.pos.length / 3; i++) {
      const x = body.pos[i * 3], y = body.pos[i * 3 + 1], z = body.pos[i * 3 + 2];
      const dx = x - s.c.x, dy = y - s.c.y, dz = z - s.c.z;
      if (dy <= 0 || Math.abs(dx) > r * 1.9 || dz < -s.r * 1.4 || Math.sign(x - mid) !== Math.sign(s.c.x - mid)) continue;
      const u = Math.min(1, Math.max(-1, (dx * inward) / r)); // (-1 the outer corner, 1 the inner)
      const along = (1 - ss(1.2 * r, 1.9 * r, Math.abs(dx)));
      const f = ss(0, 0.85 * r, dy) * (1 - ss(1.3 * r, 2.6 * r, dy)) * along;
      const drop = r * (SCOWL[0] + (SCOWL[1] - SCOWL[0]) * (u + 1) / 2);
      body.pos[i * 3 + 1] = y - drop * f;
      body.pos[i * 3 + 2] = z + r * SCOWL[2] * f * (1 - ss(1.0 * r, 2.2 * r, dy));
    }
  }
  const sockets = findSockets();
  if (process.env.DEBUG) console.log('sockets', sockets.map((l) => `${l.c.toArray().map((x) => x.toFixed(3)).join(',')} r ${l.r.toFixed(4)} (${l.n})`).join('; '));
  const eye = allP.find((a) => a.name === 'SHD_eye');
  const eyes = pieces(eye).list.filter((vs) => vs.length > 20).map((vs) => ({ vs, c: centre(eye, vs) })).sort((a, b) => a.c.x - b.c.x);
  if (sockets.length !== 2 || eyes.length !== 2) throw new Error(`eyes: ${sockets.length} sockets, ${eyes.length} eyes`);
  eyes.forEach((e, k) => {
    const r = radius(eye, e.vs, e.c), s = sockets[k];
    // (the eyeball a touch bigger than its rim, its middle a third of itself behind it)
    const to = s.c.clone().add(new THREE.Vector3(0, 0, -s.r * 0.35));
    moveAbout(eye, e.vs, e.c, (s.r * EYE) / r, to);
  });
  const wk = allP.find((a) => a.name === 'whiskers'), all = pieces(wk).list.flat();
  const c = centre(wk, all);
  let span = 0;
  for (const i of all) span = Math.max(span, Math.abs(wk.pos[i * 3] - c.x) * 2);
  let nose = null;
  for (let i = 0; i < body.pos.length; i += 3) if (!nose || body.pos[i + 2] > nose.z) nose = new THREE.Vector3(body.pos[i], body.pos[i + 1], body.pos[i + 2]);
  // (scaled about their middle, then moved so their roots, each strand's end nearest the middle, sit on the pads)
  moveAbout(wk, all, c, WHISKER_SPAN / span, c);
  const roots = pieces(wk).list.map((vs) => vs.reduce((b, i) => (Math.abs(wk.pos[i * 3] - c.x) < Math.abs(wk.pos[b * 3] - c.x) ? i : b), vs[0]));
  const rc = centre(wk, roots);
  const pad = nose.clone().add(new THREE.Vector3(0, ...WHISKERS));
  moveAbout(wk, all, new THREE.Vector3(c.x, rc.y, rc.z), 1, new THREE.Vector3(nose.x, pad.y, pad.z));
  if (process.env.DEBUG) console.log('whiskers', roots.length, 'strands, roots at', rc.toArray().map((x) => x.toFixed(3)).join(','), 'span', span.toFixed(3));
}
// names: the spine, the head, the tail's six, each leg's four (front: upper arm, forearm, wrist, paw; hind: thigh, shin,
// hock, paw), _L on +x (the cat's left, as the scans' rigs)
const names = joints.map((j) => j.getName());
const chain = (start) => { const out = [start]; while (kids[out[out.length - 1]].length === 1) out.push(kids[out[out.length - 1]][0]); return out; };
const rename = {};
rename[J(/^_rootJoint$/)] = 'root';
rename[iHips] = 'hips';
['spine', 'chest'].forEach((n, k) => (rename[J(new RegExp(`^Bone\\.00${k + 1}_0${k + 2}$`))] = n));
chain(J(/^Bone\.003_04$/)).forEach((i, k) => (rename[i] = ['neck', 'head', 'headEnd'][k]));
chain(iTail).forEach((i, k) => (rename[i] = k < 6 ? `tail${k + 1}` : 'tailEnd'));
const legs = [[J(/^Bone\.015_06$/), 'front'], [J(/^Bone\.019_010$/), 'front'], [J(/^Bone\.011_020$/), 'hind'], [J(/^Bone\.023_024$/), 'hind']];
for (const [start, kind] of legs) {
  const side = jp[start].x > 0 ? 'L' : 'R';
  const parts = kind === 'front' ? ['upperArm', 'foreArm', 'wrist', 'paw', 'toe'] : ['thigh', 'shin', 'hock', 'paw', 'toe'];
  chain(start).forEach((i, k) => (rename[i] = `${parts[k]}${kind === 'front' ? 'F' : 'H'}_${side}`));
}
for (let i = 0; i < joints.length; i++) if (!rename[i]) throw new Error(`unnamed joint ${names[i]}`);

// the new skeleton: translation-only nodes, inverse binds a translation each
const scene = root.listScenes()[0];
for (const n of scene.listChildren()) scene.removeChild(n);
const made = joints.map((_, i) => doc.createNode(rename[i]));
joints.forEach((_, i) => {
  const p = parentOf[i] >= 0 ? jp[parentOf[i]] : new THREE.Vector3();
  made[i].setTranslation([jp[i].x - p.x, jp[i].y - p.y, jp[i].z - p.z]);
  if (parentOf[i] >= 0) made[parentOf[i]].addChild(made[i]);
});
const top = made.filter((_, i) => parentOf[i] < 0);
const rig = doc.createNode('dexstarr');
for (const t of top) rig.addChild(t);
scene.addChild(rig);
const ibm = new Float32Array(joints.length * 16);
jp.forEach((p, i) => ibm.set(new THREE.Matrix4().makeTranslation(-p.x, -p.y, -p.z).elements, i * 16));
const newSkin = doc.createSkin('dexstarr').setSkeleton(made[iHips]).setInverseBindMatrices(doc.createAccessor().setType('MAT4').setArray(ibm).setBuffer(root.listBuffers()[0]));
for (const m of made) newSkin.addJoint(m);
for (const a of allP) {
  a.p.setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(a.pos).setBuffer(root.listBuffers()[0]));
  a.p.setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(a.nrm).setBuffer(root.listBuffers()[0]));
  if (a.tan) a.p.setAttribute('TANGENT', doc.createAccessor().setType('VEC4').setArray(a.tan).setBuffer(root.listBuffers()[0]));
  a.p.setExtras({});
}
for (const mesh of root.listMeshes()) {
  const node = doc.createNode(mesh.getName()).setMesh(mesh).setSkin(newSkin);
  rig.addChild(node);
}
for (const s of root.listSkins()) if (s !== newSkin) s.dispose();
for (const n of root.listNodes()) if (!made.includes(n) && n !== rig && !n.getMesh()) n.dispose();
for (const n of root.listNodes()) if (n.getMesh() && !n.getSkin()) n.dispose();

// Fripouille's photographed coat to the comics' Dex-Starr (the user, 2026-11-29: "too realistic for the game"): cobalt blue
// in soft bands, as an inked and coloured cat is (the tabby's stripes its dark strokes, a mid blue, a light one), the white
// gone to a pale blue, the photo's grain blurred out first; the nose and pads kept pink, the eye holes dark.
const NAVY = [0.09, 0.15, 0.32], MID = [0.21, 0.37, 0.66], LIGHT = [0.36, 0.53, 0.8], PALE = [0.53, 0.65, 0.84];
{
  const tex = body.p.getMaterial().getBaseColorTexture();
  const src = await sharp(Buffer.from(tex.getImage())).raw().toBuffer({ resolveWithObject: true });
  const { data, info } = await sharp(Buffer.from(tex.getImage())).blur(2.2).raw().toBuffer({ resolveWithObject: true });
  for (let o = 0; o < data.length; o += info.channels) {
    const r = data[o] / 255, g = data[o + 1] / 255, b = data[o + 2] / 255, { h, sat, l } = hsl(r, g, b);
    const orange = ss(0.05, 0.2, sat) * (1 - ss(8, 3, h)) * (1 - ss(52, 64, h));
    const white = (1 - ss(0.1, 0.22, sat)) * ss(0.3, 0.55, l);
    const dark = 1 - ss(0.12, 0.2, l);
    // the coat: the stripes navy strokes, the ground between them one cobalt, only its lightest fur the light blue
    const coat = mix3(mix3(NAVY, MID, ss(0.3, 0.4, l)), LIGHT, 0.7 * ss(0.66, 0.74, l));
    const pale = PALE.map((v) => v * (0.9 + 0.1 * ss(0.6, 0.9, l)));
    // (what's neither, pink and dark, kept from the unblurred photo's colour)
    const keep = [src.data[o] / 255, src.data[o + 1] / 255, src.data[o + 2] / 255];
    let out = keep;
    out = mix3(out, pale, white * (1 - dark));
    out = mix3(out, coat, orange * (1 - dark));
    for (let c = 0; c < 3; c++) data[o + c] = Math.round(255 * Math.min(1, Math.max(0, out[c])));
  }
  const png = await sharp(data, { raw: { width: info.width, height: info.height, channels: info.channels } }).png().toBuffer();
  tex.setImage(new Uint8Array(png)).setMimeType('image/png');
}
// the eyes amber (the comics' yellow-orange), the iris flattened to a gradient out from the slit, the slit kept black
{
  const mat = root.listMaterials().find((m) => m.getName() === 'SHD_eye'), tex = mat.getBaseColorTexture();
  const { data, info } = await sharp(Buffer.from(tex.getImage())).blur(1.0).raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const o = (y * W + x) * info.channels, r = data[o] / 255, g = data[o + 1] / 255, b = data[o + 2] / 255, { sat, l } = hsl(r, g, b);
    const iris = ss(0.08, 0.2, sat) * ss(0.12, 0.22, l);
    const d = Math.hypot(x / W - 0.5, y / H - 0.5) / 0.5; // (0 at the middle, 1 at the image's edge)
    const amber = mix3([1.0, 0.78, 0.2], [0.78, 0.38, 0.05], ss(0.2, 0.9, d));
    const ring = 1 - ss(0.86, 0.93, d) * (1 - ss(0.93, 0.98, d)) * 0.7; // (a dark line round the iris)
    for (let c = 0; c < 3; c++) data[o + c] = Math.round(255 * Math.min(1, (r + (amber[c] * ring - r) * iris)));
  }
  const png = await sharp(data, { raw: { width: W, height: H, channels: info.channels } }).png().toBuffer();
  tex.setImage(new Uint8Array(png)).setMimeType('image/png');
}

await doc.transform(
  textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [1024, 1024], quality: 88 }),
  prune(),
);
await io.write(OUT, doc);
const joint = (n) => jp[Object.keys(rename).find((k) => rename[k] === n)];
console.log(`wrote ${OUT}: scale ${scale.toExponential(3)}, ${joints.length} joints;`,
  ['hips', 'chest', 'head', 'headEnd', 'tail1', 'tailEnd', 'pawF_L', 'pawH_R'].map((n) => `${n} ${joint(n).toArray().map((x) => x.toFixed(3)).join(',')}`).join('; '));
void iNoseEnd;
