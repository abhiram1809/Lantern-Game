import * as THREE from 'three';
import { wait, waitFor, tween, ease, onFrame, clamp } from '../engine/Time.js';
import { RoamSave } from '../engine/Save.js';
import { createSinestro, createSinestroCorpsman, createArkillo, createKilowog, yellowLantern } from '../characters/Characters.js';
import { still, makePose, POSES } from '../characters/Poses.js';
import { Locomotion } from '../characters/Mocap.js';
import { constructMesh } from '../powers/Constructs.js';
import { Particles } from '../fx/Particles.js';
import { glowTexture } from '../fx/Textures.js';
import { loadProps } from '../props/Props.js';
import { Sciencells, CELLS, ROOF, WALL_R, cellAngle, cellDir, cellFront, cellAt, buildCellTower } from '../scenes/Sciencells.js';
import { HALL, HALL_PILLARS } from '../scenes/Hall.js';
import { YSMAULT_PROPS, STAKE } from '../scenes/Ysmault.js';

// Part Eight, the last chapter: the new laws (`laws`), mixed into the part's story (story/Fear.js).
// (The comics', Green Lantern #23-25 and what follows: Sinestro in a cell on Oa after the war; the Guardians writing ten
// new laws into the Book of Oa, the first lethal force against the Sinestro Corps; the prophecy of the Blackest Night
// struck from it over Ganthet's objection, and Ganthet banished for his feelings, to make the first blue ring, of hope;
// Sinestro to be taken to Korugar and put to death; Sinestro, in his cell, sure he has won, since the Corps may kill now;
// Atrocitus learning where Sinestro is to die. Ours: the Sciencells as a well of cells in a tower of Oa's, Hal and
// Kilowog bringing him down past his own Corps behind their walls, Arkillo's word for Kilowog; the Book as light the
// Guardians write in; the choice to speak for Ganthet; Ganthet's light kindled at the Hall's edge, and the word for it;
// Sinestro's question; Atrocitus pulling at his chains. Sayd, banished with Ganthet in the comics, is left out of Part
// Eight: the user's to decide.)
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const yawTo = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
// Sinestro's cell: tier 0, cell 0 (Sciencells.js); the people in the cells round the way down to it ([tier, cell, what
// they do, seed]): at the wall with their hands on its light, standing back, sitting on the bench, pacing
const SIN_T = 0, SIN_C = 0, ARK = [1, 19];
const PRISONERS = [[0, 2, 'wall', 120], [0, 18, 'sit', 127], [0, 17, 'pace', 134], [1, 1, 'wall', 141], [1, 3, 'stand', 148], [2, 0, 'wall', 162], [2, 19, 'wall', 176], [3, 1, 'stand', 183], [4, 0, 'wall', 197]];
// The Hall as the Corps' briefing left it (story/Fear.js): Hal, Kilowog and Katma on the floor before the dais; the eldest
// on the middle pillar; where Ganthet stops, at the Hall's open south edge; the Book of Oa over it all
const ELDER_AT = V(HALL_PILLARS[3].x, HALL.y, HALL_PILLARS[3].z);
const HAL_AT = V(HALL.x + 1.8, HALL.y, HALL.z + 5.6), KW_AT = V(HALL.x - 0.5, HALL.y, HALL.z + 6.1), KT_AT = V(HALL.x - 2.7, HALL.y, HALL.z + 5.5);
const EDGE = V(HALL.x, HALL.y, HALL.z + 15.4);
const BOOK_AT = V(HALL.x, HALL.y + 13.2, HALL.z - 3.2);
const BLUE = new THREE.Color(0.3, 0.75, 2.2);
const _a = V(0, 0, 0), _b = V(0, 0, 0), _h = V(0, 0, 0);

export const LawsChapter = {
  // ---- the set: Oa with the Corps in the Hall and the Sciencells' tower; the cells and their people; Ysmault's props
  async buildLaws(stage) {
    stage('oa', 0);
    await loadProps(YSMAULT_PROPS);
    this.oaForCorps();
    buildCellTower(this.oa);
    stage('oa', 0.5);
    this.lwFor();
    stage('oa', 1);
    await this.warmUp(this.lw.cells.scene, null, [this.lw.cells.scene], (k) => stage('shaders', k * 0.45));
    await this.warmUp(this.oa.scene, null, [this.oa.scene], (k) => stage('shaders', 0.45 + k * 0.55));
  },

  lwFor() {
    if (this.lw) return this.lw;
    const ch = this.assets.characters, cells = new Sciencells({ engine: this.engine }).build();
    const lw = (this.lw = { cells, people: [] });
    // Sinestro as the arrest left him, his ring taken
    const rig = createSinestro(ch.abin);
    yellowLantern(rig, 1);
    const sin = this.addSinestroAt(cells, [], { rig });
    sin.ring.visible = false;
    sin.col.setEnabled(false); // (behind a wall of light, or in the cage: never something to bump)
    sin.light.removeFromParent(); // (his ring's light, out: a scene's point lights are few)
    rig.su.uEyeGlow.value = 0.9;
    lw.sin = sin;
    // the light in his cell, which lights his face and Hal's through its wall
    const d = cellDir(SIN_C);
    lw.cellLight = new THREE.PointLight(0x8affc0, 9, 7, 1.8);
    lw.cellLight.position.copy(cellAt(SIN_T, SIN_C, CELLS.rFront + 0.9)).setY(3.0);
    cells.scene.add(lw.cellLight);
    // Kilowog, down with them
    lw.kw = this.companion(cells, createKilowog(ch.kilowog), { spread: 0.17, look: 0.6, active: () => this.lwActive });
    lw.kw.mode = 'script';
    lw.kw.holder.visible = false;
    // his Corps behind their walls, and Arkillo
    for (const [t, c, kind, seed] of PRISONERS) lw.people.push(this.lwPrisoner(createSinestroCorpsman(ch.abin, { seed }), t, c, kind));
    if (ch.arkillo) {
      const ark = createArkillo(ch.arkillo);
      ark.au.uLit.value = 0.35; // (his ring's gone)
      lw.ark = this.lwPrisoner(ark, ARK[0], ARK[1], 'wall');
      lw.people.push(lw.ark);
    }
    // the cage he's brought down in, and the bands round him
    lw.cage = constructMesh(new THREE.SphereGeometry(1.2, 36, 22), { uPattern: 1, uScale: 0.2, outline: 0.015 });
    lw.cage.userData.set('uOpacity', 0.5);
    lw.cage.userData.set('uForm', 0);
    lw.cage.visible = false;
    cells.scene.add(lw.cage);
    lw.trail = new Particles(500, { additive: true, drag: 1.2 });
    cells.scene.add(lw.trail.points);
    cells.updaters.push((dt, t) => this.lwUpdate(dt, t));
    return lw;
  },

  // One of the prisoners (a companion, story/Fear.js, run by the story here: `lwUpdate`), at their place in their cell
  lwPrisoner(rig, t, c, kind) {
    const cells = this.lw.cells, d = cellDir(c), side = V(d.z, 0, -d.x), y = t * CELLS.h, out = cellAngle(c) + Math.PI;
    const m = this.companion(cells, rig, { adduct: 0.1, look: 0.85, active: () => this.lwActive });
    m.mode = 'script';
    Object.assign(m, { t, c, kind, d, side, pound: 0, ph: Math.random() * 6, said: false });
    // (no shadows of their own: they stand in their cells, under the tier's ceiling)
    rig.root.traverse((o) => { if (o.isMesh) { o.castShadow = false; if (o.userData.twin) o.userData.twin.castShadow = false; } });
    if (kind === 'wall') {
      // up against the wall's light, his hands flat on it
      // (a step back from the light, his hands on it: the wall's plane is WALL_R, the chord between the pillars)
      // (near enough for the shorter of them to reach it at the height of his face: one stood further back, and his
      // arms, out of reach, hung at his sides)
      const hips = rig.hipsHeight * rig.root.scale.y, big = hips > 1.2;
      m.place(d.clone().multiplyScalar(WALL_R + (big ? 0.6 : 0.3 * hips + 0.04)).setY(y), out);
      // (the palms up at the height of his face, the elbows down under them: at the chest, with the forearms level, the
      // hands hung palm down in the air like a waiter's)
      const sh = hips * (big ? 1.62 : 1.6);
      m.hand = { L: V(0, 0, 0), R: V(0, 0, 0) };
      m.wallAt = (s, o) => o.copy(d).multiplyScalar(WALL_R + 0.04).addScaledVector(side, -s * (big ? 0.4 : 0.34)).setY(y + sh - (big && s < 0 ? 0.35 : 0));
      // where each palm meets the light, it glows
      m.touch = {};
      for (const [s, k] of [['L', 1], ['R', -1]]) {
        m.wallAt(k, m.hand[s]);
        m.anim.reach(s, () => m.hand[s], { pole: V(k * 0.7, -1, -0.15), rate: 14 });
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: (this.lwTouchTex ??= glowTexture('rgba(255,255,255,1)', 'rgba(120,255,180,0.25)')), color: new THREE.Color(0.35, 1.2, 0.65), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.55 }));
        sp.scale.setScalar(big ? 0.42 : 0.3);
        sp.renderOrder = 5;
        cells.scene.add(sp);
        m.touch[s] = sp;
      }
      // (his hands are the wall's: the body's stance and gestures leave them there; a word he shouts took them off it)
      m.body.hold('L', true);
      m.body.hold('R', true);
      m.body.play = () => {};
    } else if (kind === 'sit') {
      const at = d.clone().multiplyScalar(CELLS.rBack - 1.45).addScaledVector(side, 1.45).setY(y);
      m.place(at, Math.atan2(-side.x, -side.z));
      const hy = 0.46 + 0.06 - rig.hipsHeight * rig.root.scale.y;
      m.anim.play(still(makePose({ ...POSES.sitEdge, hy: hy / rig.root.scale.y, sx: 0.16, nx: -0.04 }), 1), 0);
      m.anim.feet.ground = null;
    } else if (kind === 'pace') {
      m.ends = [d.clone().multiplyScalar(13.5).addScaledVector(side, -1.0).setY(y), d.clone().multiplyScalar(13.5).addScaledVector(side, 1.05).setY(y)];
      m.leg = 0;
      m.place(m.ends[0], yawTo(m.ends[0], m.ends[1]));
    } else m.place(d.clone().multiplyScalar(13.6).addScaledVector(side, -0.4).setY(y), out);
    if (kind !== 'sit') m.anim.feet.ground = () => y;
    return m;
  },

  // the cells' people each frame: who they look at, the pacing, fists on the walls; the cage and Kilowog after Hal
  lwUpdate(dt, t) {
    const lw = this.lw, cells = lw.cells, P = this.player;
    if (!this.lwActive) return;
    const hp = P.position, look = lw.lookAt ?? (() => this.headOf(P.rig)());
    for (const m of lw.people) {
      // (whoever's near enough to see, or the shaft: their heads only, within their own turn)
      m.body.lookHome = () => look;
      if (m.kind === 'pace') {
        const to = m.ends[m.leg], dd = _a.subVectors(to, m.home).setY(0), dist = dd.length();
        if (m.wait > 0) { m.wait -= dt; m.loco.speed = 0; }
        else if (dist < 0.08) { m.leg ^= 1; m.wait = 0.8 + Math.random() * 0.8; }
        else {
          const want = Math.atan2(dd.x, dd.z), turn = Math.atan2(Math.sin(want - m.yaw), Math.cos(want - m.yaw));
          m.yaw += clamp(turn, -4 * dt, 4 * dt);
          if (Math.abs(turn) < 0.4) { const sp = Math.min(1.05, dist / dt); m.home.addScaledVector(dd.normalize(), sp * dt); m.loco.speed = sp; } else m.loco.speed = 0;
        }
        m.holder.position.copy(m.home).y += m.hips;
        m.holder.rotation.set(0, m.yaw, 0, 'YXZ');
      } else if (m.kind === 'wall') {
        // a fist on the light: back from it and in, each landing a ring of light on the wall where it lands
        m.wallAt(-1, m.hand.R);
        // (the glows on the light at the palms: on the wall's plane, a fist's flaring as it lands)
        for (const sd of ['L', 'R']) {
          const sp = m.touch[sd], hh = m.hand[sd];
          sp.position.copy(m.d).multiplyScalar(WALL_R - 0.01).setY(hh.y).addScaledVector(m.side, hh.dot(m.side) - m.d.clone().multiplyScalar(WALL_R).dot(m.side));
          const off = Math.max(0, hh.dot(m.d) - WALL_R - 0.04);
          sp.material.opacity = 0.55 * Math.max(0, 1 - off * 5);
        }
        if (m.pound > 0) {
          m.pound -= dt;
          m.ph += dt * 13;
          const s = Math.sin(m.ph), back = Math.max(0, s);
          m.hand.R.addScaledVector(m.d, 0.3 * back).y += 0.12 * back;
          if (m.lastS > 0 && s <= 0) { cells.strike(m.t, m.c, m.hand.R); this.audio.knock?.(1); }
          m.lastS = s;
        }
      }
    }
    // the cage: before Hal and under him, in the open shaft (never through a walkway), its mark on Sinestro in it
    if (lw.cageFollow) {
      const want = _b.copy(hp);
      want.y -= P.flying ? 3.0 : 0.9;
      const r = Math.hypot(want.x, want.z), cap = CELLS.rIn - 1.55;
      if (r > cap) { want.x *= cap / r; want.z *= cap / r; }
      lw.cageVel.addScaledVector(_h.subVectors(want, lw.cage.position), dt * 9).multiplyScalar(Math.max(0, 1 - dt * 5.5));
      lw.cage.position.addScaledVector(lw.cageVel, dt);
      // (never left far behind: dropping down the shaft fast, it hung over him, in front of the camera)
      const lag = _h.subVectors(lw.cage.position, want).length();
      if (lag > 2.2) lw.cage.position.copy(want).addScaledVector(_h.normalize(), 2.2);
      const v = lw.cageVel;
      if (v.lengthSq() > 4 && Math.random() < dt * 30) lw.trail.emit(1, (q, vv) => { q[0] = lw.cage.position.x + (Math.random() - 0.5) * 2; q[1] = lw.cage.position.y + (Math.random() - 0.5) * 2; q[2] = lw.cage.position.z + (Math.random() - 0.5) * 2; vv[0] = vv[1] = vv[2] = 0; }, { life: 0.9, size: [0.3, 0.04], color: [[0.5, 2.6, 1.1, 1], [0.1, 0.8, 0.3, 0]] });
    }
    if (lw.cage.visible) {
      lw.cage.userData.set('uTime', t);
      if (lw.inCage) lw.sin.place(_h.copy(lw.cage.position).add(V(0, -0.98, 0)), lw.sin.yaw);
    }
    // Kilowog beside him, in the shaft
    const kw = lw.kw;
    if (kw.follow) {
      const f = _a.set(Math.sin(P.yaw), 0, Math.cos(P.yaw)), side = V(-f.z, 0, f.x), want = _b.copy(hp).addScaledVector(side, -3.4).addScaledVector(f, 0.4); // (beside him, not back where the camera is)
      want.y += kw.hips + 0.2;
      const r = Math.hypot(want.x, want.z), cap = CELLS.rIn - 1.0;
      if (r > cap) { want.x *= cap / r; want.z *= cap / r; }
      kw.vel.addScaledVector(want.sub(kw.holder.position), dt * 3.2).multiplyScalar(Math.max(0, 1 - dt * 2.6));
      kw.holder.position.addScaledVector(kw.vel, dt);
      const sp = kw.vel.length();
      kw.fly(true);
      if (Math.hypot(kw.vel.x, kw.vel.z) > 0.6) kw.yaw += clamp(Math.atan2(Math.sin(Math.atan2(kw.vel.x, kw.vel.z) - kw.yaw), Math.cos(Math.atan2(kw.vel.x, kw.vel.z) - kw.yaw)), -2.5 * dt, 2.5 * dt);
      kw.holder.rotation.set(clamp(Math.hypot(kw.vel.x, kw.vel.z) / 14, 0, 0.9), kw.yaw, 0, 'YXZ');
      void sp;
    }
    lw.trail.update(dt, t, this.engine.camera, this.engine.renderer);
  },

  // the Sciencells as the scene: Hal in them (on his feet at `at`, or in the air), the ring bound to the shaft
  lwEnter(at, yaw) {
    const { player, powers, audio } = this, cells = this.lw.cells;
    this.world = 'oa';
    this.show(cells);
    this.lwActive = true;
    this.playerActive = true;
    player.spawn(cells.physics, cells.scene, at, yaw);
    const floor = (x, z) => cells.floorAt(x, z, player.object.position.y);
    player.ground = floor;
    player.surface = 'stone';
    player.camDist = 3.0;
    powers.attach({ scene: cells.scene, physics: cells.physics, ground: floor, floor, canLand: (x, z) => cells.canLand(x, z), center: V(0, 0, 0), radius: CELLS.rFront - 0.7, ceiling: ROOF - 3, bounds: cells.bounds });
    powers.regen = 1.5;
    cells.follow = () => player.object.position.y;
    this.ambience(audio.roomTone(0.06), audio.pad([55, 82.4, 110, 164.8], 0.025, { cutoff: 380 }));
  },

  // ---- the chapter
  async laws() {
    const { ui } = this;
    this.takeControl();
    ui.objective(null);
    ui.clock(this.save.info('laws').clock);
    // (played on from Coast City: Oa and the cells built behind the black)
    if (!this.lw) {
      await ui.fade(1, 1.0);
      ui.loadStart('Part Eight · The new laws', [['oa', 'Building Oa and the Sciencells', 3], ['shaders', 'Getting the light right', 3]]);
      await this.buildLaws((k, x) => ui.loadStage(k, x));
    }
    this.invActive = false;
    await this.lwDown();
    await this.lwLockUp();
    await this.lwHall();
    await this.lwGanthet();
    await this.lwBack();
    await this.lwAnswer();
    await this.lwYsmault();
    await this.lwEnd();
  },

  // ---- 1. down the shaft with him in the cage, his Corps at their walls
  async lwDown() {
    const { ui, director, audio, player, powers } = this, lw = this.lw, { cells, sin, kw, cage } = lw;
    this.sin = sin;
    // in the suit, the ring charged on Oa (the street had all but emptied it)
    if (player.rig !== this.suit) this.putOnSuit();
    this.rmDim?.(this.suit, 1);
    this.halTaken?.(0);
    powers.setCharge(100);
    powers.health = powers.maxHealth ?? 100;
    Object.assign(powers.enabled, { hud: true, constructs: false, flight: true });
    this.hud.show(true);
    const top = V(-1.2, ROOF - 5, -0.6), goal = cellFront(SIN_T, SIN_C);
    this.lwEnter(top, yawTo(top, goal));
    player.airborne(V(0, 0, 0));
    player.camYaw = yawTo(top, goal) + Math.PI;
    player.camPitch = 0.55;
    // him kneeling in the cage, in the bands, below Hal; Kilowog at his side
    cage.visible = true;
    cage.userData.set('uForm', 1);
    cage.position.copy(top).add(V(0, -2.4, 0.8));
    lw.cageVel = V(0, 0, 0);
    lw.inCage = true;
    sin.object.visible = true;
    sin.anim.play(still(POSES.kneel, 0.8), 0);
    sin.bl.stance(null);
    sin.yaw = yawTo(top, goal);
    lw.bands = this.rmBands(sin, cells);
    lw.cageFollow = true;
    kw.holder.visible = true;
    kw.place(top.clone().add(V(3, 0.2, 1.2)), sin.yaw);
    kw.holder.position.y += 0.4;
    kw.follow = true;
    // their eyes on him, coming down
    lw.lookAt = () => sin.rig.bonePosition('head', _h);
    // across the shaft at the three of them, the tiers behind and going down into the dark; then down past them
    const across = cellDir(SIN_C).multiplyScalar(-6.6), aside = cellDir(SIN_C + 5).multiplyScalar(1.6);
    // (framed between his hips and the cage: him at the top of the frame, the cage under him)
    director.cut(across.clone().add(aside).setY(top.y - 0.2), top.clone().add(V(0, -1.1, 0)), 54);
    director.move(across.clone().add(aside).setY(top.y - 1.6), top.clone().add(V(0, -1.3, 0)), 6, ease.inOut, 52);
    ui.loadEnd?.();
    audio.hum?.();
    await ui.fade(0, 1.8);
    await wait(0.8);
    audio.ringBlip?.();
    this.ringSay('ringLw1');
    await wait(1.6);
    await this.sayAs(kw.rig, 'kwLw1');
    powers.markerTarget = { pos: goal.clone().add(V(0, 1.6, 0)), label: 'Cell 1417' };
    this.giveControl('Take Sinestro down to his cell');
    this.hud.tutorial({ kicker: 'The Sciencells', n: 1, of: 1, title: 'Down', html: 'Fly down the shaft (<kbd>C</kbd> to go down) and land on the first tier, at the cell with the marker. The cage follows you.' });
    wait(9).then(() => this.hud.tutorial(null));
    // the cells as he passes: the chant, fists on the light, Arkillo
    const said = new Set(), once = (key, rig, then) => { if (said.has(key)) return; if (this.sgLine(key, rig)) { said.add(key); then?.(); } };
    const near = (m) => Math.abs(player.position.y - m.t * CELLS.h) < 6.5;
    const stop = onFrame(() => {
      const y = player.position.y;
      for (const m of lw.people) if (m.kind === 'wall' && !m.said && near(m)) { m.said = true; m.pound = 1.6 + Math.random(); }
      const chanter = lw.people.find((m) => near(m) && m !== lw.ark);
      if (y < 4.2 * CELLS.h && chanter) once('scLw1', chanter.rig);
      if (y < 2.9 * CELLS.h && chanter) once('scLw2', chanter.rig);
      if (lw.ark && y < ARK[0] * CELLS.h + 5 && !said.has('arkLw1') && this.sgLine('arkLw1', lw.ark.rig)) {
        said.add('arkLw1');
        lw.ark.pound = 2.4;
        lw.ark.body.lookHome = () => kw.head();
        wait(3.4).then(() => this.sayAs(kw.rig, 'kwLw2', { skip: false })).catch(console.warn);
      }
      if (y < 2.2 && chanter) once('scLw3', chanter.rig);
    });
    await waitFor(() => Math.abs(player.position.y - SIN_T * CELLS.h) < 0.6 && !player.flying && player.position.distanceTo(goal) < 5);
    stop();
    powers.markerTarget = null;
    this.hud.tutorial(null);
  },

  // ---- 2. into his cell: the wall opened, the cage set down in it and gone, the wall shut on him
  async lwLockUp() {
    const { director, audio, player } = this, lw = this.lw, { cells, sin, kw, cage } = lw;
    this.takeControl();
    await this.touchDown();
    const d = cellDir(SIN_C), side = V(d.z, 0, -d.x), inCell = cellAt(SIN_T, SIN_C, 14.0);
    const halAt = cellFront(SIN_T, SIN_C, 10.5).addScaledVector(side, -1.15), kwAt = cellFront(SIN_T, SIN_C, 10.2).addScaledVector(side, 1.8);
    if (player.position.distanceTo(halAt) > 0.4) await player.walkTo(halAt, player.walkSpeed);
    player.turnTo(yawTo(halAt, inCell));
    // Kilowog down onto the walkway beside him
    kw.follow = false;
    const k0 = kw.holder.position.clone(), k1 = kwAt.clone().add(V(0, kw.hips, 0));
    kw.anim.play(still(POSES.descend, 0.6), 0.4);
    tween(1.6, (k) => { kw.holder.position.lerpVectors(k0, k1, ease.inOut(k)); kw.yaw = kw.yaw + Math.atan2(Math.sin(yawTo(kwAt, inCell) - kw.yaw), Math.cos(yawTo(kwAt, inCell) - kw.yaw)) * Math.min(1, k * 2); kw.holder.rotation.set(0, kw.yaw, 0, 'YXZ'); }, ease.linear)
      .then(() => { kw.place(kwAt, yawTo(kwAt, inCell)); kw.mode = 'stand'; kw.flying = true; kw.fly(false); kw.anim.feet.ground = () => 0; });
    // the cage up to the front of the cell
    lw.cageFollow = false;
    const c0 = cage.position.clone(), c1 = cellFront(SIN_T, SIN_C, CELLS.rFront - 1.2).setY(1.25);
    director.cut(halAt.clone().addScaledVector(d, -2.6).addScaledVector(side, -1.8).add(V(0, 1.9, 0)), cellAt(SIN_T, SIN_C, 12.5).setY(1.3), 44);
    director.move(halAt.clone().addScaledVector(d, -2.2).addScaledVector(side, -1.5).add(V(0, 1.75, 0)), cellAt(SIN_T, SIN_C, 13).setY(1.3), 5, ease.inOut, 42);
    sin.yaw = yawTo(c0, c1);
    await tween(1.8, (k) => cage.position.lerpVectors(c0, c1, ease.inOut(k)), ease.linear);
    // the wall drawn back into its frame
    audio.wallRise?.();
    await tween(0.8, (k) => cells.setOpen(SIN_T, SIN_C, ease.inOut(k)), ease.linear);
    // in, and down onto the cell's floor
    const c2 = inCell.clone().setY(0.98);
    audio.whoosh(1.2, 0.25);
    sin.yaw = cellAngle(SIN_C) + Math.PI; // (turned to face out as he goes)
    await tween(1.8, (k) => cage.position.lerpVectors(c1, c2, ease.inOut(k)), ease.linear);
    // the cage and the bands gone, and on his feet
    audio.dissolve();
    await tween(0.7, (k) => cage.userData.set('uForm', 1 - k));
    cage.visible = false;
    lw.inCage = false;
    lw.bands?.remove();
    lw.bands = null;
    sin.place(inCell, cellAngle(SIN_C) + Math.PI);
    sin.anim.play(sin.standGen, 1.1);
    sin.anim.feet.ground = () => 0;
    sin.bl.stance('behind');
    sin.bl.lookHome = () => this.headOf(player.rig);
    lw.lookAt = () => this.headOf(player.rig)();
    await wait(0.9);
    // the wall again
    audio.wallRise?.();
    await tween(0.9, (k) => cells.setOpen(SIN_T, SIN_C, 1 - ease.inOut(k)), ease.linear);
    cells.setOpen(SIN_T, SIN_C, 0);
    // he steps up to it
    await this.lwStep(sin, inCell, cellAt(SIN_T, SIN_C, 12.75), 1.6);
    kw.anim.lookAt(() => sin.rig.bonePosition('head', _h), 0.5);
    player.lookAt(() => sin.rig.bonePosition('head', _h), 0.6);
    await this.lwSinShot(1.1);
    await this.sinSay('sinLw1', [['Guardians', () => sin.anim.gesture('chin', 1, 0.5)], ['Listen', 'present']]);
    await this.lwHalShot(1.0);
    await this.say('halLw1');
    await this.lwSinShot(0.9, -1);
    await this.sinSay('sinLw2', [['won', () => sin.anim.gesture('chin', 1.1, 0.5)]]);
    await wait(0.6);
    await this.ui.fade(1, 1.4);
    this.lwActive = false;
  },

  // Sinestro walked a few steps in his cell (the mocap's walk under him), then turned to face out of it
  async lwStep(sin, from, to, dur) {
    const yaw0 = cellAngle(SIN_C) + Math.PI, walkYaw = yawTo(from, to);
    const loco = (sin.lwLoco ??= Object.assign(new Locomotion(this.mocap), { scale: sin.rig.hipsHeight / this.mocap.hipsHeight }));
    loco.speed = 0;
    sin.anim.play(loco, 0.3);
    sin.anim.feet.ground = () => from.y;
    const speed = from.distanceTo(to) / (dur * 0.75);
    await tween(dur, (k) => {
      const e = clamp(k / 0.75);
      loco.speed = k < 0.75 ? speed * Math.sin(Math.min(1, e * 1.6) * Math.PI / 2) : 0;
      sin.place(_a.lerpVectors(from, to, ease.inOut(e)), k < 0.75 ? walkYaw : walkYaw + Math.atan2(Math.sin(yaw0 - walkYaw), Math.cos(yaw0 - walkYaw)) * ease.inOut((k - 0.75) / 0.25));
    }, ease.linear);
    sin.place(to, yaw0);
    sin.anim.play(sin.standGen, 0.5);
  },

  // Sinestro in his cell, from the walkway through its light (his face lit by it); Hal from inside, through the light
  lwSinShot(duration = 1.1, side = 1) {
    const sin = this.lw.sin, h = sin.rig.bonePosition('head', V(0, 0, 0)), d = cellDir(SIN_C), sd = V(d.z, 0, -d.x);
    return this.director.move(h.clone().addScaledVector(d, -2.4).addScaledVector(sd, 0.55 * side).add(V(0, -0.08, 0)), h.clone().add(V(0, -0.05, 0)), duration, ease.inOut, 32);
  },
  lwHalShot(duration = 1.0, side = 1) {
    const h = this.headOf(this.player.rig)().clone(), d = cellDir(SIN_C), sd = V(d.z, 0, -d.x);
    const from = cellAt(SIN_T, SIN_C, 13.3).addScaledVector(sd, 1.05 * side).setY(h.y + 0.02);
    return this.director.move(from, h.clone().add(V(0, -0.04, 0)), duration, ease.inOut, 30);
  },

  // ---- 3. the Hall: the Book of Oa, ten laws, the sentence, the prophecy struck out, Ganthet sent away
  async lwHall() {
    const { ui, director, audio, player, powers } = this, oa = this.oa;
    const elder = this.elder, gs = this.guardians, gan = gs[4], katma = this.katma, kw = this.kilowog;
    this.enterOa(HAL_AT, yawTo(HAL_AT, ELDER_AT));
    Object.assign(powers.enabled, { hud: false, constructs: false, flight: false });
    this.hud.show(false);
    this.hallActive = true;
    this.corpsActive = true;
    this.corpsSettle();
    this.standDown();
    player.place(HAL_AT, yawTo(HAL_AT, ELDER_AT));
    const elderHead = this.elderHead(), halHead = this.headOf(player.rig), headOf = (g) => { const p = V(0, 0, 0); return () => g.bonePosition('head', p); };
    const gh = headOf(gan), kwHead = headOf(kw);
    for (const g of gs) g.anim.lookAt(halHead, 0.45);
    elder.anim.lookAt(halHead, 0.45);
    this.corpsLook(null);
    player.lookAt(elderHead, 0.85);
    this.kwAnim.lookAt(elderHead, 0.5);
    katma?.anim.lookAt(elderHead, 0.6);
    const choir = audio.pad([98, 146.8, 196, 293.7], 0, { cutoff: 900, fadeIn: 3 });
    choir.level(0.05, 3);
    ui.clock('OA · THE HALL OF THE GUARDIANS');
    // the Hall from behind the Corps and above, as for the war's briefing
    director.cut(HALL.clone().add(V(5, 11.5, 25)), HALL.clone().add(V(0, 5.2, -8)), 46);
    director.move(HALL.clone().add(V(3.4, 10.4, 21)), HALL.clone().add(V(0, 5.6, -8)), 7, ease.inOut, 44);
    await ui.fade(0, 1.8);
    await wait(1.4);
    await this.gClose(elder, 1.8);
    await this.gSay('gLw1', elder, [['over', () => elder.anim.gesture('nod', 0.8, 0.4)]]);
    await this.gClose(gs[1], 1.4, 0.4);
    await this.gSay('gLw2', gs[1]);
    // the Book, out of their light, over the Hall
    const book = (this.lwBookOf ??= this.lwBook(oa));
    for (const g of gs) { g.gu.uHandL.value = 1; g.bl.play('decree'); }
    this.corpsLook(() => BOOK_AT);
    player.lookAt(() => BOOK_AT, 0.7);
    this.kwAnim.lookAt(() => BOOK_AT, 0.6);
    katma?.anim.lookAt(() => BOOK_AT, 0.6);
    director.cut(HALL.clone().add(V(-4.5, 2.4, 9)), BOOK_AT.clone().add(V(0, -1.2, 0)), 50);
    director.move(HALL.clone().add(V(-3.6, 2.2, 7.6)), BOOK_AT.clone().add(V(0, -0.6, 0)), 6, ease.inOut, 46);
    audio.riser?.(2.5, 0.25);
    audio.constructForm(1.4);
    await book.open(2.6);
    for (const g of gs) g.gu.uHandL.value = 0;
    await this.kwShot(1.1);
    await this.perform(this.kw, 'kwLw3', [['Book', 'open']]);
    // the first law, then the second, written as they're said
    await this.gClose(elder, 1.4, 0.2, 28);
    elder.gu.uHandL.value = 1;
    elder.bl.play('decree');
    const w1 = this.gSay('gLw3', elder);
    await wait(2.6);
    this.lwBookShot(book, 1.4);
    await Promise.all([w1, book.write(0, 0.3, 5)]);
    await this.gClose(gs[5], 1.3, -0.4);
    const w2 = this.gSay('gLw4', gs[5], [['every', () => gs[5].anim.gesture('chin', 1, 0.5)]]);
    book.write(0.3, 0.55, 6.5);
    await w2;
    // the sentence
    await this.gClose(elder, 1.2, -0.2, 27);
    const w3 = this.gSay('gLw5', elder, [['death', () => elder.anim.gesture('nod', 1, 0.4)]]);
    book.write(0.55, 0.75, 6);
    await w3;
    elder.gu.uHandL.value = 0;
    this.corpsLook(null);
    player.lookAt(elderHead, 0.85);
    await this.halClose(1.0);
    await this.say('halLw2');
    // the prophecy, struck out: its page burned away
    await this.gClose(elder, 1.0, 0.3, 28);
    const w4 = this.gSay('gLw6', elder);
    await wait(2.8);
    this.lwBookShot(book, 1.2, -1);
    audio.strain?.(3.2, 0.25);
    await Promise.all([w4, book.burn(4.2), book.write(0.75, 1, 4.2)]);
    // Ganthet
    this.corpsLook(gh);
    player.lookAt(gh, 0.75);
    for (const g of gs) if (g !== gan) g.anim.lookAt(gh, 0.5);
    await this.gClose(gan, 1.3, 0.35);
    await this.gSay('ganLw1', gan, [['coming', () => gan.anim.gesture('nod', 0.7, 0.4)]]);
    await this.gClose(elder, 1.0, -0.3);
    elder.anim.lookAt(gh, 0.6);
    await this.gSay('gLw7', elder, [['feel', () => elder.anim.gesture('shake', 0.9, 0.35)]]);
    await this.gClose(gs[1], 1.0, 0.4);
    gs[1].anim.lookAt(gh, 0.6);
    await this.gSay('gLw8', gs[1]);
    // his pillar's light goes out under him
    director.cut(HALL.clone().add(V(4.5, 3.2, 1.5)), V(HALL_PILLARS[4].x, HALL_PILLARS[4].top + 0.4, HALL_PILLARS[4].z), 40);
    audio.dissolve();
    await this.lwPillarOut(4, 1.6);
    gan.anim.gesture('nod', 1.2, 0.6);
    await wait(0.8);
    // Hal: speak, or say nothing
    player.lookAt(elderHead, 0.85);
    await this.halClose(1.0);
    // (the story's own choice, in the middle of the screen: the diner's small menu at the side went unseen here)
    const pick = await ui.choice('SPEAK UP FOR GANTHET?', ['Speak up', 'Say nothing'], { numbers: true, kicker: 'The Hall of the Guardians', scrim: true, delay: 0.8 });
    this.lwSpoke = pick === 0;
    if (this.lwSpoke) {
      player.animator.gesture('beat', 0.6, 0.5);
      await this.say('halLw3a');
      for (const g of gs) g.anim.lookAt(halHead, 0.5);
      await this.gClose(elder, 1.0, 0.2, 27);
      await this.gSay('gLw9a', elder);
      this.kwAnim.lookAt(halHead, 0.5);
      await this.kwShot(1.0, -1);
      await this.perform(this.kw, 'kwLw4a', [['Easy', 'calm']]);
    } else {
      this.kwAnim.lookAt(halHead, 0.5);
      await this.kwShot(1.0, -1);
      await this.perform(this.kw, 'kwLw4b', [['Don', 'shake']]);
      await this.halClose(0.9, -1);
      await this.say('halLw3b');
    }
    // down off his pillar, out over the floor to the Hall's open edge
    for (const g of gs) g.anim.lookAt(halHead, 0.45);
    this.corpsLook(gh);
    player.lookAt(gh, 0.7);
    this.kwAnim.lookAt(gh, 0.5);
    katma?.anim.lookAt(gh, 0.5);
    const p0 = gan.root.position.clone(), p3 = EDGE.clone().add(V(0, 0.45, 0)), p1 = p0.clone().add(V(0, 1.5, 3.5)), p2 = p3.clone().add(V(0, 3, -6));
    director.cut(HAL_AT.clone().add(V(1.5, 1.1, 2.2)), p0.clone().add(V(0, 0.5, 0)), 44);
    audio.whoosh(2.6, 0.2);
    const y0 = gan.root.rotation.y;
    await tween(6.5, (k) => {
      const e = ease.inOut(k), u = 1 - e;
      gan.root.position.set(0, 0, 0).addScaledVector(p0, u * u * u).addScaledVector(p1, 3 * u * u * e).addScaledVector(p2, 3 * u * e * e).addScaledVector(p3, e * e * e);
      gan.root.rotation.y = y0 + Math.atan2(Math.sin(Math.PI * 0.999 - y0), Math.cos(Math.PI * 0.999 - y0)) * Math.min(1, k * 1.6);
      director.look.lerp(_a.copy(gan.root.position).add(V(0, 0.8, 0)), 0.08);
    }, ease.linear);
    gan.anim.lookAt(() => V(EDGE.x, EDGE.y + 2, EDGE.z + 60), 0.4);
    // the rest of them dismissed, and away
    for (const g of gs) g.anim.lookAt(halHead, 0.45);
    this.corpsLook(null);
    await this.gClose(elder, 1.0, 0, 28);
    await this.gSay('gLw10', elder);
    book.close(2);
    director.cut(HALL.clone().add(V(9, 3, 20)), HALL.clone().add(V(0, 9, 0)), 54);
    director.move(HALL.clone().add(V(8, 3.4, 18)), HALL.clone().add(V(0, 14, -4)), 6, ease.inOut, 52);
    audio.whoosh(3, 0.4);
    await this.lwCorpsLeave(5.5);
    choir.stop(4);
    katma && player.lookAt(() => katma.head(), 0.6);
    katma?.anim.lookAt(halHead, 0.6);
    await this.katmaClose(1.2, 1, 32);
    await this.katmaSay('katmaLw1');
    this.kwAnim.lookAt(halHead, 0.5);
  },

  // close on the Book from the floor (its pages: which side)
  lwBookShot(book, duration = 1.2, side = 1) {
    const at = BOOK_AT.clone();
    return this.director.move(at.clone().add(V(2.4 * side, -6.5, 8.5)), at.clone().add(V(side * 0.6, -0.3, 0)), duration, ease.inOut, 30);
  },

  // A Guardian's pillar put out: its seam, its rim and the glow under its platform
  async lwPillarOut(i, dur) {
    const p = this.oa.hall.pillars?.[i];
    if (!p) return;
    for (const m of [p.seam, p.base]) m.material = m.material.clone();
    const cols = [p.seam, p.base, p.rim].map((m) => [m, m.material.color.clone()]), op = p.halo.material.opacity;
    await tween(dur, (k) => {
      const f = Math.max(0, 1 - k) * (0.85 + 0.15 * Math.sin(k * 40));
      for (const [m, c] of cols) m.material.color.copy(c).multiplyScalar(f * 0.97 + 0.03);
      p.halo.material.opacity = op * f;
    }, ease.linear);
  },

  // The Corps away to their sectors: up out of their places, then off in every direction, each a streak
  lwCorpsLeave(dur) {
    const c = this.corps;
    if (!c) return wait(dur);
    const legs = c.members.map((m, i) => {
      const out = m.holder.position.clone().sub(HALL).setY(0).normalize(), a = (i * 2.399) % (Math.PI * 2);
      const far = m.holder.position.clone().add(V(Math.sin(a) * 260 + out.x * 120, 160 + (i % 4) * 30, Math.cos(a) * 260 + out.z * 120));
      if (!m.hover) { m.rig.root.position.y = -m.rig.hipsHeight * m.rig.root.scale.y; m.holder.position.y += m.rig.hipsHeight * m.rig.root.scale.y; }
      return { m, from: m.holder.position.clone(), far, delay: (i % 6) * 0.35 + Math.random() * 0.4, up: false };
    });
    return tween(dur, (k) => {
      const t = k * dur;
      for (const L of legs) {
        const u = clamp((t - L.delay) / (dur - 2.2)), m = L.m;
        if (u <= 0) continue;
        if (!L.up) { L.up = true; m.anim.play(still(POSES.flyFast, 0.3), 0.4); }
        const e = u * u, rise = Math.min(1, u * 5);
        m.holder.position.copy(L.from).lerp(L.far, e).y += 3 * rise;
        const d = _a.subVectors(L.far, L.from);
        m.holder.rotation.set(1.3 * Math.min(1, u * 3), Math.atan2(d.x, d.z), 0, 'YXZ');
        if (u > 0.02 && u < 0.9) { const p = m.holder.position; c.trails.emit(5, (q, v) => { q[0] = p.x; q[1] = p.y; q[2] = p.z; v[0] = v[1] = v[2] = 0; }, { life: 0.9, size: [0.8, 0.05], color: [[0.6, 3.2, 1.4, 1], [0.1, 1, 0.4, 0]] }); }
        if (u >= 1) m.holder.visible = false;
      }
    }, ease.linear).then(() => { for (const L of legs) L.m.holder.visible = false; });
  },

  // The Book of Oa: two pages of the Guardians' light over the Hall, opening out from the spine; the left one written
  // as the laws are spoken (rows of Oa's script, the pen of light along them), the right one the old page, the
  // prophecy in Ysmault's red, burned away from its foot when it's struck
  lwBook(oa) {
    const W = 3.2, H = 4.3, group = new THREE.Group();
    group.position.copy(BOOK_AT);
    group.rotation.set(0.42, 0, 0, 'YXZ'); // (tipped back to face down onto the floor)
    oa.scene.add(group);
    const page = (side, ink, seed) => {
      const geo = new THREE.PlaneGeometry(W, H, 24, 1), p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) { const u = (p.getX(i) + W / 2) / W; p.setX(i, side * u * W); p.setZ(i, Math.sin(u * Math.PI) * 0.22 + u * 0.18); }
      geo.computeVertexNormals();
      const u = { uGlyphs: { value: scriptTexture(seed) }, uWrite: { value: side < 0 ? 0 : 1 }, uBurn: { value: 0 }, uOpen: { value: 0 }, uFlip: { value: side < 0 ? 1 : 0 }, uInk: { value: ink }, uTime: oa.time, uRows: { value: 16 } };
      const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, vertexShader: PAGE_VERT, fragmentShader: PAGE_FRAG }));
      m.renderOrder = 6;
      const hinge = new THREE.Group();
      hinge.add(m);
      group.add(hinge);
      return { m, u, hinge };
    };
    const laws = page(-1, new THREE.Color(0.55, 1.5, 0.85), 3), old = page(1, new THREE.Color(1.6, 0.22, 0.1), 11);
    // the spine: a rod of light
    const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, H + 0.2, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.35, 1.6, 0.7), transparent: true, opacity: 0 }));
    group.add(spine);
    group.visible = false;
    const pen = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,255,255,1)', 'rgba(140,255,190,0.3)'), color: new THREE.Color(1.1, 2.2, 1.4), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
    pen.scale.setScalar(0.5);
    laws.hinge.add(pen);
    // the pen at a row's written end: on the laws' page (its x runs out from the spine to -W)
    const penAt = (w) => {
      const rows = laws.u.uRows.value, r = Math.min(rows - 1, Math.floor(w * rows)), f = w * rows - r;
      const u = 0.08 + f * 0.84, v = 1 - (0.07 + (r + 0.5) / rows * 0.86);
      pen.position.set(-(1 - u) * W, (v - 0.5) * H, Math.sin((1 - u) * Math.PI) * 0.22 + (1 - u) * 0.18 + 0.03);
    };
    return {
      group,
      async open(dur) {
        group.visible = true;
        await tween(dur, (k) => {
          const e = ease.inOut(k);
          laws.u.uOpen.value = old.u.uOpen.value = Math.min(1, k * 2);
          spine.material.opacity = Math.min(1, k * 2) * 0.8;
          laws.hinge.rotation.y = Math.PI * (1 - e) * 0.98; // (the left page folded over the right, as a shut book, opening)
        }, ease.linear);
      },
      async write(a, b, dur) {
        pen.material.opacity = 0.9;
        await tween(dur, (k) => { const w = a + (b - a) * k; laws.u.uWrite.value = w; penAt(w); pen.material.opacity = 0.75 + 0.25 * Math.sin(k * 60); }, ease.linear);
        pen.material.opacity = 0;
      },
      burn(dur) { return tween(dur, (k) => (old.u.uBurn.value = k), ease.inOut); },
      async close(dur) {
        await tween(dur, (k) => { laws.u.uOpen.value = old.u.uOpen.value = 1 - k; spine.material.opacity = 0.8 * (1 - k); laws.hinge.rotation.y = Math.PI * ease.inOut(k) * 0.98; }, ease.linear);
        group.visible = false;
      },
    };
  },

  // ---- 4. at the Hall's edge: Ganthet, and the light he'll make
  async lwGanthet() {
    const { ui, director, audio, player, powers } = this, oa = this.oa, gan = this.guardians[4];
    const halHead = this.headOf(player.rig), gh = () => gan.bonePosition('head', _h);
    Object.assign(powers.enabled, { hud: true, constructs: false, flight: true });
    this.hud.show(true);
    let met = false;
    const it = oa.interact({ position: EDGE.clone(), radius: 2.8, look: EDGE.clone().add(V(0, 1.1, 0)), label: 'Ganthet', action: async () => { met = true; } });
    powers.markerTarget = { pos: EDGE.clone().add(V(0, 1.6, 0)), label: 'Ganthet' };
    this.giveControl('Go after Ganthet');
    await waitFor(() => met);
    it.enabled = false;
    oa.interactables.splice(oa.interactables.indexOf(it), 1);
    powers.markerTarget = null;
    this.takeControl();
    await this.touchDown();
    // a step behind him and to one side; he turns to Hal
    const halAt = EDGE.clone().add(V(-1.25, 0, -1.6));
    if (player.position.distanceTo(halAt) > 0.4) await player.walkTo(halAt, player.walkSpeed);
    const toHal = yawTo(gan.root.position, halAt);
    player.turnTo(yawTo(halAt, gan.root.position));
    player.lookAt(gh, 0.7);
    const y0 = gan.root.rotation.y;
    tween(1.4, (k) => (gan.root.rotation.y = y0 + Math.atan2(Math.sin(toHal - y0), Math.cos(toHal - y0)) * ease.inOut(k)), ease.linear);
    gan.anim.lookAt(halHead, 0.6);
    // over his shoulder, Ganthet before the open sky
    const gp = gan.root.position, f = V(Math.sin(toHal), 0, Math.cos(toHal)), sd = V(f.z, 0, -f.x);
    director.cut(halAt.clone().addScaledVector(f, 1.7).addScaledVector(sd, 0.7).add(V(0, 1.75, 0)), gp.clone().add(V(0, 0.9, 0)), 36);
    await wait(1.0);
    await this.lwGanShot(gan, 1.0);
    await this.gSay('ganLw2', gan);
    await this.halClose(0.9);
    await this.say('halLw4');
    await this.lwGanShot(gan, 1.0, -1);
    await this.gSay('ganLw3', gan, [['night', () => gan.anim.gesture('nod', 0.7, 0.4)]]);
    // his hands out of his sleeves, together before him, and the light between them: not green
    const glow = this.lwHope(oa, gan);
    await this.gSay('ganLw4', gan);
    await tween(2.2, (k) => glow.set(k), ease.out);
    director.cut(glow.at.clone().addScaledVector(f, 1.5).addScaledVector(sd, -0.7).add(V(0, 0.15, 0)), glow.at.clone().add(V(0, 0.15, 0)), 32);
    director.move(glow.at.clone().addScaledVector(f, 1.25).addScaledVector(sd, -0.55).add(V(0, 0.2, 0)), glow.at.clone().add(V(0, 0.18, 0)), 3, ease.inOut, 30);
    audio.shimmer?.();
    await this.halClose(1.0);
    await this.say('halLw5');
    await this.lwGanShot(gan, 0.9);
    await this.gSay('ganLw5', gan);
    await wait(0.8);
    // up, and away from Oa, a blue star going
    gan.anim.lookAt(() => V(gp.x, gp.y + 80, gp.z + 120), 0.4);
    const g0 = gan.root.position.clone(), g1 = g0.clone().add(V(-30, 140, 260));
    director.cut(halAt.clone().add(V(-1.6, 0.9, -2.2)), g0.clone().add(V(0, 1.4, 0)), 50);
    audio.whoosh(3.2, 0.3);
    await tween(4.5, (k) => {
      const e = k * k * (3 - 2 * k) * 0.3 + k * k * 0.7;
      gan.root.position.lerpVectors(g0, g1, e);
      director.look.lerp(_a.copy(gan.root.position).add(V(0, 1, 0)), 0.1);
      glow.trail();
    }, ease.linear);
    gan.root.visible = false;
    glow.remove();
    await wait(0.6);
    player.lookAt(null);
    await this.say('halLw6');
  },

  // up at Ganthet hovering before Hal: from Hal's side, low
  lwGanShot(gan, duration = 1.0, side = 1) {
    const h = gan.bonePosition('head', V(0, 0, 0)), yaw = gan.root.rotation.y, f = V(Math.sin(yaw), 0, Math.cos(yaw)), r = V(f.z, 0, -f.x);
    return this.director.move(h.clone().addScaledVector(f, 2.1).addScaledVector(r, 0.7 * side).add(V(0, -0.1, 0)), h.clone().add(V(0, -0.12, 0)), duration, ease.inOut, 32);
  },

  // The first blue light: between Ganthet's hands, a ring of it out of a mote (`set(k)`, 0 to 1), a trail as he goes
  lwHope(oa, gan) {
    const at = V(0, 0, 0), side = V(0, 0, 0);
    const place = () => {
      const yaw = gan.root.rotation.y, f = side.set(Math.sin(yaw), 0, Math.cos(yaw));
      gan.bonePosition('chest', at).addScaledVector(f, 0.52).y += 0.04;
    };
    place();
    const hand = { L: V(0, 0, 0), R: V(0, 0, 0) };
    // (the hands just behind it and under it: the sleeves' ends are past the hands, and a light between them was inside)
    const hands = () => {
      const yaw = gan.root.rotation.y, r = _b.set(Math.cos(yaw), 0, -Math.sin(yaw));
      hand.L.copy(at).addScaledVector(side, -0.2).addScaledVector(r, 0.12).y -= 0.07;
      hand.R.copy(at).addScaledVector(side, -0.2).addScaledVector(r, -0.12).y -= 0.07;
    };
    gan.anim.reach('L', () => hand.L, { pole: V(1, -0.7, -0.3), rate: 4 });
    gan.anim.reach('R', () => hand.R, { pole: V(-1, -0.7, -0.3), rate: 4 });
    gan.gu.uHandL.value = 0;
    gan.gu.uHandR.value = 0;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.011, 8, 32), new THREE.MeshBasicMaterial({ color: BLUE.clone().multiplyScalar(0.7) }));
    const star = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,255,255,1)', 'rgba(110,170,255,0.35)'), color: new THREE.Color(0.45, 0.8, 1.9), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
    ring.scale.setScalar(0.001);
    star.renderOrder = 12;
    oa.scene.add(ring, star);
    const motes = new Particles(300, { additive: true, drag: 1.5 });
    oa.scene.add(motes.points);
    let k = 0, t = 0;
    // (onFrame's tasks are handed dt alone: a clock of its own)
    const stop = onFrame((dt) => {
      t += dt;
      place();
      hands();
      ring.position.copy(at);
      ring.rotation.set(Math.PI / 2 + Math.sin(t * 0.9) * 0.3, t * 0.7, 0);
      ring.scale.setScalar(0.001 + k);
      star.position.copy(at);
      star.scale.setScalar(0.15 + k * 0.6 + Math.sin(t * 5) * 0.03 * k);
      star.material.opacity = Math.min(1, k * 3) * 0.85;
      if (k > 0.05 && Math.random() < dt * 25 * k) motes.emit(1, (q, v) => { q[0] = at.x + (Math.random() - 0.5) * 0.25; q[1] = at.y + (Math.random() - 0.5) * 0.25; q[2] = at.z + (Math.random() - 0.5) * 0.25; v[0] = (Math.random() - 0.5) * 0.2; v[1] = 0.25; v[2] = (Math.random() - 0.5) * 0.2; }, { life: 1.1, size: [0.05, 0.01], color: [[0.5, 0.9, 2.4, 1], [0.1, 0.3, 1.0, 0]] });
      motes.update(dt, t, this.engine.camera, this.engine.renderer);
    });
    return {
      at,
      set: (v) => (k = v),
      trail: () => { for (let i = 0; i < 2; i++) motes.emit(1, (q, v) => { q[0] = at.x; q[1] = at.y; q[2] = at.z; v[0] = v[1] = v[2] = 0; }, { life: 1.6, size: [0.5, 0.05], color: [[0.5, 0.95, 2.6, 1], [0.1, 0.3, 1.0, 0]] }); },
      remove: () => { stop(); gan.anim.reach('L', null); gan.anim.reach('R', null); ring.removeFromParent(); star.removeFromParent(); wait(1.8).then(() => motes.points.removeFromParent()); },
    };
  },

  // ---- 5. back down to the cells, to ask him
  async lwBack() {
    const { ui, player, powers, audio } = this, oa = this.oa, tower = oa.cellTower;
    this.hallActive = false;
    powers.markerTarget = { pos: tower.mouth.clone().add(V(0, 2, 0)), label: 'The Sciencells' };
    this.giveControl('Fly back down to the Sciencells');
    await waitFor(() => Math.hypot(player.position.x - tower.at.x, player.position.z - tower.at.z) < tower.hole - 0.6 && player.position.y < tower.top - 0.5);
    powers.markerTarget = null;
    this.takeControl();
    await ui.fade(1, 0.5);
    // into the shaft from its opening, coming down
    const lw = this.lw, at = V(0.8, ROOF - 3, 1.2), goal = cellFront(SIN_T, SIN_C);
    this.lwEnter(at, yawTo(at, goal));
    player.airborne(V(0, -4, 0));
    player.camYaw = yawTo(at, goal) + Math.PI;
    player.camPitch = 0.5;
    lw.kw.holder.visible = false;
    lw.lookAt = null;
    for (const m of lw.people) { m.said = false; m.pound = 0; }
    // he's waiting at the wall for him
    lw.sin.place(cellAt(SIN_T, SIN_C, 12.75), cellAngle(SIN_C) + Math.PI);
    lw.sin.anim.play(lw.sin.standGen, 0);
    lw.sin.bl.lookHome = () => this.headOf(player.rig);
    this.director.mode = 'follow';
    audio.arrive?.();
    await ui.fade(0, 0.8);
    let asked = false;
    const it = lw.cells.interact({ position: cellFront(SIN_T, SIN_C, 10.8), radius: 2.6, look: cellAt(SIN_T, SIN_C, 12.75).setY(1.7), label: 'Sinestro', action: async () => { asked = true; } });
    powers.markerTarget = { pos: goal.clone().add(V(0, 1.6, 0)), label: 'Sinestro' };
    this.giveControl('Go down to Sinestro’s cell');
    // (on the way, a fist or two on the light, and a word)
    const stop = onFrame(() => {
      for (const m of lw.people) if (m.kind === 'wall' && !m.said && Math.abs(player.position.y - m.t * CELLS.h) < 5) { m.said = true; m.pound = 1 + Math.random(); if (Math.random() < 0.5) this.sgLine(Math.random() < 0.5 ? 'scLw4' : 'scLw3', m.rig); }
    });
    await waitFor(() => asked);
    stop();
    it.enabled = false;
    lw.cells.interactables.splice(lw.cells.interactables.indexOf(it), 1);
    powers.markerTarget = null;
  },

  // ---- 6. what he's won, and his question
  async lwAnswer() {
    const { director, player } = this, lw = this.lw, sin = lw.sin;
    this.takeControl();
    await this.touchDown();
    const d = cellDir(SIN_C), side = V(d.z, 0, -d.x), halAt = cellFront(SIN_T, SIN_C, 11.0).addScaledVector(side, -0.35);
    if (player.position.distanceTo(halAt) > 0.4) await player.walkTo(halAt, player.walkSpeed);
    player.turnTo(yawTo(halAt, sin.position));
    player.lookAt(() => sin.rig.bonePosition('head', _h), 0.6);
    // the two of them through the wall, side on
    const mid = halAt.clone().lerp(sin.position, 0.5);
    director.cut(mid.clone().addScaledVector(side, 3.4).add(V(0, 1.6, 0)), mid.clone().add(V(0, 1.55, 0)), 40);
    await wait(0.8);
    await this.lwSinShot(1.0);
    await this.sinSay('sinLw3');
    await this.lwHalShot(1.0);
    await this.say('halLw7');
    await this.lwSinShot(1.0, -1);
    await this.sinSay('sinLw4', [['Korugar', () => sin.anim.gesture('chin', 1, 0.5)]]);
    await this.sinSay('sinLw5', [['Lethal', 'present'], ['hunt', 'beat'], ['Corps', () => sin.anim.gesture('chin', 1.1, 0.5)]]);
    await this.lwHalShot(0.9, -1);
    await this.say('halLw8');
    await this.lwSinShot(1.0);
    await this.sinSay('sinLw6', [['out', 'present'], ['won', () => sin.anim.gesture('chin', 1.2, 0.6)]]);
    // closer to the light for the question, his face in it
    {
      const h = sin.rig.bonePosition('head', V(0, 0, 0));
      director.move(h.clone().addScaledVector(d, -1.7).addScaledVector(side, 0.25).add(V(0, -0.06, 0)), h.clone().add(V(0, -0.04, 0)), 1.4, ease.inOut, 28);
    }
    await this.sinSay('sinLw7', [['kill', () => sin.anim.gesture('nod', 0.8, 0.4)]]);
    await this.lwHalShot(1.0);
    await wait(0.4);
    await this.say('halLw9');
    await this.lwSinShot(0.9, -1);
    await this.sinSay('sinLw8');
    // Hal goes; Sinestro watches him go, from the cell
    player.lookAt(null);
    const away = cellFront(SIN_T, SIN_C - 2, 10.6);
    director.cut(cellFront(SIN_T, SIN_C + 1, 11.3).setY(1.62), cellFront(SIN_T, SIN_C - 1, 11.2).setY(1.5), 44);
    sin.bl.lookHome = () => () => player.rig.bonePosition('head', _h);
    const walked = player.walkTo(away, player.walkSpeed * 0.9);
    await wait(2.4);
    await this.ui.fade(1, 1.6);
    await walked;
    this.lwActive = false;
  },

  // ---- 7. Ysmault: Atrocitus hears where Sinestro's to die, and pulls at his chains
  async lwYsmault() {
    const { ui, director, audio, engine } = this;
    ui.clock('YSMAULT · SECTOR 666');
    const ys = this.setupYsmault();
    this.world = 'ysmault';
    this.show(ys);
    this.playerActive = false;
    this.ambience(audio.wind(0.1), audio.pad([41.2, 61.7, 82.4], 0.04, { cutoff: 260 }));
    const atro = (this.lwAtro ??= this.chainAtrocitus(ys));
    const o = ys.obelisks?.[0], lamp0 = ys.scene.children.find((c) => c.isPointLight);
    const base = { lamp: lamp0?.intensity ?? 18, glow: o?.glow.scale.x ?? 2.4 };
    // his head down, his wrists held up by the chains; the pull: the wrists dragged down and in toward him
    const f = V(Math.sin(atro.yaw), 0, Math.cos(atro.yaw)), r = V(f.z, 0, -f.x);
    const rest = (s) => STAKE.clone().add(V(s * 0.9, 2.5, 0).applyAxisAngle(V(0, 1, 0), atro.yaw)).addScaledVector(f, 1.2);
    const wrists = { L: rest(1), R: rest(-1) }, pull = { k: 0, jerk: 0 }, toward = V(0, 0, 0);
    // (each hand its own vector: an IK target handed back in a shared one puts both hands on the last one worked out)
    const target = (s) => { const o = V(0, 0, 0), k = s === 'L' ? 1 : -1; return () => o.copy(wrists[s]).lerp(toward.copy(atro.rig.root.position).add(V(0, 1.2, 0)).addScaledVector(r, k * 0.45), pull.k * 0.42).addScaledVector(f, pull.jerk * 0.05); };
    atro.anim.reach('L', target('L'), { pole: V(1, 0.2, -0.4), rate: 16 });
    atro.anim.reach('R', target('R'), { pole: V(-1, 0.2, -0.4), rate: 16 });
    const headDown = V(0, 0, 0).copy(atro.rig.root.position).addScaledVector(f, 2.5).setY(0.3);
    const headUp = atro.rig.root.position.clone().addScaledVector(f, 6).setY(4.2);
    const look = V(0, 0, 0).copy(headDown);
    atro.anim.lookAt(() => look, 0.55);
    const rage = atro.rig.ru?.uRage;
    if (rage) rage.value = 0;
    const dust = new Particles(300, { additive: false, soft: 0.15, puffy: true, drag: 1.2, gravity: 0.6 });
    ys.scene.add(dust.points);
    let clock = 0;
    const grind = onFrame((dt) => {
      clock += dt;
      dust.update(dt, clock, engine.camera, engine.renderer);
      if (pull.k > 0.2 && ys.anchors && Math.random() < dt * 18 * pull.k) {
        const a = ys.anchors[Math.random() < 0.5 ? 0 : 1];
        dust.emit(1, (q, v) => { q[0] = a.x + (Math.random() - 0.5) * 0.3; q[1] = a.y; q[2] = a.z + (Math.random() - 0.5) * 0.3; v[0] = (Math.random() - 0.5) * 0.3; v[1] = -0.2; v[2] = (Math.random() - 0.5) * 0.3; }, { life: 1.6, size: [0.12, 0.35], color: [[0.32, 0.15, 0.1, 0.8], [0.25, 0.12, 0.08, 0]] });
      }
      if (lamp0) lamp0.intensity = base.lamp * (1 + pull.k * 1.6 + (rage?.value ?? 0) * 0.8);
      if (o) o.glow.scale.setScalar(base.glow * (1 + (rage?.value ?? 0) * 0.9));
    });
    // across the ring of obelisks at him on his knees at his; in, slowly
    const kneel = atro.rig.root.position;
    // (from inside the ring, a little to the west: the low sun in the north-west half to one side of him)
    director.cut(kneel.clone().addScaledVector(f, 9).addScaledVector(r, -3.2).add(V(0, 2.2, 0)), kneel.clone().add(V(0, 1.4, 0)), 44);
    director.move(kneel.clone().addScaledVector(f, 6.2).addScaledVector(r, -2.2).add(V(0, 1.8, 0)), kneel.clone().add(V(0, 1.4, 0)), 7, ease.inOut, 40);
    engine.gradeUniforms.uFlash.value = 0;
    await ui.fade(0, 2.2);
    await wait(2.6);
    // close: his head comes up
    await this.atroChainedClose(atro, 1.6, 0.5, 34);
    tween(2.4, (k) => look.lerpVectors(headDown, headUp, ease.inOut(k)), ease.linear);
    await wait(1.4);
    await this.sayAs(atro.rig, 'atroLw1');
    // he pulls: the chains drag at the stone, again, harder
    audio.strain?.(3, 0.5);
    for (const [k, d] of [[0.45, 0.9], [0.25, 0.5], [0.75, 1.0]]) {
      await tween(d, (u) => { pull.k = THREE.MathUtils.lerp(pull.k, k, u); pull.jerk = Math.sin(u * Math.PI); }, ease.out);
      director.shake?.(0.12 * k, 0.4);
      audio.impact(0.4 * k);
    }
    director.cut(kneel.clone().addScaledVector(f, 3.0).addScaledVector(r, -1.9).add(V(0, 0.7, 0)), atro.rig.bonePosition('chest', V(0, 0, 0)).add(V(0, 0.35, 0)), 40);
    await this.sayAs(atro.rig, 'atroLw2');
    // the red light in him
    audio.riser?.(3.2, 0.45);
    await this.atroChainedClose(atro, 1.2, -0.4, 30);
    const kindle = rage ? tween(3, (k) => (rage.value = ease.in(k)), ease.linear) : wait(3);
    const said = this.sayAs(atro.rig, 'atroLw3');
    await Promise.all([kindle, said]);
    audio.psychic?.(0.9);
    // the last pull, his roar, and black
    director.cut(kneel.clone().addScaledVector(f, 3.4).addScaledVector(r, -0.7).add(V(0, 0.75, 0)), atro.rig.bonePosition('head', V(0, 0, 0)).add(V(0, 0.1, 0)), 38);
    audio.strain?.(1.6, 0.7);
    audio.rumble?.(2.0, 0.6);
    await tween(1.4, (u) => { pull.k = THREE.MathUtils.lerp(0.75, 1, u); pull.jerk = Math.sin(u * Math.PI * 3); }, ease.out);
    director.shake?.(0.3, 0.8);
    audio.explosion(0.35);
    await wait(0.5);
    engine.gradeUniforms.uFlashColor?.value.setRGB(1.6, 0.15, 0.05);
    ui.fade(1, 0.25);
    await wait(1.6);
    grind();
    engine.gradeUniforms.uFlashColor?.value.setRGB(0.55, 1.6, 0.75);
  },

  // ---- the end of Part Eight
  async lwEnd() {
    const { ui } = this;
    this.ambience();
    const pick = await ui.screen({ kicker: 'Part Eight · Fear', title: 'THE END', subtitle: 'of Part Eight', body: 'The war is over, and the Book of Oa has ten new laws: Lanterns may kill. Sinestro waits in his cell for the ship that takes him home to Korugar to die. Ganthet has gone to make a light of hope. And on Ysmault, Atrocitus has heard where Sinestro is going. Part Nine, Rage, opens from the title, and from the Guardians on Oa.', buttons: ['Free roam', 'Quit to title'] });
    if (pick === 0) { RoamSave.resumeAfterReload('world'); await new Promise(() => {}); return; }
    location.hash = '';
    location.reload();
    await new Promise(() => {});
  },
};

// A page of Oa's script on a canvas: rows of glyphs (rings, bars, arcs, dots, the strokes of the Guardians' hand), white
// on black, for the pages' shader to colour
function scriptTexture(seed) {
  let s = seed * 7919 + 13;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 688;
  const g = c.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = g.fillStyle = '#fff';
  g.lineCap = 'round';
  const rows = 16, top = c.height * 0.07, rowH = (c.height * 0.86) / rows, left = c.width * 0.08, right = c.width * 0.92;
  for (let r = 0; r < rows; r++) {
    const y = top + (r + 0.5) * rowH, end = r % 4 === 3 ? left + (right - left) * (0.35 + rnd() * 0.4) : right;
    let x = left + (r % 4 === 0 ? 0 : rowH * 0.2);
    while (x < end - rowH * 0.5) {
      const w = rowH * (0.45 + rnd() * 0.5), k = rnd();
      g.lineWidth = rowH * 0.075;
      g.beginPath();
      if (k < 0.22) g.arc(x + w / 2, y, w * 0.32, 0, Math.PI * 2);
      else if (k < 0.42) { g.moveTo(x, y - w * 0.3); g.lineTo(x + w, y - w * 0.3); g.moveTo(x + w * 0.5, y - w * 0.3); g.lineTo(x + w * 0.5, y + w * 0.32); }
      else if (k < 0.6) g.arc(x + w / 2, y + w * 0.1, w * 0.36, Math.PI, 0);
      else if (k < 0.75) { g.moveTo(x, y + w * 0.3); g.lineTo(x + w * 0.5, y - w * 0.32); g.lineTo(x + w, y + w * 0.3); }
      else if (k < 0.88) { g.moveTo(x + w * 0.2, y - w * 0.32); g.lineTo(x + w * 0.2, y + w * 0.32); g.moveTo(x + w * 0.6, y - w * 0.15); g.arc(x + w * 0.6, y, w * 0.15, -Math.PI / 2, Math.PI * 1.5); }
      else { g.arc(x + w * 0.3, y, w * 0.08, 0, Math.PI * 2); g.moveTo(x + w * 0.8, y); g.arc(x + w * 0.7, y, w * 0.08, 0, Math.PI * 2); }
      g.stroke();
      x += w + rowH * (0.12 + rnd() * 0.2) + (rnd() < 0.12 ? rowH * 0.5 : 0);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 8;
  return tex;
}

const PAGE_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
  }`;
const PAGE_FRAG = /* glsl */ `
  uniform sampler2D uGlyphs; uniform float uWrite, uBurn, uOpen, uFlip, uTime, uRows; uniform vec3 uInk;
  varying vec2 vUv;
  float pHash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 45758.5453); }
  float pNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(pHash(i), pHash(i + vec2(1, 0)), f.x), mix(pHash(i + vec2(0, 1)), pHash(i + vec2(1, 1)), f.x), f.y); }
  void main() {
    // (the laws' page runs out from the spine the other way: its script still reads left to right)
    vec2 uv = vec2(uFlip > 0.5 ? 1.0 - vUv.x : vUv.x, vUv.y);
    vec2 m = min(uv, 1.0 - uv) * vec2(3.2, 4.3);
    float edge = exp(-min(m.x, m.y) * 10.0), sheet = 0.035 + edge * 0.42;
    // the script, to where it's been written: the rows down the page, each across to the pen
    float rows = uRows, row = floor((1.0 - (uv.y - 0.07) / 0.86 - 1e-4) * rows);
    float across = (uv.x - 0.08) / 0.84, written = clamp(uWrite * rows - row, 0.0, 1.0);
    float ink = texture2D(uGlyphs, uv).r * step(across, written) * step(0.0, row) * step(row, rows - 1.0);
    float a = sheet + ink * 0.9;
    // burned away from the foot of the page: a ragged edge glowing as it goes
    float n = pNoise(uv * vec2(9.0, 7.0) + uTime * 0.3) * 0.18 + pNoise(uv * 31.0) * 0.06;
    float b = uBurn * 1.35 - (uv.y + n);
    float gone = step(0.0, b), rim = exp(-abs(b) * 26.0) * step(0.001, uBurn);
    vec3 col = (mix(vec3(0.3, 1.2, 0.6), uInk, 0.5) * sheet + uInk * ink * 0.9) * (1.0 - gone) + vec3(1.8, 0.5, 0.12) * rim * 1.2;
    gl_FragColor = vec4(col * uOpen, 1.0);
  }`;
