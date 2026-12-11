import * as THREE from 'three';
import { wait, waitFor, tween, ease, onFrame } from '../engine/Time.js';
import { whiteSuit, createHal, JAW } from '../characters/Characters.js';
import { createEntity, ENTITY } from '../characters/Entity.js';
import { still, POSES, makePose } from '../characters/Poses.js';
import { sapFlight } from '../enemies/StarSapphire.js';
import { Particles } from '../fx/Particles.js';
import { glowTexture } from '../fx/Textures.js';
import { createShaft } from '../fx/GreenLight.js';
import { constructInfo } from '../powers/Constructs.js';
import { STREET_Z } from '../scenes/HandHouse.js';
import { isleSdf } from '../scenes/Island.js';
import { landFx, seize, ARCH } from './Rising.js';
import { Breach } from '../fx/Breach.js';
import { drawBlackLanternSymbol } from '../characters/Characters.js';
import { NK } from './Nekron.js';
import RAPIER from '@dimforge/rapier3d-compat';

// Part Ten's tenth chapter (`entity`, mixed into story/Night.js; methods and state `et`), Act Three's second: the Hand
// family's street, as Nekron's coming leaves it (story/Nekron.js's set and figures, `nk`). The comics' (Blackest Night #7):
// the leaders' lights through Nekron for nothing; a Guardian killed by him (unnamed there: Scar, here, is ours); the
// Entity, the first light, life, hidden in a tear at the Earth's heart, torn up out of it; Nekron's scythe in it; Sinestro
// takes its light and becomes the White Lantern, and it leaves him for Hal. Ours: the street, the fight at the chrysalis
// (the dead tearing at it, `et.post`), the staging, every word. The Entity is the user's model (characters/Entity.js).
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const yawTo = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
const { HAL_AT, NEK_AT, SPOTS, BATTERY, HOUSE, SCAR_AT } = NK;
const TEAR = V(2.4, 0, STREET_Z - 1.4); // where his scythe opens the street: between him and us
const COCOON = TEAR.clone().add(V(0, 0.9, 0)); // (the chrysalis's foot, hung over the tear; it's 2.6 m)
const COCOON_MID = COCOON.clone().add(V(0, ENTITY.chrysalis * 0.5, 0));
const ENTITY_AT = TEAR.clone().add(V(0, 0.7, 0)); // (the winged form's foot, over it; 3.3 m)
const NEK_STAB = TEAR.clone().add(V(3.2, 0, 0.9)); // (where he stands to stab it, and is left standing)
export const ET = { TEAR, COCOON_MID, ENTITY_AT, NEK_STAB };
const FIGHT = { time: 70, need: 10, floor: 22, keep: 0.28 };
// (where the street's dead stand at his word: round the tear's far side and its ends, clear of ours and of the rubble)
const DEAD_AT = [V(-7, 0, 4.5), V(-11.5, 0, 8.5), V(11, 0, 4), V(14.5, 0, 8), V(-3, 0, 2.6), V(7.5, 0, 2.2), V(-15, 0, 12.5), V(17, 0, 12.5)];
// (its light kept under the bloom's white-out: the crack, the lamp over it, the column, the halo, the figures' own glow)
const LIGHT = { lamp: 2.6, beam: 0.09, halo: 0.16, glow: 0.5 };
const _a = V(0, 0, 0);
// (the ring her blood draws, hung over the street before him: the tear opens in it; and where his power holds her)
const SIGIL = TEAR.clone().add(V(0, 5.4, 0)), SIGIL_R = 2.3;
const FACING = yawTo(TEAR, HAL_AT);
const SCAR_HANG = NEK_AT.clone().add(V(-2.2, 2.0, 2.0));
const BREACH = { h: 9, w: 4.4, depth: 26 };
const DRAG = { time: 18, near: 7.0 };
// (the two of them in the island's sky once they've grown: far off and enormous)
const GIANT = { nek: { at: V(1000, -900, -2300), scale: 1250 }, ent: { at: V(-1100, -700, -2300), scale: 960 } };
export const ET_GIANT = GIANT;

export const EntityChapter = {
  async buildEntity(stage) {
    if (!this.nk) await this.buildNekron(stage);
    stage('entity', 0);
    await this.etFor();
    stage('entity', 1);
    await this.warmUp(this.nk.z.scene, null, [this.nk.z.scene], (k) => stage('shaders', k), { near: TEAR, radius: 40 });
  },

  async etFor() {
    if (this.et) return this.et;
    const nk = this.nk, street = nk.street, scene = street.scene, { engine } = this;
    const et = (this.et = { E: await createEntity() });
    const E = et.E;
    if (E) {
      E.entity.visible = E.chrysalis.visible = false;
      scene.add(E.entity, E.chrysalis);
    }
    // his suit ready for the white (its shader compiled now, behind the loading; nothing changes till `setWhite`). Made as
    // `putOnSuit` makes it, not put on: the ring isn't made yet when a checkpoint's `prepare` builds this
    this.suit ??= createHal(this.assets.characters.lantern, { glow: 1.4, jaw: JAW.lantern });
    et.setWhite = this.suit ? whiteSuit(this.suit) : null;
    et.setWhite?.(0);
    // the tear in the street: a rift in the asphalt along a wandering line, wide in its middle; its broken lips dark, a glow
    // that fades to its edges and a hot core down it (ribbons along the line, each its own width)
    const N = 30, L = 8.5, line = [];
    for (let i = 0; i <= N; i++) {
      const k = i / N, x = -L / 2 + L * k;
      const z = 0.22 * Math.sin(k * 9.3 + 0.6) + 0.12 * Math.sin(k * 23.7) + 0.05 * Math.sin(k * 61.0);
      const w = (0.05 + 0.5 * Math.pow(Math.sin(Math.PI * k), 0.75)) * (0.8 + 0.2 * Math.sin(k * 37.1) + 0.08 * Math.sin(k * 91.3));
      line.push({ x, z, w });
    }
    const ribbon = (wide, centre, edge, jag = 0) => {
      const pos = [], col = [], idx = [];
      line.forEach((q, i) => {
        const nx = i < N ? line[i + 1].x - q.x : q.x - line[i - 1].x, nz = i < N ? line[i + 1].z - q.z : q.z - line[i - 1].z, l = Math.hypot(nx, nz);
        const px = -nz / l, pz = nx / l, w = wide(q.w);
        const jl = 1 + jag * Math.sin(i * 7.7 + 1.3), jr = 1 + jag * Math.sin(i * 5.3 + 4.1);
        pos.push(q.x + px * w * jl, 0, q.z + pz * w * jl, q.x, 0, q.z, q.x - px * w * jr, 0, q.z - pz * w * jr);
        col.push(...edge, ...centre, ...edge);
        if (i < N) { const b = i * 3; idx.push(b, b + 3, b + 1, b + 1, b + 3, b + 4, b + 1, b + 4, b + 2, b + 2, b + 4, b + 5); }
      });
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      return g;
    };
    const crack = new THREE.Group();
    const lips = new THREE.Mesh(ribbon((w) => w + 0.32, [0.07, 0.07, 0.075], [0.16, 0.16, 0.17], 0.45), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }));
    const add = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true, side: THREE.DoubleSide };
    const glow = new THREE.Mesh(ribbon((w) => w * 1.15, [0.36, 0.4, 0.52], [0, 0, 0], 0.2), new THREE.MeshBasicMaterial(add));
    const lit = new THREE.Mesh(ribbon((w) => w * 0.26, [0.78, 0.82, 0.95], [0.22, 0.24, 0.32], 0.3), new THREE.MeshBasicMaterial(add));
    lips.position.y = 0.022; glow.position.y = 0.03; lit.position.y = 0.036;
    lips.receiveShadow = true;
    glow.renderOrder = 2; lit.renderOrder = 3;
    crack.add(lips, glow, lit);
    crack.position.copy(TEAR);
    crack.rotation.y = 0.18;
    crack.scale.set(0.001, 1, 1);
    crack.visible = false;
    scene.add(crack);
    et.crack = crack;
    // (its light: lamps made now, at nothing, so none is added later)
    et.light = new THREE.PointLight(0xe8eeff, 0, 20, 1.8);
    et.light.position.copy(TEAR).add(V(0, 2.8, 2.2)); // (before it and over it: under the chrysalis it burned the street white)
    et.halLight = new THREE.PointLight(0xe8eeff, 0, 8, 2);
    et.sinLight = new THREE.PointLight(0xffd24a, 0, 7, 2); // (his ring's, white while the Entity's in him)
    scene.add(et.light, et.halLight, et.sinLight);
    // (one thin column of it up into the sky; a camera inside a column sees its walls all round and the frame washes out)
    et.beams = [0].map(() => { const s = createShaft({ from: V(0, 0, 0), to: V(0, 1, 0), radiusFrom: 0.3, radiusTo: 0.9, color: new THREE.Color(0.7, 0.74, 0.85) }); s.visible = false; s.frustumCulled = false; s.position.copy(TEAR); s.scale.set(1, 40, 1); scene.add(s); return s; });
    et.stream = this.kpBeam(street, new THREE.Color(1.3, 1.35, 1.6));
    et.beamsAt = ['will', 'fear', 'love', 'indigo', 'hope'].map((k, i) => this.kpBeam(street, [new THREE.Color(0.3, 1.5, 0.55), new THREE.Color(1.6, 1.15, 0.2), new THREE.Color(0.9, 0.3, 1.5), new THREE.Color(0.55, 0.4, 1.6), new THREE.Color(0.35, 0.7, 1.6)][i]));
    et.halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,255,255,1)', 'rgba(220,230,255,0.3)'), color: new THREE.Color(1.1, 1.15, 1.3), blending: THREE.AdditiveBlending, transparent: true, opacity: 0, depthWrite: false }));
    et.halo.scale.setScalar(4.5);
    scene.add(et.halo);
    et.motes = new Particles(900, { additive: true, drag: 0.5, turbulence: 0.7, gravity: -0.6 });
    scene.add(et.motes.points);
    // her blood's ring and streams; the tear into the Entity's hiding place (fx/Breach.js), a second chrysalis in it, and
    // his chains on both sides of it
    et.blood = this.etBloodFx(scene);
    et.breach = new Breach(engine, { at: SIGIL.clone().sub(V(0, BREACH.h * 0.55, 0)), facing: FACING, h: BREACH.h, w: BREACH.w, depth: BREACH.depth }).addTo(scene);
    nk.field.keep = new THREE.Vector4(SIGIL.x, SIGIL.y, SIGIL.z, 0); // (the tear's other place keeps its own colour: set when it opens)
    const E2 = await createEntity();
    if (E2) {
      et.E2 = E2;
      const pc = (et.pocketC = E2.chrysalis);
      pc.position.copy(et.breach.deep).sub(V(0, ENTITY.chrysalis * 0.5, 0));
      E2.glow(LIGHT.glow * 1.3);
      pc.scale.setScalar(1.5); // (deep in, small: half again its size so it reads as what's in there)
      et.breach.pocket.add(pc);
    }
    et.chains = [0, 1].map((i) => this.etChain(scene, i));
    et.pchains = [0, 1].map((i) => this.etChain(et.breach.pocket, i + 2));
    // the chrysalis as the dead's post: they hang at its sides and tear at it (FearCorps' breakers)
    // (a breaker hangs 1.3 m and its hips under the point it tears at, the seal's way: here the point is on the cage at
    // hand height, so it stands at the cage with its hands on it; further out, the ball held them off it for good)
    // (no column or platform of its own: FearCorps' `keep` pushes every goal out of a tower's column by 3 m, so the dead never
    // reached the cage; `top` and `col` set where its tests never match)
    et.post = { name: 'The Entity', x: COCOON_MID.x, z: COCOON_MID.z, top: -100, w: 0, col: { r: 0, top: -200 }, integrity: 1, wreckers: 0, down: false, reach: 0, drain: 1.8, // (each one tearing, 1/72 of it a second: five at it, left alone, take it to its floor in 10 s)
     
      anchor: (k, a, out = V(0, 0, 0)) => out.set(COCOON_MID.x + Math.sin(a) * 1.3, COCOON_MID.y + 0.3 + (k - 0.5) * 0.5, COCOON_MID.z + Math.cos(a) * 1.3) };
    // (the chrysalis is solid while it hangs there: a ball, so nothing flies into its light)
    et.solid = (on) => {
      const ph = street.physics;
      if (on && !et.body) et.body = ph.fixedCollider(RAPIER.ColliderDesc.ball(1.2), COCOON_MID);
      if (!on && et.body) { ph.world.removeRigidBody(et.body); et.body = null; }
    };
    let t = 0;
    street.updaters.push((dt) => {
      if (!this.etActive && !this.vsActive && !this.wtActive) return;
      t += dt;
      E?.update(dt);
      et.E2?.update(dt);
      et.breach.update(dt, engine.camera);
      et.blood.update(dt);
      et.motes.update(dt, t, engine.camera, engine.renderer);
      for (const b of et.beams) if (b.visible) {
        b.userData.uniforms.uTime.value = t;
        const c = engine.camera.position, off = Math.hypot(c.x - b.position.x, c.z - b.position.z);
        b.userData.uniforms.uOpacity.value = (et.beamK ?? 0) * LIGHT.beam * THREE.MathUtils.smoothstep(off, 2.5, 6);
      }
      if (et.halo.material.opacity > 0 && et.haloAt) et.halo.position.copy(et.haloAt());
      if (E?.chrysalis.visible) { E.chrysalis.rotation.y += dt * 0.12; }
      if (et.sinLight.intensity > 0 && nk.sin) et.sinLight.position.copy(nk.sin.ring.getWorldPosition(_a)).add(V(0, 0.35, 0.25));
      if (et.halLight.intensity > 0) et.halLight.position.copy(this.player.rig.bonePosition('chest', V(0, 0, 0))).add(V(0, 0.4, 0.8));
      if (Math.random() < (et.light.intensity > 0 ? 0.6 : 0)) et.motes.emit(2, (q, v) => { q[0] = TEAR.x + (Math.random() - 0.5) * 7; q[1] = 0.1; q[2] = TEAR.z + (Math.random() - 0.5) * 1.2; v[0] = (Math.random() - 0.5) * 0.4; v[1] = 1.5 + Math.random() * 2.5; v[2] = (Math.random() - 0.5) * 0.4; }, { life: 1.8, size: [0.09, 0], color: [[1.3, 1.35, 1.6, 1], [0.5, 0.55, 0.8, 0]] });
    });
    return et;
  },

  // Scar's blood: streams of it up out of her, dark things in them, into a ring that writes itself in the air as it fills
  // (the Guardians' glyphs round it, the Black Lanterns' mark in it: her kind's blood, his sign). Lit by nothing but its own
  // faint red and a wet sheen, so it reads at night as blood, not light.
  // one of his chains: black links of his dark, a faint violet round them, from `from` to `to` (`span(from, to, k)`, k 0 hides
  // it); taut, they shiver as he hauls
  etChain(scene, seed = 0) {
    const MAX = 220, PITCH = 0.2;
    const geo = new THREE.TorusGeometry(0.075, 0.021, 6, 14).scale(1, 1.5, 1);
    const mat = new THREE.MeshStandardMaterial({ color: 0x0c0a10, metalness: 0.85, roughness: 0.32, emissive: new THREE.Color(0.16, 0.08, 0.32), emissiveIntensity: 0.7 });
    const links = new THREE.InstancedMesh(geo, mat, MAX);
    links.count = 0;
    links.frustumCulled = false;
    links.castShadow = false;
    const sheen = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 1, 10, 1, true).translate(0, 0.5, 0).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.32, 0.18, 0.66), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    sheen.frustumCulled = false;
    sheen.visible = false;
    scene.add(links, sheen);
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), P = V(0, 0, 0), S = V(1, 1, 1), Y = V(0, 1, 0), d = V(0, 0, 0), side = V(0, 0, 0);
    let t = seed * 1.7;
    return {
      links,
      span: (from, to, k) => {
        t += 1 / 60;
        if (!(k > 0)) { links.count = 0; sheen.visible = false; return; }
        d.subVectors(to, from);
        const len = d.length();
        if (len < 1e-3) { links.count = 0; sheen.visible = false; return; }
        d.divideScalar(len);
        Q.setFromUnitVectors(Y, d);
        side.set(d.z, 0, -d.x);
        if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
        side.normalize();
        const n = Math.min(MAX, Math.floor(len / PITCH));
        for (let i = 0; i < n; i++) {
          const u = (i + 0.5) / n;
          // (taut, a shiver along it, most in its middle)
          const shake = 0.018 * Math.sin(u * Math.PI) * Math.sin(t * 37 + i * 0.9);
          P.copy(from).addScaledVector(d, (i + 0.5) * (len / n)).addScaledVector(side, shake);
          Q2.setFromAxisAngle(Y, (i % 2) * Math.PI / 2 + 0.1 * Math.sin(i * 1.3));
          M.compose(P, Q.clone().multiply(Q2), S.setScalar(Math.min(1, k)));
          links.setMatrixAt(i, M);
        }
        links.count = n;
        links.instanceMatrix.needsUpdate = true;
        sheen.visible = true;
        sheen.position.copy(from);
        sheen.lookAt(to);
        sheen.scale.set(1, 1, len);
        sheen.material.opacity = 0.22 * Math.min(1, k);
      },
    };
  },

  etBloodFx(scene) {
    const bl = { meshes: [], lumpsM: [], curves: [], time: { value: 0 } };
    const f = V(Math.sin(FACING), 0, Math.cos(FACING)), right = V(f.z, 0, -f.x);
    bl.ringPoints = () => [0, 1, 2, 3, 4, 5].map((i) => { const a = (i / 6) * Math.PI * 2 + 0.3; return SIGIL.clone().addScaledVector(right, Math.cos(a) * SIGIL_R).add(V(0, Math.sin(a) * SIGIL_R, 0)); });
    const mat = new THREE.ShaderMaterial({
      uniforms: { uProg: { value: 0 }, uTail: { value: 0 }, uTime: bl.time, uFade: { value: 0 } },
      transparent: true, depthWrite: true,
      vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv = uv; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
      fragmentShader: /* glsl */ `
        uniform float uProg, uTail, uTime, uFade; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
        void main() {
          if (vUv.x > uProg || vUv.x < uTail) discard;
          float rim = pow(1.0 - abs(dot(vN, vV)), 2.5);
          float pulse = 0.5 + 0.5 * sin(vUv.x * 40.0 - uTime * 9.0);
          vec3 c = vec3(0.12, 0.003, 0.005) + vec3(0.42, 0.02, 0.02) * rim + vec3(0.2, 0.006, 0.008) * pulse;
          float spec = pow(max(0.0, dot(reflect(-vV, vN), normalize(vec3(0.3, 0.9, 0.3)))), 32.0);
          c += vec3(0.3, 0.07, 0.06) * spec;
          gl_FragColor = vec4(c, 1.0 - uFade);
        }`,
    });
    const lumpMat = new THREE.MeshStandardMaterial({ color: 0x2e0306, roughness: 0.22, metalness: 0.0, emissive: 0x120001 });
    // the ring: drawn on a canvas once (two circles, the glyphs between them, the mark inside), written round as it fills
    const cv = document.createElement('canvas');
    cv.width = cv.height = 1024;
    const g = cv.getContext('2d');
    g.clearRect(0, 0, 1024, 1024);
    g.strokeStyle = g.fillStyle = '#fff';
    g.lineCap = 'round';
    const C = 512;
    for (const [rr, w] of [[480, 16], [452, 6], [330, 10], [312, 4]]) { g.lineWidth = w; g.beginPath(); g.arc(C, C, rr, 0, Math.PI * 2); g.stroke(); }
    let sd = 7; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2, cx = C + Math.cos(a) * 392, cy = C + Math.sin(a) * 392;
      g.save(); g.translate(cx, cy); g.rotate(a + Math.PI / 2); g.lineWidth = 7;
      for (let j = 0; j < 3; j++) { g.beginPath(); const x0 = (rnd() - 0.5) * 50, y0 = (rnd() - 0.5) * 50; g.moveTo(x0, y0); if (rnd() < 0.5) g.lineTo((rnd() - 0.5) * 60, (rnd() - 0.5) * 60); else g.arc(0, 0, 14 + rnd() * 18, rnd() * 6, rnd() * 6 + 2); g.stroke(); }
      g.beginPath(); g.arc((rnd() - 0.5) * 30, (rnd() - 0.5) * 30, 6, 0, Math.PI * 2); g.fill();
      g.restore();
    }
    drawBlackLanternSymbol(g, C, C, 250, '#fff');
    const tex = new THREE.CanvasTexture(cv);
    const sigil = new THREE.Mesh(new THREE.PlaneGeometry(SIGIL_R * 2.15, SIGIL_R * 2.15), new THREE.ShaderMaterial({
      uniforms: { uMap: { value: tex }, uReveal: { value: 0 }, uGlow: { value: 0 }, uFade: { value: 0 }, uTime: bl.time },
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap; uniform float uReveal, uGlow, uFade, uTime; varying vec2 vUv;
        void main() {
          vec2 d = vUv - 0.5;
          float a = fract(atan(d.y, d.x) / 6.2831853 + 0.75);
          float r = length(d) * 2.0;
          // (written round from the top as it fills, and the mark inside once the ring's closed)
          float shown = r > 0.6 ? step(a, uReveal) : smoothstep(0.85, 1.0, uReveal);
          float m = texture2D(uMap, vUv).r * shown;
          if (m < 0.02) discard;
          vec3 c = mix(vec3(0.16, 0.006, 0.008), vec3(0.5, 0.03, 0.03), 0.4 + 0.3 * sin(uTime * 2.0 + r * 9.0));
          c = mix(c, vec3(1.4, 0.35, 0.3), uGlow);
          gl_FragColor = vec4(c, m * (1.0 - uFade));
        }`,
    }));
    sigil.position.copy(SIGIL);
    sigil.rotation.y = FACING;
    sigil.visible = false;
    scene.add(sigil);
    bl.sigil = sigil;
    bl.build = () => {
      for (const m of bl.meshes) { m.removeFromParent(); m.geometry.dispose(); }
      bl.meshes = bl.curves.map((c, i) => { const m = new THREE.Mesh(new THREE.TubeGeometry(c, 64, 0.06 + (i % 3) * 0.018, 7, false), mat); scene.add(m); return m; });
      for (const l of bl.lumpsM) l.removeFromParent();
      bl.lumpsM = [0, 1, 2, 3, 4].map((i) => { const geo = new THREE.IcosahedronGeometry(0.06 + i * 0.016, 1); const p = geo.attributes.position; for (let j = 0; j < p.count; j++) { const k = 0.75 + Math.random() * 0.5; p.setXYZ(j, p.getX(j) * k, p.getY(j) * (0.7 + Math.random() * 0.4), p.getZ(j) * k); } geo.computeVertexNormals(); const m = new THREE.Mesh(geo, lumpMat); m.visible = false; scene.add(m); return m; });
      sigil.visible = true;
    };
    bl.flow = (prog, tail = 0) => { mat.uniforms.uProg.value = prog; mat.uniforms.uTail.value = tail; };
    bl.reveal = (k) => (sigil.material.uniforms.uReveal.value = k);
    bl.glow = (k) => (sigil.material.uniforms.uGlow.value = k);
    bl.fade = (k) => { sigil.material.uniforms.uFade.value = k; mat.uniforms.uFade.value = k; };
    bl.lumps = (k) => bl.lumpsM.forEach((m, i) => { const t = (k - 0.15 - i * 0.12) / 0.4; m.visible = t > 0 && t < 1 && bl.curves.length > 0; if (m.visible) { bl.curves[i % bl.curves.length].getPoint(Math.min(1, t), m.position); m.rotation.set(t * 5, t * 7, 0); m.scale.setScalar(t > 0.9 ? (1 - t) * 10 : 1); } });
    bl.hide = () => { sigil.visible = false; for (const m of [...bl.meshes, ...bl.lumpsM]) m.visible = false; };
    bl.update = (dt) => { bl.time.value += dt; };
    return bl;
  },

  // (started from its own checkpoint: the street as Nekron's coming left it)
  etSetup(nk) {
    const { player } = this;
    nk.street.house.visible = false;
    if (!nk.rubble.visible) { nk.rubble.visible = true; nk.solidRubble?.(); nk.street.physics.fixedBox(V(HOUSE.x, 3.5, HOUSE.z - 0.2), V(5.2, 3.5, 5.2)); }
    nk.battery.visible = true;
    nk.battery.position.copy(BATTERY.at);
    nk.batLight.position.copy(NK.LENS).add(V(0, -2, 4));
    nk.batLight.color.setRGB(0.85, 0.85, 1.0);
    nk.batLight.intensity = 5.7;
    const at = (o) => HAL_AT.clone().add(o);
    for (const k of ['sin', 'carol', 'indigo', 'walker', 'sayd']) { const c = nk[k]; if (!c) continue; if (c.member) this.kpBack(nk, c, null); const p = at(SPOTS[k === 'indigo' ? 'ig' : k]); c.holder.visible = true; c.place(p, yawTo(p, NEK_AT)); c.anim.play(c.loco, 0); }
    if (nk.larf?.member) this.kpBack(nk, nk.larf, null);
    if (nk.atro?.member) this.kpBackAtro(nk, nk.atro);
    if (nk.larf) { const p = at(SPOTS.larf); nk.larf.holder.visible = true; nk.larf.place(p, yawTo(p, NEK_AT)); nk.orange.visible = true; this.nkHug(nk, true); }
    const gp = at(SPOTS.gan);
    nk.gan.root.visible = true; nk.gan.root.position.copy(gp); nk.gan.root.rotation.y = yawTo(gp, NEK_AT);
    if (nk.atro) { const p = at(SPOTS.atro); nk.atro.holder.visible = true; nk.atro.place(p, yawTo(p, NEK_AT)); nk.atro.anim.play(still(POSES.hover, 0.4), 0); }
    if (nk.scar) { nk.scar.holder.visible = true; nk.scar.place(SCAR_AT, 0); nk.scar.anim.play(still(POSES.hover, 0.5), 0); }
    const n = nk.nekron;
    if (n) { n.holder.visible = true; n.place(NEK_AT, yawTo(NEK_AT, HAL_AT)); n.anim.play(n.loco, 0); }
    const h = nk.hand;
    if (h) { const p = NEK_AT.clone().add(V(-1.6, 0, 1.4)); h.holder.visible = true; h.place(p, yawTo(p, NEK_AT)); h.anim.play(still(POSES.kneel, 0.4), 0); }
    // (the street's dead up where they stood at his word)
    nk.dead.forEach((d, i) => { if (d.member) { nk.fc.drop(d.member); d.member = null; } const rig = d.rig, p = DEAD_AT[i % DEAD_AT.length]; rig.root.visible = true; rig.root.position.copy(p); rig.root.rotation.set(0, yawTo(p, HAL_AT), 0); d.rising = true; d.anim.play(still(POSES.stand, 0.4), 0); });
    for (const d of nk.corps) { if (d.member) { nk.fc.drop(d.member); d.member = null; } d.rig.root.visible = false; }
    player.place(HAL_AT, yawTo(HAL_AT, NEK_AT));
  },

  // ---- the chapter
  async entityRises() {
    const { ui } = this;
    this.takeControl();
    ui.objective(null);
    ui.clock(this.save.info('entity').clock);
    const playedOn = !!this.nk && this.nkActive;
    if (playedOn) await ui.fade(1, 0.8);
    if (!this.et) {
      ui.loadStart('Part Ten · The Entity', [['props', 'Loading Coast City', 2], ['people', 'The living, the dead and the lord of them', 3], ['entity', 'The first light', 1], ['shaders', 'Getting the light right', 3]]);
      await this.buildEntity((k, x) => ui.loadStage(k, x));
    }
    const nk = this.nk, et = this.et;
    this.arActive = this.kpActive = this.lyActive = this.wkActive = this.lzActive = false;
    this.nkActive = true;
    this.etActive = true;
    if (!playedOn) { this.nkEnter(nk, HAL_AT.clone(), yawTo(HAL_AT, NEK_AT)); this.etSetup(nk); this.nkAfter(nk); }
    else this.etSetup(nk);
    nk.held = true;
    await this.etThrough(nk, et);
    await this.etScar(nk, et);
    await this.etRite(nk, et);
    await this.etDrag(nk, et);
    await this.etForced(nk, et);
    await this.etGrow(nk, et);
    await this.etEnd(nk, et);
  },

  // one of ours with the ring arm up at a point (`at()`), held near straight (an arm meant straight wants 92-95% of its
  // reach); `null` lets it down
  etAim(c, at, side = 'R') {
    if (!c) return;
    if (!at) { c.anim.reach(side, null, { rate: 4 }); return; }
    const rig = c.rig, sh = V(0, 0, 0), e = V(0, 0, 0), h = V(0, 0, 0), d = V(0, 0, 0), out = V(0, 0, 0);
    rig.bonePosition(`upperArm_${side}`, sh); rig.bonePosition(`foreArm_${side}`, e); rig.bonePosition(`hand_${side}`, h);
    const len = (sh.distanceTo(e) + e.distanceTo(h)) * 0.93;
    c.body?.hold?.(side, true);
    c.anim.reach(side, () => { rig.bonePosition(`upperArm_${side}`, sh); return out.copy(sh).addScaledVector(d.copy(at()).sub(sh).normalize(), len); }, { rate: 5 });
  },

  // Nekron from in front of him, up at him (he's 2.6 m), a little to his left (`side` 1: his scythe's at the frame's edge)
  // (`ahead`, `out`: how far before him and to the side; with something close before him, more to the side than before)
  etNekClose(n, side = 1, duration = 0.05, ahead = 3.0, out = 0.85) {
    const h = n.rig.bonePosition('head', V(0, 0, 0)), f = V(Math.sin(n.yaw), 0, Math.cos(n.yaw)), r = V(f.z, 0, -f.x);
    return this.director.move(h.clone().addScaledVector(f, ahead).addScaledVector(r, out * side).add(V(0, -0.5, 0)), h.clone().add(V(0, -0.15, 0)), duration, ease.inOut, 36);
  },

  // ---- 1. Every light at him at once, and through him
  async etThrough(nk, et) {
    const { director, audio, player, engine, powers } = this, n = nk.nekron;
    Object.assign(powers.enabled, { hud: false, constructs: false, flight: false });
    this.hud.show(false);
    engine.gradeUniforms.uFlash.value = 0;
    const head = () => n?.head() ?? NEK_AT.clone().add(V(0, 2.4, 0));
    for (const k of ['sin', 'carol', 'indigo', 'walker', 'sayd', 'larf']) nk[k]?.anim.lookAt(head, 0.5);
    player.lookAt(head, 0.6);
    const chest = n ? n.rig.bonePosition('chest', V(0, 0, 0)) : NEK_AT.clone().add(V(0, 1.8, 0));
    // (their arms up at him first: Sinestro, Carol, Walker by their rings, Indigo-1 her staff's head; Hal his fist)
    for (const k of ['sin', 'carol', 'walker']) this.etAim(nk[k], () => chest);
    if (nk.staff) { nk.staff.aim = chest; tween(0.5, (k) => (nk.staff.k = k), ease.inOut).catch(console.warn); }
    player.autoAnim = false;
    player.animator.play(still(POSES.ringForward, 0.3), 0.3);
    const hs = V(0, 0, 0);
    player.animator.reach('R', () => { player.rig.bonePosition('upperArm_R', hs); return hs.add(chest.clone().sub(hs).normalize().multiplyScalar(0.55)); }, { rate: 5 });
    // (past them at him: their beams across the street into him and on out behind him)
    director.cut(HAL_AT.clone().add(V(-2.1, 1.95, 3.3)), NEK_AT.clone().add(V(0, 1.8, 0)), 42);
    this.ui.loadEnd?.();
    await this.ui.fade(0, 0.6);
    await wait(0.5);
    const from = [() => this.ring.getWorldPosition(V(0, 0, 0)), () => nk.sin?.ring.getWorldPosition(V(0, 0, 0)), () => nk.carol?.ring.getWorldPosition(V(0, 0, 0)), () => (nk.staff?.head ?? nk.indigo?.ring)?.getWorldPosition(V(0, 0, 0)), () => nk.walker?.ring.getWorldPosition(V(0, 0, 0))];
    audio.constructForm?.(0.9);
    // (then from high over ours, the fan of them closing on him: from beside the line they stood in, it was one line)
    const toN = V(NEK_AT.x - HAL_AT.x, 0, NEK_AT.z - HAL_AT.z).normalize(), across = V(-toN.z, 0, toN.x);
    let cut = false;
    await tween(3.0, (k) => {
      if (!cut && k > 0.38) { cut = true; director.cut(HAL_AT.clone().addScaledVector(toN, -4.5).addScaledVector(across, 1.5).add(V(0, 5.4, 0)), chest.clone().add(V(0, -0.4, 0)), 50); }
      et.beamsAt.forEach((b, i) => { const f = from[i](); if (!f) return; const past = chest.clone().add(chest.clone().sub(f).setLength(9)); b.set(f, past, 0.9 * Math.min(1, k * 5) * (1 - Math.max(0, (k - 0.85) / 0.15))); });
    }, ease.linear);
    for (const b of et.beamsAt) b.set(null);
    for (const k of ['sin', 'carol', 'walker']) this.etAim(nk[k], null);
    if (nk.staff) tween(0.5, (k) => (nk.staff.k = 1 - k), ease.inOut).then(() => (nk.staff.aim = null)).catch(console.warn);
    player.animator.reach('R', null, { rate: 4 });
    player.animator.play(player.loco, 0.4);
    player.autoAnim = true;
    await this.ringSay('ringEt1');
    if (n) { this.etNekClose(n, 1); await this.kpSay(n, 'nekEt1'); }
  },

  // ---- 2. Scar down to him; his scythe through her; and her blood drawn out of her into a ring of it over the street (the
  // user's: the Guardians are bound to the Entity, so her blood knows the way to it)
  async etScar(nk, et) {
    const { director, audio } = this, n = nk.nekron, sc = nk.scar, bl = et.blood;
    if (!sc || !n) return;
    const to = NEK_AT.clone().add(V(-1.0, 0, 1.6)), p0 = sc.holder.position.clone().sub(V(0, sc.hips, 0));
    sc.anim.lookAt(() => n.head(), 0.5);
    director.cut(to.clone().add(V(-3.8, 1.5, 2.6)), to.clone().lerp(NEK_AT, 0.5).add(V(0, 1.6, 0)), 42);
    await tween(1.8, (k) => sc.place(p0.clone().lerp(to, ease.inOut(k)), yawTo(to, NEK_AT)), ease.linear);
    sc.anim.play(sc.loco, 0.4);
    n.place(NEK_AT, yawTo(NEK_AT, to));
    n.anim.lookAt(() => sc.head(), 0.4);
    this.qwClose(sc, 0.05, 1);
    await this.kpSay(sc, 'scarEt1');
    this.etNekClose(n, -1);
    await this.kpSay(n, 'nekEt2');
    // the scythe through her
    director.cut(to.clone().lerp(NEK_AT, 0.5).add(V(3.4, 1.6, 2.4)), to.clone().lerp(NEK_AT, 0.5).add(V(0, 1.4, 0)), 40);
    nk.scytheAim = sc.rig.bonePosition('chest', V(0, 0, 0));
    audio.whoosh?.(0.9, 0.2);
    await tween(0.35, (k) => (nk.scytheK = ease.in(k)), ease.linear);
    audio.impact?.(1.0);
    this.director.shake?.(0.25, 0.4);
    tween(0.5, (k) => (nk.scytheK = 1 - k), ease.inOut).then(() => (nk.scytheAim = null)).catch(console.warn);
    // up off her feet, held in the air before him by nothing, arched and jerking; and out of her, her blood: streams of it up
    // into the air over the street, dark things in them, drawing a ring there that writes itself as it fills
    const st = { k: 1, calm: 0 };
    sc.anim.play(seize(POSES.hover, st, ARCH), 0.12);
    const h0 = sc.holder.position.clone();
    audio.strain?.(2.5, 0.3);
    await tween(0.9, (k) => sc.holder.position.lerpVectors(h0, SCAR_HANG, ease.out(k)), ease.linear);
    sc.holder.rotation.set(0, yawTo(SCAR_HANG, SIGIL) + Math.PI, 0);
    sc.rig.root.updateMatrixWorld(true);
    this.etBleed(bl, sc.rig.bonePosition('chest', V(0, 0, 0)));
    for (const k of ['sin', 'carol', 'indigo', 'walker', 'sayd', 'larf']) nk[k]?.anim.lookAt(() => SIGIL, 0.5);
    this.player.lookAt(() => SIGIL, 0.6);
    // (side on to them from over the front yard: her, the streams up, the ring over the street, the far side behind)
    // (over ours' heads, side on to her and the ring: him out of the line, past her)
    director.cut(V(-1.0, 3.3, 17.6), SCAR_HANG.clone().lerp(SIGIL, 0.5).add(V(0, 0.3, 0)), 56);
    director.move(V(-0.4, 3.5, 17.0), SCAR_HANG.clone().lerp(SIGIL, 0.55).add(V(0, 0.3, 0)), 7, ease.inOut, 54);
    audio.hiss?.(3.5, 0.08);
    audio.pad?.([32.7, 49], 0.03, { cutoff: 260, fadeIn: 1 })?.stop?.(8);
    let said = null;
    await tween(6.5, (k) => {
      bl.flow(Math.min(1, k * 1.6), Math.max(0, (k - 0.82) / 0.18));
      bl.reveal(THREE.MathUtils.smoothstep(k, 0.25, 0.95));
      bl.lumps(k);
      st.k = 1 - 0.5 * k;
      if (!said && k > 0.35) { said = true; this.etNekClose(n, 1, 0.05, 3.4, 1.1); this.kpSay(n, 'nekEt8').catch(console.warn); }
    }, ease.linear);
    // what's left of her: the black cracking, and ash
    const u = sc.rig.u;
    u.uDissolveOn.value = 1; u.uDissolveSign.value = 1; u.uEdgeColor.value.setRGB(0.4, 0.12, 0.14); u.uDissolve.value = -0.1;
    director.cut(SCAR_HANG.clone().add(V(-2.4, 0.4, 3.4)), SCAR_HANG.clone().add(V(0, 0.4, 0)), 40);
    const c = sc.rig.bonePosition('chest', V(0, 0, 0));
    nk.ash.emit(110, (q, v) => { q[0] = c.x + (Math.random() - 0.5) * 0.7; q[1] = c.y + (Math.random() - 0.5) * 1.6; q[2] = c.z + (Math.random() - 0.5) * 0.7; v[0] = (Math.random() - 0.5) * 1.2; v[1] = -0.4 - Math.random(); v[2] = (Math.random() - 0.5) * 1.2; }, { life: 3.0, size: [0.3, 1.2], color: [[0.08, 0.06, 0.07, 0.85], [0.03, 0.02, 0.03, 0]] });
    await tween(1.6, (k) => (u.uDissolve.value = -0.1 + 1.25 * k), ease.in);
    sc.holder.visible = false;
    u.uDissolveOn.value = 0;
    bl.flow(1, 1);
    nk.gan.root.rotation.y = yawTo(nk.gan.root.position, SCAR_HANG);
    nk.gan.anim.lookAt?.(() => SCAR_HANG.clone(), 0.5);
    await this.gClose(nk.gan, 0.05, 0.3, 30);
    await this.gSay('ganEt1', nk.gan);
    if (nk.sayd) { this.qwClose(nk.sayd, 0.05, -1); await this.kpSay(nk.sayd, 'saydEt1'); }
  },

  // her blood's streams: curves from `from` (her chest) up to points round the ring, each a tube; the dark things in them
  etBleed(bl, from) {
    const ring = bl.ringPoints();
    bl.curves = ring.map((p, i) => {
      const mid = from.clone().lerp(p, 0.5).add(V((Math.random() - 0.5) * 1.6, 1.2 + Math.random() * 1.4, (Math.random() - 0.5) * 1.6));
      return new THREE.CatmullRomCurve3([from.clone().add(V((Math.random() - 0.5) * 0.12, (Math.random() - 0.5) * 0.2, 0)), mid, p]);
    });
    bl.build();
  },

  // ---- 3. The ring of her blood flares, and inside it the air tears: an opening into somewhere else, deep, white, and far
  // in it, curled in its cage, the Entity
  async etRite(nk, et) {
    const { director, audio, player, engine } = this, n = nk.nekron, bl = et.blood, br = et.breach, g = engine.gradeUniforms;
    for (const k of ['sin', 'carol', 'indigo', 'walker', 'sayd', 'larf']) nk[k]?.anim.lookAt(() => SIGIL, 0.5);
    player.lookAt(() => SIGIL, 0.6);
    if (n) { n.place(NEK_AT, yawTo(NEK_AT, SIGIL)); n.anim.lookAt(() => SIGIL, 0.5); this.etNekClose(n, 1, 0.05, 3.2, 1.0); await this.kpSay(n, 'nekEt3'); }
    // (from among ours, up at it)
    director.cut(HAL_AT.clone().add(V(-1.4, 1.5, 4.2)), SIGIL.clone().add(V(0, -0.4, 0)), 50);
    audio.riser?.(2.2, 0.4);
    await tween(1.6, (k) => bl.glow(k), ease.in);
    audio.rift?.(true);
    audio.impact?.(1.3);
    director.shake?.(0.4, 1.6);
    // (the flash a burst of light out of the tear over the street, lighting everyone from it, with a touch of the grade's
    // flash on top: a mix toward white alone, or the exposure thrown up, left the whole night a milky grey for its moment)
    const fc0 = g.uFlashColor.value.clone();
    g.uFlashColor.value.setRGB(1.2, 1.15, 1.05);
    g.uFlash.value = 0.06;
    br.flash = 1;
    nk.field.keep.w = 5.2;
    tween(0.8, (k) => (g.uFlash.value = 0.06 * (1 - k)), ease.out).then(() => g.uFlashColor.value.copy(fc0)).catch(console.warn);
    br.update(0, engine.camera);
    // (it opens through the ring, the blood burning off it; in toward it, never into it)
    director.move(SIGIL.clone().addScaledVector(br.front, 11).add(V(-1.2, -2.6, 0)), SIGIL.clone(), 5.5, ease.inOut, 46);
    await tween(3.2, (k) => { br.setOpen(ease.inOut(k)); bl.glow(1 - k); bl.fade(k); }, ease.linear);
    bl.hide();
    await this.ringSay('ringEt2');
    // (through it: deep in, the chrysalis among the roots)
    director.cut(SIGIL.clone().addScaledVector(br.front, 4.2).add(V(0.4, -0.3, 0)), br.deep.clone(), 34);
    director.move(SIGIL.clone().addScaledVector(br.front, 3.0).add(V(0.3, -0.2, 0)), br.deep.clone(), 5, ease.inOut, 30);
    await wait(2.6);
    nk.gan.root.rotation.y = yawTo(nk.gan.root.position, player.position);
    nk.gan.anim.lookAt?.(this.headOf(player.rig), 0.5);
    await this.gClose(nk.gan, 0.05, 0.3, 30);
    await this.gSay('ganEt2', nk.gan);
    this.halClose(0.05);
    await this.say('halEt1');
    if (nk.sayd) { this.qwClose(nk.sayd, 0.05, 1); await this.kpSay(nk.sayd, 'saydEt2'); }
    if (n) { this.etNekClose(n, -1); await this.kpSay(n, 'nekEt4'); }
  },

  // ---- 4. His chains into it, and him dragging it out; you can't stop him (played: every blow at him goes nowhere, close
  // to him his dark throws you off; the dead are up again round ours)
  async etDrag(nk, et) {
    const { hud, powers, player, engine, audio, director } = this, fc = nk.fc, n = nk.nekron, br = et.breach, pc = et.pocketC;
    const hand = () => n.rig.bonePosition('hand_L', V(0, 0, 0)), mouth = br.mid.clone();
    const deep0 = br.deep.clone(), near = br.mid.clone().addScaledVector(br.front, -2.4);
    let k = 0;
    // (the chains: two from his hand to the opening, and on the far side from the opening in to the cage)
    const chains = onFrame(() => {
      const h = hand(), sp = k < 1 ? 1 : 0;
      et.chains[0].span(h, mouth.clone().add(V(0.25, 0.4, 0)), sp);
      et.chains[1].span(h, mouth.clone().add(V(-0.2, -0.5, 0)), sp);
      const cc = pc?.position.clone().add(V(0, ENTITY.chrysalis * 0.5, 0)) ?? deep0;
      et.pchains[0].span(mouth.clone().add(V(0.25, 0.4, 0)).addScaledVector(br.front, -0.05), cc, sp);
      et.pchains[1].span(mouth.clone().add(V(-0.2, -0.5, 0)).addScaledVector(br.front, -0.05), cc, sp);
    });
    if (n) { n.anim.lookAt(() => mouth, 0.5); this.etAim(n, () => mouth, 'L'); }
    audio.strain?.(2, 0.4);
    // the dead up again; ours loose
    nk.dead.forEach((d, i) => {
      const rig = d.rig, p = rig.root.position.clone().setY(0);
      d.rising = false;
      if (d.member) fc.drop(d.member);
      d.member = fc.add({ rig, ring: d.ring, side: 'death', kind: 'dead', at: p.clone(), damage: 6, anim: d.anim });
      d.member.extAnim = false;
      d.member.place(p, yawTo(p, HAL_AT));
      void i;
    });
    this.nkLoose(nk);
    nk.held = false;
    powers.attach(this.nkAttach(nk));
    powers.setCharge(100);
    powers.health = powers.maxHealth ?? 100;
    powers.regen = 1.2;
    Object.assign(powers.enabled, { hud: true, constructs: true, flight: true });
    hud.show(true);
    if (!powers.selected) powers.arm(constructInfo('fist'));
    this.kpTargets(nk);
    nk.marks = nk.marks ?? this.mpMarks(nk);
    // (him as something the ring can hit: it does nothing, and says so)
    const tg = (et.nekTg ??= { body: null, collider: null, position: V(0, 0, 0), radius: 1.4, health: 1e9, maxHealth: 1e9, alive: true, hit: () => this.etNoEffect(nk, et) });
    tg.position.copy(n.holder.position).add(V(0, 0.6, 0));
    // (a body the ring's blows find: they only touch what's in the scene's dynamics; put where he is each frame)
    if (!tg.body) { const ph = nk.street.physics; tg.body = ph.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(tg.position.x, tg.position.y, tg.position.z).setGravityScale(0).setLinearDamping(4).lockRotations()); tg.collider = ph.world.createCollider(RAPIER.ColliderDesc.capsule(1.0, 0.55).setDensity(400), tg.body); ph.dynamics.push({ body: tg.body, mesh: new THREE.Object3D() }); player.camIgnore?.add(tg.collider.handle); }
    powers.addTarget(tg);
    player.lookAt(null);
    this.standDown?.();
    this.giveControl('Stop Nekron');
    hud.tutorial({ kicker: 'Coast City', n: 1, of: 1, title: 'The first light', html: 'He’s dragging it out of the tear. <b>Stop him</b>, if anything can.' });
    wait(8).then(() => hud.tutorial(null)).catch(console.warn);
    const floor = onFrame(() => (powers.health = Math.max(powers.health, FIGHT.floor)));
    // (up at him and his dark throws him off)
    let thrown = 0;
    const t0 = engine.time;
    const run = onFrame((dt) => {
      k = Math.min(1, (engine.time - t0) / DRAG.time);
      if (pc) pc.position.lerpVectors(deep0, near, ease.inOut(k)).sub(V(0, ENTITY.chrysalis * 0.5, 0));
      if (pc) pc.rotation.y += dt * (0.2 + 1.4 * k) * Math.sin(engine.time * 3);
      br.core.position.copy(pc?.position ?? deep0).add(V(0, ENTITY.chrysalis * 0.5, 0));
      hud.towers([{ name: 'The Entity: dragged out', integrity: 1 - k, wreckers: 1, down: false }]);
      tg.position.copy(n.holder.position).add(V(0, 0.6, 0));
      tg.body.setTranslation(tg.position, true);
      tg.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      if (player.control && engine.time - thrown > 2.5 && player.position.distanceTo(n.holder.position) < DRAG.near) {
        thrown = engine.time;
        this.etThrow(nk, et);
      }
    });
    this.sgLine('halEt2', null);
    wait(6).then(() => this.sgLine('carolEt1', nk.carol?.rig ?? null)).catch(console.warn);
    await waitFor(() => k >= 1);
    run(); floor();
    powers.removeTarget(tg);
    tg.body.setTranslation({ x: 0, y: -300, z: 0 }, true);
    this.takeControl();
    hud.towers(null); hud.show(false); hud.tutorial(null);
    et.chainsOff = chains;
    void director;
  },

  // a blow on him: nothing (a ripple of his dark, the ring's word once)
  etNoEffect(nk, et) {
    const t = this.engine.time;
    if (t - (et.noFx ?? -9) < 0.4) return;
    et.noFx = t;
    this.audio.turned?.(0.6);
    const c = nk.nekron.rig.bonePosition('chest', V(0, 0, 0));
    nk.motes.emit(14, (q, v) => { q[0] = c.x; q[1] = c.y; q[2] = c.z; const a = Math.random() * 6.28, b = (Math.random() - 0.5) * 2; v[0] = Math.cos(a) * 3; v[1] = b * 2; v[2] = Math.sin(a) * 3; }, { life: 0.5, size: [0.3, 0], color: [[0.3, 0.2, 0.6, 1], [0.05, 0.03, 0.1, 0]] });
    if (!et.toldNo) et.toldNo = this.ringSay('ringEt6');
  },

  // close to him: his dark off him and Hal thrown back across the street
  etThrow(nk, et) {
    const { player, powers, audio } = this, n = nk.nekron;
    const from = n.rig.bonePosition('chest', V(0, 0, 0)), to = player.rig.bonePosition('chest', V(0, 0, 0));
    tween(0.45, (k) => nk.dark.span(from, to, Math.sin(k * Math.PI)), ease.linear).then(() => nk.dark.span(from, to, 0)).catch(console.warn);
    const away = player.position.clone().sub(n.holder.position).setY(0).normalize();
    player.dash?.(away.add(V(0, 0.25, 0)).normalize(), 30, 0.5);
    powers.health = Math.max(FIGHT.floor, powers.health - 10);
    audio.impact?.(1.0);
    this.director.shake?.(0.35, 0.4);
    if (!et.toldThrow) et.toldThrow = this.sgLine('nekEt10', n.rig);
  },

  // ---- 5. Out: the chrysalis torn through the opening and down on the street; the chains crushing it; the cage breaking,
  // and the Entity forced up out of its sleep, screaming, its life thrown out of it over the street
  async etForced(nk, et) {
    const { director, audio, player, engine, ui } = this, fc = nk.fc, n = nk.nekron, E = et.E, br = et.breach, g = engine.gradeUniforms;
    nk.held = true;
    for (const m of fc.members) if (m.alive) { m.endAction?.(0.4); m.mode = 'hold'; m.point?.(null); m.vel?.set(0, 0, 0); }
    await ui.fade(1, 0.3);
    this.nkBack(nk, TEAR);
    // (the dead out of the fight and down on the street where they were, crouched, the light coming)
    nk.dead.forEach((d, i) => {
      const m = d.member, p = (m?.pos ?? d.rig.root.position).clone().setY(0);
      if (m) nk.fc.drop(m);
      d.member = null;
      const at = isleSdf(p.x, p.z) < -2 && p.distanceTo(HAL_AT) > 3 ? p : DEAD_AT[i % DEAD_AT.length].clone();
      d.rig.root.removeFromParent(); nk.street.scene.add(d.rig.root);
      d.rig.root.visible = true; d.rig.root.position.copy(at); d.rig.root.rotation.set(0, yawTo(at, TEAR), 0);
      d.rising = true; d.anim.play(still(POSES.kneel, 0.4), 0);
    });
    for (const d of nk.corps) if (d.member) { nk.fc.drop(d.member); d.member = null; d.rig.root.visible = false; }
    await this.touchDownAt(HAL_AT, yawTo(HAL_AT, TEAR), null);
    player.place(HAL_AT, yawTo(HAL_AT, TEAR));
    if (n) { n.place(NEK_AT, yawTo(NEK_AT, br.mid)); }
    director.cut(HAL_AT.clone().add(V(-3.8, 1.4, 4.6)), br.mid.clone().add(V(0, -1.5, 0)), 50);
    await ui.fade(0, 0.3);
    et.chainsOff?.();
    if (et.pocketC) et.pocketC.visible = false;
    const c = E?.chrysalis;
    if (c) {
      c.visible = true;
      E.glow(LIGHT.glow * 1.4);
      const p0 = br.mid.clone().sub(V(0, ENTITY.chrysalis * 0.5, 0)), land = COCOON.clone().setY(0);
      audio.whoosh?.(0.8, 0.5);
      await tween(0.7, (k) => {
        c.position.lerpVectors(p0, land, ease.in(k));
        c.rotation.set(0.3 * Math.sin(k * 5), c.rotation.y + 0.05, 0.25 * (1 - k));
        const h = n ? n.rig.bonePosition('hand_L', V(0, 0, 0)) : NEK_AT;
        const cc = c.position.clone().add(V(0, ENTITY.chrysalis * 0.5, 0));
        et.chains[0].span(h, cc, 1); et.chains[1].span(h, cc.clone().add(V(0, -0.6, 0)), 1);
      }, ease.linear);
      c.rotation.set(0, c.rotation.y, 0.12);
      audio.impact?.(1.8);
      audio.shatter?.();
      director.shake?.(0.7, 1.0);
      landFx(nk.ash, land.clone().add(V(0, 0.05, 0)), { audio: null, director: null, strength: 1.4 });
      br.setOpen(0.45);
      tween(1.2, (k) => br.setOpen(0.45 * (1 - k)), ease.in).then(() => { br.setOpen(0); nk.field.keep.w = 0; }).catch(console.warn);
      et.solid(true);
      // the chains round it, tightening: the cage cracking with light
      director.cut(COCOON_MID.clone().add(V(-3.2, -0.6, 4.4)), COCOON_MID.clone(), 44);
      director.move(COCOON_MID.clone().add(V(-2.6, -0.4, 3.6)), COCOON_MID.clone().add(V(0, 0.2, 0)), 4, ease.inOut, 42);
      await this.etNekClose(n, 1, 0.05, 3.4, 1.4).catch?.(() => {});
      this.kpSay(n, 'nekEt9').catch(console.warn);
      director.cut(COCOON_MID.clone().add(V(-3.2, -0.6, 4.4)), COCOON_MID.clone(), 44);
      audio.strain?.(3, 0.5);
      await tween(3.0, (k) => {
        const h = n ? n.rig.bonePosition('hand_L', V(0, 0, 0)) : NEK_AT;
        const cc = c.position.clone().add(V(0, ENTITY.chrysalis * 0.5, 0));
        et.chains[0].span(h, cc, 1); et.chains[1].span(h, cc.clone().add(V(0, -0.6, 0)), 1);
        E.dissolve('chrysalis', 0.32 * k + 0.04 * Math.sin(k * 60));
        E.glow(LIGHT.glow * (1.4 + 1.2 * k + 0.4 * Math.sin(k * 41)));
        et.light.intensity = LIGHT.lamp * (0.6 + 0.8 * k);
        c.rotation.z = 0.12 + 0.05 * Math.sin(k * 33);
      }, ease.linear);
    }
    // it breaks: a flash, its cage gone; the winged form thrown up out of it, its wings jerking open; a scream that isn't a
    // sound; and its life out of it over the street (the grass up, the flowers open, the lights back, the dead flung down)
    const fc0 = g.uFlashColor.value.clone();
    g.uFlashColor.value.setRGB(1.3, 1.25, 1.1);
    g.uFlash.value = 0.9;
    audio.explosion?.(0.6);
    audio.psychic?.(1.4);
    audio.cosmicScream?.(4.2, 0.6, 0);
    tween(1.4, (k) => (g.uFlash.value = 0.9 * (1 - k)), ease.out).then(() => g.uFlashColor.value.copy(fc0)).catch(console.warn);
    for (const ch of et.chains) ch.span(V(), V(0, 1, 0), 0);
    if (n) this.etAim(n, null, 'L'); // (his hand down off the chains)
    // (the Corps' dead in the air over the street flung away by it, out over the island's edge and gone)
    for (const d of nk.corps) {
      const r = d.rig.root;
      if (!r.visible) continue;
      const p0 = r.position.clone(), away = p0.clone().sub(TEAR).setY(0).normalize().multiplyScalar(80).add(V(0, 20 + Math.random() * 20, 0));
      tween(1.6, (k) => { r.position.copy(p0).addScaledVector(away, ease.out(k)); r.rotation.x = k * 4; }, ease.linear).then(() => (r.visible = false)).catch(console.warn);
    }
    if (E) {
      E.chrysalis.visible = false;
      et.solid(false);
      const w = E.entity;
      w.visible = true;
      w.position.copy(ENTITY_AT);
      w.rotation.y = yawTo(ENTITY_AT, HAL_AT);
      E.dissolve('entity', 0);
      E.glow(LIGHT.glow * 1.6);
      et.haloAt = () => w.position.clone().add(V(0, 2.3 * w.scale.y, -0.3));
      et.halo.material.opacity = LIGHT.halo;
    }
    let r = 0;
    const life = nk.field.add({ at: TEAR.clone(), r: () => r, life: 3.2, ragged: 0.5 });
    // (its scream: a ring of light out over the street with the life, and motes up off everything it's touched)
    et.shock ??= (() => { const m = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 96).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.3, 1.25, 1.05), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); m.position.copy(TEAR).add(V(0, 0.12, 0)); nk.street.scene.add(m); return m; })();
    tween(1.6, (k) => {
      r = 18 * ease.out(k);
      et.shock.scale.setScalar(Math.max(0.1, r * 1.05));
      et.shock.material.opacity = 0.7 * (1 - k);
      for (let i = 0; i < 6; i++) { const a = Math.random() * Math.PI * 2, rr = r * Math.sqrt(Math.random()); et.motes.emit(1, (q, v) => { q[0] = TEAR.x + Math.cos(a) * rr; q[1] = 0.1; q[2] = TEAR.z + Math.sin(a) * rr; v[0] = 0; v[1] = 1 + Math.random() * 2; v[2] = 0; }, { life: 1.8, size: [0.08, 0], color: [[1.3, 1.25, 0.9, 1], [0.5, 0.45, 0.25, 0]] }); }
    }, ease.linear).then(() => { et.shock.material.opacity = 0; return wait(1.2); }).then(() => nk.field.remove(life)).catch(console.warn);
    // (low before it as it's thrown up, its wings jerking out)
    const toHal = V(HAL_AT.x - ENTITY_AT.x, 0, HAL_AT.z - ENTITY_AT.z).normalize(), rt = V(toHal.z, 0, -toHal.x);
    director.cut(ENTITY_AT.clone().addScaledVector(toHal, 6.0).addScaledVector(rt, 1.6).add(V(0, 0.7, 0)), ENTITY_AT.clone().add(V(0, 2.2, 0)), 46);
    director.shake?.(0.5, 1.4);
    if (E) {
      E.beatRate = 7;
      await tween(2.6, (k) => {
        E.spread = 0.15 + 1.05 * ease.out(k) + 0.12 * Math.sin(k * 37) * (1 - k);
        E.entity.position.copy(ENTITY_AT).add(V(0, 1.4 * ease.out(k) + 0.1 * Math.sin(k * 29), 0));
        E.entity.rotation.z = 0.08 * Math.sin(k * 23) * (1 - k);
      }, ease.linear);
      E.beatRate = 2.2;
    }
    for (const k of ['sin', 'carol', 'indigo', 'walker', 'sayd', 'larf']) nk[k]?.anim.lookAt(() => E?.entity.position.clone().add(V(0, 2.4, 0)) ?? TEAR, 0.5);
    player.lookAt(() => E?.entity.position.clone().add(V(0, 2.4, 0)) ?? TEAR, 0.6);
    if (nk.walker) { this.qwClose(nk.walker, 0.05, 1); await this.kpSay(nk.walker, 'walkerEt1'); }
    await this.ringSay('ringEt4');
  },

  // ---- 6. Both of them growing: his dark and its light, past the houses, past the island, up off it into the sky, until
  // they're the size of the sky (and, out there, of galaxies: story/Vessel.js)
  async etGrow(nk, et) {
    const { director, audio, player, engine } = this, n = nk.nekron, E = et.E, g = engine.gradeUniforms;
    if (n) { n.anim.lookAt(() => E?.entity.position.clone().add(V(0, 2.4 * (E?.entity.scale.y ?? 1), 0)) ?? TEAR, 0.4); this.etNekClose(n, -1); await this.kpSay(n, 'nekEt5'); }
    // (his feet on the street as he grows past the houses; from low, up at him)
    const nFoot = n ? n.holder.position.clone().sub(V(0, n.hips, 0)) : NEK_AT.clone();
    const wFoot = E ? E.entity.position.clone() : ENTITY_AT.clone();
    // (once they are past the houses, each one's feet out from between them as it grows: grown on the same feet, one stood
    // inside the other)
    const between = nFoot.clone().lerp(wFoot, 0.5);
    const grow = (kn, ke, lift = 0) => {
      if (n) { n.holder.scale.setScalar(kn); n.holder.position.copy(between).addScaledVector(nFoot.clone().sub(between), Math.max(1, (kn - 7) * 0.95)).add(V(0, n.hips * kn + lift, 0)); }
      if (E) { E.entity.scale.setScalar(ke); E.entity.position.copy(between).addScaledVector(wFoot.clone().sub(between), Math.max(1, (ke - 7) * 0.95)).add(V(0, lift * 1.1, 0)); }
    };
    for (const m of [...(n ? n.rig.meshes : []), ...(E ? [E.entity] : [])]) m.traverse?.((o) => { if (o.isMesh) o.castShadow = false; });
    this.etFogOff(nk, et);
    audio.rumble?.(6, 0.7);
    audio.pad?.([24.5, 36.7, 49, 73.4], 0.035, { cutoff: 500, fadeIn: 2 })?.stop?.(14);
    director.cut(HAL_AT.clone().add(V(-2.0, 0.5, 3.0)), NEK_AT.clone().add(V(0, 4, 0)), 58);
    director.move(HAL_AT.clone().add(V(-3.0, 0.45, 6.0)), NEK_AT.clone().add(V(0, 14, 0)), 6, ease.inOut, 62);
    director.shake?.(0.3, 6);
    await tween(6, (k) => { const e = ease.in(k); grow(1 + 7 * e, 1 + 6.5 * e); }, ease.linear);
    await this.ringSay('ringEt7');
    // (from off the island, wide: the two of them over it, still growing, and up off it into the sky)
    // (the camera backing off as they grow, so they stay as big in the frame while the island shrinks under them: it's the
    // island that reads as getting smaller)
    const outDir = V(110, 18, 150).normalize(), base = V(4, 0, 2), fog = nk.street.scene.fog, fd = fog?.density;
    if (fog) fog.density = 0.0014; // (from that far the street's fog had the island gone)
    await tween(8, (k) => {
      const e = ease.inOut(k), kn = 8 + 82 * e * e;
      grow(kn, kn * 0.94, 120 * e * e * e);
      const h = 2.6 * kn, at = base.clone().add(V(0, h * 0.5 + 120 * e * e * e, 0));
      director.cut(at.clone().addScaledVector(outDir, Math.max(150, h * 1.55)).add(V(0, -h * 0.2, 0)), at, 50);
    }, ease.linear);
    if (fog) fog.density = fd;
    this.halClose(0.05);
    await this.say('halEt5');
    // into the sky: up at them from the street, enormous over it, against the stars (their shapes, the island's sky now)
    this.etGiants(nk, et);
    director.cut(HAL_AT.clone().add(V(-1.2, 1.2, 3.6)), V(-300, 900, -1900), 62);
    director.move(HAL_AT.clone().add(V(-1.0, 1.0, 3.2)), V(-150, 1050, -1900), 6, ease.inOut, 64);
    await wait(3.5);
    void g; void player;
  },

  // the two of them in the island's sky, far off and enormous (their materials out of the fog, their lights on them)
  etFogOff(nk, et) {
    const fogOff = (root) => root?.traverse((o) => { if (o.isMesh || o.isSprite) for (const m of [o.material].flat()) if (m.fog) { m.fog = false; m.needsUpdate = true; } });
    fogOff(nk.nekron?.rig.root); fogOff(nk.scythe); fogOff(et.E?.entity);
  },
  etGiants(nk, et) {
    const n = nk.nekron, E = et.E;
    this.etFogOff(nk, et);
    // (out there they cast nothing: drawn into the moon's shadow every frame, their 300 k triangles were a third of its cost)
    for (const root of [n?.rig.root, nk.scythe, E?.entity]) root?.traverse((o) => { if (o.isMesh) { o.castShadow = false; if (o.userData.twin) o.userData.twin.castShadow = false; } });
    if (n) { n.holder.scale.setScalar(GIANT.nek.scale); n.place(GIANT.nek.at, yawTo(GIANT.nek.at, GIANT.ent.at)); n.holder.position.copy(GIANT.nek.at).add(V(0, n.hips * GIANT.nek.scale, 0)); n.anim.lookAt(() => E?.entity.position.clone().add(V(0, 2.3 * GIANT.ent.scale, 0)) ?? V(0, 1000, -2000), 0.4); }
    if (E && et.entityGone) E.entity.visible = false;
    else if (E) { E.entity.scale.setScalar(GIANT.ent.scale); E.entity.position.copy(GIANT.ent.at); E.entity.rotation.set(0, yawTo(GIANT.ent.at, GIANT.nek.at), 0); E.beatRate = 1.4; E.spread = 1.15; }
    et.halo.material.opacity = 0;
    et.light.intensity = 0;
    et.giants = true;
    nk.street.cosmic?.(1);
    // (the sky round them: the Entity's light thrown out round it, and round him a dark with no stars in it, the stars
    // behind him put out: sprites far behind each, so each giant stands in front of its own)
    const scene = nk.street.scene;
    if (!et.skyHalo) {
      et.skyHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,250,235,1)', 'rgba(255,230,190,0.2)'), color: new THREE.Color(0.55, 0.52, 0.45), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false, opacity: 0.5 }));
      et.skyDark = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0.35)'), color: 0x000000, transparent: true, depthWrite: false, fog: false, opacity: 0.85 }));
      et.skyHalo.renderOrder = et.skyDark.renderOrder = -0.5;
      scene.add(et.skyHalo, et.skyDark);
    }
    const behind = (at, k) => at.clone().add(at.clone().setY(0).normalize().multiplyScalar(k));
    et.skyHalo.position.copy(behind(GIANT.ent.at.clone().add(V(0, 2.0 * GIANT.ent.scale, 0)), 1500));
    et.skyHalo.scale.setScalar(5200);
    et.skyHalo.visible = !!E && !et.entityGone;
    et.skyDark.position.copy(behind(GIANT.nek.at.clone().add(V(0, 1.6 * GIANT.nek.scale, 0)), 1500));
    et.skyDark.scale.setScalar(7000);
    et.skyDark.visible = !!n?.holder.visible;
    // (and the two of them at it over the island: the Entity's scream every few seconds, cosmic (the user's), its light
    // flaring round it and its wings thrown out; his dark swelling back at it, and the sky's rumble after)
    et.skyFight ??= (() => {
      let next = 2.5, flare = 0, dark = 0;
      return onFrame((dt) => {
        const on = et.giants && !et.entityGone && E?.entity.visible && this.current === nk.street && !this.vs?.inCosmos;
        flare = Math.max(0, flare - dt * 0.7); dark = Math.max(0, dark - dt * 0.5);
        if (et.skyHalo?.visible) { et.skyHalo.material.opacity = 0.5 + 0.35 * flare; et.skyHalo.scale.setScalar(5200 * (1 + 0.25 * flare)); }
        if (et.skyDark?.visible) et.skyDark.scale.setScalar(7000 * (1 + 0.2 * dark));
        if (E && on) { E.spread = 1.15 + 0.35 * flare; E.beatRate = 1.4 + 2.5 * flare; }
        if (!on || this.busyScream) return;
        if ((next -= dt) > 0) return;
        next = 7 + Math.random() * 5;
        flare = 1;
        this.audio.cosmicScream?.(3.4, 0.5, 0.7);
        wait(1.1).then(() => { dark = 1; this.audio.rumble?.(2.2, 0.35); }).catch(console.warn);
      });
    })();
  },

  // ---- 7. On into the vessel's (story/Vessel.js): played on, no card
  async etEnd(nk, et) {
    void nk; void et;
  },
};
void makePose;
