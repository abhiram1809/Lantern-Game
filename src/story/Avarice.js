import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { wait, waitFor, tween, ease, onFrame } from '../engine/Time.js';
import { createHal, createLightFigure, paintEmblem, symbolTexture, JAW } from '../characters/Characters.js';
import { still, POSES } from '../characters/Poses.js';
import { constructInfo, constructMesh, shapeOf } from '../powers/Constructs.js';
import { Particles } from '../fx/Particles.js';
import { glowTexture } from '../fx/Textures.js';
import { prop, hasProp } from '../props/Props.js';
import { GREAT, CAVE, DOOR, MOUTH, DAIS } from '../scenes/Okaara.js';
import { LAIRA_STANCES } from './Remnants.js';
import { HOPE } from './Orange.js';

// Part Nine's Agent Orange (`avarice`, mixed into story/Rage.js), in Larfleeze's palace on Okaara (the okaara chapter's
// set). The comics' (GL vol. 4 #42): Hal takes the orange battery and the light has him, his costume changed, Ophidian
// (the light's own, a serpent) speaking to him; Larfleeze takes it back and they fight; the blue ring keeps asking what
// Hal hopes for, and his hope that it stop asking once this is over is the one it can use: every Green Lantern's ring
// recharged, Larfleeze stopped, the blue ring off his hand and gone for someone else. Ours: what the light shows him
// (Laira alive: the user's pick, 2026-11-29), the fight as played, the squad breaking in. Larfleeze's fight is the
// game's (block, then hit): he circles and comes at Hal three ways (`LUNGE`, `CLAWS`, `HOARD`, each with a tell); a
// green construct's blow feeds him unless he's open, after a parry (`reel`) or in the blue's light (`stun`, H); the ring's
// question is a choice in the middle, and the right answer turns Hal's light blue for the rest (`ao.blue`: every blow
// lands).
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const yawTo = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const _a = V(0, 0, 0), _b = V(0, 0, 0), _h = V(0, 0, 0);
const ORANGE = new THREE.Color(1.6, 0.6, 0.08), ORANGE_SEAM = new THREE.Color(1, 0.42, 0.04), GREEN_GLOW = new THREE.Color(0.25, 1.0, 0.45);
const SPARK = [[3.6, 1.6, 0.3, 1], [1.2, 0.35, 0.02, 0]], BLUE = [[0.8, 1.6, 3.6, 1], [0.1, 0.3, 1.2, 0]];
const HAL_IN = V(GREAT.x + 6, 0, GREAT.z + 17);
// Larfleeze armed with his battery: his health and where he yields, how far he keeps, what opens him
const BOSS = { health: 900, yieldAt: 0.2, keep: 10, stun: 2.4, reel: 1.8, lands: { reel: 1.35, stun: 1.2, blue: 0.65, gatling: 0.4 }, eats: 0.25, cool: [1.6, 2.6] };
const LUNGE = { tell: 0.75, speed: 26, reach: 2.4, feed: 1.5, drain: 10, dps: 10 };
const CLAWS = { tell: 0.6, count: 5, every: 0.16, speed: 30, damage: 7 };
const HOARD = { tell: 1.1, count: 2, speed: 19, damage: 16 };
// when the ring asks (again until he answers right): after this long in the fight, or his health under this
const ASK = { after: 26, floor: 0.55, again: 18 }; // (`floor`: what his hunger holds him at till the blue)

export const AvariceChapter = {
  async buildAvarice(stage) {
    if (!this.ok) await this.buildOkaara(stage);
    this.aoFor();
  },

  // Ophidian's serpent, Laira's vision, the suit's orange symbol (painted in at 0), his light's shots, his body
  aoFor() {
    if (this.ao) return this.ao;
    const ch = this.assets.characters, ok = this.ok, set = ok.set, { engine } = this;
    const ao = (this.ao = { shots: [] });
    // the suit: the Orange Lanterns' symbol over its emblem, there to be painted in (`uEmbK`) while the light has him
    this.suit ??= createHal(ch.lantern, { glow: 1.4, jaw: JAW.lantern }); // (made as putOnSuit makes it, if he hasn't worn it yet)
    paintEmblem(this.suit, { centre: [0, 1.381], depth: 0.11, radius: 0.079, map: symbolTexture('orange', 'mask'), light: [1, 0.86, 0.62], dark: [0.16, 0.05, 0.0], glow: [1.6, 0.62, 0.1], k: 0 });
    for (const m of this.suit.meshes) m.material.needsUpdate = true; // (the suit was compiled long before: its new program now, behind the loading)
    // Ophidian: a serpent of the light coiled up round him, its head before his face
    const pts = [];
    // (wide round him all the way up, so a close shot of his face isn't through it; its head comes round to his face)
    for (let i = 0; i <= 80; i++) { const t = i / 80, a = t * Math.PI * 3.6 + Math.PI, r = 1.9 - t * 0.35; pts.push(V(Math.sin(a) * r, 0.1 + t * 2.3, Math.cos(a) * r)); }
    pts.push(pts[80].clone().lerp(V(0.9, 1.85, 1.0), 0.6), V(0.7, 1.8, 1.05));
    const curve = new THREE.CatmullRomCurve3(pts);
    const body = constructMesh(new THREE.TubeGeometry(curve, 240, 0.065, 10), { uPattern: 1, uScale: 0.3, outline: 0.01 });
    const head = constructMesh(new THREE.ConeGeometry(0.16, 0.42, 10).rotateX(Math.PI / 2), { uPattern: 1, uScale: 0.3, outline: 0.012 });
    head.position.copy(V(0.7, 1.8, 1.05));
    head.lookAt(V(0, 1.72, 0));
    for (const m of [body, head]) for (const u of [m.userData.u, m.userData.ou]) { u.uColor.value.copy(ORANGE).multiplyScalar(0.8); u.uRim.value.setRGB(3, 1.3, 0.2); }
    const eyes = [0, 1].map((i) => { const e = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,255,255,1)', 'rgba(255,170,60,0.4)'), color: new THREE.Color(2.4, 1.2, 0.3), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); e.scale.setScalar(0.09); e.position.set(0.7 + (i ? 0.05 : -0.05), 1.86, 0.96); return e; });
    const oph = (ao.oph = new THREE.Group());
    oph.add(body, head, ...eyes);
    oph.visible = false;
    oph.userData = { body, head, eyes };
    set.scene.add(oph);
    // Laira as the light shows her: her own figure made of it
    if (ch.laira) {
      const lr = createLightFigure(ch.laira, { jaw: JAW.laira, light: 'orange' });
      const vis = this.companion(set, lr, { adduct: 0.1, look: 0.8, stances: LAIRA_STANCES, groundStance: true, active: () => this.okActive });
      vis.mode = 'stand';
      vis.holder.visible = false;
      ao.laira = vis;
    }
    // his light's shots: claws (thin shards) and the stolen things he throws (made of it: a chest's shape, a statue's)
    const lit = (geo) => { const m = constructMesh(geo, { uPattern: 1, uScale: 0.25, outline: 0.014 }); for (const u of [m.userData.u, m.userData.ou]) { u.uColor.value.setRGB(1.5, 0.55, 0.06); u.uRim.value.setRGB(3, 1.3, 0.2); } m.userData.set('uOpacity', 0.8); m.visible = false; set.scene.add(m); return m; };
    ao.clawGeo = new THREE.OctahedronGeometry(1, 0).scale(0.13, 0.13, 0.95);
    ao.hoardGeos = [hasProp('treasure_chest') ? shapeOf(prop('treasure_chest'), 1.4) : new THREE.BoxGeometry(1.2, 0.7, 0.7), hasProp('gothic_statue') ? shapeOf(prop('gothic_statue'), 1.9) : new THREE.CylinderGeometry(0.3, 0.4, 1.8, 10)];
    ao.pool = { claw: [], hoard: [] };
    ao.lit = lit;
    ao.sparks = new Particles(700, { additive: true, drag: 0.8, turbulence: 0.5 });
    set.scene.add(ao.sparks.points);
    // his body in the fight: a capsule the ring's blows find (the scene's dynamics), steered after where he wants to be
    const w = set.physics.world;
    ao.rb = w.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0, -60, 0).setGravityScale(0).setLinearDamping(1.0).lockRotations().setCcdEnabled(true));
    ao.col = w.createCollider(RAPIER.ColliderDesc.capsule(0.55, 0.42).setDensity(140), ao.rb);
    set.physics.dynamics.push({ body: ao.rb, mesh: new THREE.Object3D() });
    // (a warm light that goes with him in the fight: in the palace's dark he was an ember against its walls)
    ao.key = new THREE.PointLight(0xffd2a0, 0, 9, 1.6);
    set.scene.add(ao.key);
    ao.tg = { body: ao.rb, collider: ao.col, position: V(0, -60, 0), radius: 0.6, health: BOSS.health, maxHealth: BOSS.health, alive: true, hit: (a, p, d, k) => this.aoHit(a, p, d, k) };
    set.updaters.push((dt, t) => {
      if (!this.okActive) return;
      ao.sparks.update(dt, t, engine.camera, engine.renderer);
      if (oph.visible) { oph.position.copy(this.player.position); oph.rotation.y = this.player.object.rotation.y; const u = body.userData.u; u.uTime.value = engine.time; }
      this.aoBoss(dt);
      this.aoShots(dt);
    });
    return ao;
  },

  // the light on Hal: his suit's glow and seams to orange, the symbol on his chest (0 his own, 1 the orange light's)
  aoOrange(k) {
    const rig = this.suit;
    rig.u.uGlowCol.value.copy(GREEN_GLOW).lerp(ORANGE, k);
    for (const m of rig.meshes) {
      const mt = m.material;
      if (!mt.emissiveMap) continue;
      mt.userData.em0 ??= mt.emissive.clone();
      mt.emissive.copy(mt.userData.em0).lerp(ORANGE_SEAM, k);
    }
    if (rig.emb) rig.emb.uEmbK.value = k;
  },

  // ---- the chapter
  async avarice() {
    const { ui } = this;
    this.takeControl();
    ui.objective(null);
    ui.clock(this.save.info('avarice').clock);
    const playedOn = !!this.ok && this.okActive;
    // (played on from Okaara, its set's built: the chapter's own pieces at once, with no loading screen (nothing here would
    // end one before the fight, and the taking played out behind it))
    if (!this.ao && playedOn) this.aoFor();
    if (!this.ao) {
      ui.loadStart('Part Nine · Agent Orange', [['props', 'Loading', 1], ['okaara', 'Building Okaara', 2], ['shaders', 'Getting the light right', 3]]);
      await this.buildAvarice((k, x) => ui.loadStage(k, x));
    }
    const ao = this.ao;
    if (!playedOn) await this.aoSetup();
    await this.aoTake(ao);
    await this.aoSnatch(ao);
    await this.aoFight(ao);
    await this.aoEnd(ao);
  },

  // (started here: the palace as Okaara leaves it, Larfleeze quiet on his gold with his battery, Hal before him, the
  // mouth caved in)
  async aoSetup() {
    const { ok, player, powers, ui } = this, set = ok.set, lf = ok.larf;
    this.show(set);
    this.world = 'okaara';
    this.okActive = true;
    this.playerActive = true;
    if (player.rig !== this.suit) this.putOnSuit();
    this.hpBlue(this.suit);
    set.collapse(MOUTH.clone().add(V(0, 0, -8)), { quiet: true });
    set.caveLight.intensity = 220;
    set.caveFill.intensity = 70;
    for (const c of ok.squad) c.holder.visible = false;
    const at = V(HAL_IN.x, set.floorAt(HAL_IN.x, HAL_IN.z), HAL_IN.z);
    player.spawn(set.physics, set.scene, at, yawTo(at, DAIS));
    powers.attach({ scene: set.scene, physics: set.physics, ...set.airBounds() });
    Object.assign(powers.enabled, { hud: false, constructs: true, flight: true });
    powers.setCharge(100);
    powers.health = powers.maxHealth ?? 100;
    if (lf) {
      lf.holder.visible = true;
      lf.mode = 'script';
      lf.place(DAIS.clone(), yawTo(DAIS, HAL_IN));
      lf.anim.play(still(POSES.sitGround, 0.8), 0.01);
      this.okHug(true);
      this.okHoldBattery();
    }
    ui.loadEnd?.();
    await ui.fade(0, 0.8);
  },

  // ---- 1. He takes it: the light has him, Ophidian, and what it shows him
  async aoTake(ao) {
    const { ok, player, director, audio, engine, ui } = this, lf = ok.larf, b = ok.battery, g = engine.gradeUniforms;
    this.takeControl();
    this.hud.show(false);
    // out of Larfleeze's arms into his (his hands either side of it, lifted to his chest)
    if (lf) { this.okHug(false); lf.anim.play(still(POSES.sitGround, 0.8), 0.3); }
    ok.held = false;
    const hold = this.sgHold(POSES.stand, 0.3);
    ao.hold = hold;
    const hb = () => { const p = player.position, f = V(Math.sin(player.object.rotation.y), 0, Math.cos(player.object.rotation.y)); return p.clone().addScaledVector(f, 0.42).add(V(0, 0.72, 0)); };
    const b0 = b.position.clone();
    for (const s of ['L', 'R']) player.animator.reach(s, () => { const c = b.position.clone().add(V(0, 0.45, 0)), f = V(Math.sin(player.object.rotation.y), 0, Math.cos(player.object.rotation.y)), r = V(-f.z, 0, f.x); return c.addScaledVector(r, s === 'L' ? 0.21 : -0.21); }, { rate: 4 });
    director.cut(player.position.clone().add(V(-2.2, 1.6, 2.6)), player.position.clone().lerp(b0, 0.5).add(V(0, 1.0, 0)), 40);
    await tween(1.4, (k) => b.position.lerpVectors(b0, hb(), ease.inOut(k)), ease.linear);
    ao.carry = onFrame(() => b.position.copy(hb()));
    // the light up through him
    audio.constructForm?.(1.3);
    audio.pad?.([36.7, 55, 73.4], 0.03, { cutoff: 360, fadeIn: 1.5 });
    g.uFlashColor?.value.setRGB(1.6, 0.75, 0.2);
    const h = this.headOf(player.rig);
    director.cut(h().clone().add(V(1.4, -0.2, 1.8)), h().clone().add(V(0, -0.35, 0)), 34);
    await tween(2.0, (k) => { this.aoOrange(k); g.uFlash.value = 0.14 * Math.sin(k * Math.PI); b.userData.glow?.(1 + k * 0.5); }, ease.inOut);
    g.uFlash.value = 0;
    // Ophidian up round him
    const oph = ao.oph, ob = oph.userData.body, oh = oph.userData.head;
    oph.visible = true;
    await tween(1.2, (k) => { ob.userData.set('uOpacity', 0.65 * k); oh.userData.set('uOpacity', 0.8 * k); for (const e of oph.userData.eyes) e.material.opacity = k; }, ease.out);
    director.cut(player.position.clone().add(V(2.6, 2.2, 3.4)), player.position.clone().add(V(0, 1.3, 0)), 44);
    await this.say('ophAo1');
    await this.halClose?.(1.0, 1);
    await this.say('halAo1');
    await this.say('ophAo2');
    // and her, made of it, before him
    const vis = ao.laira;
    if (vis) {
      const f = V(Math.sin(player.object.rotation.y), 0, Math.cos(player.object.rotation.y)), at = player.position.clone().addScaledVector(f, 2.6);
      at.y = ok.set.floorAt(at.x, at.z);
      vis.place(at, yawTo(at, player.position));
      vis.holder.visible = true;
      vis.anim.lookAt(this.headOf(player.rig), 0.7);
      const u = vis.rig.u;
      u.uDissolveOn.value = 1; u.uDissolveSign.value = -1;
      audio.constructForm?.(0.9);
      const vh = vis.rig.bonePosition('head', V(0, 0, 0)), vf = V(Math.sin(vis.yaw), 0, Math.cos(vis.yaw));
      this.okCut(vh.clone().addScaledVector(vf, 1.9).add(V(0.5, -0.1, 0)), vh.clone(), 34);
      await tween(1.4, (k) => (u.uDissolve.value = -0.1 + 1.25 * k), ease.out);
      u.uDissolveOn.value = 0;
      await this.okSay(vis, 'laiAo1');
      await this.halClose?.(0.8, -1);
      await this.say('halAo2');
      this.okCut(vh.clone().addScaledVector(vf, 1.5).add(V(-0.4, -0.05, 0)), vh.clone(), 32);
      await this.okSay(vis, 'laiAo2');
    }
    // the blue ring's light up on his hand, and its question on his face (the battery in his hands hid the ring itself)
    if (this.blueOn?.userData.materials) for (const m of this.blueOn.userData.materials) m.emissiveIntensity = 2;
    await this.halClose?.(0.01, -1);
    await this.say('bringAo1');
    void ui;
  },

  // ---- 2. Larfleeze, his hunger back, takes it out of his hands; the light goes out of him
  async aoSnatch(ao) {
    const { ok, player, director, audio, engine } = this, lf = ok.larf, b = ok.battery, g = engine.gradeUniforms;
    if (!lf) return;
    const top = lf.holder.position.clone();
    audio.growl?.(1.0, 1.4);
    lf.anim.play(still(POSES.flyFast, 0.6), 0.2);
    this.okCut(player.position.clone().add(V(-3.5, 1.8, 3.5)), player.position.clone().lerp(top, 0.4).add(V(0, 1, 0)), 46);
    await this.okSay(lf, 'larAo1', { skip: false });
    const to = player.position.clone().add(V(0, lf.hips + 0.2, 0)).addScaledVector(_a.subVectors(top, player.position).setY(0).normalize(), 1.2);
    await tween(0.45, (k) => lf.holder.position.lerpVectors(top, to, ease.in(k)), ease.linear);
    // the battery out of his hands, him thrown back, the light running out of him
    ao.carry?.();
    ao.carry = null;
    for (const s of ['L', 'R']) player.animator.reach(s, null, { rate: 8 });
    ok.held = true;
    this.okHug(true);
    audio.clash?.();
    director.shake?.(0.4, 0.5);
    const vis = ao.laira, vu = vis?.rig.u;
    if (vu) { vu.uDissolveOn.value = 1; vu.uDissolveSign.value = 1; }
    const c0 = vis?.holder.position.clone();
    if (c0) ao.sparks.emit(200, (q, v) => { q[0] = c0.x + (Math.random() - 0.5); q[1] = c0.y + (Math.random() - 0.3) * 2; q[2] = c0.z + (Math.random() - 0.5); v[0] = (Math.random() - 0.5) * 3; v[1] = Math.random() * 2; v[2] = (Math.random() - 0.5) * 3; }, { life: 1.1, size: [0.07, 0.005], color: SPARK });
    const oph = ao.oph;
    await tween(1.0, (k) => { this.aoOrange(1 - k); if (vu) vu.uDissolve.value = -0.1 + 1.25 * k; oph.userData.body.userData.set('uOpacity', 0.65 * (1 - k)); oph.userData.head.userData.set('uOpacity', 0.8 * (1 - k)); for (const e of oph.userData.eyes) e.material.opacity = 1 - k; g.uFlash.value = 0.12 * (1 - k); }, ease.out);
    oph.visible = false;
    if (vis) vis.holder.visible = false;
    b.userData.glow?.(1);
    // him off with it, back over his gold
    const back = top.clone().add(V(0, 2.5, 0));
    await tween(0.9, (k) => lf.holder.position.lerpVectors(to, back, ease.out(k)), ease.linear);
    lf.anim.play(still(POSES.hover, 0.6), 0.3);
    const h = lf.rig.bonePosition('head', V(0, 0, 0)), f = V(Math.sin(lf.yaw), 0, Math.cos(lf.yaw)), r = V(-f.z, 0, f.x);
    this.okCut(h.clone().addScaledVector(f, 3.2).addScaledVector(r, 1.6).add(V(0, -0.3, 0)), h.clone().add(V(0, -0.1, 0)), 34);
    await this.okSay(lf, 'larAo2');
  },

  // ---- 3. The fight: him armed with it; the ring's question; Hal's answer
  async aoFight(ao) {
    const { ok, player, powers, hud, ui, engine } = this, lf = ok.larf, set = ok.set;
    ao.hold?.release(V(0, 0, 0));
    ao.hold = null;
    this.touchDown?.();
    this.director.mode = 'follow';
    player.camYaw = wrap(yawTo(player.position, lf.holder.position) + Math.PI);
    player.camPitch = 0.1;
    Object.assign(powers.enabled, { hud: true, constructs: true, flight: true });
    hud.show(true);
    if (!powers.selected) powers.arm(constructInfo('fist'));
    powers.setCharge(100);
    powers.health = powers.maxHealth ?? 100;
    this.orHope({ members: [], scene: set.scene }); // (the hope key, its meter: him stunned by it in `aoBoss`)
    this.okFloor = 16;
    const p = lf.holder.position;
    ao.rb.setTranslation({ x: p.x, y: p.y, z: p.z }, true);
    ao.rb.setLinvel({ x: 0, y: 0, z: 0 }, true);
    powers.addTarget(ao.tg);
    // (swollen with his light while he's armed with it: a third bigger, his suit lit orange)
    lf.holder.scale.setScalar(1.3);
    lf.rig.u.uGlow.value = 0.9;
    lf.rig.u.uGlowCol.value.copy(ORANGE);
    ao.boss = { phase: 'circle', t: 0, cool: 2.2, orbit: Math.atan2(p.x - player.position.x, p.z - player.position.z), health: BOSS.health, eaten: 0, fight: 0, asked: 0, nextAsk: ASK.after, stun: 0 };
    ao.blue = false;
    this.giveControl('Fight Larfleeze');
    hud.tutorial({ kicker: 'Agent Orange', n: 1, of: 1, title: 'Larfleeze', html: 'Your green feeds him. Guard as he comes (parry just as he reaches you and he reels), or light the blue ring with <kbd>H</kbd> close to him: then hit him.' });
    wait(10).then(() => hud.tutorial(null));
    // (the ring asks while they fight; in the middle, the question to answer)
    for (;;) {
      await waitFor(() => ao.boss.health / BOSS.health <= BOSS.yieldAt || (!ao.blue && (ao.boss.fight > ao.boss.nextAsk || ao.boss.health / BOSS.health <= ASK.floor + 0.01 && ao.boss.fight > (ao.boss.answered ?? -99) + 6)));
      if (ao.boss.health / BOSS.health <= BOSS.yieldAt) break;
      if (await this.aoAsk(ao)) continue;
      ao.boss.nextAsk = ao.boss.fight + ASK.again;
    }
    ao.boss.done = true;
    ao.key.intensity = 0;
    hud.boss(null);
    hud.tutorial(null);
    powers.removeTarget(ao.tg);
    this.okFloor = 0;
    this.orHope(null);
    for (const s of ao.shots) s.mesh.visible = false;
    ao.shots.length = 0;
    void ui; void engine;
  },

  // The ring's question in the fight (the comics' beat, as a choice): two answers it turns away, and the one it takes;
  // true when he's answered it right (his light blue from then on)
  async aoAsk(ao) {
    const { ui, player } = this;
    ao.boss.asked++;
    this.takeControl();
    ao.boss.paused = true;
    // (on his face as the ring asks: its light on his hand bright)
    if (this.blueOn?.userData.materials) for (const m of this.blueOn.userData.materials) m.emissiveIntensity = 2.2;
    await this.halClose?.(0.01, 1);
    await this.say('bringAo2');
    const pick = await ui.choice('WHAT DO YOU HOPE FOR?', ['That I get her back', 'That he goes down', 'That you stop asking me that when this is over'], { numbers: true, kicker: 'The blue ring', scrim: true, delay: 0.6 });
    const i = pick ?? 2;
    ao.boss.answered = ao.boss.fight;
    await this.say(['halAo3a', 'halAo3b', 'halAo3c'][i]);
    await this.say(['bringAo3a', 'bringAo3b', 'bringAo3c'][i]);
    if (i === 2) await this.aoBlaze(ao);
    this.director.mode = 'follow';
    ao.boss.paused = false;
    this.giveControl(i === 2 ? 'Stop Larfleeze' : 'Fight Larfleeze');
    return i === 2;
  },

  // the hope it was waiting for: the blue up out of the ring, a wave of it through the palace and out (every ring of the
  // Corps outside recharged), his own light blue from now on, the green full
  async aoBlaze(ao) {
    const { player, powers, audio, engine, director } = this, g = engine.gradeUniforms, set = this.ok.set;
    ao.blue = true;
    audio.constructForm?.(1.6);
    audio.ringChime?.();
    g.uFlashColor?.value.setRGB(0.5, 0.9, 2.0);
    const wave = this.orange?.wave;
    director.cut(player.position.clone().add(V(-5, 3, 6)), player.position.clone().add(V(0, 1.4, 0)), 50);
    if (wave) {
      wave.visible = true;
      if (wave.parent !== set.scene) set.scene.add(wave);
      await tween(1.4, (k) => { wave.position.copy(player.position).y += 1.2; const r = 1 + 60 * ease.out(k), inside = engine.camera.position.distanceTo(wave.position) < r; wave.scale.setScalar(r); wave.userData.set('uOpacity', 0.55 * (1 - k) * (inside ? 0.12 : 1)); wave.userData.set('uTime', engine.time); g.uFlash.value = 0.14 * Math.sin(k * Math.PI); }, ease.linear);
      wave.visible = false;
    }
    g.uFlash.value = 0;
    powers.setCharge(100);
    powers.regen = 4;
    if (this.blueOn?.userData.materials) for (const m of this.blueOn.userData.materials) m.emissiveIntensity = 2.4;
  },

  // a blow on him: eaten (a quarter of it his) unless he's open (reeling from a parry, in the blue's light) or Hal's light
  // is blue; landed, by how open he is
  aoHit(amount, point, dir, kind) {
    const ao = this.ao, s = ao?.boss;
    if (!s || s.done || s.paused) return 0;
    const L = BOSS.lands, open = s.phase === 'reel' ? L.reel : s.phase === 'stun' ? L.stun : ao.blue ? L.blue : 0;
    if (!open) {
      s.health = Math.min(BOSS.health, s.health + amount * BOSS.eats);
      s.fed = 0.6;
      s.eaten++;
      const c = point.clone();
      ao.sparks.emit(18, (q, v) => { q[0] = c.x; q[1] = c.y; q[2] = c.z; const to = this.ok.larf.rig.bonePosition('chest', _b); v[0] = (to.x - c.x) * 3; v[1] = (to.y - c.y) * 3; v[2] = (to.z - c.z) * 3; }, { life: 0.35, size: [0.06, 0.01], color: [[0.6, 2.6, 1.0, 1], [2.4, 1.1, 0.12, 0]] });
      if (s.eaten === 1 || s.eaten % 6 === 0) this.hud.callout?.('Eaten', 'block');
      return 0;
    }
    const dealt = amount * open * (kind === 'gatling' ? L.gatling : 1);
    // (till the blue his hunger holds him up: what he's eaten keeps him over ASK.floor)
    s.health = ao.blue ? s.health - dealt : Math.max(BOSS.health * ASK.floor, s.health - dealt);
    s.flash = 0.15;
    ao.sparks.emit(12, (q, v) => { q[0] = point.x; q[1] = point.y; q[2] = point.z; v[0] = (Math.random() - 0.5) * 5; v[1] = Math.random() * 3; v[2] = (Math.random() - 0.5) * 5; }, { life: 0.4, size: [0.06, 0], color: ao.blue ? BLUE : SPARK });
    return dealt;
  },

  // Larfleeze armed (ours): he circles at `BOSS.keep`, out past the blue's reach, and picks from his lunge (a tell, then
  // at Hal: guarded he's thrown off, parried he reels open, reaching Hal he drinks the ring), his claws (a volley of
  // shards; the shield takes them, a parry throws them back into him) and the hoard (two of his stolen things hurled,
  // slow and heavy). The blue lit with him in reach stuns him open.
  aoBoss(dt) {
    const ao = this.ao, s = ao?.boss, lf = this.ok.larf;
    if (!s || s.done || !lf) return;
    const { player, powers, hud } = this, P = player.position, pos = lf.holder.position;
    // (his body: the capsule's place is his)
    const t = ao.rb.translation();
    if (!s.paused) pos.set(t.x, t.y, t.z);
    ao.tg.position.copy(pos);
    ao.key.position.copy(pos).add(_a.set(0, 0.6, 0)).addScaledVector(_b.subVectors(P, pos).setY(0).normalize(), 2.6);
    ao.key.intensity = 9;
    hud.boss('Larfleeze', s.health / BOSS.health, BOSS.yieldAt);
    if (s.paused || !player.control) { ao.rb.setLinvel({ x: 0, y: 0, z: 0 }, true); return; }
    s.t += dt;
    s.fight += dt;
    s.cool -= dt;
    const chest = _h.copy(P).add(_a.set(0, 1.25, 0)).clone(), dist = pos.distanceTo(chest);
    const go = (ph) => { s.phase = ph; s.t = 0; };
    const o = this.orange;
    // the blue lit with him near: stunned open a while
    if (o?.lit > 0 && dist < HOPE.radius + 1 && !s.caught && s.phase !== 'stun') { s.caught = true; go('stun'); this.audio.growl?.(0.9, 1.3); hud.callout?.('Open', 'parry'); }
    if (!(o?.lit > 0)) s.caught = false;
    const goal = _b;
    const pickAttack = () => { const r = Math.random(), far = dist > 10; return r < (far ? 0.25 : 0.5) ? 'tellLunge' : r < (far ? 0.65 : 0.8) ? 'tellClaws' : 'tellHoard'; };
    if (s.phase === 'circle') {
      s.orbit += dt * 0.34;
      goal.set(P.x + Math.sin(s.orbit) * BOSS.keep, Math.max(P.y + 1.2, this.ok.set.floorAt(pos.x, pos.z) + 2), P.z + Math.cos(s.orbit) * BOSS.keep);
      const lx = goal.x - GREAT.x, lz = goal.z - GREAT.z, r = Math.hypot(lx, lz), max = CAVE.r - 7;
      if (r > max) { goal.x = GREAT.x + (lx / r) * max; goal.z = GREAT.z + (lz / r) * max; }
      goal.y = Math.min(goal.y, CAVE.h - 8);
      if (s.cool <= 0) { go(pickAttack()); this.audio.growl?.(0.6, 1.6); }
    } else if (s.phase.startsWith('tell')) {
      goal.copy(pos);
      const tell = s.phase === 'tellLunge' ? LUNGE.tell : s.phase === 'tellClaws' ? CLAWS.tell : HOARD.tell;
      const k = s.t / tell;
      for (const hs of ['hand_R', 'hand_L']) this.ok.fc.gather(lf.rig.bonePosition(hs, _a), k, s.phase === 'tellHoard' ? 1.6 : 0.9, SPARK);
      if (s.t >= tell) {
        if (s.phase === 'tellLunge') { go('lunge'); s.dir = chest.clone().sub(pos).normalize(); this.audio.whoosh?.(0.7, 0.6); }
        else if (s.phase === 'tellClaws') { go('claws'); s.shot = 0; }
        else { go('hoard'); s.shot = 0; }
      }
    } else if (s.phase === 'lunge') {
      s.dir.lerp(_a.subVectors(chest, pos).normalize(), Math.min(1, dt * 1.2)).normalize();
      if (dist < LUNGE.reach) {
        const guard = powers.guardHit(pos, pos.clone().add(V(0, 1, 0)));
        if (guard === 'parry') { this.audio.clash?.(); go('reel'); this.aoShove(s.dir.clone().multiplyScalar(-6)); hud.callout?.('Parried', 'parry'); }
        else if (guard === 'block') { this.audio.clash?.(); go('circle'); s.cool = BOSS.cool[0] + Math.random() * (BOSS.cool[1] - BOSS.cool[0]); this.aoShove(s.dir.clone().multiplyScalar(-15)); }
        else go('feed');
      } else if (s.t > 1.6) { go('circle'); s.cool = BOSS.cool[0]; }
    } else if (s.phase === 'feed') {
      goal.copy(chest).addScaledVector(_a.subVectors(pos, chest).setY(0).normalize(), 1.1).y -= 0.9;
      powers.setCharge(Math.max(0, powers.charge - LUNGE.drain * dt));
      s.hurt = (s.hurt ?? 0) + dt;
      if (s.hurt > 0.5) { s.hurt = 0; powers.damage(LUNGE.dps * 0.5, pos); }
      this.ok.fc.feedFx({ rig: lf.rig });
      if ((powers.shield && !powers.shield.ending) || s.t > LUNGE.feed) { this.audio.clash?.(); go('circle'); s.cool = BOSS.cool[1]; this.aoShove(_a.subVectors(pos, chest).normalize().multiplyScalar(14)); }
    } else if (s.phase === 'claws') {
      goal.copy(pos);
      if (s.t > s.shot * CLAWS.every && s.shot < CLAWS.count) { s.shot++; this.aoFire('claw', lf.rig.bonePosition(s.shot % 2 ? 'hand_R' : 'hand_L', V(0, 0, 0)), chest); }
      if (s.t > CLAWS.count * CLAWS.every + 0.4) { go('circle'); s.cool = BOSS.cool[0] + Math.random() * (BOSS.cool[1] - BOSS.cool[0]); }
    } else if (s.phase === 'hoard') {
      goal.copy(pos);
      if (s.t > s.shot * 0.5 && s.shot < HOARD.count) { s.shot++; this.aoFire('hoard', pos.clone().add(V((s.shot - 1.5) * 1.6, 2.4, 0)), chest); }
      if (s.t > HOARD.count * 0.5 + 0.6) { go('circle'); s.cool = BOSS.cool[1]; }
    } else if (s.phase === 'reel' || s.phase === 'stun') {
      goal.copy(pos);
      if (s.t > (s.phase === 'reel' ? BOSS.reel : BOSS.stun)) { go('circle'); s.cool = 0.8; }
    }
    // steered toward his goal (and the lunge straight at Hal), knocked about by what hits him
    const v = ao.rb.linvel(), want = s.phase === 'lunge' ? _a.copy(s.dir).multiplyScalar(LUNGE.speed) : _a.subVectors(goal, pos).multiplyScalar(1.6).clampLength(0, 11);
    const k = s.phase === 'lunge' ? 1 : Math.min(1, dt * 3);
    ao.rb.setLinvel({ x: v.x + (want.x - v.x) * k, y: v.y + (want.y - v.y) * k, z: v.z + (want.z - v.z) * k }, true);
    // (kept off the floor and inside the palace)
    if (pos.y < this.ok.set.floorAt(pos.x, pos.z) + lf.hips) ao.rb.setTranslation({ x: pos.x, y: this.ok.set.floorAt(pos.x, pos.z) + lf.hips, z: pos.z }, true);
    const sp = Math.hypot(v.x, v.y, v.z);
    const pose = s.phase === 'stun' || s.phase === 'reel' ? 'flail' : sp > 8 ? 'flyFast' : 'hover';
    if (s.pose !== pose) { s.pose = pose; lf.anim.play(still(POSES[pose], 0.6), 0.3); }
    lf.yaw = wrap(lf.yaw + clamp(wrap(yawTo(pos, P) - lf.yaw), -4 * dt, 4 * dt));
    lf.holder.rotation.set(s.phase === 'lunge' ? 0.9 : s.phase === 'reel' ? -0.35 : 0.1, lf.yaw, 0, 'YXZ');
    // (his light flaring as he eats)
    s.fed = Math.max(0, (s.fed ?? 0) - dt);
    this.ok.battery.userData.glow?.(1 + s.fed * 1.2);
  },
  aoShove(v) { const ao = this.ao, m = ao.rb.mass(); ao.rb.applyImpulse({ x: v.x * m, y: v.y * m + 1 * m, z: v.z * m }, true); },

  // one of his shots: a claw (fast, thin) or one of the stolen things (slow, heavy, turning), from `from` at `to`
  aoFire(kind, from, to) {
    const ao = this.ao, pool = ao.pool[kind];
    let mesh = pool.pop();
    if (!mesh) mesh = ao.lit(kind === 'claw' ? ao.clawGeo : ao.hoardGeos[Math.floor(Math.random() * ao.hoardGeos.length)]);
    mesh.visible = true;
    const spd = kind === 'claw' ? CLAWS.speed : HOARD.speed, lead = from.distanceTo(to) / spd;
    const at = to.clone().addScaledVector(this.player.vel ?? _a.set(0, 0, 0), lead * 0.6);
    if (kind === 'claw') at.add(_a.set((Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.8));
    const vel = at.sub(from).normalize().multiplyScalar(spd);
    mesh.position.copy(from);
    mesh.quaternion.setFromUnitVectors(V(0, 0, 1), vel.clone().normalize());
    ao.shots.push({ kind, mesh, pos: mesh.position, vel, t: 0, spin: V(Math.random(), Math.random(), Math.random()).multiplyScalar(4) });
    this.audio.whoosh?.(kind === 'claw' ? 0.35 : 0.7, kind === 'claw' ? 1.2 : 0.6);
  },

  aoShots(dt) {
    const ao = this.ao, { player, powers } = this;
    if (!ao?.shots.length) return;
    const chest = _h.copy(player.position).add(_a.set(0, 1.25, 0));
    const lfAt = this.ok.larf?.rig.bonePosition('chest', V(0, 0, 0));
    const keep = [];
    for (const s of ao.shots) {
      s.t += dt;
      const prev = s.pos.clone();
      s.pos.addScaledVector(s.vel, dt);
      if (s.kind === 'hoard') { s.mesh.rotation.x += s.spin.x * dt; s.mesh.rotation.y += s.spin.y * dt; }
      let done = s.t > 3.2 || ao.boss?.done;
      if (!done && s.back && lfAt && s.pos.distanceTo(lfAt) < 1.4) {
        // (his own light thrown back into him: it lands, and staggers him)
        ao.boss.health = Math.max(ao.blue ? 0 : BOSS.health * ASK.floor, ao.boss.health - (s.kind === 'claw' ? 26 : 40));
        ao.boss.phase = 'reel'; ao.boss.t = 0;
        this.audio.clash?.();
        done = true;
      } else if (!done && !s.back && s.pos.distanceTo(chest) < (s.kind === 'claw' ? 1.1 : 1.6)) {
        const guard = powers.guardHit(prev, s.pos);
        if (guard === 'parry' && lfAt) { s.back = true; s.vel.subVectors(lfAt, s.pos).normalize().multiplyScalar((s.kind === 'claw' ? CLAWS.speed : HOARD.speed) * 1.3); s.t = 0; this.audio.clash?.(); }
        else if (guard === 'block') { done = true; if (s.kind === 'hoard') player.dash?.(_a.copy(s.vel).setY(0).normalize(), 6, 0.2); }
        else { powers.damage(s.kind === 'claw' ? CLAWS.damage : HOARD.damage, prev); done = true; if (s.kind === 'hoard') player.dash?.(_a.copy(s.vel).setY(0.2).normalize(), 9, 0.25); }
      }
      if (done) { s.mesh.visible = false; ao.pool[s.kind].push(s.mesh); ao.sparks.emit(14, (q, v) => { q[0] = s.pos.x; q[1] = s.pos.y; q[2] = s.pos.z; v[0] = (Math.random() - 0.5) * 4; v[1] = Math.random() * 3; v[2] = (Math.random() - 0.5) * 4; }, { life: 0.4, size: [0.06, 0], color: SPARK }); }
      else keep.push(s);
    }
    ao.shots = keep;
  },

  // ---- 4. Him down on his gold; the squad through the mouth; the blue ring gone
  async aoEnd(ao) {
    const { ok, player, director, audio, ui, powers } = this, lf = ok.larf, set = ok.set;
    this.takeControl();
    powers.regen = 0;
    // him down onto the mound, his battery in his arms
    const top = DAIS.clone();
    if (lf) {
      tween(1.2, (k) => { lf.holder.scale.setScalar(1.3 - 0.3 * k); lf.rig.u.uGlow.value = 0.9 * (1 - k); }, ease.inOut);
      lf.anim.play(still(POSES.kneel, 0.8), 0.4);
      const l0 = lf.holder.position.clone(), l1 = top.clone().add(V(0, lf.hips * 0.75, 0));
      lf.yaw = yawTo(top, player.position);
      this.okCut(top.clone().add(V(6, 3, 9)), top.clone().add(V(0, 1.2, 0)), 42);
      await tween(1.6, (k) => { lf.holder.position.lerpVectors(l0, l1, ease.inOut(k)); lf.holder.rotation.set(0, lf.yaw, 0, 'YXZ'); }, ease.linear);
      ao.rb.setTranslation({ x: 0, y: -60, z: 0 }, true);
      const h = lf.rig.bonePosition('head', V(0, 0, 0)), f = V(Math.sin(lf.yaw), 0, Math.cos(lf.yaw)), r = V(-f.z, 0, f.x);
      this.okCut(h.clone().addScaledVector(f, 2.6).addScaledVector(r, 1.3).add(V(0, -0.3, 0)), h.clone().add(V(0, -0.15, 0)), 32);
      await this.okSay(lf, 'larAo3');
    }
    // the mouth blown in from outside, the squad through it, their rings blazing
    audio.impact?.(1.2);
    director.shake?.(0.3, 0.8);
    set.unplug();
    const kw = ok.kw, kt = ok.kt, inAt = V(GREAT.x, 4, GREAT.z + CAVE.r - 4);
    for (const [c, off] of [[kw, V(-2, 0, 0)], [kt, V(2.5, 0.4, 0)]]) {
      if (!c) continue;
      c.holder.visible = true;
      c.mode = 'script';
      c.gone = false;
      c.place(inAt.clone().add(off).add(V(0, 0, 14)), Math.PI);
      c.anim.play(still(POSES.flyFast, 0.3), 0.01);
      c.flying = true;
    }
    ok.form = false;
    this.touchDown?.();
    const to = (c, off) => player.position.clone().add(off).add(V(0, c.hips, 0));
    this.okCut(player.position.clone().add(V(4, 2.4, 6)), inAt.clone().add(V(0, 1, 6)), 46);
    await Promise.all([[kw, V(-2.6, 0, 1.6)], [kt, V(2.6, 0, 1.4)]].filter(([c]) => c).map(([c, off]) => {
      const a = c.holder.position.clone(), b = to(c, off);
      return tween(2.2, (k) => { c.holder.position.lerpVectors(a, b, ease.inOut(k)); c.yaw = yawTo(c.holder.position, player.position); c.holder.rotation.set(0.5 * (1 - k), c.yaw, 0, 'YXZ'); }, ease.linear).then(() => { c.anim.play(still(POSES.stand, 0.6), 0.4); c.flying = false; });
    }));
    if (kw) { kw.anim.lookAt(this.headOf(player.rig), 0.6); this.okFace(kw, 2.8, 1); await this.okSay(kw, 'kwAo1'); }
    await this.halClose?.(1.0, 1);
    await this.say('halAo4');
    // the blue ring off his hand at last, up, and away out of the mouth
    const ring = this.blueOn;
    if (ring) {
      const at = ring.getWorldPosition(V(0, 0, 0));
      set.scene.attach(ring);
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,255,255,1)', 'rgba(110,170,255,0.4)'), color: new THREE.Color(0.7, 1.2, 2.4), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
      glow.scale.setScalar(0.6);
      ring.add(glow);
      audio.ringChime?.();
      this.okCut(at.clone().add(V(1.2, 0.5, 1.4)), at.clone().add(V(0, 0.4, 0)), 36);
      const up = at.clone().add(V(0, 1.6, 0));
      await tween(1.4, (k) => { ring.position.lerpVectors(at, up, ease.inOut(k)); ring.rotation.y += 0.2; glow.material.opacity = k; }, ease.linear);
      this.say('bringAo4').catch(console.warn);
      const out = MOUTH.clone().add(V(0, 30, 60));
      this.okCut(player.position.clone().add(V(-3, 1.8, -4)), up.clone().lerp(out, 0.2), 46);
      await tween(2.6, (k) => { ring.position.lerpVectors(up, out, ease.in(k)); ring.rotation.y += 0.4; }, ease.linear);
      ring.removeFromParent();
      this.blueOn = null;
      this.blueGone = true;
    }
    if (kt) { kt.anim.lookAt(this.headOf(player.rig), 0.6); this.okFace(kt, 2.4, -1); await this.okSay(kt, 'ktAo1'); }
    await this.halClose?.(1.0, -1);
    await this.say('halAo5');
    if (lf) {
      const h = lf.rig.bonePosition('head', V(0, 0, 0)), f = V(Math.sin(lf.yaw), 0, Math.cos(lf.yaw)), r = V(-f.z, 0, f.x);
      this.okCut(h.clone().addScaledVector(f, 3).addScaledVector(r, -1.4).add(V(0, -0.3, 0)), h.clone().add(V(0, -0.15, 0)), 32);
      await this.okSay(lf, 'larAo4');
    }
    if (kw) { this.okFace(kw, 2.8, 1); await this.okSay(kw, 'kwAo2'); }
    await ui.fade(1, 1.6);
    this.okActive = false;
    this.ambience();
    // (on into the sting, from the black)
  },
};
