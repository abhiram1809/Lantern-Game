// A scripted player for Part Ten's memorial park (`#remembrance`, story/Remembrance.js). In the page: `const B = await
// import('/tools/remembrance-bot.js'); await B.start(); await B.toGrave(); await B.fight(); await B.fight2(); await B.toEnd()`.
// Steps the game a frame at a time with the engine paused (crypt-bot.js's `step`), clicks the cutscenes' lines along, walks
// and fights by the keys and the mouse. Not shipped.
//   start({ shot })   the ceremony, to the first control (the walk to his father's stone)
//   toGrave()         past the people still at the new graves (each says theirs as he goes by), to the stone, E
//   fight()           the first fight: at the nearest of the dead, the guard raised as a grab rushes him, the fist
//   fight2()          the two lights: the one Indigo-1's light is on first (to end it), else the nearest
//   toEnd()           to the end card
import { step, log } from './crypt-bot.js';
export { step, log };
const G = () => window.__game;
const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }));
const tap = (code) => { key(code, true); G().engine.frame(1 / 30, false); key(code, false); };
const mouse = (type) => { const cv = G().engine.renderer.domElement; cv.dispatchEvent(new MouseEvent(type, { button: 0, bubbles: true })); if (type === 'mouseup') window.dispatchEvent(new MouseEvent('mouseup', { button: 0 })); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const C = { x: 150, z: 5150 }; // (the park's frame: Ferris.js CEMETERY)

export async function start(opts = {}) {
  const g = G();
  for (let i = 0; i < 60 && !g.story; i++) { document.querySelector('#screen.show button')?.click(); await sleep(250); }
  for (let i = 0; i < 600 && g.ui.load; i++) await sleep(100);
  return step((s) => s.player.control, { maxT: 200, ...opts });
}

function aim(p, at) {
  const d = { x: at.x - p.position.x, y: at.y - p.position.y - 1.2, z: at.z - p.position.z };
  p.camYaw = Math.atan2(-d.x, -d.z);
  p.camPitch = -Math.atan2(d.y, Math.hypot(d.x, d.z)) * 0.8 + 0.12;
  return Math.hypot(d.x, d.y, d.z);
}

// past the graves' people (the aisle, the widow and the boy), onto the path, to the stone
export async function toGrave(opts = {}) {
  const g = G(), s = g.story, p = s.player;
  const route = [[21.4, -12.0], [19.8, -7.6], [22.6, -0.2], [24.5, 2.7]].map(([x, z]) => ({ x: C.x + x, y: 1, z: C.z + z }));
  let i = 0;
  const t = await step(() => i >= route.length, { maxT: 90, clicks: false, ...opts, onStep: (st) => {
    if (!st.player.control) return;
    const w = route[i], d = Math.hypot(w.x - p.position.x, w.z - p.position.z);
    if (d < 0.9) { i++; key('KeyW', false); return; }
    aim(p, w);
    // (the overheard lines: slow down by them, so they're said)
    key('KeyW', !(st.voice?.who && i < 2 && Math.random() < 0.5));
  } });
  key('KeyW', false);
  log.push(`walked ${t.toFixed(1)}s`);
  // E at the stone (with its prompt up)
  await step((st) => !!st.current?.interactables?.length || !st.player.control, { maxT: 5, clicks: false });
  tap('KeyE');
  return step((st) => st.player.control, { maxT: 240, ...opts });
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
  const g = G(), s = g.story, fc = s.mp.fc;
  let apart = 0, rebuilt = 0;
  const a0 = fc.onApart, r0 = fc.onRebuilt;
  fc.onApart = (m) => { apart++; a0?.(m); };
  fc.onRebuilt = (m) => { rebuilt++; r0?.(m); };
  const f = fighter(s, fc);
  const t = await step((st) => !st.player.control, { maxT: 90, clicks: false, ...opts, onStep: (st, n) => { if (st.player.control) f.step(n); } });
  f.stop();
  log.push(`fight ${t.toFixed(1)}s: ${f.swings} swings, ${f.guards} guards, ${apart} apart, ${rebuilt} rebuilt, health min ${f.minH.toFixed(0)}`);
  return step((st) => st.player.control, { maxT: 120, ...opts });
}

// the two lights: whichever her light's on (to end it with his), else the nearest
export async function fight2(opts = {}) {
  const g = G(), s = g.story, fc = s.mp.fc;
  let finished = 0;
  const f0 = fc.onFinished;
  fc.onFinished = (m) => { finished++; f0?.(m); };
  const now = () => g.engine.time;
  const f = fighter(s, fc, { pick: (dead) => dead.filter((m) => m.mark?.light === 'indigo' && now() - m.mark.t < 3).sort((a, b) => a.pos.distanceTo(s.player.position) - b.pos.distanceTo(s.player.position))[0] ?? null });
  const t = await step((st) => !st.player.control, { maxT: 150, clicks: false, ...opts, onStep: (st, n) => { if (st.player.control) f.step(n); } });
  f.stop();
  log.push(`fight2 ${t.toFixed(1)}s: ${f.swings} swings, ${f.guards} guards, ${finished} finished, health min ${f.minH.toFixed(0)}`);
  return t;
}

export async function toEnd(opts = {}) {
  return step(() => !!document.querySelector('#screen.show'), { maxT: 160, ...opts });
}
