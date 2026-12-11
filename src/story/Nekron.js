import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { wait, waitFor, tween, ease, onFrame } from '../engine/Time.js';
import { assetUrl } from '../engine/Assets.js';
import { createRing, createCharacter, socketGlow, createSinestro, yellowLantern, createSapphire, createIndigo, createScar, createWilliamHand, blackHand, createBlackLantern, createOrangeBattery, deadPerson, deadPersonK, JAW } from '../characters/Characters.js';
import { createGuardian } from '../characters/Guardian.js';
import { Animator } from '../characters/Rig.js';
import { loadPeople, createPerson } from '../characters/People.js';
import { makePose, still, POSES } from '../characters/Poses.js';
import { sapFlight } from '../enemies/StarSapphire.js';
import { FearCorps } from '../enemies/FearCorps.js';
import { Particles } from '../fx/Particles.js';
import { glowTexture } from '../fx/Textures.js';
import { createShaft } from '../fx/GreenLight.js';
import { constructInfo } from '../powers/Constructs.js';
import { loadProps, hasProp, piece } from '../props/Props.js';
import { HandHouse, HAND_HOUSE_PROPS, STREET_Z } from '../scenes/HandHouse.js';
import { buildIsland, isleSdf, isleOutline, ISLE } from '../scenes/Island.js';
const isleOutlinePts = () => isleOutline(128);
import { LifeField } from '../fx/Field.js';
import { Meadow } from '../fx/Meadow.js';
import { powerBattery } from '../scenes/Battery.js';
import { blackRing, blueRing, fearRing, indigoRing } from './Exile.js';
import { ownSkin, fingerBones } from './Gym.js';
import { fall, landFx, riseFrom, CLAW_UP } from './Rising.js';

// Part Ten's ninth chapter (`nekron`, mixed into story/Night.js; methods and state `nk`), Act Three's first: Coast City at two
// in the morning, the Hand family's street (scenes/HandHouse.js), out of Indigo-1's flash from Okaara with all the leaders.
// The comics' (Blackest Night #5-6): the black battery coming down on the Hand Mortuary, Scar bringing it, the leaders going
// for her, its charge read out to a hundred percent, Nekron summoned at it and raising the dead, William Hand his tether.
// Ours: the street, the fight in it under the climbing charge, Scar throwing him back, the staging, every word.
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const _hs = new THREE.Vector3(), _hp = new THREE.Vector3();
const yawTo = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
// (the house's front at z 0, its middle 6 m behind; the street's middle at STREET_Z, the far pavement past it; x along it)
const HOUSE = V(0, 0, -6);
const BATTERY = { at: V(0, 10.2, -6.2), scale: 0.05, r: 75 * 0.05 }; // (its foot 12 m under the globe: sunk 1.8 m into the house)
const LENS = BATTERY.at.clone().add(V(0, 0, BATTERY.r)); // (the lens to the street)
const SCAR_AT = LENS.clone().add(V(0, -1.4, 2.4));
const HAL_AT = V(1.2, 0, STREET_Z + 3.0); // out of her flash on the street, facing the house
const SPOTS = { sin: V(-2.6, 0, 1.4), carol: V(3.6, 0, 0.8), ig: V(5.4, 0, 2.2), walker: V(-4.8, 0, 2.6), larf: V(8.0, 0, 3.4), sayd: V(-7.6, 0, 4.6), gan: V(-9.0, 0, 4.0), atro: V(-1.0, 3.2, 4.8) };
const NEK_FROM = V(36, 0, STREET_Z), NEK_AT = V(7.5, 0, STREET_Z - 0.4); // up the street out of the east, to before them
const YARDS = [V(-16, 0, -2), V(-12, 0, 2.5), V(14, 0, -1), V(18, 0, 3), V(-20, 0, STREET_Z + 7), V(-6, 0, STREET_Z + 8), V(10, 0, STREET_Z + 7.5), V(24, 0, STREET_Z + 6.5)];
const PEOPLE = ['male-adult-04', 'female-adult-05', 'male-adult-06', 'female-adult-03', 'business-male-01', 'female-adult-12', 'construction-male-01', 'male-adult-09'];
const FIGHT = { floor: 22, time: 60, from: 0.62, near: 7.5 };
// (his sockets in the bind pose, off a depth map of the built model's face: wide, under the brow, their floors 4 cm behind it;
// the face is 6 mm off the middle. 2.455, where the eyes were, is the brow's underside)
const NEK_EYES = { at: [[-0.051, 2.428], [0.063, 2.428]], r: [0.031, 0.022], depth: [0.125, 0.172] };
// the scythe (the sheet's piece: 2.5 m, its shaft off its origin at x -0.39, the head over the top): held 1.45 m up its shaft, the
// fist from his shoulder out, down and before it (88% of his arm's reach: straight, it shook)
const SCYTHE = { shaft: [-0.39, 0.02], r: 0.03, grip: 1.45, out: 0.2, down: 0.48, fwd: 0.1, tilt: 0.22 }; // (leant out: its lantern of a head away from his face)
const _a = V(0, 0, 0), _b = V(0, 0, 0);

export const NekronChapter = {
  async buildNekron(stage) {
    stage('props', 0);
    await loadProps([...HAND_HOUSE_PROPS, 'rocks'], (k) => stage('props', k * 0.4)).catch(console.warn);
    await this.assets.characters.more(['nekron', 'hand', 'sayd', 'walker', 'larfleeze', 'atrocitus', 'sapphire', 'indigo1']).catch(console.warn);
    stage('props', 1);
    stage('people', 0);
    await this.nkFor((k) => stage('people', k));
    stage('people', 1);
    await this.warmUp(this.nk.z.scene, null, [this.nk.z.scene], (k) => stage('shaders', k), { near: HAL_AT, radius: 80 });
  },

  async nkFor(progress = () => {}) {
    if (this.nk) return this.nk;
    const ch = this.assets.characters, { engine, powers, player, audio, director } = this;
    const street = new HandHouse({ engine, island: true }).build();
    const nk = (this.nk = { z: street, f: street, street, floorY: 0 });
    // the island it'll be (scenes/Island.js), death and life over it (fx/Field.js), and its grass and flowers (fx/Meadow.js)
    nk.isle = buildIsland(street, { engine });
    nk.field = new LifeField(engine, { x0: -64, z0: -56, size: 128, res: 512 });
    nk.field.top = 30;
    street.scene.userData.field = nk.field;
    street.takeField(nk.field);
    nk.meadow = this.nkMeadow(nk.field);
    street.scene.add(nk.meadow.group);
    street.updaters.push((dt) => { nk.field.update(dt); nk.meadow.update(dt); nk.isle.update(dt); this.nkHolds(nk); });
    const active = () => this.nkActive;
    const shade = (rig) => rig.root.traverse((o) => { if (o.isMesh) { o.castShadow = !o.userData.twin; o.receiveShadow = true; } });
    const comp = (key, rig, opts) => { shade(rig); const c = this.companion(street, rig, { look: 0.8, active, ...opts }); c.mode = 'stand'; c.holder.visible = false; nk[key] = c; return c; };
    // (the night lifted a little: at the funeral home's it was a street of black shapes, and here the dead fight in it)
    street.scene.userData.exposure = 1.3;
    street.scene.traverse((o) => { if (o.isHemisphereLight) o.intensity = 0.8; if (o.isDirectionalLight) o.intensity = 1.45; });
    // ---- ours: everyone Okaara left
    if (ch.abin) { const sr = createSinestro(ch.abin); yellowLantern(sr, 1); sr.su.uEyeGlow.value = 0.8; const s = comp('sin', sr, { spread: 0, look: 0.85, stances: {} }); s.ring = fearRing(createRing()); this.attachRing(s.ring, sr, 'middle', 'R'); }
    if (ch.sapphire) { const rig = createSapphire(ch.sapphire); rig.eyeGlow(0.25); const c = comp('carol', rig, { spread: 0.05, adduct: 0.04, look: 0.75, stances: {}, groundStance: true }); c.ring = this.violetRing(); this.attachRing(c.ring, rig, 'middle', 'R'); }
    if (ch.indigo1) {
      const rig = createIndigo(ch.indigo1);
      ownSkin(rig);
      const c = comp('indigo', rig, { spread: 0.08, adduct: 0.06, look: 0.7, stances: {} });
      c.ring = indigoRing(createRing());
      this.attachRing(c.ring, rig, 'middle', 'L');
      const staff = await new GLTFLoader().loadAsync(assetUrl('models/indigo_staff.glb')).then((g) => g.scene).catch(() => null);
      if (staff) nk.staff = this.mpStaff(c, staff, street.scene);
    }
    if (ch.walker) { const r = createCharacter(ch.walker, { glow: 0, roughMin: 0.4, jaw: JAW.saint_walker }); const w = comp('walker', r, { spread: 0.04, adduct: 0.08, groundStance: true }); w.ring = blueRing(createRing()); this.attachRing(w.ring, r); }
    if (ch.larfleeze) {
      const lf = comp('larf', createCharacter(ch.larfleeze, { glow: 0, roughMin: 0.4, jaw: JAW.larfleeze }), { spread: 0.12, adduct: 0.06 });
      lf.mode = 'script';
      nk.orange = createOrangeBattery();
      nk.orange.visible = false;
      street.scene.add(nk.orange);
    }
    if (ch.sayd) comp('sayd', createCharacter(ch.sayd, { glow: 0, roughMin: 0.45, jaw: JAW.sayd }), { spread: 0.1, look: 0.75, groundStance: true });
    nk.gan = createGuardian(ch.abin, this.mocap, { seed: 5, hairCount: 5000, ganthet: true });
    nk.gan.root.visible = false;
    street.scene.add(nk.gan.root);
    if (ch.atrocitus) { nk.atro = this.cvMakeAtrocitus(street, ch); nk.atro.glow.material.opacity = 0.1; nk.atro.glow.scale.setScalar(4); nk.atro.light.intensity = 0.5; }
    progress(0.3);
    // ---- theirs: Scar; William Hand risen; Nekron and his scythe
    if (ch.sayd) { const r = createScar(ch.sayd); const sc = comp('scar', r, { spread: 0.08, look: 0.85, stances: {} }); sc.mode = 'script'; sc.ring = blackRing(createRing()); this.attachRing(sc.ring, r); }
    if (ch.hand) { const r = createWilliamHand(ch.hand); blackHand(r, 1); const h = comp('hand', r, { spread: 0.04, look: 0.85, stances: {}, groundStance: true }); h.mode = 'script'; h.ring = blackRing(createRing()); this.attachRing(h.ring, r); }
    if (ch.nekron) {
      const r = createCharacter(ch.nekron, { glow: 0, roughMin: 0.5, jaw: JAW.nekron });
      // (his eyes: the sockets themselves lit, their floors brightest and their walls fading up to the rim, Characters.js
      // `socketGlow`; and in each a cold spark on the head bone, a centimetre off the socket's floor, found on the face by a ray.
      // The place is off his feet in the bind pose's metres, the root's frame: through the mesh's own matrix (scaled 0.49 in
      // his file, which skinning cancels) they sat at half his height, in his crotch; put each frame off his feet, they rode up
      // over his skull when his walk lowered him; at the brow's height they sat on it as two dots over dark sockets)
      socketGlow(r, { at: NEK_EYES.at, r: NEK_EYES.r, depth: NEK_EYES.depth, color: [0.85, 0.92, 1.3], k: 1.15 });
      const eye = new THREE.SpriteMaterial({ map: glowTexture('rgba(255,255,255,1)', 'rgba(170,170,255,0.3)'), color: new THREE.Color(1.2, 1.25, 1.6), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.85 });
      r.root.updateMatrixWorld(true);
      const head = r.bones.head;
      if (head) {
        const hs = head.getWorldScale(V(0, 0, 0)).x || 1;
        const ray = new THREE.Raycaster();
        for (const [x, y] of NEK_EYES.at) {
          const from = r.root.localToWorld(V(x, y, 1));
          ray.set(from, r.root.localToWorld(V(x, y, 0)).sub(from).normalize());
          const hit = ray.intersectObjects(r.meshes, false)[0];
          const z = hit ? r.root.worldToLocal(hit.point.clone()).z + 0.01 : NEK_EYES.depth[0] + 0.01;
          const sp = new THREE.Sprite(eye); sp.position.copy(head.worldToLocal(r.root.localToWorld(V(x, y, z)))); sp.scale.setScalar(0.045 / hs); head.add(sp);
        }
      }
      // (his right hand closed round the scythe's shaft: the gym's finger joints, its own skin first)
      ownSkin(r);
      const fingers = fingerBones(r), grip = fingers.grip('R', SCYTHE.r);
      if (fingers.sides.R) fingers.set('R', grip.curl[0], grip.curl[1], 0.5);
      const n = comp('nekron', r, { spread: 0.1, adduct: 0.04, look: 0.7, stances: {}, groundStance: true });
      n.mode = 'script';
      const model = await new GLTFLoader().loadAsync(assetUrl('models/nekron_scythe.glb')).then((g) => g.scene).catch(() => null);
      if (model) {
        model.position.set(-SCYTHE.shaft[0], 0, -SCYTHE.shaft[1]); // (its shaft on the group's axis)
        const sg = new THREE.Group();
        sg.add(model);
        shade({ root: sg });
        sg.visible = false;
        street.scene.add(sg);
        nk.scythe = sg;
        // the fist at his side, out a little from the shoulder, the hand turned thumb up round the shaft (Story.showHand)
        const sh = V(0, 0, 0), fist = V(0, 0, 0);
        n.anim.reach('R', () => {
          const f = _a.set(Math.sin(n.yaw), 0, Math.cos(n.yaw)), rt = _b.set(-f.z, 0, f.x);
          r.bonePosition('upperArm_R', sh);
          return fist.copy(sh).addScaledVector(rt, SCYTHE.out).add(V(0, -SCYTHE.down, 0)).addScaledVector(f, SCYTHE.fwd);
        }, { pole: V(-0.5, -1, -0.6), rate: 6 });
        n.body?.hold?.('R', true);
        this.showHand(n.anim, r, 'R', () => V(-Math.cos(n.yaw), 0, Math.sin(n.yaw)), () => V(Math.sin(n.yaw), 0, Math.cos(n.yaw)), 6);
        const g = V(0, 0, 0), dir = V(0, 0, 0), qUp = new THREE.Quaternion(), qYaw = new THREE.Quaternion(), UP = V(0, 1, 0);
        nk.scytheUpdate = () => {
          sg.visible = n.holder.visible;
          if (!sg.visible) return;
          const hand = r.bones.hand_R;
          hand.updateWorldMatrix(true, false);
          g.copy(grip.point).applyMatrix4(hand.matrixWorld);
          // (upright, its foot by his, leaning a little out; the blade turned back over his shoulder, out of his face)
          dir.set(-Math.cos(n.yaw) * SCYTHE.tilt, 1, Math.sin(n.yaw) * SCYTHE.tilt).normalize();
          // (or its head tipped at what he strikes: `nk.scytheAim`, by `nk.scytheK`)
          if (nk.scytheAim && nk.scytheK > 0) dir.lerp(_a.subVectors(nk.scytheAim, g).normalize(), nk.scytheK).normalize();
          qYaw.setFromAxisAngle(UP, n.yaw + Math.PI / 2);
          qUp.setFromUnitVectors(UP, dir);
          sg.quaternion.copy(qUp).multiply(qYaw);
          // (his size, whatever it is: grown past the sky, it grows with him)
          const sc = n.holder.scale.x;
          sg.scale.setScalar(sc);
          sg.position.copy(g).addScaledVector(dir, -SCYTHE.grip * sc);
        };
      }
    }
    progress(0.5);
    // ---- the dead of the street: the city's people, Black Lanterns (deadPerson), out of the yards; and four of the Corps' from the sky
    const gls = await loadPeople(PEOPLE).catch(() => []);
    nk.dead = [];
    gls.forEach((gl, i) => {
      if (!gl) return;
      const person = createPerson(gl, { seed: 700 + i * 13 }), rig = deadPerson(person.rig);
      deadPersonK(rig, 1);
      rig.root.visible = false;
      rig.root.position.set(0, -300, 0);
      street.scene.add(rig.root);
      const ring = blackRing(createRing());
      this.mpRingOn(ring, rig);
      const d = { rig, ring, person, member: null, from: YARDS[i % YARDS.length].clone(), anim: new Animator(rig) };
      street.updaters.push((dt) => { if (rig.root.visible) person.update(dt); });
      nk.dead.push(d);
    });
    // (the Corps' dead: four in with the street's, and a second four down out of the sky when the street's thinning: with
    // ours fighting their own way the street was empty well before the battery's charge was up)
    nk.corps = [601, 607, 613, 619, 625, 631, 637, 643].map((seed, i) => {
      const r = createBlackLantern(ch.abin, { seed });
      shade(r);
      const ring = blackRing(createRing());
      this.attachRing(ring, r);
      r.root.visible = false;
      r.root.position.set(0, -300, 0);
      street.scene.add(r.root);
      return { rig: r, ring, member: null, wave: i < 4 ? 1 : 2 };
    });
    progress(0.8);
    // ---- the black battery, its light, its collider when it's down
    nk.time = { value: 0 };
    const b = (nk.battery = powerBattery({ time: nk.time, palette: 'black' }));
    b.scale.setScalar(BATTERY.scale);
    b.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    const lamp = b.userData.lamp;
    if (lamp) { lamp.intensity = 0; lamp.removeFromParent(); } // (a light with no falloff: a sheet of its colour on everything)
    b.visible = false;
    street.scene.add(b);
    // (lamps made now, at nothing, so none is added later: the battery's off its lens, her flash's, Scar's black, the bolts')
    nk.batLight = new THREE.PointLight(0xa8a8d0, 0, 32, 1.6);
    nk.glow = new THREE.PointLight(0x7a5cff, 0, 9, 2);
    nk.scarLight = new THREE.PointLight(0xb8b0ff, 0, 6, 2);
    nk.boltLight = new THREE.PointLight(0xc8c0ff, 0, 60, 1.4);
    // (and a pale one each on Nekron and Hand, in front of and over them: black in the night street, they were shapes)
    nk.nekLight = new THREE.PointLight(0xc0b8ff, 0, 9, 2);
    nk.handLight = new THREE.PointLight(0xc0b8ff, 0, 6, 2);
    street.scene.add(nk.batLight, nk.glow, nk.scarLight, nk.boltLight, nk.nekLight, nk.handLight);
    nk.flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,255,255,1)', 'rgba(160,120,255,0.4)'), color: new THREE.Color(0.9, 0.6, 2.2), blending: THREE.AdditiveBlending, transparent: true, opacity: 0, depthWrite: false }));
    nk.flash.visible = false;
    nk.trail = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,255,255,1)', 'rgba(140,110,255,0.35)'), color: new THREE.Color(0.7, 0.6, 1.4), blending: THREE.AdditiveBlending, transparent: true, opacity: 0, depthWrite: false }));
    nk.trail.visible = false;
    street.scene.add(nk.flash, nk.trail);
    nk.motes = new Particles(800, { additive: true, drag: 0.6, turbulence: 0.6, gravity: -0.3 });
    nk.ash = new Particles(1400, { additive: false, soft: 0.5, puffy: true, gravity: -0.15, drag: 1.0, turbulence: 0.9 });
    street.scene.add(nk.motes.points, nk.ash.points);
    // the rubble of the house round its foot: the rock pack's stones (Ryut's and the lane's download) as chunks of its plaster
    // and slabs of its roof tile, broken beams of its rafters among them; each one solid (built as plain boxes, it read as a
    // pile of cardboard)
    nk.rubble = new THREE.Group();
    nk.rubble.visible = false;
    const plaster = new THREE.MeshStandardMaterial({ color: 0x9a8f7c, roughness: 0.94 }), tile = new THREE.MeshStandardMaterial({ color: 0x6e3c30, roughness: 0.88 }), wood = new THREE.MeshStandardMaterial({ color: 0x3b2a1f, roughness: 0.8 });
    let sd = 41;
    const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    const names = [2, 3, 4, 5, 6, 7, 8, 9].map((k) => new RegExp(`^Object_${k}$`));
    const solid = (m, half) => { const bb = new THREE.Box3().setFromObject(m); const c = bb.getCenter(V(0, 0, 0)), e = bb.getSize(V(0, 0, 0)).multiplyScalar(half); street.physics.fixedBox(c, e); };
    nk.rubbleSolid = [];
    // (the pack's stones are about a metre: at that and over, they were boulders of sandstone. Chunks, slabs, and grit)
    for (let i = 0; i < 90; i++) {
      const a = rnd() * Math.PI * 2, r = 4.9 + Math.pow(rnd(), 1.8) * 4.6, big = r < 6.0 ? 1.6 : 1;
      const at = V(HOUSE.x + Math.cos(a) * r, 0, HOUSE.z - 0.2 + Math.sin(a) * r * 0.92);
      if (i % 9 === 8) { // (a rafter, snapped)
        const m = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, 1.6 + rnd() * 1.6), wood);
        m.position.copy(at).add(V(0, 0.18 + rnd() * 0.3, 0));
        m.rotation.set((rnd() - 0.5) * 0.5, rnd() * 6.28, (rnd() - 0.5) * 0.4);
        m.castShadow = m.receiveShadow = true;
        nk.rubble.add(m);
        continue;
      }
      if (!hasProp('rocks')) break;
      const isTile = i % 3 === 1, k = piece('rocks', names[i % names.length], { root: true });
      k.traverse((m) => { if (m.isMesh) { m.material = isTile ? tile : plaster; m.castShadow = m.receiveShadow = true; } });
      const sc = (0.12 + Math.pow(rnd(), 2) * 0.32) * big;
      k.scale.multiplyScalar(sc);
      if (isTile) k.scale.y *= 0.35;
      k.rotation.set((rnd() - 0.5) * 0.6, rnd() * 6.28, (rnd() - 0.5) * 0.6);
      k.position.copy(at);
      nk.rubble.add(k);
      k.updateMatrixWorld(true);
      const bb = new THREE.Box3().setFromObject(k);
      k.position.y -= bb.min.y + 0.05 * (bb.max.y - bb.min.y); // (sat in the dust, not on it)
      nk.rubbleSolid.push(k);
    }
    // (merged, a mesh a material: ninety pieces were ninety draws in each of the three passes that see them; the pieces kept,
    // out of the scene, for their colliders)
    nk.rubble.updateMatrixWorld(true);
    const byMat = new Map();
    // (each piece's attributes copied out as plain floats first: the downloads' are quantized, and a stone's place in the
    // street in a normalized short would clamp at 1)
    const plain = (src) => {
      const g0 = new THREE.BufferGeometry(), idx = src.index, n = idx ? idx.count : src.attributes.position.count;
      for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2]]) {
        const a = src.attributes[name], out = new Float32Array(n * size);
        if (a) for (let i = 0; i < n; i++) { const j = idx ? idx.getX(i) : i; out[i * size] = a.getX(j); out[i * size + 1] = a.getY(j); if (size === 3) out[i * size + 2] = a.getZ(j); }
        g0.setAttribute(name, new THREE.BufferAttribute(out, size));
      }
      if (!src.attributes.normal) g0.computeVertexNormals();
      return g0;
    };
    nk.rubble.traverse((m) => { if (!m.isMesh) return; const g0 = plain(m.geometry); g0.applyMatrix4(m.matrixWorld); (byMat.get(m.material) ?? byMat.set(m.material, []).get(m.material)).push(g0); });
    const merged = new THREE.Group();
    merged.visible = false;
    for (const [mat, gs] of byMat) { const g = mergeGeometries(gs, false); if (!g) continue; const mm = new THREE.Mesh(g, mat); mm.castShadow = mm.receiveShadow = true; merged.add(mm); }
    nk.rubble = merged;
    street.scene.add(nk.rubble);
    // (their colliders when they're there: a box each, a little inside its stone)
    nk.solidRubble = () => { for (const k of nk.rubbleSolid) { k.updateMatrixWorld(true); solid(k, 0.42); } };
    nk.green = this.kpBeam(street, new THREE.Color(0.3, 1.5, 0.55));
    nk.red = this.kpBeam(street, new THREE.Color(1.6, 0.12, 0.05));
    // (the black lightning's forks: wide shafts, pale at the core; the beams' width was a pixel from across the street)
    nk.bolts = [0, 1, 2, 3, 4].map(() => {
      const sh = createShaft({ from: V(0, 0, 0), to: V(0, -1, 0), radiusFrom: 0.28, radiusTo: 0.34, color: new THREE.Color(0.8, 0.75, 1.6) });
      sh.visible = false;
      sh.frustumCulled = false;
      street.scene.add(sh);
      return { set: (a, b2, k = 0.9) => { if (!a) { sh.visible = false; return; } sh.visible = true; sh.position.copy(a); sh.lookAt(b2); sh.rotateX(-Math.PI / 2); sh.scale.set(1, a.distanceTo(b2), 1); sh.userData.uniforms.uOpacity.value = k; sh.userData.uniforms.uTime.value = engine.time; } };
    });
    nk.dark = this.crDarkBeam(street);
    // the street's lights, put out by death as it reaches each (and back with life)
    nk.lights = street.lights.map((l) => ({ ...l, t: 0, dead: false }));
    const fat = { death: 0, life: 0 };
    nk.debris = new Particles(1400, { additive: false, gravity: -9.8, drag: 0.05 }); // (Particles' gravity is up)
    nk.dust = new Particles(1200, { additive: false, soft: 0.6, puffy: true, gravity: -1.4, drag: 0.7, turbulence: 0.7 });
    nk.water = new Particles(2400, { additive: false, soft: 0.5, puffy: true, gravity: -9.8, drag: 0.15 });
    street.scene.add(nk.debris.points, nk.dust.points, nk.water.points);
    const edge = isleOutlinePts();
    street.updaters.push((dt) => {
      if (!this.nkActive && !this.etActive && !this.vsActive && !this.wtActive) return;
      for (const p of [nk.debris, nk.dust, nk.water]) p.update(dt, 0, engine.camera, engine.renderer);
      // (off the island's edge, with the town 300 m down: the ring has him before he's far under it)
      const pl = this.player;
      if (nk.isle.drop > 20 && pl.control && !pl.flying && this.current === street && pl.position.y < -12 && pl.position.y > -80) { pl.airborne(V(0, 3, 0)); if (!nk.toldCatch || engine.time - nk.toldCatch > 20) { nk.toldCatch = engine.time; this.ringSay('ringNk9'); } }
      if (nk.lightsLive) for (const l of nk.lights) {
        nk.field.at(l.at.x, l.at.z, fat);
        if (!l.dead && fat.death > 0.4) { l.dead = true; l.t = 0.5 + Math.random() * 0.6; }
        else if (l.dead && fat.life > 0.45) { l.dead = false; l.t = -0.7; }
        if (l.t > 0) { l.t -= dt; l.set(l.t <= 0 ? 0 : Math.random() < 0.45 ? 1 : 0.1); }
        else if (l.t < 0) { l.t = Math.min(0, l.t + dt); l.set(l.t === 0 ? 1 : Math.random() < 0.6 ? 1 : 0.35); }
      }
      // (in the air: soil and stones falling off its edge as it tears loose, and the cut mains pouring)
      if (nk.debrisOn) for (let i = 0; i < 6; i++) {
        const q = edge[Math.floor(Math.random() * edge.length)];
        nk.debris.emit(1, (P, v) => { P[0] = q.x; P[1] = -0.3 - Math.random() * 1.5; P[2] = q.y; v[0] = (q.x - ISLE.cx) * 0.02; v[1] = -Math.random(); v[2] = (q.y - ISLE.cz) * 0.02; }, { life: 4, size: [0.12 + Math.random() * 0.35, 0.12], color: [[0.08, 0.06, 0.045, 1], [0.06, 0.05, 0.04, 1]] });
        if (i < 3) nk.dust.emit(1, (P, v) => { P[0] = q.x; P[1] = -0.5 - Math.random(); P[2] = q.y; v[0] = (q.x - ISLE.cx) * 0.01; v[1] = -1.5; v[2] = (q.y - ISLE.cz) * 0.01; }, { life: 5, size: [1.0, 4.5], color: [[0.16, 0.13, 0.1, 0.5], [0.1, 0.09, 0.08, 0]] });
      }
      // (a stream each: thick at the pipe, spreading and thinning as it falls, a little mist off it)
      if (nk.isle.drop > 2) for (const m of nk.isle.mains) if (m.water || Math.random() < 0.5) nk.water.emit(m.water ? 3 : 1, (P, v) => { P[0] = m.at.x + (Math.random() - 0.5) * 0.3; P[1] = m.at.y + (Math.random() - 0.5) * 0.3; P[2] = m.at.z + (Math.random() - 0.5) * 0.3; v[0] = m.dir.x * (2.2 + Math.random() * 0.8); v[1] = -0.4 + Math.random() * 0.5; v[2] = (Math.random() - 0.5) * 0.5; }, { life: 4.5, size: [0.35, 2.6], color: m.water ? [[0.45, 0.5, 0.56, 0.5], [0.3, 0.34, 0.38, 0]] : [[0.16, 0.13, 0.09, 0.45], [0.1, 0.09, 0.07, 0]] });
    });
    // ---- the battle in the street
    const fc = (nk.fc = new FearCorps({ scene: street.scene, physics: street.physics, powers, player, audio, director, engine, centre: V(0, 0, STREET_Z - 2), radius: 34, floor: 0.9, away: V(0, 200, -300) }));
    fc.halLight = () => 'will';
    fc.bodiesStay = 1e9;
    street.updaters.push((dt, t) => {
      if (!this.nkActive) return;
      nk.time.value = engine.time;
      fc.update(dt, t);
      nk.atro?.update(dt, t);
      for (const p of [nk.motes, nk.ash]) p.update(dt, t, engine.camera, engine.renderer);
      nk.staff?.update();
      for (const d of nk.dead) if (d.rising) d.anim.update(dt);
      if (nk.gan.root.visible) { nk.gan.bl.update(dt); nk.gan.anim.update(dt); }
      if (nk.scar?.holder.visible) { nk.scarLight.position.copy(nk.scar.head()).add(V(0, 0.6, 1.1)); nk.scarLight.intensity = 2.0; }
      // (the scythe in his fist; his light, and Hand's, before them)
      nk.scytheUpdate?.();
      const n = nk.nekron;
      if (n?.holder.visible) { const h = n.head(); nk.nekLight.position.copy(h).addScaledVector(_a.set(Math.sin(n.yaw), 0, Math.cos(n.yaw)), 1.5).add(V(0, 0.8, 0)); nk.nekLight.intensity = 3.0; }
      const hd = nk.hand;
      if (hd?.holder.visible) { nk.handLight.position.copy(hd.head()).addScaledVector(V(Math.sin(hd.yaw), 0, Math.cos(hd.yaw)), 1.1).add(V(0, 0.7, 0)); nk.handLight.intensity = 2.2; }
      // (Larfleeze's battery in his arms)
      const lf = nk.larf;
      if (lf?.holder.visible && nk.orange?.visible) {
        const c = lf.rig.bonePosition('chest', V(0, 0, 0));
        nk.orange.position.copy(c).add(V(Math.sin(lf.yaw) * 0.4, -0.78, Math.cos(lf.yaw) * 0.4));
        nk.orange.rotation.set(0, lf.yaw, 0);
      }
    });
    progress(1);
    return nk;
  },

  // the street's grass and flowers: its yards, both sides, out to the island's edge; and the dormant ones (in the street's
  // cracks, on the pavement) that only life brings up
  // (the Lanterns in the street, whose rings hold the death off them: their bodies keep their colour in it, fx/Field.js's
  // `holds`; each one's feet worked out from the hips, how far it reaches by the size of the figure)
  nkHolds(nk) {
    const hs = (nk.field.holds ??= Array.from({ length: 10 }, () => new THREE.Vector4())), here = this.current === nk.street;
    const list = [];
    if (here && this.player.rig?.root.visible !== false) list.push(this.player.rig);
    for (const c of [nk.sin, nk.carol, nk.indigo, nk.walker, this.vs?.kw, this.vs?.kt, nk.sayd]) if (c?.holder?.visible && c.rig) list.push(c.rig);
    let i = 0;
    for (const rig of list) {
      const sc = Math.max(0.6, rig.root.getWorldScale(_hs).y);
      if (sc > 3) continue; // (grown past the street: the field's not his scale)
      const hp = rig.bonePosition('hips', _hp);
      hs[i++].set(hp.x, hp.y - 0.95 * sc, hp.z, 1.1 * sc);
    }
    // (Ganthet: a Guardian's figure stands at its root)
    if (nk.gan?.root.visible && nk.gan.root.parent) { nk.gan.root.getWorldPosition(_hp); hs[i++].set(_hp.x, _hp.y, _hp.z, 0.95); }
    for (; i < hs.length; i++) hs[i].w = 0;
  },

  nkMeadow(field) {
    const box = (x0, x1, z0, z1) => (x, z) => x > x0 && x < x1 && z > z0 && z < z1;
    const not = [
      box(-7.3, 7.3, -12.3, 0.15), box(-2.15, 2.15, -0.1, 2.35), box(-0.9, 0.9, 2.0, 5.2), box(6.9, 11.6, -7.2, 6.9), box(-6.25, -2.95, 3.2, 3.85),
      box(-27.3, -16.7, -11.3, -0.7), box(17.2, 28.8, -11.3, -0.7), box(-43.3, -32.7, -11.3, -0.7), box(34.2, 43.8, -11.3, -0.7),
      box(-20.7, -9.3, 23.8, 33.2), box(7.8, 18.2, 23.8, 33.2), box(-20.7, -9.3, 20.4, 20.8), box(8.2, 18.0, 20.3, 21.4),
    ];
    const avoid = (x, z) => isleSdf(x, z) > -0.35 || not.some((f) => f(x, z));
    return new Meadow({ field, avoid, seed: 31, areas: [
      { x0: -54, x1: 54, z0: 0.2, z1: 4.85, grass: 14, flowers: 0.8, dormant: 0.6 }, // (the front yards)
      { x0: -54, x1: 54, z0: -40, z1: 0.2, grass: 1.6, flowers: 0.12, dormant: 0.15 }, // (the sides and the backs)
      { x0: -54, x1: 54, z0: 20.15, z1: 40, grass: 6, flowers: 0.5, dormant: 0.35 }, // (across the street)
      { x0: -54, x1: 54, z0: 4.9, z1: 20.1, grass: 0, flowers: 0, dormant: 0.4, avoid: (x, z) => isleSdf(x, z) > -0.35 },
      // (and thick before where he'll stand at the end, in the road's cracks: what's come back, where the camera looks down)
      { x0: HAL_AT.x - 1.5, x1: HAL_AT.x + 5, z0: HAL_AT.z + 0.6, z1: HAL_AT.z + 4.5, grass: 0, flowers: 0, dormant: 5, avoid: () => false }, // (the street and its pavements)
    ] });
  },

  // the ring in the street, or on the island: once it's up, off its edge there's nothing to stand on and a long way down
  // (flight can take him 60 m under it to see its rock; the ring's catch has him past that: the street's updater)
  nkAttach(nk) {
    const up = () => nk.isle.drop > 20, off = (x, z) => up() && isleSdf(x, z) > 0;
    return { scene: nk.street.scene, physics: nk.street.physics, ground: (x, z) => (off(x, z) ? -1e4 : 0), floor: (x, z) => (off(x, z) ? -60 : 0), canLand: (x, z) => !off(x ?? 0, z ?? 0), center: V(0, 0, STREET_Z), radius: 70, ceiling: 60, water: -1e5 };
  },

  nkEnter(nk, at, yaw) {
    const { player, powers, audio } = this, v = nk.street;
    this.show(v);
    // (the moon's rim on his suit: at night, away from the one lamp, he was a dark shape in the street)
    if (this.suit?.u?.uRim) this.suit.u.uRim.value = 0.14;
    this.world = 'earth';
    this.playerActive = true;
    if (player.rig !== this.suit) this.putOnSuit();
    player.spawn(v.physics, v.scene, at, yaw);
    player.ground = () => 0;
    player.surface = 'asphalt';
    powers.attach(this.nkAttach(nk));
    this.ambience(audio.wind(0.03), audio.pad?.([36.7, 43.7, 55], 0.024, { cutoff: 320 }));
  },

  // a fork of black lightning from `from` down to `to`, a flash and gone
  async nkBolt(nk, from, to, dur = 0.35) {
    const pts = [from.clone()];
    for (let i = 1; i < nk.bolts.length; i++) pts.push(from.clone().lerp(to, i / nk.bolts.length).add(V((Math.random() - 0.5) * 3, 0, (Math.random() - 0.5) * 3)));
    pts.push(to.clone());
    this.audio.impact?.(0.6);
    nk.boltLight.position.copy(to).add(V(0, 3, 0));
    await tween(dur, (k) => {
      const o = k < 0.15 ? 1 : 1 - (k - 0.15) / 0.85;
      nk.bolts.forEach((bm, i) => bm.set(pts[i], pts[i + 1], 0.95 * o));
      nk.boltLight.intensity = 14 * o;
    }, ease.linear);
    for (const bm of nk.bolts) bm.set(null);
    nk.boltLight.intensity = 0;
  },

  // ---- the chapter
  async nekronComes() {
    const { ui } = this;
    this.takeControl();
    ui.objective(null);
    ui.clock(this.save.info('nekron').clock);
    if (!this.nk) {
      ui.loadStart('Part Ten · Coast City', [['props', 'Loading Coast City', 2], ['people', 'The living, the dead and the lord of them', 3], ['shaders', 'Getting the light right', 3]]);
      await this.buildNekron((k, x) => ui.loadStage(k, x));
    }
    const nk = this.nk;
    this.arActive = this.kpActive = this.lyActive = this.wkActive = this.lzActive = false;
    this.nkActive = true;
    await this.nkArrive(nk);
    await this.nkFall(nk);
    await this.nkScar(nk);
    await this.nkFight(nk);
    await this.nkHundred(nk);
    await this.nkEnd(nk);
  },

  // ---- 1. Out of her flash onto the street, all of them; the black battery coming down out of the sky
  async nkArrive(nk) {
    const { ui, director, audio, player, powers, engine } = this, g = engine.gradeUniforms;
    this.nkEnter(nk, HAL_AT.clone(), yawTo(HAL_AT, HOUSE));
    powers.setCharge(100);
    powers.health = powers.maxHealth ?? 100;
    Object.assign(powers.enabled, { hud: false, constructs: false, flight: false });
    this.hud.show(false);
    g.uFlash.value = 0;
    const hal = player.rig;
    hal.u.uDissolveOn.value = 1; hal.u.uDissolveSign.value = -1; hal.u.uEdgeColor.value.setRGB(0.9, 0.55, 3.0); hal.u.uDissolve.value = -0.1;
    const at = (o) => HAL_AT.clone().add(o);
    for (const k of ['sin', 'carol', 'indigo', 'walker', 'sayd']) { const c = nk[k]; if (!c) continue; const p = at(SPOTS[k === 'indigo' ? 'ig' : k]); c.holder.visible = true; c.place(p, yawTo(p, HOUSE)); c.anim.play(c.loco, 0); }
    if (nk.larf) { const p = at(SPOTS.larf); nk.larf.holder.visible = true; nk.larf.place(p, yawTo(p, HOUSE)); nk.larf.anim.play(nk.larf.loco, 0); nk.orange.visible = true; this.nkHug(nk, true); }
    const gp = at(SPOTS.gan);
    nk.gan.root.visible = true; nk.gan.root.position.copy(gp); nk.gan.root.rotation.y = yawTo(gp, HOUSE);
    if (nk.atro) { const p = at(SPOTS.atro); nk.atro.holder.visible = true; nk.atro.place(p, yawTo(p, HOUSE)); nk.atro.anim.play(still(POSES.hover, 0.4), 0); }
    const company = [nk.sin, nk.carol, nk.walker, nk.sayd, nk.larf, nk.atro, nk.gan.root];
    this.mpReady(...company); // (in out of her flash with him)
    // (across the street from the house, low, past them at it: its windows dark, the one lamp down the street)
    director.cut(HAL_AT.clone().add(V(-3.2, 1.5, 6.2)), HOUSE.clone().add(V(0, 4.5, 6)), 46);
    director.move(HAL_AT.clone().add(V(-2.6, 1.55, 5.2)), HOUSE.clone().add(V(0, 4.5, 6)), 6, ease.inOut, 44);
    ui.loadEnd?.();
    await ui.fade(0, 0.6);
    this.mpBlink(nk, at(SPOTS.ig), true, company).catch(console.warn);
    audio.whoosh?.(0.6, 0.3);
    await tween(0.6, (k) => (hal.u.uDissolve.value = -0.1 + 1.25 * k), ease.linear);
    hal.u.uDissolveOn.value = 0; hal.u.uDissolve.value = 0; hal.u.uEdgeColor.value.setRGB(0.5, 4, 1.4);
    await wait(0.5);
    await this.ringSay('ringNk1');
    this.halClose(0.05);
    await this.say('halNk1');
    if (nk.sin) { this.qwClose(nk.sin, 0.05, -1); await this.kpSay(nk.sin, 'sinNk1'); }
  },

  // (Larfleeze's arms round his battery, or not)
  // ours into the street's battle, each its own way; and back to their places before Hal, facing `to`
  nkLoose(nk) {
    this.kpLoose(nk, nk.carol, { kind: 'carol', bolt: 'love', fly: sapFlight });
    this.kpLoose(nk, nk.indigo, { kind: 'indigo', bolt: 'indigo' });
    this.kpLoose(nk, nk.sin, { kind: 'sinestro', bolt: 'fear' });
    this.kpLoose(nk, nk.walker, { kind: 'walker', bolt: 'hope' });
    const lf = nk.larf && this.kpLoose(nk, nk.larf, { kind: 'larfleeze', bolt: 'avarice', damage: 7 });
    if (lf) lf.batteryAt = (out) => out.copy(nk.orange.position).add(V(0, 0.45, 0));
    this.kpLooseAtro(nk, nk.atro);
  },
  nkBack(nk, to) {
    for (const k of ['sin', 'carol', 'indigo', 'walker', 'larf']) { const c = nk[k]; if (c?.member) this.kpBack(nk, c, HAL_AT.clone().add(SPOTS[k === 'indigo' ? 'ig' : k]), yawTo(HAL_AT, to)); }
    if (nk.larf && nk.orange?.visible) this.nkHug(nk, true);
    if (nk.atro?.member) { const p = HAL_AT.clone().add(SPOTS.atro); this.kpBackAtro(nk, nk.atro, p, yawTo(p, to)); nk.atro.anim.play(still(POSES.hover, 0.4), 0.3); }
  },

  nkHug(nk, on) {
    const lf = nk.larf, b = nk.orange;
    if (!lf || !b) return;
    const at = (s) => () => { const p = b.position.clone().add(V(0, 0.45, 0)), f = V(Math.sin(lf.yaw), 0, Math.cos(lf.yaw)), r = V(-f.z, 0, f.x); return p.addScaledVector(r, s === 'L' ? 0.21 : -0.21); };
    for (const s of ['L', 'R']) { lf.anim.reach(s, on ? at(s) : null, { rate: 6 }); lf.body.hold?.(s, on); }
  },

  // ---- 2. It comes down on the house
  async nkFall(nk) {
    const { director, audio, player, engine } = this, b = nk.battery, g = engine.gradeUniforms;
    for (const k of ['sin', 'carol', 'indigo', 'walker', 'sayd', 'larf']) nk[k]?.anim.lookAt(() => b.position, 0.5);
    player.lookAt(() => b.position, 0.6);
    const top = BATTERY.at.clone().add(V(-26, 105, -46));
    b.visible = true;
    b.position.copy(top);
    b.rotation.set(0.5, 0.3, 0.2);
    nk.trail.visible = true;
    // (from the street, low, up past the house's roof into the sky it's coming out of)
    director.cut(HAL_AT.clone().add(V(1.8, 0.8, 4.0)), BATTERY.at.clone().add(V(-12, 40, -20)), 58);
    audio.whoosh?.(1.0, 1.2);
    const r0 = b.rotation.clone();
    // (black on the night sky it was a speck: the bolts' lamp on it from beside, a violet burn round it, its smoke thick)
    await tween(2.4, (k) => {
      const e = k * k;
      b.position.lerpVectors(top, BATTERY.at, e);
      b.rotation.set(r0.x * (1 - e), r0.y * (1 - e), r0.z * (1 - e));
      nk.trail.position.copy(b.position).add(V(0, 3, 0));
      nk.trail.scale.setScalar(26 + 14 * k);
      nk.trail.material.opacity = 0.85 * (1 - 0.5 * k);
      nk.boltLight.position.copy(b.position).add(V(9, 4, 12));
      nk.boltLight.intensity = 9;
      director.look.lerp(b.position, 0.12);
      nk.ash.emit(6, (q, v) => { q[0] = b.position.x + (Math.random() - 0.5) * 4; q[1] = b.position.y + 5 + Math.random() * 4; q[2] = b.position.z + (Math.random() - 0.5) * 4; v[0] = v[1] = v[2] = 0; }, { life: 2.2, size: [2.0, 4.5], color: [[0.06, 0.05, 0.09, 0.75], [0.02, 0.02, 0.03, 0]] });
      nk.motes.emit(3, (q, v) => { q[0] = b.position.x + (Math.random() - 0.5) * 6; q[1] = b.position.y + (Math.random() - 0.5) * 6; q[2] = b.position.z + (Math.random() - 0.5) * 6; v[0] = (Math.random() - 0.5) * 2; v[1] = 4; v[2] = (Math.random() - 0.5) * 2; }, { life: 0.8, size: [0.25, 0], color: [[0.8, 0.7, 1.6, 1], [0.3, 0.2, 0.7, 0]] });
    }, ease.linear);
    nk.boltLight.intensity = 0;
    // the impact: the house gone under it, its rubble out round its foot, the street's dust up
    nk.trail.visible = false;
    nk.street.house.visible = false;
    nk.rubble.visible = true;
    nk.solidRubble?.();
    b.position.copy(BATTERY.at);
    b.rotation.set(0, 0, 0);
    nk.street.physics.fixedBox(V(HOUSE.x, 3.5, HOUSE.z - 0.2), V(5.2, 3.5, 5.2)); // (its foot, solid)
    // (the flash pale, not the grade's own green: the ring's)
    const fc0 = g.uFlashColor.value.clone();
    g.uFlashColor.value.setRGB(1.1, 1.05, 1.3);
    g.uFlash.value = 0.35;
    tween(0.7, (k) => (g.uFlash.value = 0.35 * (1 - k)), ease.out).then(() => g.uFlashColor.value.copy(fc0)).catch(console.warn);
    audio.impact?.(1.6);
    audio.shatter?.();
    director.shake?.(0.6, 1.2);
    landFx(nk.ash, HOUSE.clone().add(V(0, 0.1, 4)), { audio: null, director: null, strength: 1.6, color: [[0.3, 0.28, 0.26, 0.9], [0.12, 0.11, 0.1, 0]] });
    nk.ash.emit(160, (q, v) => { const a = Math.random() * Math.PI * 2, r = 4 + Math.random() * 3; q[0] = HOUSE.x + Math.cos(a) * r; q[1] = 0.5 + Math.random() * 3; q[2] = HOUSE.z + Math.sin(a) * r; v[0] = Math.cos(a) * (3 + Math.random() * 6); v[1] = 1 + Math.random() * 4; v[2] = Math.sin(a) * (3 + Math.random() * 6); }, { life: 3.2, size: [1.0, 3.4], color: [[0.32, 0.3, 0.28, 0.75], [0.14, 0.13, 0.12, 0]] });
    director.cut(HAL_AT.clone().add(V(-7.5, 2.2, 7.5)), BATTERY.at.clone().add(V(0, -2.5, 0)), 56);
    tween(2.4, (k) => (nk.batLight.intensity = 3.2 * k), ease.inOut).catch(console.warn);
    nk.batLight.position.copy(LENS).add(V(0, -2, 4));
    await wait(1.6);
    await this.ringSay('ringNk2');
  },

  // ---- 3. Scar on it, before its lens
  async nkScar(nk) {
    const { director, player } = this, sc = nk.scar;
    if (!sc) return;
    sc.holder.visible = true;
    const p0 = LENS.clone().add(V(0, 3, 0));
    sc.place(p0, 0);
    sc.anim.play(still(POSES.hover, 0.5), 0);
    sc.anim.lookAt(this.headOf(player.rig), 0.5);
    for (const k of ['sin', 'carol', 'indigo', 'walker', 'sayd', 'larf']) nk[k]?.anim.lookAt(() => sc.head(), 0.5);
    player.lookAt(() => sc.head(), 0.6);
    director.cut(HAL_AT.clone().add(V(2.4, 1.3, 3.0)), SCAR_AT.clone(), 40);
    await tween(1.6, (k) => sc.place(p0.clone().lerp(SCAR_AT, ease.inOut(k)), 0), ease.linear);
    this.qwClose(sc, 0.05, 1);
    await this.kpSay(sc, 'scarNk1');
    nk.gan.anim.lookAt?.(() => sc.head(), 0.5);
    nk.gan.root.rotation.y = yawTo(nk.gan.root.position, SCAR_AT);
    await this.gClose(nk.gan, 0.05, 0.3, 30);
    await this.gSay('ganNk1', nk.gan);
    this.qwClose(sc, 0.05, -1);
    await this.kpSay(sc, 'scarNk2');
    this.halClose(0.05);
    await this.say('halNk2');
  },

  // ---- 4. The fight in the street while the charge climbs; Scar throws him off her
  async nkFight(nk) {
    const { hud, powers, player, engine, audio } = this, fc = nk.fc, sc = nk.scar;
    powers.attach(this.nkAttach(nk));
    // the dead up out of the yards and the far pavement; the Corps' four in from the sky
    nk.dead.forEach((d, i) => {
      const rig = d.rig, p = d.from.clone();
      rig.root.visible = true;
      d.member = fc.add({ rig, ring: d.ring, side: 'death', kind: 'dead', at: p.clone().add(V(0, -1.8, 0)), damage: 6, anim: d.anim });
      d.member.extAnim = false;
      d.member.mode = 'hold';
      d.member.place(p.clone().add(V(0, -1.8, 0)), yawTo(p, HAL_AT));
      wait(0.2 + i * 0.25).then(() => tween(1.1, (k) => d.member.place(p.clone().add(V(0, -1.8 + 2.4 * ease.out(k), 0)), yawTo(p, HAL_AT)), ease.linear)).then(() => { d.member.mode = 'fight'; d.member.state = 'fight'; }).catch(console.warn);
      nk.ash.emit(24, (q, v) => { q[0] = p.x; q[1] = 0.1; q[2] = p.z; v[0] = (Math.random() - 0.5) * 3; v[1] = Math.random() * 2; v[2] = (Math.random() - 0.5) * 3; }, { life: 1.4, size: [0.3, 1.0], color: [[0.22, 0.2, 0.18, 0.8], [0.1, 0.09, 0.08, 0]] });
    });
    const down = (d, i) => {
      const rig = d.rig, at = V(-24 + (i % 4) * 16, 22 + (i % 2) * 5, -20 - (i % 2) * 8);
      rig.root.visible = true;
      d.member = fc.add({ rig, ring: d.ring, side: 'death', kind: 'dead', at: at.clone(), damage: 6 });
      d.member.place(at, yawTo(at, player.position));
      if (d.wave === 2) this.powers.addTarget(d.member.tg);
    };
    nk.corps.forEach((d, i) => d.wave === 1 && down(d, i));
    // ours into it, each its own way (Styles.js); Atrocitus and Larfleeze too (his orange snatching at the dead, his battery
    // in his arms); Sayd keeps back by Ganthet
    this.nkLoose(nk);
    powers.setCharge(100);
    powers.health = powers.maxHealth ?? 100;
    powers.regen = 1.2;
    Object.assign(powers.enabled, { hud: true, constructs: true, flight: true });
    hud.show(true);
    if (!powers.selected) powers.arm(constructInfo('fist'));
    this.kpTargets(nk);
    nk.marks = this.mpMarks(nk);
    player.lookAt(null);
    this.standDown?.();
    this.giveControl('The dead of the street: green, then a second light');
    hud.tutorial({ kicker: 'Coast City', n: 1, of: 1, title: 'The black battery', html: 'Its charge climbs whatever you do. <b>End the dead</b>: your green, then any of the other lights.' });
    wait(9).then(() => hud.tutorial(null));
    const floor = onFrame(() => (powers.health = Math.max(powers.health, FIGHT.floor)));
    // the charge: up to a hundred while they fight, read out on the way
    const t0 = engine.time;
    let told = 0, thrown = 0;
    nk.charge = FIGHT.from;
    const run = onFrame(() => {
      const t = engine.time - t0;
      // (the second four down out of the sky, two at a time, while the street's thinning and there's time for them)
      const up = fc.members.filter((m) => m.side === 'death' && m.alive).length;
      if (up < 7 && t < FIGHT.time - 12) { const next = nk.corps.filter((d) => d.wave === 2 && !d.member); next.slice(0, 2).forEach((d) => down(d, nk.corps.indexOf(d))); }
      nk.charge = Math.min(1, FIGHT.from + (1 - FIGHT.from) * t / FIGHT.time);
      hud.towers([{ name: 'The black battery', integrity: nk.charge, wreckers: 1, down: false }]);
      nk.batLight.intensity = 3.2 + 2.5 * (nk.charge - FIGHT.from) / (1 - FIGHT.from);
      if (told === 0 && nk.charge > 0.75) { told = 1; this.ringSay('ringNk3'); }
      if (told === 1 && t > 14) { told = 2; this.sgLine('carolNk1', nk.carol?.rig ?? null); }
      if (told === 2 && nk.charge > 0.9) { told = 3; this.ringSay('ringNk4'); wait(2.4).then(() => this.sgLine('halNk3', null)).catch(console.warn); }
      // (up at her and she throws him off: her black beam, and him back across the street)
      if (sc && player.control && engine.time - thrown > 3 && player.position.distanceTo(sc.holder.position) < FIGHT.near) {
        thrown = engine.time;
        const from = sc.ring.getWorldPosition(V(0, 0, 0)), to = player.rig.bonePosition('chest', V(0, 0, 0));
        tween(0.45, (k) => nk.dark.span(from, to, Math.sin(k * Math.PI)), ease.linear).then(() => nk.dark.span(from, to, 0)).catch(console.warn);
        const away = player.position.clone().sub(sc.holder.position).setY(0).normalize();
        player.dash?.(away.add(V(0, -0.3, 0)).normalize(), 26, 0.45);
        powers.health = Math.max(FIGHT.floor, powers.health - 8);
        audio.impact?.(0.9);
        this.director.shake?.(0.3, 0.4);
        if (!nk.toldScar) nk.toldScar = this.sgLine('scarNk3', sc.rig);
      }
    });
    await waitFor(() => nk.charge >= 1);
    run(); floor();
    this.takeControl();
    hud.towers(null);
    hud.show(false); hud.tutorial(null);
  },

  // ---- 5. A hundred percent: the lens gone black; Nekron up the street out of the dark; Hand at his feet; the dead rise
  async nkHundred(nk) {
    const { director, audio, player, engine, ui } = this, fc = nk.fc, n = nk.nekron, h = nk.hand, sc = nk.scar;
    // (everything held: ours out of the battle and down on the street; the dead where they are)
    nk.held = true;
    for (const m of fc.members) if (m.alive) { m.endAction?.(0.4); m.mode = 'hold'; m.point?.(null); m.vel?.set(0, 0, 0); }
    await ui.fade(1, 0.35);
    this.nkBack(nk, NEK_AT);
    // (the dead still up drop back down where they are, as if their strings were cut: they'll be called up again)
    for (const d of [...nk.dead, ...nk.corps]) if (d.member?.alive) { d.member.lightHit('love', d.member.pos.clone()); d.member.lightHit('will', d.member.pos.clone()); }
    await this.touchDownAt(HAL_AT, yawTo(HAL_AT, NEK_AT), null);
    player.place(HAL_AT, yawTo(HAL_AT, NEK_AT));
    for (const k of ['sin', 'carol', 'indigo', 'walker', 'sayd', 'larf']) nk[k]?.anim.lookAt(() => nk.battery.position, 0.5);
    player.lookAt(() => LENS, 0.6);
    director.cut(HAL_AT.clone().add(V(-4.2, 1.4, 5.0)), LENS.clone().add(V(0, -1, 0)), 46);
    await ui.fade(0, 0.45);
    await this.ringSay('ringNk5');
    // the lens: its light gone to black, a ring of white round it
    nk.batLight.color.setRGB(0.85, 0.85, 1.0);
    await tween(1.2, (k) => (nk.batLight.intensity = 5.7 + 4 * Math.sin(k * Math.PI)), ease.linear);
    await this.nkDeath(nk);
    if (sc) { this.qwClose(sc, 0.05, 1); await this.kpSay(sc, 'scarNk4'); }
    // black lightning down the street, east, at its end: him out of it
    for (const k of ['sin', 'carol', 'indigo', 'walker', 'sayd', 'larf']) nk[k]?.anim.lookAt(() => n?.head() ?? NEK_FROM, 0.5);
    player.lookAt(() => n?.head() ?? NEK_FROM, 0.6);
    director.cut(HAL_AT.clone().add(V(-2.4, 1.6, 2.0)), NEK_FROM.clone().add(V(0, 2.4, 0)), 40);
    await wait(0.4);
    await this.nkBolt(nk, NEK_FROM.clone().add(V(-6, 70, -10)), NEK_FROM.clone());
    nk.ash.emit(120, (q, v) => { q[0] = NEK_FROM.x + (Math.random() - 0.5) * 2; q[1] = Math.random() * 2.5; q[2] = NEK_FROM.z + (Math.random() - 0.5) * 2; v[0] = (Math.random() - 0.5) * 3; v[1] = Math.random() * 1.5; v[2] = (Math.random() - 0.5) * 3; }, { life: 3.0, size: [0.8, 2.6], color: [[0.03, 0.03, 0.04, 0.9], [0.01, 0.01, 0.02, 0]] });
    if (n) {
      n.holder.visible = true;
      n.place(NEK_FROM, yawTo(NEK_FROM, HAL_AT));
      n.anim.play(n.loco, 0);
      n.anim.lookAt(this.headOf(player.rig), 0.4);
      // (down the street at a walk: from beside it, as he comes)
      director.cut(NEK_AT.clone().add(V(6, 1.2, 4.6)), NEK_FROM.clone().add(V(0, 1.9, 0)), 36);
      director.move(NEK_AT.clone().add(V(3.4, 1.1, 3.6)), NEK_AT.clone().add(V(2, 2.0, 0)), 9, ease.inOut, 38);
      n.loco.speed = 1.3;
      // (his own death round him wherever he goes: the street dies as he walks up it)
      nk.nekDeath ??= nk.field.add({ at: () => n.holder.position, r: 4.6, death: 1.7, ragged: 0.45 });
      // (and the ground dying round his feet as he comes: ash up off it)
      await tween(NEK_FROM.distanceTo(NEK_AT) / 3.2, (k) => {
        n.place(NEK_FROM.clone().lerp(NEK_AT, k), yawTo(NEK_FROM, HAL_AT));
        const p = n.holder.position;
        nk.ash.emit(2, (q, v) => { const a = Math.random() * Math.PI * 2, rr = 3.6 + Math.random() * 1.6; q[0] = p.x + Math.cos(a) * rr; q[1] = 0.05; q[2] = p.z + Math.sin(a) * rr; v[0] = 0; v[1] = 0.3 + Math.random() * 0.6; v[2] = 0; }, { life: 2.2, size: [0.1, 0.45], color: [[0.18, 0.17, 0.19, 0.6], [0.07, 0.07, 0.08, 0]] });
      }, ease.linear);
      n.loco.speed = 0;
      n.place(NEK_AT, yawTo(NEK_AT, HAL_AT));
      this.qwClose(n, 0.05, 1);
      await this.kpSay(n, 'nekNk1');
      this.qwClose(n, 0.05, 0.35); // (from his left: the scythe stands at his right)
      await this.kpSay(n, 'nekNk2');
      this.halClose(0.05);
      await this.say('halNk4');
      this.qwClose(n, 0.05, 1);
      await this.kpSay(n, 'nekNk3');
      await this.nkUplift(nk);
    }
    // Hand up out of what was his house, to him, and down on a knee
    if (h) {
      const from = HOUSE.clone().add(V(5.4, 0, 11.4)), to = NEK_AT.clone().add(V(-1.6, 0, 1.4));
      h.holder.visible = true;
      h.place(from, yawTo(from, to));
      h.anim.play(h.loco, 0);
      h.anim.lookAt(() => n?.head() ?? to, 0.5);
      // (before him as he comes out of the rubble, going back with him, the battery over his shoulder)
      const dir = to.clone().sub(from).normalize(), side = V(dir.z, 0, -dir.x), dur = from.distanceTo(to) / 1.25;
      const ahead = (p) => p.clone().addScaledVector(dir, 3.0).addScaledVector(side, -0.8).add(V(0, 1.45, 0));
      director.cut(ahead(from), from.clone().add(V(0, 1.4, 0)), 40);
      director.move(ahead(to.clone().addScaledVector(dir, -0.6)), to.clone().addScaledVector(dir, -0.6).add(V(0, 1.4, 0)), dur, ease.linear, 40);
      h.loco.speed = 1.25;
      await tween(dur, (k) => h.place(from.clone().lerp(to, k), yawTo(from, to)), ease.linear);
      h.loco.speed = 0;
      h.place(to, yawTo(to, NEK_AT)); // (turned to him: qwClose frames by his facing, and his back was to it)
      h.anim.play(still(POSES.kneel, 0.4), 0.5);
      await wait(0.6);
      this.qwClose(h, 0.05, 1);
      await this.kpSay(h, 'handNk1');
    }
    nk.gan.anim.lookAt?.(this.headOf(player.rig), 0.5);
    nk.gan.root.rotation.y = yawTo(nk.gan.root.position, player.position); // (gClose frames him by his body's facing)
    player.lookAt(() => nk.gan.bonePosition('head', V(0, 0, 0)), 0.6);
    await this.gClose(nk.gan, 0.05, 0.3, 30);
    await this.gSay('ganNk2', nk.gan);
    // his green on Nekron anyway: through him and out the other side
    if (n) {
      player.lookAt(() => n.head(), 0.6);
      player.autoAnim = false;
      player.animator.play(still(POSES.ringForward, 0.3), 0.25);
      const chest = n.rig.bonePosition('chest', V(0, 0, 0)), from = () => this.ring.getWorldPosition(V(0, 0, 0)), past = chest.clone().add(chest.clone().sub(player.position).setY(0).setLength(14));
      player.animator.reach('R', () => { const s = player.rig.bonePosition('upperArm_R', V(0, 0, 0)); return s.add(chest.clone().sub(s).normalize().multiplyScalar(0.55)); }, { rate: 5 });
      director.cut(HAL_AT.clone().lerp(NEK_AT, 0.5).add(V(-1.2, 1.4, 4.4)), HAL_AT.clone().lerp(NEK_AT, 0.55).add(V(0, 1.6, 0)), 46);
      await wait(0.4);
      audio.constructForm?.(0.8);
      await tween(1.4, (k) => nk.green.set(from(), past, 0.95 * Math.min(1, k * 4) * (1 - Math.max(0, (k - 0.8) / 0.2))), ease.linear);
      nk.green.set(null);
      player.animator.reach('R', null, { rate: 4 });
      player.autoAnim = true;
      this.halClose(0.05);
      await this.say('halNk5');
      // "Rise." The scythe up; the street's dead up off it, and black lightning all over the city
      this.qwClose(n, 0.05, 0.35); // (from his left: the scythe stands at his right)
      await this.kpSay(n, 'nekNk4');
    }
    director.cut(HAL_AT.clone().add(V(-6.5, 3.2, 8.5)), HAL_AT.clone().add(V(4, 1.5, -6)), 58);
    const bolts = (async () => { for (let i = 0; i < 6; i++) { const x = (Math.random() - 0.5) * 180, z = -60 - Math.random() * 120; this.nkBolt(nk, V(x, 90, z), V(x + (Math.random() - 0.5) * 10, 0, z), 0.3).catch(console.warn); await wait(0.35 + Math.random() * 0.4); } })();
    nk.dead.forEach((d, i) => {
      const m = d.member, rig = d.rig;
      const p = (m?.pos ?? d.from).clone().setY(0);
      if (m) fc.drop(m);
      d.member = null;
      rig.root.removeFromParent();
      nk.street.scene.add(rig.root);
      rig.root.visible = true;
      rig.root.position.copy(p).add(V(0, -1.6, 0));
      rig.root.rotation.set(0, yawTo(p, HAL_AT), 0);
      d.rising = true;
      d.anim.play(still(CLAW_UP, 0.4), 0);
      const grave = nk.field.add({ at: p.clone(), r: 2.4, death: 2.2, ragged: 0.6 });
      wait(2.2).then(() => nk.field.remove(grave)).catch(console.warn);
      wait(0.1 + i * 0.18).then(async () => {
        await tween(0.9, (k) => (rig.root.position.y = -1.6 + 1.6 * ease.out(k)), ease.linear);
        await riseFrom(d.anim, CLAW_UP, POSES.stand, 1.0);
      }).catch(console.warn);
    });
    await this.ringSay('ringNk6');
    await bolts;
    if (nk.larf) { this.qwClose(nk.larf, 0.05, 1); await this.kpSay(nk.larf, 'larNk1'); }
    void engine;
  },

  // ---- 5a. A hundred percent: death out of the battery over the street. The grass and the flowers going, the colour draining
  // out of everything, the ground cracking to ash; the lights going out one by one as it reaches them
  async nkDeath(nk) {
    const { director, audio } = this;
    nk.lightsLive = true;
    let r = 3;
    const src = (nk.batDeath = nk.field.add({ at: HOUSE.clone(), r: () => r, death: 1.5, ragged: 0.5 }));
    void src;
    audio.pad?.([27.5, 41.2], 0.04, { cutoff: 220, fadeIn: 1.5 })?.stop?.(9);
    // (low across the front yard, the front coming at us through the grass)
    director.cut(V(-12.6, 0.62, 1.9), V(-2.5, 1.3, -2.6), 54);
    director.move(V(-12.2, 0.55, 2.3), V(-3, 1.0, -2.2), 6.5, ease.inOut, 52);
    // (ash lifting off the ground all along the front as it goes: what it's just killed)
    const front = (n) => { for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, rr = r * (0.92 + Math.random() * 0.16); const x = HOUSE.x + Math.cos(a) * rr, z = HOUSE.z + Math.sin(a) * rr; if (isleSdf(x, z) > -0.5) continue; nk.ash.emit(1, (q, v) => { q[0] = x; q[1] = 0.05 + Math.random() * 0.2; q[2] = z; v[0] = Math.cos(a) * 0.4; v[1] = 0.4 + Math.random() * 0.8; v[2] = Math.sin(a) * 0.4; }, { life: 2.4, size: [0.12, 0.5], color: [[0.2, 0.19, 0.2, 0.7], [0.08, 0.08, 0.09, 0]] }); } };
    await tween(5.5, (k) => { r = 3 + 12 * ease.inOut(k); front(4); }, ease.linear);
    // (the street lamp in it: the death at its foot, and it out)
    director.cut(V(-3.6, 1.3, 15.8), V(-9.6, 5.6, 9.2), 46);
    await tween(2.4, (k) => { r = 15 + 4.5 * k; front(3); }, ease.linear);
    await wait(0.4);
    this.halClose(0.05);
    await this.say('halNk6');
    await this.ringSay('ringNk8');
  },

  // ---- 5b. And the street with it: the island torn up out of Coastville into the sky (scenes/Island.js). The world drops
  // away under it; nothing on it moves
  async nkUplift(nk) {
    const { director, audio, engine, player } = this, isle = nk.isle, n = nk.nekron, street = nk.street;
    street.scene.userData.far = engine.camera.far = 5000;
    engine.camera.updateProjectionMatrix();
    // the scythe up
    nk.scytheAim = n.holder.position.clone().add(V(0, 12, 0));
    await tween(0.8, (k) => (nk.scytheK = ease.inOut(k)), ease.linear);
    // the edge: a crack of black light right round the block, and it coming away (the street's west end, low along it)
    audio.rumble?.(5, 0.7);
    audio.strain?.(3, 0.4);
    audio.impact?.(1.2);
    director.cut(V(-41, 1.1, 16.2), V(-53, -0.6, 11.5), 48);
    director.shake?.(0.25, 4);
    await tween(1.2, (k) => (isle.tearMat.opacity = 0.9 * k), ease.out);
    nk.debrisOn = true;
    await tween(2.6, (k) => isle.lift(6 * k * k), ease.linear);
    // from outside it, the island rising out of the town (the camera with the town: it falls away from us)
    const out = V(150, 30, 125);
    director.shake?.(0.15, 3);
    const look = V(0, -8, 2);
    audio.rumble?.(9, 0.55);
    isle.darkness(0);
    tween(22, (k) => isle.darkness(60 + 2800 * k * k), ease.linear).catch(console.warn);
    await tween(9, (k) => {
      const d = 6 + 124 * ease.inOut(k);
      isle.lift(d);
      isle.tearMat.opacity = 0.9 * (1 - k);
      director.cut(out.clone().add(V(0, -d, 0)), look, 40);
    }, ease.linear);
    // over the edge, down at what it came out of
    director.cut(V(5, 2.2, 38.6), V(12, -150, 80), 64);
    await tween(6, (k) => isle.lift(130 + 170 * ease.out(k)), ease.linear);
    nk.debrisOn = false;
    director.shake?.(0, 0);
    // back on the street, in the sky
    for (const k of ['sin', 'carol', 'indigo', 'walker', 'sayd', 'larf']) nk[k]?.anim.lookAt(() => V(0, -40, 60), 0.4);
    if (nk.carol) { this.qwClose(nk.carol, 0.05, 1); await this.kpSay(nk.carol, 'carolNk2'); }
    await this.ringSay('ringNk7');
    for (const k of ['sin', 'carol', 'indigo', 'walker', 'sayd', 'larf']) nk[k]?.anim.lookAt(() => n.head(), 0.5);
    nk.scytheK = 0;
    this.qwClose(n, 0.05, 1);
    await this.kpSay(n, 'nekNk5');
    player.lookAt(() => n.head(), 0.6);
  },

  // the island as Nekron's coming leaves it, for a chapter started from its own checkpoint: up in the sky, Coastville's lights
  // out under it, the death round the battery and up the street where he walked, and where the dead came up
  nkAfter(nk) {
    const { engine } = this, f = nk.field;
    nk.isle.lift(300);
    nk.isle.darkness(4000);
    nk.isle.tearMat.opacity = 0;
    nk.street.scene.userData.far = engine.camera.far = 5000;
    engine.camera.updateProjectionMatrix();
    f.reset(0, 0);
    // (painted in two goes: the field takes eight sources at a time)
    for (const batch of [[[HOUSE, 19], ...[0, 0.25, 0.5, 0.75, 1].map((k) => [NEK_FROM.clone().lerp(NEK_AT, k), 4.6])], YARDS.map((p) => [p, 2.4])]) {
      const paint = batch.map(([at, r]) => f.add({ at: at.clone(), r, death: 2 }));
      f.update(1.5);
      for (const s of paint) f.remove(s);
    }
    nk.lightsLive = true;
    for (const l of nk.lights) { const d = f.at(l.at.x, l.at.z).death; if (d > 0.4) { l.dead = true; l.set(0); } }
    nk.nekDeath ??= f.add({ at: () => nk.nekron.holder.position, r: 4.6, death: 1.7, ragged: 0.45 });
  },

  // ---- 6. On into the Entity's (story/Entity.js): the street as it is, played on
  async nkEnd(nk) {
    nk.held = true;
    void nk;
  },
};
void makePose; void fall;
// (the street's places, for the chapter after: story/Entity.js)
export const NK = { HAL_AT, NEK_AT, SPOTS, BATTERY, HOUSE, LENS, SCAR_AT };
