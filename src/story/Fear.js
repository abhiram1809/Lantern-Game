import * as THREE from 'three';
import { wait, waitFor, tween, ease, onFrame, clamp } from '../engine/Time.js';
import { FearSave, RoamSave } from '../engine/Save.js';
import { Sapphire } from './Sapphire.js';
import { CAROL_IN, HANGAR_MOUTH, fearRing, fearGlow } from './Exile.js';
import { loadProps } from '../props/Props.js';
import { FERRIS_PROPS, JET_SPOT, loadCity } from '../scenes/Ferris.js';
import { createRing, createAmonSur, yellowLantern, amonYellowEyes, amonFrame, createCorpsman, createCorpswoman, createLightFigure, createKilowog, createKatma, createKorugarian, createSinestroCorpsman, JAW } from '../characters/Characters.js';
import { createGuardian } from '../characters/Guardian.js';
import { still, POSES, makePose } from '../characters/Poses.js';
import { ABIN_SPOT, ABIN_YAW, terrainHeight } from '../scenes/CrashSite.js';
import { glowTexture } from '../fx/Textures.js';
import { Animator } from '../characters/Rig.js';
import { Locomotion } from '../characters/Mocap.js';
import { BodyLanguage } from '../characters/BodyLanguage.js';
import { loadPeople, createPerson, eyesOf } from '../characters/People.js';
import { RAPIER } from '../engine/Physics.js';
import { Hunter, netGeometry } from '../enemies/Hunter.js';
import { HALL, HALL_PILLARS } from '../scenes/Hall.js';
import { HAL_START } from '../scenes/Oa.js';
import { voyage } from './Voyage.js';
import { createShaft } from '../fx/GreenLight.js';
import { Particles } from '../fx/Particles.js';
import { QWARD_PROPS, FORGE } from '../scenes/Qward.js';
import { Arkillo } from '../enemies/Arkillo.js';
import { constructMesh, fearLight, CONSTRUCTS } from '../powers/Constructs.js';
import { SiegeChapter } from './Siege.js';
import { InsideChapter } from './Inside.js';
import { InvasionChapter } from './Invasion.js';
import { RematchChapter } from './Rematch.js';
import { LawsChapter } from './Laws.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const yawTo = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
const _h = new THREE.Vector3(), _r = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3();
// Hangar Two's second airframe, where Carol works (Sapphire.js AIRFRAME)
const AIRFRAME = V(-6, 0, 25);
// the prototype on the apron (Ferris.js JET_SPOT, nose to the east) and its crew: one at the nose with the
// tablet of the pre-flight, one at the boarding ladder on its left side
// (Ferris.js buildApronProps: the access stand at the cockpit, jet-relative (4.4, 2.3), the tool chest at (1.5, 4.4); the
// jet's nose is +x, its right side, toward the hangars, +z)
const CREW = [
  { id: 'construction-male-01', at: JET_SPOT.clone().add(V(6.6, 0, 3.7)), face: JET_SPOT.clone().add(V(4.4, 2.2, 1.2)), seed: 4, job: 'cockpit' },
  { id: 'male-adult-07', at: JET_SPOT.clone().add(V(2.9, 0, 5.4)), face: JET_SPOT.clone().add(V(1.5, 0.8, 4.4)), seed: 7, job: 'chest' },
];
// where the walk out to the jet stops for the ring's notice: on the apron, the hangar's door behind him
const NOTICE_AT = 15;
// The Hall with the Corps called in (Hall.js: a floor 17 m to its rim, the dais at its centre, the pillars round its north
// side). Hal, Kilowog and Katma on the floor before the dais, facing the eldest across it; a crescent of Lanterns
// standing behind them, two tiers more in the air round the south rim ([degrees from south, radius, height]).
const ELDER_AT = V(HALL_PILLARS[3].x, HALL.y, HALL_PILLARS[3].z);
const HAL_AT = V(HALL.x + 1.8, HALL.y, HALL.z + 5.6), KW_AT = V(HALL.x - 0.5, HALL.y, HALL.z + 6.1), KT_AT = V(HALL.x - 2.7, HALL.y, HALL.z + 5.5);
const CORPS_STAND = [-74, -57, -40, -22, 22, 40, 57, 74].map((deg, i) => {
  const a = (deg * Math.PI) / 180, r = i % 2 ? 11.8 : 10.6;
  return V(HALL.x + Math.sin(a) * r, HALL.y, HALL.z + Math.cos(a) * r);
});
const CORPS_HOVER = [...[-96, -70, -44, -18, 18, 44, 70, 96].map((d) => [d, 14, 4.2]), ...[-83, -55, -28, 0, 28, 55, 83].map((d) => [d, 16.4, 8.4])];
// the hovering Lanterns' poses: as Hal hovers; arms down, legs together; one knee drawn up
// Qward (Part Eight): where the three watch from, just south of the forge's two southern obelisks (Qward.js: the
// obelisks round the crucible at 23 m), and the floor of the fight: the crucible, the obelisk ring's southern half (four
// obelisks in it, to stop a charge) and the glass before it
const WATCH = V(-2, 0, -232);
const ARENA = V(0, 0, -250), ARENA_R = 26;
const HOVERS = [POSES.hover,
  makePose({ sx: -0.02, cx: -0.04, nx: 0.02, aL: [0.2, -0.97, 0.06], eL: 0.28, aR: [-0.2, -0.97, 0.06], eR: 0.26, lLx: -0.06, kL: 0.24, lRx: 0.03, kR: 0.32, fL: 0.5, fR: 0.5 }),
  makePose({ sx: -0.03, cx: -0.05, nx: -0.02, aL: [0.34, -0.9, 0.12], eL: 0.5, aR: [-0.28, -0.93, 0.08], eR: 0.36, lLx: -0.42, kL: 0.86, lRx: 0.06, kR: 0.22, fL: 0.4, fR: 0.62 }),
];

// Part Eight, "Fear" (the user's pick, 2026-11-25, from my pitch the same day; the name is mine). Its first act is
// Geoff Johns's "Wanted: Hal Jordan" (Green Lantern vol. 4 #14-17, 2006-07): Abin Sur's son, Amon Sur, sends bounty
// hunters for Hal, thinking the ring must choose him if he kills its bearer beside it; then the Sinestro Corps War
// (2007). Ours: the Monday he's rehired, the price on his head heard on the apron, and the hunt in front of the people
// who can't know who he is. Black Hand is Part Ten's.
export class Fear extends Sapphire {
  get save() { return FearSave; }

  steps() {
    return {
      monday: () => this.monday(),
      hunted: () => this.onTheRun(),
      amon: () => this.abinsSon(),
      rings: () => this.everyLantern(),
      capture: () => this.takenOnQward(),
      siege: () => this.siegeOfOa(),
      parallax: () => this.insideParallax(),
      invasion: () => this.invasion(),
      rematch: () => this.rematch(),
      laws: () => this.laws(),
    };
  }

  async prepare(id) {
    const { ui, player } = this;
    if (id === 'laws') {
      // Oa with the Corps in the Hall and the Sciencells' tower, the cells and their people, Ysmault's props
      await this.buildLaws((k, x) => ui.loadStage(k, x));
    } else if (id === 'rematch') {
      // Coast City at night as the invasion left it, Sinestro at the foot of his light over Civic Plaza
      await this.buildRematch((k, x) => ui.loadStage(k, x));
    } else if (id === 'invasion') {
      // Coast City at night, the Sinestro Corps over it, ours at their posts and Amon Sur at Ferris
      await this.buildInvasion((k, x) => ui.loadStage(k, x));
    } else if (id === 'parallax') {
      // the dream as Parallax keeps it, and Oa's crown for after (the battery's light still fear's)
      await this.buildInside((k, x) => ui.loadStage(k, x));
    } else if (id === 'siege') {
      // Oa's crown under siege: the battle's people, Sinestro and Parallax compiled before the first picture
      await this.buildSiege((k, x) => ui.loadStage(k, x));
    } else if (id === 'capture') {
      // Qward, with the battery, the forge's people and Arkillo, compiled before the first picture
      await loadProps(QWARD_PROPS, (k) => ui.loadStage('props', k));
      ui.loadStage('qward', 0);
      this.qwardForCapture();
      ui.loadStage('qward', 1);
      await this.warmUp(this.qw.scene, null, [this.qw.scene], (k) => ui.loadStage('shaders', k));
    } else if (id === 'amon' || id === 'rings') {
      // the lake only (the valley isn't needed: built, it waits for a chapter that goes back there)
      const site = this.lakeAtNight();
      const last = id === 'amon' ? 1 : 0.35;
      await this.warmUp(site.scene, null, [site.scene], (k) => ui.loadStage('shaders', k * last));
      // and Oa, with the Corps in the Hall (built now, behind the loading screen: it's minutes off)
      if (id === 'rings') { ui.loadStage('oa', 0); this.oaForCorps(); ui.loadStage('oa', 1); await this.warmUp(this.oa.scene, null, [this.oa.scene], (k) => ui.loadStage('shaders', last + k * (1 - last))); }
    } else {
      await loadCity(FERRIS_PROPS, (k) => ui.loadStage('props', k));
      const f = await this.setupFerrisAsync(); // (in slices, under the loading screen)
      // (the field's materials compiled before the first picture: Hal's two blocks are six kilometres off and wait)
      await this.warmUp(f.scene, null, [f.scene], (k) => ui.loadStage('shaders', k), { near: HANGAR_MOUTH, radius: 300 });
    }
    ui.clock(this.save.info(id).clock);
    this.ring = createRing();
    this.attachRing(this.ring, this.hal);
    this.powers.ring = this.ring;
    Object.assign(this.powers.enabled, { hud: false, constructs: false, flight: false });
    this.hud.show(false);
    player.setTired(0);
    this.learn('hammer', false);
    this.learn('staff', false);
    this.lanternUp();
  }

  // The field by day, Hal in his clothes, Carol at the second airframe with the violet ring on her hand.
  stageField() {
    const { player, powers } = this, f = this.setupFerris();
    f.day?.();
    this.pierMode = 'day';
    this.pierLamps('day');
    if (player.rig === this.suit) { player.setRig(this.hal); this.attachRing(this.ring, this.hal); powers.suited = false; player.speedScale = 1; }
    this.civilian = true;
    Object.assign(powers.enabled, { hud: false, constructs: false, flight: false });
    this.hud.show(false);
    for (const side of ['L', 'R']) player.animator.reach(side, null, { rate: 30 });
    const carol = this.addCarol();
    if (carol) {
      const ca = this.carolAnim, cb = this.cb, cock = this.cockpitOf(f);
      for (const side of ['L', 'R']) ca.reach(side, null, { rate: 30 });
      if (carol.root.parent !== f.scene) f.scene.add(carol.root);
      carol.root.visible = true;
      carol.root.position.copy(CAROL_IN);
      carol.root.rotation.set(0, yawTo(CAROL_IN, AIRFRAME), 0);
      ca.play(this.carolLoco, 0);
      ca.feet.ground = () => 0;
      ca.lookAt(cock, 0.5);
      cb.lookHome = () => () => cock;
      cb.stance('hip');
      const ring = (this.carolRing ??= this.violetRing());
      if (ring.parent !== carol.bones.hand_R) { ring.removeFromParent(); this.attachRing(ring, carol); }
      const cr = ring.userData.materials;
      cr[0].emissiveIntensity = 0.35; cr[1].emissiveIntensity = 0.45; // (quiet: daylight, a ring)
    }
    return f;
  }

  // The prototype's crew (Rocketbox people): at work on the jet's pre-flight, each with something to do with his
  // hands, looking up when Hal comes out. Made once; `crew` holds them.
  async addCrew() {
    if (this.crew) return this.crew;
    const f = this.ferrisScene, gls = await loadPeople(CREW.map((c) => c.id));
    this.crew = CREW.map((c, i) => {
      if (!gls[i]) return null;
      const person = createPerson(gls[i], { seed: c.seed }), rig = person.rig;
      rig.root.position.copy(c.at);
      rig.root.rotation.y = yawTo(c.at, c.face);
      f.scene.add(rig.root);
      const anim = new Animator(rig), loco = new Locomotion(this.mocap);
      loco.scale = rig.hipsHeight / this.mocap.hipsHeight;
      anim.play(loco, 0);
      anim.look.maxYaw = 0.9;
      anim.lookAt(c.face, 0.5);
      const body = new BodyLanguage(rig, anim, { lookHome: null, scale: 1, reach: 0.55, shift: null });
      const m = { ...c, rig, anim, loco, body, head: V(0, 0, 0), faceTo: null, active: true };
      m.eyes = () => eyesOf(rig, m.head);
      f.updaters.push((dt) => { body.update(dt); anim.update(dt); });
      return m;
    }).filter(Boolean);
    return this.crew;
  }

  // Who on the field can see him change (on top of the town's people: Roam.watchers): one of the chapter's own
  // witnesses near enough to tell (30 m: the apron is open ground, by day), looking his way (within 60° of where
  // they face), with nothing solid between. Carol knows, so she never counts.
  watchers() {
    const out = super.watchers();
    if (!this.witnesses?.length || this.current !== this.ferrisScene) return out;
    const { player } = this, world = this.ferrisScene.physics.world;
    const chest = _c.copy(player.position).add(V(0, 1.2, 0));
    for (const w of this.witnesses) {
      if (!w.active) continue;
      const eyes = w.eyes(), d = eyes.distanceTo(chest);
      if (d > 30 || d < 0.05) continue;
      _d.copy(chest).sub(eyes);
      const facing = w.faceTo ?? w.rig.root.rotation.y;
      if (Math.abs(wrap(Math.atan2(_d.x, _d.z) - facing)) > (d < 4 ? 1.6 : 1.05)) continue;
      _d.normalize();
      const hit = world.castRay(new RAPIER.Ray(eyes, _d), d - 0.4, true, undefined, undefined, player.collider, undefined, (col) => col.handle !== player.collider?.handle && !col.isSensor());
      if (!hit) out.push(w);
    }
    return out;
  }

  // ---------------------------------------------------------------- 1. Monday
  // (Ours.) Nine o'clock on the Monday he was rehired for. Carol at the second airframe, the violet ring on her
  // hand at work; the card for the prototype. Out on the apron its crew, and the ring hearing what's just gone out
  // on the open channels: a price on him, with his name and his face. Then someone on the apron who wasn't there.
  async monday() {
    const { ui, director, audio, player } = this;
    this.takeControl();
    ui.objective(null);
    const f = this.stageField(), cock = this.cockpitOf(f);
    ui.clock(this.save.info('monday').clock);
    const crew = await this.addCrew();
    const carol = this.carol, ca = this.carolAnim, cb = this.cb;
    this.enterFerris(HANGAR_MOUTH.clone().add(V(0, 0, -9)), 0);
    this.ambience(audio.wind(0.03));
    f.focus(V(0, 0, 12));
    await ui.fade(0, 0.9);
    this.giveControl('Carol’s in Hangar Two');
    wait(1.4).then(() => this.bark('halMo4'));
    await waitFor(() => player.position.distanceTo(CAROL_IN) < 4.6);
    this.takeControl();
    const stand = CAROL_IN.clone().add(V(-0.5, 0, -2.6));
    if (player.position.distanceTo(stand) > 0.5) await player.walkTo(stand, player.walkSpeed);
    player.turnTo(yawTo(stand, CAROL_IN));
    f.focus(CAROL_IN);
    if (carol) {
      player.lookAt(() => carol.bonePosition('head', _h), 0.8);
      // she finishes what she's writing first
      await this.overHal(1.6);
      await this.carolSay('carolMo1', [['Monday', () => ca.gesture('tilt', 1, 0.3)]]);
      { const y0 = carol.root.rotation.y, y1 = yawTo(CAROL_IN, stand); await tween(1.0, (k) => (carol.root.rotation.y = y0 + wrap(y1 - y0) * ease.inOut(k))); }
      ca.lookAt(this.headOf(player.rig), 0.6);
      cb.lookHome = () => this.headOf(player.rig);
      cb.stance(null);
      await this.halClose(1.0);
      player.animator.gesture('tilt', 0.8, 0.3);
      await this.say('halMo1');
      await this.carolClose(1.1);
      await this.carolSay('carolMo2', [['clipboard', 'open'], ['seven', () => ca.gesture('nod', 1, 0.3)]]);
      await this.halClose(0.9, -1);
      await this.say('halMo2');
      await this.carolClose(1.1, -1, 30);
      await this.carolSay('carolMo3', [['nine', () => ca.gesture('chin', 1, 0.3)]]);
      // his eyes go to her hand: the ring, there on it at work (an insert on the hand at her side hid it, the ring on
      // the far side of her fingers); and she holds it up between them, a ring, that's all, catching the door's light
      const handP = V(0, 0, 0), handAt = () => carol.bonePosition('hand_R', handP);
      player.lookAt(handAt, 0.7);
      await this.halClose(0.9);
      await this.say('halMo3');
      player.lookAt(() => carol.bonePosition('head', _h), 0.8);
      const held = V(0, 0, 0);
      ca.reach('R', () => held.copy(carol.bonePosition('chest', _r)).add(V(Math.sin(carol.root.rotation.y) * 0.38, 0.02, Math.cos(carol.root.rotation.y) * 0.38)), { rate: 3, pole: V(-0.4, -0.85, -0.3) });
      {
        const cr = this.carolRing.userData.materials;
        wait(0.5).then(() => { audio.ringChime?.(); tween(1.4, (k) => { const e = Math.sin(Math.PI * k); cr[0].emissiveIntensity = 0.35 + 0.9 * e; cr[1].emissiveIntensity = 0.45 + 1.1 * e; }, ease.linear); });
      }
      await this.carolClose(1.0, 1, 30);
      await this.carolSay('carolMo4', [['ring', () => ca.gesture('tilt', 1, 0.35)]]);
      ca.reach('R', null, { rate: 2.5 });
      await this.carolSay('carolMo5', [['fly', () => ca.gesture('chin', 1, 0.3)]]);
      ca.lookAt(cock, 0.5);
      cb.lookHome = () => () => cock;
      { const y0 = carol.root.rotation.y, y1 = yawTo(CAROL_IN, AIRFRAME); tween(0.9, (k) => (carol.root.rotation.y = y0 + wrap(y1 - y0) * ease.inOut(k))); }
    }
    player.lookAt(null);
    // out to the prototype: the crew at its pre-flight
    this.powers.markerTarget = { pos: JET_SPOT.clone().setY(3), label: 'The prototype' };
    this.giveControl('The prototype, on the apron');
    await waitFor(() => player.position.distanceTo(JET_SPOT) < 26);
    const chief = crew[0];
    let morning = null;
    if (chief) { chief.anim.lookAt(this.headOf(player.rig), 0.7); morning = this.perform(chief.body, 'mechMo1', [['Morning', 'open']]); }
    // (and the ring waits for him to finish: at a run Hal was on the notice's mark before "in a mood")
    await Promise.all([waitFor(() => player.position.distanceTo(JET_SPOT) < NOTICE_AT), morning]);
    this.powers.markerTarget = null;
    // the ring: a price on him, on the open channels
    this.takeControl();
    player.turnTo(yawTo(player.position, JET_SPOT));
    // he stops, and lifts his hand to it: the ring's light, under the morning sun
    const lift = V(0, 0, 0), ringP = V(0, 0, 0), ringAt = () => this.ring.getWorldPosition(ringP);
    player.animator.reach('R', () => { const y = player.yaw; return lift.copy(player.position).add(V(Math.sin(y) * 0.34 - Math.cos(y) * 0.1, 1.24, Math.cos(y) * 0.34 + Math.sin(y) * 0.1)); }, { pole: V(-0.6, -0.8, -0.1), rate: 5 });
    player.lookAt(ringAt, 0.8);
    this.ringGlow = 2.2;
    audio.ringChime?.();
    await wait(0.5);
    {
      const y = player.yaw, fwd = V(Math.sin(y), 0, Math.cos(y)), left = V(fwd.z, 0, -fwd.x), p = player.position;
      const head = V(p.x, p.y + 1.62, p.z), hand = ringAt().clone();
      director.cut(hand.clone().addScaledVector(fwd, 1.05).addScaledVector(left, 0.38).add(V(0, -0.12, 0)), hand.clone().lerp(head, 0.45), 34);
      director.move(hand.clone().addScaledVector(fwd, 0.85).addScaledVector(left, 0.3).add(V(0, -0.08, 0)), hand.clone().lerp(head, 0.45), 9, ease.inOut, 32);
    }
    await this.say('ringBounty1');
    await this.say('ringBounty2');
    this.ringGlow = 0.6;
    player.animator.reach('R', null, { rate: 4 });
    player.lookAt(null);
    await this.halClose(0.9);
    await this.say('halBounty1');
  }

  // ---------------------------------------------------------------- 2. Wanted
  // (Ours, after the comic's hunters.) The Faceless Hunter on the apron, in front of the crew and the hangar's open door.
  // Carol clears the apron; he can't change where anyone can see him, and the hunter's nets come for Hal Jordan, who has
  // only his feet: out of their sight (the truck, the jet, round a hangar's corner), T, and then it's a fight. Beaten,
  // the hunter steps away to his ship with the word that he isn't the only one, and the ring hears two more ships
  // coming down over Coast City.
  async onTheRun() {
    const { ui, director, audio, player, powers } = this;
    this.takeControl();
    ui.objective(null);
    const f = this.stageField(), crew = await this.addCrew();
    ui.clock(this.save.info('hunted').clock);
    // from its own checkpoint: where Monday left him, on the apron with the jet ahead
    if (this.current !== f) {
      this.enterFerris(V(12, 0, -12), yawTo(V(12, 0, -12), JET_SPOT));
      this.ambience(audio.wind(0.03));
      f.focus(V(10, 0, -16));
    }
    // the ring's powers on the field (before the hunter's a target: attach clears them), off while he's in his clothes;
    // no battery here, only his will (a ring run dry in the middle of it would leave nothing to do)
    powers.attach({ scene: f.scene, physics: f.physics, ...f.airBounds() });
    Object.assign(powers.enabled, { hud: false, constructs: false, flight: false });
    powers.regen = 0.9;
    const hunter = this.hunter ?? this.addHunter();
    if (!hunter) return this.huntMissing();
    // he's there on the apron, where there was nobody: forming out of the shimmer between Hal and the jet's crew, clear
    // of its wing (the wing's tip is at z -19.5: placed by the tail, the cameras round him were inside it)
    const at = V(17, 0, -15.5);
    hunter.place(at, yawTo(at, player.position));
    const hu = hunter.rig.u;
    hu.uDissolveOn.value = 1; hu.uDissolveSign.value = -1; hu.uDissolve.value = -0.1;
    hunter.shimmer.visible = true;
    hunter.shimmer.position.copy(at);
    const hp = player.position.clone(), toHun = at.clone().sub(hp).setY(0).normalize(), side = V(toHun.z, 0, -toHun.x);
    director.cut(hp.clone().addScaledVector(toHun, -2.6).addScaledVector(side, -1.1).add(V(0, 1.75, 0)), at.clone().add(V(0, 1.2, 0)), 40);
    if (ui.dark?.() ?? true) await ui.fade(0, 0.6);
    audio.riser?.(1.4, 0.2);
    player.lookAt(this.hunterHead(), 0.8);
    await tween(1.4, (k) => { hu.uDissolve.value = -0.1 + k * 1.25; hunter.shimmer.material.opacity = 0.35 * Math.sin(Math.PI * k); }, ease.linear);
    hu.uDissolveOn.value = 0;
    hunter.shimmer.visible = false;
    for (const c of crew) c.anim.lookAt(this.hunterHead(), 0.7);
    // close on him: the face that isn't one
    const head = this.hunterHead()().clone(), fwd = V(Math.sin(hunter.yaw), 0, Math.cos(hunter.yaw)), hs = V(fwd.z, 0, -fwd.x);
    director.cut(head.clone().addScaledVector(fwd, 1.5).addScaledVector(hs, 0.4).add(V(0, -0.1, 0)), head.clone().add(V(0, -0.05, 0)), 32);
    await this.say('hunterF1');
    // the man at the tool chest goes to him
    const mech = crew[1];
    if (mech) {
      mech.anim.lookAt(this.hunterHead(), 0.8);
      const to = at.clone().add(mech.at.clone().sub(at).setY(0).setLength(3.0));
      // the two of them side on, from the open apron to the west (the tug and the desert behind them)
      const mid = to.clone().lerp(at, 0.5), across = V(-(to.z - at.z), 0, to.x - at.x).normalize();
      if (across.x > 0) across.negate();
      director.cut(mid.clone().addScaledVector(across, 5.2).add(V(0, 1.55, 0)), mid.clone().add(V(0, 1.15, 0)), 40);
      const walk = this.crewWalk(mech, to, 1.4);
      await wait(0.6);
      this.perform(mech.body, 'mechMo2', [['Hey', 'open'], ['restricted', 'open']]);
      await walk;
      // the gauntlet turned on him: he backs off, his hands up
      hunter.face(yawTo(at, mech.rig.root.position), 1, 99);
      hunter.anim.reach('R', () => hunter.local(-0.2, 1.42, 0.6, hunter.rh), { pole: V(-0.8, -0.5, -0.2), rate: 8 });
      hunter.muzzle.material.opacity = 0.7;
      hunter.rig.bonePosition('hand_R', hunter.muzzle.position);
      audio.riser?.(0.6, 0.1);
      this.handsUp(mech, true);
      await this.crewWalk(mech, mech.at.clone(), 1.0, true);
    }
    hunter.face(yawTo(at, player.position), 1, 99);
    hunter.release();
    {
      const p = player.position, hh = this.hunterHead()().clone(), toHal = p.clone().sub(at).setY(0).normalize(), sd = V(toHal.z, 0, -toHal.x);
      director.cut(hh.clone().addScaledVector(toHal, -1.6).addScaledVector(sd, 0.55).add(V(0, 0.12, 0)), p.clone().add(V(0, 1.4, 0)), 36);
    }
    await this.say('hunterF2');
    // and Carol, out of the hangar's door: everybody in
    const carol = this.carol;
    if (carol) {
      const door = HANGAR_MOUTH.clone().add(V(1.2, 0, 1.5));
      carol.root.position.copy(door.clone().add(V(0, 0, 3)));
      carol.root.rotation.y = Math.PI;
      this.carolAnim.lookAt(this.hunterHead(), 0.7);
      this.cb.lookHome = () => this.hunterHead();
      this.cb.stance(null); // (not hands on her hips: she's calling them in)
      director.cut(door.clone().add(V(-2.6, 1.6, -4.5)), door.clone().add(V(0, 1.4, 0)), 38);
      const walk = this.carolTo(door, 2.6);
      await wait(0.4);
      await this.carolSay('carolHunt1', [['Everybody', 'open'], ['Now', 'cut']]);
      await walk;
    }
    // the crew run for the hangar's door, and from inside it they turn and watch
    for (const c of crew) { this.handsUp(c, false); c.runIn = this.crewRun(c); }
    {
      // from inside the hangar over Carol's shoulder, out through the door: the crew running in at the camera, the
      // hunter and Hal on the apron beyond
      const out = V(13, 1.2, -16);
      director.cut(HANGAR_MOUTH.clone().add(V(-0.4, 1.7, 5.4)), out, 40);
      director.move(HANGAR_MOUTH.clone().add(V(0.2, 1.6, 4.4)), out.clone().add(V(-4, 0, 6)), 5, ease.inOut, 44);
    }
    this.say('mechHunt1', { skip: false });
    await Promise.race([Promise.all(crew.map((c) => c.runIn)), wait(10)]);
    // control: get out of their sight, then T. The hunter's nets are slow for a man on foot, and lead him less.
    this.witnesses = crew;
    this.hunt = { canChange: true, badge: true, caught: 0 };
    hunter.snare = (dur, civilian) => this.snareHal(dur, civilian);
    hunter.onCaught = () => this.huntCaught();
    hunter.engage({ civilian: true });
    this.giveControl('Get out of sight · then T to change');
    wait(1.2).then(() => this.bark('halHunt0'));
    wait(3.5).then(() => { if (this.civilian) this.ringSay('ringHide1'); });
    await waitFor(() => !this.civilian || this.hunt.failed);
    if (this.hunt.failed) return this.huntFailed();
    // the suit: now it's a fight
    this.hunt.canChange = false;
    this.hunt.badge = false;
    ui.watching(null);
    this.witnesses = [];
    hunter.engage({ civilian: false });
    this.hud.boss('The Faceless Hunter', 1, hunter.yieldAt);
    const bar = onFrame(() => this.hud.boss('The Faceless Hunter', hunter.health, hunter.yieldAt));
    ui.objective('The Faceless Hunter');
    wait(0.8).then(() => this.bark('halHunt1'));
    let yielded = false;
    hunter.onYield = () => { yielded = true; };
    await waitFor(() => yielded);
    bar();
    this.hud.boss(null);
    await this.hunterGoes();
    // (the hunt through Coast City comes here when it's built; for now on to the lake)
    await ui.fade(1, 1.4);
  }

  // The hunter, from his model (Characters.js `faceless`): made once, on the field, kept to the apron in front of the
  // hangars and round the jet, the truck and the stand.
  addHunter() {
    const f = this.ferrisScene, gltf = this.assets.characters.faceless;
    if (!gltf) { console.warn('Fear: no model for the Faceless Hunter'); return null; }
    const J = JET_SPOT;
    this.hunter = new Hunter({
      gltf, scene: f.scene, physics: f.physics, powers: this.powers, player: this.player, audio: this.audio, director: this.director, mocap: this.mocap,
      ground: (x, z) => f.groundAt(x, z), centre: V(6, 0, -30), radius: 33,
      blocks: [{ x: J.x, z: J.z, r: 5.5 }, { x: J.x - 12, z: J.z + 12.5, r: 3.6 }, { x: J.x + 4.4, z: J.z + 2.3, r: 1.4 }, { x: J.x + 12.6, z: J.z, r: 2 }],
    });
    f.updaters.push((dt) => this.hunter?.update(dt));
    return this.hunter;
  }
  // (the hunter this was asked of, not whoever `this.hunter` is by then: Carol was still looking at him after he'd gone)
  hunterHead() { const p = V(0, 0, 0), h = this.hunter; return () => h.rig.bonePosition('head', p); }

  // A crewman walked (or backed, `back`: facing where he came from) to a point at a speed, on the mocap.
  crewWalk(c, to, speed, back = false) {
    const root = c.rig.root, from = root.position.clone(), d = from.distanceTo(to), yaw0 = root.rotation.y;
    if (!back) root.rotation.y = yawTo(from, to);
    c.loco.speed = speed * (back ? 0.6 : 1);
    return tween(Math.max(0.3, d / speed), (k) => root.position.lerpVectors(from, to, k), ease.linear).then(() => { c.loco.speed = 0; if (back) root.rotation.y = yaw0; });
  }
  // both hands up, palms out (or down again)
  handsUp(c, on) {
    const r = c.rig.root, p = { L: V(0, 0, 0), R: V(0, 0, 0) };
    for (const [side, x] of [['L', 0.32], ['R', -0.32]]) {
      if (!on) { c.anim.reach(side, null, { rate: 4 }); continue; }
      c.anim.reach(side, () => { const y = r.rotation.y, s = Math.sin(y), co = Math.cos(y); return p[side].set(r.position.x + co * x + s * 0.28, r.position.y + 1.72, r.position.z - s * x + co * 0.28); }, { rate: 6, pole: V(side === 'L' ? 0.9 : -0.9, -0.6, -0.2) });
    }
  }
  // Running for the hangar's door and just in; there they turn and watch the apron from the door (that's when they
  // count as witnesses: running, their backs are to him). Resolves when they're in.
  crewRun(c) {
    const door = HANGAR_MOUTH.clone().add(V(c.seed % 2 ? 2.5 : -2, 0, 0)), inside = door.clone().add(V(c.seed % 2 ? 1.5 : -1, 0, 4.5));
    const root = c.rig.root, pts = [door, inside];
    let i = 0, done = null;
    const inn = new Promise((r) => (done = r));
    c.active = false;
    c.faceTo = null;
    c.anim.lookAt(null);
    c.stopRun?.();
    c.stopRun = onFrame((dt) => {
      if (this.paused || dt <= 0) return;
      const to = pts[i];
      if (!to) {
        c.loco.speed = 0;
        c.faceTo = yawTo(root.position, this.player.position);
        root.rotation.y += wrap(c.faceTo - root.rotation.y) * Math.min(1, dt * 3);
        return;
      }
      const d = root.position.distanceTo(to);
      if (d < 0.4) {
        if (++i >= pts.length) { c.active = true; c.anim.lookAt(this.headOf(this.player.rig), 0.6); done(); }
        return;
      }
      const sp = i === 0 ? 5.6 : 2.6;
      root.rotation.y += wrap(yawTo(root.position, to) - root.rotation.y) * Math.min(1, dt * 8);
      root.position.addScaledVector(_d.copy(to).sub(root.position).setY(0).normalize(), Math.min(d, sp * dt));
      c.loco.speed = sp;
    });
    return inn;
  }
  // Carol to a point at a walk or a run
  carolTo(to, speed) {
    const c = this.carol, loco = this.carolLoco, from = c.root.position.clone(), d = from.distanceTo(to);
    c.root.rotation.y = yawTo(from, to);
    loco.speed = speed;
    return tween(Math.max(0.3, d / speed), (k) => c.root.position.lerpVectors(from, to, k), ease.linear).then(() => { loco.speed = 0; });
  }

  // A net round him: held where he stands (or hangs), for `dur`. On foot, in his clothes, the hunter comes to collect
  // him: the ring burns it off him, at a cost, twice; the third time he's taken.
  snareHal(dur, civilian) {
    const { player, audio, director } = this;
    if (this.snared > 0) return;
    this.snared = dur;
    audio.impact?.(0.5);
    director.shake(0.15, 0.3);
    player.speedScale = 0.04;
    player.flyScale = 0.04;
    // (the hunter's own net round him: three webs stood about him and one across his chest; a wireframe ball read
    // as a placeholder)
    const wrapNet = (this.netWrap ??= (() => {
      const g = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.42, 0.34, 0.85), blending: THREE.AdditiveBlending, transparent: true, opacity: 0.7, depthWrite: false, side: THREE.DoubleSide }); // (dim: four webs over each other bloomed white over him)
      const geo = netGeometry();
      for (let i = 0; i < 3; i++) { const w = new THREE.Mesh(geo, mat); w.rotation.y = (i / 3) * Math.PI; w.scale.set(0.85, 1.35, 1); g.add(w); }
      const belt = new THREE.Mesh(geo, mat);
      belt.rotation.x = Math.PI / 2;
      belt.scale.setScalar(0.75);
      g.add(belt);
      return g;
    })());
    this.ferrisScene.scene.add(wrapNet);
    const fly0 = player.flyScale === 0.04 ? 1 : player.flyScale;
    const follow = onFrame((dt) => {
      if (this.paused) return;
      wrapNet.position.copy(player.position).add(V(0, 0.95, 0));
      wrapNet.rotation.y += dt * 0.8;
      this.snared -= dt;
      if (civilian && this.hunter?.collect && this.hunter.position.distanceTo(player.position) < 1.6 && !this.hunt.taking) this.hunter.onCaught?.();
      if (this.snared <= 0) {
        follow();
        wrapNet.removeFromParent();
        player.speedScale = 1;
        player.flyScale = fly0;
        // (out of it before he got there: he goes back to his range)
        if (this.hunter?.collect) { this.hunter.collect = false; this.hunter.cool = 1.5; }
      }
    });
    if (civilian && this.hunter) { this.hunter.cool = 99; this.hunter.collect = true; }
  }
  // he got to him in the net: the ring burns it off, and Hal's thrown clear (a cost to the charge); a third time, he's taken
  async huntCaught() {
    const { player, powers, audio } = this, h = this.hunter;
    this.hunt.taking = true;
    this.hunt.caught++;
    if (this.hunt.caught >= 3) { this.hunt.failed = true; return; }
    this.snared = 0; // (the net's off: its frame loop puts his speed back)
    h.collect = false;
    audio.ringChime?.();
    this.ringGlow = 5;
    powers.setCharge(Math.max(5, powers.charge - 15));
    h.expose(1.2);
    player.dash?.(_d.copy(player.position).sub(h.position).setY(0).normalize(), 6, 0.3);
    this.ringSay('ringCaught1');
    await wait(0.6);
    this.ringGlow = 0.6;
    h.cool = 2.4;
    this.hunt.taking = false;
    if (this.hunt.caught === 1) this.bark('halCaught1');
  }
  async huntFailed() {
    const { ui } = this;
    this.takeControl();
    await wait(0.4);
    await ui.fade(1, 1.0);
    await ui.screen({ kicker: 'The Faceless Hunter', title: 'TAKEN', body: 'His nets are slow for a man on foot: run across them, not away. Get something solid between you and the crew (the truck, the jet, a hangar’s corner), then change.', buttons: ['Try again'] });
    this.save.resumeAfterReload(this.checkpointId);
    await new Promise(() => {});
  }

  // Beaten: down on one knee; the word that he isn't the only one; and he steps away to his ship.
  async hunterGoes() {
    const { director, player, audio } = this, h = this.hunter;
    this.takeControl();
    this.powers.holster?.();
    if (player.flying) await this.touchDown();
    h.disengage();
    const p = player.position, at = h.position.clone(), toHal = p.clone().sub(at).setY(0).normalize(), sd = V(toHal.z, 0, -toHal.x);
    h.face(yawTo(at, p), 1, 99);
    player.turnTo(yawTo(p, at));
    player.lookAt(this.hunterHead(), 0.8);
    director.cut(at.clone().addScaledVector(toHal, 2.4).addScaledVector(sd, 1.1).add(V(0, 1.2, 0)), at.clone().add(V(0, 1.0, 0)), 38);
    await this.say('hunterF3');
    await this.say('hunterF4');
    // the shimmer round him, and he's gone
    const hu = h.rig.u;
    hu.uDissolveOn.value = 1; hu.uDissolveSign.value = 1; hu.uDissolve.value = -0.1;
    h.shimmer.visible = true;
    h.shimmer.position.copy(at);
    audio.riser?.(1.0, 0.15);
    await tween(1.1, (k) => { hu.uDissolve.value = -0.1 + k * 1.25; h.shimmer.material.opacity = 0.35 * Math.sin(Math.PI * k); }, ease.linear);
    h.sparks(at.clone().add(V(0, 1.1, 0)), 26, [[1.6, 1.4, 2.6, 1], [0.3, 0.3, 0.7, 0]]);
    h.dispose();
    this.hunter = null;
    player.lookAt(null);
    // and the people who were watching him, back to Hal
    const halHead = this.headOf(player.rig);
    if (this.carol) { this.carolAnim.lookAt(halHead, 0.6); this.cb.lookHome = () => halHead; }
    for (const c of this.crew ?? []) c.anim.lookAt(halHead, 0.6);
    // the ring: where the others are
    this.ringGlow = 2.2;
    await this.halClose(1.0);
    await this.say('ringHunt1');
    this.ringGlow = 0.6;
    await this.say('halHunt2');
  }

  // (the Faceless Hunter's model isn't in yet: on past him to the next chapter, or free roam)
  async huntMissing() {
    const { ui } = this;
    this.takeControl();
    await ui.fade(1, 1.2);
    const go = await ui.screen({ kicker: 'Part Eight · Fear', title: 'STILL BEING MADE', body: 'The Faceless Hunter is still being made: his fight starts here once he is. Go on to the next chapter, or back to free roam.', buttons: ['Go on: Abin Sur’s son', 'Free roam'] });
    if (go === 0) return;
    RoamSave.resumeAfterReload('world');
    await new Promise(() => {});
  }

  // (the rest of Part Eight isn't built yet: back to free roam)
  async toBeContinued(body = 'Yellow rings are finding their bearers. The rest of Part Eight is still to come.') {
    const { ui } = this;
    this.takeControl();
    await ui.fade(1, 1.2);
    await ui.screen({ kicker: 'Part Eight · Fear', title: 'TO BE CONTINUED', body, buttons: ['Free roam'] });
    RoamSave.resumeAfterReload('world');
    await new Promise(() => {});
  }

  // ---------------------------------------------------------------- 3. Abin Sur's son
  // (The comic's, "Wanted: Hal Jordan" #17: Amon Sur thinks the ring must choose him if he kills its bearer beside it;
  // he blames the Corps for his father's absence; Hal dares him to shoot and calls him a coward for sending hunters,
  // and his hand shakes. Then a Sinestro Corps ring chooses him. Ours: our Abin Sur lies on Oa, so it's the lake where
  // his ship came down; the ring drunk dry by the hunter's net, lit again by will; the words.) Near midnight, the
  // shore: Hal on one knee on the rise where Abin Sur lay against the hull, his wrists bound in a hunter's light.
  async abinsSon() {
    const { ui, director, audio, player, powers } = this;
    this.takeControl();
    ui.objective(null);
    ui.clock(this.save.info('amon').clock);
    this.hunt = null;
    this.witnesses = [];
    const site = this.lakeAtNight();
    // Hal in his clothes, the ring all but dark
    if (player.rig === this.suit) { player.setRig(this.hal); this.attachRing(this.ring, this.hal); powers.suited = false; player.speedScale = 1; }
    this.civilian = true;
    Object.assign(powers.enabled, { hud: false, constructs: false, flight: false });
    this.hud.show(false);
    powers.setCharge(0);
    this.ringGlow = 0.04;
    for (const side of ['L', 'R']) player.animator.reach(side, null, { rate: 30 });
    const fwd = V(Math.sin(ABIN_YAW), 0, Math.cos(ABIN_YAW)), left = V(fwd.z, 0, -fwd.x);
    const K = ABIN_SPOT.clone().addScaledVector(fwd, 0.6);
    K.y = terrainHeight(K.x, K.z);
    // (enterCrash binds the powers to the lake but doesn't put him in it: spawn him there)
    player.spawn(site.physics, site.scene, K, ABIN_YAW);
    player.ground = terrainHeight;
    player.autoAnim = false;
    player.animator.play(still(POSES.kneel, 0.5), 0);
    const cuffs = this.bindHands();
    // Amon: out of the dark along the shore, to stand over him
    const amon = this.addAmon(site), am = this.amonAnim;
    const A = K.clone().addScaledVector(fwd, 2.9);
    A.y = terrainHeight(A.x, A.z);
    const from = A.clone().addScaledVector(left, 16).addScaledVector(fwd, 2.5);
    from.y = terrainHeight(from.x, from.z);
    amon.root.position.copy(from);
    amon.root.rotation.y = yawTo(from, A);
    const amonHead = (() => { const p = V(0, 0, 0); return () => amon.bonePosition('head', p); })();
    const halHead = this.headOf(player.rig);
    am.lookAt(halHead, 0.6);
    // the wreck, the water, and him on his knees in front of it
    director.cut(K.clone().addScaledVector(fwd, 8).addScaledVector(left, -4.5).add(V(0, 1.5, 0)), K.clone().addScaledVector(fwd, -1.2).add(V(0, 0.9, 0)), 40);
    director.move(K.clone().addScaledVector(fwd, 6.2).addScaledVector(left, -3.4).add(V(0, 1.3, 0)), K.clone().addScaledVector(fwd, -1).add(V(0, 0.85, 0)), 9, ease.inOut, 38);
    ui.loadEnd?.();
    await ui.fade(0, 1.8);
    await wait(0.8);
    await this.say('halAmon0');
    // footsteps on the shingle: he looks up
    player.lookAt(amonHead, 0.55);
    director.cut(halHead().clone().addScaledVector(fwd, -0.9).addScaledVector(left, -0.45).add(V(0, 0.18, 0)), A.clone().lerp(from, 0.5).add(V(0, 1.4, 0)), 42);
    director.move(halHead().clone().addScaledVector(fwd, -0.8).addScaledVector(left, -0.4).add(V(0, 0.15, 0)), A.clone().add(V(0, 1.45, 0)), 7, ease.inOut, 38);
    await this.amonWalk(from, A, 1.25);
    amon.root.rotation.y = yawTo(A, K);
    // his father's face
    await this.amonShot(1.1);
    await this.say('halAmon1');
    await this.amonSay('amonS1', [['know', () => am.gesture('nod', 0.6, 0.3)]]);
    await this.halKneelShot(1.0);
    await this.say('halAmon2');
    await this.amonShot(1.0, -1);
    await this.amonSay('amonS2', [['died', () => am.gesture('tilt', 0.7, 0.3)], ['stranger', 'open']]);
    await this.halKneelShot(0.9, -1);
    await this.say('halAmon3');
    await this.twoShot(1.2);
    await this.amonSay('amonS3', [['nearest', 'open'], ['here', () => am.gesture('nod', 0.8, 0.3)]]);
    await this.halKneelShot(0.9);
    player.animator.gesture('tilt', 0.7, 0.3);
    await this.say('halAmon4');
    await this.amonShot(1.0, 1);
    await this.amonSay('amonS4', [['Corps', 'open'], ['name', () => am.gesture('shake', 0.7, 0.3)]]);
    // the weapon in his bracer, up at Hal's face
    const muzzle = this.amonAim(halHead);
    audio.riser?.(1.2, 0.12);
    await this.overAmonShot(1.2);
    await this.say('halAmon5');
    await this.halKneelShot(1.0, -1);
    await this.say('halAmon6');
    // his hand: it shakes
    this.amonShake = 1;
    await this.handShot(1.0);
    await wait(0.9);
    await this.amonSay('amonS5');
    await this.halKneelShot(1.1);
    await this.say('halAmon7');
    await this.say('halAmon8');
    await this.amonShot(1.4, -1, 30);
    await wait(1.2);
    // he lowers it
    this.amonShake = 0;
    am.reach('R', null, { rate: 2.5 });
    tween(0.8, (k) => (muzzle.material.opacity = 0.9 * (1 - k)));
    await wait(0.9);
    await this.amonSay('amonS6');
    // and goes, along the shore the other way, into the dark
    const E = A.clone().addScaledVector(left, -15).addScaledVector(fwd, 5);
    E.y = terrainHeight(E.x, E.z);
    am.lookAt(null);
    director.cut(K.clone().addScaledVector(fwd, -1.6).addScaledVector(left, -1.8).add(V(0, 1.25, 0)), A.clone().lerp(E, 0.4).add(V(0, 1.2, 0)), 42);
    player.lookAt(amonHead, 0.4);
    await this.amonWalk(A, E, 1.3);
    this.amonAt = E;
    // ---- alone: the ring, lit again by will
    await this.willTheRing(cuffs);
    // he gets up off his knee (the pose crossfaded, not snapped: standDown's locomotion alone popped him upright)
    player.animator.play(still(POSES.stand, 0.9), 0.9);
    await wait(1.0);
    this.standDown();
    player.turnTo(yawTo(K, E));
    player.lookAt(amonHead, 0.6);
    await wait(0.6);
    // ---- the yellow ring finds him
    await this.yellowRingFinds(E, K);
    // his ring: what that was
    player.lookAt(null);
    director.cut(halHead().clone().addScaledVector(V(Math.sin(player.yaw), 0, Math.cos(player.yaw)), 1.4).add(V(0, -0.05, 0)), halHead().clone(), 34);
    this.ringGlow = 1.2;
    await this.say('ringAmon1');
    await this.say('halAmon9');
    await wait(0.8);
    this.amonRig?.root.removeFromParent();
    // (on into every Lantern)
  }

  // The lake by night, weeks on: the shore as Part One left it, the fires out, the lantern in its pocket.
  lakeAtNight() {
    const { audio, powers } = this;
    const site = this.setupCrash({ body: false });
    this.removeAbin?.();
    site.cold();
    this.enterCrash();
    powers.hazards.length = 0; // (enterCrash's: the fires' burn, and they're out)
    if (this.lanternScene === site) this.pocketLantern();
    this.ambience(audio.water(0.1), audio.wind(0.06), audio.crickets(0.03), audio.pad([73.4, 110, 146.8], 0.03, { cutoff: 360 }));
    return site;
  }

  // Amon Sur (Characters.js createAmonSur), on the mocap, with his father's gestures' scale.
  addAmon(site) {
    if (this.amonRig) { if (this.amonRig.root.parent !== site.scene) site.scene.add(this.amonRig.root); return this.amonRig; }
    const rig = (this.amonRig = createAmonSur(this.assets.characters.abin));
    site.scene.add(rig.root);
    const anim = (this.amonAnim = new Animator(rig)), loco = (this.amonLoco = new Locomotion(this.mocap));
    loco.scale = rig.hipsHeight / this.mocap.hipsHeight;
    anim.play(loco, 0);
    anim.look.maxYaw = 0.8;
    anim.feet.ground = terrainHeight;
    const body = (this.amonBody = new BodyLanguage(rig, anim, { lookHome: null, scale: 1, reach: 0.6, shift: null }));
    site.updaters.push((dt) => { body.update(dt); anim.update(dt); amonFrame(rig, this.engine.camera); });
    return rig;
  }
  amonSay(key, cues, extra) { return this.perform(this.amonBody, key, cues, extra); }
  // walked from a point to another on the shore, at a pace, the ground under him
  amonWalk(from, to, speed) {
    const root = this.amonRig.root, loco = this.amonLoco, d = from.distanceTo(to);
    root.rotation.y = yawTo(from, to);
    loco.speed = speed;
    return tween(Math.max(0.4, d / speed), (k) => { root.position.lerpVectors(from, to, k); root.position.y = terrainHeight(root.position.x, root.position.z); }, ease.linear).then(() => { loco.speed = 0; });
  }
  // The weapon in his bracer up at Hal's face: his right arm out, short of straight (held straight it shakes on its
  // own: the shaking here is his), its muzzle lit at the back of his hand. `amonShake` adds his tremor.
  amonAim(at) {
    const rig = this.amonRig, sh = V(0, 0, 0), tgt = V(0, 0, 0), dir = V(0, 0, 0);
    this.amonShake = 0;
    this.amonAnim.reach('R', () => {
      rig.bonePosition('upperArm_R', sh);
      dir.copy(at()).sub(sh).normalize();
      tgt.copy(sh).addScaledVector(dir, 0.5);
      if (this.amonShake) { const t = this.engine.time ?? 0; tgt.x += Math.sin(t * 57) * 0.006 * this.amonShake; tgt.y += Math.sin(t * 43 + 1) * 0.008 * this.amonShake; tgt.z += Math.sin(t * 61 + 2) * 0.005 * this.amonShake; }
      return tgt;
    }, { rate: 4, pole: V(-0.7, -0.6, -0.3) });
    // (the light in front of his palm, toward Hal: at the hand's bone it sat inside the wrist)
    const m = (this.amonMuzzle ??= new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,240,230,1)', 'rgba(255,90,60,0.35)'), color: 0xff9a7a, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 })));
    m.scale.setScalar(0.24);
    this.site.scene.add(m);
    const follow = onFrame((dt, t) => {
      if (!m.parent) { follow(); return; }
      rig.bonePosition('hand_R', m.position);
      m.position.addScaledVector(_d.copy(at()).sub(m.position).normalize(), 0.1);
      m.scale.setScalar(0.22 + 0.03 * Math.sin((t ?? 0) * 23));
    });
    tween(0.6, (k) => (m.material.opacity = 0.9 * k));
    return m;
  }

  // His wrists held together in front of him in a band of the hunter's light (IK, and a glowing band between the hands).
  bindHands() {
    const { player } = this, rig = () => player.rig, hips = V(0, 0, 0), p = { L: V(0, 0, 0), R: V(0, 0, 0) };
    for (const [side, x] of [['L', 0.045], ['R', -0.045]]) {
      player.animator.reach(side, () => {
        rig().bonePosition('hips', hips);
        const y = player.yaw, f = V(Math.sin(y), 0, Math.cos(y)), l = V(f.z, 0, -f.x);
        return p[side].copy(hips).addScaledVector(f, 0.3).addScaledVector(l, x).add(V(0, 0.08, 0));
      }, { rate: 8, pole: V(side === 'L' ? 0.9 : -0.9, -0.7, -0.2) });
    }
    // a ring of the hunter's light round each wrist, a short link of it between them (a solid bar between the hands read
    // as a white paper cuff under the bloom)
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.7, 0.55, 1.4), blending: THREE.AdditiveBlending, transparent: true, opacity: 0.85, depthWrite: false });
    const band = new THREE.Group(), cuffL = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.011, 8, 28), mat), cuffR = new THREE.Mesh(cuffL.geometry, mat);
    const link = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 1, 6, 1, true), mat);
    band.add(cuffL, cuffR, link);
    band.material = mat;
    this.site.scene.add(band);
    const a = V(0, 0, 0), b = V(0, 0, 0), ea = V(0, 0, 0), eb = V(0, 0, 0), up = V(0, 1, 0), z = V(0, 0, 1), centre = V(0, 0, 0);
    const stop = onFrame((dt, t) => {
      // each ring round its wrist: a few centimetres up the forearm from the hand's bone, turned to the forearm's line
      rig().bonePosition('hand_L', a); rig().bonePosition('hand_R', b);
      rig().bonePosition('foreArm_L', ea); rig().bonePosition('foreArm_R', eb);
      cuffL.position.copy(a).lerp(ea, 0.12); cuffL.quaternion.setFromUnitVectors(z, _d.copy(a).sub(ea).normalize());
      cuffR.position.copy(b).lerp(eb, 0.12); cuffR.quaternion.setFromUnitVectors(z, _d.copy(b).sub(eb).normalize());
      link.position.copy(cuffL.position).lerp(cuffR.position, 0.5);
      link.scale.set(1, cuffL.position.distanceTo(cuffR.position), 1);
      link.quaternion.setFromUnitVectors(up, _d.copy(cuffR.position).sub(cuffL.position).normalize());
      centre.copy(link.position); // (the group stays at the origin: its pieces are placed in the world)
      mat.opacity = 0.65 + 0.15 * Math.sin((t ?? 0) * 7);
    });
    return { band, centre, release: () => { stop(); band.removeFromParent(); cuffL.geometry.dispose(); link.geometry.dispose(); for (const s2 of ['L', 'R']) player.animator.reach(s2, null, { rate: 4 }); } };
  }

  // Alone, the ring dark: hold the left button or Space and it lights by his will (let go and it fades), the band
  // round his wrists breaking as it fills.
  async willTheRing(cuffs) {
    const { ui, director, input, audio, player, hud } = this, g = this.engine.gradeUniforms;
    const ringP = V(0, 0, 0), ringAt = () => this.ring.getWorldPosition(ringP);
    player.lookAt(ringAt, 0.8);
    // (low and close on his bound hands, the ring on the right one, his face above them)
    const head = this.headOf(player.rig)().clone(), y = player.yaw, f = V(Math.sin(y), 0, Math.cos(y)), l = V(f.z, 0, -f.x);
    const hands = cuffs.centre.clone();
    director.cut(hands.clone().addScaledVector(f, 0.85).addScaledVector(l, 0.3).add(V(0, 0.12, 0)), hands.clone().lerp(head, 0.35), 36);
    director.move(hands.clone().addScaledVector(f, 0.7).addScaledVector(l, 0.24).add(V(0, 0.1, 0)), hands.clone().lerp(head, 0.3), 6, ease.inOut, 34);
    await wait(0.6);
    await this.say('halAmonWill');
    const el = document.createElement('div');
    el.style.cssText = 'position:fixed;left:50%;top:50%;width:120px;height:120px;margin:-60px 0 0 -60px;pointer-events:none;z-index:6;opacity:0;transition:opacity .6s';
    el.innerHTML = '<svg viewBox="0 0 120 120" width="120" height="120"><circle cx="60" cy="60" r="52" fill="none" stroke="rgba(150,255,190,.3)" stroke-width="2"/><circle id="wk" cx="60" cy="60" r="52" fill="none" stroke="rgba(120,255,170,.95)" stroke-width="4" stroke-linecap="round" stroke-dasharray="326.7" stroke-dashoffset="326.7" transform="rotate(-90 60 60)"/></svg>';
    document.body.appendChild(el);
    const arc = el.querySelector('#wk');
    el.style.opacity = '1';
    hud.tutorial({ kicker: 'The ring', n: 1, of: 1, title: 'Will', html: 'The ring is dry. <b>Hold</b> the <kbd>left button</kbd> or <kbd>Space</kbd> and light it.' });
    ui.cinematic(false);
    ui.objective('Light the ring');
    const st = (this.willState = { k: 0 });
    const hum = audio.pad?.([110, 164.8, 220], 0, { cutoff: 600, fadeIn: 0.5 });
    // the ring's light between his hands as it comes (the ring itself is under his fingers, bound)
    // (drawn over his fingers: tested against their depth, the ring's own place, it was hidden by them)
    const lit = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(235,255,240,1)', 'rgba(60,255,120,0.35)'), color: 0x8dffb0, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true, opacity: 0 }));
    lit.renderOrder = 10;
    this.site.scene.add(lit);
    const litAt = onFrame(() => lit.position.copy(ringAt()));
    await new Promise((resolve) => {
      const stop = onFrame((dt) => {
        if (this.paused || dt <= 0) return;
        const hold = input.down('Mouse0') || input.down('Space');
        st.k = hold ? Math.min(1, st.k + dt / 3.2) : Math.max(0, st.k - dt / 2.4);
        const k = st.k;
        arc.setAttribute('stroke-dashoffset', String(326.7 * (1 - k)));
        this.ringGlow = 0.04 + k * 2.6;
        lit.material.opacity = Math.min(0.95, k * 1.3);
        lit.scale.setScalar(0.08 + k * 0.32);
        hum?.level?.(0.05 * k, 0.1);
        cuffs.band.material.color.setRGB(0.7 + k * 0.1, 0.55 + k * 0.9, 1.4 - k * 0.5); // (the ring's green coming into the hunter's violet)
        director.shake?.(0.02 * k, 0.1);
        if (k >= 1) { stop(); resolve(); }
      });
    });
    hum?.stop?.(1.2);
    tween(0.8, (q) => { lit.material.opacity = 0.95 * (1 - q); lit.scale.setScalar(0.4 + q * 0.5); }).then(() => { litAt(); lit.removeFromParent(); lit.material.dispose(); });
    ui.objective(null);
    hud.tutorialDone?.();
    hud.tutorial(null);
    ui.cinematic(true);
    el.style.opacity = '0';
    setTimeout(() => el.remove(), 800);
    // the band bursts in the ring's light
    audio.ringChime?.();
    audio.glass?.(0.9);
    g.uFlashColor.value.setRGB(0.55, 1.6, 0.75);
    g.uFlash.value = 0.35;
    tween(0.9, (k) => (g.uFlash.value = 0.35 * (1 - k) ** 2), ease.linear).then(() => (g.uFlash.value = 0));
    const at = cuffs.centre.clone();
    this.powers.sparks?.emit(60, (q, v) => { q[0] = at.x; q[1] = at.y; q[2] = at.z; v[0] = (Math.random() - 0.5) * 4; v[1] = Math.random() * 3; v[2] = (Math.random() - 0.5) * 4; }, { life: 0.8, size: [0.05, 0], color: [[1.6, 1.3, 2.4, 1], [0.3, 0.2, 0.6, 0]] });
    cuffs.release();
    this.powers.setCharge(2);
    this.ringGlow = 0.8;
    await this.say('ringAmonLit');
  }

  // A yellow light out of the sky over the water, across the shore to him at the tree line; it circles him and goes
  // onto his hand; the Sinestro Corps' colours sweep up him and his eyes take the light; he rises, looks back across
  // the shore at Hal, and is gone into the sky.
  async yellowRingFinds(E, K) {
    const { director, audio, engine } = this, g = engine.gradeUniforms, rig = this.amonRig, am = this.amonAnim, site = this.site;
    const ring = (this.yRing ??= (() => {
      const r = createRing(), [metal, face] = r.userData.materials;
      metal.color.setRGB(0.95, 0.7, 0.12); metal.emissive.setRGB(0.9, 0.62, 0.05); metal.emissiveIntensity = 1.3;
      face.map = null; face.emissiveMap = null; face.color.setRGB(1, 0.85, 0.3); face.emissive.setRGB(1.0, 0.75, 0.15); face.emissiveIntensity = 1.5;
      face.needsUpdate = true;
      return r;
    })());
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,250,220,1)', 'rgba(255,200,40,0.4)'), color: 0xffd040, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.95 }));
    glow.scale.setScalar(0.6);
    const flier = new THREE.Group();
    flier.add(ring, glow);
    site.scene.add(flier);
    ring.position.set(0, 0, 0);
    ring.scale.setScalar(2.4);
    const chest = () => rig.bonePosition('chest', V(0, 0, 0));
    // he turns back toward the water, and Hal, as the light comes
    am.lookAt(() => flier.position, 0.7);
    { const y0 = rig.root.rotation.y, y1 = yawTo(E, K); tween(1.2, (k) => (rig.root.rotation.y = y0 + wrap(y1 - y0) * ease.inOut(k))); }
    // (out of the sky on the side away from the moon: looking up toward it, the moon's glare filled the frame)
    const moon = site.sky.userData.uniforms.uSunDir.value, away = V(-moon.x, 0, -moon.z).normalize();
    const sky = E.clone().addScaledVector(away, 70).add(V(0, 55, 0)), over = E.clone().add(V(0, 5, 0)).addScaledVector(away, 3);
    flier.position.copy(sky);
    // seen from where Hal stands: a light out of the sky, coming down over the trees to him
    const toE = E.clone().sub(K).setY(0).normalize();
    // (up at it first, then down with it to him: looking level, it stayed above the frame till it was there)
    director.cut(K.clone().add(V(0, 1.4, 0)).addScaledVector(toE, -2.2), E.clone().lerp(sky, 0.4), 56);
    director.move(K.clone().add(V(0, 1.5, 0)).addScaledVector(toE, -2.0), E.clone().add(V(0, 2.5, 0)), 2.3, ease.inOut, 46);
    audio.riser?.(2.2, 0.18);
    // (a trail of its light behind it, in the lake's own particles, as Part One's light had: alone, it read as a star)
    const fp = V(0, 0, 0);
    const trail = onFrame((dt) => {
      if (dt <= 0 || !flier.parent) return;
      fp.copy(flier.position);
      this.trail?.emit(4, (q, v) => {
        q[0] = fp.x + (Math.random() - 0.5) * 0.2; q[1] = fp.y + (Math.random() - 0.5) * 0.2; q[2] = fp.z + (Math.random() - 0.5) * 0.2;
        v[0] = (Math.random() - 0.5) * 0.4; v[1] = (Math.random() - 0.5) * 0.4; v[2] = (Math.random() - 0.5) * 0.4;
      }, { life: 1.2, size: [0.14, 0.01], color: [[1.7, 1.25, 0.3, 1], [0.6, 0.25, 0.02, 0]] });
    });
    await tween(2.2, (k) => { flier.position.lerpVectors(sky, over, ease.inOut(k)); glow.scale.setScalar(4.5 - 3.9 * k); }, ease.linear); // (big while it's far off, a ring-sized light by the time it's at him)
    trail(); // (the way in only: circling him near the camera, the trail bloomed into a sheet of white)
    // close on him: it circles him, slowing, and speaks
    const c0 = chest().clone(), toK = K.clone().sub(E).setY(0).normalize(), sd = V(toK.z, 0, -toK.x);
    director.cut(c0.clone().addScaledVector(toK, 2.6).addScaledVector(sd, 0.9).add(V(0, 0.35, 0)), c0.clone().add(V(0, 0.15, 0)), 38);
    let ang = 0, r = 1.4;
    const circle = onFrame((dt) => {
      if (dt <= 0) return;
      ang += dt * (2.2 + r);
      r = Math.max(0.55, r - dt * 0.3);
      flier.position.copy(chest()).add(V(Math.sin(ang) * r, 0.25 + Math.sin(ang * 0.5) * 0.15, Math.cos(ang) * r));
      ring.rotation.y += dt * 5;
    });
    await tween(0.6, (k) => flier.position.lerpVectors(over, chest().clone().add(V(0, 0.3, r)), k));
    await this.say('yringAmon1');
    await this.say('yringAmon2');
    // his hand out to it; it goes on
    const hp = V(0, 0, 0);
    am.reach('R', () => hp.copy(chest()).addScaledVector(V(Math.sin(rig.root.rotation.y), 0, Math.cos(rig.root.rotation.y)), 0.42).add(V(0, 0.05, 0)), { rate: 3, pole: V(-0.6, -0.8, -0.2) });
    am.lookAt(() => rig.bonePosition('hand_R', V(0, 0, 0)), 0.8);
    await wait(0.9);
    circle();
    const handAt = () => rig.bonePosition('hand_R', V(0, 0, 0));
    const p0 = flier.position.clone();
    await tween(0.5, (k) => flier.position.lerpVectors(p0, handAt(), ease.inOut(k)));
    flier.removeFromParent();
    ring.removeFromParent();
    this.attachRing(ring, rig);
    audio.ringChime?.();
    // the yellow light up him from his feet, his eyes taking it
    g.uFlashColor.value.setRGB(1.7, 1.25, 0.35);
    g.uFlash.value = 0.25;
    tween(1.0, (k) => (g.uFlash.value = 0.25 * (1 - k) ** 2), ease.linear).then(() => { g.uFlash.value = 0; g.uFlashColor.value.setRGB(0.55, 1.6, 0.75); });
    director.cut(c0.clone().addScaledVector(toK, 3.4).addScaledVector(sd, -0.8).add(V(0, 0.0, 0)), c0.clone().add(V(0, -0.25, 0)), 40);
    audio.riser?.(1.8, 0.2);
    await tween(1.8, (k) => { yellowLantern(rig, k); amonYellowEyes(rig, Math.max(0, (k - 0.6) / 0.4)); }, ease.inOut);
    am.reach('R', null, { rate: 2.5 });
    rig.u.uGlow.value = 0.45;
    glow.material.dispose();
    // he rises, looks across at Hal, and is gone up into the dark
    am.lookAt(this.headOf(this.player.rig), 0.8);
    am.play(still(POSES.hover, 0.8), 0.8);
    am.feet.ground = null;
    const g0 = rig.root.position.clone(), g1 = g0.clone().add(V(0, 3.2, 0));
    // (low, a few metres off on Hal's side, looking up at him as he rises: from Hal's own place he was a figure far off)
    director.cut(g0.clone().addScaledVector(toK, 5).addScaledVector(sd, 1.6).add(V(0, 0.6, 0)), g0.clone().add(V(0, 2.2, 0)), 44);
    director.move(g0.clone().addScaledVector(toK, 4.6).addScaledVector(sd, 1.4).add(V(0, 0.5, 0)), g1.clone().add(V(0, 1.1, 0)), 2.4, ease.inOut, 42);
    await tween(2.2, (k) => rig.root.position.lerpVectors(g0, g1, ease.inOut(k)));
    await wait(0.8);
    am.play(still(POSES.flyFast, 0.3), 0.3);
    audio.whoosh?.(1.0, 0.8);
    const g2 = g1.clone().add(V(-40, 260, -60));
    await tween(0.9, (k) => rig.root.position.lerpVectors(g1, g2, ease.in(k)));
    rig.root.visible = false;
  }

  // ---------------------------------------------------------------- 4. every Lantern
  // (Ours, round the opening of the comics' Sinestro Corps War: Lanterns killed at their posts by yellow rings, the
  // Corps called home to Oa, the Guardians keeping what the battery holds to themselves, a Lantern forbidden to kill.)
  // Minutes after Amon has gone: the ring too dry to fly, so the lantern and the whole oath; Kilowog's call, his light
  // out of the ring. The jump, yellow rings going the other way on every heading. Oa, Lanterns coming in from all over
  // the sky to the Hall; the Guardians' word; Ganthet silenced; Hal, Kilowog and Katma sent into Qward, through a way
  // the Guardians open over the dais.
  async everyLantern() {
    const { ui, director, audio, player, powers } = this;
    this.takeControl();
    ui.objective(null);
    ui.clock(this.save.info('rings').clock);
    // (played on from the lake: Oa and the Corps built behind a cut to black; from the checkpoint, prepare built them)
    const fromCheckpoint = !!this.corps;
    if (!this.corps) {
      await ui.fade(1, 1.0);
      ui.loadStart('Part Eight · Every Lantern', [['oa', 'Building Oa and the Hall', 2], ['shaders', 'Getting the light right', 3]]);
      ui.loadStage('oa', 0);
      this.oaForCorps();
      ui.loadStage('oa', 1);
      await this.warmUp(this.oa.scene, null, [this.oa.scene], (k) => ui.loadStage('shaders', k));
    }
    const site = this.current === this.site ? this.site : this.lakeAtNight();
    const fwd = V(Math.sin(ABIN_YAW), 0, Math.cos(ABIN_YAW)), left = V(fwd.z, 0, -fwd.x);
    const K = ABIN_SPOT.clone().addScaledVector(fwd, 0.6);
    K.y = terrainHeight(K.x, K.z);
    if (fromCheckpoint) {
      // (from the checkpoint: on his feet where he knelt, looking the way Amon went)
      const E = K.clone().addScaledVector(fwd, 7.9).addScaledVector(left, -15);
      player.spawn(site.physics, site.scene, K, yawTo(K, E));
      player.ground = terrainHeight;
    }
    // in his clothes, the ring all but dark
    if (player.rig === this.suit) { player.setRig(this.hal); this.attachRing(this.ring, this.hal); powers.suited = false; player.speedScale = 1; }
    this.civilian = true;
    Object.assign(powers.enabled, { hud: false, constructs: false, flight: false });
    this.hud.show(false);
    powers.setCharge(2);
    this.ringGlow = 0.8;
    this.drained = true;
    this.recharged = false;
    this.pocketLantern();
    this.lanternSpots(site);
    player.lookAt(null);
    this.standDown();
    // the shore, a few minutes on: from in front of him, a little to one side
    const p0 = player.position.clone(), f0 = V(Math.sin(player.yaw), 0, Math.cos(player.yaw)), r0 = V(-f0.z, 0, f0.x);
    director.cut(p0.clone().addScaledVector(f0, 5.5).addScaledVector(r0, 2.4).add(V(0, 1.6, 0)), p0.clone().add(V(0, 1.2, 0)), 40);
    director.move(p0.clone().addScaledVector(f0, 4.6).addScaledVector(r0, 1.9).add(V(0, 1.5, 0)), p0.clone().add(V(0, 1.3, 0)), 6, ease.inOut, 38);
    ui.loadEnd?.();
    await ui.fade(0, 1.6);
    await wait(0.6);
    audio.ringBlip?.();
    await this.say('ringLake0');
    await this.say('halLake0');
    // ---- the lantern, and the oath
    this.giveControl('Call the lantern, and recharge the ring');
    this.hud.tutorial({ kicker: 'The lantern', n: 1, of: 1, title: 'Recharge', html: 'Press <kbd>L</kbd> to call the lantern out of the ring. Beside it, press <kbd>E</kbd>.' });
    await waitFor(() => this.lanternScene === site && !this.lanternMoving);
    this.hud.tutorialDone?.();
    await waitFor(() => this.recharged);
    this.hud.tutorial(null);
    this.civilian = false;
    this.hud.show(true);
    this.takeControl();
    // ---- the lantern away (from a step back: the oath's camera is at the lantern, and the rift filled it); Kilowog's call
    // (his arm down to his side first: reaching straight back out for the stow, it bounced)
    { const lp = this.lantern.position, mid = lp.clone().lerp(player.position, 0.5), to = lp.clone().sub(player.position).setY(0).normalize(), sd = V(-to.z, 0, to.x);
      director.cut(mid.clone().addScaledVector(sd, 3.4).addScaledVector(to, -0.6).add(V(0, 1.35, 0)), mid.clone().add(V(0, 0.95, 0)), 44); }
    await wait(1.1);
    await this.stowLantern();
    await this.kilowogsCall();
    // ---- up, and the jump
    this.giveControl('Fly up out of the sky: the ring makes the jump to Oa');
    await waitFor(() => player.flying && player.position.y - terrainHeight(player.position.x, player.position.z) > 40);
    this.takeControl();
    await voyage(this, { from: 'earth', to: 'oa', yellow: true });
    // ---- Oa: the Corps coming in to the Hall
    const oa = this.oa;
    ui.clock('OA · SECTOR ZERO');
    this.enterOa(HAL_START, Math.PI);
    this.hallActive = true;
    this.corpsActive = true;
    this.corpsArrive();
    const at = V(-12, 54, -44), to = HAL_AT.clone().sub(at);
    await this.arriveFlying(at, Math.atan2(to.x, to.z), to.clone().setY(0).normalize().multiplyScalar(9).setY(-3));
    this.ringSay('ringOaCall');
    powers.markerTarget = { pos: HAL_AT.clone().add(V(0, 1.5, 0)), label: 'The Hall of the Guardians' };
    this.giveControl('Fly to the Hall of the Guardians');
    await waitFor(() => Math.hypot(player.position.x - HALL.x, player.position.z - HALL.z) < 25 && player.position.y < HALL.y + 28);
    powers.markerTarget = null;
    this.corps.rate = 2.6; // (those still on their way hurry in under the landing)
    await this.glideTo(HAL_AT, yawTo(HAL_AT, ELDER_AT));
    await this.briefing(oa);
  }

  // Oa built with the Corps in the Hall: the Guardians on their pillars, Kilowog and Katma on the floor, the rank and
  // file standing round them and coming in to their places in the air.
  oaForCorps() {
    const oa = this.setupOa();
    this.addGuardians();
    this.buildCorps();
    return oa;
  }

  buildCorps() {
    if (this.corps) return this.corps;
    const oa = this.oa, ch = this.assets.characters, elderHead = this.elderHead();
    const members = [];
    CORPS_STAND.forEach((at, i) => members.push(this.corpsMember(createCorpsman(ch.abin, { seed: 11 + i * 3 }), at, false, i)));
    // (two of them from Katma Tui's scan: violet-blue with white hair, amber with dark red)
    const women = { 9: { skin: [0.36, 0.6, 1.55], hair: [0.85, 0.85, 0.9], scale: 0.97 }, 13: { skin: [1.15, 0.9, 0.42], hair: [0.32, 0.05, 0.04], scale: 1.02 } };
    CORPS_HOVER.forEach(([deg, r, h], i) => {
      const a = (deg * Math.PI) / 180, slot = V(HALL.x + Math.sin(a) * r, HALL.y + h, HALL.z + Math.cos(a) * r);
      const rig = women[i] && ch.katma ? createCorpswoman(ch.katma, women[i]) : createCorpsman(ch.abin, { seed: 40 + i * 5 });
      members.push(this.corpsMember(rig, slot, true, i));
    });
    const trails = new Particles(900, { additive: true, drag: 0 });
    oa.scene.add(trails.points);
    // Kilowog down off his podium onto the Hall's floor, and Katma in her uniform beside him
    const kw = this.kilowog;
    kw.root.position.copy(KW_AT);
    kw.root.rotation.y = yawTo(KW_AT, ELDER_AT);
    this.kwHold = true;
    this.kwAnim.lookAt(elderHead, 0.5);
    this.kw.lookHome = () => elderHead;
    this.katma = this.addLanternKatma(KT_AT, yawTo(KT_AT, ELDER_AT));
    this.katma?.anim.lookAt(elderHead, 0.6);
    this.corps = { members, trails, rate: 1 };
    oa.updaters.push((dt, t) => this.updateCorps(dt, t));
    return this.corps;
  }

  elderHead() { const p = V(0, 0, 0); return () => this.elder.bonePosition('head', p).add(V(0, 0.08, 0)); }

  // One of them, facing the eldest. Those in the air hang from their hips (a holder there, so they pitch into their
  // flight about the middle of the body, not the feet).
  corpsMember(rig, slot, hover, i) {
    const holder = new THREE.Group(), hips = rig.hipsHeight * rig.root.scale.y, yaw = yawTo(slot, ELDER_AT);
    holder.add(rig.root);
    rig.root.position.set(0, hover ? -hips : 0, 0);
    holder.position.copy(slot);
    if (hover) holder.position.y += hips;
    holder.rotation.set(0, yaw, 0, 'YXZ');
    this.oa.scene.add(holder);
    const anim = new Animator(rig);
    let loco = null;
    const pose = HOVERS[i % HOVERS.length];
    if (hover) anim.play(still(pose, 0.8), 0);
    else {
      loco = new Locomotion(this.mocap);
      loco.scale = rig.hipsHeight / this.mocap.hipsHeight;
      loco.relax.adduct = 0.1;
      anim.play(loco, 0);
    }
    anim.look.maxYaw = 0.6;
    anim.lookAt(this.elderHead(), 0.45);
    return { rig, holder, anim, loco, hover, pose, slot: holder.position.clone(), yaw, phase: i * 1.7, fly: null };
  }

  // Those in the air come in from all over the sky: each from far off and high, on a curve that comes down onto its
  // place from above (none of them crosses the cameras on the south side), slowing, the flight going out of the body.
  corpsArrive() {
    let n = 0;
    for (const m of this.corps.members) {
      if (!m.hover) continue;
      const out = m.slot.clone().sub(HALL).setY(0).normalize(), side = V(out.z, 0, -out.x), sw = ((n * 0.37) % 1) - 0.5;
      const p0 = m.slot.clone().addScaledVector(out, 170 + (n % 4) * 40).addScaledVector(side, sw * 220).add(V(0, 120 + (n % 3) * 30, 0));
      const p3 = m.slot.clone(), p2 = p3.clone().add(V(0, 22, 0)).addScaledVector(out, 4), p1 = p0.clone().lerp(p2, 0.5).add(V(0, 20, 0));
      m.fly = { t: -(0.3 + n * 0.45), dur: 6 + (n % 5) * 0.8, p0, p1, p2, p3, settled: false };
      m.holder.visible = false;
      m.anim.play(still(POSES.flyFast, 0.3), 0);
      n++;
    }
  }

  updateCorps(dt, t) {
    const c = this.corps;
    if (!c || !this.corpsActive) return;
    for (const m of c.members) {
      const f = m.fly;
      if (f) {
        f.t += dt * c.rate;
        if (f.t < 0) continue;
        m.holder.visible = true;
        const k = Math.min(1, f.t / f.dur), e = 1 - Math.pow(1 - k, 2.4);
        bezier(f, e, m.holder.position);
        bezier(f, Math.min(1, e + 0.01), _d).sub(m.holder.position);
        const landing = THREE.MathUtils.smoothstep(k, 0.72, 1);
        const flyYaw = _d.lengthSq() > 1e-6 ? Math.atan2(_d.x, _d.z) : m.yaw;
        m.holder.rotation.set(1.25 * (1 - landing), flyYaw + wrap(m.yaw - flyYaw) * landing, 0, 'YXZ');
        if (!f.settled && k > 0.74) { f.settled = true; m.anim.play(still(m.pose, 0.8), 1.0); }
        if (k < 0.96) {
          const p = m.holder.position;
          c.trails.emit(2, (q, v) => { q[0] = p.x + (Math.random() - 0.5) * 0.3; q[1] = p.y + (Math.random() - 0.5) * 0.3; q[2] = p.z + (Math.random() - 0.5) * 0.3; v[0] = v[1] = v[2] = 0; }, { life: 1.1 * (1 - k * 0.6), size: [0.7, 0.05], color: [[0.6, 3.2, 1.4, 1], [0.1, 1, 0.4, 0]] });
        }
        if (k >= 1) m.fly = null;
      } else if (m.hover) m.holder.position.y = m.slot.y + Math.sin(t * 0.9 + m.phase) * 0.05;
      m.anim.update(dt);
    }
    c.trails.update(dt, t, this.engine.camera, this.engine.renderer);
  }

  // everyone still on the way, in their places
  corpsSettle() {
    for (const m of this.corps.members) {
      if (!m.fly) continue;
      m.fly = null;
      m.holder.visible = true;
      m.holder.position.copy(m.slot);
      m.holder.rotation.set(0, m.yaw, 0, 'YXZ');
      m.anim.play(still(m.pose, 0.8), 0);
    }
  }

  // the Corps' heads turn to whoever is speaking (null: back to the eldest)
  corpsLook(target) { for (const m of this.corps.members) m.anim.lookAt(target ?? this.elderHead(), 0.45); }

  // Katma Tui in the Hall in the uniform the ring gave her (Exile.addHallKatma's second body), her ring on her hand.
  addLanternKatma(at, yaw) {
    const k = this.addHallKatma(at, yaw);
    if (!k) return null;
    k.rebel.root.visible = false;
    k.lantern.root.visible = true;
    k.rig = k.lantern;
    this.attachRing((this.katmaRing ??= createRing()), k.lantern);
    return k;
  }

  // Kilowog held where the chapter puts him (on the range he turns to keep Hal in front of him)
  kwTurn(dt) {
    if (!this.kwHold) return super.kwTurn(dt);
    this.kwLoco.speed = 0;
  }

  // Kilowog's light out of the ring, under half his size, on the shingle in front of Hal: the ring's call to every
  // Lantern, and then, seeing who's answered, to him.
  async kilowogsCall() {
    const { director, audio, player } = this, site = this.site, gl = this.assets.characters.kilowog;
    audio.ringChime();
    this.ringGlow = 4;
    await this.say('ringLake1');
    const fwd = V(Math.sin(player.yaw), 0, Math.cos(player.yaw)), right = V(-fwd.z, 0, fwd.x);
    const P = player.position.clone().addScaledVector(fwd, 2.1);
    P.y = terrainHeight(P.x, P.z);
    // his fist comes up in front of him, the ring toward the ground there
    const sh = new THREE.Vector3(), rig = player.rig;
    player.animator.reach('R', () => { rig.bonePosition('chest', sh); return sh.addScaledVector(fwd, 0.42).addScaledVector(right, 0.12).add(V(0, -0.05, 0)); }, { pole: V(-0.7, -0.7, -0.1), rate: 4 });
    const holo = gl ? createLightFigure(gl, { jaw: JAW.kilowog }) : null;
    let ha = null, body = null, stopHolo = null;
    const ringAt = () => this.ring.getWorldPosition(_r);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.62, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: glowTexture('rgba(200,255,220,1)', 'rgba(40,255,110,0.3)'), color: 0x7dffa6, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
    disc.position.copy(P).y += 0.03;
    site.scene.add(disc);
    const beamTo = P.clone().add(V(0, 0.05, 0)), len0 = ringAt().distanceTo(beamTo);
    const beam = createShaft({ from: ringAt().clone(), to: beamTo, radiusFrom: 0.36, radiusTo: 0.015, color: new THREE.Color(0.4, 2.2, 0.9) });
    site.scene.add(beam);
    const glow = new THREE.PointLight(0x55ff88, 0, 5, 2);
    glow.position.copy(P).y += 0.8;
    site.scene.add(glow);
    if (holo) {
      holo.root.scale.setScalar(0.42);
      holo.root.position.copy(P);
      holo.root.rotation.y = yawTo(P, player.position);
      site.scene.add(holo.root);
      ha = new Animator(holo);
      const loco = new Locomotion(this.mocap);
      loco.scale = holo.hipsHeight / this.mocap.hipsHeight;
      ha.play(loco, 0);
      ha.armSpread = 0.17;
      ha.look.maxYaw = 0.6;
      const halHead = this.headOf(player.rig);
      ha.lookAt(halHead, 0.6);
      body = new BodyLanguage(holo, ha, { lookHome: () => halHead });
      body.stance('hips');
      stopHolo = onFrame((dt) => { body.update(dt); ha.update(dt); });
      holo.u.uDissolveOn.value = 1;
      holo.u.uDissolveSign.value = -1;
      holo.u.uDissolve.value = -0.1;
    }
    // (the beam's base follows the ring as his hand settles)
    const stopBeam = onFrame((dt) => { beam.position.copy(ringAt()); _d.copy(beamTo).sub(beam.position); beam.scale.y = _d.length() / len0; beam.quaternion.setFromUnitVectors(_down, _d.normalize()); beam.userData.uniforms.uTime.value += dt; });
    // from beside him, low: his fist, the light coming down out of it, the figure standing up in it
    director.cut(player.position.clone().addScaledVector(right, 2.4).addScaledVector(fwd, 0.9).add(V(0, 0.9, 0)), P.clone().lerp(player.position, 0.35).add(V(0, 0.75, 0)), 42);
    audio.riser?.(2.2, 0.18);
    player.lookAt(() => P.clone().add(V(0, 0.7, 0)), 0.8);
    await tween(2.2, (k) => {
      beam.userData.uniforms.uOpacity.value = 0.65 * Math.min(1, k * 2);
      disc.material.opacity = 0.7 * k;
      glow.intensity = 2.5 * k;
      if (holo) holo.u.uDissolve.value = -0.1 + 1.25 * ease.inOut(k);
    }, ease.linear);
    if (holo) holo.u.uDissolveOn.value = 0;
    const hHead = () => (holo ? holo.bonePosition('head', _h).clone() : P.clone().add(V(0, 1.0, 0)));
    // the figure from over Hal's shoulder, and Hal from beside it
    // (over his right shoulder from well back, the shoulder only an edge of the frame; and Hal from beside the figure,
    // off the beam's line: looking down it, the light at the ring bloomed into a white sheet)
    const overHal = (dur = 1.0) => { const hh = this.headOf(player.rig)().clone(), to = hHead().sub(hh).setY(0).normalize(), r = V(-to.z, 0, to.x); return director.move(hh.clone().addScaledVector(to, -1.7).addScaledVector(r, 0.95).add(V(0, 0.12, 0)), hHead().lerp(hh, 0.2).add(V(0, -0.1, 0)), dur, ease.inOut, 36); };
    const atHal = (dur = 1.0) => { const hh = this.headOf(player.rig)().clone(), h = hHead(), to = hh.clone().sub(h).setY(0).normalize(), r = V(-to.z, 0, to.x); return director.move(h.clone().addScaledVector(r, 1.25).addScaledVector(to, -0.3).add(V(0, 0.15, 0)), hh.clone(), dur, ease.inOut, 34); };
    const say = (key, cues) => (body ? this.perform(body, key, cues) : this.say(key));
    await overHal(1.1);
    await say('kwLake1', [['every', 'sweep'], ['now', 'fist']]);
    await say('kwLake2', [['dead', 'chest'], ['yellow', 'dismiss']]);
    await atHal(1.0);
    player.animator.gesture('beat', 0.5, 0.5);
    await this.say('halLake1');
    await overHal(0.9);
    if (ha) ha.gesture('nod', 0.9, 0.5);
    await say('kwLake3', [['quit', 'dismiss'], ['poozer', 'beckon']]);
    // he goes back into the light
    if (holo) { holo.u.uDissolveOn.value = 1; holo.u.uDissolveSign.value = 1; }
    audio.dissolve?.();
    await tween(1.4, (k) => {
      if (holo) holo.u.uDissolve.value = -0.1 + 1.25 * k;
      beam.userData.uniforms.uOpacity.value = 0.65 * (1 - k);
      disc.material.opacity = 0.7 * (1 - k);
      glow.intensity = 2.5 * (1 - k);
    }, ease.inOut);
    stopBeam(); stopHolo?.();
    for (const o of [beam, disc, glow, holo?.root]) o?.removeFromParent();
    beam.geometry.dispose(); beam.material.dispose(); disc.geometry.dispose(); disc.material.dispose(); glow.dispose();
    player.animator.reach('R', null, { rate: 3 });
    player.lookAt(null);
    this.ringGlow = 0.6;
    await wait(0.4);
  }

  // Down out of the air onto a spot (or a short float to it from the ground): over the heads of anyone between, the
  // landing's crouch at the end.
  async glideTo(land, yaw, cam = null) {
    const { player, powers, director } = this;
    this.takeControl();
    powers.holster();
    const flying = player.flying;
    this.playerActive = false;
    player.flying = false;
    player.autoAnim = false;
    const animStop = onFrame((dt) => player.animator.update(dt));
    const o = player.object, from = o.position.clone(), yaw0 = o.rotation.y;
    const mid = from.clone().lerp(land, 0.55);
    mid.y = Math.max(from.y, land.y) + (flying ? 6 : 2.2);
    const d = from.distanceTo(land), dur = THREE.MathUtils.clamp(d / 9, 1.8, 3.4);
    player.animator.play(still(POSES.descend, 0.6), 0.4);
    // (from behind the crowd's tiers: him coming down past them onto the floor)
    if (cam) director.cut(cam[0], cam[1], cam[2]);
    else director.cut(land.clone().add(V(5.5, 6.5, 13)), mid.clone().lerp(land, 0.5).add(V(0, 1.2, 0)), 46);
    const look = new THREE.Vector3();
    await tween(dur, (k) => {
      const e = ease.inOut(k), u = 1 - e;
      o.position.set(0, 0, 0).addScaledVector(from, u * u).addScaledVector(mid, 2 * u * e).addScaledVector(land, e * e);
      o.rotation.set(0, yaw0 + wrap(yaw - yaw0) * e, 0);
      player.pivot.quaternion.slerp(_q0, 0.12);
      director.look.lerp(look.copy(o.position).add(V(0, 1.2, 0)), 0.12);
    }, ease.linear);
    animStop();
    player.pivot.quaternion.identity();
    player.place(land, yaw);
    this.playerActive = true;
    player.animator.play(still(POSES.land, 0.6), 0.1);
    powers.landFx(6, true);
    await wait(1.0);
    player.autoAnim = true;
    player.animator.play(player.loco, 0.8);
    await wait(0.4);
  }

  // Before the Guardians, with the Corps round them: the dead counted, Korugar, Amon Sur, Qward's forge; Ganthet
  // stopped; three sent into Qward; the way opened over the dais.
  async briefing(oa) {
    const { ui, director, audio, player } = this;
    const elder = this.elder, gs = this.guardians, katma = this.katma, kw = this.kilowog, C = HALL;
    const ganthet = gs[4], elderHead = this.elderHead();
    const headOf = (g) => { const p = V(0, 0, 0); return () => g.bonePosition('head', p); };
    const kwHead = headOf(kw), halHead = this.headOf(player.rig);
    player.lookAt(elderHead, 0.85);
    const choir = audio.pad([98, 146.8, 196, 293.7], 0, { cutoff: 900, fadeIn: 3 });
    choir.level(0.05, 3);
    // the Hall from behind the Corps and above: the tiers in the air, the three on the floor, the Guardians, the battery
    director.cut(C.clone().add(V(5, 11.5, 25)), C.clone().add(V(0, 5.2, -8)), 46);
    director.move(C.clone().add(V(3.4, 10.4, 21)), C.clone().add(V(0, 5.6, -8)), 7, ease.inOut, 44);
    await Promise.race([waitFor(() => this.corps.members.every((m) => !m.fly)), wait(5)]);
    this.corpsSettle();
    this.corps.rate = 1;
    await wait(1.6);
    await this.gClose(elder, 1.8);
    await this.gSay('gFear1', elder, [['fallen', () => elder.anim.gesture('nod', 0.8, 0.4)]]);
    // back over the eldest's shoulder at them
    director.cut(V(C.x + 1.4, C.y + 9.4, C.z - 12.9), C.clone().add(V(0, 3.4, 7)), 44);
    director.move(V(C.x + 1.1, C.y + 9.2, C.z - 12.5), C.clone().add(V(0, 3.2, 7)), 4, ease.inOut, 42);
    await wait(0.4);
    await this.gClose(gs[1], 1.4, 0.4);
    await this.gSay('gFear2', gs[1]);
    // Katma: what Korugar saw
    if (katma) { this.corpsLook(() => katma.head()); player.lookAt(() => katma.head(), 0.6); kw && this.kwAnim.lookAt(() => katma.head(), 0.5); }
    await this.katmaClose(1.2, 1, 32);
    await this.katmaSay('katmaFear1', [['jailers', () => katma?.anim.gesture('shake', 0.7, 0.3)]]);
    // Kilowog
    this.corpsLook(kwHead);
    player.lookAt(kwHead, 0.6);
    katma?.anim.lookAt(kwHead, 0.6);
    await this.kwShot(1.2);
    await this.perform(this.kw, 'kwFear1', [['scaring', 'shrug'], ['army', 'fist']]);
    // Hal: Amon Sur
    this.corpsLook(halHead);
    this.kwAnim.lookAt(halHead, 0.5);
    katma?.anim.lookAt(halHead, 0.6);
    player.lookAt(elderHead, 0.85);
    await this.halClose(1.1);
    player.animator.gesture('beat', 0.5, 0.5);
    await this.say('halFear1');
    // Qward's forge
    this.corpsLook(null);
    this.kwAnim.lookAt(elderHead, 0.5);
    katma?.anim.lookAt(elderHead, 0.6);
    await this.gClose(gs[5], 1.4, -0.4);
    await this.gSay('gFear3', gs[5], [['Sinestro', () => gs[5].anim.gesture('chin', 1, 0.5)]]);
    // Ganthet, and the eldest's answer
    const gh = headOf(ganthet);
    this.corpsLook(gh);
    player.lookAt(gh, 0.75);
    await this.gClose(ganthet, 1.4, 0.35);
    for (const g of gs) if (g !== ganthet) g.anim.lookAt(gh, 0.5);
    await this.gSay('ganthet1', ganthet, [['rest', () => ganthet.anim.gesture('nod', 0.7, 0.4)]]);
    await this.gClose(elder, 1.0, -0.3);
    elder.anim.lookAt(gh, 0.6);
    await this.gSay('gFear4', elder, [['Not', () => elder.anim.gesture('shake', 1.0, 0.35)]]);
    ganthet.anim.gesture('nod', 1.2, 0.6); // (his head goes down)
    await this.halClose(0.9, -1);
    await this.say('halFearT');
    for (const g of gs) g.anim.lookAt(halHead, 0.45);
    this.corpsLook(null);
    player.lookAt(elderHead, 0.85);
    // the orders: the three of them as their names are spoken (from the dais's far side, wide enough for all three:
    // nearer, Kilowog filled it and cut the other two in half), then the eldest for the order itself
    elder.gu.uHandL.value = 1;
    elder.bl.play('decree');
    director.cut(C.clone().add(V(-0.45, 2.1, -0.2)), C.clone().add(V(-0.45, 1.6, 5.8)), 50);
    director.move(C.clone().add(V(-0.45, 2.05, 0.4)), C.clone().add(V(-0.45, 1.65, 5.8)), 4, ease.inOut, 48);
    const said = this.gSay('gFear5', elder);
    await wait(3.0); // (the clip: the names to 2.9 s, "Go into Qward" at 3.0)
    this.gClose(elder, 0.01, 0, 26);
    await said;
    elder.gu.uHandL.value = 0;
    await this.gClose(gs[1], 1.2, 0.4);
    await this.gSay('gFear6', gs[1]);
    await this.kwShot(1.0, -1);
    await this.perform(this.kw, 'kwFear2', [['engages', 'open']]);
    await this.gClose(elder, 1.2, 0.2, 27);
    await this.gSay('gFear7', elder, [['kill', () => elder.anim.gesture('nod', 1, 0.4)]]);
    await this.katmaClose(1.0, -1, 30);
    await this.katmaSay('katmaFear2');
    await this.halClose(0.9);
    player.animator.gesture('tilt', 0.7, 0.3);
    await this.say('halFear2');
    this.kwAnim.lookAt(halHead, 0.5);
    await this.kwShot(0.9);
    await this.perform(this.kw, 'kwFear3', [['talkin', 'pump'], ['move', 'beckon']]);
    // the way into Qward, over the dais
    this.kwAnim.lookAt(elderHead, 0.5);
    const mouth = C.clone().add(V(0, 5.4, 0.4));
    // (behind the three and the crowd's front, the way opening over the dais beyond them)
    director.cut(C.clone().add(V(0.5, 2.8, 11.5)), C.clone().add(V(0, 4.0, 0)), 52);
    for (const g of gs) { g.gu.uHandL.value = 1; g.bl.play('decree'); }
    const hum = audio.pad([46.2, 69.3, 92.5], 0, { cutoff: 260, fadeIn: 1.5 });
    hum.level(0.07, 1.5);
    choir.level(0.02, 2);
    const rift = this.openRift(oa, mouth, 2.6, 1, { palette: 'antimatter' });
    audio.rift(true);
    const toRift = () => mouth;
    this.corpsLook(toRift);
    player.lookAt(toRift, 0.7);
    katma?.anim.lookAt(toRift, 0.6);
    this.kwAnim.lookAt(toRift, 0.5);
    await tween(1.8, (k) => (rift.open = ease.out(k)), ease.linear);
    await this.gSay('gFear8', elder);
    for (const g of gs) g.gu.uHandL.value = 0;
    // Kilowog first, then Katma, then Hal, up into it
    await this.intoQward(rift, mouth);
    hum.stop(2);
    choir.stop(3);
    await ui.fade(1, 1.6);
    rift.close();
    const g = this.engine.gradeUniforms;
    g.uFlash.value = 0;
    g.uFlashColor.value.setRGB(0.55, 1.6, 0.75);
    this.hallActive = false;
    this.corpsActive = false;
    // (on into Qward)
  }

  // Kilowog's shot: close, from his front and a little to one side
  kwShot(duration = 1.2, side = 1) {
    const head = this.kilowog.bonePosition('head', V(0, 0, 0)), yaw = this.kilowog.root.rotation.y;
    const off = V(-1.5 * side, -0.25, 3.4).applyAxisAngle(V(0, 1, 0), yaw);
    return this.director.move(head.clone().add(off), head.clone().add(V(0, -0.12, 0)), duration, ease.inOut, 36);
  }

  // Up into the rift one after another, each drawn in through its dark (dissolving at its edge, as Sinestro was).
  async intoQward(rift, mouth) {
    const { player, director, audio } = this, kw = this.kilowog, katma = this.katma;
    const rise = async (place, start, u, setPose, dur = 2.4) => {
      setPose();
      u.uEdgeColor.value.setRGB(2.2, 1.6, 3.2);
      audio.whoosh(dur, 0.4);
      const inside = mouth.clone().add(V(0, 0.2, -0.6));
      await tween(dur, (k) => {
        const e = ease.inOut(k), c = start.clone().lerp(mouth, 0.5).add(V(0, 2.4, 0)), w = 1 - e;
        place(_r.set(0, 0, 0).addScaledVector(start, w * w).addScaledVector(c, 2 * w * e).addScaledVector(inside, e * e));
        if (k > 0.62) { u.uDissolveOn.value = 1; u.uDissolveSign.value = -1; u.uDissolve.value = 1.1 - ((k - 0.62) / 0.38) * 1.2; }
      }, ease.linear);
      rift.flow = 2.5;
      audio.parry?.();
    };
    // Kilowog
    this.kwHold = true;
    const kw0 = kw.root.position.clone();
    const kwGo = rise((p) => kw.root.position.copy(p).add(V(0, -1.2, 0)), kw0.clone().add(V(0, 1.2, 0)), kw.u, () => this.kwAnim.play(still(POSES.hover, 0.5), 0.5), 2.6);
    await wait(1.2);
    // Katma
    const kt0 = katma?.rebel.root.position.clone();
    const ktGo = katma ? rise((p) => katma.rebel.root.position.copy(p).add(V(0, -0.95, 0)), kt0.clone().add(V(0, 0.95, 0)), katma.lantern.u, () => katma.anim.play(still(POSES.hover, 0.5), 0.5), 2.4) : Promise.resolve();
    await wait(1.0);
    // Hal last, the camera behind him
    this.playerActive = false;
    player.autoAnim = false;
    const animStop = onFrame((dt) => player.animator.update(dt));
    const o = player.object, h0 = o.position.clone();
    director.cut(h0.clone().add(V(-0.8, 1.2, 2.8)), mouth.clone().add(V(0, -0.6, 0)), 48);
    director.move(h0.clone().add(V(-0.6, 2.2, 2.4)), mouth.clone(), 2.6, ease.inOut, 50);
    await rise((p) => o.position.copy(p).add(V(0, -1.0, 0)), h0.clone().add(V(0, 1.0, 0)), player.rig.u, () => player.animator.play(still(POSES.hover, 0.5), 0.5), 2.4);
    await Promise.all([kwGo, ktGo]);
    animStop();
    const g = this.engine.gradeUniforms;
    g.uFlashColor.value.setRGB(1.2, 1.0, 1.8);
    await tween(0.5, (k) => (g.uFlash.value = 0.6 * k), ease.in);
  }

  // ---------------------------------------------------------------- 5. Qward
  // (The comics': the Sinestro Corps made on Qward, its rings the Weaponers', Arkillo its drill sergeant and Kilowog's
  // match, Lanterns taken prisoner there. Ours: the battery built where Sinestro was banished, his jailers from Korugar
  // taking rings, the cages, the fight, the two sent home with his word and Hal kept.) Out of the Guardians' way into
  // the antimatter universe with Kilowog and Katma, north over the black glass to a battery of yellow light that wasn't
  // there before; at the forge, Korugar's jailers taking the Weaponers' rings. Then Arkillo, the cages, and the fight.
  async takenOnQward() {
    const { ui, director, audio, player, powers } = this;
    this.takeControl();
    ui.objective(null);
    // (played on from the Hall: Qward built behind the flash's black)
    if (!this.qwReady) {
      await ui.fade(1, 0.6);
      ui.loadStart('Part Eight · Qward', [['props', 'Loading Qward', 1], ['qward', 'Building the forge', 2], ['shaders', 'Getting the light right', 3]]);
      await loadProps(QWARD_PROPS, (k) => ui.loadStage('props', k));
      ui.loadStage('qward', 0);
      this.qwardForCapture();
      ui.loadStage('qward', 1);
      await this.warmUp(this.qw.scene, null, [this.qw.scene], (k) => ui.loadStage('shaders', k));
    }
    ui.clock(this.save.info('capture').clock);
    this.hallActive = this.corpsActive = false;
    const q = this.qw, g = this.engine.gradeUniforms;
    if (player.rig !== this.suit) this.putOnSuit();
    // (gone into the rift on Oa: the suit dissolved there, and his body held by the script)
    for (const u of [player.rig.u, this.hal.u]) { u.uDissolveOn.value = 0; u.uDissolve.value = 0; }
    this.playerActive = true;
    player.autoAnim = true;
    this.empower(true);
    this.civilian = false;
    Object.assign(powers.enabled, { hud: true, constructs: true, flight: true });
    this.hud.show(true);
    powers.setCharge(100);
    powers.health = powers.maxHealth;
    for (const side of ['L', 'R']) player.animator.reach(side, null, { rate: 30 });
    // out of the way the Guardians opened, high over the plain, the yellow light ahead
    const ARR = V(0, 38, -60);
    this.enterQward(ARR, Math.PI);
    g.uFlashColor.value.setRGB(1.2, 0.7, 1.8);
    const rift = this.openRift(q, ARR.clone().add(V(0, 0, 3)), 6, 1, { palette: 'antimatter' });
    rift.open = 1;
    g.uFlash.value = 1;
    await this.arriveFlying(ARR, Math.PI, V(0, -2, -12));
    ui.loadEnd?.();
    ui.fade(0, 0.6);
    const kw = this.qwKw, kt = this.qwKt;
    // the other two out of it behind him, and at his side
    for (const [c, i] of [[kw, 0], [kt, 1]]) { c.holder.visible = true; c.place(ARR.clone().add(V(i ? 2 : -2, 0, 4)), Math.PI); c.vel.set(0, -1, -10); c.mode = 'follow'; }
    wait(1.6).then(async () => { await tween(1.2, (k) => (rift.open = 1 - k)); rift.close(); });
    wait(1.0).then(() => g.uFlashColor.value.setRGB(0.55, 1.6, 0.75));
    this.ringSay('ringQw8a');
    wait(2.6).then(() => this.perform(kw.body, 'kwQw8a', [['look', 'open'], ['battery', 'sweep']], { skip: false }))
      .then(() => this.sayAs(kt.rig, 'katmaQw8a', { skip: false })).then(() => this.bark('halQw8a')).catch(console.warn);
    powers.markerTarget = { pos: FORGE.clone().setY(6), label: 'The forge' };
    this.giveControl('Fly north to the yellow light');
    await waitFor(() => Math.hypot(player.position.x - FORGE.x, player.position.z - FORGE.z) < 52);
    powers.markerTarget = null;
    this.takeControl();
    await this.ceremony(q);
    await this.ambush(q);
    await this.arkilloFight(q);
    await this.kept(q);
  }

  // Qward as Part Eight has it: the battery; Kilowog and Katma with Hal; the Weaponers and Korugar's jailers at the
  // crucible, the Sinestro Corps round the forge; Arkillo, out of sight till he's wanted.
  qwardForCapture() {
    const q = this.setupQward(), ch = this.assets.characters;
    q.addBattery();
    this.qwKw = this.companion(q, createKilowog(ch.kilowog), { spread: 0.17, look: 0.6 });
    this.qwKt = this.companion(q, createKatma(ch.katma, { uniform: true }), { adduct: 0.1 });
    this.attachRing((this.katmaRing ??= createRing()), this.qwKt.rig);
    for (const c of [this.qwKw, this.qwKt]) c.holder.visible = false;
    // Arkillo and Sinestro, made now (their shaders compiled behind the loading screen) and kept out of sight
    const { powers, player, audio, director, engine } = this;
    const ark = (this.ark = new Arkillo({ scene: q.scene, physics: q.physics, powers, player, audio, director, engine, mocap: this.mocap, characters: ch, center: ARENA, radius: ARENA_R, blocks: q.blocks }));
    ark.scripted = true;
    ark.rig.root.position.set(0, -60, 0);
    ark.rig.root.visible = false;
    q.updaters.push((dt, t) => { if (this.qwActive) ark.update(dt, t); });
    const sin = (this.sin = this.addSinestroAt(q, q.blocks));
    sin.turnYellow();
    yellowLantern(sin.rig, 1);
    sin.rig.su.uEyeGlow.value = 1.4;
    sin.rig.u.uGlow.value = 0.7;
    sin.place(V(0, -80, 0), 0);
    sin.object.visible = false;
    // the Weaponers, north of the crucible, toward the recruits
    this.qwWps = [[0, -6.4], [-5.2, -3.6], [5.2, -3.6]].map(([x, z], i) => {
      const w = createGuardian(ch.abin, this.mocap, { weaponer: true, seed: 20 + i * 3 });
      w.root.position.copy(FORGE).add(V(x, 0, z));
      w.root.rotation.y = yawTo(w.root.position, FORGE.clone().add(V(0, 0, 8)));
      q.scene.add(w.root);
      return w;
    });
    // the recruits: Sinestro's guards from Korugar, in a crescent on the crucible's south side
    this.qwRecruits = [-40, -14, 14, 40].map((deg, i) => {
      const a = (deg * Math.PI) / 180, at = FORGE.clone().add(V(Math.sin(a) * 7.5, 0, Math.cos(a) * 7.5));
      return this.companion(q, createKorugarian(ch.abin, { seed: 70 + i * 11, guard: true }), { at, yaw: yawTo(at, FORGE), adduct: 0.1 });
    });
    // the Sinestro Corps, about the forge to either side
    this.qwSc = [[-16, -248], [-19, -238], [-14, -230], [16, -248], [19, -238], [14, -230]].map(([x, z], i) => {
      const at = V(x, 0, z);
      return this.companion(q, createSinestroCorpsman(ch.abin, { seed: 120 + i * 7 }), { at, yaw: yawTo(at, FORGE), adduct: 0.1 });
    });
    q.updaters.push((dt) => {
      if (!this.qwActive) return;
      for (const w of this.qwWps) { w.bl.update(dt); w.anim.update(dt); }
    });
    this.qwReady = true;
    return q;
  }

  // Someone on Qward who stands, walks, flies after Hal or is placed by the story: the rig under a holder at its hips,
  // so a flight pitches the body about its middle. `mode`: 'stand' (at `home`, idle), 'follow' (at Hal's side in the
  // air), 'script' (the story moves the holder). `active`: while it runs (Qward's chapter's, by default).
  // (`solid`: a body Hal can't walk through, standing where it stands on the ground, while he has control: in a cutscene
  // his scripted walks pass it, and the camera passes it always)
  companion(q, rig, { at = V(0, -50, 0), yaw = 0, spread = 0, adduct = 0, look = 0.7, stances, groundStance = false, solid = false, active = () => this.qwActive } = {}) {
    const holder = new THREE.Group(), hips = rig.hipsHeight * rig.root.scale.y;
    holder.add(rig.root);
    rig.root.position.set(0, -hips, 0);
    holder.rotation.order = 'YXZ';
    q.scene.add(holder);
    const anim = new Animator(rig), loco = new Locomotion(this.mocap);
    loco.scale = rig.hipsHeight / this.mocap.hipsHeight;
    loco.relax.adduct = adduct;
    anim.play(loco, 0);
    anim.armSpread = spread;
    anim.look.maxYaw = look;
    const halHead = this.headOf(this.player.rig);
    // (`stances`: the idle's hands on the hips fitted to this body, for one Kilowog's would hold out from it)
    const body = new BodyLanguage(rig, anim, { lookHome: () => halHead, ...(stances && { stances }) }), shift = body.shift;
    const c = {
      rig, holder, anim, loco, body, hips, mode: 'stand', vel: new THREE.Vector3(), home: at.clone(), yaw, side: 0, flying: false,
      head: () => rig.bonePosition('head', c.h),
      h: new THREE.Vector3(),
      place: (p, y = c.yaw) => { c.home.copy(p); c.yaw = y; holder.position.copy(p).y += hips; holder.rotation.set(0, y, 0, 'YXZ'); },
      fly: (on) => { if (on === c.flying) return; c.flying = on; anim.play(on ? still(POSES.flyFast, 0.3) : loco, on ? 0.5 : 0.6); },
    };
    c.place(at, yaw);
    if (solid && q.physics) {
      const w = q.physics.world, r = 0.3, half = Math.max(0.2, hips * 1.05 - r);
      c.rb = w.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, -200, 0));
      c.col = w.createCollider(RAPIER.ColliderDesc.capsule(half, r), c.rb);
      this.player.camIgnore.add(c.col.handle);
      c.solidAt = (on) => { const p = holder.position; c.rb.setNextKinematicTranslation(on ? { x: p.x, y: p.y - hips + half + r, z: p.z } : { x: 0, y: -200, z: 0 }); };
    }
    const aim = new THREE.Vector3(), want = new THREE.Vector3();
    q.updaters.push((dt) => {
      c.solidAt?.(active() && holder.visible && !c.flying && this.player.control);
      if (!active() || !holder.visible) return;
      if (c.mode === 'follow') {
        // beside him and a little behind, eased toward the place (a spring), the body pitched into the flight
        const P = this.player, f = aim.set(Math.sin(P.yaw), 0, Math.cos(P.yaw)), r = V(-f.z, 0, f.x);
        want.copy(P.position).addScaledVector(r, c === this.qwKw ? -3.4 : 3.2).addScaledVector(f, -2.2).add(V(0, c.hips + 0.3, 0));
        c.vel.addScaledVector(want.sub(holder.position), dt * 3.2).multiplyScalar(Math.max(0, 1 - dt * 2.4));
        holder.position.addScaledVector(c.vel, dt);
        const sp = Math.hypot(c.vel.x, c.vel.z);
        c.fly(sp > 3.5 || holder.position.y - c.hips > 1);
        if (sp > 0.5) c.yaw = wrap(c.yaw + clamp(wrap(Math.atan2(c.vel.x, c.vel.z) - c.yaw), -3 * dt, 3 * dt));
        holder.rotation.set(c.flying ? clamp(sp / 16, 0, 1) * 1.2 : 0, c.yaw, 0, 'YXZ');
      } else if (c.mode === 'stand') {
        holder.rotation.set(0, c.yaw, 0, 'YXZ');
        c.fly(false);
        loco.speed = 0;
      }
      // (`groundStance`: the idle's hands on the hips only while standing on its feet, never hanging in the air)
      if (groundStance) {
        const ground = anim.gen === loco;
        if (!ground && body.stanceName) body.stance(null);
        body.shift = ground ? shift : null;
      }
      body.update(dt);
      anim.update(dt);
    });
    return c;
  }

  // At the forge's edge, unseen: the recruits at the crucible, the Weaponers' rings, the colour of fear up the first of
  // them; Katma knows who they are.
  async ceremony(q) {
    const { director, audio, player } = this, F = FORGE, kw = this.qwKw, kt = this.qwKt;
    const W = WATCH, wps = this.qwWps, recs = this.qwRecruits;
    this.qwActive = true;
    // down at the forge's southern edge, the three of them side by side, the other two coming down with him (let down by
    // their rings, upright), seen from the side
    const spots = [[kw, W.clone().add(V(-2.8, 0, 0.6))], [kt, W.clone().add(V(2.6, 0, 0.6))]];
    for (const [c, to] of spots) {
      c.mode = 'script';
      const a0 = c.holder.position.clone(), a1 = to.clone().add(V(0, c.hips, 0));
      c.anim.play(still(POSES.descend, 0.6), 0.5);
      c.flying = true;
      tween(THREE.MathUtils.clamp(a0.distanceTo(a1) / 9, 1.8, 3.4), (k) => { const e = ease.inOut(k); c.holder.position.lerpVectors(a0, a1, e); c.holder.position.y += Math.sin(k * Math.PI) * 1.5; c.yaw = wrap(c.yaw + wrap(yawTo(W, F) - c.yaw) * Math.min(1, k * 2)); c.holder.rotation.set(0, c.yaw, 0, 'YXZ'); }, ease.linear)
        .then(() => { c.place(to, yawTo(W, F)); c.mode = 'stand'; c.anim.play(still(POSES.land, 0.5), 0.1); wait(0.7).then(() => c.fly(false)); });
    }
    await this.touchDownAt(W, yawTo(W, F), [W.clone().add(V(8.5, 1.7, -2.5)), W.clone().add(V(0, 2.2, 3)), 46]);
    await wait(0.4);
    for (const c of [kw, kt]) c.anim.lookAt(() => F.clone().setY(2.6), 0.5);
    player.lookAt(() => F.clone().setY(2.6), 0.6);
    for (const w of wps) w.anim.lookAt(() => recs[0].head(), 0.5);
    for (const r of recs) r.anim.lookAt(() => F.clone().setY(3), 0.45);
    const choir = audio.pad([49, 58.3, 73.4], 0, { cutoff: 500, fadeIn: 2 });
    choir.level(0.05, 2);
    // the forge from behind them: the recruits before the crucible, the Weaponers beyond it, the battery over all
    director.cut(W.clone().add(V(1.6, 2.1, 5.2)), F.clone().setY(9), 46);
    director.move(W.clone().add(V(1.2, 1.9, 4.2)), F.clone().setY(7), 7, ease.inOut, 44);
    await wait(1.2);
    await this.perform(kw.body, 'kwQw8b', [['low', 'dismiss']]);
    await wait(0.6);
    await this.gClose(wps[0], 1.6, 0.3, 30);
    wps[0].gu.uHandL.value = 1;
    wps[0].bl.play('decree');
    await this.gSay('wpnQw8a', wps[0]);
    wps[0].gu.uHandL.value = 0;
    // a ring out of the molten light, to the first of them: side on to him and the crucible, him at one side of the frame and
    // the bowl at the other (from above the bowl the melt whited the frame out; over his shoulder the bowl loomed over him),
    // a mote of yellow rising out of it and coming across to him
    const r0 = recs[0], ring = createRing();
    fearRing(ring);
    q.scene.add(ring);
    const glow = fearGlow(ring);
    const r0p = r0.home, away = r0p.clone().sub(F).setY(0).normalize(), side = V(away.z, 0, -away.x);
    const from = F.clone().setY(2.4), at = r0.head().clone().addScaledVector(away, -0.55).add(V(0, -0.15, 0));
    ring.position.copy(from);
    ring.scale.setScalar(2.2); // (seen from metres off: a ring the size of a finger's is a speck)
    const midR = r0.head().clone().lerp(F.clone().setY(3.6), 0.45);
    // (from the crucible's west, inside the obelisks: from the east the other recruits stood in front of the camera)
    director.cut(midR.clone().addScaledVector(side, -6.4).setY(1.7), midR.clone().setY(2.5), 46);
    q.forgeU.uHeat.value = 1.4;
    audio.riser?.(2.4, 0.3);
    await tween(1.6, (k) => { ring.position.lerpVectors(from, from.clone().setY(5.0), ease.out(k)); ring.rotation.y += 0.06; glow.set(1 + k * 3); });
    r0.anim.lookAt(() => ring.position, 0.7);
    const p1 = ring.position.clone();
    director.move(midR.clone().addScaledVector(side, -5.6).addScaledVector(away, 0.8).setY(1.75), at.clone().lerp(midR, 0.4).setY(2.3), 1.6, ease.inOut, 42);
    await tween(1.5, (k) => { ring.position.lerpVectors(p1, at, ease.inOut(k)); ring.position.y += Math.sin(k * Math.PI) * 0.8; ring.rotation.y += 0.08; glow.set(4 - k * 2.5); ring.scale.setScalar(2.2 - k * 1.2); });
    await this.say('yringQw8a');
    // to his hand, and the yellow up him
    const sh = new THREE.Vector3(), fwd = V(Math.sin(r0.yaw), 0, Math.cos(r0.yaw));
    r0.anim.reach('R', () => r0.rig.bonePosition('upperArm_R', sh).addScaledVector(fwd, 0.5).add(V(0, -0.05, 0)), { pole: V(-0.6, -0.8, 0).applyAxisAngle(_Y, r0.yaw), rate: 2.5 });
    const rh = r0.head().clone();
    director.cut(rh.clone().addScaledVector(fwd, 2.4).add(V(-0.9, -0.3, 0)), rh.clone().add(V(0, -0.45, 0)), 36);
    await wait(0.6);
    const hand = new THREE.Vector3(), r1 = ring.position.clone();
    await tween(0.9, (k) => { r0.rig.bones.hand_R.getWorldPosition(hand); ring.position.lerpVectors(r1, hand, ease.inOut(k)); ring.scale.setScalar(1 - k * 0); });
    ring.scale.setScalar(1);
    glow.set(0.6);
    this.attachRing(ring, r0.rig);
    audio.ringChime();
    r0.anim.reach('R', null, { rate: 3 });
    audio.dissolve();
    this.engine.gradeUniforms.uFlashColor.value.setRGB(1.8, 1.3, 0.3);
    await tween(2.0, (k) => { yellowLantern(r0.rig, ease.inOut(k)); r0.rig.su.uIrisCol.value.setRGB(0.22 + 0.78 * k, 0.12 + 0.6 * k, 0.08); r0.rig.su.uEyeGlow.value = 0.6 * k; }, ease.linear);
    this.engine.gradeUniforms.uFlashColor.value.setRGB(0.55, 1.6, 0.75);
    // the others already in its colours by the time the camera's back on the three
    for (const r of recs.slice(1)) { yellowLantern(r.rig, 1); r.rig.su.uIrisCol.value.setRGB(1, 0.72, 0.12); r.rig.su.uEyeGlow.value = 0.6; }
    q.forgeU.uHeat.value = 1;
    // Katma knows them
    kt.anim.lookAt(() => r0.head(), 0.7);
    await this.qwClose(kt, 1.3, 1);
    await this.sayAs(kt.rig, 'katmaQw8b');
    await this.qwClose(null, 1.0, -1);
    await this.say('halQw8b');
    choir.stop(2);
    this.qwChoir = null;
  }

  // Arkillo, out of the sky behind them; the Sinestro Corps round them; Kilowog and Katma caged in their light and
  // lifted away to the forge's edge; Hal left to fight him.
  async ambush(q) {
    const { director, audio, player, powers } = this, kw = this.qwKw, kt = this.qwKt, W = WATCH;
    const ark = this.ark;
    // he comes down hard, behind them
    const land = W.clone().add(V(0.6, 0, 7));
    ark.scripted = true;
    ark.rig.root.visible = true;
    ark.yaw = Math.PI;
    ark.rig.root.rotation.y = Math.PI;
    ark.rig.root.position.copy(land).add(V(0, 40, 6));
    ark.anim.play(still(POSES.flyFast, 0.3), 0);
    ark.anim.feet.ground = null;
    audio.whoosh(1.2, 0.8);
    // (from in front of the three, low: him dropping in behind them)
    director.cut(W.clone().add(V(-1.5, 1.2, -6.5)), W.clone().add(V(0, 2.2, 4)), 50);
    const p0 = ark.position.clone();
    await tween(0.9, (k) => { ark.rig.root.position.lerpVectors(p0, land, ease.in(k)); ark.syncBody(); }, ease.linear);
    ark.place(land, Math.PI);
    ark.anim.play(still(POSES.land, 0.5), 0.05);
    ark.anim.feet.ground = () => 0;
    audio.explosion(0.5);
    audio.rumble(1.0, 0.6);
    director.shake(0.7, 0.6);
    powers.dustFx(land, 40, 4.5);
    await wait(0.9);
    ark.anim.play(ark.loco, 0.8);
    for (const c of [kw, kt]) { c.yaw = yawTo(c.home, land); c.anim.lookAt(() => ark.rig.bonePosition('head', _ah), 0.6); }
    player.turnTo(yawTo(player.position, land));
    player.lookAt(() => ark.rig.bonePosition('head', _ah), 0.6);
    ark.anim.lookAt(() => kw.head(), 0.6);
    await wait(0.6);
    await this.arkClose(ark, 1.2);
    await this.sayAs(ark.rig, 'arkQw8a');
    await this.qwClose(kw, 1.0, 1);
    await this.perform(kw.body, 'kwQw8c', [['arkillo', 'fist']]);
    await this.arkClose(ark, 1.0, -1);
    await this.sayAs(ark.rig, 'arkQw8b');
    await this.qwClose(kw, 0.9, -1);
    await this.perform(kw.body, 'kwQw8d', [['run', 'dismiss']]);
    // the Sinestro Corps, down round them; yellow cages round Kilowog and Katma, lifted away
    const sc = this.qwSc;
    const ringAt = (i) => { const a = (i / sc.length) * Math.PI * 2 + 0.4; return W.clone().add(V(Math.sin(a) * 8, 0, Math.cos(a) * 8)); };
    // (from the forge's side of them, low, looking out past them: the Corps coming down out of the dark all round)
    director.cut(W.clone().add(V(1.2, 1.5, -5.2)), W.clone().add(V(0, 3.4, 6)), 54);
    for (const [i, c] of sc.entries()) {
      const to = ringAt(i);
      c.mode = 'script';
      c.fly(true);
      const a0 = c.holder.position.clone(), a1 = to.clone().add(V(0, c.hips, 0));
      c.yaw = yawTo(a0, a1);
      tween(1.3 + i * 0.1, (k) => { c.holder.position.lerpVectors(a0, a1, ease.inOut(k)); c.holder.position.y += Math.sin(k * Math.PI) * 4; c.holder.rotation.set((1 - k) * 0.9, c.yaw, 0, 'YXZ'); }, ease.linear)
        .then(() => { c.place(to, yawTo(to, W)); c.mode = 'stand'; c.fly(false); c.anim.lookAt(this.headOf(player.rig), 0.5); });
    }
    audio.whoosh(1.6, 0.6);
    await wait(1.6);
    const cages = (this.qwCages = [kw, kt].map((c) => this.fearCage(q, c)));
    audio.constructForm(0.9);
    director.cut(W.clone().add(V(0.4, 1.9, -4.8)), W.clone().add(V(0, 1.4, 0.6)), 50);
    await tween(0.8, (k) => { for (const cg of cages) cg.set(k); });
    await wait(0.6);
    // up and out to either side of the forge, hanging in the air there
    for (const [i, c] of [kw, kt].entries()) {
      const a0 = c.holder.position.clone(), a1 = V(i ? 19 : -19, 6 + c.hips, -224);
      c.mode = 'script';
      c.anim.play(still(POSES.float, 0.6), 0.6);
      tween(2.2, (k) => { c.holder.position.lerpVectors(a0, a1, ease.inOut(k)); }, ease.linear);
    }
    director.cut(W.clone().add(V(2.5, 2.0, -9)), W.clone().add(V(0, 3.5, 4)), 54);
    await wait(2.4);
    for (const c of [kw, kt]) c.anim.lookAt(this.headOf(player.rig), 0.6);
    // Arkillo, to Hal
    ark.anim.lookAt(this.headOf(player.rig), 0.6);
    ark.yaw = yawTo(ark.position, player.position);
    ark.rig.root.rotation.y = ark.yaw;
    player.turnTo(yawTo(player.position, ark.position));
    await this.arkClose(ark, 1.2);
    await this.sayAs(ark.rig, 'arkQw8c');
    await this.qwClose(null, 0.9);
    await this.say('halQw8c');
    await this.arkClose(ark, 0.9, -1);
    await this.sayAs(ark.rig, 'arkQw8d');
  }

  // The fight, till he's down to 30%: his quips, Kilowog's and Katma's shouts from their cages.
  async arkilloFight(q) {
    const { powers, hud } = this, ark = this.ark, kw = this.qwKw, kt = this.qwKt;
    Object.assign(powers, { healDelay: 5, healRate: 5 });
    // the Sinestro Corps (the recruits among them now) out round the forge's edge to watch, clear of the fight; the
    // Weaponers gone back to their work
    const watchers = [...this.qwSc, ...this.qwRecruits];
    for (const [i, c] of watchers.entries()) {
      const a = Math.PI * (0.2 + (i / (watchers.length - 1)) * 1.6), to = ARENA.clone().add(V(Math.sin(a) * (ARENA_R + 3), 0, Math.cos(a) * (ARENA_R + 3)));
      c.place(to, yawTo(to, ARENA));
      c.anim.lookAt(() => ark.rig.bonePosition('head', _ah), 0.4);
    }
    for (const w of this.qwWps) w.root.visible = false;
    powers.regen = 1; // (the yellow light all round him: the ring holds a little)
    ark.scripted = false;
    ark.engage();
    powers.choose(CONSTRUCTS.findIndex((c) => c.id === 'fist')); // (the fist in his hand to start: the landing holstered it)
    const bar = onFrame(() => hud.boss('ARKILLO', ark.health, 0.3));
    let last = -9;
    const quip = (key, rig, chance = 1) => {
      const now = this.engine.time;
      if (now - last < 5 || Math.random() > chance || this.qwQuipping) return;
      last = now;
      this.qwQuipping = true;
      (rig === kw.rig ? this.perform(kw.body, key, [], { skip: false }) : this.sayAs(rig, key, { skip: false })).finally(() => (this.qwQuipping = false));
    };
    const told = new Set(), tell = (key, rig) => { if (told.has(key)) return; told.add(key); quip(key, rig); };
    ark.onQuip = (k) => {
      if (k === 'charge') { if (!told.has('kwF8b')) tell('kwF8b', kw.rig); else quip('arkF8a', ark.rig, 0.4); }
      else if (k === 'brace') quip('arkF8b', ark.rig, 0.4);
      else if (k === 'maul') quip('arkF8c', ark.rig, 0.35);
      else if (k === 'hurt') quip('arkF8d', ark.rig, 0.4);
      else if (k === 'cover') quip('arkF8e', ark.rig, 0.6);
      else if (k === 'stunned' || k === 'solid') tell('kwF8d', kw.rig);
    };
    ark.onHurtHal = (k) => {
      if (k === 'maul') tell('kwF8a', kw.rig);
      else if (k === 'slam') tell('kwF8c', kw.rig);
      else if (k === 'shards') tell('katmaF8a', kt.rig);
    };
    this.giveControl('Beat Arkillo');
    this.hud.tutorial({ kicker: 'Arkillo', n: 1, of: 1, title: 'Block, then strike', html: 'Every attack has a tell. <b>Guard</b> (<kbd>F</kbd> or right click) as it lands, a <b>parry</b> if you time it, and he’s open. A charge stopped by a wall or an obelisk stuns him. Get off the ground for the slam.' });
    await waitFor(() => ark.health <= 0.3 || powers.health <= 0);
    this.hud.tutorial(null);
    if (powers.health <= 0) { await new Promise(() => {}); } // (the collapse restarts the checkpoint)
    bar();
    hud.boss(null);
    ark.disengage();
    this.takeControl();
    await this.touchDown();
  }

  // Arkillo down on one knee; Sinestro, out of the column of light; Hal held in it; the other two sent home with his
  // word; and what he wants Hal for.
  async kept(q) {
    const { ui, director, audio, player, powers } = this, ark = this.ark, kw = this.qwKw, kt = this.qwKt;
    const g = this.engine.gradeUniforms;
    ark.anim.play(still(POSES.kneel, 0.8), 0.6);
    ark.anim.feet.ground = null;
    ark.anim.lookAt(this.headOf(player.rig), 0.6);
    player.turnTo(yawTo(player.position, ark.position));
    player.lookAt(() => ark.rig.bonePosition('head', _ah), 0.6);
    await this.arkClose(ark, 1.4, 1, 2.7);
    await this.sayAs(ark.rig, 'arkQw8e');
    // Sinestro, out of the sky, between them
    const sin = this.sin;
    sin.object.visible = true;
    const sinAt = player.position.clone().lerp(ark.position, 0.5).add(V(1.6, 0, 0)), top = sinAt.clone().add(V(0, 30, -6));
    sin.place(top, yawTo(sinAt, player.position));
    sin.anim.play(sin.flyGen, 0);
    director.cut(player.position.clone().add(V(-3.2, 1.2, 4.0)), sinAt.clone().add(V(0, 6, 0)), 50);
    audio.whoosh(1.8, 0.5);
    await tween(1.6, (k) => { sin.place(top.clone().lerp(sinAt, 1 - (1 - k) ** 3), sin.yaw); sin.flyState.k = 0.8 * (1 - k); director.look.lerp(sin.position.clone().add(V(0, 1.2, 0)), 0.2); }, ease.linear);
    sin.anim.play(sin.standGen, 0.6);
    audio.land(0.5);
    sin.yaw = yawTo(sinAt, ark.position);
    sin.place(sinAt, sin.yaw);
    sin.bl.lookHome = () => () => ark.rig.bonePosition('head', _ah);
    await this.sinClose(1.2);
    await this.sinSay('sinQw8a', [['me', () => sin.anim.gesture('chin', 1.1, 0.4)]]);
    // the yellow light round Hal: bands, and down on his knees
    sin.yaw = yawTo(sinAt, player.position);
    sin.place(sinAt, sin.yaw);
    sin.bl.lookHome = () => this.headOf(player.rig);
    const bands = this.fearBands(q);
    audio.constructForm(1);
    g.uFlashColor.value.setRGB(1.8, 1.3, 0.3);
    g.uFlash.value = 0.25;
    tween(0.6, (k) => (g.uFlash.value = 0.25 * (1 - k))).then(() => g.uFlashColor.value.setRGB(0.55, 1.6, 0.75));
    director.cut(player.position.clone().add(V(2.6, 1.5, 2.2)), player.position.clone().add(V(0, 1.2, 0)), 42);
    await tween(0.7, (k) => bands.set(k));
    player.autoAnim = false;
    player.animator.play(still(POSES.kneel, 0.6), 0.5);
    powers.enabled.constructs = powers.enabled.flight = false;
    powers.holster();
    await wait(1.0);
    await this.sinClose(1.2, -1);
    await this.sinSay('sinQw8b', [['fear', 'present']]);
    await this.halKneelShot(1.0);
    await this.say('halQw8d');
    // the other two, set free and sent home
    sin.bl.lookHome = () => () => kw.head();
    await this.sinClose(1.1);
    await this.sinSay('sinQw8c', [['Gladly', 'dismiss'], ['home', 'present']]);
    for (const cg of this.qwCages) tween(0.8, (k) => cg.set(1 - k)).then(() => cg.remove());
    const mouth = V(0, 9, -214);
    const rift = this.openRift(q, mouth, 3.4, 1, { palette: 'antimatter' });
    audio.rift(true);
    tween(1.4, (k) => (rift.open = ease.out(k)));
    await this.sinSay('sinQw8d', [['coming', () => sin.anim.gesture('chin', 1, 0.4)]]);
    await this.qwClose(kw, 1.0, 1);
    await this.perform(kw.body, 'kwQw8e', [['leaving', 'fist']]);
    await this.halKneelShot(0.9, -1);
    await this.say('halQw8e');
    await this.qwClose(kt, 1.0, -1);
    await this.sayAs(kt.rig, 'katmaQw8c');
    // they go: up into it, Katma's hand on Kilowog's arm
    director.cut(player.position.clone().add(V(-2.0, 1.4, 5.5)), mouth.clone().add(V(0, -2.5, 0)), 52);
    audio.whoosh(2.2, 0.5);
    for (const [i, c] of [kt, kw].entries()) {
      const a0 = c.holder.position.clone(), a1 = mouth.clone().add(V(i ? 0.8 : -0.8, 0, -0.5));
      c.anim.play(still(POSES.flyFast, 0.4), 0.4);
      const u = c.rig.u;
      u.uEdgeColor.value.setRGB(2.2, 1.6, 3.2);
      wait(i * 0.5).then(() => tween(2.0, (k) => {
        c.holder.position.lerpVectors(a0, a1, ease.in(k));
        c.yaw = yawTo(a0, a1);
        c.holder.rotation.set(1.1 * Math.min(1, k * 2), c.yaw, 0, 'YXZ');
        if (k > 0.7) { u.uDissolveOn.value = 1; u.uDissolveSign.value = -1; u.uDissolve.value = 1.1 - ((k - 0.7) / 0.3) * 1.2; }
      }, ease.linear)).then(() => (c.holder.visible = false));
    }
    await wait(2.8);
    await tween(0.9, (k) => (rift.open = 1 - ease.in(k)), ease.linear);
    rift.close();
    audio.rift(false);
    // and what he wants him for
    sin.bl.lookHome = () => this.headOf(player.rig);
    sin.yaw = yawTo(sinAt, player.position);
    sin.place(sinAt, sin.yaw);
    await this.sinClose(1.4, 1);
    await this.sinSay('sinQw8e', [['asleep', () => sin.anim.gesture('tilt', 1, 0.4)], ['you', 'present']]);
    await this.halKneelShot(1.4);
    await wait(0.5);
    await this.say('halQw8f');
    await wait(0.8);
    await ui.fade(1, 2.0);
    bands.remove();
    this.qwActive = false;
    // (on to Oa, in the dark)
  }

  // A cage of yellow light round one of them (constructs in fear's colour): eight bars, a ring top and bottom.
  fearCage(q, c) {
    const g = new THREE.Group(), parts = [], h = c.hips * 2 + 0.5, r = c === this.qwKw ? 1.1 : 0.8;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2, bar = fearLight(constructMesh(new THREE.CylinderGeometry(0.04, 0.04, h, 8), { uPattern: 0, outline: 0.01 }));
      bar.position.set(Math.sin(a) * r, 0, Math.cos(a) * r);
      g.add(bar); parts.push(bar);
    }
    for (const y of [-h / 2, h / 2]) { const ring = fearLight(constructMesh(new THREE.TorusGeometry(r, 0.05, 8, 40).rotateX(Math.PI / 2), { uPattern: 0, outline: 0.01 })); ring.position.y = y; g.add(ring); parts.push(ring); }
    q.scene.add(g);
    const stop = onFrame(() => { g.position.copy(c.holder.position).y += h / 2 - c.hips - 0.2; for (const p of parts) p.userData.set('uTime', this.engine.time); });
    return { group: g, set: (k) => { for (const p of parts) p.userData.set('uForm', k); }, remove: () => { stop(); g.removeFromParent(); } };
  }

  // Bands of yellow light round Hal's chest and arms (Prisoner.bindings, in Sinestro's colour)
  fearBands(q) {
    const g = new THREE.Group(), bands = [], P = this.player;
    for (const [y, r] of [[1.42, 0.5], [1.18, 0.54], [0.95, 0.48]]) {
      const m = fearLight(constructMesh(new THREE.TorusGeometry(r, 0.045, 8, 40).rotateX(Math.PI / 2), { uPattern: 0, outline: 0.012 }));
      m.position.y = y;
      m.userData.set('uForm', 0);
      g.add(m); bands.push(m);
    }
    q.scene.add(g);
    const stop = onFrame(() => {
      // (they sink with him onto his knee: round his chest's height, wherever that is)
      const chest = P.rig.bonePosition('chest', _ah);
      g.position.set(P.position.x, chest.y - 1.32, P.position.z);
      g.rotation.y = P.yaw;
      for (const b of bands) b.userData.set('uTime', this.engine.time);
    });
    return { group: g, set: (k) => { for (const b of bands) b.userData.set('uForm', k); }, remove: () => { stop(); g.removeFromParent(); } };
  }

  // Down out of the air onto a spot: the ring setting him there (as glideTo, without the crowd to clear)
  async touchDownAt(land, yaw, cam) {
    const { player, powers } = this;
    powers.holster();
    if (!player.flying) { this.playerActive = true; player.place(land, yaw); return; }
    return this.glideTo(land, yaw, cam);
  }

  // Close on someone of Qward's (a companion, or Hal with null): from their front, a little to one side
  qwClose(c, duration = 1.2, side = 1) {
    if (!c) return this.halClose(duration, side);
    const h = c.head().clone(), f = V(Math.sin(c.yaw), 0, Math.cos(c.yaw)), r = V(f.z, 0, -f.x);
    const back = c === this.qwKw ? 3.0 : 1.8;
    return this.director.move(h.clone().addScaledVector(f, back).addScaledVector(r, 0.55 * side).add(V(0, -0.1, 0)), h.clone().add(V(0, -0.08, 0)), duration, ease.inOut, c === this.qwKw ? 38 : 32);
  }

  // Arkillo's: up at him from in front, a little to one side (`ahead`: how far off; he's 2.6 m)
  arkClose(ark, duration = 1.2, side = 1, ahead = 3.4) {
    const h = ark.rig.bonePosition('head', V(0, 0, 0)), f = V(Math.sin(ark.yaw), 0, Math.cos(ark.yaw)), r = V(f.z, 0, -f.x);
    return this.director.move(h.clone().addScaledVector(f, ahead).addScaledVector(r, 0.9 * side).add(V(0, -0.5, 0)), h.clone().add(V(0, -0.2, 0)), duration, ease.inOut, 38);
  }

  // The shots of the lake's talk: Amon from about Hal's eye level on his knees (looking up at him), Hal from above
  // and in front, the two of them side on, over Amon's shoulder at Hal, and Amon's hand.
  amonShot(duration = 1.2, side = 1, fov = 34) {
    const h = this.amonRig.bonePosition('head', V(0, 0, 0)), y = this.amonRig.root.rotation.y, f = V(Math.sin(y), 0, Math.cos(y)), l = V(f.z, 0, -f.x);
    return this.director.move(h.clone().addScaledVector(f, 1.6).addScaledVector(l, 0.45 * side).add(V(0, -0.42, 0)), h.clone().add(V(0, -0.04, 0)), duration, ease.inOut, fov);
  }
  halKneelShot(duration = 1.2, side = 1) {
    const h = this.headOf(this.player.rig)().clone(), y = this.player.yaw, f = V(Math.sin(y), 0, Math.cos(y)), l = V(f.z, 0, -f.x);
    return this.director.move(h.clone().addScaledVector(f, 1.35).addScaledVector(l, -0.4 * side).add(V(0, 0.32, 0)), h.clone(), duration, ease.inOut, 34);
  }
  twoShot(duration = 1.4) {
    const a = this.amonRig.root.position, k = this.player.position, mid = a.clone().lerp(k, 0.5), f = a.clone().sub(k).setY(0).normalize(), l = V(f.z, 0, -f.x);
    return this.director.move(mid.clone().addScaledVector(l, 4.6).add(V(0, 1.25, 0)), mid.clone().add(V(0, 1.05, 0)), duration, ease.inOut, 40);
  }
  overAmonShot(duration = 1.2) {
    const h = this.amonRig.bonePosition('head', V(0, 0, 0)), k = this.headOf(this.player.rig)().clone(), f = k.clone().sub(h).setY(0).normalize(), l = V(f.z, 0, -f.x);
    return this.director.move(h.clone().addScaledVector(f, -0.75).addScaledVector(l, -0.42).add(V(0, 0.1, 0)), k.clone().lerp(h, 0.15), duration, ease.inOut, 36);
  }
  // (side on to the line from his hand to Hal's face, a step back on Amon's side: the hand large, Hal beyond it)
  handShot(duration = 1.0) {
    const hand = this.amonRig.bonePosition('hand_R', V(0, 0, 0)).clone(), k = this.headOf(this.player.rig)().clone(), f = k.clone().sub(hand).setY(0).normalize(), l = V(f.z, 0, -f.x);
    return this.director.move(hand.clone().addScaledVector(l, 1.1).addScaledVector(f, -0.45).add(V(0, 0.1, 0)), hand.clone().lerp(k, 0.22), duration, ease.inOut, 36);
  }

  // T out of sight while the hunt allows it; the badge (SEEN / OUT OF SIGHT) while he's on foot among them
  update(dt, t, real) {
    super.update(dt, t, real);
    if (!this.hunt) return;
    const { player, input } = this;
    if (this.hunt.badge) this.ui.watching(player.control ? this.watchers().length : null);
    if (this.hunt.canChange && player.control && !this.busy && input.hit('KeyT')) { input.consume?.('KeyT'); this.changeClothes(); }
  }
}

// a point along a flight's cubic (p0..p3) at e
function bezier(f, e, out) {
  const u = 1 - e;
  return out.set(0, 0, 0).addScaledVector(f.p0, u * u * u).addScaledVector(f.p1, 3 * u * u * e).addScaledVector(f.p2, 3 * u * e * e).addScaledVector(f.p3, e * e * e);
}
const _down = new THREE.Vector3(0, -1, 0), _q0 = new THREE.Quaternion(), _ah = new THREE.Vector3(), _Y = new THREE.Vector3(0, 1, 0);

// the siege of Oa, what's inside him, Coast City's night, the rematch and the new laws (Part Eight's sixth to last
// chapters) are in files of their own
Object.assign(Fear.prototype, SiegeChapter, InsideChapter, InvasionChapter, RematchChapter, LawsChapter);
