// A scripted player for Part Nine's Odym (`#odym`, story/Odym.js), as tools/remnants-bot.js is for Varva. In the page:
// `const B = await import('/tools/odym-bot.js'); await B.start(); await B.follow(); await B.path(); B.choose(1);
// await B.leave()`. It steps the game a frame at a time with the engine paused, clicks the cutscenes' lines along, and
// plays Hal by the keys where he has control. Not shipped.
//   start({ shot, skipLane }) the card to the first control (adrift, after Walker and Katma; or on Odym's path)
//   follow({ shot })         flown after Saint Walker through the rubble, by the keys; the transit; Odym, to the path
//   path({ shot })           walked up the path to the terrace; Ganthet and Sayd, to the choice and past it
//   leave({ shot })          off the terrace and up, to the end card
//   choose(i)                the next ui.choice answered with its i-th button
const G = () => window.__game;
const ch = new MessageChannel();
let res = null;
ch.port1.onmessage = () => { const r = res; res = null; r?.(); };
const yieldNow = () => new Promise((r) => { res = r; ch.port2.postMessage(0); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }));
const click = () => { const cv = G().engine.renderer.domElement; cv.dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true })); window.dispatchEvent(new MouseEvent('mouseup', { button: 0 })); cv.dispatchEvent(new MouseEvent('click', { button: 0, bubbles: true })); };
export const log = [];
let pick = null, picked = false;
export const choose = (i) => { pick = i; };

export async function step(until, { maxT = 120, shot = null, onStep = null } = {}) {
  const g = G();
  g.engine.paused = true;
  let t = 0, n = 0, last = '';
  while (t < maxT) {
    const s = g.story;
    onStep?.(s);
    g.engine.frame(1 / 30, false);
    t += 1 / 30;
    if (++n % 4 === 0) await yieldNow();
    const sub = document.querySelector('#subtitle.show .text')?.textContent ?? '';
    if (sub && sub.length > 3 && !last.startsWith(sub.slice(0, 4))) log.push(`${(g.engine.time ?? 0).toFixed(1)} ${document.querySelector('#subtitle .speaker')?.textContent ?? ''}: ${sub}`);
    if (sub) last = sub;
    // (a choice takes no answer for its first moments, `delay`: clicked each frame until it goes)
    const shown = document.querySelector('#choice.show'), choice = document.querySelectorAll('#choice.show button');
    if (shown && choice.length && pick !== null) { choice[pick]?.click(); picked = true; }
    else if (!shown && picked) { log.push(`(chose ${pick})`); pick = null; picked = false; }
    if (s && !s.player.control && n % 40 === 0 && !shown) click();
    if (shot && n % Math.round(shot.every * 30) === 0) await g.shot(`${shot.prefix}${String(shot.n++).padStart(2, '0')}`, 1 / 30);
    if (s && until(s)) return t;
  }
  return -1;
}

export async function start({ skipLane = false, ...opts } = {}) {
  const g = G();
  for (let i = 0; i < 60 && !g.story; i++) { document.querySelector('#screen.show button')?.click(); await sleep(250); }
  // (`skipLane`: straight to Odym, the adrift and the flight left out: the story's own two steps patched before they run)
  if (skipLane) { g.story.odAdrift = async () => {}; g.story.odFollow = async () => {}; }
  for (let i = 0; i < 400 && document.querySelector('#loading')?.className !== 'done'; i++) await sleep(100);
  return step((s) => s.player.control, { maxT: 160, ...opts });
}

// flown by the keys at a point: the camera turned and pitched at it, W held (Space up, C down near it)
function steer(p, to) {
  const dx = to.x - p.position.x, dy = to.y - p.position.y, dz = to.z - p.position.z;
  p.camYaw = Math.atan2(-dx, -dz);
  p.camPitch = -Math.atan2(dy, Math.hypot(dx, dz));
}

export async function follow(opts = {}) {
  const g = G(), s = g.story, p = s.player;
  key('Space', true); g.engine.frame(1 / 30, false); key('Space', false);
  for (let i = 0; i < 3; i++) g.engine.frame(1 / 30, false);
  key('Space', true); g.engine.frame(1 / 30, false); key('Space', false);
  key('KeyW', true);
  const t = await step((st) => !st.player.control, { maxT: 120, ...opts, onStep: (st) => { const w = st.od?.wl?.holder.position; if (w && st.player.control) steer(p, w); } });
  key('KeyW', false);
  log.push(`follow ${t.toFixed(1)}s`);
  // the transit and Odym, to the path's control
  return step((st) => st.player.control && st.ui.el.objective?.textContent?.includes('battery'), { maxT: 120, ...opts });
}

// walk Hal by the keys to a point (the camera turned behind the way there)
export async function walkTo(at, { reach = 0.6, maxT = 60, run = false, shot = null } = {}) {
  const g = G(), p = g.story.player;
  key('KeyW', true);
  if (run) key('ShiftLeft', true);
  const t = await step((st) => !st.player.control || Math.hypot(at.x - p.position.x, at.z - p.position.z) < reach, { maxT, shot, onStep: () => { p.camYaw = Math.atan2(-(at.x - p.position.x), -(at.z - p.position.z)); p.camPitch = 0.2; } });
  key('KeyW', false); key('ShiftLeft', false);
  return t;
}

export async function path(opts = {}) {
  const { TERRACE } = await import('/src/scenes/Odym.js');
  const t = await walkTo({ x: TERRACE.x, z: TERRACE.z + 9 }, { ...opts });
  log.push(`path ${t.toFixed(1)}s`);
  // (the terrace's scene takes control a frame or two after he's there)
  await step((st) => !st.player.control, { maxT: 5 });
  return step((st) => st.player.control, { maxT: 200, ...opts });
}

export async function leave(opts = {}) {
  const g = G(), s = g.story, p = s.player;
  const { LANDING } = await import('/src/scenes/Odym.js');
  await walkTo({ x: LANDING.x, z: LANDING.z - 20 }, { maxT: 20 });
  key('Space', true); g.engine.frame(1 / 30, false); key('Space', false);
  for (let i = 0; i < 3; i++) g.engine.frame(1 / 30, false);
  key('Space', true); g.engine.frame(1 / 30, false); key('Space', false);
  key('Space', true);
  const t = await step((st) => !st.player.control, { maxT: 40, ...opts, onStep: () => { p.camPitch = -0.6; } });
  key('Space', false);
  log.push(`up ${t.toFixed(1)}s`);
  return step(() => !!document.querySelector('#screen.show'), { maxT: 60, ...opts });
}
