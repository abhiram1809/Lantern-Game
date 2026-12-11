// A scripted player for Part Ten's Zamaron (`#kept`, story/Kept.js). In the page: `const B = await import('/tools/kept-bot.js');
// await B.start(); await B.climb(); await B.fight(); await B.amon(); await B.toEnd()`. Steps the game a frame at a time with
// the engine paused (crypt-bot.js's `step`), clicks the cutscenes' lines along, flies and fights by the keys and the mouse.
//   start()   the arrival, the broken crystals, to the first control
//   climb()   up the valley and the stair to the citadel, flying
//   fight()   the dead Kept: the nearest of them hit, the guard raised as a grab rushes him; Carol's and Indigo-1's lights end them
//   amon()    Amon Sur: hit as Sinestro's yellow lands on him
//   toEnd()   to the end card
import { step, log } from './crypt-bot.js';
export { step, log };
const G = () => window.__game;
const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }));
const tap = (code) => { key(code, true); G().engine.frame(1 / 30, false); key(code, false); };
const mouse = (type) => { const cv = G().engine.renderer.domElement; cv.dispatchEvent(new MouseEvent(type, { button: 0, bubbles: true })); if (type === 'mouseup') window.dispatchEvent(new MouseEvent('mouseup', { button: 0 })); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function start(opts = {}) {
  const g = G();
  for (let i = 0; i < 60 && !g.story; i++) { document.querySelector('#screen.show button')?.click(); await sleep(250); }
  for (let i = 0; i < 900 && g.ui.load; i++) await sleep(100);
  return step((s) => s.player.control, { maxT: 120, ...opts });
}

function aim(p, at, lift = 0.12) {
  const d = { x: at.x - p.position.x, y: at.y - p.position.y - 1.2, z: at.z - p.position.z };
  p.camYaw = Math.atan2(-d.x, -d.z);
  p.camPitch = -Math.atan2(d.y, Math.hypot(d.x, d.z)) * 0.8 + lift;
  return Math.hypot(d.x, d.y, d.z);
}

// into the air and north up the valley to the stair's head
export async function climb(opts = {}) {
  const g = G(), s = g.story, p = s.player;
  key('Space', true); g.engine.frame(1 / 30, false); key('Space', false); g.engine.frame(1 / 30, false);
  key('Space', true); g.engine.frame(1 / 30, false); key('Space', false);
  const gate = { x: 0, y: 9, z: -112 };
  const t = await step((st) => !st.player.control, { maxT: 90, clicks: false, ...opts, onStep: (st) => {
    if (!st.player.control) return;
    aim(p, gate, 0.05);
    key('KeyW', true);
    key('ShiftLeft', Math.hypot(p.position.x - gate.x, p.position.z - gate.z) > 40);
  } });
  key('KeyW', false); key('ShiftLeft', false);
  log.push(`climb ${t.toFixed(1)}s, at ${p.position.z.toFixed(0)}`);
  return step((st) => st.player.control, { maxT: 200, ...opts });
}

function fighter(s, fc, { pick = null } = {}) {
  const p = s.player;
  const st = { swings: 0, guards: 0, guarding: false, minH: s.powers.health };
  st.step = (n) => {
    st.minH = Math.min(st.minH, s.powers.health);
    const dead = fc.members.filter((m) => m.alive && m.side === 'death');
    const f = pick?.(dead) ?? dead.filter((m) => m.state !== 'apart').sort((a, b) => a.pos.distanceTo(p.position) - b.pos.distanceTo(p.position))[0];
    const rushing = dead.find((m) => m.action?.kind === 'grab' && (!m.action.foe || m.action.foe.isHal) && (m.action.phase === 'dash' || m.action.phase === 'feed') && m.pos.distanceTo(p.position) < 10);
    if (rushing && !st.guarding) { key('KeyF', true); st.guarding = true; st.guards++; } else if (!rushing && st.guarding) { key('KeyF', false); st.guarding = false; }
    if (!f) { key('KeyW', false); return; }
    const dist = aim(p, { x: f.pos.x, y: f.pos.y + f.hips, z: f.pos.z });
    if (!st.guarding && dist < 12 && n % 14 === 0) { mouse('mousedown'); mouse('mouseup'); st.swings++; }
    key('KeyW', dist > 6); // (on at it behind the shield: standing still behind it, it never got in reach)
  };
  st.stop = () => { key('KeyW', false); key('KeyF', false); };
  return st;
}

export async function fight(opts = {}) {
  const g = G(), s = g.story, fc = s.kp.fc;
  let finished = 0, rebuilt = 0;
  const f0 = fc.onFinished, r0 = fc.onRebuilt;
  fc.onFinished = (m) => { finished++; f0?.(m); };
  let wrapped = null;
  const f = fighter(s, fc);
  const t = await step((st) => !st.player.control, { maxT: 200, clicks: false, ...opts, onStep: (st, n) => {
    // (the chapter sets its own onRebuilt as the fight begins: counted through it, once)
    if (fc.onRebuilt && fc.onRebuilt !== wrapped) { const r = fc.onRebuilt; wrapped = (m) => { rebuilt++; r(m); }; fc.onRebuilt = wrapped; }
    if (st.player.control) f.step(n);
  } });
  f.stop();
  fc.onFinished = f0;
  log.push(`fight ${t.toFixed(1)}s: ${f.swings} swings, ${f.guards} guards, ${finished} finished, ${rebuilt} rebuilt, health min ${f.minH.toFixed(0)}`);
  void r0;
  return step((st) => st.player.control, { maxT: 200, ...opts });
}

// Amon: whichever has Sinestro's yellow on it first (Amon, as it's Sinestro's), else Amon
export async function amon(opts = {}) {
  const g = G(), s = g.story, fc = s.kp.fc, kp = s.kp;
  const f = fighter(s, fc, { pick: (dead) => (kp.amonM?.alive ? kp.amonM : null) });
  const t = await step((st) => !st.player.control, { maxT: 200, clicks: false, ...opts, onStep: (st, n) => { if (st.player.control) f.step(n); } });
  f.stop();
  log.push(`amon ${t.toFixed(1)}s: ${f.swings} swings, ${f.guards} guards, health min ${f.minH.toFixed(0)}, amon ${kp.amonM?.alive ? 'alive (timed out)' : 'ended'}`);
  return t;
}

export async function toEnd(opts = {}) {
  return step(() => !!document.querySelector('#screen.show'), { maxT: 200, ...opts });
}
