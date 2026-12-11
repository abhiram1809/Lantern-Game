import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { wait, waitFor, tween, ease, onFrame } from '../engine/Time.js';
import { assetUrl } from '../engine/Assets.js';
import { createSinestro, yellowLantern, createSinestroCorpsman, createKorugarian, createAmonSur, amonFrame, blackLantern, createRing, createSapphire, createIndigo, deadPerson, deadPersonK } from '../characters/Characters.js';
import { Animator } from '../characters/Rig.js';
import { makePose, still, POSES, igFlight } from '../characters/Poses.js';
import { sapFlight } from '../enemies/StarSapphire.js';
import { FearCorps, DEAD } from '../enemies/FearCorps.js';
import { Particles } from '../fx/Particles.js';
import { glowTexture } from '../fx/Textures.js';
import { createShaft } from '../fx/GreenLight.js';
import { constructMesh, fearLight, constructInfo } from '../powers/Constructs.js';
import { loadProps } from '../props/Props.js';
import { ZAMARON_PROPS, PLAZA, THRONE, GATE, LANDING, STAIR } from '../scenes/Zamaron.js';
import { blackRing, fearRing, indigoRing } from './Exile.js';
import { ownSkin } from './Gym.js';
import { throwTo, fall, landFx, riseFrom, seize, THROWN, CLAW_UP } from './Rising.js';

// Part Ten's fourth chapter, Act Two's first (`kept`, mixed into story/Night.js; methods and state `kp`): Zamaron, where
// Indigo-1 brings Hal for the first of the leaders. Blackest Night #2-3 and Green Lantern #47: Sinestro has come to Zamaron
// for the Korugarians the Sapphires keep in their crystals (ours: Part Seven's Kept, his people among them); Carol shuts him
// in crystal and his Corpsmen take her (the comics'); the black rings come down on the garden and the Kept who died in their
// crystals come up out of them, Amon Sur at their head (the dead Kept are ours, Amon the comics'); two lights end them, the
// truce (Carol lets Sinestro out), and green and yellow on Amon together; the two of them go with Hal and Indigo-1.
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const yawTo = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
const P = PLAZA; // (the citadel's floor, y 6; north is -z, the dais on its north side)
const HAL_AT = P.clone().add(V(0, 0, 4)); // where he comes down on the plaza, its middle (21 m off Sinestro: 40 and the wides lost them)
const IG_AT = HAL_AT.clone().add(V(2.4, 0, 0.8));
const SIN_AT = THRONE.clone().add(V(0, 3.0, 9)); // Sinestro over the plaza, 8 m before the dais, facing it
const CAROL_AT = THRONE.clone().add(V(0, 1.2, 1.2)); // Carol on the dais's top tier, facing him
const CORPS_AT = [SIN_AT.clone().add(V(-3.2, -0.6, 1.4)), SIN_AT.clone().add(V(3.2, -0.5, 1.2))];
const KOR_AT = [P.clone().add(V(-4.0, 0, -6)), P.clone().add(V(3.6, 0, -5.4)), P.clone().add(V(-6.6, 0, -3.8)), P.clone().add(V(6.2, 0, -3))];
const AMON_AT = P.clone().add(V(0, 0, -4)); // where Amon Sur comes down between them
const FREED = [0, 4, 6, 10]; // the Kept Sinestro has broken out (the Korugarians: Roam.keptFigures)
const RAISED = [1, 3, 5, 7, 9, 11]; // the Kept who died in their crystals (Rocketbox's people: their figures take deadPerson)
// the battle: Hal's health held at `floor`, the allies' bolts every `shot` s, Indigo-1's flash every `blink` s
const FIGHT = { floor: 22, shot: [1.6, 2.4], sinShot: [2.2, 3.0], blink: [10, 15], keep: [5, 9], maxT1: 150, maxT2: 120 };
const AMON_PAIRS = 4; // (green and yellow on him together, this many times)
const _a = V(0, 0, 0), _b = V(0, 0, 0);

export const KeptChapter = {
  async buildKept(stage) {
    stage('props', 0);
    await this.assets.characters.more(['sapphire', 'agapo', 'katma', 'indigo1']).catch(console.warn);
    await loadProps(ZAMARON_PROPS, (k) => stage('props', k)).catch(console.warn);
    stage('scene', 0);
    await this.setupZamaron();
    stage('scene', 1);
    stage('people', 0);
    await this.kpFor();
    stage('people', 1);
    const z = this.zam;
    await this.warmUp(z.scene, null, [z.scene], (k) => stage('shaders', k), { near: P, radius: 160 });
  },

  async kpFor() {
    if (this.kp) return this.kp;
    const ch = this.assets.characters, z = this.zam, { engine, powers, player, audio, director } = this;
    const kp = (this.kp = { z, f: z });
    const active = () => this.kpActive;
    const shade = (rig) => rig.root.traverse((o) => { if (o.isMesh) { o.castShadow = !o.userData.twin; o.receiveShadow = true; } });
    // (free roam's Zamaron as the story finds it: the Sapphires of the garden and the court, the queen, Part Seven's Carol
    // over the dais and their prompts all put away; ours made for this chapter)
    for (const sp of [...(this.keepers ?? []), ...(this.wardensAt ?? [])]) if (sp?.rig) sp.rig.root.visible = false;
    if (this.queen) this.queen.rig.root.visible = false;
    this.zamCarolFree = true;
    if (this.zamCarol) this.zamCarol.root.visible = false;
    if (this.zamShaft) this.zamShaft.visible = false;
    z.interactables.length = 0;
    // ---- the Kept Sinestro broke out: their crystals open and empty, the Korugarians up on the plaza behind him
    kp.freed = [];
    for (const i of FREED) {
      const k = z.kept[i];
      if (!k) continue;
      this.kpOpen(k);
      if (k.figure) { k.figure.root.removeFromParent(); const c = this.companion(z, k.figure, { spread: 0.06, look: 0.6, active }); c.mode = 'stand'; c.holder.visible = false; kp.freed.push(c); }
    }
    // ---- the Kept who died in theirs: the black of the dead ready on them, unseen till the rings come
    kp.dead = [];
    for (const i of RAISED) {
      const k = z.kept[i];
      if (!k?.figure) continue;
      const rig = deadPerson(k.figure);
      deadPersonK(rig, 0);
      const ring = blackRing(createRing());
      this.attachRing(ring, rig, 'middle', 'R');
      ring.visible = false;
      kp.dead.push({ k, rig, ring, anim: null, member: null });
    }
    // ---- Carol, a Star Sapphire of her own scan, her violet ring
    if (ch.sapphire) {
      const rig = createSapphire(ch.sapphire);
      shade(rig);
      rig.glowUp(1);
      rig.eyeGlow(0.25);
      const c = (kp.carol = this.companion(z, rig, { spread: 0.05, adduct: 0.04, look: 0.75, stances: {}, groundStance: true, active }));
      c.mode = 'stand';
      c.ring = this.violetRing();
      this.attachRing(c.ring, rig, 'middle', 'R');
      c.holder.visible = false;
    }
    // ---- Sinestro, two of his Corpsmen, their rings
    if (ch.abin) {
      const sr = createSinestro(ch.abin);
      yellowLantern(sr, 1);
      sr.su.uEyeGlow.value = 0.8;
      shade(sr);
      const s = (kp.sin = this.companion(z, sr, { spread: 0, look: 0.85, stances: {}, active }));
      s.mode = 'script';
      s.ring = fearRing(createRing());
      this.attachRing(s.ring, sr, 'middle', 'R');
      s.holder.visible = false;
      kp.corps = [41, 77].map((seed) => {
        const rig = createSinestroCorpsman(ch.abin, { seed });
        shade(rig);
        const c = this.companion(z, rig, { spread: 0, look: 0.7, stances: {}, active });
        c.mode = 'script';
        c.ring = fearRing(createRing());
        this.attachRing(c.ring, rig, 'middle', 'R');
        c.holder.visible = false;
        return c;
      });
      // ---- Amon Sur, dead at Varva (Part Nine), a Black Lantern
      const ar = createAmonSur(ch.abin);
      blackLantern(ar, 1);
      shade(ar);
      const a = (kp.amon = this.companion(z, ar, { spread: 0.04, look: 0.8, stances: {}, active }));
      a.mode = 'script';
      a.ring = blackRing(createRing());
      this.attachRing(a.ring, ar, 'middle', 'R');
      a.holder.visible = false;
    }
    // ---- Indigo-1, her staff (the park's: story/Remembrance.js), her light and her flash
    if (ch.indigo1) {
      const rig = createIndigo(ch.indigo1);
      ownSkin(rig);
      const c = (kp.indigo = this.companion(z, rig, { spread: 0.08, adduct: 0.06, look: 0.7, stances: {}, active }));
      c.mode = 'stand';
      c.holder.visible = false;
      c.ring = indigoRing(createRing());
      this.attachRing(c.ring, rig, 'middle', 'L');
      const staff = await new GLTFLoader().loadAsync(assetUrl('models/indigo_staff.glb')).then((g) => g.scene).catch(() => null);
      if (staff) kp.staff = this.mpStaff(c, staff, z.scene);
    }
    // (lights made with the scene and dark till wanted: one made later recompiles every material)
    kp.glow = new THREE.PointLight(0x7a5cff, 0, 9, 2);
    kp.sinLight = new THREE.PointLight(0xffd24a, 0, 7, 2);
    z.scene.add(kp.glow, kp.sinLight);
    kp.flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,255,255,1)', 'rgba(160,120,255,0.4)'), color: new THREE.Color(0.9, 0.6, 2.2), blending: THREE.AdditiveBlending, transparent: true, opacity: 0, depthWrite: false }));
    kp.flash.visible = false;
    z.scene.add(kp.flash);
    kp.motes = new Particles(500, { additive: true, drag: 0.6, turbulence: 0.6, gravity: -0.3 });
    kp.shards = new Particles(500, { additive: false, gravity: 9.8, drag: 0.3 });
    kp.ash = new Particles(500, { additive: false, soft: 0.5, puffy: true, gravity: -0.3, drag: 1.2, turbulence: 0.8 });
    z.scene.add(kp.motes.points, kp.shards.points, kp.ash.points);
    // the beams: Carol's violet onto him, the Corpsmen's yellow onto her (unit shafts laid between two points each frame)
    kp.beams = [0, 1, 2].map((i) => this.kpBeam(z, i ? new THREE.Color(1.6, 1.25, 0.25) : new THREE.Color(0.85, 0.3, 1.5)));
    // ---- one black ring big enough to see come down (the park's for his father's stone: a dark aura, a violet rim), and
    // the rest of them out of Zamaron's sky
    kp.ring = blackRing(createRing());
    kp.ring.scale.setScalar(2.4);
    kp.ring.visible = false;
    kp.aura = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0.3)'), color: 0x060410, transparent: true, opacity: 0, depthWrite: false }));
    kp.aura.scale.setScalar(0.9);
    kp.rim = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0.2)'), color: new THREE.Color(0.55, 0.35, 1.1), blending: THREE.AdditiveBlending, transparent: true, opacity: 0, depthWrite: false }));
    kp.rim.scale.setScalar(0.42);
    z.scene.add(kp.ring, kp.aura, kp.rim);
    kp.rain = this.crRingRain(z, { from: () => V((Math.random() - 0.5) * 60, 140 + Math.random() * 30, 40 + Math.random() * 60), rise: [3, 5] });
    // ---- the battle on the plaza: the dead, and with Hal Carol, Indigo-1, and Sinestro once he's out
    const fc = (kp.fc = new FearCorps({ scene: z.scene, physics: z.physics, powers, player, audio, director, engine, centre: P.clone(), radius: 40, floor: P.y + 0.9, away: P.clone().add(V(0, 320, 0)) }));
    fc.halLight = () => 'will';
    fc.bodiesStay = 1e9;
    z.updaters.push((dt, t) => {
      if (!this.kpActive) return;
      fc.update(dt, t);
      for (const p of [kp.motes, kp.shards, kp.ash]) p.update(dt, t, engine.camera, engine.renderer);
      kp.staff?.update();
      if (kp.amon?.holder.visible || kp.amon?.member) amonFrame(kp.amon.rig, engine.camera);
    });
    return kp;
  },

  // a Kept's crystal broken open: a jagged stump of it left on the plinth, its glow and its collider gone
  kpOpen(k) {
    if (k.crystal) { k.crystal.scale.y *= 0.3; k.crystal.rotation.z += 0.12 * k.side; k.crystal.rotation.x += 0.08; }
    if (k.glow) k.glow.visible = false;
    if (k.item) { this.zam.smash.remove(k.item); k.item = null; }
  },

  // a beam between two points, laid each frame: `set(a, b, k)` (k its opacity), `set(null)` hides it
  kpBeam(z, color) {
    const s = createShaft({ from: V(0, 0, 0), to: V(0, -1, 0), radiusFrom: 0.04, radiusTo: 0.1, color });
    s.visible = false;
    s.frustumCulled = false;
    z.scene.add(s);
    return {
      set: (a, b, k = 0.85) => {
        if (!a) { s.visible = false; return; }
        s.visible = true;
        s.position.copy(a);
        s.lookAt(b);
        s.rotateX(-Math.PI / 2);
        s.scale.set(1, a.distanceTo(b), 1);
        s.userData.uniforms.uOpacity.value = k;
        s.userData.uniforms.uTime.value = this.engine.time;
      },
    };
  },

  // yellow bands round a figure's chest (as Fear.fearBands does round Hal's): `set(k)` forms them, `remove()`
  kpBands(z, c) {
    const g = new THREE.Group(), bands = [];
    for (const [y, r] of [[0.16, 0.36], [-0.06, 0.4], [-0.28, 0.36]]) {
      const m = fearLight(constructMesh(new THREE.TorusGeometry(r, 0.035, 8, 40).rotateX(Math.PI / 2), { uPattern: 0, outline: 0.01 }));
      m.position.y = y;
      m.userData.set('uForm', 0);
      g.add(m);
      bands.push(m);
    }
    z.scene.add(g);
    const stop = onFrame(() => {
      const chest = c.rig.bonePosition('chest', _a);
      g.position.copy(chest);
      g.rotation.y = c.yaw;
      for (const b of bands) b.userData.set('uTime', this.engine.time);
    });
    return { set: (k) => { for (const b of bands) b.userData.set('uForm', k); }, remove: () => { stop(); g.removeFromParent(); } };
  },

  kpSay(c, key, extra) { return c?.body ? this.perform(c.body, key, [], extra) : this.say(key, extra); },

  // ---- the chapter
  async keptOnZamaron() {
    const { ui } = this;
    this.takeControl();
    ui.objective(null);
    ui.clock(this.save.info('kept').clock);
    if (!this.kp) {
      ui.loadStart('Part Ten · Zamaron', [['props', 'Loading Zamaron', 2], ['scene', 'Building the valley and the citadel', 3], ['people', 'Bringing the Sapphires and the Corps', 1], ['shaders', 'Getting the light right', 3]]);
      await this.buildKept((k, x) => ui.loadStage(k, x));
    }
    const kp = this.kp;
    this.kpActive = true;
    this.mpActive = false;
    await this.kpArrive(kp);
    await this.kpClimb(kp);
    await this.kpStandoff(kp);
    await this.kpRain(kp);
    await this.kpFight(kp);
    await this.kpTruce(kp);
    await this.kpAmon(kp);
    await this.kpEnd(kp);
  },

  // ---- 1. Out of Indigo-1's flash at the garden's mouth: the broken crystals, their Kept gone; yellow at the citadel
  async kpArrive(kp) {
    const { ui, director, audio, player, powers, engine } = this, z = kp.z, g = engine.gradeUniforms;
    if (player.rig !== this.suit) this.putOnSuit();
    this.enterZamaron(LANDING.clone(), Math.PI);
    powers.setCharge(100);
    powers.health = powers.maxHealth ?? 100;
    Object.assign(powers.enabled, { hud: false, constructs: false, flight: false });
    this.hud.show(false);
    g.uFlash.value = 0;
    const hal = player.rig, c = kp.indigo;
    // (both in out of the flash: dissolved in from its edge, his figure and hers)
    hal.u.uDissolveOn.value = 1; hal.u.uDissolveSign.value = -1; hal.u.uEdgeColor.value.setRGB(0.9, 0.55, 3.0); hal.u.uDissolve.value = -0.1;
    const igAt = LANDING.clone().add(V(-2.0, 0, -0.8));
    if (c) { c.holder.visible = true; c.place(igAt, Math.PI); }
    director.cut(LANDING.clone().add(V(3.4, 1.55, -5.4)), LANDING.clone().add(V(-0.8, 1.15, 0)), 44);
    director.move(LANDING.clone().add(V(3.0, 1.5, -4.8)), LANDING.clone().add(V(-0.8, 1.2, 0)), 6, ease.inOut, 42);
    ui.loadEnd?.();
    await ui.fade(0, 0.6);
    if (c) this.mpBlink(kp, igAt, true).catch(console.warn);
    audio.whoosh?.(0.6, 0.3);
    await tween(0.6, (k) => (hal.u.uDissolve.value = -0.1 + 1.25 * k), ease.linear);
    hal.u.uDissolveOn.value = 0; hal.u.uDissolve.value = 0; hal.u.uEdgeColor.value.setRGB(0.5, 4, 1.4);
    await wait(0.6);
    this.ringSay('ringKt1');
    await wait(1.2);
    await this.say('halKt1');
    // the nearest of the broken crystals, close: its glass shattered outward, nothing in it
    const k0 = z.kept[FREED[0]];
    if (k0) {
      const at = k0.at.clone();
      player.lookAt(at.clone().setY(1.0), 0.6);
      director.cut(at.clone().add(V(-k0.side * 3.2, 1.1, -2.6)), at.clone().add(V(0, 0.7, 0)), 40);
      director.move(at.clone().add(V(-k0.side * 2.8, 1.0, -2.2)), at.clone().add(V(0, 0.65, 0)), 4, ease.inOut, 38);
      await this.ringSay('ringKt2');
      await this.say('halKt2');
    }
    player.lookAt(null);
  },

  // glass burst out of a crystal: chips flying and falling, a few glints (`loud`: with its crack)
  kpShatter(kp, at, n = 40, loud = true) {
    kp.shards.emit(n, (q, v) => { q[0] = at.x + (Math.random() - 0.5) * 0.8; q[1] = at.y + (Math.random() - 0.5) * 0.8; q[2] = at.z + (Math.random() - 0.5) * 0.8; const a = Math.random() * Math.PI * 2, s = 2 + Math.random() * 4; v[0] = Math.sin(a) * s; v[1] = 1 + Math.random() * 4; v[2] = Math.cos(a) * s; }, { life: 1.4, size: [0.06, 0.04], color: [[0.75, 0.45, 0.95, 0.95], [0.4, 0.2, 0.6, 0.6]] });
    kp.motes.emit(Math.round(n / 3), (q, v) => { q[0] = at.x; q[1] = at.y; q[2] = at.z; v[0] = (Math.random() - 0.5) * 5; v[1] = Math.random() * 3; v[2] = (Math.random() - 0.5) * 5; }, { life: 0.6, size: [0.06, 0], color: [[1.3, 0.8, 1.8, 1], [0.5, 0.2, 0.8, 0]] });
    if (loud) { this.audio.shatter?.(); this.audio.glass?.(); }
  },

  // ---- 2. Up the valley and the stair to the citadel, Indigo-1 with him
  async kpClimb(kp) {
    const { player, powers, hud } = this, c = kp.indigo;
    Object.assign(powers.enabled, { hud: true, constructs: true, flight: true });
    hud.show(true);
    if (c) { c.mode = 'follow'; }
    powers.markerTarget = { pos: GATE.clone().add(V(0, 2.5, 0)), label: 'The citadel' };
    this.giveControl('Up to the citadel');
    await waitFor(() => player.position.z < STAIR[1] + 10 || player.position.distanceTo(P) < 46);
    powers.markerTarget = null;
    this.takeControl();
    hud.show(false);
    if (c) { c.mode = 'script'; }
  },

  // ---- 3. On the plaza: Sinestro before the dais, his Korugarians behind him; Carol's crystal over him, his Corpsmen's
  // yellow on her
  async kpStandoff(kp) {
    const { director, audio, player, engine } = this, z = kp.z, s = kp.sin, c = kp.carol, ig = kp.indigo;
    const toDais = yawTo(SIN_AT, CAROL_AT);
    // (all of them where they are when he comes up the stair: Sinestro over the plaza, the Corpsmen at his shoulders, the
    // Korugarians he's freed on the floor behind him, Carol on the dais)
    if (s) { s.holder.visible = true; s.place(SIN_AT, toDais); s.anim.play(still(POSES.hover, 0.5), 0); }
    kp.corps?.forEach((cp, i) => { cp.holder.visible = true; cp.place(CORPS_AT[i], toDais); cp.anim.play(still(POSES.hover, 0.4), 0); });
    kp.freed.forEach((f, i) => { f.holder.visible = true; f.place(KOR_AT[i], yawTo(KOR_AT[i], SIN_AT) + (Math.random() - 0.5) * 0.4); });
    if (c) { c.holder.visible = true; c.place(CAROL_AT, yawTo(CAROL_AT, SIN_AT)); }
    if (ig) { ig.holder.visible = true; ig.mode = 'script'; }
    // (down onto the plaza's south side, Indigo-1 beside him)
    await this.touchDownAt(HAL_AT, Math.PI, null);
    player.place(HAL_AT, Math.PI);
    if (ig) { ig.place(IG_AT, Math.PI); ig.anim.play(ig.loco, 0.3); }
    if (kp.sinLight && s) { kp.sinLight.intensity = 1.6; }
    const sinL = onFrame(() => { if (s) kp.sinLight.position.copy(s.ring.getWorldPosition(_a)).add(V(0, 0.3, 0)); });
    player.lookAt(() => s.head(), 0.6);
    // over his shoulder up the plaza: Sinestro over it, his Korugarians on the floor, the dais and her on it
    director.cut(HAL_AT.clone().add(V(-1.7, 2.2, 3.4)), SIN_AT.clone().add(V(0, -1.4, 0)), 38);
    director.move(HAL_AT.clone().add(V(-1.5, 2.1, 2.8)), SIN_AT.clone().add(V(0, -1.2, 0)), 3, ease.inOut, 36);
    await wait(1.6);
    // and from the plaza's east side: the two of them, him over the floor before her dais
    director.cut(V(12.5, 9.6, SIN_AT.z + 8), SIN_AT.clone().lerp(CAROL_AT, 0.45).add(V(0, -0.6, 0)), 44);
    director.move(V(11.5, 9.2, SIN_AT.z + 7), SIN_AT.clone().lerp(CAROL_AT, 0.45).add(V(0, -0.6, 0)), 4, ease.inOut, 42);
    await wait(1.8);
    // Sinestro, to her
    this.qwClose(s, 1.3, -1);
    await this.kpSay(s, 'sinKt1');
    this.qwClose(c, 1.2, 1);
    await this.kpSay(c, 'carolKt1');
    this.qwClose(s, 1.0, 1);
    await this.kpSay(s, 'sinKt2');
    // her ring up at him; the violet onto him, and the crystal up round him out of nothing
    c.body?.hold?.('R', true);
    const hand = V(0, 0, 0);
    c.anim.reach('R', () => { c.rig.bonePosition('upperArm_R', hand); return hand.add(_b.copy(s.head()).sub(hand).normalize().multiplyScalar(0.5)); }, { rate: 4 });
    // (over her shoulder at him: her ring up)
    director.cut(CAROL_AT.clone().add(V(-1.3, 1.95, -2.3)), SIN_AT.clone().add(V(0, -0.5, 0)), 40);
    await this.kpSay(c, 'carolKt2');
    // (and him from the side, all of him, as it comes up round him)
    director.cut(SIN_AT.clone().add(V(3.4, 1.3, -4.8)), SIN_AT.clone().add(V(0, 0.9, 0)), 46); // (before him, clear of his Corpsmen at his back)
    const crystal = this.crossCrystal(z), feet = () => s.holder.position.clone().sub(V(0, s.hips, 0));
    crystal.follow(feet());
    audio.ringChime?.();
    audio.riser?.(1.6, 0.3);
    const ringAt = () => c.ring.getWorldPosition(V(0, 0, 0));
    const st = { k: 0, calm: 0 };
    s.anim.play(seize(POSES.hover, st, makePose({ ...POSES.hover, sx: -0.18, cx: -0.12, nx: -0.15, aL: [0.6, 0.2, 0.3], eL: 0.9, aR: [-0.6, 0.2, 0.3], eR: 0.9 })), 0.15);
    await tween(1.8, (k) => {
      kp.beams[0].set(ringAt(), s.head().add(V(0, -0.5, 0)), 0.9 * Math.min(1, k * 4));
      crystal.follow(feet());
      crystal.seal(ease.inOut(Math.min(1, k * 1.15)));
      st.k = Math.min(1, k * 2) * 0.6;
      if (Math.random() < 0.4) kp.motes.emit(2, (q, v) => { const p = feet(); q[0] = p.x + (Math.random() - 0.5) * 1.6; q[1] = p.y + Math.random() * 2.4; q[2] = p.z + (Math.random() - 0.5) * 1.6; v[0] = v[2] = 0; v[1] = 0.4; }, { life: 0.8, size: [0.06, 0], color: [[1.2, 0.6, 1.8, 1], [0.4, 0.2, 0.7, 0]] });
    }, ease.linear);
    kp.beams[0].set(null);
    c.anim.reach('R', null, { rate: 3 });
    s.anim.update(0);
    s.anim.freeze = true; // (held as he is: in the glass)
    kp.sinLight.intensity = 0.6;
    // (it drops with him in it onto the plaza: down hard, the floor ringing)
    director.move(SIN_AT.clone().add(V(3.8, -1.2, -5.4)), SIN_AT.clone().add(V(0, -2.0, 0)), 0.7, ease.inOut, 48);
    const y0 = s.holder.position.y;
    await fall({ position: { get y() { return s.holder.position.y; }, set y(v) { s.holder.position.y = v; crystal.follow(feet()); } } }, y0 - (SIN_AT.y - P.y) + 0.02, { g: 16 });
    landFx(kp.ash, feet(), { audio, director, strength: 0.8, color: [[0.55, 0.4, 0.62, 0.5], [0.3, 0.2, 0.35, 0]] });
    this.kpShatter(kp, feet().add(V(0, 0.2, 0)), 24, false);
    kp.crystal = crystal;
    // his Corpsmen: their rings on her, the yellow round her, down on her knees
    const corps = kp.corps ?? [];
    for (const cp of corps) cp.anim.lookAt(() => c.head(), 0.7);
    this.qwClose(corps[0], 0.8, 1);
    await this.kpSay(corps[0], 'scKt1');
    const bands = (kp.bands = this.kpBands(z, c));
    director.cut(CAROL_AT.clone().add(V(3.4, 1.3, 3.8)), CAROL_AT.clone().add(V(0, 0.9, 0)), 42);
    audio.constructForm?.(0.5);
    await tween(0.8, (k) => {
      bands.set(k);
      corps.forEach((cp, i) => kp.beams[1 + i].set(cp.ring.getWorldPosition(V(0, 0, 0)), c.rig.bonePosition('chest', V(0, 0, 0)), 0.8 * k));
    }, ease.out);
    c.anim.play(still(POSES.kneel, 0.4), 0.35);
    kp.beamsOn = onFrame(() => corps.forEach((cp, i) => kp.beams[1 + i].set(cp.ring.getWorldPosition(V(0, 0, 0)), c.rig.bonePosition('chest', V(0, 0, 0)), 0.7)));
    this.halClose(1.0);
    await this.say('halKt3');
    sinL();
    void engine; void ig;
  },

  // ---- 4. The black rings down on the garden; the dead Kept up out of their crystals; Amon Sur among them
  async kpRain(kp) {
    const { director, audio, player, engine } = this, z = kp.z, c = kp.carol;
    this.ringSay('ringKt3');
    // in the garden, low by the crystals, looking up into the rings coming down on them
    // (south: the citadel's battery and the sun are north, and looking up that way the frame went white)
    // (close by one crystal, looking up past its head: its ring comes down into it near enough to read, 11 cm across)
    { const k5 = kp.dead[2]?.k ?? kp.dead[0].k, at = k5.at; director.cut(at.clone().add(V(-k5.side * 2.4, 1.1, -2.6)), at.clone().add(V(k5.side * 0.4, 6.5, 2.2)), 62); director.move(at.clone().add(V(-k5.side * 2.2, 1.0, -2.3)), at.clone().add(V(k5.side * 0.2, 4.5, 1.6)), 5, ease.inOut, 60); }
    audio.whoosh?.(2.6, 0.35);
    let landed = 1; // (the near one's, below; then each of the rain's)
    // (the near one's ring its own, big enough to see: down out of the sky into its crystal while the camera's on it; the
    // rest of them after it)
    const near = kp.dead[2] ? 2 : 0, nk = kp.dead[near].k, into = nk.at.clone().setY(1.6), from = nk.at.clone().add(V(nk.side * 2, 32, 16));
    kp.rain.go(kp.dead.map((d, i) => ({ at: d.k.at.clone().setY(1.4), delay: 2.6 + i * 0.35 })).filter((_, i) => i !== near), () => landed++);
    const R = kp.ring, hang = nk.at.clone().add(V(-nk.side * 0.9, 1.95, -0.9)), sprites = () => { kp.aura.position.copy(R.position); kp.rim.position.copy(R.position); };
    R.visible = true;
    // (down out of the sky, then a beat hung before the glass, turning, near enough to read; then into it)
    await tween(1.5, (k) => { R.position.lerpVectors(from, hang, 1 - (1 - k) ** 3); R.rotation.set(0.6 + k * 3, k * 12, 0.3); sprites(); kp.aura.material.opacity = 0.8 * Math.min(1, k * 3); kp.rim.material.opacity = 0.7 * Math.min(1, k * 3); }, ease.linear);
    await tween(0.9, (k) => { R.position.copy(hang).add(V(0, 0.04 * Math.sin(k * 9), 0)); R.rotation.y += 0.05; R.rotation.x = 1.2 + 0.2 * Math.sin(k * 5); sprites(); }, ease.linear);
    await tween(0.35, (k) => { R.position.lerpVectors(hang, into, k * k); R.rotation.y += 0.12; sprites(); }, ease.linear);
    audio.ringChime?.();
    kp.motes.emit(40, (q, v) => { q[0] = into.x; q[1] = into.y; q[2] = into.z; v[0] = (Math.random() - 0.5) * 2.5; v[1] = Math.random() * 2.5; v[2] = (Math.random() - 0.5) * 2.5; }, { life: 0.8, size: [0.07, 0], color: [[0.75, 0.6, 1.3, 1], [0.2, 0.15, 0.45, 0]] });
    R.visible = false; kp.aura.material.opacity = 0; kp.rim.material.opacity = 0;
    await Promise.race([waitFor(() => landed >= kp.dead.length), wait(9)]);
    await this.say('blrKt1');
    // in the garden, close by one of them: the black up the one in the glass, and out of it
    const d0 = kp.dead[2] ?? kp.dead[0];
    const k0 = d0.k, at0 = k0.at.clone();
    director.cut(at0.clone().add(V(-k0.side * 3.4, 1.6, -2.8)), at0.clone().add(V(0, 1.3, 0)), 44);
    audio.growl?.(1.2, 0.7);
    await tween(1.4, (k) => { for (const d of kp.dead) deadPersonK(d.rig, k); }, ease.inOut);
    for (const d of kp.dead) d.ring.visible = true;
    // each out of its glass in turn, down the row: it bursts, the body thrown out of it and up off the ground, away for
    // the citadel (from the path, looking up the row)
    director.cut(V(0.6, 2.3, 8), V(0, 2.4, 76), 46);
    director.move(V(0.4, 2.8, 14), V(0, 4.0, 80), 5, ease.inOut, 46);
    const outs = kp.dead.map(async (d, i) => {
      await wait(i * 0.35);
      const k = d.k, rig = d.rig, root = rig.root;
      d.anim = new Animator(rig);
      d.anim.play(still(THROWN, 0), 0);
      d.tick = onFrame((dt) => d.anim?.update(dt));
      this.kpOpen(k);
      this.kpShatter(kp, k.at.clone().setY(1.5), 50, d === d0);
      const outAt = k.at.clone().add(V(-k.side * 2.4, 1.8, 0));
      await throwTo(root, outAt, 0.34, { lift: 0.6, over: 0.2 });
      d.anim.play(still(POSES.hover, 0.4), 0.3);
      await wait(0.4);
      // (up and away north over the garden's end)
      const from = root.position.clone(), to = from.clone().add(V((Math.random() - 0.5) * 8, 26 + Math.random() * 8, -40 - Math.random() * 20));
      d.anim.play(still(POSES.flyFast, 0.3), 0.3);
      await tween(1.6, (k2) => { root.position.lerpVectors(from, to, ease.in(k2)); root.rotation.x = 0.9 * k2; }, ease.linear);
      root.visible = false;
    });
    await wait(1.6);
    await this.ringSay('ringKt4');
    await Promise.all(outs);
    // ---- Amon Sur: down out of the sky onto the plaza between them, hard
    const a = kp.amon;
    if (a) {
      const top = AMON_AT.clone().add(V(0, 24, 0));
      a.holder.visible = true;
      a.place(top, yawTo(AMON_AT, HAL_AT));
      a.anim.play(still(POSES.descend, 0), 0);
      director.cut(HAL_AT.clone().add(V(3.4, 1.0, -1.2)), AMON_AT.clone().add(V(0, 2.8, 0)), 52);
      audio.whoosh?.(0.8, 0.4);
      await fall(a.holder, AMON_AT.y + a.hips, { g: 22 });
      a.anim.play(still(POSES.land, 0), 0.05);
      landFx(kp.ash, AMON_AT.clone().add(V(0, 0.05, 0)), { audio, director, strength: 1.2, color: [[0.05, 0.05, 0.06, 0.8], [0.02, 0.02, 0.02, 0]] });
      await wait(0.5);
      a.anim.lookAt(this.headOf(player.rig), 0.6);
      await riseFrom(a.anim, POSES.land, POSES.stand, 1.3);
      a.anim.play(a.loco, 0.4);
      player.lookAt(() => a.head(), 0.6);
      this.qwClose(a, 1.2, 1);
      await this.kpSay(a, 'amonKt1');
      // (and round to the glass with Sinestro in it)
      a.yaw = yawTo(AMON_AT, kp.sin.holder.position);
      a.anim.lookAt(() => kp.sin.head(), 0.6);
      director.cut(AMON_AT.clone().add(V(3.2, 1.7, 2.2)), kp.sin.holder.position.clone().lerp(AMON_AT, 0.45).setY(P.y + 1.6), 44);
      await this.kpSay(a, 'amonKt2');
    }
    // ---- the dead in over the plaza's edge; two of them on the Corpsmen, whose yellow goes out; her bands gone
    const corps = kp.corps ?? [];
    director.cut(V(13.5, 9.4, SIN_AT.z + 6), V(0, 8, SIN_AT.z - 1.5), 46);
    for (const [i, cp] of corps.entries()) {
      await wait(0.25);
      const at = cp.holder.position.clone();
      kp.ash.emit(40, (q, v) => { q[0] = at.x + (Math.random() - 0.5) * 0.8; q[1] = at.y + (Math.random() - 0.5) * 1.2; q[2] = at.z + (Math.random() - 0.5) * 0.8; v[0] = (Math.random() - 0.5) * 3; v[1] = Math.random() * 2; v[2] = (Math.random() - 0.5) * 3; }, { life: 1.2, size: [0.25, 0.8], color: [[0.03, 0.02, 0.04, 0.85], [0.01, 0.01, 0.01, 0]] });
      audio.impact?.(0.5);
      kp.beams[1 + i].set(null);
      // (their rings off them and away into the sky; the bodies down onto the plaza)
      const r = cp.ring, from = r.getWorldPosition(V(0, 0, 0));
      r.removeFromParent(); z.scene.add(r); r.position.copy(from);
      tween(1.4, (k) => { r.position.copy(from).add(V(0, 30 * k * k, 0)); r.rotation.y += 0.3; }, ease.linear).then(() => (r.visible = false));
      cp.anim.play(still(THROWN, 0), 0.08);
      fall(cp.holder, P.y + 0.12, { g: 16 }).then(() => { cp.holder.rotation.set(-Math.PI / 2, cp.yaw, 0, 'YXZ'); cp.anim.play(still(POSES.lieBack, 0.5), 0.1); });
    }
    kp.beamsOn?.();
    for (const b of kp.beams) b.set(null);
    await wait(0.5);
    kp.bands?.remove();
    kp.bands = null;
    this.kpShatter(kp, c.rig.bonePosition('chest', V(0, 0, 0)), 20, false);
    audio.parry?.();
    c.anim.play(c.loco, 0.5);
    await wait(0.6);
    // (the Korugarians he freed off the plaza's west side, out of it)
    for (const f of kp.freed) f.holder.visible = false;
    void engine;
  },

  // ---- 5. The fight on the plaza: the dead Kept, Carol and Indigo-1 the second lights
  async kpFight(kp) {
    const { hud, powers, player, engine, director } = this, z = kp.z, fc = kp.fc;
    // (the ring bound to the plaza first: attaching clears its targets, and made before it the dead were out of reach of
    // every blow: the fight ran out its time)
    powers.attach({ scene: z.scene, physics: z.physics, ...z.airBounds() });
    // (the dead in from the south, high over the stair's head)
    kp.dead.forEach((d, i) => {
      d.tick?.();
      const rig = d.rig, at = P.clone().add(V(-12 + i * 4.8, 6 + (i % 2) * 3, 28 + (i % 3) * 4));
      rig.root.removeFromParent();
      rig.root.visible = true;
      rig.root.rotation.set(0, 0, 0);
      d.member = fc.add({ rig, ring: d.ring, side: 'death', kind: 'dead', at: at.clone(), damage: 6, anim: d.anim });
      d.member.extAnim = false;
      d.member.place(at, yawTo(at, player.position));
    });
    // the two of them in it with him
    this.kpLoose(kp, kp.carol, { kind: 'carol', bolt: 'love', fly: sapFlight, skip: () => kp.amonM });
    this.kpLoose(kp, kp.indigo, { kind: 'indigo', bolt: 'indigo', skip: () => kp.amonM, blink: true });
    // Amon at the glass, tearing at it (held out of the battle, the story's)
    const a = kp.amon;
    if (a) {
      const glass = kp.sin.holder.position.clone().setY(P.y), at = glass.clone().add(V(0, 0, 1.1));
      a.place(at, yawTo(at, glass));
      a.anim.play(still(makePose({ sx: 0.18, cx: 0.1, nx: 0.05, kL: 0.18, kR: 0.1 }), 0.3), 0.3);
      const t1 = V(0, 0, 0), t2 = V(0, 0, 0);
      a.anim.reach('R', () => t1.copy(glass).add(V(-0.2, 1.4 + 0.12 * Math.sin(engine.time * 9), 0.42)), { rate: 6 });
      a.anim.reach('L', () => t2.copy(glass).add(V(0.25, 1.15 + 0.12 * Math.sin(engine.time * 9 + 2), 0.42)), { rate: 6 });
      kp.claw = onFrame(() => { if (Math.random() < 0.05) { this.kpShatter(kp, glass.clone().add(V(0, 1.3, 0.4)), 6, false); kp.crystal && (kp.crystal.group.position.x = glass.x + (Math.random() - 0.5) * 0.02); } });
    }
    powers.setCharge(100);
    powers.health = powers.maxHealth ?? 100;
    powers.regen = 1.2;
    this.kpTargets(kp);
    Object.assign(powers.enabled, { hud: true, constructs: true, flight: true });
    hud.show(true);
    if (!powers.selected) powers.arm(constructInfo('fist')); // (nothing armed, his blows did nothing: the fight ran out its time)
    kp.marks = this.mpMarks(kp);
    player.lookAt(null);
    this.standDown?.();
    this.giveControl('The dead: green, then a second light');
    hud.tutorial({ kicker: 'Zamaron', n: 1, of: 1, title: 'Two lights', html: 'Green alone only knocks them apart. <b>Hit one</b>, and Carol’s violet or Indigo-1’s light right after ends it: the ring round it shows whose light is on it.' });
    wait(10).then(() => hud.tutorial(null));
    const floor = onFrame(() => (powers.health = Math.max(powers.health, FIGHT.floor)));
    let rebuilt = 0;
    fc.onRebuilt = () => { rebuilt++; if (rebuilt === 1) { this.sgLine('carolKt3', kp.carol.rig); wait(2.6).then(() => this.sgLine('halKt4', null)); wait(5.4).then(() => this.sgLine('carolKt4', kp.carol.rig)); } };
    const t0 = engine.time;
    await waitFor(() => kp.dead.every((d) => !d.member?.alive) || engine.time - t0 > FIGHT.maxT1);
    // (any left when time's up go with the next lights' burst: the story doesn't wait on a fight that's stalled)
    for (const d of kp.dead) if (d.member?.alive) { d.member.lightHit('love', d.member.pos.clone()); d.member.lightHit('will', d.member.pos.clone()); }
    floor();
    fc.onRebuilt = null;
    this.takeControl();
    hud.show(false); hud.tutorial(null);
    void director;
  },

  // every one of the dead still up, a target for his blows again (whatever's attached the ring since)
  kpTargets(kp) {
    for (const m of kp.fc.members) if (m.alive && m.tg) this.powers.addTarget(m.tg); // (a Set: adding twice is nothing)
  },

  // a companion into the battle as one of ours: its own mind, its light's bolts (`skip()` one it leaves alone; `blink`:
  // Indigo-1's flash about him)
  kpLoose(kp, c, { kind, bolt, fly, skip = () => null, blink = false, target = null }) {
    if (!c) return null;
    const at = c.holder.position.clone().sub(V(0, c.hips, 0));
    c.rig.root.removeFromParent();
    c.mode = 'script';
    fly ??= kind === 'indigo' ? igFlight : null; // (her head held back less in flight)
    const m = (c.member = kp.fc.add({ rig: c.rig, ring: kind === 'indigo' ? (kp.staff?.head ?? c.ring) : c.ring, side: 'will', kind, bolt, damage: 6, at: at.clone(), anim: c.anim, ...(fly && { fly }) }));
    m.place(at.add(V(0, 0.3, 0)), c.yaw);
    c.holder.visible = true; // (its holder's updater runs its animator)
    m.mind = (dt) => this.kpMind(kp, c, m, dt, { skip, blink, target });
    return m;
  },
  // and back into the story's hands, set down at `at`
  kpBack(kp, c, at = null, yaw = c.yaw) {
    const m = c?.member;
    if (!c) return;
    if (m) { const p = m.pos.clone(); kp.fc.drop(m); c.member = null; if (!at) at = p; }
    c.holder.add(c.rig.root);
    c.rig.root.position.set(0, -c.hips, 0);
    c.rig.root.rotation.set(0, 0, 0);
    c.place(at, yaw);
    c.anim.play(c.loco, 0.4);
  },

  // one of ours round Hal: a bolt at one of the dead his green has just marked (only those: the two lights are his to
  // finish with them, never theirs without him), or `target()` (Sinestro's: Amon); Indigo-1 flashing about him
  kpMind(kp, c, m, dt, { skip, blink, target }) {
    const fc = kp.fc, player = this.player;
    m.kp ??= { cool: 1.2 + Math.random(), blink: FIGHT.blink[0], a: Math.random() * 6, busy: false };
    const st = m.kp;
    if (st.busy) return null;
    st.a += dt * 0.25;
    const r = FIGHT.keep[0] + (Math.sin(st.a * 0.7) * 0.5 + 0.5) * (FIGHT.keep[1] - FIGHT.keep[0]);
    // (`kp.floorY`: the ground of the chapter using it; Zamaron's plaza is 6 m up)
    const fy = kp.floorY ?? P.y;
    m.goal.set(player.position.x + Math.sin(st.a) * r, Math.max(fy + 1.2, player.position.y + 0.6), player.position.z + Math.cos(st.a) * r);
    const now = this.engine.time, no = skip();
    const forced = target?.();
    const live = fc.members.filter((o) => o.side === 'death' && o.alive && o !== no && o.state !== 'apart');
    const hers = forced?.alive ? forced : live.find((o) => o.mark?.light === 'will' && now - o.mark.t < 2.6) ?? null;
    st.cool -= dt;
    if (hers && st.cool <= 0) {
      const S = c === kp.indigo ? kp.staff : null;
      if (S) { S.aim = (hers.tg?.position ?? hers.pos).clone(); tween(0.25, (k) => (S.k = k), ease.out); }
      const shot = c === kp.sin ? FIGHT.sinShot : FIGHT.shot;
      st.cool = shot[0] + Math.random() * (shot[1] - shot[0]);
      wait(0.25).then(() => { if (hers.alive) fc.allyBolt(m, hers); if (S) tween(0.5, (k) => (S.k = 1 - k), ease.inOut); });
    }
    if (blink) {
      st.blink -= dt;
      if (st.blink <= 0 && !m.action) {
        st.blink = FIGHT.blink[0] + Math.random() * (FIGHT.blink[1] - FIGHT.blink[0]);
        st.busy = true;
        (async () => {
          await this.mpBlink(kp, m.pos.clone(), false);
          st.a += Math.PI * (0.6 + Math.random() * 0.8);
          const p = V(player.position.x + Math.sin(st.a) * FIGHT.keep[0], Math.max(fy + 1.2, player.position.y + 0.6), player.position.z + Math.cos(st.a) * FIGHT.keep[0]);
          m.place(p, yawTo(p, player.position));
          c.holder.visible = true;
          await this.mpBlink(kp, p, true);
          st.busy = false;
        })().catch(console.warn);
      }
    }
    return hers ? (hers.tg?.position ?? hers.pos) : null;
  },

  // ---- 6. Amon at the glass; Hal's word; Carol lets Sinestro out; the truce
  async kpTruce(kp) {
    const { director, audio, player, engine } = this, s = kp.sin, c = kp.carol, a = kp.amon;
    // (ours out of the battle, set down on the plaza by him)
    this.kpBack(kp, c, HAL_AT.clone().add(V(-2.6, 0, -1.2)), yawTo(HAL_AT, s.holder.position));
    this.kpBack(kp, kp.indigo, IG_AT.clone(), yawTo(IG_AT, s.holder.position));
    await this.touchDownAt(HAL_AT, yawTo(HAL_AT, s.holder.position), null);
    player.place(HAL_AT, yawTo(HAL_AT, s.holder.position));
    // Amon at the glass, its face cracking under his hands
    const glass = s.holder.position.clone().setY(P.y);
    director.cut(glass.clone().add(V(3.4, 1.8, 3.8)), glass.clone().add(V(0, 1.3, 0.4)), 40);
    audio.crunch?.();
    await this.kpSay(a, 'amonKt3');
    this.halClose(1.0);
    await this.say('halKt5');
    this.qwClose(c, 1.0, -1);
    c.anim.lookAt(() => s.head(), 0.6);
    await this.kpSay(c, 'carolKt5');
    // her ring on the glass: it goes, outward in a burst; him out of it, and up into the air
    kp.claw?.();
    a.anim.reach('L', null, { rate: 5 }); a.anim.reach('R', null, { rate: 5 });
    const ringAt = () => c.ring.getWorldPosition(V(0, 0, 0));
    c.body?.hold?.('R', true);
    const hand = V(0, 0, 0);
    c.anim.reach('R', () => { c.rig.bonePosition('upperArm_R', hand); return hand.add(_b.copy(glass).add(V(0, 1.2, 0)).sub(hand).normalize().multiplyScalar(0.5)); }, { rate: 4 });
    director.cut(glass.clone().add(V(-4.2, 2.2, 5.6)), glass.clone().add(V(0, 1.4, 0)), 46);
    await tween(0.7, (k) => kp.beams[0].set(ringAt(), glass.clone().add(V(0, 1.3, 0)), 0.9 * k), ease.out);
    kp.beams[0].set(null);
    c.anim.reach('R', null, { rate: 3 });
    const cr = kp.crystal;
    await tween(0.25, (k) => cr?.group.scale.multiplyScalar(1 + 0.04 * (1 - k)), ease.linear);
    cr?.remove();
    kp.crystal = null;
    this.kpShatter(kp, glass.clone().add(V(0, 0.8, 0)), 90, true);
    this.kpShatter(kp, glass.clone().add(V(0, 1.8, 0)), 60, false);
    director.shake?.(0.2, 0.5);
    // (Amon thrown back off it; Sinestro free, up off the floor)
    if (a) { const from = a.holder.position.clone(); a.anim.play(still(THROWN, 0), 0.06); await throwTo(a.holder, from.clone().add(V(0, 0, 4)), 0.35, { lift: 0.6, over: 0.3 }); a.anim.play(still(POSES.land, 0), 0.08); landFx(kp.ash, from.clone().add(V(0, -a.hips + 0.05, 4)), { audio, director, strength: 0.7, color: [[0.05, 0.05, 0.06, 0.8], [0.02, 0.02, 0.02, 0]] }); }
    s.anim.freeze = false;
    s.anim.play(still(POSES.hover, 0.4), 0.3);
    kp.sinLight.intensity = 1.6;
    const sinL = onFrame(() => kp.sinLight.position.copy(s.ring.getWorldPosition(_a)).add(V(0, 0.3, 0)));
    kp.sinLightOff = sinL;
    const up = s.holder.position.clone(), top = up.clone().add(V(0, 2.4, 0));
    tween(0.9, (k) => s.holder.position.lerpVectors(up, top, ease.out(k)), ease.linear);
    s.yaw = yawTo(top, HAL_AT);
    s.holder.rotation.set(0, s.yaw, 0, 'YXZ');
    await wait(0.9);
    s.anim.lookAt(this.headOf(player.rig), 0.6);
    player.lookAt(() => s.head(), 0.6);
    this.qwClose(s, 1.1, -1);
    await this.kpSay(s, 'sinKt3');
    this.halClose(1.0);
    await this.say('halKt6');
    void engine;
  },

  // ---- 7. Amon: green and yellow together; the two Corpsmen up off the plaza as his
  async kpAmon(kp) {
    const { hud, powers, player, engine, director, audio } = this, fc = kp.fc, a = kp.amon, s = kp.sin;
    // the black rings on the two Corpsmen where they fell: up, his
    const corps = kp.corps ?? [];
    this.ringSay('ringKt6');
    director.cut(HAL_AT.clone().add(V(4.5, 2.6, -2)), corps[0]?.holder.position.clone() ?? P.clone(), 48);
    kp.rain.go(corps.map((cp, i) => ({ at: cp.holder.position.clone().setY(P.y + 0.2), delay: 0.2 + i * 0.3 })), () => {});
    await wait(1.4);
    corps.forEach((cp) => tween(1.2, (k) => blackLantern(cp.rig, k), ease.inOut));
    await wait(0.6);
    this.qwClose(s, 0.9, 1);
    await this.kpSay(s, 'sinKt7');
    kp.raisedCorps = corps.map((cp) => {
      cp.holder.rotation.set(0, cp.yaw, 0, 'YXZ');
      cp.ring = blackRing(createRing());
      this.attachRing(cp.ring, cp.rig, 'middle', 'R');
      const at = cp.holder.position.clone().setY(P.y + 2.2);
      cp.rig.root.removeFromParent();
      cp.mode = 'script';
      const m = fc.add({ rig: cp.rig, ring: cp.ring, side: 'death', kind: 'dead', at: at.clone(), damage: 7, anim: cp.anim });
      m.place(at, yawTo(at, player.position));
      cp.holder.visible = true;
      return m;
    });
    // Amon into it: stronger, and none of ours but Sinestro will put their light on him
    const at = a.holder.position.clone().sub(V(0, a.hips, 0));
    a.rig.root.removeFromParent();
    a.mode = 'script';
    const am = (kp.amonM = fc.add({ rig: a.rig, ring: a.ring, side: 'death', kind: 'dead', at: at.clone(), damage: 9, anim: a.anim, name: 'Amon Sur' }));
    am.place(at.add(V(0, 0.4, 0)), a.yaw);
    a.holder.visible = true;
    if (am.tg) { am.tg.maxHealth *= 2.2; am.tg.health = am.tg.maxHealth; }
    // (a leader takes three of the two lights together, not one: each tears into him and throws him back, the third ends
    // him; one pair ended him in two seconds)
    kp.amonPairs = 0;
    const end = am.lightHit.bind(am);
    am.lightHit = (light, p) => {
      const now = engine.time, mk = am.mark, pair = mk && mk.light !== light && now - mk.t < DEAD.window;
      if (!pair) return end(light, p);
      kp.amonPairs++;
      if (kp.amonPairs >= AMON_PAIRS) return end(light, p);
      am.mark = null;
      am.stagger = Math.max(am.stagger ?? 0, 1.4);
      am.endAction?.(0.8);
      am.vel?.copy(am.pos).sub(player.position).setY(0).setLength(9).add(V(0, 3, 0));
      am.ashBurst?.(50, 3, p);
      audio.impact?.(0.9);
      director.shake?.(0.15, 0.4);
      return true;
    };
    this.kpLoose(kp, kp.carol, { kind: 'carol', bolt: 'love', fly: sapFlight, skip: () => kp.amonM });
    this.kpLoose(kp, kp.indigo, { kind: 'indigo', bolt: 'indigo', skip: () => kp.amonM, blink: true });
    s.anim.play(still(POSES.hover, 0.3), 0.2);
    this.kpLoose(kp, s, { kind: 'sinestro', bolt: 'fear', target: () => kp.amonM });
    hud.show(true);
    this.kpTargets(kp);
    Object.assign(powers.enabled, { hud: true, constructs: true, flight: true });
    if (!powers.selected) powers.arm(constructInfo('fist')); // (the truce's touch down holstered it: his blows did nothing)
    hud.boss?.('Amon Sur', 1);
    const bar = onFrame(() => hud.boss?.('Amon Sur', Math.max(0, 1 - (kp.amonPairs ?? 0) / AMON_PAIRS)));
    this.giveControl('Amon Sur: green and yellow together');
    hud.callout?.('Green on him as Sinestro’s yellow lands', 'attack');
    const floor = onFrame(() => (powers.health = Math.max(powers.health, FIGHT.floor)));
    const t0 = engine.time;
    let told = false;
    const nag = onFrame(() => { if (!told && am.mark?.light === 'fear' && engine.time - am.mark.t < 0.4) { told = true; this.sgLine('halKt6', null); } });
    await waitFor(() => !am.alive || engine.time - t0 > FIGHT.maxT2);
    if (am.alive) { am.lightHit('fear', am.pos.clone()); am.lightHit('will', am.pos.clone()); }
    nag(); bar(); floor();
    hud.boss?.(null);
    this.takeControl();
    hud.show(false);
    // (the rest of the dead on the plaza go in the lights that follow: three lights at once on each)
    await wait(0.4);
    for (const m of fc.members) if (m.side === 'death' && m.alive) { m.lightHit('love', m.pos.clone()); m.lightHit('fear', m.pos.clone()); }
    void audio;
  },

  // ---- 8. Amon down, his ring gone; Sinestro by him; the truce, and Indigo-1's word: every light
  async kpEnd(kp) {
    const { ui, director, audio, player, engine } = this, s = kp.sin, c = kp.carol, a = kp.amon, ig = kp.indigo;
    await wait(0.8);
    // all of ours set down on the plaza; Amon where he fell, on his back
    const amonAt = (kp.amonM?.pos.clone() ?? AMON_AT.clone()).setY(P.y);
    amonAt.x = Math.max(-20, Math.min(20, amonAt.x)); amonAt.z = Math.max(P.z - 20, Math.min(P.z + 24, amonAt.z));
    kp.fc.drop(kp.amonM);
    a.holder.add(a.rig.root);
    a.rig.root.position.set(0, -a.hips, 0);
    a.rig.root.rotation.set(0, 0, 0);
    a.holder.position.copy(amonAt).add(V(0, 0.12, 0));
    a.holder.rotation.set(-Math.PI / 2, 0.4, 0, 'YXZ');
    a.anim.play(still(POSES.lieBack, 0), 0);
    a.ring.visible = false;
    const sinAt = amonAt.clone().add(V(1.0, 0, 0.9)), halAt = amonAt.clone().add(V(-2.2, 0, 2.4));
    this.kpBack(kp, s, sinAt, yawTo(sinAt, amonAt));
    this.kpBack(kp, c, halAt.clone().add(V(-1.6, 0, 0.8)), yawTo(halAt, amonAt));
    this.kpBack(kp, ig, halAt.clone().add(V(1.4, 0, 1.4)), yawTo(halAt, amonAt));
    for (const m of [...kp.fc.members]) if (m.side === 'death') m.rig.root.visible = false;
    await this.touchDownAt(halAt, yawTo(halAt, amonAt), null);
    player.place(halAt, yawTo(halAt, amonAt));
    player.lookAt(() => a.head(), 0.6);
    s.anim.play(still(POSES.kneel, 0.4), 0.4);
    s.anim.lookAt(() => a.head(), 0.6);
    // close on the two of them: his son's face, the black gone grey
    director.cut(amonAt.clone().add(V(-1.6, 1.2, -1.4)), amonAt.clone().add(V(0.5, 0.4, 0.4)), 38);
    director.move(amonAt.clone().add(V(-1.4, 1.1, -1.2)), amonAt.clone().add(V(0.5, 0.45, 0.4)), 5, ease.inOut, 36);
    await wait(0.6);
    await this.kpSay(a, 'amonKt4');
    await wait(0.6);
    this.qwClose(s, 1.2, -1);
    await this.kpSay(s, 'sinKt4');
    await wait(0.4);
    s.anim.play(s.loco, 0.6);
    // Indigo-1: her word, her finger on each of them
    ig.anim.lookAt(this.headOf(player.rig), 0.6);
    this.mpOver(player.rig, ig.rig, 1);
    await this.kpSay(ig, 'igKt1');
    await this.ringSay('ringKt5');
    this.halClose(1.0);
    await this.say('halKt7');
    this.qwClose(s, 1.0, 1);
    await this.kpSay(s, 'sinKt5');
    this.qwClose(c, 1.0, -1);
    await this.kpSay(c, 'carolKt6');
    this.qwClose(s, 0.9, -1);
    await this.kpSay(s, 'sinKt6');
    // her flash, all four of them in it: wide
    director.cut(halAt.clone().add(V(5.5, 2.4, 7.5)), halAt.clone().add(V(0, 1.2, 0)), 46);
    await wait(0.6);
    await this.mpBlink(kp, halAt.clone(), false);
    for (const f of [s, c, ig]) f.holder.visible = false;
    player.object.visible = false;
    await wait(0.8);
    await ui.fade(1, 1.6);
    player.object.visible = true;
    kp.sinLightOff?.();
    kp.marks?.();
    this.kpActive = false;
    this.ambience();
    void audio; void engine;
    // (on, in the dark, to Korugar: story/Arin.js, which opens out of her flash)
  },
};

void CLAW_UP;
