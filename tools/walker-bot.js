// A scripted player for Part Ten's Odym (`#walker`, story/Walker.js). In the page: `const B = await import('/tools/walker-bot.js');
// await B.start(); await B.walkUp(); await B.ring(); await B.toEnd()`. Steps the game a frame at a time with the engine paused
// (crypt-bot.js's `step`), clicks the cutscenes' lines along, walks by the keys.
//   start()   the arrival, to the first control
//   walkUp()  up the path to Walker
//   ring()    to the prompt by Walker and E
//   toEnd()   to the end card
import { step, log } from './crypt-bot.js';
export { step, log };
const G = () => window.__game;
const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function start(opts = {}) {
  const g = G();
  for (let i = 0; i < 60 && !g.story; i++) { document.querySelector('#screen.show button')?.click(); await sleep(250); }
  for (let i = 0; i < 900 && g.ui.load; i++) await sleep(100);
  return step((s) => s.player.control, { maxT: 120, ...opts });
}

function face(p, at) { p.camYaw = Math.atan2(-(at.x - p.position.x), -(at.z - p.position.z)); p.camPitch = 0.12; }

export async function walkUp(opts = {}) {
  const s = G().story, p = s.player, w = s.wk.walker.holder.position;
  const t = await step((st) => !st.player.control, { maxT: 60, clicks: false, ...opts, onStep: (st) => { if (!st.player.control) return; face(p, w); key('KeyW', true); } });
  key('KeyW', false);
  log.push(`walk ${t.toFixed(1)}s`);
  return step((st) => st.player.control, { maxT: 200, ...opts });
}

export async function ring(opts = {}) {
  const g = G(), s = g.story, p = s.player, w = s.wk.walker.holder.position;
  let pressed = 0;
  const t = await step((st) => !st.player.control, { maxT: 40, clicks: false, ...opts, onStep: (st, n) => {
    if (!st.player.control) return;
    face(p, w);
    const d = Math.hypot(w.x - p.position.x, w.z - p.position.z);
    key('KeyW', d > 2.0);
    if (d < 2.4 && n % 10 === 0) { key('KeyE', true); g.engine.frame(1 / 30, false); key('KeyE', false); pressed++; }
  } });
  key('KeyW', false);
  log.push(`ring ${t.toFixed(1)}s, E ${pressed}`);
  return t;
}

export async function toEnd(opts = {}) {
  return step(() => !!document.querySelector('#screen.show'), { maxT: 200, ...opts });
}
