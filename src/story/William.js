import * as THREE from 'three';
import { wait, tween, ease, onFrame } from '../engine/Time.js';
import { createWilliamHand, blackHand, createScar, createRing } from '../characters/Characters.js';
import { makePose, still, blendInto, POSES } from '../characters/Poses.js';
import { Particles } from '../fx/Particles.js';
import { glowTexture } from '../fx/Textures.js';
import { loadProps } from '../props/Props.js';
import { HandHouse, HAND_HOUSE_PROPS, HOUSE_LOOK, STREET_Z } from '../scenes/HandHouse.js';
import { Mortuary, MORTUARY_PROPS, TABLE, TABLE_TOP } from '../scenes/Mortuary.js';
import { Ryut, RYUT_PROPS, BATTERY_AT, BATTERY_R, LENS_AT } from '../scenes/Ryut.js';
import { blackRing } from './Exile.js';
import { seize, riseFrom } from './Rising.js';
import { fingerBones, ownSkin } from './Gym.js';

// Part Ten's cold open (`william`, mixed into story/Night.js): Black Hand's origin, Green Lantern vol. 4 #43. In the comics
// William Hand kills his family and then himself, and Scar, pleased by it, brings up the first black ring and raises him the
// first Black Lantern. The killing is never shown (the user's choice, 2026-12-06): the house from the street, its windows
// going dark one at a time, a sound, the crickets stopping; then the basement, where he lies on his own table with the
// heart of Atrocitus's machine (Part Seven's sting) in his hands. Scar out of the dark; the ring; "William Hand of Earth.
// Rise." (the black rings' word); the black up him, his eyes. He calls them, and on Ryut the battery sends out its rings.
// Ours: the house, the room's staging, the words but the ring's.
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const yawTo = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
// lying on his back on the table, his head to the north wall; sitting up on it, his legs out along it
const LIE_AT = V(TABLE.x, TABLE_TOP + 0.08, TABLE.z + 0.1);
// (the holder at his hips the whole time, on the table: no `hy`, or the hips slide along it as he turns)
const SIT_UP = makePose({ sx: 0.16, cx: 0.06, nx: 0.1, lLx: -1.52, lRx: -1.5, kL: 0.08, kR: 0.14, lLz: 0.05, lRz: -0.05, aL: [0.32, -0.92, 0.12], eL: 0.25, aR: [-0.32, -0.92, 0.12], eR: 0.25 });
// laid out on the table (as whLie puts him), the black's seizure's rest
const LIE_HAND = makePose({ ...POSES.lieBack, nx: 0.04, kx: 0.02, ky: 0, eL: 0.5, eR: 0.5 });
// on the table's edge, his legs over it, his hands on it by his hips; how far the holder goes out to the edge, and where he
// stands off it (east of the table's middle, in its frame)
const SIT_EDGE = makePose({ sx: 0.2, cx: 0.06, nx: 0.16, lLx: -1.42, kL: 1.45, lRx: -1.38, kR: 1.5, lLz: 0.1, lRz: -0.1, fL: 0.3, fR: 0.3, aL: [0.42, -0.85, -0.1], eL: 0.2, aR: [-0.42, -0.85, -0.1], eR: 0.2 });
// (the table's steel is x 0.1 to 0.97 at its rim, 0.79 up: his hips 10 cm inside it)
const EDGE_OUT = 0.36, STAND_X = 0.88, SEAT = 0.1;
// his feet on the tiles off the table, the knees taking it, a hand back on the table's edge
const STEP_DOWN = makePose({ hy: -0.08, sx: 0.24, cx: 0.06, nx: 0.14, lLx: -0.46, kL: 0.82, lRx: -0.4, kR: 0.76, lLz: 0.06, lRz: -0.06, fL: -0.3, fR: -0.3, aL: [0.38, -0.88, -0.25], eL: 0.3, aR: [-0.38, -0.88, -0.25], eR: 0.3 });
// standing to call them: square, the chest up, the head level
const CALL_STAND = makePose({ cx: -0.08, nx: -0.04, kx: -0.02, lLz: 0.06, lRz: -0.06, aL: [0.35, -1, 0.05], eL: 0.2, aR: [-0.35, -1, 0.05], eR: 0.2 });
const SCAR_AT = V(TABLE.x + 0.1, 0, TABLE.z - 1.85); // at the table's head, between it and the wall
const SCAR_B = V(TABLE.x - 1.0, 0, TABLE.z + 1.45); // and where she's gone to when he sits up (he faces his feet): before him, to his right

export const WilliamChapter = {
  async buildWilliam(stage) {
    stage('props', 0);
    await loadProps([...HAND_HOUSE_PROPS, ...MORTUARY_PROPS, ...RYUT_PROPS], (k) => stage('props', k)).catch(console.warn);
    stage('scene', 0);
    this.whFor();
    stage('scene', 1);
    stage('ryut', 1);
    const w = this.wh;
    await this.warmUp(w.house.scene, null, [w.house.scene], (k) => stage('shaders', k * 0.4));
    await this.warmUp(w.room.scene, null, [w.room.scene], (k) => stage('shaders', 0.4 + k * 0.35));
    await this.warmUp(w.ryut.scene, null, [w.ryut.scene], (k) => stage('shaders', 0.75 + k * 0.25));
  },

  whFor() {
    if (this.wh) return this.wh;
    const ch = this.assets.characters, { engine } = this;
    const w = (this.wh = {});
    w.house = new HandHouse({ engine }).build();
    const room = (w.room = this.mortuary ?? new Mortuary({ engine }).build());
    this.mortuary = room;
    // the room as he left it: the fluorescents out, the desk lamp low, the heart gone black (Part Seven drank them)
    room.setLamp(0, 0); room.setLamp(1, 0); room.setLamp(2, 0.8);
    if (room.shelf) room.shelf.visible = false; // (Part Seven's shelf of a shop's stock: not in a mortuary)
    room.drink(1);
    room.heartLight.intensity = 1.3; // (its violet his only light on the table)
    room.heartGlow.material.opacity = 0.2;
    room.stairLight.material.color.setRGB(0.03, 0.025, 0.02); // (the house dark up the stairs)
    // him, on his back on the table, the heart in his hands on his chest
    if (ch.hand) {
      const rig = createWilliamHand(ch.hand);
      rig.root.traverse((o) => { if (o.isMesh) { o.castShadow = !o.userData.twin; o.receiveShadow = true; } });
      // (finger joints, for his fist when he calls them: on a copy of his skin's weights, before the ring goes on, which
      // then rides the finger: story/Gym.js)
      ownSkin(rig);
      w.fingers = fingerBones(rig);
      const c = (w.hand = this.companion(room, rig, { spread: 0, adduct: 0.06, look: 0.6, stances: {}, active: () => this.whActive }));
      c.mode = 'script';
      this.whLie(c);
    }
    // Scar, out of the dark at the table's head when she comes; her own faint light
    if (ch.sayd) {
      const sc = (w.scar = this.companion(room, createScar(ch.sayd), { spread: 0.1, look: 0.75, groundStance: true, active: () => this.whActive }));
      sc.mode = 'stand';
      sc.place(SCAR_AT, 0);
      sc.holder.visible = false;
      w.scarLight = new THREE.PointLight(0x8a3048, 0, 3.2, 2);
      room.scene.add(w.scarLight);
    }
    // the black ring she brings up out of herself
    w.ring = blackRing(createRing());
    w.ring.visible = false;
    room.scene.add(w.ring);
    w.ringGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,255,255,1)', 'rgba(120,90,200,0.3)'), color: new THREE.Color(0.5, 0.42, 0.9), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
    w.ringGlow.scale.setScalar(0.12);
    room.scene.add(w.ringGlow);
    // their black: ash in the air, drawn over what's behind it
    w.ash = new Particles(800, { additive: false, soft: 0.5, puffy: true, gravity: 0.2, drag: 1.4, turbulence: 0.6 });
    room.scene.add(w.ash.points);
    w.sparks = new Particles(400, { additive: true, drag: 0.8, gravity: -0.5, turbulence: 0.4 });
    room.scene.add(w.sparks.points);
    // (the black up off his ring when he calls them: soft and dense, each puff faint, spreading under the ceiling)
    w.plume = new Particles(500, { additive: false, soft: 0.1, puffy: true, gravity: -0.5, drag: 1.1, turbulence: 1.6 });
    room.scene.add(w.plume.points);
    room.updaters.push((dt, t) => { if (this.whActive) for (const p of [w.ash, w.sparks, w.plume]) p.update(dt, t, engine.camera, engine.renderer); });
    // (the ring's light when he calls them: made with the room, dark till then, so lighting it costs no recompile)
    w.callLight = new THREE.PointLight(0x9a86ff, 0, 5, 1.8);
    room.scene.add(w.callLight);
    // ---- Ryut: the battery, and the rings out of it
    w.ryut = this.ry?.set ?? new Ryut({ engine }).build();
    w.rings = this.whRingStream(w.ryut);
    return w;
  },

  // him laid out on the table (the companion's holder pitched onto his back, his head to the north wall)
  whLie(c) {
    c.holder.rotation.order = 'YXZ';
    c.holder.position.copy(LIE_AT);
    c.holder.rotation.set(-Math.PI / 2, 0, 0, 'YXZ');
    c.yaw = 0;
    c.anim.play(still(LIE_HAND, 0), 0);
  },

  // The rings out of the battery: a stream of them up out of its lens and away into the sky, spreading as they go (one
  // instanced draw of small black rings, and their glints); `go(k)` lets them out, 0 .. 1
  whRingStream(set) {
    const n = 1100, geo = new THREE.TorusGeometry(0.22, 0.045, 6, 16); // (bigger than a ring: at this distance one this size reads as a ring)
    const mat = new THREE.MeshStandardMaterial({ color: 0x060608, roughness: 0.3, metalness: 0.9 });
    const mesh = new THREE.InstancedMesh(geo, mat, n);
    mesh.frustumCulled = false;
    mesh.count = 0;
    const glint = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)), new THREE.PointsMaterial({ color: new THREE.Color(0.7, 0.6, 1.25), size: 3.2, sizeAttenuation: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.85 }));
    glint.frustumCulled = false;
    glint.geometry.setDrawRange(0, 0);
    set.scene.add(mesh, glint);
    const from = LENS_AT.clone().add(V(0, 0.4, 0.6));
    const paths = Array.from({ length: n }, () => {
      const a = Math.random() * Math.PI * 2, out = 0.15 + Math.random() * 0.9;
      return { t0: Math.random(), dir: V(Math.sin(a) * out, 1, Math.cos(a) * out * 0.6 + 0.35).normalize(), speed: 34 + Math.random() * 46, spin: V(Math.random(), Math.random(), Math.random()), curve: (Math.random() - 0.5) * 0.4 };
    });
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = V(0, 0, 0), one = V(1, 1, 1);
    let k = 0, clock = 0;
    set.updaters.push((dt) => {
      if (k <= 0) return;
      clock += dt;
      let i = 0;
      const gp = glint.geometry.attributes.position;
      for (const r of paths) {
        const age = clock - r.t0 * 3 * (1 - k * 0.6);
        if (age <= 0 || i >= Math.floor(n * k)) continue;
        const d = age * r.speed;
        p.copy(from).addScaledVector(r.dir, d);
        p.x += r.curve * d * d * 0.004;
        if (d > 900) continue;
        e.set(r.spin.x * age * 9, r.spin.y * age * 9, r.spin.z * age * 9);
        m4.compose(p, q.setFromEuler(e), one);
        mesh.setMatrixAt(i, m4);
        gp.setXYZ(i, p.x, p.y, p.z);
        i++;
      }
      mesh.count = i;
      mesh.instanceMatrix.needsUpdate = true;
      glint.geometry.setDrawRange(0, i);
      gp.needsUpdate = true;
    });
    return { go: (v) => { k = v; if (v > 0 && !clock) clock = 0.0001; } };
  },

  // ---- the chapter
  async handRises() {
    const { ui } = this;
    this.takeControl();
    ui.objective(null);
    ui.clock(this.save.info('william').clock);
    if (!this.wh) {
      ui.loadStart('Part Ten · William Hand', [['props', 'Loading the house', 2], ['scene', 'Building the street and the room', 2], ['ryut', 'Building Ryut', 1], ['shaders', 'Getting the light right', 2]]);
      await this.buildWilliam((k, x) => ui.loadStage(k, x));
    }
    const w = this.wh;
    this.hud.show(false);
    // (Hal isn't here: the player's figure put away)
    this.player.removeFromPhysics?.();
    this.player.object.removeFromParent();
    this.playerActive = false;
    this.whActive = true;
    await this.whStreet(w);
    await this.whRoom(w);
    await this.whRyut(w);
    this.whActive = false;
  },

  // ---- 1. The house from across the street: its windows going out, a sound, the crickets stopping
  async whStreet(w) {
    const { ui, director, audio, engine } = this, h = w.house, g = engine.gradeUniforms;
    this.show(h);
    this.world = 'earth';
    g.uFlash.value = 0;
    const crickets = audio.crickets?.(0.045);
    this.ambience(crickets, audio.wind(0.012));
    director.cut(V(-1.6, 1.5, STREET_Z + 7.5), HOUSE_LOOK.clone().add(V(0, -0.4, 0)), 40);
    director.move(V(-1.1, 1.62, STREET_Z + 4.2), HOUSE_LOOK, 22, ease.inOut, 36);
    ui.loadEnd?.();
    await ui.fade(0, 2.4);
    const out = (i, dur = 0.18) => tween(dur, (k) => h.setWindow(i, 1 - k), ease.linear);
    await wait(2.6);
    await out(4);
    await wait(2.4);
    await out(0);
    await wait(1.9);
    await out(3);
    await wait(2.2);
    // the one sound, muffled through the walls; and then nothing, not even the crickets
    audio.tone?.({ freq: 72, to: 38, attack: 0.003, peak: 0.3, dur: 0.45, wet: 0.55 });
    audio.burst?.({ buffer: audio.brownBuf, from: 420, to: 90, attack: 0.002, peak: 0.42, dur: 0.55, wet: 0.65 });
    crickets?.stop?.(0.3);
    await wait(3.0);
    await out(1);
    await wait(2.6);
    await out(2, 0.4);
    await wait(1.2);
    // the porch's lamp, last
    await tween(0.25, (k) => (h.porchLight.intensity = 3.2 * (1 - k)), ease.linear);
    await wait(1.6);
    // the sign on the lawn, its light still on: their name, their mark
    director.cut(h.signAt.clone().add(V(0.9, 0.35, 3.4)), h.signAt.clone().add(V(0.1, 0, 0)), 30);
    director.move(h.signAt.clone().add(V(0.6, 0.25, 2.4)), h.signAt.clone(), 5, ease.inOut, 28);
    await wait(4.2);
    await ui.fade(1, 1.4);
  },

  // ---- 2. The basement: him on the table, Scar, the ring, the black up him, his eyes
  async whRoom(w) {
    const { ui, director, audio, engine } = this, m = w.room, c = w.hand, sc = w.scar;
    this.show(m);
    this.ambience(audio.hum?.(0.02) ?? audio.wind(0.004));
    const heart = m.heart;
    // the heart in his hands, on his chest
    const onChest = V(0, 0, 0);
    const chestAt = (out) => { c.rig.bonePosition('chest', out); return out.add(V(0, 0.06, 0.02)); };
    if (c) {
      c.anim.update(0.016);
      c.rig.root.updateMatrixWorld(true);
      heart.position.copy(chestAt(onChest));
      const L = V(0, 0, 0), R = V(0, 0, 0);
      // (the elbows out to his sides and down to the table)
      c.anim.reach('L', () => L.copy(heart.position).add(V(0.07, -0.03, 0.02)), { rate: 40, pole: V(1, -0.8, 0.2) });
      c.anim.reach('R', () => R.copy(heart.position).add(V(-0.07, -0.03, 0.02)), { rate: 40, pole: V(-1, -0.8, 0.2) });
      c.body.hold('L', true); c.body.hold('R', true); // (or his idle takes his hands back off it)
      c.anim.lookAt(null);
    }
    const face = () => c?.rig.bonePosition('head', V(0, 0, 0)) ?? LIE_AT.clone().add(V(0, 0.05, -0.75));
    // from the foot of the stairs: the dark room, the lamp low on the desk, him on his table
    director.cut(V(2.2, 1.95, 2.25), TABLE.clone().add(V(0, 0.85, -0.3)), 48);
    director.move(V(1.9, 1.8, 1.7), TABLE.clone().add(V(0, 0.8, -0.4)), 7, ease.inOut, 44);
    await ui.fade(0, 2.0);
    await wait(3.4);
    // his face, from beside the table, still
    { const f = face(); director.cut(f.clone().add(V(-0.75, 0.32, 0.35)), f.clone(), 32); director.move(f.clone().add(V(-0.65, 0.28, 0.25)), f.clone(), 4.5, ease.inOut, 30); }
    audio.heartbeat?.();
    tween(0.9, (k) => (m.heartLight.intensity = 1.3 + 1.2 * Math.sin(k * Math.PI)), ease.linear);
    await wait(3.0);
    // the dark by the drawers moves: Scar out of it
    if (sc) {
      director.cut(V(2.6, 1.45, 0.9), SCAR_AT.clone().add(V(-0.2, 0.9, 0.6)), 44);
      await wait(0.8);
      audio.rift?.(true);
      w.ash.emit(140, (q, v) => { q[0] = SCAR_AT.x + (Math.random() - 0.5) * 1.1; q[1] = Math.random() * 1.6; q[2] = SCAR_AT.z + (Math.random() - 0.5) * 0.9; v[0] = (Math.random() - 0.5) * 0.6; v[1] = 0.2 + Math.random() * 0.4; v[2] = (Math.random() - 0.5) * 0.6; }, { life: 2.2, size: [0.25, 0.7], color: [[0.02, 0.018, 0.028, 0.85], [0.01, 0.01, 0.012, 0]] });
      await wait(0.9);
      sc.holder.visible = true;
      sc.place(SCAR_AT, yawTo(SCAR_AT, LIE_AT));
      sc.anim.lookAt(face, 0.6);
      w.scarLight.position.copy(SCAR_AT).add(V(0, 1.5, 0.5));
      tween(1.2, (k) => (w.scarLight.intensity = 1.1 * k), ease.inOut);
      await wait(1.8);
      const sClose = (dist = 1.15, side = 1) => { const hh = sc.rig.bonePosition('head', V(0, 0, 0)), f = V(Math.sin(sc.yaw), 0, Math.cos(sc.yaw)), r = V(-f.z, 0, f.x); director.cut(hh.clone().addScaledVector(f, dist).addScaledVector(r, 0.35 * side).add(V(0, -0.18, 0)), hh.clone().add(V(0, -0.03, 0)), 32); };
      sClose();
      await this.perform(sc.body, 'scarWh1');
      // over her shoulder, him on the table before her
      director.cut(SCAR_AT.clone().add(V(0.55, 1.5, -0.55)), face().clone().add(V(0, -0.1, 0.3)), 40);
      await this.perform(sc.body, 'scarWh2');
      // she brings it up out of herself: turned away, her head down, the black at her mouth; then it hangs in the air
      // before her face
      director.cut(SCAR_AT.clone().add(V(-1.35, 1.05, 0.5)), SCAR_AT.clone().add(V(0, 0.95, 0)), 36);
      sc.anim.lookAt(() => SCAR_AT.clone().add(V(0, 0.2, 0.6)), 0.6);
      sc.anim.play(still(makePose({ sx: 0.35, cx: 0.25, nx: 0.3, kx: 0.06 }), 0.6), 0.6);
      audio.growl?.(1.6, 0.6);
      const mouth = () => sc.rig.bonePosition('head', V(0, 0, 0)).add(V(Math.sin(sc.yaw) * 0.07, -0.05, Math.cos(sc.yaw) * 0.07));
      await tween(1.6, (k) => {
        w.ringGlow.position.copy(mouth());
        w.ringGlow.material.opacity = 0.7 * k;
        w.ringGlow.material.color.setRGB(0.25 + 0.2 * k, 0.2, 0.45 + 0.4 * k);
        if (Math.random() < 0.5) { const p = w.ringGlow.position; w.ash.emit(1, (q, v) => { q[0] = p.x; q[1] = p.y; q[2] = p.z; v[0] = (Math.random() - 0.5) * 0.3; v[1] = -0.2; v[2] = (Math.random() - 0.5) * 0.3; }, { life: 0.8, size: [0.05, 0.14], color: [[0.02, 0.018, 0.03, 0.8], [0.01, 0.01, 0.01, 0]] }); }
      }, ease.linear);
      w.ring.visible = true;
      w.ring.scale.setScalar(1.7);
      const fwd = V(Math.sin(sc.yaw), 0, Math.cos(sc.yaw)), m0 = mouth(), hang = m0.clone().addScaledVector(fwd, 0.3).add(V(0, 0.04, 0));
      let spin = 0;
      const turning = onFrame((dt) => { spin += dt * 0.8; w.ring.rotation.set(0.5, spin, 0.2); w.ringGlow.position.copy(w.ring.position); });
      sc.anim.play(sc.loco, 1.0);
      sc.anim.lookAt(() => w.ring.position, 0.6);
      await tween(1.1, (k) => { w.ring.position.lerpVectors(m0, hang, ease.out(k)); w.ringGlow.material.opacity = 0.7 * (1 - k) + 0.3 * k; }, ease.linear);
      // her face, the ring hanging before it: from in front of her, a little to her right
      { const hh = sc.rig.bonePosition('head', V(0, 0, 0)), r = V(-fwd.z, 0, fwd.x), mid = hh.clone().lerp(hang, 0.5); director.cut(mid.clone().addScaledVector(fwd, 0.95).addScaledVector(r, -0.28).add(V(0, -0.04, 0)), mid, 30); }
      await this.perform(sc.body, 'scarWh3');
      // it goes to him by itself, out of the air and onto his hand on the heart
      turning();
      const from = w.ring.position.clone();
      sc.anim.lookAt(face, 0.6);
      const toHand = () => c.rig.bonePosition('hand_R', V(0, 0, 0));
      { const hp = toHand(); director.cut(hp.clone().add(V(-0.55, 0.35, 0.45)), hp.clone().lerp(from, 0.4), 36); }
      audio.ringChime?.();
      await tween(1.5, (k) => { const e = ease.inOut(k); w.ring.position.lerpVectors(from, toHand(), e).y += Math.sin(k * Math.PI) * 0.12; w.ring.rotation.y += 0.2; w.ringGlow.position.copy(w.ring.position); w.ringGlow.material.opacity = 0.3 * (1 - k); }, ease.linear);
      w.ring.scale.setScalar(1);
      this.attachRing(w.ring, c.rig, 'middle', 'R');
      // (its light on him from now on, faint: the one light on his body and his hands in what follows, till the call)
      const rp = V(0, 0, 0);
      w.ringLit = onFrame(() => w.callLight.position.copy(w.ring.getWorldPosition(rp)).add(V(0, 0.28, 0.05))); // (over the hand: at it, it burned a white spot into the close-up)
      tween(1.5, (k) => (w.callLight.intensity = 0.3 * k), ease.inOut);
      // close on his hand on the heart: the ring lit, the heart's light going into it (from far enough off for a hand: at a
      // forearm's length the frame was one finger, a mitten's, and the heart's facets)
      { const hp = toHand(); director.cut(hp.clone().add(V(-0.5, 0.5, 0.42)), hp.clone().add(V(0, -0.02, 0)), 34); }
      await tween(1.2, (k) => { m.heartLight.intensity = 1.3 * (1 - k) + 0.4 * k; m.heartGlow.material.opacity = 0.2 * (1 - k); }, ease.inOut);
      await this.say('blrWh1');
      await wait(0.4);
      await this.say('blrWh2');
    }
    // the black up him from his feet: from the foot of the table, down the length of him; it takes him as it comes (the body
    // seized, arched off the steel, jerking: it was a calm sweep up a still body)
    if (c) {
      director.cut(TABLE.clone().add(V(0.05, 1.25, 1.85)), face().clone().add(V(0, -0.25, 0.4)), 40);
      director.move(TABLE.clone().add(V(0.05, 1.35, 1.55)), face().clone().add(V(0, -0.15, 0.2)), 3.2, ease.inOut, 38);
      audio.riser?.(2.6, 0.32);
      audio.growl?.(1.6, 0.7);
      const heart0 = heart.scale.x, st = { k: 0, calm: 0 };
      c.body.hold('L', false); c.body.hold('R', false);
      c.anim.reach('L', null, { rate: 8 }); c.anim.reach('R', null, { rate: 8 });
      c.anim.play(seize(LIE_HAND, st), 0.12);
      director.shake?.(0.04, 2.6);
      await tween(2.6, (k) => {
        blackHand(c.rig, k);
        st.k = Math.min(1, Math.max(0, (k - 0.15) * 2.2)); // (from when it's past his knees)
        // the heart burned away into his hands as the line passes it
        if (k > 0.55) { const kk = Math.min(1, (k - 0.55) / 0.3); heart.scale.setScalar(heart0 * (1 - kk)); if (Math.random() < 0.5) { const p = heart.position; w.ash.emit(1, (q, v) => { q[0] = p.x; q[1] = p.y; q[2] = p.z; v[0] = (Math.random() - 0.5) * 0.4; v[1] = 0.3; v[2] = (Math.random() - 0.5) * 0.4; }, { life: 1.0, size: [0.06, 0.2], color: [[0.02, 0.018, 0.03, 0.8], [0.01, 0.01, 0.01, 0]] }); } }
        // (the black's edge crackling up him)
        if (Math.random() < 0.5) { const p = c.holder.position, along = (k - 0.5) * 1.7; w.ash.emit(1, (q, v) => { q[0] = p.x + (Math.random() - 0.5) * 0.4; q[1] = p.y + 0.12; q[2] = p.z - along; v[0] = (Math.random() - 0.5) * 0.4; v[1] = 0.5 + Math.random() * 0.5; v[2] = (Math.random() - 0.5) * 0.4; }, { life: 0.9, size: [0.08, 0.25], color: [[0.02, 0.018, 0.03, 0.85], [0.01, 0.01, 0.01, 0]] }); }
      }, ease.linear);
      heart.visible = false;
      m.heartLight.intensity = 0;
      blackHand(c.rig, 1);
      // (it lets go of him: dropped back flat onto the steel, his hands down onto it by his hips: the lying pose alone held
      // his forearms up off his belly, which the heart had hidden)
      const restAt = (side, out) => { rig.bonePosition(`upperArm_${side}`, out); out.z += 0.42; out.x += side === 'L' ? 0.08 : -0.08; out.y = TABLE_TOP - 0.02; return out; };
      const rL = V(0, 0, 0), rR = V(0, 0, 0), rig = c.rig;
      c.anim.reach('L', () => restAt('L', rL), { rate: 7, pole: V(0.7, 0, -0.7) });
      c.anim.reach('R', () => restAt('R', rR), { rate: 7, pole: V(-0.7, 0, -0.7) });
      await tween(0.4, (k) => { st.calm = k; st.k = 1 - k; }, ease.in);
      audio.impact?.(0.18);
      // (Scar, out of the shot, round to the foot of the table: he sits up facing that way)
      if (sc) { sc.place(SCAR_B, yawTo(SCAR_B, LIE_AT)); w.scarLight.position.copy(SCAR_B).add(V(0.3, 1.5, -0.5)); }
      // his eyes, from above: shut, then open, white
      const f = face();
      director.cut(f.clone().add(V(-0.12, 0.52, 0.12)), f.clone(), 30);
      await wait(1.3);
      audio.heartbeat?.();
      await wait(0.5);
      // and he sits up, all at once: thrown up off the steel from the hips by the ring (from the side), over a little
      // forward and back, a breath dragged in
      // (his legs flexed at the hips as fast as the body comes up, so they stay along the table; the throw past upright in
      // his back, not the holder, or they'd dip into the steel)
      const rise = { k: 0, over: 0 };
      c.anim.reach('L', null, { rate: 5 }); c.anim.reach('R', null, { rate: 5 }); // (his hands come up with him, onto his thighs)
      c.anim.play((out) => { blendInto(out, LIE_HAND, SIT_UP, rise.k); out.sx += rise.over * 0.7; out.cx += rise.over * 0.35; out.nx += rise.over * 0.55; return out; }, 0.05);
      director.cut(TABLE.clone().add(V(-1.85, 1.2, -0.3)), TABLE.clone().add(V(0, 1.15, -0.2)), 46);
      await wait(0.25);
      audio.strain?.(0.9);
      audio.impact?.(0.35);
      const y0 = c.holder.position.y, y1 = TABLE_TOP + SEAT;
      director.shake?.(0.05, 0.35);
      await tween(0.55, (k) => {
        const e = 1 - Math.pow(1 - k, 3);
        rise.k = e;
        rise.over = 0.34 * Math.sin(Math.PI * Math.min(1, Math.max(0, (k - 0.3) / 0.7)));
        c.holder.rotation.set(-Math.PI / 2 * (1 - e), 0, 0, 'YXZ');
        c.holder.position.y = y0 + (y1 - y0) * e;
      }, ease.linear);
      c.holder.rotation.set(0, 0, 0, 'YXZ');
      // (a breath dragged in: the chest up, the head back a little, and out again)
      await tween(0.8, (k) => (rise.over = -0.12 * Math.sin(k * Math.PI)), ease.inOut);
      c.anim.lookAt(() => sc?.rig.bonePosition('head', V(0, 0, 0)) ?? SCAR_AT.clone().add(V(0, 1.1, 0)), 0.6);
      await wait(0.8);
      // his face, turned to her: from beside her, over her shoulder
      { const hh = face(), to = V(SCAR_B.x, hh.y, SCAR_B.z), d = to.clone().sub(hh).normalize(), r = V(-d.z, 0, d.x); director.cut(hh.clone().addScaledVector(d, 1.15).addScaledVector(r, 0.38).add(V(0, -0.04, 0)), hh.clone().add(V(0, -0.03, 0)), 30); }
      await this.perform(c.body, 'dhandWh1');
      await wait(0.3);
      await this.perform(c.body, 'dhandWh2');
    }
    if (sc) {
      const hh = sc.rig.bonePosition('head', V(0, 0, 0)), f = V(Math.sin(sc.yaw), 0, Math.cos(sc.yaw));
      director.cut(hh.clone().addScaledVector(f, 1.05).add(V(0.3, -0.16, 0)), hh.clone(), 32);
      await this.perform(sc.body, 'scarWh4');
    }
    if (c) await this.whCall(w, c);
    await ui.fade(1, 0.5);
  },

  // ---- He calls them: off the table onto his feet, and up with his ring hand into a fist, the black off it in a column
  // and the basement's lamps going out round him one by one, its light the only light left. (It was one arm reached up
  // by the IK, its hand flat and splayed, from where he sat: "nothing looks right".)
  async whCall(w, c) {
    const { director, audio } = this, m = w.room, rig = c.rig, fingers = w.fingers;
    const sh = V(0, 0, 0), tgtR = V(0, 0, 0), tgtL = V(0, 0, 0);
    // ---- the legs swung off the table's east side, turning to sit on its edge (from the table's foot, wide)
    director.cut(TABLE.clone().add(V(-0.6, 1.35, 2.6)), TABLE.clone().add(V(0.45, 0.95, -0.1)), 42);
    c.anim.lookAt(null);
    // (his knees held straight till his thighs are out past the table's edge, or his shins went down through it)
    const swing = { k: 0 };
    c.anim.play((out) => {
      blendInto(out, SIT_UP, SIT_EDGE, swing.k);
      const b = Math.max(0, Math.min(1, (swing.k - 0.32) / 0.53)), kb = b * b * (3 - 2 * b), lift = 0.28 * Math.sin(Math.PI * swing.k);
      out.lLx -= lift; out.lRx -= lift;
      out.kL = SIT_UP.kL + (SIT_EDGE.kL - SIT_UP.kL) * kb; out.kR = SIT_UP.kR + (SIT_EDGE.kR - SIT_UP.kR) * kb;
      out.fL = SIT_UP.fL + (SIT_EDGE.fL - SIT_UP.fL) * kb; out.fR = SIT_UP.fR + (SIT_EDGE.fR - SIT_UP.fR) * kb;
      return out;
    }, 0.1);
    const p0 = c.holder.position.clone(), p1 = p0.clone().add(V(EDGE_OUT, 0, 0.12));
    await tween(1.1, (k) => {
      const e = ease.inOut(k);
      swing.k = e;
      c.holder.position.lerpVectors(p0, p1, e);
      c.holder.rotation.set(0, (Math.PI / 2) * e, 0, 'YXZ');
    }, ease.linear);
    c.yaw = Math.PI / 2;
    c.anim.play(still(SIT_EDGE, 0.5), 0.1);
    await wait(0.35);
    // ---- down off it onto the floor (his feet onto the tiles, close, from low: the push off is in the cut)
    const stand = V(TABLE.x + STAND_X, c.hips, TABLE.z + 0.02);
    director.cut(V(TABLE.x + STAND_X + 1.25, 0.32, TABLE.z + 0.75), V(TABLE.x + STAND_X, 0.2, TABLE.z + 0.02), 44);
    c.anim.play(still(STEP_DOWN, 0), 0.14);
    const pf = c.holder.position.clone();
    await tween(0.3, (k) => c.holder.position.lerpVectors(pf, stand, k * k), ease.linear);
    audio.land?.(0.3); audio.step?.('stone');
    c.holder.position.copy(stand);
    await wait(0.3);
    // (straightening out of it, slowly, looking down at nothing; then his head up: from his front, to his left)
    director.cut(V(2.5, 1.25, stand.z - 1.6), V(stand.x, 1.15, stand.z), 44);
    director.move(V(2.45, 1.3, stand.z - 1.45), V(stand.x, 1.35, stand.z), 1.4, ease.inOut, 42);
    await riseFrom(c.anim, STEP_DOWN, CALL_STAND, 1.1);
    c.anim.play(still(CALL_STAND, 0.6), 0.2);
    c.place(V(stand.x, 0, stand.z), Math.PI / 2);
    tween(1.2, (k) => (w.callLight.intensity = 0.3 + 0.15 * k), ease.inOut);
    // ---- the call: from low in front of him (east, by the drawers), looking up at him
    const yaw = Math.PI / 2, fwd = V(Math.sin(yaw), 0, Math.cos(yaw)), left = V(Math.cos(yaw), 0, -Math.sin(yaw));
    // (south-east of him, past the drawers' end: the room's east wall is the drawers, x 2.84 on)
    director.cut(V(2.62, 0.5, stand.z + 1.95), V(stand.x, 1.3, stand.z), 50);
    director.move(V(2.5, 0.45, stand.z + 1.7), V(stand.x, 1.45, stand.z), 4.8, ease.inOut, 48);
    await wait(0.5);
    // both arms out from his sides, slowly, the hands open and clawed; then the ring hand up over him, closing into a fist as
    // it goes, the ring's face out to us. (Each hand's target 92-95% of the arm's own length from the shoulder, on a direction
    // eased from one to the next: out of reach the arm locks straight and shakes; at 88% the elbow was bent a third)
    const len = rig.bonePosition('upperArm_R', V(0, 0, 0)).distanceTo(rig.bonePosition('foreArm_R', sh)) + sh.distanceTo(rig.bonePosition('hand_R', tgtR));
    const dirOf = (side, outK, fwdK, upK, to) => to.copy(side === 'L' ? left : V(-left.x, 0, -left.z)).multiplyScalar(outK).addScaledVector(fwd, fwdK).add(V(0, upK, 0)).normalize();
    const HANG = { out: 0.18, fwd: 0.16, up: -1 }, OUT = { out: 0.78, fwd: 0.28, up: -0.6 }, OVER = { out: 0.22, fwd: 0.18, up: 1 };
    const dL = V(0, 0, 0), dR = V(0, 0, 0), dA = V(0, 0, 0), dB = V(0, 0, 0), shL = V(0, 0, 0), shR = V(0, 0, 0);
    const open = { k: 0 }, up = { k: 0 };
    const mix = (side, k, from, to, out) => { dirOf(side, from.out, from.fwd, from.up, dA); dirOf(side, to.out, to.fwd, to.up, dB); return out.copy(dA).lerp(dB, k).normalize(); };
    c.body.hold('L', true); c.body.hold('R', true);
    c.anim.reach('L', () => { mix('L', open.k, HANG, OUT, dL); return tgtL.copy(rig.bonePosition('upperArm_L', shL)).addScaledVector(dL, len * 0.92); }, { rate: 3, pole: V(0.7, -0.5, -0.5) });
    c.anim.reach('R', () => {
      mix('R', open.k, HANG, OUT, dR);
      // (up past the side, the arm swept out and over: the elbow last to straighten)
      if (up.k > 0) { mix('R', up.k, OUT, OVER, dA); dR.copy(dA); }
      return tgtR.copy(rig.bonePosition('upperArm_R', shR)).addScaledVector(dR, len * (0.92 + 0.03 * up.k - 0.1 * Math.sin(up.k * Math.PI)));
    }, { rate: 3, pole: V(-0.8, -0.3, -0.3) });
    audio.rumble?.(3.2, 0.4);
    await tween(1.6, (k) => { open.k = ease.inOut(k); fingers?.set('L', 0.5 * open.k, 0.85 * open.k, 0.25 * open.k); fingers?.set('R', 0.5 * open.k, 0.85 * open.k, 0.25 * open.k); m.setLamp(2, 0.8 * (1 - 0.4 * open.k) * (0.85 + 0.15 * Math.random())); }, ease.linear);
    await wait(0.3);
    c.anim.lookAt(() => V(stand.x + 0.5, 3.4, stand.z), 0.5);
    c.anim.reach('R', c.anim.arms.R.target, { rate: 3, pole: V(-1, 0.1, 0.25) });
    // (a fist is a grip round nothing: the gym's grip round a bar as thin as a fist's hollow, so the fingertips close on the
    // palm and don't go into it; the wrist bent forward, the knuckles and the ring on them toward us)
    const fist = fingers?.grip('R', 0.008).curl ?? [1.3, 1.4];
    const knuckles = V(0, 1, 0).multiplyScalar(0.75).addScaledVector(fwd, 0.66).normalize(), dorsum = V(0, 1, 0).multiplyScalar(0.66).addScaledVector(fwd, -0.75).normalize();
    const unturn = this.showHand(c.anim, rig, 'R', () => V(0, 1, 0).lerp(dorsum, up.k).normalize(), () => V(0, 1, 0).lerp(knuckles, up.k).normalize(), 2.5);
    audio.riser?.(1.4, 0.4);
    await tween(1.25, (k) => { up.k = ease.inOut(k); const f = ease.inOut(Math.min(1, Math.max(0, (k - 0.5) / 0.5))); fingers?.set('R', 0.5 + (fist[0] - 0.5) * f, 0.85 + (fist[1] - 0.85) * f, 0.25 + 0.75 * f); }, ease.linear);
    // ---- the fist and the ring, close, from under it: the black out of the ring and up into the dark, the lamps dying
    const ringAt = () => w.ring.getWorldPosition(V(0, 0, 0));
    { const r0 = ringAt(); director.cut(r0.clone().addScaledVector(fwd, 0.72).add(V(0, -0.22, 0.24)), r0.clone().add(V(0, 0.1, 0)), 40); }
    w.callLight.position.copy(ringAt()).add(V(0, 0.12, 0));
    w.ringGlow.material.color.setRGB(0.5, 0.4, 0.95);
    audio.ringChime?.();
    const lamps = [0, 1, 2];
    w.ringLit?.();
    const flow = onFrame((dt) => {
      const r = ringAt();
      w.callLight.position.copy(r).add(V(0, 0.12, 0));
      w.ringGlow.position.copy(r).add(V(0, 0.07, 0));
      // (the column: dark smoke rising off the ring fast and spreading under the ceiling; violet sparks in it)
      w.plume.emit(Math.ceil(dt * 170), (q, v) => { q[0] = r.x + (Math.random() - 0.5) * 0.05; q[1] = r.y + 0.03; q[2] = r.z + (Math.random() - 0.5) * 0.05; v[0] = (Math.random() - 0.5) * 0.35; v[1] = 1.7 + Math.random() * 1.1; v[2] = (Math.random() - 0.5) * 0.35; }, { life: 1.4, size: [0.07, 0.85], color: [[0.012, 0.01, 0.02, 0.42], [0.006, 0.005, 0.01, 0]] });
      w.sparks.emit(Math.ceil(dt * 26), (q, v) => { q[0] = r.x; q[1] = r.y + 0.05; q[2] = r.z; v[0] = (Math.random() - 0.5) * 0.7; v[1] = 1.8 + Math.random() * 2.2; v[2] = (Math.random() - 0.5) * 0.7; }, { life: 0.6, size: [0.025, 0], color: [[0.9, 0.75, 1.8, 1], [0.3, 0.2, 0.8, 0]] });
      w.sparks.emit(Math.ceil(dt * 40), (q, v) => { q[0] = r.x + (Math.random() - 0.5) * 0.04; q[1] = r.y + 0.06; q[2] = r.z + (Math.random() - 0.5) * 0.04; v[0] = (Math.random() - 0.5) * 0.25; v[1] = 2.2 + Math.random() * 1.2; v[2] = (Math.random() - 0.5) * 0.25; }, { life: 0.45, size: [0.12, 0.3], color: [[0.22, 0.15, 0.55, 0.3], [0.06, 0.03, 0.2, 0]] });
    });
    const lit0 = w.callLight.intensity;
    // (its glow over the fist, not on the ring: the ring's own face shows under it)
    await tween(0.6, (k) => { w.callLight.intensity = lit0 + (1.25 - lit0) * k; w.ringGlow.scale.setScalar(0.06 + 0.16 * k); w.ringGlow.material.opacity = 0.6 * k; }, ease.out);
    // (each lamp out: a flicker, a pop and dark)
    for (const i of lamps) {
      const hi = i === 2 ? 0.8 : 0.22; // (the tubes were out: they sputter in it, dimly; the desk lamp flickers from where it was)
      for (let f = 0; f < 3; f++) { m.setLamp(i, hi * (0.3 + 0.7 * Math.random())); await wait(0.05 + Math.random() * 0.05); m.setLamp(i, 0.02); await wait(0.04 + Math.random() * 0.03); }
      m.setLamp(i, 0);
      audio.impact?.(0.12);
      await wait(0.22);
    }
    // ---- him under it, from low: his face lit from above by its light, the white of his eyes, the black going up
    director.cut(V(2.6, 0.72, stand.z - 0.6), V(stand.x, 1.65, stand.z), 40);
    director.move(V(2.4, 0.78, stand.z - 0.5), V(stand.x, 1.75, stand.z), 3.0, ease.inOut, 38);
    audio.rumble?.(2.2, 0.45);
    await wait(2.6);
    flow();
    void unturn;
  },

  // ---- 3. Ryut: the battery's lens, black light, and its rings out of it in their thousands, away to every world
  async whRyut(w) {
    const { ui, director, audio } = this, set = w.ryut;
    this.show(set);
    this.ambience(audio.wind(0.05), audio.pad([24.5, 36.7, 49], 0.03, { cutoff: 220, fadeIn: 2 }));
    set.wake(0.25);
    director.cut(BATTERY_AT.clone().add(V(5.5, 1.0, BATTERY_R + 9)), BATTERY_AT.clone().add(V(0, 0.6, 0)), 40);
    await ui.fade(0, 0.8);
    await wait(0.6);
    w.rings.go(0.4);
    this.say('blrWh3').catch(console.warn);
    await wait(1.6);
    // from the crater's rim with Ryut's sun at the camera's back, looking up the stream of them into the black
    const sun = set.sky.userData.uniforms.uSunDir.value, toward = V(sun.x, 0, sun.z).normalize();
    director.cut(BATTERY_AT.clone().addScaledVector(toward, 16).add(V(0, 3.5, 0)), BATTERY_AT.clone().addScaledVector(toward, -6).add(V(0, 30, 0)), 58);
    director.move(BATTERY_AT.clone().addScaledVector(toward, 19).add(V(0, 4.0, 0)), BATTERY_AT.clone().addScaledVector(toward, -16).add(V(0, 70, 0)), 6, ease.inOut, 62);
    w.rings.go(1);
    set.wake(0); // (its glow from under the camera washed the sky white)
    audio.riser?.(4, 0.4);
    await wait(5.4);
    await ui.fade(1, 1.6);
    this.ambience();
    await wait(0.6);
  },
};
