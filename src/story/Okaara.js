import * as THREE from 'three';
import { wait, waitFor, tween, ease, onFrame } from '../engine/Time.js';
import { createKilowog, createKatma, createCorpsman, createLightFigure, createCharacter, createRing, JAW } from '../characters/Characters.js';
import { Animator } from '../characters/Rig.js';
import { still, POSES, flight } from '../characters/Poses.js';
import { loadParallax, Parallax, hasParallax } from '../characters/Parallax.js';
import { constructInfo, constructMesh } from '../powers/Constructs.js';
import { createShaft } from '../fx/GreenLight.js';
import { Particles } from '../fx/Particles.js';
import { loadProps, prop, hasProp } from '../props/Props.js';
import { FearCorps } from '../enemies/FearCorps.js';
import { Okaara, OKAARA_PROPS, GREAT, CAVE, DOOR, MOUTH, DAIS, ARRIVE, HEAPS } from '../scenes/Okaara.js';
import { HOPE } from './Orange.js';
import RAPIER from '@dimforge/rapier3d-compat';

// Part Nine's Okaara (`okaara`, mixed into story/Rage.js): Agent Orange's assault (GL vol. 4 #40-41). The comics': the
// Corps let into Vega attack Okaara and Larfleeze's Orange Lanterns meet them, the orange light eating their green;
// Gretti, the Lantern of Sector 2828, killed by Larfleeze and taken into his light; Hal, apart from the others, quiets
// Larfleeze with the blue ring (near a Blue Lantern the orange light's hunger goes); and the origin he tells: a slave who
// heard things begging to be owned, a guild of thieves, the box from Maltus, the Manhunters, Krona's map to the battery
// here, the Guardians' bargain (the light for the box, left alone while it stayed in Vega, and only one thief to keep
// it), the box's Parallax, and Turpa, killed. Ours: the hoard as Okaara's ground, the squad as Vega left it (Gretti one
// of its two), the great heap's mouth caving in behind Hal, the encounter as played (his lunges guarded or parried, the
// blue lit while he's near), the origin acted in his light over the palace's floor, and the battery's voice at the end.
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const yawTo = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const _a = V(0, 0, 0), _b = V(0, 0, 0), _h = V(0, 0, 0);
// the squad's places round Hal as they fly (right, up, back, in his frame): Kilowog, Katma, Gretti, the fourth
const FORM = [[-6.5, 0.8, 1.5], [6.5, 0.4, 1.0], [-11, 2.2, -2.5], [11, 1.6, -3]];
const SHAPES = ['abin', 'korCrowd', 'faceless', 'abin', 'korCrowd', 'faceless', 'abin', 'larfleeze'];
const ORANGE = [[3.6, 1.6, 0.3, 1], [1.2, 0.35, 0.02, 0]];
// the palace: where Hal stands to hear him, where his light acts it out
const HAL_IN = V(GREAT.x + 6, 0, GREAT.z + 17);
const HAL_GR = V(5, 24, MOUTH.z + 58); // (where Hal is held to see Gretti taken)
const STAGE = V(GREAT.x - 1, 0.4, GREAT.z + 9);
// Larfleeze's encounter: how far he keeps, his tell and lunge, what he drinks
const LARF = { stun: 2.4, keep: 15, tell: 0.85, speed: 24, reach: 2.4, feed: 1.6, drain: 8, dps: 9, reel: 1.9, cool: [2.2, 3.4], dodgeAt: 13, dodge: 26, dodgeCool: 0.9 };

export const OkaaraChapter = {
  // ---- the set: Okaara, the squad, Larfleeze and his battery, the Orange Lanterns' pool, the origin's figures
  async buildOkaara(stage) {
    stage('props', 0);
    await Promise.all([loadProps([...OKAARA_PROPS(), 'stel'], (k) => stage('props', k * 0.8)).catch(console.warn), loadParallax()]);
    stage('okaara', 0);
    this.okFor();
    stage('okaara', 1);
    await this.warmUp(this.ok.set.scene, null, [this.ok.set.scene], (k) => stage('shaders', k));
  },

  okFor() {
    if (this.ok) return this.ok;
    const ch = this.assets.characters, { engine, powers, player, audio, director } = this;
    const ok = (this.ok = {});
    const set = (ok.set = new Okaara({ engine }).build());
    const fc = (ok.fc = new FearCorps({ scene: set.scene, physics: set.physics, powers, player, audio, director, engine, centre: V(0, 40, 0), radius: 760, floor: 3, away: V(0, 300, -1800) }));
    // the squad as Vega left it: Kilowog, Katma, Gretti, one more
    const sq = [];
    sq.push(this.companion(set, createKilowog(ch.kilowog), { spread: 0.17, look: 0.6, active: () => this.okActive }));
    const kt = this.companion(set, createKatma(ch.katma, { uniform: true }), { adduct: 0.1, look: 0.8, active: () => this.okActive });
    this.attachRing(createRing(), kt.rig);
    sq.push(kt);
    for (const seed of [51, 57]) { const r = createCorpsman(ch.abin, { seed }); this.attachRing(createRing(), r); sq.push(this.companion(set, r, { spread: 0.1, look: 0.7, active: () => this.okActive })); }
    for (const c of sq) { c.mode = 'script'; c.holder.visible = false; }
    [ok.kw, ok.kt, ok.gretti] = sq;
    ok.squad = sq;
    // (what fires their bolts: FearCorps' ours, light enough to be one)
    ok.shooters = sq.map((c) => ({ c, bolt: 'will', damage: 4, pos: c.holder.position, alive: true, cool: 1 + Math.random() * 2, ringAt: (out) => c.rig.bonePosition('hand_R', out) }));
    // Larfleeze, his own figure, and his battery in his arms when he has it
    if (ch.larfleeze) {
      const lr = createCharacter(ch.larfleeze, { glow: 0, roughMin: 0.4, jaw: JAW.larfleeze });
      const lf = this.companion(set, lr, { spread: 0.12, adduct: 0.06, look: 0.8, active: () => this.okActive });
      lf.mode = 'script';
      lf.holder.visible = false;
      ok.larf = lf;
    }
    ok.battery = set.battery;
    // the Orange Lanterns, made now and kept out of sight; Gretti's copy among them when he's taken
    ok.pool = SHAPES.map((k) => (ch[k] ? createLightFigure(ch[k], { light: 'orange' }) : null)).filter(Boolean);
    for (const r of ok.pool) { r.root.visible = false; r.root.position.set(0, -500, 0); set.scene.add(r.root); }
    ok.copyRig = createLightFigure(ch.abin, { light: 'orange' });
    ok.copyRig.root.visible = false;
    set.scene.add(ok.copyRig.root);
    fc.onGone = (m) => {
      if (!m.enemy) return;
      const u = m.rig.u;
      u.uDissolveOn.value = 0; u.uDissolve.value = 0;
      m.rig.root.visible = false;
      m.rig.root.position.set(0, -500, 0);
      set.scene.add(m.rig.root);
      if (m.rig !== ok.copyRig) ok.pool.push(m.rig);
    };
    // the claws of his light (two shafts from his hands), its sparks
    ok.claws = [0, 1].map(() => { const s = createShaft({ from: V(0, 0, 0), to: V(0, -1, 0), radiusFrom: 0.08, radiusTo: 0.3, color: new THREE.Color(1.8, 0.7, 0.1) }); s.frustumCulled = false; s.visible = false; set.scene.add(s); return s; });
    ok.sparks = new Particles(900, { additive: true, drag: 0.8, turbulence: 0.6 });
    set.scene.add(ok.sparks.points);
    ok.tab = this.okTableau(set, ch);
    set.updaters.push((dt, t) => {
      if (!this.okActive) return;
      fc.update(dt, t);
      this.okFormation(dt);
      this.okSquadFire(dt);
      this.okLarfUpdate(dt);
      ok.sparks.update(dt, t, engine.camera, engine.renderer);
      for (const s of ok.claws) s.userData.uniforms.uTime.value = engine.time;
      if (this.okFloor) powers.health = Math.max(powers.health, this.okFloor);
      this.okHoldBattery();
      ok.tab.update(dt, t);
    });
    return ok;
  },

  okSay(c, key, extra) { return this.perform(c.body, key, [], extra); },
  // a camera kept out of the hoard: pulled in toward what it looks at until nothing fixed is between them
  okSafe(pos, look) {
    const w = this.ok.set.physics.world, d = _a.subVectors(pos, look), len = d.length();
    if (len < 0.01) return pos;
    d.divideScalar(len);
    // (from a little way out of what it looks at: a ray starting inside a box stops at once)
    const from = look.clone().addScaledVector(d, Math.min(0.8, len * 0.5));
    const hit = w.castRay(new RAPIER.Ray(from, d), len, true, undefined, undefined, undefined, undefined, (c) => c.parent()?.isFixed?.());
    // (a hit right by what it looks at is what that stands on or in: not what's in the camera's way)
    if (!hit || hit.timeOfImpact < 1.5) return pos;
    return from.addScaledVector(d, Math.max(0.5, hit.timeOfImpact - 0.7));
  },
  okCut(pos, look, fov) { this.director.cut(this.okSafe(pos, look), look, fov); },
  okMove(pos, look, dur, fov) { return this.director.move(this.okSafe(pos, look), look, dur, ease.inOut, fov); },
  // (one of them close, from in front and a little to the side: `side` 1 their right)
  okFace(c, dist = 2.4, side = 1, fov = 36) {
    const h = c.rig.bonePosition('head', V(0, 0, 0)), f = V(Math.sin(c.yaw), 0, Math.cos(c.yaw)), r = V(-f.z, 0, f.x);
    this.okCut(h.clone().addScaledVector(f, dist).addScaledVector(r, 0.7 * side).add(V(0, -0.1, 0)), h.clone().add(V(0, -0.05, 0)), fov);
  },

  // the squad round Hal as they fly, each eased to its place in his frame (`snap`: put there, still); in a fight their
  // places turn slowly round him, wider
  okFormation(dt, snap = false) {
    const ok = this.ok;
    if (!ok.form) return;
    const P = this.player, f = _a.set(Math.sin(P.yaw), 0, Math.cos(P.yaw)), r = _b.set(-f.z, 0, f.x);
    const fight = ok.fighting, turn = (ok.turn = (ok.turn ?? 0) + dt * 0.25);
    ok.squad.forEach((c, i) => {
      if (c.mode !== 'script' || !c.holder.visible || c.gone) return;
      let [x, y, z] = FORM[i];
      if (fight) { const a = turn + i * 1.57, d = 13 + 3 * (i % 2); x = Math.sin(a) * d; z = Math.cos(a) * d; y = 2 + i; }
      const want = _h.copy(P.position).addScaledVector(r, x).addScaledVector(f, z).add(V(0, c.hips + y, 0));
      want.y = Math.max(want.y, this.ok.set.floorAt(want.x, want.z) + c.hips + 2);
      if (snap) { c.holder.position.copy(want); c.vel.set(0, 0, 0); c.yaw = P.yaw; c.holder.rotation.set(0, c.yaw, 0, 'YXZ'); c.flying = true; c.anim.play(still(POSES.hover, 0.6), 0.3); return; }
      c.vel.addScaledVector(want.sub(c.holder.position), dt * 2.6).multiplyScalar(Math.max(0, 1 - dt * 2.2));
      c.holder.position.addScaledVector(c.vel, dt);
      const sp = Math.hypot(c.vel.x, c.vel.z);
      c.fly(true);
      // (fighting, each faces what it fires at)
      const face = fight && c.target?.alive ? Math.atan2(c.target.pos.x - c.holder.position.x, c.target.pos.z - c.holder.position.z) : sp > 1 ? Math.atan2(c.vel.x, c.vel.z) : P.yaw;
      c.yaw = wrap(c.yaw + clamp(wrap(face - c.yaw), -3 * dt, 3 * dt));
      c.holder.rotation.set(fight ? 0.15 : Math.min(1.1, sp / 16), c.yaw, 0, 'YXZ');
    });
  },

  // the squad's bolts at the Orange Lanterns in a fight (eaten, unless the blue has them: FearCorps allyHit)
  okSquadFire(dt) {
    const ok = this.ok;
    if (!ok.fighting) return;
    const foes = ok.fc.members.filter((m) => m.enemy && m.alive);
    for (const s of ok.shooters) {
      const c = s.c;
      if (c.gone || !c.holder.visible) continue;
      s.cool -= dt;
      if (!c.target?.alive) c.target = foes.sort((a, b) => a.pos.distanceTo(c.holder.position) - b.pos.distanceTo(c.holder.position))[0] ?? null;
      const tg = c.target;
      if (!tg) { if (c.aiming) { c.anim.reach('R', null, { rate: 6 }); c.aiming = false; } continue; }
      if (!c.aiming) {
        c.aiming = true;
        const sh = V(0, 0, 0), out = V(0, 0, 0);
        c.anim.reach('R', () => { c.rig.bonePosition('upperArm_R', sh); return out.copy(c.target?.pos ?? sh).add(_h.set(0, c.target?.hips ?? 0, 0)).sub(sh).normalize().multiplyScalar(0.62).add(sh); }, { pole: V(-0.6, -0.7, -0.3), rate: 8 });
      }
      if (s.cool <= 0 && tg.pos.distanceTo(c.holder.position) < 60) { s.cool = 1.4 + Math.random() * 1.2; ok.fc.allyBolt(s, tg); }
    }
  },

  // his battery in his arms while he holds it: before his chest, his hands round it
  okHoldBattery() {
    const ok = this.ok, lf = ok.larf;
    if (!ok.held || !lf) return;
    const c = lf.rig.bonePosition('chest', _a), f = _b.set(Math.sin(lf.yaw), 0, Math.cos(lf.yaw)), k = lf.holder.scale.x;
    // (Agent Orange: him a third bigger armed with it; it held lower, at his belly, so it doesn't hide him)
    ok.battery.position.copy(c).addScaledVector(f, 0.4 * k).add(_h.set(0, -0.78 * k - (k - 1) * 0.6, 0));
    ok.battery.rotation.set(0, lf.yaw, 0);
  },
  okHug(on) {
    const ok = this.ok, lf = ok.larf, b = ok.battery;
    ok.held = on;
    if (!lf) return;
    const at = (s) => () => { const p = b.position.clone().add(V(0, 0.45, 0)), f = V(Math.sin(lf.yaw), 0, Math.cos(lf.yaw)), r = V(-f.z, 0, f.x); return p.addScaledVector(r, s === 'L' ? 0.21 : -0.21); };
    for (const s of ['L', 'R']) lf.anim.reach(s, on ? at(s) : null, { rate: 6 });
    lf.body.hold?.('L', on);
    lf.body.hold?.('R', on);
  },

  // one of the Orange Lanterns into the fight at a point, its light coming up out of the hoard
  okSpawn(at, rig = null) {
    const ok = this.ok;
    rig ??= ok.pool.pop() ?? createLightFigure(this.assets.characters.abin, { light: 'orange' });
    rig.root.visible = true;
    const u = rig.u;
    u.uDissolveOn.value = 1; u.uDissolveSign.value = -1; u.uEdgeColor.value.setRGB(4.5, 2.0, 0.3);
    tween(1.1, (k) => (u.uDissolve.value = -0.1 + 1.25 * k), ease.out).then(() => (u.uDissolveOn.value = 0));
    const m = ok.fc.add({ rig, side: 'avarice', kind: 'orange', at: at.clone(), fly: flight });
    m.state = 'fight';
    return m;
  },

  // ---- the chapter
  async okaara() {
    const { ui } = this;
    this.takeControl();
    ui.objective(null);
    ui.clock(this.save.info('okaara').clock);
    if (!this.ok) {
      ui.loadStart('Part Nine · Okaara', [['props', 'Loading', 1], ['okaara', 'Building Okaara', 2], ['shaders', 'Getting the light right', 3]]);
      await this.buildOkaara((k, x) => ui.loadStage(k, x));
    }
    const ok = this.ok;
    for (const side of ['L', 'R']) this.player.animator.reach(side, null, { rate: 30 });
    await this.okDescent(ok);
    await this.okAssault(ok);
    await this.okGretti(ok);
    await this.okChase(ok);
    await this.okPalace(ok);
    await this.okOrigin(ok);
    await this.okEnd(ok);
  },

  // ---- 1. Down out of Okaara's sky with the squad, over the hoard
  async okDescent(ok) {
    const { ui, director, player, powers, audio, engine } = this, set = ok.set, g = engine.gradeUniforms;
    this.show(set);
    this.world = 'okaara';
    this.okActive = true;
    this.playerActive = true;
    ui.clock('OKAARA · THE VEGA SYSTEM');
    if (player.rig !== this.suit) this.putOnSuit();
    this.hpBlue(this.suit);
    player.spawn(set.physics, set.scene, ARRIVE.clone(), Math.PI);
    powers.attach({ scene: set.scene, physics: set.physics, ...set.airBounds() });
    Object.assign(powers.enabled, { hud: false, constructs: true, flight: true });
    this.hud.show(false);
    powers.setCharge(100);
    powers.health = powers.maxHealth ?? 100;
    this.ambience(audio.wind(0.06), audio.pad([55, 82.4, 110], 0.018, { cutoff: 420 }));
    // held in his flight down the sky, the squad round him (put in their places on the cut)
    const hold = this.sgHold(POSES.flyFast, 0.01);
    const o = player.object, from = ARRIVE.clone(), to = V(-6, 52, 300);
    o.position.copy(from);
    // (pitched into the flight about his centre, as the flight itself does it: the pivot)
    o.rotation.set(0, Math.PI, 0);
    player.pivot.quaternion.setFromAxisAngle(V(1, 0, 0), 1.15);
    ok.squad.forEach((c) => { c.holder.visible = true; c.mode = 'script'; c.gone = false; });
    ok.form = true;
    ok.fighting = false;
    this.okFormation(0, true);
    const v0 = to.clone().sub(from).divideScalar(9);
    ok.squad.forEach((c) => { c.anim.play(still(POSES.flyFast, 0.3), 0.01); c.flying = true; c.vel.copy(v0); c.holder.rotation.x = 1.1; });
    // from low over the hoard, them coming down out of the dust toward the great heap
    // (alongside them on the west, a little behind and above, the sun behind the camera: the hoard below, the great heap
    // ahead past them)
    director.cut(from.clone().add(V(-11, 3.5, 9)), from.clone().add(V(0, -1.5, -7)), 44);
    const flight = tween(9, (k) => {
      o.position.lerpVectors(from, to, ease.inOut(k));
      const e = ease.inOut(k);
      director.pos.copy(o.position).add(_a.set(-11 + 3 * e, 3.5, 9 - 2 * e));
      director.look.copy(o.position).add(_a.set(0, -1.5, -7 - 6 * e));
    }, ease.linear);
    g.uFlash.value = 0;
    ui.loadEnd?.();
    await ui.fade(0, 1.2);
    await wait(1.0);
    this.ringSay('ringOk1');
    await wait(2.4);
    await this.okSay(ok.kw, 'kwOk1', { skip: false });
    await flight;
    // and on with him, at the heap's mouth ahead
    hold.release(V(0, -3, -18));
    player.camYaw = 0;
    player.camPitch = 0.12;
    director.mode = 'follow';
    powers.enabled.hud = true;
    this.hud.show(true);
    powers.markerTarget = { pos: MOUTH.clone().add(V(0, 20, 0)), label: 'Larfleeze' };
    this.giveControl('Fly with the squad to the great heap');
    await this.okSay(ok.kt, 'ktOk1', { skip: false });
    await this.okSay(ok.kw, 'kwOk2', { skip: false });
    await this.okSay(ok.gretti, 'grOk1', { skip: false });
    await this.say('halOk1', { skip: false });
  },

  // ---- 2. The Orange Lanterns up out of the hoard, the squad's light eaten, the blue
  async okAssault(ok) {
    const { player, powers, hud, engine } = this, fc = ok.fc;
    // (as he comes over the heaps ahead: out of the nearest of them)
    await waitFor(() => player.position.z < 240 || engine.time > (ok.t0 ??= engine.time) + 6);
    const p = player.position, ahead = HEAPS.filter(([x, z]) => z < p.z - 30 && z > p.z - 260 && Math.abs(x - p.x) < 220).sort((a, b) => b[1] - a[1]);
    const from = (i) => { const H = ahead[i % Math.max(1, ahead.length)] ?? [p.x + (i - 2) * 30, p.z - 90, 10, 12], x = H[0] + (i % 2 ? 6 : -6), z = H[1]; return V(x, ok.set.topAt(x, z) + 3, z); };
    const wave = [0, 1, 2, 3, 4].map((i) => this.okSpawn(from(i)));
    this.ringSay('ringOk2');
    this.orHope(fc);
    this.okFloor = 22;
    ok.fighting = true;
    if (!powers.selected) powers.arm(constructInfo('fist'));
    // the squad's bolts eaten: Kilowog's shout; the hope's tutorial
    let shouted = false;
    fc.onEaten = (m, kind) => {
      if (kind === 'bolt' && !shouted) { shouted = true; this.okSay(ok.kw, 'kwOk3', { skip: false }).catch(console.warn); hud.tutorial({ kicker: 'Okaara', n: 1, of: 1, title: 'The orange light eats green', html: 'Their light feeds on the Corps’ bolts and your constructs. Press <kbd>H</kbd> to light the blue ring near them, or parry a grab, and then hit them.' }); wait(9).then(() => hud.tutorial(null)); }
    };
    this.giveControl('Fight them off');
    powers.markerTarget = null;
    // two more out of the heaps as the first go down
    let more = 0;
    await waitFor(() => {
      const alive = wave.filter((m) => m.alive).length;
      if (alive <= 3 && more < 2) { more++; wave.push(this.okSpawn(from(5 + more))); }
      return wave.filter((m) => !m.alive).length >= 4;
    });
    fc.onEaten = null;
    hud.tutorial(null);
  },

  // ---- 3. Larfleeze over his door; Gretti taken into his light; and in he goes
  async okGretti(ok) {
    const { director, player, powers, audio, engine } = this, set = ok.set, fc = ok.fc, lf = ok.larf, gr = ok.gretti;
    this.takeControl();
    fc.paused = true;
    ok.fighting = false;
    for (const s of ok.shooters) { s.c.anim.reach('R', null, { rate: 6 }); s.c.aiming = false; }
    // him on the great heap over its mouth, his battery in his arms
    const perch = V(0, 0, MOUTH.z - 16);
    perch.y = set.topAt(perch.x, perch.z);
    const look = player.position.clone();
    if (lf) {
      lf.holder.visible = true;
      lf.mode = 'script';
      lf.place(perch, yawTo(perch, look));
      lf.anim.play(still(POSES.stand, 0.8), 0.01);
      this.okHug(true);
      this.okHoldBattery();
      lf.anim.lookAt(this.headOf(player.rig), 0.6);
    }
    // Hal and the squad in the air in front of the great heap (put there on the cut), turned to him
    const hold = this.sgHold(POSES.hover, 0.5);
    player.place(HAL_GR, yawTo(HAL_GR, perch));
    ok.form = true;
    this.okFormation(0, true);
    for (const m of fc.members) if (m.enemy && m.alive && m.pos.distanceTo(HAL_GR) < 30) m.place(m.pos.clone().add(V(m.pos.x > 0 ? 30 : -30, 6, 20)));
    for (const c of ok.squad) { c.yaw = yawTo(c.holder.position, perch); c.holder.rotation.set(0, c.yaw, 0, 'YXZ'); c.anim.lookAt(() => lf?.rig.bonePosition('head', V(0, 0, 0)) ?? perch, 0.6); }
    player.object.rotation.set(0, yawTo(player.position, perch), 0);
    // (the Orange Lanterns still hang off where they are)
    const head = () => lf.rig.bonePosition('head', V(0, 0, 0)).addScaledVector(V(Math.sin(lf.yaw), 0, Math.cos(lf.yaw)), 0.14).add(V(0, 0.1, 0));
    if (lf) {
      const h = head(), f = V(Math.sin(lf.yaw), 0, Math.cos(lf.yaw));
      const r = V(-f.z, 0, f.x);
      this.okCut(h.clone().addScaledVector(f, 3.6).addScaledVector(r, 2.2).add(V(0, -0.4, 0)), h.clone().add(V(0, -0.35, 0)), 34);
      await wait(0.6);
      await this.okSay(lf, 'larOk1');
    }
    // Gretti goes for him
    this.okFace(gr, 2.6, -1);
    await this.okSay(gr, 'grOk2');
    gr.anim.play(still(POSES.flyFast, 0.3), 0.3);
    const g0 = gr.holder.position.clone(), g1 = perch.clone().add(V(0, 4, 9));
    gr.yaw = yawTo(g0, g1);
    const wide = player.position.clone().lerp(perch, 0.45).add(V(14, 6, 10));
    this.okCut(wide, perch.clone().add(V(0, 3, 4)), 44);
    await tween(1.6, (k) => { gr.holder.position.lerpVectors(g0, g1, ease.in(k)); gr.holder.rotation.set(0.9 * Math.sin(k * Math.PI * 0.9), gr.yaw, 0, 'YXZ'); }, ease.linear);
    // his light out of his hands, round Gretti, drawing him in
    audio.growl?.(0.8, 1.6);
    const claws = ok.claws, gp = () => gr.rig.bonePosition('chest', _h);
    for (const c of claws) c.visible = true;
    gr.anim.play(still(POSES.flail, 0.4), 0.2);
    const pull = onFrame(() => {
      claws.forEach((c, i) => {
        const from = lf.rig.bonePosition(i ? 'hand_L' : 'hand_R', V(0, 0, 0)), to = gp(), d = _a.subVectors(to, from), len = Math.max(0.01, d.length());
        c.position.copy(from); c.quaternion.setFromUnitVectors(V(0, -1, 0), d.divideScalar(len)); c.scale.set(1, len, 1);
      });
    });
    tween(0.5, (k) => { for (const c of claws) c.userData.uniforms.uOpacity.value = 0.85 * k; }, ease.out);
    const g2 = perch.clone().add(V(0, 2.6, 3.2));
    this.okCut(perch.clone().add(V(-6, 4, 9)), g2.clone().add(V(0, 0.4, 0)), 38);
    const near = tween(2.2, (k) => gr.holder.position.lerpVectors(g1, g2, ease.inOut(k)), ease.linear);
    await wait(0.4);
    await this.okSay(gr, 'grOk3');
    await near;
    // he comes apart into the orange light, and comes back out of it his
    const gu = gr.rig.u, cr = ok.copyRig, cu = cr.u;
    gu.uEdgeColor.value.setRGB(4.5, 2.0, 0.3);
    gu.uDissolveOn.value = 1; gu.uDissolveSign.value = 1;
    audio.shatter?.();
    const c0 = gr.holder.position.clone();
    ok.sparks.emit(220, (q, v) => { q[0] = c0.x + (Math.random() - 0.5) * 1.2; q[1] = c0.y + (Math.random() - 0.2) * 2.2; q[2] = c0.z + (Math.random() - 0.5) * 1.2; v[0] = (Math.random() - 0.5) * 3; v[1] = Math.random() * 2; v[2] = (Math.random() - 0.5) * 3; }, { life: 1.2, size: [0.08, 0.005], color: ORANGE });
    await tween(1.3, (k) => (gu.uDissolve.value = -0.1 + 1.25 * k), ease.inOut);
    gr.holder.visible = false;
    gr.gone = true;
    gu.uDissolveOn.value = 0;
    for (const c of claws) c.visible = false;
    pull();
    // his copy, where he was
    cr.root.visible = true;
    cu.uDissolveOn.value = 1; cu.uDissolveSign.value = -1;
    const copy = (ok.copy = fc.add({ rig: cr, side: 'avarice', kind: 'orange', at: c0.clone().add(V(0, -gr.hips, 0)), fly: flight }));
    copy.state = 'fight';
    copy.place(c0.clone().add(V(0, -gr.hips, 0)), yawTo(c0, player.position));
    await tween(1.1, (k) => (cu.uDissolve.value = -0.1 + 1.25 * k), ease.out);
    cu.uDissolveOn.value = 0;
    if (lf) { this.okCut(perch.clone().add(V(3.2, 2.3, 4.6)), head().clone().add(V(0, -0.25, 0)), 34); await this.okSay(lf, 'larOk2'); }
    this.okFace(ok.kt, 2.4, 1);
    await this.okSay(ok.kt, 'ktOk2');
    if (lf) {
      lf.anim.lookAt(this.headOf(player.rig), 0.7);
      const h = head(), f = V(Math.sin(lf.yaw), 0, Math.cos(lf.yaw));
      this.okCut(h.clone().addScaledVector(f, 2.6).addScaledVector(V(-f.z, 0, f.x), -1.7).add(V(0, -0.3, 0)), h.clone().add(V(0, -0.15, 0)), 32);
      await this.okSay(lf, 'larOk3');
      // and he drops off the heap into its mouth
      this.okCut(MOUTH.clone().add(V(18, 9, 26)), MOUTH.clone().add(V(0, 8, -4)), 46);
      lf.anim.play(still(POSES.descend, 0.6), 0.3);
      const l0 = lf.holder.position.clone(), l1 = MOUTH.clone().add(V(0, lf.hips + 2, -2)), l2 = MOUTH.clone().add(V(0, lf.hips + 2, -30));
      await tween(1.4, (k) => { lf.holder.position.lerpVectors(l0, l1, ease.in(k)); lf.yaw = wrap(lf.yaw + wrap(Math.PI - lf.yaw) * k); lf.holder.rotation.set(0, lf.yaw, 0, 'YXZ'); }, ease.linear);
      await tween(0.9, (k) => lf.holder.position.lerpVectors(l1, l2, k), ease.in);
      lf.holder.visible = false;
    }
    // Hal goes after him
    director.mode = 'follow';
    hold.release(V(0, 0, 0));
    player.camYaw = wrap(yawTo(player.position, MOUTH) + Math.PI);
    await this.say('halOk2');
    fc.paused = false;
    ok.fighting = true;
    this.okSay(ok.kw, 'kwOk4', { skip: false }).catch(console.warn);
    powers.markerTarget = { pos: MOUTH.clone().add(V(0, 7, -6)), label: 'Larfleeze' };
    this.giveControl('Go after Larfleeze');
  },

  // ---- 4. Into the mouth after him; it caves in behind him
  async okChase(ok) {
    const { director, player, powers, audio, ui } = this, set = ok.set, fc = ok.fc;
    await waitFor(() => set.within(player.position) && player.position.z < MOUTH.z - 16);
    this.takeControl();
    powers.markerTarget = null;
    const hold = this.sgHold(POSES.hover, 0.4);
    const p = player.position.clone();
    // looking back out of the tunnel at the light of the mouth as the hoard comes down over it
    this.okCut(p.clone().add(V(2.2, 1.4, -5.5)), MOUTH.clone().add(V(0, 6, 0)), 50);
    audio.rumble?.(1.0, 3);
    director.shake?.(0.12, 2.6);
    set.collapse(MOUTH.clone().add(V(0, 0, -8)));
    await wait(2.6);
    // (what was in there with him is out there now, with the squad)
    for (const m of fc.members) if (m.enemy && m.alive && set.within(m.pos)) m.place(MOUTH.clone().add(V((Math.random() - 0.5) * 30, 12 + Math.random() * 10, 30)));
    await this.ringSay('ringOk3');
    await this.say('kwOk5');
    ok.fighting = false;
    this.okActiveOutside = false;
    hold.release(V(0, 0, 0));
    director.mode = 'follow';
    player.camYaw = 0;
    powers.markerTarget = { pos: DAIS.clone().add(V(0, 2, 0)), label: 'Larfleeze' };
    this.giveControl('Find Larfleeze');
    void ui;
    await waitFor(() => Math.hypot(player.position.x - GREAT.x, player.position.z - GREAT.z) < CAVE.r - 10);
  },

  // ---- 5. The palace: Larfleeze on his gold, the battery; his lunges; the blue lit near him
  async okPalace(ok) {
    const { director, player, powers, audio, hud, ui, engine } = this, set = ok.set, fc = ok.fc, lf = ok.larf;
    this.takeControl();
    powers.markerTarget = null;
    set.caveLight.intensity = 220;
    set.caveFill.intensity = 70;
    // the squad's out there now: out of the fight, out of sight
    for (const c of ok.squad) c.holder.visible = false;
    for (const m of [...fc.members]) if (m.enemy && m.alive && m !== ok.copy) fc.drop(m);
    const hold = this.sgHold(POSES.hover, 0.4);
    const top = DAIS.clone().add(V(0, 0.05, 0));
    if (lf) {
      lf.holder.visible = true;
      lf.place(top, yawTo(top, player.position));
      lf.anim.play(still(POSES.stand, 0.8), 0.01);
      this.okHug(true);
      this.okHoldBattery();
      lf.anim.lookAt(this.headOf(player.rig), 0.6);
      // the way in: from the tunnel's end, the mound and him on it under the battery's light
      this.okCut(player.position.clone().add(V(2.5, 1.8, 5)), top.clone().add(V(0, 1.6, 0)), 48);
      this.okMove(player.position.clone().add(V(1.5, 1.4, 2.5)), top.clone().add(V(0, 1.4, 0)), 4, 44);
      await wait(1.4);
      const f = V(Math.sin(lf.yaw), 0, Math.cos(lf.yaw)), h = lf.rig.bonePosition('head', V(0, 0, 0)).addScaledVector(f, 0.14).add(V(0, 0.1, 0));
      this.okCut(h.clone().addScaledVector(f, 2.8).addScaledVector(V(-f.z, 0, f.x), 1.8).add(V(0, -0.4, 0)), h.clone().add(V(0, -0.25, 0)), 32);
      await this.okSay(lf, 'larOk4');
      this.okCut(h.clone().addScaledVector(f, 2.2).addScaledVector(V(-f.z, 0, f.x), -1.4).add(V(0, -0.25, 0)), h.clone().add(V(0, -0.1, 0)), 30);
      await this.okSay(lf, 'larOk5');
    }
    // Gretti's copy with him, at his side
    const copy = ok.copy;
    if (copy?.alive) { copy.place(top.clone().add(V(-6, 3, 4)), 0); copy.state = 'fight'; }
    hold.release(V(0, 0, 0));
    director.mode = 'follow';
    player.camYaw = wrap(yawTo(player.position, top) + Math.PI);
    player.camPitch = 0.1;
    this.orHope(fc);
    this.okFloor = 18;
    hud.towers([{ name: 'Larfleeze’s hunger', integrity: 1, wreckers: 0, down: false }]);
    ok.lfs = { hunger: 3, phase: 'rise', t: 0, cool: 1.5, orbit: Math.atan2(top.x - player.position.x, top.z - player.position.z), vel: V(0, 0, 0), stag: 0, done: false, wasted: 0 };
    this.ringSay('ringOk4');
    this.giveControl('Light the blue ring near Larfleeze');
    hud.tutorial({ kicker: 'Okaara', n: 1, of: 1, title: 'Larfleeze', html: 'Your constructs feed him. Guard as he comes for you (a parry, just as he reaches you, leaves him reeling), and light the blue ring with <kbd>H</kbd> while he’s close. Three times.' });
    wait(10).then(() => hud.tutorial(null));
    await waitFor(() => ok.lfs.done);
    hud.tutorial(null);
    hud.towers(null);
    void ui; void engine; void audio;
  },

  // Larfleeze's side of the encounter (ours): he keeps out past the blue ring's reach, circling, and comes in to lunge;
  // guarded, he's thrown off; parried, he reels close by; reaching Hal, he drinks the ring; the blue lit while he's in
  // reach quiets him (the encounter's end)
  okLarfUpdate(dt) {
    const ok = this.ok, s = ok?.lfs, lf = ok?.larf;
    if (!s || s.done || !lf || !this.player.control) return;
    const { player, powers } = this, fc = ok.fc, P = player.position, pos = lf.holder.position, chest = _h.copy(P).add(_a.set(0, 1.25, 0)).clone();
    s.t += dt;
    s.cool -= dt;
    const dist = pos.distanceTo(chest);
    // the blue lit with him near
    const o = this.orange;
    const goal = _b;
    const go = (ph) => { s.phase = ph; s.t = 0; };
    // the blue lit with him near: his hunger a third less (three times and he's quiet), and he hangs there stunned a while
    if (o?.lit > 0 && dist < HOPE.radius + 1 && !s.caught) {
      s.caught = true;
      s.hunger--;
      this.hud.towers([{ name: 'Larfleeze’s hunger', integrity: s.hunger / 3, wreckers: 0, down: false }]);
      if (s.hunger <= 0) { s.done = true; s.phase = 'quiet'; this.hud.towers(null); return; }
      go('stun');
      this.audio.growl?.(0.9, 1.3);
      this.hud.callout?.('Still hungry', 'hope');
    }
    if (!(o?.lit > 0)) s.caught = false;
    s.dodgeCool = (s.dodgeCool ?? 0) - dt;
    if ((s.phase === 'rise' || s.phase === 'circle') && dist < LARF.dodgeAt && s.dodgeCool <= 0) {
      // (he won't be caught: off to one side of the way Hal's coming, along the palace's wall if it's near)
      go('dodge');
      s.dodgeCool = LARF.dodgeCool;
      const away = _a.subVectors(pos, P).setY(0).normalize(), side = Math.random() < 0.5 ? 1 : -1;
      s.dir = away.applyAxisAngle(V(0, 1, 0), side * 0.9).clone();
      const lx = pos.x - GREAT.x, lz = pos.z - GREAT.z, r = Math.hypot(lx, lz);
      if (r > CAVE.r - 12 && s.dir.x * lx + s.dir.z * lz > 0) s.dir.set(-lz * side, 0, lx * side).normalize();
      this.audio.whoosh?.(0.5, 0.8);
    }
    if (s.phase === 'stun') {
      goal.copy(pos);
      if (s.t > LARF.stun) { go('circle'); s.cool = 1.0; }
    } else if (s.phase === 'dodge') {
      goal.copy(pos).addScaledVector(s.dir, 8);
      goal.y = Math.max(P.y + 3, ok.set.floorAt(pos.x, pos.z) + 3);
      if (s.t > 0.65) go('circle');
    } else if (s.phase === 'rise' || s.phase === 'circle') {
      if (s.phase === 'rise' && s.t > 1.2) go('circle');
      s.orbit += dt * 0.32;
      goal.set(P.x + Math.sin(s.orbit) * LARF.keep, Math.max(P.y + 2.5, ok.set.floorAt(pos.x, pos.z) + 3), P.z + Math.cos(s.orbit) * LARF.keep);
      // (inside the palace's walls)
      const lx = goal.x - GREAT.x, lz = goal.z - GREAT.z, r = Math.hypot(lx, lz), max = CAVE.r - 6;
      if (r > max) { goal.x = GREAT.x + (lx / r) * max; goal.z = GREAT.z + (lz / r) * max; }
      goal.y = Math.min(goal.y, CAVE.h - 8);
      if (s.phase === 'circle' && s.cool <= 0) { go('tell'); this.audio.growl?.(0.7, 1.7); }
    } else if (s.phase === 'tell') {
      goal.copy(pos);
      fc.gather(lf.rig.bonePosition('hand_R', _a), s.t / LARF.tell, 0.9, ORANGE);
      fc.gather(lf.rig.bonePosition('hand_L', _a), s.t / LARF.tell, 0.9, ORANGE);
      if (s.t >= LARF.tell - (3 - s.hunger) * 0.12) { go('lunge'); s.dir = chest.clone().sub(pos).normalize(); this.audio.whoosh?.(0.7, 0.6); }
    } else if (s.phase === 'lunge') {
      s.dir.lerp(_a.subVectors(chest, pos).normalize(), Math.min(1, dt * 1.2)).normalize();
      goal.copy(pos).addScaledVector(s.dir, 6);
      if (dist < LARF.reach) {
        const guard = powers.guardHit(pos, pos.clone().add(V(0, 1, 0)));
        if (guard === 'parry') { this.audio.clash?.(); go('reel'); s.vel.copy(s.dir).multiplyScalar(-7); this.hud.callout?.('Parried', 'parry'); }
        else if (guard === 'block') { this.audio.clash?.(); go('circle'); s.cool = LARF.cool[0] + Math.random() * (LARF.cool[1] - LARF.cool[0]); s.vel.copy(s.dir).multiplyScalar(-16); }
        else go('feed');
      } else if (s.t > 1.6) { go('circle'); s.cool = LARF.cool[0]; }
    } else if (s.phase === 'feed') {
      goal.copy(chest).addScaledVector(_a.subVectors(pos, chest).setY(0).normalize(), 1.1).y -= 0.9;
      powers.setCharge(Math.max(0, powers.charge - LARF.drain * dt));
      s.hurt = (s.hurt ?? 0) + dt;
      if (s.hurt > 0.5) { s.hurt = 0; powers.damage(LARF.dps * 0.5, pos); }
      fc.feedFx({ rig: lf.rig });
      if ((powers.shield && !powers.shield.ending) || s.t > LARF.feed) { this.audio.clash?.(); go('circle'); s.cool = LARF.cool[1]; s.vel.copy(_a.subVectors(pos, chest).normalize()).multiplyScalar(14); }
    } else if (s.phase === 'reel') {
      goal.copy(pos);
      if (s.t > LARF.reel) { go('circle'); s.cool = LARF.cool[0]; }
    }
    // moved by a spring toward the goal (and whatever shoved him), his flight's pose by his speed
    const k = s.phase === 'lunge' || s.phase === 'dodge' ? 4 : 1.8, maxV = s.phase === 'lunge' ? LARF.speed : s.phase === 'dodge' ? LARF.dodge : 9;
    // (a lunge straight at him, at its speed)
    if (s.phase === 'lunge') s.vel.copy(s.dir).multiplyScalar(LARF.speed);
    else s.vel.addScaledVector(_a.subVectors(goal, pos), dt * k).multiplyScalar(Math.max(0, 1 - dt * (s.phase === 'reel' ? 1.2 : 2)));
    if (s.vel.length() > maxV) s.vel.setLength(maxV);
    pos.addScaledVector(s.vel, dt);
    pos.y = Math.max(pos.y, ok.set.floorAt(pos.x, pos.z) + lf.hips + 0.2);
    const sp = s.vel.length();
    const want = s.phase === 'stun' ? 'stun' : sp > 7 ? 'fast' : 'hover';
    if (s.pose !== want) { s.pose = want; lf.anim.play(still(want === 'fast' ? POSES.flyFast : want === 'stun' ? POSES.flail : POSES.hover, 0.6), 0.35); }
    lf.yaw = wrap(lf.yaw + clamp(wrap(yawTo(pos, P) - lf.yaw), -4 * dt, 4 * dt));
    lf.holder.rotation.set(s.phase === 'lunge' ? 0.9 : s.phase === 'reel' ? -0.35 : 0.1, lf.yaw, 0, 'YXZ');
  },

  // ---- 6. Quiet: what he was, in his light over the floor
  async okOrigin(ok) {
    const { director, player, powers, audio, engine } = this, set = ok.set, fc = ok.fc, lf = ok.larf, tab = ok.tab;
    this.takeControl();
    this.okFloor = 0;
    this.orHope(null);
    powers.holster?.();
    // his light goes still with him: the copy fades where it hangs
    for (const m of [...fc.members]) {
      if (!m.enemy || !m.alive) continue;
      const u = m.rig.u;
      u.uDissolveOn.value = 1; u.uDissolveSign.value = 1;
      m.mode = 'hold';
      tween(1.2, (k) => (u.uDissolve.value = -0.1 + 1.25 * k), ease.in).then(() => fc.drop(m));
    }
    // Hal set down before the mound; him down onto it, his battery in his lap
    const hold = this.sgHold(POSES.hover, 0.5);
    const top = DAIS.clone();
    if (lf) {
      lf.anim.play(still(POSES.hover, 0.6), 0.4);
      const l0 = lf.holder.position.clone(), l1 = top.clone().add(V(0, lf.hips + 0.1, 0));
      lf.holder.rotation.set(0, lf.yaw, 0, 'YXZ');
      const hal0 = player.object.position.clone(), hal1 = V(HAL_IN.x, set.floorAt(HAL_IN.x, HAL_IN.z) + 0.4, HAL_IN.z);
      this.okCut(top.clone().add(V(9, 4, 14)), top.clone().lerp(hal1, 0.4).add(V(0, 1.6, 0)), 46);
      await Promise.all([
        tween(2.2, (k) => { lf.holder.position.lerpVectors(l0, l1, ease.inOut(k)); lf.yaw = wrap(lf.yaw + wrap(yawTo(top, HAL_IN) - lf.yaw) * Math.min(1, k * 2)); lf.holder.rotation.set(0, lf.yaw, 0, 'YXZ'); }, ease.linear),
        tween(2.2, (k) => { player.object.position.lerpVectors(hal0, hal1, ease.inOut(k)); player.object.rotation.set(0, yawTo(HAL_IN, top), 0); }, ease.linear),
      ]);
      lf.anim.play(still(POSES.sitGround, 0.8), 0.6);
    }
    hold.release(V(0, 0, 0));
    this.touchDown?.();
    player.lookAt(() => lf?.rig.bonePosition('head', V(0, 0, 0)) ?? top, 0.6);
    const lfShot = (dist = 2.6, side = 1) => { const f = V(Math.sin(lf.yaw), 0, Math.cos(lf.yaw)), r = V(-f.z, 0, f.x), h = lf.rig.bonePosition('head', V(0, 0, 0)).addScaledVector(f, 0.14).add(V(0, 0.1, 0)); this.okCut(h.clone().addScaledVector(f, dist).addScaledVector(r, 1.5 * side).add(V(0, -0.15, 0)), h.clone().add(V(0, -0.1, 0)), 32); };
    if (lf) { lfShot(2.6, 1); await this.okSay(lf, 'larOk6'); }
    await this.halClose?.(1.0, 1);
    await this.say('halOk3');
    if (lf) { lfShot(2.2, -1); await this.okSay(lf, 'larOk7'); }
    // the light over the floor between them, acting it out as he tells it
    const S = STAGE;
    const stageShot = (dx = 0, back = 1) => this.okCut(S.clone().add(V(3.9 + dx * 0.6, 1.9, 5.4 * back)), S.clone().add(V(0, 1.2, -0.6)), 40);
    audio.constructForm?.(1.0);
    for (const [beat, key, cam] of [['slave', 'larOk8', [0, 1]], ['guild', 'larOk9', [-1, 1]], ['box', 'larOk10', [0, 0.9]], ['hunt', 'larOk11', [1.5, 1.1]], ['map', 'larOk12', [0, 1]], ['fight', 'larOk13', [-1.5, 1]], ['deal', 'larOk14', [0.5, 1]], ['parallax', 'larOk15', [0, 0.8]], ['turpa', 'larOk16', [-0.5, 1]]]) {
      await tab.show(beat);
      stageShot(...cam);
      await this.okSay(lf, key);
      if (beat === 'deal') { lfShot(2.4, 1); await wait(0.3); }
    }
    await tab.show(null);
    await this.halClose?.(1.0, -1);
    await this.say('halOk4');
    void engine;
  },

  // ---- 7. The wanting coming back; the battery's voice
  async okEnd(ok) {
    const { director, player, ui, audio, engine } = this, lf = ok.larf, b = ok.battery, g = engine.gradeUniforms;
    if (lf) {
      const f = V(Math.sin(lf.yaw), 0, Math.cos(lf.yaw)), h = lf.rig.bonePosition('head', V(0, 0, 0)).addScaledVector(f, 0.14).add(V(0, 0.1, 0));
      this.okCut(h.clone().addScaledVector(f, 2.0).add(V(0.4, -0.2, 0)), h.clone().add(V(0, -0.1, 0)), 30);
      await this.okSay(lf, 'larOk17');
    }
    // its light filling the frame; Hal's face in it
    const bp = b.position.clone().add(V(0, 0.42, 0));
    director.cut(bp.clone().add(V(1.3, 0.35, 1.7)), bp, 28);
    director.move(bp.clone().add(V(0.95, 0.3, 1.25)), bp, 5, ease.inOut, 26);
    b.userData.glow?.(1.15);
    g.uFlashColor?.value.setRGB(1.6, 0.75, 0.2);
    audio.pad?.([41.2, 61.7, 82.4], 0.03, { cutoff: 380, fadeIn: 2 });
    await wait(0.8);
    await this.say('olOk1');
    player.lookAt(() => bp, 0.8);
    const hh = this.headOf(player.rig)();
    director.cut(hh.clone().add(V(0.9, -0.05, 1.3)).lerp(bp, 0.15), hh.clone(), 30);
    tween(3, (k) => (g.uFlash.value = 0.08 * k), ease.in);
    await this.say('olOk2');
    // his hand going to it (and on into Agent Orange, his hand on it)
    player.animator.reach('R', () => bp.clone(), { rate: 1.6 });
    await wait(1.6);
    g.uFlash.value = 0;
    void ui;
  },

  // The origin's figures, in his light: light figures of the scans we have for him young and grown, his thieves and Turpa,
  // two Guardians (Sayd's shape); the Manhunters (the robot of Stel's, as constructs); the box, Krona's map, the battery's
  // globe, as constructs; and Parallax, small, out of the box. `show(beat)` puts one scene up (each figure dissolving in
  // in its pose), `show(null)` takes it down.
  okTableau(set, ch) {
    const scene = set.scene, figs = {}, S = STAGE, { player } = this;
    const fig = (name, gltf, scale = 1) => {
      if (!gltf) return;
      const rig = createLightFigure(gltf, { light: 'orange' });
      rig.root.scale.multiplyScalar(scale);
      rig.root.visible = false;
      scene.add(rig.root);
      const anim = new Animator(rig);
      figs[name] = { rig, anim, k: 0, want: 0 };
    };
    fig('young', ch.larfleeze, 0.62);
    fig('lar', ch.larfleeze, 1);
    fig('t1', ch.korCrowd, 1);
    fig('t2', ch.faceless, 0.95);
    fig('t3', ch.abin, 0.98);
    fig('g1', ch.sayd, 1);
    fig('g2', ch.sayd, 1);
    // constructs: (a shape in his light, solid enough to read)
    const lit = (geo, scale = 1) => { const m = constructMesh(geo, { uPattern: 1, uScale: 0.25, outline: 0.012 }); for (const u of [m.userData.u, m.userData.ou]) { u.uColor.value.setRGB(1.5, 0.6, 0.08); u.uRim.value.setRGB(3.0, 1.4, 0.25); } m.userData.set('uOpacity', 0.0); m.scale.setScalar(scale); m.visible = false; scene.add(m); return m; };
    const things = {};
    things.box = lit(new THREE.BoxGeometry(0.8, 0.55, 0.55));
    things.lid = lit(new THREE.BoxGeometry(0.84, 0.1, 0.58));
    things.globe = lit(new THREE.SphereGeometry(0.5, 32, 20));
    things.map = lit(new THREE.PlaneGeometry(3.2, 2.0, 1, 1));
    things.chain = lit(new THREE.TorusGeometry(0.5, 0.05, 6, 24));
    things.loot = [0, 1, 2, 3, 4].map((i) => lit(i % 2 ? new THREE.CylinderGeometry(0.12, 0.18, 0.4, 12) : new THREE.OctahedronGeometry(0.22, 0)));
    // the Manhunters: Stel's robot in his light
    const hunters = [];
    if (hasProp('stel')) for (let i = 0; i < 2; i++) {
      const r = prop('stel'), g = new THREE.Group();
      r.traverse((m) => { if (!m.isMesh) return; const c = lit(m.geometry); c.visible = true; m.updateWorldMatrix(true, false); c.matrixAutoUpdate = false; c.matrix.copy(m.matrixWorld); g.add(c); });
      g.scale.setScalar(0.78);
      g.visible = false;
      scene.add(g);
      hunters.push(g);
    }
    // Parallax, small, uncoiling out of the box
    const px = hasParallax() ? new Parallax() : null;
    if (px) { px.root.visible = false; scene.add(px.root); }
    // each beat: [figure, x, y, z (about the stage), yaw (about facing the camera's side), pose]
    const BEATS = {
      slave: [['young', 0, 0, 0, 0.6, 'kneel']],
      guild: [['lar', -1.2, 0, 0.3, 0.5, 'heroStand'], ['t1', 0.4, 0, -0.6, 0.2, 'stand'], ['t2', 1.6, 0, 0.4, -0.4, 'stand'], ['t3', -0.3, 0, 1.4, 1.2, 'stand']],
      box: [['lar', -1.3, 0, 0.6, 1.0, 'reach'], ['t1', 1.2, 0, -0.4, -1.6, 'reach'], ['t2', 0.6, 0, 1.4, -2.6, 'stand']],
      hunt: [['lar', -1.0, 0, 0.8, 0.8, 'brace'], ['t1', 1.4, 0, 0.6, -0.4, 'dead'], ['t2', 0.3, 0, -1.2, 0.3, 'dead']],
      map: [['lar', -1.4, 0, 1.0, 0.9, 'stand'], ['t3', -0.2, 0, 1.4, 0.4, 'stand']],
      fight: [['lar', -0.9, 0, 0.3, 1.4, 'brace'], ['t3', 1.0, 0, 0, -1.7, 'brace'], ['t1', 0.2, 0, -1.3, 0.3, 'dead']],
      deal: [['g1', 1.0, 0.6, -0.6, -1.9, 'offerRing'], ['g2', 1.9, 0.9, 0.3, -2.1, 'stand'], ['lar', -1.3, 0, 0.6, 1.3, 'stand'], ['t3', -0.6, 0, 1.5, 1.6, 'stand']],
      parallax: [['g1', 1.6, 0.6, -0.4, -1.9, 'stand'], ['lar', -1.5, 0, 0.8, 1.2, 'brace']],
      turpa: [['lar', -0.4, 0, 0.2, 1.4, 'heroStand'], ['t3', 0.9, 0, 0.1, -1.7, 'lieBack']],
    };
    const T = { figs, things, hunters, px, beat: null, t: 0 };
    const place = (o, x, y, z) => o.position.set(S.x + x, S.y + y, S.z + z);
    const fade = (o, k) => { const u = o.u; if (!u) return; u.uDissolveOn.value = k < 1 ? 1 : 0; u.uDissolveSign.value = -1; u.uDissolve.value = -0.1 + 1.25 * k; };
    const thingFade = (m, k) => m.userData.set?.('uOpacity', 0.55 * k);
    T.show = async (beat) => {
      // the last scene out
      const out = [...Object.values(figs).filter((f) => f.rig.root.visible), ...Object.values(things).flat().filter((m) => m.visible), ...hunters.filter((h) => h.visible)];
      const pxOn = px?.root.visible;
      if (out.length || pxOn) {
        await tween(0.45, (k) => { for (const o of out) { if (o.rig) fade(o.rig, 1 - k); else if (o.children?.length && !o.userData.set) o.children.forEach((c) => thingFade(c, 1 - k)); else thingFade(o, 1 - k); } if (pxOn) px.u.uDissolve.value = k; }, ease.in);
        for (const o of out) { if (o.rig) o.rig.root.visible = false; else o.visible = false; }
        if (px) { px.root.visible = false; px.u.uDissolve.value = 0; }
      }
      T.beat = beat;
      if (!beat) return;
      const yawBase = Math.atan2(6.5, 8.5); // (turned toward the camera's side of the stage)
      const show = [];
      for (const [name, x, y, z, yaw, pose] of BEATS[beat]) {
        const f = figs[name];
        if (!f) continue;
        place(f.rig.root, x, y, z);
        f.rig.root.rotation.set(0, yawBase + yaw, 0);
        f.anim.play(still(POSES[pose] ?? POSES.stand, 0), 0);
        for (let i = 0; i < 3; i++) f.anim.update(1 / 30);
        f.rig.root.visible = true;
        fade(f.rig, 0);
        show.push(f.rig);
      }
      const lits = [];
      const put = (m, x, y, z, ry = 0, rx = 0) => { place(m, x, y, z); m.rotation.set(rx, ry, 0); m.visible = true; thingFade(m, 0); lits.push(m); };
      if (beat === 'slave') {
        put(things.chain, 0.15, 0.25, 0.25, 0, 1.2);
        things.loot.forEach((m, i) => { const a = i * 1.26 + 0.4; put(m, Math.sin(a) * 1.4, 0.9 + (i % 3) * 0.35, Math.cos(a) * 1.4, a); });
      }
      if (beat === 'box' || beat === 'deal') put(things.box, beat === 'box' ? 0 : 0.2, beat === 'box' ? 0.8 : 1.3, beat === 'box' ? 0.4 : -0.2, 0.4);
      if (beat === 'box' || beat === 'deal') put(things.lid, beat === 'box' ? 0 : 0.2, beat === 'box' ? 1.1 : 1.6, beat === 'box' ? 0.4 : -0.2, 0.4);
      if (beat === 'map') { put(things.map, 0.3, 1.8, -0.2, yawBase); put(things.globe, 1.6, 1.0, -1.0); }
      if (beat === 'fight') put(things.globe, 0.1, 1.9, -0.6);
      if (beat === 'parallax') { put(things.box, 0.1, 0.4, 0.1, 0.4); put(things.lid, 0.4, 0.3, 0.6, 0.9, 0.9); }
      const hs = [];
      if (beat === 'hunt') hunters.forEach((h, i) => { place(h, -0.4 + i * 3.0, 0.2, -2.6 + i * 0.4); h.rotation.set(0, yawBase - 2.6 + i * 0.4, 0); h.visible = true; h.children.forEach((c) => thingFade(c, 0)); hs.push(h); });
      if (beat === 'parallax' && px) {
        // (about 11 m long at scale 1 as modelled, a hundred as it comes out of the lens at 9: three here)
        px.root.scale.setScalar(0.28);
        place(px.root, 0.2, 1.6, -0.2);
        px.root.rotation.set(0, yawBase + 0.6, 0);
        px.target = () => player.rig.bonePosition('head', V(0, 0, 0));
        px.lookK = 0.4;
        px.root.visible = true;
        px.u.uDissolve.value = 1;
      }
      await tween(0.7, (k) => { for (const r of show) fade(r, k); for (const m of lits) thingFade(m, k); for (const h of hs) h.children.forEach((c) => thingFade(c, k)); if (beat === 'parallax' && px) px.u.uDissolve.value = 1 - k; }, ease.out);
      for (const r of show) fade(r, 1);
    };
    T.update = (dt, t) => {
      if (!T.beat) return;
      T.t += dt;
      for (const m of things.loot) if (m.visible) m.rotation.y += dt * 0.6;
      if (px?.root.visible) px.update(dt, t);
    };
    return T;
  },
};
