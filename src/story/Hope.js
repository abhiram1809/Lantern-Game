import * as THREE from 'three';
import { wait, waitFor, tween, ease, onFrame, clamp } from '../engine/Time.js';
import { createRing, createCharacter } from '../characters/Characters.js';
import { still, POSES } from '../characters/Poses.js';
import { constructMesh, constructInfo } from '../powers/Constructs.js';
import { Particles } from '../fx/Particles.js';
import { glowTexture } from '../fx/Textures.js';
import { createShaft } from '../fx/GreenLight.js';
import { loadProps } from '../props/Props.js';
import { blueRing } from './Exile.js';
import { GAN_AT, SAYD_AT } from './Odym.js';
import { ODYM_PROPS, TERRACE, LANDING, odymGround } from '../scenes/Odym.js';
import { LANE_PROPS } from '../scenes/Lane.js';
import { Hyperspace } from '../scenes/Hyperspace.js';
import { HALL, HALL_PILLARS } from '../scenes/Hall.js';

// Part Nine's blue ring (`hope`), mixed into the part's story (story/Rage.js), the last chapter of its first act. The comics'
// (Green Lantern vol. 4 #38-39): the Blue Lanterns and Hal back on Odym; the blue ring won't come off his hand, and it gets
// in the way of his green one; they can't take it off him either, and Walker will need a new one; Ganthet tells Walker
// that the light said Hal would lead them, not be one of them, and to go on finding the rest, and tells Hal it comes off
// when he's used it, when he hopes for something; Hal goes to Oa, and the Guardians can't take it off him. The ring
// asking him what he hopes for is the comics' too (Agent Orange, #41-42). Ours: Walker carried in Warth's light, the wall
// that comes apart in blue, Hal's will lighting the ring Ganthet and Sayd make for Walker (Ganthet's word in the comics
// is that Hal's will could charge every ring of theirs), his answers to the ring, the words, Kilowog.
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const yawTo = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
const onGround = (p) => p.clone().setY(odymGround(p.x, p.z));
const _a = V(0, 0, 0), _b = V(0, 0, 0), _h = V(0, 0, 0), _g = V(0, 0, 0), _r = V(0, 0, 0);
const BLUE = { color: new THREE.Color(0.06, 0.25, 0.8), rim: new THREE.Color(0.4, 0.75, 1.6) };
const blueLight = (g) => { for (const u of [g.userData.u, g.userData.ou].filter(Boolean)) { u.uColor.value.copy(BLUE.color); u.uRim.value.copy(BLUE.rim); } return g; };
const SPARK_BLUE = [[0.6, 1.2, 2.6, 1], [0.05, 0.15, 0.6, 0]], SPARK_GREEN = [[0.6, 2.0, 0.9, 1], [0.05, 0.4, 0.15, 0]];
// on the plateau (scenes/Odym.js): where they stand to Ganthet and Sayd; where Hal makes his wall, out over the terrace
// with the others behind him; where Walker's new ring hangs before the lantern; where they come in from over the clouds
const MID = GAN_AT.clone().lerp(SAYD_AT, 0.5);
const HAL_AT = TERRACE.clone().add(V(0.1, 0, -1.2)), WALKER_AT = TERRACE.clone().add(V(2.6, 0, 0.2)), WARTH_AT = TERRACE.clone().add(V(-3.3, 0, 0.4));
const TRY_AT = TERRACE.clone().add(V(0, 0, 2.5)), TRY_W = TERRACE.clone().add(V(3.4, 0, -2.6)), TRY_WA = TERRACE.clone().add(V(-3.8, 0, -2.4));
const FORGE = TERRACE.clone().add(V(-3.0, 3.8, -8.6)); // (west of the lantern's middle and low: Odym's sun is high in the north-east)
const SKY_IN = V(46, 78, 250);
// in the Hall (scenes/Hall.js): Hal on the floor before the eldest; Kilowog at its south edge, waiting
const ELDER_AT = V(HALL_PILLARS[3].x, HALL.y, HALL_PILLARS[3].z);
const HALL_AT = V(HALL.x + 0.3, HALL.y, HALL.z + 4.4), KW_END = V(HALL.x + 1.8, HALL.y, HALL.z + 13.6);

export const HopeChapter = {
  // ---- the set: Odym (story/Odym.js's, with Walker, Sayd and Ganthet), Brother Warth there, the light Walker rides in,
  // his new ring, the beam; Oa and the Guardians in their Hall (story/Corps.js), their light on Hal's hand
  async buildHope(stage) {
    stage('props', 0);
    await loadProps([...ODYM_PROPS, ...LANE_PROPS], (k) => stage('props', k));
    stage('scene', 0);
    this.odFor();
    stage('scene', 1);
    stage('oa', 0);
    this.setupOa();
    this.addGuardians();
    stage('oa', 0.7);
    this.hpFor();
    stage('oa', 1);
    await this.warmUp(this.od.odym.scene, null, [this.od.odym.scene], (k) => stage('shaders', k * 0.6));
    await this.warmUp(this.oa.scene, null, [this.oa.scene], (k) => stage('shaders', 0.6 + k * 0.4));
  },

  hpFor() {
    if (this.hp) return this.hp;
    const od = this.odFor(), ch = this.assets.characters, engine = this.engine, odym = od.odym;
    this.setupOa();
    this.addGuardians();
    const oa = this.oa;
    const hp = (this.hp = { od });
    // Brother Warth (his ring's on his scan): upright in the air, his arms down
    if (ch.warth) {
      const wa = this.companion(odym, createCharacter(ch.warth, { glow: 0, roughMin: 0.4 }), { spread: 0.08, adduct: 0.04, look: 0.75, groundStance: true, active: () => this.odActive });
      wa.fly = (on) => { if (on === wa.flying) return; wa.flying = on; wa.anim.play(on ? still(POSES.hover, 0.3) : wa.loco, on ? 0.5 : 0.6); };
      wa.mode = 'script';
      wa.holder.visible = false;
      hp.warth = wa;
    }
    // Walker's ring is on Hal's hand (story/Redring.js): the one his figure here wears waits for the new one
    hp.wRing = od.walker.rig.bones.hand_R.children.find((o) => o.userData.materials);
    // the bubble of Warth's light he rides in, ringless
    hp.bubble = blueLight(constructMesh(new THREE.SphereGeometry(1.25, 40, 24), { uPattern: 1, uScale: 0.25, outline: 0.016 }));
    hp.bubble.userData.set('uOpacity', 0.36);
    hp.bubble.visible = false;
    // Walker's new ring: a hoop of light before the lantern, then the ring itself; its glow
    hp.hoop = blueLight(constructMesh(new THREE.TorusGeometry(0.55, 0.065, 12, 64), { uPattern: 0, outline: 0.016 }));
    hp.hoop.visible = false;
    hp.newRing = blueRing(createRing());
    hp.newRing.visible = false;
    const tex = glowTexture('rgba(255,255,255,1)', 'rgba(90,150,255,0.35)');
    hp.glow = glowSprite(tex);
    // Hal's will out of his ring, and the sparks of both lights
    hp.beam = shaft(odym.scene, new THREE.Color(0.3, 1.5, 0.6), 0.05, 0.1);
    hp.sBeam = shaft(odym.scene, new THREE.Color(0.35, 0.75, 1.6), 0.012, 0.025); // (Sayd's, onto it)
    hp.sparks = new Particles(900, { additive: true, drag: 0.9, turbulence: 0.6 });
    odym.scene.add(hp.bubble, hp.hoop, hp.newRing, hp.glow, hp.sparks.points);
    odym.updaters.push((dt, t) => {
      if (!this.odActive) return;
      for (const c of [hp.bubble, hp.hoop]) if (c.visible) c.userData.set('uTime', engine.time);
      hp.beam.m.userData.uniforms.uTime.value = engine.time;
      hp.sparks.update(dt, t, engine.camera, engine.renderer);
    });
    // in the Hall: a beam of the Guardians' light from each of them onto his hand, the blue's answer at it
    hp.gBeams = this.guardians.map(() => shaft(oa.scene, new THREE.Color(0.3, 1.5, 0.6), 0.05, 0.03));
    hp.blaze = glowSprite(tex);
    hp.oaSparks = new Particles(700, { additive: true, drag: 0.85, turbulence: 0.5 });
    oa.scene.add(hp.blaze, hp.oaSparks.points);
    oa.updaters.push((dt, t) => {
      if (!this.hpOa) return;
      for (const b of hp.gBeams) b.m.userData.uniforms.uTime.value = engine.time;
      hp.oaSparks.update(dt, t, engine.camera, engine.renderer);
    });
    return hp;
  },

  // The blue ring on his hand beside the green (his suit's, or `rig`: his clothes, the flight suit): the one Walker put
  // there, played on from the red ring, or the same made again from a later checkpoint; moved to whichever body he's in
  hpBlue(rig = this.suit) {
    this.blueOn ??= this.bl?.walkerRing ?? blueRing(createRing());
    if (inside(this.blueOn, rig.root)) return this.blueOn;
    this.blueOn.removeFromParent();
    this.attachRing(this.blueOn, rig);
    this.blueOn.position.multiplyScalar(0.8); // (a little further down his finger than the green)
    return this.blueOn;
  },

  // ---- the chapter
  async hope() {
    const { ui } = this;
    this.takeControl();
    ui.objective(null);
    ui.clock(this.save.info('hope').clock);
    if (!this.hp) {
      ui.loadStart('Part Nine · The blue ring', [['props', 'Loading Odym', 1], ['scene', 'Building Odym', 2], ['oa', 'Building Oa and the Hall', 2], ['shaders', 'Getting the light right', 3]]);
      await this.buildHope((k, x) => ui.loadStage(k, x));
    }
    const hp = this.hp;
    this.blActive = false;
    this.bl?.rr?.removeFromParent(); // (the red ring that burst off his hand on Ysmault, played on from there)
    for (const side of ['L', 'R']) this.player.animator.reach(side, null);
    await this.hpArrive(hp);
    await this.hpOff(hp);
    await this.hpTry(hp, false);
    await this.hpForge(hp);
    await this.hpTry(hp, true);
    await this.hpWord(hp);
    await this.hpLeave(hp);
    await this.hpHall(hp);
    await this.hpEnd(hp);
  },

  // Everyone in their places on the terrace: to Ganthet and Sayd (`talk`), or Hal out over it with the rest behind (`try`)
  hpPlace(hp, how) {
    const { player } = this, od = hp.od, w = od.walker, wa = hp.warth, sayd = od.sayd, gan = od.gan;
    const tr = how === 'try', h = onGround(tr ? TRY_AT : HAL_AT), face = tr ? h : MID;
    player.place(h, tr ? yawTo(h, LANDING) : yawTo(h, MID));
    for (const [c, p] of [[w, tr ? TRY_W : WALKER_AT], [wa, tr ? TRY_WA : WARTH_AT]]) {
      if (!c) continue;
      const q = onGround(p);
      c.walk = (c.walk ?? 0) + 1;
      c.flying = true;
      c.fly(false);
      c.mode = 'stand';
      c.holder.visible = true;
      c.place(q, yawTo(q, face));
    }
    w.glow = 0;
    sayd.walk = (sayd.walk ?? 0) + 1;
    sayd.mode = 'stand';
    sayd.place(SAYD_AT, yawTo(SAYD_AT, h));
    gan.root.position.copy(GAN_AT);
    gan.root.rotation.y = yawTo(GAN_AT, h);
  },

  // their heads to whoever's speaking (`who`: a companion, 'gan', or null for Hal), the speaker's to Hal; Hal's to the
  // speaker, or Ganthet (or `him`)
  hpLooks(hp, who = null, him = undefined) {
    const { player } = this, od = hp.od;
    const halHead = () => player.rig.bonePosition('head', _h), ganHead = () => od.gan.bonePosition('head', _g);
    const at = who === 'gan' ? ganHead : who ? () => who.head() : halHead;
    od.gan.anim.lookAt(who === 'gan' ? halHead : at, 0.6);
    for (const c of [od.sayd, od.walker, hp.warth]) c?.anim.lookAt(c === who ? halHead : at, 0.55);
    player.lookAt(him !== undefined ? him : who ? at : ganHead, 0.6);
  },

  // ---- 1. In over the clouds: Hal, and Warth with Walker in his light; down to the terrace by the lantern
  async hpArrive(hp) {
    const { ui, director, player, powers, engine } = this, g = engine.gradeUniforms, od = hp.od, w = od.walker, wa = hp.warth;
    this.odEnter(od);
    this.rmDim?.(this.suit, 1);
    this.hpBlue();
    if (hp.wRing) hp.wRing.visible = false;
    Object.assign(powers.enabled, { hud: true, constructs: false, flight: true });
    powers.setCharge(100);
    powers.health = powers.maxHealth ?? 100;
    g.uFlash.value = 0;
    // Ganthet and Sayd waiting on the terrace
    od.sayd.holder.visible = true;
    od.sayd.mode = 'stand';
    od.sayd.place(SAYD_AT, yawTo(SAYD_AT, TERRACE));
    od.gan.root.position.copy(GAN_AT);
    od.gan.root.rotation.y = yawTo(GAN_AT, LANDING);
    // the three of them, Walker in a bubble at Warth's side
    const fwd = _a.subVectors(TERRACE, SKY_IN).setY(0).normalize().clone(), yaw = Math.atan2(fwd.x, fwd.z), left = V(fwd.z, 0, -fwd.x);
    player.spawn(od.odym.physics, od.odym.scene, SKY_IN.clone(), yaw);
    const hold = this.sgHold(POSES.flyFast, 0);
    player.object.rotation.set(0, yaw, 0);
    w.holder.visible = true;
    w.mode = 'script';
    w.anim.play(still(POSES.hover, 0.4), 0);
    w.yaw = yaw;
    hp.bubble.visible = true;
    if (wa) { wa.holder.visible = true; wa.mode = 'script'; wa.flying = false; wa.fly(true); wa.yaw = yaw; }
    // (Walker kept in the bubble at Warth's right, Warth at Hal's, where following him keeps him; Warth flown by the story,
    // then following)
    const ride = onFrame(() => {
      const at = wa ? wa.holder.position : _b.copy(player.object.position).addScaledVector(left, -3.4);
      const wy = wa ? wa.yaw : yaw;
      hp.bubble.position.copy(at).addScaledVector(_r.set(-Math.cos(wy), 0, Math.sin(wy)), 1.9).add(V(0, -0.2, 0));
      w.holder.position.copy(hp.bubble.position).add(V(0, -0.1, 0));
      w.yaw = wy;
      w.holder.rotation.set(0, wy, 0, 'YXZ');
    });
    const P1 = SKY_IN.clone().lerp(TERRACE.clone().setY(44), 0.3);
    const flyIn = tween(6.5, (k) => {
      const p = player.object.position.lerpVectors(SKY_IN, P1, k);
      player.pivot?.quaternion.setFromAxisAngle(V(1, 0, 0), 1.1);
      if (wa) { wa.holder.position.copy(p).addScaledVector(left, -3.4).addScaledVector(fwd, -1.6).add(V(0, 0.4 + Math.sin(k * 7) * 0.12, 0)); wa.holder.rotation.set(0.5, yaw, 0, 'YXZ'); }
    }, ease.linear);
    // from out over the clouds ahead of them, the plateau and its lantern beyond; then alongside
    // from behind and under them, the plateau and its lantern ahead over the clouds; then from ahead of them as they come
    const behind = (k) => SKY_IN.clone().lerp(P1, k).addScaledVector(fwd, -9).addScaledVector(left, 2.2).add(V(0, 0.8, 0));
    director.cut(behind(0), TERRACE.clone().add(V(0, 22, 0)), 50);
    director.move(behind(0.5), TERRACE.clone().add(V(0, 20, 0)), 3.6, ease.inOut, 48);
    ui.loadEnd?.();
    await ui.fade(0, 1.2);
    await wait(2.4);
    const ahead = (p, o) => o.copy(p).addScaledVector(fwd, 5.8).addScaledVector(left, 1.4).add(V(0, 1.0, 0));
    const sideCam = onFrame(() => {
      const p = player.object.position;
      director.pos.lerp(ahead(p, _a), 0.2);
      director.look.lerp(_b.copy(p).addScaledVector(left, -1.9).add(V(0, 0.1, 0)), 0.2);
    });
    director.cut(ahead(player.object.position, V(0, 0, 0)), player.object.position.clone().addScaledVector(left, -1.9), 44);
    await this.hpSay(w, 'walkerHp1', { skip: false });
    await this.say('halHp1', { skip: false });
    await flyIn;
    sideCam();
    // his: down to the lantern
    hold.release(fwd.clone().multiplyScalar(13).add(V(0, -2.5, 0)));
    player.camYaw = yaw + Math.PI;
    player.camPitch = 0.25;
    if (wa) { wa.mode = 'follow'; wa.vel.copy(fwd).multiplyScalar(13); }
    powers.markerTarget = { pos: TERRACE.clone().add(V(0, 1.5, 0)), label: 'The lantern' };
    this.giveControl('Land on the terrace by the lantern');
    const talk = (async () => {
      await wait(1.6);
      if (wa) await this.hpSay(wa, 'warthHp1', { skip: false });
      await this.hpSay(w, 'walkerHp2', { skip: false });
    })().catch(console.warn);
    await waitFor(() => !player.flying && player.grounded && Math.hypot(player.position.x - TERRACE.x, player.position.z - TERRACE.z) < 18);
    powers.markerTarget = null;
    this.takeControl();
    await talk;
    ride();
    await wait(0.5);
  },

  // a companion's line (its body language, its mouth)
  hpSay(c, key, extra) { return this.perform(c.body, key, [], extra); },

  // (a ring's glow a little toward the camera from it: at the ring itself, inside his glove, the glove hid it)
  hpGlowAt(glow, at) { glow.position.copy(at).addScaledVector(_a.subVectors(this.engine.camera.position, at).normalize(), 0.1); },

  // ---- 2. On the terrace: Walker set down out of Warth's light; Ganthet and Sayd; Sayd's hands on the ring, and it stays
  async hpOff(hp) {
    const { ui, director, player, audio, engine } = this, g = engine.gradeUniforms, od = hp.od, w = od.walker, wa = hp.warth, sayd = od.sayd, gan = od.gan;
    await ui.fade(1, 0.5);
    this.hpPlace(hp, 'talk');
    player.animator.play(player.loco, 0);
    // (Walker still in the bubble, a little off the ground, let down out of it)
    const wFoot = w.home.clone();
    w.mode = 'script';
    w.anim.play(still(POSES.hover, 0.4), 0);
    w.holder.position.copy(wFoot).y += w.hips + 0.45;
    hp.bubble.visible = true;
    hp.bubble.scale.setScalar(1);
    hp.bubble.position.copy(w.holder.position);
    hp.bubble.userData.set('uOpacity', 0.36);
    this.hpLooks(hp);
    director.cut(TERRACE.clone().add(V(6.2, 3.4, 8.8)), TERRACE.clone().add(V(0, 0.9, -3.6)), 44);
    director.move(TERRACE.clone().add(V(5.4, 3.0, 7.6)), TERRACE.clone().add(V(0, 0.9, -3.8)), 6, ease.inOut, 42);
    await ui.fade(0, 0.6);
    audio.dissolve?.();
    await tween(1.4, (k) => {
      const e = ease.inOut(k);
      w.holder.position.y = wFoot.y + w.hips + 0.45 * (1 - e);
      hp.bubble.position.copy(w.holder.position);
      hp.bubble.scale.setScalar(1 + 0.3 * k);
      hp.bubble.userData.set('uOpacity', 0.36 * (1 - k));
    }, ease.linear);
    hp.bubble.visible = false;
    w.place(wFoot, w.yaw);
    w.mode = 'stand';
    w.anim.play(w.loco, 0.5);
    // Ganthet, and what they've come back without
    await this.gClose(gan, 1.3, 0.3, 30);
    await this.gSay('ganHp0', gan);
    await this.halClose(1.0, 1);
    await this.say('halHp2');
    this.hpLooks(hp, null, () => sayd.head());
    await this.qwClose(sayd, 1.1, 1);
    await this.hpSay(sayd, 'saydHp0');
    // take it back: he goes to her, his hand out to her
    await this.halClose(1.0, -1);
    await this.say('halHp3');
    await this.hpSay(sayd, 'saydHp1');
    const toS = _a.subVectors(SAYD_AT, HAL_AT).setY(0).normalize().clone(), perp = V(toS.z, 0, -toS.x);
    const H1 = onGround(SAYD_AT).addScaledVector(toS, -1.05);
    this.rrTwo(onGround(HAL_AT), onGround(SAYD_AT), 6.5, 1.0, GAN_AT, 40);
    await Promise.race([player.walkTo(H1, 1.1), wait(5)]);
    player.place(H1, yawTo(H1, SAYD_AT));
    player.animator.play(player.loco, 0.3);
    const handAt = H1.clone().addScaledVector(toS, 0.42).add(V(0, 0.98, 0)), halHand = V(0, 0, 0);
    player.animator.reach('R', () => halHand.copy(handAt), { rate: 3 });
    const ringAt = () => this.blueOn.getWorldPosition(_r);
    sayd.anim.lookAt(() => ringAt().clone(), 0.6);
    player.lookAt(() => ringAt().clone(), 0.5);
    await wait(0.8);
    // (her hand up a little, toward it: her light from her palm onto it)
    const sh = V(0, 0, 0), sf = toS.clone().negate();
    sayd.anim.reach('R', () => sayd.rig.bonePosition('upperArm_R', sh).addScaledVector(sf, 0.26).add(V(0, -0.06, 0)), { rate: 2.5 });
    this.rrTwo(H1, onGround(SAYD_AT), 2.4, 0.9, WALKER_AT, 36);
    await wait(0.9);
    const palm = V(0, 0, 0), sb = hp.sBeam;
    sb.m.visible = true;
    audio.ringChime?.();
    hp.glow.visible = true;
    g.uFlashColor?.value.setRGB(0.4, 0.75, 1.6);
    await tween(1.4, (k) => {
      sayd.rig.bonePosition('hand_R', palm);
      sb.span(palm, ringAt());
      sb.m.userData.uniforms.uOpacity.value = 0.7 * Math.min(1, k * 2);
      sb.m.userData.uniforms.uTime.value = this.engine.time;
      this.hpGlowAt(hp.glow, ringAt());
      hp.glow.material.opacity = 0.9 * k;
      hp.glow.scale.setScalar(0.12 + 0.55 * k * k);
    }, ease.in);
    // (the ring's light against hers: it flares, and stays)
    { const r = ringAt(); director.cut(r.clone().addScaledVector(perp, 0.75).addScaledVector(toS, -0.35).add(V(0, 0.42, 0)), r.clone().addScaledVector(toS, 0.25), 32); }
    const at = ringAt().clone();
    hp.sparks.emit(90, (q, v) => { const a = Math.random() * 6.28, e = Math.random() * 2 - 1, r = Math.sqrt(1 - e * e); q[0] = at.x; q[1] = at.y; q[2] = at.z; v[0] = Math.cos(a) * r * 2.4; v[1] = e * 2.4; v[2] = Math.sin(a) * r * 2.4; }, { life: 0.9, size: [0.05, 0.005], color: SPARK_BLUE });
    audio.impact?.(0.6);
    sb.m.visible = false;
    sayd.anim.reach('R', null);
    await tween(0.7, (k) => { g.uFlash.value = 0.14 * (1 - k); hp.glow.material.opacity = 0.9 * (1 - k); hp.glow.scale.setScalar(0.67 + 0.4 * k); }, ease.out);
    hp.glow.visible = false;
    player.animator.reach('R', null);
    // what it means
    this.hpLooks(hp, null, () => sayd.head());
    this.rrTwo(H1, onGround(SAYD_AT), 3.4, 1.25, WALKER_AT, 38);
    await this.hpSay(sayd, 'saydHp2');
    this.hpLooks(hp, 'gan');
    player.lookAt(() => gan.bonePosition('head', _g), 0.6);
    await this.gClose(gan, 1.1, -0.3, 30);
    await this.gSay('ganHp1', gan);
    this.hpLooks(hp, w);
    await this.qwClose(w, 1.0, 1);
    await this.hpSay(w, 'walkerHp3');
  },

  // ---- 3. A wall, out over the terrace: it comes apart in blue (`after`: once Walker's ring is lit, it holds, his own
  // green with a blue rim)
  async hpTry(hp, after) {
    const { player, powers, hud, engine } = this, od = hp.od, gan = od.gan;
    this.hpLooks(hp);
    player.lookAt(() => gan.bonePosition('head', _g), 0.6);
    await this.gClose(gan, 1.1, after ? 0.3 : -0.3, 30);
    await this.gSay(after ? 'ganHp5' : 'ganHp2', gan);
    // (a cut to behind him as he turns to the open terrace, the others off behind the camera)
    this.hpPlace(hp, 'try');
    player.lookAt(null);
    player.animator.reach('R', null);
    player.animator.play(player.loco, 0);
    const yaw = yawTo(TRY_AT, LANDING);
    player.camYaw = yaw + Math.PI;
    player.camPitch = 0.32;
    for (const c of [od.walker, hp.warth, od.sayd]) c?.anim.lookAt(() => player.rig.bonePosition('head', _h), 0.5);
    gan.anim.lookAt(() => player.rig.bonePosition('head', _h), 0.5);
    const unlocked = powers.unlocked;
    powers.unlocked = new Set(['wall']);
    Object.assign(powers.enabled, { hud: true, constructs: true, flight: false });
    powers.setCharge(100);
    powers.arm(constructInfo('wall'));
    this.giveControl(after ? 'Raise a wall again' : 'Raise a wall');
    hud.tutorial({ kicker: 'Odym', n: 1, of: 1, title: after ? 'Again' : 'Make something', html: '<b>Aim at the ground</b> and <b>click</b> to raise a wall.' });
    const seen = new Set(powers.live);
    let made = 0, broken = 0, first = 0;
    const watch = onFrame(() => {
      for (const c of powers.live) {
        if (seen.has(c)) continue;
        seen.add(c);
        if (!c.mesh?.userData?.u) continue;
        made++;
        if (after) { c.mesh.userData.u.uRim.value.lerp(BLUE.rim, 0.35); continue; }
        this.hpFizzle(hp, c, () => {
          broken++;
          if (broken === 1) { first = engine.time; hud.tutorial(null); this.bark('halHp4'); }
          if (broken === 2) this.bark('halHp5');
        });
      }
    });
    if (after) {
      await waitFor(() => made >= 1);
      hud.tutorial(null);
      await wait(0.6);
      this.ringSay('ringHp1');
      await wait(1.6);
      await this.bark('halHp8');
    } else await waitFor(() => broken >= 2 || (broken >= 1 && engine.time - first > 8));
    await wait(1.2);
    watch();
    hud.tutorial(null);
    this.takeControl();
    powers.holster();
    for (const c of powers.live) c.expire?.();
    powers.unlocked = unlocked;
    Object.assign(powers.enabled, { constructs: false, flight: false });
  },

  // A construct as it forms with the blue ring fighting the green: its light shot through with blue, flickering, and
  // gone before it's whole
  hpFizzle(hp, c, done) {
    const { audio } = this, u = c.mesh.userData.u, col = u.uColor.value.clone(), rim = u.uRim.value.clone();
    let t = 0, gone = false;
    const stop = onFrame((dt) => {
      t += dt;
      const k = clamp(t / 0.45, 0, 1), flick = 0.5 + 0.5 * Math.sin(t * 61) * Math.sin(t * 23 + 1);
      const b = k * (0.35 + 0.65 * flick);
      u.uColor.value.copy(col).lerp(BLUE.color, b);
      u.uRim.value.copy(rim).lerp(BLUE.rim, b);
      if (!gone && t > 0.5) {
        gone = true;
        // (along the wall's length, sparks of both lights)
        const m = c.mesh, along = V(Math.cos(m.rotation.y), 0, -Math.sin(m.rotation.y)), base = m.position.clone();
        hp.sparks.emit(60, (q, v) => { const s = (Math.random() - 0.5) * 4.2; q[0] = base.x + along.x * s; q[1] = base.y + Math.random() * 2.6; q[2] = base.z + along.z * s; v[0] = (Math.random() - 0.5) * 2; v[1] = Math.random() * 1.6; v[2] = (Math.random() - 0.5) * 2; }, { life: 0.9, size: [0.05, 0.004], color: Math.random() < 0.5 ? SPARK_BLUE : SPARK_GREEN });
        audio.impact?.(0.45);
        c.expire?.();
        done();
      }
      if (c.done || t > 3) stop();
    });
  },

  // ---- 4. Walker's ring: two lights pulling apart; a ring out of the lantern's light for Walker, dim; Hal's will into it,
  // held on it while the blue on his hand pulls his aim away; lit, it goes to Walker's hand
  async hpForge(hp) {
    const { ui, director, player, powers, audio, hud, input, engine } = this, g = engine.gradeUniforms, od = hp.od, w = od.walker, sayd = od.sayd, gan = od.gan;
    await ui.fade(1, 0.4);
    this.hpPlace(hp, 'talk');
    player.animator.play(player.loco, 0);
    this.hpLooks(hp, null, () => sayd.head());
    director.cut(HAL_AT.clone().add(V(0.8, 1.8, 4.6)), MID.clone().add(V(0, 1.0, 0)), 42);
    await ui.fade(0, 0.4);
    await this.qwClose(sayd, 1.1, 1);
    await this.hpSay(sayd, 'saydHp3');
    player.lookAt(() => gan.bonePosition('head', _g), 0.6);
    await this.gClose(gan, 1.1, 0.3, 30);
    await this.gSay('ganHp3', gan);
    await this.halClose(1.0, 1);
    await this.say('halHp6');
    await this.gClose(gan, 1.1, -0.3, 30);
    await this.gSay('ganHp4', gan);
    // out of the lantern's light, down to hang before it: a hoop of blue, dim
    const lens = od.odym.lensAt;
    gan.gu && (gan.gu.uHandL.value = 1);
    gan.bl.play?.('decree');
    for (const c of [gan, sayd, w, hp.warth]) c?.anim.lookAt(() => hp.glow.position, 0.5);
    player.lookAt(() => hp.glow.position, 0.6);
    director.cut(TERRACE.clone().add(V(13, 4.5, 1)), FORGE.clone().lerp(lens, 0.5), 50);
    hp.glow.visible = true;
    hp.glow.position.copy(lens);
    audio.constructForm?.(0.9);
    await tween(2.4, (k) => {
      const e = ease.inOut(k);
      hp.glow.position.lerpVectors(lens, FORGE, e);
      hp.glow.material.opacity = 0.85;
      hp.glow.scale.setScalar(1.6 - 0.8 * k);
      director.look.lerp(hp.glow.position, 0.1);
    }, ease.linear);
    hp.hoop.visible = true;
    hp.hoop.position.copy(FORGE);
    hp.hoop.scale.setScalar(1);
    hp.hoop.lookAt(director.pos);
    hp.hoop.userData.set('uForm', 0);
    await tween(0.8, (k) => { hp.hoop.userData.set('uForm', 0.3 * k); hp.glow.material.opacity = 0.85 - 0.5 * k; }, ease.out);
    gan.gu && (gan.gu.uHandL.value = 0);
    this.hpLooks(hp, null, () => sayd.head());
    await this.qwClose(sayd, 1.0, -1);
    await this.hpSay(sayd, 'saydHp4');
    // his: hold the light on it
    player.place(onGround(HAL_AT), yawTo(HAL_AT, FORGE));
    player.lookAt(() => hp.hoop.position, 0.7);
    for (const c of [gan, sayd, w, hp.warth]) c?.anim.lookAt(() => hp.hoop.position, 0.5);
    const shoulder = player.shoulder, moveScale = player.moveScale;
    player.shoulder = 0.85;
    player.moveScale = 0;
    player.camYaw = yawTo(HAL_AT, FORGE) + Math.PI;
    player.camPitch = -Math.atan2(FORGE.y - 1.6, FORGE.distanceTo(onGround(HAL_AT).setY(FORGE.y)));
    Object.assign(powers.enabled, { hud: true, constructs: false, flight: false });
    powers.holster();
    let k = 0, on = false, held = false, wasHeld = false, t = 0;
    powers.reticleOverride = () => ({ valid: on || !held, label: `${Math.round(k * 100)}%` });
    this.giveControl('Light Walker’s ring');
    hud.tutorial({ kicker: 'Odym', n: 1, of: 1, title: 'Light it', html: '<b>Hold the mouse button</b> and keep your light on the ring. The blue ring pulls your aim: hold it there.' });
    const cam = engine.camera, fwd = V(0, 0, 0), toR = V(0, 0, 0), aimPt = V(0, 0, 0), from = V(0, 0, 0), reachAt = V(0, 0, 0);
    const reach = () => { const sh = player.rig.bonePosition('upperArm_R', reachAt); return sh.addScaledVector(_a.subVectors(on ? hp.hoop.position : aimPt, sh).normalize(), 0.6); };
    const run = onFrame((dt) => {
      t += dt;
      // (it drifts before the lantern, slowly)
      hp.hoop.position.set(FORGE.x + 1.3 * Math.sin(t * 0.52), FORGE.y + 0.7 * Math.sin(t * 0.83 + 1.1), FORGE.z + 0.3 * Math.sin(t * 0.37));
      hp.hoop.lookAt(cam.position);
      hp.glow.position.copy(hp.hoop.position);
      held = player.control && input.down('Mouse0');
      // (his aim: the way the camera's turned, from where it is, not the way it's eased round to yet)
      const cp = Math.cos(player.camPitch);
      fwd.set(-Math.sin(player.camYaw) * cp, -Math.sin(player.camPitch), -Math.cos(player.camYaw) * cp);
      toR.subVectors(hp.hoop.position, cam.position);
      aimPt.copy(cam.position).addScaledVector(fwd, Math.max(2, toR.dot(fwd)));
      on = held && aimPt.distanceTo(hp.hoop.position) < 0.85;
      // (the blue on his hand pulling his aim off it while he pours)
      if (held) {
        player.camYaw += (Math.sin(t * 1.7) * 0.6 + Math.sin(t * 3.1 + 2) * 0.4) * 0.22 * dt;
        player.camPitch += Math.sin(t * 2.3 + 0.5) * 0.12 * dt;
      }
      k = clamp(k + (on ? dt / 6.5 : -dt * 0.04), 0, 1);
      if (held !== wasHeld) { wasHeld = held; player.animator.reach('R', held ? reach : null, { rate: 5 }); if (held) audio.constructForm?.(0.5); }
      const beam = hp.beam.m;
      beam.visible = held;
      if (held) {
        this.ring.getWorldPosition(from);
        hp.beam.span(from, on ? hp.hoop.position : aimPt);
        beam.userData.uniforms.uOpacity.value = 0.8 * (0.8 + 0.2 * Math.sin(t * 37));
        // (the beam's colour: his green, the blue through it the more he holds)
        beam.userData.uniforms.uColor.value.setRGB(0.3 - 0.1 * k, 1.5 - 0.5 * k, 0.6 + 0.9 * k);
      }
      hp.hoop.userData.set('uForm', 0.3 + 0.7 * k);
      hp.glow.material.opacity = 0.45 + 0.5 * k + (on ? 0.08 * Math.sin(t * 29) : 0);
      hp.glow.scale.setScalar(1.5 + 2.2 * k);
      if (on && Math.random() < 0.6) {
        const p = hp.hoop.position;
        hp.sparks.emit(2, (q, v) => { const a = Math.random() * 6.28; q[0] = p.x + Math.cos(a) * 0.55; q[1] = p.y + Math.sin(a) * 0.55; q[2] = p.z; v[0] = Math.cos(a) * 0.8; v[1] = Math.sin(a) * 0.8 + 0.3; v[2] = (Math.random() - 0.5) * 0.6; }, { life: 0.7, size: [0.04, 0.004], color: SPARK_BLUE });
      }
      hud.towers([{ name: 'Walker’s ring', integrity: k, wreckers: held && !on ? 1 : 0, down: false }]);
    });
    const barks = (async () => {
      await waitFor(() => k > 0.4);
      await this.hpSay(w, 'walkerHp4', { skip: false });
      await waitFor(() => k > 0.8);
      await this.hpSay(sayd, 'saydHp5', { skip: false });
    })().catch(console.warn);
    await waitFor(() => k >= 1);
    run();
    this.takeControl();
    hud.tutorial(null);
    hud.towers(null);
    powers.reticleOverride = null;
    player.shoulder = shoulder;
    player.moveScale = moveScale;
    player.animator.reach('R', null);
    hp.beam.m.visible = false;
    await barks;
    // lit: the hoop closes to a ring, and goes to Walker's hand
    audio.ringChime?.();
    audio.constructForm?.(1.4);
    g.uFlashColor?.value.setRGB(0.45, 0.8, 1.6);
    const r0 = hp.hoop.position.clone();
    w.yaw = yawTo(w.home, r0);
    w.place(w.home.clone(), w.yaw);
    const wf = V(Math.sin(w.yaw), 0, Math.cos(w.yaw)), wr = V(-wf.z, 0, wf.x), wHead = w.head().clone();
    // (from his right side, the way it comes ahead of him: it comes into the frame and down into his hand)
    director.cut(wHead.clone().addScaledVector(wr, 3.2).addScaledVector(wf, 1.0).add(V(0, -0.25, 0)), wHead.clone().addScaledVector(wf, 1.0).add(V(0, -0.15, 0)), 48);
    await tween(0.8, (kk) => { hp.hoop.scale.setScalar(1 - 0.95 * kk); g.uFlash.value = 0.12 * Math.sin(kk * Math.PI); hp.glow.scale.setScalar(3.7 - 2.6 * kk); }, ease.in);
    hp.hoop.visible = false;
    const ring = hp.newRing;
    ring.visible = true;
    ring.position.copy(r0);
    const wHand = V(0, 0, 0), wReach = V(0, 0, 0);
    w.anim.reach('R', () => w.rig.bonePosition('upperArm_R', wReach).addScaledVector(wf, 0.42).add(V(0, 0.04, 0)), { rate: 3 });
    w.anim.lookAt(() => ring.position, 0.6);
    player.lookAt(() => ring.position, 0.6);
    await tween(1.8, (kk) => {
      const e = ease.inOut(kk), to = w.rig.bonePosition('hand_R', wHand);
      ring.position.lerpVectors(r0, to, e);
      ring.position.y += Math.sin(kk * Math.PI) * 1.2;
      ring.rotation.y += 0.08;
      ring.scale.setScalar(3.2 - 1.95 * e);
      hp.glow.position.copy(ring.position);
      hp.glow.scale.setScalar(0.8 - 0.4 * e);
    }, ease.linear);
    ring.visible = false;
    hp.glow.visible = false;
    if (hp.wRing) hp.wRing.visible = true;
    audio.ringChime?.();
    w.glow = 1.4;
    await this.qwClose(w, 1.1, 1);
    w.anim.reach('R', null);
    tween(2.0, (kk) => (w.glow = 1.4 - 1.0 * kk), ease.out);
    this.hpLooks(hp, w);
    w.anim.lookAt(() => player.rig.bonePosition('head', _h), 0.5);
    await this.hpSay(w, 'walkerHp5');
    await this.halClose(1.0, -1);
    await this.say('halHp7');
    await this.qwClose(w, 0.9, -1);
    await this.hpSay(w, 'walkerHp6');
  },

  // ---- 5. How it comes off; the ring's question; Ganthet to Walker; Hal for Oa
  async hpWord(hp) {
    const { ui, director, player, audio } = this, od = hp.od, w = od.walker, wa = hp.warth, sayd = od.sayd, gan = od.gan;
    await ui.fade(1, 0.4);
    this.hpPlace(hp, 'talk');
    player.animator.play(player.loco, 0);
    this.hpLooks(hp);
    director.cut(HAL_AT.clone().add(V(2.4, 1.7, 4.0)), MID.clone().add(V(0, 1.0, 0)), 42);
    await ui.fade(0, 0.4);
    await this.halClose(1.0, 1);
    await this.say('halHp9');
    await this.gClose(gan, 1.2, 0.3, 30);
    await this.gSay('ganHp6', gan);
    // the ring's own question
    const ringAt = () => this.blueOn.getWorldPosition(_r);
    const handAt = V(0, 0, 0), fw = V(0, 0, 0);
    player.animator.reach('R', () => { const sh = player.rig.bonePosition('upperArm_R', handAt); return sh.addScaledVector(fw.set(Math.sin(player.yaw), 0, Math.cos(player.yaw)), 0.36).add(V(0, -0.12, 0)); }, { rate: 3 });
    player.lookAt(() => ringAt().clone(), 0.6);
    audio.ringBlip?.();
    await wait(0.6);
    { const r = ringAt().clone(), f = V(Math.sin(player.yaw), 0, Math.cos(player.yaw)), s = V(f.z, 0, -f.x); director.cut(r.clone().addScaledVector(f, 1.15).addScaledVector(s, -0.5).add(V(0, 0.3, 0)), r.clone().add(V(0, 0.24, 0)).addScaledVector(f, -0.1), 36); }
    hp.glow.visible = true;
    const pulse = onFrame(() => { this.hpGlowAt(hp.glow, ringAt()); hp.glow.material.opacity = 0.3 + 0.15 * Math.sin(this.engine.time * 5); hp.glow.scale.setScalar(0.22); });
    await this.say('bringHp1');
    const pick = await ui.choice('WHAT DO YOU HOPE FOR?', ['That it comes off my hand', 'That Laira was the last', 'Ask me later'], { numbers: true, kicker: 'The blue ring', scrim: true, delay: 0.8 });
    this.hpHoped = pick ?? 2;
    const [hal, ring, who, reply] = [['halHp10a', 'bringHp2a', wa, 'warthHp2'], ['halHp10b', 'bringHp2b', w, 'walkerHp7'], ['halHp10c', 'bringHp2c', wa, 'warthHp3']][this.hpHoped];
    await this.say(hal);
    await this.say(ring);
    pulse();
    hp.glow.visible = false;
    player.animator.reach('R', null);
    if (who) {
      this.hpLooks(hp, who);
      await this.qwClose(who, 1.0, who === w ? 1 : -1);
      await this.hpSay(who, reply);
    }
    this.hpLooks(hp, 'gan');
    player.lookAt(() => gan.bonePosition('head', _g), 0.6);
    await this.gClose(gan, 1.1, -0.3, 30);
    await this.gSay('ganHp7', gan);
    // to Walker
    gan.anim.lookAt(() => w.head(), 0.6);
    w.anim.lookAt(() => gan.bonePosition('head', _g), 0.5);
    await this.gClose(gan, 1.0, 0.3, 30);
    await this.gSay('ganHp8', gan);
    await this.qwClose(w, 1.0, 1);
    await this.hpSay(w, 'walkerHp8');
    await this.gClose(gan, 1.0, -0.3, 30);
    await this.gSay('ganHp9', gan);
    if (wa) { wa.anim.lookAt(() => gan.bonePosition('head', _g), 0.5); await this.qwClose(wa, 1.0, -1); await this.hpSay(wa, 'warthHp4'); }
    // Oa
    this.hpLooks(hp);
    await this.halClose(1.0, 1);
    await this.say('halHp11');
    player.lookAt(() => sayd.head(), 0.6);
    await this.qwClose(sayd, 1.0, 1);
    await this.hpSay(sayd, 'saydHp6');
    player.lookAt(() => gan.bonePosition('head', _g), 0.6);
    await this.gClose(gan, 1.0, 0.3, 28);
    await this.gSay('ganHp10', gan);
  },

  // ---- 6. Up off Odym, and the jump to Oa
  async hpLeave(hp) {
    const { player, powers } = this, od = hp.od, w = od.walker;
    this.hpLooks(hp, null, null);
    Object.assign(powers.enabled, { hud: true, constructs: false, flight: true });
    this.giveControl('Fly to Oa');
    await waitFor(() => player.flying);
    this.hpSay(w, 'walkerHp9', { skip: false }).catch(console.warn);
    await waitFor(() => player.position.y - odymGround(player.position.x, player.position.z) > 28 || Math.hypot(player.position.x, player.position.z) > 140);
    this.takeControl();
    await this.hpTransit();
    this.odActive = false;
  },

  // the jump: his own green with the blue through it
  async hpTransit() {
    const { director, player, audio, engine, powers, ui } = this, g = engine.gradeUniforms;
    await ui.fade(1, 0.5);
    powers.detach?.();
    if (player.object.parent) player.removeFromPhysics?.();
    this.playerActive = false;
    player.flying = false;
    player.autoAnim = false;
    const o = player.object, hs = new Hyperspace();
    hs.blue = 0.35;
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
    audio.burst?.({ buffer: audio.brownBuf, from: 220, to: 70, attack: 0.3, peak: 0.4, dur: 4, wet: 0.4, rate: 0.6 });
    director.cut(V(0.2, 0.62, 2.0), V(0, 0.2, -30), 60);
    director.shake?.(0.08, 3.5);
    g.uFlashColor?.value.setRGB(0.5, 1.2, 1.2);
    g.uFlash.value = 1;
    await ui.fade(0, 0.3);
    await tween(0.5, (k) => (g.uFlash.value = 1 - k), ease.out);
    this.ringSay('ringHp2');
    await tween(3.0, (k) => { hs.warp = 0.9 + 0.1 * k; director.fov = 60 + 8 * Math.min(1, k * 2); }, ease.linear);
    audio.arrive?.();
    g.uFlashColor?.value.setRGB(0.6, 1.6, 0.8);
    await tween(0.7, (k) => { hs.burst = k * k; hs.warp = 1 - k * 0.6; g.uFlash.value = k * k; }, ease.linear);
    anim();
    o.removeFromParent();
    hs.dispose();
  },

  // ---- 7. Oa: down into the Hall; what he tells them; their light on his hand, and it won't answer them
  async hpHall(hp) {
    const { ui, director, player, powers, audio, engine } = this, g = engine.gradeUniforms, gs = this.guardians, elder = this.elder;
    ui.clock('OA · SECTOR ZERO');
    this.enterOa(HALL_AT, yawTo(HALL_AT, ELDER_AT));
    if (player.rig !== this.suit) this.putOnSuit();
    Object.assign(powers.enabled, { hud: true, constructs: false, flight: true });
    this.hud.show(true);
    this.hpOa = true;
    this.hallActive = true;
    // (Ganthet's pillar dark, as the laws left it)
    if (gs[4]) gs[4].root.visible = false;
    this.lwPillarOut?.(4, 0.01);
    this.kwHold = false;
    const kw = this.kilowog;
    kw.root.position.copy(KW_END);
    kw.root.rotation.y = yawTo(KW_END, HALL_AT);
    const at = V(-12, 54, -44), to = HALL_AT.clone().sub(at);
    await this.arriveFlying(at, Math.atan2(to.x, to.z), to.clone().setY(0).normalize().multiplyScalar(9).setY(-3));
    powers.markerTarget = { pos: HALL_AT.clone().add(V(0, 1.5, 0)), label: 'The Hall of the Guardians' };
    this.giveControl('Fly to the Hall of the Guardians');
    await waitFor(() => Math.hypot(player.position.x - HALL.x, player.position.z - HALL.z) < 25 && player.position.y < HALL.y + 28);
    powers.markerTarget = null;
    await this.glideTo(HALL_AT, yawTo(HALL_AT, ELDER_AT));
    this.takeControl();
    ui.clock('OA · THE HALL OF THE GUARDIANS');
    const halHead = this.headOf(player.rig), elderHead = this.elderHead();
    for (const gd of gs) gd.anim.lookAt(halHead, 0.45);
    player.lookAt(elderHead, 0.7);
    const choir = audio.pad([82.4, 123.5, 164.8], 0, { cutoff: 700, fadeIn: 3 });
    choir.level(0.04, 3);
    director.cut(HALL_AT.clone().add(V(-2.6, 2.2, 6.5)), ELDER_AT.clone().add(V(0, 5.4, 0)), 44);
    director.move(HALL_AT.clone().add(V(-2.1, 2.0, 5.4)), ELDER_AT.clone().add(V(0, 5.6, 0)), 5, ease.inOut, 42);
    await wait(1.0);
    await this.halUp(1.2, 0.5);
    await this.say('halHp12');
    await this.gClose(gs[2], 1.2, 0.4);
    await this.gSay('gHp1', gs[2]);
    await this.gClose(elder, 1.2, -0.2, 27);
    await this.gSay('gHp2', elder);
    await this.halUp(1.0, -0.5);
    await this.say('halHp13');
    await this.gClose(elder, 1.0, 0.2, 27);
    await this.gSay('gHp3', elder);
    // his hand up to them; their light onto it; the blue's answer
    const ringAt = () => this.blueOn.getWorldPosition(_r);
    const reachAt = V(0, 0, 0);
    player.animator.reach('R', () => { const sh = player.rig.bonePosition('upperArm_R', reachAt); return sh.addScaledVector(_a.subVectors(elderHead(), sh).normalize(), 0.58); }, { rate: 3 });
    player.lookAt(() => ringAt().clone(), 0.5);
    await wait(0.9);
    const lit = gs.filter((gd) => gd.root.visible);
    for (const gd of lit) { gd.gu && (gd.gu.uHandL.value = 1); gd.bl.play?.('decree'); }
    director.cut(HALL_AT.clone().add(V(3.6, 1.4, 3.4)), HALL_AT.clone().lerp(ELDER_AT, 0.35).add(V(0, 3.4, 0)), 50);
    await wait(0.5);
    const hands = lit.map(() => V(0, 0, 0));
    const beams = lit.map((gd, i) => hp.gBeams[i]);
    for (const b of beams) b.m.visible = true;
    hp.blaze.visible = true;
    g.uFlashColor?.value.setRGB(0.45, 0.85, 1.6);
    const span = (k, blaze) => {
      const r = ringAt();
      lit.forEach((gd, i) => { gd.bonePosition('hand_L', hands[i]); beams[i].span(hands[i], r); beams[i].m.userData.uniforms.uOpacity.value = 0.7 * k; });
      hp.blaze.position.copy(r);
      hp.blaze.material.opacity = 0.2 + 0.8 * blaze;
      hp.blaze.scale.setScalar(0.3 + 1.6 * blaze);
    };
    audio.constructForm?.(1.2);
    await tween(1.6, (k) => span(k, 0.2 * k), ease.inOut);
    // (theirs pressing in, his holding: the blue up through theirs)
    { const r = ringAt().clone(), f = _a.subVectors(elderHead(), r).normalize().clone(), sd = V(-f.z, 0, f.x).normalize();
      director.cut(r.clone().addScaledVector(f, -1.2).addScaledVector(sd, 0.75).add(V(0, 0.15, 0)), r.clone().addScaledVector(f, 1.4), 44); }
    const hold = tween(2.2, (k) => {
      span(1, 0.2 + 0.6 * k * k);
      if (Math.random() < 0.5) { const r = ringAt(); hp.oaSparks.emit(3, (q, v) => { q[0] = r.x; q[1] = r.y; q[2] = r.z; v[0] = (Math.random() - 0.5) * 3; v[1] = Math.random() * 2; v[2] = (Math.random() - 0.5) * 3; }, { life: 0.6, size: [0.04, 0.004], color: Math.random() < 0.6 ? SPARK_BLUE : SPARK_GREEN }); }
    }, ease.linear);
    await hold;
    // their light thrown off it
    audio.impact?.(1.0);
    audio.ringChime?.();
    const r = ringAt().clone();
    hp.oaSparks.emit(160, (q, v) => { const a = Math.random() * 6.28, e = Math.random() * 2 - 1, rr = Math.sqrt(1 - e * e); q[0] = r.x; q[1] = r.y; q[2] = r.z; v[0] = Math.cos(a) * rr * 4; v[1] = e * 4; v[2] = Math.sin(a) * rr * 4; }, { life: 1.0, size: [0.06, 0.005], color: SPARK_BLUE });
    const back = _b.set(-Math.sin(player.yaw), 0, -Math.cos(player.yaw)).clone();
    player.dash?.(back, 2.4, 0.3);
    director.shake?.(0.12, 0.5);
    await tween(0.7, (k) => { span(1 - k, 0.8 * (1 - k)); g.uFlash.value = 0.22 * (1 - k); }, ease.out);
    for (const b of beams) b.m.visible = false;
    hp.blaze.visible = false;
    for (const gd of lit) gd.gu && (gd.gu.uHandL.value = 0);
    player.animator.reach('R', null);
    player.lookAt(elderHead, 0.7);
    await wait(0.6);
    await this.gClose(gs[5], 1.2, -0.4);
    await this.gSay('gHp4', gs[5]);
    await this.halUp(1.0, 0.5);
    await this.say('halHp14');
    await this.gClose(elder, 1.2, 0, 27);
    await this.gSay('gHp5', elder);
    choir.stop(3);
  },

  // ---- 8. Out of the Hall to Kilowog; the end of the first act
  async hpEnd(hp) {
    const { ui, player, powers } = this, kw = this.kilowog;
    player.lookAt(null);
    for (const gd of this.guardians) gd.anim.lookAt(this.headOf(player.rig), 0.45);
    Object.assign(powers.enabled, { hud: true, constructs: false, flight: false });
    this.giveControl('Leave the Hall');
    await waitFor(() => Math.hypot(player.position.x - KW_END.x, player.position.z - KW_END.z) < 3.6);
    this.takeControl();
    player.lookAt(() => kw.bonePosition('head', _h), 0.6);
    this.kwAnim.lookAt(this.headOf(player.rig), 0.6);
    await this.kwShot(1.1, 1);
    await this.perform(this.kw, 'kwHp1', [['poozer', 'shake']]);
    await this.halClose(1.0, 1);
    await this.say('halHp15');
    await this.kwShot(1.0, -1);
    await this.perform(this.kw, 'kwHp2');
    await ui.fade(1, 1.6);
    this.hpOa = false;
    this.hallActive = false;
    // (the first act ends here: on to Ferris, story/Interlude.js)
    void hp;
  },
};

function inside(o, root) {
  for (; o; o = o.parent) if (o === root) return true;
  return false;
}
// a soft glow sprite, hidden until it's wanted
function glowSprite(tex) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: new THREE.Color(0.45, 0.8, 1.6), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
  s.visible = false;
  return s;
}
// a thin beam of light between two points (`span(a, b)` puts it there)
const DOWN = V(0, -1, 0);
function shaft(scene, color, rFrom = 0.035, rTo = 0.07) {
  const m = createShaft({ from: V(0, 0, 0), to: V(0, -1, 0), radiusFrom: rFrom, radiusTo: rTo, color });
  m.frustumCulled = false;
  m.visible = false;
  scene.add(m);
  const d = V(0, 0, 0);
  return { m, span(a, b) { d.subVectors(b, a); const len = Math.max(0.01, d.length()); m.position.copy(a); m.quaternion.setFromUnitVectors(DOWN, d.divideScalar(len)); m.scale.set(1, len, 1); } };
}
