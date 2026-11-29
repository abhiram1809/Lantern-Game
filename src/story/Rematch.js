import * as THREE from 'three';
import { wait, waitFor, tween, ease, onFrame, clamp, damp } from '../engine/Time.js';
import { Sinestro } from '../enemies/Sinestro.js';
import { createRing, createSinestro, yellowLantern } from '../characters/Characters.js';
import { still, POSES } from '../characters/Poses.js';
import { fearRing } from './Exile.js';
import { constructMesh, fearLight, CONSTRUCTS } from '../powers/Constructs.js';
import { createShaft } from '../fx/GreenLight.js';
import { SkyWar } from '../fx/SkyWar.js';
import { loadProps } from '../props/Props.js';
import { FERRIS_PROPS, LOT, loadCity } from '../scenes/Ferris.js';
import { PARKS } from '../city/Layout.js';
import { Brawl } from './Brawl.js';
import { poolLight } from './Invasion.js';

// Part Eight, chapter nine: the rematch over Civic Plaza (`rematch`), mixed into the part's story (story/Fear.js).
// (The comics': Hal and Sinestro in Coast City at the war's end, the Guardians' first new law, that Lanterns may kill
// the Sinestro Corps, heard in the middle of it, and Hal arresting him anyway. Ours: the plaza and the towers round it
// as the arena, Sinestro's two new constructs (the vice, the rain), the beam lock that empties both rings, the fight
// in the street with their fists, Kilowog's "Finish it", Katma's "Korugar will want him".)
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const yawTo = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
// Civic Plaza (city/Layout.js PARKS, in the lot's frame): its middle; its obelisk (city/Parks.js: 22 m north of the
// middle, 24 m tall on its stepped base); the street down its west side (x -646 to -622), where they come down
const CIV = PARKS.find((p) => p.id === 'civic');
const PLAZA = V((CIV.x0 + CIV.x1) / 2, 0, LOT.z + (CIV.z0 + CIV.z1) / 2);
const OBELISK = PLAZA.clone().add(V(0, 0, 22));
const STREET = V(CIV.x0 - 12, 0, PLAZA.z - 4);
// where he waits: in the foot of his light (Invasion.js's pillar over the downtown core), and where Hal comes in from
const WAITS = V(-600, 36, LOT.z + 970);
const _a = V(0, 0, 0), _h = V(0, 0, 0), _c = V(0, 0, 0);

export const RematchChapter = {
  // ---- the set: the city as the invasion left it, Sinestro at the foot of his light, a dogfight over the plaza
  async buildRematch(stage) {
    stage('props', 0);
    await loadCity(FERRIS_PROPS, (k) => stage('props', k));
    stage('city', 0);
    if (!this.ferrisScene?.city) await this.setupFerrisAsync();
    stage('city', 0.8);
    this.invFor();
    this.rmFor();
    stage('city', 1);
    await this.warmUp(this.ferrisScene.scene, null, [this.ferrisScene.scene], (k) => stage('shaders', k), { near: PLAZA, radius: 350 });
  },

  rmFor() {
    if (this.rm) return this.rm;
    const inv = this.invFor(), f = inv.f, ch = this.assets.characters, { powers, player, audio, director } = this;
    // Sinestro as Part Six left him (the Weaponers' ring, his own light in fear's colour), with more of it: the vice
    // and the rain (enemies/Sinestro.js `extra`)
    const rig = createSinestro(ch.abin);
    yellowLantern(rig, 1);
    const ring = createRing();
    fearRing(ring);
    // (the downtown towers round the plaza, for his flight: what's solid on a 6 m grid at three heights)
    const blocks = [{ x: OBELISK.x, z: OBELISK.z, r: 4.5, h: 27 }];
    if (f.city) for (let x = PLAZA.x - 90; x <= PLAZA.x + 90; x += 6) for (let z = PLAZA.z - 110; z <= PLAZA.z + 110; z += 6) {
      let h = 0;
      for (const y of [8, 24, 48, 80]) if (f.city.solidAt(x, y, z)) h = y + 10;
      if (h) blocks.push({ x, z, r: 4.5, h });
    }
    const sin = new Sinestro({ scene: f.scene, physics: f.physics, powers, player, audio, director, mocap: this.mocap, abin: ch.abin, ring, attachRing: (r, rg) => this.attachRing(r, rg), arena: 46, blocks, health: 820, yieldAt: 0.3, centre: PLAZA, rig, extra: true });
    sin.turnYellow();
    sin.rig.su.uEyeGlow.value = 1.4;
    sin.rig.u.uGlow.value = 0.7;
    poolLight(f, sin.light);
    sin.place(V(0, -300, 0), 0);
    sin.object.visible = false;
    // (his own update stops while the bodies are driven in the street: story/Brawl.js)
    f.updaters.push((dt, t) => { if (!this.rm?.brawling) sin.update(dt, t); });
    // the dogfight right over the plaza: ours on theirs' tails, close enough to see who's who
    const fight = new SkyWar({ centre: PLAZA, spread: 260, n: 44, green: 0.45, floor: 95, ceiling: 230, seed: 31 });
    f.scene.add(fight.group);
    f.updaters.push((dt) => { if (this.invActive) fight.update(dt, this.engine.camera, this.engine.renderer); });
    this.rm = { f, inv, sin, fight };
    return this.rm;
  },

  // ---- the chapter
  async rematch() {
    const { ui } = this;
    this.takeControl();
    ui.objective(null);
    ui.clock(this.save.info('rematch').clock);
    if (!this.rm) {
      ui.loadStart('Part Eight · Civic Plaza', [['props', 'Loading Coast City', 3], ['city', 'Building the city', 4], ['shaders', 'Getting the light right', 3]]);
      await this.buildRematch((k, x) => ui.loadStage(k, x));
    }
    await this.rmArrive();
    await this.rmDuel();
    await this.rmClash();
    await this.rmBrawl();
    await this.rmArrest();
  },

  // in up the plaza at speed, and held before him in the foot of his light
  async rmArrive() {
    const { ui, director, audio, player } = this, rm = this.rmFor(), { f, inv, sin } = rm;
    this.rmHold?.stop();
    this.rmHold = null;
    // (from its own checkpoint: the city's night set as the invasion left it, Hal put into its world)
    if (!this.invActive) { this.invState(); player.spawn(f.physics, f.scene, V(WAITS.x, 62, WAITS.z - 380), 0); }
    else { this.show(f); this.engine.camera.far = f.scene.userData.far = 2400; this.engine.camera.updateProjectionMatrix(); }
    for (const r of inv.rifts) r.open = 1;
    inv.pillar.visible = true;
    inv.pillar.userData.uniforms.uOpacity.value = 0.9;
    rm.fight.on = 1;
    this.sin = sin;
    this.takeControl();
    f.focus(PLAZA);
    // him, waiting
    sin.object.visible = true;
    sin.place(WAITS, Math.PI);
    sin.anim.play(sin.flyGen, 0);
    sin.flyState.k = 0;
    sin.bl.lookHome = () => this.headOf(player.rig);
    // Hal up the plaza's length from the south, fast, slowing into a hover before him
    const from = V(WAITS.x, 62, WAITS.z - 380), to = V(WAITS.x, WAITS.y, WAITS.z - 17);
    const hold = (this.rmHold = this.sgHold(null, 0));
    void hold;
    player.object.position.copy(from);
    player.object.rotation.set(0, 0, 0);
    player.animator.play(still(POSES.flyFast, 0.3), 0);
    ui.loadEnd?.();
    director.cut(from.clone().add(V(9, 2, -10)), from.clone().add(V(0, 1, 30)), 52);
    await ui.fade(0, 0.8);
    audio.whoosh(2.4, 0.6);
    this.ringSay('ringRm1');
    await tween(3.4, (k) => {
      const e = 1 - (1 - k) * (1 - k);
      const p = player.object.position.lerpVectors(from, to, e);
      director.pos.lerp(_a.copy(p).add(V(7.5, 1.4, -8 + 4 * k)), 0.1);
      director.look.lerp(_c.copy(p).lerp(WAITS, 0.4 + 0.4 * k).add(V(0, 1, 0)), 0.1);
      if (k > 0.75) player.animator.play(still(POSES.hover, 0.6), 0.6);
    }, ease.linear);
    player.animator.play(still(POSES.hover, 0.6), 0.5);
    player.lookAt(() => sin.rig.bonePosition('head', _h), 0.6);
    this.sayAs(inv.kw.rig, 'kwRm1').catch(console.warn);
    await wait(0.4);
    director.cut(to.clone().add(V(2.2, 0.9, -3.2)), WAITS.clone().add(V(0, 1.4, 0)), 40);
    await wait(2.4);
    await this.sinClose(1.2, 1);
    await this.sinSay('sinRm1', [['Look', 'present']]);
    await this.sgClose(null, 1.0, 1);
    await this.say('halRm1');
    await this.sinClose(1.0, -1);
    await this.sinSay('sinRm2', [['orderly', () => sin.anim.gesture('chin', 1, 0.4)]]);
    await this.sgClose(null, 1.0, -1);
    await this.say('halRm2');
  },

  // the fight: his way, in the air over the plaza and between the towers; halfway, the Guardians' new law
  async rmDuel() {
    const { hud, powers, player } = this, { sin } = this.rm;
    player.lookAt(null);
    this.rmHold?.release(V(0, 0, 0));
    this.rmHold = null;
    powers.setCharge(100);
    powers.health = powers.maxHealth;
    Object.assign(powers, { healDelay: 6, healRate: 4 });
    powers.choose(CONSTRUCTS.findIndex((c) => c.id === 'fist'));
    const quip = { slam: 'sinRq1', parried: 'sinRq2', dodge: 'sinRq2', fear: 'sinRq3', vice: 'sinRq4', rain: 'sinRq5' };
    sin.onQuip = (kind) => { if (quip[kind]) this.sgLine(quip[kind], sin.rig); };
    sin.onHurtHal = () => (Math.random() < 0.3 ? this.sgLine('sinRq6', sin.rig) : null);
    sin.engage();
    this.giveControl('Stop Sinestro');
    hud.tutorial({ kicker: 'Civic Plaza', n: 1, of: 1, title: 'Sinestro', html: 'Block, then strike, as on Korugar. Two of his are new. <b>Walls</b> forming either side of you close on you: get out from between them, or raise the shield to one as they meet. <b>Blades</b> marked on the ground under you fall one after another where you were: keep moving.' });
    wait(12).then(() => hud.tutorial(null));
    hud.boss('Sinestro', 1, 0.3);
    const bar = onFrame(() => hud.boss('Sinestro', sin.health, 0.3));
    await waitFor(() => sin.health < 0.62 && !sin.committed());
    await this.rmLaw();
    sin.engage();
    this.giveControl('Stop Sinestro');
    await new Promise((resolve) => (sin.onYield = resolve));
    bar();
    hud.boss(null);
    Object.assign(powers, { healDelay: 4, healRate: 8 });
  },

  // (halfway) the ring's message from Oa, in the middle of it, and what he makes of it
  async rmLaw() {
    const { director, audio, player, powers } = this, { sin } = this.rm;
    this.takeControl();
    powers.holster();
    sin.disengage();
    sin.anim.play(sin.flyGen, 0.4);
    sin.flyState.k = 0;
    // (both where they are, in the air or not: he comes round in front of Hal at his height)
    const flying = player.flying, hp = player.position.clone();
    let hold = null;
    if (flying) hold = this.sgHold(POSES.hover, 0.5);
    else this.standDown();
    const fwd = V(Math.sin(player.yaw), 0, Math.cos(player.yaw)), at = hp.clone().addScaledVector(fwd, 7).setY(flying ? hp.y : Math.max(hp.y, 0.3) + 1.2);
    const s0 = sin.position.clone();
    await tween(0.8, (k) => sin.place(s0.clone().lerp(at, ease.inOut(k)), yawTo(sin.position, hp)), ease.linear);
    sin.place(at, yawTo(at, hp));
    player.lookAt(() => sin.rig.bonePosition('head', _h), 0.6);
    audio.ringBlip?.();
    director.cut(hp.clone().addScaledVector(fwd, -2.6).add(V(1.0, 2.0, 0)), at.clone().add(V(0, 1.2, 0)), 44);
    await this.say('ringRm2');
    await this.sinClose(1.1, 1);
    await this.sinSay('sinRm3', [['masters', () => sin.anim.gesture('chin', 1, 0.4)]]);
    await this.sgClose(null, 1.0, -1);
    await this.say('halRm3');
    await this.sinClose(0.9, -1);
    await this.sinSay('sinRm4');
    player.lookAt(null);
    if (hold) hold.release(V(0, 0, 0));
    this.rm.lawDone = true;
  },

  // The end of the light: everything each of them has, into the other, over the street; the rings empty; down.
  async rmClash() {
    const { ui, director, audio, player, powers, hud, engine } = this, rm = this.rm, { sin, f } = rm;
    this.takeControl();
    await this.touchDown?.();
    powers.holster();
    sin.disengage();
    await ui.fade(1, 0.4);
    // (over the street down the plaza's west side, 14 m up, facing along it)
    const hp = STREET.clone().add(V(0, 14, -8)), sp = STREET.clone().add(V(0, 14.4, 8));
    const hold = this.sgHold(POSES.ringForward, 0);
    player.object.position.copy(hp);
    player.object.rotation.set(0, 0, 0);
    sin.place(sp, Math.PI);
    sin.anim.play(sin.flyGen, 0);
    sin.flyState.k = 0;
    sin.pointAt(true);
    sin.anim.update(1 / 30);
    player.lookAt(() => sin.rig.bonePosition('head', _h), 0.6);
    f.focus(STREET);
    await wait(0.15);
    // (over Sinestro's shoulder at Hal, for his line)
    { const d = _a.subVectors(hp, sp).setY(0).normalize(), r = V(d.z, 0, -d.x); director.cut(sp.clone().addScaledVector(d, -2.4).addScaledVector(r, -1.0).add(V(0, 1.9, 0)), hp.clone().add(V(0, 1.2, 0)), 42); }
    await ui.fade(0, 0.4);
    await this.sinSay('sinRm5');
    // the two beams and where they meet (a shaft each, its far end at the meeting; a ball of both there)
    const beam = (color) => {
      const m = createShaft({ from: V(0, 0, 0), to: V(0, -1, 0), radiusFrom: 0.22, radiusTo: 0.38, color });
      m.userData.uniforms.uOpacity.value = 0;
      m.frustumCulled = false;
      f.scene.add(m);
      return { m, span: (a, b) => { const d = _a.subVectors(b, a), len = Math.max(0.01, d.length()); m.position.copy(a); m.quaternion.setFromUnitVectors(V(0, -1, 0), d.divideScalar(len)); m.scale.set(1, len, 1); } };
    };
    const G = beam(new THREE.Color(0.35, 1.6, 0.6)), Y = beam(new THREE.Color(1.9, 1.3, 0.22));
    // (the meeting: his light inside theirs, both at once)
    const ball = constructMesh(new THREE.SphereGeometry(1, 24, 16), { uPattern: 0, outline: 0.02 });
    ball.userData.set('uForm', 0);
    const core = fearLight(constructMesh(new THREE.SphereGeometry(0.62, 20, 14), { uPattern: 0, outline: 0.015 }));
    core.userData.set('uForm', 0);
    ball.add(core);
    f.scene.add(ball);
    const hh = () => player.rig.bonePosition('hand_R', V(0, 0, 0)), sh = () => sin.rig.bonePosition('hand_R', V(0, 0, 0));
    // ("hold click: everything you've got": the meeting pushed toward him while it's held, back toward Hal if not)
    let k = 0.5, push = 0, t = 0;
    hud.tutorial({ kicker: 'Civic Plaza', n: 1, of: 1, title: 'Everything', html: '<b>Hold the mouse button</b>: everything the ring has, into him.' });
    const hum = audio.tone?.({ type: 'sawtooth', freq: 70, to: 140, attack: 0.5, peak: 0.05, dur: 6, wet: 0.5 });
    void hum;
    rm.clashing = true;
    const run = onFrame((dt) => {
      t += dt;
      const held = this.input.down('Mouse0') || this.input.down('Space');
      push = damp(push, held ? 1 : 0, 4, dt);
      k = clamp(k + (push * 0.11 - (1 - push) * 0.07 + 0.02 * Math.sin(t * 7)) * dt, 0.3, 0.82);
      const a = hh(), b = sh(), M = a.clone().lerp(b, k);
      G.span(a, M); Y.span(b, M);
      const on = Math.min(1, t * 2);
      G.m.userData.uniforms.uOpacity.value = Y.m.userData.uniforms.uOpacity.value = 0.9 * on;
      G.m.userData.uniforms.uTime.value = Y.m.userData.uniforms.uTime.value = t;
      ball.position.copy(M);
      ball.scale.setScalar(0.5 + 0.7 * Math.min(1, t / 5) + 0.08 * Math.sin(t * 23));
      ball.userData.set('uForm', on);
      ball.userData.set('uTime', t);
      core.userData.set('uForm', on);
      core.userData.set('uTime', t);
      core.scale.setScalar(0.85 + 0.25 * Math.sin(t * 9));
      powers.setCharge(Math.max(0, 100 - t * 14));
      director.shake?.(0.05 + 0.1 * Math.min(1, t / 5), 0.1);
    });
    // (over his shoulder at Sinestro, the beam going away from him; then over Sinestro's at him; then from the side as the
    // ball between them grows, and over his shoulder again for the last of it)
    const over = (a, b, side) => { const d = _a.subVectors(b, a).setY(0).normalize(), r = V(d.z, 0, -d.x).multiplyScalar(side); return [a.clone().addScaledVector(d, -2.6).addScaledVector(r, 1.1).add(V(0, 1.8, 0)), b.clone().add(V(0, 1.2, 0))]; };
    director.cut(...over(hp, sp, 1), 42);
    this.say('halRm4').catch(console.warn);
    await waitFor(() => t > 2.2);
    director.cut(...over(sp, hp, -1), 42);
    await waitFor(() => t > 4.2);
    director.cut(hp.clone().lerp(sp, 0.5).add(V(8.5, 1.6, -2)), hp.clone().lerp(sp, 0.5).add(V(0, 1.1, 0)), 56);
    director.move(hp.clone().lerp(sp, 0.5).add(V(7, 1.3, 0)), hp.clone().lerp(sp, 0.5).add(V(0, 1.1, 0)), 3, ease.inOut, 52);
    await waitFor(() => t > 7.5 || (t > 5.5 && k > 0.7));
    hud.tutorial(null);
    director.cut(...over(hp, sp, 1), 40);
    await wait(0.8);
    // the burst: both thrown, both rings dark
    run();
    rm.clashing = false;
    for (const b of [G, Y]) b.m.removeFromParent();
    const at = ball.position.clone();
    ball.removeFromParent();
    audio.explosion(1.1);
    audio.sonicBoom?.();
    engine.gradeUniforms.uFlash.value = 0.9;
    tween(1.2, (q) => (engine.gradeUniforms.uFlash.value = 0.9 * (1 - q)));
    director.shake?.(1.2, 0.8);
    powers.dustFx?.(at, 60, 7);
    powers.setCharge(0);
    this.rmDim(player.rig, 0);
    this.rmDim(sin.rig, 0);
    sin.anim.reach('R', null, { rate: 8 });
    // down onto the street, apart along it
    const hl = STREET.clone().add(V(0.6, 0, -6.5)), sl = STREET.clone().add(V(-0.8, 0, 7.5));
    player.animator.play(still(POSES.flail, 0.4), 0.15);
    sin.anim.play(still(POSES.flail, 0.4), 0.15);
    director.cut(STREET.clone().add(V(-9.5, 1.6, 0)), STREET.clone().add(V(0, 3, 0)), 50);
    const h0 = player.object.position.clone(), s0 = sin.position.clone();
    await tween(1.05, (q) => {
      const e = q * q;
      player.object.position.lerpVectors(h0, hl, q).setY(h0.y + (hl.y - h0.y) * e + 1.2 * Math.sin(Math.PI * q) * (1 - q));
      sin.place(_a.lerpVectors(s0, sl, q).setY(s0.y + (sl.y - s0.y) * e), sin.yaw);
    }, ease.linear);
    audio.land?.(1);
    audio.impact?.(1);
    director.shake?.(0.7, 0.5);
    powers.dustFx?.(hl.clone(), 40, 4);
    powers.dustFx?.(sl.clone(), 40, 4);
    hold.stop();
    // (a lamp's light on them: the street's own are 30 m apart, and their faces were black between them)
    if (!rm.lamp) { const mk = new THREE.Object3D(); mk.position.copy(STREET).add(V(-3.5, 5.5, -1.5)); f.scene.add(mk); rm.lamp = f.lamps.add(mk, { color: 0xffc89a, power: 0, reach: 16 }); }
    rm.lamp.power = 16;
    player.place(hl, 0);
    this.playerActive = true;
    player.animator.play(still(POSES.land, 0.6), 0.1);
    sin.place(sl, Math.PI);
    sin.anim.play(still(POSES.kneel, 0.8), 0.12);
    this.ringSay('ringRm3');
    await wait(1.4);
    // up, the both of them, in the street
    player.animator.play(still(POSES.stand, 0.6), 0.8);
    player.lookAt(() => sin.rig.bonePosition('head', _h), 0.6);
    sin.anim.play(sin.standGen, 0.9);
    sin.bl.stance(null);
    await wait(0.9);
    director.cut(sl.clone().add(V(-1.6, 1.7, -2.4)), sl.clone().add(V(0, 1.65, 0)), 36);
    await this.sinSay('sinRm6');
    director.cut(hl.clone().add(V(-1.5, 1.65, 2.3)), hl.clone().add(V(0, 1.6, 0)), 36);
    await this.say('halRm5');
  },

  // the suit's light down to `k` of what it was (the ring dry): its glowing lines and seams
  rmDim(rig, k) {
    const u = rig.u;
    if (u?.uGlow) { u.uGlow.userData ??= { base: u.uGlow.value }; u.uGlow.value = u.uGlow.userData.base * k; }
    if (rig.su?.uEyeGlow) { rig.su.uEyeGlow.userData ??= { base: rig.su.uEyeGlow.value }; rig.su.uEyeGlow.value = rig.su.uEyeGlow.userData.base * (0.25 + 0.75 * k); }
    for (const m of rig.meshes) {
      const mt = m.material;
      if (!mt?.emissive) continue;
      mt.userData.dim0 ??= mt.emissiveIntensity;
      mt.emissiveIntensity = mt.userData.dim0 * k;
    }
  },

  // Their fists, in the street (story/Brawl.js)
  async rmBrawl() {
    const { player, hud, powers, ui } = this, rm = this.rm, { sin, f } = rm;
    this.takeControl();
    // (his own skin's weights for his fingers: the scan's are every Abin Sur figure's, Amon's among them)
    ownSkin(sin.rig);
    ownSkin(player.rig);
    rm.brawling = true;
    sin.disengage();
    sin.endAction();
    sin.pivot.quaternion.identity();
    sin.anim.reach('L', null);
    sin.anim.reach('R', null);
    sin.bl.stance(null);
    sin.anim.lookAt(() => player.rig.bonePosition('head', _c), 0.7);
    // Hal out of the player's update, his body driven (as the gym drives it)
    this.playerActive = false;
    player.autoAnim = false;
    player.speed = 0;
    player.animator.feet.ground = null;
    player.animator.lean.pitch = player.animator.lean.roll = 0;
    player.animator.twist = 0;
    player.animator.reach('L', null);
    player.animator.reach('R', null);
    player.lookAt(() => sin.rig.bonePosition('head', _h), 0.7);
    this.ring.visible = true;
    powers.health = Math.max(powers.health, powers.maxHealth * 0.8);
    Object.assign(powers, { healDelay: 99, healRate: 0, regen: 0 });
    // squared up on the street's middle line, along it (the camera on Hal's right: the plaza's palms behind them)
    const brawl = (rm.brawl = new Brawl(this, {
      hal: { rig: player.rig, anim: player.animator, root: player.object },
      foe: { rig: sin.rig, anim: sin.anim, root: sin.object },
      at: STREET.clone().setY(0), facing: V(0, 0, 1), floor: f.groundAt?.(STREET.x, STREET.z) ?? 0, updaters: f.updaters, side: 1, foeGuard: [0.08, 0.06],
      onBark: (kind) => {
        if (kind === 'answer' && this.engine.time - (rm.lastAnswer ?? -99) > 8) { rm.lastAnswer = this.engine.time; this.sgLine(['sinRb1', 'sinRq6', 'sinRq2'][(rm.answers = (rm.answers ?? -1) + 1) % 3], sin.rig); }
        else if (kind === 'down') { this.sgLast = -99; this.sgLine('sinRb2', sin.rig); }
        else if (kind === 'parried' && Math.random() < 0.3) this.sgLine('halRb1');
      },
    }));
    this.director.cut(STREET.clone().add(V(-3.1, 1.6, -1.0)), STREET.clone().add(V(0, 1.5, 0)), 40);
    const done = brawl.start();
    ui.controls?.(false);
    hud.show?.(true);
    hud.tutorial({ kicker: 'Civic Plaza', n: 1, of: 1, title: 'No rings', html: 'Only your fists now, and his. <b>F</b> (or the right button) covers up. Watch his hand go back: cover <b>as it comes</b> and it’s knocked aside, and he’s open. <b>Click</b> to punch, two or three together. Punch into his guard and he’ll make you pay.' });
    wait(14).then(() => hud.tutorial(null));
    hud.boss('Sinestro', 1, 0);
    const bar = onFrame(() => hud.boss('Sinestro', brawl.health, 0));
    rm.brawlStats = await done;
    bar();
    hud.boss(null);
    hud.tutorial(null);
    // down: the last one put him on his knees
    brawl.stop();
    rm.brawling = false;
    sin.anim.play(still(POSES.kneel, 0.8), 0.3);
    sin.bl.lookHome = () => this.headOf(player.rig);
    this.audio.impact?.(0.6);
    this.playerActive = true;
    player.autoAnim = true;
    player.animator.feet.ground = player.ground;
    player.animator.play(player.loco, 0.5);
    player.place(player.object.position.clone(), player.object.rotation.y);
    // (stood back from him down on his knees, for the next shot: it cuts)
    rm.stepBack = player.object.position.clone().addScaledVector(V(0, 0, 1), -1.3);
  },

  // Sinestro on his knees, from low at his side (his own close shot would stand behind Hal)
  rmSinShot(duration = 1.1, side = 1) {
    const sin = this.rm.sin, h = sin.rig.bonePosition('head', V(0, 0, 0)), f = V(Math.sin(sin.yaw), 0, Math.cos(sin.yaw)), r = V(f.z, 0, -f.x);
    return this.director.move(h.clone().addScaledVector(r, 1.5 * side).addScaledVector(f, 0.9).add(V(0, -0.05, 0)), h.clone().add(V(0, -0.05, 0)), duration, ease.inOut, 36);
  },

  // Kilowog and Katma down out of the sky; "Finish it"; the arrest; what he says he's won
  async rmArrest() {
    const { director, audio, player, ui } = this, rm = this.rm, { sin, inv, f } = rm, kw = inv.kw, kt = inv.kt;
    this.takeControl();
    if (rm.stepBack) player.place(rm.stepBack, yawTo(rm.stepBack, sin.position));
    const sp = sin.position.clone(), hp = player.position.clone();
    player.turnTo(yawTo(hp, sp));
    player.lookAt(() => sin.rig.bonePosition('head', _h), 0.6);
    // the two of them come down beside him (out of the dogfight overhead)
    const kwAt = hp.clone().add(V(-2.6, 0, -1.4)), ktAt = hp.clone().add(V(2.4, 0, -1.0));
    for (const [m, at] of [[kw, kwAt], [kt, ktAt]]) {
      m.holder.visible = true;
      m.mode = 'hold';
      m.anim.play(m.flyGen(m.flyState), 0.2);
      m.flyState.k = 0.4;
      m.place(at.clone().add(V(0, 30, -8)), yawTo(at, sp));
    }
    audio.whoosh(1.6, 0.4);
    director.cut(hp.clone().add(V(-5.5, 1.4, -4.5)), hp.clone().lerp(sp, 0.4).add(V(0, 2.5, 0)), 46);
    await tween(1.6, (k) => {
      const e = ease.out(k);
      kw.place(kwAt.clone().add(V(0, 30 * (1 - e), -8 * (1 - e))), yawTo(kwAt, sp));
      kt.place(ktAt.clone().add(V(0, 30 * (1 - e), -8 * (1 - e))), yawTo(ktAt, sp));
    }, ease.linear);
    for (const m of [kw, kt]) { m.anim.play(still(POSES.stand, 0.6), 0.5); m.flyState.k = 0; }
    // (held there, on their feet, while the battle's own update would fly them)
    const stand = onFrame(() => { kw.place(kwAt, yawTo(kwAt, sp)); kt.place(ktAt, yawTo(ktAt, sp)); });
    void stand;
    audio.land?.(0.6);
    kw.anim.lookAt(() => sin.rig.bonePosition('head', _c), 0.5);
    kt.anim.lookAt(() => sin.rig.bonePosition('head', _c), 0.5);
    await wait(0.4);
    await this.sgClose(kw, 1.0, 1);
    await this.sayAs(kw.rig, 'kwRm2');
    director.cut(hp.clone().add(V(-1.4, 1.65, 2.2)).addScaledVector(V(Math.sin(player.yaw), 0, Math.cos(player.yaw)), 0), hp.clone().add(V(0, 1.6, 0)), 34);
    await this.say('halRm6');
    // what's left in his ring: enough for this
    this.rmDim(player.rig, 0.35);
    const bands = this.rmBands(sin, f);
    audio.constructForm?.(0.6);
    await this.rmSinShot(1.2, 1);
    await this.say('halRm7');
    await this.sgClose(kt, 1.0, -1);
    await this.sayAs(kt.rig, 'katmaRm1');
    await this.rmSinShot(1.0, -1);
    await this.sinSay('sinRm7');
    await this.sgClose(null, 1.0, 1);
    await this.say('halRm8');
    // the Corps going: their light up out of the city, the rifts closing behind them, his pillar out
    audio.riser?.(3, 0.3);
    this.ringSay('ringRm4');
    director.cut(STREET.clone().add(V(-6, 1.4, -14)), STREET.clone().add(V(0, 60, 40)), 52);
    director.move(STREET.clone().add(V(-6, 1.2, -16)), STREET.clone().add(V(0, 90, 60)), 6, ease.inOut, 50);
    inv.war.on = 0;
    rm.fight.on = 0;
    tween(3, (k) => (inv.pillar.userData.uniforms.uOpacity.value = 0.9 * (1 - k))).then(() => (inv.pillar.visible = false));
    for (const r of inv.rifts) tween(3, (k) => (r.open = 1 - k));
    await wait(4);
    for (const r of inv.rifts) r.close?.();
    inv.rifts = [];
    void bands;
    // (on to Oa with him: story/Laws.js)
    await ui.fade(1, 1.6);
    stand();
    for (const m of [kw, kt]) m.holder.visible = false;
    bands.remove();
    sin.object.visible = false;
    this.invActive = false;
  },

  // green bands round his chest and arms, kneeling (Prisoner.bindings, at his height)
  rmBands(sin, f) {
    const g = new THREE.Group(), bands = [];
    for (const [dy, r] of [[0.18, 0.46], [-0.05, 0.5], [-0.28, 0.44]]) {
      const m = constructMesh(new THREE.TorusGeometry(r, 0.04, 8, 40).rotateX(Math.PI / 2), { uPattern: 0, outline: 0.012 });
      m.position.y = dy;
      m.userData.set('uForm', 0);
      g.add(m);
      bands.push(m);
    }
    f.scene.add(g);
    const stop = onFrame((dt) => {
      sin.rig.bonePosition('chest', g.position);
      g.rotation.y = sin.yaw;
      for (const b of bands) { b.userData.set('uTime', this.engine.time); b.userData.set('uForm', Math.min(1, (b.userData.u.uForm.value ?? 0) + dt * 1.5)); }
    });
    return { group: g, remove: () => { stop(); g.removeFromParent(); } };
  },
};

// A rig's own copy of its skin's weights (a scan's geometry is shared by every figure made from it: the finger bones
// written into one rewrote them all), the rest of the geometry still shared; its detail levels made again from it
function ownSkin(rig) {
  if (rig._ownSkin) return;
  rig._ownSkin = true;
  for (const m of rig.meshes) {
    const base = m.userData.lod?.levels?.[0] ?? m.geometry, g = new THREE.BufferGeometry();
    for (const [k, a] of Object.entries(base.attributes)) {
      if (k !== 'skinIndex' && k !== 'skinWeight') { g.setAttribute(k, a); continue; }
      const n = a.count, size = a.itemSize, arr = new a.array.constructor(n * size);
      for (let i = 0; i < n; i++) for (let j = 0; j < size; j++) arr[i * size + j] = a.getComponent(i, j);
      g.setAttribute(k, new THREE.BufferAttribute(arr, size, a.normalized));
    }
    g.setIndex(base.index);
    for (const gr of base.groups) g.addGroup(gr.start, gr.count, gr.materialIndex);
    g.boundingBox = base.boundingBox?.clone() ?? null;
    g.boundingSphere = base.boundingSphere?.clone() ?? null;
    m.geometry = g;
    if (m.userData.lod) m.userData.lod.levels = null;
  }
}
