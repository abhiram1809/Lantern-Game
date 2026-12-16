import { knockActor } from '../characters/Impact.js';
import * as THREE from 'three';
import { RAPIER } from '../engine/Physics.js';
import { damp, clamp } from '../engine/Time.js';
import { Animator } from '../characters/Rig.js';
import { Locomotion } from '../characters/Mocap.js';
import { createArkillo } from '../characters/Characters.js';
import { Particles } from '../fx/Particles.js';
import { constructMesh, fearLight, hammerGeometry, HAMMER } from '../powers/Constructs.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const HEALTH = 1000;
const CHEST = 1.9; // his chest's height (he's 2.6 m)
const WALK = 2.3, PRESS = 1.5; // his walk, and his walk on through gunfire behind his arms
const CHARGE = { wind: 0.8, quick: 0.45, track: 0.5, speed: 12, time: 1.2, damage: 28, reach: 1.9, stun: 1.8 };
const SLAM = { wind: 0.7, quick: 0.42, reach: 10, speed: 18, damage: 22, near: 3.6 };
const SHARDS = { count: 7, speed: 21, damage: 7 };
const MAUL = { wind: 0.75, quick: 0.45, reach: 4.4, cone: 1.25, down: 24, sweep: 18, gap: 0.5 }; // (cone: half its arc, radians)
const POISE = 100; // damage inside one of his attacks that rocks him out of it
const COMMITTED = new Set(['charge', 'shards', 'slam', 'maul']);
const EXPOSE = 1.8; // a parried charge or hammer throws him wide open this long
const LANDS = { exposed: 1.35, reeling: 1, open: 0.6, turned: 0.15 }; // how much of a blow gets through (see `stance`)
const YELLOW = new THREE.Color(1.6, 1.05, 0.15);

// Arkillo (Part Eight), the Sinestro Corps' drill sergeant (the comics'), on Qward: 2.6 m and heavy, on foot (a
// kinematic body the ring's constructs hit but don't shove). The Atrocitus fight's frame (enemies/Atrocitus.js), his
// own four things, each with its tell, all in the yellow light of his ring (on his left hand):
//   a charge   his head drops and a yellow line runs out along the ground; a straight rush, and a wall, an obelisk,
//              the crucible or a held shield in its way stops him dead (stunned: the opening); raised just as he
//              hits, a parry, and he's wide open
//   the slam   both fists into the glass, a ring of light out across it that only flight gets over
//   shards     drawn out of his ring and flung in a fan; a parry sends one back into him
//   the maul   a construct hammer formed over his head (the tell), brought straight down, then swept round at
//              waist height; the shield meeting either blow holds it, a parry throws him open
// Between attacks his guard is up (`stance`): the gatling rings off his gauntlets, a hook is turned (a fraction gets
// through) and answered at once, armoured. Inside an attack a lesser blow gets through, and enough rocks him out of
// it. Hal behind his shield a while: he walks in under it and slams. The story ends the fight from his health.
export class Arkillo {
  constructor({ scene, physics, powers, player, audio, director, engine, mocap, characters, ground = () => 0, center = V(0, 0, 0), radius = 24, blocks = [] }) {
    Object.assign(this, { scene, physics, powers, player, audio, director, engine, ground, center, radius, blocks });
    const rig = (this.rig = createArkillo(characters.arkillo));
    scene.add(rig.root);
    this.anim = new Animator(rig);
    this.loco = new Locomotion(mocap);
    this.loco.scale = rig.hipsHeight / mocap.hipsHeight;
    this.loco.relax = { elbow: 0.3, wrist: 0.5, adduct: 0 };
    this.anim.play(this.loco, 0);
    this.anim.armSpread = this.spread = 0.16; // (his claws hang by his thighs: set out a little from them)
    this.anim.look.maxYaw = 0.6;
    this.anim.lookAt(() => player.rig.bonePosition('head', _look), 0.5);
    this.anim.feet.ground = ground;
    this.yaw = 0;
    this.vel = new THREE.Vector3();
    this.state = 'stand'; // stand | fight | script
    this.action = null;
    this.cool = 2;
    this.stun = 0;
    this.shards = [];
    this.waves = [];
    this.onQuip = this.onHurtHal = null;
    this.clock = 0;
    this.poise = 0;
    this.threat = false;
    this.exposed = 0;
    this.moved = new THREE.Vector3();

    // a capsule for the ring to hit, moved with him
    const world = physics.world;
    this.rb = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, -50, 0));
    this.col = world.createCollider(RAPIER.ColliderDesc.capsule(0.8, 0.7), this.rb);
    this.tg = { body: this.rb, collider: this.col, position: new THREE.Vector3(), radius: 1.0, health: HEALTH, maxHealth: HEALTH, alive: true, hit: (a, p, d, k) => this.hit(a, p, d, k), openState: () => this.openState() };
    physics.dynamics.push({ body: this.rb, mesh: new THREE.Object3D() }); // (the fist's and the hammer's impacts look for targets there)

    // the tells: the charge's line along the ground and the slam's ring; his hammer; sparks
    this.line = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5), new THREE.MeshBasicMaterial({ color: YELLOW, map: lineTexture(), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.line.renderOrder = 23;
    scene.add(this.line);
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.66, 0.1), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    this.ring.renderOrder = 23;
    scene.add(this.ring);
    this.hammer = fearLight(constructMesh(hammerGeometry().scale(1.15, 1.15, 1.15), { uPattern: 1, uScale: 0.3, outline: 0.03 }));
    this.hammer.userData.set('uForm', 0);
    this.hammer.visible = false;
    scene.add(this.hammer);
    this.shardGeo = new THREE.OctahedronGeometry(1, 0).scale(0.11, 0.11, 0.62);
    this.fx = new Particles(700, { additive: true, drag: 1.1, turbulence: 0.9 });
    scene.add(this.fx.points);
    this.handLight = new THREE.PointLight(0xffc040, 0, 6, 2);
    scene.add(this.handLight);
  }

  get position() { return this.rig.root.position; }
  get health() { return this.tg.health / this.tg.maxHealth; }

  place(at, yaw = this.yaw) {
    this.rig.root.position.copy(at);
    this.rig.root.position.y = this.ground(at.x, at.z);
    this.yaw = yaw;
    this.rig.root.rotation.y = yaw;
    this.vel.set(0, 0, 0);
    this.syncBody(true);
  }

  engage() {
    this.state = 'fight';
    this.powers.addTarget(this.tg);
    this.cool = 1.2;
  }

  // out of the fight (the story takes him): whatever he was doing stops
  disengage() {
    this.state = 'script';
    this.endAction();
    this.vel.set(0, 0, 0);
    this.powers.removeTarget(this.tg);
  }

  committed() { return !!this.action && COMMITTED.has(this.action.kind); }

  // How a blow from Hal lands on him now: 'exposed' (a parry threw him open), 'reeling' (stunned or rocked), 'open'
  // (inside an attack, or Hal behind him), 'turned' (his guard up: between attacks, head down in a charge, the
  // hammer's blow, an answer).
  stance() {
    if (this.exposed > 0) return 'exposed';
    if (this.stun > 0) return 'reeling';
    const a = this.action, hal = this.player.position;
    let s = 'open';
    if (!a || a.kind === 'cover' || a.armour) s = 'turned';
    else if (a.kind === 'charge') s = a.phase === 'skid' ? 'open' : 'turned';
    else if (a.kind === 'slam') s = a.phase === 'down' && a.t < 0.3 ? 'turned' : 'open';
    else if (a.kind === 'maul') s = a.phase === 'down' || a.phase === 'sweep' ? 'turned' : 'open';
    // (from behind him his arms are no use, but his answers don't stop for anything)
    if (s === 'turned' && !a?.armour && Math.sin(this.yaw) * (hal.x - this.position.x) + Math.cos(this.yaw) * (hal.z - this.position.z) < -0.15 * Math.hypot(hal.x - this.position.x, hal.z - this.position.z)) s = 'open';
    return s;
  }
  openState() { const s = this.state === 'fight' ? this.stance() : 'turned'; return s === 'exposed' ? 'exposed' : s === 'turned' ? null : 'open'; }

  hit(amount, point, dir, kind = 'hit') {
    if (this.state !== 'fight' || !this.tg.alive) return 0;
    if (kind === 'explosion') return this.hurt(amount * 0.5);
    const how = this.stance(), blow = kind === 'hook' || kind === 'hammer' || kind === 'sword', hud = this.powers.hud;
    if (how === 'turned') {
      this.deflect(point, blow);
      if (kind === 'gatling') { if (!this.action) this.begin('cover'); return 0; }
      if (!blow) return 0;
      amount *= LANDS.turned;
      hud.callout('Turned', 'turned');
      this.answer();
    } else {
      amount *= LANDS[how];
      if (how === 'reeling' && this.crashed > 0) amount *= 1.25; // reeling from a charge stopped dead: wide open
      if (kind === 'gatling') amount *= 0.4; // (his hide takes most of it)
      if (how === 'exposed' && blow) hud.callout('Counter', 'counter');
    }
    if (blow && dir && how !== 'turned') {
      const heavy = kind === 'hammer' || dir.y > .62;
      const fall = heavy && !this.action?.armour && (!this.committed() || how === 'exposed');
      knockActor(this,dir,fall ? 13 : heavy ? 8 : 5,true);
      if (fall) {
        if (this.action) this.endAction(.85);
        this.stun = Math.max(this.stun,.84);
      }
    }
    this.hurt(amount);
    // inside an attack, enough of it rocks him out
    if (how === 'open' && this.committed() && !this.action.armour && (this.poise += amount) >= POISE && this.clock > (this.steady ?? 0)) {
      this.endAction(0.8);
      this.poise = 0;
      this.stun = 0.8;
      this.steady = this.clock + this.stun + 1.6;
      this.anim.gesture('shake', 1, 0.5);
      this.onQuip?.('rocked');
    }
    return amount;
  }

  hurt(amount) {
    this.tg.health = Math.max(1, this.tg.health - amount);
    if (amount > 30) this.onQuip?.('hurt');
    this.flinch = Math.min(1, (this.flinch ?? 0) + amount / 60);
    return amount;
  }

  // a blow turned: he answers it (armoured), unless he's already coming
  answer() {
    const a = this.action;
    if ((a && a.kind !== 'cover') || this.clock < (this.answered ?? 0)) return;
    this.answered = this.clock + 1.4;
    this.brace();
  }

  // thrown wide open: stopped dead and rocked back, a long moment before he gathers himself
  expose(dur = EXPOSE) {
    this.endAction(0.5);
    const hal = this.player.position;
    this.vel.set(this.position.x - hal.x, 0, this.position.z - hal.z).setLength(3.2);
    this.exposed = Math.max(this.exposed, dur);
    this.stun = Math.max(this.stun, dur);
    this.poise = 0;
    this.flinch = 1;
    this.anim.gesture('shake', 1.4, 0.6);
    this.roar(0.7);
  }

  // shots off his gauntlets: gold sparks and a ring of metal, not too often (a blow: a dull clank)
  deflect(point, heavy = false) {
    if (!point) return;
    if (heavy && this.clock - (this.lastClank ?? -1) > 0.1) { this.lastClank = this.clock; this.audio.turned(1.3); this.anim.gesture('beat', 0.4, 0.4); }
    this.fx.emit(5, (q, v) => { q[0] = point.x; q[1] = point.y; q[2] = point.z; v[0] = (Math.random() - 0.5) * 5; v[1] = Math.random() * 3; v[2] = (Math.random() - 0.5) * 5; }, { life: 0.3, size: [0.06, 0], color: [[3, 2.2, 0.4, 1], [0.6, 0.35, 0.03, 0]] });
    if (this.clock - (this.lastPing ?? -1) > 0.09) {
      this.lastPing = this.clock;
      this.audio.tone({ type: 'triangle', freq: 1700 + Math.random() * 600, to: 1100, attack: 0.002, peak: 0.025, dur: 0.07, wet: 0.2 });
    }
  }

  // braced for the next hook (his ring flaring), then straight back at Hal
  brace() {
    this.endAction(0);
    this.roar(1);
    this.director.shake(0.3, 0.4);
    this.handLight.intensity = 8;
    const hal = this.player.position, d = Math.hypot(hal.x - this.position.x, hal.z - this.position.z);
    if (d < SLAM.near + 0.6) this.begin(Math.random() < 0.5 ? 'slam' : 'maul', { quick: true, armour: true });
    else if (d < MAUL.reach + 1.2) this.begin('maul', { quick: true, armour: true });
    else if (d < 18 && this.clearLine(hal)) this.begin('charge', { quick: true, armour: true });
    else this.begin('shards', { quick: true, armour: true });
    this.onQuip?.('brace');
  }

  // ---------------------------------------------------------------------------------- update
  update(dt, t) {
    if (dt <= 0) return;
    const root = this.rig.root, P = this.player;
    this.clock += dt;
    this.stun = Math.max(0, this.stun - dt);
    this.exposed = Math.max(0, this.exposed - dt);
    this.crashed = Math.max(0, (this.crashed ?? 0) - dt);
    this.flinch = Math.max(0, (this.flinch ?? 0) - dt * 2.5);
    if (this.state === 'fight') this.think(dt);
    // moving: walking to Hal, or the rush; inside the forge, round its obelisks and the crucible (`scripted`: the story
    // has him, and puts him where he goes)
    const p = root.position;
    this.moved.copy(p);
    if (!this.scripted) {
      p.addScaledVector(this.vel, dt);
      _a.set(p.x - this.center.x, 0, p.z - this.center.z);
      if (_a.length() > this.radius) { _a.setLength(this.radius); p.x = this.center.x + _a.x; p.z = this.center.z + _a.z; }
      for (const b of this.blocks) {
        const dx = p.x - b.x, dz = p.z - b.z, d = Math.hypot(dx, dz), r = b.r + 0.85;
        if (d < r) { p.x = b.x + (dx / (d || 1)) * r; p.z = b.z + (dz / (d || 1)) * r; }
      }
      p.y = damp(p.y, this.ground(p.x, p.z), 12, dt);
    }
    const went = Math.hypot(p.x - this.moved.x, p.z - this.moved.z) / dt;
    const hs0 = Math.hypot(this.vel.x, this.vel.z);
    const fight = this.state === 'fight' ? Math.atan2(P.position.x - p.x, P.position.z - p.z) : null;
    const want = this.action?.lock ?? fight ?? (hs0 > 0.2 ? Math.atan2(this.vel.x, this.vel.z) : this.faceYaw ?? this.yaw);
    const turn = this.action?.kind === 'charge' && this.action.phase === 'rush' ? 0 : this.action?.kind === 'maul' && this.action.phase !== 'wind' ? 1.2 : 3.2;
    this.yaw = wrap(this.yaw + clamp(wrap(want - this.yaw), -turn * dt, turn * dt));
    root.rotation.y = this.yaw;
    this.syncBody();
    this.tg.position.copy(p).y += CHEST - 0.1;
    // the body: the gait from his speed; leaning into a rush, rocked back by a stun or a big hit
    const hs = Math.min(went, Math.hypot(this.vel.x, this.vel.z) + 0.2);
    this.loco.speed = damp(this.loco.speed, hs, 8, dt);
    this.loco.direction = this.vel.x * Math.sin(this.yaw) + this.vel.z * Math.cos(this.yaw) < -0.3 ? -1 : 1;
    const lean = this.anim.lean;
    const pitch = (this.action?.lean ?? 0) + hs * 0.016 - this.stun * 0.12 - this.flinch * 0.18 - Math.min(1, this.exposed * 1.5) * 0.25;
    lean.pitch = damp(lean.pitch, clamp(pitch, -0.55, 0.55), 6, dt);
    // thrown open: his arms flung wide, until he gathers himself
    if (!this.action) this.anim.armSpread = damp(this.anim.armSpread, this.exposed > 0 ? 0.6 : this.spread, 6, dt);
    this.updateHammer(dt);
    this.updateShards(dt);
    this.updateWaves(dt);
    this.fx.update(dt, t, this.engine.camera, this.engine.renderer);
    this.anim.update(dt);
    this.handLight.intensity = damp(this.handLight.intensity, this.action?.glow ?? 0, 8, dt);
    if (this.handLight.intensity > 0.01) this.rig.bonePosition('hand_L', this.handLight.position);
  }

  syncBody(teleport = false) {
    const p = this.rig.root.position, at = { x: p.x, y: p.y + 1.5, z: p.z };
    if (teleport) this.rb.setTranslation(at, true);
    else this.rb.setNextKinematicTranslation(at);
  }

  // A point in his body frame (metres, +Z ahead), in the world.
  local(x, y, z, out) { return out.set(x, y, z).applyAxisAngle(_up, this.yaw).add(this.rig.root.position); }

  think(dt) {
    const P = this.player, me = this.position, hal = P.position, R = this.powers;
    const d = Math.hypot(hal.x - me.x, hal.z - me.z), up = hal.y - this.ground(hal.x, hal.z);
    const gat = R.gatling, threat = (this.threat = !!(gat && !gat.ending && gat.firing && gat.spin > 0.25 && R.aim.target === this.tg));
    if (threat && !this.committed() && this.stun <= 0 && this.action?.kind !== 'cover') this.begin('cover');
    // Hal behind his shield a while: he won't run into it, he walks in under it and slams
    this.shielded = R.shield && !R.shield.ending ? (this.shielded ?? 0) + dt : 0;
    const turtle = this.shielded > 1.2;
    if (this.action) { this.runAction(dt, d); return; }
    if (this.stun > 0) { this.vel.multiplyScalar(Math.max(0, 1 - dt * (this.exposed > 0 ? 3 : 6))); return; }
    this.poise = 0;
    _a.set(hal.x - me.x, 0, hal.z - me.z).normalize();
    const pace = d > 6 || (turtle && d > SLAM.near - 0.8) ? WALK : d > 3.4 ? WALK * 0.5 : 0;
    this.vel.lerp(this.avoid(_a.multiplyScalar(pace)), Math.min(1, dt * 3));
    this.cool -= dt;
    if (!P.control && this.cool > 0.3) this.cool = 0.3; // (Hal busy at his lantern: he doesn't wait)
    if (this.cool > 0) return;
    const r = Math.random(), line = up < 1.2 && this.clearLine(hal);
    // (Hal off the floor he's held to: he can't get to him, so it's the shards)
    const reach = Math.hypot(hal.x - this.center.x, hal.z - this.center.z) < this.radius + 2;
    if (!reach) this.begin('shards');
    else if (turtle && up < 2) { if (d < SLAM.near) this.begin('slam'); else this.cool = 0.2; }
    else if (d < SLAM.near && up < 2) this.begin(r < 0.45 ? 'slam' : 'maul');
    else if (d < MAUL.reach + 0.8 && up < 2.5) this.begin(r < 0.75 ? 'maul' : 'shards');
    else if (!P.control && d > 4 && d < 22 && line) this.begin('charge');
    else if (d > 6 && d < 18 && line && r < 0.5) this.begin('charge');
    else this.begin('shards');
  }

  // a wanted velocity turned aside round the obelisks and the crucible ahead of him
  avoid(v) {
    const p = this.position, sp = Math.hypot(v.x, v.z);
    if (sp < 0.05) return v;
    const fx = v.x / sp, fz = v.z / sp;
    let sx = 0;
    for (const b of this.blocks) {
      const dx = b.x - p.x, dz = b.z - p.z, ahead = dx * fx + dz * fz;
      if (ahead < -0.5 || ahead > 5) continue;
      const lat = dz * fx - dx * fz, need = b.r + 1.2;
      if (Math.abs(lat) > need) continue;
      sx += (lat >= 0 ? -1 : 1) * (1 - Math.abs(lat) / need) * (1 - Math.max(0, ahead) / 6) * 1.8;
    }
    if (!sx) return v;
    v.set(fx - fz * sx, 0, fz + fx * sx).setLength(sp);
    return v;
  }

  begin(kind, opts = {}) {
    if (this.action) this.endAction(0);
    const a = (this.action = { kind, phase: 'wind', t: 0, lean: 0, glow: 0, ...opts });
    const R = (x, y, z) => { const o = new THREE.Vector3(); return () => this.local(x, y, z, o); }; // (each target its own vector)
    this.poise = 0;
    if (kind === 'cover') {
      // his forearms up and crossed before his face, head down behind them
      this.anim.reach('R', R(0.18, 2.3, 0.62), { pole: V(-1, -0.6, -0.2), rate: 14 });
      this.anim.reach('L', R(-0.16, 2.14, 0.66), { pole: V(1, -0.6, -0.2), rate: 14 });
      a.lean = 0.16;
      a.held = 0;
      if (this.clock - (this.lastCoverQuip ?? -30) > 25) { this.lastCoverQuip = this.clock; this.onQuip?.('cover'); }
    } else if (kind === 'charge') {
      a.lock = this.yaw;
      this.vel.set(0, 0, 0);
      this.anim.armSpread = 0.45;
      this.roar(0.9);
      this.onQuip?.('charge');
    } else if (kind === 'shards') {
      // his ring hand up and back, the light gathering in it
      this.vel.set(0, 0, 0);
      this.anim.reach('L', R(0.55, 2.35, -0.05), { pole: V(1, -0.4, -0.3), rate: 6 });
      a.glow = 5;
      a.made = [];
      this.audio.tone({ type: 'sawtooth', freq: 140, to: 90, attack: 0.3, peak: 0.05, dur: 0.8, wet: 0.5 });
    } else if (kind === 'slam') {
      this.vel.set(0, 0, 0);
      this.anim.reach('R', R(-0.36, 2.95, 0.2), { pole: V(-1, -0.2, -0.4), rate: 7 });
      this.anim.reach('L', R(0.36, 2.95, 0.2), { pole: V(1, -0.2, -0.4), rate: 7 });
      a.lean = -0.12;
      this.roar(0.6);
    } else if (kind === 'maul') {
      // the hammer forms over his head in both hands: the tell
      this.vel.set(0, 0, 0);
      a.lock = undefined;
      a.pose = 'raised';
      this.hammer.visible = true;
      this.hammer.userData.set('uForm', 0);
      this.gripHands(14);
      a.glow = 3;
      this.audio.constructForm?.(0.9);
      this.roar(0.5);
      this.onQuip?.('maul');
    }
  }

  endAction(cool = 1.4) {
    const a = this.action;
    this.action = null;
    this.cool = cool;
    this.anim.armSpread = this.spread;
    this.anim.reach('R', null, { rate: 4 });
    this.anim.reach('L', null, { rate: 4 });
    this.line.material.opacity = 0;
    if (a?.kind === 'maul') this.hammerOut = 1;
    for (const s of a?.made ?? []) if (!s.flying) s.mesh.removeFromParent();
  }

  runAction(dt, d) {
    const a = this.action, P = this.player, me = this.position;
    a.t += dt;
    if (a.kind === 'cover') {
      _b.set(P.position.x - me.x, 0, P.position.z - me.z);
      this.vel.lerp(this.avoid(d > 3.6 ? _b.setLength(PRESS) : _b.set(0, 0, 0)), Math.min(1, dt * 4));
      if (this.threat) { a.fire = (a.fire ?? 0) + dt; a.held = 0; } else a.held += dt;
      const up = P.position.y - this.ground(P.position.x, P.position.z);
      if (a.fire > 1.0 || (a.fire > 0.3 && d < SLAM.near + 0.5)) {
        this.onQuip?.('answer');
        if (d < SLAM.near + 0.5 && up < 2) this.begin('slam', { quick: true, armour: true });
        else if (d > 4 && d < 18 && up < 1.2 && this.clearLine(P.position)) this.begin('charge', { quick: true, armour: true });
        else this.begin('shards', { quick: true, armour: true });
      } else if (a.held > 0.45) this.endAction(0.4 + Math.random() * 0.4);
      return;
    }
    if (a.kind === 'charge') {
      if (a.phase === 'wind' && !a.quick && a.t < CHARGE.track) {
        const lead = Math.min(0.5, d / CHARGE.speed);
        _b.set(P.position.x + Math.sin(P.heading) * P.speed * lead - me.x, 0, P.position.z + Math.cos(P.heading) * P.speed * lead - me.z);
        a.lock = wrap(a.lock + clamp(wrap(Math.atan2(_b.x, _b.z) - a.lock), -2.5 * dt, 2.5 * dt));
      }
      const dir = _a.set(Math.sin(a.lock), 0, Math.cos(a.lock));
      if (a.phase === 'wind') {
        a.lean = 0.38 * Math.min(1, a.t / 0.4);
        const k = Math.min(1, a.t / 0.5);
        this.line.position.copy(me).addScaledVector(dir, 0.9).y += 0.04;
        this.line.rotation.y = a.lock;
        this.line.scale.set(1.4, 1, CHARGE.speed * CHARGE.time * k);
        this.line.material.opacity = 0.75 * (0.6 + 0.4 * Math.sin(a.t * 22));
        if (a.t > (a.quick ? CHARGE.quick : CHARGE.wind)) { a.phase = 'rush'; a.t = 0; this.audio.whoosh(0.8, 0.9); this.audio.rumble(1.0, 0.4); }
      } else if (a.phase === 'rush') {
        this.line.material.opacity = Math.max(0, this.line.material.opacity - dt * 3);
        this.vel.copy(dir).multiplyScalar(CHARGE.speed);
        a.lean = 0.45;
        if (Math.random() < dt * 14) this.powers.dustFx(me, 2, 1.2);
        // anything solid ahead: an obelisk, the crucible or the shield stops him dead
        const from = _b.set(me.x, me.y + 1.3, me.z), step = CHARGE.speed * dt + 1.0;
        const hit = this.physics.world.castRay(new RAPIER.Ray(from, dir), step, true, undefined, undefined, this.col, undefined, (c) => c.handle !== P.collider?.handle && !this.powers.bounds?.has(c.handle));
        const sh = this.powers.shield;
        const blocked = hit && (hit.collider.parent()?.isKinematic() || hit.collider.parent()?.isFixed()) && hit.timeOfImpact < step;
        // (or the edge of the floor he's held to: running out of room he pulls up, not stunned)
        _c.set(me.x + dir.x * 1.5 - this.center.x, 0, me.z + dir.z * 1.5 - this.center.z);
        if (!blocked && _c.length() > this.radius) { a.phase = 'skid'; a.t = 0; return; }
        if (blocked || (sh && sh.blocks?.(from) && P.position.distanceTo(me) < CHARGE.reach + 0.4)) {
          const at = from.clone().addScaledVector(dir, hit ? hit.timeOfImpact : 0.8);
          let what = sh && (hit?.collider === sh.col || !hit) ? 'shield' : this.powers.walls?.some((w) => w.col === hit?.collider || w.collider === hit?.collider) ? 'wall' : 'solid';
          if (what === 'shield') what = this.powers.guardHit(from,at,18,dir) ?? 'block';
          this.crash(what, at, dir);
          return;
        }
        if (!a.struck && P.position.distanceTo(me) < CHARGE.reach && P.position.y - me.y < 1.8) {
          a.struck = true;
          const dealt = this.powers.damage(CHARGE.damage * (a.armour ? 1.3 : 1), _c.set(me.x, me.y + 1.3, me.z), 'hit', 17, dir);
          if (dealt > 0) { this.onHurtHal?.('charge'); this.director.shake(0.5, 0.4); this.audio.impact(1.4); }
        }
        if (a.t > CHARGE.time) { a.phase = 'skid'; a.t = 0; }
      } else if (a.phase === 'skid') {
        this.vel.multiplyScalar(Math.max(0, 1 - dt * 5));
        a.lean = 0.2;
        if (a.t > 0.6) this.endAction(1.0 + Math.random() * 0.8);
      }
    } else if (a.kind === 'shards') {
      if (a.phase === 'wind') {
        // the shards take shape over his shoulder, one after another
        while (a.made.length < SHARDS.count && a.t > a.made.length * 0.07) {
          const m = fearLight(constructMesh(this.shardGeo, { uPattern: 0, outline: 0.012 }));
          m.userData.set('uForm', 0);
          this.scene.add(m);
          a.made.push({ mesh: m, t: 0, slot: a.made.length });
        }
        for (const s of a.made) this.holdShard(s, dt);
        if (a.t > (a.quick ? 0.42 : 0.72)) {
          a.phase = 'fling'; a.t = 0;
          const R = (x, y, z) => { const o = new THREE.Vector3(); return () => this.local(x, y, z, o); };
          this.anim.reach('L', R(0.2, 1.95, 0.95), { pole: V(1, -0.3, 0), rate: 16 });
          this.audio.whoosh(0.45, 0.7);
        }
      } else if (a.phase === 'fling') {
        a.glow = 7;
        if (!a.thrown && a.t > 0.1) { a.thrown = true; this.fling(a.made); }
        if (a.t > 0.6) this.endAction(1.0 + Math.random() * 0.7);
      }
    } else if (a.kind === 'slam') {
      if (a.phase === 'wind' && a.t > (a.quick ? SLAM.quick : SLAM.wind)) {
        a.phase = 'down'; a.t = 0;
        const R = (x, y, z) => { const o = new THREE.Vector3(); return () => this.local(x, y, z, o); };
        this.anim.reach('R', R(-0.3, 0.6, 0.9), { pole: V(-1, 0.3, -0.3), rate: 22 });
        this.anim.reach('L', R(0.3, 0.6, 0.9), { pole: V(1, 0.3, -0.3), rate: 22 });
        a.lean = 0.55;
      } else if (a.phase === 'down' && a.t > 0.16 && !a.landed) {
        a.landed = true;
        const at = this.local(0, 0, 1.0, new THREE.Vector3());
        at.y = this.ground(at.x, at.z);
        this.waves.push({ at, r: 0.5, hit: false });
        this.audio.explosion(0.55);
        this.audio.rumble(0.9, 0.6);
        this.director.shake(0.55, 0.5);
        this.powers.dustFx(at, 36, 4);
        this.physics.burst?.(at, 7, 7, 3, 0.6);
        this.fx.emit(40, (q, v) => { q[0] = at.x; q[1] = at.y + 0.1; q[2] = at.z; const r = Math.random() * 6.28; v[0] = Math.cos(r) * 7; v[1] = 1 + Math.random() * 2; v[2] = Math.sin(r) * 7; }, { life: 0.5, size: [0.12, 0], color: [[3, 2.2, 0.4, 1], [0.6, 0.35, 0.03, 0]] });
      } else if (a.phase === 'down' && a.t > 0.8) this.endAction(1.2 + Math.random() * 0.6);
    } else if (a.kind === 'maul') {
      // raised (the tell), then straight down, then the sweep round at his waist from his right to his left
      if (a.phase === 'wind') {
        a.lean = -0.1 * Math.min(1, a.t / 0.4);
        this.hammer.userData.set('uForm', Math.min(1, a.t / 0.4));
        if (a.t > (a.quick ? MAUL.quick : MAUL.wind)) { a.phase = 'down'; a.t = 0; a.pose = 'down'; this.gripHands(24); this.audio.whoosh(0.5, 0.9); }
      } else if (a.phase === 'down') {
        a.lean = 0.45 * Math.min(1, a.t / 0.18);
        if (!a.downHit && a.t > 0.17) { a.downHit = true; this.maulBlow(MAUL.down, 0.55, 'down'); }
        if (a.t > MAUL.gap) { a.phase = 'sweep'; a.t = 0; a.pose = 'sweepFrom'; this.gripHands(10); }
      } else if (a.phase === 'sweep') {
        a.lean = 0.15;
        if (a.t > 0.3 && a.pose === 'sweepFrom') { a.pose = 'sweepTo'; this.gripHands(20); this.audio.whoosh(0.6, 0.85); }
        if (!a.sweepHit && a.t > 0.42) { a.sweepHit = true; this.maulBlow(MAUL.sweep, 1.2, 'sweep'); }
        if (a.t > 0.9) this.endAction(1.2 + Math.random() * 0.8);
      }
    }
  }

  // the hammer's place in his body frame for each part of the swing: where its head is, and where his hands grip it
  hammerPose(pose, head, grip) {
    const P = { raised: [[0.0, 4.15, -0.35], [0.0, 2.85, 0.2]], down: [[0.0, 0.45, 2.7], [0.0, 1.45, 0.95]], sweepFrom: [[-2.3, 1.5, 0.6], [-0.55, 1.45, 0.75]], sweepTo: [[2.2, 1.45, 1.1], [0.5, 1.45, 0.8]] }[pose];
    this.local(...P[0], head);
    this.local(...P[1], grip);
  }

  // both hands on the handle, one above the other
  gripHands(rate) {
    const a = this.action, h = new THREE.Vector3(), g = new THREE.Vector3(), dir = new THREE.Vector3();
    const at = (k) => { const o = new THREE.Vector3(); return () => { this.hammerPose(a.pose, h, g); dir.subVectors(h, g).normalize(); return o.copy(g).addScaledVector(dir, k); }; };
    this.anim.reach('L', at(0.2), { pole: V(1, -0.4, -0.3), rate });
    this.anim.reach('R', at(-0.2), { pole: V(-1, -0.4, -0.3), rate });
  }

  // the hammer follows his hands (between them, the head out along the line from the lower to the upper)
  updateHammer(dt) {
    const m = this.hammer;
    if (!m.visible) return;
    if (this.action?.kind === 'maul') {
      this.rig.bonePosition('hand_L', _c);
      this.rig.bonePosition('hand_R', _d);
      const mid = _a.addVectors(_c, _d).multiplyScalar(0.5);
      // (the handle's line: from the grip toward where the pose puts the head, turned smoothly as the hands go)
      this.hammerPose(this.action.pose, _b, _e);
      _e.subVectors(_b, mid).normalize();
      _q.setFromUnitVectors(_Y, _e);
      m.quaternion.slerp(_q, Math.min(1, dt * 18));
      _e.set(0, 1, 0).applyQuaternion(m.quaternion);
      m.position.copy(mid).addScaledVector(_e, -(HAMMER.pommel + 0.45) * 1.15);
      m.userData.set('uTime', this.engine.time);
    } else {
      this.hammerOut = Math.max(0, (this.hammerOut ?? 0) - dt * 3);
      m.userData.set('uForm', this.hammerOut);
      if (this.hammerOut <= 0) m.visible = false;
    }
  }

  // One of the hammer's blows. In front of him and within its reach: the shield holds it (Hal shoved back) and a parry
  // throws him open; otherwise it lands.
  maulBlow(damage, height, kind) {
    const P = this.player, me = this.position, hal = P.position;
    const d = Math.hypot(hal.x - me.x, hal.z - me.z), up = hal.y - this.ground(hal.x, hal.z);
    const off = Math.abs(wrap(Math.atan2(hal.x - me.x, hal.z - me.z) - this.yaw));
    this.director.shake(0.35, 0.3);
    this.audio.impact(kind === 'down' ? 1.3 : 1.0);
    const at = this.local(0, height, Math.min(d, MAUL.reach), new THREE.Vector3());
    if (kind === 'down') {
      at.y = this.ground(at.x, at.z) + 0.1;
      this.powers.dustFx(at, 18, 2.5);
      this.fx.emit(24, (q, v) => { q[0] = at.x; q[1] = at.y; q[2] = at.z; v[0] = (Math.random() - 0.5) * 6; v[1] = Math.random() * 4; v[2] = (Math.random() - 0.5) * 6; }, { life: 0.45, size: [0.1, 0], color: [[3, 2.2, 0.4, 1], [0.6, 0.35, 0.03, 0]] });
    }
    if (d > MAUL.reach || off > MAUL.cone || up > 2.6) return;
    const from = this.local(0, 1.6, 0.6, new THREE.Vector3()), sh = this.powers.shield;
    if (sh && sh.blocks?.(from)) {
      const g = this.powers.guardHit(from, P.rig.bonePosition('chest', new THREE.Vector3()),kind === 'down' ? 19 : 13);
      if (g === 'parry') { this.expose(); this.onQuip?.('stunned'); return; }
      // held: Hal shoved back, the hammer thrown back up off the shield and him with it, a moment to hit him in

      this.endAction(0.6);
      this.stun = Math.max(this.stun, 0.85);
      this.anim.gesture('shake', 0.8, 0.4);
      return;
    }
    const dealt = this.powers.damage(damage * (this.action?.armour ? 1.2 : 1), from, 'hit', kind === 'down' ? 19 : 13, hal.clone().sub(me).setY(kind === 'down' ? -4 : .15));
    if (dealt > 0) { this.onHurtHal?.('maul'); }
  }

  // Stopped dead by something: an obelisk or a wall, and he reels, open; the shield held, it holds but Hal is shoved
  // back and Arkillo only staggers; the shield raised as he hits (a parry), he's wide open.
  crash(what, at, dir) {
    this.vel.set(0, 0, 0);
    this.endAction(0.5);
    this.director.shake(what === 'block' ? 0.4 : 0.6, 0.5);
    this.audio.impact(what === 'block' ? 1.1 : 1.6);
    this.powers.sparks.emit(50, (q, v) => { q[0] = at.x; q[1] = at.y; q[2] = at.z; v[0] = (Math.random() - 0.5) * 6; v[1] = Math.random() * 4; v[2] = (Math.random() - 0.5) * 6; }, { life: 0.6, size: [0.08, 0], color: [[1.5, 5, 2, 1], [0.2, 1.2, 0.4, 0]] });
    if (what === 'parry') { this.expose(); this.onQuip?.('stunned'); return; }
    if (what === 'block') {
      this.stun = 0.7;

      this.anim.gesture('shake', 0.8, 0.4);
      return;
    }
    this.stun = this.crashed = what === 'solid' ? 1.3 : CHARGE.stun;
    this.anim.gesture('shake', 1.2, 0.5);
    this.onQuip?.(what === 'solid' ? 'solid' : 'stunned');
  }

  clearLine(to) {
    _a.set(to.x - this.position.x, 0, to.z - this.position.z);
    const d = _a.length();
    _b.copy(this.position).y += 1.3;
    const hit = this.physics.world.castRay(new RAPIER.Ray(_b, _a.divideScalar(d)), d, true, undefined, undefined, this.col, undefined, (c) => c.handle !== this.player.collider?.handle && !this.powers.bounds?.has(c.handle) && !c.parent()?.isDynamic());
    return !hit;
  }

  roar(peak = 0.8) {
    this.audio.tone({ type: 'sawtooth', freq: 74, to: 44, attack: 0.08, peak: 0.1 * peak, dur: 0.95, wet: 0.35 });
    this.audio.tone({ type: 'square', freq: 55, to: 37, attack: 0.1, peak: 0.05 * peak, dur: 0.9, wet: 0.35, detune: 18 });
    this.audio.burst({ buffer: this.audio.brownBuf, type: 'lowpass', from: 900, to: 160, attack: 0.04, peak: 0.45 * peak, dur: 0.9, wet: 0.3 });
  }

  // ---------------------------------------------------------------------------------- the shards
  // fanned out over his left shoulder while they form, each turned toward Hal
  holdShard(s, dt) {
    s.t += dt;
    s.mesh.userData.set('uForm', Math.min(1, s.t * 4));
    s.mesh.userData.set('uTime', this.engine.time);
    const k = (s.slot / (SHARDS.count - 1) - 0.5) * 1.6;
    this.local(0.6 + Math.sin(k) * 0.9, 2.75 + Math.cos(k) * 0.3, -0.25, s.mesh.position);
    s.mesh.lookAt(this.player.rig.bonePosition('chest', _c));
  }

  fling(made) {
    const P = this.player, aim = P.rig.bonePosition('chest', new THREE.Vector3());
    for (const [i, s] of made.entries()) {
      const from = s.mesh.position.clone(), T = from.distanceTo(aim) / SHARDS.speed;
      const to = aim.clone();
      if (P.flying) to.addScaledVector(P.vel, T * 0.7);
      else to.add(_a.set(Math.sin(P.heading) * P.speed, 0, Math.cos(P.heading) * P.speed).multiplyScalar(T * 0.7));
      // (a fan: the outer ones wide of him either side, the middle ones at him)
      const spread = (i / (made.length - 1) - 0.5) * 0.5;
      const dir = to.sub(from).normalize().applyAxisAngle(_up, spread);
      Object.assign(s, { flying: true, vel: dir.multiplyScalar(SHARDS.speed * (0.94 + Math.random() * 0.12)), pos: s.mesh.position, prev: from, life: 0 });
      this.shards.push(s);
    }
    this.audio.tone({ type: 'triangle', freq: 900, to: 300, attack: 0.005, peak: 0.05, dur: 0.18, wet: 0.3 });
  }

  updateShards(dt) {
    const P = this.powers, world = this.physics.world, player = this.player;
    this.shards = this.shards.filter((s) => {
      s.life += dt;
      s.prev.copy(s.pos);
      if (s.back) s.vel.lerp(_c.subVectors(this.tg.position, s.pos).setLength(SHARDS.speed), Math.min(1, dt * 8));
      s.pos.addScaledVector(s.vel, dt);
      s.mesh.lookAt(_c.copy(s.pos).add(s.vel));
      s.mesh.userData.set('uTime', this.engine.time);
      _a.subVectors(s.pos, s.prev);
      const len = _a.length();
      let done = s.life > 2.5;
      if (s.back) {
        if (s.pos.distanceTo(this.tg.position) < 1.0) { this.backAtHim(s.pos, 12, 1.4); done = true; }
        else if (s.life > 1.5) done = true;
      } else if (!done && len > 1e-5) {
        const hit = world.castRay(new RAPIER.Ray(s.prev, _a.divideScalar(len)), len, true, undefined, undefined, this.col, undefined, (c) => !P.bounds?.has(c.handle));
        const gy = this.ground(s.pos.x, s.pos.z);
        if (hit || s.pos.y <= gy + 0.02) {
          const at = hit ? s.prev.clone().addScaledVector(_a, hit.timeOfImpact) : s.pos.clone().setY(gy);
          const h = hit?.collider.handle;
          if (P.shield && h === P.shield.col.handle) {
            if (P.guardHit(s.prev, at) === 'parry' && this.state === 'fight') { s.back = true; s.life = 0; s.pos.copy(at); s.vel.negate(); return true; }
            if (!P.shield.blocks(s.prev)) P.shield.ripple(at);
          } else if (h !== undefined && h === player.collider?.handle) { if (P.damage(SHARDS.damage, s.prev) > 0) this.onHurtHal?.('shards'); }
          this.fx.emit(10, (q, v) => { q[0] = at.x; q[1] = at.y + 0.05; q[2] = at.z; v[0] = (Math.random() - 0.5) * 3; v[1] = Math.random() * 2.5; v[2] = (Math.random() - 0.5) * 3; }, { life: 0.4, size: [0.07, 0], color: [[3, 2.2, 0.4, 1], [0.6, 0.35, 0.03, 0]] });
          done = true;
        }
      }
      if (done) { s.mesh.removeFromParent(); return false; }
      return true;
    });
  }

  // his own shard back in his face: it hurts, and it throws him open
  backAtHim(at, damage, dur) {
    if (this.state !== 'fight') return;
    this.powers.dealDamage({ alive: true, hit: (a) => this.hurt(a) }, damage, at.clone());
    this.audio.impact(1.2);
    this.director.shake(0.3, 0.3);
    if (this.exposed <= 0) { this.expose(dur); this.onQuip?.('stunned'); }
  }

  // ---------------------------------------------------------------------------------- the slam
  updateWaves(dt) {
    const P = this.player;
    for (const w of this.waves) {
      w.r += SLAM.speed * dt;
      const d = Math.hypot(P.position.x - w.at.x, P.position.z - w.at.z), up = P.position.y - this.ground(P.position.x, P.position.z);
      if (!w.hit && w.r >= d && d < SLAM.reach) {
        w.hit = true;
        if (up < 1.4) {
          const dealt = this.powers.damage(SLAM.damage * (1 - (d / SLAM.reach) * 0.4), null);
          if (dealt > 0) { this.onHurtHal?.('slam'); P.receiveImpact(P.position.clone().sub(w.at).setY(.08),14); }
        }
      }
    }
    this.waves = this.waves.filter((w) => w.r < SLAM.reach + 2);
    const w = this.waves[0];
    this.ring.material.opacity = w ? 0.85 * (1 - w.r / (SLAM.reach + 2)) : 0;
    if (w) { this.ring.position.copy(w.at).y += 0.06; this.ring.scale.set(w.r, 1, w.r); }
    if (w && Math.random() < 0.8) {
      const a = Math.random() * Math.PI * 2;
      this.powers.dustFx(_a.set(w.at.x + Math.cos(a) * w.r, w.at.y, w.at.z + Math.sin(a) * w.r), 1, 1.2);
    }
  }

  dispose() {
    this.endAction();
    for (const s of this.shards) s.mesh.removeFromParent();
    for (const o of [this.rig.root, this.line, this.ring, this.fx.points, this.handLight, this.hammer]) o.removeFromParent();
    this.powers.removeTarget(this.tg);
    this.physics.dynamics = this.physics.dynamics.filter((d) => d.body !== this.rb);
    if (!this.physics.freed) this.physics.world.removeRigidBody(this.rb);
  }
}

// the charge's line: bright down the middle, soft at the edges, fading out at its far end
function lineTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 256;
  const g = c.getContext('2d');
  const across = g.createLinearGradient(0, 0, 64, 0);
  across.addColorStop(0, 'rgba(255,255,255,0)'); across.addColorStop(0.5, 'rgba(255,255,255,1)'); across.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = across; g.fillRect(0, 0, 64, 256);
  g.globalCompositeOperation = 'destination-in';
  const along = g.createLinearGradient(0, 0, 0, 256);
  along.addColorStop(0, 'rgba(0,0,0,0)'); along.addColorStop(0.15, 'rgba(0,0,0,1)'); along.addColorStop(1, 'rgba(0,0,0,0.6)');
  g.fillStyle = along; g.fillRect(0, 0, 64, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _e = new THREE.Vector3(), _look = new THREE.Vector3();
const _q = new THREE.Quaternion(), _up = new THREE.Vector3(0, 1, 0), _Y = new THREE.Vector3(0, 1, 0);
