import * as THREE from 'three';
import { RAPIER } from '../engine/Physics.js';
import { glowTexture } from '../fx/Textures.js';
import { Particles } from '../fx/Particles.js';

// The Central Battery's crown under siege (Part Eight, `siege`): three of the nine great flared towers round the
// battery's foot (Oa.js `citadel`: an instanced kit, base 230 m down, a disc platform at 0.8 of the height, a column
// over it) taken out of their instancing and made each a mesh of its own, so it can be held, chained and wrecked: a
// collider for its shaft, platform and column (Hal stands on the platforms: `oa.platforms`), a ring of the Corps'
// light round its column (green while it holds, going over to yellow), cracks of yellow light up its walls as it's
// wrecked (`wreck`, 0 to 1), and once it falls its lights out and smoke pouring off it. `integrity` 1 to 0.
const V = (x, y, z) => new THREE.Vector3(x, y, z);
// [citadel index, name, who holds it]: the two either side of the lens (low on the east, high on the west) and the
// tall one further round to the east
export const CROWN_TOWERS = [[0, 'Kilowog’s tower', 'kilowog'], [8, 'The rookies’ tower', 'rookies'], [1, 'Katma’s tower', 'katma']];
const BASE = -230;

function hullPrism(sides, top, bottom, h, rot = 0) {
  const pts = [];
  for (let i = 0; i < sides; i++) {
    const a = rot + (i / sides) * Math.PI * 2, s = Math.sin(a), c = Math.cos(a);
    pts.push(s * top, h / 2, c * top, s * bottom, -h / 2, c * bottom);
  }
  return RAPIER.ColliderDesc.convexHull(new Float32Array(pts));
}

// the city's tower material with the wreck in it: yellow cracks up the walls (in world space, broken by noise), the
// windows and bands going out as it fails, out altogether once it's down
function wreckMaterial(base, u) {
  const m = base.clone();
  m.onBeforeCompile = (sh) => {
    base.onBeforeCompile(sh);
    Object.assign(sh.uniforms, u);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      uniform float uWreck, uDown, uFlick;
      float crHash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 45758.5453); }
      float crNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(crHash(i), crHash(i + vec2(1, 0)), f.x), mix(crHash(i + vec2(0, 1)), crHash(i + vec2(1, 1)), f.x), f.y); }`)
      .replace('totalEmissiveRadiance += wc * win * lit * 0.8 + vec3(0.2, 1.6, 0.75) * bandY * 1.3;', `
        float alive = (1.0 - uDown) * (1.0 - 0.6 * uWreck * uFlick);
        totalEmissiveRadiance += (wc * win * lit * 0.8 + vec3(0.2, 1.6, 0.75) * bandY * 1.3) * alive;
        // the cracks: lines where a noise field crosses its middle, climbing from the platform as the wreck grows
        vec2 cp = vec2((vWP.x + vWP.z) * 0.045, vWP.y * 0.03);
        float n = crNoise(cp) * 0.65 + crNoise(cp * 3.1) * 0.35;
        float line = 1.0 - smoothstep(0.0, 0.022 + 0.02 * fwidth(n) * 40.0, abs(n - 0.5));
        float reach = smoothstep(0.0, 1.0, uWreck * 1.25 - crNoise(cp * 0.7 + 7.0) * 0.6);
        totalEmissiveRadiance += vec3(2.4, 1.4, 0.2) * line * reach * wall * (1.0 - uDown * 0.7);`);
  };
  m.customProgramCacheKey = () => 'gl-crown-wreck';
  return m;
}

// A platform's deck: the range's dark metal and its lit hex lines (Oa.js deckGlow, simpler), a ring at its rim and one
// round the column; the light going over to fear's as the tower's wrecked, out once it's down
function deckMaterial(u, R, r0) {
  const m = new THREE.MeshStandardMaterial({ color: 0x20272c, roughness: 0.62, metalness: 0.45, emissive: 0xffffff, emissiveIntensity: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vDeck;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvDeck = position.xz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vDeck; uniform float uWreck, uDown, uFlick;
      float dkLine(float d, float w) { float px = max(fwidth(d), 1e-4), dw = max(w, px); return clamp((dw * 0.5 - d) / px + 0.5, 0.0, 1.0) * (w / dw); }`)
      .replace('#include <emissivemap_fragment>', `
        vec2 p = vDeck;
        const vec2 L = vec2(9.6, 5.5425626), N = vec2(0.8660254, 0.5);
        vec2 a = mod(p, L) - L * 0.5, b = mod(p - L * 0.5, L) - L * 0.5;
        vec2 q = dot(a, a) < dot(b, b) ? a : b, aq = abs(q);
        float e = 2.7712813 - max(aq.y, dot(aq, N));
        float hex = dkLine(e, 0.09);
        hex = mix(hex, 0.02, smoothstep(0.7, 1.6, fwidth(e)));
        float r = length(p);
        float lit = hex * 0.55 * smoothstep(${(r0 + 0.6).toFixed(2)}, ${(r0 + 1.6).toFixed(2)}, r) + dkLine(abs(r - ${(R - 0.9).toFixed(2)}), 0.3) + 0.7 * dkLine(abs(r - ${(r0 + 1.0).toFixed(2)}), 0.14);
        vec3 green = vec3(0.07, 1.0, 0.3), fear = vec3(1.0, 0.62, 0.08);
        float alive = (1.0 - uDown) * (1.0 - 0.5 * uWreck * uFlick);
        totalEmissiveRadiance = mix(green, fear, smoothstep(0.2, 0.9, uWreck)) * lit * 0.85 * alive;`);
  };
  m.customProgramCacheKey = () => `gl-crown-deck-${R.toFixed(1)}`;
  return m;
}

export function buildCrown(oa) {
  const inst = oa.citadel, kit = oa.cityKit, glow = glowTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0.3)');
  const smoke = new Particles(500, { additive: false, soft: 0.2, puffy: true, drag: 0.3, wind: V(1.2, 0.6, 0.4) });
  const embers = new Particles(400, { additive: true, gravity: 2, drag: 0.5 });
  oa.scene.add(smoke.points, embers.points);
  const M = new THREE.Matrix4(), pos = V(0, 0, 0), q = new THREE.Quaternion(), sc = V(0, 0, 0), eu = new THREE.Euler();
  const towers = CROWN_TOWERS.map(([i, name, holder]) => {
    inst.getMatrixAt(i, M);
    M.decompose(pos, q, sc);
    // out of the instancing (its copy there shrunk to nothing), a mesh of its own in its place
    const hidden = new THREE.Matrix4().makeScale(0, 0, 0).setPosition(pos);
    inst.setMatrixAt(i, hidden);
    inst.instanceMatrix.needsUpdate = true;
    const u = { uWreck: { value: 0 }, uDown: { value: 0 }, uFlick: { value: 1 } };
    const mesh = new THREE.Mesh(kit.flared, wreckMaterial(oa.cityMat, u));
    mesh.matrixAutoUpdate = false;
    mesh.matrix.copy(M);
    oa.scene.add(mesh);
    const w = sc.x, h = sc.y, yaw = eu.setFromQuaternion(q, 'YXZ').y, x = pos.x, z = pos.z;
    const top = BASE + 0.83 * h, col = { r: 0.32 * w, top: BASE + 0.97 * h };
    // its colliders: shaft, platform, column (hulls: the controller sinks into Rapier's cylinders)
    const P = oa.physics;
    P.fixedCollider(hullPrism(8, 0.42 * w, 0.5 * w, 0.8 * h, yaw), { x, y: BASE + 0.4 * h, z });
    P.fixedCollider(hullPrism(24, 1.45 * w, 1.5 * w, 0.03 * h, yaw), { x, y: BASE + 0.815 * h, z });
    P.fixedCollider(hullPrism(8, 0.28 * w, 0.32 * w, 0.14 * h, yaw), { x, y: BASE + 0.9 * h, z });
    const platform = { x, z, r: 1.42 * w, hole: col.r + 0.4, y: top };
    oa.platforms.push(platform);
    // its deck, 2 cm over the kit's plain top
    const deck = new THREE.Mesh(new THREE.RingGeometry(col.r + 0.05, 1.45 * w - 0.05, 120, 1).rotateX(-Math.PI / 2), deckMaterial(u, 1.45 * w, col.r));
    deck.position.set(x, top + 0.02, z);
    deck.receiveShadow = true;
    oa.scene.add(deck);
    // the Corps' light round the column, a third of the way up: green while it holds
    const band = new THREE.Mesh(new THREE.TorusGeometry(col.r * 0.97 + 0.6, 0.35, 8, 64).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 2.2, 0.9), fog: false }));
    band.position.set(x, top + (col.top - top) * 0.35, z);
    oa.scene.add(band);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: new THREE.Color(0.2, 1.2, 0.5), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.5, fog: false }));
    halo.scale.setScalar(col.r * 5);
    halo.position.copy(band.position);
    oa.scene.add(halo);
    return {
      index: i, name, holder, mesh, u, band, halo, platform, x, z, top, w, h, col, yaw,
      centre: V(x, top, z), // the middle of its platform
      integrity: 1, down: false, wreckers: 0,
      // a point on the column, at a share of its height, round it at an angle
      anchor(k, a, out = V(0, 0, 0)) { return out.set(x + Math.sin(a) * col.r * 1.02, top + (col.top - top) * k, z + Math.cos(a) * col.r * 1.02); },
    };
  });
  // the battery solid at last (seen only from the range before, it had nothing): its globe, the cap over it, the
  // stepped base under it (Battery.js's dimensions, about its globe's centre)
  const B = oa.batteryAt, P = oa.physics, byaw = oa.batteryYaw;
  P.fixedCollider(RAPIER.ColliderDesc.ball(80), B);
  P.fixedCollider(hullPrism(24, 86, 86, 46, byaw), { x: B.x, y: B.y + 118, z: B.z });
  P.fixedCollider(hullPrism(16, 40, 40, 38, byaw), { x: B.x, y: B.y + 77, z: B.z });
  P.fixedCollider(hullPrism(8, 94, 100, 152, byaw + Math.PI / 8), { x: B.x, y: B.y - 164, z: B.z });
  const crown = {
    towers, smoke, embers,
    get standing() { return towers.filter((t) => !t.down).length; },
    // the towers' state each frame: the ring's colour by what's left of it, the cracks, a flicker while it's chained;
    // fallen: its lights out, smoke and embers off its platform
    update(dt, t, camera, renderer) {
      for (const tw of towers) {
        const k = 1 - tw.integrity;
        tw.u.uWreck.value = tw.down ? 1 : k;
        tw.u.uDown.value = Math.min(1, tw.u.uDown.value + (tw.down ? dt * 0.8 : 0));
        tw.u.uFlick.value = tw.wreckers > 0 ? 0.5 + 0.5 * Math.sin(t * 23 + tw.index) * Math.sin(t * 7.1) : 0;
        const c = tw.band.material.color, g = tw.down ? 0 : 1;
        c.setRGB((0.3 + 2.1 * k) * g, (2.2 - 0.9 * k) * g, (0.9 - 0.7 * k) * g);
        tw.halo.material.color.setRGB(0.2 + 1.2 * k, 1.2 - 0.4 * k, 0.5 - 0.4 * k);
        tw.halo.material.opacity = tw.down ? 0 : 0.5;
        if (tw.down && Math.random() < dt * 20) {
          const a = Math.random() * Math.PI * 2, r = tw.col.r + Math.random() * tw.w * 0.9;
          smoke.emit(1, (p, v) => { p[0] = tw.x + Math.sin(a) * r; p[1] = tw.top + 0.5; p[2] = tw.z + Math.cos(a) * r; v[0] = (Math.random() - 0.5) * 2; v[1] = 3 + Math.random() * 3; v[2] = (Math.random() - 0.5) * 2; }, { life: 6, size: [4, 16], color: [[0.05, 0.05, 0.05, 0.6], [0.12, 0.11, 0.1, 0]] });
          embers.emit(2, (p, v) => { p[0] = tw.x + Math.sin(a) * r; p[1] = tw.top + 0.5; p[2] = tw.z + Math.cos(a) * r; v[0] = (Math.random() - 0.5) * 3; v[1] = 2 + Math.random() * 4; v[2] = (Math.random() - 0.5) * 3; }, { life: 2.2, size: [0.4, 0.05], color: [[3.5, 2.0, 0.3, 1], [1.5, 0.4, 0.05, 0]] });
        }
      }
      smoke.update(dt, t, camera, renderer);
      embers.update(dt, t, camera, renderer);
    },
    // back as it was (a restart of the chapter in the same page)
    reset() { for (const tw of towers) { tw.integrity = 1; tw.down = false; tw.wreckers = 0; tw.u.uDown.value = 0; } },
  };
  return crown;
}
