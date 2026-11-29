import * as THREE from 'three';
import { wait, waitFor, tween, ease, onFrame, damp } from '../engine/Time.js';
import { createRing, createKilowog, createKatma, createCorpsman, createLightFigure, createScar, symbolTexture } from '../characters/Characters.js';
import { still, POSES, flight } from '../characters/Poses.js';
import { constructInfo } from '../powers/Constructs.js';
import { createShaft } from '../fx/GreenLight.js';
import { Particles } from '../fx/Particles.js';
import { glowTexture } from '../fx/Textures.js';
import { loadProps, prop, hasProp } from '../props/Props.js';
import { FearCorps } from '../enemies/FearCorps.js';
import { voyage } from './Voyage.js';
import { Hyperspace } from '../scenes/Hyperspace.js';
import { HALL, HALL_PILLARS, DAIS_TOP } from '../scenes/Hall.js';
import { Vega, MARKERS, ARRIVE } from '../scenes/Vega.js';

// Part Nine's Vega (`vega`), the second act's first chapter, mixed into the part's story (story/Rage.js). The comics' (Green
// Lantern vol. 4 #39-40, "Agent Orange"): Stel of Sector 3009, burned with the Orange Lantern Corps' symbol by Blume; out of
// the brand, on Oa, Larfleeze's image declaring the pact null and void; Scar destroying it, the Guardians not to bargain with
// him; the Corps let into the Vega system, Hal and the blue ring with them; the Orange Lanterns, light in the shape of the ones
// Larfleeze has consumed, and the orange light eating green constructs. Ours: Stel brought into the Hall with the Corps
// round him, Kilowog leading the squad with Katma and two of the Corps, Scar standing on Ganthet's dark pillar, the jump to the
// system's edge and the Guardians' old markers of the pact there, the first fight and the blue ring quieting their hunger
// (story/Orange.js), Okaara ahead.
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const yawTo = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const _a = V(0, 0, 0), _b = V(0, 0, 0), _h = V(0, 0, 0);
// the Hall (as Part Eight left it, story/Fear.js): the eldest; where Hal, Kilowog and Katma stand to him; Stel on the dais
const ELDER_AT = V(HALL_PILLARS[3].x, HALL.y, HALL_PILLARS[3].z);
const HAL_AT = V(HALL.x + 1.8, HALL.y, HALL.z + 5.6);
const STEL_AT = V(HALL.x, DAIS_TOP, HALL.z);
// in the Vega system: the squad's places round Hal as they fly (right, up, back, in his frame)
const FORM = [[-6.5, 0.8, 1.5], [6.5, 0.4, 1.0], [-11, 2.2, -2.5], [11, 1.6, -3]];
// the Orange Lanterns: light shaped like the ones he's consumed (scans we have, in his light)
const SHAPES = ['abin', 'korCrowd', 'faceless', 'abin', 'korCrowd', 'faceless', 'abin', 'larfleeze'];

export const VegaChapter = {
  // ---- the set: Oa's Hall with the Corps in it, Stel on the dais, Scar, Larfleeze's image; the Vega system, the squad, the
  // Orange Lanterns' pool
  async buildVega(stage) {
    stage('props', 0);
    await loadProps(['stel'], (k) => stage('props', k)).catch(console.warn);
    stage('oa', 0);
    this.vgFor();
    stage('oa', 1);
    await this.warmUp(this.oa.scene, null, [this.oa.scene], (k) => stage('shaders', k * 0.6));
    await this.warmUp(this.vg.space.scene, null, [this.vg.space.scene], (k) => stage('shaders', 0.6 + k * 0.4));
  },

  vgFor() {
    if (this.vg) return this.vg;
    const ch = this.assets.characters, { engine, powers, player, audio, director } = this;
    this.oaForCorps();
    const oa = this.oa;
    const vg = (this.vg = {});
    // Scar, on Ganthet's pillar, its light out
    if (ch.sayd) {
      const p = HALL_PILLARS[4];
      const sc = this.companion(oa, createScar(ch.sayd), { spread: 0.1, look: 0.75, groundStance: true, active: () => this.vgHall });
      sc.mode = 'stand';
      sc.place(V(p.x, p.top, p.z), p.yaw);
      vg.scar = sc;
    }
    // Larfleeze's image, out of the brand: his figure in his own light, a head taller than Kilowog
    if (ch.larfleeze) {
      const lr = createLightFigure(ch.larfleeze, { light: 'orange' });
      lr.root.scale.multiplyScalar(1.6);
      const img = this.companion(oa, lr, { spread: 0.12, look: 0.75, active: () => this.vgHall });
      img.mode = 'stand';
      img.holder.visible = false;
      vg.image = img;
    }
    // Stel, on the dais, the brand burned into his chest
    vg.stel = this.vgMakeStel(oa);
    // the brand's light; Scar's light at the image; the sparks it comes apart in
    const tex = glowTexture('rgba(255,255,255,1)', 'rgba(255,140,30,0.35)');
    vg.brand = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: new THREE.Color(1.8, 0.9, 0.2), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
    vg.brand.visible = false;
    vg.beam = createShaft({ from: V(0, 0, 0), to: V(0, -1, 0), radiusFrom: 0.05, radiusTo: 0.12, color: new THREE.Color(0.3, 1.6, 0.6) });
    vg.beam.frustumCulled = false;
    vg.beam.visible = false;
    vg.sparks = new Particles(900, { additive: true, drag: 0.8, turbulence: 0.6 });
    oa.scene.add(vg.brand, vg.beam, vg.sparks.points);
    oa.updaters.push((dt, t) => { if (!this.vgHall) return; vg.sparks.update(dt, t, engine.camera, engine.renderer); vg.beam.userData.uniforms.uTime.value = engine.time; });
    // ---- the Vega system
    const vs = (vg.space = new Vega({ engine }).build());
    const fc = (vg.fc = new FearCorps({ scene: vs.scene, physics: vs.physics, powers, player, audio, director, engine, centre: V(0, 0, -150), radius: 420, floor: -300, away: V(0, 200, -2000) }));
    // the squad: Kilowog, Katma, two of the Corps
    const sq = [];
    sq.push(this.companion(vs, createKilowog(ch.kilowog), { spread: 0.17, look: 0.6, active: () => this.vgSpace }));
    const kt = this.companion(vs, createKatma(ch.katma, { uniform: true }), { adduct: 0.1, look: 0.8, active: () => this.vgSpace });
    this.attachRing(createRing(), kt.rig);
    sq.push(kt);
    for (const seed of [51, 57]) { const r = createCorpsman(ch.abin, { seed }); this.attachRing(createRing(), r); sq.push(this.companion(vs, r, { spread: 0.1, look: 0.7, active: () => this.vgSpace })); }
    for (const c of sq) { c.mode = 'script'; c.holder.visible = false; }
    [vg.kw, vg.kt] = sq;
    vg.squad = sq;
    // the Orange Lanterns, made now (their shaders compiled behind the loading screen) and kept out of sight
    vg.pool = SHAPES.map((k) => (ch[k] ? createLightFigure(ch[k], { light: 'orange' }) : null)).filter(Boolean);
    for (const r of vg.pool) { r.root.visible = false; r.root.position.set(0, -500, 0); vs.scene.add(r.root); }
    fc.onGone = (m) => {
      const u = m.rig.u;
      u.uDissolveOn.value = 0; u.uDissolve.value = 0;
      if (m.rig.lf) m.rig.lf.uLfK.value = 1;
      m.rig.root.visible = false;
      vs.scene.add(m.rig.root);
      vg.pool.push(m.rig);
    };
    vs.updaters.push((dt, t) => {
      if (!this.vgSpace) return;
      fc.update(dt, t);
      this.vgFormation(dt);
      if (this.vgFloor) powers.health = Math.max(powers.health, this.vgFloor);
    });
    return vg;
  },

  // Stel (a robot Lantern of Sector 3009: isramtz's robot, props/stel): laid on his back across the dais, his head to the
  // Guardians, in the Corps' black with green plates at his shoulders and chest, the orange symbol burned into his chest;
  // null if the model isn't there
  vgMakeStel(oa) {
    if (!hasProp('stel')) return null;
    const g = new THREE.Group(), body = prop('stel');
    const dark = new THREE.MeshStandardMaterial({ color: 0x24272b, metalness: 0.85, roughness: 0.42 });
    const green = new THREE.MeshStandardMaterial({ color: 0x12502b, metalness: 0.7, roughness: 0.5 }); // (dull: under the Hall's light a bright green read as a construct)
    body.updateMatrixWorld(true);
    const all = new THREE.Box3().setFromObject(body), size = all.getSize(V(0, 0, 0)), mid = all.getCenter(V(0, 0, 0)), b = new THREE.Box3(), c = V(0, 0, 0);
    body.traverse((m) => {
      if (!m.isMesh) return;
      b.setFromObject(m).getCenter(c);
      const up = (c.y - all.min.y) / size.y, side = Math.abs(c.x - mid.x) / (size.x / 2);
      m.material = (up > 0.5 && side > 0.42) || (up > 0.58 && up < 0.8 && side < 0.3) ? green : dark;
      m.castShadow = m.receiveShadow = true;
    });
    // (on his back: his feet to the Corps, his head to the eldest; the back's depth lifted onto the dais)
    body.rotation.x = -Math.PI / 2;
    body.position.set(0, -all.min.z + 0.01, size.y / 2);
    g.add(body);
    g.position.copy(STEL_AT);
    oa.scene.add(g);
    g.updateMatrixWorld(true);
    // the brand: where a line down onto his chest meets him
    const at = STEL_AT.clone().add(V(0, 3, size.y / 2 - size.y * 0.7)), ray = new THREE.Raycaster(at, V(0, -1, 0), 0, 6);
    const hit = ray.intersectObject(body, true)[0];
    const chest = hit ? hit.point.clone() : STEL_AT.clone().add(V(0, 0.5, size.y / 2 - size.y * 0.7));
    const tex = symbolTexture('orange', 'face');
    const sym = new THREE.Mesh(new THREE.CircleGeometry(0.3, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: new THREE.Color(1.6, 0.7, 0.15), color: 0x221005, roughness: 0.6, metalness: 0 }));
    sym.position.copy(chest).add(V(0, 0.015, 0));
    oa.scene.add(sym);
    return { g, body, sym, chest };
  },

  // the squad round Hal as he flies, each eased to its place in his frame, pitched into the flight (`snap`: put there, still)
  vgFormation(dt, snap = false) {
    const vg = this.vg;
    if (!vg.form) return;
    const P = this.player, f = _a.set(Math.sin(P.yaw), 0, Math.cos(P.yaw)), r = _b.set(-f.z, 0, f.x);
    vg.squad.forEach((c, i) => {
      if (c.mode !== 'script' || !c.holder.visible) return;
      const [x, y, z] = FORM[i];
      const want = _h.copy(P.position).addScaledVector(r, x).addScaledVector(f, z).add(V(0, c.hips + y, 0));
      // (still, they hover: upright, the flight's pose had an arm straight up over the head)
      if (snap) { c.holder.position.copy(want); c.vel.set(0, 0, 0); c.yaw = P.yaw; c.holder.rotation.set(0, c.yaw, 0, 'YXZ'); c.flying = true; c.anim.play(still(POSES.hover, 0.6), 0.3); return; }
      c.vel.addScaledVector(want.sub(c.holder.position), dt * 2.6).multiplyScalar(Math.max(0, 1 - dt * 2.2));
      c.holder.position.addScaledVector(c.vel, dt);
      const sp = Math.hypot(c.vel.x, c.vel.z);
      c.fly(true);
      c.yaw = wrap(c.yaw + Math.max(-3 * dt, Math.min(3 * dt, wrap((sp > 1 ? Math.atan2(c.vel.x, c.vel.z) : P.yaw) - c.yaw))));
      c.holder.rotation.set(Math.min(1.1, sp / 16), c.yaw, 0, 'YXZ');
    });
  },

  // one of the Orange Lanterns into the fight at a point
  vgSpawn(at) {
    const vg = this.vg, rig = vg.pool.pop() ?? createLightFigure(this.assets.characters.abin, { light: 'orange' });
    rig.root.visible = true;
    const u = rig.u;
    u.uDissolveOn.value = 1; u.uDissolveSign.value = -1; u.uEdgeColor.value.setRGB(4.5, 2.0, 0.3);
    tween(0.9, (k) => (u.uDissolve.value = -0.1 + 1.25 * k), ease.out).then(() => (u.uDissolveOn.value = 0));
    const m = vg.fc.add({ rig, side: 'avarice', kind: 'orange', at: at.clone(), fly: flight });
    m.state = 'fight';
    return m;
  },

  vgSay(c, key, extra) { return this.perform(c.body, key, [], extra); },

  // (one of the squad close, from in front of them and a little to Hal's side of them: `side` 1 when he's on their right)
  vgFaceShot(c, dist = 2.4, side = 1) {
    const h = c.rig.bonePosition('head', V(0, 0, 0)), f = V(Math.sin(c.yaw), 0, Math.cos(c.yaw)), r = V(-f.z, 0, f.x);
    this.director.cut(h.clone().addScaledVector(f, dist).addScaledVector(r, 0.7 * side).add(V(0, -0.1, 0)), h.clone().add(V(0, -0.05, 0)), 36);
  },

  // ---- the chapter
  async vega() {
    const { ui } = this;
    this.takeControl();
    ui.objective(null);
    ui.clock(this.save.info('vega').clock);
    const fromEarth = this.current === this.ferrisScene;
    if (!this.vg) {
      ui.loadStart('Part Nine · Vega', [['props', 'Loading', 1], ['oa', 'Building Oa and the Hall', 2], ['shaders', 'Getting the light right', 3]]);
      await this.buildVega((k, x) => ui.loadStage(k, x));
      if (fromEarth) ui.loadEnd?.(); // (the voyage's own pictures next)
    }
    const vg = this.vg;
    for (const side of ['L', 'R']) this.player.animator.reach(side, null, { rate: 30 });
    await this.vgHallIn(vg, fromEarth);
    await this.vgImage(vg);
    await this.vgOrders(vg);
    await this.vgJump(vg);
    await this.vgMarkers(vg);
    await this.vgFight(vg);
    await this.vgEnd(vg);
  },

  // ---- 1. Oa: the Corps in the Hall, Stel on the dais (played on from Ferris, the voyage first and in down into the Hall)
  async vgHallIn(vg, fromEarth) {
    const { ui, director, player, powers, audio } = this, gs = this.guardians, elder = this.elder;
    if (fromEarth) {
      await voyage(this, { from: 'earth', to: 'oa' });
      // (its arrival's flash is left up for the place it lands in to fade: here a dip to black, and the Hall faded up)
      await ui.fade(1, 0.25);
      this.engine.gradeUniforms.uFlash.value = 0;
    }
    ui.clock('OA · THE HALL OF THE GUARDIANS');
    this.enterOa(HAL_AT, yawTo(HAL_AT, ELDER_AT));
    if (player.rig !== this.suit) this.putOnSuit();
    this.hpBlue(this.suit);
    Object.assign(powers.enabled, { hud: false, constructs: false, flight: false });
    this.hud.show(false);
    powers.setCharge(100);
    this.hallActive = this.corpsActive = this.vgHall = true;
    this.corpsSettle();
    if (gs[4]) gs[4].root.visible = false;
    this.lwPillarOut?.(4, 0.01);
    this.standDown();
    player.place(HAL_AT, yawTo(HAL_AT, ELDER_AT));
    const elderHead = this.elderHead(), stelAt = STEL_AT.clone().add(V(0, 0.4, 0));
    for (const g of gs) g.anim.lookAt(() => stelAt, 0.45);
    this.corpsLook(() => stelAt);
    vg.scar?.anim.lookAt(() => stelAt, 0.5);
    player.lookAt(() => stelAt, 0.7);
    this.kwAnim.lookAt(() => stelAt, 0.5);
    this.katma?.anim.lookAt(() => stelAt, 0.6);
    const choir = (vg.choir = audio.pad([82.4, 110, 164.8], 0, { cutoff: 600, fadeIn: 3 }));
    choir.level(0.04, 3);
    // from high over the Corps: the dais, and what lies on it
    director.cut(HALL.clone().add(V(-5, 11, 22)), STEL_AT.clone().add(V(0, 1, 0)), 44);
    director.move(HALL.clone().add(V(-3.5, 9.5, 18)), STEL_AT.clone().add(V(0, 0.8, 0)), 7, ease.inOut, 42);
    ui.loadEnd?.();
    await ui.fade(0, 1.6);
    await wait(1.0);
    await this.kwShot(1.1, 1);
    await this.perform(this.kw, 'kwVg1');
    await this.halUp(1.0, 0.5);
    await this.say('halVg1');
    if (this.katma) { this.katma.anim.lookAt(this.headOf(player.rig), 0.6); await this.vgKatmaShot(1.1); await this.sayAs(this.katma.rig, 'ktVg1'); this.katma.anim.lookAt(() => stelAt, 0.6); }
    await this.gClose(elder, 0.01, 0, 27); // (cuts up to the pillars: moved up from the floor, the camera swept the sky)
    await this.gSay('gVg1', elder);
    void elderHead;
  },

  // (Katma in the Hall: close, from her front)
  vgKatmaShot(dur = 1.1) {
    const k = this.katma, h = k.rig.bonePosition('head', V(0, 0, 0)), yaw = k.rebel.root.rotation.y;
    const f = V(Math.sin(yaw), 0, Math.cos(yaw)), r = V(f.z, 0, -f.x);
    return this.director.move(h.clone().addScaledVector(f, 1.8).addScaledVector(r, 0.5).add(V(0, -0.1, 0)), h.clone().add(V(0, -0.06, 0)), dur, ease.inOut, 34);
  },

  // ---- 2. The brand: his image out of it; the pact null and void; Scar
  async vgImage(vg) {
    const { director, audio, engine, player } = this, g = engine.gradeUniforms, gs = this.guardians, img = vg.image, sc = vg.scar;
    const chest = vg.stel?.chest.clone().add(V(0, 0.05, 0)) ?? STEL_AT.clone().add(V(0, 0.45, 0));
    // the brand lights
    vg.brand.visible = true;
    vg.brand.position.copy(chest);
    audio.ringChime?.();
    director.cut(chest.clone().add(V(1.5, 1.25, 0.6)), chest, 34); // (down onto his chest from beside him)
    await tween(1.4, (k) => { vg.brand.material.opacity = 0.9 * k; vg.brand.scale.setScalar(0.4 + 1.6 * k); }, ease.in);
    // and he rises out of it, his light building up him from the feet
    if (img) {
      const at = chest.clone().add(V(0, 0.1, 0)), yaw = yawTo(at, ELDER_AT);
      img.holder.visible = true;
      img.place(at, yaw);
      img.anim.lookAt(() => this.elder.bonePosition('head', _h), 0.6);
      const u = img.rig.u;
      u.uDissolveOn.value = 1; u.uDissolveSign.value = -1;
      audio.constructForm?.(1.4);
      // (from between Hal and Kilowog, over their heads: from behind Kilowog his back hid it)
      director.cut(HAL_AT.clone().add(V(-1.1, 2.3, 3.7)), at.clone().add(V(0, 2.4, 0)), 42);
      director.move(HAL_AT.clone().add(V(-1.0, 2.1, 3.0)), at.clone().add(V(0, 2.6, 0)), 4, ease.inOut, 44);
      await tween(2.4, (k) => { u.uDissolve.value = -0.1 + 1.25 * k; vg.brand.material.opacity = 0.9 * (1 - k * 0.6); }, ease.inOut);
      u.uDissolveOn.value = 0;
      for (const gd of gs) gd.anim.lookAt(() => img.head(), 0.45);
      this.corpsLook(() => img.head());
      player.lookAt(() => img.head(), 0.7);
      this.kwAnim.lookAt(() => img.head(), 0.5);
      await this.vgImageShot(img, 1.2, 1);
      await this.vgSay(img, 'larVg1');
      await this.vgImageShot(img, 1.0, -1);
      await this.vgSay(img, 'larVg2');
      img.anim.lookAt(() => gs[2].bonePosition('head', _h), 0.6);
      await this.vgImageShot(img, 1.0, 1);
      await this.vgSay(img, 'larVg3');
    }
    // Scar: her hand out, the Guardians' light through him
    if (sc) {
      sc.anim.lookAt(() => img?.head() ?? chest, 0.6);
      await this.gScarShot(sc, 0.01);
      await this.vgSay(sc, 'scarVg1');
      const hand = V(0, 0, 0), sh = V(0, 0, 0), to = V(0, 0, 0);
      sc.anim.reach('R', () => sc.rig.bonePosition('upperArm_R', sh).addScaledVector(_a.subVectors(img?.head() ?? chest, sh).normalize(), 0.3), { rate: 3 });
      await wait(0.6);
      const beam = vg.beam;
      beam.visible = true;
      audio.constructForm?.(1.2);
      g.uFlashColor?.value.setRGB(0.5, 1.4, 0.7);
      {
        // (over her shoulder, down her light to him: from the side her pillar hid her and the shot was mostly its shaft)
        const a = sc.head().clone(), b = (img?.head() ?? chest).clone(), d = _b.subVectors(b, a).setY(0).normalize(), n = V(d.z, 0, -d.x);
        director.cut(a.clone().addScaledVector(d, -1.6).addScaledVector(n, -0.75).add(V(0, 0.2, 0)), b.clone().add(V(0, -0.8, 0)), 30);
      }
      await tween(1.0, (k) => {
        sc.rig.bonePosition('hand_R', hand);
        to.copy(img?.head() ?? chest);
        const d = _b.subVectors(to, hand), len = Math.max(0.01, d.length());
        beam.position.copy(hand); beam.quaternion.setFromUnitVectors(V(0, -1, 0), d.divideScalar(len)); beam.scale.set(1, len, 1);
        beam.userData.uniforms.uOpacity.value = 0.9 * k;
        g.uFlash.value = 0.05 * k;
      }, ease.in);
      // he comes apart (cut in on him)
      audio.impact?.(1.0);
      audio.shatter?.();
      if (img) {
        const h = img.head(), f = V(Math.sin(img.yaw), 0, Math.cos(img.yaw)), r = V(f.z, 0, -f.x);
        director.cut(h.clone().addScaledVector(f, 4.6).addScaledVector(r, -1.2).add(V(0, -1.2, 0)), h.clone().add(V(0, -0.9, 0)), 40);
        const u = img.rig.u, c = img.head().clone();
        vg.sparks.emit(260, (q, v) => { q[0] = c.x + (Math.random() - 0.5) * 1.6; q[1] = c.y - Math.random() * 3.4; q[2] = c.z + (Math.random() - 0.5) * 1.6; v[0] = (Math.random() - 0.5) * 6; v[1] = (Math.random() - 0.2) * 4; v[2] = (Math.random() - 0.5) * 6; }, { life: 1.3, size: [0.09, 0.005], color: [[3.4, 1.5, 0.3, 1], [1.0, 0.3, 0.02, 0]] });
        u.uDissolveOn.value = 1; u.uDissolveSign.value = 1;
        tween(0.7, (k) => (u.uDissolve.value = -0.1 + 1.25 * k), ease.out).then(() => { img.holder.visible = false; u.uDissolveOn.value = 0; });
      }
      await tween(0.7, (k) => { beam.userData.uniforms.uOpacity.value = 0.9 * (1 - k); g.uFlash.value = 0.05 * (1 - k); vg.brand.material.opacity *= 0.9; }, ease.out);
      await wait(0.5);
      beam.visible = false;
      vg.brand.visible = false;
      sc.anim.reach('R', null);
    }
  },

  // (his image: up at it, from in front and to one side)
  vgImageShot(img, dur = 1.2, side = 1) {
    const h = img.head().clone(), f = V(Math.sin(img.yaw), 0, Math.cos(img.yaw)), r = V(f.z, 0, -f.x);
    return this.director.move(h.clone().addScaledVector(f, 3.4).addScaledVector(r, 1.0 * side).add(V(0, -0.8, 0)), h.clone().add(V(0, -0.3, 0)), dur, ease.inOut, 36);
  },
  // (Scar on her pillar: up at her, as at a Guardian)
  gScarShot(sc, dur = 1.1, side = 0.3) {
    const h = sc.head().clone(), f = V(Math.sin(sc.yaw), 0, Math.cos(sc.yaw)), r = V(f.z, 0, -f.x);
    return this.director.move(h.clone().addScaledVector(f, 1.9).addScaledVector(r, side).add(V(0, -0.45, 0)), h.clone().add(V(0, -0.06, 0)), dur, ease.inOut, 28);
  },

  // ---- 3. The Guardians: the pact ended, the Corps into Vega; Kilowog's squad, Hal with it
  async vgOrders(vg) {
    const { player } = this, gs = this.guardians, elder = this.elder, sc = vg.scar;
    const halHead = this.headOf(player.rig);
    for (const g of gs) g.anim.lookAt(halHead, 0.45);
    this.corpsLook(this.elderHead());
    player.lookAt(this.elderHead(), 0.7);
    this.kwAnim.lookAt(this.elderHead(), 0.5);
    await this.gClose(elder, 0.01, -0.2, 27);
    await this.gSay('gVg2', elder);
    await this.gClose(gs[2], 1.1, 0.4);
    await this.gSay('gVg3', gs[2]);
    // Kilowog, to Hal
    this.kwAnim.lookAt(halHead, 0.6);
    player.lookAt(() => this.kilowog.bonePosition('head', _h), 0.7);
    await this.kwShot(0.01, 1); // (a cut down from the pillars)
    await this.perform(this.kw, 'kwVg2', [['Jordan', 'point']]);
    await this.halUp(0.9, -0.5);
    await this.say('halVg2');
    await this.kwShot(1.0, -1);
    await this.perform(this.kw, 'kwVg3', [['poozer', 'shake']]);
    // and Scar, who watches them go
    if (sc) {
      sc.anim.lookAt(halHead, 0.6);
      await this.gScarShot(sc, 0.01, -0.3);
      await this.vgSay(sc, 'scarVg2');
    }
    await this.ui.fade(1, 1.2);
    vg.choir?.stop(2);
    this.vgHall = this.hallActive = this.corpsActive = false;
  },

  // ---- 4. The jump: green light, the Corps' streaks round him
  async vgJump() {
    const { director, player, audio, engine, powers, ui } = this, g = engine.gradeUniforms;
    powers.detach?.();
    if (player.object.parent) player.removeFromPhysics?.();
    this.playerActive = false;
    player.flying = false;
    player.autoAnim = false;
    const o = player.object, hs = new Hyperspace();
    hs.blue = 0.15;
    this.show(hs);
    hs.scene.add(o);
    o.rotation.set(1.45, Math.PI, 0, 'YXZ');
    o.position.set(0, 0, 0);
    player.pivot?.quaternion.identity();
    player.animator.play(still(POSES.flyFast, 0.3), 0);
    const anim = onFrame((dt) => player.animator.update(dt));
    player.animator.update(0);
    o.position.sub(player.rig.bonePosition('hips', V(0, 0, 0)));
    hs.anchor.set(0, 0, 0);
    hs.warp = 0.9;
    audio.burst?.({ buffer: audio.brownBuf, from: 220, to: 70, attack: 0.3, peak: 0.4, dur: 4, wet: 0.4, rate: 0.6 });
    director.cut(V(0.2, 0.62, 2.0), V(0, 0.2, -30), 60);
    director.shake?.(0.08, 3.5);
    g.uFlashColor?.value.setRGB(0.5, 1.6, 0.8);
    g.uFlash.value = 1;
    await ui.fade(0, 0.3);
    await tween(0.5, (k) => (g.uFlash.value = 1 - k), ease.out);
    this.ringSay('ringVg2');
    await tween(3.2, (k) => { hs.warp = 0.9 + 0.1 * k; director.fov = 60 + 8 * Math.min(1, k * 2); }, ease.linear);
    audio.arrive?.();
    g.uFlashColor?.value.setRGB(1.2, 1.3, 1.6);
    await tween(0.7, (k) => { hs.burst = k * k; hs.warp = 1 - k * 0.6; g.uFlash.value = k * k; }, ease.linear);
    anim();
    o.removeFromParent();
    hs.dispose();
  },

  // ---- 5. Vega: out of the jump at the system's edge, the markers of the pact ahead; through them with the squad
  async vgMarkers(vg) {
    const { ui, director, player, powers, audio, engine } = this, g = engine.gradeUniforms, vs = vg.space;
    this.show(vs);
    this.world = 'vega';
    this.vgSpace = true;
    this.playerActive = true;
    ui.clock('THE VEGA SYSTEM · SECTOR 2828');
    player.spawn(vs.physics, vs.scene, ARRIVE.clone(), Math.PI);
    powers.attach({ scene: vs.scene, physics: vs.physics, ...vs.airBounds() });
    Object.assign(powers.enabled, { hud: true, constructs: true, flight: true });
    this.hud.show(true);
    powers.setCharge(100);
    powers.health = powers.maxHealth ?? 100;
    this.ambience(audio.wind(0.01), audio.pad([41.2, 55, 65.4], 0.022, { cutoff: 320 }));
    player.airborne(V(0, 0, -8));
    // the squad round him
    vg.squad.forEach((c, i) => { c.holder.visible = true; c.mode = 'script'; const [x, y, z] = FORM[i]; c.holder.position.copy(ARRIVE).add(V(-x, y + c.hips, -z)); c.yaw = Math.PI; c.vel.set(0, 0, -8); c.flying = false; c.fly(true); });
    vg.form = true;
    vs.markerLight(0.15);
    // the markers, and Okaara past them under Vega's light
    director.cut(ARRIVE.clone().add(V(7, -1.5, 16)), V(0, 8, MARKERS.z - 120), 48);
    director.move(ARRIVE.clone().add(V(5, -0.5, 8)), V(0, 6, MARKERS.z - 160), 6, ease.inOut, 46);
    g.uFlash.value = 0.6;
    tween(1.0, (k) => (g.uFlash.value = 0.6 * (1 - k)), ease.out);
    await ui.fade(0, 0.4);
    await wait(1.6);
    await this.vgSay(vg.kt, 'ktVg2', { skip: false });
    await this.vgSay(vg.kw, 'kwVg4', { skip: false });
    player.camYaw = 0;
    player.camPitch = 0.15;
    powers.markerTarget = { pos: V(0, 10, MARKERS.z), label: 'The markers' };
    this.giveControl('Fly with Kilowog, past the markers');
    // (the markers' crowns flicker as he goes by, and the ring warns of the light ahead)
    let flick = 0;
    const flicker = onFrame((dt) => { flick += dt; const near = Math.max(0, 1 - Math.abs(player.position.z - MARKERS.z) / 60); vs.markerLight(0.15 + near * (0.4 + 0.4 * Math.sin(flick * 23) * Math.sin(flick * 7))); });
    await waitFor(() => player.position.z < MARKERS.z - 15);
    powers.markerTarget = null;
    this.ringSay('ringVg3');
    await wait(1.0);
    flicker();
    vs.markerLight(0.12);
  },

  // ---- 6. The Orange Lanterns: out of the dark at them; green light eaten; the blue ring, and their hunger stilled
  async vgFight(vg) {
    const { ui, player, powers, hud, engine } = this, fc = vg.fc;
    this.vgFloor = 18;
    // (out of the dark ahead, coming at them: four, and four more once they're into it)
    const ahead = player.position.clone().add(V(0, 0, -55));
    const wave = [V(-20, 6, 0), V(18, 4, -8), V(-6, -8, -14), V(10, 12, -20)].map((o) => this.vgSpawn(ahead.clone().add(o)));
    this.takeControl();
    this.director.cut(player.position.clone().add(V(4, 2.2, 6)), ahead.clone(), 46);
    await wait(1.4);
    await this.vgSay(vg.kt, 'ktVg3', { skip: false });
    await this.vgSay(vg.kw, 'kwVg5', { skip: false });
    if (!powers.selected) powers.arm(constructInfo('fist')); // (the fist to hand: the wheel has the rest)
    this.giveControl('Fight them off');
    hud.tutorial({ kicker: 'The Vega system', n: 1, of: 1, title: 'The Orange Lanterns', html: 'Hit them with your constructs.' });
    // their first: his constructs eaten
    let eaten = 0, first = 0;
    fc.onEaten = () => { eaten++; if (eaten === 1) { first = engine.time; hud.tutorial(null); this.bark('halVg3'); this.ringSay('ringVg4'); hud.callout?.('Eaten', 'block'); } };
    await waitFor(() => eaten >= 3 || (eaten >= 1 && engine.time - first > 7) || fc.members.some((m) => m.action?.phase === 'feed'));
    // the blue ring: lit on its own, and the ones round him go still
    fc.onEaten = null;
    this.orHope(fc);
    this.orPulse();
    await wait(0.5);
    this.vgSay(vg.kt, 'ktVg4', { skip: false }).catch(console.warn);
    hud.tutorial({ kicker: 'The Vega system', n: 1, of: 1, title: 'Hope', html: 'Press <kbd>H</kbd> to light the blue ring: the Orange Lanterns near you lose their hunger for a few seconds, and your constructs land. Then it needs time to come back. A parried grab opens one too.' });
    wait(10).then(() => hud.tutorial(null));
    // (the second four, from either side, once two of the first are down)
    await waitFor(() => wave.filter((m) => m.alive).length <= 2);
    const p2 = player.position.clone();
    for (const o of [V(-40, 8, -10), V(42, -4, -6), V(-34, -10, 24), V(36, 14, 20)]) wave.push(this.vgSpawn(p2.clone().add(o)));
    this.ringSay('ringVg3');
    await waitFor(() => !wave.some((m) => m.alive));
    hud.tutorial(null);
    this.takeControl();
    this.orHope(null);
    this.vgFloor = 0;
    void ui; void powers;
  },

  // ---- 7. After: what they are; Okaara
  async vgEnd(vg) {
    const { ui, director, player } = this, vs = vg.space;
    const hold = this.sgHold(POSES.hover, 0.5); // (in space: nowhere to set down; hung there in his light)
    // (turned to Okaara and the squad put in its places round him, on the cut: after the fight they're anywhere, and shots
    // placed by an offset from him landed in one of them)
    const p = player.position.clone();
    player.place(p, yawTo(p, vs.planetAt));
    this.vgFormation(0, true);
    const f = V(Math.sin(player.yaw), 0, Math.cos(player.yaw)), r = V(-f.z, 0, f.x);
    this.vgFaceShot(vg.kw, 2.8, 1);
    await this.vgSay(vg.kw, 'kwVg6');
    await this.halClose(1.0, 1);
    await this.say('halVg4');
    this.vgFaceShot(vg.kt, 2.2, -1);
    await this.vgSay(vg.kt, 'ktVg5');
    // Okaara, past them, glinting: from behind them
    const ahead = vs.planetAt.clone().lerp(p, 0.6);
    director.cut(p.clone().addScaledVector(f, -7).addScaledVector(r, 1.2).add(V(0, 2.6, 0)), ahead, 40);
    director.move(p.clone().addScaledVector(f, -5).addScaledVector(r, 1.0).add(V(0, 2.0, 0)), vs.planetAt.clone().lerp(p, 0.4), 6, ease.inOut, 38);
    await wait(1.4);
    await this.vgSay(vg.kw, 'kwVg7');
    await ui.fade(1, 1.6);
    this.vgSpace = false;
    vg.form = false;
    this.orHope(null);
    hold.stop(); // (played on, its animator's task would run on beside the next chapter's)
    // (on into Okaara, from the black)
  },
};
void damp;
