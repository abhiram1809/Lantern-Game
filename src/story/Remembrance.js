import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { wait, waitFor, tween, ease, onFrame, clamp } from '../engine/Time.js';
import { assetUrl } from '../engine/Assets.js';
import { createRing, createIndigo, deadPerson, deadPersonK } from '../characters/Characters.js';
import { loadPeople, createPerson } from '../characters/People.js';
import { Animator } from '../characters/Rig.js';
import { MocapClip } from '../characters/Mocap.js';
import { makePose, still, copyPose, POSES, igFlight } from '../characters/Poses.js';
import { Particles } from '../fx/Particles.js';
import { glowTexture, noiseTexture } from '../fx/Textures.js';
import { constructInfo } from '../powers/Constructs.js';
import { FearCorps } from '../enemies/FearCorps.js';
import { CEMETERY, GRAVE, CEMETERY_PROPS, FERRIS_PROPS, loadCity } from '../scenes/Ferris.js';
import { loadProps, prop, hasProp } from '../props/Props.js';
import { blackRing, indigoRing } from './Exile.js';
import { fingerBones, ownSkin } from './Gym.js';
import { seize, throwTo, fall, landFx, riseFrom, CLAW_UP, THROWN } from './Rising.js';
import { poolLight } from './Invasion.js';

// Part Ten's `remembrance` (mixed into story/Night.js): Coast City's memorial park on the day it remembers the Sinestro
// Corps' night (Part Eight's invasion). The comics' (Blackest Night #1-2, Green Lantern vol. 4 #43-45): the black rings raise
// the dead of every world, a black ring can't raise one who's at peace, and Indigo-1 of the Indigo Tribe comes to Hal and
// channels his green light through her staff: two lights together, the dead stay down; no ring can translate her tongue.
// Ours: the day and its ceremony (the fire service's bell, a name at a time), the new graves of the night's dead, Martin
// Jordan's grave the ring can't take, the words (hers our own tongue, never the comics'), the fight.
//  1. The ceremony at the new graves: the names, the bell; the crowd going to their own
//  2. His father's stone, across the path; what he tells him
//  3. After dark: a black ring over the stone, and it can't take him. The new graves instead
//  4. The dead: green light alone knocks them apart and they come back; they get hold of him
//  5. Indigo-1: his light through her staff, and they fall still; the two lights together
//  6. The last of them down; Abin Sur's name, her hand, and she takes him away
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const yawTo = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
const C = CEMETERY; // (the park's frame: its lawn x -32..32, z -26..26; the path down the middle along x; his stone at GRAVE)
const at = (x, z, y = 0) => V(C.x + x, y, C.z + z);
// the new graves of the night's dead, across the path from his father's: two rows of three, their heads to the west as the
// old rows' are (each: the marker's x and z in the park's frame), the memorial at the aisle's end, its bell beside it
const PLOTS = [[19.6, -9.6], [22.3, -9.6], [25, -9.6], [19.6, -14.4], [22.3, -14.4], [25, -14.4]];
const MEMORIAL = [29.6, -12], BELL = [29.4, -14.2], MAYOR = [29.0, -10.4];
// the dead in them, by plot (Rocketbox's people: characters/People.js), their names on their markers and in the rings' call
const DEAD = [
  { id: 'police-male-03', name: 'Daniel Reyes', line: 'Officer, Coast City Police', voice: 'dreyes' },
  { id: 'business-female-03', name: 'Elena Ruiz', line: 'Mother, sister, friend' },
  { id: 'male-adult-20', name: 'Marcus Bell', line: 'Son and brother' },
  { id: 'female-adult-17', name: 'Sarah Lindqvist', line: 'Always in our hearts' },
  { id: 'male-adult-11', name: 'Arthur Kemp', line: 'Husband, father, neighbour' },
  { id: 'female-adult-13', name: 'Joan Mercer', line: 'She is home' },
];
// the living at the ceremony (none of them one of the dead's people: no twins), where they stand, and who stays after
const MOURNERS = [
  { id: 'business-male-03', at: MAYOR, mayor: true },
  { id: 'fire-male-02', at: [28.8, -13.6], bell: true },
  { id: 'female-adult-05', at: [17.6, -12.4], stays: { at: [20.5, -8.55], kneel: true, voice: 'townf3', tag: 'reyes', plot: 0 } },
  { id: 'male-adult-06', at: [18.4, -11.1] },
  { id: 'female-adult-07', at: [18.9, -13.3], stays: { at: [23.1, -10.75], voice: 'townf2', tag: 'ruizF', plot: 1 } },
  { id: 'male-adult-08', at: [17.1, -10.3], stays: { at: [24.1, -10.85], voice: 'townm2', tag: 'ruizM', plot: 1 } },
  { id: 'female-adult-01', at: [16.6, -13.6], stays: { at: [18.2, -6.1], voice: 'townf1', tag: 'mom' } },
  { id: 'male-child-01', at: [16.9, -14.3], child: true, stays: { at: [18.7, -6.6], voice: 'citykid', tag: 'kid' } },
  { id: 'male-adult-12', at: [20.6, -12.0] },
  { id: 'female-adult-14', at: [21.4, -12.6] },
  { id: 'police-male-01', at: [23.6, -12.2] },
  { id: 'medical-female-01', at: [24.4, -11.7] },
  { id: 'male-adult-01', at: [19.8, -16.4] },
  { id: 'female-adult-08', at: [22.6, -16.6] },
  { id: 'male-adult-16', at: [20.2, -7.4] },
];
const HAL_AT = [15.4, -11.9]; // at the back of them
// where the cutscenes after the fights are staged (the fights go anywhere: to the cypresses round the lawn, and every camera
// near them was in their branches): the open lawn north of the new graves (x 17 to 30, z -1.5 to -8.5: the old rows end at
// x 16.4, the path's cypresses are across it), each shot's camera inside it; through a fade, Hal held there by two of them,
// and afterwards by the graves with her
const GRAB = [24.0, -4.6], END = [21.0, -5.8];
// what's left on the graves: the memorial's own downloads where they've been built (each loaded alone: any missing, the
// graves are dressed without it), the bell from the hoard's. (No temporary grave marker could be found to download: theirs
// are built, a frame on a stake with the name's card)
export const MP_PROPS = ['ship_bell', 'bouquet', 'gravecandle', 'photoframe', 'flowervase'];
// sitting on the grass by the stone, knees up and his forearms on them
// (measured on his figure: the hips 12 cm up, the knees at 41, the feet flat on the grass before them, the hands past the knees)
const SIT_GRASS = makePose({ hy: -0.76, sx: 0.12, cx: 0.05, nx: 0.12, lLx: -2.6, kL: 2.05, lLz: 0.2, lRx: -2.55, kR: 2.05, lRz: -0.2, fL: 0.5, fR: 0.5, aL: [0.28, -0.5, 0.8], eL: 1.15, aR: [-0.28, -0.5, 0.8], eR: 1.15 });
// a fist round the staff by her side (the forearm forward, the hand thumb up), and the staff held out at what she aims at
const STAFF = { grip: 0.56, r: 0.02, len: 1.848, head: 1.74 };
const REST = { out: 0.17, down: 0.38, fwd: 0.1, tilt: 0.16 }; // (her fist at rest from her shoulder, and the staff's lean out)
// the fight: the floor under Hal's health in each half (they can't be beaten in the first, only held off), how long the first
// goes, Indigo-1's shots and teleports
const FIGHT = { floor1: 30, floor2: 12, rebuilt: 3, minT: 18, maxT: 36, shot: [1.5, 2.3], blink: [9, 14], keep: [5, 9] };
const _a = V(0, 0, 0), _b = V(0, 0, 0), _up = V(0, 1, 0);

export const RemembranceChapter = {
  async buildRemembrance(stage) {
    stage('props', 0);
    await loadCity([...FERRIS_PROPS, ...CEMETERY_PROPS], (k) => stage('props', k * 0.9));
    await Promise.all(MP_PROPS.map((n) => loadProps([n]).catch(() => null)));
    stage('props', 1);
    stage('city', 0);
    if (!this.ferrisScene?.city) await this.setupFerrisAsync();
    stage('city', 0.8);
    const f = this.ferrisScene;
    if (!f.cem) f.cemetery();
    f.roadGround?.();
    stage('city', 1);
    stage('people', 0);
    await this.mpFor();
    stage('people', 1);
    await this.warmUp(f.scene, null, [f.scene], (k) => stage('shaders', k), { near: at(22, -6), radius: 160 });
  },

  // ---- the set: the new graves and the memorial, the people, the dead, Indigo-1 and her staff, the battle
  async mpFor() {
    if (this.mp) return this.mp;
    const f = this.ferrisScene, ch = this.assets.characters, { engine, powers, player, audio, director } = this;
    const mp = (this.mp = { f, people: [], dead: [], plots: [] });
    const g = (mp.group = new THREE.Group());
    g.position.copy(C);
    f.scene.add(g);
    const ids = MOURNERS.map((m) => m.id);
    const gls = await loadPeople([...ids, ...DEAD.map((d) => d.id)]).catch(() => []);
    this.mpGraves(mp, gls.slice(MOURNERS.length));
    // ---- the living: Rocketbox's people standing for the names, kept for after
    MOURNERS.forEach((m, i) => {
      const gl = gls[i];
      if (!gl) return;
      const person = createPerson(gl, { seed: 60 + i * 7 }), rig = person.rig;
      f.scene.add(rig.root);
      rig.root.visible = false;
      const anim = new Animator(rig);
      const idle = new MocapClip(this.mocap, 'idle', { timeScale: 0.6 + (i % 4) * 0.06 });
      idle.action.time = i * 1.7; // (not all breathing together)
      anim.play(idle, 0);
      anim.feet.ground = () => 0;
      const p = { ...m, person, rig, anim, on: false };
      f.updaters.push((dt) => { if (!p.on || !rig.root.visible) return; person.update(dt); anim.update(dt); });
      mp.people.push(p);
    });
    // ---- the dead: the same people as they're buried, Black Lanterns (characters/Characters.js deadPerson), each with a
    // black ring on the middle finger of the right hand; under their graves till the rings come
    DEAD.forEach((d, i) => {
      const gl = gls[MOURNERS.length + i];
      if (!gl) return;
      const person = createPerson(gl, { seed: 200 + i * 11 }), rig = deadPerson(person.rig);
      deadPersonK(rig, 0);
      rig.root.visible = false;
      rig.root.position.set(0, -300, 0);
      f.scene.add(rig.root);
      const ring = blackRing(createRing());
      this.mpRingOn(ring, rig);
      // (their mouths: the face shape on the voice's curve, no blinking: their eyes are light)
      const z = { ...d, plot: i, person, rig, ring, anim: null };
      f.updaters.push(() => { if (rig.root.visible) person.setShape('jawOpen', Math.min(1, rig.u.uJaw.value * 1.1)); });
      mp.dead.push(z);
    });
    // ---- Indigo-1, her staff in her right fist (the gym's finger joints closed round it: story/Gym.js)
    if (ch.indigo1) {
      const rig = createIndigo(ch.indigo1);
      ownSkin(rig);
      const c = (mp.indigo = this.companion(f, rig, { spread: 0.08, adduct: 0.06, look: 0.7, stances: {}, active: () => this.mpActive }));
      c.mode = 'stand';
      c.holder.visible = false;
      c.ring = indigoRing(createRing());
      this.attachRing(c.ring, rig, 'middle', 'L'); // (the staff in her right)
      const staff = await new GLTFLoader().loadAsync(assetUrl('models/indigo_staff.glb')).then((gs) => gs.scene).catch(() => null);
      if (staff) mp.staff = this.mpStaff(c, staff);
      // her light: a lamp of the city's pool at the staff's head (no light of its own: a new one recompiles every material)
      mp.glow = new THREE.PointLight(0x7a5cff, 0, 9, 2);
      f.scene.add(mp.glow);
      mp.glowSrc = poolLight(f, mp.glow);
    }
    // ---- the black rings out of the night sky (the crypt's rain, from above the park), the one for Martin Jordan's stone
    mp.rain = this.crRingRain(f, { from: () => at(10 + Math.random() * 30, -30 + Math.random() * 20, 70 + Math.random() * 25), rise: [3, 5] });
    mp.ring = blackRing(createRing());
    mp.ring.scale.setScalar(1.6);
    mp.ring.visible = false;
    f.scene.add(mp.ring);
    mp.aura = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0.3)'), color: 0x060410, transparent: true, opacity: 0, depthWrite: false }));
    mp.aura.scale.setScalar(0.5);
    f.scene.add(mp.aura);
    mp.rim = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0.2)'), color: new THREE.Color(0.5, 0.32, 1.0), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
    mp.rim.scale.setScalar(0.16);
    mp.rim.visible = false;
    f.scene.add(mp.rim);
    mp.flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,255,255,1)', 'rgba(160,120,255,0.4)'), color: new THREE.Color(0.9, 0.6, 2.2), blending: THREE.AdditiveBlending, transparent: true, opacity: 0, depthWrite: false }));
    mp.flash.visible = false;
    f.scene.add(mp.flash);
    mp.earth = new Particles(900, { additive: false, soft: 0.5, puffy: true, gravity: 5, drag: 0.8 });
    mp.motes = new Particles(400, { additive: true, drag: 0.6, turbulence: 0.6, gravity: -0.3 });
    f.scene.add(mp.earth.points, mp.motes.points);
    // ---- the battle: the dead (FearCorps' 'death'), and Indigo-1 when she's in it
    const fc = (mp.fc = new FearCorps({ scene: f.scene, physics: f.physics, powers, player, audio, director, engine, centre: at(22, -8), radius: 36, floor: 0.9, away: at(22, -8, 300) }));
    fc.halLight = () => 'will';
    fc.bodiesStay = 1e9;
    f.updaters.push((dt, t) => {
      if (!this.mpActive) return;
      fc.update(dt, t);
      mp.earth.update(dt, t, engine.camera, engine.renderer);
      mp.motes.update(dt, t, engine.camera, engine.renderer);
      mp.staff?.update();
      if (mp.candles) for (const c of mp.candles) c.scale.setScalar(c.userData.s * (0.85 + 0.15 * Math.sin(engine.time * (7 + c.userData.p) + c.userData.p * 3) + 0.08 * Math.random()));
    });
    return mp;
  },

  // The new graves: earth heaped fresh over each, a marker at its head with the name, what's been left on them, and the
  // memorial at the end of the aisle between the rows with the night's names cut into it; colliders for what stands
  mpGraves(mp, deadGls = []) {
    const f = mp.f, g = mp.group;
    const earth = new THREE.MeshStandardMaterial({ map: noiseTexture({ size: 256, base: '#5a4330', light: '#8a6a4c', dark: '#2e2216', spots: 1600, spread: 8, alpha: 0.22, repeat: [2, 1] }), roughness: 1 });
    const mound = new THREE.SphereGeometry(1, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2);
    mound.scale(1.05, 0.17, 0.5);
    const hole = new THREE.Mesh(new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2).scale(0.8, 1, 0.4), new THREE.MeshBasicMaterial({ color: 0x040302, transparent: true, opacity: 0.92, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }));
    const steel = new THREE.MeshStandardMaterial({ color: 0x9a9ca2, metalness: 0.85, roughness: 0.4 });
    mp.candles = [];
    PLOTS.forEach(([x, z], i) => {
      const d = DEAD[i];
      const m = new THREE.Mesh(mound, earth);
      m.position.set(x + 1.25, 0.0, z);
      m.castShadow = m.receiveShadow = true;
      g.add(m);
      const h = hole.clone();
      h.position.set(x + 1.25, 0.03, z);
      h.visible = false;
      g.add(h);
      // (the earth's top to stand on: the mound a box at its height, so feet don't go into it)
      f.physics.fixedBox({ x: C.x + x + 1.25, y: 0.06, z: C.z + z }, { x: 0.95, y: 0.06, z: 0.42 });
      // the marker: the funeral home's metal frame on a stake, its card the name (the downloaded one where it's built)
      const mk = hasProp('gravemarker') ? prop('gravemarker') : (() => {
        const grp = new THREE.Group(), stake = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.42, 0.018), steel);
        stake.position.y = 0.21;
        const frame = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.2, 0.012), steel);
        frame.position.y = 0.44;
        grp.add(stake, frame);
        return grp;
      })();
      const card = new THREE.Mesh(new THREE.PlaneGeometry(0.27, 0.17), new THREE.MeshStandardMaterial({ map: cardTexture(d.name, d.line), roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2 }));
      card.position.set(0, 0.44, 0.008);
      mk.add(card);
      mk.position.set(x - 0.15, 0, z);
      mk.rotation.set(-0.18, Math.PI / 2, 0, 'YXZ');
      g.add(mk);
      f.physics.fixedBox({ x: C.x + x - 0.15, y: 0.3, z: C.z + z }, { x: 0.03, y: 0.3, z: 0.16 });
      // what's been left: flowers on the earth, a candle by the marker, their photograph
      let bq = null;
      if (hasProp('bouquet')) { const b = (bq = prop('bouquet')); b.position.set(x + 1.0 + (i % 2) * 0.4, 0.12, z + 0.15 - (i % 3) * 0.12); b.rotation.y = Math.PI / 2 + (i - 2.5) * 0.3; g.add(b); }
      if (hasProp('gravecandle')) for (const o of [-0.25, 0.27]) { const c = prop('gravecandle'); c.position.set(x + 0.15, 0, z + o); g.add(c); }
      // (their photograph: each of them as they were, drawn once into the frame's picture, its glass taken out)
      if (hasProp('photoframe')) {
        const p = prop('photoframe', { ownMaterials: true });
        const pic = deadGls[i] && this.mpPortrait(deadGls[i], i);
        p.traverse((o) => {
          if (!o.isMesh) return;
          if (/_glass/.test(o.material.name)) o.visible = false;
          if (/_artwork/.test(o.material.name) && pic) { o.material.map = pic; o.material.color.set(0xffffff); o.material.roughness = 0.6; o.material.needsUpdate = true; }
        });
        p.position.set(x + 0.2, 0.0, z - 0.04);
        p.rotation.y = Math.PI / 2 + (i % 2 ? 0.12 : -0.1);
        g.add(p);
      }
      for (const o of [-0.25, 0.27]) mp.candles.push(this.mpFlame(g, V(x + 0.15, hasProp('gravecandle') ? 0.115 : 0.06, z + o)));
      mp.plots.push({ x, z, mound: m, hole: h, marker: mk, centre: at(x + 1.25, z), head: at(x - 0.15, z), bouquet: bq, bouquetAt: bq && { p: bq.position.clone(), r: bq.rotation.clone() } });
    });
    // the memorial: granite on a base at the end of the aisle, facing down it, the night's names cut into it
    const granite = new THREE.MeshStandardMaterial({ map: graniteTexture(), roughness: 0.55, metalness: 0.05 });
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.32, 2.9), granite);
    base.position.set(MEMORIAL[0], 0.16, MEMORIAL[1]);
    const slab = new THREE.Mesh(new THREE.BoxGeometry(0.26, 1.35, 2.5), granite);
    slab.position.set(MEMORIAL[0], 0.32 + 0.675, MEMORIAL[1]);
    for (const o of [base, slab]) { o.castShadow = o.receiveShadow = true; g.add(o); }
    const face = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.25), new THREE.MeshStandardMaterial({ map: memorialTexture(), roughness: 0.5, transparent: true, polygonOffset: true, polygonOffsetFactor: -2 }));
    face.position.set(MEMORIAL[0] - 0.131, 0.32 + 0.675, MEMORIAL[1]);
    face.rotation.y = -Math.PI / 2;
    g.add(face);
    f.physics.fixedBox({ x: C.x + MEMORIAL[0], y: 0.68, z: C.z + MEMORIAL[1] }, { x: 0.36, y: 0.68, z: 1.45 });
    // (flowers in vases either side of its foot)
    if (hasProp('flowervase')) for (const sd of [-1, 1]) { const v = prop('flowervase'); v.position.set(MEMORIAL[0] - 0.55, 0, MEMORIAL[1] + sd * 1.05); v.rotation.y = -Math.PI / 2 + sd * 0.4; g.add(v); }
    // the bell: the fire service's, rung once for each name, hung in a frame of dark wood
    const wood = new THREE.MeshStandardMaterial({ color: 0x2e2018, roughness: 0.7 });
    const frame = new THREE.Group();
    for (const s of [-1, 1]) { const post = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.7, 0.09), wood); post.position.set(0, 0.85, s * 0.42); frame.add(post); }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 1.0), wood);
    beam.position.y = 1.72;
    frame.add(beam);
    for (const s of [-1, 1]) { const foot = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 0.12), wood); foot.position.set(0, 0.03, s * 0.42); frame.add(foot); }
    if (hasProp('ship_bell')) { const b = prop('ship_bell'); b.position.set(0, 1.66 - 0.45, 0); frame.add(b); mp.bell = b; }
    frame.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    frame.position.set(BELL[0], 0, BELL[1]);
    frame.rotation.y = 0;
    g.add(frame);
    for (const s of [-1, 1]) f.physics.fixedBox({ x: C.x + BELL[0], y: 0.85, z: C.z + BELL[1] + s * 0.42 }, { x: 0.06, y: 0.85, z: 0.06 });
    mp.bellAt = at(BELL[0], BELL[1], 1.3);
  },

  // One of the dead as they were in life, for the photograph on their grave: a head-and-shoulders picture of their figure,
  // standing, in a soft studio light, drawn once into a small target (its texture the frame's picture: the picture's uvs
  // cover u 0.143-0.861, v 0.005-0.995 of its image, and a target is drawn bottom row first, so it's mapped onto that and
  // flipped)
  mpPortrait(gl, i) {
    const r = this.engine.renderer, W = 256, H = 352;
    const person = createPerson(gl, { seed: 400 + i }), rig = person.rig;
    const anim = new Animator(rig);
    anim.play(still(POSES.stand, 0), 0);
    for (let k = 0; k < 10; k++) anim.update(1 / 30);
    rig.root.updateMatrixWorld(true);
    const sc = new THREE.Scene();
    sc.add(rig.root);
    sc.background = new THREE.Color().setHSL(0.6 + (i % 3) * 0.03, 0.12, 0.42);
    sc.environment = this.engine.envMap;
    sc.environmentIntensity = 0.6;
    const key = new THREE.DirectionalLight(0xfff1e2, 2.2);
    key.position.set(0.8, 2.4, 2.0);
    sc.add(key, new THREE.HemisphereLight(0xdfe6f2, 0x5a4a40, 0.6));
    const head = rig.bonePosition('head', V(0, 0, 0)), cam = new THREE.PerspectiveCamera(22, W / H, 0.05, 10);
    cam.position.set(head.x + 0.14, head.y + 0.1, head.z + 1.0);
    cam.lookAt(head.x, head.y + 0.0, head.z);
    const rt = new THREE.WebGLRenderTarget(W, H, { samples: 4 });
    rt.texture.colorSpace = THREE.SRGBColorSpace;
    const before = r.getRenderTarget();
    r.setRenderTarget(rt);
    r.render(sc, cam);
    r.setRenderTarget(before);
    sc.remove(rig.root);
    const t = rt.texture;
    t.repeat.set(1 / 0.718, -1 / 0.99);
    t.offset.set(-0.143 / 0.718, 0.995 / 0.99);
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    return t;
  },

  // a candle's flame: a small glow that flickers (no light of its own: the section's one pooled lamp lights them)
  mpFlame(g, p) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,255,255,1)', 'rgba(255,170,80,0.35)'), color: new THREE.Color(1.6, 0.9, 0.4), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
    s.position.copy(p);
    s.userData.s = 0.09;
    s.userData.p = Math.random() * 6;
    s.scale.setScalar(0.09);
    s.visible = false;
    g.add(s);
    return s;
  },

  // A black ring on one of the people's middle finger (their own finger bones: between its first two joints, along it)
  mpRingOn(ring, rig) {
    const b1 = rig.bones.middle1_R, b2 = rig.bones.middle2_R;
    if (!b1 || !b2) { this.attachRing(ring, rig); return; }
    b1.add(ring);
    ring.position.copy(b2.position).multiplyScalar(0.45);
    ring.quaternion.setFromUnitVectors(V(0, 1, 0), b2.position.clone().normalize());
    ring.scale.setScalar(0.8 / (b1.getWorldScale(_a).x || 1));
  },

  // The staff in Indigo-1's fist: through the fingers' grip (their curls solved round it: Gym.js fingerBones), upright beside
  // her, or out at what she aims at (`aim`, a point, with `k` how far); placed each frame after her arm's IK
  mpStaff(c, model, scene = this.ferrisScene.scene) {
    const rig = c.rig, fingers = fingerBones(rig), g = fingers.grip('R', STAFF.r), side = fingers.sides.R;
    const staff = new THREE.Group();
    staff.add(model);
    model.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.material.roughness = Math.max(o.material.roughness, 0.5); } });
    scene.add(staff); // (the park's, or Zamaron's: story/Kept.js)
    const head = new THREE.Object3D();
    head.position.set(0, STAFF.head, 0);
    staff.add(head);
    if (side) fingers.set('R', g.curl[0], g.curl[1], 0.5);
    const S = { group: staff, head, aim: null, k: 0, out: V(0, 0, 0) }, yawOf = () => c.member?.yaw ?? c.yaw;
    // her right arm bent at her side, the hand thumb up round the shaft (turned after the IK: Story.showHand)
    const fore = V(0, 0, 0), sh = V(0, 0, 0);
    c.anim.reach('R', () => {
      const y = yawOf(), f = _b.set(Math.sin(y), 0, Math.cos(y)), r = V(-f.z, 0, f.x);
      rig.bonePosition('upperArm_R', sh);
      // (r is her right: the fist out from the shoulder's line and only a little before it, so the staff stands at her side:
      // 7 cm out and 22 in front, its lantern of a head stood before her face, in her profile)
      // (aimed, the fist out along the line to it, short of it by the staff's length past the fist, so its head meets it)
      const rest = sh.clone().addScaledVector(r, REST.out).add(V(0, -REST.down, 0)).addScaledVector(f, REST.fwd);
      if (S.aim && S.k > 0.01) { const D = S.aim.distanceTo(sh), L = Math.max(0.22, Math.min(0.46, D - (STAFF.head - STAFF.grip * STAFF.len) - 0.1)); fore.copy(S.aim).sub(sh).normalize().multiplyScalar(L).add(sh); return fore.lerp(rest, 1 - S.k); }
      return fore.copy(rest);
    }, { pole: V(-0.5, -1, -0.6), rate: 6 });
    c.body?.hold?.('R', true); // (her talking takes nothing out of that hand)
    this.showHand(c.anim, rig, 'R', () => { const y = yawOf(); return V(-Math.cos(y), 0, Math.sin(y)); }, () => { const y = yawOf(); return V(Math.sin(y), 0, Math.cos(y)); }, 6);
    const grip = V(0, 0, 0), dir = V(0, 0, 0);
    S.update = () => {
      staff.visible = (c.holder.visible || !!c.member) && !S.hidden; // (`hidden`: gone with her in her flash)
      if (!staff.visible) return;
      const hand = rig.bones.hand_R;
      hand.updateWorldMatrix(true, false);
      grip.copy(g.point).applyMatrix4(hand.matrixWorld);
      // (upright and tipped a little out, away from her head, or its head tipped toward what she aims at)
      const y = yawOf();
      dir.set(-Math.cos(y) * REST.tilt, 1, Math.sin(y) * REST.tilt).normalize();
      if (S.aim && S.k > 0) dir.lerp(_a.copy(S.aim).sub(grip).normalize(), S.k).normalize();
      staff.quaternion.setFromUnitVectors(_up, dir);
      staff.position.copy(grip).addScaledVector(dir, -STAFF.grip * STAFF.len);
    };
    return S;
  },

  // ---- the chapter
  async remembrance() {
    const { ui } = this;
    this.takeControl();
    ui.objective(null);
    ui.clock(this.save.info('remembrance').clock);
    if (!this.mp) {
      ui.loadStart('Part Ten · Coast City', [['props', 'Loading Coast City', 3], ['city', 'Building the city', 4], ['people', 'Bringing the people', 1], ['shaders', 'Getting the light right', 3]]);
      await this.buildRemembrance((k, x) => ui.loadStage(k, x));
    }
    const mp = this.mp;
    this.mpEnter(mp);
    await this.mpCeremony(mp);
    await this.mpFather(mp);
    await this.mpRing(mp);
    await this.mpRise(mp);
    await this.mpFight(mp);
    await this.mpIndigo(mp);
    await this.mpFight2(mp);
    await this.mpEnd(mp);
  },

  // Coast City's memorial park at dusk, Hal in his own clothes again (days after the crypt), no powers yet
  mpEnter(mp) {
    const { player, powers, audio, engine } = this, f = mp.f;
    this.world = 'earth';
    this.mpActive = true;
    engine.gradeUniforms.uFlash.value = 0;
    f.dusk();
    if (player.rig !== this.hal) {
      this.ring.removeFromParent();
      player.setRig(this.hal);
      this.attachRing(this.ring, this.hal);
      powers.suited = false;
    }
    player.setTired(0.3);
    player.speedScale = 1;
    this.enterFerris(at(...HAL_AT), Math.PI / 2);
    player.ground = () => 0;
    player.autoAnim = true;
    player.animator.play(player.loco, 0);
    player.animator.reach('L', null);
    player.animator.reach('R', null);
    powers.detach();
    Object.assign(powers.enabled, { hud: false, constructs: false, flight: false });
    this.hud.show(false);
    f.shadowSpan(60);
    f.focus(at(22, -8));
    this.ambience(audio.wind(0.035), audio.crickets(0.012));
    for (const p of mp.people) { p.on = true; p.rig.root.visible = !p.stays?.only; p.rig.root.position.copy(at(...p.at)); p.rig.root.rotation.y = yawTo(p.rig.root.position, at(...MEMORIAL)); p.anim.lookAt(p.mayor ? () => at(MEMORIAL[0] - 6, -12, 1.5) : () => at(MAYOR[0], MAYOR[1], 1.7), 0.5); }
    // (the mayor and the bell's keeper face the crowd down the aisle; the child is a head shorter: his gaze up)
    for (const p of mp.people) if (p.mayor || p.bell) p.rig.root.rotation.y = -Math.PI / 2;
    for (const c of mp.candles) c.visible = true;
    mp.plots.forEach((pl) => { pl.mound.visible = true; pl.hole.visible = false; if (pl.bouquet) { pl.bouquet.position.copy(pl.bouquetAt.p); pl.bouquet.rotation.copy(pl.bouquetAt.r); } });
    player.lookAt(() => at(MAYOR[0], MAYOR[1], 1.7), 0.5);
  },

  // ---- 1. The ceremony: the last of the names, a bell for each; the city's word for them; the crowd to their own
  async mpCeremony(mp) {
    const { ui, director, audio, player } = this;
    const mayor = mp.people.find((p) => p.mayor), keeper = mp.people.find((p) => p.bell);
    // over the crowd's heads from behind them, toward the memorial and the low sun
    director.cut(at(13.2, -10.4, 2.3), at(28, -12.4, 1.3), 40);
    director.move(at(14.2, -10.8, 2.0), at(28, -12.4, 1.3), 9, ease.inOut, 38);
    await ui.fade(0, 2.4);
    ui.loadEnd?.();
    await wait(1.0);
    const bell = async () => {
      if (keeper) keeper.anim.gesture('nod', 1.2, 0.5);
      audio.bell?.(196, 0.32, 5.5);
      await wait(2.2);
    };
    // the names: the mayor's, at the memorial
    director.cut(at(MAYOR[0] - 3.6, MAYOR[1] - 1.2, 1.6), at(MAYOR[0], MAYOR[1], 1.62), 34);
    await this.mpSay(mayor, 'mayMp1');
    await bell();
    await this.mpSay(mayor, 'mayMp2');
    await bell();
    // the crowd, and Hal among them at the back
    director.cut(at(21.6, -15.3, 1.6), at(16.4, -11.6, 1.5), 36);
    director.move(at(21.2, -15.0, 1.55), at(15.9, -11.8, 1.55), 6, ease.inOut, 34);
    await this.mpSay(mayor, 'mayMp3');
    await this.say('halMp0');
    director.cut(at(MAYOR[0] - 3.2, MAYOR[1] + 0.6, 1.7), at(MAYOR[0], MAYOR[1], 1.6), 36);
    await this.mpSay(mayor, 'mayMp4');
    await bell();
    // they go to their own: some of them stay at the graves; the rest away to the gate (gone at the cut)
    await ui.fade(1, 1.0);
    for (const p of mp.people) {
      if (!p.stays) { p.rig.root.visible = false; p.on = false; continue; }
      const s = p.stays, pos = at(...s.at), plot = s.plot != null ? mp.plots[s.plot] : mp.plots.reduce((a, b) => (b.centre.distanceTo(pos) < a.centre.distanceTo(pos) ? b : a));
      p.rig.root.position.copy(pos);
      p.rig.root.rotation.y = yawTo(pos, s.tag === 'kid' || s.tag === 'mom' ? at(22, -12) : s.kneel ? plot.head : plot.centre);
      if (s.kneel) p.anim.play(still(POSES.kneel, 0.8), 0.01);
      p.anim.lookAt(s.tag === 'kid' ? () => at(21.5, -10, 0.4) : () => plot.head.clone().setY(0.4), 0.6);
    }
    player.place(at(17.4, -11.2), Math.PI / 2 - 0.4);
    player.lookAt(null);
    await ui.fade(0, 1.0);
  },

  // a line said by one of the city's people (their mouth on the voice)
  mpSay(p, key, extra) { return p?.rig ? this.sayAs(p.rig, key, extra) : this.say(key, extra); },

  // ---- 2. Across the path to his father's stone, past those still at the graves (what they say as he goes by); there
  async mpFather(mp) {
    const { ui, director, player, engine, hud } = this, f = mp.f;
    const graveAt = C.clone().add(GRAVE), stand = graveAt.clone().add(V(1.95, 0, 0.1));
    f.follow = () => player.position;
    director.mode = 'follow';
    this.giveControl('Visit your father’s grave, across the path');
    // (what the people still at the new graves say as he passes them: each said once, near enough to hear)
    // (an answer, `after` the line it answers, follows it wherever he's walked to by then)
    const said = new Set(), talk = [['reyes', 'mrnMp1'], ['ruizF', 'mrnMp2'], ['ruizM', 'mrnMp3', 'mrnMp2'], ['kid', 'mrnMp4'], ['mom', 'mrnMp5', 'mrnMp4']];
    let talking = false;
    const listen = onFrame(() => {
      if (this.voice.who || talking) return;
      for (const [tag, key, after] of talk) {
        if (said.has(key) || (after && !said.has(after)) || (!after && !player.control)) continue; // (an answer comes whatever he's doing)
        const p = mp.people.find((q) => q.stays?.tag === tag);
        if (!p || p.rig.root.position.distanceTo(player.position) > (after ? 18 : 7)) continue;
        said.add(key);
        talking = true;
        this.sayAs(p.rig, key, { skip: false }).catch(console.warn).finally(() => wait(0.5).then(() => (talking = false)));
        return;
      }
    });
    const mark = graveAt.clone().setY(1.3), scr = V(0, 0, 0);
    const markOff = onFrame(() => {
      if (!player.control) { hud.setMarker(null); return; }
      scr.copy(mark).project(engine.camera);
      const behind = scr.z > 1;
      let x = behind ? -scr.x : scr.x, y = behind ? -scr.y : scr.y;
      const off = behind || Math.abs(x) > 0.92 || Math.abs(y) > 0.86;
      if (off) { const k = 1 / Math.max(Math.abs(x) / 0.92, Math.abs(y) / 0.86, 1e-3); x *= k; y *= k; }
      const d = player.position.distanceTo(graveAt);
      hud.setMarker((x * 0.5 + 0.5) * innerWidth, (-y * 0.5 + 0.5) * innerHeight, `Martin Jordan${d > 4 ? ` · ${Math.round(d)} m` : ''}`, off);
    });
    await new Promise((resolve) => {
      f.interact({ position: graveAt.clone().add(V(0.6, 0, -1.2)), radius: 4.2, look: graveAt.clone().setY(0.7), label: 'Your father', action: () => { this.takeControl(); resolve(); } });
    });
    markOff();
    // (an exchange begun goes on to its answer)
    await Promise.race([waitFor(() => !talking && talk.every(([, key, after]) => !after || !said.has(after) || said.has(key))), wait(8)]);
    listen();
    hud.setMarker(null);
    f.interactables.length = 0;
    f.follow = null;
    await waitFor(() => !this.voice.who);
    // round to the front of the stone (it faces east, away from the gate), not through it, and down on one knee
    if (player.position.x < graveAt.x + 0.6) await player.walkTo(graveAt.clone().add(V(1.5, 0, -1.4)), player.walkSpeed * 0.8);
    if (player.position.distanceTo(stand) > 0.4) await player.walkTo(stand, player.walkSpeed * 0.8);
    player.turnTo(-Math.PI / 2);
    player.lookAt(graveAt.clone().setY(0.6), 0.8);
    await wait(0.6);
    player.autoAnim = false;
    player.animator.play(still(POSES.kneel, 1.2), 0.9);
    director.cut(stand.clone().add(V(2.4, 1.3, 1.7)), graveAt.clone().setY(0.7), 40);
    director.move(stand.clone().add(V(2.0, 1.2, 1.3)), graveAt.clone().setY(0.65), 8, ease.inOut, 38);
    await wait(1.4);
    await this.say('halMp1');
    const hd = () => player.rig.bonePosition('head', V(0, 0, 0));
    director.cut(hd().add(V(-1.0, 0.0, 0.55)), hd(), 32);
    await this.say('halMp2');
    player.animator.gesture('shake', 1.0, 0.3);
    await this.say('halMp3');
    // the new graves behind him, across the path, the candles lit on them in the last of the light
    director.cut(stand.clone().add(V(0.6, 1.0, -2.4)), at(23, -12, 0.5), 44);
    await this.say('halMp4');
    await ui.fade(1, 2.2);
    void ui;
  },

  // ---- 3. After dark, the park empty, Hal still by the stone: a black ring out of the night, over his father's grave, and it
  // can't take him. It goes on to the new graves, and the rest of them come down after it.
  async mpRing(mp) {
    const { ui, director, audio, player, engine } = this, f = mp.f;
    const graveAt = C.clone().add(GRAVE), seat = graveAt.clone().add(V(1.25, 0, -0.85));
    ui.clock('COAST CITY · 9:12 PM');
    this.mpNight(f);
    for (const p of mp.people) { p.rig.root.visible = false; p.on = false; }
    this.ambience(audio.wind(0.05), audio.crickets(0.02));
    // (the candles' one lamp, over the section: the night's only warm light)
    mp.candleLight = new THREE.PointLight(0xff9a50, 0, 16, 2);
    mp.candleLight.position.copy(at(22.3, -12, 1.5));
    f.scene.add(mp.candleLight);
    poolLight(f, mp.candleLight);
    mp.candleLight.intensity = 2.4;
    // sitting on the grass by the stone, his back to the cypresses, looking out across the park
    player.place(seat, Math.PI * 0.62);
    player.animator.play(still(SIT_GRASS, 0.8), 0.01);
    player.lookAt(at(22, -10, 0.6), 0.5);
    director.cut(seat.clone().add(V(3.4, 1.0, 2.2)), seat.clone().add(V(0, 0.7, 0)), 40);
    director.move(seat.clone().add(V(3.0, 0.95, 1.9)), seat.clone().add(V(0, 0.7, 0)), 8, ease.inOut, 38);
    await ui.fade(0, 2.4);
    await wait(1.2);
    await this.say('halMp5');
    // a sound out of the dark: a note going down, the crickets stopping
    audio.tone?.({ type: 'sine', freq: 180, to: 60, peak: 0.16, dur: 2.2 });
    this.ambience(audio.wind(0.06));
    player.lookAt(() => mp.ring.position, 0.7);
    // the ring: in over the cypresses, down to his father's stone; it hangs there, turning
    const over = graveAt.clone().add(V(0.45, 1.5, 0)), from = graveAt.clone().add(V(-14, 18, -6));
    mp.ring.visible = true;
    mp.aura.material.opacity = 0;
    const spin = onFrame((dt) => { mp.ring.rotation.y += dt * 1.2; mp.ring.rotation.x = Math.sin(engine.time * 1.7) * 0.25; mp.aura.position.copy(mp.ring.position); });
    director.cut(seat.clone().add(V(-1.6, 1.2, 2.6)), graveAt.clone().setY(1.6), 46);
    await tween(2.2, (k) => { mp.ring.position.lerpVectors(from, over, ease.out(k)); mp.aura.material.opacity = 0.75 * k; }, ease.linear);
    const camR = over.clone().add(V(0.3, -0.03, 0.13));
    director.cut(camR, over, 30);
    mp.rim.visible = true;
    const rimOff = onFrame(() => { mp.rim.position.copy(mp.ring.position).addScaledVector(_a.subVectors(mp.ring.position, engine.camera.position).normalize(), 0.05); mp.rim.material.opacity = 0.55 + 0.1 * Math.sin(engine.time * 3); });
    await this.say('blrMp1');
    // it waits on the grave, and nothing comes; it trembles
    await wait(1.4);
    await tween(1.2, (k) => { mp.ring.position.x = over.x + Math.sin(k * 40) * 0.008 * (1 - k); }, ease.linear);
    await this.say('blrMp2');
    await wait(0.6);
    this.ringSay('ringMp1');
    director.cut(seat.clone().add(V(1.6, 0.9, 1.4)), player.rig.bonePosition('head', V(0, 0, 0)), 34);
    await this.say('halMp6', { hold: 0.8 });
    // it goes: up and across the path, to the new graves
    rimOff();
    mp.rim.visible = false;
    const plotUp = mp.plots[0].centre.clone().setY(2.4);
    await tween(1.8, (k) => mp.ring.position.lerpVectors(over, plotUp, ease.inOut(k)), ease.linear);
    // the rest of them out of the sky after it, one to each grave
    director.cut(at(15.5, -4.6, 1.5), at(23, -12, 4), 52);
    director.move(at(15.8, -5.0, 1.4), at(23, -12, 2.5), 5, ease.inOut, 48);
    const landed = new Set();
    mp.rain.go(mp.plots.map((pl, i) => ({ at: pl.centre.clone().setY(0.2), delay: 0.4 + i * 0.35 })), (i) => {
      landed.add(i);
      this.mpBurst(mp, mp.plots[i].centre, 22);
      if (i === 0) { spin(); mp.ring.visible = false; mp.aura.material.opacity = 0; }
    });
    audio.whoosh?.(2.4, 0.35);
    this.ringSay('ringMp2');
    await Promise.race([waitFor(() => landed.size >= mp.plots.length), wait(12)]);
    spin();
    mp.ring.visible = false;
  },

  // the park's night: Ferris's, with a fuller moon (the key light) and the sky's fill up a little, so faces and the black of
  // the dead read in it; the moon high (the night sky's sits 6 degrees over the western horizon: every shadow ran the length
  // of the lawn, and it glinted white off the path's concrete behind every close-up)
  mpNight(f) {
    f.night();
    f.sky.userData.uniforms.uSunDir.value.set(-0.42, 0.74, 0.52).normalize();
    f.focus(at(22, -6));
    f.sun.intensity = 0.95;
    f.sun.color.set(0xb4c2e8);
    f.hemi.intensity = 0.95;
    f.hemi.color.set(0x6a7cae);
    f.scene.userData.exposure = 1.3;
    this.engine.renderer.toneMappingExposure = 1.3;
  },

  // earth thrown up out of a grave
  mpBurst(mp, p, n = 30, up = 3.5) {
    mp.earth.emit(n, (q, v) => { q[0] = p.x + (Math.random() - 0.5) * 1.6; q[1] = p.y + 0.1 + Math.random() * 0.2; q[2] = p.z + (Math.random() - 0.5) * 0.7; v[0] = (Math.random() - 0.5) * 2; v[1] = up * (0.5 + Math.random()); v[2] = (Math.random() - 0.5) * 2; }, { life: 1.3, size: [0.08, 0.13], color: [[0.022, 0.016, 0.011, 1], [0.014, 0.01, 0.007, 0.6]] });
  },

  // ---- 4. The dead out of the earth: the rings' call. Each grave heaves; a burst of earth and the arms up through it,
  // clawing; the body dragging itself up by them in jerks; then thrown up out of the hole by its ring, down hard on the
  // grass, a knee and a fist, and up (story/Rising.js). (It was each of them slid up out of the ground in 2.4 s with its
  // arms raised: "robotic".)
  async mpRise(mp) {
    const { director, audio, player } = this;
    player.lookAt(() => at(22.3, -12, 1.0), 0.6);
    const EARTH = [[0.03, 0.025, 0.02, 0.5], [0.018, 0.015, 0.012, 0]]; // (its dust: faint, grey-brown, spread low)
    const rise = async (z, delay, near) => {
      await wait(delay);
      const pl = mp.plots[z.plot], rig = z.rig, root = rig.root, base = pl.centre.clone();
      const yaw = -Math.PI / 2 + (Math.random() - 0.5) * 0.6, out = V(Math.sin(yaw), 0, Math.cos(yaw)); // (toward the path and his father's stone)
      // the earth over it heaving, grit off it
      audio.rumble?.(0.9, near ? 0.5 : 0.25);
      const m0 = pl.mound.position.y, bq = pl.bouquet, b0 = bq?.position.clone();
      await tween(0.75, (k) => {
        pl.mound.scale.set(1, 1 + 0.55 * k + 0.12 * Math.sin(k * 60), 1);
        pl.mound.position.y = m0 + 0.02 * Math.sin(k * 47);
        if (bq) { bq.position.y = b0.y + 0.09 * k + 0.02 * Math.sin(k * 60); bq.rotation.z = 0.08 * Math.sin(k * 37) * k; }
        if (Math.random() < 0.4) this.mpBurst(mp, base, 1, 1.0);
      }, ease.in);
      // (its flowers thrown off it as it breaks: over onto the grass beside the grave, on their side)
      if (bq) {
        const side = Math.random() < 0.5 ? 1 : -1, p1 = b0.clone().add(V((Math.random() - 0.5) * 0.5, 0, side * (0.8 + Math.random() * 0.4))), r0 = bq.rotation.clone(), y0 = bq.position.y;
        p1.y = 0.04;
        tween(0.6, (k) => { bq.position.lerpVectors(b0, p1, k); bq.position.y = y0 + (p1.y - y0) * k + 0.9 * Math.sin(Math.PI * k); bq.rotation.set(r0.x + side * 1.45 * ease.out(k), r0.y + 2.4 * k, r0.z); }, ease.linear);
      }
      pl.mound.scale.set(1, 1, 1);
      pl.mound.position.y = m0;
      // through it: the mound gone in a burst of earth, the arms up out of the hole, clawing (the seizure's jerks on them)
      root.visible = true;
      root.rotation.y = yaw;
      root.position.copy(base).setY(-2.1);
      z.anim = new Animator(rig);
      z.anim.play(seize(CLAW_UP, { k: 1, calm: 0 }, CLAW_UP), 0);
      z.tick = onFrame((dt) => z.anim?.update(dt));
      pl.mound.visible = false;
      pl.hole.visible = true;
      this.mpBurst(mp, base, 55, 5.5);
      if (near) director.shake?.(0.12, 0.4);
      audio.impact?.(near ? 0.5 : 0.25);
      deadPersonK(rig, 0.55);
      await tween(0.16, (k) => (root.position.y = -2.1 + 0.42 * ease.out(k)), ease.linear);
      // (dragging itself up by them, in jerks)
      for (let j = 0; j < 3; j++) {
        const y0 = root.position.y;
        await tween(0.15 + Math.random() * 0.1, (k) => (root.position.y = y0 + 0.15 * ease.out(k)), ease.linear);
        this.mpBurst(mp, base, 6, 2);
        await wait(0.08 + Math.random() * 0.12);
      }
      deadPersonK(rig, 0.8);
      // thrown up out of it by its ring, and down hard on the grass in front of its grave
      audio.growl?.(0.5, near ? 0.7 : 0.35);
      z.anim.play(still(THROWN, 0), 0.06);
      const landAt = base.clone().addScaledVector(out, 0.55);
      this.mpBurst(mp, base, 30, 4);
      await throwTo(root, landAt.clone().setY(0.75), 0.34, { lift: 0.55, over: 0.15 });
      z.anim.play(still(POSES.descend, 0), 0.12);
      await fall(root, 0, { g: 18 });
      z.anim.play(still(POSES.land, 0), 0.05);
      landFx(mp.earth, root.position, { audio: near ? audio : null, director: near ? director : null, strength: near ? 1 : 0.6, color: EARTH });
      deadPersonK(rig, 1);
      await wait(0.3 + Math.random() * 0.25);
      await riseFrom(z.anim, POSES.land, POSES.hover, 1.3);
      z.anim.play(still(POSES.hover, 0.8), 0.3);
    };
    const first = mp.dead[0];
    // Daniel Reyes's, close: the earth heaving, his arms up out of it
    director.cut(mp.plots[0].centre.clone().add(V(-2.6, 1.0, 1.8)), mp.plots[0].centre.clone().add(V(-0.3, 0.45, 0)), 42);
    this.say('blrMp3').catch(console.warn);
    const all = mp.dead.map((z, i) => rise(z, i === 0 ? 0.4 : 2.4 + i * 0.45, i === 0));
    await all[0];
    // the rest of the names, all at once: the rest of them out of theirs
    this.say('blrMp4').catch(console.warn);
    director.cut(at(16.2, -12.6, 1.7), at(23, -12, 1.4), 46);
    await Promise.all(all);
    await wait(0.6);
    // Daniel Reyes, close: risen in his uniform, the white of his eyes
    if (first?.rig) {
      const h = first.rig.bonePosition('head', V(0, 0, 0)), toHal = player.position.clone().sub(h).setY(0).normalize();
      first.rig.root.rotation.y = Math.atan2(toHal.x, toHal.z);
      first.anim?.lookAt(this.headOf(player.rig), 0.6);
      director.cut(h.clone().addScaledVector(toHal, 1.4).add(V(0.3, -0.12, 0)), h, 32);
      await this.mpSay(first, 'dReyMp1');
    }
    // Hal up off the grass: nobody alive here to see
    player.animator.play(still(POSES.stand, 1), 1.0);
    await wait(0.9);
    player.place(player.position.clone(), yawTo(player.position, at(22.3, -12)));
    this.halClose(1.2);
    await this.say('halMp7');
    await this.suitUp(1.4);
  },

  // ---- 5. The first fight: his light alone knocks them apart and they come back; they get hold of him
  async mpFight(mp) {
    const { hud, powers, player, engine, audio } = this, f = mp.f, fc = mp.fc;
    // the powers bound to the park: the lawn's flat, the city round it
    powers.attach({ scene: f.scene, physics: f.physics, ground: () => 0, floor: () => 0.6, canLand: () => true, center: at(22, -8), radius: 120, ceiling: 180 });
    powers.setCharge(100);
    powers.health = powers.maxHealth ?? 100;
    powers.regen = 1.5;
    this.lanternUp();
    Object.assign(powers.enabled, { hud: true, constructs: true, flight: true });
    hud.show(true);
    if (!powers.selected) powers.arm(constructInfo('fist'));
    // into the battle, each from where it rose
    for (const z of mp.dead) {
      if (!z.rig.root.visible) continue;
      z.tick?.();
      const p = z.rig.root.position.clone();
      z.rig.root.removeFromParent();
      z.member = fc.add({ rig: z.rig, ring: z.ring, side: 'death', kind: 'dead', at: p, damage: 6, anim: z.anim });
      z.member.place(p.add(V(0, 0.3, 0)), z.rig.root.rotation.y);
      // (its animator: the member runs it now)
      z.member.extAnim = false;
    }
    player.autoAnim = true;
    player.lookAt(null);
    this.standDown?.();
    this.giveControl('Fight the dead');
    this.sgLine('dRuizMp1', mp.dead[1]?.rig);
    let rebuilt = 0;
    const t0 = engine.time;
    fc.onRebuilt = () => { rebuilt++; if (rebuilt === 1) { this.sgLine('halMp8', null); hud.callout?.('Back up', 'block'); } if (rebuilt === 2) this.sgLine('dRuizMp2', mp.dead[1]?.rig); };
    fc.onApart = () => {};
    const floor = onFrame(() => (powers.health = Math.max(powers.health, FIGHT.floor1)));
    await waitFor(() => (rebuilt >= FIGHT.rebuilt && engine.time - t0 > FIGHT.minT) || engine.time - t0 > FIGHT.maxT);
    floor();
    fc.onRebuilt = fc.onApart = null;
    void audio;
  },

  // ---- 6. Indigo-1: two of them have him, the hand of one going into his chest; she's there in a flash of indigo, her staff
  // to his ring hand, and his light through it: they fall still, their rings torn off them
  async mpIndigo(mp) {
    const { ui, director, audio, player, engine, hud, powers } = this, f = mp.f, fc = mp.fc, c = mp.indigo;
    this.takeControl();
    hud.show(false);
    // (the battle held, not paused: paused, it ran none of its animators, and the two on him stood frozen in their fight
    // poses a step off him, one with an arm flung out, through the whole scene; held, each is posed by the story)
    fc.bolts.length = 0;
    for (const z of mp.dead) if (z.member?.alive) { z.member.endAction?.(0); z.member.point?.(null); z.member.mode = 'hold'; z.member.vel?.set(0, 0, 0); }
    // (through a quick dark, onto the open lawn by the graves, the two nearest him on him: one at his back pinning his
    // arms, one before him, its hand on his chest drinking his light out of him, its other on his shoulder)
    await ui.fade(1, 0.35);
    const live = mp.dead.filter((z) => z.member?.alive);
    for (const z of live) if (z.member.state === 'apart') { z.member.apartT = 0; z.member.rebuildT = 99; z.member.updateApart(0); }
    const byDist = live.sort((a, b) => a.member.pos.distanceTo(player.position) - b.member.pos.distanceTo(player.position));
    // (Reyes before him if he's still up: the line is his, in his voice; the nearest of the rest behind)
    const front = live.find((z) => z.voice === 'dreyes') ?? byDist[0], back = byDist.find((z) => z !== front);
    const yaw = -Math.PI / 2, hp = at(...GRAB);
    player.place(hp, yaw);
    const fwd = V(Math.sin(yaw), 0, Math.cos(yaw)), rgt = V(-fwd.z, 0, fwd.x), lft = rgt.clone().negate();
    // (the rest held off a way)
    for (const z of mp.dead) if (z.member?.alive && z !== front && z !== back) { const p = z.member.pos.clone().sub(hp).setY(0).setLength(7.5).add(hp); p.y = 1.6; z.member.place(p, yawTo(p, hp)); }
    for (const z of [front, back]) if (z) { z.member.pitch = 0; z.member.roll = 0; }
    if (front) front.member.place(hp.clone().addScaledVector(fwd, 0.5).setY(hp.y), yaw + Math.PI);
    if (back) back.member.place(hp.clone().addScaledVector(fwd, -0.42).setY(hp.y), yaw);
    const hb = (rig, name, out = V(0, 0, 0)) => rig.bonePosition(name, out);
    const HR = player.rig;
    const fa = front?.member.anim, ba = back?.member.anim;
    if (fa) {
      // (leant in on him, its face at his)
      fa.play(still(makePose({ sx: 0.14, cx: 0.08, nx: 0.06, kL: 0.1, kR: 0.16 }), 0.3), 0.2);
      const t1 = V(0, 0, 0), t2 = V(0, 0, 0);
      fa.reach('R', () => hb(HR, 'chest', t1).addScaledVector(fwd, 0.1).add(V(0, 0.02, 0)), { pole: V(-0.7, -0.7, -0.2), rate: 5 });
      fa.reach('L', () => hb(HR, 'upperArm_R', t2).addScaledVector(fwd, 0.06).add(V(0, 0.05, 0)), { pole: V(0.7, -0.7, -0.2), rate: 5 });
      front.member.anim.lookAt(this.headOf(HR), 0.8);
    }
    const held = { L: true, R: true }, lost = { L: V(0, 0, 0), R: V(0, 0, 0) };
    if (ba) {
      // (its hands round his upper arms from behind, each on its own side: they were crossed, and one flew off him)
      ba.play(still(makePose({ sx: 0.1, cx: 0.04, kL: 0.12, kR: 0.08 }), 0.3), 0.2);
      for (const sd of ['L', 'R']) {
        const t = V(0, 0, 0), e = V(0, 0, 0), sg = sd === 'L' ? 1 : -1;
        // (torn out of its grip, its hand left grasping where his arm was as it eases off)
        ba.reach(sd, () => (held[sd] ? lost[sd].copy(hb(HR, `upperArm_${sd}`, t).lerp(hb(HR, `foreArm_${sd}`, e), 0.6).addScaledVector(fwd, -0.04)) : lost[sd]), { pole: V(sg * 0.7, -0.6, -0.3), rate: 5 });
      }
      back.member.anim.lookAt(this.headOf(HR), 0.6);
    }
    // him pinned: his arms pulled back and held, the chest out at its hand; straining against them (slow heaves, a twist)
    player.autoAnim = false;
    const PINNED = makePose({ sx: 0.04, cx: -0.12, nx: -0.12, kx: -0.08, aL: [0.3, -0.85, -0.5], eL: 0.35, aR: [-0.3, -0.85, -0.5], eR: 0.35, lLx: -0.12, lRx: 0.1, kL: 0.12, kR: 0.18 });
    const strain = { k: 1 };
    player.animator.play(((pose) => (out, t) => {
      copyPose(pose, PINNED);
      const a = strain.k, heave = Math.max(0, Math.sin(t * 2.4)) ** 2;
      pose.ky += a * (0.16 * Math.sin(t * 1.7) + 0.06 * Math.sin(t * 5.3));
      pose.sx += a * 0.08 * heave; pose.cx -= a * 0.05 * heave;
      pose.nx += a * (0.1 * heave - 0.05 * Math.sin(t * 3.1));
      pose.aL[2] += a * 0.2 * heave; pose.aR[2] += a * 0.2 * Math.max(0, Math.sin(t * 2.4 + 1.3)) ** 2;
      return copyPose(out, pose);
    })(makePose()), 0.3);
    // (his light drunk out of his chest into its palm while it has him)
    const drink = onFrame(() => { if (front?.member?.alive && Math.random() < 0.7) fc.heartFx(front.member); });
    // (a cold fill from up on his right, the cameras' side: the moon is behind them from there, and the three of them were
    // black shapes against the sky, the hand on his chest unseen; one of the park's pooled lamps, so nothing recompiles)
    mp.keyLight ??= (() => { const l = new THREE.PointLight(0xb4c0ff, 0, 11, 2); f.scene.add(l); poolLight(f, l); return l; })();
    mp.keyLight.position.copy(hp).addScaledVector(rgt, 2.4).addScaledVector(fwd, 0.9).setY(hp.y + 2.9);
    mp.keyLight.intensity = 3.2;
    // from his right side: the three of them in profile, its hand on his chest
    director.cut(hp.clone().addScaledVector(rgt, 2.6).addScaledVector(fwd, 0.25).setY(hp.y + 1.35), hp.clone().addScaledVector(fwd, 0.05).setY(hp.y + 1.2), 44);
    director.move(hp.clone().addScaledVector(rgt, 2.2).addScaledVector(fwd, 0.2).setY(hp.y + 1.38), hp.clone().addScaledVector(fwd, 0.05).setY(hp.y + 1.25), 4, ease.inOut, 42);
    await wait(0.15);
    await ui.fade(0, 0.35);
    audio.growl?.(0.9, 0.6);
    engine.gradeUniforms.uHurt && (engine.gradeUniforms.uHurt.value = 0.5);
    await this.mpSay(front, 'dReyMp2');
    // the two faces close, in profile: its at his, its hand on his chest between them
    { const h = hb(HR, 'head'); director.cut(h.clone().addScaledVector(rgt, 1.0).addScaledVector(fwd, 0.22).add(V(0, -0.12, 0)), h.clone().addScaledVector(fwd, 0.24).add(V(0, -0.2, 0)), 36); }
    await this.say('halMp9');
    // ---- the flash: indigo, at his right before him; the wide, all four of them
    const where = hp.clone().addScaledVector(fwd, 1.35).addScaledVector(rgt, 0.9);
    director.cut(hp.clone().addScaledVector(rgt, 3.6).addScaledVector(fwd, 0.55).setY(hp.y + 1.45), hp.clone().addScaledVector(fwd, 0.55).addScaledVector(rgt, 0.35).setY(hp.y + 1.15), 50);
    c.holder.visible = true;
    c.place(where, yawTo(where, hp));
    c.anim.lookAt(this.headOf(HR), 0.7);
    mp.staff && (mp.staff.aim = null, mp.staff.k = 0);
    await this.mpBlink(mp, where, true);
    // he tears his ring hand out of its grip and holds it out to her; her staff's head to it
    held.R = false;
    ba?.reach('R', null, { rate: 3 });
    player.lookAt(this.headOf(c.rig), 0.8);
    const ringAt = () => this.ring.getWorldPosition(V(0, 0, 0));
    const shR = V(0, 0, 0), toR = V(0, 0, 0), len = hb(HR, 'upperArm_R').distanceTo(hb(HR, 'foreArm_R')) + hb(HR, 'foreArm_R').distanceTo(hb(HR, 'hand_R'));
    const offer = { k: 0 };
    player.animator.reach('R', () => { hb(HR, 'upperArm_R', shR); toR.copy(where).setY(shR.y - 0.25).sub(shR).normalize(); return toR.multiplyScalar(len * 0.9 * offer.k + len * 0.4 * (1 - offer.k)).add(shR); }, { pole: V(-0.7, -0.6, -0.2), rate: 6 });
    audio.strain?.(0.6);
    director.shake?.(0.06, 0.3);
    await tween(0.35, (k) => (offer.k = ease.out(k)), ease.linear);
    const aimAt = onFrame(() => { if (mp.staff) mp.staff.aim = ringAt(); });
    if (mp.staff) { mp.staff.aim = ringAt(); tween(0.7, (k) => (mp.staff.k = k), ease.inOut); }
    await this.mpSay(c, 'igMp1');
    // the staff's head on his ring, close: the green going into it
    { const r0 = ringAt(); director.cut(r0.clone().addScaledVector(rgt, 0.55).addScaledVector(fwd, -0.25).add(V(0, 0.22, 0)), r0.clone().addScaledVector(fwd, 0.12), 36); }
    this.ringSay('ringMp3');
    const beam = this.mpBeam(mp);
    audio.ringChime?.();
    audio.riser?.(1.6, 0.3);
    await tween(0.9, (k) => beam.span(ringAt(), mp.staff ? mp.staff.head.getWorldPosition(V(0, 0, 0)) : where.clone().setY(1.6), k, 'green'), ease.out);
    // ---- the two lights: out of the staff's head indigo, into each of them; their rings torn off, the bodies thrown off him
    director.cut(hp.clone().addScaledVector(rgt, 3.9).addScaledVector(fwd, 0.4).setY(hp.y + 1.6), hp.clone().addScaledVector(fwd, 0.4).addScaledVector(rgt, 0.3).setY(hp.y + 1.1), 52);
    drink();
    for (const z of [front, back]) if (z?.member) {
      const p = z.member.pos.clone().setY(z.member.pos.y + z.member.hips + 0.3);
      beam.bolt(mp.staff ? mp.staff.head.getWorldPosition(V(0, 0, 0)) : where.clone().setY(1.6), p);
      z.member.anim.reach('L', null, { rate: 12 }); z.member.anim.reach('R', null, { rate: 12 });
      z.member.mode = 'fight';
      z.member.lightHit('will', p);
      z.member.lightHit('indigo', p);
    }
    director.shake?.(0.25, 0.5);
    engine.gradeUniforms.uHurt && (engine.gradeUniforms.uHurt.value = 0);
    tween(1.2, (k) => (mp.keyLight.intensity = 3.2 * (1 - k)), ease.inOut);
    // (free: he stumbles a step with it, and stands)
    strain.k = 0;
    player.animator.reach('R', null, { rate: 4 });
    player.animator.play(still(POSES.brace, 0.4), 0.15);
    fc.paused = false;
    await wait(0.5);
    beam.span(null, null, 0);
    aimAt();
    if (mp.staff) tween(0.6, (k) => (mp.staff.k = 1 - k), ease.inOut);
    player.animator.play(still(POSES.stand, 1), 0.8);
    await wait(1.4);
    // her, close: the face of the Indigo Tribe; her words, and none the ring can read
    // (she steps round before him, a little apart)
    const faceAt = hp.clone().addScaledVector(fwd, 2.0).addScaledVector(rgt, -0.4);
    await this.mpStep(c, faceAt, yawTo(faceAt, hp), 1.0);
    player.lookAt(this.headOf(c.rig), 0.7);
    c.anim.lookAt(this.headOf(player.rig), 0.6);
    this.mpOver(player.rig, c.rig, 1);
    await this.mpSay(c, 'igMp2');
    this.ringSay('ringMp4');
    this.mpOver(c.rig, player.rig, -1);
    await this.say('halMp10');
    this.mpOver(player.rig, c.rig, 1, 30);
    await this.mpSay(c, 'igMp3');
    void ui; void powers;
  },

  // over one's shoulder at the other's face (`a`, `b` rigs; `side` 1 the camera to the left of the line from a to b, as seen
  // from a: for Indigo-1 seen from Hal, her left, away from her staff)
  mpOver(a, b, side = 1, fov = 34) {
    const ah = a.bonePosition('head', V(0, 0, 0)), bh = b.bonePosition('head', V(0, 0, 0)), d = bh.clone().sub(ah).setY(0).normalize(), r = V(-d.z, 0, d.x);
    this.director.cut(ah.clone().addScaledVector(d, -0.9).addScaledVector(r, 0.5 * side).add(V(0, 0.08, 0)), bh.clone().add(V(0, -0.04, 0)), fov);
  },

  // a companion walked to a place (her steps: the companion's own walk, in the story's time)
  async mpStep(c, to, yaw, dur) {
    const from = c.home.clone(), y0 = c.yaw;
    c.loco.speed = 1.1;
    await tween(dur, (k) => { const e = ease.inOut(k); c.place(from.clone().lerp(to, e), y0 + (((yaw - y0 + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * e); }, ease.linear);
    c.loco.speed = 0;
  },

  // her flash: the indigo light out of nothing and her in it (`into`), or her gone in it; and whoever goes with her in it
  // (`also`: companions, rigs, Hal's, or anything else, which is hidden at the flash's height), dissolved out in her light
  // or in out of it as she is, each a moment apart (the user, 2026-12-11: her teleport was hers alone, and the four of them
  // that went in it were simply gone). An arrival's company is made ready hidden first (`mpReady`), before the picture's up.
  async mpBlink(mp, p, into, also = []) {
    const c = mp.indigo, u = c?.rig.u, fl = mp.flash;
    const figs = also.filter(Boolean).map((f) => ({ f, rig: f.rig ?? (f.u && f.meshes ? f : null), delay: Math.random() * 0.14 }));
    for (const x of figs) {
      const fu = x.rig?.u;
      if (!fu) continue;
      x.edge = fu.uEdgeColor.value.clone();
      fu.uDissolveOn.value = 1; fu.uDissolveSign.value = into ? -1 : 1; fu.uEdgeColor.value.setRGB(0.9, 0.55, 3.0);
      fu.uDissolve.value = -0.1;
    }
    this.audio.whoosh?.(0.6, 0.3);
    this.audio.ringChime?.();
    fl.visible = true;
    fl.position.copy(p).setY(p.y + 1.1);
    mp.glow.position.copy(fl.position);
    if (u) {
      u.uDissolveOn.value = 1;
      u.uDissolveSign.value = into ? -1 : 1;
      u.uEdgeColor.value.setRGB(0.9, 0.55, 3.0);
      if (into) u.uDissolve.value = -0.1; // (hidden till the flash brings her in)
    }
    const motes = (at, n) => mp.motes.emit(n, (q, v) => { q[0] = at.x + (Math.random() - 0.5) * 0.8; q[1] = at.y + Math.random() * 1.9; q[2] = at.z + (Math.random() - 0.5) * 0.8; v[0] = (Math.random() - 0.5) * 2.5; v[1] = (Math.random() - 0.2) * 2; v[2] = (Math.random() - 0.5) * 2.5; }, { life: 0.9, size: [0.07, 0], color: [[1.2, 0.8, 3.6, 1], [0.3, 0.15, 1.0, 0]] });
    motes(p, 60);
    const S = mp.staff;
    if (S && into) S.hidden = true;
    const feet = V(0, 0, 0);
    for (const x of figs) { (x.rig?.root ?? x.f.root ?? x.f).getWorldPosition?.(feet); motes(feet, 30); }
    await tween(0.55, (k) => {
      const s = Math.sin(k * Math.PI);
      fl.material.opacity = s;
      fl.scale.setScalar(0.6 + 2.6 * s * (figs.length ? 1.25 : 1));
      mp.glow.intensity = 14 * s;
      if (u) u.uDissolve.value = -0.1 + 1.25 * k;
      if (S) S.hidden = into ? k < 0.45 : k > 0.55; // (her staff with her, at the flash's height: it hung there after her)
      // (theirs over the same time, each a little after the flash comes, to past the crown of the tallest)
      for (const x of figs) {
        const kk = clamp((k * 0.55 - x.delay) / 0.4, 0, 1);
        if (x.rig?.u) x.rig.u.uDissolve.value = -0.1 + 1.5 * kk;
        else if (!x.gone && kk >= 0.5) { x.gone = true; x.f.visible = into; }
      }
    }, ease.linear);
    fl.visible = false;
    mp.glow.intensity = 0;
    // (gone in a fight, she stays dissolved till her flash brings her in again: put back whole, she showed for a frame where
    // she'd been)
    if (u && (into || !c.member)) { u.uDissolveOn.value = 0; u.uDissolve.value = 0; } else if (u) u.uDissolve.value = 1.4;
    if (!into && c) c.holder.visible = false;
    if (S) S.hidden = !into && !!c?.member;
    // (gone: hidden, and their dissolve put back for whenever they're shown again; in: whole)
    for (const x of figs) {
      const fu = x.rig?.u;
      if (!into) { if (x.f.holder) x.f.holder.visible = false; else if (x.f === this.player.rig) this.player.object.visible = false; else (x.f.root ?? x.f).visible = false; }
      if (fu) { fu.uDissolveOn.value = 0; fu.uDissolve.value = 0; fu.uDissolveSign.value = 1; if (x.edge) fu.uEdgeColor.value.copy(x.edge); }
      else if (into && !x.f.holder) x.f.visible = true;
    }
  },
  // her flash's company, hidden until it brings them in (before the picture fades up)
  mpReady(...figs) {
    for (const f of figs) {
      const fu = (f?.rig ?? f)?.u;
      if (!fu) { if (f?.isObject3D) f.visible = false; continue; } // (a thing that can't dissolve, a Guardian in his robe: there at the flash's height)
      fu.uDissolveOn.value = 1; fu.uDissolveSign.value = -1; fu.uDissolve.value = -0.1;
    }
  },

  // the two lights' beam: `span(from, to, k, light)` green from his ring to her staff; `bolt(from, to)` the indigo out of it
  mpBeam(mp) {
    const f = mp.f;
    const mk = (col, r) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1, 8, 1, true).translate(0, 0.5, 0).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); m.frustumCulled = false; m.visible = false; f.scene.add(m); return m; };
    mp.beamG ??= mk(new THREE.Color(0.35, 2.8, 1.1), 0.03);
    mp.bolts ??= [mk(new THREE.Color(0.9, 0.55, 3.2), 0.05), mk(new THREE.Color(0.9, 0.55, 3.2), 0.05)];
    let n = 0;
    return {
      span: (from, to, k) => { const m = mp.beamG; m.visible = k > 0 && !!from; if (!m.visible) { for (const b of mp.bolts) b.visible = false; return; } m.position.copy(from); m.lookAt(to); m.scale.set(1, 1, from.distanceTo(to) * k); },
      bolt: (from, to) => {
        const m = mp.bolts[n++ % mp.bolts.length];
        m.visible = true;
        m.position.copy(from);
        m.lookAt(to);
        m.scale.set(1, 1, from.distanceTo(to));
        tween(0.5, (k) => (m.material.opacity = 0.9 * (1 - k)), ease.linear).then(() => { m.visible = false; m.material.opacity = 0.9; });
      },
    };
  },

  // ---- 7. The two lights: the rest of them, with her. His knocks one apart, or her staff marks one; the other light on it
  // while it's still lit ends it
  async mpFight2(mp) {
    const { hud, powers, player, engine } = this, fc = mp.fc, c = mp.indigo;
    // the held ones back into it
    for (const z of mp.dead) if (z.member?.alive) { z.member.mode = 'fight'; z.member.anim.reach('L', null); z.member.anim.reach('R', null); }
    fc.paused = false;
    // her: one of ours in the battle, her own way (Styles.js 'blinker': her flash in beside one of them, her staff on it, and
    // away; bolts from its head between), her animator the companion's (the staff's hold on it)
    if (c) this.kpLoose(mp, c, { kind: 'indigo', bolt: 'indigo' });
    hud.show(true);
    player.autoAnim = true;
    player.lookAt(null);
    this.giveControl('End the dead, with her light and yours');
    hud.tutorial({ kicker: 'The memorial park', n: 1, of: 1, title: 'Two lights', html: 'Your light knocks them apart, and alone they come back. Hit one with yours and her staff ends it, or hit the one <b>her light</b> is on, while it still burns.' });
    let finished = 0;
    fc.onFinished = () => { finished++; if (finished === 1) { hud.tutorial(null); this.sgLine('halMp11', null); } };
    const marks = this.mpMarks(mp);
    const floor = onFrame(() => (powers.health = Math.max(powers.health, FIGHT.floor2)));
    await waitFor(() => mp.dead.every((z) => !z.member?.alive));
    floor();
    marks();
    hud.tutorial(null);
    fc.onFinished = null;
    await wait(1.6);
    void engine;
  },

  // which light is on each of them, for as long as the other can still end it: a ring of its colour round its chest
  mpMarks(mp) {
    const f = mp.f, fc = mp.fc, sprites = new Map();
    const tex = glowTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0.25)');
    const off = onFrame(() => {
      const now = this.engine.time;
      for (const m of fc.members) {
        if (m.side !== 'death') continue;
        let s = sprites.get(m);
        const on = m.alive && m.mark && now - m.mark.t < 3.5;
        if (!on) { if (s) s.visible = false; continue; }
        if (!s) { s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); f.scene.add(s); sprites.set(m, s); }
        s.visible = true;
        s.material.color.set(m.mark.light === 'indigo' ? new THREE.Color(0.9, 0.5, 2.6) : new THREE.Color(0.35, 2.2, 0.9));
        s.material.opacity = 0.55 * (1 - (now - m.mark.t) / 3.5) + 0.2;
        s.position.copy(m.pos).setY(m.pos.y + m.hips + 0.3);
        s.scale.setScalar(0.9 + 0.15 * Math.sin(now * 8));
      }
    });
    return () => { off(); for (const s of sprites.values()) s.removeFromParent(); };
  },

  // ---- 8. The last of them down; the dead on the grass by their graves, their rings gone; her word, Abin Sur's name, her
  // hand; and in her flash they're gone
  async mpEnd(mp) {
    const { ui, director, audio, player } = this, c = mp.indigo, fc = mp.fc;
    this.takeControl();
    this.hud.show(false);
    await ui.fade(1, 0.6);
    fc.paused = true;
    // (each of them on the grass beside its own grave, still: they fell all over the park)
    mp.dead.forEach((z, i) => {
      const m = z.member;
      if (!m?.finished) return;
      const pl = mp.plots[z.plot], side = i % 2 ? 1 : -1, p = pl.centre.clone().add(V(0.2, 0, side * 0.95));
      m.place(p.setY(0.2 - m.hips), Math.PI / 2 + (side > 0 ? 0.15 : -0.15));
      m.restY = 0;
      m.lying = true;
      m.pivot.rotation.set(-1.45, 0, 0);
    });
    // (Hal by the graves, and her out of the battle, back to the story: before him)
    const hp = at(...END), yaw = Math.PI / 2 - 0.2;
    player.place(hp, yaw);
    player.animator.play(player.loco, 0.2);
    if (c?.member) {
      fc.drop(c.member);
      c.member = null;
      c.holder.add(c.rig.root);
      c.rig.root.position.set(0, -c.hips, 0);
      c.rig.root.rotation.set(0, 0, 0);
      c.mode = 'stand';
      c.anim.play(c.loco, 0.2);
    }
    const stand = hp.clone().add(V(Math.sin(yaw) * 2.0, 0, Math.cos(yaw) * 2.0));
    c.place(stand, yawTo(stand, hp));
    c.holder.visible = true;
    player.lookAt(this.headOf(c.rig), 0.6);
    c.anim.lookAt(this.headOf(player.rig), 0.6);
    // the graves, the dead on the grass by them; the candles still lit
    director.cut(at(15.6, -4.4, 2.3), at(22.3, -12, 0.3), 44);
    director.move(at(16.0, -4.9, 2.1), at(22.3, -12, 0.3), 6, ease.inOut, 42);
    await ui.fade(0, 1.0);
    this.ringSay('ringMp5');
    await wait(2.6);
    this.mpOver(player.rig, c.rig, 1);
    await this.mpSay(c, 'igMp4');
    this.mpOver(c.rig, player.rig, -1);
    await this.say('halMp12');
    this.mpOver(player.rig, c.rig, 1, 30);
    await this.mpSay(c, 'igMp5');
    // her hand out to him (the left: the staff's in her right)
    const sh = V(0, 0, 0), out = V(0, 0, 0);
    c.anim.reach('L', () => { c.rig.bonePosition('upperArm_L', sh); return out.copy(player.position).setY(sh.y - 0.25).sub(sh).setLength(0.52).add(sh); }, { pole: V(0.6, -1, -0.3), rate: 3 });
    this.mpOver(c.rig, player.rig, -1);
    await this.say('halMp13');
    this.ringSay('ringMp6');
    await wait(1.6);
    await this.say('halMp14');
    // his hand in hers, and the flash
    player.animator.reach('R', () => c.rig.bonePosition('hand_L', V(0, 0, 0)), { pole: V(-0.6, -1, -0.2), rate: 3 });
    await wait(1.0);
    director.cut(player.position.clone().add(V(4, 1.6, 3)), player.position.clone().lerp(c.holder.position, 0.5).setY(1.2), 44);
    await wait(0.6);
    const p = player.position.clone().lerp(c.holder.position, 0.5);
    this.mpBlink(mp, p, false).catch(console.warn);
    const hal = player.rig;
    hal.u.uDissolveOn.value = 1; hal.u.uDissolveSign.value = 1; hal.u.uEdgeColor.value.setRGB(0.9, 0.55, 3.0);
    await tween(0.55, (k) => (hal.u.uDissolve.value = -0.1 + 1.25 * k), ease.linear);
    // (kept dissolved, not hidden: the player's update shows his figure again; his ring with him, and his shadow, which its
    // shadow-only twin went on casting on the grass)
    this.ring.visible = false;
    for (const m of hal.meshes) (m.userData.twin ?? m).castShadow = false;
    player.animator.reach('R', null);
    // the park, empty but for them, and the candles
    director.cut(at(14.5, -3.0, 2.6), at(23, -12, 0.3), 48);
    director.move(at(13.5, -2.4, 3.2), at(23, -12, 0.3), 8, ease.inOut, 46);
    await wait(3.4);
    await ui.fade(1, 2.6);
    hal.u.uDissolveOn.value = 0; hal.u.uDissolve.value = 0; hal.u.uEdgeColor.value.setRGB(0.5, 4, 1.4);
    this.ring.visible = true;
    for (const m of hal.meshes) (m.userData.twin ?? m).castShadow = true;
    this.mpActive = false;
    this.ambience();
    void audio; void ui;
    // (on, in the dark, to Zamaron: story/Kept.js, which opens out of her flash)
  },
};

// The marker's card: the name, and a line under it
function cardTexture(name, line) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 160;
  const g = c.getContext('2d');
  g.fillStyle = '#f1ede4';
  g.fillRect(0, 0, 256, 160);
  g.fillStyle = '#2a2622';
  g.textAlign = 'center';
  g.font = '600 26px Georgia, serif';
  g.fillText(name, 128, 70);
  g.font = 'italic 17px Georgia, serif';
  g.fillText(line, 128, 104);
  g.fillRect(70, 84, 116, 1.5);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function graniteTexture() {
  return noiseTexture({ size: 512, base: '#3c3d42', light: '#6a6c74', dark: '#1c1d22', spots: 5000, spread: 3, alpha: 0.35, repeat: [1, 1], fine: 0.3 });
}
// The memorial's face: the night, and its thirty-one names in three columns, cut light into the dark stone
const NAMES = ['Ana Alvarez', 'Robert Ames', 'Marcus Bell', 'Teresa Brandt', 'Luis Cardenas', 'Grace Chen', 'Paul Delacroix', 'Miriam Doyle', 'Samuel Eze', 'Rosa Flores', 'Henry Gault', 'Nina Hartley', 'David Ibarra', 'Arthur Kemp', 'Jonah Kim', 'Sarah Lindqvist', 'Beatriz Lopes', 'Frank Lowry', 'Joan Mercer', 'Owen Nakamura', 'Lily Ortega', 'Thomas Pruitt', 'Daniel Reyes', 'Elena Ruiz', 'Marta Salas', 'Peter Sokol', 'Ruth Tanaka', 'Isaac Vance', 'Marisol Vega', 'Kevin Walsh', 'Alice Young'];
function memorialTexture() {
  const W = 1024, H = 534, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(0,0,0,0)';
  g.clearRect(0, 0, W, H);
  g.fillStyle = 'rgba(214,214,220,0.92)';
  g.textAlign = 'center';
  g.font = '600 40px Georgia, serif';
  g.fillText('THE NIGHT OF THE YELLOW SKY', W / 2, 70);
  g.font = 'italic 24px Georgia, serif';
  g.fillText('They did not see the morning. We will not forget them.', W / 2, 112);
  g.fillRect(W / 2 - 160, 132, 320, 2);
  g.font = '22px Georgia, serif';
  const cols = 3, per = Math.ceil(NAMES.length / cols);
  NAMES.forEach((n, i) => g.fillText(n, W * (0.2 + 0.3 * Math.floor(i / per)), 180 + (i % per) * 32));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
