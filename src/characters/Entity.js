import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { assetUrl } from '../engine/Assets.js';

// The Life Entity, the white light (Part Ten's end): the user's model, two figures (tools/build-entity.mjs): the chrysalis,
// the sleeper in its woven cage under a veil, and the winged form. No rig: the winged form's wings move in its vertex
// shader, bent in the world about a hinge at each shoulder blade (`wings(spread, beat)`), weighted out from the spine,
// behind the back and above the waist, so the body stays as modelled. Both glow (`glow(k)`: the materials' emissive), both
// come apart into light and back (`dissolve(k)`, a field up them). Facing +Z, standing on their origin.
const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const ENTITY = { height: 3.3, chrysalis: 2.6 }; // (in the file they're half a metre)
const FILE_H = { entity: 0.588, chrysalis: 0.48 };

let loaded = null;
export function loadEntity() {
  const L = new GLTFLoader();
  return (loaded ??= Promise.all([
    L.loadAsync(assetUrl('models/entity.glb')).then((g) => g.scene),
    L.loadAsync(assetUrl('models/entity_chrysalis.glb')).then((g) => g.scene),
  ]).catch((e) => { console.warn(e); return [null, null]; }));
}

// the shared shader bits: the dissolve (a field up the figure, its edge white light) and, on the winged form, the wings
function patch(mat, u, wings) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        uniform float uDiss, uSpread, uBeat, uBaseY, uH;
        uniform vec3 uRoot, uSide, uUp, uBack;
        varying float vField;`)
      .replace('#include <project_vertex>', `
        vec4 wp = modelMatrix * vec4(transformed, 1.0);
        ${wings ? `
        {
          // (the wings: out from the spine past the shoulder blades, behind the back, above the waist)
          vec3 d = wp.xyz - uRoot;
          float lx = dot(d, uSide), ly = dot(d, uUp), lz = dot(d, uBack);
          float w = smoothstep(0.28, 0.85, abs(lx)) * smoothstep(-0.12, 0.12, lz) * smoothstep(-1.4, -0.2, ly);
          float s = sign(lx);
          vec3 hinge = uRoot + uSide * (0.24 * s);
          // spread: the wing turned up and out about the back axis; beat: forward and back about the up axis
          float a1 = (uSpread - 1.0) * 0.55 * w * s, a2 = uBeat * 0.32 * w * s;
          vec3 p = wp.xyz - hinge;
          float c1 = cos(a1), s1 = sin(a1);
          vec3 px = vec3(dot(p, uSide), dot(p, uUp), dot(p, uBack));
          px = vec3(px.x * c1 - px.y * s1, px.x * s1 + px.y * c1, px.z);
          float c2 = cos(a2), s2 = sin(a2);
          px = vec3(px.x * c2 - px.z * s2, px.y, px.x * s2 + px.z * c2);
          wp.xyz = hinge + uSide * px.x + uUp * px.y + uBack * px.z;
        }` : ''}
        vField = (wp.y - uBaseY) / uH; // (0 at its foot .. 1 over its head, in the world: the file's positions are quantized)
        vec4 mvPosition = viewMatrix * wp;
        gl_Position = projectionMatrix * mvPosition;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uDiss, uGlowK;\nvarying float vField;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance *= uGlowK;`)
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>
        {
          // (apart into light: a field up it, white at its edge)
          float f = fract(sin(dot(floor(gl_FragCoord.xy / 2.0), vec2(12.9898, 78.233))) * 43758.5453) * 0.12;
          float edge = uDiss * 1.15 - (vField + f);
          if (uDiss > 0.001 && edge > 0.0) discard;
          gl_FragColor.rgb += vec3(1.2, 1.25, 1.4) * (1.0 - smoothstep(0.0, 0.06, -edge)) * step(0.001, uDiss);
        }`);
  };
  mat.customProgramCacheKey = () => (wings ? 'gl-entity-w' : 'gl-entity');
}

// one figure of the two, made ready: its height, its materials its own, the shader on them
function figure(scene, which) {
  const g = new THREE.Group();
  const root = scene.clone(true);
  const k = (which === 'entity' ? ENTITY.height : ENTITY.chrysalis) / FILE_H[which];
  root.scale.multiplyScalar(k);
  g.add(root);
  const u = { uDiss: { value: 0 }, uGlowK: { value: 1 }, uSpread: { value: 1 }, uBeat: { value: 0 }, uBaseY: { value: 0 }, uH: { value: which === 'entity' ? ENTITY.height : ENTITY.chrysalis }, uRoot: { value: V(0, 0, 0) }, uSide: { value: V(1, 0, 0) }, uUp: { value: V(0, 1, 0) }, uBack: { value: V(0, 0, -1) } };
  const mats = new Map();
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = o.receiveShadow = true;
    o.frustumCulled = false; // (the wings bent in the shader go past the bounds)
    const m = mats.get(o.material) ?? o.material.clone();
    if (!mats.has(o.material)) {
      mats.set(o.material, m);
      m.roughness = Math.max(m.roughness ?? 0.5, 0.45);
      // (the bloom: its light kept under ~1.5)
      if (m.emissive) m.emissive.multiplyScalar(0.8);
      if (m.transparent) m.depthWrite = false;
      patch(m, u, which === 'entity');
    }
    o.material = m;
  });
  for (const m of mats.values()) m.userData.u = u;
  return { group: g, u, root, mats: [...mats.values()] };
}

export async function createEntity() {
  const [wing, cocoon] = await loadEntity();
  if (!wing || !cocoon) return null;
  const E = figure(wing, 'entity'), C = figure(cocoon, 'chrysalis');
  // (the hinges: the shoulder blades, in its own frame; turned into the world each frame)
  const ROOT = V(0, 2.32, -0.16), SIDE = V(1, 0, 0), UP = V(0, 1, 0), BACK = V(0, 0, -1);
  let t = 0;
  const api = {
    entity: E.group, chrysalis: C.group,
    // the spread (0 folded .. 1 as modelled .. 1.3 thrown wide) and the beat (-1 .. 1)
    spread: 1, beat: 0, beatRate: 0,
    glow(k) { E.u.uGlowK.value = k; C.u.uGlowK.value = k; },
    dissolve(which, k) { (which === 'chrysalis' ? C : E).u.uDiss.value = k; },
    update(dt) {
      t += dt;
      const g = E.group;
      g.updateMatrixWorld(true);
      E.u.uRoot.value.copy(ROOT).applyMatrix4(g.matrixWorld);
      const q = g.getWorldQuaternion(new THREE.Quaternion());
      E.u.uSide.value.copy(SIDE).applyQuaternion(q);
      E.u.uUp.value.copy(UP).applyQuaternion(q);
      E.u.uBack.value.copy(BACK).applyQuaternion(q);
      E.u.uSpread.value = api.spread;
      E.u.uBaseY.value = g.getWorldPosition(new THREE.Vector3()).y;
      C.u.uBaseY.value = C.group.getWorldPosition(new THREE.Vector3()).y;
      E.u.uBeat.value = api.beat + (api.beatRate ? 0.35 * Math.sin(t * api.beatRate) : 0);
    },
  };
  return api;
}
