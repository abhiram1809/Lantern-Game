import * as THREE from 'three';
import { wait, tween, ease, onFrame } from '../engine/Time.js';
import { createCorpsman, createRing } from '../characters/Characters.js';
import { still, POSES } from '../characters/Poses.js';
import { Particles } from '../fx/Particles.js';
import { loadProps, prop, hasProp } from '../props/Props.js';
import { Ryut, RYUT_PROPS, CRATER, BATTERY_AT, BATTERY_R, LENS_AT, ARRIVE, ryutGround } from '../scenes/Ryut.js';

// Part Nine's sting (`ryut`, mixed into story/Rage.js; the part's last checkpoint): the comics' prelude to Blackest Night.
// Ash and Saarek, Green Lanterns sent by the Guardian Scar to find the Anti-Monitor's body (Saarek can speak with the
// dead), come to Ryut in Sector 666 and find the Black Central Battery; at its touch Saarek says they've woken something,
// the dead so loud they deafen him, and two monstrous hands come up out of the ground under them. Ours: the words, the
// place as built, the hands (`ryHand`), and the end: their two rings in the ash going out, and the battery's light.
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const yawTo = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
export const HANDS_PROP = 'bone_arm'; // (CohiTrippy's skeletal arm, CC BY: `ryHand` builds one of bone if it's missing)
const ARM = { scale: 6.2, flip: true, wrist: 0.19, spin: 0 }; // (`wrist`: how far its wrist is from its middle, toward the fingers) // (how big, and whether its fingers are at its -Z end: stood up by `ryHand`)

export const StingChapter = {
  async buildSting(stage) {
    stage('props', 0);
    await loadProps([...RYUT_PROPS, HANDS_PROP], (k) => stage('props', k)).catch(console.warn);
    stage('ryut', 0);
    this.ryFor();
    stage('ryut', 1);
    await this.warmUp(this.ry.set.scene, null, [this.ry.set.scene], (k) => stage('shaders', k));
  },

  ryFor() {
    if (this.ry) return this.ry;
    const ch = this.assets.characters, { engine } = this;
    const st = (this.ry = {});
    const set = (st.set = new Ryut({ engine }).build());
    // Ash of Sector 658 (a tattooed purple humanoid: the comics') and Saarek, both from Abin Sur's scan as the Corps' rank
    // and file are; their rings on their hands
    const ash = createCorpsman(ch.abin, { seed: 658 });
    ash.su.uSkin.value.setRGB(0.36, 0.2, 0.5);
    const saa = createCorpsman(ch.abin, { seed: 773 });
    saa.su.uSkin.value.setRGB(0.62, 0.66, 0.7);
    saa.su.uIrisCol.value.setRGB(0.8, 0.85, 0.9);
    saa.su.uEyeGlow.value = 0.2;
    st.rings = [];
    // (no stance of Kilowog's: hands on hips held a slimmer body's arms out; their arms are the mocap's)
    st.ash = this.companion(set, ash, { spread: 0, adduct: 0.06, look: 0.7, stances: {}, groundStance: true, active: () => this.ryActive });
    st.saa = this.companion(set, saa, { spread: 0, adduct: 0.06, look: 0.7, stances: {}, groundStance: true, active: () => this.ryActive });
    for (const c of [st.ash, st.saa]) { const r = createRing(); this.attachRing(r, c.rig); st.rings.push(r); c.mode = 'script'; c.holder.visible = false; c.ring = r; }
    // the hands, sunk out of sight under the crater
    st.hands = [0, 1].map((i) => this.ryHand(set, i));
    st.dust = new Particles(900, { additive: false, soft: 0.5, puffy: true, gravity: -1.5, drag: 1.2, turbulence: 0.8 });
    set.scene.add(st.dust.points);
    set.updaters.push((dt, t) => { if (this.ryActive) st.dust.update(dt, t, engine.camera, engine.renderer); });
    return st;
  },

  // One of the hands: the downloaded skeletal hand if it's there, or one built of bone: a palm, four fingers of three
  // joints and a thumb, its forearm's two bones down into the ground. Facing +Z, palm up, fingers up at rest; `curl(k)`
  // closes the fingers; its root at its wrist. (6 m long, palm to fingertips)
  ryHand(set, i) {
    const root = new THREE.Group(), bone = new THREE.MeshStandardMaterial({ color: 0x3a3632, roughness: 0.78, metalness: 0.05 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x0c0b0b, roughness: 0.9 });
    const fingers = [];
    let bend = null;
    if (hasProp(HANDS_PROP)) {
      // the arm stood up out of the ground, its fingers up, its wrist at the root (the prop is centred, the wrist about
      // its middle); bent forward over what it closes on about a pivot there
      const h = prop(HANDS_PROP, { ownMaterials: true });
      h.traverse((m) => { if (m.isMesh) { m.material.color.multiplyScalar(0.62); m.castShadow = m.receiveShadow = true; } });
      h.rotation.set(ARM.flip ? Math.PI / 2 : -Math.PI / 2, 0, 0);
      h.position.y = -ARM.wrist; // (its wrist at the root)
      const spin = new THREE.Group(); // (its palm turned to what it closes on)
      spin.rotation.y = ARM.spin;
      spin.add(h);
      bend = new THREE.Group();
      bend.add(spin);
      root.add(bend);
      root.scale.setScalar(ARM.scale);
    } else {
      // (bones as tapered capsules with knuckle knobs)
      const seg = (len, r0, r1) => { const g = new THREE.CylinderGeometry(r1, r0, len, 10, 1).translate(0, len / 2, 0); const m = new THREE.Mesh(g, bone); m.castShadow = m.receiveShadow = true; const knob = new THREE.Mesh(new THREE.SphereGeometry(r0 * 1.25, 10, 8), bone); knob.castShadow = true; m.add(knob); return m; };
      const palm = new THREE.Group();
      root.add(palm);
      // the metacarpals fanned from the wrist
      const spread = [-0.42, -0.14, 0.14, 0.42], lens = [[1.5, 1.0, 0.7], [1.7, 1.15, 0.8], [1.6, 1.05, 0.75], [1.25, 0.85, 0.6]];
      spread.forEach((x, f) => {
        const meta = seg(2.0, 0.16, 0.12);
        meta.position.set(x * 0.4, 0, 0);
        meta.rotation.z = -x * 0.25;
        palm.add(meta);
        let parent = meta, y = 2.0;
        const joints = [];
        for (const L of lens[f]) {
          const j = new THREE.Group();
          j.position.y = y;
          parent.add(j);
          const b = seg(L, 0.13 - joints.length * 0.025, 0.1 - joints.length * 0.025);
          j.add(b);
          joints.push(j);
          parent = b; y = L;
        }
        fingers.push(joints);
      });
      // the thumb, off the side of the wrist
      const tm = seg(1.2, 0.16, 0.12);
      tm.position.set(0.55, 0.2, 0.1);
      tm.rotation.set(0.2, 0, -0.75);
      palm.add(tm);
      const tj = new THREE.Group(); tj.position.y = 1.2; tm.add(tj);
      const tb = seg(1.0, 0.13, 0.1); tj.add(tb);
      const tj2 = new THREE.Group(); tj2.position.y = 1.0; tb.add(tj2); tj2.add(seg(0.75, 0.11, 0.08));
      fingers.push([tj, tj2]);
      // the forearm's two bones, down out of sight
      for (const x of [-0.3, 0.3]) { const fa = seg(7, 0.26, 0.2); fa.rotation.x = Math.PI; fa.position.set(x, 0, 0); root.add(fa); }
      // (scraps of dried flesh, dark, in the gaps: a few lumps)
      for (let k = 0; k < 6; k++) { const lump = new THREE.Mesh(new THREE.SphereGeometry(0.22 + Math.random() * 0.2, 8, 6), dark); lump.position.set((Math.random() - 0.5) * 1.2, 0.4 + Math.random() * 1.4, (Math.random() - 0.5) * 0.4); root.add(lump); }
    }
    root.visible = false;
    set.scene.add(root);
    const curl = bend ? (k) => (bend.rotation.x = k * 1.1) : (k) => { for (const joints of fingers) joints.forEach((j, n) => (j.rotation.x = k * (0.55 + n * 0.25))); };
    curl(0);
    return { root, curl, i };
  },

  // ---- the chapter
  async ryut() {
    const { ui, audio } = this;
    this.takeControl();
    ui.objective(null);
    ui.clock(this.save.info('ryut').clock);
    if (!this.ry) {
      ui.loadStart('Part Nine · Sector 666', [['props', 'Loading', 1], ['ryut', 'Building Ryut', 2], ['shaders', 'Getting the light right', 3]]);
      await this.buildSting((k, x) => ui.loadStage(k, x));
    }
    const st = this.ry;
    this.okActive = false;
    this.hud.show(false);
    await this.ryArrive(st);
    await this.ryBattery(st);
    await this.ryHands(st);
    await this.ryEnd(st);
    void audio;
  },

  // ---- 1. Down out of the black onto the ash, among the dead Manhunters
  async ryArrive(st) {
    const { ui, director, player, audio, engine } = this, set = st.set, { ash, saa } = st, g = engine.gradeUniforms;
    this.show(set);
    this.ryActive = true;
    this.world = 'ryut';
    g.uFlash.value = 0;
    // (Hal isn't here: the player's figure put away)
    player.removeFromPhysics?.();
    player.object.removeFromParent();
    this.playerActive = false;
    ui.clock('RYUT · SECTOR 666');
    this.ambience(audio.wind(0.05), audio.pad([30.9, 46.2, 61.7], 0.022, { cutoff: 260, fadeIn: 3 }));
    // both coming down in their rings' light
    const to = { ash: ARRIVE.clone().add(V(-1.6, 0, 0)), saa: ARRIVE.clone().add(V(1.6, 0, 0.6)) };
    for (const [c, at] of [[ash, to.ash], [saa, to.saa]]) {
      at.y = ryutGround(at.x, at.z);
      c.holder.visible = true;
      c.place(at.clone().add(V(0, 30, 24)), Math.PI);
      c.anim.play(still(POSES.descend, 0.6), 0.01);
      c.flying = true;
    }
    director.cut(ARRIVE.clone().add(V(9, 1.6, -14)), ARRIVE.clone().add(V(0, 10, 10)), 46);
    director.move(ARRIVE.clone().add(V(7, 1.5, -10)), ARRIVE.clone().add(V(0, 1.4, 2)), 6, ease.inOut, 42);
    ui.loadEnd?.();
    await ui.fade(0, 1.6);
    await Promise.all([[ash, to.ash], [saa, to.saa]].map(([c, at]) => {
      const a = c.holder.position.clone(), b = at.clone().add(V(0, c.hips, 0));
      // (down, the knees taking it, and then stood: the mocap's idle, not the landing held)
      return tween(4.4, (k) => c.holder.position.lerpVectors(a, b, ease.out(k)), ease.linear).then(() => { c.anim.play(still(POSES.land, 0.5), 0.2); return wait(0.7).then(() => { c.mode = 'stand'; c.flying = false; c.anim.play(c.loco, 0.6); }); });
    }));
    this.ringSay('ringRy1');
    await wait(1.2);
    ash.anim.lookAt(this.headOf(saa.rig), 0.6);
    saa.anim.lookAt(() => BATTERY_AT, 0.4);
    this.ryFace(ash, 2.4, 1);
    await this.rySay(ash, 'ashRy1');
    this.ryFace(saa, 2.2, -1);
    await this.rySay(saa, 'saRy1');
    this.ryFace(ash, 2.0, 1);
    await this.rySay(ash, 'ashRy2');
    this.ryFace(saa, 1.8, -1);
    await this.rySay(saa, 'saRy2');
  },

  rySay(c, key, extra) { return this.perform(c.body, key, [], extra); },
  ryFace(c, dist = 2.4, side = 1, fov = 36) {
    const h = c.rig.bonePosition('head', V(0, 0, 0)), f = V(Math.sin(c.yaw), 0, Math.cos(c.yaw)), r = V(-f.z, 0, f.x);
    this.director.cut(h.clone().addScaledVector(f, dist).addScaledVector(r, 0.7 * side).add(V(0, -0.1, 0)), h.clone().add(V(0, -0.05, 0)), fov);
  },

  // walk one of them to a point (the mocap walk by its speed), facing where it goes
  async ryWalk(c, to, speed = 1.3) {
    const from = c.holder.position.clone(), end = to.clone().add(V(0, c.hips, 0)), d = from.distanceTo(end);
    c.mode = 'script';
    c.fly(false);
    c.yaw = yawTo(from, end);
    c.holder.rotation.set(0, c.yaw, 0, 'YXZ');
    await tween(d / speed, (k) => {
      c.holder.position.lerpVectors(from, end, k);
      c.holder.position.y = ryutGround(c.holder.position.x, c.holder.position.z) + c.hips;
      c.loco.speed = speed * Math.min(1, k * 8, (1 - k) * 8);
      if (c.anim.gen !== c.loco) c.anim.play(c.loco, 0.4);
    }, ease.linear);
    c.loco.speed = 0;
    c.mode = 'stand';
  },

  // ---- 2. To the crater: the battery in it; Saarek's hand on it; the dead too loud
  async ryBattery(st) {
    const { director, audio, engine } = this, set = st.set, { ash, saa } = st, g = engine.gradeUniforms;
    // over the rim and down to it
    const rim = V(CRATER.x, 0, CRATER.z + CRATER.r + 1), sTo = LENS_AT.clone().add(V(0.35, 0, 0.62)), aTo = LENS_AT.clone().add(V(-2.4, 0, 2.6));
    sTo.y = ryutGround(sTo.x, sTo.z); aTo.y = ryutGround(aTo.x, aTo.z);
    // (from beside them up on the rim, over their shoulders, the battery down in the crater ahead)
    director.cut(ARRIVE.clone().add(V(-5, 2.6, 3.5)), BATTERY_AT.clone().add(V(0, 0.4, 0)), 44);
    director.move(rim.clone().add(V(-6, 2.4, 2)), BATTERY_AT.clone().add(V(0, 0.4, 0)), 9, ease.inOut, 40);
    ash.anim.lookAt(() => BATTERY_AT, 0.5);
    await Promise.all([this.ryWalk(saa, sTo, 1.5), wait(0.6).then(() => this.ryWalk(ash, aTo, 1.55))]);
    saa.yaw = yawTo(saa.holder.position, BATTERY_AT); saa.holder.rotation.set(0, saa.yaw, 0, 'YXZ');
    ash.yaw = yawTo(ash.holder.position, BATTERY_AT); ash.holder.rotation.set(0, ash.yaw, 0, 'YXZ');
    // the battery, from low beside it, the two of them over it
    director.cut(BATTERY_AT.clone().add(V(4.6, 1.2, BATTERY_R + 4.2)), LENS_AT.clone().add(V(-0.8, 0.4, 1.2)), 40);
    await wait(1.2);
    this.ryFace(ash, 2.2, 1);
    await this.rySay(ash, 'ashRy3', { skip: false });
    // his hand on it: the dead all at once, his ears
    const hand = V(0, 0, 0), sh = V(0, 0, 0), touch = LENS_AT.clone();
    saa.body.hold('R', true); // (or his BodyLanguage takes the hand back off it as he speaks)
    saa.anim.reach('R', () => touch, { rate: 2.4 });
    // (from the side: his arm out to the lens, the lens edge-on, his face; straight at it the lens filled the frame)
    director.cut(touch.clone().add(V(2.4, 0.5, 0.7)), touch.clone().add(V(-0.1, 0.25, 0.45)), 38);
    await wait(1.4);
    audio.burst?.({ buffer: audio.brownBuf, from: 90, to: 400, attack: 0.4, peak: 0.5, dur: 3, wet: 0.6, rate: 0.5 });
    audio.growl?.(1.0, 0.7);
    set.wake(1);
    director.shake?.(0.12, 2.2);
    g.uFlashColor?.value.setRGB(0.6, 0.6, 0.66);
    tween(1.2, (k) => (g.uFlash.value = 0.1 * Math.sin(k * Math.PI)), ease.linear);
    saa.anim.reach('R', null, { rate: 4 });
    saa.body.hold('R', false);
    saa.anim.play(still(POSES.kneel, 0.4), 0.4);
    // (from his side, the lens beside him: in front of him the camera was in it)
    await wait(0.6);
    { const h = saa.rig.bonePosition('head', V(0, 0, 0)), f = V(Math.sin(saa.yaw), 0, Math.cos(saa.yaw)), r = V(-f.z, 0, f.x);
      this.director.cut(h.clone().addScaledVector(r, -1.9).addScaledVector(f, -0.5).add(V(0, 0.1, 0)), h.clone().addScaledVector(f, 0.3).add(V(0, -0.1, 0)), 38); }
    await this.rySay(saa, 'saRy3', { skip: false });
    await wait(0.4);
    await this.rySay(saa, 'saRy4', { skip: false });
    void hand; void sh;
  },

  // ---- 3. The ground opens: two hands up out of it under them, and closed
  async ryHands(st) {
    const { director, audio, engine, ui } = this, set = st.set, { ash, saa } = st, g = engine.gradeUniforms;
    const quake = onFrame(() => {});
    director.shake?.(0.3, 4);
    audio.rumble?.(1.2, 4);
    this.ryFace(ash, 2.2, 1);
    this.rySay(ash, 'ashRy4', { skip: false }).catch(console.warn);
    await wait(1.0);
    // up out of the ash under each, dust off it
    const cam = BATTERY_AT.clone().add(V(13, 6, 16));
    const under = [saa, ash].map((c) => c.holder.position.clone().setY(ryutGround(c.holder.position.x, c.holder.position.z)));
    st.hands.forEach((h, i) => {
      const who = under[i], away = V(who.x - cam.x, 0, who.z - cam.z).normalize(), at = who.clone().addScaledVector(away, 2.4);
      at.y = ryutGround(at.x, at.z);
      h.root.visible = true;
      h.root.position.copy(at).add(V(0, -12, 0));
      h.root.rotation.set(0, yawTo(at, who), 0);
      h.at = at;
      st.dust.emit(70, (q, v) => { q[0] = at.x + (Math.random() - 0.5) * 4; q[1] = at.y + Math.random(); q[2] = at.z + (Math.random() - 0.5) * 4; v[0] = (Math.random() - 0.5) * 4; v[1] = 2 + Math.random() * 6; v[2] = (Math.random() - 0.5) * 4; }, { life: 2.4, size: [0.6, 1.6], color: [[0.13, 0.12, 0.14, 0.35], [0.08, 0.075, 0.09, 0]] });
    });
    // wide, from up on the rim: the two of them, and the ground breaking under them
    director.cut(BATTERY_AT.clone().add(V(13, 6, 16)), LENS_AT.clone().add(V(-1, 2.6, 1.5)), 46);
    audio.impact?.(1.4);
    audio.shatter?.();
    // (both of them up off the ground in their light, too late)
    for (const c of [ash, saa]) { c.mode = 'script'; c.anim.play(still(POSES.flail, 0.4), 0.2); c.flying = true; }
    const a0 = [ash.holder.position.clone(), saa.holder.position.clone()];
    await tween(1.4, (k) => {
      st.hands.forEach((h, i) => { h.root.position.copy(h.at).add(V(0, -12 + 12.6 * ease.out(k), 0)); h.curl(0.12 * k); });
      ash.holder.position.copy(a0[0]).add(V(0, 2.4 * ease.out(k), 0));
      saa.holder.position.copy(a0[1]).add(V(0, 1.6 * ease.out(k), 0));
    }, ease.linear);
    // and closed on them
    director.cut(BATTERY_AT.clone().add(V(8, 2.6, 10)), LENS_AT.clone().add(V(-1, 3, 2)), 40);
    await tween(0.5, (k) => st.hands.forEach((h) => h.curl(0.15 + 0.85 * ease.in(k))), ease.linear);
    audio.impact?.(1.0);
    g.uFlashColor?.value.setRGB(0.02, 0.02, 0.02);
    await ui.fade(1, 0.12);
    for (const c of [ash, saa]) c.holder.visible = false;
    for (const h of st.hands) h.root.visible = false;
    quake();
    await wait(1.4);
  },

  // ---- 4. Their rings in the ash going out; the battery's light; the end of Part Nine
  async ryEnd(st) {
    const { director, ui, audio } = this, set = st.set;
    // the two rings lying in the ash by the battery
    const spots = [LENS_AT.clone().add(V(-0.09, 0, 1.3)), LENS_AT.clone().add(V(0.06, 0, 1.24))];
    st.rings.forEach((r, i) => {
      r.removeFromParent();
      const p = spots[i];
      p.y = ryutGround(p.x, p.z) + 0.012;
      r.position.copy(p);
      r.rotation.set(Math.PI / 2 * 0.9, 0, i * 1.3);
      r.scale.setScalar(1.2);
      set.scene.add(r);
    });
    const mid = spots[0].clone().lerp(spots[1], 0.5);
    const glow = new THREE.PointLight(0x55ff8a, 0.5, 1.2, 1.6);
    glow.position.copy(mid).add(V(0, 0.12, 0.08));
    set.scene.add(glow);
    director.cut(mid.clone().add(V(0.1, 0.13, 0.22)), mid.clone(), 30);
    await ui.fade(0, 1.6);
    await wait(1.2);
    // going out, one then the other
    const mats = st.rings.map((r) => r.userData.materials);
    await tween(2.4, (k) => { glow.intensity = 0.5 * (1 - k); mats.forEach((m, i) => { const kk = Math.min(1, Math.max(0, k * 1.6 - i * 0.6)); if (m) for (const x of m) x.emissiveIntensity = (x.userData.e0 ??= x.emissiveIntensity) * (1 - kk); }); }, ease.inOut);
    glow.removeFromParent();
    // up off them to the battery's lens, its black light
    director.cut(BATTERY_AT.clone().add(V(3.4, 1.0, BATTERY_R + 9)), BATTERY_AT.clone().add(V(0, 0.3, 0)), 40);
    director.move(BATTERY_AT.clone().add(V(2.2, 0.8, BATTERY_R + 6.5)), BATTERY_AT.clone().add(V(0, 0.2, 0)), 6, ease.inOut, 36);
    audio.pad?.([24.5, 36.7, 49], 0.03, { cutoff: 200, fadeIn: 2 });
    await wait(3.6);
    await ui.fade(1, 2.0);
    this.ryActive = false;
    this.ambience();
    const { RoamSave } = await import('../engine/Save.js');
    const pick = await ui.screen({ kicker: 'Part Nine · Rage', title: 'THE END', subtitle: 'of Part Nine', body: 'Sinestro is free, Laira is dead, and Hal has worn the red and the blue and given them both back. Larfleeze keeps his light. And on Ryut, in Sector 666, the dead are awake. Part Ten, Blackest Night, opens from the title.', buttons: ['Free roam', 'Quit to title'] });
    if (pick === 0) { RoamSave.resumeAfterReload('world'); await new Promise(() => {}); return; }
    location.hash = '';
    location.reload();
    await new Promise(() => {});
  },
};
