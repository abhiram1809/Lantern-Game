import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { wait, waitFor, tween, ease, onFrame, clamp } from '../engine/Time.js';
import { createRing, createCharacter, createSinestro, yellowLantern, createRedLantern, createSinestroCorpsman, createLaira, JAW } from '../characters/Characters.js';
import { still, POSES, flight, rageFlight } from '../characters/Poses.js';
import { constructMesh, rageLight, CONSTRUCTS } from '../powers/Constructs.js';
import { Particles } from '../fx/Particles.js';
import { loadProps } from '../props/Props.js';
import { FearCorps } from '../enemies/FearCorps.js';
import { blueRing, redRing, fearRing } from './Exile.js';
import { Hyperspace } from '../scenes/Hyperspace.js';
import { Bloodlake, BLOOD_PROPS, LANDING, CANYON, LAKE, BATTERY_AT, SINESTRO_POST, HAL_POST, bloodGround, canyonX } from '../scenes/Bloodlake.js';
import { LAIRA_STANCES } from './Remnants.js';

// Part Nine's lake of blood (`bloodlake`), mixed into the part's story (story/Rage.js). The comics' (Green Lantern vol. 4
// #36-37): Hal and the Blue Lanterns come to Ysmault to take Sinestro out of Atrocitus's hands; Hal goes on alone, finds
// Sinestro and is ambushed by the Red Lanterns; he's taken; Atrocitus gives his flesh and blood to Laira; before she can
// take them, the Sinestro Corps come for their leader. Ours: the canyon up to the crater under the Reds' watch (stay under
// its rim), Sinestro hung on a post over the lake, what's said, the Reds out of the blood, Atrocitus's word on the
// Manhunters, Hal hung beside Sinestro, Laira's moment of knowing him.
// (Brother Warth, the user's model, meets them on the way in the comics: here he's gone ahead and waits at the canyon's mouth.)
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const yawTo = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
const _a = V(0, 0, 0), _b = V(0, 0, 0), _h = V(0, 0, 0);
// the way in: down out of the sky over the canyon's mouth; where Walker stays
const SKY_IN = V(canyonX(420), 90, 430), WALKER_AT = LANDING.clone().add(V(2.6, 0, 1.2)), WARTH_AT = LANDING.clone().add(V(-3.4, 0, -4.6));
// the Reds over the canyon: each a slow circle over a stretch of it, high over the rim
const WATCH = [[300, 56, 26], [250, 62, 30], [200, 58, 24], [150, 64, 28]];
const SEEN_Y = 20, SEEN_TIME = 1.1;
// where they come out of the blood, round the spit (offsets from the lake's middle)
const RISE = [V(14, 0, -18), V(28, 0, -14), V(6, 0, -24), V(30, 0, -22), V(18, 0, -8), V(2, 0, -14)];
const RIFTS = [V(-12, 34, -10), V(18, 40, -2), V(4, 46, -26)];

export const BloodlakeChapter = {
  // ---- the set: the lake, the battery, the posts; Walker; Sinestro on his post; Atrocitus; Laira in red; the Reds, their
  // sentries and the ones on the posts; the Sinestro Corps' pool
  async buildBloodlake(stage) {
    stage('props', 0);
    await loadProps(BLOOD_PROPS, (k) => stage('props', k));
    stage('scene', 0);
    const bl = this.blFor();
    stage('scene', 1);
    await this.warmUp(bl.lake.scene, null, [bl.lake.scene], (k) => stage('shaders', k));
  },

  blFor() {
    if (this.bl) return this.bl;
    const ch = this.assets.characters, { powers, player, audio, director, engine } = this;
    const lake = new Bloodlake({ engine }).build();
    const bl = (this.bl = { lake });
    // Saint Walker
    const wrig = createCharacter(ch.walker, { glow: 0, roughMin: 0.4, jaw: JAW.saint_walker });
    this.attachRing((bl.walkerRing = blueRing(createRing())), wrig);
    const walker = this.companion(lake, wrig, { spread: 0.04, adduct: 0.08, look: 0.8, groundStance: true, active: () => this.blActive });
    walker.mode = 'script';
    walker.holder.visible = false;
    bl.walker = walker;
    // Brother Warth (his ring's on his scan): he flies upright, his arms down (his raised arm stretches his armpit)
    if (ch.warth) {
      const warth = this.companion(lake, createCharacter(ch.warth, { glow: 0, roughMin: 0.4 }), { spread: 0.08, adduct: 0.04, look: 0.75, groundStance: true, active: () => this.blActive });
      warth.fly = (on) => { if (on === warth.flying) return; warth.flying = on; warth.anim.play(on ? still(POSES.hover, 0.3) : warth.loco, on ? 0.5 : 0.6); };
      warth.mode = 'script';
      warth.holder.visible = false;
      bl.warth = warth;
    }
    // Sinestro, hung on his post by the wrists, his ring gone
    const srig = createSinestro(ch.abin);
    yellowLantern(srig, 1);
    srig.su.uEyeGlow.value = 0.8;
    const sin = this.companion(lake, srig, { spread: 0, look: 0.85, active: () => this.blActive });
    sin.mode = 'script';
    bl.sin = sin;
    // Laira, the red in her now (story/Verdict.js), her ring red
    const lrig = createLaira(ch.laira, { red: 1 });
    lrig.setRed?.(1);
    this.attachRing(redRing(createRing()), lrig);
    // (her own stances: Kilowog's hands on his hips held a slim figure's arms out from her sides)
    const laira = this.companion(lake, lrig, { spread: 0, adduct: 0.14, look: 0.85, stances: LAIRA_STANCES, groundStance: true, active: () => this.blActive });
    laira.mode = 'script';
    laira.holder.visible = false;
    bl.laira = laira;
    // Atrocitus, flown by the story (his figure as the convoy made it)
    bl.atro = this.cvMakeAtrocitus(lake, ch);
    // the battle: the Reds (theirs), and later the Sinestro Corps
    const fc = (bl.fc = new FearCorps({ scene: lake.scene, physics: lake.physics, powers, player, audio, director, engine, centre: V(LAKE.x, 0, LAKE.z), radius: 120, floor: 1.5, away: V(0, 160, -300), towers: [] }));
    bl.redPool = []; bl.scPool = [];
    const ring = (rig, kind) => { const r = createRing(); (kind === 'rage' ? redRing : fearRing)(r); this.attachRing(r, rig); rig.ring = r; return r; };
    for (let i = 0; i < 10; i++) { const r = createRedLantern(ch.abin, { seed: 910 + i * 29 }); ring(r, 'rage'); r.root.visible = false; lake.scene.add(r.root); bl.redPool.push(r); }
    for (let i = 0; i < 6; i++) { const r = createSinestroCorpsman(ch.abin, { seed: 960 + i * 31 }); ring(r, 'fear'); r.root.visible = false; lake.scene.add(r.root); bl.scPool.push(r); }
    fc.onGone = (m) => {
      if (!m.enemy) return;
      const u = m.rig.u; u.uDissolveOn.value = 0; u.uDissolve.value = 0;
      m.rig.root.visible = false;
      lake.scene.add(m.rig.root);
      (m.side === 'rage' ? bl.redPool : bl.scPool).push(m.rig);
    };
    // the red bands that hold the prisoners' wrists (constructs of their light), one pair each
    const band = () => { const b = rageLight(constructMesh(new THREE.TorusGeometry(0.075, 0.03, 8, 20), { uPattern: 0, outline: 0.01 })); b.visible = false; lake.scene.add(b); return b; };
    bl.bands = { sin: [band(), band()], hal: [band(), band()] };
    bl.blood = new Particles(1400, { drag: 0.8, gravity: 9 });
    lake.scene.add(bl.blood.points);
    lake.updaters.push((dt, t) => {
      if (!this.blActive) return;
      fc.update(dt, t);
      bl.atro.update(dt, t);
      bl.blood.update(dt, t, engine.camera, engine.renderer);
      this.blBands(bl);
      this.blShadow(bl);
    });
    return bl;
  },

  // (the bands kept on whoever's wrists they hold)
  blBands(bl) {
    for (const [who, pair] of Object.entries(bl.bands)) {
      const rig = who === 'sin' ? bl.sin.rig : this.player.rig;
      for (const [i, b] of pair.entries()) {
        if (!b.visible) continue;
        rig.bonePosition(i ? 'hand_R' : 'hand_L', b.position);
        b.lookAt(rig.bonePosition(i ? 'foreArm_R' : 'foreArm_L', _h));
        b.userData.set?.('uTime', this.engine.time);
      }
    }
  },

  // (the sun's shadow box where the camera's looking)
  blShadow(bl) {
    const v = bl.lake, s = v.sun, c = this.engine.camera.position, at = _a.copy(this.player.position);
    if (at.distanceTo(c) > 70) at.copy(c);
    s.target.position.set(Math.round(at.x), 0, Math.round(at.z));
    s.position.copy(s.target.position).addScaledVector(v.sky.userData.uniforms.uSunDir.value, 160);
    s.target.updateMatrixWorld();
  },

  blEnter(bl) {
    const { player, powers, audio } = this, v = bl.lake;
    this.show(v);
    this.world = 'ysmault';
    this.blActive = true;
    this.odActive = this.odLane = false;
    this.playerActive = true;
    if (player.rig !== this.suit) this.putOnSuit();
    this.rmDim?.(this.suit, 1);
    this.halTaken?.(0);
    powers.attach({ scene: v.scene, physics: v.physics, ...v.airBounds() });
    powers.setCharge(100);
    powers.health = powers.maxHealth ?? 100;
    Object.assign(powers.enabled, { hud: true, constructs: true, flight: true });
    this.hud.show(true);
    player.ground = (x, z) => bloodGround(x, z);
    player.surface = 'gravel';
    this.ambience(audio.wind(0.05), audio.pad([36.7, 43.7, 55], 0.03, { cutoff: 300 }));
  },

  // one of the Reds (or the Sinestro Corps) into the battle at a point; held (`hold`) or fighting
  blSpawn(side, kind, at, { hold = false } = {}) {
    const bl = this.bl, pool = side === 'rage' ? bl.redPool : bl.scPool, ch = this.assets.characters;
    const rig = pool.pop() ?? (side === 'rage' ? createRedLantern(ch.abin, { seed: 1100 + Math.floor(Math.random() * 999) }) : createSinestroCorpsman(ch.abin, { seed: 1200 + Math.floor(Math.random() * 999) }));
    if (!rig.ring) { const r = createRing(); (side === 'rage' ? redRing : fearRing)(r); this.attachRing(r, rig); rig.ring = r; }
    rig.root.visible = true;
    const m = bl.fc.add({ rig, ring: rig.ring, side, kind, at: at.clone(), fly: side === 'rage' ? rageFlight : flight });
    if (hold) m.mode = 'hold';
    else m.state = 'fight';
    return m;
  },

  // ---- the chapter
  async bloodlake() {
    const { ui } = this;
    this.takeControl();
    ui.objective(null);
    ui.clock(this.save.info('bloodlake').clock);
    if (!this.bl) {
      ui.loadStart('Part Nine · The lake of blood', [['props', 'Loading Ysmault', 1], ['scene', 'Building the lake of blood', 2], ['shaders', 'Getting the light right', 2]]);
      await this.buildBloodlake((k, x) => ui.loadStage(k, x));
    }
    const bl = this.bl;
    for (const side of ['L', 'R']) this.player.animator.reach(side, null);
    await this.blTransit(bl);
    await this.blArrive(bl);
    await this.blCanyon(bl);
    await this.blCrater(bl);
    await this.blAmbush(bl);
    await this.blTaken(bl);
    await this.blCaptive(bl);
    await this.blEnd(bl);
  },

  // a companion's line (its body language, its mouth)
  blSay(c, key, extra) { return this.perform(c.body, key, [], extra); },

  // The first of `tries` (camera places) that sees each of `at` (points) with nothing fixed between: the dais is ringed by
  // the Reds' posts with dead trees among them, and a camera set by an offset alone stood behind a post or a trunk
  blShot(tries, at, world = null) {
    const w = world ?? this.bl.lake.physics.world, d = V(0, 0, 0), rot = { x: 0, y: 0, z: 0, w: 1 };
    const solid = (c) => c.parent()?.isFixed?.() && !c.isSensor() && c.shapeType() !== RAPIER.ShapeType.HeightField;
    // (a fat line, a ball 0.3 m round, to each point, short of it: what it stands on or hangs from isn't in the way; and
    // nothing within a metre of the camera, where a post filled half the frame though none was between)
    const line = new RAPIER.Ball(0.3), room = new RAPIER.Ball(1.0);
    const clear = (p) => !w.intersectionWithShape(p, rot, room, undefined, undefined, undefined, undefined, solid) && at.every((q) => {
      d.subVectors(q, p);
      const len = d.length();
      if (len < 1.2) return true;
      d.divideScalar(len);
      return !w.castShape(p, rot, d, line, 0, len - 0.9, true, undefined, undefined, undefined, undefined, solid);
    });
    return tries.find(clear) ?? tries[0];
  },

  // Atrocitus from in front of him (`side` +1 his left, -1 his right), `dist` out, his head a little high in the frame
  // (the other side, or nearer, if a post or a tree is in the way)
  blAtroShot(dist = 2.6, side = 1, fov = 36) {
    const atro = this.bl.atro, h = atro.rig.bonePosition('head', V(0, 0, 0)), f = V(Math.sin(atro.yaw), 0, Math.cos(atro.yaw)), r = V(f.z, 0, -f.x);
    const at = (d, s) => h.clone().addScaledVector(f, d).addScaledVector(r, s * d * 0.55).add(V(0, -0.35, 0));
    const body = atro.rig.bonePosition('chest', V(0, 0, 0)), hips = atro.rig.bonePosition('hips', V(0, 0, 0));
    this.director.cut(this.blShot([at(dist, side), at(dist, -side), at(dist * 0.75, side), at(dist * 0.75, -side), at(dist * 1.3, side), at(dist * 1.3, -side)], [h, body, hips]), h.clone().add(V(0, -0.15, 0)), fov);
  },
  // (his light once he's down: a glow round him, not a sun over the frame)
  blAtroDown() { const a = this.bl.atro; a.glow.material.opacity = 0.35; a.glow.scale.setScalar(3.4); a.light.intensity = 10; },

  // ---- 1. The way there: Walker's light round him, the transit
  async blTransit() {
    const { director, player, audio, engine, powers, ui } = this, g = engine.gradeUniforms;
    powers.detach?.();
    if (player.object.parent) player.removeFromPhysics?.();
    this.playerActive = false;
    player.flying = false;
    player.autoAnim = false;
    const o = player.object, hs = new Hyperspace();
    hs.blue = 1;
    hs.streakU.uIntensity.value = 1.5;
    this.show(hs);
    hs.scene.add(o);
    o.rotation.set(1.45, Math.PI, 0, 'YXZ');
    o.position.set(0, 0, 0);
    player.pivot?.quaternion.identity();
    player.animator.play(still(POSES.flyFast, 0.3), 0);
    const anim = onFrame((dt) => player.animator.update(dt));
    player.animator.update(0);
    o.position.sub(player.rig.bonePosition('hips', V(0, 0, 0)));
    hs.anchor.set(0, 0, 0);
    hs.warp = 0.9;
    ui.loadEnd?.();
    audio.burst?.({ buffer: audio.brownBuf, from: 220, to: 70, attack: 0.3, peak: 0.4, dur: 4, wet: 0.4, rate: 0.6 });
    director.cut(V(0.2, 0.62, 2.0), V(0, 0.2, -30), 60);
    director.shake?.(0.08, 3.5);
    g.uFlashColor?.value.setRGB(0.6, 0.85, 1.6);
    g.uFlash.value = 1;
    await ui.fade(0, 0.3);
    await tween(0.5, (k) => (g.uFlash.value = 1 - k), ease.out);
    this.ringSay('ringBl1');
    await tween(2.8, (k) => { hs.warp = 0.9 + 0.1 * k; director.fov = 60 + 8 * Math.min(1, k * 2); }, ease.linear);
    audio.arrive?.();
    g.uFlashColor?.value.setRGB(1.6, 0.4, 0.25);
    await tween(0.7, (k) => { hs.burst = k * k; hs.warp = 1 - k * 0.6; g.uFlash.value = k * k; }, ease.linear);
    anim();
    o.removeFromParent();
    hs.dispose();
  },

  // ---- 2. Down out of the red sky into the canyon's mouth, Walker beside him; he stays, Hal goes on
  async blArrive(bl) {
    const { director, player, engine } = this, g = engine.gradeUniforms, w = bl.walker, wa = bl.warth;
    this.blEnter(bl);
    if (wa) { wa.holder.visible = true; wa.place(WARTH_AT.clone().setY(bloodGround(WARTH_AT.x, WARTH_AT.z)), yawTo(WARTH_AT, LANDING)); wa.yaw = yawTo(WARTH_AT, LANDING); wa.mode = 'stand'; wa.anim.lookAt(() => player.rig.bonePosition('head', _a), 0.5); }
    player.spawn(bl.lake.physics, bl.lake.scene, SKY_IN.clone(), yawTo(SKY_IN, LANDING));
    const hold = this.sgHold(POSES.flyFast, 0);
    w.holder.visible = true;
    w.fly(true);
    const yaw = yawTo(SKY_IN, LANDING), side = V(Math.cos(yaw), 0, -Math.sin(yaw)), fwd = LANDING.clone().sub(SKY_IN).setY(0).normalize();
    const path = (k) => V(0, 0, 0).lerpVectors(SKY_IN, LANDING.clone().add(V(0, 10, 14)), k);
    const flyIn = tween(7.5, (k) => {
      const e = ease.inOut(k), p = path(e), level = 1.2 * (1 - smoothK(Math.max(0, (e - 0.7) / 0.3)));
      player.object.position.copy(p);
      player.object.rotation.set(0, yaw, 0);
      player.pivot?.quaternion.setFromAxisAngle(V(1, 0, 0), level);
      w.holder.position.copy(p).addScaledVector(side, 3.2).addScaledVector(fwd, -1.4).add(V(0, 0.5, 0));
      w.holder.rotation.set(level, yaw, 0, 'YXZ');
    }, ease.linear);
    // alongside the two of them coming down out of the red sky into the canyon's mouth, Walker's light off Hal's
    // shoulder; then from the floor as they come in
    const camAt = () => _a.copy(player.object.position).addScaledVector(side, -7).addScaledVector(fwd, -6).add(V(0, 2.5, 0));
    const lookAt = () => _b.copy(player.object.position).addScaledVector(fwd, 30).add(V(0, -6, 0));
    director.cut(camAt().clone(), lookAt().clone(), 48);
    const ride = onFrame(() => { director.pos.lerp(camAt(), 0.2); director.look.lerp(lookAt(), 0.2); });
    await tween(1.0, (k) => (g.uFlash.value = 1 - k), ease.out);
    await wait(4.2);
    ride();
    director.cut(LANDING.clone().add(V(-6, 1.6, -12)), player.object.position.clone(), 46);
    const watch = onFrame(() => director.look.lerp(_a.copy(player.object.position), 0.15));
    await flyIn;
    watch();
    hold.release(V(0, -2, -3));
    const wFrom = w.holder.position.clone(), wTo = WALKER_AT.clone().add(V(0, w.hips + bloodGround(WALKER_AT.x, WALKER_AT.z), 0));
    w.anim.play(still(POSES.descend, 0.6), 0.5);
    tween(2.2, (k) => { w.holder.position.lerpVectors(wFrom, wTo, ease.inOut(k)); w.holder.rotation.set(0, yawTo(WALKER_AT, LANDING), 0, 'YXZ'); }, ease.linear)
      .then(() => { w.place(WALKER_AT.clone().setY(bloodGround(WALKER_AT.x, WALKER_AT.z)), yawTo(WALKER_AT, LANDING)); w.flying = true; w.fly(false); w.anim.play(still(POSES.land, 0.5), 0.1); wait(0.7).then(() => w.anim.play(w.loco, 0.5)); });
    await this.touchDownAt(LANDING, yawTo(LANDING, V(canyonX(280), 0, 280)), [LANDING.clone().add(V(-5, 2.2, 7)), LANDING.clone().add(V(0, 2, -14)), 46]);
    await wait(0.4);
    w.yaw = yawTo(WALKER_AT, player.position);
    w.place(WALKER_AT.clone().setY(bloodGround(WALKER_AT.x, WALKER_AT.z)), w.yaw);
    w.anim.lookAt(() => player.rig.bonePosition('head', _a), 0.6);
    // Warth, waiting for them: what he's seen from the rim
    if (wa) {
      player.lookAt(() => wa.head(), 0.6);
      await this.qwClose(wa, 1.3, 1);
      await this.blSay(wa, 'warthBl1');
      await this.qwClose(w, 1.0, -1);
      await this.blSay(w, 'walkerBl0');
      await this.qwClose(wa, 1.1, -1);
      await this.blSay(wa, 'warthBl2');
      await this.halClose(1.0, 1);
      await this.say('halBl0');
    }
    player.lookAt(() => w.head(), 0.6);
    await this.qwClose(w, 1.2, 1);
    await this.blSay(w, 'walkerBl1');
    await this.halClose(1.0, 1);
    await this.say('halBl1');
    await this.qwClose(w, 1.0, -1);
    await this.blSay(w, 'walkerBl2');
    await this.halClose(1.0, -1);
    await this.say('halBl2');
    if (wa) { await this.qwClose(wa, 1.0, 1); await this.blSay(wa, 'warthBl3'); }
    await this.qwClose(w, 1.1, 1);
    await this.blSay(w, 'walkerBl3');
    player.lookAt(null);
    w.anim.lookAt(null);
    wa?.anim.lookAt(null);
  },

  // ---- 3. Up the canyon under the Reds' watch: stay under its rim, or they come down
  async blCanyon(bl) {
    const { player, hud, ui, powers } = this, fc = bl.fc;
    // the sentries, circling high over the rim
    bl.watchers = WATCH.map(([z, y, r], i) => {
      const m = this.blSpawn('rage', 'red', V(canyonX(z), y, z), { hold: true });
      m.watch = { z, y, r, a: i * 1.7 };
      m.flyState.k = 0.55;
      return m;
    });
    const circle = onFrame((dt) => {
      for (const m of bl.watchers) {
        if (!m.alive || m.mode !== 'hold') continue;
        const W = m.watch;
        W.a += dt * 0.32;
        const p = _a.set(canyonX(W.z) + Math.sin(W.a) * W.r, W.y + Math.sin(W.a * 2.3) * 2, W.z + Math.cos(W.a) * W.r);
        m.place(p, W.a + Math.PI / 2);
        m.pivot.quaternion.setFromAxisAngle(V(1, 0, 0), 0.55);
      }
    });
    this.giveControl('Find Sinestro');
    powers.choose?.(CONSTRUCTS.findIndex((c) => c.id === 'fist'));
    hud.tutorial({ kicker: 'Ysmault', n: 1, of: 1, title: 'Stay low', html: 'Red Lanterns are circling over the canyon. <b>Keep under its rim</b>: fly or walk too high and they see you, and come down.' });
    wait(10).then(() => hud.tutorial(null));
    wait(4).then(() => this.ringSay('ringBl2'));
    let seen = 0, fighting = null;
    const watch = onFrame((dt) => {
      if (fighting || !player.control) return;
      const inCanyon = player.position.z > CANYON.from - 4;
      const high = inCanyon && player.position.y > SEEN_Y;
      seen = high ? seen + dt : Math.max(0, seen - dt * 2);
      if (high) ui.objective('Too high: they can see you');
      else if (seen === 0) ui.objective('Find Sinestro');
      if (seen < SEEN_TIME) return;
      // two of them, the nearest, down at him
      seen = 0;
      const near = bl.watchers.filter((m) => m.alive && m.mode === 'hold').sort((a, b) => a.pos.distanceTo(player.position) - b.pos.distanceTo(player.position)).slice(0, 2);
      if (!near.length) return;
      fighting = near;
      for (const m of near) { m.mode = 'fight'; m.state = 'fight'; m.pivot.quaternion.identity(); }
      this.audio.growl?.(1.0, 1.6);
      this.bark('halBl4').catch(console.warn);
      ui.objective('Fight them off');
    });
    const beatenNow = () => fighting && fighting.every((m) => !m.alive || m.state === 'down');
    const check = onFrame(() => {
      if (!beatenNow()) return;
      fighting = null;
      ui.objective('Find Sinestro');
      this.sgLine('halBl5', null);
    });
    await waitFor(() => player.position.z < CANYON.from + 6 && !fighting);
    watch(); check(); circle();
    this.takeControl();
    hud.tutorial(null);
    // (the sentries left go back over the rim: out of the crater's scenes)
    for (const m of bl.watchers) if (m.alive) { m.mode = 'hold'; m.place(V(0, -60, 600)); m.holder.visible = false; }
  },

  // ---- 4. The crater: the lake, the battery, the Reds on their posts; Sinestro hung over the blood
  async blCrater(bl) {
    const { ui, director, player, audio } = this, sin = bl.sin, post = bl.lake.sinestroPost;
    // the Reds on the posts round the battery, crouched over the forks
    bl.perched = bl.lake.posts.slice(0, 7).map((p) => {
      const m = this.blSpawn('rage', 'red', p.top, { hold: true });
      m.place(p.top.clone().add(V(0, -m.hips * 0.4, 0)), yawTo(p.top, V(LAKE.x, 0, LAKE.z)));
      m.anim.play(still(POSES.rageHover, 0.4), 0);
      return m;
    });
    this.blHang(sin, post, bl.bands.sin);
    // over the crater's lip: what's in it
    const lip = V(canyonX(CANYON.from), 0, CANYON.from);
    player.lookAt(() => bl.lake.lensAt, 0.6);
    director.cut(lip.clone().add(V(-2, 3.2, 6)), bl.lake.lensAt.clone().add(V(0, -12, 0)), 46);
    director.move(lip.clone().add(V(-1, 6, -2)), bl.lake.lensAt.clone().add(V(0, -14, 0)), 6, ease.inOut, 50);
    audio.growl?.(1.6, 0.4);
    await this.say('halBl6');
    await wait(1.2);
    // Sinestro, close: hung by his wrists from the fork, his head down
    const sh = () => sin.head();
    director.cut(sh().clone().add(V(Math.sin(post.yaw) * 3.2, -0.4, Math.cos(post.yaw) * 3.2)), sh().clone().add(V(0, -0.6, 0)), 38);
    sin.anim.lookAt(() => _b.copy(sin.head()).add(V(Math.sin(post.yaw) * 2, -2, Math.cos(post.yaw) * 2)), 0.7);
    await wait(1.6);
    // Hal down by him on the spit, in front of him
    await ui.fade(1, 0.35);
    const at = post.foot.clone().addScaledVector(post.front, 2.6);
    at.y = bloodGround(at.x, at.z);
    player.place(at, yawTo(at, post.foot));
    player.animator.play(player.loco, 0);
    sin.anim.lookAt(() => player.rig.bonePosition('head', _a), 0.6);
    player.lookAt(() => sin.head(), 0.7);
    director.cut(at.clone().add(V(-post.front.z * 2.4, 1.4, post.front.x * 2.4)).addScaledVector(post.front, 1.5), sin.head().clone().lerp(player.position.clone().setY(at.y + 1.6), 0.4), 42);
    await ui.fade(0, 0.4);
    await this.blSay(sin, 'sinBl1');
    await this.halClose(1.0, 1);
    await this.say('halBl7');
    await this.qwClose(sin, 1.2, 1);
    await this.blSay(sin, 'sinBl2');
    await this.halClose(1.0, -1);
    await this.say('halBl8');
    await this.qwClose(sin, 1.2, -1);
    await this.blSay(sin, 'sinBl3');
    await this.halClose(0.9, 1);
    await this.say('halBl9');
    // his ring hand up at the bands: and something moves in the blood behind him
    player.animator.reach('R', () => post.tipR.clone().lerp(sin.rig.bonePosition('hand_R', _a), 0.5), { rate: 4 });
    audio.water?.(0.08);
    await wait(0.7);
    await this.qwClose(sin, 0.9, 1);
    await this.blSay(sin, 'sinBl4', { skip: false });
    player.animator.reach('R', null);
  },

  // Someone hung on a post: his back to its trunk, the wrists at the fork's arms' ends, the arms all but straight (his
  // weight on them), the legs hanging; the bands on (`c` a companion, or the player when `c` is null). The height is
  // worked out from his own arms: hung too high his elbows bent out to the tips; too low, against a fat trunk, his legs
  // were inside it.
  blHang(c, post, bands) {
    const rig = c ? c.rig : this.player.rig, anim = c ? c.anim : this.player.animator, s = rig.root.scale.y, R = rig.restPos;
    const arm = (R.upperArm_L.distanceTo(R.foreArm_L) + R.foreArm_L.distanceTo(R.hand_L)) * s;
    const sh = R.upperArm_L.clone().multiplyScalar(s);
    const tipY = (post.tipL.y + post.tipR.y) / 2, out = post.out + Math.max(0, -sh.z);
    const across = post.side - Math.abs(sh.x), back = out + sh.z - post.fwd;
    const up = Math.sqrt(Math.max(0.01, (arm * 0.96) ** 2 - across * across - back * back));
    const foot = post.foot.clone().addScaledVector(post.front, out).setY(tipY - up - sh.y);
    if (c) {
      c.mode = 'script';
      c.holder.visible = true;
      c.place(foot, post.yaw);
      c.yaw = post.yaw;
    } else {
      this.playerActive = false;
      this.player.autoAnim = false;
      this.player.object.position.copy(foot);
      this.player.object.rotation.set(0, post.yaw, 0);
      this.player.yaw = post.yaw; // (his facing too: the close-ups go by it, and with the old one they were behind the post)
      this.player.yawTarget = undefined;
      this.player.pivot?.quaternion.identity();
      // (nothing else runs his animator while the story holds him: the IK onto the fork with it)
      this.bl.hangAnim?.();
      this.bl.hangAnim = onFrame((dt) => this.player.animator.update(dt));
    }
    anim.play(still(POSES.hang, 0.4), 0.3);
    // (the elbows a little down and back: arms that hang from the wrists)
    anim.reach('L', () => post.tipL, { rate: 5, pole: V(0, -1, -0.6) });
    anim.reach('R', () => post.tipR, { rate: 5, pole: V(0, -1, -0.6) });
    if (c) { c.body.hold?.('L', true); c.body.hold?.('R', true); }
    for (const b of bands) { b.visible = true; b.userData.set?.('uForm', 1); }
  },
  // Hal hung on his post, close: from a little below his face, up past it at the sky (level, the Reds' posts round the
  // battery stood behind his head)
  blHungClose(duration = 1.0, side = 1) {
    const h = this.player.rig.bonePosition('head', V(0, 0, 0)), yaw = this.player.yaw, f = V(Math.sin(yaw), 0, Math.cos(yaw)), r = V(f.z, 0, -f.x);
    return this.director.move(h.clone().addScaledVector(f, 1.9).addScaledVector(r, -0.5 * side).add(V(0, -0.75, 0)), h.clone().add(V(0, -0.05, 0)), duration, ease.inOut, 36);
  },
  // (down off the post: his animator his own again)
  blUnhang() { this.bl.hangAnim?.(); this.bl.hangAnim = null; },

  // ---- 5. Out of the blood: the Reds round him; he can't win this
  async blAmbush(bl) {
    const { director, player, powers, audio, ui, engine } = this, fc = bl.fc;
    const c = V(LAKE.x, LAKE.y, LAKE.z);
    // they rise out of it, blood running off them
    const risen = RISE.slice(0, 3).map((off) => {
      const at = c.clone().add(off).setY(LAKE.y - 2.4);
      const m = this.blSpawn('rage', 'red', at, { hold: true });
      m.anim.play(still(POSES.rageHover, 0.3), 0);
      return m;
    });
    director.cut(player.position.clone().add(V(4, 2.2, 5)), c.clone().add(RISE[0]).add(V(0, 1.5, 0)), 46);
    audio.growl?.(1.2, 1.8);
    await tween(1.4, (k) => {
      for (const m of risen) {
        const p = m.pos.clone();
        p.y = LAKE.y - 2.4 + 4.2 * ease.out(k);
        m.place(p, yawTo(p, player.position));
        if (Math.random() < 0.6) bl.blood.emit(3, (q, v) => { q[0] = p.x + (Math.random() - 0.5) * 0.6; q[1] = p.y + 1 + Math.random(); q[2] = p.z + (Math.random() - 0.5) * 0.6; v[0] = (Math.random() - 0.5) * 0.6; v[1] = Math.random() * 0.5; v[2] = (Math.random() - 0.5) * 0.6; }, { life: 1.0, size: [0.06, 0.04], color: [[0.5, 0.02, 0.01, 1], [0.25, 0.01, 0.005, 0]] });
      }
    }, ease.linear);
    for (const m of risen) { m.mode = 'fight'; m.state = 'fight'; }
    // and the ones on the posts come down
    for (const m of bl.perched.slice(0, 2)) { m.mode = 'fight'; m.state = 'fight'; }
    this.giveControl('Fight off the Red Lanterns');
    this.bark('halBl10').catch(console.warn);
    // (he can't be beaten here: what's coming takes him; nor can he win it)
    const floor = onFrame(() => { if (powers.health < 18) powers.health = 18; });
    let t = 0;
    const clock = onFrame((dt) => (t += dt));
    fc.onHurtHal = () => { if (Math.random() < 0.15) this.sgLine('halBl11', null); };
    // a second wave out of the blood as the first thins
    await waitFor(() => fc.alive.filter((m) => m.state !== 'down').length <= 3 || t > 22);
    for (const off of RISE.slice(3)) { await wait(0.6); this.blSpawn('rage', 'red', c.clone().add(off).setY(1.2)); }
    await waitFor(() => t > 36 || powers.health < 30);
    clock();
    fc.onHurtHal = null;
    this.takeControl();
    floor();
    ui.objective(null);
  },

  // ---- 6. Atrocitus: his word, his blood in Hal's light, and Hal hung beside Sinestro
  async blTaken(bl) {
    const { director, player, powers, audio, engine, ui } = this, g = engine.gradeUniforms, atro = bl.atro, fc = bl.fc;
    // the Reds held off him, round him
    for (const m of fc.members) if (m.alive && m.side === 'rage') { m.endAction(); m.mode = 'hold'; } // (its attack ended: a spew's stream was left on in the air)
    // Hal down out of the fight onto his feet on the dais, between his post (where he'll be hung) and the battery, to one
    // side, facing it: the ring brings him there from wherever the fight left him (he hung in the air in one pose through
    // the whole talk before; set down where he was, the spit's post and Sinestro stood in the shots, or the blood)
    powers.holster();
    const lens = bl.lake.lensAt, hpost = bl.lake.halPost, aside = V(hpost.front.z, 0, -hpost.front.x);
    const land = this.blDry(hpost.foot.clone().addScaledVector(hpost.front, -5).addScaledVector(aside, 3.5));
    if (player.flying || !player.grounded || player.position.distanceTo(land) > 3) {
      // (from beside his way down, three fifths along it: the glide turns the camera after him)
      const way = _b.subVectors(land, player.position).setY(0), mid = player.position.clone().lerp(land, 0.6);
      if (way.lengthSq() < 1) way.copy(hpost.front);
      way.normalize();
      const n = V(way.z, 0, -way.x), beside = (sd, r) => mid.clone().addScaledVector(n, sd * r).setY(Math.max(land.y, bloodGround(mid.x, mid.z)) + 1.8);
      const cam = this.blShot([beside(1, 11), beside(-1, 11), beside(1, 7), beside(-1, 7)], [land.clone().add(V(0, 1.2, 0)), mid.clone()]);
      await this.glideTo(land, yawTo(land, lens), [cam, mid.clone(), 50]);
    } else {
      this.playerActive = true;
      player.autoAnim = true;
      player.animator.play(player.loco, 0.4);
    }
    const hp = player.position.clone();
    // down off the battery's crown at him
    const from = lens.clone().add(V(0, 22, 0)), stopAt = hp.clone().addScaledVector(_a.subVectors(lens, hp).setY(0).normalize(), 4.2);
    stopAt.y = bloodGround(stopAt.x, stopAt.z);
    atro.holder.visible = true;
    atro.place(from, yawTo(from, hp));
    atro.state.k = 1;
    atro.glow.material.opacity = 1;
    atro.light.intensity = 40;
    atro.anim.lookAt(() => player.rig.bonePosition('head', _h), 0.7);
    player.turnTo(yawTo(hp, stopAt), 4);
    player.lookAt(() => atro.rig.bonePosition('head', _h), 0.6);
    // (from behind Hal's shoulder, up at him coming down off the battery)
    const back = _b.subVectors(hp, stopAt).setY(0).normalize().clone(), halHead = () => player.rig.bonePosition('head', _h);
    // (over his shoulder, up at him on the battery's crown; then the two of them side on as he comes down before Hal)
    const over = (sd) => hp.clone().addScaledVector(back, 1.5).add(V(-back.z * 0.7 * sd, 1.8, back.x * 0.7 * sd));
    director.cut(this.blShot([over(1), over(-1)], [from.clone()]), from.clone(), 50);
    const meet = stopAt.clone().lerp(hp, 0.5), across0 = V(-back.z, 0, back.x);
    const twoOn = (sd, d) => meet.clone().addScaledVector(across0, sd * d).add(V(0, 1.7, 0));
    const twoAt = this.blShot([twoOn(1, 7.5), twoOn(-1, 7.5), twoOn(1, 5.5), twoOn(-1, 5.5)], [hp.clone().add(V(0, 1.4, 0)), stopAt.clone().add(V(0, 1.8, 0))]);
    let cut = false;
    audio.riser?.(2.4, 0.3);
    await tween(2.4, (k) => {
      const e = ease.out(k);
      atro.holder.position.lerpVectors(from, stopAt, e);
      atro.state.k = 1 - e * 0.85;
      atro.pivot.rotation.x = 1.1 * (1 - e);
      if (!cut) director.look.lerp(_a.copy(atro.holder.position).add(V(0, 1.5, 0)), 0.25);
      if (k > 0.5 && !cut) { cut = true; director.cut(twoAt, meet.clone().add(V(0, 1.6, 0)), 46); }
    }, ease.linear);
    atro.place(stopAt, yawTo(stopAt, hp));
    atro.pivot.rotation.x = 0;
    this.blAtroDown();
    this.blAtroShot(2.8, 1);
    await this.sayAs(atro.rig, 'atroBl1');
    await this.halClose(1.0, 1);
    await this.say('halBl12');
    this.blAtroShot(2.4, -1, 34);
    await this.sayAs(atro.rig, 'atroBl2');
    // his blood in Hal's face: the light drowned (the two of them side on, wide enough for where it throws him)
    let throwBy = 4.5;
    for (const q = V(0, 0, 0); throwBy > 1.5; throwBy -= 0.5) { q.copy(hp).addScaledVector(back, throwBy); if (bloodGround(q.x, q.z) > LAKE.y + 0.2) break; }
    const thrown = hp.clone().addScaledVector(back, throwBy), mid = stopAt.clone().lerp(thrown, 0.5), across = V(-back.z, 0, back.x);
    const sideOn = (s, d) => mid.clone().addScaledVector(across, s * d).add(V(0, 1.9, 0));
    const seen = [stopAt.clone().add(V(0, 1.8, 0)), hp.clone().add(V(0, 1.3, 0)), thrown.clone().add(V(0, 0.8, 0))];
    director.cut(this.blShot([sideOn(1, 9), sideOn(-1, 9), sideOn(1, 7), sideOn(-1, 7), sideOn(1, 5.5), sideOn(-1, 5.5)], seen), mid.clone().add(V(0, 1.1, 0)), 50);
    const sp = this.blAtroSpew(bl, () => player.rig.bonePosition('chest', _h), 1.1);
    g.uFlashColor.value.setRGB(1.6, 0.12, 0.05);
    await tween(0.5, (k) => (g.uFlash.value = k * 0.7), ease.in);
    powers.health = Math.max(8, powers.health * 0.3);
    powers.setCharge(2);
    this.rmDim(this.suit, 0.15);
    audio.hurt?.();
    director.shake?.(0.5, 0.8);
    player.lookAt(null);
    // thrown back by it, down onto one knee (the story holds his body for the blow)
    const hold = this.sgHold(POSES.flail, 0.2);
    const p0 = player.object.position.clone(), p1 = thrown.clone();
    p1.y = Math.max(bloodGround(p1.x, p1.z), LAKE.y - 0.3);
    tween(1.0, (k) => { player.object.position.lerpVectors(p0, p1, ease.out(k)); player.object.position.y = p0.y + (p1.y - p0.y) * k + Math.sin(k * Math.PI) * 1.2; }, ease.linear)
      .then(() => player.animator.play(still(POSES.kneel, 0.6), 0.25));
    await tween(0.9, (k) => (g.uFlash.value = 0.7 * (1 - k)), ease.out);
    await sp;
    this.ringSay('ringBl3');
    await ui.fade(1, 0.9);
    hold.stop();
    // (the Reds back to their posts and out of the way)
    for (const m of fc.members) if (m.side === 'rage' && !bl.perched.includes(m) && !bl.watchers?.includes(m)) { m.alive = false; if (m.tg) { m.tg.alive = false; this.powers.removeTarget(m.tg); } m.gone = true; }
    for (const m of bl.perched) if (m.alive) { const p = bl.lake.posts[bl.perched.indexOf(m)]; m.mode = 'hold'; m.place(p.top.clone().add(V(0, -m.hips * 0.4, 0)), yawTo(p.top, V(LAKE.x, 0, LAKE.z))); m.anim.play(still(POSES.rageHover, 0.4), 0); }
  },

  // Dry ground under or near a point: where it is if that's out of the blood, else out from the lake's middle toward the
  // shore, clear of the posts and the battery
  blDry(p) {
    const at = V(p.x, 0, p.z), dir = V(p.x - LAKE.x, 0, p.z - LAKE.z);
    if (dir.lengthSq() < 1) dir.set(0, 0, 1);
    dir.normalize();
    for (let i = 0; i < 90; i++, at.addScaledVector(dir, 1)) {
      const y = bloodGround(at.x, at.z);
      if (y < LAKE.y + 0.3 || Math.hypot(at.x - BATTERY_AT.x, at.z - BATTERY_AT.z) < 16) continue;
      if (this.bl.lake.posts.some((q) => Math.hypot(q.foot.x - at.x, q.foot.z - at.z) < 2.5)) continue;
      return at.setY(y);
    }
    return V(p.x, bloodGround(p.x, p.z), p.z);
  },

  // Atrocitus's blood at a point, out of his mouth (the convoy's, in this battle)
  blAtroSpew(bl, at, dur) {
    const fc = bl.fc, atro = bl.atro, from = V(0, 0, 0), dir = V(0, 0, 0);
    this.audio.spew?.(dur, 0.7);
    this.audio.growl?.(0.5, 0.7);
    let t = 0;
    return new Promise((done) => {
      const stop = onFrame((dt) => {
        t += dt;
        atro.rig.bonePosition('head', from);
        from.add(_a.set(Math.sin(atro.yaw) * 0.16, -0.08, Math.cos(atro.yaw) * 0.16));
        dir.subVectors(at(), from).normalize();
        fc.spewFx(from, dir, dt, 1.5);
        fc.streamFor(atro).show(from, dir, Math.min(18, _b.subVectors(at(), from).length() + 0.5), Math.min(1, t * 6) * (1 - Math.max(0, (t - dur + 0.2) / 0.2)), 1.3);
        if (t >= dur) { stop(); fc.streamFor(atro).visible = false; done(); }
      });
    });
  },

  // ---- 7. Hung beside him: Atrocitus's gift to Laira; she knows him, for a moment; and the sky tears open
  async blCaptive(bl) {
    const { ui, director, player, audio, engine } = this, atro = bl.atro, laira = bl.laira, sin = bl.sin, hp = bl.lake.halPost;
    this.blHang(null, hp, bl.bands.hal);
    player.lookAt(() => atro.rig.bonePosition('head', _h), 0.5);
    const halHead = () => player.rig.bonePosition('head', _a);
    sin.anim.lookAt(halHead, 0.5);
    // Atrocitus before the two posts, the battery behind him
    const mid = hp.foot.clone().lerp(bl.lake.sinestroPost.foot, 0.5);
    const aAt = (bl.aAt = hp.foot.clone().addScaledVector(hp.front, 5.4).add(V(hp.front.z * 3, 0, -hp.front.x * 3)));
    aAt.y = bloodGround(aAt.x, aAt.z);
    atro.holder.visible = true;
    atro.place(aAt, yawTo(aAt, hp.foot));
    atro.state.k = 0.1;
    atro.anim.play(still(POSES.stand, 0.4), 0);
    atro.anim.lookAt(halHead, 0.6);
    this.blAtroDown();
    // (the lights back: hung, his suit's light low)
    director.cut(hp.foot.clone().addScaledVector(hp.front, 4.5).add(V(-3, 2.6, 0)), hp.foot.clone().add(V(0, 2.6, 0)), 44);
    await ui.fade(0, 1.2);
    await wait(0.6);
    this.blAtroShot(2.8, 1);
    await this.sayAs(atro.rig, 'atroBl3');
    // Sinestro, from his post
    director.cut(sin.head().clone().addScaledVector(bl.lake.sinestroPost.front, 2.4).add(V(0, -0.2, 0)), sin.head().clone(), 34);
    await this.blSay(sin, 'sinBl5');
    // Laira, called down out of the red sky as he says it: him up at her; then her, down onto the shore before Hal's post,
    // on her feet (she hung over it hunched in a Red's flight before, her arms out like claws)
    // (3.4 m out before him: nearer, the close-ups on her had his post filling half the frame)
    const lTo = hp.foot.clone().addScaledVector(hp.front, 3.4), lFrom = lTo.clone().addScaledVector(hp.front, 22).add(V(-hp.front.z * 8, 28, hp.front.x * 8));
    lTo.y = bloodGround(lTo.x, lTo.z);
    laira.holder.visible = true;
    laira.mode = 'script';
    laira.flying = true;
    laira.anim.play(still(POSES.rageHover, 0.4), 0);
    laira.place(lFrom, yawTo(lFrom, lTo));
    atro.anim.lookAt(() => laira.head(), 0.6);
    this.blAtroShot(2.8, -1, 38);
    const call = this.sayAs(atro.rig, 'atroBl4');
    audio.whoosh?.(1.0, 0.6);
    let upright = false;
    const dive = tween(3.2, (k) => {
      laira.holder.position.lerpVectors(lFrom, lTo, ease.inOut(k)).y += laira.hips;
      laira.holder.rotation.set(0.9 * (1 - smoothK(Math.min(1, Math.max(0, (k - 0.5) / 0.35)))), yawTo(lFrom, lTo), 0, 'YXZ');
      if (k > 0.55 && !upright) { upright = true; laira.anim.play(still(POSES.descend, 0.5), 0.45); }
    }, ease.linear);
    await wait(1.6);
    // (low on the lake's side of her, on the side away from Atrocitus: her coming down before Hal hung on his)
    const across = V(hp.front.z, 0, -hp.front.x);
    if (across.dot(_b.subVectors(aAt, lTo)) > 0) across.negate();
    // (still, low on the lake's side of where she comes down, Hal hung beyond it: she drops into the frame)
    const below = (f, s) => lTo.clone().addScaledVector(hp.front, f).addScaledVector(across, s).add(V(0, 1.1, 0));
    director.cut(this.blShot([below(5.2, 2.6), below(6.5, 1.2), below(4.4, 3.4), below(5.2, -2.6)], [lTo.clone().add(V(0, 1.2, 0)), hp.foot.clone().add(V(0, 2.4, 0))]), lTo.clone().lerp(hp.foot, 0.3).add(V(0, 1.9, 0)), 50);
    await dive;
    laira.place(lTo, yawTo(lTo, hp.foot));
    laira.flying = false;
    laira.mode = 'stand';
    laira.anim.play(still(POSES.land, 0.5), 0.12);
    wait(0.6).then(() => laira.anim.play(laira.loco, 0.5));
    this.audio.land?.(0.5);
    await call;
    laira.yaw = yawTo(lTo, hp.foot);
    laira.anim.lookAt(halHead, 0.7);
    player.lookAt(() => laira.head(), 0.7);
    this.blAtroShot(2.6, -1, 34);
    await this.sayAs(atro.rig, 'atroBl5');
    // her before him: he says her name
    await this.qwClose(laira, 1.2, 1);
    await this.blHungClose(1.0, 1);
    await this.say('halBl13');
    await this.qwClose(laira, 1.0, -1);
    await this.blSay(laira, 'lairaBl1');
    await this.blHungClose(1.0, -1);
    await this.say('halBl14');
    // the blood gathering in her mouth
    await this.qwClose(laira, 0.9, 1);
    await this.blSay(laira, 'lairaBl2');
    laira.rig.u.uJaw && (laira.rig.u.uJaw.value = 0.6);
    audio.growl?.(1.0, 1.4);
    await wait(0.6);
    // and the sky over the lake tears open: theirs
    audio.rift?.(true);
    bl.rifts = RIFTS.map((r, i) => { const rift = this.openRift(bl.lake, V(LAKE.x, 0, LAKE.z).add(r), 9 + (i % 2) * 3, 1.5, { palette: 'antimatter' }); tween(1.4 + i * 0.25, (k) => (rift.open = ease.out(k))); return rift; });
    laira.rig.u.uJaw && (laira.rig.u.uJaw.value = 0);
    laira.anim.lookAt(() => V(LAKE.x, 40, LAKE.z), 0.7);
    atro.anim.lookAt(() => V(LAKE.x, 40, LAKE.z), 0.7);
    player.lookAt(() => V(LAKE.x, 40, LAKE.z), 0.7);
    // (from low on the shore by Atrocitus, clear of the posts, up at the sky over the lake)
    const low = aAt.clone().add(V(-6, 1.4, 4));
    director.cut(low, V(LAKE.x, 30, LAKE.z - 8), 58);
    await this.blSay(sin, 'sinBl6', { skip: false });
    // the Sinestro Corps through them, down over the lake at the Reds on their posts
    const scs = [];
    for (const [i, r] of RIFTS.entries()) {
      await wait(0.35);
      const m = this.blSpawn('fear', 'fighter', V(LAKE.x, 0, LAKE.z).add(r), { hold: true });
      const p0 = m.pos.clone(), p1 = V(LAKE.x + (i - 1) * 9, 12 + i * 2, LAKE.z - 22);
      m.flyState.k = 0.9;
      tween(1.8, (k) => { m.place(_b.lerpVectors(p0, p1, ease.out(k)), yawTo(p0, bl.lake.lensAt)); m.pivot.quaternion.setFromAxisAngle(V(1, 0, 0), 1.0 * (1 - k)); }, ease.linear);
      scs.push(m);
    }
    bl.scs = scs;
    const follow = onFrame(() => { const c = scs.reduce((a, m) => a.add(m.pos), V(0, 0, 0)).multiplyScalar(1 / scs.length); director.look.lerp(c, 0.08); });
    await wait(1.6);
    follow();
    await this.say('scBl1', { skip: false });
    this.blAtroShot(3.0, 1, 40);
    await this.sayAs(atro.rig, 'atroBl6');
  },

  // ---- 8. On into the red ring (story/Redring.js), everyone where this leaves them (`bl.captive`)
  async blEnd(bl) {
    bl.captive = true;
  },
};

// (a slow-in for the flight's pitch: level by the time they're low)
function smoothK(x) { return x * x * (3 - 2 * x); }
void clamp; void BATTERY_AT; void SINESTRO_POST; void HAL_POST;
