import * as THREE from 'three';
import { wait, waitFor, tween, ease, onFrame, clamp } from '../engine/Time.js';
import { createSinestro, yellowLantern, createCorpsman, createCorpswoman, createKatma, createSinestroCorpsman, createRedLantern, createAtrocitus, createRing } from '../characters/Characters.js';
import { still, POSES, flight, rageFlight } from '../characters/Poses.js';
import { Animator } from '../characters/Rig.js';
import { constructMesh, CONSTRUCTS, RAGE } from '../powers/Constructs.js';
import { Particles } from '../fx/Particles.js';
import { glowTexture } from '../fx/Textures.js';
import { loadProps } from '../props/Props.js';
import { FearCorps } from '../enemies/FearCorps.js';
import { fearRing, redRing } from './Exile.js';
import { Lane, LANE_PROPS } from '../scenes/Lane.js';

// Part Nine's convoy (`convoy`), mixed into the part's story (story/Rage.js).
// (The comics', Final Crisis: Rage of the Red Lanterns, 2008: Sinestro taken under Green Lantern escort to Korugar to be put
// to death; the Sinestro Corps ambushing the escort to free him; the Red Lanterns falling on both sides, killing Green
// Lanterns and Sinestro Corpsmen alike, and Atrocitus taking Sinestro. Ours: Hal and Katma in the escort, the cage the
// escort tows him in, the lane through a broken moon's rubble, the fight for the cage, Lantern Torvin, Atrocitus's word on
// the new law, Hal left adrift with his light all but out.)
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const yawTo = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
// the convoy's way: in from the south along x = 0, at the cage's height, to where the rifts stop it at the rubble's edge
const START_Z = 250, STOP_Z = -40, SPEED = 7.5;
const CAGE_R = 1.45;
// the escort round the cage, in its frame (+x its right, -z ahead): Katma ahead, two either side, two below behind;
// [name, offset, seed]; and Hal's place to start, behind on the left
const ESCORT = [['katma', V(0, 1.6, -7.5)], ['torvin', V(6.2, 0.4, -0.8), 91], ['ysa', V(-6.2, 0.4, -0.8)], ['corps', V(3.4, -4.2, 5.5), 133], ['corps', V(-3.4, -4.2, 5.5), 148]];
const HAL_OFF = V(-9, 2.2, 7.5);
// the rifts ahead and round, in the frame of where the convoy stops; the Reds come in from the dark to the north-east
const RIFTS = [V(-34, 12, -42), V(38, -6, -30), V(4, 26, 30), V(-26, -20, 22)];
const REDS_FROM = V(70, 24, -130);
// the waves: [kind, rift, after (s)]
// (wreckers most: it's the cage they're after, and in open space nothing breaks a fighter's line to him)
const SC_WAVES = [
  [['wrecker', 0, 0.4], ['wrecker', 1, 0.3], ['fighter', 2, 0.6], ['wrecker', 3, 0.8], ['fighter', 2, 1.4]],
  [['wrecker', 3, 0.5], ['fighter', 0, 0.4], ['wrecker', 1, 0.5], ['wrecker', 2, 0.8], ['fighter', 1, 1.2]],
];
// (the first wave's two more come with the two from the cutscene)
const RED_WAVES = [
  [['burner', 0.2], ['burner', 9]],
  [['red', 0.4], ['burner', 0.6], ['red', 0.8]],
];
const _a = V(0, 0, 0), _b = V(0, 0, 0), _h = V(0, 0, 0), _q = new THREE.Quaternion(), _X = V(1, 0, 0), _Y = V(0, 1, 0);

export const ConvoyChapter = {
  // ---- the set: the lane, the escort and the cage, Sinestro in it, the pools of both Corps, Atrocitus
  async buildConvoy(stage) {
    stage('props', 0);
    await loadProps(LANE_PROPS, (k) => stage('props', k));
    stage('scene', 0);
    const cv = this.cvFor();
    stage('scene', 1);
    await this.warmUp(cv.lane.scene, null, [cv.lane.scene], (k) => stage('shaders', k));
  },

  cvFor() {
    if (this.cv) return this.cv;
    const ch = this.assets.characters, { powers, player, audio, director, engine } = this;
    const lane = new Lane({ engine }).build();
    const at = V(0, 0, START_Z);
    // the cage he's towed in, and its post for the battle (FearCorps: chained by the Sinestro Corps, burned by the Reds)
    const cage = constructMesh(new THREE.SphereGeometry(CAGE_R, 40, 24), { uPattern: 1, uScale: 0.22, outline: 0.016 });
    cage.userData.set('uOpacity', 0.5);
    lane.scene.add(cage);
    const post = {
      name: 'The cage', x: 0, z: 0, top: 0, w: 0, col: { r: CAGE_R + 0.2, top: 0 }, integrity: 1, wreckers: 0, down: false, centre: cage.position, reach: 9,
      anchor(k, a, out = V(0, 0, 0)) { const el = (k - 0.5) * 1.3, c = cage.position; return out.set(c.x + Math.sin(a) * CAGE_R * Math.cos(el), c.y + CAGE_R * Math.sin(el), c.z + Math.cos(a) * CAGE_R * Math.cos(el)); },
      sync() { const c = cage.position; this.x = c.x; this.z = c.z; this.top = c.y - CAGE_R; this.col.top = c.y + CAGE_R; },
    };
    const fc = new FearCorps({ scene: lane.scene, physics: lane.physics, powers, player, audio, director, engine, centre: V(0, 0, STOP_Z), radius: 380, floor: -300, away: V(0, 200, 600), towers: [post] });
    const ring = (rig, kind) => { const r = createRing(); if (kind === 'fear') fearRing(r); if (kind === 'rage') redRing(r); this.attachRing(r, rig); return r; };
    // the escort: ours (FearCorps 'will'), held by the convoy till the fight
    const escort = ESCORT.map(([name, off, seed]) => {
      const rig = name === 'katma' ? createKatma(ch.katma, { uniform: true })
        : name === 'ysa' ? (ch.katma ? createCorpswoman(ch.katma, { skin: [0.62, 0.5, 1.45], hair: [0.18, 0.16, 0.2], scale: 0.96 }) : createCorpsman(ch.abin, { seed: 160 }))
          : createCorpsman(ch.abin, { seed });
      const m = fc.add({ rig, ring: ring(rig), side: 'will', kind: name, tower: post, damage: name === 'katma' ? 6 : 4, at: at.clone().add(off) });
      m.mode = 'hold';
      m.off = off;
      m.name = name;
      return m;
    });
    // Sinestro as the cells left him, his ring taken, kneeling in the cage in the bands
    const sinRig = createSinestro(ch.abin);
    yellowLantern(sinRig, 1);
    const sin = this.addSinestroAt(lane, [], { rig: sinRig });
    sin.ring.visible = false;
    sin.col.setEnabled(false);
    sin.light.removeFromParent();
    sinRig.su.uEyeGlow.value = 0.9;
    // the tow lines: from each of the escort's rings to the cage
    const tows = escort.map(() => {
      const m = constructMesh(new THREE.CylinderGeometry(0.035, 0.035, 1, 6, 1, true).translate(0, 0.5, 0).rotateX(Math.PI / 2), { uPattern: 0, outline: 0.01 });
      m.userData.set('uOpacity', 0.7);
      lane.scene.add(m);
      return m;
    });
    // the pools: the Sinestro Corps out of the rifts, the Reds out of the dark
    const scPool = [], redPool = [];
    for (let i = 0; i < 7; i++) { const r = createSinestroCorpsman(ch.abin, { seed: 520 + i * 19 }); r.ring = ring(r, 'fear'); r.root.visible = false; lane.scene.add(r.root); scPool.push(r); }
    for (let i = 0; i < 6; i++) { const r = createRedLantern(ch.abin, { seed: 610 + i * 23 }); r.ring = ring(r, 'rage'); r.root.visible = false; lane.scene.add(r.root); redPool.push(r); }
    fc.onGone = (m) => {
      if (!m.enemy) return;
      const u = m.rig.u; u.uDissolveOn.value = 0; u.uDissolve.value = 0;
      m.rig.root.visible = false;
      lane.scene.add(m.rig.root);
      (m.side === 'rage' ? redPool : scPool).push(m.rig);
    };
    // Atrocitus, out of sight till he comes: his own figure, flown by the story
    const atro = this.cvMakeAtrocitus(lane, ch);
    // the Reds' trails, and the light on the cage where their blood eats it
    const trails = new Particles(900, { additive: true, drag: 1.4 });
    lane.scene.add(trails.points);
    const burnLight = new THREE.PointLight(0xff2a10, 0, 9, 1.6);
    lane.scene.add(burnLight);
    const cv = (this.cv = { lane, fc, post, cage, escort, sin, sinRig, tows, scPool, redPool, atro, trails, burnLight, at, moving: false, speed: 0, towed: true, bob: 0, rifts: [] });
    this.cvPlaceConvoy(0);
    lane.updaters.push((dt, t) => {
      if (!this.cvActive) return;
      // (it eases up to speed, and stopped it comes on to its stop, slowing as it gets there)
      const want = cv.moving ? SPEED : Math.min(SPEED, Math.max(0, cv.at.z - STOP_Z) * 0.55 + 0.3);
      cv.speed = THREE.MathUtils.lerp(cv.speed, want, Math.min(1, dt * 0.9));
      cv.at.z = Math.max(STOP_Z, cv.at.z - cv.speed * dt);
      this.cvPlaceConvoy(dt, t);
      this.cvRide(dt);
      fc.update(dt, t);
      // a burner's blood on the cage: its light there, and the cage's light going red where it's eaten
      post.burn = Math.max(0, (post.burn ?? 0) - dt);
      burnLight.intensity = THREE.MathUtils.lerp(burnLight.intensity, post.burn > 0 ? 18 : 0, Math.min(1, dt * 8));
      burnLight.position.copy(cage.position);
      for (const m of fc.members) {
        if (m.side !== 'rage' || !m.alive || m.vel.lengthSq() < 60) continue;
        if (Math.random() < dt * 40) trails.emit(1, (q, v) => { q[0] = m.pos.x; q[1] = m.pos.y + m.hips; q[2] = m.pos.z; v[0] = v[1] = v[2] = 0; }, { life: 0.5, size: [0.5, 0], color: [[2.4, 0.2, 0.06, 1], [0.6, 0.02, 0.01, 0]] });
      }
      trails.update(dt, t, engine.camera, engine.renderer);
      atro.update(dt, t);
    });
    return cv;
  },

  // A shot in the convoy's frame while it flies: `off` and `look` from `cv.at`, eased to `to` ([off, look, fov]) over
  // `dur`. (Cut and moved to where it was, the convoy flew out of the frame within seconds: Sinestro talked to the stars.)
  // A cut or move of the director's own ends it.
  cvShot(off, look, fov, to = null, dur = 0) {
    const cv = this.cv, director = this.director;
    director.cut(_a.copy(cv.at).add(off), _b.copy(cv.at).add(look), fov);
    cv.ride = { id: director.shot, o0: off.clone(), l0: look.clone(), o: off.clone(), l: look.clone(), fov, to, dur, k: 0 };
  },
  cvRide(dt) {
    const cv = this.cv, r = cv.ride, director = this.director;
    if (!r) return;
    if (director.shot !== r.id || director.mode !== 'shot') { cv.ride = null; return; }
    if (r.to && r.dur > 0 && r.k < 1) {
      r.k = Math.min(1, r.k + dt / r.dur);
      const e = ease.inOut(r.k);
      r.o.lerpVectors(r.o0, r.to[0], e);
      r.l.lerpVectors(r.l0, r.to[1], e);
      if (r.to[2]) director.fov = r.fov + (r.to[2] - r.fov) * e;
    }
    director.pos.copy(cv.at).add(r.o);
    director.look.copy(cv.at).add(r.l);
  },

  // The convoy each frame: the cage along the way (a slow bob in it), Sinestro kneeling in it, the held escort at their
  // places flying with it and their rings' lines to it
  cvPlaceConvoy(dt, t = 0) {
    const cv = this.cv, { cage, post, escort, sin, tows } = cv;
    cv.bob += dt;
    cage.position.copy(cv.at).add(_a.set(0, Math.sin(cv.bob * 0.7) * 0.12, 0));
    cage.userData.set('uTime', t);
    post.sync();
    if (cv.inCage) sin.place(_h.copy(cage.position).add(V(0, -1.02, 0)), Math.PI);
    const pitch = cv.moving ? 0.85 : 0.05;
    for (const [i, m] of escort.entries()) {
      if (m.mode === 'hold' && m.held !== false && m.alive) {
        m.place(_b.copy(cv.at).add(m.off).add(_a.set(0, Math.sin(cv.bob * 0.9 + i * 1.7) * 0.18, 0)), Math.PI);
        m.pivot.quaternion.setFromAxisAngle(_X, THREE.MathUtils.lerp(m.pivot.userData.pitch ?? pitch, pitch, Math.min(1, dt * 2)));
        m.pivot.userData.pitch = THREE.MathUtils.lerp(m.pivot.userData.pitch ?? pitch, pitch, Math.min(1, dt * 2));
        m.flyState.k = cv.moving ? 0.75 : 0.15;
      }
      // the line from the ring to the cage's near side, while they tow
      const tow = tows[i], on = cv.towed && m.alive && m.mode === 'hold';
      tow.visible = on;
      // (the ring arm out at the cage while it tows)
      if (on !== !!m.towing) { m.towing = on; m.point(on ? () => cage.position : null); }
      if (!on) continue;
      const from = m.ringAt(_a), to = _b.copy(cage.position).addScaledVector(_h.subVectors(from, cage.position).normalize(), CAGE_R);
      tow.position.copy(from);
      tow.scale.set(1, 1, Math.max(0.01, from.distanceTo(to)));
      tow.lookAt(to);
      tow.userData.set('uTime', t);
    }
  },

  // Atrocitus as the story flies him: his figure, an animator, the glow he comes in on
  cvMakeAtrocitus(lane, ch) {
    const rig = createAtrocitus(ch.atrocitus);
    rig.ru.uRage.value = 0.25; // (his red lit, not burning white)
    const holder = new THREE.Group(), pivot = new THREE.Group(), hips = rig.hipsHeight * rig.root.scale.y;
    holder.add(pivot);
    pivot.position.y = hips;
    pivot.add(rig.root);
    rig.root.position.set(0, -hips, 0);
    lane.scene.add(holder);
    holder.visible = false;
    const anim = new Animator(rig), state = { k: 0 };
    anim.play(flight(state), 0);
    anim.look.maxYaw = 0.8;
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,255,255,1)', 'rgba(255,60,30,0.3)'), color: new THREE.Color(2.2, 0.25, 0.08), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
    glow.scale.setScalar(9);
    lane.scene.add(glow);
    const light = new THREE.PointLight(0xff2a10, 0, 30, 1.4);
    lane.scene.add(light);
    const a = { rig, holder, pivot, anim, state, hips, glow, light, yaw: 0,
      place(p, yaw = a.yaw) { a.yaw = yaw; holder.position.copy(p); holder.rotation.set(0, yaw, 0); },
      update(dt) {
        if (!holder.visible) return;
        anim.update(dt);
        // (in a battle as one of ours, Kept.js `kpLooseAtro`: his figure's in its member's holder, and his light with it)
        glow.position.copy(a.member ? a.member.pos : holder.position).y += hips + 0.2;
        light.position.copy(glow.position);
      },
    };
    return a;
  },

  // one of theirs out of a rift, or one of the Reds out of the dark
  cvSpawn(side, kind, from) {
    const cv = this.cv, pool = side === 'rage' ? cv.redPool : cv.scPool;
    const rig = pool.pop() ?? (side === 'rage' ? createRedLantern(this.assets.characters.abin, { seed: 700 + Math.floor(Math.random() * 999) }) : createSinestroCorpsman(this.assets.characters.abin, { seed: 800 + Math.floor(Math.random() * 999) }));
    if (!rig.ring) { const r = createRing(); (side === 'rage' ? redRing : fearRing)(r); this.attachRing(r, rig); rig.ring = r; }
    rig.root.visible = true;
    const at = from.clone().add(_a.set((Math.random() - 0.5) * 8, (Math.random() - 0.5) * 5, (Math.random() - 0.5) * 8));
    const m = cv.fc.add({ rig, ring: rig.ring, side, kind, tower: cv.post, at, fly: side === 'rage' ? rageFlight : flight });
    if (kind === 'fighter' || kind === 'red') m.state = 'fight';
    return m;
  },

  // ---- the chapter
  async convoy() {
    const { ui } = this;
    this.takeControl();
    ui.objective(null);
    ui.clock(this.save.info('convoy').clock);
    if (!this.cv) {
      // (played on from the cold open: the lane built behind a loading screen of its own)
      if (!ui.load) ui.loadStart('Part Nine · The transfer', [['props', 'Loading the lane', 1], ['scene', 'Building the convoy', 2], ['shaders', 'Getting the light right', 2]]);
      await this.buildConvoy((k, x) => ui.loadStage(k, x));
    }
    const cv = this.cv;
    await this.cvOpens(cv);
    await this.cvFlight(cv);
    await this.cvAmbush(cv);
    await this.cvScFight(cv);
    await this.cvReds(cv);
    await this.cvRedFight(cv);
    await this.cvAtrocitus(cv);
    await this.cvEnd(cv);
  },

  cvEnter(cv) {
    const { player, powers, audio } = this, lane = cv.lane;
    this.show(lane);
    this.world = 'space';
    this.cvActive = true;
    if (player.rig !== this.suit) this.putOnSuit();
    this.rmDim?.(this.suit, 1);
    this.halTaken?.(0);
    powers.attach({ scene: lane.scene, physics: lane.physics, ...lane.airBounds() });
    powers.setCharge(100);
    powers.health = powers.maxHealth ?? 100;
    Object.assign(powers.enabled, { hud: true, constructs: true, flight: true });
    for (const id of ['hammer', 'staff', 'bubble']) this.learn(id, false);
    this.hud.show(true);
    this.ambience(audio.wind(0.02), audio.pad([41.2, 49, 61.7], 0.03, { cutoff: 380 }));
    const start = cv.at.clone().add(HAL_OFF);
    player.spawn(lane.physics, lane.scene, start, Math.PI);
    player.airborne(V(0, 0, -SPEED));
    return start;
  },

  // ---- 1. Out of the jump: the cage between the six of them, Korugar ahead
  async cvOpens(cv) {
    const { ui, director, audio, engine } = this, g = engine.gradeUniforms;
    g.uFlashColor.value.setRGB(0.55, 1.6, 0.75);
    g.uFlash.value = 1;
    this.cvEnter(cv);
    cv.moving = true;
    cv.inCage = true;
    const { sin, cage } = cv;
    sin.object.visible = true;
    sin.anim.play(still(POSES.kneel, 0.8), 0);
    sin.bl.stance(null);
    cv.bands = this.rmBands(sin, cv.lane);
    cv.speed = SPEED;
    this.cvPlaceConvoy(0);
    // Hal with them, in their flight, till he's given it
    cv.halHold = this.sgHold(POSES.flyFast, 0);
    const player = this.player;
    cv.halCarry = onFrame(() => {
      player.object.position.copy(cv.at).add(HAL_OFF);
      player.object.rotation.set(0, Math.PI, 0);
      player.pivot.quaternion.setFromAxisAngle(_X, 0.85);
    });
    // the convoy from ahead and below, the planet over them: then close on him in the cage (every shot in the convoy's
    // frame, flying with it)
    this.cvShot(V(8, -3, -26), V(0, 1, 0), 46, [V(5, -1.5, -19), V(0, 0.8, 0), 44], 6);
    await this.warmUp(cv.lane.scene, null, [cv.lane.scene], (k) => ui.loadStage('shaders', k));
    ui.loadEnd();
    if (ui.fadeLevel > 0) ui.fade(0, 0.05); // (played on from the cold open, which ends on black)
    audio.arrive();
    await tween(1.1, (k) => (g.uFlash.value = 1 - k), ease.out);
    this.cvActive = true;
    await this.say('ringCv1', { name: 'The ring' });
    await this.sayAs(cv.escort[0].rig, 'katmaCv1');
    // Sinestro on his knees in the light, his eyes up at Hal through it
    const cage0 = cage.position.clone().sub(cv.at), sinHead = sin.rig.bonePosition('head', V(0, 0, 0)).sub(cv.at);
    this.cvShot(cage0.clone().add(V(-1.9, 0.4, -2.6)), sinHead, 36, [cage0.clone().add(V(-1.6, 0.35, -2.2)), sinHead, 34], 4);
    sin.anim.lookAt(() => this.player.rig.bonePosition('head', _h), 0.6);
    await this.sayAs(sin.rig, 'sinCv1');
    const kHead = cv.escort[0].rig.bonePosition('head', V(0, 0, 0)).sub(cv.at);
    this.cvShot(kHead.clone().add(V(1.2, -0.1, -2.4)), kHead, 34);
    await this.sayAs(cv.escort[0].rig, 'katmaCv2');
  },

  // ---- 2. The flight in: stay with the convoy while he talks, to the rubble's edge
  async cvFlight(cv) {
    const { ui, player } = this;
    cv.halCarry();
    player.pivot.quaternion.identity();
    cv.halHold.release(V(0, 0, -cv.speed));
    player.camYaw = 0;
    player.camPitch = 0.25;
    this.giveControl('Fly with the convoy');
    this.hud.tutorial({ kicker: 'The transfer', n: 1, of: 1, title: 'With the convoy', html: 'Keep close to the cage: <b>W</b> to fly on, <kbd>Space</kbd> up, <kbd>C</kbd> down, <kbd>Shift</kbd> to boost. Out here there is nowhere to land.' });
    wait(9).then(() => this.hud.tutorial(null));
    let warnT = 6;
    const keep = onFrame((dt) => {
      if (!player.flying) player.airborne(V(0, 0, 0)); // (nowhere to land out here)
      warnT -= dt;
      const d = player.position.distanceTo(cv.cage.position);
      if (d > 70 && warnT <= 0) { warnT = 8; this.ringSay('ringCvFar'); }
      if (d > 150) { player.place(cv.at.clone().add(HAL_OFF), Math.PI); player.airborne(V(0, 0, -SPEED)); }
    });
    const talk = async () => {
      await wait(2.5);
      await this.sayAs(cv.sin.rig, 'sinCv2', { skip: false });
      await this.say('halCv1', { skip: false });
      await this.sayAs(cv.sin.rig, 'sinCv3', { skip: false });
      await wait(2);
      await this.say('halCv2', { skip: false });
      await wait(1.5);
      await this.sayAs(cv.escort[1].rig, 'rkCv1', { skip: false });
      await this.sayAs(cv.escort[2].rig, 'rkfCv1', { skip: false });
    };
    const chat = talk().catch(console.warn);
    await waitFor(() => cv.at.z <= STOP_Z + 70);
    await chat;
    await waitFor(() => cv.at.z <= STOP_Z + 40);
    keep();
    this.cvKeep = onFrame(() => { if (!player.flying && player.control) player.airborne(V(0, 0, 0)); });
  },

  // ---- 3. The rifts: the Sinestro Corps come for him
  async cvAmbush(cv) {
    const { audio, director } = this;
    this.ringSay('ringCv2');
    audio.rift(true);
    const c = V(0, 0, STOP_Z);
    cv.rifts = RIFTS.map((r, i) => { const rift = this.openRift(cv.lane, c.clone().add(r), 9 + (i % 2) * 3, 1.5, { palette: 'antimatter' }); tween(1.4 + i * 0.25, (k) => (rift.open = ease.out(k))); return rift; });
    cv.moving = false;
    await waitFor(() => cv.at.z <= STOP_Z + 0.01);
    this.takeControl();
    director.cut(cv.cage.position.clone().add(V(10, 3, 12)), c.clone().add(RIFTS[0]), 50);
    director.move(cv.cage.position.clone().add(V(7, 2, 9)), c.clone().add(RIFTS[0]).lerp(cv.cage.position, 0.4), 3, ease.inOut, 48);
    await this.sayAs(cv.escort[0].rig, 'katmaCv3', { skip: false });
    // the first of them through
    for (const [kind, ri, after] of SC_WAVES[0].slice(0, 2)) { await wait(after); this.cvSpawn('fear', kind, c.clone().add(RIFTS[ri])); }
    await this.sayAs(cv.sin.rig, 'sinCv4');
    await this.say('scCv1', { skip: false });
  },

  // the escort let loose to fight round the cage
  cvLoose(cv) {
    for (const m of cv.escort) if (m.alive) { m.mode = 'fight'; m.held = false; m.pivot.quaternion.identity(); m.point(null); }
    cv.towed = false;
  },

  // ---- 4. The fight for the cage: keep the wreckers' chains off it
  async cvScFight(cv) {
    const { powers, hud, ui } = this, { fc, post } = cv;
    this.cvLoose(cv);
    this.giveControl('Keep the Sinestro Corps off the cage');
    powers.choose(CONSTRUCTS.findIndex((c) => c.id === 'fist'));
    this.sayAs(cv.escort[0].rig, 'katmaCv4', { skip: false }).catch(console.warn);
    hud.tutorial({ kicker: 'The transfer', n: 1, of: 1, title: 'Break the chains', html: 'Their wreckers are chaining the cage to drag it into a rift. <b>Hit a wrecker</b> to break its chain. Bolts and lances: the shield (<kbd>F</kbd>) stops them; raised just as one lands, it throws it back.' });
    wait(11).then(() => hud.tutorial(null));
    fc.wrecking = true;
    post.integrity = 1;
    const said = new Set(), once = (key, rig) => { if (said.has(key)) return; if (this.sgLine(key, rig)) said.add(key); };
    let beaten = 0;
    fc.onBeaten = (m) => { if (m.side !== 'fear') return; beaten++; if (beaten === 2) this.sgLine('halCvB2', null); else if (beaten === 4) this.sgLine('halCvB1', null); };
    fc.onHurtHal = () => { if (Math.random() < 0.12) this.sgLine('scCvB1', null); };
    const watch = onFrame(() => {
      hud.towers([{ name: post.name, integrity: post.integrity, wreckers: post.wreckers, down: post.down }]);
      if (post.integrity < 0.66 && post.wreckers > 0) once('katmaCvB1', cv.escort[0].rig);
      if (post.integrity < 0.4 && post.wreckers > 1) once('rkCvB1', cv.escort[1].rig);
      if (post.integrity < 0.25 && post.wreckers > 0) once('katmaCvB2', cv.escort[0].rig);
    });
    const c = V(0, 0, STOP_Z), lost = () => post.integrity <= 0;
    // the rest of the first wave (two came through at the ambush), then the second as the first thins
    for (const [kind, ri, after] of SC_WAVES[0].slice(2)) { await wait(after); this.cvSpawn('fear', kind, c.clone().add(RIFTS[ri])); }
    await waitFor(() => fc.alive.length <= 1 || lost());
    if (lost()) { watch(); return this.cvLost('sc'); }
    once('rkfCvB1', cv.escort[2].rig);
    for (const [kind, ri, after] of SC_WAVES[1]) { await wait(after); if (lost()) break; this.cvSpawn('fear', kind, c.clone().add(RIFTS[ri])); }
    // (until all but a few are beaten: the Reds come while the last of them are still at it)
    await waitFor(() => fc.alive.length <= 2 || lost());
    watch();
    if (lost()) return this.cvLost('sc');
    fc.onBeaten = fc.onHurtHal = null;
    ui.objective(null);
  },

  // the cage lost: a card, and the chapter again
  async cvLost(which) {
    const { ui, audio } = this;
    this.takeControl();
    this.hud.towers(null);
    this.hud.tutorial(null);
    audio.failure();
    await ui.fade(1, 1.4);
    if (which === 'sc') await ui.screen({ kicker: 'The transfer', title: 'SINESTRO IS FREE', body: 'The Sinestro Corps dragged the cage into a rift. Keep the wreckers off it: hit one to break its chain, and go to the side with the most chains on it.', buttons: ['Restart checkpoint'] });
    else await ui.screen({ kicker: 'The transfer', title: 'THE CAGE BURNED', body: 'The Red Lanterns’ blood ate through the cage. Knock the burners off it, and stay out of the stream: no shield stops it.', buttons: ['Restart checkpoint'] });
    this.save.resumeAfterReload('convoy');
    await new Promise(() => {});
  },

  // ---- 5. Red out of the dark: Torvin, one of theirs, and the voice from the dark
  async cvReds(cv) {
    const { director, audio, player, ui } = this, { fc, escort } = cv;
    this.ringSay('ringCv3');
    await wait(1.2);
    this.takeControl();
    const held = this.cvHoldAll(cv);
    this.hud.towers(null);
    const torvin = escort[1], c = cv.cage.position;
    // the last of the Sinestro Corps held where they are, one of them nearest the cage
    const scLeft = fc.alive.filter((m) => m.side === 'fear');
    // a Red come in out of the dark behind Torvin
    const rAt = torvin.pos.clone().add(V(4.2, 1.4, 3.2));
    const red = this.cvSpawn('rage', 'red', rAt);
    red.mode = 'hold';
    red.place(rAt, yawTo(rAt, torvin.pos));
    torvin.mode = 'hold';
    torvin.place(torvin.pos.clone(), yawTo(torvin.pos, c));
    torvin.pivot.quaternion.identity();
    audio.growl?.(1.0);
    // the two of them from the sun's side (lit, not against it): Torvin nearer, the Red over his shoulder
    const mid = torvin.pos.clone().lerp(red.pos, 0.5).add(V(0, 1.3, 0)), line = red.pos.clone().sub(torvin.pos).setY(0).normalize();
    const perp = V(line.z, 0, -line.x), sun = cv.lane.kSun;
    if (perp.dot(sun) < 0) perp.negate();
    director.cut(mid.clone().addScaledVector(perp, 5.4).addScaledVector(line, -1.4).add(V(0, 0.5, 0)), mid, 36);
    await this.say('katmaCv5', { skip: false });
    // its blood across him
    const spew = this.cvSpew(red, () => torvin.rig.bonePosition('chest', _h), 1.6);
    await wait(0.4);
    this.sayAs(torvin.rig, 'rkCv2', { skip: false }).catch(console.warn);
    await this.cvBurn(torvin, 1.8);
    await spew;
    this.ringSay('ringCv4');
    // his ring off his hand and away, looking for whoever comes next
    this.cvRingAway(torvin);
    await wait(0.6);
    // and one of theirs: a Red on him before he can turn
    const sc = scLeft[0];
    if (sc) {
      sc.mode = 'hold';
      const red2 = this.cvSpawn('rage', 'red', sc.pos.clone().add(V(-8, 4, 6)));
      red2.mode = 'hold';
      const r2 = sc.pos.clone().add(V(-6, 2, 5));
      red2.place(r2, yawTo(r2, sc.pos));
      director.cut(sc.pos.clone().add(V(4, 2.4, 4.5)), sc.pos.clone().add(V(0, 1.2, 0)), 44);
      const s2 = this.cvSpew(red2, () => sc.rig.bonePosition('chest', _h), 1.4);
      await wait(0.3);
      this.say('scCv2', { skip: false }).catch(console.warn);
      await this.cvBurn(sc, 1.6);
      await s2;
      red2.mode = 'fight';
      red2.state = 'fight';
    }
    // the rest of theirs back through their rifts, the rifts shut behind them: wide, from over the cage
    director.cut(c.clone().add(V(-6, 9, 26)), c.clone().add(V(0, 2, -8)), 62);
    await this.cvFlee(cv);
    // the voice from the dark, and his answer
    director.cut(c.clone().add(V(-2.2, 0.3, -2.8)), cv.sin.rig.bonePosition('head', V(0, 0, 0)), 34);
    await this.say('atroCv1', { skip: false });
    await this.sayAs(cv.sin.rig, 'sinCv5');
    for (const m of held) if (m.alive) m.mode = 'fight';
    red.mode = 'fight';
    red.state = 'fight';
    void player; void ui;
  },

  // everyone in the battle held where they are (still animated: FearCorps runs on), for a cutscene; returns who was
  // fighting
  cvHoldAll(cv) {
    const held = cv.fc.members.filter((m) => m.alive && m.mode !== 'hold');
    for (const m of held) {
      if (m.action) m.endAction(1.5);
      m.mode = 'hold';
      m.held = false;
      m.rb?.setLinvel({ x: 0, y: 0, z: 0 }, true);
    }
    return held;
  },

  // what's left of the Sinestro Corps back into the nearest rift, and the rifts shut behind them
  async cvFlee(cv) {
    const fc = cv.fc, c = V(0, 0, STOP_Z), going = fc.alive.filter((m) => m.side === 'fear');
    for (const m of going) {
      m.alive = false;
      m.tg.alive = false;
      this.powers.removeTarget(m.tg);
      m.dropBody = true;
      m.mode = 'hold';
      m.flyState.k = 0.8;
      const rift = RIFTS.reduce((best, r) => (c.clone().add(r).distanceTo(m.pos) < c.clone().add(best).distanceTo(m.pos) ? r : best));
      m.to = c.clone().add(rift);
      m.from = m.pos.clone();
    }
    await tween(1.4, (k) => {
      for (const m of going) {
        m.place(_a.lerpVectors(m.from, m.to, ease.in(k)), yawTo(m.from, m.to));
        m.pivot.quaternion.setFromAxisAngle(_X, 1.1 * Math.min(1, k * 2));
      }
    }, ease.linear);
    for (const m of going) { m.holder.visible = false; m.gone = true; }
    for (const r of cv.rifts) r.close?.();
  },

  // a Red's blood out of its mouth at a point, for the story (the fight's own is FearCorps's)
  cvSpew(m, at, dur) {
    const fc = this.cv.fc, from = V(0, 0, 0), dir = V(0, 0, 0);
    this.audio.spew?.(dur);
    let t = 0;
    return new Promise((done) => {
      const stop = onFrame((dt) => {
        t += dt;
        m.mouthAt(from);
        dir.subVectors(at(), from).normalize();
        m.yaw = Math.atan2(dir.x, dir.z);
        m.holder.rotation.set(0, m.yaw, 0);
        fc.spewFx(from, dir, dt);
        fc.streamFor(m).show(from, dir, Math.min(15, _b.subVectors(at(), from).length() + 0.5), Math.min(1, t * 6) * (1 - Math.max(0, (t - dur + 0.2) / 0.2)));
        if (t >= dur) { stop(); fc.streamFor(m).visible = false; done(); }
      });
    });
  },

  // one of them burned to nothing by it: the red line up through him, and gone
  async cvBurn(m, dur) {
    const u = m.rig.u;
    m.alive = false;
    if (m.tg) { m.tg.alive = false; this.powers.removeTarget(m.tg); }
    u.uDissolveOn.value = 1; u.uDissolveSign.value = 1; u.uEdgeColor.value.setRGB(3.0, 0.4, 0.1);
    const fc = this.cv.fc;
    await tween(dur, (k) => {
      u.uDissolve.value = -0.1 + 1.2 * k;
      if (Math.random() < 0.6) fc.blood.emit(2, (q, v) => { q[0] = m.pos.x + (Math.random() - 0.5) * 0.8; q[1] = m.pos.y + m.hips * 2 * k; q[2] = m.pos.z + (Math.random() - 0.5) * 0.8; v[0] = (Math.random() - 0.5) * 1.5; v[1] = 1 + Math.random() * 2; v[2] = (Math.random() - 0.5) * 1.5; }, { life: 0.7, size: [0.3, 0.6], color: [[2.8, 0.5, 0.1, 1], [0.6, 0.03, 0.01, 0]] });
    }, ease.inOut);
    m.holder.visible = false;
    m.gone = true;
  },

  // a fallen Lantern's ring: off the hand and away into the dark, its light on, to find whoever comes next
  cvRingAway(m) {
    const ring = m.ring;
    if (!ring) return;
    const p = ring.getWorldPosition(V(0, 0, 0));
    this.cv.lane.scene.attach(ring);
    ring.position.copy(p);
    ring.scale.multiplyScalar(1.6);
    const dir = V(0.6, 0.5, 0.6).normalize(), vel = V(0, 0.4, 0);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,255,255,1)', 'rgba(120,255,170,0.3)'), color: new THREE.Color(0.5, 2.2, 1.0), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    glow.scale.setScalar(0.5 / ring.scale.x);
    ring.add(glow);
    let t = 0;
    const stop = onFrame((dt) => {
      t += dt;
      if (t > 0.8) vel.lerp(dir.clone().multiplyScalar(60), Math.min(1, dt * 1.5));
      ring.position.addScaledVector(vel, dt);
      ring.rotation.y += dt * 4;
      if (t > 6) { stop(); ring.removeFromParent(); }
    });
  },

  // ---- 6. The Reds' fight: their blood off the cage, and out of the stream
  async cvRedFight(cv) {
    const { hud, ui, powers } = this, { fc, post } = cv;
    this.giveControl('Keep the Red Lanterns off the cage');
    this.sayAs(cv.escort[0].rig, 'katmaCv6', { skip: false }).catch(console.warn);
    for (const m of cv.escort) if (m.alive) { m.mode = 'fight'; m.pivot.quaternion.identity(); }
    wait(2.5).then(() => this.ringSay('ringCvR1'));
    hud.tutorial({ kicker: 'The Red Lanterns', n: 1, of: 1, title: 'Their blood', html: 'When a Red’s head goes back and its mouth lights up, it’s about to spew its blood. <b>No shield stops it</b>: get out of the stream, behind a rock or over it. Its claws are blocked, and parried, like any blow. <b>Hit a burner</b> to knock it off the cage.' });
    wait(13).then(() => hud.tutorial(null));
    wait(6).then(() => this.sgLine('halCvR1', null));
    wait(14).then(() => this.sgLine('halCv3', null));
    post.integrity = Math.max(post.integrity, 0.85);
    const said = new Set(), once = (key, rig) => { if (said.has(key)) return; if (this.sgLine(key, rig)) said.add(key); };
    fc.onHurtHal = () => {};
    fc.onBeaten = (m) => { if (m.side === 'rage' && Math.random() < 0.5) this.sgLine('halCvR2', null); };
    const watch = onFrame(() => {
      hud.towers([{ name: post.name, integrity: post.integrity, wreckers: post.wreckers, down: post.down }]);
      if (post.burn > 0 && post.integrity < 0.7) once('katmaCvR1', cv.escort[0].rig);
      if (post.burn > 0 && post.integrity < 0.4) once('katmaCvR2', cv.escort[0].rig);
      if (post.integrity < 0.55) once('sinCv6', cv.sin.rig);
    });
    const lost = () => post.integrity <= 0;
    for (const [i, wave] of RED_WAVES.entries()) {
      for (const [kind, after] of wave) { await wait(after); if (lost()) break; this.cvSpawn('rage', kind, REDS_FROM.clone().add(_a.set((Math.random() - 0.5) * 60, (Math.random() - 0.5) * 30, 0))); }
      await waitFor(() => fc.alive.length === 0 || lost());
      if (lost()) { watch(); return this.cvLost('reds'); }
      if (i === 0) await wait(2.5);
    }
    watch();
    hud.towers(null);
    hud.tutorial(null);
    fc.onBeaten = fc.onHurtHal = null;
    ui.objective(null);
    void powers;
  },

  // ---- 7. Atrocitus: the cage eaten away, Sinestro by the throat, and Hal in his way
  async cvAtrocitus(cv) {
    const { director, audio, player, powers, engine } = this, g = engine.gradeUniforms, { atro, cage, sin, escort } = cv;
    await wait(1.0);
    this.takeControl();
    this.cvHoldAll(cv);
    this.cvKeep?.();
    const hold = this.sgHold(POSES.hover);
    // Hal beside the cage, the escort back at their places round it
    const c = cage.position.clone();
    player.object.position.copy(c.clone().add(V(-5.5, 0.6, 4.5)));
    player.object.rotation.set(0, yawTo(player.object.position, c), 0);
    for (const m of escort) if (m.alive) { const p = c.clone().add(m.off); m.mode = 'hold'; m.held = false; m.place(p, yawTo(p, c)); m.pivot.quaternion.identity(); m.flyState.k = 0.1; }
    player.lookAt(() => atro.rig.bonePosition('head', _h), 0.6);
    // a red star out of the rubble, coming: from beside the cage, out past it
    const from = c.clone().add(V(40, 18, -150)), stopAt = c.clone().add(V(0, 0.2, -4.2));
    atro.holder.visible = true;
    atro.place(from, yawTo(from, c));
    atro.state.k = 1;
    atro.glow.material.opacity = 1;
    atro.light.intensity = 40;
    atro.anim.lookAt(() => sin.rig.bonePosition('head', _h), 0.7);
    const watchAt = c.clone().add(V(-5.2, 1.5, 1.6));
    director.cut(watchAt, from.clone().lerp(stopAt, 0.3).add(V(0, 1.4, 0)), 46);
    audio.riser?.(2.6, 0.3);
    await tween(2.8, (k) => {
      const e = ease.out(k);
      atro.holder.position.lerpVectors(from, stopAt, e);
      atro.state.k = 1 - e * 0.85;
      atro.pivot.rotation.x = 1.2 * (1 - e);
      atro.glow.scale.setScalar(9 - 6 * e);
      director.look.lerp(_a.copy(atro.holder.position).add(V(0, 1.5, 0)).lerp(c, 0.25), 0.2);
    }, ease.linear);
    atro.place(stopAt, yawTo(stopAt, c));
    atro.pivot.rotation.x = 0;
    atro.light.intensity = 14;
    // Atrocitus from beside the cage, Sinestro in it at the edge of the frame
    const aHead = atro.rig.bonePosition('head', V(0, 0, 0));
    director.cut(aHead.clone().add(V(2.4, -0.25, 2.6)), aHead.clone().add(V(-0.2, -0.1, 0)), 36);
    director.move(aHead.clone().add(V(2.1, -0.2, 2.3)), aHead.clone().add(V(-0.2, -0.1, 0)), 5, ease.inOut, 34);
    await this.sayAs(atro.rig, 'atroCv2');
    director.cut(c.clone().add(V(-1.3, 0.2, -2.4)), sin.rig.bonePosition('head', V(0, 0, 0)), 34);
    await this.sayAs(sin.rig, 'sinCv7');
    // his blood over the cage, from the side: its light eaten red from where it lands
    director.cut(c.clone().add(V(7.5, 1.6, -1.6)), c.clone().add(V(0, 0.4, -2.0)), 44);
    const burn = this.cvAtroSpew(atro, () => cage.position, 1.7);
    await wait(0.4);
    audio.strain?.(1.4, 0.4);
    const cu = [cage.userData.u, cage.userData.ou].filter(Boolean), col0 = cu.map((u) => [u.uColor.value.clone(), u.uRim.value.clone()]);
    await tween(1.3, (k) => {
      cu.forEach((u, i) => { u.uColor.value.lerpColors(col0[i][0], RAGE.color, Math.min(1, k * 1.6)); u.uRim.value.lerpColors(col0[i][1], RAGE.rim, Math.min(1, k * 1.6)); });
      cage.userData.set('uForm', 1 - ease.in(k));
      cv.burnLight.intensity = 9 * (1 - k * 0.6);
    }, ease.linear);
    cage.visible = false;
    cv.bands?.remove();
    await burn;
    cv.inCage = false;
    cv.burnLight.intensity = 0;
    // the escort thrown off by it
    for (const m of escort) if (m.alive) { const away = m.pos.clone().sub(c).normalize(), p0 = m.pos.clone(); tween(0.8, (k) => m.place(p0.clone().addScaledVector(away, 4 * ease.out(k)), m.yaw)); }
    // by the throat, up at arm's length: his hand at the neck, Sinestro's hands at his wrist, the legs hanging
    const ar = atro.rig, sh = ar.restPos.upperArm_R, sc = ar.root.scale.y;
    const grip = V(sh.x * sc * 0.85, sh.y * sc + 0.3, 0.74); // (the hand's place in his frame: up and out before the shoulder)
    const neckH = sin.rig.restPos.neck.y * sin.rig.root.scale.y;
    const sinAt = (out) => out.copy(grip).add(V(0, -neckH, 0.06)).applyAxisAngle(_Y, atro.yaw).add(atro.holder.position);
    const neck = V(0, 0, 0), wrist = V(0, 0, 0);
    atro.anim.reach('R', () => sin.rig.bonePosition('neck', neck), { pole: V(0.5, -1, -0.2), rate: 5 });
    sin.anim.play(still(POSES.descend, 0.5), 0.4);
    sin.anim.lookAt(() => atro.rig.bonePosition('head', _h), 0.8);
    const s0 = sin.object.position.clone(), s1 = V(0, 0, 0);
    await tween(0.6, (k) => sin.place(s0.clone().lerp(sinAt(s1), ease.inOut(k)), atro.yaw + Math.PI), ease.linear);
    sin.anim.reach('L', () => atro.rig.bonePosition('foreArm_R', wrist).lerp(atro.rig.bonePosition('hand_R', _b), 0.7).add(V(0.04, 0.02, 0)), { pole: V(-0.5, -1, 0.3), rate: 6 });
    sin.anim.reach('R', () => atro.rig.bonePosition('foreArm_R', _a).lerp(atro.rig.bonePosition('hand_R', _b), 0.45).add(V(-0.04, -0.03, 0)), { pole: V(0.5, -1, 0.3), rate: 6 });
    const carry = onFrame(() => sin.place(sinAt(s1), atro.yaw + Math.PI));
    // from his right, the side of the arm that holds him: both of them in it
    const mid = atro.holder.position.clone().add(V(-0.1, 1.95, 0.45).applyAxisAngle(_Y, atro.yaw));
    director.cut(mid.clone().add(V(-3.6, -0.2, 0.9).applyAxisAngle(_Y, atro.yaw)), mid, 38);
    director.move(mid.clone().add(V(-3.1, -0.15, 1.3).applyAxisAngle(_Y, atro.yaw)), mid, 3, ease.inOut, 36);
    await wait(1.4);
    // Hal at him
    await this.say('halCv4', { skip: false });
    const h0 = player.object.position.clone(), h1 = atro.holder.position.clone().add(V(-2.5, 0.25, 2.5).applyAxisAngle(_Y, atro.yaw));
    player.animator.play(still(POSES.flyFast, 0.3), 0.3);
    audio.whoosh?.(0.8, 0.6);
    director.cut(h0.clone().add(V(-2.5, 1.4, 2.8)), h1.clone().add(V(0, 1.4, 0)), 50);
    await tween(0.55, (k) => player.object.position.lerpVectors(h0, h1, ease.in(k)), ease.linear);
    player.animator.play(still(POSES.hover, 0.4), 0.3);
    player.object.rotation.set(0, yawTo(h1, atro.holder.position), 0);
    atro.anim.lookAt(() => player.rig.bonePosition('head', _h), 0.7);
    // over Hal's right shoulder at him, Sinestro in his hand
    const hh = player.rig.bonePosition('head', V(0, 0, 0)), ah = atro.rig.bonePosition('head', V(0, 0, 0)), dd = ah.clone().sub(hh).setY(0).normalize();
    director.cut(hh.clone().addScaledVector(dd, -1.7).add(V(-dd.z * 0.55, 0.22, dd.x * 0.55)), ah.clone().lerp(hh, 0.15).add(V(0, -0.2, 0)), 38);
    await this.sayAs(atro.rig, 'atroCv3');
    // and in his face: his light drowned
    const s3 = this.cvAtroSpew(atro, () => player.rig.bonePosition('chest', _h), 1.1);
    g.uFlashColor.value.setRGB(1.6, 0.12, 0.05);
    await tween(0.5, (k) => (g.uFlash.value = k * 0.7), ease.in);
    powers.health = Math.max(8, powers.health * 0.3);
    powers.setCharge(2);
    this.rmDim(this.suit, 0.15);
    audio.hurt?.();
    director.shake?.(0.5, 0.8);
    const back = player.object.position.clone().sub(atro.holder.position).normalize();
    const p0 = player.object.position.clone();
    player.lookAt(null);
    player.animator.play(still(POSES.flail, 0.4), 0.2);
    tween(2.6, (k) => { player.object.position.copy(p0).addScaledVector(back, 26 * ease.out(k)); player.object.rotation.x = k * 2.4; }, ease.linear);
    await tween(0.9, (k) => (g.uFlash.value = 0.7 * (1 - k)), ease.out);
    await s3;
    this.ringSay('ringCv5');
    // away with him, toward Ysmault
    director.cut(p0.clone().addScaledVector(back, 20).add(V(1.5, 1, 1.5)), atro.holder.position.clone().add(V(0, 1.5, 0)), 40);
    await this.sayAs(atro.rig, 'atroCv4');
    const a0 = atro.holder.position.clone(), away = a0.clone().add(V(-120, 60, -500));
    atro.anim.lookAt(null);
    atro.state.k = 1;
    atro.glow.material.opacity = 1;
    audio.whoosh?.(1.4, 0.8);
    await tween(2.2, (k) => { atro.holder.position.lerpVectors(a0, away, ease.in(k)); atro.pivot.rotation.x = 1.3 * Math.min(1, k * 2); atro.holder.rotation.y = yawTo(a0, away); atro.glow.scale.setScalar(3 + 8 * k); }, ease.linear);
    carry();
    atro.anim.reach('R', null);
    sin.anim.reach('L', null);
    sin.anim.reach('R', null);
    atro.holder.visible = false;
    sin.object.visible = false;
    atro.light.intensity = 0;
    atro.glow.material.opacity = 0;
    this.cvHal = { p0, back, hold };
  },

  // Atrocitus's blood at a point, out of his mouth (his figure isn't a FearCorps member: its own mouth)
  cvAtroSpew(atro, at, dur) {
    const fc = this.cv.fc, from = V(0, 0, 0), dir = V(0, 0, 0);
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

  // ---- 8. Adrift: Katma's voice, and the dark (on into Odym, story/Odym.js, with Hal where this leaves him)
  async cvEnd(cv) {
    const { ui, director, player } = this, { p0, back, hold } = this.cvHal;
    const at = p0.clone().addScaledVector(back, 26);
    director.cut(at.clone().add(V(0.4, 2.6, 0.6)), at.clone().add(V(0, 1.0, 0)), 42);
    director.move(at.clone().add(V(0.3, 6, 0.4)), at.clone().add(V(0, 1.0, 0)), 7, ease.inOut, 46);
    player.animator.play(still(POSES.float, 0.3), 1.2);
    // (turning slowly as he goes, nothing to stop him)
    const drift = onFrame((dt) => { player.object.rotation.x += dt * 0.12; player.object.rotation.z += dt * 0.05; player.object.position.addScaledVector(back, dt * 0.8); });
    await wait(1.2);
    this.say('katmaCv7', { skip: false, style: 'radio' }).catch(console.warn);
    await wait(2.4);
    await this.say('halCv5', { skip: false });
    await ui.fade(1, 2.2);
    drift();
    hold.stop();
    this.cvActive = false;
    void cv;
  },
};
