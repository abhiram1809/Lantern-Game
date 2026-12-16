import { react } from '../characters/Impact.js';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { wait, waitFor, tween, ease, onFrame } from '../engine/Time.js';
import { whiteLantern, symbolTexture, createKilowog, createKatma } from '../characters/Characters.js';
import { ENTITY } from '../characters/Entity.js';
import { still, POSES } from '../characters/Poses.js';
import { Particles } from '../fx/Particles.js';
import { glowTexture } from '../fx/Textures.js';
import { createShaft } from '../fx/GreenLight.js';
import { constructInfo, constructLight, constructGhost } from '../powers/Constructs.js';
import { STREET_Z } from '../scenes/HandHouse.js';
import { Cosmos, FIGHT as COSMOS_FIGHT, ANDROMEDA } from '../scenes/Cosmos.js';
import { whiteRing } from './Exile.js';
import { throwTo, fall, landFx, THROWN } from './Rising.js';
import { NK } from './Nekron.js';
import { ET } from './Entity.js';

// Part Ten's eleventh chapter (`vessel`, mixed into story/Night.js; methods and state `vs`), the user's rework of the ending
// (2026-12-11): Nekron and the Entity grown past the sky. On the island, under them: Kilowog and Katma come in from Oa; the
// Entity's light lashing out of it, out of its control (it needs a vessel); its light down to the street; Hal reaching for
// it and Sinestro shoving him out of it; Sinestro the first White Lantern, up into the sky at Nekron, his hand into Nekron's
// chest for his heart, and the light throwing him off (it won't be ruled); and the light to Hal, who grows into it, out
// among the galaxies (scenes/Cosmos.js) with Nekron, and finds he can barely mark him. Ganthet's word: William Hand is his
// anchor. The comics': Hal reaching first and Sinestro taking it, the White Lantern, the light leaving him for Hal, Hand as
// the tether. The user's: the size of galaxies, the heart, the light rejecting his ego, Hal barely hurting him.
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const yawTo = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
const { HAL_AT, NEK_AT, SPOTS, HOUSE } = NK;
const { TEAR } = ET;
const COLUMN = TEAR.clone().add(V(-1.6, 0, 1.2)); // (where its light comes down: the street before ours)
const KW_AT = HAL_AT.clone().add(V(2.2, 0, 3.6)), KT_AT = HAL_AT.clone().add(V(-6.0, 0, 1.0));
// the fight among the galaxies: his size there (three times his own), how hard he is to mark, his moves
export const TITAN = {
  scale: 3, health: 1000,
  keep: [10, 16], speed: 7,
  // (before the anchor's cut: a blow takes 1.2% of what it would, he heals 30 a second, never under 90%)
  sealed: { mult: 0.012, regen: 30, floor: 0.9 },
  open: 3, // (a blow while he's open after a parry or a move's end)
  // (hard: Hal's this far in, his level takes most of a blow off; and his health is floored, so it threatens without ending it)
  reap: { tell: 1.0, sweep: 0.5, reach: 14, band: 3.2, damage: 34, chip: 10 },
  bolts: { tell: 0.7, n: 3, gap: 0.24, damage: 16 },
  grasp: { tell: 0.8, lunge: 0.55, speed: 22, reach: 3.2, drain: 26 },
  nova: { tell: 1.4, speed: 34, max: 46, band: 1.8, damage: 28, chip: 7 },
  recover: 1.1, reel: 1.8,
};
const FIGHT_A = { time: 40, hits: 60 };
const _a = V(0, 0, 0), _b = V(0, 0, 0), _hf = V(0, 0, 0);

export const VesselChapter = {
  async buildVessel(stage) {
    if (!this.et) await this.buildEntity(stage);
    stage('vessel', 0);
    await this.vsFor((k) => stage('vessel', k));
    stage('vessel', 1);
    await this.warmUp(this.vs.cosmos.scene, null, [this.vs.cosmos.scene], (k) => stage('shaders', k), { near: V(0, 0, 0), radius: 60 });
  },

  async vsFor(progress = () => {}) {
    if (this.vs) return this.vs;
    const nk = this.nk, et = this.et, street = nk.street, scene = street.scene, ch = this.assets.characters, { engine } = this;
    const vs = (this.vs = {});
    await ch.more(['kilowog', 'katma']).catch(console.warn);
    const active = () => this.vsActive || this.wtActive;
    const comp = (rig, opts) => { rig.root.traverse((o) => { if (o.isMesh) { o.castShadow = !o.userData.twin; o.receiveShadow = true; } }); const c = this.companion(street, rig, { look: 0.8, active, ...opts }); c.mode = 'stand'; c.holder.visible = false; return c; };
    if (ch.kilowog) { vs.kw = comp(createKilowog(ch.kilowog), { spread: 0.17, look: 0.6 }); }
    if (ch.katma) { vs.kt = comp(createKatma(ch.katma, { uniform: true }), { adduct: 0.1, groundStance: true }); }
    progress(0.2);
    // the Entity's light down to the street: a column out of the sky, its foot's light, motes up it
    vs.column = createShaft({ from: V(0, 0, 0), to: V(0, 1, 0), radiusFrom: 1.1, radiusTo: 2.6, color: new THREE.Color(0.95, 0.92, 0.82) });
    vs.column.visible = false;
    vs.column.frustumCulled = false;
    vs.column.position.copy(COLUMN);
    vs.column.scale.set(1, 420, 1);
    scene.add(vs.column);
    vs.colLight = new THREE.PointLight(0xfff2dc, 0, 22, 1.7);
    vs.colLight.position.copy(COLUMN).add(V(0, 3.5, 2.5));
    scene.add(vs.colLight);
    vs.bolts = [0, 1, 2].map(() => { const s = createShaft({ from: V(0, 0, 0), to: V(0, -1, 0), radiusFrom: 0.5, radiusTo: 0.9, color: new THREE.Color(1.0, 0.98, 0.9) }); s.visible = false; s.frustumCulled = false; scene.add(s); return s; });
    vs.motes = new Particles(900, { additive: true, drag: 0.4, turbulence: 0.6, gravity: 0.4 });
    scene.add(vs.motes.points);
    // William Hand's tether: from his chest up into the sky to Nekron, there from the moment he's grown past it (story/
    // White.js snaps it)
    vs.tether = this.crDarkBeam(street);
    vs.tetherK = 1;
    // (the green of the Corps coming in: streaks)
    vs.trail = new Particles(500, { additive: true, drag: 1.2 });
    scene.add(vs.trail.points);
    // ---- the galaxies (scenes/Cosmos.js), and what's in them: Nekron's rig and Sinestro's go there when we do
    const cosmos = (vs.cosmos = new Cosmos({ engine }));
    await Promise.resolve(cosmos.build());
    cosmos.spin = 0; // (the stars he puts out stay out: turning, they came round out of the dead patch lit)
    progress(0.7);
    const cs = cosmos.scene;
    vs.cSparks = new Particles(900, { additive: true, drag: 0.6, turbulence: 0.5 });
    vs.cDark = new Particles(900, { additive: false, soft: 0.5, puffy: true, drag: 0.9, turbulence: 0.8 });
    cs.add(vs.cSparks.points, vs.cDark.points);
    // (a glow of his dark-violet behind him from wherever the camera is: black on black space, he was a hole; and a
    // light on him from before him)
    vs.nekAura = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,255,255,1)', 'rgba(200,170,255,0.25)'), color: new THREE.Color(0.32, 0.22, 0.6), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0 }));
    vs.nekAura.scale.setScalar(9 * TITAN.scale);
    cs.add(vs.nekAura);
    vs.nekLamp = new THREE.PointLight(0xc8c0ff, 0, 40, 1.4);
    vs.halLamp = new THREE.PointLight(0xffffff, 0, 14, 1.6);
    cs.add(vs.nekLamp, vs.halLamp);
    // his moves' marks: the scythe's arc (a band of dark), the black bolts, the nova's shell, his reaching hand's dark
    vs.arc = new THREE.Mesh(new THREE.RingGeometry(0.5, 1, 64, 1, 0, Math.PI), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.35, 0.22, 0.75), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    vs.arc.visible = false;
    cs.add(vs.arc);
    vs.shell = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uK: { value: 0 } },
      vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform float uK; varying vec3 vN; varying vec3 vV; void main(){ float f = pow(1.0 - abs(dot(vN, vV)), 3.0); gl_FragColor = vec4(vec3(0.004, 0.002, 0.01) + vec3(0.16, 0.07, 0.36) * f, (0.42 + 0.5 * f) * uK); }',
    }));
    vs.shell.visible = false;
    cs.add(vs.shell);
    vs.cBolts = [0, 1, 2].map(() => { const s = createShaft({ from: V(0, 0, 0), to: V(0, -1, 0), radiusFrom: 0.12, radiusTo: 0.16, color: new THREE.Color(0.55, 0.45, 1.3) }); s.visible = false; s.frustumCulled = false; cs.add(s); return s; });
    // (him as something the ring can hit: a body in the world the blows find, put where he is each frame)
    const w = cosmos.physics.world;
    vs.rb = w.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0, -400, 0).setGravityScale(0).setLinearDamping(4).lockRotations());
    vs.col = w.createCollider(RAPIER.ColliderDesc.capsule(1.0 * TITAN.scale, 0.42 * TITAN.scale).setDensity(400), vs.rb);
    cosmos.physics.dynamics.push({ body: vs.rb, mesh: new THREE.Object3D() });
    vs.tg = { body: vs.rb, collider: vs.col, position: V(0, -400, 0), radius: 1.4 * TITAN.scale, health: TITAN.health, maxHealth: TITAN.health, alive: true, hit: (a, p, d, k) => this.vsHit(a, p, d, k) };
    cosmos.updaters.push((dt, t) => {
      if (!active()) return;
      vs.cSparks.update(dt, t, engine.camera, engine.renderer);
      vs.cDark.update(dt, t, engine.camera, engine.renderer);
      // (the rigs that came with us: their animators, his scythe in his fist, the Entity's wings)
      if (vs.inCosmos) {
        for (const c of [nk.nekron, nk.sin]) if (c?.holder.visible && c.holder.parent === cs) { c.body.update(dt); c.anim.update(dt); }
        if (nk.atro?.holder.parent === cs) nk.atro.update?.(dt, t);
        nk.scytheUpdate?.();
        et.E?.update(dt);
        for (const b of vs.cBolts) if (b.visible) b.userData.uniforms.uTime.value = engine.time;
      }
    });
    let t = 0;
    street.updaters.push((dt) => {
      if (!active()) return;
      t += dt;
      vs.motes.update(dt, t, engine.camera, engine.renderer);
      vs.trail.update(dt, t, engine.camera, engine.renderer);
      if (vs.column.visible) { vs.column.userData.uniforms.uTime.value = t; const c = engine.camera.position, off = Math.hypot(c.x - COLUMN.x, c.z - COLUMN.z); vs.column.userData.uniforms.uOpacity.value = (vs.colK ?? 0) * 0.16 * THREE.MathUtils.smoothstep(off, 3, 8); }
      for (const b of vs.bolts) if (b.visible) b.userData.uniforms.uTime.value = t;
      if (vs.tetherOn && nk.hand?.holder.visible && nk.nekron.holder.parent === scene) {
        const h = nk.hand.rig.bonePosition('chest', V(0, 0, 0)), to = nk.nekron.rig.bonePosition('chest', V(0, 0, 0));
        vs.tether.span(h, to, vs.tetherK);
        const tg = vs.tether.core.parent;
        tg.scale.x = tg.scale.y = 2.6 * vs.tetherK; // (3 km of it up into the sky: at the crypt's width it was a hair)
      } else vs.tether.span(V(), V(0, 1, 0), 0);
      if ((vs.colK ?? 0) > 0.05 && Math.random() < 0.7) vs.motes.emit(2, (q, v) => { const a = Math.random() * 6.28, r = Math.random() * 1.6; q[0] = COLUMN.x + Math.cos(a) * r; q[1] = 0.2 + Math.random() * 3; q[2] = COLUMN.z + Math.sin(a) * r; v[0] = 0; v[1] = 2 + Math.random() * 3; v[2] = 0; }, { life: 2.2, size: [0.12, 0], color: [[1.3, 1.25, 1.1, 1], [0.6, 0.55, 0.4, 0]] });
    });
    progress(1);
    return vs;
  },

  // (started from its own checkpoint: the island as the Entity's chapter leaves it, the two of them in its sky)
  vsSetup(nk, et) {
    this.etSetup(nk);
    this.nkAfter(nk);
    nk.scar && (nk.scar.holder.visible = false);
    et.blood?.hide();
    et.breach?.setOpen(0);
    if (et.E) { et.E.chrysalis.visible = false; et.E.entity.visible = true; et.E.dissolve('entity', 0); et.E.glow(0.8); }
    if (et.pocketC) et.pocketC.visible = false;
    // (his death round where he stood, and life where the Entity came out)
    const f = nk.field, s1 = f.add({ at: TEAR.clone(), r: 14, life: 2 });
    f.update(1.0); f.remove(s1);
    nk.dead.forEach((d) => { if (d.member) { nk.fc.drop(d.member); d.member = null; } d.rig.root.visible = true; d.rising = true; d.anim.play(still(POSES.kneel, 0.4), 0); });
    this.etGiants(nk, et);
    nk.hand && (nk.hand.holder.visible = true);
  },

  // ---- the chapter
  async vesselChosen() {
    const { ui } = this;
    this.takeControl();
    ui.objective(null);
    ui.clock(this.save.info('vessel').clock);
    const playedOn = !!this.et && this.etActive;
    if (playedOn) await ui.fade(1, 0.6);
    if (!this.vs) {
      ui.loadStart('Part Ten · The Vessel', [['props', 'Loading Coast City', 2], ['people', 'The living, the dead and the lord of them', 3], ['entity', 'The first light', 1], ['vessel', 'The galaxies', 2], ['shaders', 'Getting the light right', 3]]);
      await this.buildVessel((k, x) => ui.loadStage(k, x));
    }
    const nk = this.nk, et = this.et, vs = this.vs;
    this.arActive = this.kpActive = this.lyActive = this.wkActive = this.lzActive = false;
    this.nkActive = this.etActive = true;
    this.vsActive = true;
    if (!playedOn) { this.nkEnter(nk, HAL_AT.clone(), yawTo(HAL_AT, NEK_AT)); this.vsSetup(nk, et); }
    else this.etGiants(nk, et);
    nk.held = true;
    vs.tetherOn = true;
    await this.vsArrive(nk, et, vs);
    await this.vsLash(nk, et, vs);
    await this.vsShove(nk, et, vs);
    await this.vsSinestro(nk, et, vs);
    await this.vsHal(nk, et, vs);
    await this.vsFightA(nk, et, vs);
    await this.vsReveal(nk, et, vs);
  },

  // ---- 1. Under them: the sky full of the two of them; Kilowog and Katma down out of it from Oa
  async vsArrive(nk, et, vs) {
    const { director, audio, player, ui } = this, street = nk.street;
    player.place(HAL_AT, yawTo(HAL_AT, V(0, 600, -2000)));
    for (const k of ['sin', 'carol', 'indigo', 'walker', 'sayd', 'larf']) nk[k]?.anim.lookAt(() => V(0, 900, -2200), 0.5);
    player.lookAt(() => V(0, 900, -2200), 0.6);
    // (low among them, up at the sky: the two of them over the city, past the houses)
    street.cosmic?.(1);
    director.cut(HAL_AT.clone().add(V(-2.4, 0.9, 4.4)), V(0, 700, -2200), 64);
    director.move(HAL_AT.clone().add(V(-2.0, 0.8, 4.0)), V(-100, 820, -2200), 7, ease.inOut, 62);
    ui.loadEnd?.();
    await ui.fade(0, 0.8);
    await wait(1.2);
    await this.ringSay('ringVs1');
    // two streaks of green out of the sky onto the street
    const land = async (c, at, from) => {
      if (!c) return;
      c.holder.visible = true;
      c.mode = 'script';
      c.fly(true);
      await tween(1.4, (k) => {
        const p = from.clone().lerp(at, ease.out(k)).add(V(0, c.hips, 0));
        c.holder.position.copy(p);
        c.holder.rotation.set(0.9 * (1 - k), yawTo(from, at), 0, 'YXZ');
        vs.trail.emit(3, (q, v) => { q[0] = p.x + (Math.random() - 0.5) * 0.3; q[1] = p.y + (Math.random() - 0.5) * 0.3; q[2] = p.z + (Math.random() - 0.5) * 0.3; v[0] = v[1] = v[2] = 0; }, { life: 0.6, size: [0.5, 0], color: [[0.3, 1.6, 0.6, 1], [0.1, 0.6, 0.25, 0]] });
      }, ease.linear);
      c.fly(false);
      c.place(at, yawTo(at, HAL_AT));
      c.mode = 'stand';
      landFx(nk.ash, at.clone().add(V(0, 0.05, 0)), { audio, director: null, strength: 0.8 });
    };
    director.cut(HAL_AT.clone().add(V(4.0, 1.5, 7.5)), HAL_AT.clone().add(V(-1, 1.4, 1)), 48);
    audio.whoosh?.(1.0, 0.6);
    await Promise.all([land(vs.kw, KW_AT, KW_AT.clone().add(V(30, 70, 40))), wait(0.35).then(() => land(vs.kt, KT_AT, KT_AT.clone().add(V(-40, 80, 30))))]);
    if (vs.kw) { vs.kw.anim.lookAt(() => V(0, 900, -2200), 0.5); this.qwClose(vs.kw, 0.05, 1); await this.kpSay(vs.kw, 'kwVs1'); }
    if (vs.kt) { vs.kt.anim.lookAt(this.headOf(player.rig), 0.5); this.qwClose(vs.kt, 0.05, -1); await this.kpSay(vs.kt, 'ktVs1'); }
  },

  // ---- 2. Its light out of it, everywhere, out of its control: white lightning down on the island and the city, life
  // bursting up where it strikes; it can't hold itself
  async vsLash(nk, et, vs) {
    const { director, audio, engine } = this, f = nk.field, E = et.E;
    const from = () => E ? E.entity.position.clone().add(V(0, 2.3 * E.entity.scale.y, 0)) : V(-1100, 1500, -2300);
    const strike = async (to, wide = 1) => {
      const b = vs.bolts.find((x) => !x.visible) ?? vs.bolts[0], a = from().lerp(to, 0.86);
      b.visible = true;
      b.position.copy(a); b.lookAt(to); b.rotateX(-Math.PI / 2); b.scale.set(wide, a.distanceTo(to), wide);
      b.userData.uniforms.uOpacity.value = 0.55;
      audio.thunder?.(0.5);
      const life = f.add({ at: to.clone(), r: 4.5 * wide, life: 3, ragged: 0.6 });
      nk.motes.emit(40, (q, v) => { q[0] = to.x; q[1] = to.y + 0.2; q[2] = to.z; const a2 = Math.random() * 6.28; v[0] = Math.cos(a2) * 4; v[1] = 2 + Math.random() * 4; v[2] = Math.sin(a2) * 4; }, { life: 1.2, size: [0.2, 0], color: [[1.4, 1.35, 1.1, 1], [0.6, 0.55, 0.3, 0]] });
      await tween(0.45, (k) => (b.userData.uniforms.uOpacity.value = 0.55 * (1 - k)), ease.out);
      b.visible = false;
      wait(1.2).then(() => f.remove(life)).catch(console.warn);
    };
    // (from the far side of the street, wide, ours small under the sky: from the yard, before the house there)
    director.cut(V(-12, 3.0, 21.8), V(4, 6, 4), 58);
    audio.cosmicScream?.(4.0, 0.55, 0.45);
    const spots = [V(-18, 0, 24), V(14, 0, 2.5), V(-28, 0, -8), V(22, 0, 26), V(-8, 0, 3.5)];
    for (let i = 0; i < spots.length; i++) { strike(spots[i], 1).catch(console.warn); await wait(0.45 + Math.random() * 0.4); if (i === 2) director.cut(HAL_AT.clone().add(V(-6, 1.6, 6)), V(-12, 2, -4), 56); }
    await this.ringSay('ringVs2');
    await this.gClose(nk.gan, 0.05, 0.3, 30);
    await this.gSay('ganVs1', nk.gan);
    void engine;
  },

  // ---- 3. It reaches down: its light down onto the street. Hal goes to it, his hand out; Sinestro shoves him out of it
  async vsShove(nk, et, vs) {
    const { director, audio, player, engine } = this, s = nk.sin;
    vs.column.visible = true;
    vs.colK = 0;
    // (all of its light coming down: its shape in the sky going out as the column comes)
    const E = et.E;
    if (E) tween(3.0, (k) => { E.dissolve('entity', k); if (et.skyHalo) et.skyHalo.material.opacity = 0.5 * (1 - k); }, ease.inOut).then(() => { E.entity.visible = false; E.dissolve('entity', 0); et.entityGone = true; if (et.skyHalo) et.skyHalo.visible = false; }).catch(console.warn);
    director.cut(HAL_AT.clone().add(V(-3.0, 1.2, 5.5)), COLUMN.clone().add(V(0, 6, 0)), 56);
    audio.riser?.(2.4, 0.4);
    let r = 0;
    const lf = nk.field.add({ at: COLUMN.clone(), r: () => r, life: 1.6, ragged: 0.4 });
    vs.colLife = lf;
    await tween(2.4, (k) => { vs.colK = ease.inOut(k); vs.colLight.intensity = 3.4 * k; r = 5.5 * k; }, ease.linear);
    for (const k of ['sin', 'carol', 'indigo', 'walker', 'sayd', 'larf']) nk[k]?.anim.lookAt(() => COLUMN.clone().add(V(0, 1.6, 0)), 0.5);
    for (const c of [vs.kw, vs.kt]) c?.anim.lookAt(() => COLUMN.clone().add(V(0, 1.6, 0)), 0.5);
    player.lookAt(() => COLUMN.clone().add(V(0, 1.6, 0)), 0.6);
    this.halClose(0.05);
    await this.say('halVs1');
    // him toward it, his hand out to it (from behind him and to the side, the light ahead)
    const reach = COLUMN.clone().add(COLUMN.clone().sub(HAL_AT).setY(0).normalize().multiplyScalar(-2.0));
    const toC = COLUMN.clone().sub(HAL_AT).setY(0).normalize(), side = V(toC.z, 0, -toC.x);
    director.cut(HAL_AT.clone().addScaledVector(toC, -2.6).addScaledVector(side, 1.6).add(V(0, 1.6, 0)), COLUMN.clone().add(V(0, 1.4, 0)), 48);
    player.autoAnim = true;
    const walk = player.walkTo(reach, player.walkSpeed * 0.8);
    await Promise.race([walk, wait(3.2)]);
    player.autoAnim = false;
    player.animator.play(still(POSES.ringForward, 0.3), 0.3);
    // Sinestro: into him from the side, and him off his feet
    if (s) {
      const sp0 = s.holder.position.clone().sub(V(0, s.hips, 0)), hit = player.position.clone().addScaledVector(side, 0.9);
      s.mode = 'script';
      s.anim.play(s.loco, 0.2);
      s.loco.speed = sp0.distanceTo(hit) / 0.55; // (his stride at the pace he really covers the ground)
      director.cut(player.position.clone().addScaledVector(side, -4.2).addScaledVector(toC, 1.0).add(V(0, 1.5, 0)), player.position.clone().add(V(0, 1.1, 0)), 46);
      await tween(0.55, (k) => s.place(sp0.clone().lerp(hit, ease.in(k)), yawTo(sp0, hit)), ease.linear);
      s.loco.speed = 0;
      audio.punch?.();
      audio.impact?.(0.8);
      director.shake?.(0.3, 0.3);
      player.animator.play(still(THROWN, 0), 0.08);
      const away = player.position.clone().addScaledVector(side, -2.6).addScaledVector(toC, -0.8);
      await throwTo(player.object, away.clone().add(V(0, 0.4, 0)), 0.45, { lift: 0.4, over: 0.2 });
      await fall(player.object, 0, { g: 16 });
      player.place(away.setY(0), yawTo(away, COLUMN));
      landFx(nk.ash, away.clone().setY(0.05), { audio, director, strength: 0.7 });
      player.animator.play(still(POSES.kneel, 0.4), 0.15);
      s.place(hit.clone().setY(0), yawTo(hit, COLUMN));
      s.anim.lookAt(() => COLUMN.clone().add(V(0, 2, 0)), 0.5);
      this.qwClose(s, 0.05, -1);
      await this.kpSay(s, 'sinEt1');
      this.halClose(0.05);
      await this.say('halEt3');
    }
    void engine;
  },

  // ---- 4. Sinestro into the light: white; up it into the sky, growing; at Nekron, his hand into Nekron's chest for his
  // heart; and the light won't have him. Hal sees it from the street
  async vsSinestro(nk, et, vs) {
    const { director, audio, player, engine } = this, s = nk.sin, n = nk.nekron, g = engine.gradeUniforms;
    if (!s) return;
    // into it
    const p0 = s.holder.position.clone().sub(V(0, s.hips, 0));
    s.loco.speed = p0.distanceTo(COLUMN) / 1.1;
    director.cut(COLUMN.clone().add(V(-3.6, 1.5, 4.4)), COLUMN.clone().add(V(0, 1.5, 0)), 46);
    await tween(1.1, (k) => s.place(p0.clone().lerp(COLUMN, k), yawTo(p0, COLUMN)), ease.linear);
    s.loco.speed = 0;
    s.place(COLUMN.clone(), yawTo(COLUMN, HAL_AT));
    s.anim.play(still(POSES.hover, 0.4), 0.4);
    et.palette = { ...Object.fromEntries(['uYCol', 'uYGlow', 'uYEmit', 'uYEdge', 'uYRestCol'].map((k) => [k, s.rig.su[k].value.clone()])), uYRough: s.rig.su.uYRough.value, uYMetal: s.rig.su.uYMetal.value, uYRestK: s.rig.su.uYRestK.value };
    const fc0 = g.uFlashColor.value.clone();
    g.uFlashColor.value.setRGB(1.25, 1.28, 1.4);
    audio.impact?.(1.2);
    audio.ringChime?.();
    // (from before him, low: the white up him)
    const f = V(Math.sin(s.yaw), 0, Math.cos(s.yaw));
    director.cut(COLUMN.clone().addScaledVector(f, 3.4).add(V(0.8, 1.0, 0)), COLUMN.clone().add(V(0, 1.4, 0)), 42);
    await tween(0.35, (k) => (g.uFlash.value = 0.55 * k), ease.in);
    whiteLantern(s.rig, 1);
    whiteRing(s.ring);
    et.sinLight.color.setRGB(1, 1, 1.05);
    et.sinLight.intensity = 2.2;
    await tween(1.0, (k) => (g.uFlash.value = 0.55 * (1 - k)), ease.out);
    g.uFlashColor.value.copy(fc0);
    this.qwClose(s, 0.05, 1);
    await this.kpSay(s, 'sinEt2');
    // up the light, growing: the street from under him, him away up it
    s.fly(true);
    director.cut(COLUMN.clone().add(V(-4.0, 0.6, 6.0)), COLUMN.clone().add(V(0, 8, 0)), 60);
    audio.takeoff?.();
    const foot = COLUMN.clone();
    await tween(3.2, (k) => {
      const e = ease.in(k), sc = 1 + 40 * e * e;
      s.holder.scale.setScalar(sc);
      s.holder.position.copy(foot).add(V(0, s.hips * sc + 260 * e * e, 0));
      director.look.lerp(s.holder.position.clone().add(V(0, s.hips * sc, 0)), 0.3);
    }, ease.linear);
    s.holder.visible = false;
    // (Hal on the street, up at where he went: it's his to watch)
    player.lookAt(() => V(0, 600, -2000), 0.6);
    this.halClose(0.05);
    await this.say('halVs7');
    // ---- out there (scenes/Cosmos.js): him at the galaxies' scale, at Nekron; his hand in through Nekron's ribs for his heart
    await this.vsCosmosIn(nk, et, vs);
    const cs = vs.cosmos.scene;
    const NP = COSMOS_FIGHT.nekron.clone(), SP = NP.clone().add(V(9, 1.5, 7));
    this.vsTitan(nk, NP, yawTo(NP, SP));
    cs.add(s.holder);
    s.holder.visible = true;
    s.holder.scale.setScalar(TITAN.scale * 0.92);
    // (out there no light but the galaxies' falls on him: his white lit from inside, or it was a grey figure against the dark)
    s.rig.su.uYEmit.value.setRGB(0.58, 0.6, 0.7);
    const sAt = (p) => s.holder.position.copy(p).add(V(0, s.hips * s.holder.scale.y, 0));
    sAt(SP);
    s.yaw = yawTo(SP, NP);
    s.holder.rotation.set(0, s.yaw, 0, 'YXZ');
    s.anim.play(still(POSES.flyFast, 0.3), 0);
    n.anim.lookAt(() => s.head(), 0.5);
    s.anim.lookAt(() => n.head(), 0.5);
    vs.nekLamp.intensity = 5; vs.nekLamp.position.copy(NP).add(V(4, 14, 10));
    // (from beside them, the Milky Way under them: him at Nekron)
    // (from Andromeda's side of them, looking away from it: against it they were two silhouettes in its glare)
    const mid = NP.clone().lerp(SP, 0.5), across = V(-(SP.z - NP.z), 0, SP.x - NP.x).normalize();
    if (across.dot(ANDROMEDA.clone().sub(mid).setY(0)) < 0) across.negate();
    director.cut(mid.clone().addScaledVector(across, 24).add(V(0, 7, 0)), mid.clone().add(V(0, 6, 0)), 50);
    await this.ui.fade(0, 0.4);
    audio.whoosh?.(1.1, 0.6);
    const heart = n.rig.bonePosition('chest', V(0, 0, 0)), before = heart.clone().addScaledVector(V(Math.sin(n.yaw), 0, Math.cos(n.yaw)), 2.4 * TITAN.scale * 0.35).sub(V(0, s.hips * s.holder.scale.y * 0.9, 0));
    await tween(0.9, (k) => sAt(SP.clone().lerp(before, ease.in(k))), ease.linear);
    s.yaw = yawTo(before, NP); s.holder.rotation.set(0, s.yaw, 0, 'YXZ');
    // (close enough for his arm to reach it: his shoulder nine-tenths of his arm from the heart. From where he stopped, it was
    // twice his arm away, and his hand hung in the air a metre and a half short)
    // (and low enough that it's down at his chest he reaches, his shoulder a little over the heart: at his own height his
    // chest was at Nekron's face)
    const nf = V(Math.sin(n.yaw), 0, Math.cos(n.yaw)), hp = this.vsHeartAt(n);
    let sh = s.rig.bonePosition('upperArm_R', V(0, 0, 0));
    const arm = sh.distanceTo(s.rig.bonePosition('foreArm_R', V(0, 0, 0))) + s.rig.bonePosition('foreArm_R', V(0, 0, 0)).distanceTo(s.rig.bonePosition('hand_R', V(0, 0, 0)));
    before.y += hp.y + 0.12 * TITAN.scale - sh.y;
    sAt(before);
    s.holder.updateMatrixWorld(true);
    sh = s.rig.bonePosition('upperArm_R', V(0, 0, 0));
    before.addScaledVector(nf, -(Math.hypot(sh.x - hp.x, sh.z - hp.z) - Math.sqrt(Math.max(0, (arm * 0.9) ** 2 - (sh.y - hp.y) ** 2))));
    sAt(before);
    audio.impact?.(1.4);
    director.shake?.(0.5, 0.5);
    // (in close, from beside them: his white fist in among the black ribs, on the heart)
    s.body?.hold?.('R', true);
    s.anim.reach('R', () => this.vsHeartAt(n), { rate: 9 });
    this.vsHeart(nk, vs, true);
    const hc = hp.clone().lerp(s.head(), 0.25);
    // (from Sinestro's right, where his arm goes in: Nekron's left, away from his scythe, whose sleeve and haft the camera
    // stood in from the other side)
    const side = across.dot(s.rig.bonePosition('upperArm_R', V(0, 0, 0)).sub(s.rig.bonePosition('upperArm_L', V(0, 0, 0)))) > 0 ? 1 : -1;
    director.cut(hc.clone().addScaledVector(across, 9 * side).add(V(0, 1.2, 0)), hc.clone(), 40);
    await wait(0.6);
    // (Nekron's word, his face three-quarter from the side the camera's on: a close-up from before his face stood inside
    // Sinestro, an arm's length from it, and over Sinestro's shoulder his head hid Nekron's)
    {
      const nh = n.head().clone();
      director.cut(nh.clone().addScaledVector(across, 4.5 * side).addScaledVector(nf, 1.6).add(V(0, 0.3, 0)), nh.clone().add(V(0, -0.15, 0)), 30);
    }
    await this.kpSay(n, 'nekVs1');
    // he pulls; it holds; the black up his arm; the white flickering in him
    director.cut(hc.clone().addScaledVector(across, 8 * side).add(V(0, 1.0, 0)), hc.clone().lerp(s.head(), 0.5), 40);
    audio.strain?.(3, 0.5);
    this.kpSay(s, 'sinVs1').catch(console.warn);
    // (the white guttering in him, going toward his yellow: by its brightness and colour, not the sweep, which below 1 bared
    // Abin Sur's green under his uniform and lit a white band across his waist)
    whiteLantern(s.rig, 1);
    const su = s.rig.su;
    await tween(3.0, (k) => {
      // (hauling at it, his hand kept on it: his body heaves back and in, a little)
      sAt(before.clone().addScaledVector(nf, 0.22 * Math.sin(k * 9) * k));
      const fl = 1 - 0.6 * k * (0.5 + 0.5 * Math.sin(k * 40)), y = 1 - fl;
      su.uYGlow.value.setRGB(1.25 * fl + 0.6 * y, 1.3 * fl + 0.42 * y, 1.45 * fl);
      su.uYEmit.value.setRGB(0.58 * fl + 0.2 * y, 0.6 * fl + 0.13 * y, 0.7 * fl);
      su.uYCol.value.setRGB(0.92, 0.94 - 0.2 * y, 1.0 - 0.75 * y);
      vs.heartK = k;
    }, ease.linear);
    await this.ringSay('ringVs3');
    // the light out of him: a flash, white off him back into the dark, his yellow back; him thrown off, falling, small
    g.uFlashColor.value.setRGB(1.2, 1.2, 1.3);
    g.uFlash.value = 0.6;
    tween(0.7, (k) => (g.uFlash.value = 0.6 * (1 - k)), ease.out).then(() => g.uFlashColor.value.copy(fc0)).catch(console.warn);
    for (const [k, v] of Object.entries(et.palette)) { const u = s.rig.su[k]; if (u.value?.copy) u.value.copy(v); else u.value = v; }
    if (s.rig.emb) { s.rig.emb.uEmbMap.value = symbolTexture('fear', 'mask'); s.rig.emb.uEmbLight.value.setRGB(0.9, 0.84, 0.62); s.rig.emb.uEmbDark.value.setRGB(0.022, 0.02, 0.014); s.rig.emb.uEmbGlow.value.setRGB(0.32, 0.26, 0.05); }
    whiteRing(s.ring, false);
    et.sinLight.color.setRGB(1, 0.82, 0.3);
    s.anim.reach('R', null, { rate: 4 });
    this.vsHeart(nk, vs, false);
    s.anim.play(still(THROWN, 0), 0.1);
    audio.impact?.(1.2);
    const away = s.holder.position.clone().add(V(14, -10, 16));
    await tween(1.2, (k) => { s.holder.position.lerp(away, 0.08); s.holder.scale.setScalar(TITAN.scale * 0.92 * (1 - 0.9 * k)); }, ease.linear);
    // ---- back on the street: him down out of the sky, a streak of yellow, onto the road
    await this.vsCosmosOut(nk, et, vs);
    const land = COLUMN.clone().add(V(-3.5, 0, 3.0));
    s.holder.scale.setScalar(1);
    nk.street.scene.add(s.holder);
    s.holder.visible = false;
    player.lookAt(() => V(-20, 140, -30), 0.6);
    this.halClose(0.05);
    await this.ui.fade(0, 0.3);
    await this.say('halVs6');
    director.cut(HAL_AT.clone().add(V(-6.0, 1.4, 7.5)), land.clone().add(V(0, 4, 0)), 58);
    audio.whoosh?.(0.8, 0.6);
    s.holder.visible = true;
    await tween(0.8, (k) => { s.holder.position.copy(land.clone().add(V(-30 * (1 - k), 90 * (1 - k) + s.hips * 0.6, 20 * (1 - k)))); vs.trail.emit(3, (q, v) => { q[0] = s.holder.position.x; q[1] = s.holder.position.y; q[2] = s.holder.position.z; v[0] = v[1] = v[2] = 0; }, { life: 0.7, size: [0.7, 0], color: [[1.6, 1.25, 0.3, 1], [0.6, 0.4, 0.05, 0]] }); }, ease.in);
    audio.impact?.(1.5);
    director.shake?.(0.6, 0.6);
    landFx(nk.ash, land.clone().add(V(0, 0.05, 0)), { audio: null, director: null, strength: 1.4 });
    s.place(land, yawTo(land, HAL_AT));
    s.anim.play(still(POSES.kneel, 0.4), 0.1);
    tween(1.0, (k) => (et.sinLight.intensity = 2.2 * (1 - 0.7 * k)), ease.out).catch(console.warn);
    await wait(0.8);
    this.qwClose(s, 0.05, -1);
    await this.kpSay(s, 'sinVs2');
    void player;
  },

  // his light white: the ring's aura on him, and every construct he makes while it is (the light's own, not the green)
  vsWhite(on) {
    const vs = this.vs, p = this.powers;
    vs.whiteOff?.();
    vs.whiteOff = null;
    const g = this.engine.gradeUniforms;
    if (!on) { constructLight(); constructGhost(); p.aura?.color.set(0x55ff88); p.tracerMesh?.material.color.setRGB(0.6, 3.6, 1.4); p.path?.material.color.setRGB(0.5, 1.7, 1.2); g.uFlashColor.value.setRGB(0.55, 1.6, 0.75); return; }
    // (white reads as light only bright: at the green's brightness it was a grey card of a shield)
    const seen = new WeakSet(), C = new THREE.Color(0.8, 0.84, 0.92), R = new THREE.Color(1.5, 1.55, 1.7);
    constructLight(C, R);
    const GH = new THREE.Color(0.9, 0.95, 1.1);
    constructGhost(GH);
    vs.whiteOff = onFrame(() => {
      for (const gm of Object.values(p.ghost ?? {})) gm.traverse((o) => { const u = o.material?.uniforms; if (u?.uRim) u.uRim.value.copy(R); if (u?.uColor && !u.uColor.value.equals(GH) && u.uColor.value.g > u.uColor.value.r * 1.4) u.uColor.value.copy(GH); if (o.isLine && o.material.color) o.material.color.copy(GH); });
      // (each frame: attaching the ring to a scene makes its aura again, green; and a flash's colour put back after it is)
      p.aura?.color.setRGB(this.vs?.inCosmos ? 0.3 : 0.8, this.vs?.inCosmos ? 0.3 : 0.8, this.vs?.inCosmos ? 0.32 : 0.84);
      p.tracerMesh?.material.color.setRGB(2.4, 2.45, 2.6);
      p.path?.material.color.setRGB(1.2, 1.22, 1.3);
      g.uFlashColor.value.setRGB(1.2, 1.22, 1.3);
      for (const b of [p.beam, ...p.live.map((c) => c.beam)]) b?.material?.uniforms?.uColor?.value.setRGB(2.0, 2.05, 2.2);
      for (const c of p.live) {
        if (seen.has(c) || !c.mesh?.userData?.u) continue;
        seen.add(c);
        for (const u of [c.mesh.userData.u, c.mesh.userData.ou]) if (u) { u.uColor.value.copy(C); u.uRim.value.copy(R); }
        if (c.mesh.userData.trailU) c.mesh.userData.trailU.uTrail.value.set(1.2, 1.22, 1.3);
      }
      const sh = p.shield?.mesh;
      if (sh && !seen.has(sh)) { seen.add(sh); for (const u of [sh.userData.u, sh.userData.ou]) if (u) { u.uColor.value.copy(C); u.uRim.value.copy(R); } }
    });
  },

  // Nekron at the galaxies' scale (his street rig, carried out there with his scythe)
  vsTitan(nk, at, yaw) {
    const n = nk.nekron, cs = this.vs.cosmos.scene;
    cs.add(n.holder);
    if (nk.scythe) cs.add(nk.scythe);
    n.holder.visible = true;
    n.holder.scale.setScalar(TITAN.scale);
    n.yaw = yaw;
    n.holder.position.copy(at).add(V(0, n.hips * TITAN.scale, 0));
    n.holder.rotation.set(0, yaw, 0, 'YXZ');
    n.anim.play(still(POSES.hover, 0.5), 0.2);
  },
  // and back on the street, where he was (the island's sky's giant)
  vsTitanBack(nk) {
    const n = nk.nekron, sc = nk.street.scene;
    sc.add(n.holder);
    if (nk.scythe) sc.add(nk.scythe);
    this.etGiants(nk, this.et);
  },

  // his heart, in among his ribs: a black thing that beats, and the threads of his dark that hold it
  // a tendril of his dark: a tapering sinew from `a` to `b`, black and wet with his violet in it, writhing (`span(a, b, k, t)`:
  // k its thickness, 0 hides it); its rings worked out each frame along a wandering line between the two
  vsTendril(scene, r0, seed = 0) {
    const RINGS = 24, SIDES = 7, n = RINGS * SIDES;
    const pos = new Float32Array(n * 3), idx = [];
    for (let i = 0; i + 1 < RINGS; i++) for (let j = 0; j < SIDES; j++) { const a = i * SIDES + j, b = i * SIDES + ((j + 1) % SIDES), c = a + SIDES, d = b + SIDES; idx.push(a, c, b, b, c, d); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setIndex(idx);
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x060409, roughness: 0.22, metalness: 0.3, emissive: new THREE.Color(0.22, 0.07, 0.55), emissiveIntensity: 0.45 }));
    mesh.frustumCulled = false;
    mesh.visible = false;
    scene.add(mesh);
    const d = V(0, 0, 0), e1 = V(0, 0, 0), e2 = V(0, 0, 0), c = V(0, 0, 0), up = V(0, 1, 0);
    return {
      mesh,
      span: (a, b, k, t = 0) => {
        if (!(k > 0)) { mesh.visible = false; return; }
        d.subVectors(b, a);
        const len = d.length();
        if (len < 1e-4) { mesh.visible = false; return; }
        d.divideScalar(len);
        e1.crossVectors(d, Math.abs(d.y) > 0.9 ? V(1, 0, 0) : up).normalize();
        e2.crossVectors(d, e1).normalize();
        for (let i = 0; i < RINGS; i++) {
          const u = i / (RINGS - 1), env = Math.sin(Math.PI * u);
          // (it wanders off the line between its ends, more in the middle, and writhes)
          const w1 = env * len * 0.08 * Math.sin(u * 7.1 + t * 2.3 + seed * 2.1), w2 = env * len * 0.06 * Math.sin(u * 5.3 - t * 1.7 + seed * 3.7);
          c.copy(a).addScaledVector(d, u * len).addScaledVector(e1, w1).addScaledVector(e2, w2);
          const r = r0 * k * (1 - 0.75 * u) * (1 + 0.25 * Math.sin(u * 23 + t * 6 + seed));
          for (let j = 0; j < SIDES; j++) {
            const th = (j / SIDES) * Math.PI * 2, o = (i * SIDES + j) * 3;
            pos[o] = c.x + (e1.x * Math.cos(th) + e2.x * Math.sin(th)) * r;
            pos[o + 1] = c.y + (e1.y * Math.cos(th) + e2.y * Math.sin(th)) * r;
            pos[o + 2] = c.z + (e1.z * Math.cos(th) + e2.z * Math.sin(th)) * r;
          }
        }
        geo.attributes.position.needsUpdate = true;
        geo.computeVertexNormals();
        mesh.visible = true;
      },
    };
  },

  // where his heart is: at the front of his ribs, a little left of the middle and up
  vsHeartAt(n, out = V(0, 0, 0)) {
    return n.rig.bonePosition('chest', out).add(_hf.set(Math.sin(n.yaw), 0, Math.cos(n.yaw)).multiplyScalar(0.09 * TITAN.scale)).add(_hf.set(-0.04 * TITAN.scale, 0.08 * TITAN.scale, 0));
  },

  vsHeart(nk, vs, on) {
    const n = nk.nekron, cs = vs.cosmos.scene;
    if (!vs.heart) {
      const geo = new THREE.SphereGeometry(0.1, 20, 14);
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setXYZ(i, p.getX(i) * (1 - 0.3 * y / 0.16), y * 1.25, p.getZ(i) * 0.85); }
      geo.computeVertexNormals();
      // (black, wet, lit from inside by his violet, its own light on the ribs round it and on Sinestro's fist; the threads
      // of his dark that hold it, out to the ribs)
      vs.heart = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x050307, roughness: 0.2, metalness: 0.2, emissive: 0x3a12a0, emissiveIntensity: 0.55 }));
      vs.heart.visible = false;
      cs.add(vs.heart);
      vs.heartLight = new THREE.PointLight(0x8a5cff, 0, 4 * TITAN.scale, 2);
      cs.add(vs.heartLight);
      vs.heartThreads = [0, 1, 2, 3].map((i) => this.vsTendril(cs, 0.05 * TITAN.scale, i));
      vs.heartBeat = onFrame((dt) => {
        if (!vs.heart.visible) return;
        vs.heartT = (vs.heartT ?? 0) + dt;
        const c = this.vsHeartAt(n, _a);
        const beat = 1 + 0.12 * Math.pow(Math.max(0, Math.sin(vs.heartT * 5.5)), 6);
        vs.heart.position.copy(c);
        vs.heart.scale.setScalar(TITAN.scale * beat * (1 + 0.25 * (vs.heartK ?? 0) * Math.sin(vs.heartT * 30)));
        vs.heartLight.position.copy(c).add(_b.set(Math.sin(n.yaw), 0.3, Math.cos(n.yaw)).multiplyScalar(0.5 * TITAN.scale));
        vs.heartLight.intensity = 4 * beat;
        // (the threads: from it out to his ribs, and while Sinestro pulls, up his arm)
        const s = this.nk.sin, k = vs.heartK ?? 0;
        vs.heartThreads.forEach((th, i) => {
          const a = i * 1.7 + 0.4, out = c.clone().add(V(Math.cos(a) * 0.45 * TITAN.scale, (i - 1.5) * 0.25 * TITAN.scale, Math.sin(a) * 0.3 * TITAN.scale));
          const to = s && k > 0 && i < 2 ? s.rig.bonePosition(i ? 'foreArm_R' : 'hand_R', V(0, 0, 0)).lerp(s.rig.bonePosition('upperArm_R', V(0, 0, 0)), k * 0.6) : out;
          th.span(c, to, 0.6 + 0.4 * beat, vs.heartT);
        });
      });
    }
    vs.heart.visible = on;
    if (!on) { vs.heartLight.intensity = 0; for (const th of vs.heartThreads) th.span(V(), V(0, 1, 0), 0); }
  },

  // into the galaxies (scenes/Cosmos.js) and back out to the street: the scene changed under a flash of white
  async vsCosmosIn(nk, et, vs) {
    const { engine, player, powers, audio } = this, g = engine.gradeUniforms, c = vs.cosmos;
    await this.ui.fade(1, 0.25);
    this.show(c);
    vs.inCosmos = true;
    player.spawn(c.physics, c.scene, COSMOS_FIGHT.hal.clone(), yawTo(COSMOS_FIGHT.hal, COSMOS_FIGHT.nekron));
    player.airborne(V(0, 0, 0));
    player.ground = () => -1e4;
    powers.attach({ scene: c.scene, physics: c.physics, ground: () => -1e4, floor: () => -1e4, canLand: () => false, center: V(0, 0, 0), radius: 220, ceiling: 220, water: -1e5 });
    this.ambience(audio.pad?.([27.5, 41.2, 55, 82.4], 0.03, { cutoff: 700 }));
    void g; void et; void nk;
  },
  async vsCosmosOut(nk, et, vs) {
    const { player, powers } = this;
    await this.ui.fade(1, 0.3);
    vs.inCosmos = false;
    this.vsTitanBack(nk);
    this.show(nk.street);
    player.spawn(nk.street.physics, nk.street.scene, player.position.y < -50 ? HAL_AT.clone() : HAL_AT.clone(), yawTo(HAL_AT, NEK_AT));
    player.ground = () => 0;
    powers.attach(this.nkAttach(nk));
    nk.street.scene.userData.far = this.engine.camera.far = 5000;
    this.engine.camera.updateProjectionMatrix();
    void et;
  },

  // ---- 5. The light comes back down, and it's his: the white up him; up it into the sky; out among the galaxies, at
  // Nekron's size
  async vsHal(nk, et, vs) {
    const { director, audio, player, engine } = this, g = engine.gradeUniforms;
    vs.colK = 1; vs.column.visible = true;
    nk.gan.root.rotation.y = yawTo(nk.gan.root.position, player.position);
    await this.gClose(nk.gan, 0.05, 0.3, 30);
    await this.gSay('ganVs4', nk.gan);
    // up off his knee into it
    player.animator.play(player.loco, 0.4);
    player.autoAnim = true;
    const toC = COLUMN.clone().sub(player.position).setY(0).normalize(), side = V(toC.z, 0, -toC.x);
    director.cut(player.position.clone().addScaledVector(toC, -2.4).addScaledVector(side, 1.4).add(V(0, 1.5, 0)), COLUMN.clone().add(V(0, 1.4, 0)), 48);
    await Promise.race([player.walkTo(COLUMN.clone(), player.walkSpeed * 0.8), wait(3.4)]);
    player.place(COLUMN.clone(), yawTo(COLUMN, HAL_AT));
    player.autoAnim = false;
    player.animator.play(still(POSES.ringForward, 0.3), 0.3);
    const f = V(Math.sin(player.yaw), 0, Math.cos(player.yaw)), r = V(f.z, 0, -f.x);
    director.cut(COLUMN.clone().addScaledVector(f, 3.8).addScaledVector(r, 1.2).add(V(0, 0.9, 0)), COLUMN.clone().add(V(0, 1.1, 0)), 40);
    director.move(COLUMN.clone().addScaledVector(f, 2.9).addScaledVector(r, 0.8).add(V(0, 1.3, 0)), COLUMN.clone().add(V(0, 1.35, 0)), 3, ease.inOut, 38);
    const fc0 = g.uFlashColor.value.clone();
    g.uFlashColor.value.setRGB(1.25, 1.28, 1.4);
    whiteRing(this.ring);
    this.vsWhite(true);
    et.halLight.intensity = 1.1;
    vs.colLight.intensity = 2.0;
    audio.ringChime?.();
    await tween(2.4, (k) => et.setWhite?.(k), ease.inOut);
    g.uFlash.value = 0.5;
    audio.impact?.(1.2);
    await tween(0.9, (k) => (g.uFlash.value = 0.5 * (1 - k)), ease.out);
    g.uFlashColor.value.copy(fc0);
    await this.ringSay('ringEt5');
    this.halClose(0.05);
    await this.say('halEt4');
    // up it
    director.cut(COLUMN.clone().add(V(-4.0, 0.6, 6.0)), COLUMN.clone().add(V(0, 8, 0)), 60);
    audio.takeoff?.();
    player.animator.play(still(POSES.flyFast, 0.3), 0.3);
    await tween(2.4, (k) => { const e = ease.in(k); player.object.position.copy(COLUMN).add(V(0, 220 * e * e, 0)); player.object.scale.setScalar(1 + 30 * e * e); director.look.lerp(player.object.position.clone().add(V(0, 1, 0)), 0.3); }, ease.linear);
    player.object.scale.setScalar(1);
    vs.column.visible = false; vs.colK = 0; vs.colLight.intensity = 0;
    if (vs.colLife) { nk.field.remove(vs.colLife); vs.colLife = null; }
    player.animator.play(player.loco, 0.3);
    player.autoAnim = true;
  },

  // ---- 6. Out there with him: the fight, played. Every blow barely marks him and he heals it before the next
  async vsFightA(nk, et, vs) {
    const { hud, powers, player, engine, director } = this, n = nk.nekron;
    await this.vsCosmosIn(nk, et, vs);
    this.vsTitan(nk, COSMOS_FIGHT.nekron.clone(), yawTo(COSMOS_FIGHT.nekron, COSMOS_FIGHT.hal));
    n.anim.lookAt(this.headOf(player.rig), 0.4);
    et.halLight.intensity = 0;
    // (from behind him, Nekron across the galaxies from him)
    director.cut(COSMOS_FIGHT.hal.clone().add(V(4, 2.5, 8)), COSMOS_FIGHT.nekron.clone().add(V(0, 8, 0)), 50);
    await this.ui.fade(0, 0.5);
    await wait(0.8);
    this.qwClose(n, 0.05, 0.35);
    await this.kpSay(n, 'nekVs2');
    this.halClose(0.05);
    await this.say('halVs2');
    vs.boss = this.vsBossStart(nk, vs, { phase: 'sealed' });
    powers.setCharge(100);
    powers.health = powers.maxHealth ?? 100;
    powers.regen = 2.0;
    Object.assign(powers.enabled, { hud: true, constructs: true, flight: true });
    hud.show(true);
    if (!powers.selected) powers.arm(constructInfo('fist'));
    powers.addTarget(vs.tg);
    player.lookAt(null);
    player.camExtra = 6;
    this.giveControl('Fight Nekron');
    hud.tutorial({ kicker: 'Among the galaxies', n: 1, of: 1, title: 'Nekron', html: 'Watch for his moves: <b>guard</b> as they come (parry, and he’s open), get out of his scythe’s sweep, keep clear of his hand.' });
    wait(10).then(() => hud.tutorial(null)).catch(console.warn);
    const floor = onFrame(() => (powers.health = Math.max(powers.health, 20)));
    const t0 = engine.time;
    let told = 0;
    const run = onFrame(() => {
      const t = engine.time - t0;
      if (told === 0 && vs.boss.hits >= 5) { told = 1; this.ringSay('ringVs4'); }
      if (told === 1 && t > 26) { told = 2; this.sgLine('halVs3', null); }
    });
    await waitFor(() => engine.time - t0 > FIGHT_A.time || vs.boss.hits >= FIGHT_A.hits);
    run(); floor();
    await this.vsBossHold(vs);
    this.takeControl();
    hud.show(false); hud.tutorial(null); hud.boss(null);
  },

  // ---- 7. Ganthet, through the ring: Hand. And Hal's answer
  async vsReveal(nk, et, vs) {
    const { director, player } = this, n = nk.nekron;
    const hp = player.position.clone(), np = n.holder.position.clone();
    const mid = hp.clone().lerp(np, 0.5), across = V(-(np.z - hp.z), 0, np.x - hp.x).normalize();
    // (Nekron holding off, waiting, while the voice comes through: Hal, his ring up to his ear; Nekron; Hal again)
    n.anim.lookAt(this.headOf(player.rig), 0.4);
    player.lookAt(() => n.head(), 0.5);
    director.cut(mid.clone().addScaledVector(across, 22).add(V(0, 5, 0)), mid.clone().add(V(0, 3, 0)), 50);
    await this.ringSay('ringVs5');
    // (his ring hand up before his face, the voice out of it)
    player.autoAnim = false;
    player.animator.play(still(POSES.ringForward, 0.3), 0.3);
    const f = V(Math.sin(player.yaw), 0, Math.cos(player.yaw)), r = V(f.z, 0, -f.x);
    director.cut(hp.clone().addScaledVector(f, 2.6).addScaledVector(r, 0.9).add(V(0, 1.5, 0)), hp.clone().add(V(0, 1.35, 0)), 40);
    await this.say('ganVs2');
    this.halClose(0.05);
    await this.say('halVs4');
    this.qwClose(n, 0.05, 0.35);
    await this.say('ganVs3');
    player.animator.play(player.loco, 0.4);
    player.autoAnim = true;
    this.halClose(0.05);
    await this.say('halVs5');
    void vs; void et;
  },

  // ---- Nekron among the galaxies (ours, the comics' power): he holds off at `TITAN.keep`, turning about Hal, and picks
  // from four moves, each with its tell: the scythe's sweep (a band of dark through the arc in front of him: out of its
  // plane, or guard), black lightning (guard or parry, three at a time), his hand (a lunge: guarded he's shoved off, parried
  // he reels, reaching Hal he drains him), the nova (a shell of black out of him: guard as it passes). Each move's end and a
  // parry leave him open (`TITAN.open`). Every move kills stars where it goes (the cosmos's field). `phase`: 'sealed' (Hand
  // his anchor: he hardly marks and heals at once), 'cut' (the anchor gone: he takes it, slowly), 'held' (the banishment)
  vsBossStart(nk, vs, { phase = 'sealed' } = {}) {
    const { player, powers, audio, engine, hud } = this, n = nk.nekron, c = vs.cosmos, T = TITAN;
    // (one at a time: the last one's frame and his death in the stars taken off first)
    if (vs.boss?.off) { vs.boss.off(); if (vs.boss.deathSrc) c.field.remove(vs.boss.deathSrc); }
    vs.shoulder0 ??= player.shoulder;
    player.shoulder = 0.95; // (over his right shoulder: behind him, Nekron was hidden behind Hal)
    const b = { phase, health: vs.boss?.health ?? T.health, state: 'move', t: 0, cool: 2.2, hits: 0, open: 0, move: null, vel: V(0, 0, 0), pos: n.holder.position.clone().sub(V(0, n.hips * T.scale, 0)), angle: 0, pushed: 0, paused: false, deathSrc: null };
    vs.boss = b;
    const S = T.scale, field = c.field;
    const foot = () => b.pos;
    const chest = (out = V(0, 0, 0)) => n.rig.bonePosition('chest', out);
    const place = () => { n.holder.position.copy(b.pos).add(V(0, n.hips * S, 0)); n.holder.rotation.set(0, n.yaw, 0, 'YXZ'); vs.tg.position.copy(chest(_a)); vs.rb.setTranslation(vs.tg.position, true); vs.rb.setLinvel({ x: 0, y: 0, z: 0 }, true); };
    // (his death where he goes: the stars round him going out)
    b.deathSrc = field.add({ at: () => b.pos, r: 5.5, death: 0.9, ragged: 0.5 });
    const kill = (at, r = 3, k = 2.5, life = 0.6) => { const s = field.add({ at: at.clone(), r, death: k, ragged: 0.6 }); wait(life).then(() => field.remove(s)).catch(console.warn); };
    const bolt = (i, from, to, k) => { const s = vs.cBolts[i]; if (!from) { s.visible = false; return; } s.visible = true; s.position.copy(from); s.lookAt(to); s.rotateX(-Math.PI / 2); s.scale.set(S * 0.6, from.distanceTo(to), S * 0.6); s.userData.uniforms.uOpacity.value = 0.9 * k; };
    const hurt = (amount, from, knock = 0) => { powers.damage(amount,null,'hit',knock,player.position.clone().sub(from).add(V(0,1,0))); this.input?.rumble?.(0.7, 0.5, 120); };
    // (thrown back: and the light in Hal, the Entity's, screaming at him as it does, now and then: the user's, cosmic)
    const reel = (dur = T.reel) => {
      b.state = 'reel'; b.t = dur; b.open = dur; n.anim.play(still(THROWN, 0), 0.12); audio.impact?.(1.0); vs.arc.visible = false; nk.scytheK = 0;
      if (engine.time - (vs.screamAt ?? -99) > 8) { vs.screamAt = engine.time; audio.cosmicScream?.(2.8, 0.4, 0.15); }
    };
    const choose = () => {
      const d = b.dist;
      const pool = d > 16 ? ['bolts', 'bolts', 'grasp'] : d > 8 ? ['reap', 'bolts', 'grasp', 'nova'] : ['nova', 'reap', 'reap'];
      let m = pool[Math.floor(Math.random() * pool.length)];
      if (m === b.last && Math.random() < 0.6) m = pool[(pool.indexOf(m) + 1) % pool.length];
      b.last = m;
      return m;
    };
    const P = V(0, 0, 0), toH = V(0, 0, 0), side = V(0, 0, 0);
    b.off = onFrame((dt) => {
      if (b.paused || !vs.inCosmos) return;
      P.copy(player.position).add(V(0, 1.0, 0));
      toH.copy(P).sub(chest(_b));
      b.dist = toH.length();
      const want = Math.atan2(toH.x, toH.z);
      n.yaw += THREE.MathUtils.clamp(((want - n.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI, -dt * 2.2, dt * 2.2);
      b.open = Math.max(0, b.open - dt);
      // (sealed: what's taken off him comes back at once, and never under his floor)
      if (b.phase === 'sealed') b.health = Math.min(T.health, b.health + T.sealed.regen * dt);
      hud.boss('Nekron', b.health / T.health);
      if (b.state === 'move') {
        // about Hal at his distance, turning round him, rising and falling with him
        b.angle += dt * 0.35;
        const r = THREE.MathUtils.clamp(b.dist, T.keep[0], T.keep[1]);
        side.set(toH.z, 0, -toH.x).normalize();
        const goal = P.clone().sub(toH.clone().setY(0).normalize().multiplyScalar(r)).addScaledVector(side, Math.sin(b.angle) * 4).sub(V(0, S * 1.3, 0));
        b.vel.addScaledVector(goal.sub(b.pos), dt * 1.6).multiplyScalar(Math.max(0, 1 - dt * 1.8));
        if (b.vel.length() > T.speed) b.vel.setLength(T.speed);
        b.pos.addScaledVector(b.vel, dt);
        if ((b.cool -= dt) <= 0) { b.move = choose(); b.state = 'tell'; b.t = T[b.move].tell; b.k = 0; this.vsTell(nk, vs, b); }
      } else if (b.state === 'tell') {
        b.t -= dt; b.k = 1 - b.t / T[b.move].tell;
        this.vsTellStep(nk, vs, b, dt);
        if (b.t <= 0) { b.state = 'strike'; b.t = 0; b.k = 0; b.struck = 0; }
      } else if (b.state === 'strike') {
        b.t += dt;
        const m = b.move;
        if (m === 'reap') {
          // the sweep: the blade round from his right to his left through the front, the band of dark with it
          const k = Math.min(1, b.t / T.reap.sweep), a = n.yaw + Math.PI / 2 - Math.PI * k;
          // (his whole body into it: turned with the blade, back again after)
          n.holder.rotation.y = n.yaw + 0.55 * Math.sin(Math.PI * (0.5 - k));
          const tip = chest(_a).add(V(Math.sin(a) * T.reap.reach, -0.5 * S, Math.cos(a) * T.reap.reach));
          nk.scytheAim = tip; nk.scytheK = 1;
          vs.arc.visible = true; vs.arc.material.opacity = 0.55 * (1 - k * 0.5);
          vs.arc.position.copy(chest(_b)).add(V(0, -0.5 * S, 0)); vs.arc.rotation.set(-Math.PI / 2, 0, n.yaw + Math.PI / 2 - Math.PI * k, 'YXZ');
          vs.arc.scale.setScalar(T.reap.reach);
          if (Math.random() < 0.6) kill(tip, 3.5, 3, 0.4);
          // (it reaches Hal when the blade's bearing passes his)
          const bear = Math.atan2(toH.x, toH.z), rel = ((bear - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
          if (!b.struck && Math.abs(rel) < 0.18 && b.dist < T.reap.reach + 1 && Math.abs(P.y - (chest(_b).y - 0.5 * S)) < T.reap.band) {
            b.struck = 1;
            const g = powers.guardHit(chest(_b),P,22);
            if (g === 'parry') reel();
            else if (g === 'block') hurt(T.reap.chip, chest(_b));
            else hurt(T.reap.damage, chest(_b), 22);
          }
          if (k >= 1 && b.state === 'strike') { vs.arc.visible = false; nk.scytheK = 0; b.state = 'recover'; b.t = T.recover; b.open = T.recover; }
        } else if (m === 'bolts') {
          const i = Math.floor(b.t / T.bolts.gap);
          if (i < T.bolts.n && i >= b.struck) {
            b.struck = i + 1;
            const from = n.rig.bonePosition('hand_L', V(0, 0, 0)), to = P.clone().add(V((Math.random() - 0.5) * 0.6, 0, (Math.random() - 0.5) * 0.6));
            audio.thunder?.(0.35);
            const g = powers.guardHit(from, to);
            tween(0.22, (k) => bolt(i, from, to, 1 - k), ease.linear).then(() => bolt(i, null)).catch(console.warn);
            kill(from.clone().lerp(to, 0.5), 3, 2.5, 0.5);
            if (g === 'parry' && i === T.bolts.n - 1) reel(1.4);
            else if (g === 'block') hurt(2, from);
            else if (!g) hurt(T.bolts.damage, from, 6);
          }
          if (b.t > T.bolts.gap * T.bolts.n + 0.2 && b.state === 'strike') { b.state = 'recover'; b.t = T.recover * 0.8; b.open = b.t; }
        } else if (m === 'grasp') {
          // his hand at Hal: a lunge
          const k = Math.min(1, b.t / T.grasp.lunge);
          b.pos.addScaledVector(toH.clone().setY(toH.y * 0.5).normalize(), T.grasp.speed * dt * (1 - k * 0.5));
          if (!b.struck && b.dist < T.grasp.reach * S * 0.6) {
            b.struck = 1;
            const g = powers.guardHit(chest(_b),P,26);
            if (g === 'parry') reel();
            else if (g === 'block') { hurt(3, chest(_b)); b.state = 'recover'; b.t = T.recover; b.open = T.recover; }
            else { hurt(T.grasp.drain, chest(_b), 26); kill(P, 4, 3, 0.8); this.hud.callout?.('Drained', 'block'); }
          }
          if (k >= 1 && b.state === 'strike') { b.state = 'recover'; b.t = T.recover; b.open = T.recover; }
        } else if (m === 'nova') {
          const r = b.t * T.nova.speed;
          vs.shell.visible = true;
          vs.shell.position.copy(chest(_b));
          vs.shell.scale.setScalar(Math.max(0.1, r));
          vs.shell.material.uniforms.uK.value = Math.max(0, 1 - r / T.nova.max);
          if (b.t < 0.05) { audio.explosion?.(0.5); this.director.shake?.(0.35, 0.6); }
          // (the stars it passes go out)
          if (Math.random() < 0.5) { const a = Math.random() * 6.28; kill(chest(_b).add(V(Math.cos(a) * r, 0, Math.sin(a) * r)), 4, 3, 0.4); }
          if (!b.struck && Math.abs(b.dist - r) < T.nova.band) {
            b.struck = 1;
            const g = powers.guardHit(chest(_b),P,20);
            if (g === 'parry') { this.hud.callout?.('Parry', 'parry'); }
            else if (g === 'block') hurt(T.nova.chip, chest(_b));
            else hurt(T.nova.damage, chest(_b), 20);
          }
          if (r > T.nova.max) { vs.shell.visible = false; b.state = 'recover'; b.t = T.recover; b.open = T.recover; }
        }
      } else if (b.state === 'recover' || b.state === 'reel') {
        b.t -= dt;
        b.vel.multiplyScalar(Math.max(0, 1 - dt * 3));
        b.pos.addScaledVector(b.vel, dt);
        if (b.t <= 0) { b.state = 'move'; b.cool = 1.4 + Math.random() * 1.6; n.anim.play(still(POSES.hover, 0.5), 0.4); nk.scytheK = 0; nk.scytheAim = null; }
      }
      // (pushed by a blow: knocked back a little, whatever it did to him)
      if (b.pushed > 0) { b.pushed -= dt; b.pos.addScaledVector(b.push, dt); }
      place();
      vs.nekLamp.position.copy(chest(_a)).addScaledVector(toH.clone().normalize(), 2.2 * S).add(V(0, 1.2 * S, 0));
      vs.nekLamp.intensity = 9;
      vs.nekAura.position.copy(chest(_a)).addScaledVector(_b.copy(_a).sub(this.engine.camera.position).normalize(), 3 * S);
      vs.nekAura.material.opacity = 0.55;
      vs.halLamp.position.copy(player.position).add(V(0, 2.4, 1.2));
      vs.halLamp.intensity = 0.7;
    });
    return b;
  },

  // his moves' tells: what he does before each, so it can be read
  vsTell(nk, vs, b) {
    const { audio } = this, n = nk.nekron, S = TITAN.scale;
    if (b.move === 'reap') { audio.swordHum?.(); nk.scytheAim = n.holder.position.clone().add(V(-Math.sin(n.yaw) * 6, 2 * S, -Math.cos(n.yaw) * 6)); nk.scytheK = 0; }
    if (b.move === 'bolts') { audio.psychic?.(0.6); this.etAim(n, () => this.player.position.clone().add(V(0, 1, 0)), 'L'); }
    if (b.move === 'grasp') { audio.growl?.(0.8, 0.5); this.etAim(n, () => this.player.position.clone().add(V(0, 1, 0)), 'L'); }
    if (b.move === 'nova') { audio.riser?.(TITAN.nova.tell, 0.4); nk.scytheAim = n.holder.position.clone().add(V(0, 9 * S, 0)); nk.scytheK = 0; }
  },
  vsTellStep(nk, vs, b, dt) {
    const n = nk.nekron, S = TITAN.scale, k = b.k;
    if (b.move === 'reap' || b.move === 'nova') nk.scytheK = Math.min(1, k * 1.4);
    // (his dark gathering in to him: drawn in, darker the closer the move)
    if (Math.random() < 0.8) {
      const c = n.rig.bonePosition('chest', V(0, 0, 0));
      vs.cDark.emit(2, (q, v) => { const a = Math.random() * 6.28, e = (Math.random() - 0.5) * 2, r = 4 * S; q[0] = c.x + Math.cos(a) * r; q[1] = c.y + e * r * 0.5; q[2] = c.z + Math.sin(a) * r; v[0] = -Math.cos(a) * r * 1.4; v[1] = -e * r * 0.7; v[2] = -Math.sin(a) * r * 1.4; }, { life: 0.7, size: [0.6 * S, 0.1], color: [[0.04, 0.02, 0.08, 0.7], [0.01, 0.005, 0.02, 0]] });
    }
    if (b.move === 'bolts' || b.move === 'grasp') { const h = n.rig.bonePosition('hand_L', V(0, 0, 0)); vs.cSparks.emit(1, (q, v) => { q[0] = h.x; q[1] = h.y; q[2] = h.z; v[0] = (Math.random() - 0.5) * 2; v[1] = (Math.random() - 0.5) * 2; v[2] = (Math.random() - 0.5) * 2; }, { life: 0.3, size: [0.5, 0], color: [[0.5, 0.35, 1.2, 1], [0.1, 0.05, 0.3, 0]] }); }
    void dt; void vs;
  },

  // a blow on him: by the phase and whether he's open; it shoves him a little whatever it does
  vsHit(amount, point, dir, kind) {
    const vs = this.vs, b = vs?.boss;
    if (!b || b.paused) return 0;
    const T = TITAN, open = b.open > 0 ? T.open : 1;
    let mult = 1, floor = 0;
    if (b.phase === 'sealed') { mult = T.sealed.mult; floor = T.health * T.sealed.floor; }
    else if (b.phase === 'cut') { mult = 0.12; floor = T.health * 0.62; }
    else if (b.phase === 'held') { mult = 0; }
    const dealt = amount * mult * open * (kind === 'energy' ? 0.6 : 1);
    b.health = Math.max(floor, b.health - dealt);
    b.hits++;
    if (dir && amount >= 15 && b.phase !== 'held') react(this.nk.nekron.anim,dir,open > 1 ? 10 : 4);
    if (dir) { b.push = (b.push ?? V(0, 0, 0)).copy(dir).normalize().multiplyScalar(open > 1 ? 4 : 1.5); b.pushed = 0.3; }
    vs.cSparks.emit(open > 1 ? 30 : 10, (q, v) => { q[0] = point.x; q[1] = point.y; q[2] = point.z; v[0] = (Math.random() - 0.5) * 6; v[1] = (Math.random() - 0.5) * 6; v[2] = (Math.random() - 0.5) * 6; }, { life: 0.4, size: [0.25, 0], color: b.phase === 'sealed' ? [[0.4, 0.3, 0.9, 1], [0.05, 0.03, 0.15, 0]] : [[1.4, 1.4, 1.5, 1], [0.4, 0.4, 0.6, 0]] });
    if (b.phase === 'sealed' && (b.hits === 1 || b.hits % 7 === 0)) this.hud.callout?.('No effect', 'block');
    return dealt;
  },

  // everything he's doing stopped where it is (a cutscene over the fight)
  async vsBossHold(vs) {
    const b = vs.boss;
    if (!b) return;
    b.paused = true;
    if (vs.shoulder0 != null) this.player.shoulder = vs.shoulder0;
    this.player.camExtra = 0;
    vs.nekAura.material.opacity = 0;
    vs.arc.visible = false; vs.shell.visible = false;
    for (const s of vs.cBolts) s.visible = false;
    this.nk.scytheK = 0; this.nk.scytheAim = null;
    this.etAim(this.nk.nekron, null, 'L');
    this.powers.removeTarget(vs.tg);
    await wait(0);
  },
  vsBossGo(vs) { const b = vs.boss; if (!b) return; b.paused = false; b.state = 'move'; b.cool = 1.2; this.player.shoulder = 0.95; this.powers.addTarget(vs.tg); },
};
void HOUSE; void SPOTS; void ENTITY; void glowTexture;
