import * as THREE from 'three';
import { wait, waitFor, tween, ease, onFrame, clamp, damp } from '../engine/Time.js';
import { RAPIER } from '../engine/Physics.js';
import { Cat, loadCat } from '../characters/Cat.js';
import { loadPeople, createPerson } from '../characters/People.js';
import { still, makePose, POSES } from '../characters/Poses.js';
import { Animator } from '../characters/Rig.js';
import { Locomotion } from '../characters/Mocap.js';
import { createRing } from '../characters/Characters.js';
import { redRing } from './Exile.js';
import { makeCar } from '../props/Car.js';
import { loadProps, prop } from '../props/Props.js';
import { Particles } from '../fx/Particles.js';
import { glowTexture } from '../fx/Textures.js';
import { FERRIS_PROPS, LOT, loadCity } from '../scenes/Ferris.js';
import { deckAt, onBridge, X as BRIDGE_X } from '../city/Bridge.js';
import { WATER_Y } from '../city/Terrain.js';

// Part Nine's cold open (`stray`): Dexter. The comics' (Final Crisis: Rage of the Red Lanterns): a stray blue cat
// named Dexter by the woman in Brooklyn who took him in, put out on the street when she was killed in a break-in, is
// caught by two thugs and thrown off a bridge in a sack; the red ring reaches him before he hits the water, and he
// kills them. Ours: Coast City, the alley behind Hal's block at twenty to two in the morning, played as the cat (the
// bins, the cart, a man at the back of a station wagon with a tin of fish); the trash bag; the Bay Bridge's main span;
// the ring out of the night sky over the bay; what he does to them left in the dark; his name on the screen, then the
// part's. The user's go for a cold open, 2026-11-28.
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const yawTo = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
export const STRAY_PROPS = ['trashbag', 'tuna'];
const PEOPLE = ['male-adult-04', 'male-adult-18'];
// the west alley behind Hal's block (city/HalsBlock.js ALLEYS.hals: z -26 to -199 of the block's frame, the next lots'
// wall at x -34, the bins at x -33, the cart at -31.8, -104, a dumpster at -32.4, -66): the cat starts by the bins at
// -122 and the wagon waits at the north end, nose to the street, its tailgate to him
const Z = (z) => LOT.z + z;
const CAT_AT = V(-31.0, 0, Z(-123.6)), CAT_YAW = 0.15;
const WAGON_AT = V(-29.3, 0, Z(-79)), WAGON_YAW = 0;
const CAN_AT = V(-29.5, 0, Z(-83.1));
const THUG1_AT = V(-29.15, 0, Z(-82.55)), THUG2_AT = V(-27.4, 0, Z(-80.2));
const SNIFFS = [
  { at: V(-32.35, 0, Z(-122.6)), key: 'dexSniff1', label: 'Sniff the bins' },
  { at: V(-31.4, 0, Z(-104.6)), key: 'dexSniff2', label: 'Sniff the cart' },
];
// the alley's ends while he's in it (no further: the story's down it)
const PEN = { z0: Z(-133), z1: Z(-76), x0: -33.6, x1: -25.6 };
// the Bay Bridge's main span (city/Bridge.js: the deck 26 m up at its middle, its east railing at x 16.7): the wagon
// stopped in the southbound lane, the two at the railing
const SPAN = Z(-1371);
const BX = (dx) => BRIDGE_X + dx;
const DECK = () => deckAt(SPAN - LOT.z);
const BR_WAGON = () => V(BX(6.6), DECK(), SPAN + 1.5);
const BR_THUG2 = () => V(BX(10.05), DECK() + 0.15, SPAN - 1.2);
const BR_THUG1 = () => V(BX(9.3), DECK() + 0.15, SPAN + 0.6);
// the thugs' poses (Poses.js: aL/aR an arm's way in the chest's frame, +x his left, +z ahead)
const CROUCH = makePose({ hy: -0.52, sx: 0.5, cx: 0.22, nx: 0.12, lLx: -1.55, kL: 2.25, lRx: -1.2, kR: 2.35, fL: -0.55, fR: -0.35, aR: [-0.15, -0.55, 0.82], eR: 0.25, tR: -1.2, aL: [0.35, -0.75, 0.55], eL: 0.9 });
const LEAN = makePose({ sx: -0.04, cx: -0.02, ky: -0.15, lLx: 0.05, lRx: -0.12, kR: 0.18, aL: [0.4, -0.9, -0.15], eL: 0.3, aR: [-0.25, -0.85, -0.35], eR: 0.7 });
const STOOP = makePose({ hy: -0.3, sx: 0.75, cx: 0.35, nx: -0.15, lLx: -0.65, kL: 0.95, lRx: -0.15, kR: 0.55, aL: [0.15, -0.55, 0.85], eL: 0.25, aR: [-0.15, -0.55, 0.85], eR: 0.25 });
const CARRY = makePose({ sx: 0.06, cx: -0.04, aL: [0.12, -0.35, 0.92], eL: 1.15, aR: [-0.12, -0.35, 0.92], eR: 1.15 });
const HOLD_OUT = makePose({ sx: 0.02, cy: 0.12, aR: [-0.12, 0.05, 1], eR: 0.12, aL: [0.3, -0.9, 0.25], eL: 0.4 });
const WIND = makePose({ sx: -0.08, cy: 0.55, hry: 0.2, aR: [-0.65, -0.35, -0.45], eR: 0.35, aL: [0.25, -0.6, 0.75], eL: 0.7, lRx: 0.2, lLx: -0.15 });
const THROW = makePose({ sx: 0.22, cy: -0.35, hry: -0.1, aR: [-0.15, 0.55, 0.82], eR: 0.15, aL: [0.4, -0.5, 0.6], eL: 0.6, lLx: -0.35, kL: 0.3, lRx: 0.25 });
const STARTLE = makePose({ sx: -0.12, cx: -0.08, nx: -0.1, aL: [0.45, -0.25, 0.75], eL: 1.1, aR: [-0.45, -0.25, 0.75], eR: 1.1, lLx: 0.2, kL: 0.15, lRx: -0.1 });
const FEND = makePose({ hy: -0.08, sx: -0.18, cx: -0.12, nx: -0.15, ky: 0.3, aL: [0.35, 0.35, 0.85], eL: 1.4, aR: [-0.3, 0.45, 0.8], eR: 1.5, lLx: 0.35, kL: 0.35, lRx: -0.2, kR: 0.1 });

export const StrayChapter = {
  // ---- the set: the city (Coast City's own, at night), the cat, the two men, their wagon, the bag, the tin, the ring
  async buildStray(stage) {
    stage('props', 0);
    await loadCity([...FERRIS_PROPS, ...STRAY_PROPS], (k) => stage('props', k * 0.85));
    const [cat, people] = await Promise.all([loadCat(), loadPeople(PEOPLE).catch(() => [])]);
    stage('props', 1);
    stage('city', 0);
    if (!this.ferrisScene?.city) await this.setupFerrisAsync();
    const f = this.ferrisScene;
    // (the bridge's main span and the bay round it made before the cut to it: the streamed city fills near the camera)
    if (f.city?.fill) {
      const { sliced } = await import('../engine/Slice.js');
      await sliced(f.city.fill(BX(0), SPAN - LOT.z + 700, 520), 24, { key: 'fill_span', expect: 600, onProgress: (k) => stage('city', 0.5 + 0.4 * k) });
    }
    this.strayFor(cat, people);
    stage('city', 1);
    await this.warmUp(f.scene, () => { this.pierLamps('night'); return () => {}; }, [f.scene], (k) => stage('shaders', k), { near: CAT_AT, radius: 300 });
  },

  strayFor(catGltf, people = []) {
    if (this.st) return this.st;
    const f = this.ferrisScene, { engine } = this;
    f.roadGround?.();
    const cat = new Cat(catGltf);
    f.scene.add(cat.root);
    cat.root.visible = false;
    // his ring, for later: on his tail (Exile.js's red), its light
    const ring = redRing(createRing());
    ring.scale.setScalar(1.45);
    ring.visible = false;
    cat.bones.tail2.add(ring);
    {
      const a = cat.rest.tail2.at, b = cat.rest.tail3.at, dir = b.clone().sub(a).normalize();
      ring.position.copy(dir).multiplyScalar(a.distanceTo(b) * 0.25);
      ring.quaternion.setFromUnitVectors(V(0, 0, 1), dir);
    }
    // the men: Rocketbox's, on the mocap
    const men = people.map((gl, i) => {
      if (!gl) return null;
      const person = createPerson(gl, { seed: 71 + i * 13 }), rig = person.rig;
      rig.root.visible = false;
      f.scene.add(rig.root);
      const anim = new Animator(rig), loco = new Locomotion(this.mocap);
      loco.scale = rig.hipsHeight / this.mocap.hipsHeight;
      anim.play(still(POSES.stand), 0);
      anim.feet.ground = (x, z) => this.stGround(x, z);
      return { rig, anim, loco, person };
    });
    // the wagon: Sialia's, dark green, dusty; a box for it to be solid in the alley
    const wagon = makeCar('sialia', { paint: 0x2f3b2c, dust: 0.75 });
    wagon.visible = false;
    // (idling: its lamps lit, the lenses Smash knows by their materials' names: red behind, warm in front)
    wagon.updateMatrixWorld(true);
    wagon.traverse((m) => {
      if (!m.isMesh || !/light|lamp/i.test(m.material?.name ?? '')) return;
      const back = wagon.worldToLocal(m.getWorldPosition(V(0, 0, 0))).z < 0;
      m.material = m.material.clone();
      m.material.emissive = back ? new THREE.Color(1, 0.06, 0.03) : new THREE.Color(1, 0.9, 0.72);
      m.material.emissiveIntensity = back ? 1.5 : 1.1;
    });
    f.scene.add(wagon);
    // the tin of fish on the alley's concrete, opened; the bag
    const can = prop('tuna');
    can.visible = false;
    f.scene.add(can);
    const bag = prop('trashbag');
    bag.visible = false;
    bag.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.material.roughness = Math.max(0.35, m.material.roughness); } });
    f.scene.add(bag);
    // a light over a back door down the alley, the wagon's tail lights, and the ring's red: in the city's lamp pool
    const mk = (at) => { const o = new THREE.Object3D(); o.position.copy(at); f.scene.add(o); return o; };
    const backDoor = f.lamps.add(mk(V(-26.2, 3.1, Z(-96.5))), { color: 0xffc98a, power: 0, reach: 16 });
    // two lamps on the alley's power poles (HalsBlock.js: a pole every 23.82 m from z -36, at x -34.9 on this side),
    // sodium, each a glow where its head is
    const poleLamps = [Z(-107.6), Z(-83.8)].map((z) => {
      const at = V(-34.3, 6.6, z);
      const src = f.lamps.add(mk(at), { color: 0xffb05a, power: 0, reach: 24 });
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,236,200,1)', 'rgba(255,160,70,0.35)'), color: new THREE.Color(1.3, 0.85, 0.45), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: true }));
      halo.position.copy(at);
      halo.scale.setScalar(1.3);
      halo.visible = false;
      f.scene.add(halo);
      return { src, halo };
    });
    const tail = f.lamps.add(mk(V(0, 0, 0)), { color: 0xff3018, power: 0, reach: 6 });
    const redMk = mk(V(0, -100, 0));
    const red = f.lamps.add(redMk, { color: 0xff2410, power: 0, reach: 40 });
    // the ring's light on its way, a trail; the bag's shreds; the blood
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,240,230,1)', 'rgba(255,40,20,0.4)'), color: new THREE.Color(2.2, 0.35, 0.2), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    glow.visible = false;
    f.scene.add(glow);
    const trail = new Particles(900, { drag: 0.6 });
    const bits = new Particles(260, { additive: false, gravity: -9, drag: 1.2 });
    f.scene.add(trail.points, bits.points);
    const st = (this.st = { f, cat, ring, men, wagon, can, bag, backDoor, poleLamps, tail, red, redMk, glow, trail, bits, phase: 'off', sniffed: new Set() });
    f.updaters.push((dt, t) => {
      if (!this.stActive) return;
      cat.update(dt);
      for (const m of men) if (m?.rig.root.visible) m.anim.update(dt);
      trail.update(dt, t, engine.camera, engine.renderer);
      bits.update(dt, t, engine.camera, engine.renderer);
      if (st.bagHeld) this.stBagInHands(st);
      // (its lamp over him, not in him: at his body the coat went salmon)
      if (st.glowOnRing) { st.ring.getWorldPosition(st.glow.position); st.redMk.position.set(cat.position.x, cat.position.y + 2.4, cat.position.z); }
    });
    return st;
  },

  // the floor under a point (the fixed colliders: the alley's ground, the pavements, the bridge's deck)
  stGround(x, z) {
    const st = this.st, f = this.ferrisScene;
    if (st?.onDeck) return onBridge(x, z - LOT.z) || DECK();
    const from = { x, y: (st?.probeY ?? 0) + 1.2, z };
    const hit = f.physics.world.castRay(new RAPIER.Ray(from, { x: 0, y: -1, z: 0 }), 3, true, undefined, undefined, st?.catCollider, undefined, (c) => !c.isSensor() && !c.parent()?.isDynamic());
    return hit ? from.y - (hit.timeOfImpact ?? hit.toi) : f.groundAt(x, z);
  },

  // ---- the chapter
  async stray() {
    const { ui } = this;
    this.takeControl();
    ui.objective(null);
    if (!this.st) {
      ui.loadStart('Part Nine · Dexter', [['props', 'Loading Coast City', 3], ['city', 'Building the city', 4], ['shaders', 'Getting the light right', 3]]);
      await this.buildStray((k, x) => ui.loadStage(k, x));
    }
    const st = this.st;
    await this.stAlley(st);
    await this.stPlay(st);
    await this.stGrab(st);
    await this.stBridge(st);
    await this.stRing(st);
    await this.stDark(st);
    await this.stLeave(st);
  },

  // The alley at twenty to two: the city at night, Hal nowhere in it, the cat by the bins.
  async stAlley(st) {
    const { ui, audio, director, player } = this, f = st.f, cat = st.cat;
    this.show(f);
    this.world = 'earth';
    this.stActive = true;
    this.playerActive = false;
    player.object.visible = false;
    this.pierSet('night');
    f.focus(CAT_AT);
    f.follow = () => cat.position; // (the sun's shadow box round him)
    ui.clock(this.save.info('stray').clock);
    this.hud.show(false);
    this.ambience(audio.wind(0.035), audio.traffic(0.004), audio.pad([65.4, 98, 130.8], 0.018, { cutoff: 420 }));
    st.backDoor.power = 7;
    for (const l of st.poleLamps) { l.src.power = 16; l.halo.visible = true; }
    // (the night a little brighter than the city's own, moonlit, for a cat seen from a cat's height in an alley; and a
    // little of the moon in his fur: from behind him, lit from ahead, he was a cat-shaped hole)
    this.stNight(f, true);
    // (his coat's cobalt is bright enough to carry a little more than this: it glowed neon)
    if (cat.fur) { cat.fur.emissive.setRGB(0.035, 0.035, 0.04); cat.fur.emissiveMap = cat.fur.map; cat.fur.needsUpdate = true; }
    // the wagon at the alley's north end, idling, its tail lights on; the two by it
    const w = st.wagon;
    w.position.copy(WAGON_AT);
    w.rotation.y = WAGON_YAW;
    w.visible = true;
    st.wagonBox = f.physics.fixedBox(V(WAGON_AT.x, 0.75, WAGON_AT.z), V(0.95, 0.75, 2.3), new THREE.Quaternion());
    st.tail.at.position.copy(WAGON_AT).add(V(0, 0.8, -2.35));
    st.tail.power = 1.6;
    st.can.position.copy(CAN_AT);
    st.can.position.y = this.stGround(CAN_AT.x, CAN_AT.z) + 0.001;
    st.can.visible = true;
    const [m1, m2] = st.men;
    if (m1) { m1.rig.root.position.copy(THUG1_AT); m1.rig.root.rotation.y = Math.PI; m1.rig.root.visible = true; m1.anim.play(still(CROUCH, 0.7), 0); }
    if (m2) { m2.rig.root.position.copy(THUG2_AT); m2.rig.root.rotation.y = -Math.PI * 0.62; m2.rig.root.visible = true; m2.anim.play(still(LEAN, 0.6), 0); }
    // the cat, sat by the bins, looking up the alley
    st.probeY = 0;
    cat.ground = (x, z) => this.stGround(x, z);
    cat.place(V(CAT_AT.x, this.stGround(CAT_AT.x, CAT_AT.z), CAT_AT.z), CAT_YAW);
    cat.root.visible = true;
    cat.want.sit = 1; cat.pose.sit = 1;
    cat.look = V(-29.5, 0.6, Z(-96));
    for (let i = 0; i < 30; i++) cat.update(1 / 30);
    this.stBody(st);
    // in on him low, the bins' lids over him, the alley going off into the dark beyond
    const c = cat.position;
    director.cut(c.clone().add(V(0.75, 0.16, 0.55)), c.clone().add(V(0, 0.2, 0)), 46);
    director.move(c.clone().add(V(0.6, 0.22, 0.7)), c.clone().add(V(0, 0.22, 0.05)), 6, ease.inOut, 40);
    await ui.fade(0, 2.4);
    await wait(0.6);
    audio.mew('mew', 0.07);
    await wait(0.9);
    await this.say('dexTh1');
    await wait(0.4);
    // round behind him for the player
    st.camYaw = cat.heading + Math.PI;
    st.camPitch = 0.22;
    await director.move(this.stCamPose(st).pos, this.stCamPose(st).look, 1.6, ease.inOut, 55);
  },

  // the city's night (Ferris.night()) with more of the moon in it: a cool fill and the exposure up a little
  stNight(f, on) {
    const s = f.scene;
    if (on) {
      this.stLight ??= { hemi: f.hemi.intensity, hc: f.hemi.color.clone(), exposure: s.userData.exposure };
      f.hemi.color.set(0x7d8db0);
      f.hemi.intensity = Math.max(this.stLight.hemi, 0.85);
      s.userData.exposure = Math.max(this.stLight.exposure ?? 1, 1.22);
    } else if (this.stLight) {
      f.hemi.intensity = this.stLight.hemi;
      f.hemi.color.copy(this.stLight.hc);
      s.userData.exposure = this.stLight.exposure;
      this.stLight = null;
    }
    this.engine.renderer.toneMappingExposure = s.userData.exposure ?? 1; // (show() sets it from the scene; this is after)
  },

  // His body in the city's physics while he's played: a ball under his chest on a character controller
  stBody(st) {
    if (st.catBody) return;
    const f = st.f, world = f.physics.world, p = st.cat.position, R = 0.11;
    st.catR = R;
    st.catBody = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(p.x, p.y + R + 0.02, p.z));
    st.catCollider = world.createCollider(RAPIER.ColliderDesc.ball(R), st.catBody);
    st.kcc = world.createCharacterController(0.01);
    st.kcc.enableAutostep(0.16, 0.06, false);
    st.kcc.enableSnapToGround(0.2);
    st.kcc.setSlideEnabled(true);
    // (a ball as small as the kerb meets its edge at 49 degrees: at the default 45 that's a wall, and he stuck at the 11 cm
    // slab across the alley, sliding back off it)
    st.kcc.setMaxSlopeClimbAngle(1.0);
    st.vy = 0;
    // the alley's ends, while he's in it
    st.pen = [
      f.physics.fixedBox(V((PEN.x0 + PEN.x1) / 2, 1, PEN.z0), V((PEN.x1 - PEN.x0) / 2, 1, 0.2), new THREE.Quaternion()),
      f.physics.fixedBox(V((PEN.x0 + PEN.x1) / 2, 1, PEN.z1), V((PEN.x1 - PEN.x0) / 2, 1, 0.2), new THREE.Quaternion()),
    ];
  },
  stBodyOff(st) {
    const world = st.f.physics.world;
    if (st.catBody) { world.removeRigidBody(st.catBody); world.removeCharacterController(st.kcc); st.catBody = st.catCollider = st.kcc = null; }
    for (const b of st.pen ?? []) world.removeRigidBody(b);
    st.pen = null;
  },

  // where the camera rides behind him: low, a metre and a bit back, pulled in by what's behind it
  stCamPose(st, out = { pos: V(0, 0, 0), look: V(0, 0, 0) }) {
    const c = st.cat.position, pivot = V(c.x, c.y + 0.3, c.z);
    const cp = Math.cos(st.camPitch), dir = V(Math.sin(st.camYaw) * cp, Math.sin(st.camPitch), Math.cos(st.camYaw) * cp);
    let dist = 1.25;
    const hit = st.f.physics.world.castRay(new RAPIER.Ray(pivot, dir), dist + 0.15, true, undefined, undefined, st.catCollider, undefined, (col) => !col.isSensor() && !col.parent()?.isDynamic());
    if (hit) dist = Math.max(0.3, (hit.timeOfImpact ?? hit.toi) - 0.12);
    st.camDist = st.camDist === undefined || dist < st.camDist ? dist : damp(st.camDist, dist, 3, 1 / 60);
    out.pos.copy(pivot).addScaledVector(dir, st.camDist);
    out.look.copy(pivot).addScaledVector(dir, -1.2);
    return out;
  },

  // Played: WASD about the camera, Shift to run, the mouse to look; E at what can be sniffed. Up the alley to the man
  // with the tin.
  async stPlay(st) {
    const { ui, input, director, audio } = this, cat = st.cat;
    cat.want.sit = 0;
    cat.look = null;
    st.phase = 'play';
    const keys = ui.powerKeys;
    ui.powerKeys = '';
    ui.cinematic(false);
    input.setLook(true);
    ui.controls(true);
    ui.objective('Find something to eat');
    const pose = { pos: V(0, 0, 0), look: V(0, 0, 0) };
    let idleLook = 0, called = 0, seen = false, sniffing = false, t = 0, focus = null;
    const SPEED = { walk: 1.05, run: 3.5 };
    const p = V(0, 0, 0);
    const done = new Promise((resolve) => {
      const stop = onFrame((dt) => {
        if (dt <= 0 || st.phase !== 'play') return;
        t += dt;
        // the camera: the mouse turns it; left alone while he walks, it swings round behind him
        const lx = input.look.dx, ly = input.look.dy;
        if (lx || ly) idleLook = 0; else idleLook += dt;
        st.camYaw -= lx * 0.0026;
        st.camPitch = clamp(st.camPitch + ly * 0.002, -0.15, 0.95);
        // where he's sent, about the camera
        const ax = sniffing ? { x: 0, z: 0 } : input.moveAxis(), run = input.down('ShiftLeft') || input.down('ShiftRight');
        const fwd = V(-Math.sin(st.camYaw), 0, -Math.cos(st.camYaw)), right = V(-fwd.z, 0, fwd.x);
        const wish = fwd.multiplyScalar(ax.z).addScaledVector(right, ax.x);
        const want = wish.lengthSq() > 0 ? wish.normalize().multiplyScalar(run ? SPEED.run : SPEED.walk) : wish;
        const v = cat.vel, k = 1 - Math.exp(-dt * (want.lengthSq() > v.lengthSq() ? 4 : 7));
        v.x += (want.x - v.x) * k; v.z += (want.z - v.z) * k;
        const sp = Math.hypot(v.x, v.z);
        if (sp > 0.05) {
          const h = Math.atan2(v.x, v.z), dh = Math.atan2(Math.sin(h - cat.heading), Math.cos(h - cat.heading));
          cat.heading += clamp(dh, -dt * 5.5, dt * 5.5);
          // (he turns before he goes: his speed only along where he faces)
          const along = Math.cos(dh);
          if (along < 0.3) { v.x *= 0.85; v.z *= 0.85; }
          if (idleLook > 1.2) st.camYaw += Math.atan2(Math.sin(cat.heading + Math.PI - st.camYaw), Math.cos(cat.heading + Math.PI - st.camYaw)) * Math.min(1, dt * 1.2);
        }
        // the controller: the ball under him moved, the wall in front of his head stopping him short of it
        const body = st.catBody, cur = body.translation();
        st.vy = Math.max(-12, st.vy - 9.8 * dt);
        let mx = v.x * dt, mz = v.z * dt;
        if (sp > 0.05) {
          const hit = st.f.physics.world.castRay(new RAPIER.Ray({ x: cur.x, y: cur.y + 0.05, z: cur.z }, { x: Math.sin(cat.heading), y: 0, z: Math.cos(cat.heading) }), 0.34, true, undefined, undefined, st.catCollider, undefined, (c) => !c.isSensor());
          if (hit && (hit.timeOfImpact ?? hit.toi) < 0.3) { const s = Math.max(0, ((hit.timeOfImpact ?? hit.toi) - 0.22) / 0.08); mx *= s; mz *= s; }
        }
        const solid = (c) => !c.isSensor();
        st.kcc.computeColliderMovement(st.catCollider, { x: mx, y: st.vy * dt, z: mz }, undefined, undefined, solid);
        let m = st.kcc.computedMovement(), grounded = st.kcc.computedGrounded();
        // (a kerb: Rapier's autostep climbs only from a stride of 3 cm or more, and a walking cat's frame is under 2 at
        // 60 fps; held at one by the slow-down below, he stood at the alley's kerb for good. A blocked step is tried again
        // at 4 cm, and taken if it climbs)
        const ask = Math.hypot(mx, mz);
        if (grounded && ask > 1e-4 && ask < 0.04 && Math.hypot(m.x, m.z) < ask * 0.5) {
          const s = 0.04 / ask;
          st.kcc.computeColliderMovement(st.catCollider, { x: mx * s, y: 0, z: mz * s }, undefined, undefined, solid);
          const up = st.kcc.computedMovement();
          if (up.y > 0.03 && Math.hypot(up.x, up.z) > ask) { m = up; grounded = st.kcc.computedGrounded(); }
        }
        if (grounded) st.vy = 0;
        const next = { x: cur.x + m.x, y: cur.y + m.y, z: cur.z + m.z };
        body.setNextKinematicTranslation(next);
        // (his speed what he managed: walking into a wall, his legs slow with him)
        const got = Math.hypot(m.x, m.z) / Math.max(dt, 1e-4);
        if (got < sp * 0.6) { v.x *= 0.8; v.z *= 0.8; }
        cat.root.position.set(next.x, next.y - st.catR - 0.02, next.z);
        st.probeY = cat.root.position.y;
        // the camera behind him
        this.stCamPose(st, pose);
        director.pos.copy(pose.pos);
        director.look.copy(pose.look);
        director.fov = 55;
        // what's near to sniff (he must be on his feet and not busy)
        p.copy(cat.position);
        const near = SNIFFS.find((s) => !st.sniffed.has(s.key) && Math.hypot(p.x - s.at.x, p.z - s.at.z) < 0.85);
        if (near !== focus) { focus = near; ui.prompt(near ? 'E' : null, near?.label); }
        if (near && !sniffing && input.hit('KeyE')) {
          sniffing = true;
          ui.prompt();
          focus = null;
          st.sniffed.add(near.key);
          this.stSniff(st, near).then(() => { sniffing = false; });
        }
        // the man's voice down the alley, once he's started up it; what he sees
        const toCan = Math.hypot(p.x - CAN_AT.x, p.z - CAN_AT.z);
        if (!called && (p.z > Z(-112) || t > 24)) { called = 1; this.stCall(st); }
        if (called === 1 && t > 42 && toCan > 9) { called = 2; this.stCall(st); }
        if (!seen && toCan < 9) { seen = true; this.stBark(st, 'dexTh2'); ui.objective(null); }
        // at the tin
        if (toCan < 0.5) { stop(); resolve(); }
      });
    });
    await done;
    st.phase = 'grab';
    ui.prompt();
    ui.controls(false);
    ui.powerKeys = keys;
    input.setLook(false);
    ui.cinematic(true);
    cat.vel.set(0, 0, 0);
    audio.mew?.('mew', 0.05);
  },

  // a sniff at the bins or the cart: his nose down to it, a thought
  async stSniff(st, s) {
    const cat = st.cat;
    cat.vel.set(0, 0, 0);
    cat.heading = yawTo(cat.position, s.at);
    cat.want.eat = 0.6;
    cat.look = s.at.clone().add(V(0, 0.3, 0));
    await wait(0.9);
    this.stBark(st, s.key);
    await wait(1.4);
    cat.want.eat = 0;
    cat.look = null;
  },

  // a line while he's played, after any still being said (his thoughts and the man's calls never over each other)
  stBark(st, key, rig = null) {
    st.talk = (st.talk ?? Promise.resolve()).then(async () => {
      this.speakingRig = rig;
      await this.bark(key);
      if (this.speakingRig === rig) this.speakingRig = null;
    });
    return st.talk;
  },
  // the man by the wagon, calling, the tin held out
  stCall(st) { this.stBark(st, 'thugCall', st.men[0]?.rig ?? null); },

  // He eats; the other comes round behind him with the bag.
  async stGrab(st) {
    const { director, audio, ui } = this, cat = st.cat, [m1, m2] = st.men;
    await st.talk; // (a thought or a call still going: finished first)
    // (his nose to the tin: his middle a head's length short of it)
    cat.heading = yawTo(cat.position, CAN_AT);
    {
      const from = cat.position.clone(), to = CAN_AT.clone().addScaledVector(V(Math.sin(cat.heading), 0, Math.cos(cat.heading)), -0.24);
      to.y = this.stGround(to.x, to.z);
      const dv = to.clone().sub(from);
      await tween(0.45, (k) => { cat.vel.copy(dv).multiplyScalar(k < 1 ? 1 / 0.45 : 0); }, ease.linear);
      cat.vel.set(0, 0, 0);
      cat.root.position.copy(to);
    }
    cat.want.eat = 1;
    cat.want.crouch = 1;
    cat.look = CAN_AT.clone().add(V(0, 0.05, 0));
    // low at his face, the tin, the man's knee over him
    const c = cat.position.clone();
    const side = V(Math.cos(cat.heading), 0, -Math.sin(cat.heading));
    const fw = V(Math.sin(cat.heading), 0, Math.cos(cat.heading));
    director.cut(c.clone().addScaledVector(side, 0.6).add(V(0, 0.13, 0)).addScaledVector(fw, 0.32), c.clone().add(V(0, 0.1, 0)).addScaledVector(fw, 0.26), 42);
    director.move(c.clone().addScaledVector(side, 0.46).add(V(0, 0.11, 0)).addScaledVector(fw, 0.36), c.clone().add(V(0, 0.09, 0)).addScaledVector(fw, 0.27), 6, ease.inOut, 36);
    if (m1) m1.anim.lookAt(() => cat.position.clone().add(V(0, 0.2, 0)), 0.6);
    this.speakingRig = m1?.rig ?? null;
    await this.say('thugEat');
    this.speakingRig = null;
    // the other one, round the wagon's back and behind him (walked: the mocap's)
    if (m2) {
      const from = m2.rig.root.position.clone(), to = cat.position.clone().add(V(0.55, 0, -0.75));
      m2.anim.play(m2.loco, 0.3);
      await this.stWalk(m2, from, to, 1.1);
      m2.rig.root.rotation.y = yawTo(to, cat.position);
      m2.anim.play(still(STOOP, 0.3), 0.35);
    }
    // the bag comes down over him
    const bag = st.bag;
    bag.visible = true;
    const top = cat.position.clone().add(V(0, 0.9, 0)), down = cat.position.clone().add(V(0, 0.04, 0));
    bag.position.copy(top);
    bag.rotation.set(Math.PI, 0, 0);
    director.cut(c.clone().add(V(1.4, 0.65, 0.9)), c.clone().add(V(0, 0.25, 0)), 44);
    await wait(0.25);
    audio.hiss(0.6, 0.18);
    await tween(0.32, (k) => bag.position.lerpVectors(top, down, k), ease.in);
    cat.root.visible = false;
    bag.rotation.set(0, 0, 0);
    bag.position.copy(cat.position);
    audio.mew('yowl', 0.12);
    // (wider, from the alley's middle at a man's knee: the bag fighting, the one over it, the other getting up)
    director.cut(c.clone().add(V(2.3, 1.05, -1.6)), c.clone().add(V(0.2, 0.55, 0.3)), 46);
    if (m1) m1.anim.play(still(POSES.stand, 0.6), 0.8);
    this.stWriggle(st, 2.2);
    this.speakingRig = m2?.rig ?? null;
    await this.say('thugGrab');
    this.speakingRig = m1?.rig ?? null;
    await this.say('thugBag');
    this.speakingRig = null;
    // the bag up off the ground in his hands; the wagon's door; away up the alley
    if (m2) { m2.anim.play(still(CARRY, 0.4), 0.35); st.bagHeld = m2; }
    audio.mew('yowl', 0.08, 0.4);
    await wait(1.2);
    await ui.fade(1, 0.9);
    audio.door?.();
    st.bagHeld = null;
    bag.visible = false;
    st.can.visible = false;
    this.stBodyOff(st);
    await wait(0.8);
  },

  // a man walked between two points at a pace, the mocap's walk advanced by the distance
  stWalk(m, from, to, speed) {
    const root = m.rig.root, loco = m.loco, d = from.distanceTo(to);
    root.rotation.y = yawTo(from, to);
    loco.speed = speed;
    return tween(Math.max(0.4, d / speed), (k) => { root.position.lerpVectors(from, to, k); root.position.y = this.stGround(root.position.x, root.position.z); }, ease.linear).then(() => { loco.speed = 0; });
  },

  // the bag fighting what's in it
  stWriggle(st, secs) {
    const bag = st.bag, base = bag.scale.clone();
    let t = 0;
    const stop = onFrame((dt) => {
      t += dt;
      const k = Math.max(0, 1 - t / secs), w = Math.sin(t * 23) * 0.06 * k + Math.sin(t * 37) * 0.04 * k;
      bag.scale.set(base.x * (1 + w), base.y * (1 - w * 0.6), base.z * (1 - w));
      bag.rotation.z = Math.sin(t * 17) * 0.08 * k;
      if (t >= secs) { bag.scale.copy(base); stop(); }
    });
  },

  // the bag held by its neck in a man's hands (between his palms, or hanging from the right)
  stBagInHands(st) {
    const m = st.bagHeld, rig = m.rig, a = rig.bonePosition('hand_L', V(0, 0, 0)), b = rig.bonePosition('hand_R', V(0, 0, 0));
    const at = st.bagOne ? b : a.lerp(b, 0.5);
    st.bag.position.copy(at).add(V(0, st.bagOne ? -0.5 : -0.3, 0));
    st.bag.rotation.y = rig.root.rotation.y;
  },

  // The Bay Bridge's main span, twenty minutes on: the wagon at the kerb, the two at the railing.
  async stBridge(st) {
    const { ui, director, audio } = this, f = st.f, [m1, m2] = st.men, w = st.wagon;
    ui.clock('BAY BRIDGE · 2:02 AM');
    st.onDeck = true;
    f.focus(BR_WAGON());
    f.follow = () => BR_WAGON();
    this.ambience(audio.wind(0.09), audio.water?.(0.04), audio.pad([55, 82.4, 110], 0.02, { cutoff: 380 }));
    st.backDoor.power = 0;
    for (const l of st.poleLamps) { l.src.power = 0; l.halo.visible = false; }
    if (st.wagonBox) { f.physics.world.removeRigidBody(st.wagonBox); st.wagonBox = null; }
    w.position.copy(BR_WAGON());
    w.rotation.y = Math.PI;
    st.tail.at.position.copy(BR_WAGON()).add(V(0, 0.8, 2.35));
    st.tail.power = 1.6;
    if (m1) { m1.rig.root.position.copy(BR_THUG1()); m1.rig.root.rotation.y = Math.PI / 2 - 0.5; m1.anim.play(still(POSES.stand, 0.6), 0); m1.anim.lookAt(null); }
    if (m2) { m2.rig.root.position.copy(BR_THUG2()); m2.rig.root.rotation.y = Math.PI / 2; m2.anim.play(still(HOLD_OUT, 0.7), 0); }
    st.bag.visible = true;
    st.bagHeld = m2; st.bagOne = true;
    this.stWriggle(st, 1.6);
    // behind them on the road, the railing and the bay's dark beyond it, the city's lights across the water
    const d = DECK();
    // from out over the water beyond the railing: their faces in the deck's lamps, the stays and the wagon behind them
    director.cut(V(BX(13.4), d + 1.95, SPAN - 3.3), V(BX(9.7), d + 1.5, SPAN - 0.3), 42);
    director.move(V(BX(12.9), d + 1.9, SPAN - 2.6), V(BX(9.7), d + 1.52, SPAN - 0.4), 7, ease.inOut, 38);
    await ui.fade(0, 1.6);
    this.speakingRig = m2?.rig ?? null;
    await this.say('thugBr1');
    this.speakingRig = m1?.rig ?? null;
    await this.say('thugBr2');
    // the swing: back, and over
    if (m2) {
      director.cut(V(BX(9.0), d + 1.3, SPAN - 3.6), V(BX(10.6), d + 1.3, SPAN - 0.9), 40);
      this.speakingRig = m2.rig;
      this.say('thugBr3').finally(() => { this.speakingRig = null; });
      m2.anim.play(still(WIND, 0.2), 0.45);
      await wait(0.7);
      m2.anim.play(still(THROW, 0.2), 0.18);
      await wait(0.16);
    }
    st.bagHeld = null;
    st.bagOne = false;
  },

  // The fall, the ring out of the sky over the bay, the bag torn open in its light, and him in it.
  async stRing(st) {
    const { director, audio, engine } = this, cat = st.cat, bag = st.bag, d = DECK();
    // the bag's arc: out over the railing and down toward the water
    const p = bag.position.clone(), v = V(2.4, 2.2, 0.3), g = 9.8;
    const fall = { p, v, on: true };
    const stopFall = onFrame((dt) => {
      if (!fall.on || dt <= 0) return;
      fall.v.y -= g * dt;
      fall.p.addScaledVector(fall.v, dt);
      bag.position.copy(fall.p);
      bag.rotation.x += dt * 2.2; bag.rotation.z += dt * 1.4;
    });
    // over the railing, down at it going
    director.cut(V(BX(11.4), d + 1.2, SPAN + 1.6), V(BX(15.5), WATER_Y + 1, SPAN - 3.5), 54);
    await wait(0.6);
    // from out over the water below: it falls past, the deck's lights above
    director.cut(V(BX(30), d - 15, SPAN - 24), V(BX(13.2), d - 8, SPAN + 0.5), 46);
    const fallLine = this.bark('dexFall');
    // the ring: a red star out of the sky over the bay, falling faster than he does
    const sky = V(BX(-50), d + 170, SPAN + 110); // (out of the sky over the city, the way the camera looks)
    st.glow.visible = true;
    st.glow.material.opacity = 1;
    st.glow.position.copy(sky);
    st.glow.scale.setScalar(9);
    audio.riser?.(1.4, 0.16);
    engine.timeScale = 0.45;
    const ringFly = tween(1.3, (k) => {
      const to = fall.p.clone().add(V(0, 0.2, 0));
      st.glow.position.lerpVectors(sky, to, ease.in(k));
      st.glow.scale.setScalar(9 - 8.3 * k);
      st.redMk.position.copy(st.glow.position);
      st.red.power = 2.5 * k;
      st.trail.emit(6, (q, vv) => { const s = st.glow.position; q[0] = s.x + (Math.random() - 0.5) * 0.4; q[1] = s.y + (Math.random() - 0.5) * 0.4; q[2] = s.z + (Math.random() - 0.5) * 0.4; vv[0] = (Math.random() - 0.5) * 0.6; vv[1] = (Math.random() - 0.5) * 0.6; vv[2] = (Math.random() - 0.5) * 0.6; }, { life: 1.2, size: [0.2, 0.02], color: [[1.5, 0.16, 0.06, 1], [0.4, 0.02, 0.01, 0]] });
    }, ease.linear);
    await ringFly;
    // the bag torn open in its light: him out of it, held there, red
    fall.on = false;
    stopFall();
    engine.timeScale = 0.3;
    const at = fall.p.clone();
    audio.spew?.(0.9, 0.35);
    audio.mew('yowl', 0.16);
    bag.visible = false;
    st.bits.emit(160, (q, vv) => { q[0] = at.x + (Math.random() - 0.5) * 0.3; q[1] = at.y + (Math.random() - 0.5) * 0.3; q[2] = at.z + (Math.random() - 0.5) * 0.3; const a = Math.random() * 6.28, e = Math.random() * 2 - 1, s = 2 + Math.random() * 4; vv[0] = Math.cos(a) * s; vv[1] = e * s + 1; vv[2] = Math.sin(a) * s; }, { life: 2.2, size: [0.09, 0.05], color: [[0.04, 0.04, 0.045, 1], [0.03, 0.03, 0.03, 0.8]] });
    cat.root.visible = true;
    cat.ground = () => -1e5;
    cat.place(at.clone().add(V(0, -0.15, 0)), -Math.PI / 2);
    cat.want.fly = 1; cat.pose.fly = 1;
    cat.want.eat = 0; cat.want.crouch = 0; cat.pose.eat = 0; cat.pose.crouch = 0;
    cat.look = null;
    st.ring.visible = true;
    st.glow.position.copy(at);
    st.glowOnRing = true;
    // (the burst: a flash of its light round him, gone to a glow at his tail where the ring is)
    tween(1.4, (k) => { st.glow.scale.setScalar(2.4 - 1.9 * k); st.glow.material.opacity = 1 - k * 0.55; cat.rage(Math.min(1, k * 1.5)); st.red.power = 3.4 - 2 * k; });
    // close on him in it: his eyes lit, the ring on his tail
    director.cut(at.clone().add(V(-1.6, 0.25, 1.5)), at.clone().add(V(0, 0.05, 0)), 38);
    await wait(0.9);
    engine.timeScale = 1;
    await fallLine;
    await this.say('ringRed1');
    await this.say('ringRed2');
    // he rises back up past the deck's edge, over the railing
    const up = V(BX(12.2), d + 2.6, SPAN + 0.2);
    director.cut(V(BX(7.2), d + 1.0, SPAN + 5.4), V(BX(12.2), d + 2.0, SPAN + 0.2), 32);
    const [m1, m2] = st.men;
    for (const m of [m1, m2]) if (m) { m.anim.lookAt(() => cat.position, 0.8); }
    const from = cat.position.clone();
    tween(2.6, (k) => { cat.root.position.lerpVectors(from, up, ease.inOut(k)); st.red.power = 3; });
    await wait(1.2);
    if (m1) m1.anim.play(still(STARTLE, 0.4), 0.3);
    this.speakingRig = m1?.rig ?? null;
    await this.say('thugRed1');
    if (m2) m2.anim.play(still(STARTLE, 0.4), 0.3);
    await wait(0.6);
    this.speakingRig = null;
    await this.bark('dexRise');
  },

  // Down onto the wagon's roof between them and its doors; the arch, the hiss; the blood; the dark.
  async stDark(st) {
    const { director, audio, ui } = this, cat = st.cat, [m1, m2] = st.men, d = DECK(), w = BR_WAGON();
    const roof = V(w.x, w.y + 1.42, w.z - 0.2);
    const from = cat.position.clone();
    cat.heading = Math.PI / 2;
    await tween(0.9, (k) => { cat.root.position.lerpVectors(from, roof, ease.inOut(k)); cat.root.position.y += Math.sin(k * Math.PI) * 0.6; });
    cat.ground = () => roof.y;
    cat.root.position.copy(roof);
    st.glowOnRing = false;
    st.glow.visible = false;
    st.redMk.position.copy(roof).add(V(0, 1.1, -0.3));
    // (the ring's light over him, not on him: in the comics he's a blue cat in a red light, not a red cat)
    st.red.power = 0.9;
    cat.rage(0.75);
    cat.want.fly = 0; cat.pose.fly = 0;
    cat.want.arch = 1;
    for (const leg of cat.legs) leg.placed = false;
    audio.land?.(0.25);
    // from behind the men: him on the roof between them and the doors, lit red
    director.cut(V(BX(11.3), d + 1.75, SPAN - 2.6), roof.clone().add(V(0, 0.25, 0)), 40);
    if (m2) { m2.anim.play(still(FEND, 0.5), 0.25); m2.rig.root.rotation.y = yawTo(m2.rig.root.position, roof); }
    if (m1) { m1.rig.root.rotation.y = yawTo(m1.rig.root.position, roof); }
    audio.hiss(1.1, 0.26);
    cat.look = m2 ? m2.rig.bonePosition('head', V(0, 0, 0)) : null;
    await wait(1.1);
    this.speakingRig = m2?.rig ?? null;
    await this.say('thugRed2');
    this.speakingRig = null;
    // close on him: from behind, the man's face over him; then from the man's side, his face, the eyes
    director.cut(roof.clone().add(V(-0.95, 0.35, 0.55)), roof.clone().add(V(0, 0.28, 0)), 34);
    await wait(1.0);
    const head = cat.bones.head.getWorldPosition(V(0, 0, 0)), toward = V(Math.sin(cat.heading), 0, Math.cos(cat.heading));
    // (low in front of him, up at his face: the sky and the tower's lamps behind, not the road)
    director.cut(head.clone().addScaledVector(toward, 0.7).add(V(0, -0.14, -0.16)), head.clone().add(V(0, 0.03, 0)), 30);
    cat.want.arch = 0.6;
    audio.growl?.(0.8, 2.2);
    await wait(0.85);
    audio.spew(1.2, 0.5);
    st.red.power = 2.6;
    st.redMk.position.copy(roof).add(V(0, 0.9, -0.4));
    await ui.fade(1, 0.12);
    this.ambience();
    await wait(2.4);
  },

  // His name, the part's; the bridge from across the bay, the wagon's doors open and nobody by it, a red light going up
  // into the dark; on into the Corps' convoy (`convoy`, played on).
  async stLeave(st) {
    const { director, ui, audio } = this, cat = st.cat, [m1, m2] = st.men, d = DECK();
    await this.stTitle('Dex-Starr', 'Red Lantern of Sector 2814');
    // the bridge from the bay
    for (const m of st.men) if (m) m.rig.root.visible = false;
    cat.root.visible = true;
    cat.want.arch = 0; cat.want.fly = 1; cat.pose.fly = 1;
    cat.ground = () => -1e5;
    const w = BR_WAGON(), up0 = V(w.x, w.y + 1.6, w.z), up1 = V(w.x + 60, d + 260, w.z - 220);
    cat.place(up0.clone(), Math.PI * 0.75);
    st.glowOnRing = false;
    this.ambience(audio.wind(0.05), audio.water?.(0.05));
    director.cut(V(BX(95), WATER_Y + 7, SPAN + 80), V(BX(8), d + 6, SPAN - 10), 38);
    director.move(V(BX(92), WATER_Y + 8, SPAN + 74), V(BX(8), d + 18, SPAN - 30), 9, ease.inOut, 38);
    st.red.power = 4;
    await ui.fade(0, 1.6);
    await tween(5.5, (k) => {
      cat.root.position.lerpVectors(up0, up1, ease.in(k));
      st.glow.position.copy(cat.position);
      st.glow.scale.setScalar(5 + k * 14); // (a red star from the bay: he's a hundred metres off and going)
      st.glow.material.opacity = 0.85;
      st.redMk.position.copy(cat.position);
      st.red.power = 4 * (1 - k);
      st.trail.emit(3, (q, vv) => { const s = cat.position; q[0] = s.x; q[1] = s.y; q[2] = s.z; vv[0] = (Math.random() - 0.5) * 0.3; vv[1] = (Math.random() - 0.5) * 0.3; vv[2] = (Math.random() - 0.5) * 0.3; }, { life: 2.2, size: [1.6, 0.2], color: [[1.6, 0.15, 0.06, 1], [0.4, 0.02, 0.01, 0]] });
    }, ease.linear);
    cat.root.visible = false;
    st.glow.visible = false;
    await this.stTitle('Rage', 'Part Nine', true);
    await ui.fade(1, 1.2);
    this.stActive = false;
    st.f.follow = null;
    this.stNight(st.f, false);
    st.wagon.visible = false;
    st.tail.power = 0;
    st.red.power = 0;
    this.ambience();
    this.playerActive = true;
    this.player.object.visible = true;
    void m1; void m2;
  },

  // a title over the picture: a kicker and a name, faded up, held, faded out (styled in style.css, #titlecard)
  async stTitle(name, sub, above = false) {
    const el = document.createElement('div');
    el.id = 'titlecard';
    el.innerHTML = above ? `<div class="sub"></div><div class="name"></div>` : `<div class="name"></div><div class="sub"></div>`;
    el.querySelector('.name').textContent = name;
    el.querySelector('.sub').textContent = sub;
    document.body.appendChild(el);
    await tween(1.1, (k) => (el.style.opacity = k), ease.out);
    await wait(2.6);
    await tween(1.0, (k) => (el.style.opacity = 1 - k), ease.in);
    el.remove();
  },
};
