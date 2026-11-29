import * as THREE from 'three';
import { wait, waitFor, tween, ease, onFrame, clamp } from '../engine/Time.js';
import { BATTERY } from '../scenes/Oa.js';
import { Inside, START, WRECK } from '../scenes/Inside.js';
import { Parallax, loadParallax } from '../characters/Parallax.js';
import { TAKEN } from './Siege.js';
import { createHal, JAW } from '../characters/Characters.js';
import { createGuardian } from '../characters/Guardian.js';
import { Animator } from '../characters/Rig.js';
import { MocapClip } from '../characters/Mocap.js';
import { still, POSES, makePose, flight } from '../characters/Poses.js';
import { constructMesh, fearLight, shapeOf } from '../powers/Constructs.js';
import { loadProps, prop } from '../props/Props.js';
import { glowTexture } from '../fx/Textures.js';
import { Particles } from '../fx/Particles.js';

// Part Eight, chapter seven: inside (`parallax`), mixed into the part's story (story/Fear.js) as the siege is. (Ours,
// on the comics': Parallax works a Lantern through his fear, and Hal's is his father's death, Secret Origin's; Ganthet
// imprisons it, with Sayd in the war; the Sinestro Corps goes on to Earth. Ours: Part One's dream as Parallax keeps it,
// the walk to the crash under his father's jet thrown at him again and again, Part Six's answer said at the wreck,
// Kilowog catching him, Ganthet dragging it back into the lens alone.)
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const yawTo = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
const LENS_OUT = V(-BATTERY.x, 0, -BATTERY.z).normalize();
const LENS = BATTERY.clone().addScaledVector(LENS_OUT, 56);
// where it had him (Siege.js: thrown back 60 m from 23 m out, 8 m up), and where it forms again in front of him
const TAKEN_AT = LENS.clone().addScaledVector(LENS_OUT, 83).setY(LENS.y + 13);
// the boy's eyes at the fence (Part One's dream), his father by the jet
const BOY = V(0, 1.1, 0), DAD = V(-5, 0, -13);
// the jet's last flight: off the runway, round, and down beyond its far side where he can walk to it
const LAST_FLIGHT = [V(-40, 1.1, -34), V(10, 1.1, -34), V(60, 6, -38), V(105, 30, -62), V(112, 52, -118), V(70, 50, -150), V(30, 28, -108), WRECK.clone().add(V(0, 1, 0))];
const DIVE = { tell: 1.3, speed: 70, every: [4.2, 6.2], hit: 22, block: 4 };
const SLUMP = makePose({ sx: 0.25, cx: 0.18, nx: 0.45, kx: 0.2, aL: [0.15, -0.99, 0.05], eL: 0.2, aR: [-0.15, -0.99, 0.05], eR: 0.2, lLx: -0.2, kL: 0.5, lRx: 0.1, kR: 0.7, fL: 0.6, fR: 0.6 });
const _a = V(0, 0, 0), _b = V(0, 0, 0), _c = V(0, 0, 0), _h = V(0, 0, 0), _Z = V(0, 0, 1);

export const InsideChapter = {
  // ---- the set: the dream as Parallax keeps it, his father, Parallax over it, the jet it throws
  async buildInside(stage) {
    stage('props', 0);
    await loadProps(['f104'], (k) => stage('props', k * 0.5));
    await loadParallax();
    stage('props', 1);
    stage('dream', 0);
    const d = this.insideFor();
    stage('dream', 1);
    if (!this.sg) { stage('oa', 0); await this.buildSiege((k, x) => (k === 'shaders' ? null : stage('oa', x))); stage('oa', 1); }
    await this.warmUp(d.scene, null, [d.scene], (k) => stage('shaders', k));
  },

  insideFor() {
    if (this.inside) return this.inside;
    const d = (this.inside = new Inside(this).build());
    // his father, as Part One has him (the same scan in the memory's tint), by the jet
    const dad = (this.inDad = createHal(this.assets.characters.casual, { roughMin: 0.62, jaw: JAW.casual }));
    dad.u.uTint.value.setRGB(0.95, 0.9, 0.78);
    dad.root.position.copy(DAD);
    dad.root.rotation.y = 0.37;
    d.scene.add(dad.root);
    const dadAnim = (this.inDadAnim = new Animator(dad));
    dadAnim.play(new MocapClip(this.mocap, 'idle', { timeScale: 0.9 }), 0);
    dadAnim.lookAt(BOY, 0.8);
    d.updaters.push((dt) => { if (dad.root.visible) dadAnim.update(dt); });
    // Parallax over all of it: coiled across the sky beyond the runway, its eyes on him
    const px = (this.inPx = new Parallax());
    // (high on the right, clear of the low sun on the left and the fire's glow: the boy looks up to it)
    px.root.scale.setScalar(24);
    px.root.position.set(140, 20, -380);
    px.root.rotation.y = Math.atan2(-140, 380);
    px.u.uBurn.value = 0.6;
    px.wing.rate = 0.25;
    px.wing.amp = 0.12;
    px.restJaw = 0.25;
    px.root.visible = false;
    d.scene.add(px.root);
    d.updaters.push((dt, t) => {
      if (!px.root.visible) return;
      px.jawOpen = this.voice.who === 'parallax' ? 0.35 + this.voice.mouth * 0.9 : px.restJaw;
      px.update(dt, t);
    });
    // the jet it throws at him: his father's, in fear's light (Sinestro's construct of it, Part Six)
    this.inJet = fearLight(constructMesh(shapeOf(prop('f104'), 14), { uPattern: 1, uScale: 0.5, outline: 0.05 }));
    this.inJet.visible = false;
    d.scene.add(this.inJet);
    this.inMark = new THREE.Mesh(new THREE.RingGeometry(2.6, 3.0, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.5, 0.2), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.inMark.renderOrder = 23;
    d.scene.add(this.inMark);
    this.inDust = new Particles(400, { additive: false, puffy: true, drag: 0.9 });
    this.inSparks = new Particles(400, { additive: true, gravity: -4, drag: 0.6 });
    d.scene.add(this.inDust.points, this.inSparks.points);
    d.updaters.push((dt, t) => { this.inDust.update(dt, t, this.engine.camera, this.engine.renderer); this.inSparks.update(dt, t, this.engine.camera, this.engine.renderer); });
    return d;
  },

  // ---- the chapter
  async insideParallax() {
    const { ui } = this;
    this.takeControl();
    ui.objective(null);
    ui.clock(this.save.info('parallax').clock);
    // (played on from the siege: the gold it ended in held while the dream is built behind it)
    if (!this.inside) {
      ui.loadStart('Part Eight · Inside', [['props', 'Loading the memory', 1], ['dream', 'Building the airfield', 1], ['shaders', 'Getting the light right', 2]]);
      await this.buildInside((k, x) => ui.loadStage(k, x));
    }
    await this.dreamOfFear();
    await this.walkToTheCrash();
    await this.atTheWreck();
    await this.outOfHim();
    await this.forEarth();
  },

  // fear's hold on the memory (0 to 1): the sepia turned gold, the edges closing in
  fearGrade(k) {
    const g = this.engine.gradeUniforms;
    g.uTint.value.setRGB(1 + 0.12 * k, 1 - 0.04 * k, 1 - 0.42 * k);
    g.uVignette.value = 0.15 + 0.5 * k;
    g.uAberration.value = 0.004 * k;
  },

  // ---- 1. The memory, played again: his father at the jet, the promise, the last flight, Parallax in the sky
  async dreamOfFear() {
    const { ui, director, audio, player, powers, engine } = this, d = this.inside, g = engine.gradeUniforms;
    this.world = 'dream';
    this.show(d);
    this.playerActive = false;
    // a man in his jacket, not yet seen: the boy's eyes first
    if (player.rig !== this.hal) { player.setRig(this.hal); this.attachRing(this.ring, this.hal); powers.suited = false; player.speedScale = 1; }
    for (const u of [player.rig.u]) { u.uDissolveOn.value = 0; u.uDissolve.value = 0; }
    player.spawn(d.physics, d.scene, START, Math.PI);
    player.object.visible = false;
    Object.assign(powers.enabled, { hud: false, constructs: false, flight: false });
    this.hud.show(false);
    for (const side of ['L', 'R']) player.animator.reach(side, null, { rate: 30 });
    const dad = this.inDad;
    dad.root.visible = true;
    d.jet.visible = true;
    d.wreck.visible = false;
    d.fire.intensity = 0;
    this.inPx.root.visible = false;
    g.uDream.value = 1;
    this.fearGrade(0.1);
    director.cut(BOY.clone(), DAD.clone().add(V(0, 1.35, 0)), 38);
    ui.loadEnd?.();
    // (from the gold it took him in, down into the memory)
    g.uFlashColor.value.setRGB(2.2, 1.7, 0.6);
    if (g.uFlash.value < 0.1) await ui.fade(0, 1.6); else { await ui.fade(0, 0.01); await tween(2.2, (k) => (g.uFlash.value = 1 - k), ease.inOut); }
    g.uFlash.value = 0;
    g.uFlashColor.value.setRGB(0.55, 1.6, 0.75);
    const wind = audio.wind(0.1);
    this.inWind = wind;
    audio.musicBox([659, 587, 523, 587, 659, 784, 659, 0, 587, 523, 494, 523, 587]);
    // he waves, as he did
    const wave = V(0, 0, 0);
    this.inDadAnim.reach('R', () => {
      dad.bonePosition('upperArm_R', wave);
      const yaw = dad.root.rotation.y, side = Math.sin(this.engine.time * 6.5) * 0.09;
      return wave.add(V(Math.cos(yaw) * (-0.18 + side), 0.36, -Math.sin(yaw) * (-0.18 + side)).add(V(Math.sin(yaw) * 0.12, 0, Math.cos(yaw) * 0.12)));
    }, { pole: V(-0.8, -0.3, -0.4) });
    await this.lines('dad1', 'kid1', 'dad2');
    this.inDadAnim.reach('R', null);
    // and the words come again, in another voice; the music box runs down
    audio.musicBox([659, 622, 523, 0, 494, 466, 0, 440], 0.6, 0.07);
    this.fearGrade(0.3);
    await this.say('parIn1');
    // his last flight
    dad.root.visible = false;
    const jet = d.jet, path = new THREE.CatmullRomCurve3(LAST_FLIGHT);
    const pivot = new THREE.Group();
    pivot.position.copy(path.getPointAt(0));
    pivot.lookAt(path.getPointAt(0.01));
    d.scene.add(pivot);
    pivot.add(jet);
    jet.position.copy(jet.userData.offset ?? V(0, 0, 0));
    jet.rotation.set(0, -Math.PI / 2, 0);
    if (jet.userData.flame) jet.userData.flame.material.opacity = 0.9;
    director.cut(BOY.clone(), V(-30, 2, -34), 45);
    audio.jet(8, 0.55);
    const follow = onFrame(() => director.look.lerp(pivot.position, 0.12));
    await tween(8.5, (k) => {
      const p = path.getPointAt(k), q = path.getPointAt(Math.min(1, k + 0.01));
      pivot.position.copy(p);
      pivot.lookAt(q);
      pivot.rotateZ(Math.sin(k * Math.PI * 2) * 0.5 + (k > 0.72 ? (k - 0.72) * 5 : 0));
      if (jet.userData.flame) jet.userData.flame.material.opacity = k > 0.7 ? (Math.random() < 0.5 ? 0.9 : 0) : 0.9;
      director.fov = 45 - k * 14;
    }, ease.in);
    follow();
    pivot.visible = false;
    // into the ground, there
    d.wreck.visible = true;
    d.fire.intensity = 1;
    g.uFlashColor.value.setRGB(2.0, 1.2, 0.4);
    g.uFlash.value = 0.7;
    tween(1.4, (k) => (g.uFlash.value = 0.7 * (1 - k)));
    audio.explosion(0.8);
    this.director.shake(0.3, 0.8);
    this.inDust.emit(60, (q, v) => { q[0] = WRECK.x + (Math.random() - 0.5) * 6; q[1] = 0.5; q[2] = WRECK.z + (Math.random() - 0.5) * 6; v[0] = (Math.random() - 0.5) * 6; v[1] = 2 + Math.random() * 4; v[2] = (Math.random() - 0.5) * 6; }, { life: 4, size: [2, 8], color: [[0.3, 0.22, 0.15, 0.7], [0.25, 0.2, 0.16, 0]] });
    director.move(BOY.clone(), WRECK.clone().add(V(0, 4, 0)), 1.2, ease.out, 32);
    await wait(1.4);
    await this.say('kid2');
    await this.say('kid3');
    // the sky over it: what's been in the light all along, looking at the boy
    const px = this.inPx;
    px.root.visible = true;
    px.target = () => _h.copy(BOY);
    px.lookK = 1;
    audio.strain?.(3, 0.4);
    director.cut(BOY.clone(), px.point('head').lerp(WRECK, 0.35), 50);
    director.move(BOY.clone().add(V(0, -0.1, 0)), px.point('head').lerp(WRECK, 0.2), 6, ease.inOut, 56);
    await tween(2.4, (k) => this.fearGrade(0.3 + 0.3 * k), ease.inOut);
    await this.say('parIn2');
    // up to a man's height: it isn't the boy who's here
    const man = START.clone().add(V(0, 1.68, 0));
    await director.move(BOY.clone().add(V(0, 0.6, -2)), WRECK.clone().add(V(0, 3, 0)), 2.2, ease.inOut, 46);
    player.object.visible = true;
    player.object.rotation.set(0, yawTo(START, WRECK), 0);
    player.yaw = yawTo(START, WRECK);
    this.playerActive = true;
    player.place(START, player.yaw);
    player.lookAt(() => _h.copy(WRECK).add(V(0, 2, 0)), 0.6);
    const f = V(Math.sin(player.yaw), 0, Math.cos(player.yaw)), r = V(f.z, 0, -f.x);
    director.cut(man.clone().addScaledVector(f, 1.8).addScaledVector(r, 0.5), man.clone(), 34);
    await wait(0.8);
    await this.say('halIn1');
    await this.say('parIn3');
    player.lookAt(null);
  },

  // ---- 2. The walk to the crash, its father's jet thrown at him out of the gold
  async walkToTheCrash() {
    const { ui, director, audio, player, powers, hud } = this, d = this.inside;
    Object.assign(powers.enabled, { hud: true, constructs: true, flight: false });
    powers.attach({ scene: d.scene, physics: d.physics, ground: () => 0, canLand: () => true, center: V(6, 0, -40), radius: 70, ceiling: 6 });
    player.ground = () => 0;
    player.speedScale = 0.6; // (heavy: every step against it)
    powers.health = powers.maxHealth;
    powers.setCharge(100);
    powers.regen = 2;
    powers.healDelay = 4; powers.healRate = 8;
    this.hud.show(true);
    player.camYaw = player.yaw + Math.PI;
    player.camPitch = 0.12;
    this.giveControl('Walk to the crash');
    hud.tutorial({ kicker: 'Inside', n: 1, of: 1, title: 'Walk to the crash', html: 'Out of the gold it throws his father’s jet at him, again and again. When one forms in the sky and dives, <b>raise the shield</b> (<kbd>F</kbd>); raised as it lands, it breaks. Then keep walking.' });
    const dist0 = START.distanceTo(WRECK);
    const progress = () => clamp(1 - Math.hypot(player.position.x - WRECK.x, player.position.z - WRECK.z) / dist0, 0, 1);
    // the jets: one at a time, each with its tell (formed in the sky, its line marked on the ground, the scream)
    let next = 2.5, dive = null, said = 0, best = 0;
    const lines = [[0.18, () => this.say('parIn4', { skip: false })], [0.45, async () => { await this.say('parIn5', { skip: false }); await this.bark('halIn2'); }], [0.7, async () => { await this.say('parIn6', { skip: false }); await this.bark('halIn3'); }]];
    const jet = this.inJet, mark = this.inMark;
    const loop = onFrame((dt) => {
      if (!player.control) return;
      const k = progress();
      best = Math.max(best, k);
      this.fearGrade(0.6 + 0.35 * best);
      while (said < lines.length && best >= lines[said][0]) lines[said++][1]().catch(console.warn);
      if (!dive) {
        next -= dt;
        if (next <= 0 && k < 0.9) {
          // ahead of him and off to one side, high, nose on him
          const hal = player.position, toward = _a.subVectors(WRECK, hal).setY(0).normalize().applyAxisAngle(V(0, 1, 0), (Math.random() < 0.5 ? -1 : 1) * (0.25 + Math.random() * 0.3));
          dive = { t: 0, phase: 'tell', from: hal.clone().addScaledVector(toward, 38).setY(17), at: hal.clone() };
          dive.snd = audio.jetEngine?.();
          dive.snd?.set(0.5, 1.25);
          audio.tone({ type: 'sawtooth', freq: 90, to: 640, attack: 1.2, peak: 0.05, dur: 1.5, wet: 0.5 });
        }
        return;
      }
      dive.t += dt;
      const hal = player.position;
      if (dive.phase === 'tell') {
        dive.at.lerp(hal, Math.min(1, dt * 2.5));
        jet.visible = true;
        jet.userData.set('uForm', Math.min(1, dive.t / 0.8));
        jet.userData.set('uTime', this.engine.time);
        jet.position.copy(dive.from);
        jet.quaternion.setFromUnitVectors(_Z, _a.subVectors(dive.at, dive.from).normalize());
        mark.position.copy(dive.at).setY(0.05);
        mark.material.opacity = Math.min(0.9, dive.t) * (0.6 + 0.4 * Math.sin(dive.t * 18));
        if (dive.t > DIVE.tell) { dive.phase = 'dive'; dive.t = 0; dive.dir = _a.subVectors(dive.at, dive.from).normalize().clone(); dive.len = dive.from.distanceTo(dive.at); audio.whoosh(0.8, 1); }
      } else if (dive.phase === 'dive') {
        const s0 = (dive.t - dt) * DIVE.speed, s1 = dive.t * DIVE.speed;
        jet.position.copy(dive.from).addScaledVector(dive.dir, s1);
        jet.userData.set('uTime', this.engine.time);
        _b.copy(dive.from).addScaledVector(dive.dir, s0);
        _c.subVectors(hal, _b);
        _c.y += 1.0;
        const along = clamp(_c.dot(dive.dir), 0, s1 - s0), miss = _c.addScaledVector(dive.dir, -along).length();
        if (!dive.struck && miss < 3.2 && s1 > dive.len - 6) {
          dive.struck = true;
          const back = _b.subVectors(START, hal).setY(0).normalize().clone();
          const guard = powers.guardHit(jet.position, jet.position.clone());
          if (guard === 'parry') { audio.explosion(0.5); powers.dustFx?.(jet.position.clone(), 30, 3); this.inShatter(jet.position); dive.phase = 'end'; dive.t = 0; }
          else if (guard === 'block') { powers.damage(DIVE.block, jet.position); audio.explosion(0.45); director.shake(0.5, 0.4); player.dash?.(back, 4, 0.25); }
          else { powers.damage(DIVE.hit, jet.position); player.dash?.(back, 9, 0.35); director.shake(0.9, 0.6); }
        }
        if (dive.phase === 'dive' && (s1 >= dive.len + 4 || jet.position.y < 0.3)) {
          const at = jet.position.clone().setY(Math.max(0, jet.position.y));
          audio.explosion(0.6);
          director.shake(0.5, 0.5);
          powers.dustFx?.(at, 50, 5);
          if (!dive.struck && Math.hypot(hal.x - at.x, hal.z - at.z) < 4) { powers.damage(14, at); player.dash?.(_b.subVectors(START, hal).setY(0).normalize(), 6, 0.3); }
          dive.phase = 'end'; dive.t = 0;
        }
      } else {
        mark.material.opacity = Math.max(0, 0.9 - dive.t * 3);
        jet.userData.set('uForm', Math.max(0, 1 - dive.t / 0.35));
        if (dive.t > 0.4) {
          jet.visible = false;
          dive.snd?.stop?.();
          dive = null;
          next = DIVE.every[0] + Math.random() * (DIVE.every[1] - DIVE.every[0]) - best * 1.2;
        }
      }
    });
    wait(14).then(() => hud.tutorial(null));
    await waitFor(() => Math.hypot(player.position.x - WRECK.x, player.position.z - WRECK.z) < 7.5);
    loop();
    jet.visible = false;
    mark.material.opacity = 0;
    dive?.snd?.stop?.();
    hud.tutorial(null);
    ui.objective(null);
    this.takeControl();
  },

  // a parried jet breaks up in the air: its light in pieces, falling
  inShatter(at) {
    this.inSparks.emit(80, (q, v) => { q[0] = at.x; q[1] = at.y; q[2] = at.z; _a.set(Math.random() - 0.5, Math.random() * 0.8, Math.random() - 0.5).normalize().multiplyScalar(4 + Math.random() * 10); v[0] = _a.x; v[1] = _a.y; v[2] = _a.z; }, { life: 1.2, size: [0.35, 0.05], color: [[3.4, 2.2, 0.4, 1], [1.5, 0.5, 0.05, 0]] });
  },

  // ---- 3. At the wreck: what he says to his father, and to it
  async atTheWreck() {
    const { director, audio, player, powers, engine } = this, g = engine.gradeUniforms;
    this.powers.holster?.();
    player.lookAt(() => _h.copy(WRECK).add(V(0, 1.5, 0)), 0.7);
    player.turnTo(yawTo(player.position, WRECK));
    const here = player.position.clone(), to = _a.subVectors(WRECK, here).setY(0).normalize().clone(), side = V(to.z, 0, -to.x);
    // (from beside him, the fire beyond)
    director.cut(here.clone().addScaledVector(side, 2.6).addScaledVector(to, -1.4).add(V(0, 1.4, 0)), here.clone().lerp(WRECK, 0.35).add(V(0, 1.4, 0)), 44);
    await wait(1.0);
    player.autoAnim = false;
    player.animator.play(still(POSES.kneel, 0.8), 0.9);
    await wait(1.4);
    // his father's words, as he heard them, from the fire
    await this.say('dad2');
    // (side on to the line from him to the fire: his face in three-quarter, the wreck beyond)
    const across = (dur, s = 1, back = 1.9) => { const h = this.headOf(player.rig)().clone(); return director.move(h.clone().addScaledVector(side, 1.5 * s).addScaledVector(to, back).add(V(0, 0.05, 0)), h.clone().lerp(WRECK.clone().setY(h.y), 0.08), dur, ease.inOut, 36); };
    await across(1.0, 1, 1.1);
    await this.say('halIn4');
    // and it, from all round him
    const px = this.inPx;
    px.target = () => this.headOf(player.rig)();
    director.cut(here.clone().addScaledVector(to, -5).add(V(0, 1.2, 0)), px.point('head').lerp(here, 0.5), 52);
    await this.say('parIn7');
    // up off his knee
    player.animator.play(player.loco, 0.9);
    player.autoAnim = true;
    await wait(1.0);
    await across(1.0, -1, 1.3);
    // the ring blazes as he says it
    const blaze = this.ringBlaze();
    const said = this.say('halIn5');
    await wait(1.6);
    await tween(1.8, (k) => { blaze.set(k); this.fearGrade((0.95 - 0.9 * k)); }, ease.in);
    await said;
    // the light through the memory, and through it
    audio.shieldUp?.();
    audio.explosion(1.0);
    this.sgRoar?.(2.4);
    g.uFlashColor.value.setRGB(0.6, 2.4, 1.0);
    await tween(0.9, (k) => (g.uFlash.value = k), ease.in);
    blaze.remove();
    this.inWind?.stop(1);
    this.inPx.root.visible = false;
    g.uDream.value = 0;
    this.fearGrade(0);
    g.uVignette.value = 0;
    g.uAberration.value = 0;
    g.uTint.value.setRGB(1, 1, 1);
  },

  // the ring's own light, swelling to a blaze on his hand (0 to 1): a glow and a lamp at it
  ringBlaze() {
    const ring = this.ring, sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(undefined, 'rgba(255,255,255,0.3)'), color: new THREE.Color(0.5, 2.6, 1.1), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    const light = new THREE.PointLight(0x55ff88, 0, 8, 2);
    ring.add(sprite, light);
    const s = 1 / Math.max(1e-3, ring.scale.x * (ring.parent?.getWorldScale(_c).x ?? 1));
    return { set: (k) => { sprite.scale.setScalar((0.08 + 1.4 * k) * s); light.intensity = 6 * k; }, remove: () => { sprite.removeFromParent(); light.removeFromParent(); sprite.material.dispose(); } };
  },

  // ---- 4. Out of him, on Oa: it pours out, Kilowog has him, Ganthet puts it back in the light
  async outOfHim() {
    const { director, audio, player, powers, engine } = this, sg = this.sg, { oa, px, allies } = sg, g = engine.gradeUniforms;
    this.sgActive = true;
    this.world = 'oa';
    this.show(oa);
    engine.renderer.toneMappingExposure = 0.88;
    // (from the checkpoint the siege never ran here: the lens's light as it left it, gone over to fear's)
    if (!sg.lensFear) {
      const lu = sg.battery.userData.lens.uniforms, PAL = sg.battery.userData.palettes;
      sg.lens0 ??= { deep: lu.uDeep.value.clone(), core: lu.uCore.value.clone() };
      lu.uDeep.value.set(...PAL.yellow.deep);
      lu.uCore.value.set(...PAL.yellow.core).multiplyScalar(0.5);
      sg.battery.userData.lamp.color.set(PAL.yellow.lamp);
      sg.lensFear = true;
    }
    // in the suit, held where it had him, its light still in it
    if (player.rig !== this.suit) this.putOnSuit();
    player.spawn(oa.physics, oa.scene, TAKEN_AT, yawTo(TAKEN_AT, LENS));
    player.object.visible = true;
    this.halTaken(1);
    this.inHold = this.sgHold(TAKEN, 0);
    player.object.position.copy(TAKEN_AT);
    player.object.rotation.set(0, yawTo(TAKEN_AT, LENS), 0);
    Object.assign(powers.enabled, { hud: false, constructs: false, flight: false });
    this.hud.show(false);
    const head = () => this.headOf(player.rig)();
    const fwd = V(0, 0, 0).subVectors(LENS, TAKEN_AT).setY(0).normalize(), side = V(fwd.z, 0, -fwd.x);
    director.cut(head().clone().addScaledVector(fwd, 1.25).addScaledVector(side, 0.25), head().clone(), 32);
    await tween(1.4, (k) => (g.uFlash.value = 1 - k), ease.out);
    await wait(0.6);
    // (then from behind and beside him, wide: it coming back into the world in front of him)
    director.cut(TAKEN_AT.clone().addScaledVector(fwd, -9).addScaledVector(side, 4).add(V(0, 2.5, 0)), TAKEN_AT.clone().addScaledVector(fwd, 30), 52);
    g.uFlash.value = 0;
    g.uFlashColor.value.setRGB(0.55, 1.6, 0.75);
    // his eyes going green again, the gold pouring out of his chest
    audio.riser?.(2.4, 0.3);
    px.root.visible = true;
    px.clip?.(new THREE.Plane(V(0, 1, 0), 1e6));
    px.root.position.copy(TAKEN_AT).addScaledVector(fwd, 45).y -= 40;
    px.root.rotation.y = yawTo(px.root.position, TAKEN_AT);
    px.u.uDissolve.value = 1;
    px.u.uBurn.value = 0.3;
    px.target = () => head();
    px.lookK = 1;
    px.restJaw = 1;
    px.wing.rate = 0.7;
    px.wing.amp = 0.3;
    const chest = () => player.rig.bonePosition('chest', _h);
    const pour = onFrame((dt) => sg.motes.emit(Math.random() < dt * 110 ? 1 : 0, (q, v) => {
      const c = chest(), p = px.point(Math.random() < 0.5 ? 'mouth' : 'chest', _b).add(_a.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(25));
      q[0] = c.x; q[1] = c.y; q[2] = c.z;
      _a.subVectors(p, c).multiplyScalar(1.5);
      v[0] = _a.x; v[1] = _a.y; v[2] = _a.z;
    }, { life: 0.8, size: [0.28, 0.04], color: [[2.4, 1.6, 0.35, 1], [1.6, 0.8, 0.08, 0]] }));
    this.sgRoar?.(3);
    await tween(3.0, (k) => {
      px.u.uDissolve.value = 1 - ease.out(k);
      this.halTaken(1 - k);
    }, ease.linear);
    pour();
    px.u.uDissolve.value = 0;
    this.halTaken(0);
    // out of it, he falls
    director.cut(TAKEN_AT.clone().addScaledVector(fwd, 14).addScaledVector(side, 9).add(V(0, -9, 0)), TAKEN_AT.clone().add(V(0, -5, 0)), 50);
    player.animator.play(still(POSES.flail, 0.6), 0.25);
    const fall0 = player.object.position.clone();
    // Kilowog, in under him with a net of light
    const kw = allies.kw;
    kw.mode = 'hold';
    kw.anim.play(flight(kw.flyState), 0.3);
    kw.flyState.k = 0.8;
    const catchAt = fall0.clone().add(V(0, -11, 0));
    const kw0 = catchAt.clone().addScaledVector(side, -40).add(V(0, -10, 0));
    kw.place(kw0, yawTo(kw0, catchAt));
    const net = constructMesh(new THREE.SphereGeometry(1.4, 24, 14, 0, Math.PI * 2, Math.PI * 0.55, Math.PI * 0.45), { uPattern: 1, uScale: 0.25, outline: 0.02 });
    net.userData.set('uForm', 0);
    oa.scene.add(net);
    audio.whoosh(1.4, 0.5);
    tween(1.1, (k) => { kw.place(kw0.clone().lerp(catchAt.clone().addScaledVector(side, -2.4).add(V(0, -0.6, 0)), ease.out(k)), yawTo(kw.pos, catchAt)); kw.flyState.k = 0.8 * (1 - k); });
    await tween(1.1, (k) => { player.object.position.copy(fall0).y -= 11 * k * k; }, ease.linear);
    net.position.copy(catchAt).add(V(0, 0.9, 0));
    audio.constructForm(0.9);
    tween(0.35, (k) => net.userData.set('uForm', k));
    player.animator.play(still(SLUMP, 0.6), 0.2);
    await this.sayAs(kw.rig, 'kwPx1');
    // Ganthet, down out of the sky between them, his hands out of his sleeves and lit
    const gan = (this.inGanthet ??= this.makeGanthet(oa));
    const gAt = catchAt.clone().addScaledVector(fwd, 9).add(V(0, 5, 0));
    gan.root.visible = true;
    gan.root.position.copy(gAt).add(V(0, 30, 0));
    gan.root.rotation.y = yawTo(gAt, px.root.position);
    const gStop = onFrame((dt) => { gan.bl.update(dt); gan.anim.update(dt); });
    director.cut(gAt.clone().addScaledVector(fwd, 8).addScaledVector(side, 3).add(V(0, 1.5, 0)), gAt.clone().add(V(0, 3, 0)), 46);
    audio.ringChime();
    await tween(2.2, (k) => gan.root.position.copy(gAt).add(V(0, 30 * (1 - ease.out(k)), 0)), ease.linear);
    gan.gu.uHandL.value = 1;
    gan.gu.uHandR.value = 1;
    gan.bl.play('decree');
    // his light round it: chains of it, from his hands to its neck and its coil (over his shoulder: from in front of
    // him the chains ran past the camera and bloomed)
    director.cut(gAt.clone().addScaledVector(fwd, -10).addScaledVector(side, 8).add(V(0, 5, 0)), gAt.clone().lerp(px.point('head'), 0.45), 50);
    const chains = this.ganChains(oa, gan, px);
    await tween(0.8, (k) => chains.set(k));
    await this.gSay('ganPx1', gan);
    await this.say('parPx1');
    // back into the lens with it, the light there going green again from its heart
    const lens = sg.battery.userData.lens.uniforms, lamp = sg.battery.userData.lamp;
    const c0 = lens.uCore.value.clone(), d0 = lens.uDeep.value.clone(), l0 = lamp.color.clone();
    const gc = sg.lens0.core.clone().multiplyScalar(0.72), gd = sg.lens0.deep.clone().multiplyScalar(0.72), gl = new THREE.Color(0x44ff88);
    const p0 = px.root.position.clone(), p1 = BATTERY.clone().addScaledVector(LENS_OUT, -40);
    p1.y = BATTERY.y - 30;
    px.clip(sg.lensPlane);
    px.lookK = 0.3;
    px.restJaw = 1;
    px.wing.spread = 0;
    this.sgRoar?.(3.5);
    audio.strain?.(3.5, 0.5);
    director.cut(LENS.clone().addScaledVector(LENS_OUT, 170).add(V(-35, 30, 0)), LENS.clone().add(V(0, 20, 0)), 46);
    await tween(5.5, (k) => {
      const e = ease.inOut(k);
      px.root.position.lerpVectors(p0, p1, e);
      px.wing.spread = -0.55 * e;
      chains.set(1 - Math.max(0, (k - 0.85) / 0.15));
      lens.uCore.value.lerpVectors(c0, gc, clamp(k * 1.4 - 0.2));
      lens.uDeep.value.lerpVectors(d0, gd, clamp(k * 1.2 - 0.2));
      lamp.color.copy(l0).lerp(gl, k);
    }, ease.linear);
    chains.remove();
    px.root.visible = false;
    g.uFlashColor.value.setRGB(0.6, 2.4, 1.0);
    g.uFlash.value = 0.6;
    tween(1.2, (k) => (g.uFlash.value = 0.6 * (1 - k))).then(() => g.uFlashColor.value.setRGB(0.55, 1.6, 0.75));
    audio.explosion(0.7);
    gan.gu.uHandL.value = 0;
    gan.gu.uHandR.value = 0;
    // to Hal
    gan.root.rotation.y = yawTo(gan.root.position, catchAt);
    gan.anim.lookAt(head, 0.6);
    await this.gClose(gan, 1.4, 0.3, 30);
    await this.gSay('ganPx2', gan, [['few', () => gan.anim.gesture('nod', 0.8, 0.4)]]);
    await this.ui.fade(1, 1.2);
    gStop();
    gan.root.visible = false;
    net.removeFromParent();
  },

  // Ganthet out of the Hall (the same Guardian as on his pillar there: Corps.addGuardians' fifth)
  makeGanthet(oa) {
    const gan = createGuardian(this.assets.characters.abin, this.mocap, { seed: 5, hairCount: 5000, ganthet: true });
    gan.root.visible = false;
    oa.scene.add(gan.root);
    return gan;
  },

  // chains of green light from Ganthet's hands to Parallax: its neck, the middle of its coil, its tail's end
  ganChains(oa, gan, px) {
    // (solid links, not added light: seen end on, a hundred added rings bloomed into a white sheet)
    const mesh = new THREE.InstancedMesh(new THREE.TorusGeometry(0.5, 0.12, 6, 14), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.22, 1.5, 0.62), fog: false }), 600);
    mesh.count = 0;
    mesh.frustumCulled = false;
    oa.scene.add(mesh);
    const ends = [[0, 4.3, 0.6], [3.5, 3.0, -2.5], [-3.5, 2.0, -3.0]];
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), qa = new THREE.Quaternion(), one = V(1, 1, 1), Y = V(0, 1, 0), X = V(1, 0, 0);
    let k = 0;
    const hand = V(0, 0, 0), to = V(0, 0, 0), p = V(0, 0, 0);
    const stop = onFrame(() => {
      let n = 0;
      gan.bonePosition('hand_R', hand);
      px.model.updateWorldMatrix(true, false);
      for (const e of ends) {
        px.model.localToWorld(to.set(...e));
        const len = hand.distanceTo(to), count = Math.min(190, Math.ceil(len / 1.1)), shown = Math.floor(count * k);
        const dir = _a.subVectors(to, hand).normalize().clone();
        for (let i = 0; i < shown; i++) {
          const s = (i + 0.5) / count;
          p.lerpVectors(hand, to, s).y -= Math.sin(s * Math.PI) * len * 0.03;
          q.setFromUnitVectors(Y, dir).multiply(qa.setFromAxisAngle(Y, (i % 2) * Math.PI / 2)).multiply(_q2.setFromAxisAngle(X, Math.PI / 2));
          m4.compose(p, q, one);
          mesh.setMatrixAt(n++, m4);
        }
      }
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
    });
    return { set: (v) => (k = v), remove: () => { stop(); mesh.removeFromParent(); mesh.geometry.dispose(); mesh.material.dispose(); } };
  },

  // ---- 5. On Kilowog's tower after: where the Sinestro Corps has gone
  async forEarth() {
    const { ui, director, player, powers } = this, sg = this.sg, { allies, T0 } = sg;
    this.sgActive = true;
    // on the platform, on his feet, the two of them with him
    const toLens = V(LENS.x - T0.x, 0, LENS.z - T0.z).normalize(), side = V(toLens.z, 0, -toLens.x);
    const P = (a, b) => T0.centre.clone().addScaledVector(toLens, a).addScaledVector(side, b);
    const halAt = P(15, 0), kwAt = P(12.5, 2.6), ktAt = P(12.8, -2.4);
    this.inHold?.stop();
    this.inHold = null;
    this.playerActive = true;
    player.place(halAt, yawTo(halAt, P(12.6, 0)));
    player.animator.play(player.loco, 0);
    player.autoAnim = true;
    this.sgStand(allies.kw, kwAt, yawTo(kwAt, halAt));
    this.sgStand(allies.kt, ktAt, yawTo(ktAt, halAt));
    const bodies = onFrame((dt) => { for (const m of [allies.kw, allies.kt]) m.body.update(dt); });
    const halHead = this.headOf(player.rig);
    allies.kw.anim.lookAt(halHead, 0.6);
    allies.kt.anim.lookAt(halHead, 0.6);
    player.lookAt(this.headOf(allies.kw.rig), 0.6);
    director.cut(P(19.5, 4).add(V(0, 1.9, 0)), P(13.5, 0).add(V(0, 1.6, 0)), 42);
    await ui.fade(0, 1.4);
    await wait(0.6);
    await this.sgClose(null, 1.0, 1);
    await this.say('halPx1');
    player.lookAt(this.headOf(allies.kt.rig), 0.6);
    await this.sgClose(allies.kt, 1.0, -1);
    await this.perform(allies.kt.body, 'katmaPx1', [['took', 'sweep']]);
    this.audio.ringBlip?.();
    await this.say('ringPx1');
    await this.sgClose(null, 0.9, -1);
    await this.say('halPx2');
    player.lookAt(this.headOf(allies.kw.rig), 0.6);
    await this.sgClose(allies.kw, 1.0, 1);
    await this.perform(allies.kw.body, 'kwPx2', [['Why', 'open']]);
    await this.sgClose(null, 1.1, 1);
    await this.say('halPx3');
    await wait(0.8);
    bodies();
    this.sgHum?.stop(2);
    this.sgActive = false;
    // (on, to Earth: story/Invasion.js, from here on Oa's crown)
  },
};
const _q2 = new THREE.Quaternion();
