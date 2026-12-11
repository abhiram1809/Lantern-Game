// A scripted player for Part Ten's Korugar (`#arin`, story/Arin.js). In the page: `const B = await import('/tools/arin-bot.js');
// await B.start(); await B.fight(); await B.hold(); await B.toEnd()`. Steps the game a frame at a time with the engine paused
// (crypt-bot.js's `step`), clicks the cutscenes' lines along, fights by the keys and the mouse.
//   start()   the arrival, Arin and Abin, to the fight's control
//   fight()   the dead of Korugar first (the nearest of them), then Abin and Arin; the guard raised as a grab rushes him
//   hold()    the four lights: the button held down till they're through (`let go` s of letting it go part way, to see it back)
//   toEnd()   to the end card
import { step, log } from './crypt-bot.js';
export { step, log };
const G = () => window.__game;
const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }));
const mouse = (type) => { const cv = G().engine.renderer.domElement; cv.dispatchEvent(new MouseEvent(type, { button: 0, bubbles: true })); if (type === 'mouseup') window.dispatchEvent(new MouseEvent('mouseup', { button: 0 })); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function start(opts = {}) {
  const g = G();
  for (let i = 0; i < 60 && !g.story; i++) { document.querySelector('#screen.show button')?.click(); await sleep(250); }
  for (let i = 0; i < 900 && g.ui.load; i++) await sleep(100);
  return step((s) => s.player.control, { maxT: 160, ...opts });
}

function aim(p, at, lift = 0.12) {
  const d = { x: at.x - p.position.x, y: at.y - p.position.y - 1.2, z: at.z - p.position.z };
  p.camYaw = Math.atan2(-d.x, -d.z);
  p.camPitch = -Math.atan2(d.y, Math.hypot(d.x, d.z)) * 0.8 + lift;
  return Math.hypot(d.x, d.y, d.z);
}

export async function fight(opts = {}) {
  const g = G(), s = g.story, fc = s.ar.fc, ar = s.ar, p = s.player;
  const st = { swings: 0, guards: 0, guarding: false, minH: s.powers.health };
  let finished = 0;
  const f0 = fc.onFinished;
  fc.onFinished = (m) => { finished++; f0?.(m); };
  const t = await step((st2) => !st2.player.control, { maxT: 220, clicks: false, ...opts, onStep: (S, n) => {
    if (!S.player.control) return;
    st.minH = Math.min(st.minH, s.powers.health);
    const dead = fc.members.filter((m) => m.alive && m.side === 'death');
    const ranks = dead.filter((m) => m !== ar.abinM && m !== ar.arinM && m.state !== 'apart');
    const leads = dead.filter((m) => (m === ar.abinM || m === ar.arinM) && m.state !== 'apart');
    const f = (ranks.length ? ranks : leads).sort((a, b) => a.pos.distanceTo(p.position) - b.pos.distanceTo(p.position))[0];
    const rushing = dead.find((m) => m.action?.kind === 'grab' && (!m.action.foe || m.action.foe.isHal) && (m.action.phase === 'dash' || m.action.phase === 'feed') && m.pos.distanceTo(p.position) < 10);
    if (rushing && !st.guarding) { key('KeyF', true); st.guarding = true; st.guards++; } else if (!rushing && st.guarding) { key('KeyF', false); st.guarding = false; }
    if (!f) { key('KeyW', false); return; }
    const dist = aim(p, { x: f.pos.x, y: f.pos.y + f.hips, z: f.pos.z });
    if (!st.guarding && dist < 12 && n % 14 === 0) { mouse('mousedown'); mouse('mouseup'); st.swings++; }
    key('KeyW', dist > 6); // (on at it behind the shield: standing still behind it, it never got in reach)
  } });
  key('KeyW', false); key('KeyF', false);
  fc.onFinished = f0;
  const pairs = [...(ar.pairs?.values() ?? [])].join('/');
  log.push(`fight ${t.toFixed(1)}s: ${st.swings} swings, ${st.guards} guards, ${finished} finished, leaders' pairs ${pairs}, health min ${st.minH.toFixed(0)}`);
  return step((S) => S.ar.ball?.visible, { maxT: 120, ...opts });
}

// the four lights: held down (after `wait` s), let go for `letGo` s part way, then held to the end
export async function hold({ wait = 0.6, letGo = 0, ...opts } = {}) {
  let t = 0, down = false, rel = 0;
  const r = await step((S) => !S.ar.ball?.visible, { maxT: 60, clicks: false, ...opts, onStep: () => {
    t += 1 / 30;
    if (t < wait) return;
    if (letGo && t > wait + 2 && rel < letGo) { if (down) { mouse('mouseup'); down = false; } rel += 1 / 30; return; }
    if (!down) { mouse('mousedown'); down = true; }
  } });
  if (down) mouse('mouseup');
  log.push(`hold ${r.toFixed(1)}s (let go ${letGo}s)`);
  return r;
}

export async function toEnd(opts = {}) {
  return step(() => !!document.querySelector('#screen.show'), { maxT: 200, ...opts });
}
