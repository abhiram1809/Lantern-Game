import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { assetUrl } from '../engine/Assets.js';
import { damp, clamp } from '../engine/Time.js';

// Parallax, the fear entity the Guardians locked inside the Central Battery (Part Eight): the user's model
// (2026-11-25), built by tools/build-parallax.mjs into the pieces that move, each a node at its joint in the model's
// own frame (12.4 units across, the head toward +Z, standing on y = 0). Nothing is skinned: the head turns on its
// neck, the jaw on its hinge (the model has it wide open), the wings beat about their roots, each of the four arms
// bends at shoulder, elbow and wrist; the coil, and the filaments off it, flex in the vertex shader (a slow wave round
// the loop, nothing near the shoulders, where the moving pieces meet it). Its light: `burn` (fear's gold coming up in
// its seams, horns and teeth) and `dissolve` (into light, from the mouth back: what pours into Hal).
let gltf = null, pending = null;
export function loadParallax(manager) {
  pending ??= new GLTFLoader(manager).loadAsync(assetUrl('models/parallax.glb')).then((g) => (gltf = g)).catch(() => null);
  return pending;
}
export const hasParallax = () => !!gltf;

// the joints' rest turns and the reach of each motion, in radians
const JAW_SHUT = -0.42; // (the jaw turned up this far closes the mouth to a slit)
const LOOK = { yaw: 0.5, up: 0.32, down: 0.4 };
const MOUTH = new THREE.Vector3(0, 3.2, 2.2); // (where the dissolve starts: in the open mouth)
const POINTS = { mouth: [0, 3.25, 2.25], head: [0, 4.5, 1.7], chest: [0, 4.4, -0.4] };

const SHADER = {
  vertPars: /* glsl */ `
    uniform mat4 uRootInv; uniform float uTime, uBend;
    varying vec3 vModel;`,
  // (the coil's wave, in the model's frame: none within 2.4 of the shoulders, growing out along the loop and more at
  // its far end and the filaments; worked out in the model's frame and turned back into the mesh's, which carries
  // the quantization's scale)
  bend: /* glsl */ `
    {
      mat4 toModel = uRootInv * modelMatrix;
      vec3 pm = (toModel * vec4(transformed, 1.0)).xyz;
      float r = length(pm - vec3(0.0, 4.6, -0.6));
      float w = smoothstep(2.4, 4.4, r) * (1.0 + 0.8 * smoothstep(4.5, 8.0, r)) * uBend;
      float th = atan(pm.y - 3.0, pm.x - 0.2);
      vec3 d = vec3(0.0);
      d.z += sin(th * 2.0 - uTime * 1.1) * 0.22;
      d.xy += normalize(pm.xy - vec2(0.2, 3.0) + 1e-4) * sin(th * 3.0 + uTime * 0.8) * 0.12;
      d.y += sin(pm.x * 0.7 + uTime * 0.9) * 0.1;
      transformed += inverse(mat3(toModel)) * (d * w);
    }`,
  model: /* glsl */ `vModel = (uRootInv * modelMatrix * vec4(transformed, 1.0)).xyz;`,
  fragPars: /* glsl */ `
    uniform float uBurn, uDissolve, uTime; uniform vec3 uMouth;
    varying vec3 vModel;
    float pxHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
    float pxNoise(vec3 x) {
      vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(mix(pxHash(i), pxHash(i + vec3(1, 0, 0)), f.x), mix(pxHash(i + vec3(0, 1, 0)), pxHash(i + vec3(1, 1, 0)), f.x), f.y),
                 mix(mix(pxHash(i + vec3(0, 0, 1)), pxHash(i + vec3(1, 0, 1)), f.x), mix(pxHash(i + vec3(0, 1, 1)), pxHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
    }
    // 0 where it's still there, 1 gone; the edge between in light (from the mouth back, broken up by noise)
    float pxGone(out float edge) {
      float n = pxNoise(vModel * 2.2) * 0.6 + pxNoise(vModel * 6.0) * 0.4;
      float d = length(vModel - uMouth) / 13.0 + (n - 0.5) * 0.35;
      float cut = uDissolve * 1.35 - 0.1;
      edge = uDissolve > 0.0 ? 1.0 - smoothstep(0.0, 0.07, d - cut) : 0.0;
      return step(d, cut);
    }`,
};

function patch(mat, { bend = false, burn = true, u }) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${SHADER.vertPars}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${bend ? SHADER.bend : ''}\n${SHADER.model}`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${SHADER.fragPars}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n  float pxEdge; if (pxGone(pxEdge) > 0.5) discard;`);
    if (sh.fragmentShader.includes('#include <emissivemap_fragment>')) {
      // the burn: the gold's light coming up from inside, brightest in its brightest parts (seams, horns, teeth)
      sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        ${burn ? `float pxLum = dot(vColor.rgb, vec3(0.2126, 0.7152, 0.0722));
        totalEmissiveRadiance += vColor.rgb * uBurn * (0.18 + 1.4 * smoothstep(0.45, 0.75, pxLum)) * (0.85 + 0.15 * sin(uTime * 2.3 + vModel.y * 1.7));` : ''}
        totalEmissiveRadiance += vec3(3.0, 1.9, 0.6) * pxEdge;`);
    } else {
      sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight += vec3(3.0, 1.9, 0.6) * pxEdge;\n#include <opaque_fragment>');
    }
  };
  mat.customProgramCacheKey = () => `gl-parallax-${bend ? 1 : 0}${burn ? 1 : 0}${mat.type}`;
  return mat;
}

export class Parallax {
  constructor() {
    const src = gltf.scene.clone(true);
    this.root = new THREE.Group();
    this.root.name = 'parallax';
    this.model = new THREE.Group();
    this.root.add(this.model);
    this.model.add(src);
    this.n = {};
    src.traverse((o) => { if (o.name && !o.isMesh && !o.name.endsWith('_mesh')) this.n[o.name] = o; });
    this.u = { uRootInv: { value: new THREE.Matrix4() }, uTime: { value: 0 }, uBend: { value: 1 }, uBurn: { value: 0 }, uDissolve: { value: 0 }, uMouth: { value: MOUTH.clone() } };
    // the materials, shared by every piece of it (the body's own, for the bend)
    const grain = (() => { let t = null; src.traverse((o) => { if (o.isMesh && o.material.normalMap) t = o.material.normalMap; }); return t; })();
    const gold = (bend) => patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.62, normalMap: grain, normalScale: new THREE.Vector2(0.32, 0.32), envMapIntensity: 0.9, fog: false }), { bend, u: this.u });
    const dark = (bend) => patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.2, fog: false }), { bend, burn: false, u: this.u });
    const mats = { gold: [gold(false), gold(true)], dark: [dark(false), dark(true)], glow: [patch(new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(2.2, 2.2, 2.2), fog: false }), { burn: false, u: this.u })] };
    // (no fog: beside the battery, which has none, it greyed half a kilometre off)
    this.materials = [...mats.gold, ...mats.dark, ...mats.glow];
    this.glowMat = mats.glow[0];
    // (each mesh belongs to the first node above it that isn't a mesh's own: `body_mesh` and its primitives are the body's)
    const pieceOf = (o) => { let p = o; while (p && (p.isMesh || p.name.endsWith('_mesh'))) p = p.parent; return p?.name; };
    src.traverse((o) => {
      if (!o.isMesh) return;
      const kind = o.material.name in mats ? o.material.name : 'gold', body = pieceOf(o) === 'body';
      o.material = mats[kind][kind !== 'glow' && body ? 1 : 0];
      o.castShadow = o.receiveShadow = false;
      // (the bend moves the coil about a quarter of a unit: a sphere that much wider)
      o.geometry.computeBoundingSphere();
      if (body) o.geometry.boundingSphere.radius += 0.5;
    });
    // what it's doing: wings beating, the jaw, where it looks, the arms
    this.wing = { phase: 0, rate: 0.45, amp: 0.22, spread: 0 };
    this.jawOpen = 0.3;
    this.chew = 0;
    this.target = null; // a world point (or a function giving one) it looks at
    this.lookK = 0;
    this.head = { yaw: 0, pitch: 0 };
    this.reach = 0; // the front arms out at what it looks at
    this.clench = 0;
    this.hover = 1;
    this.t = 0;
    this._v = new THREE.Vector3();
    this._m = new THREE.Matrix4();
  }

  get scale() { return this.root.scale.x; }

  // (into the light a plane cuts it at: the lens it comes out of; null for none)
  clip(plane) { for (const m of this.materials) { m.clippingPlanes = plane ? [plane] : null; m.needsUpdate = true; } }

  // a point on it, in the world: 'mouth', 'head' (between the eyes), 'chest' (the model's frame at rest; the first
  // two carried by the neck)
  point(name, out = new THREE.Vector3()) {
    out.set(...POINTS[name]);
    const n = name === 'chest' ? this.n.body : this.n.neck;
    n.updateWorldMatrix(true, false);
    if (n === this.n.neck) out.sub(n.position);
    return n.localToWorld(out);
  }

  update(dt, t) {
    this.t += dt;
    const n = this.n, w = this.wing;
    // the wings: a slow beat about each root, the tips swept back and forward with a little lift in it
    w.phase += dt * w.rate * Math.PI * 2;
    const beat = Math.sin(w.phase), lift = Math.cos(w.phase);
    n.wing_L.rotation.set(0.06 * lift, w.spread + w.amp * beat, 0.1 * lift, 'YXZ');
    n.wing_R.rotation.set(0.06 * lift, -(w.spread + w.amp * beat), -0.1 * lift, 'YXZ');
    // the jaw (shut is the hinge turned up; the model's own is wide open), and a slow working of it
    this.chew = damp(this.chew, 0, 2, dt);
    n.jaw.rotation.x = JAW_SHUT * (1 - clamp(this.jawOpen + 0.06 * Math.sin(this.t * 1.7) * (1 - this.jawOpen))) + this.chew;
    // the head on its neck, toward what it looks at, within its reach
    let yaw = 0, pitch = 0;
    if (this.target && this.lookK > 0) {
      const at = typeof this.target === 'function' ? this.target() : this.target;
      n.body.updateWorldMatrix(true, false);
      const local = n.body.worldToLocal(this._v.copy(at)).sub(n.neck.position);
      yaw = clamp(Math.atan2(local.x, local.z), -LOOK.yaw, LOOK.yaw) * this.lookK;
      pitch = clamp(-Math.atan2(local.y, Math.hypot(local.x, local.z)), -LOOK.up, LOOK.down) * this.lookK;
    }
    this.head.yaw = damp(this.head.yaw, yaw + 0.05 * Math.sin(this.t * 0.37), 2.5, dt);
    this.head.pitch = damp(this.head.pitch, pitch + 0.04 * Math.sin(this.t * 0.51), 2.5, dt);
    n.neck.rotation.set(this.head.pitch, this.head.yaw, 0.04 * Math.sin(this.t * 0.29), 'YXZ');
    // the arms: the front pair reaching (forward and up from the shoulder, the elbow opening), the claws working;
    // the pair behind held out and flexing
    const r = this.reach, c = this.clench;
    for (const [s, sg] of [['L', 1], ['R', -1]]) {
      const ph = this.t * 0.8 + (sg > 0 ? 0 : 1.3);
      n[`armA_${s}`].rotation.set(-0.55 * r + 0.06 * Math.sin(ph), sg * 0.25 * r, sg * (0.05 * Math.sin(ph * 0.7) - 0.2 * r));
      n[`foreA_${s}`].rotation.set(-0.5 * r + 0.08 * Math.sin(ph + 0.8), 0, 0);
      n[`clawA_${s}`].rotation.set(0.12 * Math.sin(ph * 1.6) + 0.45 * c - 0.2 * r, 0, 0);
      n[`armB_${s}`].rotation.set(0.05 * Math.sin(ph * 0.9 + 2), 0, sg * 0.07 * Math.sin(ph * 0.6));
      n[`foreB_${s}`].rotation.set(0, sg * 0.1 * Math.sin(ph * 1.1 + 1), 0);
      n[`clawB_${s}`].rotation.set(0.15 * Math.sin(ph * 1.4 + 0.5) + 0.3 * c, 0, 0);
    }
    // hanging in the air: a slow rise and fall, a little roll
    this.model.position.y = 0.18 * Math.sin(this.t * 0.6) * this.hover;
    this.model.rotation.z = 0.025 * Math.sin(this.t * 0.4) * this.hover;
    this.u.uTime.value = this.t;
    this.root.updateWorldMatrix(true, false);
    this.u.uRootInv.value.copy(this.model.matrixWorld).invert();
  }

  dispose() {
    this.root.removeFromParent();
    for (const m of this.materials) m.dispose();
  }
}
