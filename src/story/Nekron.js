import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { wait, waitFor, tween, ease, onFrame } from '../engine/Time.js';
import { assetUrl } from '../engine/Assets.js';
import { createRing, createCharacter, createSinestro, yellowLantern, createSapphire, createIndigo, createScar, createWilliamHand, blackHand, createBlackLantern, createOrangeBattery, deadPerson, deadPersonK, JAW } from '../characters/Characters.js';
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
import { loadProps } from '../props/Props.js';
import { HandHouse, HAND_HOUSE_PROPS, STREET_Z } from '../scenes/HandHouse.js';
import { powerBattery } from '../scenes/Battery.js';
import { blackRing, blueRing, fearRing, indigoRing } from './Exile.js';
import { ownSkin } from './Gym.js';
import { fall, landFx, riseFrom, CLAW_UP } from './Rising.js';

// Part Ten's ninth chapter (`nekron`, mixed into story/Night.js; methods and state `nk`), Act Three's first: Coast City at two
// in the morning, the Hand family's street (scenes/HandHouse.js), out of Indigo-1's flash from Okaara with all the leaders.
// The comics' (Blackest Night #5-6): the black battery coming down on the Hand Mortuary, Scar bringing it, the leaders going
// for her, its charge read out to a hundred percent, Nekron summoned at it and raising the dead, William Hand his tether.
// Ours: the street, the fight in it under the climbing charge, Scar throwing him back, the staging, every word.
const V = (x, y, z) => new THREE.Vector3(x, y, z);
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
const FIGHT = { floor: 22, time: 72, from: 0.62, near: 7.5 };
const _a = V(0, 0, 0), _b = V(0, 0, 0);

export const NekronChapter = {
  async buildNekron(stage) {
    stage('props', 0);
    await loadProps(HAND_HOUSE_PROPS, (k) => stage('props', k * 0.4)).catch(console.warn);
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
    const street = new HandHouse({ engine }).build();
    const nk = (this.nk = { z: street, f: street, street, floorY: 0 });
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
      const n = comp('nekron', r, { spread: 0.1, adduct: 0.04, look: 0.7, stances: {}, groundStance: true });
      n.mode = 'script';
      nk.scythe = await new GLTFLoader().loadAsync(assetUrl('models/nekron_scythe.glb')).then((g) => g.scene).catch(() => null);
      if (nk.scythe) { shade({ root: nk.scythe }); nk.scythe.visible = false; street.scene.add(nk.scythe); }
      // (his eyes: two cold points of light in the skull's sockets, put there off his head each frame)
      const eye = new THREE.SpriteMaterial({ map: glowTexture('rgba(255,255,255,1)', 'rgba(170,170,255,0.3)'), color: new THREE.Color(1.3, 1.3, 1.6), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.9 });
      nk.eyes = [-0.043, 0.043].map((x) => { const sp = new THREE.Sprite(eye); sp.scale.setScalar(0.07); sp.visible = false; sp.userData.x = x; street.scene.add(sp); return sp; });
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
    nk.corps = [601, 607, 613, 619].map((seed) => {
      const r = createBlackLantern(ch.abin, { seed });
      shade(r);
      const ring = blackRing(createRing());
      this.attachRing(ring, r);
      r.root.visible = false;
      r.root.position.set(0, -300, 0);
      street.scene.add(r.root);
      return { rig: r, ring, member: null };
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
    // the rubble of the house round its foot: chunks of its plaster and tile, solid
    nk.rubble = new THREE.Group();
    nk.rubble.visible = false;
    const plaster = new THREE.MeshStandardMaterial({ color: 0xbfb39c, roughness: 0.9 }), tile = new THREE.MeshStandardMaterial({ color: 0x8a5a44, roughness: 0.85 });
    let sd = 41;
    const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 46; i++) {
      const a = rnd() * Math.PI * 2, r = 5.2 + rnd() * 3.4, s = 0.3 + rnd() * 0.9;
      const m = new THREE.Mesh(new THREE.BoxGeometry(s * (1 + rnd()), s * 0.5, s), rnd() < 0.35 ? tile : plaster);
      m.position.set(HOUSE.x + Math.cos(a) * r, s * 0.2, HOUSE.z - 0.2 + Math.sin(a) * r * 0.9);
      m.rotation.set((rnd() - 0.5) * 0.8, rnd() * 6, (rnd() - 0.5) * 0.8);
      m.castShadow = m.receiveShadow = true;
      nk.rubble.add(m);
    }
    street.scene.add(nk.rubble);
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
      // (the scythe by his right hand, its foot on the ground, the blade back over his shoulder: held forward or out to the
      // side, it came into every close-up of him; his hand on its shaft)
      const n = nk.nekron;
      if (n?.holder.visible && nk.scythe?.visible) {
        const f = _a.set(Math.sin(n.yaw), 0, Math.cos(n.yaw)), r = _b.set(-f.z, 0, f.x);
        const shaft = n.holder.position.clone().setY(0).addScaledVector(r, 0.72).addScaledVector(f, -0.12);
        nk.scythe.position.copy(shaft).addScaledVector(f, -0.39);
        nk.scythe.rotation.set(0, n.yaw + Math.PI / 2, 0);
        nk.grip = shaft.add(V(0, 1.5, 0));
      }
      // (his eyes in his sockets; his light, and Hand's, before them)
      if (n?.holder.visible) {
        const h = n.head(), f = _a.set(Math.sin(n.yaw), 0, Math.cos(n.yaw)), r = _b.set(-f.z, 0, f.x), up = 2.455 - (h.y - (n.holder.position.y - n.hips));
        for (const e of nk.eyes ?? []) { e.visible = true; e.position.copy(h).addScaledVector(f, 0.15).addScaledVector(r, e.userData.x).add(V(0, up, 0)); }
        nk.nekLight.position.copy(h).addScaledVector(f, 1.5).add(V(0, 0.8, 0));
        nk.nekLight.intensity = 3.0;
      }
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

  nkEnter(nk, at, yaw) {
    const { player, powers, audio } = this, v = nk.street;
    this.show(v);
    this.world = 'earth';
    this.playerActive = true;
    if (player.rig !== this.suit) this.putOnSuit();
    player.spawn(v.physics, v.scene, at, yaw);
    player.ground = () => 0;
    player.surface = 'asphalt';
    powers.attach({ scene: v.scene, physics: v.physics, ground: () => 0, floor: () => 0, canLand: () => true, center: V(0, 0, STREET_Z), radius: 60, ceiling: 60, water: -200 });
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
    // (across the street from the house, low, past them at it: its windows dark, the one lamp down the street)
    director.cut(HAL_AT.clone().add(V(-3.2, 1.5, 6.2)), HOUSE.clone().add(V(0, 4.5, 6)), 46);
    director.move(HAL_AT.clone().add(V(-2.6, 1.55, 5.2)), HOUSE.clone().add(V(0, 4.5, 6)), 6, ease.inOut, 44);
    ui.loadEnd?.();
    await ui.fade(0, 0.6);
    this.mpBlink(nk, at(SPOTS.ig), true).catch(console.warn);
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
    powers.attach({ scene: nk.street.scene, physics: nk.street.physics, ground: () => 0, floor: () => 0, canLand: () => true, center: V(0, 0, STREET_Z), radius: 60, ceiling: 60, water: -200 });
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
    nk.corps.forEach((d, i) => {
      const rig = d.rig, at = V(-24 + i * 16, 22 + (i % 2) * 5, -20 - (i % 2) * 8);
      rig.root.visible = true;
      d.member = fc.add({ rig, ring: d.ring, side: 'death', kind: 'dead', at: at.clone(), damage: 6 });
      d.member.place(at, yawTo(at, player.position));
    });
    // ours into it; Atrocitus's stream on what Hal's marked; Larfleeze keeps by Sayd
    this.kpLoose(nk, nk.carol, { kind: 'carol', bolt: 'love', fly: sapFlight });
    this.kpLoose(nk, nk.indigo, { kind: 'indigo', bolt: 'indigo', blink: true });
    this.kpLoose(nk, nk.sin, { kind: 'sinestro', bolt: 'fear' });
    this.kpLoose(nk, nk.walker, { kind: 'walker', bolt: 'hope' });
    const a = nk.atro;
    if (a) { const p0 = a.holder.position.clone(), p1 = V(-13, 7.5, STREET_Z - 3); tween(1.6, (k) => a.holder.position.lerpVectors(p0, p1, ease.inOut(k)), ease.linear).catch(console.warn); }
    let spewT = 4;
    const atroSpew = onFrame((dt) => {
      if (!a || nk.held) return;
      spewT -= dt;
      const live = fc.members.filter((m) => m.side === 'death' && m.alive && m.state !== 'apart');
      const near = live.filter((m) => m.mark?.light === 'will' && engine.time - m.mark.t < 2).sort((x, y) => x.pos.distanceTo(a.holder.position) - y.pos.distanceTo(a.holder.position))[0];
      if (near) { a.yaw = yawTo(a.holder.position, near.pos); a.holder.rotation.set(0, a.yaw, 0); }
      if (spewT <= 0 && near) {
        spewT = 2.6 + Math.random() * 1.6;
        const from = a.rig.bonePosition('head', V(0, 0, 0)).add(V(Math.sin(a.yaw) * 0.25, -0.12, Math.cos(a.yaw) * 0.25));
        tween(0.5, (k) => nk.red.set(from, near.tg?.position ?? near.pos, 0.9 * Math.sin(k * Math.PI)), ease.linear).then(() => { nk.red.set(null); if (near.alive) near.lightHit('rage', near.pos.clone()); }).catch(console.warn);
      }
    });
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
    run(); atroSpew(); floor();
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
    for (const k of ['sin', 'carol', 'indigo', 'walker']) { const c = nk[k]; if (c?.member) this.kpBack(nk, c, HAL_AT.clone().add(SPOTS[k === 'indigo' ? 'ig' : k]), yawTo(HAL_AT, NEK_AT)); }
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
      if (nk.scythe) nk.scythe.visible = true;
      n.body?.hold?.('R', true);
      n.anim.reach('R', () => nk.grip ?? n.head(), { rate: 4 });
      n.anim.lookAt(this.headOf(player.rig), 0.4);
      // (down the street at a walk: from beside it, as he comes)
      director.cut(NEK_AT.clone().add(V(6, 1.2, 4.6)), NEK_FROM.clone().add(V(0, 1.9, 0)), 36);
      director.move(NEK_AT.clone().add(V(3.4, 1.1, 3.6)), NEK_AT.clone().add(V(2, 2.0, 0)), 9, ease.inOut, 38);
      n.loco.speed = 1.3;
      await tween(NEK_FROM.distanceTo(NEK_AT) / 3.2, (k) => n.place(NEK_FROM.clone().lerp(NEK_AT, k), yawTo(NEK_FROM, HAL_AT)), ease.linear);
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

  // ---- 6. The end of the first of Act Three
  async nkEnd(nk) {
    const { ui } = this;
    await ui.fade(1, 1.6);
    nk.marks?.();
    this.nkActive = false;
    this.ambience();
    const { RoamSave } = await import('../engine/Save.js');
    const pick = await ui.screen({ kicker: 'Part Ten · Blackest Night', title: 'TO BE CONTINUED', subtitle: 'Part Ten goes on', body: 'The black battery stands where the Hand family’s house stood. Nekron is in Coast City, and every grave in it is open. Nothing you have can touch him while William Hand kneels in the black. Next: the Entity.', buttons: ['Free roam', 'Quit to title'] });
    if (pick === 0) { RoamSave.resumeAfterReload('world'); await new Promise(() => {}); return; }
    location.hash = '';
    location.reload();
    await new Promise(() => {});
  },
};
void makePose; void fall;
