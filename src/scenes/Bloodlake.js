import * as THREE from 'three';
import { Physics, RAPIER } from '../engine/Physics.js';
import { createSky } from '../fx/Sky.js';
import { pbrMaterial, glowTexture } from '../fx/Textures.js';
import { prop, hasProp } from '../props/Props.js';
import { Smash } from '../props/Smash.js';
import { symbolTexture } from '../characters/Characters.js';
import { hueTo } from './Odym.js';

// Ysmault's lake of blood (Part Nine's `bloodlake` and `redring`): where Atrocitus made the Red Lanterns' battery out of
// the blood of the other Inversions, and forged his rings in rage over it (the comics': Final Crisis: Rage of the Red
// Lanterns; Green Lantern vol. 4 #36-38). As the comics draw it: a red sky, dead trees, the battery a great bulbous globe
// of glossy red with a round lens, forked red posts round it with the Reds crouched on them and their prisoners hung on
// others. Ours: a winding canyon up from the south, where Hal comes in, to a crater; the lake in the crater's middle, the
// battery on a dais on its north shore, Sinestro bound to a post on a spit of rock out into the blood. The canyon's floor,
// the crater's and the dais are y 0; the walls rise to the plateau over them. North is -Z.
const V = (x, y, z) => new THREE.Vector3(x, y, z);
let seed = 666;
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
function noise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz, u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz), b = hash(ix + 1, iz), c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export const BLOOD_PROPS = ['dead_trunk', 'fallen_trunk', 'dry_branches', 'mountainside', 'quiver_tree', 'quiver_tree_b'];
export const LAKE = { x: 0, z: -6, rx: 44, rz: 34, y: -0.35 }; // the blood's surface
export const BATTERY_AT = V(0, 0, -70); // the battery's foot, on the dais
export const DAIS = { x: 0, z: -62, r: 24, y: 1.2 };
export const SINESTRO_POST = V(24, 0, -34); // on the spit out into the lake, its foot
export const CRATER = { x: 0, z: -18, r: 96, wall: 120 };
export const CANYON = { from: 92, to: 340, half: 13, wall: 27, rim: 34 }; // (z from the crater's lip to the landing)
const GLOBE_Y = 27, GLOBE_R = 17;
// the forked posts round the battery, on the dais and the shore (Sinestro's the spit's)
export const POSTS = Array.from({ length: 10 }, (_, i) => {
  const a = Math.PI * (0.32 + (i / 9) * 1.36); // (round the battery's south side, facing the lake)
  return V(BATTERY_AT.x + Math.cos(a) * 30, 0, BATTERY_AT.z + Math.sin(a) * 30);
});
// where he's hung, on the dais before the battery, facing the lake through the gap between two of the Reds' posts (where
// it stood, one of theirs was 4 m before him, and along the ring from him their posts stood in every shot of him and of
// Laira before him)
const HAL_A = Math.PI * (0.32 + 1.5 * 1.36 / 9);
export const HAL_POST = V(BATTERY_AT.x + Math.cos(HAL_A) * 27, 0, BATTERY_AT.z + Math.sin(HAL_A) * 27);

// the canyon's middle line: winding east and west as it comes up from the south
export function canyonX(z) { return 16 * Math.sin((z - CANYON.from) / 42) * smooth(CANYON.from, CANYON.from + 40, z); }
export const LANDING = V(canyonX(326), 0, 326);
// how far into the lake (negative inside its shore, in metres, roughly)
export function lakeDist(x, z) { const e = Math.hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.rz); return (e - 1) * Math.min(LAKE.rx, LAKE.rz); }
// the spit out to Sinestro's post: distance from its line (shore to post)
export const SPIT_ROOT = V(40, 0, -40); // (where the spit leaves the shore)
function spitDist(x, z) {
  const a = SPIT_ROOT, b = SINESTRO_POST, dx = b.x - a.x, dz = b.z - a.z;
  const t = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(x - a.x - dx * t, z - a.z - dz * t);
}
// The ground's height: the plateau (34 m and its roll) carved by the canyon and the crater; the lake's bed a metre down
// under the blood, the spit and the dais up out of it.
export function bloodGround(x, z) {
  const plateau = CANYON.rim + noise(x * 0.02, z * 0.02) * 8 + noise(x * 0.07, z * 0.07) * 2;
  const inCanyon = z > CANYON.from - 30 && z < CANYON.to + 30 ? smooth(CANYON.half, CANYON.wall, Math.abs(x - canyonX(z))) : 1;
  const r = Math.hypot(x - CRATER.x, z - CRATER.z), inCrater = smooth(CRATER.r, CRATER.wall, r);
  const k = Math.min(inCanyon, inCrater);
  let h = k * plateau;
  // (the floor: a little roll, none on the paths)
  h += (1 - k) * (noise(x * 0.15, z * 0.15) - 0.5) * 0.5 * smooth(3, 10, Math.abs(x - canyonX(z)) * (z > CANYON.from ? 1 : 3));
  const lk = 1 - smooth(-6, 1, lakeDist(x, z));
  h = h * (1 - lk) - 1.0 * lk;
  const sp = 1 - smooth(2.2, 4.5, spitDist(x, z));
  h = Math.max(h, -1.0 + 1.25 * sp);
  const dais = 1 - smooth(DAIS.r, DAIS.r + 4, Math.hypot(x - DAIS.x, z - DAIS.z));
  return Math.max(h, h + (DAIS.y - h) * dais); // (up to the dais's height, only on it: it held the lake's bed at 0)
}

export class Bloodlake {
  constructor({ engine }) {
    this.engine = engine;
    this.scene = new THREE.Scene();
    this.physics = new Physics();
    this.interactables = [];
    this.updaters = [];
    this.time = { value: 0 };
  }

  build() {
    const s = this.scene;
    s.fog = new THREE.FogExp2(0x45150c, 0.0052);
    s.environment = this.engine.envMap;
    s.environmentIntensity = 0.2;
    s.userData.exposure = 1.1;
    s.userData.far = 1600;
    s.userData.near = 0.1;
    this.sky = createSky('ysmault', 900);
    s.add(this.sky);
    const sunDir = this.sky.userData.uniforms.uSunDir.value;
    this.hemi = new THREE.HemisphereLight(0xa04a34, 0x2a0c08, 0.85);
    s.add(this.hemi);
    const sun = (this.sun = new THREE.DirectionalLight(0xff9a6a, 2.0));
    sun.position.copy(sunDir).multiplyScalar(160);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -50, right: 50, top: 50, bottom: -50, near: 1, far: 420 });
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.05;
    sun.shadow.radius = 3;
    s.add(sun, sun.target);
    this.smash = new Smash(this.physics, s);
    this.buildGround();
    this.buildWalls();
    this.buildLake();
    this.buildBattery();
    this.buildPosts();
    this.buildTrees();
    return this;
  }

  // the ground: one mesh of the heights, rust grit on the floors and dark rock up the walls (vertex colours over the
  // sand); its collider the same heights
  buildGround() {
    const sx = 300, sz = 520, cx = 0, cz = 110, nx = 150, nz = 260;
    const geo = new THREE.PlaneGeometry(sx, sz, nx, nz).rotateX(-Math.PI / 2).translate(cx, 0, cz);
    const P = geo.attributes.position, col = new Float32Array(P.count * 3);
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), z = P.getZ(i), y = bloodGround(x, z);
      P.setY(i, y);
      const sl = Math.hypot(bloodGround(x + 1, z) - y, bloodGround(x, z + 1) - y);
      const rock = smooth(0.45, 1.1, sl), patch = noise(x * 0.08, z * 0.08), wet = 1 - smooth(-1, 5, lakeDist(x, z));
      const g = [0.5 + patch * 0.1, 0.22 + patch * 0.05, 0.15], rk = [0.3, 0.14, 0.11], bl = [0.22, 0.03, 0.02];
      for (let k = 0; k < 3; k++) col[i * 3 + k] = (g[k] * (1 - rock) + rk[k] * rock) * (1 - wet) + bl[k] * wet;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.computeVertexNormals();
    const mat = pbrMaterial('gravelly_sand', { repeat: [90, 150] });
    mat.vertexColors = true;
    const ground = (this.ground = new THREE.Mesh(geo, mat));
    ground.receiveShadow = true;
    this.scene.add(ground);
    this.physics.fixedHeights(sx - 4, sz - 4, 148, 258, (x, z) => bloodGround(x, z), cx, cz);
  }

  // rock faces along the canyon's walls and round the crater's, so the walls read as cliffs, not a smooth slope
  buildWalls() {
    if (!hasProp('mountainside')) return;
    let mat = null;
    const place = (x, z, yaw, sc, sy) => {
      const o = prop('mountainside', { ownMaterials: !mat });
      o.traverse((m) => { if (!m.isMesh) return; if (!mat) { mat = hueTo(m.material, 0xb04a34, { k: 0.8, gain: 1.15 }); } m.material = mat; m.castShadow = m.receiveShadow = true; });
      o.scale.set(sc, sy, sc);
      o.position.set(x, bloodGround(x, z) - sy * 6, z);
      o.rotation.y = yaw;
      this.scene.add(o);
      this.smash.solid(o, { stuff: 'stone', mesh: true });
    };
    // (the canyon: both walls, every 22 m, their faces to the floor)
    for (let z = CANYON.from + 6; z < CANYON.to; z += 20 + rnd() * 6) {
      for (const side of [-1, 1]) {
        const x = canyonX(z) + side * (CANYON.half + 6 + rnd() * 3), dx = canyonX(z + 1) - canyonX(z - 1);
        place(x, z, Math.atan2(-side, dx) + (rnd() - 0.5) * 0.5, 2.2 + rnd() * 0.8, 3 + rnd() * 1.2);
      }
    }
    // (the crater: round its wall, but for where the canyon comes in)
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2 + rnd() * 0.1, r = CRATER.r + 9;
      const x = CRATER.x + Math.sin(a) * r, z = CRATER.z + Math.cos(a) * r;
      if (Math.abs(x - canyonX(z)) < CANYON.wall && z > CANYON.from - 20) continue;
      place(x, z, a + Math.PI + (rnd() - 0.5) * 0.4, 2.4 + rnd() * 1, 3.2 + rnd() * 1.4);
    }
  }

  // The lake of blood: a surface of thick dark red, slow currents and a crust that gathers and breaks, a sheen of the sky
  // where it's smooth, a dull glow up from deep in it
  buildLake() {
    const u = { uTime: this.time, uSky: { value: new THREE.Color(0.7, 0.16, 0.1) }, uBat: { value: V(BATTERY_AT.x, 27, BATTERY_AT.z) } };
    const mat = new THREE.ShaderMaterial({
      uniforms: { ...u, ...THREE.UniformsLib.fog },
      fog: true,
      vertexShader: /* glsl */`
        #include <fog_pars_vertex>
        varying vec3 vW;
        void main() {
          vec4 w = modelMatrix * vec4(position, 1.0);
          vW = w.xyz;
          vec4 mvPosition = viewMatrix * w;
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */`
        uniform float uTime; uniform vec3 uSky, uBat;
        varying vec3 vW;
        #include <fog_pars_fragment>
        float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + vec2(1.0, 1.0)), f.x), f.y); }
        float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * n(p); p = p * 2.07 + 3.1; a *= 0.5; } return s; }
        void main() {
          vec2 p = vW.xz * 0.11;
          vec2 flow = vec2(fbm(p * 0.6 + uTime * 0.02), fbm(p * 0.6 - uTime * 0.017 + 4.0));
          float c = fbm(p + flow * 1.6 - uTime * 0.01);
          float crust = smoothstep(0.55, 0.72, c); // (the skin it forms, darker and duller)
          float vein = 1.0 - smoothstep(0.0, 0.05, abs(fbm(p * 1.7 + flow) - 0.5)); // (fresh blood showing through it)
          vec3 deep = vec3(0.075, 0.004, 0.003), fresh = vec3(0.3, 0.012, 0.008);
          vec3 col = mix(mix(deep, fresh, 0.35 + 0.4 * c), deep * 0.6, crust);
          col += vec3(0.9, 0.04, 0.02) * vein * (1.0 - crust) * 0.3;
          // the sky's sheen where it's smooth, at a low angle
          vec3 v = normalize(cameraPosition - vW);
          float fr = 0.08 + 0.92 * pow(1.0 - clamp(v.y, 0.0, 1.0), 4.0);
          col += uSky * fr * 0.22 * (1.0 - crust);
          // (the battery's light on it: a glint toward it)
          vec3 toB = normalize(uBat - vW);
          vec3 r = reflect(-v, vec3(0.0, 1.0, 0.0));
          col += vec3(1.6, 0.18, 0.08) * pow(max(dot(r, toB), 0.0), 18.0) * (1.0 - crust) * 0.8;
          gl_FragColor = vec4(col, 1.0);
          #include <fog_fragment>
        }`,
    });
    const geo = new THREE.CircleGeometry(1, 96).rotateX(-Math.PI / 2).scale(LAKE.rx + 2, 1, LAKE.rz + 2);
    const lake = new THREE.Mesh(geo, mat);
    lake.position.set(LAKE.x, LAKE.y, LAKE.z);
    this.scene.add(lake);
    this.lake = lake;
  }

  // The Red Lanterns' Central Power Battery: a bulbous globe of glossy red on a squat foot, gyre bands round it, a
  // round lens on its front with the Red Lanterns' symbol lit in it, a handle ring on top; its light over the lake
  buildBattery() {
    const g = (this.battery = new THREE.Group());
    g.position.copy(BATTERY_AT).setY(DAIS.y);
    const red = new THREE.MeshStandardMaterial({ color: 0x6a0605, roughness: 0.22, metalness: 0.35, emissive: 0x220101 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x1a0302, roughness: 0.4, metalness: 0.5 });
    const add = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
    // the foot: stepped, flaring out to the dais
    add(new THREE.LatheGeometry([[0, 0], [14, 0], [13.2, 1.6], [10.4, 3], [8, 6.5], [6.2, 11], [0, 11]].map(([r, y]) => new THREE.Vector2(r, y)), 56), dark);
    // the globe, lobed: a sphere with a ripple round it (six swellings) and a little flattened
    const globe = new THREE.SphereGeometry(GLOBE_R, 72, 48);
    const P = globe.attributes.position;
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i), a = Math.atan2(x, z), lat = y / GLOBE_R;
      const k = 1 + 0.045 * Math.cos(a * 6) * (1 - lat * lat) + 0.02 * Math.sin(lat * 9);
      P.setXYZ(i, x * k, y * 0.94, z * k);
    }
    globe.computeVertexNormals();
    add(globe, red, 0, GLOBE_Y, 0);
    // the gyre bands round it, like the comics' rings
    for (const [rx, ry, rz] of [[0, 0, 0.35], [0, 0.9, -0.5], [Math.PI / 2, 0.4, 0]]) {
      const b = add(new THREE.TorusGeometry(GLOBE_R + 1.6, 0.62, 10, 112), dark, 0, GLOBE_Y, 0);
      b.rotation.set(rx, ry, rz);
    }
    // its lens: a disc on its south face, the symbol lit in it
    const lensMat = new THREE.MeshBasicMaterial({ map: symbolTexture('red', 'face'), color: new THREE.Color(1.7, 0.5, 0.4), fog: false });
    const lens = new THREE.Mesh(new THREE.CircleGeometry(10, 64), lensMat);
    lens.position.set(0, GLOBE_Y, GLOBE_R * 1.04 - 0.6);
    lens.rotation.z = -Math.PI / 2; // (the face's map is turned for a ring's: turned back)
    g.add(lens);
    add(new THREE.TorusGeometry(10.4, 0.8, 12, 80), dark, 0, GLOBE_Y, GLOBE_R * 1.04 - 0.6);
    // the handle ring over it
    add(new THREE.CylinderGeometry(2.4, 3.6, 3.5, 24), dark, 0, GLOBE_Y + GLOBE_R * 0.94 + 1.2, 0);
    add(new THREE.TorusGeometry(6.2, 1.0, 12, 48), red, 0, GLOBE_Y + GLOBE_R * 0.94 + 9.2, 0);
    this.scene.add(g);
    this.lensAt = V(g.position.x, g.position.y + GLOBE_Y, g.position.z + GLOBE_R);
    // its light: a lamp over the lake (with a falloff) and the glow off the lens
    const lamp = (this.lamp = new THREE.PointLight(0xff2a14, 110, 150, 1.3));
    lamp.position.copy(this.lensAt).add(V(0, 0, 8));
    this.scene.add(lamp);
    const glow = glowTexture('rgba(255,255,255,1)', 'rgba(255,60,30,0.35)');
    for (const [sc, op] of [[40, 0.35], [110, 0.12]]) {
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: new THREE.Color(1.6, 0.2, 0.08), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: op, fog: false }));
      halo.scale.setScalar(sc);
      halo.position.copy(this.lensAt).add(V(0, 0, 1));
      this.scene.add(halo);
    }
    // (nothing of it to walk or fly through)
    const Pp = this.physics, at = g.position;
    Pp.fixedBox(V(at.x, at.y + 5.5, at.z), V(9, 5.5, 9));
    Pp.fixedCollider(RAPIER.ColliderDesc.ball(GLOBE_R), { x: at.x, y: at.y + GLOBE_Y, z: at.z });
  }

  // The forked posts round the battery (a red pillar splitting into two arms, as the Red Lanterns' symbol's bars), one
  // on the spit for Sinestro; each solid
  buildPosts() {
    const mat = new THREE.MeshStandardMaterial({ color: 0x5a0605, roughness: 0.3, metalness: 0.3, emissive: 0x1a0101 });
    this.posts = [];
    // (`arm`: the fork's arms' length; `thin`: a prisoner's post, short and slim, its fork at a hung man's wrists, his back
    // to its trunk and his legs hanging clear of it: at the Reds' posts' girth they hung inside it)
    const make = (foot, yaw, h = 10, arm = 3.6, thin = false) => {
      const g = new THREE.Group();
      g.position.copy(foot).setY(bloodGround(foot.x, foot.z) - 0.2);
      g.rotation.y = yaw;
      const [rTop, rFoot, aTip, aRoot] = thin ? [0.17, 0.27, 0.1, 0.17] : [0.45, 0.75, 0.22, 0.4];
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rFoot, h, 12).translate(0, h / 2, 0), mat);
      g.add(trunk);
      const arms = [];
      for (const s of [-1, 1]) {
        const a = new THREE.Mesh(new THREE.CylinderGeometry(aTip, aRoot, arm, 10).translate(0, arm / 2, 0), mat);
        a.position.set(0, h - 0.2, 0);
        a.rotation.z = s * 0.62;
        g.add(a);
        arms.push(a);
      }
      g.traverse((m) => { if (m.isMesh) { m.castShadow = m.receiveShadow = true; } });
      this.scene.add(g);
      this.physics.fixedBox(V(g.position.x, g.position.y + h / 2, g.position.z), V(rFoot * 0.8, h / 2, rFoot * 0.8));
      g.updateMatrixWorld(true);
      // the arms' ends, where a prisoner's wrists are bound (on their fronts), and the fork's top, where a Red crouches;
      // `out`, how far before the trunk a hung man's body is (his back to it)
      const side = Math.sin(0.62) * (arm - 0.15), fwd = aTip + 0.06;
      const tip = (s) => g.localToWorld(V(-s * side, h - 0.2 + Math.cos(0.62) * (arm - 0.15), fwd));
      const post = { group: g, foot: g.position.clone(), yaw, h, top: g.localToWorld(V(0, h + 0.6, 0)), tipL: tip(-1), tipR: tip(1), front: V(Math.sin(yaw), 0, Math.cos(yaw)), side, fwd, out: rTop + 0.2 };
      this.posts.push(post);
      return post;
    };
    for (const p of POSTS) make(p, Math.atan2(p.x - BATTERY_AT.x, p.z - BATTERY_AT.z));
    // (the prisoners': short, a hung man's wrists at its arms' ends; facing out over the lake)
    this.sinestroPost = make(SINESTRO_POST, Math.atan2(LAKE.x - SINESTRO_POST.x, LAKE.z + 20 - SINESTRO_POST.z), 2.1, 1.25, true);
    this.halPost = make(HAL_POST, Math.PI / 2 - HAL_A, 2.1, 1.25, true); // (facing straight out from the battery)
  }

  // Dead trees over the crater's floor and up the canyon, blackened; fallen trunks and dry branches among them
  buildTrees() {
    const s = this.scene, cache = new Map();
    const black = (m) => cache.get(m) ?? cache.set(m, (() => { const c = m.clone(); c.color.setRGB(1, 1, 1); c.userData.srcMat = m.name; return hueTo(c, 0x4a2620, { k: 0.85, gain: 1.6 }); })()).get(m);
    const place = (name, x, z, sc, yaw, tilt = 0) => {
      if (!hasProp(name)) return null;
      const o = prop(name);
      o.traverse((m) => { if (m.isMesh) { m.userData.srcMat = m.material.name; m.material = black(m.material); m.castShadow = true; m.receiveShadow = true; } });
      o.scale.setScalar(sc);
      o.position.set(x, bloodGround(x, z) - 0.1 * sc, z);
      o.rotation.set(tilt, yaw, 0);
      s.add(o);
      return o;
    };
    const clear = (x, z) => lakeDist(x, z) > 4 && Math.hypot(x - DAIS.x, z - DAIS.z) > DAIS.r + 5 && Math.hypot(x - SINESTRO_POST.x, z - SINESTRO_POST.z) > 6;
    for (let i = 0, n = 0; i < 200 && n < 30; i++) {
      let x, z;
      if (i % 3 === 0) { z = CANYON.from + rnd() * (CANYON.to - CANYON.from - 20); x = canyonX(z) + (rnd() - 0.5) * CANYON.half * 1.6; }
      else { const a = rnd() * Math.PI * 2, r = 30 + rnd() * (CRATER.r - 36); x = CRATER.x + Math.sin(a) * r; z = CRATER.z + Math.cos(a) * r; }
      if (!clear(x, z) || Math.abs(x - canyonX(z)) < 3.5 && z > CANYON.from) continue;
      // (most the quiver trees with their rosettes taken off, branching, dead; some bare trunks)
      const kind = n % 4 === 3 ? 'dead_trunk' : n % 2 ? 'quiver_tree' : 'quiver_tree_b';
      const sc = kind === 'dead_trunk' ? 3.2 + rnd() * 1.6 : kind === 'quiver_tree' ? 3.4 + rnd() * 1.6 : 4.2 + rnd() * 2;
      const o = place(kind, x, z, sc, rnd() * 6.28, (rnd() - 0.5) * 0.12);
      if (!o) continue;
      if (kind === 'dead_trunk') o.scale.set(sc * 1.8, sc, sc * 1.8);
      o.traverse((m) => { if (m.isMesh && /leaf/i.test(m.userData.srcMat ?? '')) m.visible = false; });
      const w = (kind === 'dead_trunk' ? 0.11 * 1.8 : 0.22) * sc, hh = (kind === 'quiver_tree' ? 1.9 : kind === 'dead_trunk' ? 1.9 : 1.0) * sc;
      this.smash.add(o, { kind: 'solid', shrink: 1, stuff: 'wood', glass: false, box: new THREE.Box3(V(-w, 0, -w), V(w, hh, w)) });
      n++;
    }
    for (let i = 0; i < 9; i++) {
      const a = rnd() * Math.PI * 2, r = 30 + rnd() * 50, x = CRATER.x + Math.sin(a) * r, z = CRATER.z + Math.cos(a) * r;
      if (!clear(x, z)) continue;
      const o = place('fallen_trunk', x, z, 1 + rnd() * 0.6, rnd() * 6.28);
      if (o) this.smash.solid(o, { stuff: 'wood', mesh: true });
    }
    for (let i = 0; i < 14; i++) {
      const a = rnd() * Math.PI * 2, r = 26 + rnd() * 60, x = CRATER.x + Math.sin(a) * r, z = CRATER.z + Math.cos(a) * r;
      if (!clear(x, z)) continue;
      const o = place('dry_branches', x, z, 1.2 + rnd() * 1.2, rnd() * 6.28);
      if (o) this.smash.solid(o, { stuff: 'wood' });
    }
  }

  interact(def) {
    const it = { radius: 1.6, key: 'E', enabled: true, ...def };
    this.interactables.push(it);
    return it;
  }

  airBounds() {
    return { ground: bloodGround, floor: bloodGround, canLand: () => true, center: V(0, 0, 120), radius: 320, ceiling: 140, water: -100 };
  }

  update(dt, t, camera, renderer) {
    this.time.value = t;
    this.physics.step(dt);
    this.smash.update(dt, t, camera, renderer);
    this.sky.position.copy(camera.position);
    this.sky.userData.uniforms.uTime.value = t;
    this.lamp.intensity = 110 * (0.9 + 0.1 * Math.sin(t * 1.7) * Math.sin(t * 0.6));
    for (const u of this.updaters) u(dt, t);
  }

  dispose() {
    this.physics.dispose();
    this.scene.traverse((o) => { if (o.isMesh || o.isPoints || o.isSprite) o.geometry?.dispose?.(); });
  }
}
