import * as THREE from 'three';
import { clamp, damp, ease } from '../engine/Time.js';
import { makePose, copyPose } from '../characters/Poses.js';
import { Body } from './Gym.js';

// Part Eight's fist fight (`rematch`, ours): both rings run dry over Civic Plaza and it ends in the street, two men
// with their fists. Two boxers driven by the gym's `Body` (story/Gym.js: the root placed by the hips, the feet and
// hands on marks by IK after the pose, finger bones curled into fists), squared up on one line, the camera side on.
// The fight is the game's: block, then strike. His punches are read by their wind-up (the hand drawn back, the
// shoulder turned): covered (F, or the right button), one costs little; covered as it lands (within a third of a
// second), it's knocked aside and he's thrown off balance, open for a flurry. Punched while he's set, he covers, and
// twice in a row he answers. Hal down to nothing is knocked down, not out: he gets up, and Sinestro has his breath back.
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const GUARD = makePose({ sx: 0.14, cx: 0.06, cy: 0.32, nx: 0.16, ny: -0.12, kx: 0.06 });
const FIST = [1.45, 1.55, 0.75], KNUCKLES = 0.085; // (the fist's curl; the wrist to the knuckles' face)
// each punch: the hand, its wind-up, its reach out and back, where on him it goes (`at`: the head or the body), its
// weight (`dmg`: to him when it lands clean; `hurt`: to Hal), the turn it puts into the chest (`cy`) and hips (`hry`)
const PUNCH = {
  jab: { s: 'L', wind: 0.3, ext: 0.12, ret: 0.18, at: 'head', kind: 'straight', cy: -0.22, dmg: 8, hurt: 9 },
  cross: { s: 'R', wind: 0.4, ext: 0.15, ret: 0.21, at: 'head', kind: 'straight', cy: 0.5, hry: 0.25, pivot: 'R', dmg: 12, hurt: 13 },
  hook: { s: 'L', wind: 0.45, ext: 0.17, ret: 0.22, at: 'head', kind: 'hook', cy: -0.55, hry: -0.22, pivot: 'L', dmg: 14, hurt: 15 },
  body: { s: 'R', wind: 0.38, ext: 0.16, ret: 0.22, at: 'body', kind: 'straight', cy: 0.42, hry: 0.2, dip: 0.09, pivot: 'R', dmg: 10, hurt: 11 },
  upper: { s: 'R', wind: 0.42, ext: 0.17, ret: 0.24, at: 'chin', kind: 'upper', cy: 0.38, dip: 0.07, dmg: 18, hurt: 16 },
};
const PARRY = 0.38; // (covered this long before a punch lands, or less: it's knocked aside)
const GAP = 0.9; // between their stances' middles (the gym's reach: a jab lands at full stretch)

// One of them: his body, his stance on the line (`c` his stance's middle, `f` toward the other), his hands
class Boxer {
  // (`guard`: [down, forward] in metres for his guard against his head's bone: a scan's head sits differently, and
  // Abin Sur's scan's put Sinestro's fists over his mouth and nose)
  constructor(rig, anim, root, { floor, at, facing, name, guard = [0, 0] }) {
    this.rig = rig;
    this.name = name;
    this.guard = guard;
    this.floor = floor;
    this.B = new Body(rig, anim, root);
    this.P = this.B.pose;
    copyPose(this.P, GUARD);
    this.ST = { t: Math.random() * 3, bob: 0, lean: 0, hry: 0, dip: 0, shift: V(0, 0, 0), back: 0, side: 0, cover: 0, open: 0, down: 0 };
    this.ph = { L: 0, R: 0 };
    this.aim = { L: null, R: null };
    this.kindOf = { L: 'straight', R: 'straight' };
    this.wind = { L: 0, R: 0 };
    this.punch = null; // { name, pu, t, phase: 'wind' | 'ext' | 'ret' }
    this.setMarks(at, facing);
    const ankle = rig.restPos.foot_L.y * this.B.scale;
    this.ankle = ankle;
    rig.root.updateMatrixWorld(true);
    for (const s of ['L', 'R']) {
      const f = this.B.feet[s];
      f.p.copy(this.M[s]).setY(floor + ankle);
      f.yaw = this.M[`y${s}`];
      f.pitch = s === 'R' ? 0.18 : 0;
      f.pole = V(Math.sin(f.yaw), 0.4, Math.cos(f.yaw));
      f.w = 1;
    }
    this.B.R.hips = this.hipsAt();
    this.B.R.q.setFromAxisAngle(UP, this.M.rootYaw);
    for (const s of ['L', 'R']) this.setHand(s);
    this.B.each = (dt) => this.each(dt);
  }

  // the stance's marks: the feet bladed (the left foot forward), the hips, the root's turn (the lead shoulder to him)
  setMarks(c, f) {
    const r = V(0, 0, 0).crossVectors(f, UP).normalize(), yaw = Math.atan2(f.x, f.z);
    this.M = {
      c: c.clone(), f: f.clone(), r, yaw, rootYaw: yaw - 0.55,
      L: c.clone().addScaledVector(f, 0.19).addScaledVector(r, -0.1), R: c.clone().addScaledVector(f, -0.2).addScaledVector(r, 0.17),
      yL: yaw - 0.25, yR: yaw - 1.0,
    };
  }

  hipsAt() {
    const M = this.M, ST = this.ST;
    return M.c.clone().addScaledVector(M.f, -0.01 + ST.shift.dot(M.f)).addScaledVector(M.r, 0.03 + ST.shift.dot(M.r))
      .setY(this.floor + this.rig.hipsHeight * this.B.scale - 0.07 - ST.dip + ST.bob - 0.28 * ST.down);
  }

  head(out = V(0, 0, 0)) { return this.rig.bonePosition('head', out); }

  // where on him a punch goes, the side facing the other man: his face, his chin, his ribs
  target(at, from, out = V(0, 0, 0)) {
    const f = this.M.f;
    if (at === 'body') return this.rig.bonePosition('chest', out).addScaledVector(f, 0.12).add(V(0, -0.12, 0));
    this.head(out).addScaledVector(f, 0.1);
    if (at === 'chin') out.y -= 0.08;
    // (covered: the punch meets his gloves before his face)
    if (this.ST.cover > 0.5) out.addScaledVector(f, 0.08);
    return out;
  }

  // the hands: the guard (by his head, forward), the cover (up at his brow, elbows in), dropped when he's thrown off
  // balance; out to a mark when he punches
  setHand(s) {
    const B = this.B, h = B.hands[s], k = s === 'L' ? 1 : -1, ST = this.ST;
    h.grip.set(0, 0, 0);
    h.curl = B.fingers.sides[s] ? FIST : [0, 0, 0];
    h.shrink = 1;
    h.w = 1;
    h.pole = () => {
      const M = this.M;
      if (this.ph[s] > 0.2 && this.kindOf[s] === 'hook') return V(0, 0.55, 0).addScaledVector(M.r, -0.85 * k);
      return V(0, -1, 0).addScaledVector(M.r, -0.5 * k).addScaledVector(M.f, -0.3);
    };
    const rest = (out) => {
      const M = this.M, hd = this.head(V(0, 0, 0)), [dn, fw] = this.guard;
      const g = hd.clone().addScaledVector(M.f, (s === 'L' ? 0.27 : 0.2) + fw).addScaledVector(M.r, -0.1 * k).add(V(0, (s === 'L' ? -0.1 : -0.12) - dn, 0));
      const cov = hd.clone().addScaledVector(M.f, 0.15 + fw * 0.6).addScaledVector(M.r, -0.065 * k).add(V(0, 0.01 - dn * 0.4, 0));
      const low = this.rig.bonePosition('chest', V(0, 0, 0)).addScaledVector(M.f, 0.24).addScaledVector(M.r, -0.24 * k).add(V(0, -0.32, 0));
      out.copy(g).lerp(cov, smooth(0, 1, ST.cover)).lerp(low, smooth(0, 1, ST.open * 0.8 + ST.down));
      // (the wind-up: the hand drawn back and a little up, the elbow cocked)
      if (this.wind[s] > 0) out.addScaledVector(M.f, -0.1 * this.wind[s]).add(V(0, 0.025 * this.wind[s], 0)).addScaledVector(M.r, -0.04 * k * this.wind[s]);
      return out;
    };
    h.frame = () => {
      const M = this.M;
      const Ag = M.f.clone().multiplyScalar(0.45).add(V(0, 0.9, 0)).normalize(), Ng = M.r.clone().multiplyScalar(k);
      // (covered, the knuckles up and the palms to his face)
      Ag.lerp(UP, ST.cover).normalize();
      Ng.lerp(M.f.clone().negate(), ST.cover * 0.8).normalize();
      if (!this.aim[s] || this.ph[s] <= 0) return [Ag, Ng];
      const dir = this.aim[s].dir, kind = this.kindOf[s];
      const Ap = dir.clone(), Np = kind === 'straight' ? V(0, -1, 0) : M.f.clone().negate().addScaledVector(M.r, 0.3 * k).normalize();
      if (kind === 'upper') Np.copy(M.f).negate();
      const e = smooth(0.1, 0.9, this.ph[s]);
      return [Ag.lerp(Ap, e).normalize(), Ng.lerp(Np, e).normalize()];
    };
    h.at = () => {
      const g = rest(V(0, 0, 0));
      if (!this.aim[s] || this.ph[s] <= 0) return g;
      const T = this.aim[s].point().addScaledVector(this.aim[s].dir, -KNUCKLES + 0.01);
      const p = g.clone().lerp(T, ease.out(this.ph[s]));
      const arc = Math.sin(Math.PI * this.ph[s]);
      if (this.kindOf[s] === 'hook') p.addScaledVector(this.M.r, -0.16 * k * arc).addScaledVector(this.M.f, -0.05 * arc);
      if (this.kindOf[s] === 'upper') p.y -= 0.14 * arc;
      return p;
    };
  }

  // the stance's life (run by the body each frame, after the pose): the bounce, the turn of a punch, a blow's recoil
  each(dt) {
    const ST = this.ST, P = this.P, B = this.B, M = this.M;
    ST.t += dt;
    ST.bob = 0.012 * Math.sin(ST.t * 2 * Math.PI * 1.5) * (1 - ST.down);
    ST.back = Math.max(0, ST.back - dt * 3.2);
    ST.side = damp(ST.side, 0, 4, dt);
    B.R.hips.copy(this.hipsAt()).addScaledVector(M.f, -0.09 * ST.back);
    B.R.q.setFromAxisAngle(UP, M.rootYaw + 0.25 * ST.side);
    P.cy = GUARD.cy + ST.lean + 0.35 * ST.side;
    P.hry = ST.hry;
    P.sz = 0.04 * Math.sin(ST.t * 1.3);
    // (a blow lands: the head back and turned, the chest back; off balance: leaning back, arms low)
    P.nx = GUARD.nx - 0.42 * ST.back - 0.1 * ST.open + 0.25 * ST.down;
    P.ny = GUARD.ny + 0.3 * ST.side;
    P.cx = GUARD.cx - 0.14 * ST.back - 0.1 * ST.open + 0.3 * ST.down;
    P.sx = GUARD.sx - 0.06 * ST.open + 0.25 * ST.down;
    P.kx = GUARD.kx + 0.6 * ST.down;
  }

  // a blow taken: how hard (0..1) and from which side (+ his right)
  recoil(power, side = 0) {
    this.ST.back = Math.max(this.ST.back, power);
    this.ST.side += side * power;
  }

  // one punch at the other man: wound up (`windK` of its wind-up: a follow-up winds up less), out, and back
  throw(name, other, { windK = 1 } = {}) {
    const pu = PUNCH[name];
    this.punch = { name, pu, t: 0, phase: 'wind', wind: pu.wind * windK, other };
    this.kindOf[pu.s] = pu.kind;
    return this.punch;
  }

  get busy() { return !!this.punch; }

  // the punch's clock: `onLand` asked as the knuckles arrive (it says what they met)
  step(dt, onLand) {
    const p = this.punch;
    if (!p) return;
    const pu = p.pu, s = pu.s, ST = this.ST;
    p.t += dt;
    if (p.phase === 'wind') {
      const k = p.wind > 0 ? clamp(p.t / p.wind) : 1;
      this.wind[s] = smooth(0, 1, k);
      // (the rear shoulder back for a cross: the tell)
      ST.lean = -pu.cy * 0.35 * this.wind[s];
      if (p.t >= p.wind) {
        p.phase = 'ext'; p.t = 0;
        this.aim[s] = { point: () => p.other.target(pu.at, this) };
        const a = this.aim[s].point(), sh = this.rig.bonePosition(`upperArm_${s}`, V(0, 0, 0));
        this.aim[s].dir = a.clone().sub(sh).normalize();
        if (pu.kind === 'hook') this.aim[s].dir.copy(this.M.r).multiplyScalar(s === 'L' ? 1 : -1).addScaledVector(this.M.f, 0.55).normalize();
        if (pu.kind === 'upper') this.aim[s].dir.copy(this.M.f).multiplyScalar(0.6).add(UP.clone().multiplyScalar(0.8)).normalize();
        this.lunge = s === 'R' ? 0.03 : 0.015;
      }
    } else if (p.phase === 'ext') {
      const k = clamp(p.t / pu.ext);
      this.wind[s] = 1 - k;
      this.ph[s] = k;
      ST.lean = pu.cy * ease.out(k);
      ST.hry = (pu.hry ?? 0) * ease.out(k);
      ST.dip = (pu.dip ?? 0) * ease.out(k);
      // (his weight into it as far as it takes to reach)
      const arm = this.rig.restPos[`upperArm_${s}`].distanceTo(this.rig.restPos[`foreArm_${s}`]) + this.rig.restPos[`foreArm_${s}`].distanceTo(this.rig.restPos[`hand_${s}`]);
      if (k > 0.35) {
        const short = this.rig.bonePosition(`upperArm_${s}`, V(0, 0, 0)).distanceTo(this.aim[s].point().addScaledVector(this.aim[s].dir, -KNUCKLES)) - arm * this.B.scale * 0.965;
        this.lunge = Math.min(0.16, Math.max(this.lunge, this.lunge + short * 0.5));
      }
      ST.shift.copy(this.M.f).multiplyScalar(this.lunge * ease.out(k));
      const pf = pu.pivot ? this.B.feet[pu.pivot] : null;
      if (pf) { pf.yaw = this.M[`y${pu.pivot}`] + (pu.pivot === 'R' ? 0.5 : -0.45) * ease.out(k); pf.pitch = (pu.pivot === 'R' ? 0.4 : 0.25) * ease.out(k) + (pu.pivot === 'R' ? 0.18 * (1 - ease.out(k)) : 0); }
      if (k >= 1 && !p.landed) {
        p.landed = true;
        p.met = onLand?.(this, p) ?? 'miss';
        // (knocked aside: the arm thrown wide, and back at once)
        if (p.met === 'parried') { p.phase = 'ret'; p.t = 0; }
      }
      if (p.t >= pu.ext) { p.phase = 'ret'; p.t = 0; }
    } else if (p.phase === 'ret') {
      const k = clamp(p.t / pu.ret), e = 1 - ease.inOut(k);
      this.ph[s] = e;
      ST.lean = pu.cy * e;
      ST.hry = (pu.hry ?? 0) * e;
      ST.dip = (pu.dip ?? 0) * e;
      ST.shift.copy(this.M.f).multiplyScalar(this.lunge * e);
      const pf = pu.pivot ? this.B.feet[pu.pivot] : null;
      if (pf) { pf.yaw = this.M[`y${pu.pivot}`] + (pu.pivot === 'R' ? 0.5 : -0.45) * e; pf.pitch = pu.pivot === 'R' ? 0.18 + 0.22 * e : 0.25 * e; }
      if (k >= 1) { this.ph[s] = 0; this.aim[s] = null; this.wind[s] = 0; ST.lean = ST.hry = ST.dip = 0; ST.shift.set(0, 0, 0); this.punch = null; }
    }
  }

  // a punch cut off (he's knocked off balance, or knocked down): his hand back to his guard
  cancel() {
    const p = this.punch;
    if (!p) return;
    const s = p.pu.s;
    this.ph[s] = 0; this.aim[s] = null; this.wind[s] = 0;
    this.ST.lean = this.ST.hry = this.ST.dip = 0;
    this.ST.shift.set(0, 0, 0);
    for (const side of ['L', 'R']) { const f = this.B.feet[side]; f.yaw = this.M[`y${side}`]; f.pitch = side === 'R' ? 0.18 : 0; }
    this.punch = null;
  }
}

// The fight itself: `hal` and `foe` as { rig, anim, root }, on the street at `at` (the middle between them), Hal
// facing along `facing`; `story` for the input, the ring's health, the HUD, the camera and the sounds; `updaters` the
// scene's (the bodies run there, after the frame's tweens). `run()` resolves when he's down for good.
export class Brawl {
  constructor(story, { hal, foe, at, facing, floor = 0, updaters, side = 1, onBark = null, foeGuard = [0, 0] }) {
    this.S = story;
    this.updaters = updaters;
    this.onBark = onBark;
    const f = facing.clone().setY(0).normalize();
    this.f = f;
    this.at = at.clone();
    this.camSide = side; // (+1: the camera on Hal's right)
    this.hal = new Boxer(hal.rig, hal.anim, hal.root, { floor, at: at.clone().addScaledVector(f, -GAP / 2), facing: f, name: 'hal' });
    this.foe = new Boxer(foe.rig, foe.anim, foe.root, { floor, at: at.clone().addScaledVector(f, GAP / 2), facing: f.clone().negate(), name: 'foe', guard: foeGuard });
    this.health = 1; // (his: to nothing, and he's down)
    this.ai = { t: 0.9, combo: [], blocked: 0, answer: false, open: 0, recover: 0 };
    this.blockAt = -9;
    this.queue = 0;
    this.lastHal = null;
    this.stats = { landed: 0, blocked: 0, parries: 0, took: 0, knockdowns: 0, clean: 0 };
    this.cam = { t: 0 };
  }

  start() {
    this.hal.B.start(0.35, this.updaters);
    this.foe.B.start(0.35, this.updaters);
    this.tick = (dt) => this.update(dt);
    this.updaters.unshift(this.tick); // (before the bodies: their marks set for the frame they're drawn in)
    this.done = new Promise((r) => (this.finish = r));
    return this.done;
  }

  stop() {
    const i = this.updaters.indexOf(this.tick);
    if (i >= 0) this.updaters.splice(i, 1);
    this.hal.B.stop();
    this.foe.B.stop();
  }

  // (how much of a punch gets through: thrown off balance, all of it; coming back from a combination, a third)
  get open() { const ai = this.ai; return ai.open > 0 ? 1 : ai.recover > 0 ? 0.3 : 0; }

  update(dt) {
    if (dt <= 0 || this.over) return;
    const S = this.S, input = S.input, H = this.hal, F = this.foe, ai = this.ai, now = S.engine.time;
    // ---- Hal: the cover held (its start remembered, for the parry), a punch on a click
    const cover = !this.halDown && (input.down('KeyF') || input.down('Mouse2'));
    if (cover && !this.covering) this.blockAt = now;
    this.covering = cover;
    H.ST.cover = damp(H.ST.cover, cover && !H.busy ? 1 : 0, 18, dt);
    if (input.hit('Mouse0') && !this.halDown) this.queue = Math.min(2, this.queue + 1);
    if (this.queue > 0 && !H.busy && !this.halDown && H.ST.back < 0.5) {
      this.queue--;
      // (a flurry: jab, cross, then a hook; one punch alone is a jab)
      const quick = this.lastHal && now - this.lastHal.at < 0.6;
      const name = !quick ? 'jab' : this.lastHal.name === 'jab' ? 'cross' : this.lastHal.name === 'cross' ? 'hook' : 'jab';
      this.lastHal = { name, at: now };
      H.throw(name, F, { windK: 0.25 }); // (his own come quick: the player's reaction is the wind-up)
    }
    H.step(dt, (who, p) => this.landOnFoe(p));
    // ---- him
    ai.open = Math.max(0, ai.open - dt);
    ai.recover = Math.max(0, ai.recover - dt);
    F.ST.open = damp(F.ST.open, ai.open > 0 ? 1 : 0, 10, dt);
    if (!F.busy && ai.open <= 0 && !this.halDown) {
      // (covered while Hal's fists are out at him and he isn't open)
      const threat = H.busy && H.punch.phase !== 'ret';
      F.ST.cover = damp(F.ST.cover, threat ? 1 : 0, 16, dt);
      ai.t -= dt * (this.health < 0.4 ? 1.35 : 1);
      if (ai.answer) { ai.answer = false; F.throw(Math.random() < 0.5 ? 'jab' : 'cross', H, { windK: 0.55 }); this.onBark?.('answer'); }
      else if (ai.combo.length) F.throw(ai.combo.shift(), H, { windK: 0.7 });
      else if (ai.t <= 0) {
        // a combination: one to four, the first wound up the most
        const pick = () => ['jab', 'cross', 'hook', 'body', 'upper'][Math.floor(Math.random() * (this.health < 0.5 ? 5 : 4))];
        const n = 1 + Math.floor(Math.random() * (this.health < 0.5 ? 4 : 3));
        ai.combo = Array.from({ length: n - 1 }, pick);
        F.throw(pick(), H);
        ai.t = 0.9 + Math.random() * 1.1;
      }
    } else F.ST.cover = damp(F.ST.cover, 0, 16, dt);
    const was = F.busy;
    F.step(dt, (who, p) => this.landOnHal(p));
    if (was && !F.busy && !ai.combo.length && ai.open <= 0) ai.recover = 0.45; // (a combination thrown: a moment to come back from it)
    this.camera(dt);
  }

  // Hal's knuckles arriving on him: covered, it's nothing (and twice running, he answers); open, it lands
  landOnFoe(p) {
    const F = this.foe, S = this.S, pu = p.pu, ai = this.ai, at = F.target(pu.at, this.hal);
    const open = this.open, winding = F.punch && F.punch.phase === 'wind';
    if (!open && !winding && F.ST.cover > 0.4) {
      this.stats.blocked++;
      ai.blocked++;
      S.audio.punch?.(0.35);
      F.recoil(0.15);
      if (ai.blocked >= 2) { ai.blocked = 0; ai.answer = true; ai.t = Math.min(ai.t, 0.1); }
      return 'blocked';
    }
    ai.blocked = 0;
    if (ai.open <= 0) ai.recover = 0; // (that moment's only good for one)
    const k = open ? open : 0.1; // (caught winding up: he's set, and it's his that lands)
    const dmg = (pu.dmg / 100) * k * 0.48; // (a flurry after a parry: about a sixth of him)
    this.health = Math.max(0, this.health - dmg);
    this.stats.landed++;
    if (open >= 1) this.stats.clean++;
    S.audio.punch?.(0.9 * k + 0.2);
    S.audio.impact?.(0.25 * k);
    F.recoil(0.45 + 0.5 * k, pu.kind === 'hook' ? (pu.s === 'L' ? 1 : -1) : 0);
    S.director.shake?.(0.08 + 0.1 * k, 0.15);
    S.powers?.sparks?.emit?.(6, (q, v) => { q[0] = at.x; q[1] = at.y; q[2] = at.z; v[0] = (Math.random() - 0.5) * 2; v[1] = Math.random() * 1.5; v[2] = (Math.random() - 0.5) * 2; }, { life: 0.3, size: [0.03, 0], color: [[2.2, 1.6, 1.2, 1], [0.6, 0.3, 0.1, 0]] });
    if (this.health <= 0) this.knockout();
    return 'hit';
  }

  // his knuckles arriving on Hal: covered, a little; covered as it arrives, knocked aside and he's open; or it lands
  landOnHal(p) {
    const H = this.hal, F = this.foe, S = this.S, pu = p.pu, ai = this.ai, now = S.engine.time;
    if (this.covering && H.ST.cover > 0.4) {
      if (now - this.blockAt < PARRY) {
        // knocked aside: off balance, wide open
        this.stats.parries++;
        S.audio.parry?.();
        S.hud?.callout?.('Parry', 'parry');
        S.powers.hitStop = 0.12;
        F.cancel();
        ai.combo = [];
        ai.open = 1.15;
        ai.t = Math.max(ai.t, 1.3);
        F.recoil(0.35, pu.s === 'L' ? -0.6 : 0.6);
        this.onBark?.('parried');
        return 'parried';
      }
      this.stats.blocked++;
      S.audio.punch?.(0.4);
      H.recoil(0.18);
      this.hurt(pu.hurt * 0.12);
      return 'blocked';
    }
    S.audio.punch?.(1);
    S.audio.impact?.(0.35);
    H.recoil(0.75, pu.kind === 'hook' ? (pu.s === 'L' ? -1 : 1) : 0);
    this.hurt(pu.hurt);
    this.onBark?.('hit');
    return 'hit';
  }

  hurt(amount) {
    const P = this.S.powers;
    this.stats.took += amount;
    // (down to nothing: knocked down, not out)
    if (P.health - amount * (P.suited ? 0.55 : 1) <= 1) { P.health = Math.max(P.health, 1); this.knockdown(); return; }
    P.damage(amount, null, 'punch');
  }

  // Hal on the ground a moment; up again, and he's got his breath back
  async knockdown() {
    if (this.halDown) return;
    this.halDown = true;
    this.stats.knockdowns++;
    const H = this.hal, P = this.S.powers;
    H.cancel();
    H.ST.cover = 0;
    this.onBark?.('down');
    const t0 = this.S.engine.time;
    const fall = (dt) => {
      const k = this.S.engine.time - t0;
      H.ST.down = k < 0.4 ? smooth(0, 0.4, k) : k < 1.8 ? 1 : 1 - smooth(1.8, 2.5, k);
      if (k > 2.6) { H.ST.down = 0; const i = this.updaters.indexOf(fall); if (i >= 0) this.updaters.splice(i, 1); }
    };
    this.updaters.unshift(fall);
    this.ai.combo = [];
    this.ai.t = 3.2;
    await new Promise((r) => { const w = () => { if (this.S.engine.time - t0 > 2.6) { const i = this.updaters.indexOf(w); if (i >= 0) this.updaters.splice(i, 1); r(); } }; this.updaters.push(w); });
    P.health = Math.max(P.health, P.maxHealth * 0.45);
    this.health = Math.min(1, this.health + 0.3);
    this.halDown = false;
  }

  knockout() {
    this.over = true;
    this.foe.cancel();
    this.hal.cancel();
    this.finish?.(this.stats);
  }

  // side on to the two of them, a little behind Hal, drifting; in close when he's open
  camera(dt) {
    const d = this.S.director, H = this.hal, F = this.foe, c = this.cam;
    c.t += dt;
    const mid = H.head(V(0, 0, 0)).lerp(F.head(V(0, 0, 0)), 0.5).add(V(0, -0.15, 0));
    const r = V(0, 0, 0).crossVectors(this.f, UP).normalize().multiplyScalar(this.camSide);
    const close = this.ai.open > 0 ? 0.6 : 0;
    c.k = damp(c.k ?? 0, close, 3, dt);
    const want = mid.clone().addScaledVector(r, 3.1 - 0.9 * c.k).addScaledVector(this.f, -1.0 + 0.25 * Math.sin(c.t * 0.21)).add(V(0, 0.12 + 0.08 * Math.sin(c.t * 0.33), 0));
    d.pos.lerp(want, Math.min(1, dt * 3));
    d.look.lerp(mid.clone().addScaledVector(this.f, 0.12), Math.min(1, dt * 5));
  }
}
