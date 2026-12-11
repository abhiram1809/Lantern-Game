import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { wait, waitFor, tween, ease, onFrame } from '../engine/Time.js';
import { assetUrl } from '../engine/Assets.js';
import { createSinestro, yellowLantern, createKorugarian, blackLantern, createRing, createSapphire, createIndigo, createBlackAbin, createArinDead } from '../characters/Characters.js';
import { makePose, still, POSES } from '../characters/Poses.js';
import { sapFlight } from '../enemies/StarSapphire.js';
import { FearCorps, DEAD } from '../enemies/FearCorps.js';
import { Particles, Fire } from '../fx/Particles.js';
import { glowTexture } from '../fx/Textures.js';
import { SkyWar } from '../fx/SkyWar.js';
import { constructMesh, constructInfo } from '../powers/Constructs.js';
import { blackRing, fearRing, indigoRing } from './Exile.js';
import { ownSkin } from './Gym.js';
import { poolLight } from './Invasion.js';
import { fall, landFx, riseFrom, throwTo, THROWN } from './Rising.js';

// Part Ten's fifth chapter (`arin`, mixed into story/Night.js; methods and state `ar`): Korugar at night, out of Indigo-1's
// flash from Zamaron with Sinestro and Carol. Blackest Night #3-4 and Green Lantern #47-48: the Sinestro Corps losing their
// city's sky to the dead; Arin Sur, Abin Sur's sister and Sinestro's love, risen, reading his heart's colours (the dead see
// them); Abin Sur risen, at Hal; the two of them come back from two lights; four lights together, Hal's, Sinestro's,
// Carol's and Indigo-1's, end them (the comics'). The words, the staging and the hold that pushes the four lights in are ours.
// It uses the Zamaron chapter's helpers (story/Kept.js: kpLoose, kpMind, kpBack, kpBeam, kpTargets) and the park's
// (story/Remembrance.js: mpBlink, mpMarks, mpStaff) on its own state, which has their fields.
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const yawTo = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
// (the plaza's middle is the origin, north is -z; the statue lies where Part Six pulled it down: off its pedestal south
// along x 0, from z 6 to 18, its head at (1.3, 25). The pedestal's steps run out 9.4 m from the middle: everything's
// clear of them, on the statue's east side)
const HAL_AT = V(9, 0, 20); // out of her flash on the plaza's south-east, facing north
const SIN_AT = V(6.4, 0, 20.6), CAROL_AT = V(11.6, 0, 21), IG_AT = V(13.8, 0, 22.4);
const ARIN_FROM = V(12.6, 0, 6.8), ARIN_AT = V(6.4, 0, 14.2); // out of the dark to the north-east, a fire beyond her, to before Sinestro
const FIRES = [V(-30, 0, -6), V(28, 0, -16), V(-22, 0, 28), V(27, 0, 22)]; // what the dead have set burning round the plaza
const ABIN_AT = V(10.4, 0, 14.6); // where Abin Sur comes down, before Hal
const FOUR = { abin: V(8.2, 0, 12.4), arin: V(12.0, 0, 12.0), hal: V(10.0, 0, 21.0), sin: V(7.0, 0, 21.2), carol: V(13.0, 0, 21.4), ig: V(15.6, 0, 22.4) };
const FIGHT = { floor: 22, maxT: 170, pairs: 2 }; // (the leaders: back to their feet from this many pairs of lights each before the four are needed)
const HOLD = { push: 0.16, back: 0.09, min: 0, done: 0.985 }; // the four lights' push while he holds, the dead's push back
const _a = V(0, 0, 0);

export const ArinChapter = {
  async buildArin(stage) {
    stage('props', 0);
    await this.assets.characters.more(['sapphire', 'indigo1', 'arinDead']).catch(console.warn);
    stage('props', 1);
    stage('scene', 0);
    const kor = this.setupKorugar();
    kor.night(true);
    kor.fallen();
    for (const m of [kor.crowdDown, kor.crowdUp, kor.forecourt?.down, kor.forecourt?.up]) if (m) m.visible = false;
    // (the night lifted for this chapter: at Part Six's it was black shapes on a black plaza, the hands and faces unseen)
    kor.sun.intensity = 1.05;
    kor.hemi.intensity = 0.9;
    if (kor.lightBase) kor.lightBase.hemi = 0.9;
    kor.scene.userData.exposure = 1.4;
    stage('scene', 1);
    stage('people', 0);
    await this.arFor();
    stage('people', 1);
    await this.warmUp(kor.scene, null, [kor.scene], (k) => stage('shaders', k), { near: V(0, 0, 10), radius: 140 });
  },

  async arFor() {
    if (this.ar) return this.ar;
    const ch = this.assets.characters, kor = this.kor, { engine, powers, player, audio, director } = this;
    const ar = (this.ar = { z: kor, f: kor, floorY: 0 });
    const active = () => this.arActive;
    const shade = (rig) => rig.root.traverse((o) => { if (o.isMesh) { o.castShadow = !o.userData.twin; o.receiveShadow = true; } });
    // ---- ours: Sinestro, Carol, Indigo-1 (each a companion of this scene's)
    if (ch.abin) {
      const sr = createSinestro(ch.abin);
      yellowLantern(sr, 1);
      sr.su.uEyeGlow.value = 0.8;
      shade(sr);
      const s = (ar.sin = this.companion(kor, sr, { spread: 0, look: 0.85, stances: {}, active }));
      s.mode = 'stand';
      s.ring = fearRing(createRing());
      this.attachRing(s.ring, sr, 'middle', 'R');
      s.holder.visible = false;
    }
    if (ch.sapphire) {
      const rig = createSapphire(ch.sapphire);
      shade(rig);
      rig.eyeGlow(0.25);
      const c = (ar.carol = this.companion(kor, rig, { spread: 0.05, adduct: 0.04, look: 0.75, stances: {}, groundStance: true, active }));
      c.mode = 'stand';
      c.ring = this.violetRing();
      this.attachRing(c.ring, rig, 'middle', 'R');
      c.holder.visible = false;
    }
    if (ch.indigo1) {
      const rig = createIndigo(ch.indigo1);
      ownSkin(rig);
      const c = (ar.indigo = this.companion(kor, rig, { spread: 0.08, adduct: 0.06, look: 0.7, stances: {}, active }));
      c.mode = 'stand';
      c.holder.visible = false;
      c.ring = indigoRing(createRing());
      this.attachRing(c.ring, rig, 'middle', 'L');
      const staff = await new GLTFLoader().loadAsync(assetUrl('models/indigo_staff.glb')).then((g) => g.scene).catch(() => null);
      if (staff) ar.staff = this.mpStaff(c, staff, kor.scene);
    }
    // ---- theirs: Abin Sur and Arin Sur risen, and Korugar's dead
    if (ch.abin) {
      const rig = createBlackAbin(ch.abin);
      shade(rig);
      const a = (ar.abin = this.companion(kor, rig, { spread: 0.04, look: 0.8, stances: {}, active }));
      a.mode = 'script';
      a.ring = blackRing(createRing());
      this.attachRing(a.ring, rig, 'middle', 'R');
      a.holder.visible = false;
      ar.dead = [301, 307, 313, 319, 325, 331].map((seed) => {
        const r = createKorugarian(ch.abin, { seed });
        blackLantern(r, 1);
        shade(r);
        const ring = blackRing(createRing());
        this.attachRing(ring, r, 'middle', 'R');
        r.root.visible = false;
        r.root.position.set(0, -300, 0);
        kor.scene.add(r.root);
        return { rig: r, ring, member: null };
      });
    }
    if (ch.arinDead) {
      const rig = createArinDead(ch.arinDead);
      shade(rig);
      const c = (ar.arin = this.companion(kor, rig, { spread: 0.05, adduct: 0.04, look: 0.8, stances: {}, groundStance: true, active }));
      c.mode = 'script';
      c.ring = blackRing(createRing());
      this.attachRing(c.ring, rig, 'middle', 'R');
      c.holder.visible = false;
    }
    // (the light of Indigo-1's flash, the four lights' when they meet, and Sinestro's ring and Carol's on them: lamps of the
    // city's pool, so nothing recompiles)
    ar.glow = new THREE.PointLight(0x7a5cff, 0, 9, 2);
    ar.four = new THREE.PointLight(0xffffff, 0, 16, 2);
    ar.sinLight = new THREE.PointLight(0xffc840, 0, 7, 2);
    ar.carolLight = new THREE.PointLight(0xc060ff, 0, 6, 2);
    // (and the black's own on Abin and Arin, pale, in front of and over them: black on the dark plaza, only their eyes and
    // symbols showed)
    ar.abinLight = new THREE.PointLight(0xb8b0ff, 0, 6, 2);
    ar.arinLight = new THREE.PointLight(0xb8b0ff, 0, 6, 2);
    kor.scene.add(ar.glow, ar.four, ar.sinLight, ar.carolLight, ar.abinLight, ar.arinLight);
    for (const l of [ar.glow, ar.four, ar.sinLight, ar.carolLight, ar.abinLight, ar.arinLight]) poolLight(kor, l);
    // (fires round the plaza, where the dead have been at the city: flames, smoke and embers, their light the pool's)
    ar.fires = FIRES.map((p, i) => { const f = new Fire(p, { radius: 0.9 + (i % 2) * 0.4, rate: 90, height: 1.6 + (i % 2) * 0.6, smokeColor: [[0.012, 0.011, 0.014, 0.55], [0.018, 0.017, 0.022, 0]] }); kor.scene.add(f.group); kor.lamps.adopt(f.light); return f; });
    ar.flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,255,255,1)', 'rgba(160,120,255,0.4)'), color: new THREE.Color(0.9, 0.6, 2.2), blending: THREE.AdditiveBlending, transparent: true, opacity: 0, depthWrite: false }));
    ar.flash.visible = false;
    kor.scene.add(ar.flash);
    ar.motes = new Particles(600, { additive: true, drag: 0.6, turbulence: 0.6, gravity: -0.3 });
    ar.ash = new Particles(600, { additive: false, soft: 0.5, puffy: true, gravity: -0.3, drag: 1.2, turbulence: 0.8 });
    kor.scene.add(ar.motes.points, ar.ash.points);
    // the four lights' beams, the dead's two back at them, and where they meet
    const COL = { will: new THREE.Color(0.3, 1.5, 0.55), fear: new THREE.Color(1.6, 1.15, 0.2), love: new THREE.Color(0.9, 0.3, 1.5), indigo: new THREE.Color(0.55, 0.4, 1.6), death: new THREE.Color(0.32, 0.28, 0.48) };
    ar.beams = Object.fromEntries(['will', 'fear', 'love', 'indigo', 'death', 'death2'].map((k) => [k, this.kpBeam(kor, COL[k.replace('2', '')])]));
    // (all four lights in it: white, not the ring's green)
    ar.ball = constructMesh(new THREE.SphereGeometry(0.5, 24, 16), { uPattern: 0, outline: 0.02, uColor: new THREE.Color(0.85, 0.82, 0.95), uRim: new THREE.Color(1.15, 1.1, 1.3) });
    ar.ball.visible = false;
    kor.scene.add(ar.ball);
    ar.ballGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,255,255,1)', 'rgba(200,190,255,0.3)'), color: new THREE.Color(1.3, 1.25, 1.4), blending: THREE.AdditiveBlending, transparent: true, opacity: 0, depthWrite: false }));
    ar.ballGlow.scale.setScalar(2.6);
    kor.scene.add(ar.ballGlow);
    // ---- the sky over the city: what's left of the Sinestro Corps, the dead on their tails
    ar.sky = new SkyWar({ centre: V(0, 0, 0), spread: 700, n: 64, green: 0.42, floor: 70, ceiling: 260, seed: 11, chaseCol: [0.7, 0.62, 1.25] });
    kor.scene.add(ar.sky.group);
    ar.rain = this.crRingRain(kor, { from: (t) => t.from ?? V((Math.random() - 0.5) * 80, 150 + Math.random() * 30, (Math.random() - 0.5) * 80), rise: [3, 5], glint: 6.5, streak: { life: 0.55, size: [0.7, 0.05], color: [[0.55, 0.45, 1.1, 0.85], [0.15, 0.1, 0.35, 0]] } });
    // ---- the battle on the plaza
    const fc = (ar.fc = new FearCorps({ scene: kor.scene, physics: kor.physics, powers, player, audio, director, engine, centre: V(8, 0, 6), radius: 30, floor: 0.9, away: V(0, 320, 0) }));
    fc.halLight = () => 'will';
    fc.bodiesStay = 1e9;
    kor.updaters.push((dt, t) => {
      if (!this.arActive) return;
      fc.update(dt, t);
      ar.sky.update(dt, engine.camera, engine.renderer);
      for (const p of [ar.motes, ar.ash]) p.update(dt, t, engine.camera, engine.renderer);
      ar.staff?.update();
      for (const f of ar.fires) f.update(dt, t, engine.camera, engine.renderer);
      // (their rings' light on them; dimmed at the end, where the low cameras by the dead saw it as a glare in the wet stone)
      if (ar.sin?.holder.visible) { ar.sinLight.position.copy(ar.sin.ring.getWorldPosition(_a)).add(V(0, 0.35, 0.2)); ar.sinLight.intensity = ar.ended ? 0.7 : 1.8; }
      if (ar.carol?.holder.visible) { ar.carolLight.position.copy(ar.carol.ring.getWorldPosition(_a)).add(V(0, 0.35, 0.2)); ar.carolLight.intensity = ar.ended ? 0.6 : 1.3; }
      for (const [c, l] of [[ar.abin, ar.abinLight], [ar.arin, ar.arinLight]]) {
        if (!c?.holder.visible) { l.intensity = 0; continue; }
        const h = c.head(), f = V(Math.sin(c.yaw), 0, Math.cos(c.yaw));
        // (their last words: from the camera's side of them; lying: high over them, off the wet stone, where it was a glare)
        if (ar.deadLit) l.position.copy(engine.camera.position).sub(h).setLength(1.2).add(h).add(V(0, 0.5, 0));
        else if (c.lying) l.position.copy(h).add(V(0, 2.1, 0));
        else l.position.copy(h).addScaledVector(f, 1.1).add(V(0, 0.9, 0));
        l.intensity = ar.deadLit ?? (c.lying ? 1.3 : 2.2);
      }
    });
    return ar;
  },

  // ---- the chapter
  async arinOnKorugar() {
    const { ui } = this;
    this.takeControl();
    ui.objective(null);
    ui.clock(this.save.info('arin').clock);
    if (!this.ar) {
      ui.loadStart('Part Ten · Korugar', [['props', 'Loading Korugar', 1], ['scene', 'Building the city', 3], ['people', 'Bringing the living and the dead', 1], ['shaders', 'Getting the light right', 3]]);
      await this.buildArin((k, x) => ui.loadStage(k, x));
    }
    const ar = this.ar;
    this.kpActive = false;
    this.arActive = true;
    await this.arArrive(ar);
    await this.arArin(ar);
    await this.arFight(ar);
    await this.arFour(ar);
    await this.arEnd(ar);
  },

  // ---- 1. Out of her flash onto the plaza at night, the four of them: the sky full of the Sinestro Corps' last, and the dead
  async arArrive(ar) {
    const { ui, director, audio, player, powers, engine } = this, kor = ar.z, g = engine.gradeUniforms;
    if (player.rig !== this.suit) this.putOnSuit();
    this.enterKorugar(HAL_AT.clone(), Math.PI);
    powers.setCharge(100);
    powers.health = powers.maxHealth ?? 100;
    Object.assign(powers.enabled, { hud: false, constructs: false, flight: false });
    this.hud.show(false);
    g.uFlash.value = 0;
    ar.sky.on = 1;
    const hal = player.rig;
    hal.u.uDissolveOn.value = 1; hal.u.uDissolveSign.value = -1; hal.u.uEdgeColor.value.setRGB(0.9, 0.55, 3.0); hal.u.uDissolve.value = -0.1;
    for (const [c, at] of [[ar.sin, SIN_AT], [ar.carol, CAROL_AT], [ar.indigo, IG_AT]]) if (c) { c.holder.visible = true; c.place(at, Math.PI); c.anim.play(c.loco, 0); }
    this.mpReady(ar.sin, ar.carol); // (in out of her flash with him)
    this.ambience(audio.wind(0.04), audio.pad?.([41.2, 49, 61.7], 0.022, { cutoff: 380, fadeIn: 2 }));
    // low on the plaza, looking up past them at the sky over the towers: yellow streaks, and the pale ones on their tails
    director.cut(HAL_AT.clone().add(V(3.6, 1.0, 5.5)), V(0, 26, -30), 52);
    director.move(HAL_AT.clone().add(V(3.0, 1.1, 4.6)), V(0, 18, -30), 6, ease.inOut, 50);
    ui.loadEnd?.();
    await ui.fade(0, 0.6);
    this.mpBlink(ar, IG_AT, true, [ar.sin, ar.carol]).catch(console.warn);
    audio.whoosh?.(0.6, 0.3);
    await tween(0.6, (k) => (hal.u.uDissolve.value = -0.1 + 1.25 * k), ease.linear);
    hal.u.uDissolveOn.value = 0; hal.u.uDissolve.value = 0; hal.u.uEdgeColor.value.setRGB(0.5, 4, 1.4);
    await wait(0.8);
    this.ringSay('ringAr1');
    await wait(2.0);
    const s = ar.sin;
    s.anim.lookAt(() => V(0, 40, -60), 0.6);
    this.qwClose(s, 1.2, 1);
    await this.kpSay(s, 'sinAr1');
    void kor;
  },

  // ---- 2. Arin Sur out of the dark under the pedestal, to him; Abin Sur down out of the sky, to Hal
  async arArin(ar) {
    const { director, audio, player, engine } = this, s = ar.sin, a = ar.arin, b = ar.abin;
    // her voice first, from the dark: him turning to it
    s.anim.lookAt(() => a.head(), 0.6);
    if (a) {
      a.holder.visible = true;
      a.place(ARIN_FROM, yawTo(ARIN_FROM, SIN_AT));
      a.anim.play(a.loco, 0);
      a.anim.lookAt(() => s.head(), 0.7);
    }
    // (over his left shoulder, out to where her voice is: her eyes and her light in the dark, a fire beyond her)
    const toHer = ARIN_FROM.clone().sub(SIN_AT).setY(0).normalize(), hisLeft = V(toHer.z, 0, -toHer.x);
    director.cut(SIN_AT.clone().addScaledVector(toHer, -1.6).addScaledVector(hisLeft, 0.62).add(V(0, 1.76, 0)), ARIN_FROM.clone().add(V(0, 1.3, 0)), 30);
    await this.kpSay(a, 'arinAr1');
    this.qwClose(s, 1.0, -1);
    await this.kpSay(s, 'sinAr2');
    // (she walks out of it to him, slow: the camera going back before her, the plaza and its fire behind her)
    const dur = ARIN_FROM.distanceTo(ARIN_AT) / 1.15, dir = ARIN_AT.clone().sub(ARIN_FROM).normalize(), side = V(dir.z, 0, -dir.x);
    const walk = this.arWalk(a, ARIN_FROM, ARIN_AT, 1.15);
    const ahead = (p) => p.clone().addScaledVector(dir, 3.4).addScaledVector(side, 0.9).add(V(0, 1.5, 0)); // (on her east: the statue's on her west)
    director.cut(ahead(ARIN_FROM), ARIN_FROM.clone().add(V(0, 1.35, 0)), 38);
    director.move(ahead(ARIN_AT.clone().addScaledVector(dir, -0.6)), ARIN_AT.clone().addScaledVector(dir, -0.6).add(V(0, 1.35, 0)), dur, ease.linear, 38);
    await this.kpSay(a, 'arinAr2');
    await walk;
    a.yaw = yawTo(ARIN_AT, SIN_AT);
    this.qwClose(s, 1.0, 1);
    await this.kpSay(s, 'sinAr3');
    // her face, close: what she sees in him
    this.qwClose(a, 1.1, -1);
    await this.kpSay(a, 'arinAr3');
    // ---- Abin Sur: down out of the sky before Hal, hard
    player.lookAt(() => V(ABIN_AT.x, 12, ABIN_AT.z), 0.6);
    if (b) {
      const top = ABIN_AT.clone().add(V(0, 26, 0));
      b.holder.visible = true;
      b.place(top, yawTo(ABIN_AT, HAL_AT));
      b.anim.play(still(POSES.descend, 0), 0);
      director.cut(HAL_AT.clone().add(V(-3.2, 0.9, 2.6)), ABIN_AT.clone().add(V(0, 3.4, 0)), 52);
      audio.whoosh?.(0.8, 0.4);
      await fall(b.holder, ABIN_AT.y + b.hips, { g: 20 });
      b.anim.play(still(POSES.land, 0), 0.05);
      landFx(ar.ash, ABIN_AT.clone().add(V(0, 0.05, 0)), { audio, director, strength: 1.1, color: [[0.06, 0.05, 0.07, 0.8], [0.02, 0.02, 0.02, 0]] });
      await wait(0.5);
      b.anim.lookAt(this.headOf(player.rig), 0.6);
      await riseFrom(b.anim, POSES.land, POSES.stand, 1.4);
      b.anim.play(b.loco, 0.4);
      player.lookAt(() => b.head(), 0.6);
      this.qwClose(b, 1.3, 1);
      await this.kpSay(b, 'abinAr1');
      this.halClose(1.0);
      await this.say('halAr1');
      this.qwClose(b, 1.0, -1);
      await this.kpSay(b, 'abinAr2');
      this.halClose(1.0);
      await this.say('halAr2');
      // (his hand out for it)
      const hand = V(0, 0, 0);
      b.body?.hold?.('R', true);
      b.anim.reach('R', () => { b.rig.bonePosition('upperArm_R', hand); return hand.add(_a.copy(player.rig.bonePosition('hand_R', V(0, 0, 0))).sub(hand).normalize().multiplyScalar(0.5)); }, { rate: 3 });
      this.qwClose(b, 0.9, 1);
      await this.kpSay(b, 'abinAr3');
      b.anim.reach('R', null, { rate: 4 });
    }
    void engine;
  },

  // a companion walked from one place to another at `speed` m/s (its own walk), in the story's time
  async arWalk(c, from, to, speed = 1.0) {
    if (!c) return;
    const d = from.distanceTo(to), dur = d / speed, yaw = yawTo(from, to);
    c.loco.speed = speed;
    await tween(dur, (k) => c.place(from.clone().lerp(to, k), yaw), ease.linear);
    c.loco.speed = 0;
  },

  // ---- 3. The fight on the plaza: Korugar's dead, Abin and Arin among them; two lights end the dead, not those two
  async arFight(ar) {
    const { hud, powers, player, engine, audio, director } = this, kor = ar.z, fc = ar.fc;
    powers.attach({ scene: kor.scene, physics: kor.physics, ...kor.airBounds() });
    // the dead of Korugar in over the towers, from the north
    ar.dead.forEach((d, i) => {
      const rig = d.rig, at = V(-6 + i * 5.2, 8 + (i % 2) * 4, -24 - (i % 3) * 5);
      rig.root.visible = true;
      d.member = fc.add({ rig, ring: d.ring, side: 'death', kind: 'dead', at: at.clone(), damage: 6 });
      d.member.place(at, yawTo(at, player.position));
    });
    // the two of them in it: each back up from any two lights, till all four are on them
    ar.pairs = new Map();
    const lead = (c, name, target = null) => {
      if (!c) return null;
      const at = c.holder.position.clone().sub(V(0, c.hips, 0));
      c.rig.root.removeFromParent();
      const m = (c.member = fc.add({ rig: c.rig, ring: c.ring, side: 'death', kind: 'dead', at: at.clone(), damage: 8, anim: c.anim, name, target }));
      m.place(at.add(V(0, 0.4, 0)), c.yaw);
      c.holder.visible = true;
      if (m.tg) { m.tg.maxHealth *= 1.8; m.tg.health = m.tg.maxHealth; }
      ar.pairs.set(m, 0);
      const end = m.lightHit.bind(m);
      m.hold = 6;
      m.lightHit = (light, p, amount) => {
        if (!m.takesHold(light, amount)) return false; // (one of ours' light only once enough of it's on him)
        const now = engine.time, mk = m.mark, pair = mk && mk.light !== light && now - mk.t < DEAD.window;
        if (!pair) return end(light, p);
        ar.pairs.set(m, ar.pairs.get(m) + 1);
        m.mark = null;
        m.stagger = Math.max(m.stagger ?? 0, 1.4);
        m.endAction?.(0.8);
        m.vel?.copy(m.pos).sub(player.position).setY(0).setLength(8).add(V(0, 3, 0));
        m.ashBurst?.(40, 3, p);
        audio.impact?.(0.8);
        if (ar.pairs.get(m) === 1 && !ar.toldPair) { ar.toldPair = true; this.sgLine('carolAr1', ar.carol?.rig ?? null); }
        return true;
      };
      return m;
    };
    // (each after the one the dead remember: Abin Sur the man who has his ring, Arin her husband; their own ways, Styles.js)
    ar.abinM = lead(ar.abin, 'Abin Sur', () => (Math.random() < 0.75 ? 'player' : 'sinestro'));
    ar.arinM = lead(ar.arin, 'Arin Sur', 'sinestro');
    // ours: Sinestro won't put his light on her till he's said so
    ar.sinStays = true;
    this.kpLoose(ar, ar.carol, { kind: 'carol', bolt: 'love', fly: sapFlight });
    this.kpLoose(ar, ar.indigo, { kind: 'indigo', bolt: 'indigo', blink: true });
    this.kpLoose(ar, ar.sin, { kind: 'sinestro', bolt: 'fear', skip: () => (ar.sinStays ? ar.arinM : null) });
    powers.setCharge(100);
    powers.health = powers.maxHealth ?? 100;
    powers.regen = 1.2;
    Object.assign(powers.enabled, { hud: true, constructs: true, flight: true });
    hud.show(true);
    if (!powers.selected) powers.arm(constructInfo('fist'));
    this.kpTargets(ar);
    ar.marks = this.mpMarks(ar);
    player.lookAt(null);
    this.standDown?.();
    this.giveControl('The dead of Korugar: green, then a second light');
    const floor = onFrame(() => (powers.health = Math.max(powers.health, FIGHT.floor)));
    const t0 = engine.time;
    // (halfway, Sinestro's word to her, and his light on her after it)
    const told = onFrame(() => { if (ar.sinStays && engine.time - t0 > 22) { if (this.sgLine('sinAr4', ar.sin.rig)) ar.sinStays = false; } });
    const ranks = () => ar.dead.every((d) => !d.member?.alive);
    const leaders = () => [ar.abinM, ar.arinM].every((m) => !m || (ar.pairs.get(m) ?? 0) >= FIGHT.pairs);
    await waitFor(() => (ranks() && leaders()) || engine.time - t0 > FIGHT.maxT);
    for (const d of ar.dead) if (d.member?.alive) { d.member.lightHit('love', d.member.pos.clone()); d.member.lightHit('will', d.member.pos.clone()); }
    told(); floor();
    this.takeControl();
    hud.show(false);
    void director;
  },

  // ---- 4. Four lights: Indigo-1's fingers; all four on the two of them at once, pushed in while he holds
  async arFour(ar) {
    const { director, audio, player, engine, input, hud, ui } = this, b = ar.abin, a = ar.arin, fc = ar.fc;
    // (everyone out of the battle and into the story's hands: the two of them held side by side before the fallen statue,
    // ours in an arc before them)
    for (const [c, at] of [[ar.sin, FOUR.sin], [ar.carol, FOUR.carol], [ar.indigo, FOUR.ig]]) this.kpBack(ar, c, at, yawTo(at, V(0, 0, 4)));
    for (const [c, m, at] of [[b, ar.abinM, FOUR.abin], [a, ar.arinM, FOUR.arin]]) {
      if (!c) continue;
      if (m) { fc.drop(m); c.member = null; }
      // (whole again if the fight's end found them knocked apart: dissolved, and out of the battle they'd stay so)
      const u = c.rig.u;
      if (u?.uDissolveOn) { u.uDissolveOn.value = 0; u.uDissolve.value = 0; }
      c.rig.root.visible = true;
      c.holder.add(c.rig.root);
      c.rig.root.position.set(0, -c.hips, 0);
      c.rig.root.rotation.set(0, 0, 0);
      c.place(at, yawTo(at, FOUR.hal));
      c.anim.play(c.loco, 0.3);
    }
    await this.touchDownAt(FOUR.hal, Math.PI, null);
    player.place(FOUR.hal, Math.PI);
    player.lookAt(() => V(0, 1.4, 4), 0.6);
    const ig = ar.indigo;
    ig.anim.lookAt(this.headOf(player.rig), 0.6);
    this.mpOver(player.rig, ig.rig, -1);
    await this.kpSay(ig, 'igAr1');
    await this.ringSay('ringAr2');
    this.halClose(1.0);
    await this.say('halAr3');
    // ---- the hold: each ring at the ball of all four lights, the dead's black back at it; he pushes it in to them
    const C = { hal: () => this.ring.getWorldPosition(V(0, 0, 0)), sin: () => ar.sin.ring.getWorldPosition(V(0, 0, 0)), carol: () => ar.carol.ring.getWorldPosition(V(0, 0, 0)), ig: () => (ar.staff ? ar.staff.head.getWorldPosition(V(0, 0, 0)) : ig.ring.getWorldPosition(V(0, 0, 0))) };
    const near = V(10.05, 1.5, 17.6), far = V(10.1, 1.45, 13.0); // (the ball from before us to them)
    const M = V(0, 0, 0);
    const reachTo = (c, side = 'R') => { const t = V(0, 0, 0), sh = V(0, 0, 0); c.body?.hold?.(side, true); c.anim.reach(side, () => { c.rig.bonePosition(`upperArm_${side}`, sh); return t.copy(M).sub(sh).normalize().multiplyScalar(0.5).add(sh); }, { rate: 4 }); };
    for (const c of [ar.sin, ar.carol, b, a]) if (c) reachTo(c);
    if (ar.staff) { ar.staff.aim = M; ar.staff.k = 1; }
    player.autoAnim = false;
    player.animator.play(still(POSES.ringForward, 0.3), 0.3);
    player.animator.reach('R', () => { const sh = player.rig.bonePosition('upperArm_R', V(0, 0, 0)); return M.clone().sub(sh).normalize().multiplyScalar(0.55).add(sh); }, { rate: 4 });
    // (the two of them pushing back at it: their black from their rings)
    for (const c of [b, a]) if (c) c.anim.play(still(makePose({ sx: 0.2, cx: 0.1, kL: 0.22, kR: 0.18 }), 0.3), 0.3);
    ar.ball.visible = true;
    let k = 0.15, push = 0, t = 0;
    M.lerpVectors(near, far, k);
    const beam = onFrame((dt) => {
      t += dt;
      const held = input.down('Mouse0') || input.down('Space');
      push += ((held ? 1 : 0) - push) * Math.min(1, dt * 4);
      k = Math.max(HOLD.min, Math.min(1, k + (push * HOLD.push - (1 - push) * HOLD.back + 0.02 * Math.sin(t * 7)) * dt));
      M.lerpVectors(near, far, k).add(V(0.15 * Math.sin(t * 5.3), 0.12 * Math.sin(t * 6.1), 0));
      ar.beams.will.set(C.hal(), M, 0.95);
      ar.beams.fear.set(C.sin(), M, 0.9);
      ar.beams.love.set(C.carol(), M, 0.9);
      ar.beams.indigo.set(C.ig(), M, 0.9);
      if (b) ar.beams.death.set(b.ring.getWorldPosition(V(0, 0, 0)), M, 0.7);
      if (a) ar.beams.death2.set(a.ring.getWorldPosition(V(0, 0, 0)), M, 0.7);
      ar.ball.position.copy(M);
      ar.ball.scale.setScalar(0.8 + 0.25 * k + 0.06 * Math.sin(t * 13));
      ar.ball.userData.set?.('uTime', engine.time);
      ar.ballGlow.position.copy(M);
      ar.ballGlow.material.opacity = 0.55 + 0.35 * k;
      // (above it: under it, on the wet plaza, its light was a white sun)
      ar.four.position.copy(M).add(V(0, 2.2, 0));
      ar.four.intensity = 2.5 + 3.5 * k;
      if (Math.random() < 0.5) ar.motes.emit(2, (q, v) => { q[0] = M.x; q[1] = M.y; q[2] = M.z; v[0] = (Math.random() - 0.5) * 3; v[1] = (Math.random() - 0.2) * 2; v[2] = (Math.random() - 0.5) * 3; }, { life: 0.5, size: [0.05, 0], color: [[1.3, 1.25, 1.5, 1], [0.5, 0.4, 0.8, 0]] });
      hud.towers([{ name: 'Four lights', integrity: k, wreckers: held ? 0 : 1, down: false }]);
    });
    hud.show(true);
    this.input?.consume?.('Mouse0');
    hud.callout?.('Hold · push the four lights in', 'attack');
    // (from behind and over the arc of us: the four beams into the ball, the black back at it, the two of them beyond; then,
    // as it's pushed in, back the other way from beside them: the four of us lit by it)
    director.cut(V(10.5, 3.5, 31.0), V(10.1, 1.3, 14.5), 48);
    director.move(V(10.5, 3.0, 28.6), V(10.1, 1.3, 14.2), 7, ease.inOut, 46);
    this.playerActive = true;
    const t0 = engine.time;
    let turned = false;
    await waitFor(() => {
      if (!turned && k > 0.6) { turned = true; director.cut(V(17.6, 1.15, 8.2), V(10.2, 1.5, 18.4), 44); director.move(V(17.0, 1.2, 8.9), V(10.2, 1.5, 18.0), 6, ease.inOut, 42); }
      return k >= HOLD.done || engine.time - t0 > 40;
    });
    hud.towers(null);
    hud.show(false);
    beam();
    // ---- the burst: all four lights through them; their rings off them; them down
    ar.ball.visible = false;
    ar.ballGlow.material.opacity = 0;
    for (const bm of Object.values(ar.beams)) bm.set(null);
    // (the flash white, all four lights': the grade's is the ring's green)
    const g = engine.gradeUniforms, fc0 = g.uFlashColor.value.clone();
    g.uFlashColor.value.setRGB(1.25, 1.2, 1.4);
    g.uFlash.value = 0.6;
    tween(0.9, (kk) => (g.uFlash.value = 0.6 * (1 - kk)), ease.out).then(() => g.uFlashColor.value.copy(fc0));
    tween(1.2, (kk) => (ar.four.intensity = 6 * (1 - kk)), ease.out);
    audio.impact?.(1.4);
    audio.shatter?.();
    director.shake?.(0.35, 0.8);
    director.cut(V(16.6, 1.6, 17.4), V(10.1, 1.2, 11.2), 46);
    for (const c of [b, a]) if (c) {
      c.anim.reach('R', null, { rate: 6 });
      const at = c.ring.getWorldPosition(V(0, 0, 0));
      ar.motes.emit(60, (q, v) => { q[0] = at.x; q[1] = at.y; q[2] = at.z; v[0] = (Math.random() - 0.5) * 6; v[1] = Math.random() * 5; v[2] = (Math.random() - 0.5) * 6; }, { life: 0.9, size: [0.08, 0], color: [[1.3, 1.2, 1.5, 1], [0.4, 0.3, 0.7, 0]] });
      ar.ash.emit(60, (q, v) => { q[0] = at.x + (Math.random() - 0.5) * 0.8; q[1] = at.y + (Math.random() - 0.5) * 1.2; q[2] = at.z + (Math.random() - 0.5) * 0.8; v[0] = (Math.random() - 0.5) * 2; v[1] = Math.random() * 2; v[2] = (Math.random() - 0.5) * 2; }, { life: 1.4, size: [0.25, 0.9], color: [[0.04, 0.03, 0.05, 0.85], [0.01, 0.01, 0.01, 0]] });
      // (the ring off the hand and up out of the city's light)
      const r = c.ring, from = at.clone();
      r.removeFromParent(); ar.z.scene.add(r); r.position.copy(from);
      tween(1.6, (kk) => { r.position.copy(from).add(V(0, 26 * kk * kk, 0)); r.rotation.y += 0.25; }, ease.linear).then(() => (r.visible = false));
      c.anim.play(still(THROWN, 0), 0.08);
      // (back, away from the four of us)
      throwTo(c.holder, c.holder.position.clone().add(c.holder.position.clone().sub(FOUR.hal).setY(0).setLength(2.4)), 0.4, { lift: 0.7, over: 0.2 });
    }
    // (their last words, as they go)
    await wait(0.5);
    ar.deadLit = 3.6; // (their faces seen as they go: black on the black of the pedestal)
    this.qwClose(b, 0.6, 1);
    await this.kpSay(b, 'abinAr4');
    this.qwClose(a, 0.6, -1);
    await this.kpSay(a, 'arinAr4');
    ar.deadLit = null;
    for (const c of [b, a]) if (c) {
      await fall(c.holder, c.hips * 0.25, { g: 14 }).catch(() => null);
      c.holder.position.y = 0.12;
      c.holder.rotation.set(-Math.PI / 2, c.yaw + Math.PI, 0, 'YXZ');
      c.anim.play(still(POSES.lieBack, 0.4), 0.2);
      c.lying = true;
    }
    player.animator.reach('R', null, { rate: 4 });
    player.autoAnim = true;
    for (const c of [ar.sin, ar.carol]) if (c) c.anim.reach('R', null, { rate: 3 });
    if (ar.staff) ar.staff.k = 0;
    void ui;
  },

  // ---- 5. The two of them on the plaza; Sinestro by her, Hal by his; the black rings going one way: Ysmault
  async arEnd(ar) {
    const { ui, director, audio, player } = this, s = ar.sin, b = ar.abin, a = ar.arin, ig = ar.indigo;
    ar.ended = true;
    await wait(0.8);
    // (each lies on its back, its head toward where we stood: each of us on a knee at its east side, by the chest, the
    // cameras on the west looking past us at the lit towers, not into the statue and the pedestal)
    const arinAt = a.holder.position.clone().setY(0), abinAt = b.holder.position.clone().setY(0);
    const lay = (at) => { const h = FOUR.hal.clone().sub(at).setY(0).normalize(); return { h, p: V(h.z, 0, -h.x) }; };
    const A = lay(arinAt), B = lay(abinAt);
    const sinAt = arinAt.clone().addScaledVector(A.h, 0.35).addScaledVector(A.p, 0.78);
    const halAt = abinAt.clone().addScaledVector(B.h, 0.35).addScaledVector(B.p, 0.78);
    s.place(sinAt, yawTo(sinAt, arinAt.clone().addScaledVector(A.h, 0.35)));
    s.anim.play(still(POSES.kneel, 0.4), 0.4);
    s.anim.lookAt(() => a.head(), 0.6);
    player.place(halAt, yawTo(halAt, abinAt.clone().addScaledVector(B.h, 0.35)));
    player.autoAnim = false;
    player.animator.play(still(POSES.kneel, 0.6), 0.4);
    player.lookAt(() => b.head(), 0.6);
    // him on a knee by her: from her other side, low, across her to his face
    const across = (at, L, kneeler) => {
      const from = at.clone().addScaledVector(L.h, 0.55).addScaledVector(L.p, -1.7).add(V(0, 0.78, 0));
      return { from, look: () => (kneeler === s ? s.head() : player.rig.bonePosition('head', V(0, 0, 0))).clone().lerp(at.clone().addScaledVector(L.h, 0.65).add(V(0, 0.25, 0)), 0.35) };
    };
    await wait(0.45);
    // (her face in the foot of it, his over her)
    const sv = across(arinAt, A, s), herFace = () => a.head().clone().lerp(s.head(), 0.42);
    director.cut(sv.from.clone().addScaledVector(A.h, 0.5).add(V(0, -0.12, 0)), herFace(), 40);
    director.move(sv.from.clone().addScaledVector(A.h, 0.7).add(V(0, -0.08, 0)), herFace(), 5, ease.inOut, 38);
    await wait(0.6);
    await this.kpSay(s, 'sinAr5');
    // Hal over his
    const hv = across(abinAt, B, player);
    director.cut(hv.from, hv.look(), 36);
    director.move(hv.from.clone().addScaledVector(B.h, 0.25).add(V(0, 0.05, 0)), hv.look(), 5, ease.inOut, 34);
    await this.say('halAr4');
    this.director.move(sv.from.clone().addScaledVector(A.h, 0.4).addScaledVector(A.p, 0.6).add(V(0, 0.15, 0)), s.head().clone().add(V(0, -0.05, 0)), 1.0, ease.inOut, 30);
    await this.kpSay(s, 'sinAr6');
    // the black rings over the city: up out of its dead all round, over him, and all one way. Steep up past Hal at them (the
    // towers stand all round the plaza: the sky's only open overhead)
    const way = V(0.6, 0, -0.8), hh = player.rig.bonePosition('head', V(0, 0, 0)), side = V(-way.z, 0, way.x);
    director.cut(hh.clone().addScaledVector(way, -1.1).addScaledVector(side, 0.45).add(V(0, 0.05, 0)), hh.clone().addScaledVector(way, 9).add(V(0, 19, 0)), 62);
    ar.rain.go(Array.from({ length: 40 }, (_, i) => {
      const a = Math.random() * Math.PI * 2, r = 8 + Math.random() * 28;
      return {
        from: hh.clone().add(V(Math.cos(a) * r, 0, Math.sin(a) * r)).setY(2 + Math.random() * 6),
        at: hh.clone().addScaledVector(way, 260).add(V((Math.random() - 0.5) * 50, 230 + Math.random() * 40, (Math.random() - 0.5) * 50)),
        delay: 0.25 + i * 0.1, dur: 3.0 + Math.random() * 1.4,
      };
    }), () => {});
    await this.ringSay('ringAr3');
    await wait(1.2);
    // (up off his knee)
    riseFrom(player.animator, POSES.kneel, POSES.stand, 1.2).then(() => (player.autoAnim = true)).catch(console.warn);
    riseFrom(s.anim, POSES.kneel, POSES.stand, 1.3).then(() => s.anim.play(s.loco, 0.4)).catch(console.warn);
    // (the others to him while we looked up: Carol behind him, Sinestro away from her at last)
    const back = V(Math.sin(player.yaw), 0, Math.cos(player.yaw)).negate(), rt = V(back.z, 0, -back.x);
    const spot = (d, r) => halAt.clone().addScaledVector(back, d).addScaledVector(rt, r);
    if (ar.carol) { const p = spot(1.9, -1.2); ar.carol.place(p, yawTo(p, halAt)); ar.carol.anim.play(ar.carol.loco, 0.3); }
    await wait(1.0);
    this.halClose(1.0);
    await this.say('halAr5');
    // Indigo-1 to his side in a flash of hers
    const igAt = spot(0.4, 1.5);
    await this.mpBlink(ar, ig.holder.position.clone().setY(0), false);
    ig.place(igAt, yawTo(igAt, halAt));
    ig.holder.visible = true;
    ig.anim.lookAt(this.headOf(player.rig), 0.6);
    this.mpBlink(ar, igAt, true).catch(console.warn);
    player.lookAt(() => ig.head(), 0.6);
    await wait(0.6);
    this.mpOver(player.rig, ig.rig, 1);
    await this.kpSay(ig, 'igAr2');
    { const p = spot(1.4, 1.6); s.place(p, yawTo(p, halAt)); s.anim.lookAt(this.headOf(player.rig), 0.6); }
    await this.ringSay('ringAr4');
    // her flash, the four of them in it: from past Abin Sur, low, the lit towers behind them
    director.cut(halAt.clone().addScaledVector(back, -5.4).addScaledVector(rt, 1.6).add(V(0, 1.9, 0)), halAt.clone().addScaledVector(back, 0.9).add(V(0, 1.1, 0)), 44);
    await wait(0.6);
    await this.mpBlink(ar, halAt.clone(), false, [s, ar.carol, player.rig]);
    for (const f of [s, ar.carol, ig]) if (f) f.holder.visible = false;
    player.object.visible = false;
    await wait(0.8);
    await ui.fade(1, 1.6);
    player.object.visible = true;
    ar.marks?.();
    ar.sky.on = 0;
    this.arActive = false;
    this.ambience();
    // (on to Ysmault, played on: story/Laira.js, behind its own loading screen)
    void audio;
  },
};
