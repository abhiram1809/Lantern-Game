import * as THREE from 'three';
import { wait, waitFor, tween, ease, onFrame, clamp } from '../engine/Time.js';
import { BATTERY } from '../scenes/Oa.js';
import { buildCrown } from '../scenes/Crown.js';
import { FearCorps } from '../enemies/FearCorps.js';
import { Parallax, loadParallax } from '../characters/Parallax.js';
import { createRing, createKilowog, createKatma, createCorpsman, createCorpswoman, createSinestroCorpsman, yellowLantern } from '../characters/Characters.js';
import { fearRing } from './Exile.js';
import { still, POSES, makePose, flight } from '../characters/Poses.js';
import { Locomotion } from '../characters/Mocap.js';
import { BodyLanguage } from '../characters/BodyLanguage.js';
import { CONSTRUCTS } from '../powers/Constructs.js';
import { Particles } from '../fx/Particles.js';

// Part Eight, chapter six: the siege of Oa (`siege`), mixed into the part's story (story/Fear.js), as Voyage.js is
// into Part Two's. (The comics': the Sinestro Corps comes to Oa in the Sinestro Corps War, 2007; what the Guardians
// locked in the Central Battery, Parallax, fear itself (Green Lantern: Rebirth; Secret Origin); Kilowog's rookies on
// Oa. Ours: Sinestro bringing Hal in his bands and letting him go to fight; the battery's crown chained and held;
// Sinestro opening the lens, and Parallax taking Hal, not Kyle Rayner as in the war: it had Hal once, long before.)
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const yawTo = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
// the battle's middle, over the crown (scenes/Crown.js); the lens's face, out from the globe's centre toward the range
// (Battery.js: its glass domes about 52 m out); the rifts over the crown, and Sinestro's, in front of the lens
const CROWN_C = V(-60, 40, -490);
const LENS_OUT = V(-BATTERY.x, 0, -BATTERY.z).normalize();
const LENS = BATTERY.clone().addScaledVector(LENS_OUT, 56);
const RIFTS = [V(-70, 175, -395), V(45, 160, -455), V(-175, 190, -415), V(-10, 215, -540), V(-130, 150, -370)];
const SIN_RIFT = V(-52, 96, -392), SIN_AT = V(-52, 64, -430);
// where the beaten are taken (the Hall's sciencells), the battle's bounds
const AWAY = V(-62, 60, -150);
const NOCLIP = new THREE.Plane(V(0, 1, 0), 1e6);
// his bands: arms down at his sides, head bowed; taken: arms flung out, back arched, head back
const BOUND = makePose({ sx: 0.03, cx: 0.05, nx: 0.22, kx: 0.1, aL: [0.1, -0.99, 0.08], eL: 0.18, aR: [-0.1, -0.99, 0.08], eR: 0.18, lLx: -0.05, kL: 0.25, lRx: 0.04, kR: 0.32, fL: 0.5, fR: 0.45 });
export const TAKEN = makePose({ sx: -0.12, cx: -0.25, nx: -0.42, kx: -0.25, aL: [0.8, -0.45, 0.25], eL: 0.3, aR: [-0.8, -0.45, 0.25], eR: 0.3, lLx: -0.1, kL: 0.4, lRx: 0.15, kR: 0.6, fL: 0.6, fR: 0.6 });
// the two waves: [kind, tower index (crown.towers: 0 Kilowog's, 1 the rookies', 2 Katma's) or null, rift, seconds
// after the one before] (the second's in two parts: Katma's tower first, then the others, so one can be saved at a time)
const WAVES = [
  [['fighter', null, 0, 0.3], ['fighter', null, 4, 0.4]],
  [['wrecker', 2, 1, 0.3], ['wrecker', 1, 2, 0.4], ['fighter', null, 4, 0.4], ['fighter', null, 1, 0.4], ['wrecker', 2, 3, 14], ['wrecker', 0, 0, 0.4], ['fighter', null, 2, 6]],
];
// those already on the towers when Hal is let go (the first wave's wreckers)
const OPENING = [['wrecker', 0, 0], ['wrecker', 0, 4], ['wrecker', 1, 2], ['wrecker', 1, 4]];
const _a = V(0, 0, 0), _b = V(0, 0, 0), _h = V(0, 0, 0), _gold = new THREE.Color(1.35, 0.85, 0.12), _goldSeam = new THREE.Color(1, 0.62, 0.1);

export const SiegeChapter = {
  // ---- the set: the crown, the battle, our five, Sinestro, Parallax in the battery
  async buildSiege(stage) {
    stage('parallax', 0);
    await loadParallax();
    stage('parallax', 1);
    stage('oa', 0);
    const sg = this.oaForSiege();
    stage('oa', 1);
    // (everyone in it compiled now, Parallax among them: warmUp shows what's hidden while it compiles)
    await this.warmUp(sg.oa.scene, null, [sg.oa.scene], (k) => stage('shaders', k));
  },

  oaForSiege() {
    if (this.sg) return this.sg;
    const oa = this.setupOa(), ch = this.assets.characters, { powers, player, audio, director, engine } = this;
    // (Part Two's range as it was, Kilowog off his podium, the Hall's Corps from `rings` gone to their posts)
    if (this.kilowog) this.kilowog.root.visible = false;
    for (const m of this.corps?.members ?? []) m.holder.visible = false;
    if (this.katma?.rig) this.katma.rig.root.visible = false;
    const crown = buildCrown(oa);
    const solids = [Object.assign(oa.batteryAt.clone(), { r: 80 }), Object.assign(oa.batteryAt.clone().add(V(0, 120, 0)), { r: 88 })];
    const fc = new FearCorps({ scene: oa.scene, physics: oa.physics, powers, player, audio, director, engine, centre: CROWN_C, radius: 260, floor: -60, away: AWAY, solids, towers: crown.towers });
    const [T0, T8, T1] = crown.towers;
    const ring = (rig, fear = false) => { const r = createRing(); if (fear) fearRing(r); this.attachRing(r, rig); return r; };
    const ally = (rig, tower, kind, damage) => { const m = fc.add({ rig, ring: ring(rig), side: 'will', kind, tower, damage, at: tower.centre.clone() }); m.mode = 'hold'; return m; };
    const allies = {
      kw: ally(createKilowog(ch.kilowog), T0, 'kilowog', 7),
      kt: ally(createKatma(ch.katma, { uniform: true }), T1, 'katma', 6),
      rk: [
        ally(createCorpsman(ch.abin, { seed: 91 }), T8, 'rookie', 4),
        ally(ch.katma ? createCorpswoman(ch.katma, { skin: [0.36, 0.6, 1.55], hair: [0.85, 0.85, 0.9], scale: 0.97 }) : createCorpsman(ch.abin, { seed: 104 }), T8, 'rookief', 4),
        ally(createCorpsman(ch.abin, { seed: 117 }), T8, 'rookie', 4),
      ],
    };
    // the Sinestro Corps' figures, made now and kept for the waves (a beaten one's goes back to the pool)
    const pool = [];
    for (let i = 0; i < 9; i++) {
      const rig = createSinestroCorpsman(ch.abin, { seed: 200 + i * 13 });
      rig.ring = ring(rig, true);
      rig.root.visible = false;
      oa.scene.add(rig.root);
      pool.push(rig);
    }
    fc.onGone = (m) => { if (m.side !== 'fear') return; const u = m.rig.u; u.uDissolveOn.value = 0; u.uDissolve.value = 0; m.rig.root.visible = false; oa.scene.add(m.rig.root); pool.push(m.rig); };
    // Sinestro, out of sight till he comes
    const sin = this.addSinestroAt(oa);
    sin.turnYellow();
    yellowLantern(sin.rig, 1);
    sin.rig.su.uEyeGlow.value = 1.4;
    sin.rig.u.uGlow.value = 0.7;
    sin.place(V(0, -300, 0), 0);
    sin.object.visible = false;
    // Parallax, nine times its model's size (a hundred metres across), inside the battery; cut at the lens's face
    // while it comes out (one clipping plane all through, so its programs never change)
    const px = new Parallax();
    px.root.scale.setScalar(9);
    px.root.position.copy(BATTERY).addScaledVector(LENS_OUT, -30).y -= 40;
    px.root.rotation.y = Math.atan2(LENS_OUT.x, LENS_OUT.z);
    px.root.visible = false;
    oa.scene.add(px.root);
    px.clip(NOCLIP);
    engine.renderer.localClippingEnabled = true;
    const lensPlane = new THREE.Plane(LENS_OUT.clone(), -LENS_OUT.dot(LENS));
    // the yellow streaking out of the rifts, and the light pouring out of Parallax into Hal
    const streaks = new Particles(900, { additive: true, drag: 0.2 });
    const motes = new Particles(1200, { additive: true, drag: 1.2 });
    oa.scene.add(streaks.points, motes.points);
    oa.updaters.push((dt, t) => {
      if (!this.sgActive) return;
      crown.update(dt, t, engine.camera, engine.renderer);
      fc.update(dt, t);
      if (px.root.visible) {
        // (its jaw with its voice)
        px.jawOpen = this.voice.who === 'parallax' ? 0.35 + this.voice.mouth * 0.9 : px.restJaw ?? 0.3;
        px.update(dt, t);
      }
      streaks.update(dt, t, engine.camera, engine.renderer);
      motes.update(dt, t, engine.camera, engine.renderer);
    });
    this.sg = { oa, crown, fc, allies, sin, px, lensPlane, pool, streaks, motes, T0, T8, T1, battery: oa.battery, rifts: [] };
    return this.sg;
  },

  // one of theirs out of a rift (a figure from the pool)
  sgSpawn(kind, towerIndex, rift) {
    const sg = this.sg, rig = sg.pool.pop() ?? (() => { const r = createSinestroCorpsman(this.assets.characters.abin, { seed: 400 + Math.floor(Math.random() * 999) }); r.ring = (() => { const g = createRing(); fearRing(g); this.attachRing(g, r); return g; })(); return r; })();
    rig.root.visible = true;
    const at = RIFTS[rift].clone().add(_a.set((Math.random() - 0.5) * 10, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 10));
    const m = sg.fc.add({ rig, ring: rig.ring, side: 'fear', kind, tower: towerIndex == null ? null : sg.crown.towers[towerIndex], at });
    if (kind === 'fighter') m.state = 'fight';
    return m;
  },

  // ---- the chapter
  async siegeOfOa() {
    const { ui } = this;
    this.takeControl();
    ui.objective(null);
    ui.clock(this.save.info('siege').clock);
    // (played on from Qward: Oa's crown built behind the loading screen; from the checkpoint, prepare built it)
    if (!this.sg) {
      await ui.fade(1, 1.0);
      ui.loadStart('Part Eight · The siege of Oa', [['parallax', 'Loading what sleeps in the battery', 2], ['oa', 'Building the battery’s crown', 2], ['shaders', 'Getting the light right', 3]]);
      await this.buildSiege((k, x) => ui.loadStage(k, x));
    }
    const sg = this.sg;
    await this.siegeOpens(sg);
    await this.crownFight(sg);
    await this.atTheLens(sg);
    await this.parallaxWakes(sg);
    await this.takenByFear(sg);
  },

  // one of ours standing on a platform (the mocap's idle), a body to talk with
  sgStand(m, at, yaw) {
    m.mode = 'hold';
    m.place(at, yaw);
    m.pivot.quaternion.identity();
    if (!m.loco) { m.loco = new Locomotion(this.mocap); m.loco.scale = m.rig.hipsHeight / this.mocap.hipsHeight; m.loco.relax.adduct = 0.1; }
    m.loco.speed = 0;
    m.anim.play(m.loco, 0);
    m.anim.feet.ground = () => at.y;
    m.body ??= new BodyLanguage(m.rig, m.anim, { lookHome: null });
  },
  sgFly(m) {
    m.mode = 'fight';
    m.anim.feet.ground = null;
    m.anim.play(flight(m.flyState), 0.5);
  },
  // close on one of them (or Hal: null), from in front a little to one side
  sgClose(m, duration = 1.2, side = 1, back = null, fov = 34) {
    const rig = m ? m.rig : this.player.rig, yaw = m ? m.yaw : this.player.object.rotation.y; // (held, his object's turn is his)
    const h = rig.bonePosition('head', V(0, 0, 0)), f = V(Math.sin(yaw), 0, Math.cos(yaw)), r = V(f.z, 0, -f.x);
    const d = back ?? (m?.kind === 'kilowog' ? 3.0 : 1.9);
    return this.director.move(h.clone().addScaledVector(f, d).addScaledVector(r, 0.55 * side).add(V(0, -0.08, 0)), h.clone().add(V(0, -0.06, 0)), duration, ease.inOut, fov);
  },

  // Hal held in the air by the story (no physics; the animator run here): `release()` gives him back his flight
  sgHold(pose, blend = 0.5) {
    const { player } = this;
    this.playerActive = false;
    player.flying = false;
    player.autoAnim = false;
    if (pose) player.animator.play(still(pose, 0.6), blend);
    const stop = onFrame((dt) => player.animator.update(dt));
    return {
      release: (vel = V(0, 0, 0)) => {
        stop();
        const p = player.object.position.clone();
        player.place(p, player.object.rotation.y);
        this.playerActive = true;
        player.airborne(vel);
        player.autoAnim = true;
      },
      stop,
    };
  },

  // ---- 1. The crown, and what comes through the sky
  async siegeOpens(sg) {
    const { ui, director, audio, player, powers } = this, { oa, T0, allies, fc, sin } = sg;
    this.sgActive = true;
    this.sin = sin; // (sinSay and sinClose speak for this one now)
    this.world = 'oa';
    this.show(oa);
    // (lower than the range's own: the lens fills half the shots here, and its light clipped to white behind faces)
    this.engine.renderer.toneMappingExposure = 0.88;
    // and the lens's own light down by a third for the siege (seen this close, the whole crown's view is of it)
    const lu = sg.battery.userData.lens.uniforms;
    sg.lens0 ??= { deep: lu.uDeep.value.clone(), core: lu.uCore.value.clone() };
    lu.uDeep.value.copy(sg.lens0.deep).multiplyScalar(0.72);
    lu.uCore.value.copy(sg.lens0.core).multiplyScalar(0.72);
    fc.wrecking = false;
    // (Hal comes with Sinestro: out of the world till then; the rift's dissolve from `rings` undone)
    for (const u of [player.rig.u, this.hal?.u]) if (u) { u.uDissolveOn.value = 0; u.uDissolve.value = 0; }
    if (player.rig !== this.suit) this.putOnSuit();
    player.spawn(oa.physics, oa.scene, V(0, -280, 0), 0);
    player.object.visible = false;
    this.playerActive = false;
    Object.assign(powers.enabled, { hud: false, constructs: false, flight: false });
    this.hud.show(false);
    for (const side of ['L', 'R']) player.animator.reach(side, null, { rate: 30 });
    // on Kilowog's tower: him with his back to the lens, Katma beside him, the three rookies before him
    const toLens = V(LENS.x - T0.x, 0, LENS.z - T0.z).normalize(), side = V(toLens.z, 0, -toLens.x);
    const P = (a, b) => T0.centre.clone().addScaledVector(toLens, a).addScaledVector(side, b);
    const kwAt = P(17, 0.4), ktAt = P(16.2, -2.4), rkAt = [P(10.6, 2.8), P(9.8, 0.4), P(10.4, -2.1)], mid = P(10.2, 0.4);
    this.sgStand(allies.kw, kwAt, yawTo(kwAt, mid));
    this.sgStand(allies.kt, ktAt, yawTo(ktAt, mid));
    allies.rk.forEach((m, i) => this.sgStand(m, rkAt[i], yawTo(rkAt[i], kwAt)));
    const kwHead = this.headOf(allies.kw.rig);
    for (const m of allies.rk) m.anim.lookAt(kwHead, 0.6);
    allies.kt.anim.lookAt(this.headOf(allies.rk[1].rig), 0.4);
    allies.kw.anim.lookAt(this.headOf(allies.rk[1].rig), 0.5);
    const bodies = onFrame((dt) => { for (const m of [allies.kw, allies.kt, ...allies.rk]) if (m.mode === 'hold') m.body.update(dt); });
    // the crown from the range's side: the lens between the two near towers, and on the low one, five figures
    director.cut(V(28, 46, -300), LENS.clone().lerp(T0.centre, 0.55).add(V(0, 8, 0)), 42);
    director.move(V(20, 38, -340), LENS.clone().lerp(T0.centre, 0.6).add(V(0, 4, 0)), 8, ease.inOut, 40);
    const hum = audio.pad([55, 82.4, 110, 164.8], 0, { cutoff: 600, fadeIn: 3 });
    hum.level(0.05, 3);
    ui.loadEnd?.();
    await ui.fade(0, 1.6);
    await wait(2.4);
    // the talk: over the rookies' shoulders at Kilowog, the lens's light behind him
    director.cut(P(8.6, 3.6).add(V(0, 2.1, 0)), kwAt.clone().add(V(0, 1.9, 0)), 38);
    director.move(P(9.4, 2.8).add(V(0, 2.0, 0)), kwAt.clone().add(V(0, 1.95, 0)), 5, ease.inOut, 35);
    await this.perform(allies.kw.body, 'kwSg1', [['Listen', 'beckon'], ['yellow', 'sweep']]);
    await this.sgClose(allies.rk[0], 1.0, -1);
    await this.perform(allies.rk[0].body, 'rkSg1', [['Here', 'open']]);
    allies.kw.anim.lookAt(this.headOf(allies.rk[0].rig), 0.5);
    await this.sgClose(allies.kw, 1.1, 1);
    await this.perform(allies.kw.body, 'kwSg2', [['reason', 'shrug'], ['battery', 'sweep']]);
    await this.sgClose(allies.kt, 1.0, -1);
    await this.perform(allies.kt.body, 'katmaSg1');
    await this.sgClose(allies.kw, 1.0, -1);
    await this.perform(allies.kw.body, 'kwSg3', [['east', 'sweep'], ['three', 'open'], ['Nothing', 'fist']]);
    await this.sgClose(allies.rk[1], 0.9, 1);
    await this.perform(allies.rk[1].body, 'rkfSg1', [['Yes', () => allies.rk[1].anim.gesture('nod', 0.8, 0.4)]]);
    // up, to their posts
    for (const m of [allies.kt, ...allies.rk]) this.sgFly(m);
    audio.whoosh(1.6, 0.4);
    director.cut(P(4, -9).add(V(0, 3.5, 0)), P(12, 0).add(V(0, 6, 0)), 50);
    await wait(2.0);
    // the sky over the citadel tears open
    director.cut(T0.centre.clone().add(V(10, 6, 30)), RIFTS[0].clone().lerp(RIFTS[3], 0.4), 58);
    audio.rift(true);
    audio.riser?.(3, 0.3);
    sg.rifts = RIFTS.map((at, i) => { const r = this.openRift(oa, at, 24 + (i % 2) * 7, 1.5, { palette: 'antimatter' }); tween(1.6 + i * 0.3, (k) => (r.open = ease.out(k))); return r; });
    this.ringSay('ringSg1');
    await wait(1.8);
    // the Sinestro Corps pouring out of them, and the first of them making for the towers
    const pour = onFrame((dt) => {
      for (const at of RIFTS) sg.streaks.emit(Math.random() < dt * 22 ? 1 : 0, (q, v) => {
        q[0] = at.x + (Math.random() - 0.5) * 6; q[1] = at.y + (Math.random() - 0.5) * 6; q[2] = at.z + (Math.random() - 0.5) * 6;
        _a.subVectors(CROWN_C, at).normalize().add(_b.set(Math.random() - 0.5, Math.random() - 0.6, Math.random() - 0.5).multiplyScalar(0.8)).normalize().multiplyScalar(40 + Math.random() * 30);
        v[0] = _a.x; v[1] = _a.y; v[2] = _a.z;
      }, { life: 2.6, size: [3.2, 0.4], color: [[3.6, 2.4, 0.4, 1], [1.6, 0.6, 0.05, 0]] });
    });
    for (const [kind, ti, rift] of OPENING) this.sgSpawn(kind, ti, rift);
    this.sgFly(allies.kw);
    await this.sayAs(allies.kw.rig, 'kwSg4');
    bodies();
    // Sinestro, out of his own rift, and before him, in his bands, Hal
    const sr = this.openRift(oa, SIN_RIFT, 9, 1, { palette: 'antimatter' });
    sg.rifts.push(sr);
    await tween(1.2, (k) => (sr.open = ease.out(k)));
    const yaw = yawTo(SIN_AT, CROWN_C);
    sin.object.visible = true;
    sin.anim.play(sin.flyGen, 0);
    sin.flyState.k = 0.2;
    sin.bl.lookHome = () => this.headOf(player.rig);
    player.object.visible = true;
    const fwd = V(Math.sin(yaw), 0, Math.cos(yaw)), halAt = (s) => s.clone().addScaledVector(fwd, 2.4).add(V(0, -0.2, 0));
    const hold = this.sgHold(BOUND, 0);
    const bands = this.fearBands(oa);
    bands.set(1);
    player.object.rotation.set(0, yaw, 0);
    director.cut(SIN_AT.clone().addScaledVector(fwd, 16).add(V(5, -3, 0)), SIN_RIFT.clone().add(V(0, -6, 0)), 46);
    audio.whoosh(2.4, 0.4);
    await tween(2.6, (k) => {
      const at = SIN_RIFT.clone().lerp(SIN_AT, ease.out(k));
      sin.place(at, yaw);
      player.object.position.copy(halAt(at));
      director.look.lerp(_a.copy(at).add(V(0, 1, 0)), 0.15);
    }, ease.linear);
    pour();
    tween(1.2, (k) => (sr.open = 1 - k)).then(() => sr.close());
    // to the Guardians, from below him: the crown and the lens behind
    sin.bl.lookHome = () => () => _h.copy(AWAY);
    const sSide = V(fwd.z, 0, -fwd.x);
    director.cut(SIN_AT.clone().addScaledVector(sSide, 5.2).addScaledVector(fwd, 1.2).add(V(0, 0.9, 0)), SIN_AT.clone().add(V(0, 1.6, 0)), 40);
    director.move(SIN_AT.clone().addScaledVector(sSide, 4.6).addScaledVector(fwd, 1.6).add(V(0, 1.0, 0)), SIN_AT.clone().add(V(0, 1.65, 0)), 6, ease.inOut, 38);
    await this.sinSay('sinSg1', [['Guardians', 'present']]);
    await this.sinClose(1.2, -1);
    await this.sinSay('sinSg2', [['buried', () => sin.anim.gesture('chin', 1, 0.4)]]);
    // to Hal
    sin.bl.lookHome = () => this.headOf(player.rig);
    player.lookAt(() => sin.rig.bonePosition('head', _h), 0.5);
    const halHead = this.headOf(player.rig)().clone();
    director.cut(halHead.clone().addScaledVector(fwd, 1.5).add(V(0.4, -0.05, 0)), halHead.clone(), 34);
    await this.sinSay('sinSg3', [['Defend', 'dismiss']]);
    // the bands break and he falls
    audio.parry?.();
    const g = this.engine.gradeUniforms;
    g.uFlashColor.value.setRGB(1.8, 1.3, 0.3);
    g.uFlash.value = 0.3;
    tween(0.5, (k) => (g.uFlash.value = 0.3 * (1 - k))).then(() => g.uFlashColor.value.setRGB(0.55, 1.6, 0.75));
    powers.sparks?.emit(40, (q, v) => { const c = player.object.position; q[0] = c.x; q[1] = c.y + 1.2; q[2] = c.z; v[0] = (Math.random() - 0.5) * 6; v[1] = Math.random() * 3; v[2] = (Math.random() - 0.5) * 6; }, { life: 0.6, size: [0.07, 0], color: [[3.5, 2.2, 0.4, 1], [1.5, 0.5, 0.05, 0]] });
    tween(0.4, (k) => bands.set(1 - k)).then(() => bands.remove());
    player.lookAt(null);
    player.animator.play(still(POSES.flail, 0.6), 0.25);
    const fall0 = player.object.position.clone();
    director.cut(fall0.clone().add(V(4, 3, 6)), fall0.clone(), 50);
    await tween(1.1, (k) => { player.object.position.copy(fall0).y -= 14 * k * k; director.look.lerp(player.object.position, 0.3); }, ease.linear);
    sin.object.visible = false;
    sin.place(V(0, -300, 0), 0);
    // the ring has him
    this.empower(true);
    Object.assign(powers.enabled, { hud: true, constructs: true, flight: true });
    this.hud.show(true);
    this.civilian = false;
    powers.setCharge(100);
    powers.health = powers.maxHealth;
    hold.release(V(0, -4, 0));
    player.boostScale = 1.6; // (the crown's towers are a hundred and more metres apart: the ring gives him more)
    { const hp = player.object.position, to = V(T0.x - hp.x, 0, T0.z - hp.z); player.camYaw = Math.atan2(-to.x, -to.z); player.yaw = Math.atan2(to.x, to.z); }
    player.camPitch = 0.25;
    powers.attach({
      scene: oa.scene, physics: oa.physics, ground: (x, z) => oa.ground(x, z), bounds: oa.bounds, canLand: (x, z) => oa.canLand(x, z),
      floor: (x, z) => oa.floor(x, z), center: CROWN_C.clone().setY(0), radius: 300, ceiling: 260,
    });
    player.ground = (x, z) => oa.ground(x, z);
    powers.regen = 1.5; // (the battery's still there: every ring on Oa topped up)
    powers.healDelay = 4; powers.healRate = 8; // (the ring's own pace again: Qward's fight, played into this, left it slower)
    this.lanternSpots(oa);
    this.ringSay('ringSg2');
    // (off a platform's edge in the fight there's 230 m of nothing: falling past the crown's feet, the ring has him)
    sg.catch ??= onFrame(() => {
      if (!this.sgActive || !player.control || player.flying || !this.playerActive) return;
      const floor = oa.platformAt(player.position.x, player.position.z)?.y ?? -1e9;
      if (player.position.y < Math.min(floor - 3, -20)) { player.airborne(V(0, 2, 0)); this.ringSay('ringSgCatch'); }
    });
    hum.stop(3);
    this.sgHum = audio.pad([49, 73.4, 98, 146.8], 0, { cutoff: 900, fadeIn: 2 });
    this.sgHum.level(0.05, 2);
    this.giveControl();
    await this.bark('halSg1');
    await this.sayAs(allies.kw.rig, 'kwSg5', { skip: false });
  },

  // ---- 2. Holding the crown
  async crownFight(sg) {
    const { powers, ui, hud } = this, { fc, crown, allies } = sg;
    fc.wrecking = true;
    powers.choose(CONSTRUCTS.findIndex((c) => c.id === 'fist'));
    ui.objective('Defend the battery’s towers');
    this.ringSay('ringSg3');
    hud.tutorial({ kicker: 'The siege', n: 1, of: 1, title: 'Break the chains', html: 'The Sinestro Corps are chaining the battery’s towers. <b>Hit a wrecker</b> to break its chain, and keep them off. Their bolts and lances: the shield (<kbd>F</kbd>) stops them; raised as one lands, it throws it back.' });
    wait(12).then(() => hud.tutorial(null));
    const said = new Set(), sayOnce = (key, rig) => { if (said.has(key)) return; if (this.sgLine(key, rig)) said.add(key); };
    let beaten = 0;
    fc.onBeaten = (m) => {
      beaten++;
      if (beaten === 2) this.sgLine('halSgB2', this.player.rig);
      else if (m.tower === sg.T0 && Math.random() < 0.5) this.sgLine('kwSgB2', allies.kw.rig);
      else if (beaten === 5) this.sgLine('halSgB3', this.player.rig);
    };
    fc.onHurtHal = () => { if (Math.random() < 0.15) this.sgLine(Math.random() < 0.5 ? 'scSgB1' : 'scSgB2', null); };
    // the towers' bars, each frame; a tower run out falls; the holders call out as theirs weakens
    const watch = onFrame(() => {
      hud.towers(crown.towers.map((t) => ({ name: t.name, integrity: t.integrity, wreckers: t.wreckers, down: t.down })));
      for (const t of crown.towers) {
        if (!t.down && t.integrity <= 0) { t.down = true; this.towerFalls(sg, t); }
        if (t.integrity < 0.62 && t.wreckers > 0) sayOnce({ kilowog: 'kwSgB1', katma: 'katmaSgB2', rookies: 'rkfSgB1' }[t.holder], t.holder === 'kilowog' ? allies.kw.rig : t.holder === 'katma' ? allies.kt.rig : allies.rk[1].rig);
        if (t.integrity < 0.32 && t.wreckers > 0) sayOnce({ kilowog: 'kwSgB3', katma: 'katmaSgB1', rookies: 'rkSgB1' }[t.holder], t.holder === 'kilowog' ? allies.kw.rig : t.holder === 'katma' ? allies.kt.rig : allies.rk[0].rig);
      }
    });
    const lost = () => crown.standing < 2;
    for (const [i, wave] of WAVES.entries()) {
      if (i === 1) {
        // the second wave: the rifts flare, more of them through
        this.ringSay('ringSgW2');
        this.sgLine('kwSgW2', allies.kw.rig);
        this.audio.rift(true);
        for (const r of sg.rifts) if (r.open > 0) { r.flow = 3; wait(2).then(() => (r.flow = 1.5)); }
      }
      for (const [kind, ti, rift, after] of wave) { await wait(after); if (lost()) break; this.sgSpawn(kind, ti, rift); }
      await waitFor(() => fc.alive.length === 0 || lost());
      if (lost()) { watch(); return this.crownLost(sg); }
      if (i === 0) { await wait(2.5); sayOnce('kwSgB4', allies.kw.rig); await wait(2.5); }
    }
    watch();
    hud.towers(null);
    hud.tutorial(null);
    fc.onBeaten = fc.onHurtHal = null;
  },

  // a line in the fight, if no one else is speaking (and not too soon after the last): `rig` whose mouth, or none
  sgLine(key, rig) {
    const now = this.engine.time;
    if (this.voice.who || now - (this.sgLast ?? -99) < 4) return false;
    this.sgLast = now;
    (rig ? this.sayAs(rig, key, { skip: false }) : this.say(key, { skip: false })).catch(console.warn);
    return true;
  },

  // a tower down: its light out, its wreckers loose on Hal
  towerFalls(sg, t) {
    this.audio.explosion(0.9);
    this.director.shake(0.25, 0.8);
    this.ringSay('ringSgD1');
    for (const m of sg.fc.members) if (m.tower === t && m.kind === 'wrecker') m.breakChain();
  },

  // two of the three down: the crown is lost (a card, and the chapter again)
  async crownLost(sg) {
    const { ui, audio } = this;
    this.takeControl();
    this.hud.towers(null);
    this.hud.tutorial(null);
    audio.failure();
    await this.say('ringSgF', { skip: false });
    await ui.fade(1, 1.6);
    await ui.screen({ kicker: 'The crown has fallen', title: 'OA IS OPEN', body: 'Two of the battery’s towers are down. Keep the wreckers off them: hit one to break its chain, and go where the towers are weakest.', buttons: ['Restart checkpoint'] });
    this.save.resumeAfterReload('siege');
    await new Promise(() => {});
  },

  // ---- 3. The lens: Sinestro at the battery, its light going over
  async atTheLens(sg) {
    const { director, audio, player, powers, ui } = this, { sin, allies, battery } = sg;
    // the rest of them gone back through the rifts; the rifts closing
    for (const r of sg.rifts) tween(2.5, (k) => (r.open = Math.max(0, r.open - k))).then(() => r.close());
    sg.rifts = [];
    audio.rift(false);
    // Sinestro at the lens, his ring hand on its light
    const at = LENS.clone().addScaledVector(LENS_OUT, 9).add(V(0, 6, 0)), yaw = yawTo(at, BATTERY);
    sin.object.visible = true;
    sin.place(at, yaw);
    sin.anim.play(sin.flyGen, 0);
    sin.flyState.k = 0.15;
    sin.bl.lookHome = () => () => _h.copy(LENS).add(V(0, 6, 0));
    const touch = V(0, 0, 0);
    sin.anim.reach('R', () => sin.rig.bonePosition('upperArm_R', touch).addScaledVector(LENS_OUT, -0.58), { pole: V(-0.6, -0.7, -0.3), rate: 6 });
    // the lens's light going over to fear's, from its heart out (and the battery's own light on Oa with it)
    const lens = battery.userData.lens.uniforms, PAL = battery.userData.palettes, lamp = battery.userData.lamp;
    const g0 = { deep: lens.uDeep.value.clone(), core: lens.uCore.value.clone(), lamp: lamp.color.clone() };
    const Y = { deep: V(...PAL.yellow.deep), core: V(...PAL.yellow.core), lamp: new THREE.Color(PAL.yellow.lamp) };
    let over = 0;
    const turn = onFrame((dt) => {
      over = Math.min(1, over + dt / 26);
      lens.uCore.value.lerpVectors(g0.core, Y.core, clamp(over * 1.6));
      lens.uDeep.value.lerpVectors(g0.deep, Y.deep, clamp(over * 1.1 - 0.1));
      lamp.color.copy(g0.lamp).lerp(Y.lamp, over);
    });
    sg.turnLens = turn;
    sg.lensFear = true;
    this.ringSay('ringSg4');
    await this.sayAs(allies.kw.rig, 'kwSg6', { skip: false });
    powers.markerTarget = { pos: at.clone().add(V(0, 1.5, 0)), label: 'Sinestro' };
    ui.objective('Stop Sinestro at the lens');
    // (the towers' people come in behind him, to the lens)
    for (const m of [allies.kw, allies.kt, ...allies.rk]) m.tower = null;
    await waitFor(() => player.position.distanceTo(at) < 46);
    powers.markerTarget = null;
    ui.objective(null);
    // held in the air before him
    this.takeControl();
    const hp = player.position.clone(), hy = yawTo(hp, at);
    player.object.rotation.set(0, hy, 0);
    const hold = this.sgHold(POSES.hover);
    sg.hold = hold;
    const stopAt = at.clone().addScaledVector(_a.subVectors(hp, at).normalize(), 14);
    stopAt.y = at.y - 1;
    await tween(1.2, (k) => player.object.position.lerpVectors(hp, stopAt, ease.inOut(k)), ease.linear);
    player.object.rotation.set(0, yawTo(stopAt, at), 0);
    player.lookAt(() => sin.rig.bonePosition('head', _h), 0.6);
    const fwd = V(0, 0, 0).subVectors(at, stopAt).setY(0).normalize(), side = V(fwd.z, 0, -fwd.x);
    director.cut(stopAt.clone().addScaledVector(fwd, -4.5).addScaledVector(side, 1.6).add(V(0, 2.0, 0)), at.clone().add(V(0, 1.4, 0)), 44);
    await this.say('halSg2');
    // Sinestro turns from the lens to him, the light going over behind him
    sin.yaw = yawTo(at, stopAt);
    sin.place(at, sin.yaw);
    sin.anim.reach('R', null, { rate: 4 });
    sin.bl.lookHome = () => this.headOf(player.rig);
    await this.sinClose(1.2, 1);
    await this.sinSay('sinSg4', [['towers', 'present']]);
    await this.sinSay('sinSg5', [['heart', () => sin.anim.gesture('chin', 1, 0.4)]]);
    // Ganthet, through the ring
    this.audio.ringBlip?.();
    await this.say('ganthetSg1');
    // and the word
    sin.yaw = yaw;
    sin.place(at, yaw);
    sin.bl.lookHome = () => () => _h.copy(LENS).add(V(0, 6, 0));
    sin.anim.reach('R', () => sin.rig.bonePosition('upperArm_R', touch).addScaledVector(LENS_OUT, -0.58), { pole: V(-0.6, -0.7, -0.3), rate: 8 });
    director.cut(at.clone().addScaledVector(side, -9).addScaledVector(LENS_OUT, 6).add(V(0, 1.0, 0)), at.clone().add(V(0, 1.5, 0)), 40);
    director.move(at.clone().addScaledVector(side, -7.5).addScaledVector(LENS_OUT, 5).add(V(0, 1.2, 0)), at.clone().add(V(0, 1.5, 0)), 3, ease.inOut, 38);
    await this.sinSay('sinSg6');
    over = Math.max(over, 0.85);
  },

  // ---- 4. Parallax
  async parallaxWakes(sg) {
    const { director, audio, player, engine } = this, { px, sin, allies, lensPlane, battery } = sg;
    const lens = battery.userData.lens.uniforms, g = engine.gradeUniforms;
    // the heart of the light goes dark, something moving in it; then it breaks open
    const coreY = lens.uCore.value.clone();
    audio.strain?.(3.2, 0.5);
    const wide = LENS.clone().addScaledVector(LENS_OUT, 150).add(V(30, 25, 0));
    director.cut(wide, LENS.clone().add(V(0, 8, 0)), 48);
    await tween(2.4, (k) => lens.uCore.value.copy(coreY).multiplyScalar(1 - 0.75 * k), ease.inOut);
    // the flash, and it comes out of the light, head first, its wings unfolding as they clear the glass
    px.root.visible = true;
    px.clip(lensPlane);
    px.u.uBurn.value = 1.4;
    px.wing.spread = -0.55;
    px.wing.amp = 0.08;
    px.restJaw = 1;
    px.target = () => this.headOf(player.rig)();
    px.lookK = 0;
    // the lens breaking throws him back from it (he was 23 m out, and it's a hundred across): out there it comes to
    // face him, its head at his height
    const h0 = player.object.position.clone(), h1 = h0.clone().addScaledVector(LENS_OUT, 60).add(V(0, 8, 0));
    player.animator.play(still(POSES.flail, 0.5), 0.15);
    tween(1.5, (k) => player.object.position.lerpVectors(h0, h1, ease.out(k)), ease.linear).then(() => player.animator.play(still(POSES.hover, 0.6), 0.8));
    const from = BATTERY.clone().addScaledVector(LENS_OUT, -24), to = LENS.clone().addScaledVector(LENS_OUT, 25);
    to.y = h1.y - 40; from.y = to.y - 6;
    sg.pxTo = to;
    px.root.position.copy(from);
    g.uFlashColor.value.setRGB(1.9, 1.4, 0.35);
    g.uFlash.value = 0.85;
    tween(1.2, (k) => (g.uFlash.value = 0.85 * (1 - k))).then(() => g.uFlashColor.value.setRGB(0.55, 1.6, 0.75));
    audio.explosion(1.2);
    director.shake(0.35, 1.2);
    this.sgRoar(3.2);
    lens.uCore.value.copy(coreY).multiplyScalar(0.5);
    sin.anim.reach('R', null, { rate: 3 });
    // Sinestro drawn back out of its way
    const sAt = sin.position.clone(), sAway = sAt.clone().add(V(0, 16, 0)).addScaledVector(V(LENS_OUT.z, 0, -LENS_OUT.x), 40);
    tween(3, (k) => sin.place(sAt.clone().lerp(sAway, ease.inOut(k)), sin.yaw));
    director.move(wide.clone().add(V(-10, -5, -30)), LENS.clone().addScaledVector(LENS_OUT, 30).add(V(0, 12, 0)), 7.5, ease.inOut, 52);
    await tween(7.5, (k) => {
      const e = ease.out(k);
      px.root.position.lerpVectors(from, to, e);
      // (through the glass at the lens's heart, then up over him)
      px.root.position.y = from.y + (to.y - from.y) * THREE.MathUtils.smoothstep(e, 0.42, 1);
      px.wing.spread = -0.55 * (1 - clamp((k - 0.35) / 0.4));
      px.wing.amp = 0.08 + 0.18 * clamp((k - 0.5) / 0.4);
      px.u.uBurn.value = 1.4 - 0.9 * k;
    }, ease.linear);
    px.clip(NOCLIP);
    px.restJaw = 0.25;
    // it turns to them: the Guardians' light, their Corps, and him
    px.lookK = 1;
    sin.place(sAway, yawTo(sAway, px.root.position));
    // (the shots of it are all from Hal's side of it: a hundred metres across, a camera placed off its head lands inside it)
    const halHead = () => this.headOf(player.rig)();
    const pov = (dur = 1.4, fov = 50) => { const hh = halHead().clone(), to = px.point('head').sub(hh).normalize(), r = V(to.z, 0, -to.x).normalize(); return director.move(hh.clone().addScaledVector(to, -2.6).addScaledVector(r, 1.2).add(V(0, 0.4, 0)), px.point('head'), dur, ease.inOut, fov); };
    // (from well behind him and above: him small, it filling the sky beyond, the battery behind it)
    const wideShot = (dur = 1.6) => { const hh = halHead().clone(), h = px.point('head'), to = h.clone().sub(hh).setY(0).normalize(); return director.move(hh.clone().addScaledVector(to, -18).add(V(0, 7, 0)), hh.clone().lerp(h, 0.55), dur, ease.inOut, 52); };
    await pov(1.6, 54);
    await this.say('parSg1');
    await wideShot(1.6);
    await this.say('parSg2');
    // to Hal: nearer, its head before him
    const toward = to.clone().addScaledVector(LENS_OUT, 13);
    tween(4, (k) => px.root.position.lerpVectors(to, toward, ease.inOut(k)));
    await pov(2.2, 52);
    await this.say('parSg3');
    await this.say('parSg4');
    await this.sgClose(null, 1.0, 1);
    await this.say('halSg3');
    // the Corps' light at it, and nothing
    for (const [i, m] of [allies.kw, allies.kt, ...allies.rk].entries()) { this.sgFly(m); m.place(player.position.clone().add(V(-14 + i * 7, 6 + (i % 2) * 3, 8)), yawTo(player.position, px.root.position)); m.mode = 'hold'; m.anim.play(flight(m.flyState), 0.3); }
    const shoot = onFrame(() => {
      for (const m of [allies.kw, allies.kt, ...allies.rk]) if (Math.random() < 0.06) sg.fc.allyBolt(m, { alive: true, pos: px.point('chest'), tg: null });
    });
    // (behind them, low: their light going into it)
    { const hh = halHead().clone(), to = px.point('chest').sub(hh).setY(0).normalize(); director.cut(hh.clone().addScaledVector(to, -16).add(V(0, -3, 0)), px.point('chest'), 52); }
    await this.sayAs(allies.kw.rig, 'kwSg7');
    await wait(1.2);
    this.ringSay('ringSg5');
    await wait(1.6);
    shoot();
    await pov(1.2, 52);
    await this.say('parSg5');
  },

  // a roar: the battery's light under it
  sgRoar(dur = 2.5) {
    const a = this.audio;
    a.rumble?.(dur, 0.9);
    a.tone({ type: 'sawtooth', freq: 70, to: 38, attack: 0.25, peak: 0.35, dur, wet: 0.6 });
    a.tone({ type: 'square', freq: 104, to: 52, attack: 0.3, peak: 0.12, dur: dur * 0.9, wet: 0.7 });
    a.burst?.({ buffer: a.brownBuf, type: 'bandpass', from: 380, to: 120, q: 1.4, attack: 0.2, peak: 0.6, dur, wet: 0.5 });
  },

  // ---- 5. Taken
  async takenByFear(sg) {
    const { director, audio, player, powers, ui, engine, hud } = this, { px, sin, allies } = sg;
    const g = engine.gradeUniforms;
    // a moment with the ring: it comes for him, and the shield's all there is
    sg.hold?.release(V(0, 0, 0));
    this.giveControl('Hold it off');
    powers.choose(CONSTRUCTS.findIndex((c) => c.id === 'fist'));
    hud.tutorial({ kicker: 'Parallax', n: 1, of: 1, title: 'Hold it off', html: 'Raise the shield (<kbd>F</kbd> or right click) and hold it.' });
    px.restJaw = 1;
    px.reach = 1;
    px.wing.amp = 0.3;
    px.wing.rate = 0.7;
    this.sgRoar(2.4);
    let guarded = false;
    await new Promise((done) => {
      let k = 0;
      // its mouth onto him, closing the distance over a few seconds wherever he goes
      const stop = onFrame((dt) => {
        k = Math.min(1, k + dt / 4.2);
        const mouth = px.point('mouth'), want = _a.subVectors(this.headOf(player.rig)(), mouth);
        px.root.position.addScaledVector(want, Math.min(1, dt * (0.6 + 2.2 * k)));
        if (powers.shield) guarded = true;
        if (want.length() < 6 || k >= 1) { stop(); done(); }
      });
    });
    hud.tutorial(null);
    // into him: the shield's light gone yellow and through, the gold pouring into his chest
    this.takeControl();
    const hold = this.sgHold(TAKEN, 0.35);
    powers.holster?.();
    if (guarded) audio.clash?.();
    audio.explosion(0.8);
    director.shake(0.4, 1.4);
    g.uFlashColor.value.setRGB(2.0, 1.45, 0.35);
    g.uFlash.value = 0.9;
    tween(1.6, (k2) => (g.uFlash.value = 0.9 * (1 - k2)));
    const chest = () => player.rig.bonePosition('chest', _h);
    const fwd = V(Math.sin(player.yaw), 0, Math.cos(player.yaw));
    director.cut(chest().clone().addScaledVector(fwd, 2.6).add(V(1.2, 0.3, 0)), chest().clone().add(V(0, 0.25, 0)), 40);
    const pour = onFrame((dt) => {
      // motes off where it's coming apart (from the mouth back), drawn into him
      const d = px.u.uDissolve.value, c = chest();
      sg.motes.emit(Math.floor(dt * 260), (q, v) => {
        const p = px.point(Math.random() < 0.5 ? 'mouth' : 'chest', _b).add(_a.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(30 * (0.3 + d)));
        q[0] = p.x; q[1] = p.y; q[2] = p.z;
        _a.subVectors(c, p).multiplyScalar(1.6);
        v[0] = _a.x; v[1] = _a.y; v[2] = _a.z;
      }, { life: 0.6, size: [0.55, 0.05], color: [[3.4, 2.3, 0.5, 1], [2.2, 1.1, 0.1, 0]] });
      g.uSat.value = 1 - 0.15 * d;
    });
    this.sgRoar(3.5);
    await tween(4.0, (k2) => {
      // (from a little way in at once: its mouth is round him, and the camera with him)
      px.u.uDissolve.value = 0.14 + 0.86 * ease.in(k2);
      // the suit's light going over to fear's
      this.halTaken(ease.inOut(k2));
      px.root.position.lerp(chest(), 0.02);
    }, ease.linear);
    px.root.visible = false;
    pour();
    g.uSat.value = 1;
    this.halTaken(1);
    await this.say('halSg4');
    // close on his face, his eyes gone to its light
    director.cut(this.headOf(player.rig)().clone().addScaledVector(fwd, 1.2).add(V(0.25, 0.05, 0)), this.headOf(player.rig)().clone(), 30);
    await this.say('parSg6');
    // Sinestro, watching
    sin.object.visible = true;
    const sAt = player.position.clone().addScaledVector(fwd, 9).add(V(-4, 3, 0));
    sin.place(sAt, yawTo(sAt, player.position));
    sin.bl.lookHome = () => this.headOf(player.rig);
    await this.sinClose(1.2, 1);
    await this.sinSay('sinSg7');
    // Kilowog, too late
    const kw = allies.kw, kAt = player.position.clone().addScaledVector(fwd, -10).add(V(5, 2, 0));
    kw.place(kAt, yawTo(kAt, player.position));
    kw.anim.lookAt(this.headOf(player.rig), 0.7);
    await this.sgClose(kw, 0.9, -1, 3.2, 38);
    await this.sayAs(kw.rig, 'kwSg8');
    this.ringSay('ringSg6');
    await wait(1.4);
    g.uFlashColor.value.setRGB(2.2, 1.7, 0.6);
    await tween(2.4, (k2) => (g.uFlash.value = 0.3 + 0.7 * k2), ease.in);
    hold.stop();
    sg.turnLens?.();
    // (on, inside him: the gold held while the dream's built, story/Inside.js)
  },

  // Parallax in him (0 to 1): the suit's light, its eyes with it, turned to fear's gold (the suit's own colour left
  // alone: only what glows, `uGlowCol`, and the lit seams of the meshes that have them)
  halTaken(k) {
    const rig = this.player.rig;
    rig.u.uGlowCol.value.setRGB(0.25, 1.0, 0.45).lerp(_gold, k);
    for (const m of rig.meshes) {
      const mt = m.material;
      if (!mt.emissiveMap) continue;
      mt.userData.em0 ??= mt.emissive.clone();
      mt.emissive.copy(mt.userData.em0).lerp(_goldSeam, k);
    }
  },
};
