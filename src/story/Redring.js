import * as THREE from 'three';
import { wait, waitFor, tween, ease, onFrame } from '../engine/Time.js';
import { createRing } from '../characters/Characters.js';
import { still, POSES, flight, rageFlight } from '../characters/Poses.js';
import { constructMesh, fearLight, CONSTRUCTS } from '../powers/Constructs.js';
import { Particles } from '../fx/Particles.js';
import { createShaft } from '../fx/GreenLight.js';
import { blueRing, redRing, fearRing } from './Exile.js';
import { LAKE, SPIT_ROOT, bloodGround } from '../scenes/Bloodlake.js';

// Part Nine's red ring (`redring`), mixed into the part's story (story/Rage.js), on the lake of blood's set (story/
// Bloodlake.js). The comics' (Green Lantern vol. 4 #37-38): the Sinestro Corps on Ysmault; chaos; the Blue Lanterns come
// to Hal, Walker keeping Atrocitus at bay and Warth holding the two Corps apart; Sinestro freed, and Laira killed by him;
// Hal's rage draws her red ring, and he's a Red Lantern; he goes at Sinestro; Walker gives him his own blue ring, which
// with the green ring woken again burns the red away; the Sinestro Corps, drained by it, run, and Atrocitus and his Corps
// go. Ours: Walker's light breaking the bands, the fight to Sinestro's post, Hal breaking his bands to take him in, the
// ring thrown to Sinestro, the rage played (after Sinestro over the lake), the words, and the blue ring that won't come off.
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const yawTo = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
const _a = V(0, 0, 0), _b = V(0, 0, 0), _h = V(0, 0, 0);
const RED = new THREE.Color(1.6, 0.1, 0.04), RED_SEAM = new THREE.Color(1, 0.06, 0.03), GREEN_GLOW = new THREE.Color(0.25, 1.0, 0.45);
const BLUE = { color: new THREE.Color(0.06, 0.25, 0.8), rim: new THREE.Color(0.4, 0.75, 1.6) };
const blueLight = (g) => { for (const u of [g.userData.u, g.userData.ou].filter(Boolean)) { u.uColor.value.copy(BLUE.color); u.uRim.value.copy(BLUE.rim); } return g; };

export const RedringChapter = {
  // (the set is the lake of blood's: built by buildBloodlake)
  async buildRedring(stage) {
    await this.buildBloodlake(stage);
    this.rrExtras(this.bl);
  },

  rrExtras(bl) {
    if (bl.wall) return;
    // Walker's and Warth's walls of hope, Sinestro's blade, the red ring's sparks
    bl.wall = blueLight(constructMesh(new THREE.CylinderGeometry(22, 22, 18, 64, 1, true, -1.1, 2.2), { uPattern: 2, uScale: 0.34, outline: 0.02 }));
    bl.wall.visible = false;
    bl.lake.scene.add(bl.wall);
    bl.shieldW = blueLight(constructMesh(new THREE.SphereGeometry(1.5, 32, 16), { uPattern: 1, uScale: 0.2, outline: 0.016 }));
    bl.shieldW.visible = false;
    bl.lake.scene.add(bl.shieldW);
    bl.blade = fearLight(constructMesh(new THREE.CylinderGeometry(0.0, 0.06, 1.6, 4, 1).translate(0, 0.8 + 0.12, 0), { uPattern: 1, uScale: 0.2, outline: 0.014 }));
    bl.blade.visible = false;
    bl.lake.scene.add(bl.blade);
    bl.wave = blueLight(constructMesh(new THREE.SphereGeometry(1, 40, 20), { uPattern: 1, uScale: 0.3, outline: 0.01 }));
    bl.wave.visible = false;
    bl.lake.scene.add(bl.wave);
    bl.rsparks = new Particles(900, { additive: true, drag: 0.8, turbulence: 0.8 });
    bl.lake.scene.add(bl.rsparks.points);
    bl.lake.updaters.push((dt, t) => {
      if (!this.blActive) return;
      bl.rsparks.update(dt, t, this.engine.camera, this.engine.renderer);
      for (const c of [bl.wall, bl.shieldW, bl.blade, bl.wave]) if (c.visible) c.userData.set?.('uTime', this.engine.time);
    });
  },

  // Hal's suit in the Red Lanterns' light (k 0 his own green, 1 all red): its glow and its seams
  rrRage(k) {
    const rig = this.player.rig;
    rig.u.uGlowCol.value.copy(GREEN_GLOW).lerp(RED, k);
    for (const m of rig.meshes) {
      const mt = m.material;
      if (!mt.emissiveMap) continue;
      mt.userData.em0 ??= mt.emissive.clone();
      mt.emissive.copy(mt.userData.em0).lerp(RED_SEAM, k);
    }
  },

  // the two of them from the side of the line between them (the side away from `away`, if given), `dist` out, at `up`
  rrTwo(a, b, dist = 4, up = 1.4, away = null, fov = 40) {
    const mid = a.clone().lerp(b, 0.5), d = _a.subVectors(b, a).setY(0).normalize(), n = V(d.z, 0, -d.x);
    if (away && n.dot(_b.subVectors(away, mid)) > 0) n.negate();
    this.director.cut(mid.clone().addScaledVector(n, dist).add(V(0, up + 0.2, 0)), mid.clone().add(V(0, up, 0)), fov);
  },

  // a thin beam of blue light between two points (`span(a, b)` puts it there; `opacity(k)`), made the first time it's wanted
  rrBeam(bl, i) {
    bl.beams ??= [];
    if (bl.beams[i]) return bl.beams[i];
    const m = createShaft({ from: V(0, 0, 0), to: V(0, -1, 0), radiusFrom: 0.03, radiusTo: 0.08, color: new THREE.Color(0.45, 0.95, 2.2) });
    m.frustumCulled = false;
    m.visible = false;
    bl.lake.scene.add(m);
    const d = V(0, 0, 0), down = V(0, -1, 0);
    return (bl.beams[i] = {
      m,
      span(a, b) { d.subVectors(b, a); const len = Math.max(0.01, d.length()); m.position.copy(a); m.quaternion.setFromUnitVectors(down, d.divideScalar(len)); m.scale.set(1, len, 1); },
      opacity(k) { m.material.uniforms.uOpacity.value = k; m.visible = k > 0.005; },
    });
  },

  // a ring onto the other hand (the left), as attachRing puts one on the right
  rrRingLeft(ring, rig) {
    const hand = rig.bones.hand_L, fore = rig.arm.L.fore, s = 1 / rig.root.scale.x;
    hand.add(ring);
    ring.position.copy(fore).multiplyScalar(0.088 * s);
    ring.quaternion.setFromUnitVectors(V(0, 0, 1), fore);
    ring.scale.setScalar(1.25 * s);
  },

  // ---- the state the lake of blood ends in, when the chapter starts here: Hal and Sinestro hung, Laira before Hal,
  // Atrocitus by them, the Reds on their posts, the Sinestro Corps through their rifts
  rrSetup(bl) {
    if (bl.captive) return;
    const lake = bl.lake, hp = lake.halPost, sp = lake.sinestroPost;
    this.blEnter(bl);
    this.player.spawn(lake.physics, lake.scene, hp.foot.clone().addScaledVector(hp.front, 1.3).setY(bloodGround(hp.foot.x, hp.foot.z)), hp.yaw);
    bl.perched = lake.posts.slice(0, 7).map((p) => {
      const m = this.blSpawn('rage', 'red', p.top, { hold: true });
      m.place(p.top.clone().add(V(0, -m.hips * 0.4, 0)), yawTo(p.top, V(LAKE.x, 0, LAKE.z)));
      m.anim.play(still(POSES.rageHover, 0.4), 0);
      return m;
    });
    this.blHang(bl.sin, sp, bl.bands.sin);
    this.blHang(null, hp, bl.bands.hal);
    this.rmDim?.(this.suit, 0.15);
    this.powers.setCharge(2);
    bl.aAt = hp.foot.clone().addScaledVector(hp.front, 5.4).add(V(hp.front.z * 3, 0, -hp.front.x * 3)); // (as the lake of blood leaves him)
    bl.aAt.y = bloodGround(bl.aAt.x, bl.aAt.z);
    const atro = bl.atro;
    atro.holder.visible = true;
    atro.place(bl.aAt, yawTo(bl.aAt, hp.foot));
    atro.state.k = 0.1;
    atro.anim.play(still(POSES.stand, 0.4), 0);
    this.blAtroDown();
    const lTo = hp.foot.clone().addScaledVector(hp.front, 3.4); // (where the lake of blood left her)
    lTo.y = bloodGround(lTo.x, lTo.z);
    bl.laira.holder.visible = true;
    bl.laira.flying = false;
    bl.laira.anim.play(bl.laira.loco, 0);
    bl.laira.place(lTo, yawTo(lTo, hp.foot));
    bl.laira.yaw = yawTo(lTo, hp.foot);
    bl.rifts = [V(-12, 34, -10), V(18, 40, -2), V(4, 46, -26)].map((r) => { const rift = this.openRift(lake, V(LAKE.x, 0, LAKE.z).add(r), 10, 1.5, { palette: 'antimatter' }); rift.open = 1; return rift; });
    bl.scs = [0, 1, 2].map((i) => { const m = this.blSpawn('fear', 'fighter', V(LAKE.x + (i - 1) * 9, 12 + i * 2, LAKE.z - 22), { hold: true }); m.flyState.k = 0.9; return m; });
    bl.captive = true;
  },

  // ---- the chapter
  async redring() {
    const { ui } = this;
    this.takeControl();
    ui.objective(null);
    ui.clock(this.save.info('redring').clock);
    if (!this.bl) {
      ui.loadStart('Part Nine · The red ring', [['props', 'Loading Ysmault', 1], ['scene', 'Building the lake of blood', 2], ['shaders', 'Getting the light right', 2]]);
      await this.buildRedring((k, x) => ui.loadStage(k, x));
    }
    const bl = this.bl;
    this.rrExtras(bl);
    this.rrSetup(bl);
    ui.loadEnd?.();
    await this.rrBlue(bl);
    await this.rrFight(bl);
    await this.rrLaira(bl);
    await this.rrRed(bl);
    await this.rrHope(bl);
    await this.rrEnd(bl);
  },

  // ---- 1. Blue light over the lake: Walker breaks Hal's bands and fills his ring; Atrocitus's blood breaks on his light;
  // Warth holds the two Corps apart with a wall of it
  async rrBlue(bl) {
    const { ui, director, player, powers, audio, engine } = this, g = engine.gradeUniforms, w = bl.walker, wa = bl.warth, atro = bl.atro, hp = bl.lake.halPost;
    // the Reds off their posts at the Sinestro Corps, over the lake (held by the story)
    const fight = onFrame((dt) => {
      const t = engine.time;
      for (const [i, m] of bl.perched.entries()) if (m.alive && m.mode === 'hold') { const a = t * 0.4 + i; m.place(_a.set(LAKE.x + Math.sin(a) * 18, 10 + Math.sin(a * 1.7) * 3, LAKE.z - 8 + Math.cos(a) * 14), a + Math.PI / 2); m.pivot.quaternion.setFromAxisAngle(V(1, 0, 0), 0.6); }
      for (const [i, m] of bl.scs.entries()) if (m.alive && m.mode === 'hold') { const a = -t * 0.35 + i * 2.1; m.place(_a.set(LAKE.x + Math.sin(a) * 14, 14 + Math.cos(a * 1.3) * 3, LAKE.z - 8 + Math.cos(a) * 12), a - Math.PI / 2); m.pivot.quaternion.setFromAxisAngle(V(1, 0, 0), 0.6); }
    });
    bl.skyFight = fight;
    for (const m of bl.perched) m.anim.play(m.flyGen(m.flyState), 0.4), (m.flyState.k = 0.7);
    // the battle over the lake, Hal on his post at the edge of it
    director.cut(hp.foot.clone().addScaledVector(hp.front, 5).add(V(-4, 3, 0)), V(LAKE.x, 10, LAKE.z - 8), 52);
    await ui.fade(0, 0.8);
    audio.growl?.(1.2, 1.2);
    await this.say('scRr1', { skip: false });
    // two lights out of the canyon: blue
    // (Warth out on the shore toward the lake, clear of the posts)
    const toLake = V(LAKE.x - hp.foot.x, 0, LAKE.z - hp.foot.z).normalize();
    const from = V(0, 40, 120), wAt = hp.foot.clone().addScaledVector(hp.front, 2.2).add(V(1.2, 0, 0)), waAt = hp.foot.clone().addScaledVector(toLake, 10).add(V(toLake.z * 3, 0, -toLake.x * 3));
    wAt.y = bloodGround(wAt.x, wAt.z);
    waAt.y = bloodGround(waAt.x, waAt.z);
    for (const [c, to] of [[w, wAt], [wa, waAt]]) {
      if (!c) continue;
      c.holder.visible = true;
      c.mode = 'script';
      c.fly(true);
      c.glow = 1.2;
      c.place(from.clone().add(V(c === w ? 3 : -3, 0, 0)), yawTo(from, to));
    }
    audio.ringChime?.();
    director.cut(hp.foot.clone().addScaledVector(hp.front, 6).add(V(0, 2, 0)), from.clone(), 50);
    const look = onFrame(() => director.look.lerp(_a.copy(w.holder.position), 0.12));
    // (then from the side of where they come down, before Hal on his post: they land in it, not behind the camera)
    const side = V(hp.front.z, 0, -hp.front.x), landing = wAt.clone().lerp(hp.foot, 0.3);
    const beside = (sd, d) => landing.clone().addScaledVector(side, sd * d).addScaledVector(hp.front, 2).add(V(0, 1.4, 0));
    const landShot = this.blShot([beside(1, 7), beside(-1, 7), beside(1, 5), beside(-1, 5)], [wAt.clone().add(V(0, 1.2, 0)), hp.foot.clone().add(V(0, 2.2, 0))]);
    wait(1.6).then(() => { look(); director.cut(landShot, landing.clone().add(V(0, 1.6, 0)), 48); });
    await Promise.all([w, wa].filter(Boolean).map((c) => {
      const p0 = c.holder.position.clone(), to = c === w ? wAt : waAt, p1 = to.clone().add(V(0, c.hips, 0));
      // (upright for the last of the way down: the flight's pose, his ring arm overhead, came down to the ground with him)
      let upright = false;
      return tween(2.6, (k) => {
        const e = ease.inOut(k);
        c.holder.position.lerpVectors(p0, p1, e);
        c.holder.rotation.set(1.1 * (1 - e), yawTo(p0, p1), 0, 'YXZ');
        if (k > 0.5 && !upright) { upright = true; c.anim.play(still(POSES.descend, 0.5), 0.5); }
      }, ease.linear)
        .then(() => { c.place(to, yawTo(to, c === w ? hp.foot : V(LAKE.x, 0, LAKE.z))); c.flying = true; c.fly(false); c.anim.play(still(POSES.land, 0.5), 0.1); wait(0.7).then(() => c.anim.play(c.loco, 0.5)); });
    }));
    look();
    // Walker to him on his post: his word first, then his ring hand up and its light on the bands; they burn away
    w.yaw = yawTo(wAt, hp.foot);
    w.holder.rotation.set(0, w.yaw, 0, 'YXZ');
    w.anim.lookAt(() => player.rig.bonePosition('head', _h), 0.6);
    player.lookAt(() => w.head(), 0.6);
    await wait(0.5);
    await this.qwClose(w, 1.2, 1);
    await this.blSay(w, 'walkerRr1');
    w.anim.reach('R', () => { const sh = w.rig.bonePosition('upperArm_R', V(0, 0, 0)); return sh.addScaledVector(_b.subVectors(player.rig.bonePosition('chest', _h), sh).normalize(), 0.55); }, { rate: 4 });
    w.body.hold?.('R', true);
    // (the two of them side on, Hal hung over him: from whichever side sees both past the post)
    const chest = player.rig.bonePosition('chest', V(0, 0, 0)), wHand = w.rig.bonePosition('hand_R', V(0, 0, 0));
    const pair = wAt.clone().lerp(hp.foot, 0.5), toPost = _b.subVectors(hp.foot, wAt).setY(0).normalize().clone(), nrm = V(toPost.z, 0, -toPost.x);
    const sideOn = (sd, d) => pair.clone().addScaledVector(nrm, sd * d).addScaledVector(hp.front, 1.2).add(V(0, 1.8, 0));
    this.director.cut(this.blShot([sideOn(1, 5.5), sideOn(-1, 5.5), sideOn(1, 4.2), sideOn(-1, 4.2)], [chest, wHand, w.head()]), pair.clone().add(V(0, 1.8, 0)), 46);
    await wait(0.7);
    const beams = [0, 1].map((i) => this.rrBeam(bl, i)), ringAt = V(0, 0, 0);
    const aim = onFrame(() => { w.rig.bonePosition('hand_R', ringAt); bl.bands.hal.forEach((b, i) => beams[i].span(ringAt, b.position)); });
    audio.constructForm?.(0.9);
    g.uFlashColor?.value.setRGB(0.4, 0.75, 1.6);
    await tween(1.6, (k) => {
      for (const b of beams) b.opacity(Math.min(1, k * 5) * (1 - Math.max(0, (k - 0.8) / 0.2)) * 0.9);
      g.uFlash.value = 0.1 * Math.sin(k * Math.PI); // (at a quarter it washed the frame lavender)
      this.rmDim?.(this.suit, 0.15 + 0.9 * k);
      powers.setCharge(2 + 98 * k);
      for (const b of bl.bands.hal) b.userData.set?.('uForm', 1 - Math.max(0, (k - 0.25) / 0.75));
    }, ease.inOut);
    aim();
    for (const b of beams) b.opacity(0);
    for (const b of bl.bands.hal) b.visible = false;
    w.body.hold?.('R', false);
    w.anim.reach('R', null);
    // down off the post
    player.animator.reach('L', null);
    player.animator.reach('R', null);
    const down = hp.foot.clone().addScaledVector(hp.front, 1.3);
    down.y = bloodGround(down.x, down.z);
    this.blUnhang();
    player.place(down, yawTo(down, wAt));
    this.playerActive = true; // (hung, the story held his body: his own again)
    player.autoAnim = true;
    player.animator.play(still(POSES.land, 0.5), 0.1);
    wait(0.7).then(() => player.animator.play(player.loco, 0.5));
    powers.health = powers.maxHealth ?? 100;
    this.ringGlow = 1;
    await this.halClose(1.0, 1);
    await this.say('halRr1');
    // Atrocitus at them: his blood, and Walker's light against it
    atro.anim.lookAt(() => w.head(), 0.7);
    this.blAtroShot(2.8, -1, 38);
    await this.sayAs(atro.rig, 'atroRr1');
    const sh = bl.shieldW;
    sh.visible = true;
    sh.userData.set?.('uForm', 1);
    const keepShield = onFrame(() => { w.rig.bonePosition('chest', sh.position); sh.position.addScaledVector(_a.subVectors(atro.holder.position, w.holder.position).setY(0).normalize(), 1.1); });
    // (from off to the side of the two of them: the blood and the light it breaks on)
    const across = _b.subVectors(bl.aAt, wAt).setY(0).normalize().clone(), sideOf = V(across.z, 0, -across.x);
    director.cut(wAt.clone().lerp(bl.aAt, 0.5).addScaledVector(sideOf, 7).add(V(0, 2.2, 0)), wAt.clone().lerp(bl.aAt, 0.5).add(V(0, 1.6, 0)), 46);
    await this.blAtroSpew(bl, () => sh.position, 1.4);
    keepShield();
    sh.visible = false;
    await this.qwClose(w, 1.0, -1);
    await this.blSay(w, 'walkerRr2');
    // Warth's wall: the two Corps held apart over the lake
    if (wa) {
      wa.anim.reach('R', () => { const s0 = wa.rig.bonePosition('upperArm_R', V(0, 0, 0)); return s0.add(V(0, 0.4, 0)).addScaledVector(_b.subVectors(V(LAKE.x, 8, LAKE.z), s0).setY(0).normalize(), 0.6); }, { rate: 4 });
      wa.body.hold?.('R', true);
      const wall = bl.wall;
      wall.position.set(LAKE.x, 8, LAKE.z - 6);
      wall.rotation.y = yawTo(wall.position, waAt) + Math.PI;
      wall.visible = true;
      wall.userData.set?.('uForm', 0);
      wall.userData.set?.('uOpacity', 0.32);
      audio.constructForm?.(1.4);
      director.cut(waAt.clone().add(V(4, 3, 6)), wall.position.clone().add(V(0, 3, 0)), 50);
      await tween(1.4, (k) => wall.userData.set?.('uForm', k), ease.out);
      await this.qwClose(wa, 1.2, 1);
      await this.blSay(wa, 'warthRr1');
    }
    player.lookAt(() => bl.sin.head(), 0.6);
    await this.halClose(1.0, -1);
    await this.say('halRr2');
  },

  // ---- 2. To Sinestro's post: the Reds and the Sinestro Corps both on him; his bands broken, to take him in
  async rrFight(bl) {
    const { ui, hud, player, powers, audio } = this, fc = bl.fc, sp = bl.lake.sinestroPost, sin = bl.sin;
    // two of each at him, the rest kept behind Warth's wall
    const foes = [];
    for (const m of [...bl.perched.slice(0, 2), ...bl.scs.slice(0, 1)]) { m.mode = 'fight'; m.state = 'fight'; m.pivot.quaternion.identity(); foes.push(m); }
    this.giveControl('Get to Sinestro');
    powers.choose?.(CONSTRUCTS.findIndex((c) => c.id === 'fist'));
    hud.tutorial({ kicker: 'Ysmault', n: 1, of: 1, title: 'Sinestro', html: 'Both Corps are at you. <b>Get to Sinestro’s post</b> on the spit and press <kbd>E</kbd> to break his bands: Ganthet wants him alive.' });
    wait(9).then(() => hud.tutorial(null));
    powers.markerTarget = { pos: sp.foot.clone().add(V(0, 2, 0)), label: 'Sinestro' };
    fc.onHurtHal = () => { if (Math.random() < 0.12) this.sgLine('halRr3', null); };
    await new Promise((resolve) => {
      bl.lake.interact({ position: sp.foot.clone().addScaledVector(sp.front, 1.4).setY(bloodGround(sp.foot.x, sp.foot.z)), radius: 2.6, look: sin.head(), label: 'Break his bands', action: resolve });
    });
    bl.lake.interactables.length = 0;
    powers.markerTarget = null;
    fc.onHurtHal = null;
    this.takeControl();
    hud.tutorial(null);
    ui.objective(null);
    // everyone's hands off him a moment: the fight held
    for (const m of fc.members) if (m.alive) { m.endAction(); m.mode = 'hold'; } // (its attack ended: a spew's stream was left on in the air)
    // the bands
    const at = sp.foot.clone().addScaledVector(sp.front, 1.3);
    at.y = bloodGround(at.x, at.z);
    player.place(at, yawTo(at, sp.foot));
    player.animator.play(player.loco, 0);
    player.animator.reach('R', () => sp.tipR.clone().lerp(sin.rig.bonePosition('hand_R', _a), 0.5), { rate: 4 });
    player.lookAt(() => sin.head(), 0.7);
    sin.anim.lookAt(() => player.rig.bonePosition('head', _a), 0.6);
    this.director.cut(at.clone().add(V(-sp.front.z * 2.6, 1.5, sp.front.x * 2.6)).addScaledVector(sp.front, 1.2), sin.head().clone().lerp(at.clone().setY(at.y + 1.6), 0.4), 40);
    audio.constructForm?.(0.6);
    await wait(0.6);
    for (const b of bl.bands.sin) { const b0 = b; tween(0.5, (k) => b0.userData.set?.('uForm', 1 - k)).then(() => (b0.visible = false)); }
    audio.impact?.(0.6);
    player.animator.reach('R', null);
    sin.anim.reach('L', null);
    sin.anim.reach('R', null);
    sin.body.hold?.('L', false);
    sin.body.hold?.('R', false);
    sin.anim.play(still(POSES.land, 0.5), 0.2);
    const sAt = sp.foot.clone().addScaledVector(sp.front, 0.6);
    sAt.y = bloodGround(sAt.x, sAt.z);
    sin.place(sAt, yawTo(sAt, at));
    sin.yaw = yawTo(sAt, at);
    wait(0.7).then(() => sin.anim.play(sin.loco, 0.4));
    await this.halClose(1.0, 1);
    await this.say('halRr4');
    await this.qwClose(sin, 1.1, 1);
    await this.blSay(sin, 'sinRr1');
    void foes;
  },

  // ---- 3. Laira at him; his ring thrown to him; his blade through her
  async rrLaira(bl) {
    const { director, player, audio, engine } = this, g = engine.gradeUniforms, sin = bl.sin, laira = bl.laira, sp = bl.lake.sinestroPost;
    // she comes at him out of the red over the lake
    const lFrom = laira.holder.position.clone(), lTo = sin.holder.position.clone().addScaledVector(_a.set(Math.sin(sin.yaw + 1.2), 0, Math.cos(sin.yaw + 1.2)), 2.4);
    laira.anim.play(still(POSES.rageHover, 0.3), 0.2);
    laira.anim.lookAt(() => sin.head(), 0.8);
    this.rrTwo(sin.holder.position.clone(), lTo.clone(), 7, 1.2, sp.foot, 48);
    audio.growl?.(1.0, 1.8);
    this.say('lairaRr1', { skip: false }).catch(console.warn);
    // a Sinestro Corpsman throws him his ring; it's on his hand as she comes
    const sc = bl.scs[1] ?? bl.scs[0];
    const ring = (bl.sinRing ??= (() => { const r = createRing(); fearRing(r); return r; })());
    ring.removeFromParent();
    bl.lake.scene.add(ring);
    ring.scale.setScalar(2.2);
    const r0 = (sc?.pos ?? V(LAKE.x, 14, LAKE.z)).clone();
    sin.anim.reach('R', () => sin.rig.bonePosition('upperArm_R', V(0, 0, 0)).add(V(0, 0.55, 0.2)), { rate: 6 });
    sin.anim.lookAt(() => ring.position, 0.7);
    await tween(1.1, (k) => {
      ring.position.lerpVectors(r0, sin.rig.bonePosition('hand_R', _a), ease.in(k)).y += Math.sin(k * Math.PI) * 3;
      ring.rotation.y += 0.3;
      laira.holder.position.lerpVectors(lFrom, lTo, ease.inOut(k)).y += laira.hips;
    }, ease.linear);
    ring.removeFromParent();
    this.attachRing(ring, sin.rig);
    sin.rig.su.uEyeGlow.value = 1.0;
    // the blade out of it; her into it
    sin.anim.lookAt(() => laira.head(), 0.8);
    sin.anim.reach('R', () => { const s0 = sin.rig.bonePosition('upperArm_R', V(0, 0, 0)); return s0.addScaledVector(_b.subVectors(laira.rig.bonePosition('chest', _h), s0).normalize(), 0.6); }, { rate: 8 });
    const blade = bl.blade, hand = () => sin.rig.bonePosition('hand_R', V(0, 0, 0));
    const keep = onFrame(() => { const h = hand(); blade.position.copy(h); blade.quaternion.setFromUnitVectors(V(0, 1, 0), laira.rig.bonePosition('chest', _a).sub(h).normalize()); });
    blade.visible = true;
    blade.userData.set?.('uForm', 1);
    audio.constructForm?.(0.5);
    const l1 = laira.holder.position.clone(), l2 = sin.holder.position.clone().addScaledVector(_a.subVectors(laira.holder.position, sin.holder.position).setY(0).normalize(), 1.3).setY(sin.holder.position.y);
    // (the two of them side on, Hal out of the line)
    this.rrTwo(sin.holder.position.clone().setY(sin.holder.position.y - sin.hips), l2.clone().setY(l2.y - sin.hips), 4.2, 1.5, sp.foot, 44);
    await tween(0.35, (k) => laira.holder.position.lerpVectors(l1, l2, ease.in(k)), ease.linear);
    audio.punch?.();
    audio.impact?.(1.0);
    g.uFlashColor.value.setRGB(1.5, 1.1, 0.2);
    g.uFlash.value = 0.14;
    tween(0.6, (k) => (g.uFlash.value = 0.14 * (1 - k)));
    laira.anim.lookAt(null);
    await wait(0.9);
    await this.blSay(sin, 'sinRr2');
    keep();
    blade.visible = false;
    sin.anim.reach('R', null);
    // she falls back onto the rock
    const fallAt = l2.clone(), ground = bloodGround(fallAt.x, fallAt.z);
    laira.holder.rotation.order = 'YXZ';
    laira.anim.play(still(POSES.lieBack, 0.5), 0.6);
    await tween(0.8, (k) => { laira.holder.position.set(fallAt.x, ground + laira.hips + (0.25 - laira.hips) * k * k, fallAt.z); laira.holder.rotation.set(-1.5 * k * k, laira.yaw, 0, 'YXZ'); }, ease.linear);
    laira.rig.setRed?.(0.25);
    audio.impact?.(0.5);
    // Hal at her
    const kneel = fallAt.clone().add(V(Math.cos(laira.yaw) * 0.9, 0, -Math.sin(laira.yaw) * 0.9));
    kneel.y = bloodGround(kneel.x, kneel.z);
    player.place(kneel, yawTo(kneel, fallAt));
    player.autoAnim = false;
    player.animator.play(still(POSES.kneel, 0.6), 0.4);
    player.lookAt(() => laira.head(), 0.8);
    this.rrTwo(kneel, fallAt, 3.2, 0.3, sp.foot, 40);
    await this.say('halRr5', { skip: false });
    await wait(1.2);
    bl.lairaAt = fallAt;
  },

  // ---- 4. Her ring: his rage. A Red Lantern, after Sinestro over the lake (played)
  async rrRed(bl) {
    const { ui, director, player, powers, audio, engine } = this, g = engine.gradeUniforms, sin = bl.sin, laira = bl.laira;
    // the ring off her hand, up, round him, onto his left
    const rr = (bl.rr ??= redRing(createRing()));
    const hand = laira.rig.bones.hand_R;
    const r0 = laira.rig.bonePosition('hand_R', V(0, 0, 0));
    for (const c of hand.children.slice()) if (c.userData?.materials) c.visible = false; // (her own ring, taken off her)
    rr.removeFromParent();
    bl.lake.scene.add(rr);
    rr.scale.setScalar(2.2);
    rr.position.copy(r0);
    director.cut(r0.clone().add(V(1.6, 0.9, 1.8)), r0.clone().add(V(0, 0.9, 0)), 38);
    audio.ringChime?.();
    await tween(1.4, (k) => { rr.position.copy(r0).y += 1.4 * ease.out(k); rr.rotation.y += 0.12; }, ease.linear);
    await this.say('rringRr1');
    let ang = 0;
    const orbit = tween(2.0, (k) => {
      ang += 0.14;
      const c = player.rig.bonePosition('hand_L', _a), r = 1.2 * (1 - k) + 0.05;
      rr.position.set(c.x + Math.cos(ang) * r, c.y + 0.3 * (1 - k), c.z + Math.sin(ang) * r);
      rr.rotation.y += 0.2;
      if (Math.random() < 0.5) bl.rsparks.emit(2, (q, v) => { q[0] = rr.position.x; q[1] = rr.position.y; q[2] = rr.position.z; v[0] = (Math.random() - 0.5) * 0.4; v[1] = Math.random() * 0.4; v[2] = (Math.random() - 0.5) * 0.4; }, { life: 0.8, size: [0.08, 0.01], color: [[2.4, 0.15, 0.05, 1], [0.5, 0.02, 0.01, 0]] });
    }, ease.linear);
    director.cut(player.rig.bonePosition('head', V(0, 0, 0)).add(V(1.4, -0.4, 1.2)), player.rig.bonePosition('chest', V(0, 0, 0)), 36);
    await this.say('rringRr2');
    await orbit;
    rr.removeFromParent();
    this.rrRingLeft(rr, player.rig);
    // the red up through him, the green ring gone dark
    audio.growl?.(1.4, 1.5);
    g.uFlashColor.value.setRGB(1.6, 0.12, 0.05);
    player.animator.play(still(POSES.rageHover, 0.4), 0.5);
    player.lookAt(null);
    const hd = () => player.rig.bonePosition('head', _h);
    director.cut(hd().clone().add(V(0.9, -0.15, 1.3)), hd().clone(), 32);
    await tween(2.2, (k) => { this.rrRage(k); g.uFlash.value = 0.1 * k; }, ease.inOut);
    this.ringSay('ringRr1');
    await this.say('halRr6', { skip: false });
    // played: after Sinestro, who's away over the lake; the red over everything; no constructs (rage has none)
    sin.fly(true);
    sin.mode = 'script';
    sin.anim.lookAt(null);
    const s0 = sin.holder.position.clone();
    // (a wide loop over the lake's far side from the spit, high: a chase, not a step)
    const far = V(LAKE.x, 0, LAKE.z).addScaledVector(_b.subVectors(V(LAKE.x, 0, LAKE.z), s0).setY(0).normalize(), 14).clone();
    const sPath = (t) => V(far.x + Math.sin(t * 0.42) * 20, 13 + Math.sin(t * 0.8) * 4, far.z + Math.cos(t * 0.42) * 16);
    let st = 0;
    const flee = onFrame((dt) => {
      st += dt;
      const want = sPath(st + 2), k = Math.min(1, st / 2);
      const p = _a.lerpVectors(s0, want, k);
      const prev = sin.holder.position.clone();
      sin.holder.position.copy(p).y += sin.hips * (1 - k);
      sin.holder.rotation.set(1.0, yawTo(prev, sin.holder.position), 0, 'YXZ');
    });
    // (him away over the lake, from behind Hal)
    const behind = () => _b.copy(player.position).addScaledVector(_a.subVectors(player.position, sin.holder.position).setY(0).normalize(), 3.2).add(V(0, 2.2, 0));
    director.cut(behind().clone(), sin.holder.position.clone(), 50);
    const watchHim = onFrame(() => director.look.lerp(_a.copy(sin.holder.position).add(V(0, 1, 0)), 0.15));
    await wait(2.4);
    watchHim();
    Object.assign(powers.enabled, { constructs: false, flight: true });
    player.autoAnim = true;
    player.animator.play(player.loco, 0.3);
    const holdRed = onFrame(() => (g.uFlash.value = 0.08));
    powers.markerTarget = { pos: sin.holder.position, label: 'Sinestro' };
    this.giveControl('Sinestro');
    wait(1.5).then(() => this.bark('halRr7')).catch(console.warn);
    let t = 0;
    const clock = onFrame((dt) => (t += dt));
    await waitFor(() => t > 30 || (t > 1 && player.position.distanceTo(sin.holder.position) < 7));
    clock();
    powers.markerTarget = null;
    this.takeControl();
    flee();
    bl.redHold = holdRed;
  },

  // ---- 5. Walker between them; his own ring on Hal's hand; the green woken by it, the red burned off; the blue light
  // through the Sinestro Corps; both Corps away
  async rrHope(bl) {
    const { director, player, powers, audio, engine } = this, g = engine.gradeUniforms, sin = bl.sin, w = bl.walker, atro = bl.atro;
    const hold = this.sgHold(POSES.rageHover, 0.3);
    const hp = player.object.position.clone();
    // (him 6 m off along the way he was from Hal: the direction worked out before he's moved)
    const toSin = _a.subVectors(sin.holder.position, hp).normalize().clone();
    if (toSin.lengthSq() < 0.5) toSin.set(Math.sin(player.object.rotation.y), 0, Math.cos(player.object.rotation.y));
    sin.holder.position.copy(hp).addScaledVector(toSin, 6);
    sin.holder.rotation.set(0, yawTo(sin.holder.position, hp), 0, 'YXZ');
    sin.anim.play(still(POSES.hover, 0.4), 0.3);
    sin.anim.lookAt(() => player.rig.bonePosition('head', _a), 0.6);
    // Walker between them, his light up
    const wAt = hp.clone().lerp(sin.holder.position, 0.45);
    w.holder.visible = true;
    w.mode = 'script';
    w.fly(false);
    w.anim.play(still(POSES.hover, 0.4), 0.2);
    w.holder.position.copy(wAt);
    w.yaw = yawTo(wAt, hp);
    w.holder.rotation.set(0, w.yaw, 0, 'YXZ');
    w.glow = 1.6;
    player.object.rotation.set(0, yawTo(hp, wAt), 0);
    player.lookAt(() => w.head(), 0.7);
    w.anim.lookAt(() => player.rig.bonePosition('head', _a), 0.6);
    audio.ringChime?.();
    this.rrTwo(hp, wAt, 4.6, 1.2, sin.holder.position, 42);
    await this.say('halRr8', { skip: false });
    await this.qwClose(w, 1.2, 1);
    await this.blSay(w, 'walkerRr3');
    // his ring off his hand, onto Hal's
    const ring = bl.walkerRing;
    const wHand = () => w.rig.bonePosition('hand_R', V(0, 0, 0)), hHand = () => player.rig.bonePosition('hand_R', V(0, 0, 0));
    w.anim.reach('R', () => wHand().lerp(hHand(), 0.5), { rate: 4 });
    player.animator.reach('R', () => hHand().lerp(wHand(), 0.5), { rate: 4 });
    await wait(0.9);
    this.rrTwo(hHand(), wHand(), 1.5, 0, sin.holder.position, 34);
    ring.removeFromParent();
    // (onto Hal's right hand, beside the green: a little further down his finger)
    this.attachRing(ring, player.rig);
    ring.position.multiplyScalar(0.8);
    await this.blSay(w, 'walkerRr4');
    w.anim.reach('R', null);
    player.animator.reach('R', null);
    w.glow = 0.4;
    // the green and the blue together: the red ring can't hold
    audio.constructForm?.(1.4);
    g.uFlashColor.value.setRGB(0.45, 1.2, 1.0);
    bl.redHold?.();
    this.halClose(1.6, 1);
    await tween(1.8, (k) => { this.rrRage(1 - k); g.uFlash.value = 0.12 * (1 - k) + 0.12 * Math.sin(k * Math.PI); this.rmDim?.(this.suit, 1 + 0.6 * k); }, ease.inOut);
    // the red ring bursts off his hand
    const rr = bl.rr, at = player.rig.bonePosition('hand_L', V(0, 0, 0));
    rr.visible = false;
    audio.impact?.(1.4);
    audio.shatter?.();
    bl.rsparks.emit(200, (q, v) => { const a = Math.random() * 6.28, e = Math.random() * 2 - 1, r = Math.sqrt(1 - e * e); q[0] = at.x; q[1] = at.y; q[2] = at.z; v[0] = Math.cos(a) * r * 5; v[1] = e * 5; v[2] = Math.sin(a) * r * 5; }, { life: 1.2, size: [0.1, 0.01], color: [[2.6, 0.2, 0.06, 1], [0.6, 0.02, 0.01, 0]] });
    g.uFlash.value = 0.3;
    await tween(0.8, (k) => (g.uFlash.value = 0.3 * (1 - k)), ease.out);
    this.ringSay('ringRr2');
    player.animator.play(still(POSES.hover, 0.4), 0.4);
    // the blue light out of him, through the Sinestro Corps
    const wave = bl.wave;
    wave.visible = true;
    wave.position.copy(player.rig.bonePosition('chest', V(0, 0, 0)));
    audio.explosion?.(0.6);
    director.cut(hp.clone().add(V(10, 6, 12)), hp.clone().add(V(0, 2, 0)), 54);
    await tween(1.6, (k) => { wave.scale.setScalar(1 + 60 * ease.out(k)); wave.userData.set?.('uOpacity', 0.6 * (1 - k)); }, ease.linear);
    wave.visible = false;
    // drained, they run: into their rifts, and Sinestro with them
    for (const m of bl.scs) if (m.alive) { m.mode = 'hold'; const p0 = m.pos.clone(), p1 = p0.clone().add(V(0, 30, -10)); tween(2.2, (k) => m.place(_a.lerpVectors(p0, p1, ease.in(k)), m.yaw)).then(() => { m.holder.visible = false; }); }
    sin.fly(true);
    const s1 = sin.holder.position.clone(), s2 = V(LAKE.x - 12, 34, LAKE.z - 10);
    sin.anim.lookAt(() => player.rig.bonePosition('head', _a), 0.5);
    await this.qwClose(sin, 1.0, 1);
    await this.blSay(sin, 'sinRr3');
    audio.whoosh?.(1.2, 0.6);
    tween(2.2, (k) => { sin.holder.position.lerpVectors(s1, s2, ease.in(k)); sin.holder.rotation.set(1.0, yawTo(s1, s2), 0, 'YXZ'); }, ease.linear).then(() => (sin.holder.visible = false));
    for (const r of bl.rifts ?? []) wait(2.6).then(() => r.close?.());
    // Atrocitus, and his Corps off the lake
    this.blAtroShot(2.8, 1, 38);
    atro.anim.lookAt(() => player.rig.bonePosition('head', _a), 0.6);
    await this.sayAs(atro.rig, 'atroRr2');
    for (const m of bl.perched) if (m.alive) { m.mode = 'hold'; const p0 = m.pos.clone(), p1 = p0.clone().add(V(0, 40, -80)); tween(2.6, (k) => m.place(_a.lerpVectors(p0, p1, ease.in(k)), m.yaw)).then(() => (m.holder.visible = false)); }
    const a0 = atro.holder.position.clone(), a1 = a0.clone().add(V(0, 50, -90));
    atro.state.k = 1;
    atro.glow.material.opacity = 0.8;
    audio.whoosh?.(1.4, 0.8);
    await tween(2.4, (k) => { atro.holder.position.lerpVectors(a0, a1, ease.in(k)); atro.pivot.rotation.x = 1.2 * Math.min(1, k * 2); atro.holder.rotation.y = yawTo(a0, a1); }, ease.linear);
    atro.holder.visible = false;
    bl.skyFight?.();
    bl.wall.visible = false;
    if (bl.warth) { bl.warth.body.hold?.('R', false); bl.warth.anim.reach('R', null); } // (his arm held up his wall till now)
    hold.release(V(0, 0, 0));
    this.touchDown?.();
  },

  // ---- 6. On the shore after: the blue ring won't come off; Walker without one; Warth
  async rrEnd(bl) {
    const { ui, director, player, engine } = this, w = bl.walker, wa = bl.warth, g = engine.gradeUniforms;
    g.uFlash.value = 0;
    await ui.fade(1, 0.6);
    // (back along the spit from where she fell, toward the shore: by her, off its end, the three of them stood knee deep
    // in the blood, or round Sinestro's empty post)
    const sp = bl.lake.sinestroPost, toShore = V(SPIT_ROOT.x - sp.foot.x, 0, SPIT_ROOT.z - sp.foot.z).normalize();
    const at = this.blDry(sp.foot.clone().addScaledVector(toShore, 6));
    player.place(at, yawTo(at, bl.lairaAt));
    player.autoAnim = true;
    player.animator.play(player.loco, 0);
    // (Walker and Warth round him: the first of their places that's out of the blood and clear of the others)
    const clearOf = (p) => bloodGround(p.x, p.z) > LAKE.y + 0.25 && bl.lake.posts.every((q) => Math.hypot(q.foot.x - p.x, q.foot.z - p.z) > 2.2);
    const spot = (offs, taken) => offs.map((o) => at.clone().add(o)).find((p) => clearOf(p) && taken.every((q) => q.distanceTo(p) > 1.8)) ?? this.blDry(at.clone().add(offs[0]));
    const wAt = spot([V(2.2, 0, 1.4), V(-2.2, 0, 1.4), V(2.2, 0, -1.4), V(-2.2, 0, -1.4), V(0, 0, 2.6)], [at]);
    const waAt = spot([V(-2.6, 0, 1.8), V(2.6, 0, 1.8), V(-2.6, 0, -1.8), V(2.6, 0, -1.8), V(0, 0, -3)], [at, wAt]);
    for (const [c, p] of [[w, wAt], [wa, waAt]]) {
      if (!c) continue;
      p.y = bloodGround(p.x, p.z);
      c.flying = true; c.fly(false); c.mode = 'stand';
      for (const side of ['L', 'R']) { c.body.hold?.(side, false); c.anim.reach(side, null); } // (whatever their hands held is put down: Warth's still pointed at his wall)
      c.place(p, yawTo(p, at)); c.yaw = yawTo(p, at);
      c.anim.lookAt(() => player.rig.bonePosition('head', _a), 0.5);
      c.glow = 0;
    }
    // (the three of them, from wherever Sinestro's empty post and the trees aren't in the way)
    const seen = [at.clone().add(V(0, 1.4, 0)), wAt.clone().add(V(0, 1.4, 0)), waAt.clone().add(V(0, 1.7, 0))];
    const round = [[-6, 7], [6, 7], [-7, -5], [7, -5], [0, 8.5], [0, -8.5]].map(([x, z]) => at.clone().add(V(x, 2.4, z))).filter((p) => [at, wAt, waAt].every((q) => Math.hypot(q.x - p.x, q.z - p.z) > 2.2)); // (not over a shoulder of theirs)
    director.cut(this.blShot(round.length ? round : [at.clone().add(V(0, 2.4, 8.5))], seen), at.clone().lerp(bl.lairaAt, 0.5).add(V(0, 0.8, 0)), 42);
    await ui.fade(0, 0.8);
    await this.say('halRr9');
    // the ring at his hand: it won't come off
    player.animator.reach('L', () => player.rig.bonePosition('hand_R', V(0, 0, 0)).add(V(0, 0.02, 0.05)), { rate: 4 });
    this.halClose(1.3, 1);
    await wait(1.0);
    await this.say('halRr10');
    player.animator.reach('L', null);
    player.lookAt(() => w.head(), 0.6);
    await this.qwClose(w, 1.1, 1);
    await this.blSay(w, 'walkerRr5');
    if (wa) { await this.qwClose(wa, 1.1, -1); await this.blSay(wa, 'warthRr2'); }
    await this.halClose(1.0, 1);
    await this.say('halRr11');
    await this.qwClose(w, 1.0, -1);
    await this.blSay(w, 'walkerRr6');
    await ui.fade(1, 1.6);
    this.blActive = false;
    // (on to Odym and the blue ring: story/Hope.js)
  },
};
void flight; void rageFlight;
