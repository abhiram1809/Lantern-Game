import * as THREE from 'three';
import { wait, waitFor, tween, ease, onFrame } from '../engine/Time.js';
import { createRing, createCharacter, createKatma, JAW } from '../characters/Characters.js';
import { createGuardian } from '../characters/Guardian.js';
import { still, POSES } from '../characters/Poses.js';
import { constructMesh } from '../powers/Constructs.js';
import { Particles } from '../fx/Particles.js';
import { glowTexture } from '../fx/Textures.js';
import { loadProps } from '../props/Props.js';
import { blueRing } from './Exile.js';
import { Odym, ODYM_PROPS, BATTERY, TERRACE, LANDING, odymGround } from '../scenes/Odym.js';
import { Lane, LANE_PROPS } from '../scenes/Lane.js';
import { Hyperspace } from '../scenes/Hyperspace.js';

// Part Nine's Odym (`odym`), mixed into the part's story (story/Rage.js). The comics' (Green Lantern vol. 4 #36-37, "Rage of
// the Red Lanterns"): after the Reds' attack Saint Walker, the Blue Lantern of Sector 1, heals Hal; his ring calms the
// Lantern who doesn't trust him; he takes Hal to Odym, where Ganthet and Sayd ask him to help take Sinestro back from
// Atrocitus alive, for the war of light that's coming; Hal goes, reluctantly; Walker says the Green Lanterns are a police
// force and that Hal would lead the Blue as no one else could, and, out of his hearing, that he must become one of them.
// Ours: Hal adrift where the convoy left him, Katma the one who doesn't trust Walker (Korugar free is what his light shows
// her), the flight after him through the rubble, the plateau over the clouds, the battery, what Hal asks, the words.
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const yawTo = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
const _a = V(0, 0, 0), _b = V(0, 0, 0), _h = V(0, 0, 0);
const BLUE = new THREE.Color(0.45, 0.8, 1.6);
// on the plateau: Ganthet and Sayd at the terrace's back, before the battery; where Hal and Walker stand to them; the way in
export const GAN_AT = TERRACE.clone().add(V(-1.7, 0, -6.4)), SAYD_AT = TERRACE.clone().add(V(1.8, 0, -6.1));
const HAL_AT = TERRACE.clone().add(V(0.1, 0, -1.2)), WALKER_AT = TERRACE.clone().add(V(2.6, 0, 0.2));
const SKY_IN = V(-150, 95, 230), WALKER_LAND = LANDING.clone().add(V(2.4, 0, 0.8));
// in the lane: where he's left adrift when the chapter starts here (the convoy's is wherever it left him); Walker's way
// out, weaving through the broken moon's rubble (scenes/Lane.js: its band runs z -30 to -250, out from the lane's middle)
const ADRIFT = V(0, 0, -20);
const ROUTE = [V(-34, -12, -92), V(26, -20, -148), V(-22, -4, -204), V(4, -10, -278)];

export const OdymChapter = {
  // ---- the set: Odym, the lane (the convoy's, or its own), Saint Walker in each (a companion, story/Fear.js), Katma, Sayd,
  // Ganthet; Walker's light
  async buildOdym(stage) {
    stage('props', 0);
    await loadProps([...ODYM_PROPS, ...LANE_PROPS], (k) => stage('props', k));
    stage('scene', 0);
    const od = this.odFor();
    stage('scene', 1);
    await this.warmUp(od.odym.scene, null, [od.odym.scene], (k) => stage('shaders', k * 0.7));
    await this.warmUp(od.lane.scene, null, [od.lane.scene], (k) => stage('shaders', 0.7 + k * 0.3));
  },

  odFor() {
    if (this.od) return this.od;
    const ch = this.assets.characters, { engine } = this;
    const odym = new Odym({ engine }).build();
    const lane = this.cv?.lane ?? new Lane({ engine }).build();
    const od = (this.od = { odym, lane });
    const walkerRig = () => {
      const r = createCharacter(ch.walker, { glow: 0, roughMin: 0.4, jaw: JAW.saint_walker });
      this.attachRing(blueRing(createRing()), r);
      return r;
    };
    // Saint Walker on Odym, on his feet and in the air beside him; and in the lane, with Katma
    const walker = this.companion(odym, walkerRig(), { spread: 0.04, adduct: 0.08, look: 0.8, groundStance: true, active: () => this.odActive });
    walker.mode = 'script';
    walker.holder.visible = false;
    od.walker = walker;
    const wl = this.companion(lane, walkerRig(), { spread: 0.04, adduct: 0.08, look: 0.8, groundStance: true, active: () => this.odLane });
    wl.mode = 'script';
    wl.holder.visible = false;
    od.wl = wl;
    const krig = createKatma(ch.katma, { uniform: true });
    this.attachRing(createRing(), krig);
    const kt = this.companion(lane, krig, { adduct: 0.1, look: 0.8, groundStance: true, active: () => this.odLane });
    kt.mode = 'script';
    kt.holder.visible = false;
    od.kt = kt;
    // Sayd, the Guardian who went with Ganthet (the user's model), and Ganthet (Part Eight's fifth Guardian, the same figure)
    const sayd = this.companion(odym, createCharacter(ch.sayd, { glow: 0, roughMin: 0.45, jaw: JAW.sayd }), { spread: 0.1, look: 0.75, groundStance: true, active: () => this.odActive });
    sayd.mode = 'stand';
    sayd.place(SAYD_AT, yawTo(SAYD_AT, LANDING));
    od.sayd = sayd;
    const gan = createGuardian(ch.abin, this.mocap, { seed: 5, hairCount: 5000, ganthet: true });
    gan.root.position.copy(GAN_AT);
    gan.root.rotation.y = yawTo(GAN_AT, LANDING);
    odym.scene.add(gan.root);
    od.gan = gan;
    // Walker's light: a glow round him and its light, in whichever scene he's in; its sparks
    const glowTex = glowTexture('rgba(255,255,255,1)', 'rgba(90,150,255,0.35)');
    const light = (scene) => {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: BLUE, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
      sprite.scale.setScalar(4);
      const lamp = new THREE.PointLight(0x6aa8ff, 0, 18, 1.6);
      scene.add(sprite, lamp);
      return { sprite, lamp };
    };
    od.laneLight = light(lane.scene);
    od.odymLight = light(odym.scene);
    od.sparks = new Particles(900, { additive: true, drag: 0.9, turbulence: 0.8 });
    lane.scene.add(od.sparks.points);
    // the battery's light down onto his ring
    od.beam = constructMesh(new THREE.CylinderGeometry(0.05, 0.05, 1, 8, 1, true).translate(0, 0.5, 0).rotateX(Math.PI / 2), { uPattern: 0, outline: 0.012 });
    od.beam.visible = false;
    for (const u of [od.beam.userData.u, od.beam.userData.ou].filter(Boolean)) { u.uColor.value.setRGB(0.35, 0.7, 1.5); u.uRim.value.setRGB(0.6, 0.9, 1.6); }
    odym.scene.add(od.beam);
    odym.updaters.push((dt) => {
      if (!this.odActive) return;
      gan.bl.update(dt);
      gan.anim.update(dt);
      this.odShadow(od);
      this.odGlow(od.odymLight, od.walker);
      od.beam.userData.set?.('uTime', engine.time);
    });
    lane.updaters.push((dt, t) => {
      if (!this.odLane) return;
      this.odGlow(od.laneLight, wl);
      od.sparks.update(dt, t, engine.camera, engine.renderer);
    });
    return od;
  },

  // (Walker's light kept on him: at his chest, its brightness his `glow`)
  odGlow(l, c) {
    const k = c.glow ?? 0;
    l.sprite.visible = l.lamp.visible = k > 0.01 && c.holder.visible;
    if (!l.sprite.visible) return;
    c.rig.bonePosition('chest', l.sprite.position);
    l.lamp.position.copy(l.sprite.position);
    // (seen from across the dark it's a blue star; from close by, a halo round him, not a disc behind him filling the frame)
    const d = l.sprite.position.distanceTo(this.engine.camera.position), near = THREE.MathUtils.smoothstep(d, 2.5, 14);
    l.sprite.material.opacity = 0.5 * Math.min(k, 2) * (0.25 + 0.75 * near);
    l.sprite.scale.setScalar((2.2 + 3.5 * k) * (0.6 + 0.4 * near));
    l.lamp.intensity = 6 * k;
  },

  // (the sun's shadow box where the camera's looking)
  odShadow(od) {
    const v = od.odym, s = v.sun, c = this.engine.camera.position, at = _a.copy(this.player.position);
    if (at.distanceTo(c) > 70) at.copy(c);
    s.target.position.set(Math.round(at.x), 0, Math.round(at.z));
    s.position.copy(s.target.position).addScaledVector(v.sky.userData.uniforms.uSunDir.value, 160);
    s.target.updateMatrixWorld();
  },

  odLaneEnter(od) {
    const { player, powers, audio } = this, lane = od.lane;
    this.show(lane);
    this.world = 'space';
    this.cvActive = false;
    this.odLane = true;
    if (player.rig !== this.suit) this.putOnSuit();
    this.halTaken?.(0);
    powers.attach({ scene: lane.scene, physics: lane.physics, ...lane.airBounds() });
    Object.assign(powers.enabled, { hud: true, constructs: false, flight: true });
    this.hud.show(true);
    this.ambience(audio.wind(0.012), audio.pad([41.2, 49, 61.7], 0.022, { cutoff: 300 }));
  },

  odEnter(od) {
    const { player, powers, audio } = this, v = od.odym;
    this.show(v);
    this.world = 'odym';
    this.odLane = false;
    this.odActive = true;
    this.playerActive = true;
    if (player.rig !== this.suit) this.putOnSuit();
    this.halTaken?.(0);
    powers.attach({ scene: v.scene, physics: v.physics, ground: odymGround, floor: odymGround, canLand: () => true, center: V(0, 0, 0), radius: 900, ceiling: 300, water: -200 });
    Object.assign(powers.enabled, { hud: true, constructs: true, flight: true });
    this.hud.show(true);
    player.ground = (x, z) => odymGround(x, z);
    player.surface = 'grass';
    this.ambience(audio.wind(0.04), audio.pad([61.7, 82.4, 92.5], 0.02, { cutoff: 520 }));
  },

  // ---- the chapter
  async odym() {
    const { ui } = this;
    this.takeControl();
    ui.objective(null);
    ui.clock(this.save.info('odym').clock);
    if (!this.od) {
      ui.loadStart('Part Nine · Odym', [['props', 'Loading Odym', 1], ['scene', 'Building the plateau', 2], ['shaders', 'Getting the light right', 2]]);
      await this.buildOdym((k, x) => ui.loadStage(k, x));
    }
    const od = this.od;
    for (const side of ['L', 'R']) this.player.animator.reach(side, null);
    await this.odAdrift(od);
    await this.odFollow(od);
    await this.odArrive(od);
    await this.odPath(od);
    await this.odGuardians(od);
    await this.odLeave(od);
  },

  // a companion's line (its body language, its mouth)
  odSay(c, key, extra) { return this.perform(c.body, key, [], extra); },

  // ---- 1. Adrift: a blue light out of the dark; Saint Walker; his light in the ring; Katma, and what his light shows her
  async odAdrift(od) {
    const { ui, director, player, powers, audio, engine } = this, g = engine.gradeUniforms, wl = od.wl, kt = od.kt, lane = od.lane;
    const played = player.object.parent === lane.scene;
    this.odLaneEnter(od);
    const at = played ? player.object.position.clone() : ADRIFT.clone();
    // (facing the rubble, where the light comes out of)
    const fwd = ROUTE[0].clone().sub(at).setY(0).normalize(), side = V(fwd.z, 0, -fwd.x), yaw0 = Math.atan2(fwd.x, fwd.z);
    if (!played) player.spawn(lane.physics, lane.scene, at, yaw0);
    const hold = (od.hold = this.sgHold(POSES.float, 0.3));
    player.object.position.copy(at);
    player.object.rotation.set(0.6, yaw0, 0.3, 'YXZ');
    this.rmDim?.(this.suit, 0.15);
    powers.setCharge(2);
    powers.health = Math.max(12, Math.min(powers.health ?? 30, 30));
    // turning slowly, nothing to stop him
    let drifting = true;
    const drift = onFrame((dt) => { if (!drifting) return; player.object.rotation.x += dt * 0.08; player.object.rotation.z += dt * 0.04; });
    ui.loadEnd?.();
    director.cut(at.clone().add(V(1.6, 0.9, 2.4)), at.clone().add(V(0, 0.9, 0)), 40);
    director.move(at.clone().add(V(1.1, 1.4, 1.9)), at.clone().add(V(0, 0.9, 0)), 8, ease.inOut, 38);
    await ui.fade(0, 2.2);
    await this.say('ringOd1');
    await this.say('halOd1');
    // a blue light out of the rubble ahead of him, coming
    const from = at.clone().addScaledVector(fwd, 160).add(V(30, 22, 0)), stop = at.clone().addScaledVector(fwd, 2.3).add(V(0, 0.15, 0));
    wl.holder.visible = true;
    wl.fly(true);
    wl.glow = 1;
    wl.place(from, yawTo(from, at));
    wl.anim.lookAt(() => player.rig.bonePosition('head', _a), 0.6);
    director.cut(at.clone().addScaledVector(fwd, -3).addScaledVector(side, 1.6).add(V(0, 1.3, 0)), from.clone(), 46);
    audio.ringChime?.();
    await tween(3.2, (k) => {
      const e = ease.out(k);
      wl.holder.position.lerpVectors(from, stop, e).y += wl.hips;
      wl.holder.rotation.set(1.1 * (1 - e), yawTo(from, at), 0, 'YXZ');
      director.look.lerp(_b.copy(wl.holder.position), 0.15);
    }, ease.linear);
    wl.fly(false);
    wl.anim.play(still(POSES.hover, 0.5), 0.5);
    wl.yaw = yawTo(stop, at);
    wl.holder.rotation.set(0, wl.yaw, 0, 'YXZ');
    // Hal brought round to face him, the drift taken out of him
    drifting = false;
    drift();
    const r0 = player.object.rotation.clone(), turn = Math.atan2(Math.sin(yawTo(at, stop) - yaw0), Math.cos(yawTo(at, stop) - yaw0));
    tween(1.6, (k) => player.object.rotation.set(r0.x * (1 - k), yaw0 + turn * k, r0.z * (1 - k), 'YXZ'));
    player.lookAt(() => wl.head(), 0.6);
    await this.qwClose(wl, 1.2, 1);
    await this.odSay(wl, 'walkerOd1');
    // his ring to Hal's: the blue light into the green, the suit lit again from it
    const halHand = () => player.rig.bonePosition('hand_R', V(0, 0, 0)), wHand = () => wl.rig.bonePosition('hand_R', V(0, 0, 0));
    const meet = () => halHand().lerp(wHand(), 0.5);
    wl.anim.reach('R', () => meet().add(V(0, 0.02, 0)), { rate: 4 });
    player.animator.reach('R', () => meet().add(V(0, -0.02, 0)), { rate: 4 });
    await wait(0.8);
    const mid = at.clone().lerp(stop, 0.5).add(V(0, 1.2, 0));
    director.cut(mid.clone().addScaledVector(side, 2.2).add(V(0, 0.3, 0)), mid, 36);
    audio.constructForm?.(0.8);
    const flow = onFrame((dt) => {
      const a = wHand(), b = halHand();
      od.sparks.emit(Math.ceil(dt * 120), (q, v) => { const s = Math.random(); q[0] = a.x + (b.x - a.x) * s; q[1] = a.y + (b.y - a.y) * s; q[2] = a.z + (b.z - a.z) * s; v[0] = (b.x - a.x) * 1.5 + (Math.random() - 0.5) * 0.3; v[1] = (b.y - a.y) * 1.5 + (Math.random() - 0.5) * 0.3; v[2] = (b.z - a.z) * 1.5 + (Math.random() - 0.5) * 0.3; }, { life: 0.6, size: [0.05, 0.01], color: [[0.5, 0.9, 1.8, 1], [0.2, 0.4, 1.2, 0]] });
    });
    g.uFlashColor?.value.setRGB(0.4, 0.75, 1.6);
    await tween(2.4, (k) => {
      this.rmDim?.(this.suit, 0.15 + 0.95 * k);
      powers.setCharge(2 + 98 * k);
      wl.glow = 1 + 0.6 * Math.sin(k * Math.PI);
      g.uFlash.value = 0.22 * Math.sin(k * Math.PI);
    }, ease.inOut);
    g.uFlash.value = 0;
    flow();
    powers.health = powers.maxHealth ?? 100;
    this.ringGlow = 1;
    await this.halClose(1.2, 1);
    await this.say('ringOd2');
    await this.say('halOd2');
    wl.anim.reach('R', null);
    player.animator.reach('R', null);
    await this.qwClose(wl, 1.0, -1);
    await this.odSay(wl, 'walkerOd2');
    await this.halClose(1.0, -1);
    await this.say('halOd3');
    await this.qwClose(wl, 1.1, 1);
    await this.odSay(wl, 'walkerOd3');
    // Katma, out of the dark behind him, her ring up at the blue light
    const kFrom = at.clone().addScaledVector(fwd, -90).add(V(-20, 10, 0)), kStop = at.clone().addScaledVector(fwd, -1.2).addScaledVector(side, -4.2).add(V(0, 0.4, 0));
    kt.holder.visible = true;
    kt.fly(true);
    kt.place(kFrom, yawTo(kFrom, stop));
    audio.whoosh?.(1.0, 0.6);
    director.cut(stop.clone().addScaledVector(side, 3).add(V(0, 1.6, 0)), kStop.clone().add(V(0, 1.2, 0)), 44);
    await tween(1.6, (k) => {
      const e = ease.out(k);
      kt.holder.position.lerpVectors(kFrom, kStop, e).y += kt.hips;
      kt.holder.rotation.set(1.1 * (1 - e), yawTo(kFrom, stop), 0, 'YXZ');
    }, ease.linear);
    kt.fly(false);
    kt.anim.play(still(POSES.hover, 0.5), 0.4);
    kt.yaw = yawTo(kStop, stop);
    kt.holder.rotation.set(0, kt.yaw, 0, 'YXZ');
    // (her ring arm out at him, straight from the shoulder)
    const aim = () => { const sh = kt.rig.bonePosition('upperArm_R', V(0, 0, 0)); return sh.addScaledVector(_b.subVectors(wl.head(), sh).normalize(), 0.5); };
    kt.anim.reach('R', aim, { rate: 6 });
    kt.body.hold?.('R', true);
    kt.anim.lookAt(() => wl.head(), 0.7);
    wl.anim.lookAt(() => kt.head(), 0.6);
    player.lookAt(() => kt.head(), 0.6);
    await this.qwClose(kt, 1.2, 1);
    await this.odSay(kt, 'katmaOd1');
    await this.halClose(1.0, 1);
    await this.say('halOd4');
    await this.qwClose(kt, 1.1, -1);
    await this.odSay(kt, 'katmaOd2');
    // his light on her: what she hopes for
    await this.qwClose(wl, 0.9, -1);
    await this.odSay(wl, 'walkerOd4');
    wl.anim.reach('R', () => { const sh = wl.rig.bonePosition('upperArm_R', V(0, 0, 0)); return sh.addScaledVector(_b.subVectors(kt.head(), sh).normalize(), 0.5); }, { rate: 5 });
    wl.body.hold?.('R', true);
    audio.ringChime?.();
    const kGlow = light2(lane.scene, kt);
    director.cut(kt.head().clone().addScaledVector(_b.subVectors(stop, kStop).setY(0).normalize(), 1.4).add(V(0, -0.05, 0)), kt.head().clone(), 32);
    await tween(1.4, (k) => { kGlow.set(k); g.uFlash.value = 0.18 * k; }, ease.inOut);
    kt.body.hold?.('R', false);
    kt.anim.reach('R', null);
    kt.anim.lookAt(null);
    await this.odSay(kt, 'katmaOd3', { hold: 0.4 });
    await tween(1.0, (k) => { kGlow.set(1 - k); g.uFlash.value = 0.18 * (1 - k); }, ease.inOut);
    kGlow.remove();
    wl.body.hold?.('R', false);
    wl.anim.reach('R', null);
    kt.anim.lookAt(() => wl.head(), 0.7);
    await this.qwClose(kt, 1.0, 1);
    await this.odSay(kt, 'katmaOd4');
    await this.qwClose(wl, 1.0, 1);
    await this.odSay(wl, 'walkerOd5');
    wl.anim.lookAt(() => player.rig.bonePosition('head', _a), 0.6);
    player.lookAt(() => wl.head(), 0.6);
    await this.odSay(wl, 'walkerOd6');
    await this.halClose(1.0, -1);
    await this.say('halOd5');
    await this.qwClose(wl, 1.0, -1);
    await this.odSay(wl, 'walkerOd7');
    kt.anim.lookAt(() => player.rig.bonePosition('head', _a), 0.7);
    player.lookAt(() => kt.head(), 0.6);
    await this.qwClose(kt, 1.2, 1);
    await this.odSay(kt, 'katmaOd5');
    await this.halClose(1.0, 1);
    await this.say('halOd6');
    // she goes back the way she came, to what's left of the escort
    const k0 = kt.holder.position.clone(), k1 = k0.clone().addScaledVector(fwd, -200).add(V(-40, 30, 0));
    kt.fly(true);
    kt.anim.lookAt(null);
    audio.whoosh?.(1.2, 0.5);
    tween(2.6, (k) => { kt.holder.position.lerpVectors(k0, k1, k * k); kt.holder.rotation.set(1.1, yawTo(k0, k1), 0, 'YXZ'); }, ease.linear).then(() => (kt.holder.visible = false));
    await wait(0.6);
    od.at = at;
    od.fwd = fwd;
    void hold;
  },

  // ---- 2. After him: Walker away through the rubble, Hal in his light; where it opens; the transit
  async odFollow(od) {
    const { director, player, powers, audio, engine } = this, g = engine.gradeUniforms, wl = od.wl;
    const at = od.at;
    // the route: a little ahead of where they are, then through the rubble
    const route = [at.clone().addScaledVector(od.fwd, 14), ...ROUTE.map((p) => p.clone())];
    od.hold.release(V(0, 0, 0));
    player.lookAt(null);
    wl.anim.lookAt(null);
    wl.fly(true);
    wl.glow = 1.2;
    powers.markerTarget = { pos: wl.holder.position, label: 'Saint Walker' };
    this.giveControl('Follow Saint Walker');
    // he flies the route at Hal's pace: ahead of him by some way, slowing for him and waiting if he falls far behind
    let leg = 0, told = false, trail = 0;
    const p = wl.holder.position;
    p.copy(route[0]).y += wl.hips;
    await new Promise((resolve) => {
      const stop = onFrame((dt) => {
        const to = route[Math.min(leg + 1, route.length - 1)], d = player.position.distanceTo(p);
        const speed = d > 70 ? 0 : d > 40 ? 9 : 18;
        const step = _a.subVectors(to, p), len = step.length();
        if (len < 3) {
          if (leg >= route.length - 2) { if (d < 45) { stop(); resolve(); return; } }
          else leg++;
        } else p.addScaledVector(step.normalize(), Math.min(len, speed * dt));
        wl.holder.rotation.set(speed > 1 ? 1.15 : 0.2, Math.atan2(step.x, step.z), 0, 'YXZ');
        if (speed < 1) { if (wl.flying) { wl.flying = false; wl.anim.play(still(POSES.hover, 0.4), 0.6); } } else wl.fly(true);
        trail += dt;
        if (trail > 0.03) { trail = 0; od.sparks.emit(2, (q, v) => { q[0] = p.x; q[1] = p.y; q[2] = p.z; v[0] = v[1] = v[2] = 0; }, { life: 1.4, size: [0.35, 0.04], color: [[0.4, 0.75, 1.6, 1], [0.1, 0.25, 0.8, 0]] }); }
        if (!told && leg >= 1) { told = true; this.perform(wl.body, 'walkerOd8', [], { skip: false }).catch(console.warn); }
      });
    });
    powers.markerTarget = null;
    this.takeControl();
    // where the light opens: Walker turned to him, his ring up; the way through, white-blue
    const hold = this.sgHold(POSES.hover, 0.4);
    const end = route[route.length - 1], back = _b.subVectors(route[route.length - 2], end).setY(0).normalize().clone();
    const hp = end.clone().addScaledVector(back, 4.8).add(V(back.z * 2.2, 0.2, -back.x * 2.2));
    player.object.position.copy(hp);
    player.object.rotation.set(0, yawTo(hp, end), 0, 'YXZ');
    player.pivot?.quaternion.identity();
    wl.fly(false);
    wl.anim.play(still(POSES.hover, 0.4), 0.4);
    wl.place(end, yawTo(end, hp));
    director.cut(hp.clone().add(V(0, 1.8, 0)).addScaledVector(_a.subVectors(hp, end).normalize(), 3.2), end.clone().add(V(0, 1.4, 0)), 44);
    await this.say('ringOd3');
    audio.riser?.(1.6, 0.3);
    g.uFlashColor?.value.setRGB(0.6, 0.85, 1.6);
    await tween(1.2, (k) => { wl.glow = 1.2 + 3 * k; g.uFlash.value = k * k; }, ease.linear);
    hold.stop();
    // the transit: the green and the blue round him
    const o = player.object;
    this.odLane = false;
    wl.holder.visible = false;
    wl.glow = 0;
    powers.detach?.();
    player.removeFromPhysics?.();
    const hs = new Hyperspace();
    hs.blue = 1;
    hs.streakU.uIntensity.value = 1.5; // (his own green fewer than Walker's blue: it's Walker's light they're in)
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
    audio.burst?.({ buffer: audio.brownBuf, from: 220, to: 70, attack: 0.3, peak: 0.4, dur: 4.5, wet: 0.4, rate: 0.6 });
    director.cut(V(0.2, 0.62, 2.0), V(0, 0.2, -30), 60);
    director.shake?.(0.08, 4);
    await tween(0.5, (k) => (g.uFlash.value = 1 - k), ease.out);
    await tween(3.2, (k) => { hs.warp = 0.9 + 0.1 * k; director.fov = 60 + 8 * Math.min(1, k * 2); }, ease.linear);
    audio.arrive?.();
    await tween(0.7, (k) => { hs.burst = k * k; hs.warp = 1 - k * 0.6; g.uFlash.value = k * k; }, ease.linear);
    anim();
    o.removeFromParent();
    hs.dispose();
  },

  // ---- 3. Odym: down out of the sky over the clouds, the battery on the summit; on the plateau's edge
  async odArrive(od) {
    const { director, player, engine } = this, g = engine.gradeUniforms, w = od.walker;
    this.odEnter(od);
    player.spawn(od.odym.physics, od.odym.scene, SKY_IN.clone(), yawTo(SKY_IN, LANDING));
    const hold = this.sgHold(POSES.flyFast, 0);
    player.object.rotation.set(0, yawTo(SKY_IN, LANDING), 0);
    w.holder.visible = true;
    w.fly(true);
    w.glow = 0.8;
    const yaw = yawTo(SKY_IN, LANDING), side = V(Math.cos(yaw), 0, -Math.sin(yaw)), fwd = LANDING.clone().sub(SKY_IN).setY(0).normalize();
    const path = (k) => V(0, 0, 0).lerpVectors(SKY_IN, LANDING.clone().add(V(0, 12, 16)), k);
    const flyIn = tween(10, (k) => {
      const e = ease.inOut(k), p = path(e), level = 1.2 * (1 - smoothK(Math.max(0, (e - 0.72) / 0.28)));
      player.object.position.copy(p);
      player.pivot?.quaternion.setFromAxisAngle(V(1, 0, 0), level);
      w.holder.position.copy(p).addScaledVector(side, 3.4).addScaledVector(fwd, -1.2).add(V(0, 0.5 + Math.sin(k * 8) * 0.15, 0));
      w.holder.rotation.set(level, yaw, 0, 'YXZ');
    }, ease.linear);
    // the plateau from out over the clouds: the two lights coming in, the battery on its summit
    director.cut(V(120, 30, 140), V(0, 10, 0), 46);
    director.move(V(95, 24, 120), V(0, 8, -10), 7, ease.inOut, 44);
    await tween(1.4, (k) => (g.uFlash.value = 1 - k), ease.out);
    await wait(4.2);
    // closer: alongside them as they come down
    const ride = onFrame(() => {
      const p = player.object.position;
      director.pos.lerp(_a.copy(p).addScaledVector(side, -5).addScaledVector(fwd, 3).add(V(0, 1.5, 0)), 0.15);
      director.look.lerp(_b.copy(p).addScaledVector(fwd, 12).add(V(0, -2, 0)), 0.15);
    });
    director.cut(player.object.position.clone().addScaledVector(side, -5).addScaledVector(fwd, 3).add(V(0, 1.5, 0)), player.object.position.clone().addScaledVector(fwd, 12), 46);
    await this.odSay(w, 'walkerOd9', { skip: false });
    await flyIn;
    ride();
    hold.release(V(0, -2, -3));
    const wFrom = w.holder.position.clone(), wTo = WALKER_LAND.clone().add(V(0, w.hips, 0));
    w.anim.play(still(POSES.descend, 0.6), 0.5);
    tween(2.4, (k) => { w.holder.position.lerpVectors(wFrom, wTo, ease.inOut(k)); w.holder.rotation.set(0, yawTo(WALKER_LAND, TERRACE), 0, 'YXZ'); }, ease.linear)
      .then(() => { w.place(WALKER_LAND, yawTo(WALKER_LAND, TERRACE)); w.flying = true; w.fly(false); w.anim.play(still(POSES.land, 0.5), 0.1); wait(0.7).then(() => w.anim.play(w.loco, 0.5)); });
    await this.touchDownAt(LANDING, yawTo(LANDING, TERRACE), [LANDING.clone().add(V(-6, 2.4, 8)), TERRACE.clone().add(V(0, 14, 0)), 46]);
    w.glow = 0;
    // Hal looking up the path at it
    player.lookAt(() => od.odym.lensAt, 0.6);
    director.cut(player.position.clone().add(V(-1.4, 1.5, 1.8)), od.odym.lensAt.clone().add(V(0, -6, 0)), 44);
    director.move(player.position.clone().add(V(-1.2, 1.3, 1.4)), od.odym.lensAt.clone().add(V(0, -4, 0)), 4, ease.inOut, 46);
    await this.say('halOd7');
    player.lookAt(null);
  },

  // ---- 4. Up the path to the terrace, Walker beside him, talking (on foot, or under him if Hal flies)
  async odPath(od) {
    const { player, director } = this, w = od.walker;
    this.giveControl('Walk up to the battery');
    const beside = this.odBeside(w, 1.7);
    w.anim.lookAt(() => player.rig.bonePosition('head', _a), 0.35);
    // what they say on the way up, one talk from the foot of the path (once he's up, each line its own close shot)
    let up = false, side = 1;
    const line = async (who, key) => {
      if (up) await (who === 'walker' ? this.qwClose(w, 0.9, (side = -side)) : this.halClose(0.9, side));
      if (who === 'walker') await this.perform(w.body, key, [], { skip: false });
      else await (up ? this.say(key) : this.bark(key));
    };
    const chat = (async () => {
      await wait(1.2);
      for (const [who, key, after] of [['walker', 'walkerOd10', 0.5], ['hal', 'halOd8', 0], ['walker', 'walkerOd11', 0.9], ['walker', 'walkerOd12', 0], ['hal', 'halOd9', 0]]) {
        await line(who, key);
        if (after) await wait(after);
      }
    })().catch(console.warn);
    await waitFor(() => player.position.distanceTo(TERRACE) < 11);
    this.takeControl();
    beside();
    // (if he's up before it's all said: the rest of it at the terrace's edge, the two of them to each other)
    up = true;
    w.loco.speed = 0;
    w.yaw = yawTo(w.holder.position, player.position);
    w.holder.rotation.set(0, w.yaw, 0, 'YXZ');
    player.lookAt(() => w.head(), 0.6);
    await chat;
    player.lookAt(null);
    void director;
  },

  // A companion kept on foot at Hal's side as he walks (the way up the path runs north: the side is east), walked toward
  // its place there at his pace, its walk's speed what it covers; stop() leaves it standing
  odBeside(c, side = 1.7) {
    const { player } = this, want = V(0, 0, 0), d = V(0, 0, 0), pos = V(0, 0, 0);
    c.mode = 'script';
    c.fly(false);
    c.anim.play(c.loco, 0.3);
    c.walk = (c.walk ?? 0) + 1;
    let speed = 0;
    pos.copy(c.holder.position).y = 0;
    return onFrame((dt) => {
      want.set(player.position.x + side, 0, player.position.z - 0.9); // (a little ahead of him, in the shot behind him)
      d.subVectors(want, pos);
      const dist = d.length(), to = Math.min(3.4, dist * 1.6);
      speed += (to - speed) * Math.min(1, dt * 4);
      if (dist > 0.05) pos.addScaledVector(d.normalize(), Math.min(dist, speed * dt));
      const yaw = speed > 0.35 ? Math.atan2(d.x, d.z) : yawTo(pos, TERRACE);
      c.yaw += Math.atan2(Math.sin(yaw - c.yaw), Math.cos(yaw - c.yaw)) * Math.min(1, dt * 6);
      c.holder.position.set(pos.x, odymGround(pos.x, pos.z) + c.hips, pos.z);
      c.holder.rotation.set(0, c.yaw, 0, 'YXZ');
      c.loco.speed = speed > 0.12 ? speed : 0;
      c.home.copy(pos);
    });
  },

  // a companion walked between two points on Odym's ground (the mocap's walk advanced by the distance)
  odWalk(c, from, to, speed) {
    const d = from.distanceTo(to);
    c.mode = 'script';
    c.fly(false);
    c.anim.play(c.loco, 0.3);
    c.yaw = yawTo(from, to);
    c.loco.speed = speed;
    const id = (c.walk = (c.walk ?? 0) + 1);
    return tween(Math.max(0.4, d / speed), (k) => {
      if (id !== c.walk) return;
      const p = V(0, 0, 0).lerpVectors(from, to, k);
      p.y = odymGround(p.x, p.z);
      c.holder.position.copy(p).y += c.hips;
      c.holder.rotation.set(0, c.yaw, 0, 'YXZ');
    }, ease.linear).then(() => { if (id !== c.walk) return false; c.loco.speed = 0; c.home.copy(to); return true; });
  },

  // ---- 5. Ganthet and Sayd: their battery's light in his ring; the lights; Sinestro; what Hal asks
  async odGuardians(od) {
    const { ui, director, player, audio, powers, engine } = this, g = engine.gradeUniforms, w = od.walker, sayd = od.sayd, gan = od.gan;
    await ui.fade(1, 0.4);
    player.place(HAL_AT, yawTo(HAL_AT, GAN_AT.clone().lerp(SAYD_AT, 0.5)));
    player.animator.play(player.loco, 0);
    w.walk = (w.walk ?? 0) + 1;
    w.place(WALKER_AT, yawTo(WALKER_AT, GAN_AT));
    w.mode = 'stand';
    w.yaw = yawTo(WALKER_AT, GAN_AT);
    sayd.place(SAYD_AT, yawTo(SAYD_AT, HAL_AT));
    sayd.yaw = yawTo(SAYD_AT, HAL_AT);
    gan.root.position.copy(GAN_AT);
    gan.root.rotation.y = yawTo(GAN_AT, HAL_AT);
    const halHead = () => player.rig.bonePosition('head', _a);
    gan.anim.lookAt(halHead, 0.6);
    sayd.anim.lookAt(halHead, 0.6);
    w.anim.lookAt(() => gan.bonePosition('head', _b), 0.5);
    player.lookAt(() => gan.bonePosition('head', _h), 0.6);
    // the two of them before the battery's foot, Hal coming to them
    director.cut(HAL_AT.clone().add(V(-2.6, 1.7, 4.2)), GAN_AT.clone().lerp(SAYD_AT, 0.5).add(V(0, 1.0, 0)), 42);
    director.move(HAL_AT.clone().add(V(-2.2, 1.6, 3.4)), GAN_AT.clone().lerp(SAYD_AT, 0.5).add(V(0, 1.0, 0)), 5, ease.inOut, 40);
    await ui.fade(0, 0.5);
    await this.gClose(gan, 1.4, 0.3, 30);
    await this.gSay('ganOd1', gan);
    await this.halClose(1.0, 1);
    await this.say('halOd10');
    await this.gClose(gan, 1.2, -0.3, 30);
    await this.gSay('ganOd2', gan);
    player.lookAt(() => sayd.head(), 0.6);
    await this.qwClose(sayd, 1.2, 1);
    await this.odSay(sayd, 'saydOd1');
    // the battery's light down onto his ring
    player.lookAt(() => od.odym.lensAt, 0.6);
    await this.gClose(gan, 1.0, 0.3, 30);
    await this.gSay('ganOd3', gan);
    const lens = od.odym.lensAt;
    const ringAt = () => player.rig.bonePosition('hand_R', V(0, 0, 0));
    player.animator.reach('R', () => { const sh = player.rig.bonePosition('upperArm_R', V(0, 0, 0)); return sh.addScaledVector(_b.subVectors(lens, sh).normalize(), 0.62); }, { rate: 4 });
    await wait(0.9);
    director.cut(HAL_AT.clone().add(V(-2.4, 0.7, 2.4)), HAL_AT.clone().lerp(lens, 0.22).add(V(0, 1.6, 0)), 46);
    const beam = od.beam;
    beam.visible = true;
    beam.userData.set?.('uForm', 0);
    const aimBeam = onFrame(() => { const r = ringAt(); beam.position.copy(lens); beam.lookAt(r); beam.scale.set(1, 1, lens.distanceTo(r)); });
    audio.constructForm?.(1.2);
    audio.ringChime?.();
    const lu = od.odym.battery.userData.lens.uniforms, core0 = lu.uCore.value.clone();
    g.uFlashColor?.value.setRGB(0.4, 0.75, 1.6);
    await tween(1.6, (k) => {
      beam.userData.set?.('uForm', k);
      lu.uCore.value.copy(core0).multiplyScalar(1 + 0.4 * k);
      this.rmDim?.(this.suit, 1.1 + 0.5 * k);
      g.uFlash.value = 0.15 * k;
    }, ease.inOut);
    powers.setCharge(100);
    await this.halClose(1.2, 1);
    await this.say('ringOd4');
    await tween(1.0, (k) => { beam.userData.set?.('uForm', 1 - k); lu.uCore.value.copy(core0).multiplyScalar(1.4 - 0.4 * k); g.uFlash.value = 0.15 * (1 - k); this.rmDim?.(this.suit, 1.6 - 0.5 * k); }, ease.inOut);
    aimBeam();
    beam.visible = false;
    player.animator.reach('R', null);
    player.lookAt(() => gan.bonePosition('head', _h), 0.6);
    await this.say('halOd11');
    player.lookAt(() => sayd.head(), 0.6);
    await this.qwClose(sayd, 1.0, -1);
    await this.odSay(sayd, 'saydOd2');
    player.lookAt(() => gan.bonePosition('head', _h), 0.6);
    await this.gClose(gan, 1.3, 0.3, 28);
    await this.gSay('ganOd4', gan);
    await this.gClose(gan, 1.2, -0.3, 30);
    await this.gSay('ganOd5', gan);
    await this.gSay('ganOd6', gan);
    // what he asks first
    await this.halClose(1.0, 1);
    const pick = await ui.choice('SINESTRO', ['Why him?', 'What aren’t you telling me?', 'Where is he?'], { numbers: true, kicker: 'Ganthet', scrim: true, delay: 0.8 });
    const [hal, gn] = [['halOd12a', 'ganOd7a'], ['halOd12b', 'ganOd7b'], ['halOd12c', 'ganOd7c']][pick ?? 0];
    await this.say(hal);
    await this.gClose(gan, 1.2, 0.3, 28);
    await this.gSay(gn, gan);
    await this.halClose(1.2, -1);
    await this.say('halOd13');
    await this.qwClose(sayd, 1.0, 1);
    await this.odSay(sayd, 'saydOd3');
    await this.gClose(gan, 1.0, -0.3, 30);
    await this.gSay('ganOd8', gan);
    od.pick = pick;
  },

  // ---- 6. Away to Ysmault: what Walker says to Sayd when Hal's gone on; the two of them up over the clouds
  async odLeave(od) {
    const { ui, director, player, audio } = this, w = od.walker, sayd = od.sayd, gan = od.gan;
    gan.anim.lookAt(null);
    this.giveControl('Fly to Ysmault with Saint Walker');
    // Walker stays a moment with Sayd; what's said there is said low, as Hal goes off
    w.anim.lookAt(() => sayd.head(), 0.5);
    sayd.anim.lookAt(() => w.head(), 0.5);
    const wNear = SAYD_AT.clone().add(V(1.1, 0, 1.2));
    await this.odWalk(w, WALKER_AT, wNear, 1.0);
    w.yaw = yawTo(wNear, SAYD_AT);
    w.place(wNear, w.yaw);
    await waitFor(() => player.position.distanceTo(TERRACE) > 8 || player.flying || player.position.y > 3);
    await this.odSay(w, 'walkerOd13', { skip: false });
    await this.odSay(sayd, 'saydOd4', { skip: false });
    // and after him, up
    sayd.anim.lookAt(null);
    w.anim.lookAt(() => player.rig.bonePosition('head', _a), 0.5);
    w.fly(true);
    w.glow = 1;
    w.mode = 'follow';
    await waitFor(() => player.position.y > 22 || player.position.length() > 110);
    this.takeControl();
    w.mode = 'script';
    // the two lights going up over the clouds, Odym's lantern under them
    const hold = this.sgHold(POSES.flyFast, 0.4);
    const p0 = player.object.position.clone(), up = p0.clone().add(V(0, 160, -260)), wp0 = w.holder.position.clone();
    director.cut(BATTERY.clone().add(V(30, 36, 70)), p0.clone(), 44);
    this.perform(w.body, 'walkerOd14', [], { skip: false }).then(() => this.say('halOd14', { skip: false })).then(() => this.perform(w.body, 'walkerOd15', [], { skip: false })).catch(console.warn);
    await tween(9, (k) => {
      const e = ease.in(k);
      player.object.position.lerpVectors(p0, up, e);
      player.object.rotation.set(0, yawTo(p0, up), 0, 'YXZ');
      player.pivot?.quaternion.setFromAxisAngle(V(1, 0, 0), 1.1 * Math.min(1, k * 3));
      w.holder.position.lerpVectors(wp0, up.clone().add(V(3, 0.5, 1)), e);
      w.holder.rotation.set(1.1 * Math.min(1, k * 3), yawTo(p0, up), 0, 'YXZ');
      director.look.lerp(_a.copy(player.object.position), 0.1);
    }, ease.linear);
    await ui.fade(1, 1.6);
    hold.stop();
    this.odActive = false;
    // (on to Ysmault: story/Bloodlake.js, its transit first)
    void audio;
  },
};

// a glow round a companion's head and shoulders (Walker's light on Katma): `set(k)` how much, `remove()`
function light2(scene, c) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,255,255,1)', 'rgba(90,150,255,0.35)'), color: BLUE, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
  const l = new THREE.PointLight(0x7ab4ff, 0, 6, 1.6);
  scene.add(s, l);
  const stop = onFrame(() => { c.rig.bonePosition('neck', s.position); l.position.copy(s.position).add(V(0, 0.3, 0.5)); });
  return {
    set(k) { s.material.opacity = 0.45 * k; s.scale.setScalar(2 + k); l.intensity = 5 * k; },
    remove() { stop(); s.removeFromParent(); l.removeFromParent(); s.material.dispose(); },
  };
}
// (a slow-in for the flight's pitch: level by the time they're low)
function smoothK(x) { return x * x * (3 - 2 * x); }
