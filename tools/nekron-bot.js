// A scripted player for Part Ten's Coast City (`#nekron`, story/Nekron.js). In the page: `const B = await import('/tools/nekron-bot.js');
// await B.start(); await B.fight(); await B.toEnd()`. Steps the game a frame at a time with the engine paused (crypt-bot.js's
// `step`), clicks the cutscenes' lines along, fights by the keys and the mouse.
//   start()   the arrival, the battery down, Scar, to the fight's control
//   fight()   the dead of the street, the nearest first, the guard raised as a grab rushes him, till the charge is full
//             (`scar`: fly at Scar once, to be thrown off)
//   toEnd()   Nekron, Hand, to the end card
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

export async function fight({ scar = false, ...opts } = {}) {
  const g = G(), s = g.story, nk = s.nk, fc = nk.fc, p = s.player;
  const st = { swings: 0, guards: 0, guarding: false, minH: s.powers.health, thrown: 0 };
  let finished = 0, flown = false, toScar = scar ? 1 : 0;
  const f0 = fc.onFinished;
  fc.onFinished = (m) => { finished++; f0?.(m); };
  const t = await step((S) => !S.player.control, { maxT: 160, clicks: false, ...opts, onStep: (S, n) => {
    if (!S.player.control) return;
    st.minH = Math.min(st.minH, s.powers.health);
    if (toScar === 1) {
      if (!flown) { key('Space', true); g.engine.frame(1 / 30, false); key('Space', false); g.engine.frame(1 / 30, false); key('Space', true); g.engine.frame(1 / 30, false); key('Space', false); flown = true; }
      const sc = nk.scar.holder.position;
      aim(p, sc, 0.0);
      key('KeyW', true);
      st.toward = (st.toward ?? 0) + 1 / 30;
      // (till she throws him off, or 10 s of trying)
      if (s.powers.health < st.minH - 1 || st.toward > 10) { toScar = 2; key('KeyW', false); log.push(`to Scar ${st.toward.toFixed(1)}s, ${p.position.distanceTo(sc).toFixed(1)} m off`); }
      return;
    }
    const dead = fc.members.filter((m) => m.alive && m.side === 'death');
    const f = dead.filter((m) => m.state !== 'apart').sort((a, b) => a.pos.distanceTo(p.position) - b.pos.distanceTo(p.position))[0];
    const rushing = dead.find((m) => m.action?.kind === 'grab' && (!m.action.foe || m.action.foe.isHal) && (m.action.phase === 'dash' || m.action.phase === 'feed') && m.pos.distanceTo(p.position) < 10);
    if (rushing && !st.guarding) { key('KeyF', true); st.guarding = true; st.guards++; } else if (!rushing && st.guarding) { key('KeyF', false); st.guarding = false; }
    if (!f) { key('KeyW', false); return; }
    const dist = aim(p, { x: f.pos.x, y: f.pos.y + f.hips, z: f.pos.z });
    if (!st.guarding && dist < 12 && n % 14 === 0) { mouse('mousedown'); mouse('mouseup'); st.swings++; }
    key('KeyW', dist > 6); // (on at it behind the shield: standing still behind it, it never got in reach)
  } });
  key('KeyW', false); key('KeyF', false);
  fc.onFinished = f0;
  log.push(`fight ${t.toFixed(1)}s: ${st.swings} swings, ${st.guards} guards, ${finished} finished, health min ${st.minH.toFixed(0)}, charge ${(nk.charge ?? 0).toFixed(2)}`);
  return t;
}

export async function toEnd(opts = {}) {
  return step(() => !!document.querySelector('#screen.show'), { maxT: 220, ...opts });
}
