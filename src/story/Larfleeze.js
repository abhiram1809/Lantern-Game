import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { wait, waitFor, tween, ease, onFrame } from '../engine/Time.js';
import { assetUrl } from '../engine/Assets.js';
import { createRing, createCharacter, createSinestro, yellowLantern, createSapphire, createIndigo, createLightFigure, JAW } from '../characters/Characters.js';
import { createGuardian } from '../characters/Guardian.js';
import { Animator } from '../characters/Rig.js';
import { still, POSES } from '../characters/Poses.js';
import { Particles } from '../fx/Particles.js';
import { glowTexture } from '../fx/Textures.js';
import { loadProps } from '../props/Props.js';
import { Okaara, OKAARA_PROPS, MOUTH } from '../scenes/Okaara.js';
import { blueRing, fearRing, indigoRing } from './Exile.js';
import { ownSkin } from './Gym.js';

// Part Ten's eighth chapter (`larfleeze`, mixed into story/Night.js; methods and state `lz`), a short one, Act Two's last:
// Okaara, out of Indigo-1's flash from Odym with all of them. The comics' (Blackest Night #5-6, Green Lantern vol. 4 #50):
// Larfleeze, the one light missing, joins them for a Guardian of his own: Sayd gives herself to him. Ours: him out of his
// great heap at them, his Orange Lanterns up out of the hoard round them, the black battery coming down on Earth, the words.
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const yawTo = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
// (before the great heap's mouth, south of it, on the plain the hoard's heaps stand round)
const IN = MOUTH.clone().add(V(0, 0, -14)); // inside the tunnel's mouth, where he comes out of
const LARF_AT = MOUTH.clone().add(V(0, 0, 3.5));
const HAL_AT = MOUTH.clone().add(V(0.4, 0, 13));
const SPOTS = {
  walker: V(2.6, 0, 1.6), sayd: V(-2.2, 0, 2.6), gan: V(-3.6, 0, 1.6), sin: V(-4.4, 0, 4.0), carol: V(3.8, 0, 3.8), ig: V(5.6, 0, 5.0), atro: V(-6.6, 0, 5.6),
};
const ORANGES = [V(-12, 7, -2), V(13, 6, -4), V(-18, 10, 6), V(17, 9, 8), V(-8, 12, -10), V(9, 13, -11)];
const _a = V(0, 0, 0), _b = V(0, 0, 0);

export const LarfleezeChapter = {
  async buildLarfleeze(stage) {
    stage('props', 0);
    await loadProps(OKAARA_PROPS(), (k) => stage('props', k * 0.8)).catch(console.warn);
    await this.assets.characters.more(['larfleeze', 'walker', 'sayd', 'atrocitus', 'sapphire', 'indigo1']).catch(console.warn);
    stage('props', 1);
    stage('scene', 0);
    await this.lzFor();
    stage('scene', 1);
    await this.warmUp(this.lz.z.scene, null, [this.lz.z.scene], (k) => stage('shaders', k), { near: HAL_AT, radius: 120 });
  },

  async lzFor() {
    if (this.lz) return this.lz;
    const ch = this.assets.characters, { engine } = this;
    const set = new Okaara({ engine }).build();
    const lz = (this.lz = { z: set, f: set, set, floorY: 0 });
    const at = (o) => { const p = HAL_AT.clone().add(o); p.y = set.topAt(p.x, p.z); return p; };
    lz.at = at;
    const active = () => this.lzActive;
    const shade = (rig) => rig.root.traverse((o) => { if (o.isMesh) { o.castShadow = !o.userData.twin; o.receiveShadow = true; } });
    // ---- Larfleeze and his battery
    if (ch.larfleeze) {
      const lf = (lz.larf = this.companion(set, createCharacter(ch.larfleeze, { glow: 0, roughMin: 0.4, jaw: JAW.larfleeze }), { spread: 0.12, adduct: 0.06, look: 0.8, active }));
      lf.mode = 'script';
      lf.holder.visible = false;
    }
    lz.battery = set.battery;
    // ---- all of them, as Odym left them
    if (ch.walker) {
      const r = createCharacter(ch.walker, { glow: 0, roughMin: 0.4, jaw: JAW.saint_walker });
      this.attachRing(blueRing(createRing()), r);
      const w = (lz.walker = this.companion(set, r, { spread: 0.04, adduct: 0.08, look: 0.8, groundStance: true, active }));
      w.mode = 'stand';
      w.holder.visible = false;
    }
    if (ch.sayd) {
      const sd = (lz.sayd = this.companion(set, createCharacter(ch.sayd, { glow: 0, roughMin: 0.45, jaw: JAW.sayd }), { spread: 0.1, look: 0.75, groundStance: true, active }));
      sd.mode = 'stand';
      sd.holder.visible = false;
    }
    const gan = (lz.gan = createGuardian(ch.abin, this.mocap, { seed: 5, hairCount: 5000, ganthet: true }));
    gan.root.visible = false;
    set.scene.add(gan.root);
    if (ch.abin) {
      const sr = createSinestro(ch.abin);
      yellowLantern(sr, 1);
      sr.su.uEyeGlow.value = 0.8;
      shade(sr);
      const s = (lz.sin = this.companion(set, sr, { spread: 0, look: 0.85, stances: {}, active }));
      s.mode = 'stand';
      s.ring = fearRing(createRing());
      this.attachRing(s.ring, sr, 'middle', 'R');
      s.holder.visible = false;
    }
    if (ch.sapphire) {
      const rig = createSapphire(ch.sapphire);
      shade(rig);
      rig.eyeGlow(0.25);
      const c = (lz.carol = this.companion(set, rig, { spread: 0.05, adduct: 0.04, look: 0.75, stances: {}, groundStance: true, active }));
      c.mode = 'stand';
      c.ring = this.violetRing();
      this.attachRing(c.ring, rig, 'middle', 'R');
      c.holder.visible = false;
    }
    if (ch.indigo1) {
      const rig = createIndigo(ch.indigo1);
      ownSkin(rig);
      const c = (lz.indigo = this.companion(set, rig, { spread: 0.08, adduct: 0.06, look: 0.7, stances: {}, active }));
      c.mode = 'stand';
      c.holder.visible = false;
      c.ring = indigoRing(createRing());
      this.attachRing(c.ring, rig, 'middle', 'L');
      const staff = await new GLTFLoader().loadAsync(assetUrl('models/indigo_staff.glb')).then((g) => g.scene).catch(() => null);
      if (staff) lz.staff = this.mpStaff(c, staff, set.scene);
    }
    if (ch.atrocitus) {
      lz.atro = this.cvMakeAtrocitus(set, ch);
      lz.atro.glow.material.opacity = 0.1;
      lz.atro.glow.scale.setScalar(4);
      lz.atro.light.intensity = 0.4;
    }
    // ---- his Orange Lanterns: figures of his light, up out of the heaps round them, held in the air
    lz.oranges = ORANGES.map((o, i) => {
      const src = i % 3 === 2 && ch.larfleeze ? ch.larfleeze : ch.abin;
      const rig = createLightFigure(src, { light: 'orange' });
      rig.root.visible = false;
      set.scene.add(rig.root);
      const anim = new Animator(rig);
      anim.play(still(POSES.hover, 0.5), 0);
      return { rig, anim, at: o.clone(), t: Math.random() * 6 };
    });
    // (her flash's lamp and sprite, and its motes)
    lz.glow = new THREE.PointLight(0x7a5cff, 0, 9, 2);
    set.scene.add(lz.glow);
    lz.flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,255,255,1)', 'rgba(160,120,255,0.4)'), color: new THREE.Color(0.9, 0.6, 2.2), blending: THREE.AdditiveBlending, transparent: true, opacity: 0, depthWrite: false }));
    lz.flash.visible = false;
    set.scene.add(lz.flash);
    lz.motes = new Particles(600, { additive: true, drag: 0.6, turbulence: 0.6, gravity: -0.3 });
    lz.sparks = new Particles(600, { additive: true, drag: 0.8, turbulence: 0.6 });
    set.scene.add(lz.motes.points, lz.sparks.points);
    set.updaters.push((dt, t) => {
      if (!this.lzActive) return;
      if (gan.root.visible) { gan.bl.update(dt); gan.anim.update(dt); }
      lz.atro?.update(dt, t);
      for (const p of [lz.motes, lz.sparks]) p.update(dt, t, engine.camera, engine.renderer);
      lz.staff?.update();
      // (the battery in his arms, at his belly, as Okaara held it)
      const lf = lz.larf;
      if (lz.held && lf) {
        const c = lf.rig.bonePosition('chest', _a), f = _b.set(Math.sin(lf.yaw), 0, Math.cos(lf.yaw));
        lz.battery.position.copy(c).addScaledVector(f, 0.4).add(V(0, -0.78, 0));
        lz.battery.rotation.set(0, lf.yaw, 0);
      }
      for (const o of lz.oranges) {
        if (!o.rig.root.visible) continue;
        o.t += dt;
        o.rig.root.position.copy(HAL_AT).add(o.at).add(V(Math.sin(o.t * 0.7) * 0.6, Math.sin(o.t * 1.1) * 0.4, Math.cos(o.t * 0.5) * 0.6));
        o.rig.root.rotation.y = yawTo(o.rig.root.position, HAL_AT);
        o.anim.update(dt);
      }
    });
    return lz;
  },

  lzEnter(lz, at, yaw) {
    const { player, powers, audio } = this, v = lz.set;
    this.show(v);
    this.world = 'okaara';
    this.playerActive = true;
    if (player.rig !== this.suit) this.putOnSuit();
    player.spawn(v.physics, v.scene, at, yaw);
    powers.attach({ scene: v.scene, physics: v.physics, ...v.airBounds() });
    player.ground = (x, z) => v.floorAt(x, z);
    player.surface = 'gravel';
    this.ambience(audio.wind(0.05), audio.pad?.([49, 58.3, 73.4], 0.022, { cutoff: 420 }));
  },

  // (his arms round the battery, or not)
  lzHug(on) {
    const lz = this.lz, lf = lz.larf, b = lz.battery;
    lz.held = on;
    if (!lf) return;
    const at = (s) => () => { const p = b.position.clone().add(V(0, 0.45, 0)), f = V(Math.sin(lf.yaw), 0, Math.cos(lf.yaw)), r = V(-f.z, 0, f.x); return p.addScaledVector(r, s === 'L' ? 0.21 : -0.21); };
    for (const s of ['L', 'R']) { lf.anim.reach(s, on ? at(s) : null, { rate: 6 }); lf.body.hold?.(s, on); }
  },

  // ---- the chapter
  async larfleezeOnOkaara() {
    const { ui } = this;
    this.takeControl();
    ui.objective(null);
    ui.clock(this.save.info('larfleeze').clock);
    if (!this.lz) {
      ui.loadStart('Part Ten · Okaara', [['props', 'Loading Okaara and its hoard', 3], ['scene', 'Larfleeze’s heaps', 2], ['shaders', 'Getting the light right', 3]]);
      await this.buildLarfleeze((k, x) => ui.loadStage(k, x));
    }
    const lz = this.lz;
    this.arActive = this.kpActive = this.lyActive = this.wkActive = false;
    this.lzActive = true;
    await this.lzArrive(lz);
    await this.lzHim(lz);
    await this.lzBargain(lz);
    await this.lzEnd(lz);
  },

  // ---- 1. Out of her flash on the plain before the great heap's mouth, all of them; his: up to the mouth
  async lzArrive(lz) {
    const { ui, director, audio, player, powers, engine } = this, g = engine.gradeUniforms, at = lz.at;
    this.lzEnter(lz, at(V(0, 0, 0)), yawTo(HAL_AT, MOUTH));
    powers.setCharge(100);
    powers.health = powers.maxHealth ?? 100;
    Object.assign(powers.enabled, { hud: false, constructs: false, flight: false });
    this.hud.show(false);
    g.uFlash.value = 0;
    const hal = player.rig;
    hal.u.uDissolveOn.value = 1; hal.u.uDissolveSign.value = -1; hal.u.uEdgeColor.value.setRGB(0.9, 0.55, 3.0); hal.u.uDissolve.value = -0.1;
    const look = (c, p) => yawTo(p, MOUTH);
    for (const [c, o] of [[lz.walker, SPOTS.walker], [lz.sayd, SPOTS.sayd], [lz.sin, SPOTS.sin], [lz.carol, SPOTS.carol], [lz.indigo, SPOTS.ig]]) if (c) { const p = at(o); c.holder.visible = true; c.place(p, look(c, p)); c.anim.play(c.loco, 0); }
    const gp = at(SPOTS.gan);
    lz.gan.root.visible = true;
    lz.gan.root.position.copy(gp);
    lz.gan.root.rotation.y = yawTo(gp, MOUTH);
    if (lz.atro) { const p = at(SPOTS.atro); lz.atro.holder.visible = true; lz.atro.place(p, yawTo(p, MOUTH)); lz.atro.anim.play(still(POSES.stand, 0.3), 0); }
    const company = [lz.walker, lz.sayd, lz.sin, lz.carol, lz.atro, lz.gan.root];
    this.mpReady(...company); // (in out of her flash with him)
    // (low behind them, up past them at the heap's mouth)
    director.cut(at(V(-2.2, 0, 9)).add(V(0, 1.5, 0)), MOUTH.clone().add(V(0, 8, 0)), 48);
    director.move(at(V(-1.6, 0, 7.5)).add(V(0, 1.6, 0)), MOUTH.clone().add(V(0, 7, 0)), 6, ease.inOut, 46);
    ui.loadEnd?.();
    await ui.fade(0, 0.6);
    this.mpBlink(lz, at(SPOTS.ig), true, company).catch(console.warn);
    audio.whoosh?.(0.6, 0.3);
    await tween(0.6, (k) => (hal.u.uDissolve.value = -0.1 + 1.25 * k), ease.linear);
    hal.u.uDissolveOn.value = 0; hal.u.uDissolve.value = 0; hal.u.uEdgeColor.value.setRGB(0.5, 4, 1.4);
    await wait(0.5);
    await this.ringSay('ringLz1');
    this.halClose(0.05);
    await this.say('halLz1');
  },

  // ---- 2. Him: out of the mouth with his battery, his Orange Lanterns up out of the heaps round them
  async lzHim(lz) {
    const { director, audio, player, engine } = this, lf = lz.larf;
    if (!lf) return;
    const p0 = IN.clone(), p1 = LARF_AT.clone();
    p0.y = lz.set.floorAt(p0.x, p0.z); p1.y = lz.set.topAt(p1.x, p1.z);
    lf.holder.visible = true;
    lf.place(p0, yawTo(p0, HAL_AT));
    lf.anim.play(lf.loco, 0);
    this.lzHug(true);
    for (const c of [lz.walker, lz.sayd, lz.sin, lz.carol, lz.indigo]) c?.anim.lookAt(() => lf.head(), 0.5);
    player.lookAt(() => lf.head(), 0.6);
    // (out of the dark of the tunnel, the orange of his battery first)
    director.cut(MOUTH.clone().add(V(5.5, 1.8, 7)), MOUTH.clone().add(V(0, 2, -6)), 42);
    lf.loco.speed = 2.2;
    await tween(p0.distanceTo(p1) / 2.2, (k) => lf.place(p0.clone().lerp(p1, k), yawTo(p0, HAL_AT)), ease.linear);
    lf.loco.speed = 0;
    lf.anim.lookAt(this.headOf(player.rig), 0.5);
    // the hoard's light up round them: his Orange Lanterns
    audio.constructForm?.(0.9);
    lz.oranges.forEach((o, i) => wait(i * 0.15).then(() => {
      const u = o.rig.u;
      o.rig.root.visible = true;
      if (u?.uDissolveOn) { u.uDissolveOn.value = 1; u.uDissolveSign.value = -1; u.uEdgeColor.value.setRGB(4.5, 2.0, 0.3); tween(1.1, (k) => (u.uDissolve.value = -0.1 + 1.25 * k), ease.out).then(() => (u.uDissolveOn.value = 0)); }
    }).catch(console.warn));
    // (from behind all of them, low, up at the light over the heaps: Carol's back filled the last place this was)
    director.cut(lz.at(V(-0.6, 0, 10.5)).add(V(0, 1.3, 0)), HAL_AT.clone().add(V(0, 8.5, -3)), 60);
    director.move(lz.at(V(-0.3, 0, 9.6)).add(V(0, 1.2, 0)), HAL_AT.clone().add(V(0, 8, -3)), 3, ease.inOut, 58);
    await wait(2.4);
    this.qwClose(lf, 0.05, 1);
    await this.kpSay(lf, 'larLz1');
    this.halClose(0.05);
    await this.say('halLz2');
    this.qwClose(lf, 0.05, -1);
    await this.kpSay(lf, 'larLz2');
    if (lz.atro) {
      this.arkClose?.({ rig: lz.atro.rig, yaw: lz.atro.yaw }, 0.05, 1, 3.2);
      await this.say('atroLz1');
      lf.anim.lookAt(() => lz.atro.rig.bonePosition('head', V(0, 0, 0)), 0.5);
      this.qwClose(lf, 0.05, 1);
      await this.kpSay(lf, 'larLz3');
    }
    void engine;
  },

  // ---- 3. Sayd's bargain
  async lzBargain(lz) {
    const { player } = this, lf = lz.larf, sd = lz.sayd, gan = lz.gan;
    if (!sd || !lf) return;
    // (her out in front of them, to him)
    const p0 = sd.holder.position.clone().setY(lz.set.topAt(sd.holder.position.x, sd.holder.position.z)), p1 = LARF_AT.clone().lerp(HAL_AT, 0.42);
    p1.y = lz.set.topAt(p1.x, p1.z);
    sd.anim.lookAt(() => lf.head(), 0.5);
    sd.loco.speed = 1.0;
    this.mpOver(player.rig, sd.rig, -1);
    await tween(p0.distanceTo(p1) / 1.0, (k) => sd.place(p0.clone().lerp(p1, k), yawTo(p0, p1)), ease.linear);
    sd.loco.speed = 0;
    sd.yaw = yawTo(p1, LARF_AT);
    lf.anim.lookAt(() => sd.head(), 0.5);
    this.qwClose(sd, 0.05, 1);
    await this.kpSay(sd, 'saydLz1');
    this.qwClose(lf, 0.05, -1);
    await this.kpSay(lf, 'larLz4');
    this.qwClose(sd, 0.05, -1);
    await this.kpSay(sd, 'saydLz2');
    gan.anim.lookAt?.(() => sd.head(), 0.5);
    await this.gClose(gan, 0.05, 0.3, 30);
    await this.gSay('ganLz1', gan);
    sd.anim.lookAt(() => gan.bonePosition('head', V(0, 0, 0)), 0.5);
    this.qwClose(sd, 0.05, 1);
    await this.kpSay(sd, 'saydLz3');
    // (him: the hoard's light goes back down into it)
    lz.oranges.forEach((o, i) => wait(i * 0.1).then(() => { const u = o.rig.u; if (!u?.uDissolveOn) { o.rig.root.visible = false; return; } u.uDissolveOn.value = 1; u.uDissolveSign.value = 1; tween(0.9, (k) => (u.uDissolve.value = -0.1 + 1.25 * k), ease.in).then(() => { o.rig.root.visible = false; u.uDissolveOn.value = 0; }); }).catch(console.warn));
    lf.anim.lookAt(() => sd.head(), 0.5);
    this.qwClose(lf, 0.05, 1);
    await this.kpSay(lf, 'larLz5');
  },

  // ---- 4. The black battery down on Earth: Coast City. Her flash, all of them
  async lzEnd(lz) {
    const { ui, director, player } = this, lf = lz.larf;
    for (const c of [lz.walker, lz.sayd, lz.sin, lz.carol, lz.indigo, lf]) c?.anim.lookAt(() => V(0, 200, 400), 0.5);
    player.lookAt(() => V(0, 200, 400), 0.6);
    director.cut(HAL_AT.clone().add(V(1.4, 1.1, -2.6)), V(0, 120, 400), 52);
    await this.ringSay('ringLz2');
    player.lookAt(null);
    this.halClose(0.05);
    await this.say('halLz3');
    await this.ringSay('ringLz3');
    this.halClose(0.05, -1);
    await this.say('halLz4');
    if (lz.walker) { this.qwClose(lz.walker, 0.05, 1); await this.kpSay(lz.walker, 'walkerLz1'); }
    if (lf) { this.qwClose(lf, 0.05, -1); await this.kpSay(lf, 'larLz6'); }
    // (all of them, from up over the plain, the great heap's mouth behind them)
    const at = player.position.clone();
    director.cut(at.clone().add(V(6.5, 4.2, 9)), at.clone().add(V(0, 1.2, -4)), 48);
    await wait(0.6);
    await this.mpBlink(lz, at.clone(), false, [lz.walker, lz.sayd, lz.sin, lz.carol, lf, lz.atro, lz.gan.root, lz.battery, player.rig]);
    for (const f of [lz.walker, lz.sayd, lz.sin, lz.carol, lz.indigo, lf]) if (f) f.holder.visible = false;
    if (lz.atro) lz.atro.holder.visible = false;
    lz.gan.root.visible = false;
    lz.held = false;
    lz.battery.visible = false;
    player.object.visible = false;
    await wait(0.8);
    await ui.fade(1, 1.6);
    player.object.visible = true;
    this.lzActive = false;
    this.ambience();
    const { RoamSave } = await import('../engine/Save.js');
    const pick = await ui.screen({ kicker: 'Part Ten · Blackest Night', title: 'ACT THREE', subtitle: 'The end of Act Two', body: 'Every light is with you now: green, yellow, red, orange, blue, indigo, violet. The black battery is coming down on Coast City.', buttons: ['Go on', 'Free roam', 'Quit to title'] });
    if (pick === 0) return; // (on to Coast City: story/Nekron.js, behind its own loading screen)
    if (pick === 1) { RoamSave.resumeAfterReload('world'); await new Promise(() => {}); return; }
    location.hash = '';
    location.reload();
    await new Promise(() => {});
  },
};
