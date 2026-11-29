// A scripted player for Part Nine's cold open (`#stray`, story/Stray.js), as tools/convoy-bot.js is for the convoy (in
// the page: `const B = await import('/tools/stray-bot.js'); await B.toPlay(); await B.play(); await B.toEnd()`). It
// steps the game a frame at a time with the engine paused, clicking cutscene lines along, and plays the cat by the
// keys: the camera turned so W takes him where it's after, E at what he can sniff. Not shipped.
//   toPlay({ shot })            the card to the cat's control in the alley
//   play({ sniff, run, shot })  up the alley: the bins and the cart sniffed (`sniff`), Shift held (`run`), to the tin
//   toEnd({ shot })             the grab, the bridge, the ring, the dark, the titles, to the next chapter's start (Varva)
const G = () => window.__game;
const ch = new MessageChannel();
let res = null;
ch.port1.onmessage = () => { const r = res; res = null; r?.(); };
const yieldNow = () => new Promise((r) => { res = r; ch.port2.postMessage(0); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }));
const click = () => { const cv = G().engine.renderer.domElement; cv.dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true })); window.dispatchEvent(new MouseEvent('mouseup', { button: 0 })); cv.dispatchEvent(new MouseEvent('click', { button: 0, bubbles: true })); };
export const log = [];

async function step(until, { maxT = 120, shot = null, clicks = true } = {}) {
  const g = G();
  g.engine.paused = true;
  let t = 0, n = 0, lastSub = '';
  while (t < maxT) {
    const s = g.story;
    g.engine.frame(1 / 30, false);
    t += 1 / 30;
    if (++n % 4 === 0) await yieldNow();
    const sub = document.querySelector('#subtitle.show .text')?.textContent ?? '';
    if (sub && sub !== lastSub) { log.push(`${(s.engine.time ?? 0).toFixed(1)} ${document.querySelector('#subtitle .speaker')?.textContent ?? ''}: ${sub}`); lastSub = sub; }
    if (clicks && s && !s.player.control && s.st?.phase !== 'play' && n % 40 === 0) click();
    if (shot && n % Math.round(shot.every * 30) === 0) await g.shot(`${shot.prefix}${String(shot.n++).padStart(2, '0')}`, 1 / 30);
    if (s && until(s)) return t;
  }
  return -1;
}

export async function toPlay(opts = {}) {
  const g = G();
  for (let i = 0; i < 60 && !g.story?.st; i++) { document.querySelector('#screen.show button')?.click(); await sleep(250); }
  for (let i = 0; i < 400 && document.querySelector('#loading')?.className !== 'done'; i++) await sleep(100);
  return step((s) => s.st?.phase === 'play', { maxT: 40, ...opts });
}

// drive him to a point by the keys (the camera turned behind the way to it)
async function goTo(at, { run = false, reach = 0.3, maxT = 60, shot = null } = {}) {
  const g = G(), s = g.story, st = s.st, cat = st.cat;
  key('KeyW', true);
  if (run) key('ShiftLeft', true);
  let t = 0, n = 0;
  while (t < maxT) {
    const p = cat.position, dx = at.x - p.x, dz = at.z - p.z, d = Math.hypot(dx, dz);
    if (d < reach) break;
    st.camYaw = Math.atan2(-dx, -dz);
    if (run && d < 2.5) key('ShiftLeft', false);
    g.engine.frame(1 / 30, false);
    t += 1 / 30;
    if (++n % 4 === 0) await yieldNow();
    if (shot && n % Math.round(shot.every * 30) === 0) await g.shot(`${shot.prefix}${String(shot.n++).padStart(2, '0')}`, 1 / 30);
    if (st.phase !== 'play') break;
  }
  key('KeyW', false);
  key('ShiftLeft', false);
  return t;
}

export async function play({ sniff = true, run = false, shot = null } = {}) {
  const g = G(), s = g.story, st = s.st;
  const V = (x, z) => ({ x, z });
  const out = { sniffed: [], times: [] };
  if (sniff) {
    for (const sp of [V(-32.0, s.st.cat.position.z + 1.0), V(-31.0, s.st.cat.position.z + 18.6)]) {
      out.times.push(await goTo(sp, { reach: 0.35, shot }));
      // E, then the sniff and its thought
      key('KeyE', true); g.engine.frame(1 / 30, false); key('KeyE', false);
      await step(() => false, { maxT: 3, clicks: false, shot });
      out.sniffed.push([...st.sniffed]);
    }
  }
  const can = st.can.position;
  out.times.push(await goTo({ x: can.x, z: can.z }, { run, reach: 0.2, shot }));
  out.phase = st.phase;
  out.cat = st.cat.position.toArray().map((v) => +v.toFixed(2));
  return out;
}

export async function toEnd(opts = {}) {
  return step((s) => (s.save.load?.().checkpoint ?? 'stray') !== 'stray' || !!s.rn || !!s.cv || !!document.querySelector('#screen.show'), { maxT: 160, ...opts });
}
