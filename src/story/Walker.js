import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { wait, waitFor, tween, ease, onFrame } from '../engine/Time.js';
import { assetUrl } from '../engine/Assets.js';
import { createRing, createCharacter, createSinestro, yellowLantern, createSapphire, createIndigo, JAW } from '../characters/Characters.js';
import { createGuardian } from '../characters/Guardian.js';
import { makePose, still, POSES } from '../characters/Poses.js';
import { Particles } from '../fx/Particles.js';
import { glowTexture } from '../fx/Textures.js';
import { loadProps } from '../props/Props.js';
import { Odym, ODYM_PROPS, TERRACE, odymGround } from '../scenes/Odym.js';
import { blueRing, fearRing, indigoRing } from './Exile.js';
import { ownSkin } from './Gym.js';

// Part Ten's seventh chapter (`walker`, mixed into story/Night.js; methods and state `wk`), a short one: Odym, out of
// Indigo-1's flash from Ysmault with Sinestro, Carol and Atrocitus. The comics' (Blackest Night #4-5, Green Lantern vol. 4
// #49-50): Saint Walker joining them to destroy the black battery, Ganthet and Sayd coming with him, the battery leaving
// Ryut for Earth, and Sayd's bargain with Larfleeze, a Guardian of his own. Ours: the walk up the plateau, the blue on the
// green (in the comics a blue ring near a green one charges it past its full), every word.
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const yawTo = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
const onGround = (p) => p.clone().setY(odymGround(p.x, p.z));
// (on the plateau: the battery north on its summit, the terrace before it; up the path from the south)
const ARRIVE = onGround(TERRACE.clone().add(V(0.6, 0, 19)));
const HAL_AT = onGround(TERRACE.clone().add(V(0, 0, 1.4)));
const WALKER_AT = onGround(TERRACE.clone().add(V(0.2, 0, -3.0)));
const GAN_AT = onGround(TERRACE.clone().add(V(-2.4, 0, -4.4))), SAYD_AT = onGround(TERRACE.clone().add(V(2.6, 0, -4.2)));
const SIN_AT = onGround(TERRACE.clone().add(V(-3.0, 0, 2.6))), CAROL_AT = onGround(TERRACE.clone().add(V(2.7, 0, 2.4)));
const IG_AT = onGround(TERRACE.clone().add(V(4.6, 0, 3.8))), ATRO_AT = onGround(TERRACE.clone().add(V(-5.8, 0, 4.2)));
const _a = V(0, 0, 0);

export const WalkerChapter = {
  async buildWalker(stage) {
    stage('props', 0);
    await loadProps(ODYM_PROPS, (k) => stage('props', k * 0.7));
    await this.assets.characters.more(['walker', 'sayd', 'atrocitus', 'sapphire', 'indigo1']).catch(console.warn);
    stage('props', 1);
    stage('scene', 0);
    await this.wkFor();
    stage('scene', 1);
    await this.warmUp(this.wk.z.scene, null, [this.wk.z.scene], (k) => stage('shaders', k), { near: TERRACE, radius: 90 });
  },

  async wkFor() {
    if (this.wk) return this.wk;
    const ch = this.assets.characters, { engine } = this;
    const odym = new Odym({ engine }).build();
    const wk = (this.wk = { z: odym, f: odym, odym, floorY: 0 });
    const active = () => this.wkActive;
    const shade = (rig) => rig.root.traverse((o) => { if (o.isMesh) { o.castShadow = !o.userData.twin; o.receiveShadow = true; } });
    // ---- theirs: Saint Walker (his ring Ganthet and Sayd made him), Sayd, Ganthet
    if (ch.walker) {
      const r = createCharacter(ch.walker, { glow: 0, roughMin: 0.4, jaw: JAW.saint_walker });
      const ring = blueRing(createRing());
      this.attachRing(ring, r);
      const w = (wk.walker = this.companion(odym, r, { spread: 0.04, adduct: 0.08, look: 0.8, groundStance: true, active }));
      w.ring = ring;
      w.mode = 'stand';
      w.place(WALKER_AT, yawTo(WALKER_AT, ARRIVE));
      w.glow = 0.55;
    }
    if (ch.sayd) {
      const sd = (wk.sayd = this.companion(odym, createCharacter(ch.sayd, { glow: 0, roughMin: 0.45, jaw: JAW.sayd }), { spread: 0.1, look: 0.75, groundStance: true, active }));
      sd.mode = 'stand';
      sd.place(SAYD_AT, yawTo(SAYD_AT, HAL_AT));
    }
    const gan = (wk.gan = createGuardian(ch.abin, this.mocap, { seed: 5, hairCount: 5000, ganthet: true }));
    gan.root.position.copy(GAN_AT);
    gan.root.rotation.y = yawTo(GAN_AT, HAL_AT);
    odym.scene.add(gan.root);
    // ---- ours, as Ysmault left them: Sinestro, Carol, Indigo-1 and Atrocitus
    if (ch.abin) {
      const sr = createSinestro(ch.abin);
      yellowLantern(sr, 1);
      sr.su.uEyeGlow.value = 0.8;
      shade(sr);
      const s = (wk.sin = this.companion(odym, sr, { spread: 0, look: 0.85, stances: {}, active }));
      s.mode = 'stand';
      s.ring = fearRing(createRing());
      this.attachRing(s.ring, sr, 'middle', 'R');
      s.holder.visible = false;
    }
    if (ch.sapphire) {
      const rig = createSapphire(ch.sapphire);
      shade(rig);
      rig.eyeGlow(0.25);
      const c = (wk.carol = this.companion(odym, rig, { spread: 0.05, adduct: 0.04, look: 0.75, stances: {}, groundStance: true, active }));
      c.mode = 'stand';
      c.ring = this.violetRing();
      this.attachRing(c.ring, rig, 'middle', 'R');
      c.holder.visible = false;
    }
    if (ch.indigo1) {
      const rig = createIndigo(ch.indigo1);
      ownSkin(rig);
      const c = (wk.indigo = this.companion(odym, rig, { spread: 0.08, adduct: 0.06, look: 0.7, stances: {}, active }));
      c.mode = 'stand';
      c.holder.visible = false;
      c.ring = indigoRing(createRing());
      this.attachRing(c.ring, rig, 'middle', 'L');
      const staff = await new GLTFLoader().loadAsync(assetUrl('models/indigo_staff.glb')).then((g) => g.scene).catch(() => null);
      if (staff) wk.staff = this.mpStaff(c, staff, odym.scene);
    }
    if (ch.atrocitus) {
      wk.atro = this.cvMakeAtrocitus(odym, ch);
      wk.atro.glow.material.opacity = 0.1;
      wk.atro.glow.scale.setScalar(4);
      wk.atro.light.intensity = 0.4;
    }
    // Walker's light (Odym's: a halo and its lamp, `odGlow`); her flash's; the blue between his ring and Hal's, the green after
    const glowTex = glowTexture('rgba(255,255,255,1)', 'rgba(90,150,255,0.35)');
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: new THREE.Color(0.45, 0.8, 1.6), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
    sprite.scale.setScalar(4);
    const lamp = new THREE.PointLight(0x6aa8ff, 0, 18, 1.6);
    wk.light = { sprite, lamp };
    wk.glow = new THREE.PointLight(0x7a5cff, 0, 9, 2);
    wk.ringLamp = new THREE.PointLight(0x50ff90, 0, 8, 2);
    odym.scene.add(sprite, lamp, wk.glow, wk.ringLamp);
    wk.flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,255,255,1)', 'rgba(160,120,255,0.4)'), color: new THREE.Color(0.9, 0.6, 2.2), blending: THREE.AdditiveBlending, transparent: true, opacity: 0, depthWrite: false }));
    wk.flash.visible = false;
    wk.ringFlare = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,255,255,1)', 'rgba(60,255,140,0.35)'), color: new THREE.Color(0.5, 1.6, 0.8), blending: THREE.AdditiveBlending, transparent: true, opacity: 0, depthWrite: false }));
    wk.ringFlare.visible = false;
    odym.scene.add(wk.flash, wk.ringFlare);
    wk.motes = new Particles(600, { additive: true, drag: 0.6, turbulence: 0.6, gravity: -0.3 });
    odym.scene.add(wk.motes.points);
    wk.blue = this.kpBeam(odym, new THREE.Color(0.35, 0.7, 1.6));
    odym.updaters.push((dt, t) => {
      if (!this.wkActive) return;
      gan.bl.update(dt);
      gan.anim.update(dt);
      this.odShadow(wk);
      if (wk.walker) this.odGlow(wk.light, wk.walker);
      wk.atro?.update(dt, t);
      wk.motes.update(dt, t, engine.camera, engine.renderer);
      wk.staff?.update();
    });
    return wk;
  },

  wkEnter(wk, at, yaw) {
    const { player, powers, audio } = this, v = wk.odym;
    this.show(v);
    this.world = 'odym';
    this.playerActive = true;
    if (player.rig !== this.suit) this.putOnSuit();
    player.spawn(v.physics, v.scene, at, yaw);
    powers.attach({ scene: v.scene, physics: v.physics, ground: odymGround, floor: odymGround, canLand: () => true, center: V(0, 0, 0), radius: 900, ceiling: 300, water: -200 });
    player.ground = (x, z) => odymGround(x, z);
    player.surface = 'grass';
    this.ambience(audio.wind(0.04), audio.pad([61.7, 82.4, 92.5], 0.02, { cutoff: 520 }));
  },

  // ---- the chapter
  async walkerOnOdym() {
    const { ui } = this;
    this.takeControl();
    ui.objective(null);
    ui.clock(this.save.info('walker').clock);
    if (!this.wk) {
      ui.loadStart('Part Ten · Odym', [['props', 'Loading Odym', 2], ['scene', 'The plateau, the Blue Lanterns’ battery', 2], ['shaders', 'Getting the light right', 3]]);
      await this.buildWalker((k, x) => ui.loadStage(k, x));
    }
    const wk = this.wk;
    this.arActive = this.kpActive = this.lyActive = false;
    this.wkActive = true;
    await this.wkArrive(wk);
    await this.wkWalkUp(wk);
    await this.wkTalk(wk);
    await this.wkBlue(wk);
    await this.wkEnd(wk);
  },

  // ---- 1. Out of her flash on the path up the plateau: the battery on its summit, Walker's light before it
  async wkArrive(wk) {
    const { ui, director, audio, player, powers, engine } = this, g = engine.gradeUniforms;
    this.wkEnter(wk, ARRIVE.clone(), yawTo(ARRIVE, HAL_AT));
    powers.setCharge(100);
    powers.health = powers.maxHealth ?? 100;
    Object.assign(powers.enabled, { hud: false, constructs: false, flight: false });
    this.hud.show(false);
    g.uFlash.value = 0;
    const hal = player.rig;
    hal.u.uDissolveOn.value = 1; hal.u.uDissolveSign.value = -1; hal.u.uEdgeColor.value.setRGB(0.9, 0.55, 3.0); hal.u.uDissolve.value = -0.1;
    const yaw = yawTo(ARRIVE, HAL_AT), side = V(Math.cos(yaw), 0, -Math.sin(yaw));
    wk.from = { sin: onGround(ARRIVE.clone().addScaledVector(side, 2.2).add(V(0, 0, 0.8))), carol: onGround(ARRIVE.clone().addScaledVector(side, -2.0).add(V(0, 0, 0.6))), ig: onGround(ARRIVE.clone().addScaledVector(side, -3.6).add(V(0, 0, 2.0))), atro: onGround(ARRIVE.clone().addScaledVector(side, 4.4).add(V(0, 0, 2.2))) };
    for (const [c, at] of [[wk.sin, wk.from.sin], [wk.carol, wk.from.carol], [wk.indigo, wk.from.ig]]) if (c) { c.holder.visible = true; c.place(at, yawTo(at, HAL_AT)); c.anim.play(c.loco, 0); }
    if (wk.atro) { wk.atro.holder.visible = true; wk.atro.place(wk.from.atro, yawTo(wk.from.atro, HAL_AT)); wk.atro.anim.play(still(POSES.stand, 0.3), 0); }
    this.mpReady(wk.sin, wk.carol, wk.atro); // (in out of her flash with him)
    wk.walker?.anim.lookAt(() => player.rig.bonePosition('head', V(0, 0, 0)), 0.5);
    // (behind them, low: up the path past them to the battery on its summit, Walker's light before it)
    director.cut(ARRIVE.clone().addScaledVector(side, -1.2).add(V(0, 1.4, 5.0)), TERRACE.clone().add(V(0, 6, -10)), 46);
    director.move(ARRIVE.clone().addScaledVector(side, -0.9).add(V(0, 1.5, 4.0)), TERRACE.clone().add(V(0, 5, -10)), 6, ease.inOut, 44);
    ui.loadEnd?.();
    await ui.fade(0, 0.6);
    this.mpBlink(wk, wk.from.ig, true, [wk.sin, wk.carol, wk.atro]).catch(console.warn);
    audio.whoosh?.(0.6, 0.3);
    await tween(0.6, (k) => (hal.u.uDissolve.value = -0.1 + 1.25 * k), ease.linear);
    hal.u.uDissolveOn.value = 0; hal.u.uDissolve.value = 0; hal.u.uEdgeColor.value.setRGB(0.5, 4, 1.4);
    await wait(0.6);
    await this.ringSay('ringWk1');
  },

  // ---- 2. His: up the path to Walker
  async wkWalkUp(wk) {
    const { player, engine } = this;
    player.lookAt(null);
    this.standDown?.();
    this.giveControl('Walk up to Saint Walker');
    const t0 = engine.time;
    await waitFor(() => player.position.distanceTo(HAL_AT) < 3.2 || engine.time - t0 > 50);
    this.takeControl();
  },

  // ---- 3. On the terrace: Walker, Ganthet, Sayd; the black battery on its way to Earth
  async wkTalk(wk) {
    const { ui, director, player } = this, w = wk.walker, s = wk.sin, gan = wk.gan, sd = wk.sayd, a = wk.atro;
    await ui.fade(1, 0.35);
    player.place(HAL_AT, yawTo(HAL_AT, WALKER_AT));
    for (const [c, at] of [[s, SIN_AT], [wk.carol, CAROL_AT], [wk.indigo, IG_AT]]) if (c) { c.place(at, yawTo(at, WALKER_AT)); c.anim.play(c.loco, 0); c.anim.lookAt(() => w?.head() ?? HAL_AT, 0.5); }
    if (a) { a.place(ATRO_AT, yawTo(ATRO_AT, WALKER_AT)); a.anim.lookAt(() => w?.head() ?? HAL_AT, 0.5); }
    const halHead = () => player.rig.bonePosition('head', V(0, 0, 0));
    w?.anim.lookAt(halHead, 0.5);
    sd?.anim.lookAt(halHead, 0.5);
    gan.anim.lookAt?.(halHead, 0.5);
    player.lookAt(() => w?.head() ?? WALKER_AT, 0.6);
    // (the gathering from the battery's side: Walker before Hal, the others behind him on the terrace)
    director.cut(WALKER_AT.clone().add(V(3.6, 2.2, -3.6)), HAL_AT.clone().lerp(WALKER_AT, 0.5).add(V(0, 1.2, 0)), 46);
    await ui.fade(0, 0.45);
    if (w) { this.qwClose(w, 0.05, 1); await this.kpSay(w, 'walkerWk1'); }
    this.halClose(0.05);
    await this.say('halWk1');
    if (w) { this.qwClose(w, 0.05, -1); await this.kpSay(w, 'walkerWk2'); }
    if (a) {
      a.anim.lookAt(() => w?.head() ?? HAL_AT, 0.5);
      this.arkClose?.({ rig: a.rig, yaw: a.yaw }, 0.05, 1, 3.2);
      await this.say('atroWk1');
      if (w) { w.anim.lookAt(() => a.rig.bonePosition('head', V(0, 0, 0)), 0.5); this.qwClose(w, 0.05, 1); await this.kpSay(w, 'walkerWk3'); w.anim.lookAt(halHead, 0.5); }
    }
    // Sinestro to Ganthet
    if (s) {
      s.anim.lookAt(() => gan.bonePosition('head', V(0, 0, 0)), 0.5);
      gan.anim.lookAt?.(() => s.head(), 0.5);
      this.qwClose(s, 0.05, -1);
      await this.kpSay(s, 'sinWk1');
      await this.gClose(gan, 0.05, 0.3, 30);
      await this.gSay('ganWk1', gan);
    }
    gan.anim.lookAt?.(halHead, 0.5);
    player.lookAt(() => gan.bonePosition('head', V(0, 0, 0)), 0.6);
    await this.gClose(gan, 0.05, -0.3, 30);
    await this.gSay('ganWk2', gan);
    // the ring: the battery's moved
    for (const c of [s, wk.carol, wk.indigo, w, sd]) c?.anim.lookAt(() => V(0, 60, 40), 0.5);
    player.lookAt(() => V(0, 60, 40), 0.6);
    director.cut(HAL_AT.clone().add(V(1.4, 1.2, 2.6)), V(0, 40, 60), 50);
    await this.ringSay('ringWk2');
    player.lookAt(() => gan.bonePosition('head', V(0, 0, 0)), 0.6);
    this.halClose(0.05, -1);
    await this.say('halWk2');
    if (sd) { sd.anim.lookAt(halHead, 0.5); this.qwClose(sd, 0.05, 1); await this.kpSay(sd, 'saydWk1'); }
    await this.gClose(gan, 0.05, 0.3, 30);
    await this.gSay('ganWk3', gan);
  },

  // ---- 4. The blue on the green: his: hold out the ring to Walker's
  async wkBlue(wk) {
    const { director, player, audio, engine, ui, hud, input } = this, w = wk.walker;
    if (!w) return;
    for (const c of [wk.sin, wk.carol, wk.indigo, wk.sayd]) c?.anim.lookAt(() => w.head(), 0.5);
    w.anim.lookAt(() => player.rig.bonePosition('head', V(0, 0, 0)), 0.5);
    player.lookAt(() => w.head(), 0.6);
    this.qwClose(w, 0.05, 1);
    await this.kpSay(w, 'walkerWk4');
    // (his hand up, the ring's face to Hal)
    const sh = V(0, 0, 0);
    w.body?.hold?.('R', true);
    w.anim.reach('R', () => { w.rig.bonePosition('upperArm_R', sh); return sh.add(_a.copy(player.rig.bonePosition('chest', V(0, 0, 0))).add(V(0, 0.15, 0)).sub(sh).normalize().multiplyScalar(0.5)); }, { rate: 3 });
    // (from beside the two of them, far enough off that his raised hand isn't the frame)
    director.cut(HAL_AT.clone().lerp(WALKER_AT, 0.5).add(V(4.6, 1.6, 1.2)), HAL_AT.clone().lerp(WALKER_AT, 0.5).add(V(0, 1.3, 0)), 42);
    // his to it (E): the player's
    const p = HAL_AT.clone().lerp(WALKER_AT, 0.4);
    let done = null;
    const it = wk.odym.interact({ position: p, radius: 2.6, label: 'Hold out your ring to Walker’s', action: () => done?.() });
    this.giveControl('Hold out your ring to Walker’s');
    hud.show(false);
    await Promise.race([new Promise((r) => (done = r)), wait(30)]);
    it.enabled = false;
    this.takeControl();
    player.place(HAL_AT, yawTo(HAL_AT, WALKER_AT));
    // (his fist up to it; the blue across to his green, and the green up past full)
    player.autoAnim = false;
    player.animator.play(still(POSES.ringForward, 0.3), 0.3);
    player.animator.reach('R', () => { const s = player.rig.bonePosition('upperArm_R', V(0, 0, 0)); return s.add(_a.copy(w.ring.getWorldPosition(V(0, 0, 0))).sub(s).normalize().multiplyScalar(0.55)); }, { rate: 4 });
    director.cut(HAL_AT.clone().lerp(WALKER_AT, 0.5).add(V(-2.4, 1.45, 0.9)), HAL_AT.clone().lerp(WALKER_AT, 0.5).add(V(0, 1.35, 0)), 38);
    await wait(0.6);
    audio.ringChime?.();
    audio.constructForm?.(0.8);
    const halRing = () => this.ring.getWorldPosition(V(0, 0, 0)), wr = () => w.ring.getWorldPosition(V(0, 0, 0));
    wk.ringFlare.visible = true;
    w.glow = 1.0;
    const run = onFrame(() => {
      const t = engine.time, a = wr(), b = halRing();
      wk.blue.set(a, b, 0.8 + 0.15 * Math.sin(t * 23));
      wk.ringFlare.position.copy(b);
      wk.ringLamp.position.copy(b).add(V(0, 0.3, 0));
      if (Math.random() < 0.5) wk.motes.emit(2, (q, v) => { q[0] = b.x; q[1] = b.y; q[2] = b.z; v[0] = (Math.random() - 0.5) * 2; v[1] = Math.random() * 1.6; v[2] = (Math.random() - 0.5) * 2; }, { life: 0.6, size: [0.04, 0], color: [[0.6, 2.0, 0.9, 1], [0.05, 0.4, 0.15, 0]] });
    });
    await tween(1.8, (k) => { wk.ringFlare.material.opacity = 0.85 * k; wk.ringFlare.scale.setScalar(0.2 + 0.75 * k); wk.ringLamp.intensity = 3.5 * k; }, ease.inOut);
    this.powers.setCharge(200);
    await this.ringSay('ringWk3');
    this.halClose(0.05);
    await this.say('halWk3');
    this.qwClose(w, 0.05, -1);
    await this.kpSay(w, 'walkerWk5');
    run();
    wk.blue.set(null);
    tween(1.2, (k) => { wk.ringFlare.material.opacity = 0.9 * (1 - k); wk.ringLamp.intensity = 4 * (1 - k); }, ease.inOut).then(() => (wk.ringFlare.visible = false)).catch(console.warn);
    w.glow = 0.55;
    w.anim.reach('R', null, { rate: 3 });
    w.body?.hold?.('R', false);
    player.animator.reach('R', null, { rate: 4 });
    player.autoAnim = true;
    void ui; void input;
  },

  // ---- 5. Larfleeze, and Sayd's bargain; Indigo-1's word for where next
  async wkEnd(wk) {
    const { ui, director, player } = this, sd = wk.sayd, gan = wk.gan, ig = wk.indigo;
    if (wk.carol) { this.qwClose(wk.carol, 0.05, -1); await this.kpSay(wk.carol, 'carolWk1'); }
    if (sd) {
      sd.anim.lookAt(() => player.rig.bonePosition('head', V(0, 0, 0)), 0.5);
      this.qwClose(sd, 0.05, 1);
      await this.kpSay(sd, 'saydWk2');
      gan.anim.lookAt?.(() => sd.head(), 0.5);
      await this.gClose(gan, 0.05, 0.3, 30);
      await this.gSay('ganWk4', gan);
      sd.anim.lookAt(() => gan.bonePosition('head', V(0, 0, 0)), 0.5);
      this.qwClose(sd, 0.05, -1);
      await this.kpSay(sd, 'saydWk3');
    }
    if (ig) {
      player.lookAt(() => ig.head(), 0.6);
      this.mpOver(player.rig, ig.rig, 1);
      await this.kpSay(ig, 'igWk1');
      await this.ringSay('ringWk4');
    }
    // her flash, all of them in it
    const at = player.position.clone();
    director.cut(at.clone().add(V(5.5, 2.6, 7.5)), at.clone().add(V(0, 1.2, -1.5)), 46);
    await wait(0.5);
    await this.mpBlink(wk, at.clone(), false, [wk.sin, wk.carol, wk.walker, sd, wk.atro, gan.root, player.rig]);
    for (const f of [wk.sin, wk.carol, ig, wk.walker, sd]) if (f) f.holder.visible = false;
    if (wk.atro) wk.atro.holder.visible = false;
    gan.root.visible = false;
    player.object.visible = false;
    await wait(0.8);
    await ui.fade(1, 1.6);
    player.object.visible = true;
    gan.root.visible = true;
    this.wkActive = false;
    this.ambience();
    // (on to Okaara, played on: story/Larfleeze.js, behind its own loading screen)
  },
};
void makePose;
