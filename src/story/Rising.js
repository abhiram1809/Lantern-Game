import { makePose, copyPose, blendInto, POSES } from '../characters/Poses.js';
import { tween, ease } from '../engine/Time.js';

// Part Ten's dead coming up (story/Crypt.js, Remembrance.js, William.js): what makes a rising violent rather than a slide.
// The black ring doesn't wake a body, it takes it: it seizes (`seize`: the body arched off whatever it lies on, the limbs
// jerking at a rate no living muscle keeps), it's wrenched out of its rest (thrown, not lifted: `throwTo`, a short fast
// arc with an overshoot), it falls under gravity (`fall`), lands hard (POSES.land, a knee and a fist down, `landFx`: the
// impact's ring of dust and grit) and gets up out of the crouch (`riseFrom`). Generators are the animator's (out, t).
// arched back off its rest, the head thrown back, the arms clawed out at the sides, the legs braced: the seizure's peak
export const ARCH = makePose({
  sx: -0.34, cx: -0.42, nx: -0.55, kx: -0.25,
  aL: [0.75, -0.45, -0.2], eL: 0.9, wL: 0.6, aR: [-0.75, -0.45, -0.2], eR: 0.85, wR: 0.6,
  lLx: 0.12, kL: 0.35, lRx: 0.08, kR: 0.5, lLz: 0.1, lRz: -0.1, fL: 0.7, fR: 0.7,
});
// thrown, mid-air: limp-limbed, flung back from the hips, one arm over the head
export const THROWN = makePose({
  sx: -0.2, cx: -0.18, nx: -0.3, kx: -0.12,
  aL: [0.6, 0.55, -0.3], eL: 0.5, aR: [-0.85, -0.15, -0.35], eR: 0.6,
  lLx: -0.55, kL: 0.95, lRx: 0.2, kR: 0.45, lLz: 0.08, lRz: -0.12, fL: 0.6, fR: 0.5,
});
// coming up out of the ground: both arms up through it, clawing, the head back, looking up
export const CLAW_UP = makePose({
  sx: 0.15, cx: -0.18, nx: -0.45, kx: -0.2,
  aL: [0.3, 0.93, 0.2], eL: 0.5, wL: 0.5, aR: [-0.28, 0.94, 0.16], eR: 0.6, wR: 0.5,
  lLx: -0.25, kL: 0.6, lRx: -0.1, kR: 0.45, lLz: 0.05, lRz: -0.05, fL: 0.4, fR: 0.4,
});

// A body taken by a black ring: `base` (how it lies or hangs) toward ARCH as `st.k` rises (0..1), with the limbs and the
// back jerking: two incommensurate shudders and a random twitch every few frames, sharper as k grows. Set st.k from a
// tween; `st.calm` (0..1) lets it settle back toward `base` as the black finishes (the jerks fade first)
export function seize(base, st, to = ARCH) {
  const p = makePose(), tw = makePose();
  let twitch = 0, tt = 0, seed = Math.random() * 10;
  return (out, t) => {
    const k = st.k ?? 0, j = k * (1 - (st.calm ?? 0));
    blendInto(p, base, to, Math.min(1, k * (1 - 0.7 * (st.calm ?? 0))));
    // (a twitch: the whole body jolts somewhere new every 70-160 ms)
    if ((tt -= 1 / 60) <= 0) { tt = 0.07 + Math.random() * 0.09; twitch = (Math.random() - 0.5) * 2; seed += 1.7; }
    const a = Math.sin(t * 31 + seed) * 0.5 + Math.sin(t * 47.3 + seed * 2) * 0.5;
    copyPose(tw, p);
    tw.cx += j * (0.12 * a + 0.09 * twitch);
    tw.nx += j * (0.2 * Math.sin(t * 23 + seed) + 0.15 * twitch);
    tw.ky = (tw.ky ?? 0) + j * 0.3 * Math.sin(t * 17 + seed);
    for (const s of ['L', 'R']) {
      const sg = s === 'L' ? 1 : -1, arm = tw[`a${s}`];
      arm[0] += j * 0.18 * Math.sin(t * 37 + seed * sg); arm[1] += j * 0.22 * twitch * sg; arm[2] += j * 0.15 * Math.sin(t * 29 + sg);
      tw[`e${s}`] += j * 0.35 * Math.max(0, Math.sin(t * 41 + seed * sg));
      tw[`k${s}`] += j * 0.25 * Math.max(0, Math.sin(t * 33 + sg * 2));
      tw[`f${s}`] += j * 0.2 * Math.sin(t * 27 + sg);
    }
    return copyPose(out, tw);
  };
}

// A held pose blended toward another as `st.k` goes 0..1 (a tween drives it): for a body pulled through a motion faster
// than the animator's fade
export function between(a, b, st) {
  return (out) => blendInto(out, a, b, Math.max(0, Math.min(1, st.k ?? 0)));
}

// The obj (a holder, a root) thrown from where it is to `to` in `dur`: fast out of its rest and slowing into the end, over
// a little (`over`, metres past it, back in the last fifth), with an arc up of `lift`
export async function throwTo(obj, to, dur = 0.4, { lift = 0.3, over = 0.25, onStep = null } = {}) {
  const from = obj.position.clone(), d = to.clone().sub(from), dn = d.clone().normalize();
  await tween(dur, (k) => {
    const e = 1 - Math.pow(1 - k, 3), back = k > 0.8 ? (k - 0.8) / 0.2 : 0;
    obj.position.copy(from).addScaledVector(d, e).addScaledVector(dn, over * Math.sin(Math.min(1, k / 0.8) * Math.PI * 0.5) * (1 - back));
    obj.position.y += lift * Math.sin(k * Math.PI);
    onStep?.(k);
  }, ease.linear);
  obj.position.copy(to);
}

// Fallen from where it is to height `y` under gravity (g 14 m/s², a body flung down hard by its ring); resolves on the
// impact with the speed it hit at
export async function fall(obj, y, { g = 14, v0 = 0, onStep = null } = {}) {
  const y0 = obj.position.y, h = Math.max(0, y0 - y);
  const T = (-v0 + Math.sqrt(v0 * v0 + 2 * g * h)) / g;
  await tween(Math.max(0.05, T), (k) => { const t = k * T; obj.position.y = y0 - (v0 * t + 0.5 * g * t * t); onStep?.(k); }, ease.linear);
  obj.position.y = y;
  return v0 + g * T;
}

// The impact: grit and dust thrown out in a ring along the ground from `at`, a few chips up, a heavy sound and the
// camera's shake (`particles` a non-additive puffy Particles, `audio`, `director`; `strength` 0..1.5)
export function landFx(particles, at, { audio = null, director = null, strength = 1, color = [[0.16, 0.15, 0.14, 0.9], [0.06, 0.06, 0.06, 0]] } = {}) {
  const n = Math.round(60 * strength);
  particles.emit(n, (q, v) => {
    const a = Math.random() * Math.PI * 2, r = 0.2 + Math.random() * 0.4, sp = (3 + Math.random() * 4) * strength;
    q[0] = at.x + Math.sin(a) * r; q[1] = at.y + 0.05 + Math.random() * 0.15; q[2] = at.z + Math.cos(a) * r;
    v[0] = Math.sin(a) * sp; v[1] = 0.3 + Math.random() * 1.2 * strength; v[2] = Math.cos(a) * sp;
  }, { life: 1.1, size: [0.18, 0.6], color });
  audio?.impact?.(0.7 * strength);
  director?.shake?.(0.22 * strength, 0.5);
}

// Up out of the landing's crouch (or any pose) to `to` over `dur`: slow from the knee, quicker through the middle, the
// head last (it comes up looking at whatever the animator's look-at holds)
export async function riseFrom(anim, from, to = POSES.stand, dur = 1.3) {
  const st = { k: 0 };
  anim.play(between(from, to, st), 0.05);
  await tween(dur, (k) => (st.k = k < 0.35 ? 0.35 * Math.pow(k / 0.35, 2) * 0.7 : 0.245 + 0.755 * ease.inOut((k - 0.35) / 0.65)), ease.linear);
  return st;
}

// Stone chips off a broken veil or a burst of earth: small, hard, falling fast (`particles` non-additive)
export function chips(particles, at, dir, { n = 30, speed = 5, color = [[0.22, 0.24, 0.22, 1], [0.1, 0.11, 0.1, 0.8]] } = {}) {
  particles.emit(n, (q, v) => {
    q[0] = at.x + (Math.random() - 0.5) * 0.6; q[1] = at.y + (Math.random() - 0.5) * 0.6; q[2] = at.z + (Math.random() - 0.5) * 0.6;
    const s = speed * (0.4 + Math.random());
    v[0] = dir.x * s + (Math.random() - 0.5) * speed * 0.7; v[1] = dir.y * s + Math.random() * speed * 0.6; v[2] = dir.z * s + (Math.random() - 0.5) * speed * 0.7;
  }, { life: 0.9, size: [0.05, 0.03], color });
}

