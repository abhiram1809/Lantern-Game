import { react, knockActor } from '../characters/Impact.js';
import * as THREE from 'three';
import { RAPIER } from '../engine/Physics.js';
import { damp, clamp } from '../engine/Time.js';
import { Animator } from '../characters/Rig.js';
import { flight } from '../characters/Poses.js';
import { constructMesh, fearLight } from '../powers/Constructs.js';
import { Particles } from '../fx/Particles.js';
import { STYLES, styleFor, ENEMY, enemyStyleFor, thinkWill, tickWill, warnWill, hurtWill, guardWill, pickMove } from './Styles.js';

// The siege of Oa's air battle (Part Eight, `siege`): the Sinestro Corps' rank and file, and the Green Lanterns
// holding the battery's crown beside Hal.
//
// Theirs, each with a tell before it strikes, at most two attacking at once (`TOKENS`):
// - fighter: circles Hal at its range. A bolt: the ring arm comes up and its light gathers (0.55 s), then three bolts
//   at where he'll be; the shield stops them, and parried they fly back into the one who threw them. A lance: a
//   spear of yellow light forms in the ring hand (0.75 s), then a dash through him; a parry throws the lancer wide
//   open (`EXPOSE`), a block knocks him away.
// - wrecker: flies to its tower and chains its column with a construct chain from the ring, leaning back on it: a
//   chained tower loses its integrity (`CHAIN.drain` a second for each). Any hit breaks the chain and turns the
//   wrecker on Hal for a while; then it goes back to its tower.
// Beaten (none of them killed: Lanterns don't), a cage of green light closes round them and carries them off to
// the sciencells. Hit, they reel (a hook breaks off a tell); the gatling's stream mostly breaks on their light.
//
// Ours (`ally`): Kilowog, Katma and the rookies posted on the towers, hovering at their posts and firing at the
// Sinestro Corps round their tower, wreckers first. Their bolts sting (a chance to break a chain), not more: the
// towers need Hal.
//
// The Red Lanterns (Part Nine, `convoy`: `side` 'rage'), who come at everyone: no bolts and no constructs, their rings'
// rage only. Each attack has its tell, and at most two at once as theirs do:
// - spew: the head goes back and the light gathers in the mouth (0.75 s), then their blood, boiling out of them in a
//   burning stream that follows where he goes. No shield stops it: it burns through (the shield only takes a little
//   off). The answer is to move: out of the stream's line, behind a rock, over it.
// - claw: arms drawn back and a scream (0.6 s), then a dash through him with their hands lit; blocked, they're thrown
//   off the shield; parried, wide open.
// - burner: to the post (the convoy's cage) and its blood onto it, which eats the light (`SPEW.drain` a second); hit,
//   it turns on Hal a while, and back.
// Beaten, the green cage that closes round them burns away in their blood, and they go off into the dark.
//
// Larfleeze's Orange Lanterns (Part Nine, `vega`: `side` 'avarice'): light in the shape of the ones he's consumed (figures
// of light, Characters.js `createLightFigure` in orange). The orange light eats green light (the comics', Agent Orange):
// a construct's blow on one of them is swallowed (`eat`: no damage, and it's fed by it) unless the blue ring has stilled
// it (`stilled`: the story's hope, story/Orange.js, sets it on those near Hal; stilled it hangs there, its hunger gone)
// or a parry has opened it (`exposed`: ours, so "block, and then attack" holds without the blue). Theirs, with its tell
// as the others':
// - grab: arms out and its light gathering at its hands (0.7 s), then a rush at him; blocked, thrown off; parried, wide
//   open (blows land, and harder); if it reaches him it hangs on him and drinks the ring's light (`GRAB.drain` %/s) until the shield shoves it off
//   or it's had its fill.
// Beaten, its light comes apart and goes back to the dark.
//
// The Black Lanterns (Part Ten: `side` 'death'): the dead, raised by black rings. A light alone can't keep one down (the
// comics': only the white light, or two of the emotional spectrum's lights together, end them): beaten by one light it comes
// apart (`apart`) and its ring pulls it back together a few seconds later; hit by one light and then by another within
// `DEAD.window` (`lightHit`: each blow says whose light it is, Hal's green, an ally's bolt its own) its ring is torn off
// and the body falls still (`finish`). A blow while it's apart scatters it longer. Theirs, with tells as the others':
// - heart: arms out and the black gathering at its hands (0.7 s), then a rush at him; blocked, thrown off; parried, wide
//   open; if it reaches him it hangs on him with its hand in his chest (`DEAD.heartDps`) until the shield shoves it off.
// - bolt: the fighters' three bolts, in their black.
//
// Each of theirs is a dynamic capsule in the scene's dynamics (where the ring's impacts look for targets) steered by
// a damped spring toward where its mind wants it (Sinestro's flight, enemies/Sinestro.js), so blows knock it about.
//
// Who fights whom (the user, 2026-12-11: "do not make it so that everyone follows Hal... not all of them should target
// Hal Jordan"): each fighter has a foe of its own (`foe`), Hal (`C.hal`) or another of them, and a battle's members can be
// given one (`target`: 'player', an id, a name, a kind, a member, or a function that gives one), or one to leave alone
// (`avoid`). Otherwise theirs share themselves out: more than half on Hal (`share`), never all of them while ours are in
// it, the rest each on one of ours, the one fewest are on; hit by one of ours, one may turn on it. Ours fight on their
// own (enemies/Styles.js): each its own foe, its own way of fighting (`style`), its own guard and its own health (beaten,
// it falls back and comes again: ours aren't killed). At most two of theirs attack Hal at once (`TOKENS`), one each of ours.
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const _a = V(0, 0, 0), _b = V(0, 0, 0), _c = V(0, 0, 0), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _s = V(1, 1, 1);
const _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _X = V(1, 0, 0), _Z = V(0, 0, 1), _Y = V(0, 1, 0), _ZERO = V(0, 0, 0);
// (how near a line from a to b passes a point)
const _sd = V(0, 0, 0);
function segDist(a, b, p) { _sd.subVectors(b, a); const l2 = _sd.lengthSq(); const t = l2 > 1e-9 ? clamp(_a.subVectors(p, a).dot(_sd) / l2, 0, 1) : 0; return _a.copy(a).addScaledVector(_sd, t).distanceTo(p); }

export const HEALTH = { fighter: 110, wrecker: 90, red: 140, burner: 120, orange: 130, dead: 100 };
const BOLT = { speed: 30, damage: 5, tell: 0.55, shots: 3, gap: 0.16, life: 3, back: 14 };
const LANCE = { tell: 0.75, damage: 14, speed: 26, reach: 2.3, time: 1.1 };
export const CHAIN = { drain: 1 / 70, link: 0.62 };
const EXPOSE = 1.8, TOKENS = 2, SHARE = 0.66, RETARGET = [6, 10];
export const SPEW = { tell: 0.85, time: 1.25, reach: 15, width: 1.2, dps: 20, turn: 0.85, drain: 1 / 32, through: 0.8, speed: 24 };
const CLAW = { tell: 0.6, damage: 13, speed: 25, reach: 2.0, time: 1.0 };
export const GRAB = { tell: 0.7, speed: 22, reach: 2.3, feed: 1.4, drain: 6, dps: 8 };
const ALLY = { every: [1.6, 2.6], speed: 34, miss: 0.25, breaks: 0.45 };
export const DEAD = { window: 3.5, apart: 4.2, apartMax: 7, scatter: 0.9, rebuild: 1.5, regrow: 0.75, heartDps: 12, feed: 1.6, speed: 16, tear: 1 / 130, hold: 14 };
const FEAR = new THREE.Color(2.6, 1.7, 0.25), WILL = new THREE.Color(0.35, 2.8, 1.1), LOVE = new THREE.Color(2.0, 0.5, 2.8), DARK = new THREE.Color(0.018, 0.016, 0.026), INDIGO = new THREE.Color(0.85, 0.55, 3.2);
// each light's bolts (an ally's `bolt` names its light: 'will', 'love', 'indigo' (Part Ten's Indigo-1, from her staff), ...;
// 'death' the Black Lanterns' own, drawn dark)
const BOLT_COL = { fear: FEAR, will: WILL, love: LOVE, indigo: INDIGO, death: DARK };
const SPARK = { fear: [[3.5, 2.2, 0.4, 1], [1.5, 0.5, 0.05, 0]], will: [[0.8, 3.5, 1.4, 1], [0.1, 1.2, 0.4, 0]], love: [[2.8, 0.8, 3.4, 1], [0.9, 0.1, 1.2, 0]], indigo: [[1.4, 0.9, 4.0, 1], [0.3, 0.15, 1.2, 0]], rage: [[3.6, 0.45, 0.15, 1], [1.2, 0.04, 0.02, 0]], avarice: [[3.6, 1.6, 0.3, 1], [1.2, 0.35, 0.02, 0]], death: [[0.9, 0.85, 1.35, 1], [0.05, 0.04, 0.09, 0]] };
// (the Black Lanterns' smoke and ash: dark, drawn over, not added)
const ASH = [[0.03, 0.028, 0.04, 0.7], [0.01, 0.01, 0.014, 0]], TORN = [[1.4, 1.35, 1.9, 1], [0.2, 0.15, 0.35, 0]];
const EATEN = [[0.6, 2.6, 1.0, 1], [2.4, 1.1, 0.12, 0]], FED = [[0.5, 2.4, 0.9, 1], [1.8, 0.7, 0.06, 0]];
// (the blood's stream: a dense core of droplets, and flame puffing off it near the mouth)
const BLOOD = [[2.4, 0.14, 0.04, 1], [0.5, 0.01, 0.005, 0]], FLAME = [[2.0, 0.3, 0.06, 0.8], [0.25, 0.01, 0.005, 0]];

class Member {
  // rig: a made figure (its ring on its right hand already); side 'fear' (theirs) or 'will' (ours)
  // (`anim`: an animator the story already runs, not updated here; `fly`: the flight pose's generator, `flight` by
  // default; `bolt`: whose light its bolts are, 'will' or 'love')
  constructor(C, { rig, ring = null, side, kind, at, tower = null, damage = 5, name = null, anim = null, fly = flight, bolt = side, id = null, style = null, target = null, avoid = null }) {
    Object.assign(this, { C, rig, ring, side, kind, tower, damage, name, bolt });
    // (who it is, how it fights, who it's after: `target` the story's choice for it, `avoid` one it leaves alone)
    this.id = id ?? name ?? `${side}:${kind}:${C.members.length}`;
    this.targetArg = target;
    this.avoid = avoid;
    this.foe = null;
    this.retargetT = 0;
    this.setStyle(style);
    const hips = (this.hips = rig.hipsHeight * rig.root.scale.y);
    this.holder = new THREE.Group();
    this.pivot = new THREE.Group();
    this.holder.add(this.pivot);
    this.pivot.position.y = hips;
    this.pivot.add(rig.root);
    rig.root.position.set(0, -hips, 0);
    C.scene.add(this.holder);
    this.extAnim = !!anim;
    this.anim = anim ?? new Animator(rig);
    this.flyState = { k: 0 };
    this.flyGen = fly;
    this.anim.play(fly(this.flyState), 0);
    this.anim.look.maxYaw = 0.7;
    this.pos = this.holder.position.copy(at);
    this.vel = V(0, 0, 0);
    this.goal = at.clone();
    this.yaw = 0; this.pitch = 0; this.roll = 0;
    this.state = 'arrive';
    this.t = 0;
    this.cool = 1.2 + Math.random() * 2;
    this.stagger = 0;
    this.exposed = 0;
    this.orbit = Math.random() * Math.PI * 2;
    this.orbitDir = Math.random() < 0.5 ? 1 : -1;
    this.range = 11 + Math.random() * 6;
    this.alt = (Math.random() - 0.35) * 7;
    this.action = null;
    this.chainK = 0;
    this.stilled = 0; // (the blue ring's hope on it: its hunger gone, a while)
    this.fed = 0;
    this.alive = true;
    this.mode = 'fight'; // (or 'hold': the story places it)
    this.seed = Math.random() * 100;
    this.hand = V(0, 0, 0);
    this.aimPt = V(0, 0, 0);
    this.animAcc = 0;
    if (this.enemy) {
      const world = C.physics.world;
      this.rb = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(at.x, at.y + hips, at.z).setGravityScale(0).setLinearDamping(1.2).lockRotations().setCcdEnabled(true));
      this.col = world.createCollider(RAPIER.ColliderDesc.capsule(0.55, 0.36).setDensity(160).setRestitution(0.2), this.rb);
      this.dyn = { body: this.rb, mesh: new THREE.Object3D() };
      C.physics.dynamics.push(this.dyn);
      const health = HEALTH[kind];
      this.tg = { body: this.rb, collider: this.col, position: V(0, 0, 0), radius: 0.55, health, maxHealth: health, alive: true, hit: (a, p, d, k) => this.hit(a, p, d, k) };
      C.powers.addTarget(this.tg);
    }
  }

  // theirs (the Sinestro Corps or the Reds), not ours
  get enemy() { return this.side === 'fear' || this.side === 'rage' || this.side === 'avarice' || this.side === 'death'; }

  // how it fights: ours a style of Styles.js (by name, its kind's, or a rookie's), with the health that goes with it; theirs a
  // way of choosing its moves (the dead's kinds, and the leaders': Abin Sur, Arin, Amon, Laira)
  setStyle(style) {
    if (this.enemy) { this.style = style ?? enemyStyleFor(this); this.es = ENEMY[this.style] ?? null; return this; }
    this.style = style ?? styleFor(this.kind);
    this.st = STYLES[this.style] ?? STYLES.gunner;
    this.maxHp = this.st.hp; this.hp ??= this.maxHp;
    this.guardT = 0; this.reel = 0; this.cd = {};
    return this;
  }

  // the chest of whoever its action's at (or its foe): where it aims
  foeChest(out = (this._fc ??= V(0, 0, 0))) { return this.C.chestOf(this.action?.foe ?? this.foe ?? this.C.hal, out); }

  // set somewhere by the story (and its body with it)
  place(p, yaw = this.yaw) {
    this.pos.copy(p);
    this.yaw = yaw;
    this.holder.rotation.set(0, yaw, 0);
    this.rb?.setTranslation({ x: p.x, y: p.y + this.hips, z: p.z }, true);
    this.rb?.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.vel.set(0, 0, 0);
    this.goal.copy(p);
  }

  // its ring's place in the world (the ring hand if there's no ring to find)
  ringAt(out) {
    if (this.ring) return this.ring.getWorldPosition(out);
    return this.rig.bonePosition('hand_R', out);
  }

  // where its mind wants it, a spring toward there, the body pitched into its flight and rolled into its turns
  fly(dt, look) {
    const C = this.C;
    if (this.rb) {
      const p = this.rb.translation();
      this.pos.set(p.x, p.y - this.hips, p.z);
    }
    C.keep(this.goal, this);
    const lv = this.rb ? this.rb.linvel() : this.vel;
    const dash = this.action?.dash || this.dashing; // (`dashing`: one of ours, Styles.js)
    _a.subVectors(this.goal, this.pos).multiplyScalar(dash ? 5 : 1.8);
    const maxV = dash ? (this.side === 'rage' ? CLAW.speed : this.side === 'avarice' || this.side === 'death' ? GRAB.speed : LANCE.speed) : this.side === 'rage' ? 18 : this.side === 'avarice' ? (this.stilled > 0 ? 3 : 15) : this.side === 'death' ? DEAD.speed : 14;
    if (_a.length() > maxV) _a.setLength(maxV);
    // apart from the others
    for (const o of C.members) {
      if (o === this || !o.alive || o.mode === 'hold') continue;
      _b.subVectors(this.pos, o.pos);
      const d = _b.length();
      if (d < 3.2 && d > 1e-3) _a.addScaledVector(_b.divideScalar(d), (3.2 - d) * 3);
    }
    const grip = this.stagger > 0 ? 1.0 : dash ? 12 : 3.5;
    this.vel.set(lv.x, lv.y, lv.z).lerp(_a, Math.min(1, grip * dt));
    if (this.rb) this.rb.setLinvel({ x: this.vel.x, y: this.vel.y, z: this.vel.z }, true);
    else this.pos.addScaledVector(this.vel, dt);
    // facing what it looks at; leaning into the flight, rocked back while it reels
    const want = Math.atan2(look.x - this.pos.x, look.z - this.pos.z);
    this.yaw = wrap(this.yaw + clamp(wrap(want - this.yaw), -5 * dt, 5 * dt));
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    const fwd = this.vel.x * sy + this.vel.z * cy, side = -this.vel.x * cy + this.vel.z * sy;
    const lean = this.state === 'chain' ? -0.35 * this.chainK : this.action?.kind === 'spew' ? (this.action.phase === 'tell' ? -0.4 * Math.min(1, this.action.t / SPEW.tell) : 0.15) : 0;
    const hunch = this.side === 'rage' ? 0.3 * (1 - this.flyState.k) : 0; // (a Red hangs there hunched over itself)
    this.pitch = damp(this.pitch, clamp(0.05 + fwd * 0.045, -0.3, 0.9) - Math.min(this.stagger, 0.9) * 0.5 + lean + hunch, 5, dt);
    this.roll = damp(this.roll, clamp(side * 0.03, -0.45, 0.45), 5, dt);
    this.holder.rotation.set(0, this.yaw, 0);
    this.pivot.quaternion.copy(_qa.setFromAxisAngle(_Z, this.roll)).multiply(_qb.setFromAxisAngle(_X, this.pitch));
    this.flyState.k = damp(this.flyState.k, clamp((this.vel.length() - 3) / 10, 0, 1) * 0.75, 4, dt);
  }

  // the ring arm out at a point (or down)
  // (the IK's target function keeps its own point and vector: the arm eases out after `pointing` is cleared)
  point(at) {
    if (!at) { this.anim.reach('R', null, { rate: 6 }); this.pointing = null; return; }
    this.pointing = at;
    const sh = V(0, 0, 0), out = V(0, 0, 0);
    this.anim.reach('R', () => { this.rig.bonePosition('upperArm_R', sh); return out.copy(typeof at === 'function' ? at() : at).sub(sh).normalize().multiplyScalar(0.58).add(sh); }, { pole: V(-0.6, -0.7, -0.3), rate: 9 });
  }

  hit(amount, point, dir, kind) {
    if (!this.alive) return 0;
    this.lastBy = this.C.hal;
    // (the dead: whose light this is; two lights end it, one alone takes it apart, and apart it's only scattered further)
    if (this.side === 'death') {
      if (this.lightHit(kind === 'indigo' ? 'indigo' : this.C.halLight?.(kind) ?? 'will', point)) return amount;
      if (this.state === 'apart') { this.scatter(point); return 0; }
    }
    // (the orange light eats green light: only stilled by the blue ring, or opened by a parry, does a blow land)
    if (this.side === 'avarice' && this.stilled <= 0 && this.exposed <= 0) return this.eat(amount, point, kind);
    this.C.turnOn(this, this.C.hal);
    let k = this.exposed > 0 ? 1.6 : 1;
    if (kind === 'gatling') k *= 0.4; // (the small stuff breaks on their own light)
    const dealt = amount * k;
    if (dir && dealt > 0 && kind !== 'gatling') react(this.anim,dir,kind === 'hammer' || dir.y > .6 ? 15 : kind === 'hook' ? 9 : 5);
    this.tg.health -= dealt;
    this.flash = 0.15;
    this.stagger = Math.max(this.stagger, kind === 'gatling' ? 0.06 : 0.6);
    this.breakChain();
    // a blow (not the gun's) breaks off a tell
    if (kind !== 'gatling' && this.action && this.action.phase === 'tell') this.endAction(1.0);
    this.C.sparks.emit(10, (q, v) => { q[0] = point.x; q[1] = point.y; q[2] = point.z; v[0] = (Math.random() - 0.5) * 5; v[1] = Math.random() * 3; v[2] = (Math.random() - 0.5) * 5; }, { life: 0.4, size: [0.06, 0], color: SPARK[this.side] ?? SPARK.fear });
    if (this.tg.health <= 0) { if (this.side === 'death') this.apart(dir); else this.beaten(dir); }
    return dealt;
  }

  // ---- the dead: a blow of `light` on it. Another light within the window of the last ends it (its ring torn off: true).
  // (`amount`: one of ours' light takes hold of it only once so much of it's on it in the window, `DEAD.hold`: a few bolts,
  // or one heavy blow; Hal's at once. With ours fighting their own way, six lights at once ended the street's sixteen in
  // nineteen seconds of its sixty)
  takesHold(light, amount = Infinity) {
    if (!(amount < Infinity)) return true;
    const now = this.C.engine.time, h = (this.held ??= {});
    const e = h[light] && now - h[light].t < DEAD.window ? h[light] : (h[light] = { sum: 0, t: now });
    e.sum += amount;
    e.t = now;
    if (e.sum < (this.hold ?? this.C.holdFor())) return false; // (`hold`: a leader's own, lower: its pairs are many already)
    e.sum = 0;
    return true;
  }
  lightHit(light, point, amount = Infinity) {
    if (!this.takesHold(light, amount)) return false;
    const now = this.C.engine.time, m = this.mark;
    if (m && m.light !== light && now - m.t < DEAD.window) { this.finish(point); return true; }
    this.mark = { light, t: now };
    this.C.onMarked?.(this, light);
    return false;
  }

  // beaten by one light: it comes apart where it is, its ring hanging in the black, and pulls itself back together
  apart(dir) {
    const C = this.C;
    this.endAction(DEAD.apart + 1);
    this.state = 'apart';
    this.apartT = DEAD.apart;
    this.rebuildT = 0;
    this.tg.health = 1; // (still a target: a second light can still end it)
    this.stagger = DEAD.apart;
    this.vel.copy(dir ?? _a.set(0, 0, 0)).multiplyScalar(3);
    const u = this.rig.u;
    u.uDissolveOn.value = 1; u.uDissolveSign.value = 1; u.uEdgeColor.value.setRGB(0.5, 0.45, 0.8);
    this.ashBurst(60, 4);
    C.audio.dissolve?.();
    C.onApart?.(this);
  }

  // a blow on it while it's apart: the pieces thrown about, and longer before they come back
  scatter(point) {
    this.apartT = Math.min(DEAD.apartMax, this.apartT + DEAD.scatter);
    this.rebuildT = 0;
    this.ashBurst(24, 6, point);
  }

  ashBurst(n, speed, at = null) {
    const p = at ?? _c.copy(this.pos).setY(this.pos.y + this.hips);
    const x = p.x, y = p.y, z = p.z;
    this.C.ash.emit(n, (q, v) => { q[0] = x + (Math.random() - 0.5) * 0.7; q[1] = y + (Math.random() - 0.5) * 1.6; q[2] = z + (Math.random() - 0.5) * 0.7; v[0] = (Math.random() - 0.5) * speed; v[1] = (Math.random() - 0.3) * speed; v[2] = (Math.random() - 0.5) * speed; }, { life: 1.1, size: [0.2, 0.55], color: ASH });
  }

  // apart: hanging there in its black, then put back together from its ring out
  updateApart(dt) {
    const u = this.rig.u;
    this.goal.copy(this.pos);
    this.vel.multiplyScalar(Math.max(0, 1 - dt * 2.5));
    if (this.rb) this.rb.setLinvel({ x: this.vel.x, y: this.vel.y, z: this.vel.z }, true);
    const p = this.rb?.translation();
    if (p) this.pos.set(p.x, p.y - this.hips, p.z);
    this.tg.position.set(this.pos.x, this.pos.y + this.hips + 0.2, this.pos.z);
    this.apartT -= dt;
    if (this.apartT > 0) {
      u.uDissolve.value = damp(u.uDissolve.value, 1.15, 6, dt);
      if (Math.random() < dt * 14) this.ashBurst(2, 1.2);
    } else {
      this.rebuildT += dt;
      const k = Math.min(1, this.rebuildT / DEAD.rebuild);
      u.uDissolveSign.value = -1; u.uDissolve.value = -0.1 + 1.25 * k; // (back from the feet up, as it went)
      if (Math.random() < dt * 20) this.C.ash.emit(2, (q, v) => { q[0] = this.pos.x + (Math.random() - 0.5) * 3; q[1] = this.pos.y + this.hips + (Math.random() - 0.5) * 3; q[2] = this.pos.z + (Math.random() - 0.5) * 3; v[0] = (this.pos.x - q[0]) * 2.5; v[1] = (this.pos.y + this.hips - q[1]) * 2.5; v[2] = (this.pos.z - q[2]) * 2.5; }, { life: 0.4, size: [0.25, 0.08], color: ASH });
      if (k >= 1) {
        u.uDissolveOn.value = 0; u.uDissolveSign.value = 1; u.uDissolve.value = 0;
        this.state = 'fight';
        this.tg.health = this.tg.maxHealth * DEAD.regrow;
        this.stagger = 0;
        this.cool = 0.8 + Math.random();
        this.mark = null;
        this.C.onRebuilt?.(this);
      }
    }
    this.animate(dt);
  }

  // two lights on it: the black ring torn off its finger and burned away, and the body falls, only a body
  finish(point) {
    const C = this.C;
    const at = this.ringAt(V(0, 0, 0));
    C.sparks.emit(40, (q, v) => { q[0] = at.x; q[1] = at.y; q[2] = at.z; v[0] = (Math.random() - 0.5) * 7; v[1] = Math.random() * 5; v[2] = (Math.random() - 0.5) * 7; }, { life: 0.6, size: [0.09, 0], color: TORN });
    this.ashBurst(40, 3, point);
    if (this.ring) this.ring.visible = false;
    C.audio.shatter?.();
    const u = this.rig.u;
    if (this.state === 'apart') { u.uDissolveSign.value = -1; u.uDissolve.value = -0.1; this.rebuilding = true; } // (what was apart falls back into a body, still)
    this.finished = true;
    this.beaten(_a.subVectors(this.pos, C.posOf(this.lastBy ?? C.hal)).setY(0).normalize());
    C.onFinished?.(this);
  }

  // a blow of green light swallowed: none of it lands, its light pulled into the figure, which it feeds
  eat(amount, point, kind) {
    const C = this.C;
    this.tg.health = Math.min(this.tg.maxHealth, this.tg.health + amount * 0.25);
    this.fed = 0.6;
    const cx = this.pos.x, cy = this.pos.y + this.hips + 0.3, cz = this.pos.z;
    C.sparks.emit(16, (q, v) => { q[0] = point.x + (Math.random() - 0.5) * 0.6; q[1] = point.y + (Math.random() - 0.5) * 0.6; q[2] = point.z + (Math.random() - 0.5) * 0.6; v[0] = (cx - q[0]) * 3; v[1] = (cy - q[1]) * 3; v[2] = (cz - q[2]) * 3; }, { life: 0.35, size: [0.09, 0.01], color: EATEN });
    C.audio.dissolve?.();
    C.onEaten?.(this, kind, point);
    return 0;
  }

  // (a wrecker whose chain breaks turns on Hal for a while)
  breakChain() {
    if ((this.kind === 'wrecker' || this.kind === 'burner' || this.kind === 'breaker') && this.state !== 'fight') { this.state = 'fight'; this.fightT = this.kind === 'breaker' ? 3 + Math.random() * 2 : 6 + Math.random() * 3; if (this.action?.post) this.endAction(1.2); if (this.kind === 'breaker') { this.point(null); const m = this.rb?.mass() ?? 1; this.rb?.applyImpulse({ x: 0, y: -9 * m, z: 0 }, true); this.stagger = Math.max(this.stagger, 0.8); } } // (a breaker knocked off its post goes down the well a way)
    if (this.chainK <= 0) return;
    if (this.chainK > 0.5) this.C.audio.parry?.();
    this.chainK = 0;
  }

  // thrown off him (a block, the shield)
  shove(from) {
    const away = _b.subVectors(this.pos, from).normalize(), m = this.rb?.mass() ?? 1;
    this.rb?.applyImpulse({ x: away.x * 10 * m, y: 2 * m, z: away.z * 10 * m }, true);
    this.stagger = 0.9;
  }

  expose(dur = EXPOSE) {
    this.exposed = dur;
    this.stagger = Math.max(this.stagger, 0.8);
    this.endAction(dur + 0.6);
    this.C.onExposed?.(this);
  }

  endAction(cool = 3 + Math.random() * 1.5) {
    if (this.action?.lance) this.action.lance.visible = false;
    if (this.stream) this.stream.visible = false;
    this.action = null;
    this.point(null);
    this.cool = cool;
    this.C.release(this);
  }

  beaten(dir) {
    const C = this.C;
    this.alive = false;
    this.tg.alive = false;
    this.endAction();
    C.powers.removeTarget(this.tg);
    this.state = 'down';
    this.t = 0;
    this.point(null);
    this.spin = V((Math.random() - 0.5) * 3, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 3);
    this.vel.copy(dir ?? _a.set(0, 0, 0)).multiplyScalar(6).y += 1;
    // (its body goes at the next frame: the blow that beat it may still shove it, and a removed body panics Rapier)
    this.dropBody = true;
    C.audio.droneDown?.();
    C.onBeaten?.(this);
  }

  update(dt, t) {
    this.t += dt;
    const C = this.C, hal = C.player.position;
    this.stagger = Math.max(0, this.stagger - dt);
    this.exposed = Math.max(0, this.exposed - dt);
    this.flash = Math.max(0, (this.flash ?? 0) - dt);
    if (this.side === 'avarice') {
      this.stilled = Math.max(0, this.stilled - dt);
      this.fed = Math.max(0, this.fed - dt);
      // (its light: dimmed while it's stilled, flaring as it feeds)
      const lf = this.rig.lf;
      if (lf) lf.uLfK.value = damp(lf.uLfK.value, this.state === 'down' ? lf.uLfK.value : this.stilled > 0 ? 0.45 : 1 + this.fed * 0.8, 6, dt);
    }
    if (this.mode === 'hold') return this.animate(dt);
    if (this.state === 'down') return this.down(dt);
    if (this.state === 'apart') return this.updateApart(dt);
    // (its foe: kept while an action's at it, chosen again now and then, or when it's gone)
    if (!this.action && !this.act && !this.blink && (!C.fightable(this.foe) || (this.retargetT -= dt) <= 0)) {
      this.foe = this.enemy ? C.foeFor(this) : C.foeForOurs(this);
      this.retargetT = RETARGET[0] + Math.random() * (RETARGET[1] - RETARGET[0]);
    }
    const fp = C.posOf(this.foe ?? C.hal);
    let look = this.foeChest(_c);
    if (this.side === 'will') look = (this.mind ? this.mind(dt) : this.tower && !this.ownWay ? (tickWill(this, C, dt), this.thinkAlly(dt)) : thinkWill(this, C, dt)) ?? look; // (`mind`: the story's own for one of ours; posted at a tower, the post's)
    else if (this.side === 'rage') look = this.thinkRage(dt, fp) ?? look;
    else if (this.side === 'avarice') look = this.thinkAvarice(dt, fp) ?? look;
    else if (this.side === 'death') look = this.thinkDeath(dt, fp) ?? look;
    else if (this.kind === 'wrecker' && this.state !== 'fight') look = this.thinkWrecker(dt) ?? look;
    else this.thinkFighter(dt, fp);
    this.fly(dt, look);
    if (this.tg) this.tg.position.set(this.pos.x, this.pos.y + this.hips + 0.2, this.pos.z);
    this.onUpdate?.(this);
    this.animate(dt);
  }

  // (the animators are the cost of a battle: those far off are posed less often)
  animate(dt) {
    if (this.extAnim) return;
    const d = this.pos.distanceTo(this.C.engine.camera.position);
    this.animAcc += dt;
    const every = d > 120 ? 0.1 : d > 60 ? 0.05 : 0;
    if (this.animAcc < every) return;
    this.anim.update(this.animAcc);
    this.animAcc = 0;
  }

  // ---- theirs
  thinkFighter(dt, hal) {
    const C = this.C;
    if (this.kind === 'wrecker') { this.fightT -= dt; if (this.fightT <= 0 && !this.action && this.tower && !this.tower.down) { this.state = 'arrive'; return; } }
    if (this.action) return this.runAction(dt, hal);
    // circling at its range, about his height, drifting round him
    this.orbit += this.orbitDir * dt * 0.3;
    if (Math.random() < dt * 0.12) this.orbitDir *= -1;
    if (Math.random() < dt * 0.08) this.alt = (Math.random() - 0.35) * 7;
    const hover = this.exposed > 0 || this.stagger > 0.3;
    if (!hover) this.goal.set(hal.x + Math.sin(this.orbit) * this.range, hal.y + 1 + this.alt, hal.z + Math.cos(this.orbit) * this.range);
    else this.goal.copy(this.pos);
    this.cool -= dt;
    if (this.cool <= 0 && !hover && C.take(this)) {
      const d = this.pos.distanceTo(hal);
      if (!C.sees(this, this.foeChest())) { this.endAction(0.6); this.orbitDir *= -1; return; }
      this.begin(d < 26 && Math.random() < 0.35 ? 'lance' : 'bolt');
    }
  }

  // ---- the Orange Lanterns': close round him, and at him to feed
  thinkAvarice(dt, hal) {
    const C = this.C;
    if (this.stilled > 0) {
      // (its hunger gone: it hangs where it is, turning toward the blue light)
      if (this.action) this.endAction(1.2);
      this.goal.copy(this.pos);
      return null;
    }
    if (this.action) { this.runAction(dt, hal); return this.action?.look?.() ?? null; }
    this.orbit += this.orbitDir * dt * 0.45;
    if (Math.random() < dt * 0.15) this.orbitDir *= -1;
    if (Math.random() < dt * 0.1) this.alt = (Math.random() - 0.4) * 5;
    const hover = this.exposed > 0 || this.stagger > 0.3, r = Math.min(this.range, 7 + (this.range - 11) * 0.5);
    if (!hover) this.goal.set(hal.x + Math.sin(this.orbit) * r, hal.y + 0.8 + this.alt, hal.z + Math.cos(this.orbit) * r);
    else this.goal.copy(this.pos);
    this.cool -= dt;
    if (this.cool <= 0 && !hover && C.take(this)) this.begin('grab');
    return null;
  }

  // ---- the dead: close round him, slow and sure, at him for his heart or their black bolts from further off
  thinkDeath(dt, hal) {
    const C = this.C;
    // (a breaker: at its post first, tearing at it; hit, it turns on him a while, and back)
    if (this.kind === 'breaker' && this.state !== 'fight') return this.thinkBreaker(dt);
    if (this.kind === 'breaker') { this.fightT -= dt; if (this.fightT <= 0 && !this.action && this.tower && !this.tower.down) { this.state = 'arrive'; return null; } }
    if (this.action) { this.runAction(dt, hal); return this.action?.look?.() ?? null; }
    this.orbit += this.orbitDir * dt * 0.38;
    if (Math.random() < dt * 0.12) this.orbitDir *= -1;
    if (Math.random() < dt * 0.1) this.alt = (Math.random() - 0.45) * 4;
    const hover = this.exposed > 0 || this.stagger > 0.3, es = this.es, r = es ? es.range[0] + (this.range - 11) / 6 * (es.range[1] - es.range[0]) : Math.min(this.range, 6.5 + (this.range - 11) * 0.6);
    if (!hover) this.goal.set(hal.x + Math.sin(this.orbit) * r, hal.y + 0.6 + this.alt, hal.z + Math.cos(this.orbit) * r);
    else this.goal.copy(this.pos);
    // (a trail of their black off them as they go)
    if (Math.random() < dt * 6) this.ashBurst(1, 0.6);
    this.cool -= dt;
    if (this.cool <= 0 && !hover && C.take(this)) {
      if (!C.sees(this, this.foeChest())) { this.endAction(0.6); this.orbitDir *= -1; return null; }
      const d = this.pos.distanceTo(hal);
      this.begin(this.es ? pickMove(this.es, d) : d > 9 && Math.random() < 0.6 ? 'bolt' : 'grab');
    }
    return null;
  }

  begin(kind, opts = {}) {
    const a = (this.action = { kind, phase: 'tell', t: 0, shots: 0, foe: this.foe ?? this.C.hal, ...opts });
    const at = () => this.foeChest();
    // (one of ours it's at sees it coming: its guard, a dodge, a flash away)
    if (!a.post && a.foe && !a.foe.isHal) warnWill(a.foe, this, kind, this.C);
    if (kind === 'grab') {
      a.look = at;
      this.point(at);
      this.C.audio.growl?.(0.6, 1.9);
      return;
    }
    if (kind === 'spew') {
      a.target = a.at ?? at;
      a.look = a.target;
      a.dir = _a.subVectors(a.target(), this.pos).normalize().clone();
      this.C.audio.growl?.(SPEW.tell + 0.2);
      return;
    }
    if (kind === 'claw' || kind === 'slam') {
      a.look = at;
      this.C.audio.growl?.(0.7, kind === 'slam' ? 0.9 : 1.4);
      if (kind === 'slam') this.point(at);
      return;
    }
    if (kind === 'chain') { a.look = at; this.point(at); this.C.audio.constructForm?.(0.5); return; }
    if (kind === 'bolt') { this.point(at); this.C.audio.droneCharge?.(); }
    if (kind === 'lance') {
      a.lance = this.C.lanceFor(this);
      a.lance.visible = true;
      this.point(at);
      this.C.audio.constructForm?.(0.6);
    }
  }

  runAction(dt, hal) {
    const a = this.action, C = this.C, P = C.powers;
    a.t += dt;
    this.ringAt(this.hand);
    if (a.kind === 'spew') {
      this.goal.copy(this.pos);
      const want = _b.subVectors(a.target(), this.mouthAt(_c)).normalize();
      if (a.phase === 'tell') {
        // the light gathering in the mouth: the tell
        a.dir.copy(want);
        C.gather(this.mouthAt(_c), a.t / SPEW.tell);
        if (a.t >= SPEW.tell) { a.phase = 'fire'; a.t = 0; C.audio.spew?.(SPEW.time); }
      } else {
        // the stream follows him, slower than he can move out of it
        const ang = a.dir.angleTo(want), step = SPEW.turn * dt;
        if (ang > 1e-4) a.dir.lerp(want, Math.min(1, step / ang)).normalize();
        this.spewTick(dt, a);
        if (a.t >= SPEW.time) this.endAction(a.post ? 0.7 + Math.random() * 0.6 : 2.6 + Math.random() * 1.4);
      }
      return;
    }
    const foe = a.foe ?? C.hal, onHal = foe.isHal;
    if (a.kind === 'grab') {
      if (a.phase === 'tell') {
        this.goal.copy(this.pos);
        C.gather(this.rig.bonePosition('hand_R', _c), a.t / GRAB.tell, 0.6, this.side === 'death' ? SPARK.death : SPARK.avarice);
        if (this.side === 'death' && Math.random() < dt * 20) C.ash.emit(1, (q, v) => { this.rig.bonePosition('hand_R', _b); q[0] = _b.x; q[1] = _b.y; q[2] = _b.z; v[0] = (Math.random() - 0.5) * 0.6; v[1] = 0.4; v[2] = (Math.random() - 0.5) * 0.6; }, { life: 0.5, size: [0.12, 0.3], color: ASH });
        if (a.t >= GRAB.tell) { a.phase = 'dash'; a.t = 0; a.dash = true; a.to = this.foeChest().clone(); a.dir = _a.subVectors(a.to, this.pos).normalize().clone(); C.audio.whoosh?.(0.6, 0.6); }
      } else if (a.phase === 'dash') {
        this.goal.copy(a.to).addScaledVector(a.dir, 3).y -= this.hips;
        const chest = this.foeChest(), d = _b.copy(this.pos).setY(this.pos.y + this.hips).distanceTo(chest);
        if (d < GRAB.reach + 0.4) {
          const guard = C.guard(foe, this.pos, _c.copy(this.pos).setY(this.pos.y + this.hips), this);
          if (guard === 'parry') { C.audio.clash?.(); this.expose(); if (onHal) C.onQuip?.('parried', this); return; }
          if (guard === 'block') { C.audio.clash?.(); this.shove(C.posOf(foe)); this.endAction(1.6); return; }
          a.phase = 'feed'; a.t = 0; a.dash = false;
          if (onHal) C.onFeed?.(this);
        }
        if (a.t > 1.1) this.endAction(2.2);
      } else {
        // hung on its foe, drinking the ring's light (the dead: its hand in the chest, for the heart)
        this.goal.copy(this.foeChest()).addScaledVector(a.dir, -1.0).y -= this.hips + 0.15;
        const dead = this.side === 'death';
        if (!dead && onHal) P.charge = Math.max(0, P.charge - GRAB.drain * dt);
        a.hurt = (a.hurt ?? 0) + dt;
        if (a.hurt > 0.5) { a.hurt = 0; C.hurt(foe, (dead ? DEAD.heartDps : GRAB.dps) * 0.5, this.pos, null, this); }
        if (dead) { this.point(() => this.foeChest()); C.heartFx(this, foe); if (!a.told && onHal) { a.told = true; C.onHeart?.(this); } } else C.feedFx(this, foe);
        if (C.shielded(foe)) { C.audio.clash?.(); this.shove(C.posOf(foe)); this.endAction(2); return; }
        if (a.t > (dead ? DEAD.feed : GRAB.feed)) this.endAction(2.6 + Math.random());
      }
      return;
    }
    // (a claw, or Abin Sur's slam: a black construct fist at the end of the dash, harder, further)
    if (a.kind === 'claw' || a.kind === 'slam') {
      const slam = a.kind === 'slam', col = this.side === 'death' ? SPARK.death : undefined;
      if (a.phase === 'tell') {
        this.goal.copy(this.pos);
        C.gather(this.rig.bonePosition('hand_R', _c), a.t / CLAW.tell, slam ? 0.8 : 0.5, col);
        if (!slam) C.gather(this.rig.bonePosition('hand_L', _c), a.t / CLAW.tell, 0.5, col);
        a.dir = _a.copy(this.foeChest()).sub(this.pos).normalize().clone();
        if (a.t >= CLAW.tell * (slam ? 1.2 : 1)) { a.phase = 'dash'; a.t = 0; a.dash = true; a.to = this.foeChest().clone().addScaledVector(C.velOf(foe), 0.2); C.audio.whoosh?.(0.6, 0.55); }
      } else {
        this.goal.copy(a.to).addScaledVector(a.dir, 4).y -= this.hips;
        const chest = this.foeChest(), d = _b.copy(this.pos).setY(this.pos.y + this.hips).distanceTo(chest);
        if (!a.struck && d < CLAW.reach + (slam ? 1.0 : 0.5)) {
          a.struck = true;
          if (slam) C.fistFx(this, chest);
          const guard = C.guard(foe, this.pos, _c.copy(this.pos).setY(this.pos.y + this.hips), this);
          if (guard === 'parry') { C.audio.clash?.(); this.expose(); if (onHal) C.onQuip?.('parried', this); return; }
          if (guard === 'block') {
            C.audio.clash?.();
            const away = _b.subVectors(this.pos, C.posOf(foe)).normalize(), m = this.rb.mass();
            this.rb.applyImpulse({ x: away.x * 10 * m, y: 2 * m, z: away.z * 10 * m }, true);
            this.stagger = 0.9;
            this.endAction(1.6);
            return;
          }
          C.hurt(foe, slam ? 16 : CLAW.damage, this.pos, null, this);
          C.knock(foe, _b.subVectors(chest, this.pos).setY(slam ? -2 : .2).normalize(), slam ? 15 : 10, slam ? 0.35 : 0.25);
          if (slam) { C.audio.impact?.(0.8); C.director?.shake?.(onHal ? 0.25 : 0.08, 0.3); }
        }
        if (a.t > CLAW.time || (a.struck && a.t > 0.25)) this.endAction(2.2 + Math.random());
      }
      return;
    }
    // Abin Sur's chain: black links out of his ring onto his foe, and it pulled to him, into the slam that follows
    if (a.kind === 'chain') {
      this.goal.copy(this.pos);
      const chest = this.foeChest();
      if (a.phase === 'tell') {
        C.charge(this, a.t / 0.55);
        if (a.t >= 0.55) { a.phase = 'chain'; a.t = 0; this.anchor ??= V(0, 0, 0); this.chainK = 0.01; this.chainFoe = foe; C.audio.constructForm?.(0.7); }
      } else {
        this.anchor.copy(chest);
        this.chainK = Math.min(1, this.chainK + dt * 4);
        if (this.chainK >= 1 && !a.pulled) {
          a.pulled = true;
          const guard = C.guard(foe, this.pos, chest, this);
          if (guard) { C.audio.clash?.(); this.chainK = 0; this.chainFoe = null; this.endAction(guard === 'parry' ? 0.8 : 1.6); if (guard === 'parry') this.expose(1.4); return; }
          C.hurt(foe, 5, this.pos, null, this);
          C.knock(foe, _b.subVectors(this.pos, chest).setY(0.15).normalize(), 12, 0.4);
          C.audio.impact?.(0.5);
        }
        if (a.t > 0.75) {
          this.chainK = 0; this.chainFoe = null;
          this.endAction(0.3);
          if (this.alive && C.take(this)) this.begin('slam');
        }
      }
      return;
    }
    if (a.kind === 'bolt') {
      this.goal.copy(this.pos);
      if (a.phase === 'tell') {
        C.charge(this, a.t / BOLT.tell);
        if (a.t >= BOLT.tell) { a.phase = 'fire'; a.t = BOLT.gap; }
      } else {
        if (a.t >= BOLT.gap) { a.t = 0; a.shots++; C.fire(this, this.hand); }
        if (a.shots >= BOLT.shots) this.endAction();
      }
    } else if (a.kind === 'lance') {
      const L = a.lance;
      if (a.phase === 'tell') {
        // the spear forming in the ring hand, along the line to its foe: the tell
        this.goal.copy(this.pos);
        L.userData.set('uForm', Math.min(1, a.t / 0.35));
        a.dir = _a.copy(this.foeChest()).sub(this.hand).normalize().clone();
        if (a.t >= LANCE.tell) { a.phase = 'dash'; a.t = 0; a.dash = true; a.to = this.foeChest().clone().addScaledVector(C.velOf(foe), 0.25); C.audio.whoosh?.(0.6, 0.5); }
      } else if (a.phase === 'dash') {
        _b.subVectors(a.to, this.pos).setY(a.to.y - this.pos.y - this.hips);
        this.goal.copy(a.to).addScaledVector(a.dir, 4).y -= this.hips;
        a.dir.lerp(_a.copy(_b).normalize(), Math.min(1, dt * 3)).normalize();
        const chest = this.foeChest(), d = this.hand.distanceTo(chest);
        if (!a.struck && d < LANCE.reach + 0.6) {
          a.struck = true;
          const guard = C.guard(foe, this.pos, this.hand, this);
          if (guard === 'parry') { C.audio.clash?.(); this.expose(); if (onHal) C.onQuip?.('parried', this); return; }
          if (guard === 'block') {
            C.audio.clash?.();
            const away = _b.subVectors(this.pos, C.posOf(foe)).normalize(), m = this.rb.mass();
            this.rb.applyImpulse({ x: away.x * 9 * m, y: 2 * m, z: away.z * 9 * m }, true);
            this.stagger = 0.9;
            this.endAction(1.6);
            return;
          }
          C.hurt(foe, LANCE.damage, this.pos, null, this);
          C.knock(foe, _b.subVectors(chest, this.pos).setY(0.2).normalize(), 9, 0.25);
        }
        if (a.t > LANCE.time || (a.struck && a.t > 0.25)) this.endAction();
      }
      if (this.action) {
        L.position.copy(this.hand).addScaledVector(a.dir, 1.1);
        L.quaternion.setFromUnitVectors(_Z, a.dir);
        L.userData.set('uTime', C.engine.time);
      }
    }
  }

  // ---- the Reds: at Hal, close and fast; a burner at the post first
  thinkRage(dt, hal) {
    const C = this.C;
    if (this.kind === 'burner' && this.state !== 'fight') return this.thinkBurner(dt);
    if (this.kind === 'burner') { this.fightT -= dt; if (this.fightT <= 0 && !this.action && this.tower && !this.tower.down) { this.state = 'arrive'; return null; } }
    if (this.action) { this.runAction(dt, hal); return this.action?.look?.() ?? null; }
    this.orbit += this.orbitDir * dt * 0.55;
    if (Math.random() < dt * 0.2) this.orbitDir *= -1;
    if (Math.random() < dt * 0.1) this.alt = (Math.random() - 0.4) * 5;
    const hover = this.exposed > 0 || this.stagger > 0.3, range = 8 + (this.range - 11) * 0.5;
    if (!hover) this.goal.set(hal.x + Math.sin(this.orbit) * range, hal.y + 1 + this.alt, hal.z + Math.cos(this.orbit) * range);
    else this.goal.copy(this.pos);
    this.cool -= dt;
    if (this.cool <= 0 && !hover && C.take(this)) {
      const d = this.pos.distanceTo(hal);
      if (!C.sees(this, this.foeChest())) { this.endAction(0.6); this.orbitDir *= -1; return null; }
      // (one stream at him at a time: another already at it, this one comes in with its claws, or waits)
      const streaming = C.members.some((m) => m !== this && m.alive && m.action?.kind === 'spew' && !m.action.post && m.action.foe === this.foe);
      const kind = d < 10 && Math.random() < 0.45 ? 'claw' : d < SPEW.reach - 2 ? 'spew' : 'claw';
      if (kind === 'spew' && streaming) { if (d < 12) this.begin('claw'); else this.endAction(0.6); return null; }
      this.begin(kind);
    }
    return null;
  }

  // to the post, and its blood onto the light there, in bursts
  thinkBurner(dt) {
    const tw = this.tower;
    if (!tw || tw.down) { this.state = 'fight'; this.fightT = 1e9; return null; }
    this.slotA ??= tw.slot?.() ?? Math.random() * Math.PI * 2;
    this.slotK ??= 0.2 + Math.random() * 0.6;
    const anchor = (this.anchor ??= V(0, 0, 0));
    tw.anchor(this.slotK, this.slotA, anchor);
    const out = _a.set(Math.sin(this.slotA), 0, Math.cos(this.slotA));
    this.goal.copy(anchor).addScaledVector(out, tw.reach ?? 7).y += 0.5 - this.hips;
    if (this.state === 'arrive' && this.pos.distanceTo(this.goal) < 2.5) { this.state = 'burn'; this.cool = 0.3; }
    if (this.state === 'burn') {
      tw.wreckers++;
      if (this.action) this.runAction(dt, this.C.posOf(this.foe ?? this.C.hal));
      else if ((this.cool -= dt) <= 0) this.begin('spew', { post: tw, at: () => anchor });
    }
    return anchor;
  }

  // one of the dead at its post (the crypt's seal): under it, its hands on it, tearing (`DEAD.tear` a second)
  thinkBreaker(dt) {
    const tw = this.tower;
    if (!tw || tw.down) { this.state = 'fight'; this.fightT = 1e9; return null; }
    this.slotA ??= Math.random() * Math.PI * 2;
    const anchor = (this.anchor ??= V(0, 0, 0));
    tw.anchor(0.6, this.slotA, anchor);
    this.goal.copy(anchor).y -= 1.3 + this.hips;
    if (this.state === 'arrive' && this.pos.distanceTo(this.goal) < 2.2) { this.state = 'tear'; this.C.audio.growl?.(0.6, 0.8); }
    if (this.state === 'tear') {
      tw.wreckers++;
      if (this.C.wrecking && !tw.held && this.stagger <= 0) tw.integrity = Math.max(0, tw.integrity - DEAD.tear * (tw.drain ?? 1) * dt);
      if (!this.pointing) this.point(anchor);
      if (Math.random() < dt * 8) this.ashBurst(1, 1.2, anchor);
    }
    return anchor;
  }

  // the mouth, where the blood comes out: in front of the head, along the way it faces
  mouthAt(out) {
    this.rig.bonePosition('head', out);
    const cp = Math.cos(this.pitch);
    return out.add(_b.set(Math.sin(this.yaw) * cp * 0.13, -0.05 - Math.sin(this.pitch) * 0.1, Math.cos(this.yaw) * cp * 0.13));
  }

  // its blood in a stream from the mouth along `dir`; what it reaches burns (Hal through his shield; the post)
  spewTick(dt, a) {
    const C = this.C, P = C.powers, from = this.mouthAt(a.mouth ??= V(0, 0, 0));
    const dir = a.dir;
    C.spewFx(from, dir, dt);
    // (the stream's reach: to the first solid thing in its way)
    const reach = a.reach = C.reachOf(this, from, dir, SPEW.reach);
    C.streamFor(this).show(from, dir, reach, Math.min(1, a.t * 6) * (1 - Math.max(0, (a.t - SPEW.time + 0.2) / 0.2)));
    if (a.post) {
      const tw = a.post, at = a.at();
      if (C.wrecking && !tw.held && _a.subVectors(at, from).length() < reach + 2) { tw.integrity = Math.max(0, tw.integrity - SPEW.drain * (tw.drain ?? 1) * dt); tw.burn = 0.2; }
      return;
    }
    const foe = a.foe ?? C.hal, chest = this.foeChest(), rel = _a.subVectors(chest, from), along = rel.dot(dir);
    if (along < 0 || along > reach) return;
    const off = rel.addScaledVector(dir, -along).length();
    if (off > SPEW.width * (0.5 + 0.7 * (along / SPEW.reach))) return;
    // (one of ours in it: it burns, and it gets out of it)
    if (!foe.isHal) { C.hurt(foe, SPEW.dps * dt, from, 'fire', this); return; }
    // through the shield: it takes a little off and burns where the stream meets it
    let k = 1;
    if (P.shield && !P.shield.ending && P.shield.blocks(from)) {
      k = SPEW.through;
      if ((a.burnT = (a.burnT ?? 0) - dt) <= 0) { a.burnT = 0.12; P.shield.ripple(chest); C.audio.shieldHit?.(0.35); }
      if (!a.told) { a.told = true; P.hud?.callout?.('Burns through', 'block'); }
    }
    P.damage(SPEW.dps * dt * k, null, 'fire');
    if (!a.hurt) { a.hurt = true; C.onHurtHal?.(this); }
  }

  // to its tower and onto its chain
  thinkWrecker(dt) {
    const tw = this.tower;
    if (!tw || tw.down) { this.state = 'fight'; this.fightT = 1e9; return null; }
    this.slotA ??= tw.slot?.() ?? Math.random() * Math.PI * 2; // (a post may say where round it they can hang: `slot`)
    this.slotK ??= 0.25 + Math.random() * 0.4;
    const anchor = (this.anchor ??= V(0, 0, 0));
    tw.anchor(this.slotK, this.slotA, anchor);
    const out = _a.set(Math.sin(this.slotA), 0, Math.cos(this.slotA));
    this.goal.copy(anchor).addScaledVector(out, tw.reach ?? 9.5).y += 1.5 - this.hips; // (`reach`: how far out they hang)
    const at = this.pos.distanceTo(this.goal);
    if (this.state === 'arrive' && at < 2.2) { this.state = 'chain'; this.chainK = 0; this.point(anchor); this.C.audio.constructForm?.(0.5); }
    if (this.state === 'chain') {
      this.chainK = Math.min(1, this.chainK + dt * 1.8);
      if (this.chainK >= 1 && this.stagger <= 0) { tw.wreckers++; if (this.C.wrecking && !tw.held) tw.integrity = Math.max(0, tw.integrity - CHAIN.drain * (tw.drain ?? 1) * dt); }
      if (!this.pointing) this.point(anchor);
    }
    return anchor;
  }

  // beaten: tumbling, then a cage of green light round them and away to the sciencells, fading
  down(dt) {
    const C = this.C;
    if (this.side === 'rage') return this.downRage(dt);
    if (this.side === 'avarice') return this.downAvarice(dt);
    if (this.side === 'death') return this.downDeath(dt);
    this.vel.multiplyScalar(Math.max(0, 1 - dt * 1.5));
    this.vel.y -= dt * 2;
    this.pos.addScaledVector(this.vel, dt);
    if (this.t < 0.9) { this.pivot.rotation.x += this.spin.x * dt; this.pivot.rotation.z += this.spin.z * dt; }
    if (this.t > 0.5 && !this.cage) { this.cage = C.cageFor(this); C.audio.constructForm?.(0.7); }
    if (this.cage) {
      const k = Math.min(1, (this.t - 0.5) / 0.5);
      this.cage.set(k);
      this.cage.group.position.copy(this.pos).y += this.hips;
      if (this.t > 1.4) {
        // up and away toward the Hall, fading as it goes
        const k2 = Math.min(1, (this.t - 1.4) / 2.6);
        this.vel.lerp(_a.subVectors(C.away, this.pos).setLength(16), Math.min(1, dt * 1.5));
        const u = this.rig.u;
        u.uDissolveOn.value = 1; u.uDissolveSign.value = 1; u.uEdgeColor.value.setRGB(0.6, 2.6, 1.1);
        u.uDissolve.value = -0.1 + 1.2 * k2;
        this.cage.set(1 - Math.max(0, (k2 - 0.6) / 0.4));
        if (k2 >= 1) { this.gone = true; this.cage.remove(); this.holder.removeFromParent(); }
      }
    }
    this.animate(dt);
  }

  // a Red beaten: the cage closes on it and its blood burns the cage away, and it goes off into the dark, still alight
  downRage(dt) {
    const C = this.C;
    if (this.t < 1.6) { this.vel.multiplyScalar(Math.max(0, 1 - dt * 1.5)); this.pos.addScaledVector(this.vel, dt); }
    if (this.t < 0.9) { this.pivot.rotation.x += this.spin.x * dt; this.pivot.rotation.z += this.spin.z * dt; }
    if (this.t > 0.5 && !this.cage) { this.cage = C.cageFor(this); C.audio.constructForm?.(0.7); }
    if (this.cage) {
      const k = Math.min(1, (this.t - 0.5) / 0.5), burn = clamp((this.t - 1.1) / 0.7, 0, 1);
      this.cage.set(k * (1 - burn));
      this.cage.group.position.copy(this.pos).y += this.hips;
      if (burn > 0 && burn < 1) C.blood.emit(3, (q, v) => { q[0] = this.pos.x + (Math.random() - 0.5) * 1.4; q[1] = this.pos.y + this.hips + (Math.random() - 0.5) * 2; q[2] = this.pos.z + (Math.random() - 0.5) * 1.4; v[0] = (Math.random() - 0.5) * 3; v[1] = (Math.random() - 0.5) * 3; v[2] = (Math.random() - 0.5) * 3; }, { life: 0.5, size: [0.25, 0.5], color: BLOOD });
      if (burn > 0 && !this.burned) { this.burned = true; C.audio.spew?.(0.7, 0.6); }
      if (burn >= 1 && !this.fled) { this.fled = true; this.cage.remove(); this.pivot.rotation.set(0, 0, 0); this.flee = _a.subVectors(this.pos, C.posOf(this.lastBy ?? C.hal)).setY(0).normalize().clone().setY(0.25).normalize(); }
    }
    if (this.fled) {
      // off and away, fast, the way it was knocked
      this.vel.lerp(_a.copy(this.flee).multiplyScalar(30), Math.min(1, dt * 1.2));
      this.pos.addScaledVector(this.vel, dt);
      this.holder.rotation.set(0, Math.atan2(this.flee.x, this.flee.z), 0);
      this.pivot.rotation.x = damp(this.pivot.rotation.x, 1.2, 3, dt);
      this.flyState.k = 1;
      if (this.t > 6) { this.gone = true; this.holder.removeFromParent(); }
    }
    this.animate(dt);
  }

  // an Orange Lantern beaten: its light comes apart from the feet up, its sparks drifting off, and it's gone
  downAvarice(dt) {
    const C = this.C, u = this.rig.u;
    this.vel.multiplyScalar(Math.max(0, 1 - dt * 1.2));
    this.pos.addScaledVector(this.vel, dt);
    if (this.t < 0.9) { this.pivot.rotation.x += this.spin.x * dt * 0.6; this.pivot.rotation.z += this.spin.z * dt * 0.6; }
    const k = clamp(this.t / 1.6, 0, 1);
    u.uDissolveOn.value = 1; u.uDissolveSign.value = 1; u.uEdgeColor.value.setRGB(4.5, 2.0, 0.3);
    u.uDissolve.value = -0.1 + 1.25 * k;
    if (Math.random() < 0.6) { const p = this.pos, h = this.hips; C.sparks.emit(2, (q, v) => { q[0] = p.x + (Math.random() - 0.5) * 0.8; q[1] = p.y + h * 2 * k + (Math.random() - 0.5) * 0.4; q[2] = p.z + (Math.random() - 0.5) * 0.8; v[0] = (Math.random() - 0.5) * 1.5; v[1] = 1 + Math.random(); v[2] = (Math.random() - 0.5) * 1.5; }, { life: 0.8, size: [0.07, 0], color: SPARK.avarice }); }
    if (k >= 1) { this.gone = true; this.holder.removeFromParent(); }
    this.animate(dt);
  }

  // one of the dead ended: what was apart back together at once, then it falls (to whatever's under it, or out of the
  // battle's floor), lies there a body, and goes to ash
  downDeath(dt) {
    const C = this.C, u = this.rig.u;
    if (this.rebuilding) { u.uDissolve.value = Math.min(1.2, u.uDissolve.value + dt * 3); if (u.uDissolve.value >= 1.2) { this.rebuilding = false; u.uDissolveOn.value = 0; u.uDissolveSign.value = 1; u.uDissolve.value = 0; } }
    if (this.restY === undefined) this.restY = C.groundUnder?.(this.pos) ?? C.floor;
    if (!this.lying) {
      this.vel.x *= Math.max(0, 1 - dt * 1.5); this.vel.z *= Math.max(0, 1 - dt * 1.5);
      this.vel.y -= dt * 14;
      this.pos.addScaledVector(this.vel, dt);
      // (limp: tipped over onto its back as it goes)
      this.pivot.rotation.x = damp(this.pivot.rotation.x, -1.45, 2.5, dt);
      this.flyState.k = damp(this.flyState.k, 0, 3, dt);
      if (this.pos.y + this.hips <= this.restY + 0.22) { this.pos.y = this.restY + 0.2 - this.hips; this.lying = true; this.t = 0; C.audio.impact?.(0.3); this.ashBurst(20, 1.5); }
    } else if (this.t > (C.bodiesStay ?? 6)) {
      // (and to ash, from the feet up)
      const k = Math.min(1, (this.t - (C.bodiesStay ?? 6)) / 2.4);
      u.uDissolveOn.value = 1; u.uDissolveSign.value = 1; u.uEdgeColor.value.setRGB(0.2, 0.18, 0.3);
      u.uDissolve.value = -0.1 + 1.25 * k;
      if (Math.random() < 0.5) this.ashBurst(1, 0.6);
      if (k >= 1) { this.gone = true; this.holder.removeFromParent(); }
    }
    this.animate(dt);
  }

  // ---- ours: at the post, a bolt at whoever's nearest it (wreckers first), every few seconds
  thinkAlly(dt) {
    const C = this.C, tw = this.tower;
    if (!tw) return null;
    this.postA ??= Math.random() * Math.PI * 2;
    this.postA += dt * 0.05 * this.orbitDir;
    const r = tw.col.r + 14 + (this.kind === 'kilowog' ? 2 : 0);
    if (!this.target?.alive || this.t > (this.retarget ?? 0)) {
      this.retarget = this.t + 3;
      let best = null, bd = 80;
      for (const m of C.members) {
        if (!m.enemy || !m.alive) continue;
        const d = m.pos.distanceTo(_a.set(tw.x, tw.top, tw.z)) - (m.state === 'chain' && m.tower === tw ? 40 : 0);
        if (d < bd) { bd = d; best = m; }
      }
      this.target = best;
    }
    this.goal.set(tw.x + Math.sin(this.postA) * r, tw.top + 4 + Math.sin(this.t * 0.4 + this.orbit) * 2, tw.z + Math.cos(this.postA) * r);
    const tgt = this.target;
    this.cool -= dt;
    if (tgt && this.cool <= 0 && !this.action && !(this.reel > 0)) { this.action = { kind: 'ally', t: 0 }; this.point(() => tgt.tg?.position ?? tgt.pos); }
    if (this.action) {
      this.action.t += dt;
      if (this.action.t > 0.3) {
        if (tgt?.alive) C.allyBolt(this, tgt);
        this.action = null;
        this.point(null);
        this.cool = ALLY.every[0] + Math.random() * (ALLY.every[1] - ALLY.every[0]);
      }
    }
    return tgt ? (tgt.tg?.position ?? tgt.pos) : null;
  }

  dispose() {
    this.stream?.removeFromParent();
    this.C.removeBody(this);
    if (this.tg) this.C.powers.removeTarget(this.tg);
    this.cage?.remove();
    this.holder.removeFromParent();
  }
}

export class FearCorps {
  // where they keep to: `centre` and `radius` (and no lower than `floor`); `away`: where the beaten are taken;
  // `solids`: [{ x, y, z, r }] spheres to keep out of (the battery's globe), `towers` (scenes/Crown.js)
  constructor({ scene, physics, powers, player, audio, director, engine, centre, radius = 220, floor = -40, away, solids = [], towers = [] }) {
    Object.assign(this, { scene, physics, powers, player, audio, director, engine, centre, radius, floor, away, solids, towers });
    this.members = [];
    this.bolts = [];
    this.lances = [];
    this.sparks = new Particles(600, { additive: true, gravity: -6, drag: 0.6 });
    this.flare = new Particles(300, { additive: true, drag: 3 });
    this.blood = new Particles(1800, { additive: true, drag: 0.5 }); // (the Reds')
    this.ash = new Particles(1400, { additive: false, soft: 0.5, puffy: true, gravity: 0.4, drag: 1.4, turbulence: 0.7 }); // (the Black Lanterns')
    scene.add(this.sparks.points, this.flare.points, this.blood.points, this.ash.points);
    const boltGeo = new THREE.CylinderGeometry(0.06, 0.06, 1.1, 6).rotateX(Math.PI / 2);
    this.boltMesh = {};
    for (const side of Object.keys(BOLT_COL)) {
      // (the dead's black drawn over what's behind it, not added to it)
      const dark = side === 'death';
      const m = new THREE.InstancedMesh(dark ? boltGeo.clone().scale(1.4, 1.4, 1) : boltGeo, new THREE.MeshBasicMaterial({ color: BOLT_COL[side].clone(), transparent: true, opacity: dark ? 0.92 : 1, blending: dark ? THREE.NormalBlending : THREE.AdditiveBlending, depthWrite: false, fog: false }), 96);
      m.count = 0;
      m.frustumCulled = false;
      scene.add(m);
      this.boltMesh[side] = m;
    }
    // the chains: one instanced draw of links for all of them
    this.links = new THREE.InstancedMesh(new THREE.TorusGeometry(0.3, 0.075, 6, 14), new THREE.MeshBasicMaterial({ color: FEAR.clone().multiplyScalar(0.8), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), 900);
    this.links.count = 0;
    this.links.frustumCulled = false;
    scene.add(this.links);
    // (and the dead's chains, Abin Sur's: black, drawn over, not added)
    this.darkLinks = new THREE.InstancedMesh(new THREE.TorusGeometry(0.3, 0.085, 6, 14), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.03, 0.026, 0.045), transparent: true, opacity: 0.95, depthWrite: false, fog: false }), 300);
    this.darkLinks.count = 0;
    this.darkLinks.frustumCulled = false;
    scene.add(this.darkLinks);
    this.onBeaten = this.onHurtHal = this.onExposed = this.onQuip = this.onGone = null;
    this.paused = false;
    this.wrecking = true; // (off, a chain holds a tower without hurting it: while the story talks)
    // Hal as one of the fight's: what theirs go for, what ours stand with
    this.hal = { id: 'player', isHal: true, side: 'will', alive: true, hips: 1.0 };
    this.share = SHARE;
    this.tokens = new Map();
  }

  // ---- who's where, for whoever's fighting whom (Hal, or one of the members)
  posOf(f) { return f?.isHal || !f ? this.player.position : f.pos; }
  chestOf(f, out) {
    if (!f || f.isHal) return out.copy(this.halChest());
    return out.set(f.pos.x, f.pos.y + f.hips * 1.42, f.pos.z);
  }
  velOf(f) { return f?.isHal || !f ? (this.player.vel ?? _ZERO) : (f.vel ?? _ZERO); }
  // (still in it: alive, not held by the story, not fallen back to get its breath)
  fightable(f) { return !!f && (f.isHal || (f.alive && f.mode !== 'hold' && f.state !== 'down' && !(f.reel > 0))); }

  // a member (or Hal) by what the story calls it: 'player', its id, its name, its kind; a member; a function giving one
  target(spec) {
    if (spec == null) return null;
    if (typeof spec === 'function') return this.target(spec());
    if (spec === 'player' || spec === 'hal' || spec === this.hal) return this.hal;
    if (spec instanceof Member) return spec;
    if (typeof spec === 'string') return this.members.find((o) => o.alive && (o.id === spec || o.name === spec || o.kind === spec)) ?? null;
    return null;
  }

  // one of theirs choosing whom it's after: the story's choice; or Hal, until more than `share` of them are on him (and
  // never all of them while ours are fighting); or the one of ours fewest of them are on, the nearer the better
  foeFor(m) {
    const fixed = this.target(m.targetArg);
    if (this.fightable(fixed)) return fixed;
    const ours = this.members.filter((o) => o.side === 'will' && this.fightable(o));
    if (!ours.length) return this.hal;
    let onHal = 0, n = 0;
    for (const o of this.members) if (o !== m && o.enemy && o.alive && o.foe) { n++; if (o.foe === this.hal) onHal++; }
    if (onHal === 0 || (onHal + 1) / (n + 1) <= this.share) return this.hal;
    let best = this.hal, bs = Infinity;
    for (const o of ours) {
      let on = 0;
      for (const e of this.members) if (e !== m && e.enemy && e.alive && e.foe === o) on++;
      const sc = on * 14 + o.pos.distanceTo(m.pos);
      if (sc < bs) { bs = sc; best = o; }
    }
    return best;
  }

  // one of ours choosing whom it fights (enemies/Styles.js says what it likes): its own choice, not Hal's
  foeForOurs(m) {
    const fixed = this.target(m.targetArg);
    if (fixed?.enemy && this.fightable(fixed)) return fixed;
    const no = m.avoid?.(), st = m.st ?? STYLES.gunner, now = this.engine.time;
    // (in a small fight, a few of ours beside Hal, more ready to go for one another light's on: there are fewer to end them)
    const few = this.holdFor() <= 6;
    let best = null, bs = Infinity;
    for (const o of this.members) {
      if (!o.enemy || !o.alive || o === no || o.mode === 'hold' || o.state === 'down') continue;
      let sc = o.pos.distanceTo(m.pos);
      if (o.state === 'apart') sc += 30; // (apart: nothing there to hit)
      if (o.foe === m) sc -= 14; // (at it: that one first)
      if (st.guard && o.foe === this.hal) sc -= st.guard; // (Carol's: whatever's at him)
      if (st.big && (o.name || (o.tg?.maxHealth ?? 0) > 140)) sc -= st.big; // (Sinestro's: the one worth his time)
      // (the dead: one another light is on, its own ends; its own on it already, no use twice)
      if (o.side === 'death' && o.mark && now - o.mark.t < DEAD.window - 0.5) sc += o.mark.light === m.bolt ? 10 : few ? -14 : -6;
      let on = 0;
      for (const w of this.members) if (w !== m && w.side === 'will' && w.foe === o) on++;
      sc += on * 7; // (spread over them)
      if (sc < bs) { bs = sc; best = o; }
    }
    return best;
  }

  // a blow from one of ours or from Hal: the one hit may turn on whoever hit it (not the last of them on Hal)
  turnOn(m, by) {
    if (!m.enemy || !m.alive || m.action || m.targetArg || m.foe === by || !this.fightable(by)) return;
    if (m.foe === this.hal && !this.members.some((o) => o !== m && o.enemy && o.alive && o.foe === this.hal)) return;
    // (more of them stay on Hal: one of ours' blow turns it less often, and not while too few are on him)
    if (!by.isHal && this.members.filter((o) => o.enemy && o.alive && o.foe === this.hal).length <= Math.ceil(this.alive.length * this.share) - 1) return;
    if (Math.random() < (by.isHal ? 0.4 : 0.2)) { m.foe = by; m.retargetT = 4 + Math.random() * 3; }
  }

  // ---- what an attack does to whoever it's at
  // its guard: Hal's shield (block, or parry raised just in time); one of ours, its own (Styles.js)
  guard(f, from, at, by) {
    const force = by?.action?.kind === 'slam' ? 18 : 10;
    if (f?.isHal || !f) return this.powers.guardHit(from,at,force);
    const outcome = guardWill(f,by,this);
    if (outcome === 'block') knockActor(f,f.pos.clone().sub(from),force*.4);
    if (outcome === 'parry' && by) knockActor(by,by.pos.clone().sub(f.pos),9);
    return outcome;
  }
  shielded(f) { return f?.isHal || !f ? !!(this.powers.shield && !this.powers.shield.ending) : f.guardT > 0; }
  hurt(f, amount, from, kind = null, by = null) {
    if (f?.isHal || !f) { this.powers.damage(amount,from,kind ?? undefined, ['claw','slam','lance','chain'].includes(by?.action?.kind) ? 0 : undefined); this.onHurtHal?.(by); return; }
    hurtWill(f, amount, from, by, this);
  }
  knock(f, dir, speed, dur) {
    if (f?.isHal || !f) { this.player.receiveImpact(dir,speed); return; }
    knockActor(f,dir,speed);
    f.stagger = Math.max(f.stagger, dur + 0.3);
  }

  get alive() { return this.members.filter((m) => m.enemy && m.alive); }

  // one of theirs (`kind` 'fighter' or 'wrecker', for `tower`) or ours (`side` 'will', `kind` their name)
  add(opts) {
    const m = new Member(this, opts);
    this.members.push(m);
    return m;
  }

  // the right to attack: at most two of theirs at Hal at once, one at each of ours
  take(m) {
    const f = m.foe ?? this.hal;
    if (m.token) { if (m.token === f) return true; this.release(m); }
    let set = this.tokens.get(f);
    if (!set) this.tokens.set(f, (set = new Set()));
    if (set.size >= (f.isHal ? TOKENS : f.st?.hp > 250 ? 2 : 1)) return false; // (the big ones of ours, Atrocitus, Kilowog, Larfleeze: two at once)
    set.add(m);
    m.token = f;
    return true;
  }
  release(m) { if (m.token) this.tokens.get(m.token)?.delete(m); m.token = null; }

  halChest() { const c = (this._chest ??= V(0, 0, 0)).copy(this.player.position); c.y += 1.25; return c; }

  // a line from one of them to a point, past the others (the towers, the shield block it)
  sees(m, point) {
    const from = _b.copy(m.pos);
    from.y += m.hips;
    _a.subVectors(point, from);
    const len = _a.length();
    const hit = this.physics.world.castRay(new RAPIER.Ray(from, _a.divideScalar(len)), len, true, undefined, undefined, m.col, undefined, (c) => c.handle !== this.player.collider?.handle && !this.isMember(c));
    return !hit || hit.timeOfImpact > len - 0.8;
  }
  isMember(c) { return this.members.some((m) => m.col === c); }

  // the height of whatever fixed thing is under a point (the floor of the battle's space if nothing is)
  groundUnder(p) {
    const hit = this.physics.world.castRay(new RAPIER.Ray({ x: p.x, y: p.y + 1.5, z: p.z }, { x: 0, y: -1, z: 0 }), 400, true, undefined, undefined, undefined, undefined, (c) => c.handle !== this.player.collider?.handle && !this.isMember(c) && !c.isSensor() && c.parent()?.isFixed?.() !== false);
    return hit ? p.y + 1.5 - hit.timeOfImpact : this.floor;
  }

  removeBody(m) {
    if (!m.rb) return;
    const i = this.physics.dynamics.indexOf(m.dyn);
    if (i >= 0) this.physics.dynamics.splice(i, 1);
    this.physics.world.removeRigidBody(m.rb);
    m.rb = null;
    m.col = null;
  }

  // inside the battle's space, out of the battery and the towers
  keep(goal, m) {
    const c = this.centre, dx = goal.x - c.x, dz = goal.z - c.z, r = Math.hypot(dx, dz);
    if (r > this.radius) { goal.x = c.x + (dx * this.radius) / r; goal.z = c.z + (dz * this.radius) / r; }
    goal.y = Math.max(goal.y, this.floor);
    for (const s of this.solids) {
      _a.subVectors(goal, s);
      const d = _a.length();
      if (d < s.r + 6) goal.copy(s).addScaledVector(_a.divideScalar(d || 1), s.r + 6);
    }
    // the towers: out from a column, over or under a platform, out from a shaft
    for (const tw of this.towers) {
      const ddx = goal.x - tw.x, ddz = goal.z - tw.z, d = Math.hypot(ddx, ddz) || 1;
      const out = (r) => { goal.x = tw.x + (ddx / d) * r; goal.z = tw.z + (ddz / d) * r; };
      if (goal.y > tw.top - 2 && goal.y < tw.col.top + 4 && d < tw.col.r + 3) out(tw.col.r + 3);
      else if (goal.y > tw.top - 9 && goal.y < tw.top + 2.5 && d < tw.w * 1.5 + 1.5) goal.y = goal.y > tw.top - 4 ? tw.top + 2.5 : tw.top - 9;
      else if (goal.y <= tw.top - 9 && d < tw.w * 0.5 + 3) out(tw.w * 0.5 + 3);
    }
    void m;
  }

  // a Red's blood out of a mouth along `dir` for a frame (the fight's spews and the story's): the stream and its flame
  spewFx(from, dir, dt, k = 1) {
    const sp = SPEW.speed;
    this.blood.emit(Math.max(1, Math.round(dt * 180 * k)), (q, v) => {
      const o = Math.random() * 0.3;
      q[0] = from.x + dir.x * o; q[1] = from.y + dir.y * o; q[2] = from.z + dir.z * o;
      const s = sp * (0.85 + Math.random() * 0.3);
      v[0] = dir.x * s + (Math.random() - 0.5) * 1.4; v[1] = dir.y * s + (Math.random() - 0.5) * 1.4; v[2] = dir.z * s + (Math.random() - 0.5) * 1.4;
    }, { life: 0.6, size: [0.07 * k, 0.2 * k], color: BLOOD });
    this.blood.emit(Math.max(1, Math.round(dt * 50 * k)), (q, v) => {
      q[0] = from.x; q[1] = from.y; q[2] = from.z;
      const s = sp * (0.25 + Math.random() * 0.3);
      v[0] = dir.x * s + (Math.random() - 0.5) * 4; v[1] = dir.y * s + (Math.random() - 0.5) * 4; v[2] = dir.z * s + (Math.random() - 0.5) * 4;
    }, { life: 0.4, size: [0.22 * k, 0.5 * k], color: FLAME });
  }

  // the stream a spew draws: one for each that spews (or the story's, for Atrocitus), kept
  streamFor(owner) {
    if (!owner.stream) { owner.stream = spewStream(); this.scene.add(owner.stream); }
    const st = owner.stream, cam = this.engine.camera;
    st.show ??= (from, dir, reach, k, width = 0.85) => { st.visible = k > 0; st.userData.u.uTime.value = this.engine.time; st.userData.u.uOpacity.value = k; st.userData.span(from, _c.copy(from).addScaledVector(dir, reach), cam, width); };
    return st;
  }

  // a Red's tell: red light gathering at a point (its mouth, its hands)
  gather(at, k, size = 1, color = [[3.4, 0.4, 0.12, 1], [1.2, 0.04, 0.02, 0]]) {
    if (Math.random() > 0.65) return;
    this.flare.emit(1, (q, v) => { q[0] = at.x; q[1] = at.y; q[2] = at.z; v[0] = v[1] = v[2] = 0; }, { life: 0.12, size: [(0.2 + 0.5 * Math.min(1, k)) * size, 0], color });
  }

  // an Orange Lantern feeding on him: the ring's green light pulled out of his hand into its own
  feedFx(m, f = this.hal) {
    const from = (f.isHal ? this.player.rig : f.rig).bonePosition('hand_R', _a), to = m.rig.bonePosition('hand_R', _b);
    this.sparks.emit(2, (q, v) => { const s = Math.random(); q[0] = from.x + (to.x - from.x) * s * 0.3; q[1] = from.y + (to.y - from.y) * s * 0.3; q[2] = from.z + (to.z - from.z) * s * 0.3; v[0] = (to.x - q[0]) * 4; v[1] = (to.y - q[1]) * 4; v[2] = (to.z - q[2]) * 4; }, { life: 0.25, size: [0.06, 0.02], color: FED });
  }

  // one of the dead with its hand in his chest: his light pulled out of him as dark motes into its hand
  heartFx(m, f = this.hal) {
    const from = this.chestOf(f, _a).clone(), to = m.rig.bonePosition('hand_R', _b);
    this.ash.emit(1, (q, v) => { const s = Math.random() * 0.3; q[0] = from.x + (to.x - from.x) * s; q[1] = from.y + (to.y - from.y) * s; q[2] = from.z + (to.z - from.z) * s; v[0] = (to.x - q[0]) * 3; v[1] = (to.y - q[1]) * 3; v[2] = (to.z - q[2]) * 3; }, { life: 0.3, size: [0.1, 0.03], color: ASH });
    this.sparks.emit(1, (q, v) => { q[0] = from.x; q[1] = from.y; q[2] = from.z; v[0] = (to.x - from.x) * 3; v[1] = (to.y - from.y) * 3; v[2] = (to.z - from.z) * 3; }, { life: 0.25, size: [0.05, 0.01], color: FED });
  }

  // how far a stream from `from` along `dir` gets before something solid stops it (a rock; not the shield, not one of
  // them, not Hal)
  reachOf(m, from, dir, max) {
    const P = this.powers;
    const hit = this.physics.world.castRay(new RAPIER.Ray(from, dir), max, true, undefined, undefined, m.col ?? undefined, undefined, (c) => c.handle !== this.player.collider?.handle && !this.isMember(c) && !P.bounds?.has(c.handle) && !(P.shield && c.handle === P.shield.col?.handle) && !this.physics.dynamics.some((d) => d.body?.handle === c.parent()?.handle));
    return hit ? hit.timeOfImpact : max;
  }

  // the bolt's tell: the ring's light gathering
  charge(m, k) {
    if (Math.random() > 0.6) return;
    const at = m.hand;
    this.flare.emit(1, (q, v) => { q[0] = at.x; q[1] = at.y; q[2] = at.z; v[0] = v[1] = v[2] = 0; }, { life: 0.12, size: [0.25 + 0.6 * Math.min(1, k), 0], color: m.side === 'death' ? SPARK.death : [[3, 2, 0.4, 1], [1.5, 0.6, 0.05, 0]] });
    if (m.side === 'death') this.ash.emit(1, (q, v) => { q[0] = at.x; q[1] = at.y; q[2] = at.z; v[0] = (Math.random() - 0.5) * 0.5; v[1] = 0.3; v[2] = (Math.random() - 0.5) * 0.5; }, { life: 0.4, size: [0.15, 0.35], color: ASH });
  }

  fire(m, from) {
    const f = m.action?.foe ?? m.foe ?? this.hal, p = this.player, at = this.chestOf(f, V(0, 0, 0)), lead = from.distanceTo(at) / BOLT.speed;
    if (f.isHal ? p.flying : true) at.addScaledVector(this.velOf(f), lead * 0.8);
    at.x += (Math.random() - 0.5) * 0.9; at.y += (Math.random() - 0.5) * 0.6; at.z += (Math.random() - 0.5) * 0.9;
    const vel = at.sub(from).normalize().multiplyScalar(BOLT.speed);
    const dead = m.side === 'death';
    this.bolts.push({ side: dead ? 'death' : 'fear', enemy: true, pos: from.clone(), prev: from.clone(), vel, t: 0, owner: m, foe: f });
    this.flare.emit(5, (q, v) => { q[0] = from.x; q[1] = from.y; q[2] = from.z; v[0] = vel.x * 0.05 + (Math.random() - 0.5); v[1] = vel.y * 0.05 + (Math.random() - 0.5); v[2] = vel.z * 0.05 + (Math.random() - 0.5); }, { life: 0.16, size: [0.3, 0], color: dead ? SPARK.death : [[4, 2.6, 0.5, 1], [2, 0.7, 0.05, 0]] });
    this.audio.droneShot?.();
  }

  // one of ours' bolt at one of theirs (`spread`: off its line by so much, and not homing: a fan's outer shards)
  allyBolt(m, target, { spread = 0, damage = null, miss = ALLY.miss } = {}) {
    const from = m.ringAt(V(0, 0, 0)), at = (target.tg?.position ?? target.pos).clone();
    const missed = !spread && Math.random() < miss;
    if (missed) at.add(_a.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).setLength(3 + Math.random() * 2));
    const vel = at.sub(from).normalize();
    if (spread) vel.applyAxisAngle(_Y, spread).normalize();
    vel.multiplyScalar(ALLY.speed);
    this.bolts.push({ side: BOLT_COL[m.bolt] && m.bolt !== 'death' ? m.bolt : 'will', light: m.bolt ?? 'will', pos: from.clone(), prev: from.clone(), vel, t: 0, owner: m, target: missed || spread ? null : target, damage, loose: !!spread });
  }

  lanceFor(m) {
    if (!m.lanceMesh) {
      m.lanceMesh = fearLight(constructMesh(new THREE.OctahedronGeometry(1, 0).scale(0.14, 0.14, 1.5), { uPattern: 0, outline: 0.02 }));
      // (the dead's, Amon's: his father's yellow gone black)
      if (m.side === 'death') for (const u of [m.lanceMesh.userData.u, m.lanceMesh.userData.ou]) { u.uColor.value.setRGB(0.02, 0.018, 0.03); u.uRim.value.setRGB(0.55, 0.5, 0.8); }
      this.scene.add(m.lanceMesh);
    }
    m.lanceMesh.userData.set('uForm', 0);
    return m.lanceMesh;
  }

  // a cage of green light round one of the beaten (eight bars, a ring top and bottom)
  cageFor(m) {
    const g = new THREE.Group(), parts = [], h = m.hips * 2 + 0.4, r = 0.75;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2, bar = constructMesh(new THREE.CylinderGeometry(0.035, 0.035, h, 6), { uPattern: 0, outline: 0.01 });
      bar.position.set(Math.sin(a) * r, 0, Math.cos(a) * r);
      g.add(bar); parts.push(bar);
    }
    for (const y of [-h / 2, h / 2]) { const ring = constructMesh(new THREE.TorusGeometry(r, 0.045, 6, 32).rotateX(Math.PI / 2), { uPattern: 0, outline: 0.01 }); ring.position.y = y; g.add(ring); parts.push(ring); }
    this.scene.add(g);
    return { group: g, set: (k) => { for (const p of parts) { p.userData.set('uForm', k); p.userData.set('uTime', this.engine.time); } }, remove: () => g.removeFromParent() };
  }

  updateBolts(dt) {
    const world = this.physics.world, P = this.powers, player = this.player;
    const keep = [];
    for (const b of this.bolts) {
      b.t += dt;
      b.prev.copy(b.pos);
      if (b.back && b.owner.alive) b.vel.lerp(_a.subVectors(b.owner.tg.position, b.pos).setLength(BOLT.speed * 1.3), Math.min(1, dt * 8));
      if (!b.enemy && b.target?.alive) b.vel.lerp(_a.subVectors(b.target.tg?.position ?? b.target.pos, b.pos).setLength(ALLY.speed), Math.min(1, dt * 4));
      b.pos.addScaledVector(b.vel, dt);
      let done = b.t > BOLT.life;
      if (!b.enemy) {
        const tg = b.target;
        if (tg?.alive && b.pos.distanceTo(tg.tg?.position ?? tg.pos) < 1.1) {
          this.allyHit(tg, b.owner, b.pos, b.damage);
          done = true;
        } else if (b.loose) {
          // (a fan's shard: whichever of theirs it meets)
          for (const o of this.members) if (o.enemy && o.alive && o.tg && b.pos.distanceTo(o.tg.position) < 1.0) { this.allyHit(o, b.owner, b.pos, b.damage); done = true; break; }
        }
      } else if (b.foe && !b.foe.isHal && !b.back) {
        // (at one of ours: its guard, or it's hit; and anything solid in the way stops it)
        if (b.foe.alive && segDist(b.prev, b.pos, this.chestOf(b.foe, _c)) < 0.85) {
          const g = guardWill(b.foe, b.owner, this);
          if (g) { this.impact(b.pos, b.foe.bolt ?? 'will'); this.audio.shieldHit?.(0.25); } else hurtWill(b.foe, BOLT.damage, b.prev, b.owner, this);
          done = true;
        } else {
          _a.subVectors(b.pos, b.prev);
          const len = _a.length();
          if (len > 1e-5 && world.castRay(new RAPIER.Ray(b.prev, _a.divideScalar(len)), len, true, undefined, undefined, b.owner.col ?? undefined, undefined, (c) => !this.isMember(c) && !P.bounds?.has(c.handle) && c.handle !== player.collider?.handle)) { this.impact(b.pos, b.side); done = true; }
        }
      } else if (b.back) {
        if (b.owner.alive && b.pos.distanceTo(b.owner.tg.position) < 1.0) {
          P.dealDamage(b.owner.tg, BOLT.back, b.pos.clone(), b.vel.clone().normalize(), 'parried');
          if (b.owner.alive && b.owner.exposed <= 0) b.owner.expose(1.2);
          done = true;
        } else if (b.t > 1.6) done = true;
      } else if (!done) {
        _a.subVectors(b.pos, b.prev);
        const len = _a.length();
        if (len > 1e-5) {
          const hit = world.castRay(new RAPIER.Ray(b.prev, _a.divideScalar(len)), len, true, undefined, undefined, b.owner.col ?? undefined, undefined, (c) => !this.isMember(c) && !P.bounds?.has(c.handle));
          if (hit) {
            const at = b.prev.clone().addScaledVector(_a, hit.timeOfImpact), h = hit.collider.handle;
            if (P.shield && h === P.shield.col.handle) {
              if (P.guardHit(b.prev, at) === 'parry' && b.owner.alive) { b.back = true; b.t = 0; b.pos.copy(at); b.vel.negate(); keep.push(b); this.audio.clash?.(); continue; }
              if (!P.shield.blocks(b.prev)) P.shield.ripple(at);
              this.audio.shieldHit?.(0.5);
            } else if (h === player.collider?.handle) { P.damage(BOLT.damage, b.prev); this.onHurtHal?.(b.owner); }
            this.impact(at, b.side);
            done = true;
          }
        }
        if (!done && !b.whizzed && b.pos.distanceTo(this.halChest()) < 1.6) { b.whizzed = true; this.audio.whiz?.(); }
      }
      if (!done) keep.push(b);
    }
    this.bolts = keep;
    for (const side of Object.keys(this.boltMesh)) {
      const mesh = this.boltMesh[side];
      let n = 0;
      for (const b of keep) {
        if (b.side !== side || n >= 96) continue;
        _q.setFromUnitVectors(_Z, _a.copy(b.vel).normalize());
        _m.compose(b.pos, _q, _s);
        mesh.setMatrixAt(n++, _m);
      }
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  // one of ours hits one of theirs: it stings, and may break a chain (`dmg`: a blow's, not its bolt's)
  allyHit(m, by, at, dmg = null) {
    if (!m.tg) { this.impact(at, 'will'); return; } // (at something that isn't one of theirs: Parallax)
    if (!m.alive) return;
    m.lastBy = by;
    this.turnOn(m, by);
    const damage = dmg ?? by.damage;
    // (green light is the orange's food, as Hal's constructs are: violet it can't take)
    if (m.side === 'avarice' && m.stilled <= 0 && m.exposed <= 0 && by.bolt !== 'love') { m.eat(damage, at, 'bolt'); return; }
    // (the dead: the bolt's light marks it, or with another's ends it; apart, it only scatters it)
    if (m.side === 'death') {
      if (m.lightHit(by.bolt ?? 'will', at, damage)) { this.impact(at, BOLT_COL[by.bolt] ? by.bolt : 'will'); return; }
      if (m.state === 'apart') { m.scatter(at); return; }
    }
    if (by.pos && damage >= 3) react(m.anim,m.pos.clone().sub(by.pos),Math.min(9,damage*.65));
    m.tg.health -= damage * (m.exposed > 0 ? 1.6 : 1);
    m.flash = 0.12;
    if (m.state === 'chain' && Math.random() < ALLY.breaks) { m.breakChain(); m.state = 'arrive'; m.stagger = 0.5; }
    if (m.state === 'tear' && Math.random() < ALLY.breaks) m.breakChain();
    this.impact(at, SPARK[by.bolt] ? by.bolt : 'will');
    if (m.tg.health <= 0) { if (m.side === 'death') m.apart(_a.subVectors(m.pos, by.pos).normalize()); else m.beaten(_a.subVectors(m.pos, by.pos).normalize()); }
  }

  impact(at, side) {
    this.sparks.emit(12, (p, v) => { p[0] = at.x; p[1] = at.y; p[2] = at.z; v[0] = (Math.random() - 0.5) * 5; v[1] = Math.random() * 4; v[2] = (Math.random() - 0.5) * 5; }, { life: 0.4, size: [0.06, 0], color: SPARK[side] });
  }

  // the chains, from each chained wrecker's ring to its anchor on the column: links along a sagging line, each turned
  // a quarter about the line from the one before, as many as the chain has reached
  updateChains(t) {
    let n = 0, nd = 0;
    const mesh = this.links, dark = this.darkLinks;
    for (const m of this.members) {
      if (!m.alive || m.chainK <= 0 || !m.anchor) continue;
      if (m.side === 'death') {
        // (Abin Sur's: taut, shivering, straight to what it's on)
        const from = m.ringAt(_b), to = m.anchor, len = from.distanceTo(to), count = Math.min(60, Math.ceil(len / CHAIN.link)), dir = _c.subVectors(to, from).normalize().clone();
        const shown = Math.floor(count * m.chainK);
        for (let i = 0; i < shown && nd < 300; i++) {
          const s = (i + 0.5) / count;
          _a.lerpVectors(from, to, s).addScaledVector(_X, Math.sin(t * 40 + i) * 0.015);
          _q.setFromUnitVectors(_Y, dir).multiply(_qa.setFromAxisAngle(_Y, (i % 2) * Math.PI / 2)).multiply(_qb.setFromAxisAngle(_X, Math.PI / 2));
          _m.compose(_a, _q, _s);
          dark.setMatrixAt(nd++, _m);
        }
        continue;
      }
      const from = m.ringAt(_b), to = m.anchor, len = from.distanceTo(to), count = Math.min(80, Math.ceil(len / CHAIN.link));
      _c.subVectors(to, from).normalize();
      const shown = Math.floor(count * m.chainK);
      const sag = len * 0.04 * (1 + 0.3 * Math.sin(t * 6 + m.orbit)), dir = _c.clone();
      for (let i = 0; i < shown && n < 900; i++) {
        const s = (i + 0.5) / count;
        _a.lerpVectors(from, to, s).y -= Math.sin(s * Math.PI) * sag;
        _q.setFromUnitVectors(_Y, dir).multiply(_qa.setFromAxisAngle(_Y, (i % 2) * Math.PI / 2)).multiply(_qb.setFromAxisAngle(_X, Math.PI / 2));
        _m.compose(_a, _q, _s);
        mesh.setMatrixAt(n++, _m);
      }
    }
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
    dark.count = nd;
    dark.instanceMatrix.needsUpdate = true;
  }

  // a black construct fist where a slam lands (Abin Sur's): out of nothing and gone again
  fistFx(m, at) {
    const f = (this._fist ??= (() => { const g = constructMesh(new THREE.BoxGeometry(0.55, 0.5, 0.7), { uPattern: 0, outline: 0.03 }); for (const u of [g.userData.u, g.userData.ou]) { u.uColor.value.setRGB(0.02, 0.018, 0.03); u.uRim.value.setRGB(0.55, 0.5, 0.8); } g.visible = false; this.scene.add(g); return g; })());
    f.visible = true;
    f.position.copy(at).lerp(m.pos.clone().setY(m.pos.y + m.hips), 0.35);
    f.lookAt(at);
    f.userData.t0 = this.engine.time;
    f.userData.set('uForm', 1);
    this.ash.emit(18, (q, v) => { q[0] = at.x; q[1] = at.y; q[2] = at.z; v[0] = (Math.random() - 0.5) * 5; v[1] = Math.random() * 3; v[2] = (Math.random() - 0.5) * 5; }, { life: 0.7, size: [0.2, 0.5], color: ASH });
  }

  update(dt, t) {
    if (this.paused || dt <= 0) return;
    for (const tw of this.towers) tw.wreckers = 0;
    for (const m of this.members) if (m.dropBody) { m.dropBody = false; this.removeBody(m); }
    for (const m of this.members) m.update(dt, t);
    for (const m of this.members) if (m.gone) { m.dispose(); this.onGone?.(m); }
    this.members = this.members.filter((m) => !m.gone);
    this.updateBolts(dt);
    this.updateChains(t);
    if (this._fist?.visible) { const k = (this.engine.time - this._fist.userData.t0) / 0.35; this._fist.userData.set('uOpacity', Math.max(0, 1 - k)); this._fist.userData.set('uTime', this.engine.time); if (k >= 1) this._fist.visible = false; }
    const cam = this.engine.camera, r = this.engine.renderer;
    this.sparks.update(dt, t, cam, r);
    this.flare.update(dt, t, cam, r);
    this.blood.update(dt, t, cam, r);
    this.ash.update(dt, t, cam, r);
  }

  // one of them taken out of the battle by the story (not beaten: its rig handed back through onGone)
  drop(m) {
    const i = this.members.indexOf(m);
    if (i < 0) return;
    this.members.splice(i, 1);
    this.release(m);
    m.alive = false;
    m.dispose();
    m.lanceMesh?.removeFromParent();
    this.onGone?.(m);
  }

  clear() {
    for (const m of this.members) m.dispose();
    for (const m of this.members) m.lanceMesh?.removeFromParent();
    this.members = [];
    this.bolts = [];
    this.tokens.clear();
  }

  // (the names it gives what it adds; and a member to Styles.js's moves, which reach into the battle)
  byId(id) { return this.target(id); }

  // how much of one of ours' light takes hold of one of the dead: a bolt's with up to three of ours beside Hal (Zamaron's
  // fight ran out its time when it took three, Korugar's took 106 s at two), more the more of ours there are (the street's
  // six ended it in a third of its time with one; the lake's ten in 14 s with two)
  holdFor() {
    if (this._holdT !== this.engine.time) { const n = this.members.filter((o) => o.side === 'will' && o.alive && o.mode !== 'hold').length; this._holdT = this.engine.time; this._hold = n <= 3 ? 6 : Math.min(24, 2 * n + 1); }
    return this._hold;
  }
}

// A Red's blood in flight: a ribbon turned to the eye (as the Energy Blast's is, powers/Constructs.js), from the mouth
// out to where it reaches, widening as it goes; its body deep red with a hot core near the mouth, gobs rushing out along
// it, its edge ragged, breaking up toward its end.
const SPEW_SEG = 24;
export function spewStream() {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((SPEW_SEG + 1) * 2 * 3), 3));
  const uv = new Float32Array((SPEW_SEG + 1) * 2 * 2), idx = [];
  for (let i = 0; i <= SPEW_SEG; i++) {
    uv.set([i / SPEW_SEG, 0, i / SPEW_SEG, 1], i * 4);
    if (i < SPEW_SEG) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(idx);
  const u = { uTime: { value: 0 }, uOpacity: { value: 0 }, uLen: { value: 1 } };
  const mat = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform float uTime, uOpacity, uLen;
      varying vec2 vUv;
      float h1(float x) { return fract(sin(x * 127.1) * 43758.5453); }
      float n1(float x) { float i = floor(x), f = fract(x); return mix(h1(i), h1(i + 1.0), f * f * (3.0 - 2.0 * f)); }
      void main() {
        float s = vUv.x, along = s * uLen, x = vUv.y * 2.0 - 1.0;
        float flow = n1(along * 0.9 - uTime * 28.0) * 0.6 + n1(along * 2.6 - uTime * 43.0) * 0.4;
        float edge = x + (n1(along * 1.6 + uTime * 11.0) - 0.5) * 0.5 * s;
        float body = 1.0 - smoothstep(0.25 - 0.1 * s, 0.95, abs(edge));
        float core = exp(-edge * edge * 9.0) * (1.0 - 0.75 * s);
        float broken = smoothstep(0.4, 0.95, s) * (1.0 - smoothstep(0.35, 0.62, flow));
        float ends = smoothstep(0.0, 0.06, s) * (1.0 - smoothstep(0.78, 1.0, s));
        vec3 col = vec3(0.6, 0.025, 0.012) * body * (0.55 + 0.6 * flow) + vec3(1.5, 0.22, 0.05) * core * (0.7 + 0.3 * flow);
        gl_FragColor = vec4(col * ends * (1.0 - broken) * uOpacity, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 23;
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.userData.u = u;
  const _d = new THREE.Vector3(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _t = new THREE.Vector3();
  mesh.userData.span = (a, b, camera, width) => {
    const pos = geo.attributes.position, len = Math.max(1e-3, _d.subVectors(b, a).length());
    _d.divideScalar(len);
    u.uLen.value = len;
    for (let i = 0; i <= SPEW_SEG; i++) {
      const k = i / SPEW_SEG;
      _p.copy(a).addScaledVector(_d, len * k);
      _s.crossVectors(_d, _t.subVectors(camera.position, _p));
      if (_s.lengthSq() < 1e-6 * Math.max(1e-6, _t.lengthSq())) _s.crossVectors(_d, Math.abs(_d.y) < 0.9 ? _Y : _X);
      _s.normalize();
      const w = width * (0.12 + 0.88 * Math.sqrt(k)); // (a cone: narrow at the mouth)
      pos.setXYZ(i * 2, _p.x - _s.x * w, _p.y - _s.y * w, _p.z - _s.z * w);
      pos.setXYZ(i * 2 + 1, _p.x + _s.x * w, _p.y + _s.y * w, _p.z + _s.z * w);
    }
    pos.needsUpdate = true;
  };
  return mesh;
}
