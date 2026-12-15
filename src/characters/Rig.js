import { impactPose } from './Impact.js';
import * as THREE from 'three';
import { makePose } from './Poses.js';
import { ease, damp, clamp } from '../engine/Time.js';
import { solveTwoBone, rotateBoneWorld } from './IK.js';
import { contactBodies } from '../fx/ContactShadows.js';
import { MeshoptSimplifier } from 'meshoptimizer';

let simplifier = false;
MeshoptSimplifier.ready.then(() => (simplifier = MeshoptSimplifier.supported));
// A scan's shadow from a fifth of its triangles (the perf pass, 2026-11-23: a scan is 90 k triangles, drawn again
// whole for its shadow; Korugar's plaza cast 1.5 M): a twin of the mesh on the same skeleton with its index
// simplified, seen only by the sun's shadow camera (layer 1), the mesh itself casting none. Its child, so it's
// hidden and moved with it.
// (the scans' positions are interleaved, decoded from their compression: copied out for the simplifier alone)
function positionsOf(geo) {
  const P = geo.attributes.position, pos = new Float32Array(P.count * 3);
  for (let i = 0; i < P.count; i++) { pos[i * 3] = P.getX(i); pos[i * 3 + 1] = P.getY(i); pos[i * 3 + 2] = P.getZ(i); }
  return pos;
}
// a geometry over the same vertices (the same buffers on the GPU) with another index
function withIndex(geo, index) {
  const g = new THREE.BufferGeometry();
  for (const [n, a] of Object.entries(geo.attributes)) g.setAttribute(n, a);
  g.setIndex(new THREE.BufferAttribute(index, 1));
  g.boundingBox = geo.boundingBox;
  g.boundingSphere = geo.boundingSphere;
  return g;
}
function shadowTwin(mesh) {
  const geo = mesh.geometry, idx = geo.index;
  if (!simplifier || !idx || idx.count < 30000) return;
  const target = Math.floor(idx.count / 3 * 0.2) * 3;
  const [out] = MeshoptSimplifier.simplify(idx.array instanceof Uint32Array ? idx.array : new Uint32Array(idx.array), positionsOf(geo), 3, target, 0.02);
  if (out.length >= idx.count * 0.6) return;
  const g = withIndex(geo, out);
  const twin = new THREE.SkinnedMesh(g, mesh.material);
  twin.bind(mesh.skeleton, mesh.bindMatrix);
  twin.layers.set(1);
  twin.castShadow = true;
  twin.receiveShadow = false;
  twin.boundingSphere = mesh.boundingSphere;
  twin.frustumCulled = mesh.frustumCulled;
  twin.userData.shadowTwin = true;
  mesh.add(twin);
  mesh.castShadow = false;
  mesh.userData.twin = twin;
}

// A scan's detail by how big it's drawn (the perf pass, 2026-11-23: Korugar's plaza drew nine people at 90 k
// triangles each, 810 k of its 949 k, the furthest 170 m off and 25 pixels tall): its index simplified to under a
// third, a tenth and a thirtieth of its triangles over the same vertices (no memory but the indices'), shared by
// every mesh wearing the scan, and each mesh switched as it's drawn by its height on the screen (for the next
// frame: this one's is already listed), a tenth's margin back toward the finer. Whatever geometry the mesh is
// given later (Characters.js's ringless hands) gets its own, worked out between frames, drawn whole till then.
const LEVELS = [[260, 1], [85, 0.3], [30, 0.1], [0, 0.035]]; // (the height in pixels above which, the share kept)
const levelsOf = new WeakMap(), _lp = new THREE.Vector3(), _lq = new THREE.Vector3();
export function detailLevels(geo) {
  let levels = levelsOf.get(geo);
  if (levels !== undefined || !simplifier) return levels ?? null; // (not yet loaded: asked again when it's drawn)
  const idx = geo.index;
  levels = null;
  if (idx && idx.count >= 30000 && geo.groups.length <= 1 && !Object.keys(geo.morphAttributes).length) {
    const pos = positionsOf(geo);
    let src = idx.array instanceof Uint32Array ? idx.array : new Uint32Array(idx.array);
    levels = [geo];
    // (each from the one before: a tenth of the work of each from the whole)
    for (const [, share] of LEVELS.slice(1)) {
      const [out] = MeshoptSimplifier.simplify(src, pos, 3, Math.floor(idx.count / 3 * share) * 3, 0.1);
      levels.push(withIndex(geo, out));
      src = out;
    }
  }
  levelsOf.set(geo, levels);
  return levels;
}
function detailByHeight(mesh) {
  const lod = { levels: null, k: 0, waiting: false };
  mesh.userData.lod = lod;
  mesh.onBeforeRender = (renderer, scene, camera) => {
    // (the eye's camera, not a shadow's; nor a figure of light, whose depth is drawn first from its whole shape)
    if (!camera.isPerspectiveCamera || camera.layers.isEnabled(1) || mesh.userData.noLod) return;
    if (!lod.levels?.includes(mesh.geometry)) {
      const base = mesh.geometry, known = levelsOf.get(base);
      lod.k = 0;
      lod.levels = known ?? [base];
      if (known === undefined && !lod.waiting) { lod.waiting = true; setTimeout(() => { detailLevels(base); lod.waiting = false; lod.levels = null; }, 0); }
    }
    const L = lod.levels;
    if (L.length < 2) return;
    const s = mesh.matrixWorld.getMaxScaleOnAxis() / (mesh.userData.ownScale ?? 1), d = Math.max(0.1, _lp.setFromMatrixPosition(mesh.matrixWorld).distanceTo(camera.position));
    const focal = renderer.domElement.height / (2 * Math.tan(THREE.MathUtils.DEG2RAD * camera.fov / 2));
    const px = (focal * camera.zoom * L[0].boundingSphere.radius * 2 * s) / d;
    let k = lod.k;
    while (k > 0 && px > LEVELS[k - 1][0] * 1.1) k--;
    while (k < L.length - 1 && px < LEVELS[k][0]) k++;
    if (k !== lod.k) { lod.k = k; mesh.geometry = L[k]; }
  };
}

export const BONE_ORDER = ['hips', 'spine', 'chest', 'neck', 'head', 'upperArm_L', 'foreArm_L', 'hand_L', 'upperArm_R', 'foreArm_R', 'hand_R', 'thigh_L', 'shin_L', 'foot_L', 'thigh_R', 'shin_R', 'foot_R'];
export const PARENT = {
  hips: null, spine: 'hips', chest: 'spine', neck: 'chest', head: 'neck',
  upperArm_L: 'chest', foreArm_L: 'upperArm_L', hand_L: 'foreArm_L', upperArm_R: 'chest', foreArm_R: 'upperArm_R', hand_R: 'foreArm_R',
  thigh_L: 'hips', shin_L: 'thigh_L', foot_L: 'shin_L', thigh_R: 'hips', shin_R: 'thigh_R', foot_R: 'shin_R',
};
const CHILD = { hips: 'spine', spine: 'chest', chest: 'neck', neck: 'head', upperArm_L: 'foreArm_L', foreArm_L: 'hand_L', upperArm_R: 'foreArm_R', foreArm_R: 'hand_R', thigh_L: 'shin_L', shin_L: 'foot_L', thigh_R: 'shin_R', shin_R: 'foot_R' };

const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const _sv = new THREE.Vector3();
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion(), _q4 = new THREE.Quaternion(), _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _axis = new THREE.Vector3(), _e = new THREE.Euler();

// A pose as local bone rotations (in BONE_ORDER) plus the hips' offset from rest.
export class QPose {
  constructor() {
    this.q = new Float32Array(BONE_ORDER.length * 4);
    this.hp = new Float32Array(3);
    for (let i = 0; i < BONE_ORDER.length; i++) this.q[i * 4 + 3] = 1;
  }
  copy(o) { this.q.set(o.q); this.hp.set(o.hp); return this; }
}

function blendQPose(out, a, b, t) {
  for (let i = 0; i < BONE_ORDER.length; i++) {
    _q.fromArray(a.q, i * 4);
    _q2.fromArray(b.q, i * 4);
    _q.slerp(_q2, t).toArray(out.q, i * 4);
  }
  for (let k = 0; k < 3; k++) out.hp[k] = a.hp[k] + (b.hp[k] - a.hp[k]) * t;
}

// Eigen-decomposition of a symmetric 3x3 matrix by Jacobi rotations: [values, unit vectors].
function eigen3(A) {
  const a = A.map((r) => [...r]), v = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let sweep = 0; sweep < 24; sweep++) {
    for (const [p, q] of [[0, 1], [0, 2], [1, 2]]) {
      if (Math.abs(a[p][q]) < 1e-12) continue;
      const th = 0.5 * Math.atan2(2 * a[p][q], a[q][q] - a[p][p]), c = Math.cos(th), s = Math.sin(th);
      for (let k = 0; k < 3; k++) { const x = a[k][p], y = a[k][q]; a[k][p] = c * x - s * y; a[k][q] = s * x + c * y; }
      for (let k = 0; k < 3; k++) { const x = a[p][k], y = a[q][k]; a[p][k] = c * x - s * y; a[q][k] = s * x + c * y; }
      for (let k = 0; k < 3; k++) { const x = v[k][p], y = v[k][q]; v[k][p] = c * x - s * y; v[k][q] = s * x + c * y; }
    }
  }
  return [[a[0][0], a[1][1], a[2][2]], [0, 1, 2].map((i) => new THREE.Vector3(v[0][i], v[1][i], v[2][i]))];
}

// Wraps an auto-rigged skeleton. Poses can come from flat parameters (`apply`, aims arms by
// direction so it works on T- and A-pose scans) or from quaternion poses (`applyQ`, mocap).
export class Rig {
  constructor(root) {
    this.root = root;
    contactBodies.add(root); // (its footprint on the ground: fx/ContactShadows.js)
    this.bones = {};
    this.meshes = [];
    root.traverse((o) => {
      if (o.isBone) this.bones[o.name] = o;
      if (o.isSkinnedMesh && !o.userData.shadowTwin) {
        this.meshes.push(o);
        // (culled by a sphere round its bind pose, half as wide again for its poses and flights: never culled, Carol's
        // 90 k-triangle scan was skinned and drawn twice a frame from her hangar 6 km off Hal's street)
        o.geometry.computeBoundingSphere();
        o.boundingSphere = o.geometry.boundingSphere.clone();
        o.boundingSphere.radius *= 1.6;
        // (a mesh node with a scale of its own, under the root's: the scans built from the committed compressed copies keep
        // the copy's dequantizing 0.49. The skinning cancels it; the culling sphere and the height on screen didn't: the
        // sphere a ball round the knees, Indigo-1 culled from any camera near her face, and the coarse levels at twice the
        // distance they should come)
        root.updateMatrixWorld(true);
        const own = o.getWorldScale(_lp).x / root.getWorldScale(_lq).x;
        if (Math.abs(own - 1) > 1e-3) { o.boundingSphere.center.divideScalar(own); o.boundingSphere.radius /= own; o.userData.ownScale = own; }
        o.frustumCulled = true;
        o.castShadow = true;
        o.receiveShadow = true;
        if (!o.userData.shadowTwin) shadowTwin(o);
        detailLevels(o.geometry);
        detailByHeight(o);
      }
    });
    root.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
    const local = (n) => this.bones[n].getWorldPosition(new THREE.Vector3()).applyMatrix4(inv);
    this.rest = Object.fromEntries(Object.entries(this.bones).map(([n, b]) => [n, b.position.clone()]));
    this.restPos = Object.fromEntries(BONE_ORDER.map((n) => [n, local(n)]));
    this.restDir = {};
    for (const n of BONE_ORDER) {
      if (CHILD[n]) this.restDir[n] = this.restPos[CHILD[n]].clone().sub(this.restPos[n]).normalize();
    }
    for (const s of ['L', 'R']) this.restDir[`hand_${s}`] = this.restDir[`foreArm_${s}`].clone();
    this.restDir.head = Y.clone();
    this.restDir.foot_L = this.restDir.foot_R = new THREE.Vector3(0, -0.5, 1).normalize();
    this.arm = { L: { upper: this.restDir.upperArm_L, fore: this.restDir.foreArm_L }, R: { upper: this.restDir.upperArm_R, fore: this.restDir.foreArm_R } };
    this.hipsHeight = this.restPos.hips.y;
    this.legLength = this.restPos.thigh_L.distanceTo(this.restPos.shin_L) + this.restPos.shin_L.distanceTo(this.restPos.foot_L);
    this.u = null; // shared material uniforms (glow, tint, dissolve), set by the character factory
  }

  get material() { return this.meshes[0].material; }

  // The palm, measured from the mesh in the hand bone's own frame (cached), for setting a held prop
  // flat in the hand (the scans have no finger bones): `centre`, `normal` (out of the palm),
  // `along` (wrist to fingertips), `thick` (the hand's thickness). A principal-axis fit of the
  // vertices the hand bone carries: the shortest axis runs through the hand (a spread thumb makes
  // the longest one diagonal, so `along` is the wrist to the hand's centre, in the palm's plane).
  // The palm is the side that faces down in the bind pose (both scans stand palms down).
  palm(side) {
    this._palm ??= {};
    if (this._palm[side]) return this._palm[side];
    const bone = this.bones[`hand_${side}`], pts = [], down = new THREE.Vector3(0, -1, 0);
    for (const m of this.meshes) {
      const bi = m.skeleton.bones.indexOf(bone);
      if (bi < 0) continue;
      const g = m.geometry, P = g.attributes.position, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight;
      const toBone = new THREE.Matrix4().multiplyMatrices(m.skeleton.boneInverses[bi], m.bindMatrix);
      if (!pts.length) down.transformDirection(toBone); // the bind pose's down, in the bone's frame
      for (let i = 0; i < P.count; i++) {
        let w = 0;
        for (let k = 0; k < 4; k++) if (SI.getComponent(i, k) === bi) w += SW.getComponent(i, k);
        if (w > 0.6) pts.push(new THREE.Vector3().fromBufferAttribute(P, i).applyMatrix4(toBone));
      }
    }
    const centre = pts.reduce((a, p) => a.add(p), new THREE.Vector3()).multiplyScalar(1 / pts.length);
    const C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    for (const p of pts) { const d = [p.x - centre.x, p.y - centre.y, p.z - centre.z]; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) C[i][j] += d[i] * d[j]; }
    const [vals, vecs] = eigen3(C);
    const order = [0, 1, 2].sort((i, j) => vals[j] - vals[i]);
    const normal = vecs[order[2]], along = centre.clone().normalize();
    if (normal.dot(down) < 0) normal.negate();
    let lo = Infinity, hi = -Infinity;
    for (const p of pts) { const h = p.clone().sub(centre).dot(normal); lo = Math.min(lo, h); hi = Math.max(hi, h); }
    return (this._palm[side] = { centre, normal, along: along.sub(normal.clone().multiplyScalar(along.dot(normal))).normalize(), thick: hi - lo, surface: hi });
  }

  // Where a ring goes on one finger ('index', 'middle', 'ring', 'little'), in the hand bone's frame: the mesh cut across
  // the hand every 2.5 mm or so; where the four fingers come apart into loops of their own, the one wanted is followed
  // back to its web and the ring set a little past it. `pos` the finger's middle there, `dir` along it, `up` out of the
  // back of the hand, `ru` and `rw` its half breadth and half thickness there. Shared by every rig of the scan (its geometry); null where the scan's fingers
  // don't come apart (a mitten, a glove of one piece).
  ringSeat(side = 'R', finger = 'middle') {
    const mesh = this.meshes[0], bone = this.bones[`hand_${side}`], sk = mesh?.skeleton, bi = sk?.bones.indexOf(bone) ?? -1;
    if (bi < 0) return null;
    // (a scan whose own ring was pressed into its finger is measured as it was made: `seatGeo`, Characters.js)
    const geo0 = mesh.userData.lod?.levels?.[0] ?? mesh.geometry, geo = geo0.userData.seatGeo ?? geo0, key = `${side}:${finger}`;
    const seats = (geo.userData.ringSeats ??= {});
    if (key in seats) return seats[key];
    seats[key] = null;
    const pal = this.palm(side), A = pal.along, N = pal.normal, C = new THREE.Vector3().crossVectors(A, N).normalize();
    // (the hand's bone and what's under it: the gym's finger bones)
    const fam = new Set();
    sk.bones.forEach((b, i) => { for (let o = b; o; o = o.parent) if (o === bone) { fam.add(i); break; } });
    const P = geo.attributes.position, SI = geo.attributes.skinIndex, SW = geo.attributes.skinWeight, I = geo.index;
    const toBone = new THREE.Matrix4().multiplyMatrices(sk.boneInverses[bi], mesh.bindMatrix), seen = new Map();
    const folded = geo.attributes.aRingless; // (a scan's own ring folded into the skin: its triangles bridge the fingers, unless pressed onto the finger)
    const at = (i) => {
      let o = seen.get(i);
      if (o !== undefined) return o;
      if (!geo.userData.pressed && folded?.getX(i) > 0.5) { seen.set(i, null); return null; }
      let w = 0;
      for (let k = 0; k < 4; k++) if (fam.has(SI.getComponent(i, k))) w += SW.getComponent(i, k);
      o = null;
      if (w >= 0.5) { o = new THREE.Vector3().fromBufferAttribute(P, i).applyMatrix4(toBone); o.key = `${Math.round(o.x * 1e4)},${Math.round(o.y * 1e4)},${Math.round(o.z * 1e4)}`; }
      seen.set(i, o);
      return o;
    };
    const tris = [], n = I ? I.count : P.count;
    for (let t = 0; t < n; t += 3) {
      const a = at(I ? I.getX(t) : t), b = at(I ? I.getX(t + 1) : t + 1), c = at(I ? I.getX(t + 2) : t + 2);
      if (a && b && c) tris.push([a, b, c]);
    }
    if (tris.length < 200) return null;
    let aMax = 0;
    for (const t of tris) for (const p of t) aMax = Math.max(aMax, p.dot(A));
    // the loops the mesh makes cut by the plane through `o` square to `nrm`: each loop's middle in the plane's (u, w),
    // its breadth along u and w, and its points
    const cut = (o, nrm, u, w) => {
      const up = new Map(), pts = new Map(), d = o.dot(nrm);
      const find = (k) => { while (up.get(k) !== k) { up.set(k, up.get(up.get(k))); k = up.get(k); } return k; };
      for (const t of tris) {
        const hits = [];
        for (let e = 0; e < 3; e++) {
          const p = t[e], q = t[(e + 1) % 3], sp = p.dot(nrm) - d, sq = q.dot(nrm) - d;
          if (sp * sq >= 0) continue;
          const x = _sv.lerpVectors(p, q, sp / (sp - sq));
          hits.push([p.key < q.key ? p.key + '|' + q.key : q.key + '|' + p.key, x.dot(u), x.dot(w)]);
        }
        if (hits.length !== 2) continue;
        for (const h of hits) if (!up.has(h[0])) { up.set(h[0], h[0]); pts.set(h[0], h); }
        const x = find(hits[0][0]), y = find(hits[1][0]);
        if (x !== y) up.set(x, y);
      }
      const loops = new Map();
      for (const k of up.keys()) { const r = find(k); if (!loops.has(r)) loops.set(r, []); loops.get(r).push(pts.get(k)); }
      return [...loops.values()].filter((l) => l.length >= 6).map((l) => {
        let c0 = Infinity, c1 = -Infinity, n0 = Infinity, n1 = -Infinity;
        for (const p of l) { c0 = Math.min(c0, p[1]); c1 = Math.max(c1, p[1]); n0 = Math.min(n0, p[2]); n1 = Math.max(n1, p[2]); }
        return { a: o.dot(A), c: (c0 + c1) / 2, n: (n0 + n1) / 2, w: c1 - c0, t: n1 - n0, pts: l };
      }).sort((x, y) => x.c - y.c);
    };
    const step = aMax / 70, slices = [];
    for (let a = aMax * 0.3; a < aMax * 0.97; a += step) slices.push(cut(A.clone().multiplyScalar(a), A, C, N));
    // the first cut with four fingers' loops in it (and maybe the thumb's: the one off by itself at an end, past a gap
    // wider than the fingers' own)
    const fingersOf = (ls) => {
      if (ls.length === 5) {
        const g0 = ls[1].c - ls[0].c, g4 = ls[4].c - ls[3].c;
        return g0 > g4 ? ls.slice(1) : ls.slice(0, 4);
      }
      return ls.length === 4 ? ls : null;
    };
    const first = slices.findIndex((ls) => fingersOf(ls) && fingersOf(ls).every((l) => l.w < aMax * 0.22));
    if (first < 0) return null;
    // which end the thumb's on: the hand nearer the wrist reaches further out on that side than the fingers do
    const four = fingersOf(slices[first]), low = slices[Math.round(slices.length * 0.15)] ?? [];
    const lo = Math.min(...low.map((l) => l.c - l.w / 2)), hi = Math.max(...low.map((l) => l.c + l.w / 2));
    const thumbHigh = hi - (four[3].c + four[3].w / 2) > (four[0].c - four[0].w / 2) - lo;
    const order = thumbHigh ? [3, 2, 1, 0] : [0, 1, 2, 3];
    const want = order[{ index: 0, middle: 1, ring: 2, little: 3 }[finger] ?? 1];
    // follow it back toward the wrist while it stays a loop of its own, the width of a finger: its web
    let f = four[want], web = first;
    const near = (ls, l) => ls.reduce((b, x) => (Math.abs(x.c - l.c) < Math.abs((b?.c ?? Infinity) - l.c) ? x : b), null);
    for (let i = first - 1; i >= 0; i--) {
      const l = near(slices[i], f);
      if (!l || Math.abs(l.c - f.c) > f.w * 0.5 || l.w > f.w * 1.5) break;
      f = l; web = i;
    }
    // and forward from there to where the ring sits, a seventeenth of the hand past the web (about a centimetre)
    const track = (i0, i1) => { let l = f; for (let i = i0 + 1; i <= i1 && i < slices.length; i++) { const x = near(slices[i], l); if (!x || Math.abs(x.c - l.c) > l.w * 0.5) return null; l = x; } return l; };
    // (or where the scan's own ring was, pressed into the finger: `ringAt`, in the mesh's frame)
    const at0 = geo.userData.ringAt && _sv.fromArray(geo.userData.ringAt).applyMatrix4(toBone).dot(A);
    const iRing = at0 ? Math.max(web + 1, Math.round((at0 - aMax * 0.3) / step)) : web + Math.round((aMax * 0.06) / step), r0 = track(web, iRing), r1 = track(web, iRing + 3);
    if (!r0 || !r1) return null;
    const mid = (l) => A.clone().multiplyScalar(l.a).addScaledVector(C, l.c).addScaledVector(N, l.n);
    const p0 = mid(r0), dir = mid(r1).sub(p0).normalize();
    // the finger cut square to itself there: its loop's middle, and the radius that clears all of it
    const across = C.clone().addScaledVector(dir, -C.dot(dir)).normalize(), down = new THREE.Vector3().crossVectors(dir, across);
    if (down.dot(N) < 0) down.negate();
    const ls = cut(p0, dir, across, down), u0 = p0.dot(across), w0 = p0.dot(down);
    const l = ls.reduce((b, x) => (Math.hypot(x.c - u0, x.n - w0) < Math.hypot((b?.c ?? Infinity) - u0, (b?.n ?? Infinity) - w0) ? x : b), null);
    if (!l || Math.hypot(l.c - u0, l.n - w0) > r0.w * 0.5) return null;
    // (an oval as wide and as thick as the finger, grown until all but the odd point of it is inside: the band touches it
    // all round, its face on the back of the finger)
    const hu = l.w / 2, hw = l.t / 2, e = l.pts.map((p) => Math.hypot((p[1] - l.c) / hu, (p[2] - l.n) / hw)).sort((x, y) => x - y);
    const k = Math.max(1, e[Math.floor(e.length * 0.97)]), pad = aMax * 0.002;
    const pos = p0.clone().addScaledVector(across, l.c - u0).addScaledVector(down, l.n - w0);
    return (seats[key] = { pos, dir, up: down.negate(), ru: hu * k + pad, rw: hw * k + pad, a: r0.a, loops: ls.length });
  }

  apply(p) {
    const b = this.bones, r = this.rest;
    b.hips.position.set(r.hips.x + p.hx, r.hips.y + p.hy, r.hips.z + p.hz);
    b.hips.quaternion.setFromEuler(_e.set(p.hrx, p.hry, p.hrz));
    b.spine.quaternion.setFromEuler(_e.set(p.sx, p.sy, p.sz));
    b.chest.quaternion.setFromEuler(_e.set(p.cx, p.cy, p.cz));
    b.neck.quaternion.setFromEuler(_e.set(p.nx, p.ny, p.nz));
    b.head.quaternion.setFromEuler(_e.set(p.kx, p.ky, p.kz));
    this.aimArm('L', p.aL, p.tL, p.eL, p.wL);
    this.aimArm('R', p.aR, p.tR, p.eR, p.wR);
    b.thigh_L.quaternion.setFromEuler(_e.set(p.lLx, p.lLy, p.lLz));
    b.shin_L.quaternion.setFromAxisAngle(X, p.kL);
    b.foot_L.quaternion.setFromAxisAngle(X, p.fL);
    b.thigh_R.quaternion.setFromEuler(_e.set(p.lRx, p.lRy, p.lRz));
    b.shin_R.quaternion.setFromAxisAngle(X, p.kR);
    b.foot_R.quaternion.setFromAxisAngle(X, p.fR);
  }

  // Upper arm: shortest rotation from its rest direction to `dir`, then a twist about `dir`.
  // Elbow and wrist bend toward the front of the limb (positive = flex).
  aimArm(s, dir, twist, elbow, wrist) {
    const rest = this.arm[s];
    _v.set(dir[0], dir[1], dir[2]).normalize();
    _q.setFromUnitVectors(rest.upper, _v);
    _q2.setFromAxisAngle(_v, twist);
    this.bones[`upperArm_${s}`].quaternion.multiplyQuaternions(_q2, _q);
    _axis.crossVectors(rest.fore, Z).normalize();
    this.bones[`foreArm_${s}`].quaternion.setFromAxisAngle(_axis, elbow);
    this.bones[`hand_${s}`].quaternion.setFromAxisAngle(_axis, wrist);
  }

  capture(out) {
    BONE_ORDER.forEach((n, i) => this.bones[n].quaternion.toArray(out.q, i * 4));
    const h = this.bones.hips.position, r = this.rest.hips;
    out.hp[0] = h.x - r.x; out.hp[1] = h.y - r.y; out.hp[2] = h.z - r.z;
    return out;
  }

  applyQ(p) {
    BONE_ORDER.forEach((n, i) => this.bones[n].quaternion.fromArray(p.q, i * 4));
    const r = this.rest.hips;
    this.bones.hips.position.set(r.x + p.hp[0], r.y + p.hp[1], r.z + p.hp[2]);
  }

  // World position of a bone (e.g. to attach props or aim cameras).
  bonePosition(name, target = new THREE.Vector3()) {
    return this.bones[name].getWorldPosition(target);
  }
}

// Crossfades between pose generators and layers procedural motion on top. A generator is either
// a function (out, t, dt) => param pose, or an object with sample(outQPose, rig) and an optional
// update(dt) (mocap). Several rigs can follow one animator (both bodies during the transformation).
export class Animator {
  constructor(rig) {
    this.states = [];
    this.setRig(rig);
    this.param = makePose();
    this.gen = null;
    this.t = 0;
    this.fade = 1;
    this.fadeTime = 0.4;
    this.overlay = null; // (paramPose, t, dt) => void, for param generators
    this.post = null; // (rig, dt) => void, after every layer (a held prop's wrist, say)
    this.breath = 0; // the param poses and the mocap clips carry their own breathing
    this.lean = { pitch: 0, roll: 0, yaw: 0 }; // yaw turns the chest (a gesture following a hand)
    this.twist = 0; // radians the hips (so the legs) turn toward the travel while strafing; the chest turns back
    this.armSpread = 0; // radians the upper arms swing out from the body (bulky characters' hands clear their armour)
    this.look = { target: null, weight: 0, w: 0, yaw: 0, pitch: 0, maxYaw: 0.85 };
    this.arms = { L: { target: null, weight: 0, w: 0, pole: null, keepHand: false }, R: { target: null, weight: 0, w: 0, pole: null, keepHand: false } };
    this.feet = { ground: null, offL: 0, offR: 0, drop: 0 };
    this.gestures = [];
  }

  get rig() { return this.states[0].rig; }

  setRig(rig) {
    const prev = this.states[0];
    const st = this.states.find((s) => s.rig === rig) ?? { rig, cur: new QPose(), from: new QPose(), tgt: new QPose() };
    if (!this.states.includes(st)) {
      if (prev) { st.cur.copy(prev.cur); st.from.copy(prev.from); } else rig.capture(st.cur);
    }
    this.states = [st];
    rig.applyQ(st.cur);
  }

  addRig(rig) {
    const st = { rig, cur: new QPose().copy(this.states[0].cur), from: new QPose().copy(this.states[0].from), tgt: new QPose() };
    this.states.push(st);
    rig.applyQ(st.cur);
  }
  // (one of the added ones taken off again: Carol out of her violet light)
  removeRig(rig) { if (this.states.length > 1) this.states = this.states.filter((s) => s.rig !== rig); }

  play(gen, fadeTime = 0.45) {
    if (gen === this.gen) return;
    for (const s of this.states) s.from.copy(s.cur);
    this.gen = gen;
    this.fade = fadeTime > 0 ? 0 : 1;
    this.fadeTime = fadeTime;
  }

  // Look at a world point (or null to look ahead). weight 0..1 eases in and out.
  lookAt(target, weight = 1) { this.look.target = target; this.look.weight = target ? weight : 0; }

  // Reach a hand to a world point (Vector3 or function returning one); null releases it.
  // `rate` is how fast the arm blends in and out (higher snaps, e.g. for a punch).
  reach(side, target, { weight = 1, pole = null, keepHand = false, rate = 5 } = {}) {
    const arm = this.arms[side];
    // a new target for an arm already up (a gesture taking over from a stance, a stance from a point) is
    // crossfaded from where the hand was going: the target switched in a frame and the hand snapped
    // across at 17 m/s (Carol's point at the bench on the pier)
    // (not a fast reach: a punch or a cut, rate 18, wants its snap)
    if (target && arm.target && target !== arm.target && arm.w > 0.05 && arm.last && rate <= 12) { (arm.from ??= new THREE.Vector3()).copy(arm.last); arm.blend = 0; }
    else if (rate > 12) arm.blend = 1;
    Object.assign(arm, { weight: target ? weight : 0, pole: target ? pole : arm.pole, keepHand, rate });
    if (target) arm.target = target; // released arms keep their target while they ease out
  }

  // Procedural head gesture: 'nod', 'shake', 'beat' (one dip, for emphasis while talking), 'chin'
  // (a lift, looking down the nose) or 'tilt' (negative amount tilts the other way).
  gesture(kind, duration = 1.1, amount = 1) { this.gestures.push({ kind, t: 0, duration, amount }); }

  update(dt) {
    if (this.freeze) return; // (held as it is: sealed in crystal)
    this.t += dt;
    if (!this.gen) return;
    if (this.impact && (this.impact.t += dt) >= this.impact.duration) this.impact = null;
    let param = null;
    if (typeof this.gen === 'function') {
      param = this.gen(this.param, this.t, dt);
      this.overlay?.(param, this.t, dt);
    } else this.gen.update?.(dt);
    let k = 1;
    if (this.fade < 1) {
      this.fade = Math.min(1, this.fade + dt / this.fadeTime);
      k = ease.inOut(this.fade);
    }
    const lk = this.look, primary = this.states[0].rig;
    lk.w = damp(lk.w, lk.weight, 4, dt);
    for (const side of ['L', 'R']) { const a = this.arms[side]; a.w = damp(a.w, a.weight, a.rate ?? 5, dt); }
    this.gestures = this.gestures.filter((g) => (g.t += dt) < g.duration);

    for (const s of this.states) {
      if (param) { s.rig.apply(param); s.rig.capture(s.tgt); } else this.gen.sample(s.tgt, s.rig);
      if (k < 1) blendQPose(s.cur, s.from, s.tgt, k); else s.cur.copy(s.tgt);
      s.rig.applyQ(s.cur);
      this.applyLayers(s.rig, dt, s.rig === primary);
    }
  }

  applyLayers(rig, dt, primary) {
    const b = rig.bones, root = rig.root;
    root.updateMatrixWorld(true);
    root.getWorldQuaternion(_q3);
    // breathing in the chest
    if (this.breath) b.chest.quaternion.multiply(_q.setFromAxisAngle(X, Math.sin(this.t * 1.6) * 0.016 * this.breath));
    // momentum lean: pitch about the character's right axis, roll about its forward axis, and a turn
    // of the chest about its up axis
    const { pitch, roll, yaw = 0 } = this.lean;
    if (Math.abs(pitch) + Math.abs(roll) + Math.abs(yaw) > 1e-4) {
      _q.setFromAxisAngle(_v.copy(Y).applyQuaternion(_q3), yaw * 0.5)
        .multiply(_q2.setFromAxisAngle(_v.copy(X).applyQuaternion(_q3), pitch * 0.5))
        .multiply(_q4.setFromAxisAngle(_v2.copy(Z).applyQuaternion(_q3), roll * 0.5));
      rotateBoneWorld(b.spine, _q);
      rotateBoneWorld(b.chest, _q);
      root.updateMatrixWorld(true);
    }
    // strafing: the hips turn toward the travel, the spine and chest turn the upper body back square
    if (Math.abs(this.twist) > 1e-4) {
      const up = _axis.copy(Y).applyQuaternion(_q3);
      rotateBoneWorld(b.hips, _q.setFromAxisAngle(up, this.twist));
      rotateBoneWorld(b.spine, _q.setFromAxisAngle(up, -this.twist * 0.55));
      rotateBoneWorld(b.chest, _q.setFromAxisAngle(up, -this.twist * 0.45));
      root.updateMatrixWorld(true);
    }
    // Transfer the load through the knees and waist before solving the arm.
    const punch = this.punch;
    if (punch && !this.impact) {
      const up = _axis.copy(Y).applyQuaternion(_q3);
      rotateBoneWorld(b.hips, _q.setFromAxisAngle(up,punch.turn));
      b.hips.position.y -= punch.dip;
      b.spine.quaternion.multiply(_q.setFromAxisAngle(X,punch.pitch));
      b.chest.quaternion.multiply(_q.setFromAxisAngle(Z,punch.roll));
      for (const side of ['L','R']) {
        const bend = punch.dip * (side === punch.side ? 3.4 : 2.4);
        b['thigh_'+side].quaternion.multiply(_q.setFromAxisAngle(X,-bend));
        b['shin_'+side].quaternion.multiply(_q.setFromAxisAngle(X,2*bend));
      }
      root.updateMatrixWorld(true);
    }
    // arms set out from a bulky body, about the character's forward axis
    if (this.armSpread) {
      for (const [side, sgn] of [['L', 1], ['R', -1]]) rotateBoneWorld(b[`upperArm_${side}`], _q.setFromAxisAngle(_v.copy(Z).applyQuaternion(_q3), sgn * this.armSpread));
      root.updateMatrixWorld(true);
    }
    // head gestures
    for (const g of this.gestures) {
      const e = Math.sin(Math.PI * (g.t / g.duration)) * g.amount;
      let axis = X, a;
      if (g.kind === 'nod') a = Math.sin(g.t * 11) * 0.16 * e;
      else if (g.kind === 'shake') { axis = Y; a = Math.sin(g.t * 13) * 0.22 * e; }
      else if (g.kind === 'beat') a = 0.13 * e;
      else if (g.kind === 'chin') a = -0.14 * e;
      else { axis = Z; a = 0.16 * e; }
      b.head.quaternion.multiply(_q.setFromAxisAngle(axis, a));
    }
    this.applyLook(rig, dt, primary);
    for (const side of ['L', 'R']) {
      const arm = this.arms[side];
      if (arm.w < 0.002 || !arm.target) continue;
      let target = typeof arm.target === 'function' ? arm.target() : arm.target;
      if (!target) continue;
      if (arm.from && arm.blend < 1) {
        if (primary) arm.blend = Math.min(1, arm.blend + dt / ARM_BLEND);
        target = (arm.mixed ??= new THREE.Vector3()).copy(arm.from).lerp(target, ease.inOut(arm.blend));
      }
      if (primary) (arm.last ??= new THREE.Vector3()).copy(target);
      const pole = _v2.copy(arm.pole ?? (side === 'L' ? _polL : _polR)).applyQuaternion(_q3);
      root.updateMatrixWorld(true);
      solveTwoBone(b[`upperArm_${side}`], b[`foreArm_${side}`], b[`hand_${side}`], target, pole, arm.w, arm.keepHand);
    }
    this.applyFeet(rig, dt, primary);
    this.post?.(rig, dt);
    if (this.impact) impactPose(rig, this.impact);
  }

  applyLook(rig, dt, primary) {
    const lk = this.look;
    if (lk.w < 0.002 && Math.abs(lk.yaw) + Math.abs(lk.pitch) < 1e-3) return;
    const b = rig.bones, root = rig.root;
    root.updateMatrixWorld(true);
    if (primary) {
      let yaw = 0, pitch = 0;
      const target = typeof lk.target === 'function' ? lk.target() : lk.target;
      if (target) {
        const head = b.head.getWorldPosition(_v);
        const dir = _v2.copy(target).sub(head).applyQuaternion(_q.copy(_q3).invert());
        // current head facing, relative to the body
        const fwd = Z.clone().applyQuaternion(b.head.getWorldQuaternion(_q2)).applyQuaternion(_q);
        const want = [clamp(Math.atan2(dir.x, dir.z), -lk.maxYaw, lk.maxYaw), clamp(Math.atan2(dir.y, Math.hypot(dir.x, dir.z)), -0.5, 0.4)];
        const have = [Math.atan2(fwd.x, fwd.z), Math.atan2(fwd.y, Math.hypot(fwd.x, fwd.z))];
        yaw = (want[0] - have[0]) * lk.w; pitch = (want[1] - have[1]) * lk.w;
      }
      lk.yaw = damp(lk.yaw, yaw, 4, dt);
      lk.pitch = damp(lk.pitch, pitch, 4, dt);
    }
    // shared between neck and head, yaw about the body's up axis then pitch about its right axis
    for (const [bone, share] of [[b.neck, 0.5], [b.head, 0.5]]) {
      _q.setFromAxisAngle(_v.copy(Y).applyQuaternion(_q3), lk.yaw * share)
        .multiply(_q2.setFromAxisAngle(_v2.copy(X).applyQuaternion(_q3), -lk.pitch * share));
      rotateBoneWorld(bone, _q);
      bone.updateMatrixWorld(true);
    }
  }

  // Keep the feet on uneven ground: lower the hips for the lower foot, bend the other leg.
  applyFeet(rig, dt, primary) {
    const f = this.feet;
    if (!f.ground) return;
    const b = rig.bones, root = rig.root;
    root.updateMatrixWorld(true);
    const base = root.getWorldPosition(_v).y;
    if (primary) {
      const pl = b.foot_L.getWorldPosition(_v2), offL = clamp(f.ground(pl.x, pl.z) - base, -0.3, 0.3);
      const pr = b.foot_R.getWorldPosition(_v2), offR = clamp(f.ground(pr.x, pr.z) - base, -0.3, 0.3);
      f.offL = damp(f.offL, offL, 18, dt);
      f.offR = damp(f.offR, offR, 18, dt);
      f.drop = damp(f.drop, Math.min(0, f.offL, f.offR), 12, dt);
    }
    if (Math.abs(f.offL) + Math.abs(f.offR) < 0.004) return;
    b.hips.position.y += f.drop / Math.max(1e-3, root.getWorldScale(_v2).y);
    root.updateMatrixWorld(true);
    const fwd = _v2.copy(Z).applyQuaternion(_q3);
    for (const [side, off] of [['L', f.offL], ['R', f.offR]]) {
      const target = b[`foot_${side}`].getWorldPosition(new THREE.Vector3());
      target.y += off - f.drop;
      solveTwoBone(b[`thigh_${side}`], b[`shin_${side}`], b[`foot_${side}`], target, fwd, 1, true);
    }
  }
}
const _polL = new THREE.Vector3(0.45, -0.55, -0.7), _polR = new THREE.Vector3(-0.45, -0.55, -0.7); // elbows out, down, back
const ARM_BLEND = 0.4; // seconds a hand takes from one target to the next
