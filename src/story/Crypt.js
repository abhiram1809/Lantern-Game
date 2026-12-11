import * as THREE from 'three';
import { wait, waitFor, tween, ease, onFrame } from '../engine/Time.js';
import { createRing, createKilowog, createKatma, createCorpswoman, createCorpsman, createScar, createBlackLantern, blackLantern } from '../characters/Characters.js';
import { createGuardian } from '../characters/Guardian.js';
import { makePose, still, POSES } from '../characters/Poses.js';
import { Particles } from '../fx/Particles.js';
import { glowTexture } from '../fx/Textures.js';
import { createShaft } from '../fx/GreenLight.js';
import { constructMesh, constructInfo } from '../powers/Constructs.js';
import { FearCorps } from '../enemies/FearCorps.js';
import { Crypt, CRYPT, TOP, DAIS, vaultAt, vaultDir, vaultAngle } from '../scenes/Crypt.js';
import { blackRing } from './Exile.js';
import { seize, THROWN, throwTo, fall, landFx, riseFrom, chips } from './Rising.js';

// Part Ten's `crypt` (mixed into story/Night.js). The comics' (Blackest Night #1, Green Lantern Corps #39-40): on Oa the
// Guardian Scar kills one of the Guardians and makes prisoners of the rest, and the black rings break into the crypt of
// the Corps and raise its dead; light alone can't keep them down. Ours: Torvin's funeral (he was killed by the Reds in Part
// Nine's convoy) is why Hal is there; the crypt as built; the fight, the way up the well and the seal; Abin Sur's empty
// vault (his remains were carried to Oa in Part Two); the words but the black ring's.
//  1. The funeral: the Corps round the dais, the Guardians and Scar, the rite, Torvin carried up to his vault
//  2. The rings: down the well in their hundreds, into the vaults; Torvin out of his, risen
//  3. Scar: a Guardian killed, the other taken, and she's gone up the well
//  4. The fight on the floor: green light knocks them apart, and they put themselves back together
//  5. Up the well with the dead coming out of the vaults; Abin Sur's, empty
//  6. The seal: Kilowog closes the mouth while Hal keeps the dead off it
//  7. Shut, and what's been lost
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const yawTo = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const ring = (a, r, y = 0) => V(Math.sin(a) * r, y, Math.cos(a) * r);
const HAL_AT = V(0, 0, 4.3); // on the floor before the dais, facing it
const TORVIN_VAULT = [1, 0, 0]; // (tier, column, row)
const ABIN_VAULT = [3, 10, 0];
// the mourners on the floor round the dais (angle from +z, radius), the Guardians and Scar across it
const MOURNERS = [['kilowog', 0.62, 4.7], ['katma', -0.55, 4.5], ['rookie', 1.15, 4.55], ['rookief', -1.12, 4.5]];
const GUARD = [[Math.PI - 0.42, 3.35], [Math.PI + 0.42, 3.35]], SCAR = [Math.PI, 4.05];
// the dead: the first out on the floor, and those out of the vaults he climbs past (tier, column, row)
const FIRST = [[0, 3, 0], [0, 17, 1], [1, 6, 1], [1, 14, 0]];
const CLIMB = [[2, 4, 0], [3, 15, 1], [4, 8, 0], [5, 1, 1]];
const SEAL = { time: 40, out: 0.82, breakers: 4, more: [[7, 3, 0], [7, 11, 1], [6, 6, 1]] }; // (`out`: when Kilowog calls them up through it; `breakers`: how many at the seal)
const DEAD_SEEDS = [11, 23, 37, 44, 58, 66, 72, 85, 97, 104];
// Torvin laid out on his bier
const LIE_TV = makePose({ ...POSES.lieBack, nx: 0.04, eL: 0.4, eR: 0.4, aL: [0.12, -1, -0.02], aR: [-0.12, -1, -0.02] });

export const CryptChapter = {
  async buildCrypt(stage) {
    stage('props', 1);
    stage('crypt', 0);
    this.crFor();
    stage('crypt', 1);
    await this.warmUp(this.cr.set.scene, null, [this.cr.set.scene], (k) => stage('shaders', k));
  },

  crFor() {
    if (this.cr) return this.cr;
    const ch = this.assets.characters, { engine, powers, player, audio, director } = this;
    const cr = (this.cr = {});
    const set = (cr.set = new Crypt({ engine }).build());
    const active = () => this.crActive;
    const greenRing = (rig) => { const r = createRing(); this.attachRing(r, rig); return r; };
    // ---- the mourners: Kilowog, Katma, two of his rookies, each with a ring
    cr.corps = {};
    for (const [name] of MOURNERS) {
      const rig = name === 'kilowog' ? (ch.kilowog ? createKilowog(ch.kilowog) : null)
        : name === 'katma' ? (ch.katma ? createKatma(ch.katma, { uniform: true }) : null)
          : name === 'rookie' ? createCorpsman(ch.abin, { seed: 57 })
            : ch.katma ? createCorpswoman(ch.katma, { skin: [1.2, 0.62, 0.32], hair: [0.2, 0.12, 0.08], scale: 0.97 }) : createCorpsman(ch.abin, { seed: 160 });
      if (!rig) continue;
      const c = this.companion(set, rig, { spread: name === 'kilowog' ? 0.17 : 0.08, adduct: name === 'kilowog' ? 0 : 0.08, look: 0.7, groundStance: true, stances: name === 'kilowog' ? undefined : {}, active });
      c.ring = greenRing(rig);
      c.name = name;
      cr.corps[name] = c;
    }
    // ---- the Guardians at the dais (two of them), and Scar
    cr.guardians = [2, 5].map((seed) => {
      const g = createGuardian(ch.abin, this.mocap, { seed, hairCount: 1500 });
      g.u.uTint.value.setScalar(0.62); // (pale skin under the crypt's green, close to its light, washed white)
      set.scene.add(g.root);
      return g;
    });
    set.updaters.push((dt) => { if (!this.crActive) return; for (const g of cr.guardians) if (g.root.visible) { g.bl.update(dt); g.anim.update(dt); } });
    if (ch.sayd) {
      cr.scar = this.companion(set, createScar(ch.sayd), { spread: 0.1, look: 0.75, groundStance: true, active });
      cr.scar.mode = 'stand';
    }
    // ---- Torvin on the bier in a coffin of light (a Corpsman of Abin Sur's scan, as he was in the convoy)
    const tv = (cr.torvin = this.companion(set, createCorpsman(ch.abin, { seed: 91 }), { spread: 0, adduct: 0.06, look: 0.6, stances: {}, active }));
    tv.mode = 'script';
    tv.anim.play(still(LIE_TV, 0), 0);
    cr.coffin = constructMesh(new THREE.BoxGeometry(1.0, 0.62, 2.25), { uPattern: 1, uScale: 0.18, outline: 0.016 });
    cr.coffin.userData.set('uOpacity', 0.38);
    cr.coffin.userData.set('uForm', 1);
    set.scene.add(cr.coffin);
    set.empty(...TORVIN_VAULT); // (his is the rig: his vault's bier waits for him)
    set.empty(...ABIN_VAULT); // (his vault's empty when Hal gets there)
    // ---- the dead: Black Lanterns of Abin Sur's scan, each with a black ring; made now, kept out of sight
    cr.pool = DEAD_SEEDS.map((seed) => {
      const rig = createBlackLantern(ch.abin, { seed });
      const r = blackRing(createRing());
      this.attachRing(r, rig);
      rig.root.visible = false;
      rig.root.position.set(0, -300, 0);
      set.scene.add(rig.root);
      return { rig, ring: r };
    });
    cr.torvinRing = blackRing(createRing());
    cr.torvinRing.visible = false;
    set.scene.add(cr.torvinRing);
    // (the black ring's light in his niche while it takes him: made with the scene, dark till then, so lighting it costs
    // no recompile)
    cr.nicheLight = new THREE.PointLight(0x8e7cff, 0, 3.2, 2);
    set.scene.add(cr.nicheLight);
    // ---- the battle: the dead (FearCorps' 'death'), and ours when they're let loose
    const fc = (cr.fc = new FearCorps({ scene: set.scene, physics: set.physics, powers, player, audio, director, engine, centre: V(0, 0, 0), radius: CRYPT.rIn - 0.9, floor: 0.8, away: V(0, TOP + 30, 0) }));
    fc.halLight = () => 'will';
    fc.bodiesStay = 1e9;
    // (ours hover round the post: the floor first, then wherever Hal is in the well; `col.r` sets how far out, 14 + it)
    cr.post = { name: 'The crypt', x: 0, z: 0, top: 2, w: 0, col: { r: -7.2, top: 0 }, integrity: 1, wreckers: 0, down: false, anchor: (k, a, out = V(0, 0, 0)) => out.set(Math.sin(a) * 2, 1, Math.cos(a) * 2) };
    // the seal as the dead's post: they hang under its leaves and tear at them
    cr.sealPost = { name: 'The seal', x: 0, z: 0, top: TOP, w: 0, col: { r: 1, top: TOP }, integrity: 1, wreckers: 0, down: false, reach: 0,
      anchor: (k, a, out = V(0, 0, 0)) => out.set(Math.sin(a) * (CRYPT.rIn - 1.6) * (1 - set.sealK * 0.6), TOP - 0.2, Math.cos(a) * (CRYPT.rIn - 1.6) * (1 - set.sealK * 0.6)) };
    // ---- the rings coming down the well, Scar's black, the Guardians' light, the ash
    cr.rain = this.crRingRain(set);
    cr.ash = new Particles(900, { additive: false, soft: 0.5, puffy: true, gravity: 0.3, drag: 1.4, turbulence: 0.7 });
    cr.chips = new Particles(700, { additive: false, gravity: 9.8, drag: 0.4 }); // (the veils' stone, broken, falling hard)
    set.scene.add(cr.ash.points, cr.chips.points);
    cr.beam = this.crDarkBeam(set);
    cr.gBeams = cr.guardians.map(() => { const b = createShaft({ from: V(0, 0, 0), to: V(0, -1, 0), radiusFrom: 0.03, radiusTo: 0.1, color: new THREE.Color(0.3, 1.6, 0.6) }); b.visible = false; b.frustumCulled = false; set.scene.add(b); return b; });
    cr.shroud = new THREE.Mesh(new THREE.SphereGeometry(0.9, 24, 16), new THREE.MeshBasicMaterial({ color: 0x030205, transparent: true, opacity: 0, depthWrite: false }));
    cr.shroud.visible = false;
    set.scene.add(cr.shroud);
    set.updaters.push((dt, t) => {
      if (!this.crActive) return;
      fc.update(dt, t);
      cr.ash.update(dt, t, engine.camera, engine.renderer);
      cr.chips.update(dt, t, engine.camera, engine.renderer);
      for (const b of [...cr.gBeams, cr.beam.core]) if (b.userData.uniforms) b.userData.uniforms.uTime.value = engine.time;
      // (the vaults' light round the camera: at its height in the shaft, on the axis, but never near the camera: with Hal in
      // the middle of the shaft, at the mouth, it was a metre from him and flooded him and the whole frame green. Across the
      // shaft from the camera as far as it takes to be 4.5 m off, under the ceiling, and fading as the camera climbs into the
      // throat, where Oa's sky lights it)
      const cam = engine.camera.position, camR = Math.hypot(cam.x, cam.z), off = Math.max(0, 4.5 - camR), cx = camR > 1e-3 ? cam.x / camR : 1, cz = camR > 1e-3 ? cam.z / camR : 0;
      set.wallLight.position.set(-cx * off, Math.min(cam.y, TOP - 4), -cz * off);
      if (!cr.lightOut) set.wallLight.intensity = 46 * (1 - smoothstep(TOP - 9, TOP - 1, cam.y));
    });
    return cr;
  },

  // The black rings down the well: from the mouth, each to a vault of its own (or a body), in arcs, one instanced draw
  // of small black rings and their glints. `go(targets, onArrive)`: [{ at: Vector3, delay }], onArrive(i) as each lands.
  // (`from()`: where each comes in from, the crypt's mouth unless it's given: the memorial park's night sky)
  // (`white`: the white rings, pale metal lit from inside, a white glint, a thread of pale light behind each: story/White.js)
  crRingRain(set, { from = () => V((Math.random() - 0.5) * 5, TOP + 7, (Math.random() - 0.5) * 5), rise = [4, 6], streak = null, glint: gsize = 5.0, white = false } = {}) {
    const n = 160, geo = new THREE.TorusGeometry(0.11, 0.03, 6, 14);
    const mesh = new THREE.InstancedMesh(geo, white ? new THREE.MeshStandardMaterial({ color: 0xe8ebf2, emissive: 0x9aa4c0, emissiveIntensity: 0.6, roughness: 0.35, metalness: 0.6 }) : new THREE.MeshStandardMaterial({ color: 0x060608, roughness: 0.3, metalness: 0.9 }), n);
    mesh.frustumCulled = false;
    mesh.count = 0;
    const glint = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)), new THREE.PointsMaterial({ color: white ? new THREE.Color(1.1, 1.15, 1.3) : new THREE.Color(0.75, 0.65, 1.35), size: gsize, sizeAttenuation: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.95 }));
    glint.frustumCulled = false;
    glint.geometry.setDrawRange(0, 0);
    // (each leaves a thread of black smoke behind it)
    const trail = new Particles(1600, white ? { additive: true, drag: 2, turbulence: 0.3 } : { additive: false, soft: 0.4, puffy: true, gravity: 0, drag: 2, turbulence: 0.3 });
    const smoke = white ? [[0.55, 0.58, 0.7, 0.8], [0.15, 0.16, 0.2, 0]] : [[0.03, 0.025, 0.05, 0.75], [0.01, 0.01, 0.015, 0]];
    set.scene.add(mesh, glint, trail.points);
    // (and, seen from far off, `streak`: a pale tail of light behind each, a comet's, its colours over its life)
    const tail = streak && new Particles(6000, { additive: true, drag: 1.5 });
    if (tail) set.scene.add(tail.points);
    let paths = [], clock = 0, cb = null;
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = V(0, 0, 0), one = V(1, 1, 1);
    set.updaters.push((dt, t) => {
      trail.update(dt, t, set.engine.camera, set.engine.renderer);
      tail?.update(dt, t, set.engine.camera, set.engine.renderer);
      if (!paths.length) return;
      clock += dt;
      let i = 0;
      const gp = glint.geometry.attributes.position;
      for (const r of paths) {
        const k = (clock - r.delay) / r.dur;
        if (k < 0 || r.done) continue;
        if (k >= 1) { r.done = true; cb?.(r.i); continue; }
        // (a curve: in at the mouth, out over the shaft, and in to its vault)
        const u = ease.inOut(k);
        p.set(0, 0, 0).addScaledVector(r.a, (1 - u) * (1 - u)).addScaledVector(r.c, 2 * u * (1 - u)).addScaledVector(r.b, u * u);
        e.set(clock * 9 + r.i, clock * 7, 0);
        mesh.setMatrixAt(i, m4.compose(p, q.setFromEuler(e), one));
        gp.setXYZ(i, p.x, p.y, p.z);
        if (tail) {
          // (along the way it came this frame, so a fast one's tail is a line, not dots)
          const l = r.last ?? p, n = Math.min(14, Math.ceil(l.distanceTo(p) / 0.45));
          for (let j = 1; j <= n; j++) tail.emit(1, (qq, v) => { const w = j / n; qq[0] = l.x + (p.x - l.x) * w; qq[1] = l.y + (p.y - l.y) * w; qq[2] = l.z + (p.z - l.z) * w; v[0] = v[1] = v[2] = 0; }, { life: streak.life ?? 0.5, size: streak.size ?? [0.5, 0.04], color: streak.color });
          (r.last ??= V(0, 0, 0)).copy(p);
        }
        if ((i + Math.floor(clock * 30)) % 2 === 0) trail.emit(1, (qq, v) => { qq[0] = p.x; qq[1] = p.y; qq[2] = p.z; v[0] = v[1] = v[2] = 0; }, { life: 0.7, size: white ? [0.07, 0.01] : [0.18, 0.04], color: smoke });
        i++;
      }
      mesh.count = i;
      mesh.instanceMatrix.needsUpdate = true;
      glint.geometry.setDrawRange(0, i);
      gp.needsUpdate = true;
      if (paths.every((r) => r.done)) { paths = []; mesh.count = 0; glint.geometry.setDrawRange(0, 0); }
    });
    return {
      go(targets, onArrive) {
        clock = 0;
        cb = onArrive;
        paths = targets.slice(0, n).map((t, i) => {
          const a = from(t), b = t.at.clone();
          const c = a.clone().lerp(b, 0.5).add(V((Math.random() - 0.5) * 6, rise[0] + Math.random() * rise[1], (Math.random() - 0.5) * 6));
          return { i, a, b, c, delay: t.delay, dur: t.dur ?? 1.1 + Math.random() * 0.9, done: false };
        });
      },
    };
  },

  // Scar's black: a beam from her hand, a dark core with a violet sheen round it; `span(from, to, k)`
  crDarkBeam(set) {
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1, 8, 1, true).translate(0, 0.5, 0).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x050308, transparent: true, opacity: 0.95, depthWrite: false }));
    const sheen = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1, 10, 1, true).translate(0, 0.5, 0).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.35, 0.2, 0.7), transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    const g = new THREE.Group();
    g.add(core, sheen);
    g.visible = false;
    set.scene.add(g);
    return {
      core,
      span: (from, to, k) => { g.visible = k > 0; g.position.copy(from); g.lookAt(to); g.scale.set(Math.max(0.01, k), Math.max(0.01, k), from.distanceTo(to)); sheen.material.opacity = 0.35 * k; },
    };
  },

  // ---- the chapter
  async crypt() {
    const { ui } = this;
    this.takeControl();
    ui.objective(null);
    ui.clock(this.save.info('crypt').clock);
    if (!this.cr) {
      ui.loadStart('Part Ten · The crypt', [['props', 'Loading', 1], ['crypt', 'Building the crypt', 2], ['shaders', 'Getting the light right', 3]]);
      await this.buildCrypt((k, x) => ui.loadStage(k, x));
    }
    const cr = this.cr;
    this.crEnter(cr, HAL_AT, Math.PI);
    await this.crFuneral(cr);
    await this.crRings(cr);
    await this.crScar(cr);
    await this.crFight(cr);
    await this.crClimb(cr);
    await this.crSeal(cr);
    await this.crShut(cr);
    this.crActive = false;
    await this.crEnd();
  },

  // the crypt as the scene: Hal in it in the suit, the ring bound to the well
  crEnter(cr, at, yaw) {
    const { player, powers, audio, engine } = this, set = cr.set;
    this.world = 'oa';
    this.show(set);
    this.crActive = true;
    this.playerActive = true;
    engine.gradeUniforms.uFlash.value = 0;
    if (player.rig !== this.suit) this.putOnSuit();
    player.spawn(set.physics, set.scene, at, yaw);
    const floor = (x, z) => set.floorAt(x, z, player.object.position.y);
    player.ground = floor;
    player.surface = 'stone';
    player.camDist = 3.2;
    powers.attach({ scene: set.scene, physics: set.physics, ground: floor, floor, canLand: (x, z) => set.canLand(x, z), center: V(0, 0, 0), radius: CRYPT.rWall - 0.7, ceiling: TOP + 5, bounds: set.bounds });
    powers.setCharge(100);
    powers.health = powers.maxHealth ?? 100;
    powers.regen = 1.5;
    Object.assign(powers.enabled, { hud: false, constructs: false, flight: false });
    this.hud.show(false);
    this.ambience(audio.roomTone(0.05), audio.pad([49, 73.4, 98, 146.8], 0.022, { cutoff: 340 }));
  },

  crSay(c, key, extra) { return c?.body ? this.perform(c.body, key, [], extra) : this.say(key, extra); },
  // a close-up of a companion's face, from in front of them (and a little to one side)
  crFace(c, dist = 1.6, side = 1, fov = 32) {
    const h = c.rig.bonePosition('head', V(0, 0, 0)), f = V(Math.sin(c.yaw), 0, Math.cos(c.yaw)), r = V(-f.z, 0, f.x);
    this.director.cut(h.clone().addScaledVector(f, dist).addScaledVector(r, 0.55 * side).add(V(0, -0.12, 0)), h.clone().add(V(0, -0.04, 0)), fov);
  },

  // ---- 1. The funeral: the Corps round the dais, the Guardians and Scar across it, Torvin in his coffin of light; the
  // rite; the coffin up to his vault
  async crFuneral(cr) {
    const { ui, director, player, audio } = this, set = cr.set, tv = cr.torvin, centre = V(0, DAIS.h, 0);
    // everyone in their places, looking at the bier
    for (const [name, a, r] of MOURNERS) { const c = cr.corps[name]; if (!c) continue; const p = ring(a, r); c.mode = 'stand'; c.holder.visible = true; c.place(p, yawTo(p, centre)); c.anim.lookAt(() => centre.clone().setY(1.2), 0.5); }
    cr.guardians.forEach((g, i) => { const [a, r] = GUARD[i], p = ring(a, r); g.root.visible = true; g.root.position.copy(p); g.root.rotation.y = yawTo(p, centre); g.anim.lookAt(() => centre.clone().setY(1.1), 0.45); });
    const sc = cr.scar;
    if (sc) { const p = ring(...SCAR); sc.holder.visible = true; sc.place(p, yawTo(p, centre)); sc.anim.lookAt(() => centre.clone().setY(1.1), 0.5); }
    // Torvin on the bier, his head to -z, in his coffin
    const bierAt = V(0, set.bierTop + 0.12, 0);
    tv.holder.visible = true;
    tv.holder.position.copy(bierAt);
    tv.holder.rotation.set(-Math.PI / 2, 0, 0, 'YXZ');
    cr.coffin.position.copy(bierAt).add(V(0, 0.1, 0));
    cr.coffin.rotation.set(0, 0, 0);
    player.place(HAL_AT, Math.PI);
    player.lookAt(() => centre.clone().setY(1.2), 0.5);
    // from high up the well: down past the tiers of veils onto the floor, the ring of light, the dais and them round it
    director.cut(ring(0.5, CRYPT.rIn - 1.2, 19), V(0, 0, 0), 58);
    director.move(ring(0.8, CRYPT.rIn - 0.6, 12.5), V(0, 0.4, 0), 9, ease.inOut, 52);
    ui.loadEnd?.();
    await ui.fade(0, 2.2);
    await wait(1.4);
    this.ringSay('ringCr0');
    await wait(2.6);
    // the eldest of the two, from below his face
    const g1 = cr.guardians[0];
    this.gClose(g1, 1.6, 0.4, 30);
    g1.bl.play('decree');
    await this.gSay('gCr1', g1);
    await this.gSay('gCr2', g1);
    // the coffin up off the bier on its light, out over the floor and up to his vault, and into it
    const [vt, vc, vr] = TORVIN_VAULT, mouth = vaultAt(vt, vc, vr, 1.2), inside = vaultAt(vt, vc, vr, -1.25), d = vaultDir(vc), vYaw = Math.atan2(-d.x, -d.z);
    mouth.y = inside.y = vt * CRYPT.h + CRYPT.rows[vr][0] + 0.45;
    director.cut(V(0, 1.4, 8.6).add(V(2.5, 0, 0)), V(0, 3.6, 0), 50);
    director.move(V(2.0, 1.6, 8.4), mouth.clone().lerp(bierAt, 0.4), 7, ease.inOut, 48);
    audio.constructForm?.(0.8);
    audio.riser?.(4, 0.15);
    for (const c of Object.values(cr.corps)) c.anim.lookAt(() => cr.coffin.position, 0.5);
    player.lookAt(() => cr.coffin.position, 0.5);
    const lift = bierAt.clone().add(V(0, 2.2, 0));
    const carry = (a, b, dur, y0, y1) => tween(dur, (k) => {
      const e = ease.inOut(k);
      tv.holder.position.lerpVectors(a, b, e);
      const yaw = y0 + (y1 - y0) * e;
      tv.holder.rotation.set(-Math.PI / 2, yaw, 0, 'YXZ');
      cr.coffin.position.copy(tv.holder.position).add(V(0, 0.1, 0));
      cr.coffin.rotation.set(0, yaw, 0);
    }, ease.linear);
    await carry(bierAt, lift, 2.0, 0, 0);
    await carry(lift, mouth, 3.0, 0, vYaw);
    // into the vault: the coffin's light gone into the veil, and the veil sealed bright over him
    await carry(mouth, inside, 1.6, vYaw, vYaw);
    await tween(0.8, (k) => { cr.coffin.userData.set('uOpacity', 0.38 * (1 - k)); set.setFace(vt, vc, vr, k, 0); }, ease.inOut);
    cr.coffin.visible = false;
    set.strikeFace(vt, vc, vr);
    audio.ringChime?.();
    await wait(1.0);
    for (const c of Object.values(cr.corps)) c.anim.lookAt(() => centre.clone().setY(1.2), 0.5);
    // the mourners: Kilowog, Katma, Hal
    const kw = cr.corps.kilowog, kt = cr.corps.katma;
    if (kw) { kw.anim.lookAt(() => mouth, 0.5); this.crFace(kw, 2.0, -1); await this.crSay(kw, 'kwCr1'); }
    if (kt) { this.crFace(kt, 1.6, 1); await this.crSay(kt, 'ktCr1'); }
    this.halClose(1.2);
    await this.say('halCr1');
    // Scar, at Hal's side: she's come round the dais while they spoke
    if (sc) {
      const p = HAL_AT.clone().add(V(-1.3, 0, -0.4));
      sc.place(p, yawTo(p, HAL_AT.clone().add(V(0, 0, -1.4))));
      sc.anim.lookAt(this.headOf(player.rig), 0.6);
      player.lookAt(() => sc.rig.bonePosition('head', V(0, 0, 0)), 0.6);
      { const h = sc.rig.bonePosition('head', V(0, 0, 0)); director.cut(h.clone().add(V(1.2, 0.25, 1.4)), h.clone().lerp(player.position.clone().setY(1.5), 0.35), 36); }
      await this.crSay(sc, 'scarCr1');
      await this.say('halCr2');
      this.crFace(sc, 1.2, -1);
      await this.crSay(sc, 'scarCr2');
      await wait(0.6);
    }
  },

  // ---- 2. The rings: down the well into the vaults, the veils breaking all the way up; Torvin's last; him out of it
  async crRings(cr) {
    const { director, audio, player, engine } = this, set = cr.set, tv = cr.torvin, g = engine.gradeUniforms;
    audio.rumble?.(1.4, 0.6);
    this.ringSay('ringCr1');
    for (const c of Object.values(cr.corps)) c.anim.lookAt(() => V(0, TOP, 0), 0.6);
    player.lookAt(() => V(0, TOP, 0), 0.6);
    cr.scar?.anim.lookAt(() => V(0, TOP, 0), 0.5);
    // looking up the well from the floor: they come down out of the mouth
    director.cut(V(1.2, 1.4, 2.8), V(0, TOP, 0), 62);
    await wait(1.0);
    // every vault the rain reaches (a hundred of them, the floor's last), Torvin's among the last
    const targets = [];
    for (let t = CRYPT.tiers - 1; t >= 0; t--) for (let c = 0; c < CRYPT.n; c++) for (let r = 0; r < 2; r++) {
      if (Math.random() < 0.32 || (t === TORVIN_VAULT[0] && c === TORVIN_VAULT[1] && r === TORVIN_VAULT[2])) targets.push({ at: vaultAt(t, c, r, 0.1), delay: (CRYPT.tiers - 1 - t) * 0.45 + Math.random() * 0.8, vault: [t, c, r] });
    }
    const tvI = targets.findIndex((x) => x.vault.join() === TORVIN_VAULT.join());
    targets[tvI].delay = (CRYPT.tiers - 1) * 0.45 + 1.4;
    const landed = new Set();
    cr.rain.go(targets, (i) => {
      const [t, c, r] = targets[i].vault;
      landed.add(i);
      set.strikeFace(t, c, r);
      // (its veil cracks and goes out)
      tween(0.6, (k) => set.setFace(t, c, r, 1 - k, k), ease.inOut);
      if (Math.random() < 0.15) audio.shatter?.();
    });
    audio.whoosh?.(2.5, 0.4);
    cr.raining = true;
    await wait(2.2);
    // across the shaft from high in it: the far wall's veils going out, tier by tier, down the well
    director.cut(ring(-0.4, CRYPT.rIn - 2.2, TOP - 4), ring(-0.4 + Math.PI, CRYPT.rWall, TOP * 0.45), 54);
    director.move(ring(-0.3, CRYPT.rIn - 2.4, TOP - 9), ring(-0.3 + Math.PI, CRYPT.rWall, TOP * 0.3), 3.5, ease.inOut, 52);
    await waitFor(() => landed.has(tvI));
    cr.raining = false;
    // Torvin's veil, close, as it breaks; inside, the ring finds his hand
    const [vt, vc, vr] = TORVIN_VAULT, mouth = vaultAt(vt, vc, vr, 1.6), d = vaultDir(vc);
    mouth.y = vt * CRYPT.h + CRYPT.rows[vr][0] + 0.5;
    director.cut(mouth.clone().add(V(0, 0.4, 0)).addScaledVector(d, -2.6).add(V(1.2, 0, 0)), vaultAt(vt, vc, vr, 0), 40);
    this.attachRing(cr.torvinRing, tv.rig, 'middle', 'R');
    cr.torvinRing.visible = true;
    const inside = tv.holder.position.clone(), lieYaw = Math.atan2(-d.x, -d.z);
    await this.say('blrCr1');
    // ---- the ring takes him: the body seized, arched off the bier, jerking, as the black tears up him from his feet
    // (from the vault's mouth, close on him: no slide out of it, as there was, but a body wrenched about by its ring)
    const st = { k: 0, calm: 0 };
    tv.anim.play(seize(LIE_TV, st), 0.08);
    // (in the niche's mouth, over him: the chest, the arms and the head thrown back all in it)
    const chestP = tv.rig.bonePosition('chest', V(0, 0, 0)), side = V(d.z, 0, -d.x);
    director.cut(chestP.clone().addScaledVector(d, -1.0).addScaledVector(side, 0.35).add(V(0, 0.42, 0)), chestP.clone().addScaledVector(d, -0.1), 46);
    audio.growl?.(1.4, 0.9);
    audio.riser?.(1.2, 0.35);
    director.shake?.(0.06, 1.3);
    cr.nicheLight.position.copy(chestP).addScaledVector(d, -0.4).add(V(0, 0.45, 0));
    await tween(1.3, (k) => {
      st.k = Math.min(1, k * 1.6);
      cr.nicheLight.intensity = (1.6 + 1.4 * Math.random()) * Math.min(1, k * 4);
      blackLantern(tv.rig, Math.min(1, k * 1.05));
      // (the black's edge crackling up him: a dark spark here and there along it)
      if (Math.random() < 0.6) { const p = tv.holder.position, h = (k - 0.5) * 1.6; cr.ash.emit(2, (q, v) => { q[0] = p.x + (Math.random() - 0.5) * 0.4 - d.x * h * 0.9; q[1] = p.y + 0.15; q[2] = p.z + (Math.random() - 0.5) * 0.4 - d.z * h * 0.9; v[0] = (Math.random() - 0.5) * 0.8; v[1] = 0.6 + Math.random(); v[2] = (Math.random() - 0.5) * 0.8; }, { life: 0.8, size: [0.12, 0.35], color: [[0.02, 0.018, 0.03, 0.85], [0.01, 0.01, 0.012, 0]] }); }
    }, ease.linear);
    blackLantern(tv.rig, 1);
    // his eyes, open, white: in front of his face as the seizure lets him back down onto the bier (placed from the arch, the
    // camera was over his throat a frame later, the head gone back up out of the shot; the pose let go first, and read)
    st.calm = 1;
    tv.anim.update(1 / 60);
    tv.rig.root.updateMatrixWorld(true);
    { const hb = tv.rig.bonePosition('head', V(0, 0, 0)), ax = hb.clone().sub(tv.rig.bonePosition('neck', V(0, 0, 0))).normalize();
      const fd = V(0, 0, 1).applyQuaternion(tv.rig.bones.head.getWorldQuaternion(new THREE.Quaternion())), eyes = hb.clone().addScaledVector(ax, 0.1).addScaledVector(fd, 0.07);
      const cam = eyes.clone().addScaledVector(fd, 0.36).addScaledVector(ax, 0.06);
      const r = Math.hypot(cam.x, cam.z);
      if (r > CRYPT.rBack - 0.2) { const y = cam.y; cam.multiplyScalar((CRYPT.rBack - 0.2) / r).setY(y); } // (inside the vault, short of its back)
      cam.y = Math.min(cam.y, vt * CRYPT.h + CRYPT.rows[vr][1] - 0.12); // (and under its roof)
      director.cut(cam, eyes, 34); }
    g.uFlash.value = 0.12;
    tween(0.5, (k) => (g.uFlash.value = 0.12 * (1 - k)), ease.out);
    tween(0.6, (k) => (cr.nicheLight.intensity *= 1 - k), ease.out);
    await wait(0.7);
    cr.nicheLight.intensity = 0;
    // ---- wrenched out of the vault by the ring, over the ledge and out into the shaft; a beat in the air; down onto the
    // floor before them, hard, a knee and a fist down; and up out of it (from the floor by the dais, looking up the well)
    const out = vaultDir(vc).multiplyScalar(CRYPT.rIn - 1.0).setY(vt * CRYPT.h + 1.9 + tv.hips);
    // (from out over the shaft at his height, the vault before us: he's flung out of it at the camera. From the floor the
    // tier's gallery was between, and he was a speck against the wall when he cleared it)
    const va = vaultAngle(vc);
    director.cut(ring(va + 0.14, CRYPT.rIn - 4.2, out.y - 0.3), vaultAt(vt, vc, vr, 2.5).setY(out.y - 1.0), 54);
    audio.impact?.(0.7);
    audio.shatter?.();
    set.strikeFace(vt, vc, vr);
    chips(cr.chips, vaultAt(vt, vc, vr, 0.1), d.clone().negate(), { n: 46, speed: 6 });
    cr.ash.emit(40, (q, v) => { const m = vaultAt(vt, vc, vr, 0.3); q[0] = m.x + (Math.random() - 0.5); q[1] = m.y + (Math.random() - 0.5); q[2] = m.z + (Math.random() - 0.5); v[0] = -d.x * 5 + (Math.random() - 0.5) * 2; v[1] = Math.random() * 1.5; v[2] = -d.z * 5 + (Math.random() - 0.5) * 2; }, { life: 1.3, size: [0.25, 0.8], color: [[0.02, 0.018, 0.03, 0.8], [0.01, 0.01, 0.012, 0]] });
    tv.anim.play(still(THROWN, 0), 0.06);
    const yawUp = yawTo(out, V(0, 0, 0));
    await throwTo(tv.holder, out, 0.42, { lift: 0.5, over: 0.4, onStep: (k) => {
      const e = Math.min(1, k * 1.25);
      tv.holder.rotation.set(-Math.PI / 2 * (1 - e) + 0.35 * Math.sin(e * Math.PI), lieYaw * (1 - e) + yawUp * e, 0.4 * Math.sin(e * Math.PI), 'YXZ');
      if (Math.random() < 0.8) { const p = tv.holder.position; cr.ash.emit(3, (q, v) => { q[0] = p.x; q[1] = p.y; q[2] = p.z; v[0] = v[1] = v[2] = 0; }, { life: 0.9, size: [0.2, 0.5], color: [[0.02, 0.018, 0.03, 0.75], [0.01, 0.01, 0.012, 0]] }); }
    } });
    tv.holder.rotation.set(0, yawUp, 0, 'YXZ');
    tv.yaw = yawUp;
    // (hung there a beat, head down, looking at them)
    tv.anim.play(still(POSES.descend, 0.3), 0.18);
    for (const c of Object.values(cr.corps)) c.anim.lookAt(this.headOf(tv.rig), 0.7);
    player.lookAt(this.headOf(tv.rig), 0.7);
    tv.anim.lookAt(() => V(0, 1.4, 0), 0.7);
    await tween(0.45, (k) => (tv.holder.position.y = out.y + 0.12 * Math.sin(k * Math.PI)), ease.linear);
    const landAt = vaultDir(vc).multiplyScalar(CRYPT.rIn - 1.6).setY(tv.hips);
    tv.holder.position.x = landAt.x; tv.holder.position.z = landAt.z;
    tv.anim.play(still(POSES.brace, 0), 0.25);
    director.move(ring(va - 0.5, CRYPT.rIn - 1.3, 1.0), landAt.clone().setY(0.8), 0.55, ease.in, 54);
    await fall(tv.holder, landAt.y, { g: 18 });
    tv.anim.play(still(POSES.land, 0), 0.05);
    landFx(cr.ash, landAt.clone().setY(0.02), { audio, director, strength: 1.3, color: [[0.05, 0.06, 0.055, 0.85], [0.02, 0.02, 0.02, 0]] });
    chips(cr.chips, landAt.clone().setY(0.1), V(0, 1, 0), { n: 24, speed: 3 });
    // (from low on the floor, close: him coming up out of it, his head last)
    director.cut(landAt.clone().addScaledVector(d, -2.3).add(V(0.6, 0.35, 0)), landAt.clone().setY(0.9), 40);
    director.move(landAt.clone().addScaledVector(d, -2.0).add(V(0.5, 0.45, 0)), landAt.clone().setY(1.35), 2.4, ease.inOut, 38);
    await wait(0.7);
    tv.anim.lookAt(this.headOf(player.rig), 0.6);
    await riseFrom(tv.anim, POSES.land, POSES.stand, 1.5);
    tv.anim.play(still(POSES.stand, 0.4), 0.3);
    tv.place(landAt.clone().setY(0), yawUp);
    // his face, risen
    { const h = tv.rig.bonePosition('head', V(0, 0, 0)), f = V(Math.sin(tv.yaw), 0, Math.cos(tv.yaw)); director.cut(h.clone().addScaledVector(f, 1.5).add(V(0.4, -0.2, 0)), h.clone(), 32); }
    await this.say('dtorvCr1');
    void g;
  },

  // ---- 3. Scar: the elder's light on Torvin, her black through the elder, the other taken, and up the well
  async crScar(cr) {
    const { director, audio, player } = this, sc = cr.scar, [g1, g2] = cr.guardians, tv = cr.torvin;
    // the elder at him: his light from his sleeves
    g1.anim.lookAt(this.headOf(tv.rig), 0.6);
    g2.anim.lookAt(this.headOf(tv.rig), 0.6);
    this.gClose(g1, 1.2, -0.3, 32);
    g1.bl.play('decree');
    await this.gSay('gCr3', g1);
    const hand = (g, side) => g.bonePosition(`hand_${side}`, V(0, 0, 0));
    const at = () => tv.rig.bonePosition('chest', V(0, 0, 0));
    const beam = cr.gBeams[0];
    beam.visible = true;
    const place = () => { const a = hand(g1, 'R').lerp(hand(g1, 'L'), 0.5), b = at(); beam.position.copy(a); beam.lookAt(b); beam.rotateX(-Math.PI / 2); beam.scale.set(1, a.distanceTo(b), 1); };
    // (from behind the two of them, Torvin in the light beyond)
    director.cut(g1.root.position.clone().add(V(-1.2, 1.3, -1.8)), at(), 44);
    audio.blastBeam?.(1.5);
    await tween(0.4, (k) => { place(); beam.userData.uniforms.uOpacity.value = k; }, ease.out);
    const glow = onFrame(place);
    await wait(1.0);
    // Scar behind him: her black through his back
    if (sc) {
      sc.place(g1.root.position.clone().add(V(Math.sin(g1.root.rotation.y + Math.PI) * 1.6, 0, Math.cos(g1.root.rotation.y + Math.PI) * 1.6)), g1.root.rotation.y);
      sc.anim.lookAt(this.headOf(g1), 0.6);
      const h = sc.rig.bonePosition('head', V(0, 0, 0)), f = V(Math.sin(sc.yaw), 0, Math.cos(sc.yaw));
      director.cut(h.clone().addScaledVector(f, -1.3).add(V(0.9, 0.3, 0)), g1.root.position.clone().add(V(0, 0.8, 0)), 40);
      const from = () => sc.rig.bonePosition('hand_R', V(0, 0, 0));
      sc.body.hold('R', true);
      const out = V(0, 0, 0);
      sc.anim.reach('R', () => out.copy(sc.rig.bonePosition('upperArm_R', V(0, 0, 0))).add(V(Math.sin(sc.yaw) * 0.5, -0.05, Math.cos(sc.yaw) * 0.5)), { rate: 4 });
      await wait(0.7);
      audio.growl?.(0.8, 0.5);
      await tween(0.35, (k) => cr.beam.span(from(), g1.bonePosition('chest', V(0, 0, 0)), k), ease.out);
      glow();
      beam.visible = false;
      audio.impact?.(0.6);
      // he goes down
      const p0 = g1.root.position.clone();
      g1.anim.play(still(POSES.lieBack, 0.5), 0.8);
      await Promise.all([
        tween(1.0, (k) => cr.beam.span(from(), g1.bonePosition('chest', V(0, 0, 0)), 1 - k), ease.in),
        tween(1.1, (k) => { const e = ease.in(k); g1.root.rotation.x = -1.45 * e; g1.root.position.copy(p0).add(V(0, 0.12 * e, 0)); }, ease.linear),
      ]);
      sc.anim.reach('R', null, { rate: 3 });
      sc.body.hold('R', false);
      this.crFace(sc, 1.1, 1);
      await this.crSay(sc, 'scarCr3');
      // the other: the black round him, and he's gone into it
      g2.anim.lookAt(this.headOf(sc.rig), 0.7);
      this.gClose(g2, 1.3, 0.3, 32);
      await this.gSay('g2Cr1', g2);
      const s2 = cr.shroud, c2 = g2.root.position.clone().add(V(0, 0.7, 0));
      s2.visible = true;
      s2.position.copy(c2);
      audio.rift?.(true);
      await tween(1.4, (k) => { s2.scale.setScalar(1.6 - 0.4 * k); s2.material.opacity = 0.95 * ease.out(k); if (Math.random() < 0.6) cr.ash.emit(3, (q, v) => { q[0] = c2.x + (Math.random() - 0.5) * 2; q[1] = c2.y + (Math.random() - 0.5) * 2; q[2] = c2.z + (Math.random() - 0.5) * 2; v[0] = (c2.x - q[0]) * 1.5; v[1] = (c2.y - q[1]) * 1.5; v[2] = (c2.z - q[2]) * 1.5; }, { life: 0.8, size: [0.3, 0.1], color: [[0.02, 0.018, 0.03, 0.85], [0.01, 0.01, 0.012, 0]] }); }, ease.linear);
      g2.root.visible = false;
      await tween(0.9, (k) => { s2.scale.setScalar(1.2 * (1 - k) + 0.01); }, ease.in);
      s2.visible = false;
      this.crFace(sc, 1.2, -1);
      await this.crSay(sc, 'scarCr4');
      await this.crSay(sc, 'scarCr5');
      // and up the well, the black off her, out of the mouth
      const a = sc.holder.position.clone(), b = V(0, TOP + 8, 0);
      sc.mode = 'script';
      sc.anim.play(still(POSES.hover, 0.4), 0.5);
      director.cut(V(1.5, 1.6, 4.8), a.clone().add(V(0, 3, 0)), 50);
      player.lookAt(() => sc.holder.position, 0.6);
      await tween(3.6, (k) => { const e = ease.in(k); sc.holder.position.lerpVectors(a, b, e); if (Math.random() < 0.7) { const p = sc.holder.position; cr.ash.emit(2, (q, v) => { q[0] = p.x + (Math.random() - 0.5) * 0.5; q[1] = p.y - 0.4; q[2] = p.z + (Math.random() - 0.5) * 0.5; v[0] = (Math.random() - 0.5) * 0.4; v[1] = -0.6; v[2] = (Math.random() - 0.5) * 0.4; }, { life: 1.6, size: [0.25, 0.7], color: [[0.02, 0.018, 0.03, 0.8], [0.01, 0.01, 0.012, 0]] }); } }, ease.linear);
      sc.holder.visible = false;
    } else glow();
  },

  // the dead out of a vault: its veil gone, the body off its bier, one of the pool's figures out into the shaft
  // One of the dead out of its vault: its veil struck and broken, chips and ash out of it, and the body flung out of the
  // niche over the ledge into the shaft (thrown limp, then caught by its ring and flying at Hal: the battle has it from
  // there with the throw's speed). They used to appear standing at the vaults' mouths.
  crRise(cr, [t, c, row], { kind = 'dead' } = {}) {
    const set = cr.set, fc = cr.fc, slot = cr.pool.find((p) => !p.used);
    if (!slot) return null;
    slot.used = true;
    set.setFace(t, c, row, 0, 1);
    set.strikeFace(t, c, row);
    set.empty(t, c, row);
    const d = vaultDir(c), inner = vaultAt(t, c, row, -0.6), out = vaultAt(t, c, row, 2.6);
    inner.y = out.y = t * CRYPT.h + CRYPT.rows[row][0];
    out.y += 0.6;
    slot.rig.root.visible = true;
    slot.rig.root.removeFromParent();
    const m = fc.add({ rig: slot.rig, ring: slot.ring, side: 'death', kind, at: inner, damage: 6 });
    m.place(inner, Math.atan2(-d.x, -d.z));
    m.slot = slot;
    m.mode = 'hold';
    m.anim.play(still(THROWN, 0), 0.04);
    const mouth = vaultAt(t, c, row, 0.1);
    chips(cr.chips, mouth, d.clone().negate(), { n: 34, speed: 5.5 });
    cr.ash.emit(36, (q, v) => { q[0] = mouth.x + (Math.random() - 0.5) * 1.4; q[1] = mouth.y + (Math.random() - 0.5) * 1.2; q[2] = mouth.z + (Math.random() - 0.5) * 1.4; v[0] = -d.x * 4 + (Math.random() - 0.5) * 1.5; v[1] = Math.random() * 1.2; v[2] = -d.z * 4 + (Math.random() - 0.5) * 1.5; }, { life: 1.5, size: [0.25, 0.8], color: [[0.02, 0.018, 0.03, 0.85], [0.01, 0.01, 0.012, 0]] });
    this.audio.impact?.(0.45);
    this.audio.growl?.(0.6, 0.8);
    // (flung out: the holder along the throw, the body tumbling a little; then its own, with the speed it came out at)
    const p = m.pos, from = inner.clone(), yaw = Math.atan2(-d.x, -d.z), spin = (Math.random() - 0.5) * 1.2;
    tween(0.34, (k) => {
      const e = 1 - Math.pow(1 - k, 3);
      p.copy(from).lerp(out, e);
      p.y += 0.4 * Math.sin(k * Math.PI);
      m.place(p.clone(), yaw + spin * e);
      m.pitch = -0.6 * Math.sin(k * Math.PI);
      if (Math.random() < 0.7) cr.ash.emit(2, (q, v) => { q[0] = p.x; q[1] = p.y + m.hips; q[2] = p.z; v[0] = v[1] = v[2] = 0; }, { life: 0.7, size: [0.2, 0.45], color: [[0.02, 0.018, 0.03, 0.7], [0.01, 0.01, 0.012, 0]] });
    }, ease.linear).then(() => {
      if (!m.alive) return;
      m.mode = 'fight'; // (its state as the battle gave it: a breaker made while it flew keeps its own)
      m.anim.play(m.flyGen(m.flyState), 0.35);
      const v = d.clone().multiplyScalar(-7).add(V(0, 1.5, 0));
      m.vel.copy(v);
      m.rb?.setLinvel({ x: v.x, y: v.y, z: v.z }, true);
      m.stagger = 0.5;
    });
    return m;
  },

  // Torvin into the battle as one of the dead (his figure out of the story's hands into the battle's)
  crTorvinLoose(cr) {
    const tv = cr.torvin, fc = cr.fc, at = tv.holder.position.clone().sub(V(0, tv.hips, 0));
    tv.rig.root.removeFromParent();
    tv.holder.visible = false;
    const m = fc.add({ rig: tv.rig, ring: cr.torvinRing, side: 'death', kind: 'dead', at, damage: 6, anim: tv.anim });
    m.place(at, tv.yaw);
    tv.member = m;
    // (his animator is the companion's, still run by it: the holder kept up, empty)
    tv.holder.visible = true;
    return m;
  },

  // ours into the battle: each mourner a FearCorps ally round the post
  crCorpsLoose(cr) {
    for (const c of Object.values(cr.corps)) {
      const at = c.holder.position.clone().sub(V(0, c.hips, 0));
      c.rig.root.removeFromParent();
      c.mode = 'script';
      const m = cr.fc.add({ rig: c.rig, ring: c.ring, side: 'will', kind: c.name, tower: cr.post, damage: c.name === 'kilowog' ? 7 : 5, at, anim: c.anim });
      m.place(at.add(V(0, 0.4, 0)), c.yaw);
      c.member = m;
    }
  },
  // and back out of it into the story's hands, put at `at` (or left where they are)
  crCorpsBack(cr, c, at = null, yaw = c.yaw) {
    const m = c.member;
    if (m) { const p = m.pos.clone(); cr.fc.drop(m); c.member = null; if (!at) at = p; }
    c.holder.add(c.rig.root);
    c.rig.root.position.set(0, -c.hips, 0);
    c.rig.root.rotation.set(0, 0, 0);
    c.place(at, yaw);
    c.anim.play(c.loco, 0.4);
  },

  // ---- 4. The fight on the floor: Torvin and the first of them; the light knocks them apart, and they come back
  async crFight(cr) {
    const { ui, hud, powers, player, engine } = this, fc = cr.fc;
    this.crTorvinLoose(cr);
    this.crCorpsLoose(cr);
    for (const v of FIRST) this.crRise(cr, v);
    player.lookAt(null);
    this.standDown();
    Object.assign(powers.enabled, { hud: true, constructs: true, flight: true });
    hud.show(true);
    if (!powers.selected) powers.arm(constructInfo('fist'));
    this.giveControl('Fight the dead');
    const kw = cr.corps.kilowog;
    this.sgLine('kwCr2', kw?.rig);
    hud.tutorial({ kicker: 'The crypt', n: 1, of: 1, title: 'The dead', html: 'Hit them with your constructs. Their grab goes for your heart: <b>raise the shield</b> (<kbd>F</kbd>) as one rushes you, and a parry opens it up.' });
    let apart = 0, rebuilt = 0;
    const t0 = engine.time;
    fc.onApart = () => { apart++; if (apart === 1) hud.tutorial(null); };
    fc.onRebuilt = () => { rebuilt++; if (rebuilt === 1) { this.sgLine('halCr3', null); hud.callout?.('Back up', 'block'); } if (rebuilt === 3) this.sgLine('ktCr2', cr.corps.katma?.rig); };
    fc.onHurtHal = () => {};
    // (his health never runs out here: they can't be beaten, and he isn't meant to be)
    const floor = onFrame(() => (powers.health = Math.max(powers.health, 22)));
    await waitFor(() => (rebuilt >= 3 && engine.time - t0 > 24) || engine.time - t0 > 46);
    this.takeControl();
    fc.paused = true;
    if (kw) { this.crFace({ rig: kw.rig, yaw: kw.member?.yaw ?? kw.yaw }, 2.2, 1, 36); await this.say('kwCr3'); }
    fc.paused = false;
    fc.onApart = fc.onRebuilt = null;
    cr.floorWatch = floor;
    void ui;
  },

  // ---- 5. Up the well: the dead out of the vaults as he passes; Abin Sur's, empty
  async crClimb(cr) {
    const { powers, player, director, engine } = this, fc = cr.fc, set = cr.set;
    this.giveControl('Up the well, to the mouth');
    powers.markerTarget = { pos: V(0, TOP - 2, 0), label: 'The mouth' };
    const burst = new Set();
    let abin = false;
    const watch = onFrame(() => {
      // (ours follow him up)
      cr.post.top = Math.max(2, player.position.y - 1);
      for (const v of CLIMB) if (!burst.has(v) && player.position.y > v[0] * CRYPT.h - 3) { burst.add(v); this.crRise(cr, v); }
    });
    // Abin Sur's tier: his vault, its veil gone, the bier bare
    const [at, ac, ar] = ABIN_VAULT;
    await waitFor(() => player.position.y > at * CRYPT.h - 0.5);
    if (!abin) {
      abin = true;
      // (held where he is in the air through it: taken out of his hands he'd be let down to the floor)
      const held = player.position.clone(), yaw = player.yaw;
      this.takeControl();
      fc.paused = true;
      const hold = onFrame(() => { player.place(held, yaw); player.vel?.set(0, 0, 0); });
      const look = vaultAt(at, ac, ar, -1.2), from = vaultAt(at, ac, ar, 2.6);
      look.y = from.y = at * CRYPT.h + CRYPT.rows[ar][0] + 0.45;
      set.setFace(at, ac, ar, 0, 1);
      director.cut(from.clone().add(V(0, 0.6, 0)), look, 40);
      director.move(vaultAt(at, ac, ar, 1.7).setY(from.y + 0.4), look, 2.6, ease.inOut, 38);
      await wait(1.0);
      await this.say('halCr4');
      await wait(0.6);
      hold();
      player.airborne(V(0, 0, 0));
      fc.paused = false;
      this.giveControl('Up the well, to the mouth');
    }
    await waitFor(() => player.position.y > TOP - 7 || engine.time > 1e9);
    watch();
    powers.markerTarget = null;
  },

  // ---- 6. The seal: Kilowog at the mouth closing it; the dead up the well at it; Hal keeps them off till it shuts
  async crSeal(cr) {
    const { hud, powers, player, director, audio, engine } = this, fc = cr.fc, set = cr.set, kw = cr.corps.kilowog, post = cr.sealPost;
    const held = player.position.clone(), yaw0 = player.yaw;
    this.takeControl();
    fc.paused = true;
    const hold = onFrame(() => { player.place(held, yaw0); player.vel?.set(0, 0, 0); });
    // Kilowog over the mouth, in the throat above it, his ring on the seal's rim
    const kwAt = V(CRYPT.rIn - 1.2, TOP + 2.2, 0);
    if (kw) {
      this.crCorpsBack(cr, kw, kwAt.clone().sub(V(0, kw.hips, 0)), yawTo(kwAt, V(0, TOP, 0)));
      kw.mode = 'script';
      kw.anim.play(still(POSES.hover, 0.4), 0.3);
      kw.holder.position.copy(kwAt);
      kw.ringBeam ??= createShaft({ from: V(0, 0, 0), to: V(0, -1, 0), radiusFrom: 0.03, radiusTo: 0.08, color: new THREE.Color(0.3, 1.6, 0.6) });
      set.scene.add(kw.ringBeam);
      kw.ringBeam.frustumCulled = false;
      const pin = V(CRYPT.rIn + 0.6, TOP + 0.2, 0);
      cr.kwBeam = onFrame(() => { const a = kw.ring.getWorldPosition(V(0, 0, 0)); kw.ringBeam.position.copy(a); kw.ringBeam.lookAt(pin); kw.ringBeam.rotateX(-Math.PI / 2); kw.ringBeam.scale.set(1, a.distanceTo(pin), 1); kw.ringBeam.userData.uniforms.uOpacity.value = 0.8; kw.ringBeam.userData.uniforms.uTime.value = engine.time; });
      const out = V(0, 0, 0);
      kw.anim.reach('R', () => out.copy(pin), { rate: 3 });
      { const h = kw.rig.bonePosition('head', V(0, 0, 0)); director.cut(h.clone().add(V(-2.4, -0.6, 1.8)), h.clone().add(V(0, -0.2, 0)), 40); }
      await this.say('kwCr4');
    }
    // the dead: more out of the top tiers, and the highest of them at the seal (the rest at Hal)
    hold();
    for (const v of SEAL.more) this.crRise(cr, v);
    const dead = fc.members.filter((m) => m.side === 'death' && m.alive).sort((a, b) => b.pos.y - a.pos.y);
    dead.slice(0, SEAL.breakers).forEach((m) => { m.kind = 'breaker'; m.tower = post; m.state = 'arrive'; m.endAction(0.5); });
    cr.post.top = TOP - 5;
    post.integrity = 1;
    fc.wrecking = true;
    fc.paused = false;
    // (under the mouth, in the air, facing in toward the shaft: wherever he was when the scene took him, he's put back up)
    player.place(V(2.2, TOP - 4.5, 2.2), yawTo(V(2.2, 0, 2.2), V(0, 0, 0)) + Math.PI);
    player.airborne(V(0, 0, 0));
    player.camPitch = -0.35;
    this.giveControl('Keep the dead off the seal');
    hud.tutorial({ kicker: 'The crypt', n: 1, of: 1, title: 'The seal', html: 'The dead tear at the seal from under it. <b>Knock them off</b> it till Kilowog has it shut.' });
    wait(9).then(() => hud.tutorial(null));
    const t0 = engine.time;
    const said = new Set(), once = (key, rig) => { if (said.has(key)) return; if (this.sgLine(key, rig)) said.add(key); };
    let k = 0, told = false, through = false;
    // (the leaves rock about their own spines, not the world's x: YXZ, the tilt after the turn)
    for (const p of set.leaves) p.rotation.order = 'YXZ';
    const watch = onFrame(() => {
      // (how many are tearing at it this frame: the battle resets only the posts in its `towers`, and this one's count had
      // run up into the thousands, the leaves thrown about by tens of radians every frame round Hal as he came up to them)
      const wreckers = post.wreckers;
      post.wreckers = 0;
      // (it closes to a gap and waits there for Hal to be through it: he's not shut in with them; once he's called through
      // and is, the rest is crShut's: it slams shut on them)
      const raw = (engine.time - t0) / SEAL.time, out = player.position.y > TOP + 0.8;
      k = Math.min(raw, 0.94);
      if (told && out) through = true;
      if (raw > SEAL.out && !told) { told = true; this.giveControl('Out through the mouth'); powers.markerTarget = { pos: V(0, TOP + 2.6, 0), label: 'Out' }; cr.outLine = this.say('kwCr4c', { skip: false }).catch(console.warn); }
      set.setSeal(k);
      // (the leaves shudder while they're torn at)
      for (const p of set.leaves) p.rotation.x = wreckers > 0 ? (Math.random() - 0.5) * 0.006 * Math.min(wreckers, 4) : 0;
      hud.towers([{ name: post.name, integrity: post.integrity, wreckers, down: post.down }]);
      if (wreckers > 1) once('ktCr3', cr.corps.katma?.rig ?? null);
      if (post.integrity < 0.5) once('rkCr1', cr.corps.rookie?.rig ?? null);
      if (k > 0.75) once('kwCr4b', kw?.rig ?? null);
    });
    await waitFor(() => through || post.integrity <= 0);
    watch();
    powers.markerTarget = null;
    hud.towers(null);
    if (post.integrity <= 0) return this.crLost();
  },

  // the seal torn open: a card, and the chapter again
  async crLost() {
    const { ui, audio } = this;
    this.takeControl();
    this.hud.tutorial(null);
    audio.failure();
    await ui.fade(1, 1.4);
    await ui.screen({ kicker: 'The crypt', title: 'THE DEAD GOT OUT', body: 'They tore the seal open before it could close. Knock them off its leaves: a blow throws one back down the well, and a parried grab opens it.', buttons: ['Restart checkpoint'] });
    this.save.resumeAfterReload('crypt');
    await new Promise(() => {});
  },

  // ---- 7. Shut: the dead under it pounding; the Corps on the seal; what's been lost; Earth
  async crShut(cr) {
    const { director, audio, player, ui, hud, powers, engine } = this, fc = cr.fc, set = cr.set;
    // the moment he's through: out of his hands, the fight's screen gone, and everything under the seal held where it is
    // (the fight went on under the cutscene before: the dead at Hal, their bolts, the bars and the marker over the shots)
    this.takeControl();
    hud.show(false); hud.tutorial(null); hud.towers(null);
    powers.markerTarget = null;
    powers.holster();
    fc.bolts.length = 0;
    for (const m of fc.members) if (m.alive) { m.endAction?.(0); m.point?.(null); m.mode = 'hold'; m.vel?.set(0, 0, 0); m.rb?.setLinvel({ x: 0, y: 0, z: 0 }, true); } // (ours too: they went on firing)
    // (held where he is over the mouth: taken out of his hands in the air, the ring would let him down onto the leaves)
    const held = player.position.clone().setY(Math.max(player.position.y, TOP + 1.2)), hy = player.yaw;
    const hold = onFrame(() => { player.place(held, hy); player.vel?.set(0, 0, 0); });
    player.lookAt(() => V(0, TOP - 2, 0), 0.7);
    // three of them up at the gap from under it, reaching through: the highest under the mouth, the others below it
    const under = fc.members.filter((m) => m.side === 'death' && m.alive && m.pos.y < TOP + 0.5).sort((a, b) => b.pos.y - a.pos.y).slice(0, 3);
    const gap = V(0, TOP - 0.1, 0), reach = makePose({ ...POSES.hover, sx: -0.25, nx: -0.4, aL: [0.25, 0.95, 0.18], eL: 0.2, aR: [-0.25, 0.95, 0.18], eR: 0.2 });
    under.forEach((m, i) => {
      const a = 0.6 + i * 2.2, r = i ? 1.1 + i * 0.35 : 0.25, p = V(Math.sin(a) * r, TOP - 2.1 - i * 0.9 - m.hips, Math.cos(a) * r);
      m.place(p, yawTo(p, V(0, p.y, 0)));
      m.pitch = m.roll = 0;
      m.anim.play(still(reach, 0.2), 0.15);
      for (const s2 of ['L', 'R']) { const t = V(0, 0, 0); m.anim.reach(s2, () => t.copy(gap).add(V(s2 === 'L' ? 0.18 : -0.18, -0.15 * i, 0)), { rate: 6 }); }
      m.anim.lookAt(() => gap, 0.7);
    });
    // looking down through the closing gap from beside him: their hands up into it, and it slams shut on them
    director.cut(V(1.9, TOP + 2.6, 2.3), V(0, TOP - 2.4, 0), 54);
    audio.growl?.(1.0, 0.8);
    await wait(0.7);
    const k0 = set.sealK;
    for (const p of set.leaves) p.rotation.x = 0;
    await tween(0.32, (k) => set.setSeal(k0 + (1 - k0) * k * k), ease.linear);
    set.setSeal(1);
    audio.impact?.(1.4);
    audio.shatter?.();
    director.shake?.(0.35, 0.7);
    cr.ash.emit(80, (q, v) => { const a = Math.random() * Math.PI * 2, r = Math.random() * 1.2; q[0] = Math.sin(a) * r; q[1] = TOP + 0.35; q[2] = Math.cos(a) * r; v[0] = Math.sin(a) * (2 + Math.random() * 3); v[1] = 0.6 + Math.random() * 1.5; v[2] = Math.cos(a) * (2 + Math.random() * 3); }, { life: 1.4, size: [0.2, 0.7], color: [[0.02, 0.018, 0.03, 0.85], [0.01, 0.01, 0.012, 0]] });
    set.sealMat.emissiveIntensity = 0.9; // (the shut seal's seams lit under their feet)
    await tween(0.5, (k) => (set.sealMat.emissiveIntensity = 0.9 + 1.6 * (1 - k)), ease.out);
    await wait(0.8);
    hold();
    await cr.outLine; // (Kilowog's call up through it, said out first)
    cr.lightOut = true;
    set.wallLight.intensity = 0; // (the vaults' light is under the seal now: on the axis, at the camera, it lit them white)
    cr.floorWatch?.();
    cr.kwBeam?.();
    const kw = cr.corps.kilowog;
    if (kw?.ringBeam) kw.ringBeam.visible = false;
    kw?.anim.reach('R', null, { rate: 3 });
    set.setSeal(1);
    for (const p of set.leaves) p.rotation.x = 0;
    audio.impact?.(1.1);
    director.shake?.(0.2, 0.8);
    // everyone up on the shut seal; the dead left under it
    const top = TOP + 0.4;
    for (const m of [...fc.members]) if (m.side === 'death') fc.drop(m);
    const spots = { kilowog: [0.9, 3.2], katma: [-0.7, 2.6], rookie: [1.7, 4.4], rookief: [-1.6, 4.2] };
    for (const c of Object.values(cr.corps)) { const [a, r] = spots[c.name], p = ring(a, r, top); this.crCorpsBack(cr, c, p, yawTo(p, V(0, top, 0))); c.mode = 'stand'; }
    this.powers.holster();
    player.place(V(0, top, 0.6), Math.PI * 0.85);
    this.standDown();
    for (const c of Object.values(cr.corps)) c.anim.lookAt(this.headOf(player.rig), 0.5);
    // the thuds from under it, the leaves shaking
    let thud = 0, jolt = 0, tt = 0;
    const pound = onFrame((dt) => {
      thud -= dt; tt += dt;
      if (thud <= 0) { thud = 0.9 + Math.random() * 1.6; jolt = 1; audio.impact?.(0.35); director.shake?.(0.04, 0.3); }
      // (each blow from under it jumps the leaves on their pins, and they ring down)
      jolt *= Math.exp(-dt * 7);
      set.leaves.forEach((p, i) => (p.rotation.x = Math.sin(tt * 38 + i * 1.7) * 0.007 * jolt));
    });
    director.cut(V(5.5, top + 2.4, 7.5), V(0, top + 1.0, 0), 46);
    director.move(V(4.5, top + 2.1, 6.2), V(0, top + 1.0, 0), 8, ease.inOut, 44);
    await wait(1.6);
    const kt = cr.corps.katma;
    if (kw) { this.crFace(kw, 2.1, 1); await this.crSay(kw, 'kwCr5'); }
    if (kt) { this.crFace(kt, 1.6, -1); await this.crSay(kt, 'ktCr4'); }
    this.halClose(1.2);
    await this.say('halCr5');
    if (kw) { this.crFace(kw, 2.0, -1); await this.crSay(kw, 'kwCr6'); }
    this.halClose(1.2);
    await this.say('halCr6');
    if (kt) { this.crFace(kt, 1.6, 1); await this.crSay(kt, 'ktCr5'); }
    this.ringSay('ringCr2');
    await wait(2.4);
    pound();
    for (const p of set.leaves) p.rotation.x = 0;
    await ui.fade(1, 1.6);
  },

  // on (black) into Coast City's day of remembrance (story/Remembrance.js)
  async crEnd() {
    this.ambience();
    this.ui.objective(null);
    this.hud.show(false);
    this.cr.fc.paused = true;
  },
};
