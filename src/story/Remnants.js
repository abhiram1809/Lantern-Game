import * as THREE from 'three';
import { wait, waitFor, tween, ease, onFrame, clamp, damp } from '../engine/Time.js';
import { createRing, createLaira, createAmonSur, yellowLantern, amonYellowEyes, amonFrame } from '../characters/Characters.js';
import { still, makePose, POSES } from '../characters/Poses.js';
import { Sinestro } from '../enemies/Sinestro.js';
import { constructMesh, CONSTRUCTS } from '../powers/Constructs.js';
import { Particles } from '../fx/Particles.js';
import { loadProps } from '../props/Props.js';
import { fearRing, fearGlow } from './Exile.js';
import { Varva, VARVA_PROPS, HOME, HOUSE, DOOR, GATE, ROCKS, ARENA, varvaGround } from '../scenes/Varva.js';

// Part Nine, the second chapter: Varva (`remnants`), mixed into the part's story (story/Rage.js). The comics' (Green Lantern
// vol. 4 #26-27, "The Alpha Lanterns"): after the war Laira goes to Varva, Ke'Haan's world, to tell his family that he fell
// in it, and finds them murdered by Amon Sur of the Sinestro Corps; she kills Amon, and burns his body so that he can't
// grow back (Ungarans regenerate); his ring leaves him for Earth and the Guardians destroy it. Ours: Hal there with her
// (the comics' were the Lost Lanterns), the dusk, the homestead and the house she goes into alone, the ring tracing the yellow
// light to the rocks, the fight, Amon's yield, the words.
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const yawTo = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// where it all happens: the two of them coming down the valley from the west; the gate; Laira at the door; in the rocks,
// Amon on his knees, Hal before him, Laira behind
const SKY_IN = V(-290, 95, 40), DOWN_AT = V(-90, 60, 40), LAND = V(2.5, 0, 22), LAIRA_LAND = V(-1.5, 0, 21.2);
const KNEEL = V(ROCKS.x, 0, ROCKS.z + 4), HAL_AT = V(ROCKS.x + 0.6, 0, ROCKS.z + 8.6), LAIRA_AT = V(ROCKS.x - 0.5, 0, ROCKS.z + 1.6);
const AMON_WAITS = V(ROCKS.x, 6, ROCKS.z - 6);
const GREEN = new THREE.Color(0.5, 3.2, 1.1);
// Amon face down where he fell (the body turned onto its front by his object, `rnYield`): legs out straight, arms limp
const PRONE = makePose({ lLx: -0.06, kL: 0.14, lRx: 0.05, kR: 0.22, lLz: 0.06, lRz: -0.05, fL: 0.55, fR: 0.5, aL: [0.32, -0.9, 0.12], eL: 0.3, aR: [-0.3, -0.91, 0.14], eR: 0.22, nx: -0.35, ky: 0.9 });
const _a = V(0, 0, 0), _h = V(0, 0, 0);

// Laira's hands on her hips, in the body language's units (Kilowog's metres: hers over 0.716): the wrists just out from her
// hips at her waist, the elbows out. Kilowog's own (±0.6) held her arms out from her sides like a scan's A-pose.
export const LAIRA_STANCES = { hips: { L: [0.29, 1.5, -0.03], R: [-0.29, 1.5, -0.03], poleL: [1, 0, -0.6], poleR: [-1, 0, -0.6] } };


export const RemnantsChapter = {
  // ---- the set: Varva, Laira (a companion, story/Fear.js), Amon Sur on the duel's moves, the blade, the fire
  async buildRemnants(stage) {
    stage('props', 0);
    await loadProps(VARVA_PROPS, (k) => stage('props', k));
    stage('scene', 0);
    const rn = this.rnFor();
    stage('scene', 1);
    await this.warmUp(rn.varva.scene, null, [rn.varva.scene], (k) => stage('shaders', k));
  },

  rnFor() {
    if (this.rn) return this.rn;
    const ch = this.assets.characters, { powers, player, audio, director, engine } = this;
    const varva = new Varva({ engine }).build();
    const rn = (this.rn = { varva });
    // Laira, on her feet and in the air beside him
    const lrig = createLaira(ch.laira);
    const lring = createRing();
    this.attachRing(lring, lrig);
    const laira = this.companion(varva, lrig, { spread: 0, adduct: 0.14, look: 0.8, stances: LAIRA_STANCES, groundStance: true, solid: true, active: () => this.rnActive }); // (her arms in at her sides)
    laira.mode = 'script';
    laira.holder.visible = false;
    laira.ring = lring;
    rn.laira = laira;
    // Amon Sur, as he fought at Ferris (enemies/Sinestro.js with his own face and the yellow ring)
    const amonRig = createAmonSur(ch.abin);
    yellowLantern(amonRig, 1);
    amonYellowEyes(amonRig, 1);
    const amonRing = createRing();
    fearRing(amonRing);
    const amon = new Sinestro({ scene: varva.scene, physics: varva.physics, powers, player, audio, director, mocap: this.mocap, abin: ch.abin, ring: amonRing, attachRing: (r, rig) => this.attachRing(r, rig), arena: ARENA, blocks: varva.blocks, health: 360, yieldAt: 0.3, centre: ROCKS, rig: amonRig, harm: 0.8 });
    amon.turnYellow();
    amon.place(V(0, -300, 0), 0);
    amon.object.visible = false;
    rn.amon = amon;
    rn.amonRig = amonRig;
    rn.amonRing = amonRing;
    // Laira's blade (a construct of the Corps' light), and her fire's sparks
    const blade = constructMesh(new THREE.CylinderGeometry(0.0, 0.05, 1.35, 4, 1).translate(0, 0.675 + 0.12, 0), { uPattern: 1, uScale: 0.2, outline: 0.014 });
    blade.visible = false;
    varva.scene.add(blade);
    rn.blade = blade;
    rn.sparks = new Particles(1400, { drag: 0.6, turbulence: 0.6 });
    varva.scene.add(rn.sparks.points);
    varva.updaters.push((dt, t) => {
      if (!this.rnActive) return;
      amon.update(dt, t);
      if (amon.object.visible) amonFrame(amonRig, engine.camera);
      rn.sparks.update(dt, t, engine.camera, engine.renderer);
      blade.userData.set?.('uTime', engine.time);
      this.rnShadow(rn);
    });
    return rn;
  },

  // (the sun's shadow box where the camera's looking: the homestead, the rocks)
  rnShadow(rn) {
    const v = rn.varva, s = v.sun, c = this.engine.camera.position, at = _a.copy(this.player.position);
    if (at.distanceTo(c) > 60) at.copy(c);
    s.target.position.set(Math.round(at.x), 0, Math.round(at.z));
    s.position.copy(s.target.position).addScaledVector(v.sky.userData.uniforms.uSunDir.value, 150);
    s.target.updateMatrixWorld();
  },

  rnEnter(rn) {
    const { player, powers, audio } = this, v = rn.varva;
    this.show(v);
    this.world = 'varva';
    this.rnActive = true;
    if (player.rig !== this.suit) this.putOnSuit();
    this.rmDim?.(this.suit, 1);
    this.halTaken?.(0);
    powers.attach({ scene: v.scene, physics: v.physics, ground: varvaGround, floor: varvaGround, canLand: () => true, center: V(150, 0, -30), radius: 640, ceiling: 260, water: -100 });
    powers.setCharge(100);
    powers.health = powers.maxHealth ?? 100;
    Object.assign(powers.enabled, { hud: true, constructs: true, flight: true });
    for (const id of ['hammer', 'staff', 'bubble']) this.learn(id, false);
    this.hud.show(true);
    player.ground = (x, z) => varvaGround(x, z);
    player.surface = 'gravel';
    this.ambience(audio.wind(0.07), audio.pad([55, 65.4, 82.4], 0.022, { cutoff: 420 }));
  },

  // ---- the chapter
  async remnants() {
    const { ui } = this;
    this.takeControl();
    ui.objective(null);
    ui.clock(this.save.info('remnants').clock);
    if (!this.rn) {
      ui.loadStart('Part Nine · Varva', [['props', 'Loading Varva', 1], ['scene', 'Building the steppe', 2], ['shaders', 'Getting the light right', 2]]);
      await this.buildRemnants((k, x) => ui.loadStage(k, x));
    }
    const rn = this.rn;
    await this.rnArrive(rn);
    await this.rnHomestead(rn);
    await this.rnHunt(rn);
    await this.rnFight(rn);
    await this.rnYield(rn);
    await this.rnEnd(rn);
  },

  // Out of the west at dusk over the hills, the two of them, high and slow while they talk, then down the last of it to
  // the homestead with no light in it. (The flight was a tween of 11 s and the talk outlasted it: they hung upright in
  // the air over the valley, the dunes behind them.)
  async rnArrive(rn) {
    const { ui, director, player } = this, laira = rn.laira;
    this.rnEnter(rn);
    ui.loadEnd?.();
    // Hal held in his flight (the story flies him), Laira off his right shoulder
    const END = LAND.clone().add(V(0, 14, 18)), yaw = yawTo(SKY_IN, END);
    player.spawn(rn.varva.physics, rn.varva.scene, SKY_IN, yaw);
    const hold = this.sgHold(POSES.flyFast, 0);
    player.object.rotation.set(0, yaw, 0);
    laira.holder.visible = true;
    laira.fly(true);
    const side = V(Math.cos(yaw), 0, -Math.sin(yaw)), fwd = END.clone().sub(SKY_IN).setY(0).normalize();
    // (level at the talk's pace, slowing short of the way down while they're still at it; then down at speed, upright
    // only at the last of it)
    const cruise = SKY_IN.distanceTo(DOWN_AT), down = DOWN_AT.distanceTo(END), fl = { s: 0, v: 6, t: 0, talking: true }, p = V(0, 0, 0);
    const flown = new Promise((resolve) => {
      const stop = onFrame((dt) => {
        if (dt <= 0) return;
        fl.t += dt;
        const want = fl.s < cruise ? (fl.talking ? 6 * clamp((cruise - fl.s) / 40, 0.12, 1) : 15) : 15 * clamp((cruise + down - fl.s) / 30, 0.3, 1);
        fl.v = damp(fl.v, want, 1.5, dt);
        fl.s = Math.min(fl.talking ? cruise : cruise + down, fl.s + fl.v * dt);
        let level = 1.25;
        if (fl.s < cruise) p.lerpVectors(SKY_IN, DOWN_AT, fl.s / cruise);
        else {
          const u = (fl.s - cruise) / down;
          p.lerpVectors(DOWN_AT, END, u);
          p.y = DOWN_AT.y + (END.y - DOWN_AT.y) * smoothK(u);
          level *= 1 - smoothK(Math.max(0, (u - 0.6) / 0.4));
        }
        player.object.position.copy(p);
        player.pivot?.quaternion.setFromAxisAngle(V(1, 0, 0), level);
        laira.holder.position.copy(p).addScaledVector(side, -3.4).addScaledVector(fwd, -1.5).add(V(0, 0.6 + Math.sin(fl.t * 0.8) * 0.15, 0));
        laira.holder.rotation.set(level, yaw, 0, 'YXZ');
        if (fl.s >= cruise + down) { stop(); resolve(); }
      });
    });
    // from low on the hillside ahead of them: the two lights coming over the hills out of the dusk
    const mid = () => _h.copy(laira.holder.position).lerp(player.position, 0.5);
    const hill = V(-235, 0, 62);
    hill.y = varvaGround(hill.x, hill.z) + 1.8;
    director.cut(hill, mid().clone(), 20);
    let watch = onFrame(() => director.look.lerp(mid(), 0.1));
    await ui.fade(0, 2.2);
    await wait(2.4);
    await this.say('ringRn1');
    watch();
    // alongside whoever's talking, from a little below them: the sky behind, not the ground (her side, or his)
    let her = true;
    const camAt = () => _a.copy(her ? laira.holder.position : player.position).addScaledVector(side, her ? -4.4 : 4.4).addScaledVector(fwd, 2.8).add(V(0, -2.2, 0));
    const lookAt = () => _h.copy(laira.holder.position).lerp(player.position, 0.5).add(V(0, 0.5, 0));
    const shoot = (h) => { her = h; director.cut(camAt().clone(), lookAt().clone(), 40); };
    const ride = onFrame(() => { director.pos.lerp(camAt(), 0.2); director.look.lerp(lookAt(), 0.2); });
    shoot(true);
    await this.lairaSay(rn, 'lairaRn1');
    shoot(false);
    await this.say('halRn1');
    shoot(true);
    await this.lairaSay(rn, 'lairaRn2');
    fl.talking = false;
    // on at speed and into the way down with them; then from the valley's floor under it, the two of them coming down out
    // of the dusk over it
    await waitFor(() => fl.s >= cruise + down * 0.4);
    ride();
    director.cut(V(-38, 1.7, 56), mid().clone(), 34);
    watch = onFrame(() => director.look.lerp(mid(), 0.12));
    await flown;
    watch();
    hold.release(V(0, -2, -3));
    // down in front of the gate; Laira beside him
    const lFrom = laira.holder.position.clone(), lTo = LAIRA_LAND.clone().add(V(0, laira.hips, 0));
    laira.anim.play(still(POSES.descend, 0.6), 0.5);
    tween(2.6, (k) => { laira.holder.position.lerpVectors(lFrom, lTo, ease.inOut(k)); laira.holder.rotation.set(0, yawTo(LAIRA_LAND, GATE), 0, 'YXZ'); }, ease.linear)
      .then(() => { laira.place(LAIRA_LAND, yawTo(LAIRA_LAND, GATE)); laira.flying = true; laira.fly(false); laira.anim.play(still(POSES.land, 0.5), 0.1); wait(0.7).then(() => laira.anim.play(laira.loco, 0.5)); });
    await this.touchDownAt(LAND, yawTo(LAND, GATE), [LAND.clone().add(V(-5, 2.2, 8)), GATE.clone().add(V(0, 1.6, -4)), 44]);
    await wait(0.6);
  },

  // Through the gate to the big house: Laira goes in alone; what she finds; the ring finds who did it
  async rnHomestead(rn) {
    const { ui, player, director, audio } = this, laira = rn.laira, v = rn.varva;
    // she walks on ahead of him, to the door
    const atDoor = DOOR.clone().add(V(-1.1, 0, 0.9));
    this.rnWalk(laira, LAIRA_LAND, GATE.clone().add(V(-0.6, 0, 0)), 1.9).then((ok) => ok && this.rnWalk(laira, GATE.clone().add(V(-0.6, 0, 0)), atDoor, 1.6)).then((ok) => { if (ok) { laira.yaw = yawTo(atDoor, HOUSE); laira.place(atDoor, laira.yaw); } });
    this.giveControl('Go into the Haan homestead');
    let told = false;
    const near = onFrame(() => {
      if (told || player.position.distanceTo(GATE) > 9) return;
      told = true;
      this.bark('halRn2').then(() => this.ringSay('ringRn2'));
    });
    await new Promise((resolve) => {
      const it = v.interact?.({ position: DOOR.clone().add(V(0, 0, 0.6)), radius: 2.4, look: HOUSE.clone().add(V(0, 1.4, 0)), label: 'Go in', action: resolve });
      if (!it) { const stop = onFrame(() => { if (player.position.distanceTo(DOOR) < 2.5) { stop(); resolve(); } }); }
    });
    near();
    this.takeControl();
    v.interactables.length = 0;
    // (if he's there before her, she was just behind him)
    laira.walk = (laira.walk ?? 0) + 1;
    laira.loco.speed = 0;
    laira.yaw = yawTo(atDoor, HOUSE);
    laira.place(atDoor, laira.yaw);
    // she goes in ahead of him; he stops on the threshold; the smoke; we don't go in
    player.lookAt(() => HOUSE.clone().add(V(0, 1.2, 0)), 0.7);
    await this.rnWalkTo(player, DOOR.clone().add(V(0.6, 0, 1.1)), yawTo(DOOR, HOUSE));
    // (in by the doorway's middle: from beside the door straight to a point inside, she went through the dome's wall)
    const inside = HOUSE.clone().add(V(0.4, 0, 0.6)), front = DOOR.clone().add(V(0, 0, 0.55)), through = DOOR.clone().add(V(0, 0, -0.7));
    const going = this.rnWalk(laira, atDoor, front, 1.0).then((ok) => ok && this.rnWalk(laira, front, through, 1.0)).then((ok) => ok && this.rnWalk(laira, through, inside, 1.0));
    // from behind him at his left: her back going past him and in through the smoke into the dark (behind his right
    // shoulder, he filled the doorway and she went in unseen)
    director.cut(player.position.clone().add(V(-1.2, 1.55, 1.6)), DOOR.clone().add(V(0, 1.2, -1.2)), 44);
    await wait(0.8);
    this.lairaSay(rn, 'lairaRn3', { skip: false }).catch(console.warn);
    await going;
    laira.holder.visible = false; // (inside, out of the light: what she's looking at isn't shown)
    await wait(2.2);
    // Hal at the door, the light off the embers on him
    v.doorGlow.light.intensity = 3;
    await this.halClose(1.6, -1);
    await this.say('halRn3');
    await wait(1.4);
    // she comes out, seen from the yard as she went in (the close on him was from inside the doorway, in her way out)
    laira.holder.visible = true;
    director.cut(player.position.clone().add(V(-1.2, 1.55, 1.6)), DOOR.clone().add(V(0, 1.2, -1.2)), 44);
    // (out into the yard, a couple of metres off him, and he turns to her: the close-ups go by their facing, and with him
    // still facing the house his were inside it, the dome's wall or the door's post filling them)
    const out = DOOR.clone().add(V(-1.3, 0, 2.1));
    await this.rnWalk(laira, inside, through, 0.7);
    await this.rnWalk(laira, through, front, 0.7);
    player.turnTo(yawTo(player.position, out));
    await this.rnWalk(laira, front, out, 0.7);
    laira.yaw = yawTo(out, player.position);
    laira.place(out, laira.yaw);
    laira.anim.lookAt(this.headOf(player.rig), 0.4);
    player.lookAt(() => laira.head(), 0.75);
    player.place(player.position.clone(), yawTo(player.position, out));
    await this.qwClose(laira, 1.4, 1);
    await this.lairaSay(rn, 'lairaRn4');
    // the ring, reading the room
    this.ringGlow = 1;
    await this.halClose(1.2, 1);
    await this.say('ringRn3');
    await this.say('halRn4');
    await this.qwClose(laira, 1.0, -1);
    await this.lairaSay(rn, 'lairaRn5');
    await this.halClose(1.0, -1);
    await this.say('halRn5');
    await this.say('ringRn4');
    laira.anim.lookAt(() => ROCKS.clone().add(V(0, 4, 0)), 0.5);
    await this.qwClose(laira, 1.0, 1);
    await this.lairaSay(rn, 'lairaRn6');
  },

  // East to the rocks: she goes, he follows (on foot or in the air), Amon's light up over them
  async rnHunt(rn) {
    const { player, audio, director } = this, laira = rn.laira, amon = rn.amon;
    // Amon over the boulders, waiting
    amon.object.visible = true;
    amon.place(AMON_WAITS, yawTo(AMON_WAITS, HOME));
    amon.anim.play(amon.flyGen, 0);
    amon.flyState.k = 0.15;
    // she's away: up out of the yard and east, low over the grass
    const l0 = laira.holder.position.clone(), l1 = ROCKS.clone().add(V(-16, 5 + laira.hips, 14));
    laira.fly(true);
    audio.whoosh?.(1.4, 0.3);
    const away = tween(5.5, (k) => {
      const e = ease.inOut(k);
      laira.holder.position.lerpVectors(l0, l1, e);
      laira.holder.position.y += Math.sin(k * Math.PI) * 10;
      laira.yaw = yawTo(l0, l1);
      laira.holder.rotation.set(1.1 * Math.sin(k * Math.PI), laira.yaw, 0, 'YXZ');
    }, ease.linear).then(() => { laira.anim.play(still(POSES.hover, 0.6), 0.5); laira.holder.rotation.set(0, yawTo(laira.holder.position, AMON_WAITS), 0, 'YXZ'); laira.yaw = laira.holder.rotation.y; });
    // (him turned the way she's gone: with his back to the big house the camera came up against its door's post and wall)
    if (!player.flying) player.place(player.position.clone(), yawTo(player.position, ROCKS));
    this.giveControl('Go after Laira');
    this.powers.markerTarget = { pos: AMON_WAITS.clone(), label: 'Amon Sur' };
    await Promise.all([away, new Promise((resolve) => { const stop = onFrame(() => { if (player.position.distanceTo(V(ROCKS.x, player.position.y, ROCKS.z)) < 70) { stop(); resolve(); } }); })]);
    this.powers.markerTarget = null;
    this.takeControl();
    // in among the rocks: Amon turns from her to him
    this.sin = amon;
    amon.bl.lookHome = () => this.headOf(player.rig)();
    await this.touchDownAt(V(ROCKS.x - 6, 0, ROCKS.z + 22), yawTo(V(ROCKS.x - 6, 0, ROCKS.z + 22), ROCKS), [V(ROCKS.x - 14, 3, ROCKS.z + 34), AMON_WAITS.clone(), 44]);
    player.lookAt(() => amon.rig.bonePosition('head', _h), 0.6);
    await this.sinClose(1.3, 1);
    await this.sinSay('amonRn1', [['door', () => amon.anim.gesture('chin', 1, 0.4)]]);
    await this.sinClose(1.0, -1);
    await this.sinSay('amonRn2');
  },

  // The fight: Amon on the duel's moves, as at Ferris; Laira at him from the side, her bolts finding him now and then
  async rnFight(rn) {
    const { ui, hud, powers, player } = this, amon = rn.amon, laira = rn.laira;
    player.lookAt(null);
    this.giveControl('Stop Amon Sur');
    powers.choose(CONSTRUCTS.findIndex((c) => c.id === 'fist'));
    amon.onQuip = () => this.sgLine(['amonF1', 'amonF2', 'amonF3'][Math.floor(Math.random() * 3)], amon.rig);
    amon.onHurtHal = () => (Math.random() < 0.3 ? this.sgLine('amonF1', amon.rig) : null);
    amon.engage();
    hud.boss('AMON SUR', 1, 0.3);
    const bar = onFrame(() => hud.boss('AMON SUR', amon.health, 0.3));
    const help = this.rnLairaFights(rn);
    await new Promise((resolve) => (amon.onYield = resolve));
    help();
    bar();
    hud.boss(null);
    this.takeControl();
    await this.touchDown?.();
  },

  // Laira's part in it: off to Amon's side in the air, and every few seconds a bolt of her light into him (a fifth of
  // a hook's weight: it's Hal's fight)
  rnLairaFights(rn) {
    const laira = rn.laira, amon = rn.amon, scene = rn.varva.scene;
    const beam = constructMesh(new THREE.CylinderGeometry(0.06, 0.06, 1, 8, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5), { uPattern: 0, outline: 0.01 });
    beam.visible = false;
    scene.add(beam);
    let t = 0, next = 3.5, ang = 0, flash = 0;
    laira.anim.play(still(POSES.hover, 0.6), 0.4);
    const stop = onFrame((dt) => {
      if (dt <= 0) return;
      t += dt;
      ang += dt * 0.35;
      const c = amon.position, want = V(c.x + Math.sin(ang) * 13, Math.max(3.5, c.y + 2.5), c.z + Math.cos(ang) * 13);
      laira.holder.position.lerp(want.add(V(0, laira.hips, 0)), Math.min(1, dt * 1.4));
      laira.yaw = yawTo(laira.holder.position, c);
      laira.holder.rotation.set(0, laira.yaw, 0, 'YXZ');
      if (t > next && amon.health > 0.36) { // (her bolts stop short of beating him: his yield is Hal's)
        next = t + 3.8 + Math.random() * 2.2;
        flash = 0.28;
        const hand = laira.rig.bonePosition('hand_R', V(0, 0, 0)), to = c.clone().add(V(0, 1.2, 0));
        beam.position.copy(hand);
        beam.lookAt(to);
        beam.scale.set(1, 1, hand.distanceTo(to));
        beam.visible = true;
        this.audio.impact(0.35);
        amon.hit(14, to, to.clone().sub(hand).normalize(), 'energy');
      }
      if (flash > 0) { flash -= dt; beam.userData.set?.('uForm', flash / 0.28); if (flash <= 0) beam.visible = false; }
    });
    return () => { stop(); beam.visible = false; };
  },

  // On his knees in the rocks. He yields to Hal; Laira, behind him, doesn't take it.
  async rnYield(rn) {
    const { ui, director, audio, player, engine } = this, amon = rn.amon, laira = rn.laira, scene = rn.varva.scene;
    await ui.fade(1, 0.35);
    amon.disengage();
    player.place(HAL_AT, yawTo(HAL_AT, KNEEL));
    amon.place(KNEEL, yawTo(KNEEL, HAL_AT));
    amon.anim.play(still(POSES.kneel, 0.8), 0);
    amon.bl.stance(null);
    laira.place(LAIRA_AT, yawTo(LAIRA_AT, KNEEL));
    laira.mode = 'script';
    laira.fly(false);
    laira.anim.play(laira.loco, 0);
    laira.loco.speed = 0;
    const amonHead = () => amon.rig.bonePosition('head', _h);
    player.lookAt(amonHead, 0.7);
    laira.anim.lookAt(amonHead, 0.6);
    await wait(0.15);
    this.sin = amon;
    await this.sinClose(0.01, 1);
    await ui.fade(0, 0.4);
    await this.halClose(1.0, 1);
    await this.say('halRn6');
    await this.sinClose(1.0, -1);
    await this.sinSay('amonRn3');
    // over Amon's shoulder at her, behind him
    await this.qwClose(laira, 1.2, -1);
    await this.lairaSay(rn, 'lairaRn7');
    await this.halClose(1.0, -1);
    await this.say('halRn7');
    await this.qwClose(laira, 1.0, 1);
    await this.lairaSay(rn, 'lairaRn8');
    await this.halClose(0.9, 1);
    await this.say('halRn8');
    // the blade out of her ring, along her forearm; she steps in
    const blade = rn.blade, hand = () => laira.rig.bonePosition('hand_R', V(0, 0, 0));
    laira.anim.reach('R', () => { const a = amonHead().clone().add(V(0, -0.45, 0)); return a.lerp(laira.rig.bonePosition('upperArm_R', V(0, 0, 0)), 0.35); }, { rate: 6 });
    const bladeOn = onFrame(() => {
      const h = hand(), tip = amon.rig.bonePosition('chest', V(0, 0, 0));
      blade.position.copy(h);
      blade.quaternion.setFromUnitVectors(V(0, 1, 0), tip.sub(h).normalize());
    });
    blade.visible = true;
    blade.userData.set?.('uForm', 0);
    audio.constructForm(0.6);
    director.cut(laira.head().clone().add(V(1.0, -0.1, 1.2)), laira.head().clone().add(V(0, -0.1, 0)), 34);
    await tween(0.6, (k) => blade.userData.set?.('uForm', k), ease.out);
    this.say('halRn9', { skip: false }).catch(console.warn);
    const l0 = laira.holder.position.clone(), l1 = l0.clone().add(V(Math.sin(laira.yaw) * 0.9, 0, Math.cos(laira.yaw) * 0.9));
    // (the moment itself on Hal's face, the green on it)
    director.cut(player.position.clone().add(V(0.5, 1.6, -1.4)), player.position.clone().add(V(0, 1.62, 0)), 32);
    await tween(0.18, (k) => laira.holder.position.lerpVectors(l0, l1, k), ease.in);
    audio.punch();
    audio.impact(1.1);
    engine.gradeUniforms.uFlashColor?.value.setRGB(0.5, 1.6, 0.7);
    engine.gradeUniforms.uFlash.value = 0.35;
    tween(0.6, (k) => (engine.gradeUniforms.uFlash.value = 0.35 * (1 - k)));
    await wait(1.1);
    // wide: him gone over onto his side, her over him, the blade's light going out
    // (over onto his face, gone limp as he goes: the knees let go, the legs out behind him, the arms at his sides, the head
    // turned on the ground)
    amon.object.rotation.order = 'YXZ';
    amon.anim.play(still(PRONE, 0), 0.75);
    tween(0.9, (k) => { amon.object.rotation.x = 1.52 * k * k; amon.object.position.y = 0.13 * k; });
    director.cut(KNEEL.clone().add(V(5.5, 2.0, 3.8)), KNEEL.clone().add(V(0, 0.7, -0.5)), 40);
    await tween(1.2, (k) => blade.userData.set?.('uForm', 1 - k), ease.in);
    bladeOn();
    blade.visible = false;
    laira.anim.reach('R', null);
    laira.holder.position.copy(l0);
    await wait(0.6);
  },

  // Ungarans grow back: she burns him to nothing; his ring leaves him; the Guardians send for her
  async rnEnd(rn) {
    const { ui, director, audio, player, engine } = this, amon = rn.amon, laira = rn.laira, scene = rn.varva.scene;
    await this.say('halRn10');
    await this.qwClose(laira, 1.2, 1);
    await this.lairaSay(rn, 'lairaRn9');
    await this.lairaSay(rn, 'lairaRn10');
    // her ring hand over him; the green fire up him from his feet, and him with it
    laira.anim.reach('R', () => amon.rig.bonePosition('hips', V(0, 0, 0)).add(V(0, 0.9, 0)).lerp(laira.rig.bonePosition('upperArm_R', V(0, 0, 0)), 0.4), { rate: 4 });
    const u = rn.amonRig.u;
    u.uEdgeColor.value.copy(GREEN);
    u.uDissolveSign.value = 1;
    u.uDissolveOn.value = 1;
    u.uDissolve.value = 0;
    director.cut(KNEEL.clone().add(V(-3.2, 1.4, 3.4)), KNEEL.clone().add(V(0, 0.4, 0)), 42);
    director.move(KNEEL.clone().add(V(-2.6, 1.6, 2.6)), KNEEL.clone().add(V(0, 0.5, 0)), 5, ease.inOut, 40);
    const burning = audio.fire(0.28);
    audio.strain(3, 0.2);
    const flames = onFrame((dt) => {
      if (dt <= 0) return;
      const p = amon.position;
      // (tongues of it along him as he lies: thin, quick, rising)
      const f = V(Math.sin(amon.yaw), 0, Math.cos(amon.yaw));
      rn.sparks.emit(16, (q, v) => { const a = Math.random() * 1.5; q[0] = p.x + f.x * a + (Math.random() - 0.5) * 0.5; q[1] = p.y + 0.1 + Math.random() * 0.25; q[2] = p.z + f.z * a + (Math.random() - 0.5) * 0.5; v[0] = (Math.random() - 0.5) * 0.15; v[1] = 1.2 + Math.random() * 1.8; v[2] = (Math.random() - 0.5) * 0.15; }, { life: 0.7, size: [0.13, 0.01], color: [[0.9, 3.0, 1.3, 1], [0.05, 0.4, 0.12, 0]] });
    });
    // (his ring comes off him first: it won't burn)
    const ring = rn.amonRing, wp = ring.getWorldPosition(V(0, 0, 0));
    ring.removeFromParent();
    scene.add(ring);
    ring.position.copy(wp);
    ring.scale.setScalar(1.6);
    const glow = fearGlow(ring);
    glow.set(0.6);
    await tween(4.2, (k) => (u.uDissolve.value = 0.05 + k * 1.05), ease.inOut);
    flames();
    burning?.stop?.(1.5);
    amon.object.visible = false;
    laira.anim.reach('R', null);
    await wait(0.6);
    // the yellow ring up out of the ash; it speaks, and goes
    const r0 = ring.position.clone(), r1 = r0.clone().add(V(0, 1.6, 0));
    director.cut(r1.clone().add(V(1.4, -0.2, 1.6)), r1.clone(), 36);
    await tween(1.4, (k) => { ring.position.lerpVectors(r0, r1, ease.out(k)); ring.rotation.y += 0.05; glow.set(0.6 + k * 0.8); }, ease.linear);
    await this.say('yringRn1');
    audio.whoosh?.(1.6, 0.5);
    const sky = r1.clone().add(V(-40, 260, -120));
    director.cut(player.position.clone().add(V(-1.2, 1.5, 2.2)), r1.clone().add(V(0, 3, 0)), 44);
    await tween(1.6, (k) => { ring.position.lerpVectors(r1, sky, k * k); director.look.lerp(_a.copy(ring.position), 0.15); }, ease.linear);
    ring.visible = false;
    // Hal's ring: where it went, and what happened to it; and who the Guardians want
    player.lookAt(() => laira.head(), 0.6);
    await this.halClose(1.2, 1);
    await this.say('ringRn5');
    await this.say('ringRn6');
    await this.say('ringRn7');
    laira.anim.lookAt(this.headOf(player.rig), 0.5);
    await this.qwClose(laira, 1.3, -1);
    await this.lairaSay(rn, 'lairaRn11');
    await wait(0.6);
    await ui.fade(1, 1.4);
    this.rnActive = false;
    this.ambience();
  },

  // her lines with her face (BodyLanguage's beats and her mouth)
  lairaSay(rn, key, extra) { return this.perform(rn.laira.body, key, [], extra); },

  // a companion walked between two points at a pace (the mocap's walk advanced by the distance), on the ground's height
  rnWalk(c, from, to, speed) {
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
      p.y = varvaGround(p.x, p.z);
      c.holder.position.copy(p).y += c.hips;
      c.holder.rotation.set(0, c.yaw, 0, 'YXZ');
    }, ease.linear).then(() => { if (id !== c.walk) return false; c.loco.speed = 0; c.home.copy(to); return true; });
  },

  // Hal walked a few steps by the story (Player.walkTo, with control off)
  async rnWalkTo(player, to, yaw) {
    player.walkTo(to, 1.2);
    await Promise.race([waitFor(() => player.position.distanceTo(to) < 0.35), wait(4)]);
    player.place(to, yaw);
  },
};

// (a slow-in for the flight's pitch: level by the time they're low)
function smoothK(x) { return x * x * (3 - 2 * x); }
void clamp; void makePose; void createRing; void HOME;
