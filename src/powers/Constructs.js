import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

// Every construct the ring can make, in wheel order (clockwise from the top). `cost` is ring charge
// in percent per use, `drain` per second while held; `range` is [min, max] metres from Hal.
export const CONSTRUCTS = [
  { id: 'fist', name: 'Fist', kind: 'attack', cost: 13, damage: [42, 56, 69, 98], range: [3, 12], desc: 'A giant fist swung in a hook across where you aim, hitting everything in its arc: a right, a left, a rising uppercut and a two-fist smash. Breaks a guard. Reaches 12 m.' },
  { id: 'gatling', name: 'Gatling', kind: 'attack', cost: 1, perShot: 0.12, rate: 14, damage: 6, range: [2, 45], desc: 'Rotary cannon. Hold to spin up and fire. Reaches 45 m.' },
  { id: 'sword', name: 'Sword', kind: 'attack', cost: 3, perSwing: 0.8, damage: 24, range: [0, 5], desc: 'A blade of light. Click to cut; click in rhythm for a three-cut combo. Lunges at a target you aim at.' },
  { id: 'staff', name: 'Staff', kind: 'attack', cost: 3, perSwing: 0.7, damage: 18, range: [0, 5], desc: 'A quarterstaff of light, in both hands. Wide sweeps that knock people back without cutting them: for a crowd. Click in rhythm for the combo.' },
  { id: 'hammer', name: 'Hammer', kind: 'attack', cost: 12, damage: 110, range: [4.5, 16], desc: 'A sledgehammer brought down where you aim. Breaks what it lands on. Reaches 16 m.' },
  { id: 'axe', name: 'Axe', kind: 'utility', desc: 'Cut through debris and wreckage.' },
  { id: 'bubble', name: 'Bubble', kind: 'utility', cost: 10, range: [3, 40], life: 15, desc: 'Tap to trap. In free roam, hold click or RT to carry a person or car. Release to set down. The 15 s timer pauses in transit. Police collect suspects.' },
  { id: 'wall', name: 'Wall', kind: 'defense', cost: 10, range: [2.5, 20], life: 20, desc: 'A barrier raised where you aim. Holds for 20 s.' },
  { id: 'shield', name: 'Shield', kind: 'defense', cost: 2, drain: 3, desc: 'Raise just before impact to parry, regain charge and empower your next strike. Holding too long breaks your guard.' },
];
// The ring's second tier, on 3 (the user, 2026-11-27), each opened at its `level` (story/Life.js). The Energy Blast:
// the ring's light poured out raw, a beam held on the button: it hits hard (`damage` a tick, `rate` ticks a second, at
// the first thing in its way) and it burns out fast, the charge (`drain` %/s while it pours, `cost` to light it) and
// the ring (`burn` s of it held and the ring has to cool, `cool` s from burned out to lit again). Costs fall with the
// level like every construct's.
export const TIER2 = [
  { id: 'blast', name: 'Energy Blast', kind: 'attack', tier: 2, level: 10, cost: 5, drain: 15, damage: 16, rate: 10, burn: 2.3, cool: 1.6, range: [2, 55],
    desc: 'The ring’s light poured out raw: a beam held on the button that tears through whatever it meets. Hits hard, drinks the charge and burns the ring out in a couple of seconds; let it cool. Reaches 55 m.' },
];
export const constructInfo = (id) => CONSTRUCTS.find((c) => c.id === id) ?? TIER2.find((c) => c.id === id);
export const KINDS = { attack: 'Attack', defense: 'Defense', utility: 'Utility' };

const NOISE = /* glsl */ `
  float cHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float cNoise(vec3 x) {
    vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(cHash(i), cHash(i + vec3(1,0,0)), f.x), mix(cHash(i + vec3(0,1,0)), cHash(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(cHash(i + vec3(0,0,1)), cHash(i + vec3(1,0,1)), f.x), mix(cHash(i + vec3(0,1,1)), cHash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  float hexDist(vec2 p) { p = abs(p); return max(dot(p, vec2(0.5, 0.8660254)), p.x); }
  // 1 on the borders of a hex grid with cells of size s
  float hexLines(vec2 uv, float s) {
    uv /= s;
    const vec2 r = vec2(1.0, 1.7320508), h = r * 0.5;
    vec2 a = mod(uv, r) - h, b = mod(uv - h, r) - h;
    vec2 g = dot(a, a) < dot(b, b) ? a : b;
    return 1.0 - smoothstep(0.03, 0.075, 0.5 - hexDist(g));
  }
  // running-bond brickwork, rows of height s
  float brickLines(vec2 uv, float s) {
    uv /= s;
    float row = floor(uv.y);
    uv.x += mod(row, 2.0) * 0.5 * 2.2;
    vec2 f = fract(vec2(uv.x / 2.2, uv.y));
    vec2 e = min(f, 1.0 - f) * vec2(2.2, 1.0);
    return 1.0 - smoothstep(0.035, 0.08, min(e.x, e.y));
  }
`;

const VERT = /* glsl */ `
  uniform float uInflate;
  varying vec3 vN, vV, vL, vLN, vW;
  void main() {
    vec3 p = position + normal * uInflate;
    vL = position; vLN = normal;
    vec4 w = modelMatrix * vec4(p, 1.0);
    vW = w.xyz;
    vN = normalize(mat3(modelMatrix) * normal);
    vV = normalize(cameraPosition - w.xyz);
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;

// pattern: 0 none, 1 hex, 2 brick. emblem: draws the lantern emblem on the +Z face.
const FRAG = /* glsl */ `
  uniform float uTime, uForm, uOpacity, uGhost, uPattern, uScale, uEmblem, uHit, uOutline;
  uniform vec3 uColor, uRim, uHitPos;
  uniform vec2 uFadeZ;
  varying vec3 vN, vV, vL, vLN, vW;
  ${NOISE}
  float pattern(vec3 p, vec3 n) {
    if (uPattern < 0.5) return 0.0;
    vec3 a = abs(n);
    vec2 uv = a.z >= a.x && a.z >= a.y ? p.xy : a.x >= a.y ? p.zy : p.xz;
    return uPattern < 1.5 ? hexLines(uv, uScale) : brickLines(uv, uScale);
  }
  float emblem(vec2 p) {
    float ring = abs(length(p) - 0.25) - 0.045;
    float bars = max(abs(abs(p.y) - 0.205) - 0.035, abs(p.x) - 0.43);
    return 1.0 - smoothstep(0.0, 0.012, min(ring, bars));
  }
  void main() {
    float fres = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.2);
    vec3 q = vL * 2.6 + vec3(0.0, -uTime * 0.7, uTime * 0.25);
    float flow = cNoise(q) * 0.6 + cNoise(q * 2.7) * 0.4;
    float lines = pattern(vL, vLN);
    float mark = uEmblem > 0.5 && vLN.z > 0.5 ? emblem(vL.xy - vec2(0.0, 0.12)) : 0.0;
    // formation: the shape fills in through noise, with a bright crackling edge
    float field = cNoise(vL * 4.5) * 0.75 + cNoise(vL * 13.0) * 0.25;
    float gap = uForm * 1.15 - field;
    if (gap < 0.0) discard;
    float edge = 1.0 - smoothstep(0.0, 0.09, gap);
    float fadeZ = uFadeZ.x < uFadeZ.y ? smoothstep(uFadeZ.x, uFadeZ.y, vL.z) : 1.0;
    float ripple = 0.0;
    if (uHit > 0.0) { float d = distance(vW, uHitPos); ripple = exp(-pow((d - (1.0 - uHit) * 1.8) * 5.0, 2.0)) * uHit; }
    vec3 col; float alpha;
    if (uOutline > 0.5) {
      col = uRim * 0.85;
      alpha = (0.5 + 0.5 * fres) * uOpacity;
    } else if (uGhost > 0.5) {
      float scan = 0.55 + 0.45 * sin(vW.y * 38.0 - uTime * 7.0);
      float flick = 0.88 + 0.12 * sin(uTime * 41.0) * sin(uTime * 17.0);
      col = uColor * (0.035 + fres * 0.5 + lines * 0.22 + mark * 0.3) * scan * flick;
      alpha = 1.0;
    } else {
      // lit from above so the form reads (knuckles, finger joints, the curve of a shield)
      float lam = 0.5 + 0.5 * dot(normalize(vN), vec3(-0.3, 0.86, 0.4));
      col = uColor * (0.22 + 0.78 * lam * lam) * (0.75 + 0.4 * flow) + uRim * (fres * 0.75 + lines * 0.55 + mark * 1.2 + ripple * 2.0);
      alpha = uOpacity * clamp(0.5 + 0.2 * flow + fres * 0.4 + lines * 0.3 + mark * 0.5, 0.0, 1.0);
    }
    col += uRim * edge * 2.5;
    alpha = min(1.0, alpha + edge);
    gl_FragColor = vec4(col * fadeZ * (uGhost > 0.5 || uOutline > 0.5 ? uOpacity : 1.0), alpha * fadeZ);
  }
`;

const GREEN = new THREE.Color(0.05, 0.72, 0.2), RIM = new THREE.Color(0.16, 1.45, 0.42);
// the light new constructs are made in (the ring's own green, unless a story's changed it: the White Lantern's white,
// story/Vessel.js): so a construct's first frame is already the right colour
const LIGHT_NOW = { color: GREEN.clone(), rim: RIM.clone() };
export function constructLight(color = GREEN, rim = RIM) { LIGHT_NOW.color.copy(color); LIGHT_NOW.rim.copy(rim); }
// the yellow light of fear (Sinestro's, from Part Six), and a construct turned to it
export const FEAR = { color: new THREE.Color(0.75, 0.46, 0.02), rim: new THREE.Color(1.5, 0.95, 0.1), spark: [[5, 3.4, 0.5, 1], [1.2, 0.6, 0.05, 0]], light: 0xffc040 };
export function fearLight(group) {
  for (const u of [group.userData.u, group.userData.ou]) { u.uColor.value.copy(FEAR.color); u.uRim.value.copy(FEAR.rim); }
  if (group.userData.trailU) group.userData.trailU.uTrail.value.set(1.2, 0.75, 0.08);
  return group;
}
// rage's light (Part Nine): the Red Lanterns' constructs, the colour of their blood
export const RAGE = { color: new THREE.Color(0.7, 0.03, 0.015), rim: new THREE.Color(1.6, 0.14, 0.05), spark: [[5, 0.6, 0.2, 1], [1.2, 0.05, 0.02, 0]], light: 0xff2810 };
export function rageLight(group) {
  for (const u of [group.userData.u, group.userData.ou]) { u.uColor.value.copy(RAGE.color); u.uRim.value.copy(RAGE.rim); }
  if (group.userData.trailU) group.userData.trailU.uTrail.value.set(1.2, 0.08, 0.03);
  return group;
}
const GHOST = new THREE.Color(0.4, 1.3, 0.95), BAD = new THREE.Color(1.5, 0.3, 0.16), GHOST0 = GHOST.clone();
// (and where the next one would go, its ghost, in the same light)
export function constructGhost(color = GHOST0) { GHOST.copy(color); }

function uniforms(opts) {
  return {
    uTime: { value: 0 }, uForm: { value: 1 }, uOpacity: { value: 1 }, uGhost: { value: 0 }, uOutline: { value: 0 },
    uPattern: { value: 0 }, uScale: { value: 0.25 }, uEmblem: { value: 0 }, uInflate: { value: 0 },
    uHit: { value: 0 }, uHitPos: { value: new THREE.Vector3() }, uFadeZ: { value: new THREE.Vector2(0, 0) },
    uColor: { value: LIGHT_NOW.color.clone() }, uRim: { value: LIGHT_NOW.rim.clone() },
    ...Object.fromEntries(Object.entries(opts).map(([k, v]) => [k, { value: v }])),
  };
}

// The solid construct: translucent green body, bright fresnel rim, panel lines, plus an additive
// inverted-hull outline for the hard bright edge of the reference constructs. A depth-only pass
// first means only the nearest surface is coloured (no inner parts stacking up through the glass).
export function constructMesh(geometry, opts = {}) {
  const u = uniforms(opts);
  const depth = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: FRAG, colorWrite: false }));
  const body = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, depthFunc: THREE.LessEqualDepth }));
  const ou = { ...u, uOutline: { value: 1 }, uInflate: { value: opts.outline ?? 0.022 } };
  const outline = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ uniforms: ou, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.BackSide }));
  depth.renderOrder = 19;
  body.renderOrder = 20;
  outline.renderOrder = 21;
  const group = new THREE.Group();
  group.add(depth, body, outline);
  group.userData.u = u;
  group.userData.ou = ou;
  group.userData.set = (name, value) => { u[name].value = value; ou[name].value = value; };
  return group;
}

// Hologram preview of where a construct will form.
export function ghostMesh(geometry, opts = {}) {
  const u = uniforms({ ...opts, uGhost: 1, uOpacity: 0.85 });
  u.uColor.value.copy(GHOST);
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  mesh.renderOrder = 22;
  mesh.userData.u = u;
  mesh.userData.valid = (ok) => u.uColor.value.copy(ok ? GHOST : BAD);
  return mesh;
}

// A construct in the shape of a model (a downloaded prop): its meshes merged, positions and normals
// only, scaled to `length` along Z and centred. The prop faces +Z, so the construct does.
export function shapeOf(object, length) {
  object.updateMatrixWorld(true);
  const parts = [];
  object.traverse((o) => {
    if (!o.isMesh) return;
    const g = new THREE.BufferGeometry();
    const src = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry;
    g.setAttribute('position', src.attributes.position.clone());
    g.applyMatrix4(o.matrixWorld);
    g.computeVertexNormals();
    parts.push(g);
  });
  const geo = mergeGeometries(parts);
  geo.computeBoundingBox();
  const b = geo.boundingBox, c = b.getCenter(new THREE.Vector3()), k = length / (b.max.z - b.min.z);
  geo.translate(-c.x, -c.y, -c.z).scale(k, k, k);
  return geo;
}

// ------------------------------------------------------------------------------------- shapes
const box = (w, h, d, x, y, z, r = 0.08, rot) => {
  const g = new RoundedBoxGeometry(w, h, d, 3, r);
  if (rot) g.applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)));
  return g.translate(x, y, z);
};

// A clenched right fist, knuckles toward +Z, back of the hand up, thumb on +X (the hand's inside),
// trailing a forearm that fades out behind it. About 1 m across.
export function fistGeometry() {
  const parts = [];
  const pad = (x,y,z,w,h,d,roll=0,pitch=0) => {
    parts.push(new THREE.SphereGeometry(1,16,10).scale(w,h,d).rotateX(pitch).rotateZ(roll).translate(x,y,z));
  };
  pad(0,.015,-.04,.45,.295,.47);
  pad(.15,-.09,-.095,.29,.235,.32,-.3);
  // Staggered knuckles, curled middle joints, tucked tips and extensor ridges.
  for (const [x,y,z,r] of [[.292,.095,.313,.123],[.093,.12,.355,.125],[-.105,.108,.33,.118],[-.285,.072,.275,.106]]) {
    pad(x,y,z,r,r*1.21,.176,-x*.41);
    pad(x,y-.156,z+.066,r*.95,.18,.113,-x*.16,-.16);
    pad(x,y-.28,z-.047,r*.88,.098,.149,0,.39);
    pad(x*.78,y+.087,.05,r*.82,.081,.3,-x*.21,.19);
  }
  pad(.376,-.105,.12,.15,.156,.278,.18,-.22);
  pad(.263,-.202,.385,.233,.103,.135,.32,-.08);
  pad(.113,-.229,.435,.129,.087,.095,.06);
  parts.push(new THREE.CylinderGeometry(.29,.238,1.15,28,1,true).rotateX(Math.PI/2).scale(1.24,.95,1).translate(0,-.025,-.83));
  const geo = mergeGeometries(parts.map((g) => { g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g; }));
  return mergeVertices(geo, 1e-4).scale(1.08, 1.08, 1.08);
}

// A geometry's mirror image across x (the left fist from the right): its triangles' winding turned
// back so their fronts still face out.
export function mirrorX(src) {
  const geo = src.clone().scale(-1, 1, 1);
  const idx = geo.index;
  if (idx) for (let i = 0; i < idx.count; i += 3) { const b = idx.getX(i + 1); idx.setX(i + 1, idx.getX(i + 2)); idx.setX(i + 2, b); }
  return geo; // (the normals were mirrored with the positions)
}

// An open right hand, palm up (+Y), fingers toward +Z curling up at the tips, as if it had caught
// something dropped into it; the thumb out on -X, the wrist behind it toward -Z fading out (use
// uFadeZ (-1.15, -0.45)). About 2 m from the wrist to the middle fingertip at scale 1: the ring makes
// it giant (the falling jet). Built like the fist, from rounded boxes, the fingers as chains of
// segments each turned up about its knuckle.
export function handGeometry() {
  const parts = [box(0.96, 0.28, 0.98, 0, 0, 0.08, 0.14)]; // the palm
  parts.push(box(0.38, 0.2, 0.36, 0.28, 0.06, -0.26, 0.11), box(0.34, 0.18, 0.34, -0.25, 0.05, -0.24, 0.1)); // the heel's two pads
  const chain = (start, yaw, segs) => {
    const m = new THREE.Matrix4().makeTranslation(...start).multiply(new THREE.Matrix4().makeRotationY(yaw));
    for (const [len, w, h, curl, r] of segs) {
      m.multiply(new THREE.Matrix4().makeRotationX(-curl));
      parts.push(box(w, h, len + r, 0, 0, len / 2, r).applyMatrix4(m));
      m.multiply(new THREE.Matrix4().makeTranslation(0, 0, len));
    }
  };
  // index to little finger (x from +0.33 to -0.33, on the hand's outer side), longest in the middle
  for (const [x, w, L, c] of [[0.34, 0.2, 0.92, 0.3], [0.115, 0.21, 1.0, 0.34], [-0.115, 0.205, 0.96, 0.33], [-0.33, 0.18, 0.78, 0.38]]) {
    chain([x, 0.02, 0.5], (x / 0.33) * 0.05, [[L * 0.42, w, 0.2, c * 0.55, 0.09], [L * 0.32, w * 0.96, 0.18, c, 0.085], [L * 0.26, w * 0.9, 0.16, c * 1.25, 0.075]]);
  }
  // the thumb, out from the palm's side and up
  chain([-0.42, 0.0, -0.05], -0.95, [[0.4, 0.26, 0.24, 0.25, 0.11], [0.34, 0.23, 0.2, 0.45, 0.1], [0.26, 0.2, 0.18, 0.55, 0.085]]);
  parts.push(new THREE.CylinderGeometry(0.34, 0.3, 0.9, 32, 1, true).rotateX(Math.PI / 2).scale(1.3, 0.8, 1).translate(0, -0.02, -0.72)); // the wrist, fading out
  const geo = mergeGeometries(parts.map((g) => { g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g; }));
  return mergeVertices(geo, 1e-4);
}

// A sledgehammer: the head's long axis along X (its two faces at ±X), the handle down -Y from it
// to the pommel at y -2.25 (HAMMER.pommel), the emblem on the head's +Z side (the construct shader
// draws it there, centred at y 0.12, so the head is centred on that). About 2.4 m long at scale 1.
export const HAMMER = { pommel: -2.3, centre: 0.12, face: 0.66 };
// the bubble trap's sphere (a unit sphere, scaled to what it holds)
export function bubbleGeometry() { return new THREE.SphereGeometry(1, 48, 32); }

export function hammerGeometry() {
  const c = HAMMER.centre, parts = [box(1.06, 0.68, 0.68, 0, c, 0, 0.08)];
  for (const sx of [-1, 1]) {
    parts.push(box(0.11, 0.76, 0.76, sx * 0.47, c, 0, 0.045)); // a band at each end
    parts.push(new THREE.CylinderGeometry(0.32, 0.37, 0.14, 32).rotateZ(Math.PI / 2).translate(sx * 0.59, c, 0)); // the face, flared
  }
  parts.push(box(0.24, 0.18, 0.74, 0, c - 0.38, 0, 0.05)); // the eye's collar under the head
  parts.push(new THREE.CylinderGeometry(0.09, 0.078, 1.85, 16).translate(0, c - 0.34 - 0.92, 0)); // the handle
  for (let i = 0; i < 5; i++) parts.push(new THREE.CylinderGeometry(0.1, 0.1, 0.075, 16).translate(0, HAMMER.pommel + 0.2 + i * 0.105, 0)); // the grip's wraps
  parts.push(new THREE.SphereGeometry(0.13, 16, 10).scale(1, 0.7, 1).translate(0, HAMMER.pommel, 0)); // the pommel
  const geo = mergeGeometries(parts.map((g) => { g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g; }));
  return mergeVertices(geo, 1e-4);
}

// A heater shield facing +Z, curved toward its bearer, ~1.35 m wide and 1.75 m tall.
export function shieldGeometry() {
  const w = 0.78, s = new THREE.Shape();
  s.moveTo(-w, 0.92);
  s.quadraticCurveTo(0, 1.04, w, 0.92);
  s.lineTo(w, 0.3);
  s.quadraticCurveTo(w * 0.96, -0.58, 0, -1.02);
  s.quadraticCurveTo(-w * 0.96, -0.58, -w, 0.3);
  s.closePath();
  let geo = new THREE.ExtrudeGeometry(s, { depth: 0.04, curveSegments: 28, bevelEnabled: true, bevelThickness: 0.035, bevelSize: 0.035, bevelSegments: 3 });
  geo.deleteAttribute('uv');
  geo.deleteAttribute('normal');
  geo = mergeVertices(geo, 1e-4);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i);
    p.setZ(i, p.getZ(i) - 0.02 - 0.22 * (x / w) ** 2 - 0.05 * (y + 0.1) ** 2);
  }
  geo.computeVertexNormals();
  return geo.scale(0.86, 0.86, 0.86);
}

// A rotary cannon held at the hip, barrels along +Z. Returns the spinning barrel cluster and the
// static body separately, plus where the hands go (local space).
export function gatlingGeometry() {
  const strip = (g) => { g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g; };
  const barrels = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    barrels.push(new THREE.CylinderGeometry(0.026, 0.026, 0.95, 10, 1).rotateX(Math.PI / 2).translate(Math.cos(a) * 0.075, Math.sin(a) * 0.075, 0.62));
  }
  for (const [z, r, d] of [[1.04, 0.112, 0.05], [0.62, 0.1, 0.04], [0.2, 0.118, 0.14]]) barrels.push(new THREE.CylinderGeometry(r, r, d, 24).rotateX(Math.PI / 2).translate(0, 0, z));
  barrels.push(new THREE.CylinderGeometry(0.035, 0.035, 1.0, 10).rotateX(Math.PI / 2).translate(0, 0, 0.6)); // spindle
  const body = [
    box(0.26, 0.27, 0.5, 0, 0, -0.14, 0.06),
    box(0.2, 0.08, 0.34, 0, 0.17, -0.12, 0.03), // top rail
    new THREE.CylinderGeometry(0.15, 0.15, 0.22, 28).rotateZ(Math.PI / 2).translate(-0.24, -0.02, -0.12), // ammo drum
    new THREE.TorusGeometry(0.11, 0.022, 8, 20, Math.PI).translate(0, 0.21, 0.02).rotateX(0), // carry handle
    box(0.06, 0.17, 0.08, 0, -0.2, -0.3, 0.025, [0.35, 0, 0]), // pistol grip
    box(0.05, 0.05, 0.22, 0.13, -0.08, 0.22, 0.02), // fore-grip rail
  ];
  const merge = (parts) => mergeVertices(mergeGeometries(parts.map(strip)), 1e-4);
  return { barrels: merge(barrels), body: merge(body), grip: new THREE.Vector3(0, -0.24, -0.31), fore: new THREE.Vector3(0.14, -0.11, 0.28), muzzle: new THREE.Vector3(0, 0, 1.1) };
}

// A straight sword along +Y, hilt at the origin: a long diamond-section blade, a guard shaped like the
// emblem (its two bars and ring), a short grip and a pommel. About 1.3 m.
export function swordGeometry() {
  const strip = (g) => { g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g; };
  const parts = [
    new THREE.CylinderGeometry(0.029, 0.037, 0.92, 4, 1).scale(1, 1, 0.3).translate(0, 0.63, 0), // blade
    new THREE.CylinderGeometry(0.0, 0.029, 0.2, 4, 1).scale(1, 1, 0.3).translate(0, 1.19, 0), // point
    box(0.34, 0.038, 0.06, 0, 0.14, 0, 0.016),
    box(0.2, 0.03, 0.05, 0, 0.085, 0, 0.012),
    new THREE.TorusGeometry(0.05, 0.012, 8, 24).translate(0, 0.112, 0),
    new THREE.CylinderGeometry(0.019, 0.022, 0.2, 12).translate(0, -0.02, 0), // grip
    new THREE.SphereGeometry(0.032, 14, 10).translate(0, -0.14, 0), // pommel
  ];
  return { geo: mergeVertices(mergeGeometries(parts.map(strip)), 1e-4), base: new THREE.Vector3(0, 0.17, 0), tip: new THREE.Vector3(0, 1.29, 0) };
}

// A quarterstaff along +Y, held a third of the way up (the origin): a ringed shaft, the emblem's ring
// at each end. 2.3 m. The hand's end is `base`, the far end `tip`: the length that strikes.
export function staffGeometry() {
  const strip = (g) => { g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g; };
  const parts = [
    new THREE.CylinderGeometry(0.026, 0.026, 2.18, 10).translate(0, 0.4, 0),
    ...[-0.62, -0.25, 0.25, 1.05, 1.42].map((y) => new THREE.CylinderGeometry(0.036, 0.036, 0.05, 12).translate(0, y, 0)),
    new THREE.TorusGeometry(0.06, 0.014, 8, 24).rotateY(Math.PI / 2).translate(0, 1.53, 0),
    new THREE.TorusGeometry(0.06, 0.014, 8, 24).rotateY(Math.PI / 2).translate(0, -0.73, 0),
    new THREE.SphereGeometry(0.034, 12, 8).translate(0, 1.5, 0),
    new THREE.SphereGeometry(0.034, 12, 8).translate(0, -0.7, 0),
  ];
  return { geo: mergeVertices(mergeGeometries(parts.map(strip)), 1e-4), base: new THREE.Vector3(0, -0.75, 0), tip: new THREE.Vector3(0, 1.55, 0) };
}

// A car key along +Z, its bow at the origin and its tip at `tip`: the bow is the Corps emblem (a
// ring between two bars), the blade cut with a few teeth along its bottom edge. About 7.5 cm.
export function keyGeometry() {
  const strip = (g) => { g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g; };
  const parts = [
    new THREE.TorusGeometry(0.0125, 0.0032, 8, 24), // the bow's ring, in the key's plane (x, y)
    new THREE.BoxGeometry(0.034, 0.0045, 0.004).translate(0, 0.0165, 0),
    new THREE.BoxGeometry(0.034, 0.0045, 0.004).translate(0, -0.0165, 0),
    new THREE.BoxGeometry(0.009, 0.007, 0.006).translate(0, 0, 0.016), // the shoulder
    new THREE.BoxGeometry(0.0035, 0.0075, 0.058).translate(0, 0.0005, 0.047), // the blade
    ...[0.03, 0.041, 0.052, 0.063].map((z, i) => new THREE.BoxGeometry(0.0035, 0.004 + (i % 2) * 0.002, 0.006).translate(0, -0.0055 - (i % 2) * 0.001, z)),
  ].map((g) => g.rotateY(0));
  // the bow's ring stood up across the blade (the key lies in the y-z plane)
  parts[0].rotateY(Math.PI / 2); parts[1].rotateY(Math.PI / 2); parts[2].rotateY(Math.PI / 2);
  return { geo: mergeVertices(mergeGeometries(parts.map(strip)), 1e-5), tip: new THREE.Vector3(0, 0, 0.076) };
}

// A construct blade in a hand, with a ribbon of light trailing the edge while it moves fast. Shared
// by Hal's sword and Sinestro's. `place(position, bladeDir, edgeDir)` each frame; `form` 0..1.
export class Blade {
  constructor(scene, sword, { outline = 0.008 } = {}) {
    this.sword = sword;
    this.mesh = constructMesh(sword.geo, { uPattern: 0, outline });
    this.mesh.userData.set('uForm', 0);
    scene.add(this.mesh);
    this.n = 6; // a short swoosh: about a tenth of a second of the edge's path
    this.hist = Array.from({ length: this.n }, () => [new THREE.Vector3(), new THREE.Vector3()]);
    this.filled = 0;
    const geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(this.n * 2 * 3);
    this.age = new Float32Array(this.n * 2);
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aAge', new THREE.BufferAttribute(this.age, 1));
    const idx = [];
    for (let i = 0; i < this.n - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    geo.setIndex(idx);
    for (let i = 0; i < this.n; i++) { this.age[i * 2] = this.age[i * 2 + 1] = i / (this.n - 1); }
    this.trailU = { uOpacity: { value: 0 }, uTrail: { value: new THREE.Vector3(0.2, 1.1, 0.45) } };
    this.mesh.userData.trailU = this.trailU;
    this.trail = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      uniforms: this.trailU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: 'attribute float aAge; varying float vAge; void main(){ vAge = aAge; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform float uOpacity; uniform vec3 uTrail; varying float vAge; void main(){ float a = pow(1.0 - vAge, 2.5) * uOpacity; gl_FragColor = vec4(uTrail * a, 1.0); }',
    }));
    this.trail.frustumCulled = false;
    this.trail.renderOrder = 22;
    scene.add(this.trail);
    this.base = new THREE.Vector3();
    this.tip = new THREE.Vector3();
    this.prevBase = new THREE.Vector3();
    this.prevTip = new THREE.Vector3();
    this.form = 0;
  }

  place(position, bladeDir, edgeDir) {
    const y = _bY.copy(bladeDir).normalize(), z = _bZ.crossVectors(edgeDir, y).normalize(), x = _bX.crossVectors(y, z);
    this.mesh.position.copy(position);
    this.mesh.quaternion.setFromRotationMatrix(_bM.makeBasis(x, y, z));
    this.mesh.updateMatrixWorld(true);
    this.prevBase.copy(this.base);
    this.prevTip.copy(this.tip);
    this.mesh.localToWorld(this.base.copy(this.sword.base));
    this.mesh.localToWorld(this.tip.copy(this.sword.tip));
  }

  update(dt, time) {
    this.mesh.userData.set('uForm', this.form);
    this.mesh.userData.set('uTime', time);
    if (dt <= 0) return;
    // the trail follows the edge; it shows while the tip moves fast
    const speed = this.tip.distanceTo(this.prevTip) / dt;
    this.trailU.uOpacity.value = Math.min(1, Math.max(0, (speed - 4) / 8)) * this.form * 0.45;
    const last = this.hist.pop();
    last[0].copy(this.base).lerp(this.tip, 0.45);
    last[1].copy(this.tip);
    this.hist.unshift(last);
    this.filled = Math.min(this.n, this.filled + 1);
    for (let i = 0; i < this.n; i++) {
      const h = this.hist[Math.min(i, this.filled - 1)];
      this.pos.set([h[0].x, h[0].y, h[0].z, h[1].x, h[1].y, h[1].z], i * 6);
    }
    this.trail.geometry.attributes.position.needsUpdate = true;
  }

  dispose() {
    this.mesh.removeFromParent();
    this.trail.removeFromParent();
    this.trail.geometry.dispose();
    this.trail.material.dispose();
  }
}
const _bX = new THREE.Vector3(), _bY = new THREE.Vector3(), _bZ = new THREE.Vector3(), _bM = new THREE.Matrix4();

// A brick wall standing on y = 0, facing ±Z. Extra height runs below ground to bury the base.
export const WALL = { width: 4.2, height: 2.7, depth: 0.3, buried: 0.45 };
export function wallGeometry() {
  const { width, height, depth, buried } = WALL;
  return new RoundedBoxGeometry(width, height + buried, depth, 2, 0.06).translate(0, (height + buried) / 2 - buried, 0);
}

// Thin additive beam between two points (the ring's tether to a construct).
export function createBeam(radius = 0.035) {
  const geo = new THREE.CylinderGeometry(radius, radius, 1, 10, 1, true).translate(0, 0.5, 0);
  const u = { uTime: { value: 0 }, uOpacity: { value: 0 }, uColor: { value: new THREE.Color(0.5, 3.0, 1.2) } }; // (the white light's is white: story/Vessel.js)
  const mat = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'varying float vT; varying vec3 vN, vV; void main(){ vT = position.y; vec4 w = modelMatrix * vec4(position, 1.0); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: 'uniform float uTime, uOpacity; uniform vec3 uColor; varying float vT; varying vec3 vN, vV; void main(){ float c = pow(abs(dot(normalize(vN), normalize(vV))), 1.5); float pulse = 0.65 + 0.35 * sin(vT * 30.0 - uTime * 40.0); gl_FragColor = vec4(uColor * c * pulse * uOpacity, 1.0); }',
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 23;
  mesh.frustumCulled = false;
  const _d = new THREE.Vector3();
  mesh.userData.u = u;
  mesh.userData.span = (a, b) => {
    _d.subVectors(b, a);
    const len = Math.max(1e-3, _d.length());
    mesh.position.copy(a);
    mesh.quaternion.setFromUnitVectors(_Y, _d.divideScalar(len));
    mesh.scale.set(1, len, 1);
  };
  return mesh;
}
const _Y = new THREE.Vector3(0, 1, 0), _X = new THREE.Vector3(1, 0, 0);

// The Energy Blast's beam (TIER2): a ribbon from the ring to where it lands, turned about its own line to face the
// camera (a cylinder lit by its angle to the eye fades seen from behind Hal, where the player sees it from), a hot
// core in a wider glow with the light running down it; `uHeat` thins it and makes it stutter as the ring burns out.
// `span(a, b, camera)` lays it out each frame; `uWidth` its half-width at full.
const BLAST_SEG = 32;
export function createBlastBeam() {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((BLAST_SEG + 1) * 2 * 3), 3));
  const uv = new Float32Array((BLAST_SEG + 1) * 2 * 2), idx = [];
  for (let i = 0; i <= BLAST_SEG; i++) {
    uv.set([i / BLAST_SEG, 0, i / BLAST_SEG, 1], i * 4);
    if (i < BLAST_SEG) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(idx);
  const u = { uTime: { value: 0 }, uOpacity: { value: 0 }, uHeat: { value: 0 }, uLen: { value: 1 } };
  const mat = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform float uTime, uOpacity, uHeat, uLen;
      varying vec2 vUv;
      float h1(float x) { return fract(sin(x * 127.1) * 43758.5453); }
      float n1(float x) { float i = floor(x), f = fract(x); return mix(h1(i), h1(i + 1.0), f * f * (3.0 - 2.0 * f)); }
      void main() {
        float along = vUv.x * uLen, x = vUv.y * 2.0 - 1.0;
        // the light running out along it, and the edge wavering
        float flow = n1(along * 1.3 - uTime * 26.0) * 0.6 + n1(along * 3.7 - uTime * 41.0) * 0.4;
        float edge = x + (n1(along * 2.2 + uTime * 17.0) - 0.5) * 0.18;
        float core = exp(-edge * edge * 24.0), glow = exp(-edge * edge * 4.0);
        // burning out: it stutters (whole stretches of it dim) and the core thins
        float stut = 1.0 - uHeat * uHeat * 0.75 * step(0.55, n1(along * 0.6 - uTime * 30.0));
        // soft at the ring and where it lands
        float ends = smoothstep(0.0, 0.35, along) * (1.0 - smoothstep(uLen - 0.25, uLen, along));
        vec3 col = vec3(0.2, 0.95, 0.42) * glow * (0.5 + 0.5 * flow) + vec3(0.55, 1.15, 0.72) * core * (0.75 + 0.25 * flow) * (1.0 - 0.5 * uHeat);
        gl_FragColor = vec4(col * ends * stut * uOpacity, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 23;
  mesh.frustumCulled = false;
  mesh.userData.u = u;
  mesh.userData.uWidth = 0.26;
  const _d = new THREE.Vector3(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _t = new THREE.Vector3();
  mesh.userData.span = (a, b, camera, width = mesh.userData.uWidth) => {
    const pos = geo.attributes.position, len = Math.max(1e-3, _d.subVectors(b, a).length());
    _d.divideScalar(len);
    u.uLen.value = len;
    for (let i = 0; i <= BLAST_SEG; i++) {
      const k = i / BLAST_SEG;
      _p.copy(a).addScaledVector(_d, len * k);
      // across: square to the line and to the eye (the eye's side of each point, so it never shows edge-on); seen end
      // on, along the camera's own line (the player's view down it), any square to the line will do
      _s.crossVectors(_d, _t.subVectors(camera.position, _p));
      if (_s.lengthSq() < 1e-6 * Math.max(1e-6, _t.lengthSq())) _s.crossVectors(_d, Math.abs(_d.y) < 0.9 ? _Y : _X);
      _s.normalize();
      const w = width * (0.55 + 0.45 * Math.min(1, k * 6)); // (narrower where it leaves the ring)
      pos.setXYZ(i * 2, _p.x - _s.x * w, _p.y - _s.y * w, _p.z - _s.z * w);
      pos.setXYZ(i * 2 + 1, _p.x + _s.x * w, _p.y + _s.y * w, _p.z + _s.z * w);
    }
    pos.needsUpdate = true;
  };
  return mesh;
}

// Random points on a geometry's surface (for formation sparks), in its local space.
export function surfaceSamples(geometry, n = 200) {
  const p = geometry.attributes.position, out = [];
  for (let i = 0; i < n; i++) out.push(new THREE.Vector3().fromBufferAttribute(p, Math.floor(Math.random() * p.count)));
  return out;
}
