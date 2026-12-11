import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { Rig, detailLevels } from './Rig.js';
import { MocapSource } from './Mocap.js';
import { glowTexture } from '../fx/Textures.js';
import { assetUrl } from '../engine/Assets.js';

// The scans. Hal's two and Abin Sur's (and the mocap) at boot, which every part needs; the others with
// the part that needs them (`more`), after the title: decoding all nine scans' textures at once was what
// froze the page behind the loading screen, and a part without Kilowog shouldn't hold his 48 MB.
const SCANS = { kilowog: 'kilowog', carol: 'carol', hammond: 'hammond', atrocitus: 'atrocitus', katma: 'katma', korCrowd: 'kor_crowd', sapphire: 'sapphire', agapo: 'agapo', hand: 'william_hand', faceless: 'faceless_hunter', arkillo: 'arkillo', laira: 'laira', walker: 'saint_walker', sayd: 'sayd', larfleeze: 'larfleeze', warth: 'warth', indigo1: 'indigo_1', nekron: 'nekron', arin: 'arin_sur', arinDead: 'arin_sur_dead' }; // (Part Nine's five and Part Ten's four, the user's: built and rigged, in their part's list as their chapters come)
// A rebuilt scan's number, added to its address: the service worker (public/sw.js) hands out the copy it
// holds for one more visit otherwise (her arms were re-rigged and the old model kept showing).
const SCAN_VERSION = { sapphire: 3, warth: 2, indigo1: 2, arinDead: 2 }; // (Part Ten's two: their chins given, 2026-12-07)
export const PART_SCANS = {
  awakening: [], corps: ['kilowog'], coast: ['carol', 'hammond'], prisoner: ['carol', 'hammond', 'atrocitus', 'kilowog'],
  probation: ['carol', 'katma', 'korCrowd', 'kilowog'], exile: ['carol', 'katma', 'korCrowd', 'kilowog', 'atrocitus'],
  sapphire: ['carol', 'sapphire', 'agapo', 'hand', 'katma', 'korCrowd', 'kilowog', 'atrocitus'],
  fear: ['carol', 'sapphire', 'faceless', 'arkillo', 'katma', 'korCrowd', 'kilowog', 'atrocitus'], // (Part Eight: Carol (and her violet light, for Coast City's night), the Faceless Hunter and Arkillo (the user's models), the rest for the free roam it ends in)
  rage: ['carol', 'katma', 'korCrowd', 'kilowog', 'atrocitus', 'laira', 'walker', 'sayd', 'warth', 'larfleeze', 'faceless'], // (Part Nine: Katma in the escort, Atrocitus and his Corps, Laira, Saint Walker, Sayd and Brother Warth; the rest for the free roam it ends in)
  night: ['hand', 'sayd', 'kilowog', 'katma', 'indigo1'], // (Part Ten: William Hand, Scar (from Sayd's scan), Kilowog and Katma on Oa, Indigo-1)
  roam: ['carol', 'katma', 'korCrowd', 'kilowog', 'atrocitus'], // (free roam: Zamaron's Sapphires and queen come when he goes there) // (Part Seven: her violet self, the queen, William Hand; the rest for the free roam it ends in)
};
const CORE_SCANS = ['models/hal_casual.glb', 'models/hal_lantern.glb', 'models/abin_sur.glb', 'anims/xbot.glb'];
export const CORE_SCAN_COUNT = CORE_SCANS.length;

export async function loadCharacters(track) {
  const loader = new GLTFLoader();
  const [casual, lantern, abin, xbot] = await Promise.all(CORE_SCANS.map((path) =>
    track((onProgress) => loader.loadAsync(assetUrl(path), onProgress))));
  for (const g of [casual, lantern, abin]) prepScan(g);
  const out = { casual, lantern, abin, kilowog: null, carol: null, hammond: null, atrocitus: null, katma: null, korCrowd: null, sapphire: null, agapo: null, hand: null, faceless: null, arkillo: null, laira: null, walker: null, sayd: null, larfleeze: null, warth: null, indigo1: null, nekron: null, arin: null, arinDead: null, mocap: new MocapSource(xbot) };
  const pending = {};
  // the given scans loaded (once each; one that's missing stays null: Kilowog is optional)
  out.more = (names = [], track = (load) => load()) => Promise.all(names.map((name) => track((onProgress) => {
    const path = `models/${SCANS[name]}.glb${SCAN_VERSION[name] ? `?v=${SCAN_VERSION[name]}` : ''}`;
    pending[name] ??= loader.loadAsync(assetUrl(path), onProgress).then((g) => {
      if (name !== 'korCrowd') prepScan(g);
      out[name] = g;
    }).catch(() => { out[name] = null; });
    return pending[name];
  }))).then(() => out);
  return out;
}
// Tripo packs occlusion into the red channel of the ORM texture
function prepScan(g) {
  g.scene.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    const m = o.material;
    if (m.metalnessMap) { m.aoMap = m.metalnessMap; m.aoMapIntensity = 0.85; }
    m.envMapIntensity = 0.6;
  });
}

// The mouth of each scan for speech (the scans have no face bones): the lips' seam, the bottom of
// the chin, the lips' front, the mouth's half-width at the seam, and the jaw's hinge (height,
// depth), in the bind pose's object space: estimated from each face's front profile, then set by
// eye with the mouth held open (a seam 2 mm off puts the gap on a lip). Kilowog's jaw juts forward.
export const JAW = {
  casual: { seam: 1.6045, chin: 1.553, front: 0.118, width: 0.023, hinge: [1.634, 0.028] },
  lantern: { seam: 1.6155, chin: 1.563, front: 0.095, width: 0.022, hinge: [1.6455, 0.005] },
  abin: { seam: 1.7295, chin: 1.665, front: 0.12, width: 0.025, hinge: [1.761, 0.03] },
  carol: { seam: 1.498, chin: 1.452, front: 0.092, width: 0.02, hinge: [1.525, 0.004] },
  kilowog: { seam: 2.122, chin: 1.955, front: 0.31, width: 0.06, hinge: [2.166, 0.16] },
  atrocitus: { seam: 1.945, chin: 1.895, front: 0.15, width: 0.045, hinge: [1.99, 0.03] },
  hammond: { seam: 1.531, chin: 1.487, front: 0.075, width: 0.022, hinge: [1.556, -0.005] },
  katma: { seam: 1.5445, chin: 1.502, front: 0.14, width: 0.021, hinge: [1.572, 0.052] },
  // Star Sapphire Carol: her scan's face again, built 2.8 cm further forward of her pelvis (the nose tip
  // measured at z 0.140 against 0.112, its height within 2 mm), so Carol's seam and chin and the depths + 0.028
  sapphire: { seam: 1.496, chin: 1.45, front: 0.12, width: 0.02, hinge: [1.523, 0.032] },
  agapo: { seam: 1.677, chin: 1.643, front: 0.112, width: 0.02, hinge: [1.705, 0.03] },
  hand: { seam: 1.563, chin: 1.527, front: 0.108, width: 0.022, hinge: [1.593, 0.02] },
  // Indigo-1 (Part Ten): her profile's lips at 1.632-1.644 and 1.652-1.664, the seam the recess between; set by eye open
  indigo_1: { seam: 1.648, chin: 1.598, front: 0.145, width: 0.022, hinge: [1.676, 0.04] },
  // Arkillo's mouth is modelled open, teeth bared: the seam is between his jaws, the lower one dropping a little more
  arkillo: { seam: 2.3, chin: 2.14, front: 0.45, width: 0.12, hinge: [2.31, 0.12] },
  // Laira (Part Nine): from her face's profile (the lips' fronts at 1.528 and 1.540, their seam the dip at 1.534)
  laira: { seam: 1.534, chin: 1.503, front: 0.084, width: 0.019, hinge: [1.562, 0.005] },
  // Nekron (Part Ten): a skull's teeth, bared; from the built model's profile (the chin's front 2.244-2.30, the lower teeth to
  // 2.308, the dip between the rows at 2.312, the upper teeth to 2.36, the nose's hollow at 2.376)
  nekron: { seam: 2.318, chin: 2.226, front: 0.19, width: 0.05, hinge: [2.35, 0.07], soft: 0.003 },
  saint_walker: { seam: 1.671, chin: 1.634, front: 0.114, width: 0.018, hinge: [1.699, 0.04] },
  // Sayd (and Scar, of her scan): measured off the dense scan's profile (the lower lip's front at 1.019, the upper's at 1.033, the
  // dip between them 1.025; the mouth 7 cm across). The seam was a centimetre up, on the upper lip, and the jaw half the mouth's
  // width: a hole opened in its middle and the chin dropped as a strip (the user: "sometimes very long, sometimes very short")
  // (`soft`: the jaw's weight in within 1.5 mm of the seam, not 6: the lower lip's top half stretched into a pale band)
  // (`corner`: past the mouth's corners the jaw's edge curves down toward the jaw's angle, and softens: the sharp seam run
  // straight back across the cheek slid her lower face down under it in a step, the user's "still not fixed", 2026-12-11)
  sayd: { seam: 1.025, chin: 0.985, front: 0.09, width: 0.026, hinge: [1.066, 0.0], soft: 0.0015, corner: 1 },
  // (Larfleeze's mouth is open as made, his teeth bared: only the lower jaw swung, the seam's dark line kept off it by a front
  // far past his snout; the seam slopes up 3 cm to the corners, so it's at the front's height)
  larfleeze: { seam: 1.295, chin: 1.225, front: 9, width: 0.06, hinge: [1.35, 0.15] },
  // (Arin Sur risen, the user's: a skull's face with its lower jaw modelled dropped and set back. Off the built model's profile:
  // the upper teeth's front 0.12 down to 1.512, the gap under them at 1.507, the dropped jaw's front 5-8 cm behind them down to
  // its chin at about 1.40, where the collar begins. The seam is in the gap: set above the upper teeth it turned them down
  // with the jaw, and the face smeared)
  arin_sur_dead: { seam: 1.507, chin: 1.405, front: 0.075, width: 0.026, hinge: [1.55, -0.01], soft: 0.003 },
};

// Whose face a line moves when it's said without a body (Story.mouthOf: Atrocitus's lines in Part Ten were said by
// `say`, and his jaw never moved): each unique scan's figure is listed under its speaker's `who` (lines.js) by its mouth;
// a figure derived from another's scan names its own (Sinestro, Amon, Scar) or none (the Corps' rank and file, Korugar's
// people, the light figures). The dead speak as themselves (`dlaira` is Laira's face).
const JAW_WHO = new Map([[JAW.carol, 'carol'], [JAW.sapphire, 'carol'], [JAW.kilowog, 'kilowog'], [JAW.atrocitus, 'atrocitus'], [JAW.hammond, 'hammond'], [JAW.katma, 'katma'], [JAW.agapo, 'agapo'], [JAW.hand, 'hand'], [JAW.indigo_1, 'indigo'], [JAW.arkillo, 'arkillo'], [JAW.laira, 'laira'], [JAW.nekron, 'nekron'], [JAW.saint_walker, 'walker'], [JAW.sayd, 'sayd'], [JAW.larfleeze, 'larfleeze'], [JAW.arin_sur_dead, 'arin']]);
const SAME_FACE = { dlaira: 'laira', dhand: 'hand', dabin: 'dabin', sapphire: 'carol' };
const FACES = new Set(), _fw = new THREE.Vector3();
export function speaker(rig, who) {
  if (rig.faceRef) FACES.delete(rig.faceRef);
  rig.who = who ?? null;
  rig.faceRef = who ? new WeakRef(rig) : null;
  if (rig.faceRef) FACES.add(rig.faceRef);
  return rig;
}
// the face of `who` in `scene` (shown all the way up to it), the nearest the camera if there are several
export function faceOf(who, scene, camera) {
  if (!who || !scene) return null;
  who = SAME_FACE[who] ?? who;
  let best = null, bd = Infinity;
  for (const ref of FACES) {
    const rig = ref.deref();
    if (!rig) { FACES.delete(ref); continue; }
    if (rig.who !== who || !shownIn(rig.root, scene)) continue;
    const d = rig.root.getWorldPosition(_fw).distanceToSquared(camera.position);
    if (d < bd) { bd = d; best = rig; }
  }
  return best;
}
export function shownIn(o, scene) {
  for (; o; o = o.parent) { if (!o.visible) return false; if (o === scene) return true; }
  return false;
}

// Adds suit glow, a sweep dissolve for the transformation, a tint, an optional hidden bone, and the
// jaw (`uJaw` 0 shut .. 1 open, set by the speech). Pass `u` to share one set of uniforms across all
// of a character's meshes.
export function makeUniforms({ glow = 0, hideBone = -1, roughMin = 0, jaw = null } = {}) {
  return {
    uRoughMin: { value: roughMin },
    uDissolve: { value: 0 }, uDissolveOn: { value: 0 }, uDissolveSign: { value: 1 },
    uGlow: { value: glow }, uTint: { value: new THREE.Color(1, 1, 1) },
    uGlowCol: { value: new THREE.Color(0.25, 1.0, 0.45) }, // (the suit's light: Part Eight's Parallax turns it to fear's)
    uEdgeColor: { value: new THREE.Color(0.5, 4, 1.4) }, uHideBone: { value: hideBone },
    uJaw: { value: 0 }, uJawOn: { value: jaw ? 1 : 0 }, uJawSoft: { value: jaw?.soft ?? 0.006 }, // (how far under the seam the jaw's weight comes in)
    uJawCorner: { value: jaw?.corner ?? 0 },
    uMouth: { value: new THREE.Vector4(jaw?.seam ?? 0, jaw?.chin ?? 0, jaw?.front ?? 0, jaw?.width ?? 0.02) },
    uHinge: { value: new THREE.Vector2(...(jaw?.hinge ?? [0, 0])) },
    // (a rim of the night's light round the figure's edges: off unless a scene asks, Part Ten's night for Hal's suit)
    uRim: { value: 0 }, uRimCol: { value: new THREE.Color(0.42, 0.52, 0.78) },
  };
}

// The jaw, before skinning (and after any reshaping of the head in begin_vertex): the lower face
// turned down about the hinge. Weighted from the bind-pose position: below the seam, down to the
// chin and not the neck, the front of the face, narrowing to the mouth's corners at the seam.
const JAW_VERTEX = /* glsl */ `
  vJw = 0.0;
  if (uJawOn > 0.5 && uJaw > 0.001) {
    vec3 jp = position;
    float jax = abs(jp.x);
    // (uJawCorner: out past the lips the jaw's top edge drops toward the jaw's angle and goes soft, and its sides and its back
    // fade out over more of the cheek: a lower jaw, not a slab cut off along the lips' line)
    // (from the mouth's corners on, so the corners part less than its middle, as a mouth's do)
    float jcK = uJawCorner * smoothstep(uMouth.w * 0.62, uMouth.w * 1.6, jax);
    float jSeam = uMouth.x - jcK * (uMouth.x - uMouth.y) * 0.72;
    float jSoft = mix(uJawSoft, max(uJawSoft, 0.03), jcK);
    float jwd = mix(uMouth.w, uMouth.w * 2.2, smoothstep(uMouth.x, uMouth.y, jp.y));
    float jw = (1.0 - smoothstep(jSeam - jSoft, jSeam + 0.0005 + 0.006 * jcK, jp.y))
             * smoothstep(uMouth.y - 0.03, uMouth.y + 0.006, jp.y)
             * smoothstep(uHinge.y - 0.02 * uJawCorner, uHinge.y + 0.04 + 0.03 * uJawCorner, jp.z)
             * (1.0 - smoothstep(jwd * mix(1.0, 1.15, uJawCorner), jwd * mix(1.9, 2.9, uJawCorner), jax));
    vJw = jw; // (to the fragment: a triangle with one end on the jaw and the other off it is a bridge across the lips, stretched)
    float ja = uJaw * 0.2 * jw;
    vec2 jd = transformed.yz - uHinge;
    float jc = cos(ja), js = sin(ja);
    transformed.yz = uHinge + vec2(jd.x * jc - jd.y * js, jd.x * js + jd.y * jc);
  }
`;
// ...and the gap between the lips, dark as it opens (the scans' mouths are sealed)
const JAW_FRAGMENT = /* glsl */ `
  float jDark = 0.0, jLit = 0.0; // (the gap's darkness; for a sharp seam's, the lit colour too: the lips' insides caught the room's reflections)
  if (uJawOn > 0.5) {
    // (a sharp seam's jaw, its softness under 3 mm (Sayd's, Scar's): the band as wide as the jaw opens, out toward the corners,
    // back into the mouth where the lips curve away, deeper as it opens wider, and what's inside and the stretched bridges
    // dark too: the gap's ends and the lips' insides showed pale. The faces tuned before keep their band as it was: widened,
    // it laid a black bar from Laira's mouth across her cheek)
    float jSharp = 1.0 - smoothstep(0.002, 0.004, uJawSoft);
    // (a sharp seam's band stops short of the corners: out to 1.45 of the mouth it laid a dark tab past Scar's right corner)
    float jx = clamp(abs(vDPos.x) / (uMouth.w * mix(1.0, 1.06, jSharp)), 0.0, 1.0), jt = 0.0034 * (1.0 - jx * jx) * smoothstep(0.0, 0.5, uJaw) * (1.0 + 0.9 * uJaw * jSharp) + 0.0004;
    float jb = (1.0 - smoothstep(jt * 0.5, jt, abs(vDPos.y - (uMouth.x - 0.3 * uJawSoft))))
             * (1.0 - smoothstep(mix(0.85, 0.7, jSharp), 1.0, jx))
             * smoothstep(uMouth.z - mix(0.035, 0.05, jSharp), uMouth.z - mix(0.012, 0.022, jSharp), vDPos.z);
    // (and what's inside it, behind the lips' front as it curves back to the corners, from just under the seam to under the
    // nose: a scan's rough sculpted teeth, bared as the lower jaw drops, hung pale from the upper lip)
    float jcz = uMouth.z - 0.004 - 18.0 * vDPos.x * vDPos.x;
    float jin = (1.0 - smoothstep(jcz - 0.002, jcz, vDPos.z)) * smoothstep(uMouth.z - 0.06, uMouth.z - 0.04, vDPos.z)
              * smoothstep(uMouth.x - 0.004, uMouth.x - 0.001, vDPos.y) * (1.0 - smoothstep(uMouth.x + 0.006, uMouth.x + 0.01, vDPos.y))
              * (1.0 - smoothstep(0.85, 1.0, jx));
    jb = max(jb, jin * jSharp);
    // (a sharp seam's bridges: on a coarse mesh the triangles across the lips are long, stretched pale as the jaw drops, and
    // their middles lie outside any band about the seam's height)
    // (and not at a curved jaw's corners, uJawCorner: there the skin's own weight goes soft across them, and read as bridges
    // it was dark bars down from the mouth's corners)
    float jcF = uJawCorner * smoothstep(0.55, 1.0, abs(vDPos.x) / uMouth.w);
    float jbr = smoothstep(0.03, 0.2, vJw) * (1.0 - smoothstep(0.8, 0.97, vJw)) * (1.0 - smoothstep(0.012, 0.02, abs(vDPos.y - uMouth.x)))
              * (1.0 - smoothstep(0.78, 1.04, abs(vDPos.x) / uMouth.w)) * jSharp * (1.0 - jcF);
    jb = max(jb, jbr);
    // (a sharp seam's gap dark from the first opening: speech opens it a fifth to a half, and at 0.35 to be dark the gap was
    // half lit there, mottled, the scan's rough teeth showing through it pale)
    jDark = mix(0.88, 0.93, jSharp) * jb * smoothstep(0.02, mix(0.35, 0.11, jSharp), uJaw);
    jLit = jDark * jSharp;
    diffuseColor.rgb *= 1.0 - jDark;
  }
`;

export function patchMaterial(mat, { glow = 0, hideBone = -1, u = makeUniforms({ glow, hideBone }) } = {}) {
  mat.userData.u = u;
  u.uGlowCol ??= { value: new THREE.Color(0.25, 1.0, 0.45) }; // (uniforms made before it had one)
  u.uJawSoft ??= { value: 0.006 };
  u.uJawCorner ??= { value: 0 };
  u.uRim ??= { value: 0 };
  u.uRimCol ??= { value: new THREE.Color(0.42, 0.52, 0.78) };
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vDPos;\nvarying float vHide;\nvarying float vJw;\nuniform float uHideBone, uJaw, uJawOn, uJawSoft, uJawCorner;\nuniform vec4 uMouth;\nuniform vec2 uHinge;')
      .replace('#include <skinning_vertex>', `${JAW_VERTEX}
        #include <skinning_vertex>
        vDPos = position;
        vHide = 0.0;
        #ifdef USE_SKINNING
          vHide = dot(skinWeight, vec4(equal(skinIndex, vec4(uHideBone))));
        #endif`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vDPos; varying float vHide; varying float vJw;
        uniform float uDissolve, uDissolveOn, uDissolveSign, uGlow, uRoughMin, uJaw, uJawOn, uJawSoft, uJawCorner;
        uniform vec3 uEdgeColor, uTint, uGlowCol, uRimCol;
        uniform float uRim;
        uniform vec4 uMouth;
        float dHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float dNoise(vec3 x) {
          vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(dHash(i), dHash(i + vec3(1,0,0)), f.x), mix(dHash(i + vec3(0,1,0)), dHash(i + vec3(1,1,0)), f.x), f.y),
                     mix(mix(dHash(i + vec3(0,0,1)), dHash(i + vec3(1,0,1)), f.x), mix(dHash(i + vec3(0,1,1)), dHash(i + vec3(1,1,1)), f.x), f.y), f.z);
        }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        if (vHide > 0.5) discard;
        diffuseColor.rgb *= uTint;
        ${JAW_FRAGMENT}
        float dEdge = 0.0;
        if (uDissolveOn > 0.5) {
          float field = vDPos.y / 1.9 * 0.6 + (dNoise(vDPos * 11.0) * 0.6 + dNoise(vDPos * 31.0) * 0.4) * 0.4;
          float gap = uDissolveSign > 0.0 ? field - uDissolve : uDissolve - field;
          if (gap < 0.0) discard;
          dEdge = 1.0 - smoothstep(0.0, 0.05, gap);
        }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n        roughnessFactor = max(roughnessFactor, uRoughMin);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        #ifdef USE_MAP
          vec3 gc = texture2D(map, vMapUv).rgb;
          float gm = smoothstep(0.08, 0.3, gc.g - max(gc.r, gc.b) * 1.1) * smoothstep(0.3, 0.65, gc.g);
          totalEmissiveRadiance += uGlowCol * gm * uGlow;
        #endif
        totalEmissiveRadiance += uEdgeColor * dEdge;
        if (uRim > 0.0) totalEmissiveRadiance += uRimCol * uRim * pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 4.0) * diffuseColor.a;`)
      .replace('#include <opaque_fragment>', 'outgoingLight *= 1.0 - 0.85 * jLit;\n        #include <opaque_fragment>');
  };
  mat.customProgramCacheKey = () => `gl-patch-${hideBone >= 0}`;
  return u;
}

// A character from one of the rigged scans, with its own skeleton and shared material uniforms.
export function createCharacter(gltf, { glow = 0, roughMin = 0, jaw = null } = {}) {
  const root = SkeletonUtils.clone(gltf.scene);
  const u = makeUniforms({ glow, roughMin, jaw });
  root.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    o.material = o.material.clone();
    patchMaterial(o.material, { u });
  });
  const rig = new Rig(root);
  rig.u = u;
  if (JAW_WHO.has(jaw)) speaker(rig, JAW_WHO.get(jaw));
  return rig;
}

export function createHal(gltf, opts) {
  const rig = createCharacter(gltf, opts);
  if (opts?.jaw === JAW.casual) plainHead(rig);
  if (opts?.jaw === JAW.lantern) suitEyes(rig);
  return rig;
}

// The suit's eyes glow where its texture is green, and the scan painted only his left eye green: his right is a pale
// grey-white, and stayed unlit. It's lit by where it is (bind-pose object space: the eyes at x ±0.036, y 1.687, their
// fronts from z 0.077), in its own painted shape (what's pale there), in the suit's light as the left is, a shade under
// it (the left's mask is partial over its texels), and its white tinted the left's pale green.
// Hal's suit as the White Lantern (Part Ten's end): under a line climbing him (`k`, from his feet), its green white and its
// black a pale silver below the collar (his face and hair kept); its light and seams white; the White Lanterns' symbol
// over the emblem (`paintEmblem`: the suit's own, its map swapped if it has one). `rig.setWhite(k)`.
export function whiteSuit(rig) {
  if (rig.ws) return rig.setWhite;
  const ws = (rig.ws = { uWhite: { value: 0 }, uWhiteLine: { value: -1 } });
  for (const m of rig.meshes) {
    const mat = m.material, base = mat.onBeforeCompile, key = mat.customProgramCacheKey?.bind(mat);
    mat.onBeforeCompile = (sh, r) => {
      base?.(sh, r);
      Object.assign(sh.uniforms, ws);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uWhite, uWhiteLine;')
        .replace('diffuseColor.rgb *= uTint;', `diffuseColor.rgb *= uTint;
        {
          vec3 wc = diffuseColor.rgb;
          float wL = dot(wc, vec3(0.299, 0.587, 0.114));
          float wK = uWhite * (1.0 - smoothstep(uWhiteLine - 0.04, uWhiteLine, vDPos.y));
          float wG = smoothstep(0.05, 0.2, (wc.g - max(wc.r, wc.b)) / max(wc.g, 0.01));
          float wB = (1.0 - smoothstep(0.06, 0.14, wL)) * (1.0 - wG) * (1.0 - smoothstep(1.5, 1.56, vDPos.y));
          vec3 wWhite = vec3(0.88, 0.9, 0.95) * clamp(0.5 + wL * 1.8, 0.55, 1.15), wSilver = vec3(0.5, 0.52, 0.58) * (0.6 + wL * 3.0);
          diffuseColor.rgb = mix(wc, mix(mix(wc, wSilver, wB), wWhite, wG), wK);
        }`);
    };
    mat.customProgramCacheKey = () => `${key?.() ?? ''}|gl-white`;
    mat.needsUpdate = true;
  }
  const em0 = new Map(), glow0 = rig.u.uGlowCol.value.clone(), WHITE = new THREE.Color(1.25, 1.3, 1.45), SEAM = new THREE.Color(0.9, 0.95, 1.1);
  if (rig.emb) { rig.emb.uEmbMap.value = symbolTexture('white', 'mask'); rig.emb.uEmbLight.value.setRGB(0.97, 0.98, 1); rig.emb.uEmbDark.value.setRGB(0.36, 0.42, 0.58); rig.emb.uEmbGlow.value.setRGB(0.6, 0.66, 0.85); }
  else paintEmblem(rig, { centre: [0, 1.381], depth: 0.11, radius: 0.079, map: symbolTexture('white', 'mask'), light: [0.97, 0.98, 1], dark: [0.36, 0.42, 0.58], glow: [0.6, 0.66, 0.85], k: 0 });
  rig.setWhite = (k) => {
    ws.uWhite.value = k > 0 ? 1 : 0;
    ws.uWhiteLine.value = k * 2.0 - 0.05;
    rig.u.uGlowCol.value.copy(glow0).lerp(WHITE, k);
    for (const m of rig.meshes) { const mt = m.material; if (!mt.emissiveMap) continue; if (!em0.has(mt)) em0.set(mt, mt.emissive.clone()); mt.emissive.copy(em0.get(mt)).lerp(SEAM, k); }
    if (rig.emb) { rig.emb.uEmbK.value = k > 0 ? 1 : 0; rig.emb.uEmbLine.value = k * 2.0 - 0.05; }
  };
  return rig.setWhite;
}

// Light in a skull's sockets (Nekron's, Part Ten: the user, 2026-12-11, "eye sockets still not well lit up": two points of
// light sat on his brow over dark sockets). The socket's own surface glows, brightest on its floor and fading up its walls to
// the rim, a hot core in each: by where it is in the bind pose (metres off the feet), each socket an ellipse across the face
// (`at`: [x, y] of each, `r`: its half-width and half-height) and its depth from floor to rim (`depth`: [floor, rim] z).
// `rig.sockets.k` sets how bright.
export function socketGlow(rig, { at, r, depth, color = [0.9, 0.95, 1.25], k = 1 }) {
  const sk = (rig.sockets = { uSockA: { value: new THREE.Vector2(...at[0]) }, uSockB: { value: new THREE.Vector2(...at[1]) }, uSockR: { value: new THREE.Vector2(...r) }, uSockZ: { value: new THREE.Vector2(...depth) }, uSockCol: { value: new THREE.Color(...color) }, uSockK: { value: k } });
  Object.defineProperty(sk, 'k', { get: () => sk.uSockK.value, set: (v) => (sk.uSockK.value = v) });
  for (const m of rig.meshes) {
    const mat = m.material, base = mat.onBeforeCompile, key = mat.customProgramCacheKey?.bind(mat);
    mat.onBeforeCompile = (sh, rr) => {
      base?.(sh, rr);
      Object.assign(sh.uniforms, sk);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec2 uSockA, uSockB, uSockR, uSockZ;\nuniform vec3 uSockCol;\nuniform float uSockK;')
        .replace('totalEmissiveRadiance += uEdgeColor * dEdge;', `totalEmissiveRadiance += uEdgeColor * dEdge;
        {
          float sdA = length((vDPos.xy - uSockA) / uSockR), sdB = length((vDPos.xy - uSockB) / uSockR), sd = min(sdA, sdB);
          // (and nothing far behind the floor: across the face alone, the back of the skull lit at the same height)
          float sIn = (1.0 - smoothstep(0.55, 1.05, sd)) * (1.0 - smoothstep(uSockZ.x + 0.2 * (uSockZ.y - uSockZ.x), uSockZ.y, vDPos.z))
                    * smoothstep(uSockZ.x - 1.2 * (uSockZ.y - uSockZ.x), uSockZ.x - 0.2 * (uSockZ.y - uSockZ.x), vDPos.z);
          float sCore = (1.0 - smoothstep(0.0, 0.42, sd)) * (1.0 - smoothstep(uSockZ.x, mix(uSockZ.x, uSockZ.y, 0.6), vDPos.z))
                      * smoothstep(uSockZ.x - 1.2 * (uSockZ.y - uSockZ.x), uSockZ.x - 0.2 * (uSockZ.y - uSockZ.x), vDPos.z);
          totalEmissiveRadiance += uSockCol * uSockK * (0.55 * sIn + 1.6 * sCore);
        }`);
    };
    mat.customProgramCacheKey = () => `${key?.() ?? ''}|gl-sockets`;
    mat.needsUpdate = true;
  }
  return sk;
}

function suitEyes(rig) {
  for (const m of rig.meshes) {
    const mat = m.material, base = mat?.onBeforeCompile;
    if (Array.isArray(mat) || !base) continue;
    mat.onBeforeCompile = (sh, r) => {
      base(sh, r);
      sh.fragmentShader = sh.fragmentShader.replace('totalEmissiveRadiance += uGlowCol * gm * uGlow;', `{
            float seD = length(vec2((vDPos.x + 0.0362) / 0.013, (vDPos.y - 1.6866) / 0.009));
            float seK = (1.0 - smoothstep(0.7, 1.0, seD)) * smoothstep(0.059, 0.065, vDPos.z) * smoothstep(0.25, 0.5, dot(gc, vec3(0.2126, 0.7152, 0.0722)));
            diffuseColor.rgb *= mix(vec3(1.0), vec3(0.72, 1.0, 0.76), seK);
            gm = max(gm, 0.7 * seK);
          }
          totalEmissiveRadiance += uGlowCol * gm * uGlow;`);
    };
    mat.customProgramCacheKey = () => 'gl-hal-suit';
  }
}

// Casual Hal's face and throat. The scan's normal map is broken on his face (a rim of it round his brows
// and lips lit them white); without it, his face and hair from their shape alone. And his throat, under
// his chin: the scan saw it only in shadow, so its texels are a dark cool grey, and the front of his neck
// faces up-and-forward (as a neck does) with no chin's shadow on it, so seen low it mirrored the night
// sky and the lamps, white under his jaw: there his skin, shaded, and those reflections damped (bind-pose
// object space: the scan 1.85 m tall, facing +Z; the chin 1.553, the throat from about 1.47; the shirt
// below keeps its normal map and its folds).
function plainHead(rig) {
  for (const m of rig.meshes) {
    const mat = m.material, base = mat?.onBeforeCompile;
    if (Array.isArray(mat) || !base) continue;
    mat.onBeforeCompile = (sh, r) => {
      base(sh, r);
      sh.fragmentShader = sh.fragmentShader
        .replace('float dEdge = 0.0;', `
          float hcK = (1.0 - smoothstep(0.065, 0.09, abs(vDPos.x))) * smoothstep(1.455, 1.48, vDPos.y) * (1.0 - smoothstep(1.552, 1.572, vDPos.y))
                    * smoothstep(-0.09, -0.065, vDPos.z) * (1.0 - smoothstep(0.1, 0.12, vDPos.z));
          {
            vec3 c0 = diffuseColor.rgb;
            float mx = max(c0.r, max(c0.g, c0.b)), mn = min(c0.r, min(c0.g, c0.b));
            float grey = 1.0 - smoothstep(0.1, 0.25, (mx - mn) / max(mx, 1e-4));
            diffuseColor.rgb = mix(c0, vec3(0.3, 0.155, 0.105), hcK * grey);
          }
          float dEdge = 0.0;`)
        .replace('#include <normal_fragment_maps>', `vec3 hcGeo = normal;
          #include <normal_fragment_maps>
          normal = normalize(mix(normal, hcGeo, smoothstep(1.44, 1.48, vDPos.y)));`)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          reflectedLight.indirectSpecular *= 1.0 - 0.9 * hcK;
          reflectedLight.directSpecular *= 1.0 - 0.75 * hcK;`);
    };
    mat.customProgramCacheKey = () => 'gl-hal-casual';
  }
}

// Abin Sur, from his own scan: the suit's green panels glow faintly until he dies.
// (his ring is sculpted on his hand: `scanRing`, so attachRing leaves ours inside it)
export const createAbinSur = (gltf) => speaker(Object.assign(createCharacter(gltf, { glow: 0.32, jaw: JAW.abin }), { scanRing: true }), 'abin');

// Kilowog, the Corps' drill sergeant, from his own scan.
export const createKilowog = (gltf) => createCharacter(gltf, { glow: 0.6, roughMin: 0.45, jaw: JAW.kilowog });

// Atrocitus of Ysmault (Part Four), from the user's scan (2026-11-11): 2.25 m, crimson, in dark
// armour. His eyes are lit in the texture: they glow a little (the bright, saturated red texels).
export function createAtrocitus(gltf) {
  const rig = createCharacter(gltf, { roughMin: 0.4, jaw: JAW.atrocitus });
  // (`uRage`: the red in him kindled, Part Eight's last shot: what glows burns brighter, and a red light through him)
  const ru = (rig.ru = { uRage: { value: 0 } });
  for (const m of rig.meshes) {
    const mat = m.material, base = mat.onBeforeCompile;
    mat.onBeforeCompile = (sh, r) => {
      base(sh, r);
      Object.assign(sh.uniforms, ru);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uRage;').replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        #ifdef USE_MAP
          vec3 ec = texture2D(map, vMapUv).rgb;
          totalEmissiveRadiance += vec3(1.6, 0.18, 0.08) * smoothstep(0.25, 0.5, ec.r - max(ec.g, ec.b) * 1.6) * smoothstep(0.5, 0.8, ec.r) * (1.0 + uRage * 2.2);
        #endif
        totalEmissiveRadiance += diffuseColor.rgb * vec3(0.9, 0.08, 0.03) * uRage * 0.5;`);
    };
    mat.customProgramCacheKey = () => 'gl-atrocitus';
  }
  // (his scan came with the Green Lantern's emblem in silver: the Red Lanterns' symbol painted over it, on a black disc)
  paintEmblem(rig, { centre: [0, 1.735], depth: 0.12, radius: 0.08 });
  return rig;
}

// Carol Ferris, from her own scan (Part Three). Matte like casual Hal: skin and cotton. Her scan's
// normal map is broken over the skin (pale rims round the face, white flecks on the lips and
// nostrils, whichever way its green channel is read), so on skin-coloured texels the surface's own
// normal is used; the hair and clothes keep the map's detail.
export function createCarol(gltf) {
  const rig = createCharacter(gltf, { roughMin: 0.55, jaw: JAW.carol });
  for (const m of rig.meshes) {
    const mat = m.material, base = mat.onBeforeCompile;
    mat.onBeforeCompile = (sh, r) => {
      base(sh, r);
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec3 cc = diffuseColor.rgb;
        float cSkin = smoothstep(0.02, 0.08, cc.r - cc.b) * smoothstep(0.08, 0.2, cc.r) * smoothstep(0.0, 0.04, cc.g - cc.b * 0.8);
        normal = normalize(mix(normal, nonPerturbedNormal, cSkin));`);
    };
    mat.customProgramCacheKey = () => 'gl-carol';
  }
  return rig;
}

// Aga'po, queen of the Zamarons (Part Seven), from the user's model (2026-11-22): violet skin, rose armour,
// a crown of spikes. Her armour is lacquer, so a roughness floor under it (mirror-smooth, it caught the sky
// as blobs); `glowUp(k)` lights her as the Sapphires are lit, a rim of their light (0 none, 1 at rest).
export function createAgapo(gltf) {
  const rig = createCharacter(gltf, { roughMin: 0.56, jaw: JAW.agapo });
  const uGlow = { value: 1 };
  for (const m of rig.meshes) {
    const mat = m.material, base = mat.onBeforeCompile;
    mat.onBeforeCompile = (sh, r) => {
      base(sh, r);
      sh.uniforms.uQGlow = uGlow;
      sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'uniform float uQGlow;\nvoid main() {')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          float qRim = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
          totalEmissiveRadiance += vec3(0.55, 0.16, 0.75) * qRim * 0.7 * uQGlow;`);
    };
    mat.customProgramCacheKey = () => 'gl-agapo';
  }
  rig.glowUp = (k) => (uGlow.value = k);
  return rig;
}

// William Hand (Part Seven's sting, Part Ten), from the user's model (2026-11-22): a dark shirt, jeans, boots. Risen
// (`blackHand(rig, k)`, Part Ten's `william`), from the feet up as k goes 0 to 1: his clothes a Black Lantern's black and
// grey by their own shading, the Black Lanterns' symbol on his chest, his skin a corpse's, his eyes white light. Skin is
// what's warm and not dark (his hair stays) on the head (over `neck`) and the hands (their bones' weights: 7 and 10).
// In the bind pose: `eyes` x, y, the face's depth they start at, the eye's half width and half height.
// (his eyes, off a depth map of the built model's face: 2 cm under his brow, the face 6.5 mm off the middle, so each eye's
// paint about its own middle, `eyeC`; and the hollows round them lit when he's risen, `sockets`, as Nekron's are)
const HAND_DEAD = { neck: 1.5, eyes: [0.0265, 1.6545, 0.085, 0.0115, 0.0048], eyeC: -0.0065, sockets: { at: [[-0.033, 1.652], [0.02, 1.652]], r: [0.018, 0.0115], depth: [0.088, 0.105], k: 1.1 }, emblem: { centre: [0, 1.31], depth: 0.06, radius: 0.072 }, height: 1.8 };
export function createWilliamHand(gltf) {
  const rig = createCharacter(gltf, { roughMin: 0.55, jaw: JAW.hand });
  const D = HAND_DEAD, e = D.eyes;
  const bh = (rig.bh = {
    uBhLine: { value: -1 }, uBhNeck: { value: D.neck }, uBhEye: { value: new THREE.Vector4(e[0], e[1], e[2], e[3]) }, uBhEyeH: { value: e[4] }, uBhEyeC: { value: D.eyeC },
    uBhSkin: { value: new THREE.Color(0.34, 0.35, 0.4) }, uBhEyeCol: { value: new THREE.Color(1.3, 1.35, 1.6) }, uBhCloth: { value: new THREE.Color(0.3, 0.31, 0.34) },
  });
  for (const m of rig.meshes) {
    const mat = m.material, base = mat.onBeforeCompile;
    mat.onBeforeCompile = (sh, r) => {
      base(sh, r);
      Object.assign(sh.uniforms, bh);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vBhHand;').replace('#include <skinning_vertex>', `#include <skinning_vertex>
        vBhHand = dot(skinWeight, vec4(equal(skinIndex, vec4(7.0)))) + dot(skinWeight, vec4(equal(skinIndex, vec4(10.0))));`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vBhHand;\nuniform float uBhLine, uBhNeck, uBhEyeH, uBhEyeC;\nuniform vec4 uBhEye;\nuniform vec3 uBhSkin, uBhEyeCol, uBhCloth;')
        .replace('diffuseColor.rgb *= uTint;', `
        float bK = 1.0 - smoothstep(uBhLine - 0.04, uBhLine, vDPos.y);
        vec3 bc = diffuseColor.rgb;
        float bL = dot(bc, vec3(0.299, 0.587, 0.114));
        float bWarm = smoothstep(0.015, 0.06, bc.r - bc.b) * smoothstep(0.07, 0.15, bL);
        float bSkin = max(smoothstep(uBhNeck, uBhNeck + 0.025, vDPos.y), smoothstep(0.3, 0.7, vBhHand)) * bWarm;
        vec2 bE = vec2((abs(vDPos.x - uBhEyeC) - uBhEye.x) / uBhEye.w, (vDPos.y - uBhEye.y) / uBhEyeH);
        float bEye = (1.0 - smoothstep(0.75, 1.0, length(bE))) * smoothstep(uBhEye.z - 0.006, uBhEye.z, vDPos.z);
        float bMot = dNoise(vDPos * 34.0) * 0.6 + dNoise(vDPos * 95.0) * 0.4;
        float bVein = (1.0 - smoothstep(0.0, 0.035, abs(dNoise(vDPos * 52.0 + 4.0) - 0.5))) * smoothstep(0.35, 0.75, dNoise(vDPos * 9.0 + 2.0));
        vec3 bDead = mix(uBhSkin, bc / max(bL, 1e-3) * 0.36, 0.22) * (0.2 + 1.15 * bL) * (0.62 + 0.6 * bMot) * (1.0 - 0.38 * bVein);
        vec3 bCl = mix(vec3(0.012, 0.012, 0.016), uBhCloth * (0.3 + 1.6 * bL), smoothstep(0.1, 0.32, bL));
        diffuseColor.rgb = mix(bc, mix(bCl, bDead, bSkin), bK);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.92, 0.96), bEye * bK);
        diffuseColor.rgb *= uTint;`)
        .replace('totalEmissiveRadiance += uEdgeColor * dEdge;', 'totalEmissiveRadiance += uBhEyeCol * bEye * bK * smoothstep(0.25, 0.7, dot(normal, normalize(vViewPosition)));\n        totalEmissiveRadiance += uEdgeColor * dEdge;');
    };
    mat.customProgramCacheKey = () => 'gl-hand';
  }
  paintEmblem(rig, { ...D.emblem, map: symbolTexture('black', 'mask'), light: [0.78, 0.8, 0.86], dark: [0.008, 0.008, 0.011], glow: [0.05, 0.05, 0.08], k: 0 });
  socketGlow(rig, { ...D.sockets, k: 0 });
  return rig;
}
// him risen (k 0 as he was .. 1), the line up him from his feet
export function blackHand(rig, k = 1) {
  const line = k * (HAND_DEAD.height + 0.15) - 0.06;
  rig.bh.uBhLine.value = line;
  rig.emb.uEmbK.value = k > 0 ? 1 : 0;
  rig.emb.uEmbLine.value = line;
  // (his eyes' hollows lit as the black passes them, out as it comes off him)
  if (rig.sockets) rig.sockets.k = HAND_DEAD.sockets.k * Math.min(1, Math.max(0, (line - 1.62) / 0.07));
}

// Indigo-1 of the Indigo Tribe (Part Ten, the user's model, 2026-12-06): as made (violet skin, bandaged arms and shins), matte
export function createIndigo(gltf) {
  return createCharacter(gltf, { roughMin: 0.5, jaw: JAW.indigo_1 });
}

// Arin Sur, Abin Sur's sister and Sinestro's love, risen a Black Lantern (Part Ten's arin: the user's model, her dead form
// as made: grey skin, the black and silver, white eyes)
export function createArinDead(gltf) {
  return createCharacter(gltf, { roughMin: 0.45, jaw: JAW.arin_sur_dead });
}

// One of the city's people (Rocketbox's, characters/People.js) as a Black Lantern (Part Ten: the dead of the Sinestro Corps'
// night, out of their graves). Which of it is skin and which is eye is the bones' (the head's, the neck's and the hands'
// weights; the eyeballs' own bones), so no mask is needed: the skin a corpse's, the eyes white light, the rest (clothes,
// hair) the Black Lanterns' black and charcoal, and their symbol on the chest, its place measured off the body. Full detail
// always (its weights are an attribute the distance levels don't carry). `deadPersonK(rig, k)`: the line up from the feet.
export function deadPerson(rig) {
  const dp = (rig.dp = { uDpLine: { value: 9 }, uDpSkin: { value: new THREE.Color(0.25, 0.26, 0.3) }, uDpEye: { value: new THREE.Color(1.4, 1.45, 1.7) }, uDpCloth: { value: new THREE.Color(0.15, 0.155, 0.18) }, uDpEyeL: { value: new THREE.Vector3(0, -9, 0) }, uDpEyeR: { value: new THREE.Vector3(0, -9, 0) } });
  const eyeSum = { L: new THREE.Vector3(), R: new THREE.Vector3(), nL: 0, nR: 0 };
  let chest = null;
  for (const m of rig.meshes) {
    const geo = m.geometry, bones = m.skeleton.bones;
    m.userData.noLod = true;
    if (!geo.attributes.aDead) {
      const head = new Set(), hand = new Set(), eye = new Set();
      bones.forEach((b, i) => { if (/^(head|neck)$/.test(b.name)) head.add(i); else if (/^eye_/.test(b.name)) eye.add(i); else if (/^(hand_|thumb|index|middle|ring\d|pinky)/.test(b.name)) hand.add(i); });
      const SI = geo.attributes.skinIndex, SW = geo.attributes.skinWeight, a = new Float32Array(SI.count * 2);
      for (let i = 0; i < SI.count; i++) for (let k = 0; k < 4; k++) {
        const b = SI.getComponent(i, k), w = SW.getComponent(i, k);
        if (head.has(b) || hand.has(b)) a[i * 2] += w;
        if (eye.has(b)) a[i * 2 + 1] += w;
      }
      geo.setAttribute('aDead', new THREE.BufferAttribute(a, 2));
    }
    // (the eyes' middles in the bind pose, from the eyeballs' own vertices: the sockets round them sunk dark)
    const D = geo.attributes.aDead, PP = geo.attributes.position;
    for (let i = 0; i < D.count; i++) if (D.getY(i) > 0.5) { const sd = PP.getX(i) > 0 ? 'L' : 'R'; eyeSum[sd].x += PP.getX(i); eyeSum[sd].y += PP.getY(i); eyeSum[sd].z += PP.getZ(i); eyeSum[`n${sd}`]++; }
    // (the chest's front, down the middle, a third of the way from the shoulders to the hips: the body's mesh)
    const P = geo.attributes.position, top = rig.restPos.neck.y, bot = rig.restPos.hips.y, cy = top - (top - bot) * 0.3;
    for (let i = 0; i < P.count; i++) if (Math.abs(P.getX(i)) < 0.03 && Math.abs(P.getY(i) - cy) < 0.025 && (!chest || P.getZ(i) > chest.z)) chest = { y: cy, z: P.getZ(i), r: (top - bot) * 0.16 };
    const mat = m.material, base = mat.onBeforeCompile;
    mat.onBeforeCompile = (sh, r) => {
      base(sh, r);
      Object.assign(sh.uniforms, dp);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aDead;\nvarying vec2 vDead;').replace('#include <skinning_vertex>', '#include <skinning_vertex>\n        vDead = aDead;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vDead;\nuniform float uDpLine;\nuniform vec3 uDpSkin, uDpEye, uDpCloth, uDpEyeL, uDpEyeR;')
        .replace('diffuseColor.rgb *= uTint;', `
        float pK = 1.0 - smoothstep(uDpLine - 0.04, uDpLine, vDPos.y);
        vec3 pc = diffuseColor.rgb;
        float pL = dot(pc, vec3(0.299, 0.587, 0.114));
        float pSkin = smoothstep(0.4, 0.8, vDead.x) * smoothstep(0.012, 0.05, pc.r - pc.b);
        float pEye = smoothstep(0.4, 0.8, vDead.y);
        float pMot = dNoise(vDPos * 34.0) * 0.6 + dNoise(vDPos * 95.0) * 0.4;
        float pVein = (1.0 - smoothstep(0.0, 0.03, abs(dNoise(vDPos * 46.0 + 4.0) - 0.5))) * smoothstep(0.5, 0.85, dNoise(vDPos * 7.0 + 2.0));
        vec3 pDead = mix(uDpSkin, pc / max(pL, 1e-3) * 0.3, 0.18) * (0.35 + 0.9 * pL) * (0.62 + 0.6 * pMot) * (1.0 - 0.22 * pVein);
        // (whatever they wore, black: its light parts a charcoal at most, the folds kept)
        vec3 pCl = mix(vec3(0.010, 0.010, 0.013), uDpCloth, smoothstep(0.08, 0.7, pL) * 0.75);
        float pSock = 1.0 - smoothstep(0.014, 0.034, min(length((vDPos - uDpEyeL) * vec3(1.0, 1.25, 1.6)), length((vDPos - uDpEyeR) * vec3(1.0, 1.25, 1.6))));
        pDead *= 1.0 - 0.72 * pSock;
        diffuseColor.rgb = mix(pc, mix(pCl, pDead, pSkin), pK);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.92, 0.96), pEye * pK);
        diffuseColor.rgb *= uTint;`)
        .replace('totalEmissiveRadiance += uEdgeColor * dEdge;', 'totalEmissiveRadiance += uDpEye * pEye * pK;\n        totalEmissiveRadiance += uEdgeColor * dEdge;');
    };
    mat.customProgramCacheKey = () => 'gl-deadp';
  }
  for (const sd of ['L', 'R']) if (eyeSum[`n${sd}`]) dp[`uDpEye${sd}`].value.copy(eyeSum[sd]).divideScalar(eyeSum[`n${sd}`]);
  paintEmblem(rig, { centre: [0, chest?.y ?? 1.32], depth: (chest?.z ?? 0.12) - 0.05, radius: chest?.r ?? 0.07, map: symbolTexture('black', 'mask'), light: [0.78, 0.8, 0.86], dark: [0.008, 0.008, 0.011], glow: [0.05, 0.05, 0.08], k: 0 });
  return rig;
}
// risen (k 0 as they were .. 1), the line up them from their feet
export function deadPersonK(rig, k = 1) {
  const line = k * (rig.restPos.head.y + 0.4) - 0.06;
  rig.dp.uDpLine.value = line;
  rig.emb.uEmbK.value = k > 0 ? 1 : 0;
  rig.emb.uEmbLine.value = line;
}

// Star Sapphire Carol (Part Seven), from the user's model (2026-11-20): her scan's face and hair with a
// hot-pink bodysuit, black-violet panels and armour built as 50 parts, joined into one rigged mesh
// (tools/build-assets.mjs, `merge`). Glossy: the suit is meant to look like lacquered cloth, so no
// roughness floor. The gem's light lives in the materials named `Power`, `Gem` and `Star` (their
// emissive, kept under 1 by the build): `glowUp(k)` scales it, 1 at rest, for the moments it surges.
// The same UV-less armour has plain colours, so only the suit and the face carry maps.
export function createSapphire(gltf) {
  const rig = createCharacter(gltf, { jaw: JAW.sapphire });
  const lit = [];
  for (const m of rig.meshes) {
    const mat = m.material, name = mat.name;
    // the face and hair take Carol's matte skin; everything else keeps the glossiness it came with
    if (/^Carol/.test(name)) mat.roughness = Math.max(mat.roughness, 0.55);
    if (/^Hardware/.test(name)) mat.roughness = Math.max(mat.roughness, 0.5); // (the polished chamfers on her forearm lit a white bar under a lamp)
    if (/^(Power|Gem|Star \| luminous)/.test(name)) lit.push({ mat, base: mat.emissiveIntensity });
    mat.envMapIntensity = /^(Carol|Suit)/.test(name) ? 0.7 : 0.9;
  }
  const REST = 0.45; // (at its model's own strength the star and the knee lights burn out under the bloom)
  rig.glowUp = (k) => { for (const { mat, base } of lit) mat.emissiveIntensity = base * REST * k; };
  rig.glowUp(1);
  // her eyes lit violet, two small additive points on the head bone, a bit in front of her scan's eyes
  // (0 off .. 1 full): the eyes' place is her nose tip (y 1.53, z 0.14) less 4.5 cm, as her face's are
  const head = rig.bones.head, rest = rig.restPos.head;
  const eyeMat = new THREE.SpriteMaterial({ map: glowTexture('rgba(255,255,255,1)', 'rgba(190,90,255,0.45)'), color: 0xc27bff, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0 });
  const eyes = [-1, 1].map((s) => { const sp = new THREE.Sprite(eyeMat); sp.scale.setScalar(0.1); sp.position.set(s * 0.031, 1.577 - rest.y, 0.11 - rest.z); sp.visible = false; head.add(sp); return sp; });
  rig.eyeGlow = (k) => { eyeMat.opacity = Math.min(1, k); for (const e of eyes) e.visible = k > 0.01; };
  return rig;
}

// The Star Sapphires of other worlds (Part Seven), derived from Carol's Star Sapphire model (the user's
// call, 2026-11-21: they make Queen Aga'po; the corps comes from Carol's). In the comics the corps is
// women of many species in the one uniform; ours: another skin (any colour a world might give it),
// another hair colour, markings on the face (dots over the brows, lines down the cheeks, a mark on the
// forehead: painted in the bind pose's object space), the suit's pink turned through rose and violet, a
// little taller or shorter. `rig.ss` holds the values.
const SS_FACE = /* glsl */ `
  {
    vec3 sc = diffuseColor.rgb;
    float sLum = dot(sc, vec3(0.299, 0.587, 0.114));
    float sSkin = smoothstep(0.02, 0.08, sc.r - max(sc.g, sc.b)) * smoothstep(0.1, 0.22, sc.r);
    float sHair = (1.0 - sSkin) * smoothstep(0.3, 0.16, sLum);
    vec3 skin = uSkinC * clamp(sLum / 0.42, 0.35, 1.45);
    vec3 hair = uHairC * clamp(0.35 + sLum * 3.0, 0.3, 1.6);
    // the markings, below the mask (it covers the brow and the eyes): dots along the cheekbones, lines
    // down the cheeks, or a diamond on each cheekbone; only on the face's front, only on skin
    vec3 p = vDPos;
    float front = smoothstep(0.06, 0.1, p.z);
    float ax = abs(p.x);
    float dots = 0.0;
    for (int i = 0; i < 3; i++) { vec2 c = vec2(0.045 + float(i) * 0.0065, 1.535 - float(i) * 0.0135); dots = max(dots, 1.0 - smoothstep(0.0018, 0.0028, length(vec2(ax, p.y) - c))); }
    float cheek = (1.0 - smoothstep(0.0011, 0.0021, abs(ax - (0.047 + (1.55 - p.y) * 0.11)))) * smoothstep(1.502, 1.506, p.y) * (1.0 - smoothstep(1.546, 1.55, p.y));
    float diamond = 1.0 - smoothstep(0.0032, 0.0042, abs(ax - 0.05) + abs(p.y - 1.532) * 0.7);
    float mark = (uMark < 0.5 ? dots : uMark < 1.5 ? cheek : diamond) * front;
    sc = mix(sc, skin, sSkin);
    sc = mix(sc, hair, sHair * step(1.36, p.y));
    sc = mix(sc, uMarkC, mark * sSkin);
    diffuseColor.rgb = sc;
    sMarkGlow = mark * sSkin;
  }
`;
// a hue turn (radians) for the suit's woven panels
const SS_SUIT = /* glsl */ `
  {
    const mat3 toYIQ = mat3(0.299, 0.596, 0.211, 0.587, -0.274, -0.523, 0.114, -0.322, 0.312);
    const mat3 toRGB = mat3(1.0, 1.0, 1.0, 0.956, -0.272, -1.106, 0.621, -0.647, 1.703);
    vec3 yiq = toYIQ * diffuseColor.rgb;
    float c = cos(uSuitHue), s = sin(uSuitHue);
    yiq.yz = mat2(c, s, -s, c) * yiq.yz;
    diffuseColor.rgb = max(toRGB * yiq, 0.0) * uSuitK;
  }
`;
export function createStarSapphire(gltf, { seed = 1 } = {}) {
  const rig = createSapphire(gltf);
  speaker(rig, null);
  let s = seed * 7919 + 1301;
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  // skins from worlds the ring has seen and hasn't: lilac, gold, teal, rose-grey, deep blue, pale green, white
  const SKINS = [[0.76, 0.3, 0.62], [0.12, 0.55, 0.6], [0.48, 0.42, 0.5], [0.93, 0.25, 0.55], [0.62, 0.45, 0.42], [0.3, 0.3, 0.62], [0.08, 0.1, 0.74]];
  const HAIRS = [[0.0, 0.0, 0.92], [0.85, 0.5, 0.42], [0.0, 0.0, 0.05], [0.78, 0.35, 0.22], [0.55, 0.3, 0.5], [0.08, 0.6, 0.55]];
  const pick = (list) => list[Math.floor(rnd() * list.length) % list.length];
  const [sh, ss, sl] = pick(SKINS), [hh, hs, hl] = pick(HAIRS);
  const ssU = (rig.ss = {
    uSkinC: { value: new THREE.Color().setHSL(sh + (rnd() - 0.5) * 0.03, ss, sl) },
    uHairC: { value: new THREE.Color().setHSL(hh, hs, hl * 0.35) },
    uMark: { value: Math.floor(rnd() * 3) },
    uMarkC: { value: new THREE.Color().setHSL(rnd() < 0.5 ? 0.13 : 0.82, 0.6, 0.75) },
    uSuitHue: { value: 0.12 + rnd() * 0.5 }, // (this way the pink turns to magenta and violet; the other, to orange)
    uSuitK: { value: new THREE.Color().setScalar(0.85 + rnd() * 0.25) },
  });
  for (const m of rig.meshes) {
    const mat = m.material, name = mat.name, base = mat.onBeforeCompile;
    if (/^Carol/.test(name)) {
      mat.onBeforeCompile = (sh2, r) => {
        base(sh2, r);
        Object.assign(sh2.uniforms, ssU);
        sh2.fragmentShader = sh2.fragmentShader
          .replace('#include <common>', '#include <common>\nuniform vec3 uSkinC, uHairC, uMarkC; uniform float uMark;\nfloat sMarkGlow = 0.0;')
          .replace('diffuseColor.rgb *= uTint;', `${SS_FACE}\n        diffuseColor.rgb *= uTint;`)
          .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n        totalEmissiveRadiance += uMarkC * sMarkGlow * 0.25;');
      };
      mat.customProgramCacheKey = () => 'gl-star-sapphire-face';
    } else if (/^Suit/.test(name)) {
      mat.onBeforeCompile = (sh2, r) => {
        base(sh2, r);
        Object.assign(sh2.uniforms, ssU);
        sh2.fragmentShader = sh2.fragmentShader
          .replace('#include <common>', '#include <common>\nuniform float uSuitHue; uniform vec3 uSuitK;')
          .replace('diffuseColor.rgb *= uTint;', `${SS_SUIT}\n        diffuseColor.rgb *= uTint;`);
      };
      mat.customProgramCacheKey = () => 'gl-star-sapphire-suit';
    } else {
      // the plain-coloured armour and the light: turned the same way in hue (toward violet is down in HSL)
      const turn = -ssU.uSuitHue.value / (Math.PI * 2);
      mat.color.offsetHSL(turn, 0, 0);
      if (mat.emissive) mat.emissive.offsetHSL(turn, 0, 0);
    }
  }
  const k = 0.94 + rnd() * 0.12;
  rig.root.scale.set(k, k, k);
  rig.eyeGlow(1);
  return rig;
}

// Sinestro of Korugar, derived from Abin Sur's scan (a long, severe alien face, no mask, a tall lean
// body in the Corps uniform), matched to a comic reference the user chose (2026-11-09): warm
// coral-red skin, more orange up the forehead; black hair slicked back from a sharp widow's peak,
// the temples deeply receded, given volume by pushing the scalp out (thicker at the crown and the
// back) and combed grooves in the shading so its sheen streaks along the strands; heavy dark brows
// low over the nose and slanting up to the temples, with frown creases between (the scowl); glowing
// yellow irises in the scan's narrow eyes; a thin moustache whose ends turn down at the mouth's
// corners. The uniform stays green, a shade darker than Abin Sur's. Worked in the bind pose's
// object space (metres, the scan 1.96 m tall, facing +Z), from the scan's front profile (chin 1.665,
// mouth 1.72, nose 1.75 to 1.79, brow ridge 1.83, crown 1.96). `rig.su` holds the tunable values.
const SINESTRO_COMMON = /* glsl */ `
  varying vec3 vComb;
  // the hairline's height round the head: the widow's peak in front, receding temples, down to the
  // nape behind the ears
  float sinLine(vec3 p) {
    float sx = abs(p.x), a = abs(atan(p.x, p.z - uHeadZ));
    float front = uPeakY + uPeakSlope * sx - uTemple * smoothstep(0.03, 0.07, sx);
    float back = mix(uSideY, uNapeY, smoothstep(1.7, 2.9, a));
    return mix(front, back, smoothstep(0.85, 1.3, a));
  }
  // how far the hair stands off the scalp: thin at the hairline and low on the sides, fuller over the
  // crown and at the back, where slicked hair gathers
  float sinThick(vec3 p) {
    float a = abs(atan(p.x, p.z - uHeadZ));
    float ramp = smoothstep(sinLine(p), sinLine(p) + uHairRamp, p.y) * smoothstep(1.69, 1.71, p.y);
    float t = uHairT * (0.5 + 0.5 * smoothstep(1.85, 1.94, p.y)) + uHairBack * smoothstep(1.4, 2.6, a) * smoothstep(1.8, 1.9, p.y) * (1.0 - smoothstep(1.92, 1.965, p.y));
    return t * ramp;
  }
`;
const SINESTRO_VERTEX = /* glsl */ `
  // a longer, narrower face than Abin Sur's: the head pulled in from the sides, blended out down
  // the neck (the painted features use the original positions, so they move with it)
  transformed.x *= 1.0 - uNarrow * smoothstep(1.62, 1.7, position.y);
  // a thinner nose: pinched in from the sides where it stands out from the face (bridge to nostrils)
  float sNose = smoothstep(0.075, 0.098, position.z - uHeadZ) * smoothstep(1.742, 1.752, position.y) * (1.0 - smoothstep(1.81, 1.826, position.y)) * (1.0 - smoothstep(0.022, 0.036, abs(position.x)));
  transformed.x *= 1.0 - uNoseThin * sNose;
  // the hair stands out from the skull's centre rather than along the normal: the scan's seams have duplicated
  // vertices with different normals, and pushing those apart opens cracks in the scalp
  transformed += normalize(position - vec3(0.0, 1.80, uHeadZ)) * sinThick(position);
  // combed straight back over the top and sides, then down the back of the head to the nape
  float sA = abs(atan(position.x, position.z - uHeadZ));
  vComb = normalize(normalMatrix * mix(vec3(0.0, -0.12, -1.0), vec3(0.0, -1.0, -0.2), smoothstep(1.9, 2.7, sA) * (1.0 - smoothstep(1.93, 1.965, position.y))));
`;
const SINESTRO_GLSL = /* glsl */ `
  vec3 sp = vDPos;
  vec3 sc = diffuseColor.rgb;
  float sHead = smoothstep(1.665, 1.69, sp.y);
  float sAng = abs(atan(sp.x, sp.z - uHeadZ)); // 0 at the face, pi at the back of the head
  float sx = abs(sp.x);
  // skin: everything on the head that isn't uniform (Abin Sur's pink has bluish shading in it), and
  // the pink of the hands; recoloured with its shading kept. The eyes keep their own colour.
  float sLum = dot(sc, vec3(0.299, 0.587, 0.114));
  float sSat = (max(sc.r, max(sc.g, sc.b)) - min(sc.r, min(sc.g, sc.b))) / max(max(sc.r, max(sc.g, sc.b)), 1e-3);
  float sGreen = smoothstep(0.012, 0.05, sc.g - max(sc.r, sc.b));
  // (behind, the collar rises to the jaw: only take the head from higher up there)
  float sNeckY = mix(1.665, 1.725, smoothstep(1.2, 2.2, sAng));
  float sSkin = max(smoothstep(0.012, 0.06, sc.r - max(sc.g, sc.b)), smoothstep(sNeckY, sNeckY + 0.02, sp.y) * (1.0 - sGreen));
  vec3 sKor = uSkin * pow(max(sLum, 1e-4) / uSkinLum, uSkinGamma);
  sKor *= mix(vec3(1.0), vec3(1.1, 1.35, 1.2), smoothstep(1.82, 1.9, sp.y) * smoothstep(0.02, 0.06, sp.z - uHeadZ)); // more orange up the forehead
  sc = mix(sc * uSuit, sKor, sSkin);
  // the eyes: the scan has narrow slits with a blank wet glint. Keep the squint (it suits him) and
  // paint into it an almond with a dark iris, a crisp upper lash line, a hint of white at the
  // corners; the muddy sockets round them lighten toward the skin.
  float sEu = sx - uEyeX, sEv = sp.y - uEyeY - sEu * uEyeTilt;
  float sEf = smoothstep(0.03, 0.05, sp.z - uHeadZ) * step(sAng, 1.0);
  float sLid = uEyeH * max(1.0 - (sEu * sEu) / (uEyeW * uEyeW), 0.0);
  float sIn = (1.0 - smoothstep(sLid - 0.0007, sLid + 0.0005, abs(sEv - 0.0006 * sign(sEv)))) * step(abs(sEu), uEyeW) * sEf;
  float sSock = (1.0 - smoothstep(0.0, 1.0, length(vec2(sEu / (uEyeW * 1.9), sEv / (uEyeH * 4.5))))) * sEf;
  sc = mix(sc, uSkin * 0.9, sSock * uSocket * sSkin);
  float sIrisD = length(vec2(sEu - uIrisX, sEv * 0.9));
  float sIris = smoothstep(uIrisR + 0.0008, uIrisR - 0.0004, sIrisD);
  vec3 sEyeCol = mix(vec3(0.42, 0.36, 0.35), uIrisCol * (0.75 + 0.25 * smoothstep(uIrisR, 0.0, sIrisD)), sIris);
  float sPupil = smoothstep(uIrisR * 0.42, uIrisR * 0.3, sIrisD);
  sEyeCol = mix(sEyeCol, vec3(0.003), sPupil);
  sEyeCol *= 0.55 + 0.45 * smoothstep(uEyeW, uEyeW * 0.3, abs(sEu)); // shadowed in the corners
  sc = mix(sc, sEyeCol, sIn);
  float sLash = (1.0 - smoothstep(0.0006, 0.0016, abs(sEv - sLid - 0.0004))) * smoothstep(uEyeW * 1.05, uEyeW * 0.4, abs(sEu)) * step(0.0, sEv) * sEf;
  float sLow = (1.0 - smoothstep(0.0004, 0.0011, abs(sEv + sLid + 0.0002))) * smoothstep(uEyeW, uEyeW * 0.5, abs(sEu)) * sEf;
  sc = mix(sc, vec3(0.012, 0.004, 0.006), max(sLash, sLow * 0.6));
  float sWet = sIn; // the eye itself is glossy: it catches the light
  float sGlow = sIn * sIris * (1.0 - sPupil); // his irises glow yellow
  sc = mix(sc, vec3(1.0, 0.0, 1.0), uEyeDebug * (1.0 - smoothstep(0.0, 0.0006, abs(abs(sEv) - sLid))) * step(abs(sEu), uEyeW) * sEf);
  // hair; the edge breaks up into single hairs rather than a painted line
  float sFuzz = (dNoise(sp * 900.0) - 0.5) * 0.006 + (dNoise(sp * 140.0) - 0.5) * 0.004;
  float sHair = smoothstep(sinLine(sp) - 0.003, sinLine(sp) + 0.006, sp.y + sFuzz) * sHead;
  // across the strands: they run front to back over the top and along the sides, and down the back
  float sSide = pow(sin(min(sAng, 3.1416)), 2.0) * (1.0 - smoothstep(1.9, 1.95, sp.y));
  float sAcross = mix(sp.x, sp.y * 1.3, sSide);
  float sAlong = mix(sp.z * 70.0 + sp.y * 60.0, sp.z * 70.0, sSide);
  // detail finer than a pixel fades to its average instead of aliasing into grain
  float sFine = 1.0 - smoothstep(0.4, 1.2, fwidth(sAcross * 1800.0));
  float sStr = mix(0.5, dNoise(vec3(sAcross * 1800.0, sAlong, 0.0)), sFine) * 0.45 + dNoise(vec3(sAcross * 520.0, sAlong * 0.35, 3.0)) * 0.55;
  sc = mix(sc, mix(vec3(0.003, 0.003, 0.005), vec3(0.03, 0.028, 0.038), smoothstep(0.35, 0.95, sStr)), sHair);
  // hollow cheeks under the cheekbones
  float sCheek = smoothstep(0.035, 0.05, sx) * (1.0 - smoothstep(0.06, 0.075, sx)) * smoothstep(1.71, 1.735, sp.y) * (1.0 - smoothstep(1.765, 1.785, sp.y)) * smoothstep(0.03, 0.05, sp.z - uHeadZ);
  sc *= 1.0 - 0.35 * sCheek * sSkin;
  // brows: heavy and dark, low and close over the nose, slanting up to the temples (the scowl),
  // with frown creases between them
  float sFace = smoothstep(0.02, 0.04, sp.z - uHeadZ) * step(sAng, 1.0);
  float sHairy = 0.75 + 0.25 * dNoise(sp * 2400.0);
  float sBt = clamp((sx - 0.007) / 0.043, 0.0, 1.0);
  float sBrowY = uBrowY + (sx - 0.007) * uBrowRise - 0.004 * smoothstep(0.8, 1.0, sBt);
  float sBrowW = uBrowW * (1.2 - 0.75 * sBt);
  float sBrow = (1.0 - smoothstep(sBrowW * 0.45, sBrowW, abs(sp.y - sBrowY))) * smoothstep(0.004, 0.009, sx) * (1.0 - smoothstep(0.046, 0.052, sx));
  float sFrown = (1.0 - smoothstep(0.0005, 0.0013, abs(sx - 0.0045 - (sp.y - uBrowY) * 0.15))) * smoothstep(uBrowY, uBrowY + 0.004, sp.y) * (1.0 - smoothstep(uBrowY + 0.015, uBrowY + 0.022, sp.y));
  sc = mix(sc, sc * 0.45, sFrown * sFace);
  // the pencil moustache: a fine line along the upper lip, dipping with it at the corners, thinnest
  // under the nose and tapering to points
  float sMouY = uMouY - uMouDrop * smoothstep(0.01, 0.031, sx);
  float sMouW = uMouW * (0.65 + 0.35 * smoothstep(0.0, 0.007, sx)) * (1.0 - smoothstep(0.02, 0.032, sx));
  float sMou = (1.0 - smoothstep(sMouW * 0.35, sMouW, abs(sp.y - sMouY))) * step(sx, 0.032);
  sc = mix(sc, vec3(0.004, 0.003, 0.005), max(sBrow, sMou) * sHairy * sFace);
  // a Red Lantern's blood (Part Nine): it boils up out of them, a wet smear over the lips and runs of it down the chin,
  // lit from inside (uBlood)
  // (a wet line along the lips, fading toward the corners, and a run from each corner wavering down the chin, one longer)
  float sLipY = uMouY - 0.007, sBelow = sLipY - sp.y;
  float sLips = (1.0 - smoothstep(0.0025, 0.006, abs(sBelow))) * (1.0 - smoothstep(0.011, 0.023, sx));
  float sDx = sx - 0.0155 - 0.0018 * sin(sBelow * 380.0 + sp.x * 90.0), sLen = mix(0.014, 0.03, step(0.0, sp.x));
  float sRun = (1.0 - smoothstep(0.001, 0.0026, abs(sDx))) * step(0.0, sBelow) * (1.0 - smoothstep(sLen * 0.65, sLen, sBelow)) * (1.0 - 0.35 * smoothstep(0.0, sLen, sBelow));
  float sBl = uBlood * sFace * max(sLips * 0.85, sRun);
  sc = mix(sc, uBloodCol, sBl);
  sWet = max(sWet, sBl);
  // the Yellow Lantern (Part Six): the uniform's green turned to gold, the rest a deeper black, swept up
  // from his feet as uYellow goes from 0 to 1, the line itself burning as it climbs (sYEdge)
  float sYLine = uYellow * 2.15 - 0.06;
  float sYK = (1.0 - smoothstep(sYLine - 0.04, sYLine, sp.y)) * (1.0 - sSkin) * (1.0 - sHair) * (1.0 - sIn);
  vec3 sYCol = uYCol * (0.22 + 1.5 * sLum);
  // (the rest of it a deeper black, or another colour by its shading: a Black Lantern's grey, uYRestK)
  sc = mix(sc, mix(mix(sc * vec3(0.42, 0.4, 0.4), uYRestCol * (0.25 + 2.2 * sLum), uYRestK), sYCol, sGreen), sYK);
  float sYEdge = (1.0 - smoothstep(0.0, 0.03, abs(sp.y - sYLine))) * step(0.001, uYellow) * step(uYellow, 0.995);
  // a Black Lantern (Part Ten), the dead risen (uDead): under the same line the skin goes to a corpse's, its own colour
  // drained to a cold grey, mottled, dark veins under it, the sockets sunk and the lips dark; the eyes all white light
  float sDK = uDead * (1.0 - smoothstep(sYLine - 0.04, sYLine, sp.y));
  float sDS = sSkin * sDK * (1.0 - sIn);
  float sDMot = dNoise(sp * 34.0) * 0.6 + dNoise(sp * 95.0) * 0.4;
  float sDVein = (1.0 - smoothstep(0.0, 0.035, abs(dNoise(sp * 52.0 + 4.0) - 0.5))) * smoothstep(0.35, 0.75, dNoise(sp * 9.0 + 2.0));
  float sDL = dot(sc, vec3(0.299, 0.587, 0.114));
  vec3 sDCol = mix(uDeadSkin, sc / max(sDL, 1e-3) * 0.36, 0.22) * (0.2 + 1.15 * sDL) * (0.62 + 0.6 * sDMot);
  sDCol *= 1.0 - 0.38 * sDVein;
  sc = mix(sc, sDCol, sDS);
  sc *= 1.0 - (0.75 * sSock + 0.45 * smoothstep(0.004, 0.0, abs(sp.y - uMouY + 0.007)) * (1.0 - smoothstep(0.012, 0.022, sx)) * sFace) * sDS;
  sc = mix(sc, vec3(0.9, 0.92, 0.96), sIn * sDK);
  diffuseColor.rgb = sc;
`;
// combed grooves: tip the normal across the strands so highlights break into streaks along them
const SINESTRO_NORMAL = /* glsl */ `
  if (sHair > 0.01) {
    // the scan's normal map belongs to a bald scalp (its UV seam shows as stitches under dark hair)
    normal = normalize(mix(normal, nonPerturbedNormal, sHair));
    vec3 sCv = normalize(vComb - normal * dot(vComb, normal));
    vec3 sAc = normalize(cross(normal, sCv));
    // irregular: the comb's teeth wander, and the hair lies in clumps
    // (calmer over the crown, where the strands from every side meet)
    float sCrown = 1.0 - 0.75 * smoothstep(1.925, 1.958, sp.y);
    float sG = sCrown * sin(sAcross * 900.0 + dNoise(vec3(sAcross * 200.0, sAlong * 0.4, 1.0)) * 3.0) * (0.35 + 0.65 * dNoise(vec3(sAcross * 160.0, sAlong * 0.2, 7.0))) * (1.0 - smoothstep(0.4, 1.2, fwidth(sAcross * 900.0))) + (sStr - 0.5) * 1.1;
    normal = normalize(normal + sAc * sG * uGroove * sHair);
  }
`;

// Hector Hammond (Part Three's end), from his own scan (1.78 m; chin 1.49, eyes behind the glasses
// at 1.62, brow 1.65, crown 1.78; the skull's centre about z -0.05). The wreck's exhaust set his
// brain growing, and his whole head with it, as in the comics: `rig.hu.uSwell` (0 as scanned .. 1)
// scales everything above the neck, face, jaw and glasses included, about the base of the neck
// (HAMMOND_HEAD: up to twice the size, the neck itself left thin and the coat's collar alone), and on
// top of that inflates the skull above the brow into a smooth dome, an ellipsoid growing up and
// back: everything inside it is pushed out onto it (nothing pulled in), so the hair's lumps smooth
// over, and the normals go with it. All weighted by bind-pose position, so the scan's seams stay
// closed. The hair recedes off the dome from the front; the scalp takes the forehead's own colour
// (sampled from the scan's texture), taut, with veins showing through that darken as `uThrob` (a
// psychic effort, 0..1) pulses. Use `rig.setSwell(v)`: the jaw's hinge moves with the head, and
// `rig.face(out)` is where his eyes are now (the head bone doesn't move with the vertices).
const HAMMOND_HEAD = { pivot: [1.45, -0.035], grow: 1.0, eyes: 1.62, halfWidth: 0.137 };
const HAMMOND_COMMON = /* glsl */ `
  vec3 hC() { return vec3(0.0, 1.655 + 0.03 * uSwell, -0.055 - 0.02 * uSwell); }
  vec3 hR() { return vec3(0.125, 0.125, 0.14) * (1.0 + uSwell * vec3(0.22, 0.42, 0.3)); }
  // how much of a point belongs to the dome: above the brow, lower at the back of the skull
  float hW(vec3 p) { return smoothstep(1.632, 1.712, p.y + max(0.0, -0.09 - p.z) * 0.45) * smoothstep(0.0, 0.12, uSwell); }
  // how much of a point grows with the head: all of it from the chin up; the neck below blends in,
  // but not the coat's collar out round it
  float hHead(vec3 p) {
    float band = smoothstep(1.44, 1.482, p.y);
    float collar = 1.0 - smoothstep(0.085, 0.12, length(p.xz - vec2(0.0, ${HAMMOND_HEAD.pivot[1]})));
    return band * mix(collar, 1.0, smoothstep(1.465, 1.49, p.y));
  }
`;
const HAMMOND_NORMAL_V = /* glsl */ `
  {
    vec3 hq = (position - hC()) / hR();
    float hk = hW(position) * step(length(hq), 1.0);
    objectNormal = normalize(mix(objectNormal, normalize(hq / hR()), hk));
  }
`;
const HAMMOND_VERTEX = /* glsl */ `
  {
    vec3 hq = (position - hC()) / hR();
    if (length(hq) < 1.0) transformed = mix(transformed, transformed - position + hC() + normalize(hq) * hR(), hW(position));
    vec3 hP = vec3(0.0, ${HAMMOND_HEAD.pivot[0]}, ${HAMMOND_HEAD.pivot[1]});
    transformed = hP + (transformed - hP) * mix(1.0, 1.0 + ${HAMMOND_HEAD.grow.toFixed(2)} * uSwell, hHead(position));
  }
`;
const HAMMOND_GLSL = /* glsl */ `
  // bald from the front of the crown back as the dome grows: the line slides back and down
  float hEdge = mix(1.8, 1.69, smoothstep(0.15, 0.85, uSwell));
  float hLine = vDPos.y + 0.35 * clamp(vDPos.z + 0.05, -0.15, 0.15) + (dNoise(vDPos * 90.0) - 0.5) * 0.01;
  float hBald = smoothstep(hEdge - 0.01, hEdge + 0.01, hLine) * step(0.01, uSwell) * step(1.6, vDPos.y);
  #ifdef USE_MAP
    vec3 hSkin = (texture2D(map, uForehead).rgb + texture2D(map, uForehead + vec2(0.004, 0.0)).rgb + texture2D(map, uForehead - vec2(0.0, 0.004)).rgb) / 3.0;
  #else
    vec3 hSkin = vec3(0.6, 0.42, 0.33);
  #endif
  diffuseColor.rgb = mix(diffuseColor.rgb, hSkin * (0.94 + 0.1 * dNoise(vDPos * 70.0)), hBald);
  // veins through the taut skin of the dome
  float hTaut = hW(vDPos) * uSwell;
  float hN = dNoise(vDPos * vec3(24.0, 16.0, 24.0)) * 0.7 + dNoise(vDPos * 57.0) * 0.3;
  float hVein = (1.0 - smoothstep(0.01, 0.03, abs(hN - 0.5))) * smoothstep(0.25, 0.75, hTaut) * hBald;
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.62, 0.5, 0.62), hVein * (0.45 + 0.4 * uThrob));
  diffuseColor.rgb *= 1.0 + vec3(0.14, -0.03, -0.05) * uThrob * hTaut;
`;
export function createHammond(gltf) {
  const rig = createCharacter(gltf, { roughMin: 0.55, jaw: JAW.hammond });
  // where his forehead's skin is in the texture: the vertex nearest the middle of the brow's top
  let best = Infinity, uv = new THREE.Vector2(0.5, 0.5);
  for (const m of rig.meshes) {
    const P = m.geometry.attributes.position, T = m.geometry.attributes.uv;
    if (!T) continue;
    for (let i = 0; i < P.count; i++) {
      const d = Math.hypot(P.getX(i), P.getY(i) - 1.695, P.getZ(i) - 0.06);
      if (d < best) { best = d; uv.set(T.getX(i), T.getY(i)); }
    }
  }
  const hu = (rig.hu = { uSwell: { value: 0 }, uThrob: { value: 0 }, uForehead: { value: uv } });
  // the head's size now, the jaw's hinge where the scaling puts it, and his eyes' height over the
  // head bone (which stays where the skeleton has it)
  const H = HAMMOND_HEAD, hinge0 = JAW.hammond.hinge, headY = rig.bonePosition('head', new THREE.Vector3()).y;
  rig.headScale = () => 1 + H.grow * hu.uSwell.value;
  rig.headWidth = () => H.halfWidth * rig.headScale();
  rig.setSwell = (v) => {
    hu.uSwell.value = v;
    const k = rig.headScale();
    rig.u.uHinge.value.set(H.pivot[0] + (hinge0[0] - H.pivot[0]) * k, H.pivot[1] + (hinge0[1] - H.pivot[1]) * k);
  };
  rig.face = (out) => { rig.bonePosition('head', out).y += H.pivot[0] + (H.eyes - H.pivot[0]) * rig.headScale() - headY; return out; };
  const decl = 'uniform float uSwell, uThrob; uniform vec2 uForehead;';
  for (const m of rig.meshes) {
    const mat = m.material, base = mat.onBeforeCompile;
    mat.onBeforeCompile = (sh, r) => {
      base(sh, r);
      Object.assign(sh.uniforms, hu);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>\n${decl}\n${HAMMOND_COMMON}`)
        .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${HAMMOND_NORMAL_V}`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n${HAMMOND_VERTEX}`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>\n${decl}\n${HAMMOND_COMMON}`)
        .replace('diffuseColor.rgb *= uTint;', `${HAMMOND_GLSL}\n        diffuseColor.rgb *= uTint;`)
        // the hair's normal detail and occlusion don't belong on the bald dome; taut skin has a sheen
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n        normal = normalize(mix(normal, nonPerturbedNormal, hBald));')
        .replace('#include <aomap_fragment>', '#ifdef USE_AOMAP\n        reflectedLight.indirectDiffuse /= mix(1.0, max((texture2D(aoMap, vAoMapUv).r - 1.0) * aoMapIntensity + 1.0, 0.05), hBald);\n        #endif\n        #include <aomap_fragment>')
        .replace('roughnessFactor = max(roughnessFactor, uRoughMin);', 'roughnessFactor = mix(max(roughnessFactor, uRoughMin), 0.5, hBald * smoothstep(0.3, 0.9, uSwell));');
    };
    mat.customProgramCacheKey = () => 'gl-hammond';
  }
  return rig;
}

// A person made of the ring's light (Part Three: Hal's father, at his grave): one of the scans drawn
// as a construct, translucent green with a bright rim, a trace of the scan's own light and shade so
// the face still reads, the formation sweep (uDissolve, sign -1: it builds up from the feet) at its
// edge. A depth-only pass first, as the constructs have, so only the nearest surface is coloured.
// (`light`: 'green', or 'orange', a figure of the orange light's: Larfleeze's Orange Lanterns, Part Nine; its colours in
// `rig.lf` uniforms, `uLfBody` and `uLfRim`, and `rig.lf.uLfK` its brightness)
export const LIGHTS = { green: { body: [0.05, 0.72, 0.2], rim: [0.16, 1.45, 0.42], edge: [0.6, 4.5, 1.6], lum: [0.3, 0.9] }, orange: { body: [0.78, 0.3, 0.03], rim: [1.6, 0.66, 0.1], edge: [4.5, 2.0, 0.3], lum: [0.62, 0.7] } };
export function createLightFigure(gltf, { jaw = null, light = 'green' } = {}) {
  const rig = createCharacter(gltf, { jaw });
  speaker(rig, null);
  const u = rig.u, L = LIGHTS[light] ?? LIGHTS.green;
  u.uEdgeColor.value.set(...L.edge);
  const lf = (rig.lf = { uLfBody: { value: new THREE.Color(...L.body) }, uLfRim: { value: new THREE.Color(...L.rim) }, uLfK: { value: 1 }, uLfLum: { value: new THREE.Vector2(...L.lum) } });
  for (const m of [...rig.meshes]) {
    const mat = m.material, base = mat.onBeforeCompile;
    Object.assign(mat, { transparent: true, depthWrite: false });
    mat.onBeforeCompile = (sh, r) => {
      base(sh, r);
      Object.assign(sh.uniforms, lf);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uLfBody, uLfRim;\nuniform float uLfK;\nuniform vec2 uLfLum;').replace('#include <dithering_fragment>', `#include <dithering_fragment>
        {
          float lf = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 2.0);
          float ll = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
          vec3 lc = (uLfBody * (uLfLum.x + uLfLum.y * ll) + uLfRim * lf * 1.2) * uLfK + uEdgeColor * dEdge;
          gl_FragColor = vec4(lc, clamp((0.38 + lf * 0.55) * min(1.0, uLfK) + dEdge, 0.0, 1.0));
        }`);
    };
    mat.customProgramCacheKey = () => 'gl-light-figure';
    m.renderOrder = 20;
    m.castShadow = false;
    m.userData.noLod = true; // (Rig.js's detail levels: its depth below is its whole shape)
    // the depth pass: the same skinned shape, dissolving the same way, writing depth only
    const dm = new THREE.MeshBasicMaterial({ colorWrite: false });
    patchMaterial(dm, { u });
    const depth = new THREE.SkinnedMesh(m.geometry, dm);
    depth.bind(m.skeleton, m.bindMatrix);
    depth.renderOrder = 19;
    depth.frustumCulled = false;
    // (where the mesh sits in its parent, too: Larfleeze's has a transform of its own, and a depth drawn off it holed him)
    depth.position.copy(m.position); depth.quaternion.copy(m.quaternion); depth.scale.copy(m.scale);
    m.parent.add(depth);
  }
  return rig;
}

// Abin Sur's scan has his ring sculpted into it: a lumpy green band across the knuckles of three
// fingers of the right hand. Those derived from it who aren't him (Sinestro, whose ring is ours and
// can be taken; Korugar's people) get the hand without it: each vertex of the fingers that isn't skin
// folded onto the nearest skin vertex of the hand, with its normal and texture coordinate, and flagged
// (`aRingless`) for the shader to paint as skin. Worked out once per scan and shared. Katma's scan has
// a green lump on her middle finger for hers (`KATMA_RING`): folded the same way, she wears ours, on
// the finger, like everyone else (the user, 2026-12-05).
const RINGLESS = new WeakMap();
// (each texel of the hand: 'skin', 'ring' or neither. His skin is the pink of his hands; anything else on
// the fingers is the band, its green and its dark metal both: the metal's a dark brown, 64/32/32, under the floor)
const ABIN_RING = (r, g, b) => (r > 88 && r > g * 1.2 && r > b * 0.95 ? 'skin' : 'ring');
// (hers is the green alone: the creases between her fingers are a dark red, and skin)
const KATMA_RING = (r, g, b) => (g > r && g > b * 1.05 ? 'ring' : 'skin');
function withoutScanRing(rig, kind = ABIN_RING, snap = true) {
  const hand = rig.bones.hand_R;
  for (const m of rig.meshes) {
    const src = m.geometry;
    if (!RINGLESS.has(src)) RINGLESS.set(src, ringlessGeometry(src, m.material.map, m.skeleton.bones.indexOf(hand), m.skeleton.boneInverses[m.skeleton.bones.indexOf(hand)], kind, snap));
    m.geometry = RINGLESS.get(src) ?? src;
    if (!snap) pressScanRing(rig, m);
    detailLevels(m.geometry); // (its detail levels now, while it loads: Rig.js)
  }
}
// A lump on one finger (Katma's), pressed down onto the finger it sits on rather than snapped to the nearest skin:
// snapped, its vertices went to the next finger's too, and its triangles made a tent of stretched texture between them.
// The finger's line and size there are what a ring is fitted to (`Rig.ringSeat`, which leaves the lump's triangles
// out): each point of the lump goes onto that oval a little inside the band, then they're smoothed with the skin round
// them held (over the knuckle the oval isn't the hand), by place, so a seam's twin vertices stay together; their
// normals from the new faces. The shader paints them the skin's colour round it (`aRingless`, `foldSkin`). Once a scan.
function pressScanRing(rig, m) {
  const geo = m.geometry, flag = geo.attributes.aRingless, I = geo.index;
  if (!flag || !I || geo.userData.pressed) return;
  geo.userData.pressed = true;
  const seat = rig.ringSeat('R', 'middle');
  if (!seat) return;
  const sk = m.skeleton, hi = sk.bones.indexOf(rig.bones.hand_R);
  const toBone = new THREE.Matrix4().multiplyMatrices(sk.boneInverses[hi], m.bindMatrix), back = toBone.clone().invert(), nBack = new THREE.Matrix3().getNormalMatrix(back);
  const pos = geo.attributes.position, nor = geo.attributes.normal;
  // (by place: each point of the lump, and the skin it touches)
  const key = (i) => `${Math.round(pos.getX(i) * 1e5)},${Math.round(pos.getY(i) * 1e5)},${Math.round(pos.getZ(i) * 1e5)}`;
  const groups = new Map(), of = new Int32Array(pos.count).fill(-1), pts = [], free = [];
  const groupOf = (i) => {
    if (of[i] >= 0) return of[i];
    const k = key(i);
    let g = groups.get(k);
    if (g === undefined) { g = pts.length; groups.set(k, g); pts.push(new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(toBone)); free.push(false); }
    if (flag.getX(i) > 0.5) free[g] = true;
    return (of[i] = g);
  };
  const near = new Map();
  for (let t = 0; t < I.count; t += 3) {
    const tri = [I.getX(t), I.getX(t + 1), I.getX(t + 2)];
    if (!tri.some((i) => flag.getX(i) > 0.5)) continue;
    const gs = tri.map(groupOf);
    for (const g of gs) { if (!near.has(g)) near.set(g, new Set()); for (const h of gs) if (h !== g) near.get(g).add(h); }
  }
  // (a seam's twin of a pressed point that no pressed triangle touches goes with it)
  for (let i = 0; i < pos.count; i++) if (of[i] < 0) { const g = groups.get(key(i)); if (g !== undefined) of[i] = g; }
  const across = new THREE.Vector3().crossVectors(seat.up, seat.dir), rad = new THREE.Vector3();
  // (onto the finger's oval: those on the finger itself, past its web, stay on it; over the knuckle they're let go)
  const onto = (v, only) => {
    const a = rad.subVectors(v, seat.pos).dot(seat.dir);
    if (only && a < -0.008) return;
    rad.addScaledVector(seat.dir, -a);
    const t = Math.atan2(rad.dot(seat.up) / seat.rw, rad.dot(across) / seat.ru);
    v.copy(seat.pos).addScaledVector(seat.dir, a).addScaledVector(across, Math.cos(t) * seat.ru * 0.94).addScaledVector(seat.up, Math.sin(t) * seat.rw * 0.94);
  };
  for (let g = 0; g < pts.length; g++) if (free[g]) onto(pts[g], false);
  const next = pts.map((p) => p.clone());
  for (let it = 0; it < 60; it++) {
    for (const [g, ns] of near) {
      if (!free[g]) continue;
      const q = next[g].set(0, 0, 0);
      for (const h of ns) q.add(pts[h]);
      q.multiplyScalar(1 / ns.size).lerp(pts[g], 0.4);
    }
    for (const [g] of near) if (free[g]) onto(pts[g].copy(next[g]), true);
  }
  for (let i = 0; i < pos.count; i++) {
    if (of[i] < 0 || !free[of[i]]) continue;
    const v = rad.copy(pts[of[i]]).applyMatrix4(back);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  // (the normals from the faces now round each pressed point)
  if (nor) {
    const sum = new Map(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), fn = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3();
    for (let t = 0; t < I.count; t += 3) {
      const tri = [I.getX(t), I.getX(t + 1), I.getX(t + 2)];
      if (!tri.some((i) => of[i] >= 0 && free[of[i]])) continue;
      A.fromBufferAttribute(pos, tri[0]); B.fromBufferAttribute(pos, tri[1]); C.fromBufferAttribute(pos, tri[2]);
      fn.crossVectors(e1.subVectors(B, A), e2.subVectors(C, A));
      for (const i of tri) { const g = of[i]; if (g < 0 || !free[g]) continue; if (!sum.has(g)) sum.set(g, new THREE.Vector3()); sum.get(g).add(fn); }
    }
    for (let i = 0; i < pos.count; i++) {
      const g = of[i];
      if (g < 0 || !free[g] || !sum.has(g)) continue;
      const n = rad.copy(sum.get(g)).normalize();
      nor.setXYZ(i, n.x, n.y, n.z);
    }
    nor.needsUpdate = true;
  }
  pos.needsUpdate = true;
  geo.computeBoundingSphere();
  // (from now on its ring is fitted to the finger as pressed, and over where the lump was: Rig.ringSeat)
  geo.userData.seatGeo = null;
  geo.userData.ringAt = geo.userData.foldAt;
}
function ringlessGeometry(src, map, hi, inverse, kind, snap = true) {
  const img = map?.image;
  if (hi < 0 || !img?.width) return src;
  const c = document.createElement('canvas');
  c.width = img.width; c.height = img.height;
  const g = c.getContext('2d');
  g.drawImage(img, 0, 0);
  const px = g.getImageData(0, 0, c.width, c.height).data;
  const geo = src.clone();
  geo.userData = {}; // (its own: a clone shares its source's, and the ring seats cached in it are this shape's)
  const pos = geo.attributes.position, nor = geo.attributes.normal, uv = geo.attributes.uv, si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight;
  const wrist = new THREE.Vector3().setFromMatrixPosition(inverse.clone().invert());
  const v = new THREE.Vector3(), ring = [], skin = [];
  for (let i = 0; i < pos.count; i++) {
    let w = 0;
    for (let k = 0; k < 4; k++) if (si.getComponent(i, k) === hi) w += sw.getComponent(i, k);
    if (w < 0.35) continue;
    v.fromBufferAttribute(pos, i);
    const d = v.distanceTo(wrist);
    if (d < 0.03) continue;
    const x = Math.min(c.width - 1, Math.max(0, Math.floor(uv.getX(i) * c.width)));
    const y = Math.min(c.height - 1, Math.max(0, Math.floor((map.flipY ? 1 - uv.getY(i) : uv.getY(i)) * c.height)));
    const o = (y * c.width + x) * 4, k = kind(px[o], px[o + 1], px[o + 2]);
    if (k === 'ring' && d > 0.055) ring.push(i); else if (k === 'skin') skin.push(i);
  }
  if (!ring.length || !skin.length) return src;
  const sp = skin.map((i) => new THREE.Vector3().fromBufferAttribute(pos, i));
  // (the skin's colour near the ring, for a shader that paints the folded points over: sRGB, 0 to 1)
  {
    const mid = ring.reduce((a, i) => a.add(v.fromBufferAttribute(pos, i)), new THREE.Vector3()).multiplyScalar(1 / ring.length);
    // (the skin's lit middle: its creases and shadows left out, from the 40th to the 90th in brightness)
    const cols = [];
    for (const i of skin) {
      if (v.fromBufferAttribute(pos, i).distanceTo(mid) > 0.035) continue;
      const x = Math.min(c.width - 1, Math.max(0, Math.floor(uv.getX(i) * c.width)));
      const y = Math.min(c.height - 1, Math.max(0, Math.floor((map.flipY ? 1 - uv.getY(i) : uv.getY(i)) * c.height)));
      const o = (y * c.width + x) * 4;
      cols.push([px[o], px[o + 1], px[o + 2]]);
    }
    cols.sort((a, b) => a[0] + a[1] + a[2] - (b[0] + b[1] + b[2]));
    const lit = cols.slice(Math.floor(cols.length * 0.4), Math.ceil(cols.length * 0.9));
    if (lit.length) geo.userData.foldSkin = [0, 1, 2].map((k) => lit.reduce((t, x) => t + x[k], 0) / lit.length / 255);
    // (and where it was, and how far it reached)
    geo.userData.foldAt = mid.toArray();
    geo.userData.foldR = Math.max(...ring.map((i) => v.fromBufferAttribute(pos, i).distanceTo(mid)));
  }
  for (const i of snap ? ring : []) {
    v.fromBufferAttribute(pos, i);
    let best = 0, bd = Infinity;
    for (let j = 0; j < sp.length; j++) { const dd = sp[j].distanceToSquared(v); if (dd < bd) { bd = dd; best = j; } }
    const t = skin[best];
    pos.setXYZ(i, pos.getX(t), pos.getY(t), pos.getZ(t));
    if (nor) nor.setXYZ(i, nor.getX(t), nor.getY(t), nor.getZ(t));
    uv.setXY(i, uv.getX(t), uv.getY(t));
  }
  // and a flag for the shader: these are painted his skin's pink whatever their texture says (a
  // triangle folded across from one finger to the next takes its corners' coordinates from two of the
  // texture's islands, and would paint whatever lies between them). Dropping those triangles instead
  // opened holes: under the band, the scan has no finger
  const flag = new Float32Array(pos.count);
  for (const i of ring) flag[i] = 1;
  geo.setAttribute('aRingless', new THREE.BufferAttribute(flag, 1));
  if (!snap) geo.userData.seatGeo = src; // (its finger measured with the lump on, whole: Rig.ringSeat)
  geo.computeBoundingSphere();
  return geo;
}

export function createSinestro(abinGltf) {
  const rig = createCharacter(abinGltf, { glow: 0.45, jaw: JAW.abin, roughMin: 0.58 }); // (roughness floor: the scan's suit is metal, mirror-smooth, and the environment map's bright patch in it bloomed into a green ball in close shots)
  speaker(rig, 'sinestro');
  withoutScanRing(rig);
  const su = (rig.su = {
    uSkin: { value: new THREE.Color(0.86, 0.13, 0.065) }, uSkinLum: { value: 0.3 }, uSkinGamma: { value: 0.75 },
    uEyeX: { value: 0.031 }, uEyeY: { value: 1.806 }, uEyeW: { value: 0.0125 }, uEyeH: { value: 0.0035 }, uEyeTilt: { value: 0.12 },
    uIrisX: { value: -0.001 }, uIrisR: { value: 0.0055 }, uSocket: { value: 0.55 }, uEyeDebug: { value: 0 },
    uIrisCol: { value: new THREE.Color(0.95, 0.62, 0.06) }, uEyeGlow: { value: 0.55 },
    uSuit: { value: new THREE.Color(0.72, 0.84, 0.8) }, uHeadZ: { value: 0.033 },
    uPeakY: { value: 1.897 }, uPeakSlope: { value: 0.95 }, uTemple: { value: 0.0 }, uSideY: { value: 1.862 }, uNapeY: { value: 1.775 },
    uNarrow: { value: 0.08 }, uNoseThin: { value: 0.28 }, uHairT: { value: 0.009 }, uHairBack: { value: 0.007 }, uHairRamp: { value: 0.02 }, uGroove: { value: 0.3 },
    uBrowY: { value: 1.822 }, uBrowRise: { value: 0.36 }, uBrowW: { value: 0.0068 }, uMouY: { value: 1.743 }, uMouW: { value: 0.0058 }, uMouDrop: { value: 0.0085 },
    uYellow: { value: 0 }, // the Yellow Lantern's uniform (yellowLantern), or a Red's (redLantern): its colours
    uYCol: { value: new THREE.Color(1.0, 0.68, 0.05) }, uYGlow: { value: new THREE.Color(1.25, 0.82, 0.1) }, uYEmit: { value: new THREE.Color(1.0, 0.7, 0.08) }, uYEdge: { value: new THREE.Color(3.0, 2.0, 0.3) },
    uYRough: { value: 0 }, uYMetal: { value: 0 }, // (the swept uniform's sheen: a Red's is duller than the gold)
    uBlood: { value: 0 }, // a Red Lantern's blood at the mouth
    uBloodCol: { value: new THREE.Color(0.07, 0.003, 0.002) }, uBloodGlow: { value: new THREE.Color(0.1, 0.004, 0.002) }, // (a Black Lantern's is black)
    uYRestCol: { value: new THREE.Color(0.3, 0.31, 0.34) }, uYRestK: { value: 0 }, // (what isn't green, under the sweep: deeper black, or a Black Lantern's grey)
    uDead: { value: 0 }, uDeadSkin: { value: new THREE.Color(0.34, 0.35, 0.4) }, uDeadEye: { value: new THREE.Color(1.3, 1.35, 1.6) }, // a Black Lantern's corpse (`blackLantern`)
  });
  const decl = Object.keys(su).map((k) => `uniform ${su[k].value.isColor ? 'vec3' : 'float'} ${k};`).join('\n');
  for (const m of rig.meshes) {
    const mat = m.material, base = mat.onBeforeCompile;
    mat.onBeforeCompile = (sh, r) => {
      base(sh, r);
      Object.assign(sh.uniforms, su);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>\n${decl}\n${SINESTRO_COMMON}\nattribute float aRingless; varying float vRingless;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n${SINESTRO_VERTEX}\n        vRingless = aRingless;`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>\n${decl}\n${SINESTRO_COMMON}\nvarying float vRingless;`)
        .replace('diffuseColor.rgb *= uTint;', `diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.52, 0.22, 0.36), vRingless); // (the scan's ring, folded away: the hands' pink)\n${SINESTRO_GLSL}\n        diffuseColor.rgb *= uTint;`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${SINESTRO_NORMAL}`)
        // (the suit's own light goes gold with it)
        .replace('vec3 gc = texture2D(map, vMapUv).rgb;', 'totalEmissiveRadiance = mix(totalEmissiveRadiance, uYEmit * dot(totalEmissiveRadiance, vec3(0.4, 0.5, 0.1)), sYK);\n          vec3 gc = texture2D(map, vMapUv).rgb;')
        .replace('totalEmissiveRadiance += uGlowCol * gm * uGlow;', 'totalEmissiveRadiance += mix(uGlowCol, uYGlow, sYK) * gm * uGlow;')
        .replace('totalEmissiveRadiance += uEdgeColor * dEdge;', 'totalEmissiveRadiance += uEdgeColor * dEdge;\n        totalEmissiveRadiance += uIrisCol * sGlow * uEyeGlow * (1.0 - sDK) + uDeadEye * sIn * sDK + uYEdge * sYEdge + uBloodGlow * sBl;')
        // the scan's occlusion and metalness belong to a bald scalp: none of it under the hair
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n        metalnessFactor *= (1.0 - sHair) * (1.0 - vRingless) * (1.0 - uYMetal * sYK) * (1.0 - sBl);')
        .replace('#include <aomap_fragment>', '#ifdef USE_AOMAP\n        reflectedLight.indirectDiffuse /= mix(1.0, max((texture2D(aoMap, vAoMapUv).r - 1.0) * aoMapIntensity + 1.0, 0.05), sHair);\n        #endif\n        #include <aomap_fragment>')
        // skin matte like casual Hal's, slicked hair with a soft sheen, the uniform as scanned
        .replace('roughnessFactor = max(roughnessFactor, uRoughMin);', 'roughnessFactor = mix(mix(mix(max(roughnessFactor, uRoughMin), max(roughnessFactor, 0.62), sSkin), 0.6, sHair), 0.45, sWet);\n        roughnessFactor = mix(roughnessFactor, max(roughnessFactor, uYRough), sYK);');
    };
    mat.customProgramCacheKey = () => 'gl-sinestro';
  }
  rig.root.scale.set(0.96, 1, 0.96); // a shade leaner than Abin Sur
  // (the scan's chest emblem is the Green Lantern's: in yellow the Sinestro Corps' symbol goes over it, `yellowLantern`;
  // a Red's puts the Red Lanterns' there, `createRedLantern`)
  paintEmblem(rig, { centre: [0, 1.43], depth: 0.06, radius: 0.098, map: symbolTexture('fear', 'mask'), light: [0.9, 0.84, 0.62], dark: [0.022, 0.02, 0.014], glow: [0.32, 0.26, 0.05], k: 0 });
  return rig;
}

// Sinestro as the Yellow Lantern (Part Six): his uniform in the Weaponers' colours, swept up him from
// his feet as k goes from 0 to 1 (`uYellow`), his suit's glow gold.
export function yellowLantern(rig, k = 1) {
  rig.su.uYellow.value = k;
  // (the Sinestro Corps' symbol over the scan's emblem, painted in under the sweep's line as it climbs past the chest)
  if (rig.emb) { rig.emb.uEmbK.value = k > 0 ? 1 : 0; rig.emb.uEmbLine.value = k * 2.15 - 0.06; }
}

// A Red Lantern (Part Nine): the same sweep up the uniform in the Red Lantern Corps' colours, its green gone to the
// red of blood and the rest to black; the blood at the mouth comes with it.
export function redLantern(rig, k = 1) {
  const su = rig.su;
  su.uYCol.value.setRGB(0.3, 0.012, 0.008);
  su.uYGlow.value.setRGB(1.5, 0.1, 0.04);
  su.uYRough.value = 0.6;
  su.uYMetal.value = 0.6;
  su.uYEmit.value.setRGB(1.0, 0.07, 0.03);
  su.uYEdge.value.setRGB(3.2, 0.35, 0.12);
  su.uYellow.value = k;
  su.uBlood.value = k;
  if (rig.emb) rig.emb.uEmbLine.value = k * 2.15 - 0.06; // (their symbol, `createRedLantern`, under the line too)
}

// The White Lantern (Part Ten's end): the same sweep up the uniform, its colour (the yellow, the green) gone to white and
// the rest to a pale silver, the White Lanterns' symbol over the chest's emblem, white on white with a soft blue in its
// lines. The palette's one set of uniforms: a figure goes from yellow to white whole (in a flash), its line `k` the sweep.
export function whiteLantern(rig, k = 1) {
  const su = rig.su;
  su.uYCol.value.setRGB(0.92, 0.94, 1.0);
  su.uYGlow.value.setRGB(1.25, 1.3, 1.45);
  su.uYEmit.value.setRGB(0.3, 0.33, 0.42);
  su.uYEdge.value.setRGB(1.8, 1.9, 2.4);
  su.uYRough.value = 0.42;
  su.uYMetal.value = 0.3;
  su.uYRestCol.value.setRGB(0.72, 0.74, 0.8);
  su.uYRestK.value = 1;
  su.uDead.value = 0;
  su.uBlood.value = 0;
  su.uYellow.value = k;
  const e = rig.emb;
  if (e) {
    e.uEmbMap.value = symbolTexture('white', 'mask');
    e.uEmbLight.value.setRGB(0.97, 0.98, 1.0); e.uEmbDark.value.setRGB(0.36, 0.42, 0.58); e.uEmbGlow.value.setRGB(0.6, 0.66, 0.85);
    e.uEmbK.value = k > 0 ? 1 : 0;
    e.uEmbLine.value = k * 2.15 - 0.06;
  }
}

// A Black Lantern (Part Ten), one of the dead raised by a black ring: the same sweep up the uniform, its green gone to
// black and the rest to a grey by its own shading (as the comics' black-and-grey uniforms are), the Black Lanterns' symbol
// over the chest's emblem, and under the line a corpse: grey skin, the eyes white light, black at the mouth. k 0 (as he
// was) .. 1 (risen): Torvin's rising in the crypt is this sweep.
export function blackLantern(rig, k = 1) {
  const su = rig.su;
  su.uYCol.value.setRGB(0.014, 0.014, 0.018);
  su.uYGlow.value.setRGB(0.1, 0.09, 0.16);
  su.uYEmit.value.setRGB(0.08, 0.07, 0.13);
  su.uYEdge.value.setRGB(0.9, 0.85, 1.4);
  su.uYRough.value = 0.55;
  su.uYMetal.value = 0.5;
  su.uYRestCol.value.setRGB(0.075, 0.078, 0.088);
  su.uYRestK.value = 1;
  su.uBloodCol.value.setRGB(0.006, 0.005, 0.008);
  su.uBloodGlow.value.setRGB(0, 0, 0);
  su.uDead.value = 1;
  su.uYellow.value = k;
  su.uBlood.value = Math.max(0, (k - 0.85) / 0.15);
  const e = rig.emb;
  if (e) {
    e.uEmbMap.value = symbolTexture('black', 'mask');
    e.uEmbLight.value.setRGB(0.78, 0.8, 0.86); e.uEmbDark.value.setRGB(0.008, 0.008, 0.011); e.uEmbGlow.value.setRGB(0.05, 0.05, 0.08);
    e.uEmbK.value = k > 0 ? 1 : 0;
    e.uEmbLine.value = k * 2.15 - 0.06;
  }
}

// The Black Lanterns' rank and file: a Corpsman (`createCorpsman`, Abin Sur's scan) risen, all of it under the line.
export function createBlackLantern(abinGltf, { seed = 1 } = {}) {
  const rig = createCorpsman(abinGltf, { seed });
  rig.u.uGlow.value = 0.25;
  blackLantern(rig, 1);
  return rig;
}

// Korugar's people (Part Five), derived the way Sinestro is (his shader layer on Abin Sur's scan)
// with a seed for each: their skin from rose to crimson, the hairline (or none), the face's width,
// eyes that don't glow, no moustache on most. What they wear is the scan's uniform recoloured by
// its luminance: the regime's grey for citizens, black and gold for Sinestro's guards (the Lantern
// emblem on its chest goes dark, a plain badge).
const KOR_GARB = /* glsl */ `
  vec3 kc = diffuseColor.rgb;
  float kLum = dot(kc, vec3(0.299, 0.587, 0.114));
  float kCloth = (1.0 - sSkin) * (1.0 - sHair) * (1.0 - sIn) * (1.0 - sYK); // (a yellow ring's colours, swept up over it: Part Eight's recruits)
  float kPanel = smoothstep(0.1, 0.3, (kc.g - max(kc.r, kc.b)) / max(kc.g, 0.01));
  vec3 kG = mix(uGarb, uGarbPanel, kPanel) * clamp(0.55 + kLum * 2.2, 0.45, 1.3);
  diffuseColor.rgb = mix(kc, kG, kCloth);
`;
export function createKorugarian(abinGltf, { seed = 1, guard = false } = {}) {
  const rig = createSinestro(abinGltf);
  speaker(rig, null);
  let s = seed * 9301 + 49297;
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  const su = rig.su;
  rig.u.uGlow.value = 0;
  su.uSkin.value.setHSL(0.003 + rnd() * 0.03, 0.5 + rnd() * 0.22, 0.3 + rnd() * 0.12);
  su.uSkinLum.value = 0.28 + rnd() * 0.06;
  su.uIrisCol.value.setRGB(0.22 + rnd() * 0.1, 0.12, 0.08);
  su.uEyeGlow.value = 0;
  su.uMouW.value = rnd() < 0.25 ? 0.005 : 0;
  su.uNarrow.value = 0.02 + rnd() * 0.08;
  su.uNoseThin.value = 0.1 + rnd() * 0.2;
  const bald = rnd() < 0.3;
  su.uPeakY.value = bald ? 3 : 1.885 + rnd() * 0.03;
  su.uTemple.value = rnd() * 0.012;
  su.uBrowY.value = 1.822 + (rnd() - 0.5) * 0.004;
  su.uBrowRise.value = 0.15 + rnd() * 0.25;
  const ku = (rig.ku = {
    uGarb: { value: guard ? new THREE.Color(0.03, 0.03, 0.032) : new THREE.Color().setHSL(0.6 + rnd() * 0.08, 0.05 + rnd() * 0.06, 0.3 + rnd() * 0.14) },
    uGarbPanel: { value: guard ? new THREE.Color(0.2, 0.15, 0.07) : new THREE.Color().setHSL(0.6 + rnd() * 0.08, 0.05, 0.16 + rnd() * 0.08) },
  });
  for (const m of rig.meshes) {
    const mat = m.material, base = mat.onBeforeCompile;
    mat.onBeforeCompile = (sh, r) => {
      base(sh, r);
      Object.assign(sh.uniforms, ku);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec3 uGarb, uGarbPanel;')
        .replace('diffuseColor.rgb *= uTint;', `${KOR_GARB}\n        diffuseColor.rgb *= uTint;`)
        // cloth, not the uniform's glossy weave
        .replace('#include <lights_physical_fragment>', 'roughnessFactor = mix(roughnessFactor, 0.78, kCloth); metalnessFactor *= 1.0 - kCloth;\n        #include <lights_physical_fragment>');
    };
    mat.customProgramCacheKey = () => 'gl-korugarian';
  }
  const k = 0.9 + rnd() * 0.08;
  rig.root.scale.set(0.96 * k, k, 0.96 * k);
  return rig;
}

// The Corps' rank and file (Part Eight, the Hall), derived the way Sinestro is (his shader layer on Abin Sur's scan) with a
// seed for each: in the scan's own uniform, its light on; another world's skin (blue, jade, slate, amber, violet, mauve,
// teal, rust, olive), mostly bald; some with eyes that glow; the face a shade narrower or not; a frame from slight to
// heavy. Seen across the hall, not up close: they all have Abin Sur's face.
const CORPS_SKINS = [[0.2, 0.34, 0.72], [0.16, 0.5, 0.32], [0.4, 0.43, 0.5], [0.8, 0.48, 0.16], [0.44, 0.22, 0.62], [0.5, 0.34, 0.5], [0.08, 0.44, 0.5], [0.7, 0.3, 0.2], [0.5, 0.58, 0.18]];
export function createCorpsman(abinGltf, { seed = 1 } = {}) {
  const rig = createSinestro(abinGltf);
  speaker(rig, null);
  let s = seed * 7717 + 3011;
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  const su = rig.su, c = CORPS_SKINS[seed % CORPS_SKINS.length];
  rig.u.uGlow.value = 0.4;
  su.uSuit.value.setRGB(0.92, 0.96, 0.94);
  su.uSkin.value.setRGB(c[0], c[1], c[2]).multiplyScalar(0.85 + rnd() * 0.3);
  su.uSkinLum.value = 0.3;
  su.uSkinGamma.value = 0.8;
  const lit = rnd() < 0.35;
  if (lit) su.uIrisCol.value.setRGB(0.8, 1.0, 0.9); else su.uIrisCol.value.setRGB(0.12 + rnd() * 0.2, 0.09, 0.07);
  su.uEyeGlow.value = lit ? 0.35 : 0;
  su.uMouW.value = 0;
  su.uNarrow.value = rnd() * 0.1;
  su.uNoseThin.value = rnd() * 0.25;
  su.uBrowW.value = 0;
  su.uBrowRise.value = 0.1 + rnd() * 0.2;
  su.uTemple.value = 0;
  if (rnd() < 0.75) { su.uPeakY.value = su.uSideY.value = su.uNapeY.value = 3; su.uHairT.value = su.uHairBack.value = 0; } // (bald all round, as Amon Sur)
  else su.uPeakY.value = 1.885 + rnd() * 0.03;
  const k = 0.9 + rnd() * 0.18, w = 0.92 + rnd() * 0.2;
  rig.root.scale.set(0.96 * k * w, k, 0.96 * k * w);
  return rig;
}

// Lanterns from Katma Tui's scan (her uniform: she is one): another skin and hair over hers, `createKatma`'s citizen
// recolour with the uniform left as it is.
// Arkillo (Part Eight), the Sinestro Corps' drill sergeant (the comics'), from the user's scan (2026-11-25): 2.6 m of
// grey hide in the Corps' gold and black. The ring on his left hand and the emblem on his chest lit in their yellow
// light (by where they are on the body: the gold armour round them is the same colour).
export function createArkillo(gltf) {
  const rig = createCharacter(gltf, { roughMin: 0.45, jaw: JAW.arkillo });
  // (in the bind pose: the emblem's disc at the chest's middle; the ring, on the fingers of the left hand)
  const au = (rig.au = { uEmb: { value: new THREE.Vector4(0, 1.94, 0.24, 0.1) }, uRing: { value: new THREE.Vector4(0.93, 1.1, 0.19, 0.075) }, uLit: { value: 1 } });
  for (const m of rig.meshes) {
    const mat = m.material, base = mat.onBeforeCompile;
    mat.onBeforeCompile = (sh, r) => {
      base(sh, r);
      Object.assign(sh.uniforms, au);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec4 uEmb, uRing;\nuniform float uLit;')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        #ifdef USE_MAP
          vec3 ac = texture2D(map, vMapUv).rgb;
          float aYel = smoothstep(0.12, 0.3, min(ac.r, ac.g) - ac.b) * smoothstep(0.35, 0.6, ac.r);
          // the emblem: a disc on the front of the chest (x, y its centre, z the depth it starts at, w its radius)
          float aEmb = (1.0 - smoothstep(uEmb.w * 0.85, uEmb.w, length(vec2(vDPos.x - uEmb.x, vDPos.y - uEmb.y)))) * step(uEmb.z, vDPos.z);
          float aRing = 1.0 - smoothstep(uRing.w * 0.8, uRing.w, length(vDPos - uRing.xyz));
          totalEmissiveRadiance += vec3(1.5, 1.05, 0.2) * (smoothstep(0.3, 0.6, max(ac.r, ac.g)) * aEmb * 0.9 + aYel * aRing * 1.6) * uLit;
        #endif`);
    };
    mat.customProgramCacheKey = () => 'gl-arkillo';
  }
  return rig;
}

// The Sinestro Corps' rank and file (Part Eight), as the Corps' are (`createCorpsman`), in the scan's uniform turned to
// the Weaponers' colours (`yellowLantern`), the eyes lit with it.
export function createSinestroCorpsman(abinGltf, { seed = 1 } = {}) {
  const rig = createCorpsman(abinGltf, { seed });
  yellowLantern(rig, 1);
  rig.su.uIrisCol.value.setRGB(1, 0.72, 0.12);
  rig.su.uEyeGlow.value = 0.6;
  rig.u.uGlow.value = 0.5;
  return rig;
}

// The Red Lantern Corps' rank and file (Part Nine), as the Corps' are (`createCorpsman`), in the Reds' colours
// (`redLantern`), their eyes lit red and the blood at their mouths. Seen in a fight, not up close: Abin Sur's face
// again, as the Sinestro Corps have it.
export function createRedLantern(abinGltf, { seed = 1 } = {}) {
  const rig = createCorpsman(abinGltf, { seed });
  redLantern(rig, 1);
  rig.su.uIrisCol.value.setRGB(1.25, 0.05, 0.02);
  rig.su.uEyeGlow.value = 1.1;
  rig.u.uGlow.value = 0.55;
  // (the Red Lanterns' symbol over the scan's Green Lantern emblem: its paint layer, made with the figure, given theirs)
  const e = rig.emb;
  e.uEmbMap.value = symbolTexture('red', 'mask');
  e.uEmbLight.value.setRGB(0.9, 0.78, 0.74); e.uEmbDark.value.setRGB(0.035, 0.006, 0.005); e.uEmbGlow.value.setRGB(1.5, 0.1, 0.04);
  e.uEmbK.value = 1;
  return rig;
}

export function createCorpswoman(katmaGltf, { skin = [0.4, 0.75, 1.5], hair = [0.8, 0.8, 0.85], scale = 1 } = {}) {
  const rig = createKatma(katmaGltf, { uniform: true });
  speaker(rig, null);
  const kt = rig.kt;
  kt.uCitizen.value = 1;
  kt.uSuitK.value.setScalar(1 / 1.4); // (the citizen's recolour multiplies the suit by 1.4: none)
  kt.uSkinK.value.setRGB(...skin);
  kt.uHairK.value.setRGB(...hair);
  rig.root.scale.setScalar(scale);
  return rig;
}

// Amon Sur (Part Eight), Abin Sur's son (Johns's "Wanted: Hal Jordan"), derived from his father's scan the way
// Sinestro is: Abin Sur's face (the likeness is the first thing Hal sees), a shade narrower, bald, no moustache; Ungaran
// rose skin; eyes that don't glow. No Lantern's uniform: the scan's recoloured as Korugar's guards' is, a hunter's black
// with gunmetal panels, the emblem gone dark. When the yellow ring finds him its colours sweep up him (`yellowLantern`)
// and the black gives way to them as the line climbs; his eyes take its light (`amonYellowEyes`).
const AMON_GARB = /* glsl */ `
  vec3 kc = diffuseColor.rgb;
  float kLum = dot(kc, vec3(0.299, 0.587, 0.114));
  float kCloth = (1.0 - sSkin) * (1.0 - sHair) * (1.0 - sIn) * (1.0 - sYK);
  float kPanel = smoothstep(0.1, 0.3, (kc.g - max(kc.r, kc.b)) / max(kc.g, 0.01));
  // the Corps' emblem on the chest painted out into the black round it (its relief is the scan's: only its colour goes)
  float kEmb = (1.0 - smoothstep(uEmb.z, uEmb.z + 0.02, length(vec2(sp.x, sp.y - uEmb.y)))) * smoothstep(0.0, 0.04, sp.z - uEmb.x);
  kPanel *= 1.0 - kEmb;
  kLum = mix(kLum, 0.1, kEmb);
  vec3 kG = mix(uGarb, uGarbPanel, kPanel) * clamp(0.55 + kLum * 2.2, 0.45, 1.3);
  diffuseColor.rgb = mix(kc, kG, kCloth);
`;
export function createAmonSur(abinGltf) {
  const rig = createSinestro(abinGltf);
  speaker(rig, 'amon');
  const su = rig.su;
  rig.u.uGlow.value = 0;
  su.uSkin.value.setRGB(0.6, 0.2, 0.36);
  su.uSkinLum.value = 0.3;
  su.uSkinGamma.value = 0.85;
  su.uIrisCol.value.setRGB(0.2, 0.1, 0.12);
  su.uEyeGlow.value = 0;
  su.uMouW.value = 0;
  su.uNarrow.value = 0.03;
  su.uNoseThin.value = 0.08;
  // bald all round, as his father (Sinestro's hairline at the back and sides left a black cap on the crown), and
  // none of Sinestro's painted brows
  su.uPeakY.value = 3; su.uSideY.value = 3; su.uNapeY.value = 3;
  su.uHairT.value = 0; su.uHairBack.value = 0;
  su.uTemple.value = 0;
  su.uBrowW.value = 0;
  su.uBrowRise.value = 0.12;
  // (uEmb: the emblem's disc in the bind pose, x the chest's depth it starts at, y its centre's height, z its radius)
  const ku = (rig.ku = { uGarb: { value: new THREE.Color(0.025, 0.026, 0.03) }, uGarbPanel: { value: new THREE.Color(0.1, 0.105, 0.115) }, uEmb: { value: new THREE.Vector3(0.06, 1.43, 0.085) }, uChestN: { value: new THREE.Vector3(0, 0, 1) } });
  for (const m of rig.meshes) {
    const mat = m.material, base = mat.onBeforeCompile;
    mat.onBeforeCompile = (sh, r) => {
      base(sh, r);
      Object.assign(sh.uniforms, ku);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec3 uGarb, uGarbPanel, uEmb, uChestN;')
        .replace('diffuseColor.rgb *= uTint;', `${AMON_GARB}\n        diffuseColor.rgb *= uTint;`)
        // and its relief lit as the flat of the chest (uChestN: the chest's facing in view space, `amonFrame`)
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n        normal = normalize(mix(normal, uChestN, kEmb * 0.85));')
        .replace('#include <lights_physical_fragment>', 'roughnessFactor = mix(roughnessFactor, 0.7, kCloth); metalnessFactor *= 1.0 - kCloth * 0.8;\n        #include <lights_physical_fragment>');
    };
    mat.customProgramCacheKey = () => 'gl-amon';
  }
  rig.root.scale.set(0.95, 0.98, 0.95); // (a shade smaller than his father)
  return rig;
}
// Abin Sur risen (Part Ten's arin): his scan through Sinestro's layer, as his son's is (his own figure, `createAbinSur`, has
// no layer for the black to go on), his own face back (bald, none of Sinestro's narrowing, brows or hairline), the Lantern's
// uniform, and the black of the dead over it all: the uniform black and charcoal, the skin a corpse's, the eyes white
export function createBlackAbin(abinGltf) {
  const rig = createSinestro(abinGltf);
  speaker(rig, 'dabin');
  const su = rig.su;
  rig.u.uGlow.value = 0.25;
  su.uSuit.value.setRGB(0.92, 0.96, 0.94);
  su.uSkin.value.setRGB(0.62, 0.22, 0.4);
  su.uSkinLum.value = 0.3;
  su.uSkinGamma.value = 0.85;
  su.uIrisCol.value.setRGB(0.2, 0.1, 0.12);
  su.uEyeGlow.value = 0;
  su.uMouW.value = 0; su.uNarrow.value = 0; su.uNoseThin.value = 0;
  su.uPeakY.value = 3; su.uSideY.value = 3; su.uNapeY.value = 3;
  su.uHairT.value = 0; su.uHairBack.value = 0;
  su.uTemple.value = 0; su.uBrowW.value = 0; su.uBrowRise.value = 0.1;
  rig.root.scale.set(1, 1, 1);
  blackLantern(rig, 1);
  return rig;
}
// each frame: the chest's facing in the camera's view, for the emblem's flattened light
export function amonFrame(rig, camera) {
  const n = rig.ku.uChestN.value, y = rig.root.rotation.y;
  n.set(Math.sin(y), 0.1, Math.cos(y)).normalize().transformDirection(camera.matrixWorldInverse);
}
// his eyes taking the yellow ring's light (k 0..1)
export function amonYellowEyes(rig, k) {
  rig.su.uIrisCol.value.setRGB(0.2 + 0.8 * k, 0.1 + 0.55 * k, 0.12 - 0.07 * k);
  rig.su.uEyeGlow.value = 0.6 * k;
}

// Katma Tui (Part Five), from the user's scan (2026-11-12): 1.76 m, pink Korugarian skin, short
// black hair. The scan wears a Lantern's uniform; until the Guardians give her Sinestro's ring
// (Part Six) she leads Korugar's resistance, so the uniform's green is recoloured (`uniform: false`)
// to a rebel's: oxblood leather on the panels, the emblem gone dark. `citizen` (with a seed) makes
// one of Korugar's women from her: the regime's grey, another skin and hair.
export function createKatma(gltf, { uniform = false, citizen = false, seed = 1 } = {}) {
  const rig = createCharacter(gltf, { glow: uniform ? 0.6 : 0, roughMin: 0.5, jaw: JAW.katma });
  if (citizen) speaker(rig, null);
  withoutScanRing(rig, KATMA_RING, false); // (the lump on her middle finger that was her ring, pressed into it: ours goes there, attachRing)
  let s = seed * 7919 + 104729;
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  const kt = (rig.kt = {
    uResist: { value: uniform ? 0 : 1 },
    uPanel: { value: citizen ? new THREE.Color().setHSL(0.6 + rnd() * 0.1, 0.06, 0.16 + rnd() * 0.1) : new THREE.Color(0.2, 0.055, 0.04) },
    uSuitK: { value: citizen ? new THREE.Color().setHSL(0.6, 0.05, 0.3 + rnd() * 0.1) : new THREE.Color(1, 1, 1) },
    uSkinK: { value: citizen ? new THREE.Color().setHSL((rnd() - 0.5) * 0.04, 1, 1) : new THREE.Color(1, 1, 1) },
    uHairK: { value: citizen ? new THREE.Color().setHSL(rnd() * 0.08, 0.4, 0.1 + rnd() * 0.5) : new THREE.Color(0, 0, 0) },
    uCitizen: { value: citizen ? 1 : 0 },
  });
  const fs = rig.meshes[0]?.geometry.userData.foldSkin, fa = rig.meshes[0]?.geometry.userData.foldAt;
  kt.uFoldSkin = { value: fs ? new THREE.Color().setRGB(fs[0], fs[1], fs[2], THREE.SRGBColorSpace) : new THREE.Color(0.5, 0.15, 0.12) };
  kt.uFoldAt = { value: new THREE.Vector4(...(fa ?? [0, -9, 0]), rig.meshes[0]?.geometry.userData.foldR ?? 0.01) };
  for (const m of rig.meshes) {
    const mat = m.material, base = mat.onBeforeCompile, folded = !!m.geometry.attributes.aRingless;
    mat.onBeforeCompile = (sh, r) => {
      base(sh, r);
      Object.assign(sh.uniforms, kt);
      if (folded) {
        sh.vertexShader = sh.vertexShader
          .replace('#include <common>', '#include <common>\nattribute float aRingless; varying float vKFold;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\n        vKFold = aRingless;');
      }
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>\n#define KATMA_EMBLEM_Y 1.325\nuniform float uResist, uCitizen;\nuniform vec3 uPanel, uSuitK, uSkinK, uHairK, uFoldSkin;\nuniform vec4 uFoldAt;\n${folded ? 'varying float vKFold;' : '#define vKFold 0.0'}`)
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n        normal = normalize(mix(normal, nonPerturbedNormal, (1.0 - smoothstep(0.07, 0.085, length(vDPos.xy - vec2(0.0, KATMA_EMBLEM_Y)))) * smoothstep(0.02, 0.06, vDPos.z) * uResist));')
        .replace('diffuseColor.rgb *= uTint;', `
        // (the lump on her finger that was her ring, pressed in: her skin, there and wherever its green reaches round it;
        // nor does it glow or shine as the ring did)
        float kFd = distance(vDPos, uFoldAt.xyz);
        float kFold = max(max(vKFold, 1.0 - smoothstep(uFoldAt.w * 0.85, uFoldAt.w * 1.15, kFd)), (1.0 - smoothstep(0.018, 0.03, kFd)) * smoothstep(0.0, 0.12, (diffuseColor.g - max(diffuseColor.r, diffuseColor.b)) / max(diffuseColor.g, 0.01)));
        {
          vec3 kc = mix(diffuseColor.rgb, uFoldSkin, kFold);
          float kLum = dot(kc, vec3(0.299, 0.587, 0.114));
          float kGreen = smoothstep(0.06, 0.2, (kc.g - max(kc.r, kc.b)) / max(kc.g, 0.01)) * step(vDPos.y, 1.6);
          // (the Lantern emblem on her chest: painted out with the panel, its relief flattened below)
          float kEmb = (1.0 - smoothstep(0.066, 0.076, length(vDPos.xy - vec2(0.0, KATMA_EMBLEM_Y)))) * smoothstep(0.02, 0.06, vDPos.z) * uResist;
          kGreen = max(kGreen, kEmb);
          float kSkin = smoothstep(0.03, 0.1, kc.r - max(kc.g, kc.b));
          float kHair = (1.0 - kSkin) * (1.0 - kGreen) * smoothstep(1.62, 1.66, vDPos.y) * smoothstep(0.22, 0.1, kLum);
          vec3 panel = uPanel * clamp(0.3 + min(kLum, 0.3) * 2.4, 0.3, 1.0);
          kc = mix(kc, panel, kGreen * uResist);
          kc = mix(kc, kc * uSuitK * 1.4, (1.0 - kSkin) * (1.0 - kGreen) * (1.0 - kHair) * uCitizen);
          kc = mix(kc, kc * uSkinK, kSkin * uCitizen);
          kc = mix(kc, uHairK * (0.4 + kLum * 2.0), kHair * uCitizen);
          diffuseColor.rgb = kc;
        }
        diffuseColor.rgb *= uTint;`);
      sh.fragmentShader = sh.fragmentShader
        .replace('totalEmissiveRadiance += uGlowCol * gm * uGlow;', 'totalEmissiveRadiance += uGlowCol * gm * uGlow * (1.0 - kFold);')
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n        metalnessFactor *= 1.0 - kFold;\n        roughnessFactor = mix(roughnessFactor, 0.6, kFold);');
    };
    mat.customProgramCacheKey = () => (folded ? 'gl-katma-f' : 'gl-katma');
  }
  if (citizen) { const k = 0.93 + rnd() * 0.06; rig.root.scale.set(k, k, k); }
  return rig;
}

// Laira of Jaydia (Part Nine: the user's model, 2026-11-28) in the Corps' uniform: its green trim lit as a Lantern's is;
// `red` (0 to 1) turns the uniform the Red Lanterns' (her green gone to blood red, her light with it) for the chapters
// after a red ring chooses her. Her mouth isn't measured yet (no JAW: she doesn't speak till her chapters).
const LAIRA_GREEN = new THREE.Color(0.25, 1.0, 0.45), LAIRA_RED = new THREE.Color(1.2, 0.06, 0.03);
// (her emblem's disc in the bind pose: its centre's height, the depth it starts at, its radius; measured on renders)
const LAIRA_EMBLEM = [1.412, 0.0, 0.047];
// `grey` (0 to 1): the ring taken, the uniform's light out (its green to a dead charcoal, its glow gone), for the trial's end
// and the way home.
export function createLaira(gltf, { red = 0, grey = 0 } = {}) {
  const rig = createCharacter(gltf, { glow: 0.55, roughMin: 0.45, jaw: JAW.laira });
  const lr = (rig.lr = { uRed: { value: red }, uGrey: { value: grey }, uDead: { value: 0 }, uDeadLine: { value: 9 } });
  for (const m of rig.meshes) {
    const mat = m.material, base = mat.onBeforeCompile;
    mat.onBeforeCompile = (sh, r) => {
      base(sh, r);
      Object.assign(sh.uniforms, lr);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uRed, uGrey, uDead, uDeadLine;')
        .replace('diffuseColor.rgb *= uTint;', `
        float lEyeD = 0.0;
        {
          vec3 lc = diffuseColor.rgb;
          float lLum = dot(lc, vec3(0.299, 0.587, 0.114));
          float lGreen = smoothstep(0.05, 0.2, (lc.g - max(lc.r, lc.b)) / max(lc.g, 0.01));
          // (the Red Lanterns': the Corps' green to blood red, keeping its shading; its darks nearer black)
          vec3 red = vec3(lLum * 2.2, lLum * 0.14, lLum * 0.09);
          vec3 dead = vec3(lLum * 0.55 + 0.02);
          diffuseColor.rgb = mix(mix(lc, red, lGreen * uRed), dead, lGreen * uGrey * (1.0 - uRed));
          // (a Black Lantern, Part Ten: under a line climbing her, her uniform the Black Lanterns' black with a charcoal sheen by
          // its shading, the rest of her, skin and hair, drained to a cold corpse's grey)
          float lDK = uDead * (1.0 - smoothstep(uDeadLine - 0.04, uDeadLine, vDPos.y));
          vec3 lBlack = vec3(0.016, 0.016, 0.021) + vec3(0.1, 0.1, 0.12) * lLum;
          vec3 lCorpse = mix(vec3(lLum), lc, 0.1) * vec3(0.78, 0.82, 0.95) * 0.68;
          // (mottled, dark veins under it, the sockets sunk round the eyes and the lips dark: the bind pose's face, by eye)
          float lMot = dNoise(vDPos * 34.0) * 0.6 + dNoise(vDPos * 95.0) * 0.4;
          float lVein = (1.0 - smoothstep(0.0, 0.035, abs(dNoise(vDPos * 52.0 + 4.0) - 0.5))) * smoothstep(0.35, 0.75, dNoise(vDPos * 9.0 + 2.0));
          lCorpse *= (0.7 + 0.45 * lMot) * (1.0 - 0.3 * lVein);
          vec2 lSo = vec2((abs(vDPos.x) - 0.032) / 0.027, (vDPos.y - 1.601) / 0.019);
          float lSock = (1.0 - smoothstep(0.35, 1.0, length(lSo))) * step(0.03, vDPos.z);
          float lLip = (1.0 - smoothstep(0.004, 0.011, abs(vDPos.y - 1.532))) * (1.0 - smoothstep(0.018, 0.027, abs(vDPos.x))) * step(0.06, vDPos.z);
          lCorpse *= 1.0 - 0.72 * lSock - 0.55 * lLip;
          // (her red hair dulled to a dead brown-black; her green eyes, the only green over her collar at the front, white light)
          float lHair = smoothstep(0.3, 0.55, (lc.r - max(lc.g, lc.b)) / max(lc.r, 0.01));
          float lEye = lGreen * step(1.56, vDPos.y) * step(0.03, vDPos.z);
          vec3 lDead = mix(mix(lCorpse, vec3(lLum * 0.3) * vec3(1.0, 0.94, 0.92), lHair), lBlack, lGreen * (1.0 - lEye));
          lDead = mix(lDead, vec3(0.92, 0.94, 0.98), lEye);
          diffuseColor.rgb = mix(diffuseColor.rgb, lDead, lDK);
          lEyeD = lEye * lDK;
        }
        diffuseColor.rgb *= uTint;`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n        totalEmissiveRadiance += vec3(1.3, 1.35, 1.6) * lEyeD;');
    };
    mat.customProgramCacheKey = () => 'gl-laira';
  }
  // (and in red, the Red Lanterns' symbol over the Corps' on her chest)
  paintEmblem(rig, { centre: [0, LAIRA_EMBLEM[0]], depth: LAIRA_EMBLEM[1], radius: LAIRA_EMBLEM[2], k: red });
  rig.setRed = (k) => { lr.uRed.value = k; rig.u.uGlowCol.value.lerpColors(LAIRA_GREEN, LAIRA_RED, k); rig.emb.uEmbK.value = k; rig.u.uGlow.value = 0.55 * Math.max(k, 1 - lr.uGrey.value); };
  rig.setGrey = (k) => { lr.uGrey.value = k; rig.setRed(lr.uRed.value); };
  // risen (Part Ten's `laira`): `k` the line up her from her feet, the eyes white light, the Black Lanterns' symbol on her chest
  // as it passes (paintEmblem's `uEmbLine`)
  const em = rig.emb, red0 = em.uEmbMap.value;
  rig.setDead = (k) => {
    lr.uDead.value = k > 0 ? 1 : 0;
    lr.uDeadLine.value = k * 2.0 - 0.05;
    const on = k > 0.72;
    em.uEmbMap.value = on || k > 0 ? symbolTexture('black', 'mask') : red0;
    if (k > 0) { em.uEmbLight.value.setRGB(0.78, 0.8, 0.86); em.uEmbDark.value.setRGB(0.008, 0.008, 0.011); em.uEmbGlow.value.setRGB(0.05, 0.05, 0.08); em.uEmbK.value = 1; em.uEmbLine.value = lr.uDeadLine.value; }
    rig.u.uGlowCol.value.setRGB(1.3, 1.35, 1.6);
    rig.u.uGlow.value = on ? 0.6 : 0.55 * Math.max(lr.uRed.value, 1 - lr.uGrey.value) * (1 - k / 0.72);
    if (k <= 0) { em.uEmbLine.value = 99; rig.setRed(lr.uRed.value); }
  };
  rig.setRed(red);
  return rig;
}

// Scar (Part Nine, `vega`): the Guardian the Anti-Monitor wounded, who'll speak for the Guardians against Larfleeze; a woman,
// so from Sayd's scan (the user's, the one Guardian woman we have), in the Hall's red where Sayd's robe is pale (below her
// chin: her eyes stay white), and the scar down the left of her face, from the brow across the eye to the jaw. `rig.sc`
// holds the scar's place in the bind pose (`uScarA`, `uScarB`, x y z) and its width.
export function createScar(gltf) {
  const rig = createCharacter(gltf, { glow: 0, roughMin: 0.45, jaw: JAW.sayd });
  speaker(rig, 'scar');
  const sc = (rig.sc = { uScarA: { value: new THREE.Vector3(0.028, 1.17, 0.05) }, uScarB: { value: new THREE.Vector3(0.05, 1.035, 0.05) }, uScarW: { value: 0.005 }, uRobeTop: { value: 0.985 } });
  for (const m of rig.meshes) {
    const mat = m.material, base = mat.onBeforeCompile;
    mat.onBeforeCompile = (sh, r) => {
      base(sh, r);
      Object.assign(sh.uniforms, sc);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec3 uScarA, uScarB;\nuniform float uScarW, uRobeTop;\nvarying float vScarHand;')
        .replace('diffuseColor.rgb *= uTint;', `
        {
          vec3 sc = diffuseColor.rgb;
          float sLum = dot(sc, vec3(0.299, 0.587, 0.114)), sMax = max(sc.r, max(sc.g, sc.b));
          float sSat = sMax > 0.001 ? (sMax - min(sc.r, min(sc.g, sc.b))) / sMax : 0.0;
          // (the robe: its pale cloth to the Hall's red, shading kept, below the chin)
          float robe = (1.0 - smoothstep(0.24, 0.4, sSat)) * smoothstep(0.03, 0.1, sLum) * (1.0 - smoothstep(uRobeTop - 0.02, uRobeTop, vDPos.y)) * (1.0 - smoothstep(0.2, 0.6, vScarHand));
          diffuseColor.rgb = mix(sc, vec3(0.4, 0.035, 0.028) * (0.25 + sLum * 0.95), robe);
          // (the scar: a ragged line on the face's front, dark and raw at its middle, a pale raised edge)
          vec2 sab = uScarB.xy - uScarA.xy, sap = vDPos.xy - uScarA.xy;
          float sh = clamp(dot(sap, sab) / dot(sab, sab), 0.0, 1.0);
          float sd = length(sap - sab * sh) + 0.0009 * sin(sh * 23.0) + 0.0005 * sin(sh * 61.0 + 1.7);
          float sIn = smoothstep(uScarA.z - 0.012, uScarA.z, vDPos.z) * step(0.0, vDPos.x) * smoothstep(0.0, 0.08, sh) * smoothstep(1.0, 0.9, sh);
          float sw = uScarW * (0.7 + 0.5 * sin(sh * 3.14159));
          float core = (1.0 - smoothstep(sw * 0.45, sw, sd)) * sIn, rim = (1.0 - smoothstep(sw, sw * 1.9, sd)) * sIn - core;
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.62, 0.38, 0.42), core * 0.85);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.18 + vec3(0.03, 0.02, 0.025), max(rim, 0.0) * 0.6);
        }
        diffuseColor.rgb *= uTint;`);
    };
    // (the hands' weights to the fragment: bones 7 and 10 are the hands in our rig, as the Guardians' sleeves use them)
    const fb = mat.onBeforeCompile;
    mat.onBeforeCompile = (sh, r) => {
      fb(sh, r);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vScarHand;').replace('#include <skinning_vertex>', `#include <skinning_vertex>
        vScarHand = dot(skinWeight, vec4(equal(skinIndex, vec4(7.0)))) + dot(skinWeight, vec4(equal(skinIndex, vec4(10.0))));`);
    };
    mat.customProgramCacheKey = () => 'gl-scar';
  }
  return rig;
}

// The Red Lantern Corps' symbol (the comics', traced from Hal's chest in a Red Lantern panel, 2026-11-29: the user's "should
// match the actual red lantern symbol", not the Green Lantern's in red): a ring; inside it two bars from its foot to its
// crown, each stepped out halfway up (the lantern's frame broken), and a smaller ring low between them. Unit coordinates,
// y up, drawn at (cx, cy) with radius R.
const RL_BAR = [[-0.72, 0.68], [-0.56, 0.8], [-0.5, 0.1], [-0.33, -0.1], [-0.15, -0.95], [-0.34, -0.92], [-0.46, -0.24], [-0.68, -0.02]];
export function drawRedLanternSymbol(g, cx, cy, R, colour) {
  const P = (x, y) => [cx + x * R, cy - y * R];
  g.save();
  g.fillStyle = g.strokeStyle = colour;
  g.lineWidth = R * 0.08;
  g.beginPath(); g.arc(cx, cy, R * 0.96, 0, Math.PI * 2); g.stroke();
  const [ix, iy] = P(0, -0.29);
  g.lineWidth = R * 0.13;
  g.beginPath(); g.arc(ix, iy, R * 0.31, 0, Math.PI * 2); g.stroke();
  for (const s of [1, -1]) {
    g.beginPath();
    RL_BAR.forEach(([x, y], i) => { const [px, py] = P(s * x, y); if (i) g.lineTo(px, py); else g.moveTo(px, py); });
    g.closePath(); g.fill();
  }
  g.restore();
}
// The Sinestro Corps' symbol (the comics', from the Corps' chests in Sinestro Corps Secret Files #1 and Green Lantern
// #10, 2026-11-29): drawn in black on a pale disc. A black ring round it; a black disc in its middle; and between them
// four black pieces, a short block above, a wedge below pointing in at the disc, a crescent either side, the pale between
// them all. Drawn here as its pale parts (`colour`) on whatever's under them: the black is what's left.
export function drawSinestroSymbol(g, cx, cy, R, colour) {
  const deg = Math.PI / 180, r1 = 0.55 * R, r2 = 0.76 * R;
  // (angles from the top, clockwise, as the canvas draws: 0 up)
  const at = (a, r) => [cx + Math.sin(a) * r, cy - Math.cos(a) * r];
  const ink = g.fillStyle;
  const sector = (a0, a1) => {
    g.beginPath();
    for (let i = 0; i <= 24; i++) { const [x, y] = at(a0 + ((a1 - a0) * i) / 24, r2); if (i) g.lineTo(x, y); else g.moveTo(x, y); }
    for (let i = 24; i >= 0; i--) { const [x, y] = at(a0 + ((a1 - a0) * i) / 24, r1); g.lineTo(x, y); }
    g.closePath(); g.fill();
  };
  g.save();
  g.fillStyle = colour;
  g.beginPath(); g.arc(cx, cy, R * 0.85, 0, Math.PI * 2); g.fill();
  g.fillStyle = ink;
  g.beginPath(); g.arc(cx, cy, R * 0.46, 0, Math.PI * 2); g.fill();
  sector(-12 * deg, 12 * deg); // the block above
  sector(22 * deg, 150 * deg); // the crescents
  sector(-150 * deg, -22 * deg);
  // the wedge below: its point at the disc, its foot on the pale ring
  g.beginPath();
  g.moveTo(...at(Math.PI, r1 - 0.04 * R));
  for (let i = 0; i <= 12; i++) g.lineTo(...at(Math.PI - 20 * deg + (40 * deg * i) / 12, r2));
  g.closePath(); g.fill();
  g.restore();
}
// The Blue Lantern Corps' symbol (the comics', from Brother Warth's chest in Green Lantern vol. 4 #36, 2026-11-29): drawn
// white on a black disc, a white rim round it. Inside, a white ring round a black centre; a white bracket either side of
// it; above it and below, a white bar on a stem out of the ring, the lantern's handle and its base. Drawn here as its
// white parts (`colour`) on whatever's under them.
export function drawBlueLanternSymbol(g, cx, cy, R, colour) {
  const deg = Math.PI / 180, at = (a, r) => [cx + Math.sin(a) * r, cy - Math.cos(a) * r];
  const band = (r0, r1, a0, a1) => {
    g.beginPath();
    for (let i = 0; i <= 24; i++) { const [x, y] = at(a0 + ((a1 - a0) * i) / 24, r1); if (i) g.lineTo(x, y); else g.moveTo(x, y); }
    for (let i = 24; i >= 0; i--) { const [x, y] = at(a0 + ((a1 - a0) * i) / 24, r0); g.lineTo(x, y); }
    g.closePath(); g.fill();
  };
  g.save();
  g.fillStyle = g.strokeStyle = colour;
  g.lineWidth = R * 0.08;
  g.beginPath(); g.arc(cx, cy, R * 0.95, 0, Math.PI * 2); g.stroke(); // (the rim)
  band(0.3 * R, 0.45 * R, 0, Math.PI * 2); // the ring round the centre
  band(0.56 * R, 0.72 * R, 38 * deg, 142 * deg); // the brackets
  band(0.56 * R, 0.72 * R, -142 * deg, -38 * deg);
  for (const a of [0, Math.PI]) {
    band(0.64 * R, 0.8 * R, a - 26 * deg, a + 26 * deg); // the bars
    band(0.44 * R, 0.65 * R, a - 7 * deg, a + 7 * deg); // their stems
  }
  g.restore();
}
// The Orange Lantern Corps' symbol (Larfleeze's, from his shoulder on the comics' covers and the Corps' chests, 2026-11-29): a
// pale disc drawn over in dark lines. A rim; a ring round the middle; spokes from it out to the rim; and at the top a V, two
// lines from the rim meeting on the ring. Drawn as the pale disc (`colour`) and then its lines in `dark` (what's under it).
export function drawOrangeLanternSymbol(g, cx, cy, R, colour, dark = '#000') {
  const deg = Math.PI / 180, at = (a, r) => [cx + Math.sin(a) * r, cy - Math.cos(a) * r];
  g.save();
  g.fillStyle = colour;
  g.beginPath(); g.arc(cx, cy, R * 0.95, 0, Math.PI * 2); g.fill();
  g.strokeStyle = dark;
  g.lineCap = 'round';
  g.lineWidth = R * 0.09;
  g.beginPath(); g.arc(cx, cy, R * 0.9, 0, Math.PI * 2); g.stroke(); // (the rim)
  g.lineWidth = R * 0.085;
  g.beginPath(); g.arc(cx, cy, R * 0.3, 0, Math.PI * 2); g.stroke(); // (the ring in the middle)
  g.lineWidth = R * 0.075;
  for (const a of [78, 146, 214, 282]) { const [x0, y0] = at(a * deg, R * 0.34), [x1, y1] = at(a * deg, R * 0.88); g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }
  // the V: two lines down from the rim, meeting on the ring's top
  const [vx, vy] = at(0, R * 0.3), [ax, ay] = at(-30 * deg, R * 0.88), [bx, by] = at(30 * deg, R * 0.88);
  g.beginPath(); g.moveTo(ax, ay); g.lineTo(vx, vy); g.lineTo(bx, by); g.stroke();
  g.restore();
}
// The Black Lanterns' symbol (the comics', 2026-12-06: "a triangle pointing down, with five lines radiating up", the Hand
// family's own mark; drawn from the black ring's face): a rim; a hollow triangle pointing down, low in the disc; above it five
// short bars fanned on an arc, the fingers to its palm. Drawn as its pale parts (`colour`) on whatever's under them.
export function drawBlackLanternSymbol(g, cx, cy, R, colour) {
  const deg = Math.PI / 180, P = (x, y) => [cx + x * R, cy - y * R];
  g.save();
  g.fillStyle = g.strokeStyle = colour;
  g.lineWidth = R * 0.08;
  g.beginPath(); g.arc(cx, cy, R * 0.95, 0, Math.PI * 2); g.stroke(); // (the rim)
  g.lineWidth = R * 0.12;
  g.lineJoin = 'miter';
  g.beginPath(); g.moveTo(...P(-0.5, 0.1)); g.lineTo(...P(0.5, 0.1)); g.lineTo(...P(0, -0.66)); g.closePath(); g.stroke();
  // the bars: radial, about a point under the triangle's top edge
  const ox = 0, oy = -0.12;
  for (const a of [-52, -26, 0, 26, 52]) {
    const s = Math.sin(a * deg), c = Math.cos(a * deg), w = 0.065;
    const q = [[-w, 0.47], [w, 0.47], [w, 0.8], [-w, 0.8]].map(([u, r]) => P(ox + s * r + c * u, oy + c * r - s * u));
    g.beginPath(); q.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill();
  }
  g.restore();
}
// The White Lanterns' (Part Ten's end), read off the white ring's face in Blackest Night #8: a hollow triangle pointing up, low
// in the disc, and seven rays fanning up from behind it to the rim, a sunrise: the Black Lanterns' mark (its triangle down,
// five bars over it) turned over and opened out
export function drawWhiteLanternSymbol(g, cx, cy, R, colour) {
  const deg = Math.PI / 180, P = (x, y) => [cx + x * R, cy - y * R];
  g.save();
  g.fillStyle = g.strokeStyle = colour;
  g.lineWidth = R * 0.08;
  g.beginPath(); g.arc(cx, cy, R * 0.95, 0, Math.PI * 2); g.stroke(); // (the rim)
  g.lineWidth = R * 0.11;
  g.lineJoin = 'miter';
  g.beginPath(); g.moveTo(...P(-0.44, -0.56)); g.lineTo(...P(0.44, -0.56)); g.lineTo(...P(0, 0.16)); g.closePath(); g.stroke();
  // the rays: radial about a point in the triangle, each a wedge from just past the apex out to the rim
  const ox = 0, oy = -0.34;
  for (const a of [-75, -50, -25, 0, 25, 50, 75]) {
    const s = Math.sin(a * deg), c = Math.cos(a * deg), w0 = 0.035, w1 = 0.07, r0 = a === 0 ? 0.62 : 0.56, r1 = 0.83;
    const q = [[-w0, r0], [w0, r0], [w1, r1], [-w1, r1]].map(([u, r]) => P(ox + s * r + c * u, oy + c * r - s * u));
    g.beginPath(); q.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill();
  }
  g.restore();
}
// The Indigo Tribe's (Part Ten), traced from Indigo-1's ring (the user's model): a ring in the middle of a tall diamond, its
// points up and down and its sides run into the ring, a small solid triangle in each point
export function drawIndigoSymbol(g, cx, cy, R, colour) {
  const P = (x, y) => [cx + x * R, cy - y * R], tip = 0.9, side = 0.46, rr = 0.44;
  g.save();
  g.fillStyle = g.strokeStyle = colour;
  g.lineWidth = R * 0.11;
  g.lineJoin = 'miter';
  g.lineCap = 'butt';
  g.beginPath(); g.arc(cx, cy, rr * R, 0, Math.PI * 2); g.stroke();
  // each edge from a point toward a side corner, as far as the ring (where the line from the point meets the circle)
  for (const sy of [1, -1]) for (const sx of [1, -1]) {
    const ax = 0, ay = tip * sy, bx = side * sx, by = 0;
    let t = 1;
    for (let k = 0; k <= 200; k++) { const u = k / 200, x = ax + (bx - ax) * u, y = ay + (by - ay) * u; if (Math.hypot(x, y) <= rr) { t = u; break; } }
    g.beginPath(); g.moveTo(...P(ax, ay)); g.lineTo(...P(ax + (bx - ax) * t, ay + (by - ay) * t)); g.stroke();
  }
  for (const sy of [1, -1]) { g.beginPath(); g.moveTo(...P(0, (tip - 0.2) * sy)); g.lineTo(...P(0.13, (tip - 0.44) * sy)); g.lineTo(...P(-0.13, (tip - 0.44) * sy)); g.closePath(); g.fill(); }
  g.restore();
}
// as a ring's face (its colour and its light) and as a mask (the symbol white on black, for painting it on a chest):
// the Red Lanterns' (`red`), the Sinestro Corps' (`fear`), the Blue Lanterns' (`blue`), the Orange Lanterns' (`orange`),
// the Black Lanterns' (`black`) or the Indigo Tribe's (`indigo`)
const symbolCache = {};
export function redSymbolTexture(kind = 'face', size = 256) { return symbolTexture('red', kind, size); }
export function symbolTexture(corps = 'red', kind = 'face', size = 256) {
  const key = `${corps}-${kind}`;
  if (symbolCache[key]) return symbolCache[key];
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const bg = kind === 'face' ? { red: '#2a0402', fear: '#1e1402', blue: '#020a1e', orange: '#2a1000', black: '#050508', indigo: '#0c0420', white: '#c8d0e0' }[corps] : '#000';
  g.fillStyle = bg;
  g.fillRect(0, 0, size, size);
  ({ red: drawRedLanternSymbol, fear: drawSinestroSymbol, blue: drawBlueLanternSymbol, orange: drawOrangeLanternSymbol, black: drawBlackLanternSymbol, indigo: drawIndigoSymbol, white: drawWhiteLanternSymbol }[corps])(g, size / 2, size / 2, size * 0.47, kind === 'face' ? { red: '#ffd9cf', fear: '#fff2c4', blue: '#dcecff', orange: '#ffe2c0', black: '#e9ecf4', indigo: '#e6dcff', white: '#ffffff' }[corps] : '#fff', bg);
  const t = new THREE.CanvasTexture(c);
  if (kind === 'face') {
    t.colorSpace = THREE.SRGBColorSpace;
    // (on the ring's crown, upright along the finger: the cap's own mapping lays it on its side)
    t.center.set(0.5, 0.5);
    t.rotation = Math.PI / 2;
  }
  t.anisotropy = 4;
  return (symbolCache[key] = t);
}

// A Corps' symbol painted over a scan's chest emblem (the Tripo scans all came with the Green Lantern's, Atrocitus's too).
// In the bind pose a disc on the front of the chest (`centre` its x and y, `depth` the z it starts at, `radius`): the scan's
// emblem inside it painted out to the disc's dark, its relief lit as the flat of the chest (the chest's facing, carried
// from the vertex shader by each vertex's own skinning), and the symbol (`map`, white on black) in `light`, glowing `glow`.
// `rig.emb.uEmbK` fades it (Laira's, with her red).
export function paintEmblem(rig, { centre = [0, 1.43], depth = 0.06, radius = 0.098, map = redSymbolTexture('mask'), light = [0.9, 0.78, 0.74], dark = [0.035, 0.006, 0.005], glow = [1.5, 0.1, 0.04], k = 1 } = {}) {
  const eu = (rig.emb = {
    uEmbC: { value: new THREE.Vector3(centre[0], centre[1], depth) }, uEmbR: { value: radius }, uEmbMap: { value: map },
    uEmbLight: { value: new THREE.Color(...light) }, uEmbDark: { value: new THREE.Color(...dark) }, uEmbGlow: { value: new THREE.Color(...glow) }, uEmbK: { value: k },
    uEmbLine: { value: 99 }, // (a height in the bind pose it's painted under: a sweep's line climbing it, `yellowLantern`)
  });
  for (const m of rig.meshes) {
    const mat = m.material, base = mat.onBeforeCompile, key = mat.customProgramCacheKey;
    mat.onBeforeCompile = (sh, r) => {
      base(sh, r);
      Object.assign(sh.uniforms, eu);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vEmbN;')
        .replace('#include <skinnormal_vertex>', `#include <skinnormal_vertex>
        #ifdef USE_SKINNING
          vEmbN = normalize(normalMatrix * (skinMatrix * vec4(0.0, 0.0, 1.0, 0.0)).xyz);
        #else
          vEmbN = normalize(normalMatrix * vec3(0.0, 0.0, 1.0));
        #endif`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vEmbN;\nuniform vec3 uEmbC, uEmbLight, uEmbDark, uEmbGlow;\nuniform float uEmbR, uEmbK, uEmbLine;\nuniform sampler2D uEmbMap;')
        .replace('diffuseColor.rgb *= uTint;', `vec2 eD = (vDPos.xy - uEmbC.xy) / uEmbR;
        float eIn = (1.0 - smoothstep(0.97, 1.05, length(eD))) * smoothstep(0.0, 0.012, vDPos.z - uEmbC.z) * uEmbK * (1.0 - smoothstep(uEmbLine - 0.04, uEmbLine, vDPos.y));
        float eSym = texture2D(uEmbMap, eD * 0.5 + 0.5).r * eIn;
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(uEmbDark, uEmbLight, eSym), eIn);
        diffuseColor.rgb *= uTint;`)
        .replace('#include <emissivemap_fragment>', `normal = normalize(mix(normal, normalize(vEmbN), eIn));
        roughnessFactor = mix(roughnessFactor, 0.8, eIn); metalnessFactor = mix(metalnessFactor, 0.0, eIn);
        #include <emissivemap_fragment>`)
        // (and the scan's occlusion, which drew the old emblem's relief in the room's light, taken back off inside the disc)
        .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        #ifdef USE_AOMAP
          float eAo = max((texture2D(aoMap, vAoMapUv).r - 1.0) * aoMapIntensity + 1.0, 0.05);
          reflectedLight.indirectDiffuse /= mix(1.0, eAo, eIn);
          reflectedLight.indirectSpecular /= mix(1.0, max(computeSpecularOcclusion(saturate(dot(geometryNormal, geometryViewDir)), eAo, material.roughness), 0.05), eIn);
        #endif
        reflectedLight.indirectSpecular *= 1.0 - 0.6 * eIn * (1.0 - eSym); // (the disc a matte black: the room's light off it, not a grey sheen)`)
        .replace('totalEmissiveRadiance += uEdgeColor * dEdge;', 'totalEmissiveRadiance *= 1.0 - eIn;\n        totalEmissiveRadiance += uEmbGlow * eSym;\n        totalEmissiveRadiance += uEdgeColor * dEdge;');
    };
    mat.customProgramCacheKey = () => `${key?.() ?? ''}-emb`;
  }
  return rig;
}

function emblemTexture(size = 256) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  g.fillStyle = '#062b12';
  g.fillRect(0, 0, size, size);
  g.strokeStyle = g.fillStyle = '#d9ffe4';
  g.lineWidth = size * 0.1;
  g.beginPath();
  g.arc(size / 2, size / 2, size * 0.27, 0, Math.PI * 2);
  g.stroke();
  g.fillRect(size * 0.12, size * 0.22, size * 0.76, size * 0.08);
  g.fillRect(size * 0.12, size * 0.7, size * 0.76, size * 0.08);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createRing() {
  const group = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: 0x3bff7a, emissive: 0x22ff66, emissiveIntensity: 1.6, metalness: 0.7, roughness: 0.25 });
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.0105, 0.0032, 14, 48), metal);
  group.add(band);
  const emblem = emblemTexture();
  const faceMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: emblem, emissive: 0x7dffaa, emissiveMap: emblem, emissiveIntensity: 3 });
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.0095, 0.0095, 0.006, 32), [metal, faceMat, metal]);
  crown.position.y = 0.0125;
  group.add(crown);
  group.userData.materials = [metal, faceMat];
  return group;
}

// A ring's band made to a finger `ru` across and `rw` through (half of each, metres: its local x and y), its face as wide
// as the finger allows and seated on the band (attachRing, from `Rig.ringSeat`); the bands' shapes are shared by size.
// `fitRing(ring, 0)` puts it back as it was made
const BANDS = new Map(), BAND_TUBE = 0.0021, FACE_H = 0.0055;
export function fitRing(ring, ru, rw = ru) {
  const [band, crown] = ring.children, key = Math.round(ru * 4000);
  if (!band?.geometry || !crown) return;
  ring.userData.plain ??= { geo: band.geometry, y: crown.position.y };
  if (!ru) { band.geometry = ring.userData.plain.geo; band.scale.setScalar(1); crown.scale.setScalar(1); crown.position.y = ring.userData.plain.y; return; } // (as made)
  ru = key / 4000;
  if (!BANDS.has(key)) BANDS.set(key, new THREE.TorusGeometry(ru + BAND_TUBE, BAND_TUBE, 12, 48));
  band.geometry = BANDS.get(key);
  band.scale.set(1, rw / ru, 1);
  const face = Math.min(0.0105, Math.max(0.0075, ru * 0.85)) / 0.0095;
  crown.scale.set(face, FACE_H / 0.006, face);
  crown.position.y = rw + 0.001 + FACE_H / 2; // (sunk into the band's top: on the finger, not on a stalk)
}

// The power battery: a lathed lantern body with glowing panes.
export function createLantern() {
  const group = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: 0x1f7a3a, metalness: 0.8, roughness: 0.35, emissive: 0x0a3d18, emissiveIntensity: 0.6 });
  const profile = [
    [0, 0], [0.13, 0], [0.14, 0.02], [0.12, 0.045], [0.1, 0.05], [0.1, 0.07], [0.125, 0.085], [0.125, 0.1],
    [0.1, 0.11], [0.1, 0.33], [0.13, 0.35], [0.13, 0.37], [0.09, 0.4], [0.06, 0.43], [0.06, 0.46], [0.03, 0.47], [0, 0.47],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const body = new THREE.Mesh(new THREE.LatheGeometry(profile, 48), metal);
  body.castShadow = true;
  group.add(body);
  const glass = new THREE.Mesh(
    new THREE.CylinderGeometry(0.098, 0.098, 0.21, 6, 1, true),
    new THREE.MeshStandardMaterial({ color: 0x9dffc0, emissive: 0x4dff88, emissiveIntensity: 2.2, transparent: true, opacity: 0.85, side: THREE.DoubleSide }),
  );
  glass.position.y = 0.22;
  group.add(glass);
  for (let i = 0; i < 6; i++) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.22, 0.014), metal);
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    bar.position.set(Math.cos(a) * 0.1, 0.22, Math.sin(a) * 0.1);
    group.add(bar);
  }
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.009, 10, 40, Math.PI), metal);
  handle.position.y = 0.47;
  group.add(handle);
  const light = new THREE.PointLight(0x55ff8a, 1.2, 4, 2);
  light.position.y = 0.22;
  group.add(light);
  group.userData = { glass, light };
  return group;
}

// The Orange Lantern's power battery, Larfleeze's (Part Nine's Okaara): ours, after the comics' ornate one he carries in
// his arms. A globe of orange light caged by eight ribs that come up out of a clawed foot and close into a crown of
// spikes over it, a carrying ring on top, his Corps' symbol on a boss on its front (+Z). 0.92 m tall; `userData`: the
// glass and light (`glow(k)` sets both), the foot's centre at the origin.
export function createOrangeBattery() {
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const group = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: 0x8a4810, metalness: 0.85, roughness: 0.34, emissive: 0x3a1402, emissiveIntensity: 0.7 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x2a1406, metalness: 0.8, roughness: 0.45 });
  const lathe = (pts, mat, seg = 48) => { const m = new THREE.Mesh(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg), mat); m.castShadow = true; group.add(m); return m; };
  // the foot: a stepped round base, and the claws gripping out from under it
  lathe([[0, 0], [0.2, 0], [0.22, 0.025], [0.19, 0.05], [0.15, 0.06], [0.13, 0.1], [0.11, 0.13], [0.12, 0.16], [0.16, 0.18], [0.17, 0.2], [0, 0.2]], metal);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4, claw = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.16, 8).rotateZ(-Math.PI / 2 - 0.5), dark);
    claw.position.set(Math.cos(a) * 0.2, 0.03, Math.sin(a) * 0.2);
    claw.rotation.y = -a;
    group.add(claw);
  }
  // the globe of light, and its glow
  const glass = new THREE.Mesh(new THREE.SphereGeometry(0.2, 40, 24), new THREE.MeshStandardMaterial({ color: 0xffb060, emissive: 0xff7a10, emissiveIntensity: 1.25, transparent: true, opacity: 0.88, roughness: 0.15 }));
  glass.position.y = 0.42;
  group.add(glass);
  // the ribs: up from the foot, out round the globe, in over it to the crown
  const rib = new THREE.CatmullRomCurve3([V(0.16, 0.19, 0), V(0.23, 0.3, 0), V(0.245, 0.42, 0), V(0.22, 0.55, 0), V(0.12, 0.65, 0), V(0.05, 0.69, 0)]);
  const ribGeo = new THREE.TubeGeometry(rib, 24, 0.014, 8);
  for (let i = 0; i < 8; i++) {
    const m = new THREE.Mesh(ribGeo, metal);
    m.rotation.y = (i / 8) * Math.PI * 2 + Math.PI / 8;
    m.castShadow = true;
    group.add(m);
  }
  // a band round its middle, and the crown: a collar with eight spikes up and out, a lid, the ring
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.245, 0.012, 8, 64).rotateX(Math.PI / 2), metal);
  band.position.y = 0.42;
  group.add(band);
  lathe([[0.04, 0.66], [0.11, 0.68], [0.12, 0.71], [0.08, 0.74], [0.05, 0.8], [0.02, 0.83], [0, 0.83]], metal);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2, s = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.13, 6), dark);
    s.position.set(Math.cos(a) * 0.1, 0.75, Math.sin(a) * 0.1);
    s.rotation.set(0, 0, 0);
    s.lookAt(s.position.clone().add(V(Math.cos(a) * 0.5, 1, Math.sin(a) * 0.5)));
    s.rotateX(Math.PI / 2);
    group.add(s);
  }
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.011, 10, 40), metal);
  ring.position.y = 0.89;
  group.add(ring);
  // the boss on its front, the symbol in it
  const face = symbolTexture('orange', 'face');
  const boss = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.08, 0.03, 40).rotateX(Math.PI / 2), [metal, new THREE.MeshStandardMaterial({ color: 0xffffff, map: face, emissive: 0xffa040, emissiveMap: face, emissiveIntensity: 1.6, metalness: 0.4, roughness: 0.4 }), metal]);
  boss.position.set(0, 0.42, 0.235);
  group.add(boss);
  const light = new THREE.PointLight(0xff8a30, 2.2, 9, 2);
  light.position.y = 0.42;
  group.add(light);
  group.userData = { glass, light, glow: (k) => { glass.material.emissiveIntensity = 1.25 * k; light.intensity = 2.2 * k; } };
  return group;
}
