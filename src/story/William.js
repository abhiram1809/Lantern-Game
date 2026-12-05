import * as THREE from 'three';
import { wait, tween, ease, onFrame } from '../engine/Time.js';
import { createWilliamHand, blackHand, createScar, createRing } from '../characters/Characters.js';
import { makePose, still, POSES } from '../characters/Poses.js';
import { Particles } from '../fx/Particles.js';
import { glowTexture } from '../fx/Textures.js';
import { loadProps } from '../props/Props.js';
import { HandHouse, HAND_HOUSE_PROPS, HOUSE_LOOK, STREET_Z } from '../scenes/HandHouse.js';
import { Mortuary, MORTUARY_PROPS, TABLE, TABLE_TOP } from '../scenes/Mortuary.js';
import { Ryut, RYUT_PROPS, BATTERY_AT, BATTERY_R, LENS_AT } from '../scenes/Ryut.js';
import { blackRing } from './Exile.js';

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
const SIT_UP = makePose({ hy: -0.82, sx: 0.16, cx: 0.06, nx: 0.1, lLx: -1.52, lRx: -1.5, kL: 0.08, kR: 0.14, lLz: 0.05, lRz: -0.05, aL: [0.32, -0.92, 0.12], eL: 0.25, aR: [-0.32, -0.92, 0.12], eR: 0.25 });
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
    room.updaters.push((dt, t) => { if (this.whActive) w.ash.update(dt, t, engine.camera, engine.renderer); });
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
    c.anim.play(still(makePose({ ...POSES.lieBack, nx: 0.04, kx: 0.02, ky: 0, eL: 0.5, eR: 0.5 }), 0), 0);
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
      // close on his hand on the heart: the ring lit, the heart's light going into it
      { const hp = toHand(); director.cut(hp.clone().add(V(-0.3, 0.22, 0.2)), hp.clone(), 30); }
      await tween(1.2, (k) => { m.heartLight.intensity = 1.3 * (1 - k) + 0.4 * k; m.heartGlow.material.opacity = 0.2 * (1 - k); }, ease.inOut);
      await this.say('blrWh1');
      await wait(0.4);
      await this.say('blrWh2');
    }
    // the black up him from his feet: from the foot of the table, down the length of him
    if (c) {
      director.cut(TABLE.clone().add(V(0.05, 1.25, 1.85)), face().clone().add(V(0, -0.25, 0.4)), 40);
      director.move(TABLE.clone().add(V(0.05, 1.35, 1.55)), face().clone().add(V(0, -0.15, 0.2)), 4.2, ease.inOut, 38);
      audio.riser?.(3.2, 0.3);
      const heart0 = heart.scale.x;
      await tween(3.4, (k) => {
        blackHand(c.rig, k);
        // the heart burned away into his hands as the line passes it
        if (k > 0.55) { const kk = Math.min(1, (k - 0.55) / 0.3); heart.scale.setScalar(heart0 * (1 - kk)); if (Math.random() < 0.4) { const p = heart.position; w.ash.emit(1, (q, v) => { q[0] = p.x; q[1] = p.y; q[2] = p.z; v[0] = (Math.random() - 0.5) * 0.4; v[1] = 0.3; v[2] = (Math.random() - 0.5) * 0.4; }, { life: 1.0, size: [0.06, 0.2], color: [[0.02, 0.018, 0.03, 0.8], [0.01, 0.01, 0.01, 0]] }); } }
      }, ease.linear);
      heart.visible = false;
      m.heartLight.intensity = 0;
      blackHand(c.rig, 1);
      // (Scar, out of the shot, round to the foot of the table: he sits up facing that way)
      if (sc) { sc.place(SCAR_B, yawTo(SCAR_B, LIE_AT)); w.scarLight.position.copy(SCAR_B).add(V(0.3, 1.5, -0.5)); }
      // his eyes, from above
      const f = face();
      director.cut(f.clone().add(V(-0.12, 0.52, 0.12)), f.clone(), 30);
      await wait(1.6);
      audio.heartbeat?.();
      await wait(0.6);
      // and he sits up on the table, from the side
      c.anim.reach('L', null, { rate: 3 });
      c.anim.reach('R', null, { rate: 3 });
      c.body.hold('L', false); c.body.hold('R', false);
      director.cut(TABLE.clone().add(V(-1.7, 1.15, -0.25)), TABLE.clone().add(V(0, 0.95, -0.4)), 40);
      await wait(0.4);
      audio.strain?.(1.4);
      const y0 = c.holder.position.y, y1 = TABLE_TOP + c.hips;
      c.anim.play(still(SIT_UP, 0.4), 2.0);
      await tween(2.0, (k) => { const e = ease.inOut(k); c.holder.rotation.set(-Math.PI / 2 * (1 - e), 0, 0, 'YXZ'); c.holder.position.y = y0 + (y1 - y0) * e; }, ease.linear);
      c.anim.lookAt(() => sc?.rig.bonePosition('head', V(0, 0, 0)) ?? SCAR_AT.clone().add(V(0, 1.1, 0)), 0.6);
      await wait(1.0);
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
    // he raises his hand, the ring on it: from low beside the table
    if (c) {
      const up = V(0, 0, 0);
      c.anim.reach('R', () => up.copy(c.rig.bonePosition('upperArm_R', V(0, 0, 0))).add(V(-0.12, 0.55, -0.12)), { rate: 2.2, pole: V(-0.4, -0.6, 0.6) });
      c.anim.lookAt(() => up, 0.6);
      // (from in front of him, low, back toward the stairs: him on the table, the hand up over him; the lamps' fittings out of it)
      director.cut(TABLE.clone().add(V(-0.9, 1.0, 2.9)), TABLE.clone().add(V(0.1, 1.35, -0.4)), 46);
      await wait(1.6);
      audio.rumble?.(1.0, 2.4);
      const rp = () => w.ring.getWorldPosition(V(0, 0, 0));
      w.ringGlow.material.color.setRGB(0.45, 0.38, 0.85);
      await tween(1.4, (k) => { w.ringGlow.position.copy(rp()); w.ringGlow.scale.setScalar(0.1 + 0.5 * k); w.ringGlow.material.opacity = 0.8 * k; m.setLamp(2, 0.55 * (1 - k)); }, ease.inOut);
    }
    await ui.fade(1, 0.5);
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
