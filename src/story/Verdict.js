import * as THREE from 'three';
import { wait, waitFor, tween, ease, onFrame } from '../engine/Time.js';
import { Physics } from '../engine/Physics.js';
import { createRing, createLaira, createCorpsman } from '../characters/Characters.js';
import { still, makePose, POSES } from '../characters/Poses.js';
import { constructMesh } from '../powers/Constructs.js';
import { Particles } from '../fx/Particles.js';
import { glowTexture } from '../fx/Textures.js';
import { spewStream } from '../enemies/FearCorps.js';
import { redRing } from './Exile.js';
import { Space } from '../scenes/Space.js';
import { HALL, HALL_PILLARS } from '../scenes/Hall.js';
import { LAIRA_STANCES } from './Remnants.js';

// Part Nine, the third chapter: the verdict (`verdict`), mixed into the part's story (story/Rage.js). The comics' (Green
// Lantern vol. 4 #27-28): Laira tried by the Guardians for killing Amon Sur, found guilty and stripped of her ring; sent
// home to Jayd with Hannu; a red ring attacks their ship and chooses her. Ours: Hal there and his choice to speak for her,
// Kilowog's word, her word to Hal (the thread from `laws`: "Will you?"), the way home as a bubble of Hannu's light (the
// game's prisoners travel in the Corps' light, as Sinestro's cage does), the words.
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const yawTo = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
// the Hall: Hal where the Corps stood for the laws; Laira on the floor before the eldest, in a column of the Corps' light
const ELDER_AT = V(HALL_PILLARS[3].x, HALL.y, HALL_PILLARS[3].z);
const HAL_AT = V(HALL.x + 2.2, HALL.y, HALL.z + 6.2), LAIRA_AT = V(HALL.x - 0.2, HALL.y, HALL.z + 3.4);
const RED = new THREE.Color(1.5, 0.08, 0.03);
const _a = V(0, 0, 0), _h = V(0, 0, 0);
// Laira's own: in the bubble, floating with her arms in at her sides and bent a little (`float`'s, held out from her,
// read as a scan's A-pose); turned red, the Reds' hunch eased (with her head lifted out of `rageHover`'s, her throat
// stretched long in the close on her face)
const LAIRA_FLOAT = makePose({
  sx: -0.05, cx: -0.1, nx: -0.04, kx: -0.12,
  aL: [0.3, -0.92, 0.22], eL: 0.6, aR: [-0.28, -0.93, 0.2], eR: 0.5,
  lLx: -0.12, kL: 0.35, lRx: 0.12, kR: 0.55, fL: 0.6, fR: 0.6,
});
const LAIRA_RAGE = makePose({
  sx: 0.1, cx: 0.08, nx: -0.1, kx: -0.04,
  aL: [0.34, -0.5, 0.8], eL: 1.05, wL: 0.45, aR: [-0.3, -0.56, 0.78], eR: 0.95, wR: 0.4,
  lLx: -0.52, kL: 0.95, lRx: -0.3, kR: 1.1, lLz: 0.06, lRz: -0.06, fL: 0.45, fR: 0.5,
});

// Open space between Oa and Jayd: the galaxy's band (Space's backdrop, built on its own as scenes/Lane.js does), dust
// streaming past for the speed, no ground.
class Deep {
  constructor({ engine }) {
    this.engine = engine;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0);
    this.physics = new Physics();
    this.physics.world.gravity = { x: 0, y: 0, z: 0 };
    this.interactables = [];
    this.updaters = [];
    this.time = { value: 0 };
  }

  build() {
    const s = this.scene;
    s.userData.exposure = 1.0;
    s.userData.near = 0.05;
    s.userData.far = 4000;
    s.environment = this.engine.envMap;
    s.environmentIntensity = 0.18;
    const before = s.children.length;
    Space.prototype.buildBackdrop.call(this);
    this.sky = s.children[before];
    // a far white star their way, and the band's cool light behind
    this.key = new THREE.DirectionalLight(0xfff2e0, 1.9);
    this.key.position.set(-60, 40, -100);
    this.fill = new THREE.HemisphereLight(0x2a3250, 0x0a0806, 0.5);
    s.add(this.key, this.key.target, this.fill);
    const star = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,250,240,1)', 'rgba(255,230,200,0.25)'), color: new THREE.Color(1.6, 1.5, 1.4), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
    star.position.set(-600, 400, -1000);
    star.scale.setScalar(60);
    s.add(star);
    // dust motes round the camera, streaming past (they're going -Z)
    const n = 900, geo = new THREE.BufferGeometry();
    this.dustPos = new Float32Array(n * 3).map(() => (Math.random() - 0.5) * 70);
    geo.setAttribute('position', new THREE.BufferAttribute(this.dustPos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.boundingSphere = new THREE.Sphere(V(0, 0, 0), 1e5);
    this.dust = new THREE.Points(geo, new THREE.PointsMaterial({ color: new THREE.Color(0.6, 0.62, 0.66), size: 0.06, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.dust.frustumCulled = false;
    s.add(this.dust);
    this.speed = 26;
    return this;
  }

  airBounds() { return { ground: () => -1e5, floor: () => -1e5, canLand: () => false, center: V(0, 0, 0), radius: 1e5, ceiling: 1e5 }; }

  update(dt, t, camera) {
    this.physics.step(dt);
    this.time.value = t;
    this.sky.position.copy(camera.position);
    const p = this.dustPos, c = camera.position;
    for (let i = 0; i < p.length; i += 3) {
      p[i + 2] += this.speed * dt;
      for (let k = 0; k < 3; k++) { const rel = p[i + k] - c.getComponent(k); if (rel > 35) p[i + k] -= 70; else if (rel < -35) p[i + k] += 70; }
    }
    this.dust.geometry.attributes.position.needsUpdate = true;
    for (const u of this.updaters) u(dt, t);
  }

  dispose() { this.physics.dispose(); }
}

export const VerdictChapter = {
  // ---- the set: Oa's Hall with the Corps in it (story/Fear.js), Laira there in her column of light; the way home
  async buildVerdict(stage) {
    stage('oa', 0);
    this.oaForCorps();
    stage('oa', 0.6);
    this.vdFor();
    stage('oa', 1);
    await this.warmUp(this.oa.scene, null, [this.oa.scene], (k) => stage('shaders', k * 0.7));
    await this.warmUp(this.vd.deep.scene, null, [this.vd.deep.scene], (k) => stage('shaders', 0.7 + k * 0.3));
  },

  vdFor() {
    if (this.vd) return this.vd;
    const ch = this.assets.characters, oa = this.oa, engine = this.engine;
    const vd = (this.vd = {});
    // Laira in the Hall, her ring on her hand
    const lrig = createLaira(ch.laira);
    const lring = createRing();
    this.attachRing(lring, lrig);
    const laira = this.companion(oa, lrig, { spread: 0, adduct: 0.14, look: 0.8, stances: LAIRA_STANCES, groundStance: true, active: () => this.vdActive });
    laira.mode = 'stand';
    laira.holder.visible = false;
    vd.laira = laira;
    vd.lring = lring;
    // the column of light she stands in
    const col = constructMesh(new THREE.CylinderGeometry(0.95, 0.95, 2.6, 40, 1, true).translate(0, 1.3, 0), { uPattern: 1, uScale: 0.55, outline: 0.012 }); // (big cells: fewer lines across her face)
    col.userData.set('uOpacity', 0.32);
    col.visible = false;
    oa.scene.add(col);
    vd.column = col;
    oa.updaters.push(() => { if (this.vdActive) col.userData.set('uTime', engine.time); });
    // the way home: Hannu (one of the Corps from Abin Sur's scan, made big and stone-grey: Ovacron Six's), Laira in his
    // bubble, and what comes for her
    const deep = (vd.deep = new Deep({ engine }).build());
    const hrig = createCorpsman(ch.abin, { seed: 77 });
    hrig.su.uSkin.value.setRGB(0.42, 0.4, 0.38);
    hrig.su.uSkinLum.value = 0.28;
    hrig.root.scale.multiplyScalar(1.16);
    const hring = createRing();
    this.attachRing(hring, hrig);
    const hannu = this.companion(deep, hrig, { spread: 0.1, look: 0.7, groundStance: true, active: () => this.vdDeep });
    hannu.mode = 'script';
    hannu.anim.play(still(POSES.flyFast, 0.3), 0);
    hannu.flying = true;
    vd.hannu = hannu;
    const drig = createLaira(ch.laira, { grey: 1 });
    const dl = this.companion(deep, drig, { spread: 0, adduct: 0.14, look: 0.8, stances: LAIRA_STANCES, groundStance: true, active: () => this.vdDeep });
    dl.mode = 'script';
    dl.anim.play(still(LAIRA_FLOAT, 0.4), 0);
    vd.dl = dl;
    const bubble = constructMesh(new THREE.SphereGeometry(1.4, 40, 24), { uPattern: 1, uScale: 0.25, outline: 0.016 });
    bubble.userData.set('uOpacity', 0.45);
    deep.scene.add(bubble);
    vd.bubble = bubble;
    // the red ring: its light on the way in, its stream when she spews
    const rring = redRing(createRing());
    rring.visible = false;
    deep.scene.add(rring);
    vd.rring = rring;
    vd.glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,240,230,1)', 'rgba(255,40,20,0.4)'), color: new THREE.Color(2.2, 0.35, 0.2), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    vd.glow.visible = false;
    deep.scene.add(vd.glow);
    vd.redLight = new THREE.PointLight(0xff2810, 0, 14, 2);
    deep.scene.add(vd.redLight);
    vd.stream = spewStream();
    deep.scene.add(vd.stream);
    vd.sparks = new Particles(1200, { drag: 0.5 });
    deep.scene.add(vd.sparks.points);
    deep.updaters.push((dt, t) => {
      if (!this.vdDeep) return;
      bubble.userData.set('uTime', engine.time);
      vd.sparks.update(dt, t, engine.camera, engine.renderer);
    });
    return vd;
  },

  // ---- the chapter
  async verdict() {
    const { ui } = this;
    this.takeControl();
    ui.objective(null);
    ui.clock(this.save.info('verdict').clock);
    if (!this.vd) {
      ui.loadStart('Part Nine · The verdict', [['oa', 'Building Oa and the Hall', 3], ['shaders', 'Getting the light right', 3]]);
      await this.buildVerdict((k, x) => ui.loadStage(k, x));
    }
    const vd = this.vd;
    await this.vdTrial(vd);
    await this.vdHome(vd);
  },

  // The Hall: the charge, Kilowog's word, Hal's (or not), the verdict, her ring, her word to Hal
  async vdTrial(vd) {
    const { ui, director, audio, player, powers } = this, oa = this.oa;
    const elder = this.elder, gs = this.guardians, laira = vd.laira, kw = this.kilowog;
    this.enterOa(HAL_AT, yawTo(HAL_AT, ELDER_AT));
    Object.assign(powers.enabled, { hud: false, constructs: false, flight: false });
    this.hud.show(false);
    this.hallActive = true;
    this.corpsActive = true;
    this.vdActive = true;
    this.corpsSettle();
    this.standDown();
    player.place(HAL_AT, yawTo(HAL_AT, ELDER_AT));
    if (player.rig !== this.suit) this.putOnSuit();
    // (Ganthet is gone: his pillar dark, as the laws left it)
    if (gs[4]) gs[4].root.visible = false;
    this.lwPillarOut?.(4, 0.01);
    laira.holder.visible = true;
    laira.place(LAIRA_AT, yawTo(LAIRA_AT, ELDER_AT));
    laira.anim.play(laira.loco, 0);
    laira.loco.speed = 0;
    vd.column.position.copy(LAIRA_AT);
    vd.column.visible = true;
    const elderHead = this.elderHead(), halHead = this.headOf(player.rig), lairaHead = () => laira.head();
    for (const g of gs) g.anim.lookAt(lairaHead, 0.45);
    elder.anim.lookAt(lairaHead, 0.45);
    this.corpsLook(lairaHead);
    player.lookAt(lairaHead, 0.7);
    this.kwAnim.lookAt(lairaHead, 0.5);
    this.katma?.anim.lookAt(lairaHead, 0.6);
    laira.anim.lookAt(elderHead, 0.6);
    const choir = audio.pad([82.4, 123.5, 164.8], 0, { cutoff: 700, fadeIn: 3 });
    choir.level(0.045, 3);
    ui.clock('OA · THE HALL OF THE GUARDIANS');
    // from high behind the Corps: her alone on the floor in her column of light, the five pillars over her
    director.cut(HALL.clone().add(V(-4, 12, 24)), LAIRA_AT.clone().add(V(0, 3, -4)), 46);
    director.move(HALL.clone().add(V(-2.8, 10.5, 20)), LAIRA_AT.clone().add(V(0, 3.4, -5)), 7, ease.inOut, 44);
    ui.loadEnd?.();
    await ui.fade(0, 1.8);
    await wait(1.2);
    await this.gClose(elder, 1.8);
    await this.gSay('gVd1', elder);
    await this.gClose(gs[1], 1.3, 0.4);
    await this.gSay('gVd2', gs[1]);
    await this.qwClose(laira, 1.3, 1);
    await this.perform(laira.body, 'lairaVd1', [['children', () => laira.anim.gesture?.('chin', 1, 0.4)]]);
    await this.gClose(gs[5], 1.3, -0.4);
    await this.gSay('gVd3', gs[5]);
    // Kilowog, from the floor
    this.kwAnim.lookAt(elderHead, 0.5);
    await this.kwShot(1.1);
    await this.perform(this.kw, 'kwVd1', [['best', 'chest']]);
    await this.gClose(elder, 1.1, 0.2, 28);
    await this.gSay('gVd4', elder);
    // Hal: speak for her, or not
    player.lookAt(elderHead, 0.85);
    await this.halClose(1.0);
    const pick = await ui.choice('SPEAK FOR LAIRA?', ['The law you wrote', 'What she lost', 'Say nothing'], { numbers: true, kicker: 'The Hall of the Guardians', scrim: true, delay: 0.8 });
    this.vdSpoke = pick;
    if (pick === 0) {
      player.animator.gesture('beat', 0.6, 0.5);
      await this.say('halVd1a');
      for (const g of gs) g.anim.lookAt(halHead, 0.5);
      await this.gClose(gs[1], 1.0, 0.4);
      await this.gSay('gVd5a', gs[1]);
    } else if (pick === 1) {
      player.animator.gesture('beat', 0.6, 0.5);
      await this.say('halVd1b');
      for (const g of gs) g.anim.lookAt(halHead, 0.5);
      await this.gClose(gs[5], 1.0, -0.4);
      await this.gSay('gVd5b', gs[5]);
    } else {
      await this.say('halVd1c');
      this.kwAnim.lookAt(halHead, 0.5);
      await this.kwShot(1.0, -1);
      await this.perform(this.kw, 'kwVd2', [['Poozer', 'shake']]);
    }
    // the verdict
    for (const g of gs) g.anim.lookAt(lairaHead, 0.45);
    this.corpsLook(lairaHead);
    await this.gClose(elder, 1.2, -0.2, 27);
    elder.gu && (elder.gu.uHandL.value = 1);
    elder.bl.play?.('decree');
    await this.gSay('gVd6', elder, [['ring', () => elder.anim.gesture('nod', 1, 0.4)]]);
    // her ring off her hand and up to the eldest; her uniform's light out with it
    const ring = vd.lring, wp = ring.getWorldPosition(V(0, 0, 0)), to = elderHead().clone().add(V(0, -0.6, 0)).lerp(LAIRA_AT.clone().setY(HALL.y + 1.6), 0.15);
    ring.removeFromParent();
    oa.scene.add(ring);
    ring.position.copy(wp);
    ring.scale.setScalar(2.2);
    director.cut(laira.rig.bonePosition('hand_R', V(0, 0, 0)).add(V(0.5, 0.3, 0.9)), laira.rig.bonePosition('hand_R', V(0, 0, 0)), 34);
    audio.ringChime?.();
    await wait(0.6);
    this.ringSay?.('ringVd1');
    director.move(LAIRA_AT.clone().add(V(2.6, 1.4, 3.2)), LAIRA_AT.clone().add(V(-0.5, 2.4, -3)), 3.4, ease.inOut, 44);
    const r0 = ring.position.clone();
    const out = tween(3.2, (k) => {
      const e = ease.inOut(k);
      ring.position.lerpVectors(r0, to, e);
      ring.position.y += Math.sin(k * Math.PI) * 1.2;
      ring.rotation.y += 0.06;
      laira.rig.setGrey(Math.min(1, k * 1.3));
      vd.column.userData.set('uOpacity', 0.32 * (1 - k));
    }, ease.linear);
    await out;
    ring.visible = false;
    vd.column.visible = false;
    elder.gu && (elder.gu.uHandL.value = 0);
    // to Hal, on her way out
    laira.anim.lookAt(halHead, 0.6);
    player.lookAt(lairaHead, 0.75);
    laira.yaw = yawTo(LAIRA_AT, HAL_AT);
    laira.place(LAIRA_AT, laira.yaw);
    await this.qwClose(laira, 1.3, -1);
    await this.perform(laira.body, 'lairaVd2', [['knees', () => laira.anim.gesture?.('nod', 0.8, 0.4)]]);
    await this.halClose(1.0, 1);
    await this.say('halVd2');
    await this.gClose(elder, 1.0, 0, 28);
    await this.gSay('gVd7', elder);
    choir.stop(3);
    await ui.fade(1, 1.4);
    this.vdActive = false;
    this.hallActive = false;
  },

  // Home to Jayd in Hannu's light; the red ring out of the dark
  async vdHome(vd) {
    const { ui, director, audio, player, engine } = this, deep = vd.deep, hannu = vd.hannu, dl = vd.dl, bubble = vd.bubble;
    this.show(deep);
    this.world = 'space';
    this.vdDeep = true;
    this.playerActive = false;
    player.object.visible = false;
    ui.clock('SECTOR 112 · THE WAY HOME');
    this.ambience(audio.wind(0.015), audio.pad([49, 61.7, 73.4], 0.025, { cutoff: 360 }));
    // Hannu ahead, flying; the bubble on his light behind him, her in it
    const B = V(0, 0, 0);
    hannu.holder.position.set(0, 1.0 + hannu.hips, -7);
    hannu.holder.rotation.set(1.2, Math.PI, 0, 'YXZ');
    hannu.yaw = Math.PI;
    bubble.position.copy(B);
    bubble.visible = true;
    bubble.userData.set('uForm', 1);
    dl.holder.position.copy(B).add(V(0, dl.hips - 0.9, 0));
    dl.holder.rotation.set(0, Math.PI * 0.85, 0, 'YXZ');
    dl.yaw = Math.PI * 0.85;
    dl.anim.play(still(LAIRA_FLOAT, 0.4), 0);
    const tether = constructMesh(new THREE.CylinderGeometry(0.03, 0.03, 1, 6, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5), { uPattern: 0, outline: 0.006 });
    deep.scene.add(tether);
    const tie = onFrame(() => {
      if (!tether.visible) return;
      const h = hannu.rig.bonePosition('hand_R', V(0, 0, 0)), b = bubble.position.clone().add(V(0, 0.4, -1.3));
      tether.position.copy(h);
      tether.lookAt(b);
      tether.scale.set(1, 1, h.distanceTo(b));
      tether.userData.set?.('uTime', engine.time);
    });
    // the two of them from off to the side, the band of the galaxy behind
    director.cut(V(7, 2.2, 5), V(0, 0.4, -3), 42);
    director.move(V(6, 2.6, 2), V(0, 0.4, -3.5), 8, ease.inOut, 40);
    await ui.fade(0, 1.6);
    await wait(0.8);
    await this.sayAs(hannu.rig, 'hannuVd1');
    // her in it, close, from in front of her, inside it with her (from outside, its cells ran across her face: the wall
    // thinned too, for the edges)
    const front = (d, side, up = 0) => {
      const f = V(Math.sin(dl.yaw), 0, Math.cos(dl.yaw));
      return dl.head().clone().addScaledVector(f, d).add(V(f.z * side, up, -f.x * side));
    };
    director.cut(front(1.0, 0.25, 0.1), dl.head().clone().add(V(0, 0.02, 0)), 44);
    bubble.userData.set('uOpacity', 0.14);
    await this.perform(dl.body, 'lairaVd3');
    await wait(0.8);
    bubble.userData.set('uOpacity', 1);
    // a red light out of the dark behind them, coming fast
    const from = V(40, 18, 160), glow = vd.glow;
    glow.visible = true;
    glow.position.copy(from);
    glow.scale.setScalar(10);
    director.cut(V(3.5, 1.4, -11), V(10, 5, 60), 44);
    audio.riser?.(2, 0.2);
    await this.sayAs(hannu.rig, 'hannuVd2');
    const hit = B.clone();
    await tween(2.0, (k) => {
      glow.position.lerpVectors(from, hit, ease.in(k));
      glow.scale.setScalar(10 - 8.4 * k);
      vd.redLight.position.copy(glow.position);
      vd.redLight.intensity = 8 * k;
      director.look.lerp(_a.copy(glow.position), 0.1);
      vd.sparks.emit(4, (q, v) => { const s = glow.position; q[0] = s.x; q[1] = s.y; q[2] = s.z; v[0] = (Math.random() - 0.5) * 0.5; v[1] = (Math.random() - 0.5) * 0.5; v[2] = (Math.random() - 0.5) * 0.5; }, { life: 1.2, size: [0.3, 0.02], color: [[1.6, 0.16, 0.06, 1], [0.4, 0.02, 0.01, 0]] });
    }, ease.linear);
    // through the bubble: it breaks; Hannu thrown off his line
    tether.visible = false;
    audio.impact(1.4);
    audio.shatter?.();
    engine.gradeUniforms.uFlashColor.value.setRGB(1.6, 0.2, 0.1);
    engine.gradeUniforms.uFlash.value = 0.4;
    tween(0.8, (k) => (engine.gradeUniforms.uFlash.value = 0.4 * (1 - k)));
    vd.sparks.emit(260, (q, v) => { const a = Math.random() * 6.28, e = Math.random() * 2 - 1, r = Math.sqrt(1 - e * e); q[0] = B.x + Math.cos(a) * r * 1.4; q[1] = B.y + e * 1.4; q[2] = B.z + Math.sin(a) * r * 1.4; v[0] = Math.cos(a) * r * 4; v[1] = e * 4; v[2] = Math.sin(a) * r * 4; }, { life: 1.8, size: [0.12, 0.02], color: [[0.5, 2.4, 0.9, 1], [0.1, 0.5, 0.2, 0]] });
    tween(0.5, (k) => bubble.userData.set('uForm', 1 - k)).then(() => (bubble.visible = false));
    const h0 = hannu.holder.position.clone(), h1 = h0.clone().add(V(-6, 3, -10));
    tween(1.6, (k) => { hannu.holder.position.lerpVectors(h0, h1, ease.out(k)); hannu.holder.rotation.set(1.2 + k * 2.4, Math.PI + k * 0.8, k * 0.6, 'YXZ'); });
    // the ring round her, slowing, and onto her hand
    const ring = vd.rring;
    ring.visible = true;
    ring.scale.setScalar(2.4);
    director.cut(front(2.0, 0.9, 0.2), dl.head().clone().add(V(0, -0.2, 0)), 38);
    let ang = 0, r = 1.4;
    const orbit = tween(2.4, (k) => {
      ang += 0.12 + 0.05 * (1 - k);
      r = 1.4 * (1 - k) + 0.1;
      const c = dl.rig.bonePosition('hand_R', V(0, 0, 0));
      ring.position.set(c.x + Math.cos(ang) * r, c.y + Math.sin(ang * 0.5) * r * 0.4 + 0.2 * (1 - k), c.z + Math.sin(ang) * r);
      ring.rotation.y += 0.2;
      glow.position.copy(ring.position);
      glow.scale.setScalar(1.6 - 1.1 * k);
      vd.redLight.position.copy(ring.position);
    }, ease.linear);
    await this.say('rringVd1');
    await orbit;
    ring.removeFromParent();
    this.attachRing(ring, dl.rig);
    glow.visible = false;
    // the red up her; her head back
    audio.growl(1.4, 1.5);
    dl.anim.play(still(LAIRA_RAGE, 0.3), 0.6);
    // (its light in front of her and over her, not in her head: there it lit her chin, throat and shoulders from inside)
    const over = () => vd.redLight.position.copy(dl.head()).add(V(Math.sin(dl.yaw) * 0.9, 0.9, Math.cos(dl.yaw) * 0.9));
    over();
    const turning = tween(2.6, (k) => { dl.rig.setRed(k); vd.redLight.intensity = 2 + 3 * k; over(); });
    director.cut(front(1.4, -0.4, -0.05), dl.head().clone(), 30);
    await this.say('rringVd2');
    await turning;
    // Hannu back at her; she spews at him
    const h2 = V(-2, 2, -9);
    hannu.anim.play(still(POSES.hover, 0.4), 0.4);
    tween(1.0, (k) => { hannu.holder.position.lerpVectors(h1, h2.clone().add(V(0, hannu.hips, 0)), ease.inOut(k)); hannu.holder.rotation.set(0, yawTo(h2, B), 0, 'YXZ'); });
    hannu.yaw = yawTo(h2, B);
    // (over her right shoulder at him: the stream from her to him)
    dl.yaw = yawTo(B, h2);
    dl.holder.rotation.set(0, dl.yaw, 0, 'YXZ');
    director.cut(front(-2.8, -0.55, 0.5), dl.head().clone().lerp(h2.clone().add(V(0, 1.4, 0)), 0.2), 48);
    await this.sayAs(hannu.rig, 'hannuVd3');
    audio.spew(1.4, 0.55);
    const mouth = () => dl.head().clone().add(V(Math.sin(dl.yaw) * 0.12, -0.05, Math.cos(dl.yaw) * 0.12));
    const sp = vd.stream;
    await tween(1.4, (k) => {
      const m = mouth(), d = hannu.rig.bonePosition('chest', V(0, 0, 0)).sub(m).normalize();
      sp.visible = true;
      sp.userData.u.uTime.value = engine.time;
      sp.userData.u.uOpacity.value = Math.min(1, k * 4) * (1 - Math.max(0, k - 0.8) * 5);
      sp.userData.span(m, m.clone().addScaledVector(d, 11 * Math.min(1, k * 3)), engine.camera, 0.7);
    }, ease.linear);
    sp.visible = false;
    // away, red, toward Sector 666
    const l0 = dl.holder.position.clone(), l1 = l0.clone().add(V(-120, 60, 260));
    await this.say('rringVd3');
    audio.whoosh?.(1.8, 0.5);
    director.cut(V(6, 3, -14), l0.clone(), 46);
    await tween(2.4, (k) => {
      dl.holder.position.lerpVectors(l0, l1, k * k);
      vd.redLight.position.copy(dl.holder.position);
      director.look.lerp(_a.copy(dl.holder.position), 0.15);
      vd.sparks.emit(3, (q, v) => { const s = dl.holder.position; q[0] = s.x; q[1] = s.y; q[2] = s.z; v[0] = v[1] = v[2] = 0; }, { life: 1.6, size: [0.6, 0.05], color: [[1.6, 0.15, 0.06, 1], [0.4, 0.02, 0.01, 0]] });
    }, ease.linear);
    dl.holder.visible = false;
    vd.redLight.intensity = 0;
    // Hannu alone in the dark, calling it in
    director.cut(hannu.head().clone().add(V(1.2, -0.1, 1.6)), hannu.head().clone(), 34);
    await this.sayAs(hannu.rig, 'hannuVd4');
    tie();
    await ui.fade(1, 1.4);
    this.vdDeep = false;
    this.ambience();
    player.object.visible = true;
    this.playerActive = true;
  },
};
void waitFor; void RED; void _h;
