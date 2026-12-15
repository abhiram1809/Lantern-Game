import { knockActor } from '../characters/Impact.js';
import * as THREE from 'three';
import { RAPIER } from '../engine/Physics.js';
import { clamp, damp } from '../engine/Time.js';
import { Animator } from '../characters/Rig.js';
import { Locomotion } from '../characters/Mocap.js';
import { POSES, still } from '../characters/Poses.js';
import { createCharacter } from '../characters/Characters.js';
import { glowTexture } from '../fx/Textures.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const _a = V(0, 0, 0), _b = V(0, 0, 0), _c = V(0, 0, 0), _w = V(0, 0, 0);

// The Faceless Hunter from Saturn (the comics' Silver Age bounty hunter, one of those after Hal in Johns's "Wanted: Hal
// Jordan", Green Lantern vol. 4 #14-15; how he fights is ours). On foot, on the mocap, as the Thunderers walk; a
// gauntlet on his right forearm, and he steps: gone in a shimmer, there again beside Hal. A fight with him is block, then
// strike, and each of his two attacks shows itself first:
// - the net: the gauntlet comes up and its muzzle fills with light as it whines (`NET.tell`), then a net of light flies,
//   leading Hal. The shield stops it; raised just as it lands (a parry: RingPowers.guardHit) it's flung back and wraps
//   him, and he's wide open. It catches Hal and holds him where he is (`snare`), and burns.
// - the step: the air shimmers where he'll be, beside Hal or behind him (`STEP.tell`), before he's there, his baton
//   already swinging. Turn and guard: parried he's thrown open; blocked, he steps back out of reach.
// Between attacks his guard is up (`stance`): a blow is mostly turned (`LANDS`), and he answers it with a step, the
// likelier the more Hal throws. What opens him is the parry; his net's recovery is open to a lesser blow. At `yieldAt`
// of his health he's done: `onYield` (the chapter takes him off). Hal in his clothes (`civilian`) has only his feet:
// the nets come slower, and a net that holds him is the hunter walking up to collect (`onCaught`).
export const NET = { tell: 0.7, speed: 24, slow: 16, damage: 9, hold: 1.5, holdCivilian: 3.0, range: 30 };
export const STEP = { tell: 0.55, reach: 2.2, damage: 14, cool: 2.4 };
const HEALTH = 380, YIELD = 0.3, POISE = 55;
const LANDS = { exposed: 1.35, open: 0.6, turned: 0.18 };
const HEIGHT = 1.95, RADIUS = 0.45, WALK = 2.6, KEEP = [8, 14];

export class Hunter {
  // gltf: his model; scene: { scene, physics }; ground(x, z): the floor's height; centre and radius: the ground he
  // keeps to; blocks: [{ x, z, r }] to walk round
  constructor({ gltf, scene, physics, powers, player, audio, director, mocap, ground = () => 0, centre = V(0, 0, 0), radius = 60, blocks = [], health = HEALTH, yieldAt = YIELD }) {
    Object.assign(this, { scene, physics, powers, player, audio, director, mocap, ground, centre, radius, blocks, yieldAt });
    const rig = (this.rig = createCharacter(gltf, { roughMin: 0.45 }));
    this.pos = rig.root.position;
    this.yaw = 0;
    this.vel = V(0, 0, 0);
    scene.add(rig.root);
    this.anim = new Animator(rig);
    this.loco = new Locomotion(mocap);
    this.loco.scale = rig.hipsHeight / mocap.hipsHeight;
    this.anim.play(this.loco, 0);
    this.anim.look.maxYaw = 0.7;
    this.headAt = V(0, 0, 0);
    this.anim.lookAt(() => player.rig.bonePosition('head', this.headAt), 0.5);
    this.anim.feet.ground = ground;
    this.glow = glowTexture(undefined, 'rgba(255,255,255,0.3)');
    // the gauntlet's muzzle: a light at the back of his right hand that fills before a net
    this.muzzle = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glow, color: new THREE.Color(1.4, 1.1, 2.2), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
    this.muzzle.scale.setScalar(0.3);
    scene.add(this.muzzle);
    // where he'll step to: a column of shimmer on the ground
    this.shimmer = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 2.1, 20, 1, true).translate(0, 1.05, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 0.45, 0.9), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0, side: THREE.DoubleSide }));
    this.shimmer.visible = false;
    scene.add(this.shimmer);
    // the body: kinematic, in the dynamics list (the ring's impacts look for targets there)
    const world = physics.world;
    this.rb = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, HEIGHT / 2, 0));
    this.col = world.createCollider(RAPIER.ColliderDesc.capsule(HEIGHT / 2 - RADIUS, RADIUS), this.rb);
    this.dyn = { body: this.rb, mesh: new THREE.Object3D() };
    physics.dynamics.push(this.dyn);
    player.camIgnore?.add(this.col.handle);
    this.tg = { body: this.rb, collider: this.col, position: V(0, 0, 0), radius: RADIUS + 0.25, health, maxHealth: health, alive: true,
      hit: (a, p, d, k) => this.hit(a, p, d, k), openState: () => this.openState() };
    this.nets = [];
    this.state = 'idle'; // idle (out of the fight) · stalk · net · step · strike · reel · out
    this.t = 0;
    this.cool = 1.6;
    this.exposed = 0;
    this.stagger = 0;
    this.spam = 0; // how much Hal's been throwing lately: a guarded hunter steps round it
    this.poise = 0;
    this.orbit = Math.random() * 6.28;
    this.dir = Math.random() < 0.5 ? 1 : -1;
    this.civilian = false;
    this.collect = false; // (walking up to Hal held in a net, in his clothes)
    this.onYield = this.onCaught = this.onHurtHal = null;
    this.rh = V(0, 0, 0);
  }

  get position() { return this.pos; }
  get health() { return this.tg.health / this.tg.maxHealth; }
  get alive() { return this.tg.alive; }

  place(at, yaw) {
    this.pos.copy(at);
    this.pos.y = this.ground(at.x, at.z);
    this.yaw = yaw;
    this.rig.root.rotation.y = yaw;
    this.vel.set(0, 0, 0);
    this.rb.setTranslation({ x: at.x, y: this.pos.y + HEIGHT / 2, z: at.z }, true);
  }

  // into the fight (`civilian`: Hal in his clothes, with nothing to fight back with)
  engage({ civilian = false } = {}) {
    this.civilian = civilian;
    this.state = 'stalk';
    this.t = 0;
    this.cool = civilian ? 1.0 : 1.4;
    this.powers.addTarget(this.tg);
  }
  disengage() {
    this.state = 'idle';
    this.release();
    this.powers.removeTarget(this.tg);
  }

  // How a blow finds him now: thrown open by a parry or his net flung back (exposed), open in a net's recovery or
  // reeling (open), or guarded (turned).
  stance() {
    if (this.exposed > 0) return 'exposed';
    if (this.state === 'reel' || (this.state === 'net' && this.t > NET.tell)) return 'open';
    return 'turned';
  }
  openState() { const s = this.stance(); return s === 'exposed' ? 'exposed' : s === 'open' ? 'open' : null; }

  hit(amount, point, dir, kind = 'hit') {
    if (!this.tg.alive || this.state === 'idle' || this.state === 'out') return 0;
    const s = this.stance(), k = LANDS[s];
    this.spam = Math.min(4, this.spam + (kind === 'gatling' ? 0.08 : 0.7));
    const dealt = Math.min(this.tg.health, amount * k);
    this.tg.health -= dealt;
    const col = s === 'turned' ? [[1.4, 1.3, 2.2, 1], [0.3, 0.3, 0.6, 0]] : [[3, 2.4, 1.2, 1], [0.6, 0.3, 0.1, 0]];
    this.sparks(point ?? this.tg.position, s === 'turned' ? 6 : 14, col);
    if (s === 'turned') {
      // turned on his forearm; a heavy blow, or enough of them, and he answers with a step
      if (kind !== 'gatling' && Math.random() < 0.25 + this.spam * 0.15 && this.state === 'stalk' && this.cool < 1.2) this.beginStep(true);
    } else {
      this.poise += dealt;
      if (kind !== 'gatling' && (this.state !== 'net' || this.poise > POISE)) {
        this.release();
        this.state = 'reel';
        this.t = 0;
        this.stagger = kind === 'hammer' ? 0.8 : 0.5;
        if (dir) {
          const heavy = kind === 'hammer' || (kind === 'hook' && dir.y > .5);
          knockActor(this,dir,heavy ? 13 : kind === 'hook' ? 6 : 2,true);
          if (heavy) this.stagger = .85;
        }
      }
    }
    if (this.tg.health <= this.tg.maxHealth * this.yieldAt) this.yieldFight();
    return dealt;
  }

  expose(dur = 1.6) {
    this.release();
    this.exposed = dur;
    this.state = 'reel';
    this.t = 0;
    this.stagger = 0.7;
    this.poise = 0;
    this.audio.impact?.(0.6);
  }

  yieldFight() {
    if (this.state === 'out') return;
    this.release();
    this.state = 'out';
    this.t = 0;
    this.powers.removeTarget(this.tg);
    this.anim.play(still(POSES.kneel, 0.5), 0.3);
    this.onYield?.();
  }

  release() {
    this.anim.reach('R', null, { rate: 6 });
    this.muzzle.material.opacity = 0;
    this.shimmer.visible = false;
  }

  sparks(at, n, color) {
    this.powers.sparks.emit(n, (q, v) => { q[0] = at.x; q[1] = at.y; q[2] = at.z; v[0] = (Math.random() - 0.5) * 5; v[1] = Math.random() * 3.5; v[2] = (Math.random() - 0.5) * 5; }, { life: 0.5, size: [0.06, 0], color });
  }

  // a point in his own frame (x his left, y up, z ahead, metres), in the world
  local(x, y, z, out) {
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    return out.set(this.pos.x + c * x + s * z, this.pos.y + y, this.pos.z - s * x + c * z);
  }

  face(yaw, dt, rate = 6) {
    this.yaw = wrap(this.yaw + clamp(wrap(yaw - this.yaw), -rate * dt, rate * dt));
    this.rig.root.rotation.y = this.yaw;
  }

  keep(p) {
    const c = this.centre, dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), lim = this.radius - 2;
    if (d > lim) { p.x = c.x + (dx / d) * lim; p.z = c.z + (dz / d) * lim; }
    for (const b of this.blocks) {
      const bx = p.x - b.x, bz = p.z - b.z, bd = Math.hypot(bx, bz);
      if (bd < b.r + RADIUS) { p.x = b.x + (bx / (bd || 1)) * (b.r + RADIUS); p.z = b.z + (bz / (bd || 1)) * (b.r + RADIUS); }
    }
  }

  // ------------------------------------------------------------------------------------ the fight
  update(dt) {
    if (dt <= 0) return;
    this.t += dt;
    this.exposed = Math.max(0, this.exposed - dt);
    this.stagger = Math.max(0, this.stagger - dt);
    this.spam = Math.max(0, this.spam - dt * 0.8);
    this.cool -= dt;
    const hal = this.player.position, me = this.pos;
    const d = Math.hypot(hal.x - me.x, hal.z - me.z), toHal = Math.atan2(hal.x - me.x, hal.z - me.z);
    const want = _w.set(0, 0, 0);
    if (this.state === 'stalk' && this.collect) {
      // Hal in his clothes held in a net: straight to him, to collect
      want.set(hal.x - me.x, 0, hal.z - me.z);
      if (want.length() > 0.9) want.setLength(WALK * 1.5); else want.set(0, 0, 0);
    } else if (this.state === 'stalk') {
      // at his range, side-stepping round Hal, closing if he's far
      this.orbit += this.dir * dt * 0.35;
      if (Math.random() < dt * 0.12) this.dir *= -1;
      const r = clamp(d, KEEP[0], KEEP[1]), gx = hal.x - Math.sin(toHal + this.orbit * 0.25) * r, gz = hal.z - Math.cos(toHal + this.orbit * 0.25) * r;
      want.set(gx - me.x, 0, gz - me.z);
      if (want.length() > 0.6) want.setLength(Math.min(WALK, want.length())); else want.set(0, 0, 0);
      if (this.cool <= 0) {
        // the step, close or not; the net from range
        const step = !this.civilian && (d < 6 ? 0.6 : 0.3);
        if (step && Math.random() < step) this.beginStep(false);
        else if (d < NET.range) this.beginNet();
      }
    } else if (this.state === 'net') {
      // the gauntlet up at him and the muzzle filling (the tell), the net, the arm down
      this.anim.reach('R', () => this.local(-0.2, 1.48, 0.55, this.rh), { pole: V(-0.8, -0.5, -0.2), rate: 8 });
      const m = this.muzzle;
      this.rig.bonePosition('hand_R', m.position);
      const k = Math.min(1, this.t / NET.tell);
      m.material.opacity = this.t < NET.tell ? 0.3 + 0.7 * k : Math.max(0, 1 - (this.t - NET.tell) * 4);
      m.scale.setScalar(0.18 + 0.4 * k);
      if (!this.fired && this.t > NET.tell) { this.fired = true; this.fireNet(m.position.clone()); }
      if (this.t > NET.tell + 0.55) { this.release(); this.state = 'stalk'; this.cool = (this.civilian ? 2.2 : 1.6) + Math.random() * 1.2; }
    } else if (this.state === 'step') {
      // the shimmer where he'll be, beside or behind Hal; then he's there
      const sh = this.shimmer;
      sh.visible = true;
      sh.position.copy(this.stepTo);
      sh.material.opacity = 0.18 + 0.25 * Math.sin(this.t * 40) ** 2;
      this.rig.u.uDissolveOn.value = 1; this.rig.u.uDissolveSign.value = 1; this.rig.u.uDissolve.value = -0.1 + Math.min(1, this.t / STEP.tell) * 1.2;
      if (this.t > STEP.tell) {
        sh.visible = false;
        this.place(this.stepTo, Math.atan2(hal.x - this.stepTo.x, hal.z - this.stepTo.z));
        this.rig.u.uDissolve.value = -0.1; this.rig.u.uDissolveOn.value = 0;
        this.sparks(V(me.x, me.y + 1.1, me.z), 20, [[1.6, 1.4, 2.6, 1], [0.3, 0.3, 0.7, 0]]);
        this.audio.whoosh?.(0.5, 0.9);
        this.state = this.stepAway ? 'stalk' : 'strike';
        this.t = 0;
        this.struck = false;
        if (this.stepAway) this.cool = 0.9;
      }
    } else if (this.state === 'strike') {
      // the baton across, from his right: guard it
      this.anim.reach('R', () => this.local(this.t < 0.16 ? -0.45 : 0.35, this.t < 0.16 ? 1.7 : 1.15, this.t < 0.16 ? 0.15 : 0.75, this.rh), { pole: V(-0.8, -0.2, -0.3), rate: this.t < 0.16 ? 14 : 24 });
      if (!this.struck && this.t > 0.22) {
        this.struck = true;
        const at = this.local(0, 1.2, 1.1, V(0, 0, 0));
        if (Math.hypot(hal.x - at.x, hal.z - at.z) < STEP.reach && Math.abs(hal.y - me.y) < 2) {
          const g = this.powers.guardHit(at.clone(), at);
          if (g === 'parry') this.expose(1.6);
          else if (g) { this.audio.impact?.(0.4); this.beginStep(true); }
          else { this.powers.damage(STEP.damage, at, 'hit', 10); this.onHurtHal?.(); }
        } else this.audio.whoosh?.(0.4, 0.7);
      }
      if (this.state === 'strike' && this.t > 0.6) { this.release(); this.state = 'stalk'; this.cool = STEP.cool + Math.random(); }
    } else if (this.state === 'reel') {
      if (this.t > Math.max(0.5, this.exposed > 0 ? this.exposed : 0.6) && this.stagger <= 0) { this.state = 'stalk'; this.cool = Math.max(this.cool, 0.8); }
    }
    // move: toward what he wants, carried by any blow, along the ground
    if (this.state !== 'out' && this.state !== 'idle') {
      this.vel.lerp(want, Math.min(1, dt * (this.stagger > 0 ? 1.5 : 6)));
      me.addScaledVector(this.vel, dt);
      this.keep(me);
      me.y = this.ground(me.x, me.z);
      this.loco.speed = Math.hypot(this.vel.x, this.vel.z);
      this.face(toHal, dt, this.state === 'strike' ? 3 : 6);
    } else this.loco.speed = damp(this.loco.speed, 0, 6, dt);
    this.tg.position.set(me.x, me.y + HEIGHT * 0.55, me.z);
    this.rb.setNextKinematicTranslation({ x: me.x, y: me.y + HEIGHT / 2, z: me.z });
    this.anim.update(dt);
    this.updateNets(dt);
  }

  beginNet() {
    this.state = 'net';
    this.t = 0;
    this.fired = false;
    this.audio.riser?.(NET.tell, 0.12);
  }

  // a step: to his side of Hal or behind him for a strike, or (`away`) back out of reach of a blow
  beginStep(away) {
    const hal = this.player.position, me = this.pos;
    const a = Math.atan2(me.x - hal.x, me.z - hal.z) + (away ? (Math.random() - 0.5) * 1.6 : Math.PI * (0.55 + Math.random() * 0.5) * (Math.random() < 0.5 ? 1 : -1));
    const r = away ? KEEP[0] + 2 : 1.6;
    this.stepTo = V(hal.x + Math.sin(a) * r, 0, hal.z + Math.cos(a) * r);
    this.keep(this.stepTo);
    this.stepTo.y = this.ground(this.stepTo.x, this.stepTo.z);
    this.stepAway = away;
    this.release();
    this.state = 'step';
    this.t = 0;
    this.audio.riser?.(STEP.tell, 0.08);
  }

  // A net of light out of the gauntlet, leading where Hal will be.
  fireNet(from) {
    const hal = this.player.position, aim = _a.set(hal.x, hal.y + 1.1, hal.z);
    const speed = this.civilian ? NET.slow : NET.speed, t = from.distanceTo(aim) / speed, pv = this.player.vel;
    if (pv) aim.addScaledVector(pv, Math.min(0.8, t) * (this.civilian ? 0.45 : 0.7));
    const g = new THREE.Group();
    const web = new THREE.Mesh(netGeometry(), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.1, 0.95, 1.9), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.85, side: THREE.DoubleSide }));
    const core = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glow, color: new THREE.Color(1.2, 1.0, 2.0), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.8 }));
    core.scale.setScalar(0.9);
    g.add(web, core);
    g.position.copy(from);
    this.scene.add(g);
    const vel = aim.sub(from).normalize().multiplyScalar(speed);
    g.lookAt(g.position.clone().add(vel));
    this.nets.push({ g, web, vel, life: 3, open: 0, back: false });
    this.audio.whoosh?.(0.4, 1.2);
  }

  updateNets(dt) {
    const hal = this.player.position, chest = _b.set(hal.x, hal.y + 1.1, hal.z);
    for (const n of this.nets) {
      const p = n.g.position;
      // it opens as it flies: a closed bundle at the gauntlet, a metre and a half across by the time it's there
      n.open = Math.min(1, n.open + dt * 3);
      n.web.scale.setScalar(0.25 + 0.75 * n.open);
      n.web.rotation.z += dt * 2.5;
      if (n.back) {
        _a.copy(this.tg.position).sub(p).normalize().multiplyScalar(n.vel.length());
        n.vel.lerp(_a, Math.min(1, dt * 6));
      }
      p.addScaledVector(n.vel, dt);
      n.g.lookAt(_c.copy(p).add(n.vel));
      n.life -= dt;
      if (n.back) {
        if (this.tg.alive && p.distanceTo(this.tg.position) < RADIUS + 0.6) {
          // his own net round him: wide open
          this.powers.dealDamage(this.tg, NET.damage * 2, p.clone(), n.vel.clone().normalize(), 'spike');
          this.expose(2.2);
          n.life = 0;
        }
      } else if (p.distanceTo(chest) < 0.85) {
        const g = this.civilian ? null : this.powers.guardHit(p.clone(), p.clone());
        if (g === 'parry') { n.back = true; n.vel.negate(); n.life = 2; continue; }
        if (!g) {
          if (!this.civilian) this.powers.damage(NET.damage, p.clone());
          this.snare?.(this.civilian ? NET.holdCivilian : NET.hold, this.civilian);
          this.onHurtHal?.();
        }
        n.life = 0;
      }
      if (p.y < this.ground(p.x, p.z) + 0.05) n.life = 0;
      if (n.life <= 0) { this.sparks(p, 12, [[1.6, 1.4, 2.6, 1], [0.3, 0.3, 0.6, 0]]); n.g.removeFromParent(); n.web.geometry.dispose(); }
    }
    this.nets = this.nets.filter((n) => n.life > 0);
  }

  dispose() {
    this.disengage();
    for (const n of this.nets) n.g.removeFromParent();
    this.nets = [];
    this.rig.root.removeFromParent();
    this.muzzle.removeFromParent();
    this.shimmer.removeFromParent();
    const i = this.physics.dynamics.indexOf(this.dyn);
    if (i >= 0) this.physics.dynamics.splice(i, 1);
    this.physics.world.removeRigidBody(this.rb);
  }
}

// The net: a ring and six spokes with two rings of mesh between, flat in its own xy plane (it flies along z).
let NET_GEO = null;
export function netGeometry() {
  if (NET_GEO) return NET_GEO.clone();
  const pts = [], R = 0.75;
  const ring = (r, n) => { for (let i = 0; i < n; i++) { const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2; pts.push(V(Math.cos(a0) * r, Math.sin(a0) * r, 0), V(Math.cos(a1) * r, Math.sin(a1) * r, 0)); } };
  ring(R, 24); ring(R * 0.62, 18); ring(R * 0.3, 12);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; pts.push(V(0, 0, 0), V(Math.cos(a) * R, Math.sin(a) * R, 0)); }
  // the lines as thin quads, so the net has a width at a distance
  const pos = [], w = 0.022;
  for (let i = 0; i < pts.length; i += 2) {
    const a = pts[i], b = pts[i + 1], d = _a.copy(b).sub(a).normalize(), n = V(-d.y, d.x, 0).multiplyScalar(w);
    pos.push(a.x - n.x, a.y - n.y, 0, b.x - n.x, b.y - n.y, 0, b.x + n.x, b.y + n.y, 0, a.x - n.x, a.y - n.y, 0, b.x + n.x, b.y + n.y, 0, a.x + n.x, a.y + n.y, 0);
  }
  NET_GEO = new THREE.BufferGeometry();
  NET_GEO.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return NET_GEO.clone();
}
