// A scripted player for Part Nine's Varva and the verdict (`#remnants`, `#verdict`: story/Remnants.js, story/Verdict.js).
// In the page: `const B = await import('/tools/remnants-bot.js'); await B.start(); await B.toDoor(); await B.hunt();
// await B.fight({ cheat: true }); await B.toEnd()`. It steps the game a frame at a time with the engine paused, clicks the
// cutscenes' lines along, and plays Hal by the keys where he has control. Not shipped.
//   start({ shot })          the card to the first control (the gate)
//   toDoor()                 walked to the big house's door and E pressed; its scene to the hunt's control
//   hunt()                   flown east to the rocks; to the fight's control
//   fight({ cheat, secs })   the duel (`cheat`: Amon beaten to his yield at once), to the yield
//   toEnd({ shot, until })   the cutscenes on (to the next chapter's start, or `until(s)`)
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

export async function step(until, { maxT = 120, shot = null } = {}) {
  const g = G();
  g.engine.paused = true;
  let t = 0, n = 0, last = '';
  while (t < maxT) {
    const s = g.story;
    g.engine.frame(1 / 30, false);
    t += 1 / 30;
    if (++n % 4 === 0) await yieldNow();
    const sub = document.querySelector('#subtitle.show .text')?.textContent ?? '';
    if (sub && sub.length > 3 && !last.startsWith(sub.slice(0, 4))) { log.push(`${(g.engine.time ?? 0).toFixed(1)} ${document.querySelector('#subtitle .speaker')?.textContent ?? ''}: ${sub}`); }
    if (sub) last = sub;
    // (a choice takes no answer for its first moments, `delay`: clicked each frame until it goes)
    const shown = document.querySelector('#choice.show'), choice = document.querySelectorAll('#choice.show button');
    if (shown && choice.length && pick !== null) { choice[pick]?.click(); picked = true; }
    else if (!shown && picked) { log.push(`(chose ${pick})`); pick = null; picked = false; }
    if (s && !s.player.control && n % 40 === 0 && !document.querySelector('#choice.show')) click();
    if (shot && n % Math.round(shot.every * 30) === 0) await g.shot(`${shot.prefix}${String(shot.n++).padStart(2, '0')}`, 1 / 30);
    if (s && until(s)) return t;
  }
  return -1;
}

export async function start(opts = {}) {
  const g = G();
  for (let i = 0; i < 60 && !g.story; i++) { document.querySelector('#screen.show button')?.click(); await sleep(250); }
  for (let i = 0; i < 400 && document.querySelector('#loading')?.className !== 'done'; i++) await sleep(100);
  return step((s) => s.player.control, { maxT: 90, ...opts });
}

// walk Hal by the keys to a point (the camera turned behind the way there)
export async function walkTo(at, { reach = 0.5, maxT = 40, run = false } = {}) {
  const g = G(), p = g.story.player;
  key('KeyW', true);
  if (run) key('ShiftLeft', true);
  let t = 0, n = 0;
  while (t < maxT) {
    const dx = at.x - p.position.x, dz = at.z - p.position.z;
    if (Math.hypot(dx, dz) < reach) break;
    p.camYaw = Math.atan2(-dx, -dz);
    g.engine.frame(1 / 30, false);
    t += 1 / 30;
    if (++n % 4 === 0) await yieldNow();
    if (!p.control) break;
  }
  key('KeyW', false); key('ShiftLeft', false);
  return t;
}

export async function toDoor(opts = {}) {
  const g = G(), s = g.story;
  const { DOOR } = await import('/src/scenes/Varva.js');
  await walkTo({ x: DOOR.x, z: DOOR.z + 1.4 }, { run: true });
  key('KeyE', true); g.engine.frame(1 / 30, false); key('KeyE', false);
  // (the door's scene takes a frame or two to take control away)
  if (await step((st) => !st.player.control, { maxT: 3 }) < 0) { log.push('the door did nothing'); return -1; }
  return step((st) => st.player.control, { maxT: 140, ...opts });
}

// to the rocks: flown there (two Space taps, then forward and up), or placed if the flight's slow
export async function hunt(opts = {}) {
  const g = G(), s = g.story, p = s.player;
  const { ROCKS } = await import('/src/scenes/Varva.js');
  key('Space', true); g.engine.frame(1 / 30, false); key('Space', false);
  for (let i = 0; i < 3; i++) g.engine.frame(1 / 30, false);
  key('Space', true); g.engine.frame(1 / 30, false); key('Space', false);
  const t = await walkTo({ x: ROCKS.x, z: ROCKS.z + 40 }, { maxT: 50, run: true });
  if (p.position.distanceTo(new p.position.constructor(ROCKS.x, p.position.y, ROCKS.z)) > 70) p.place(new p.position.constructor(ROCKS.x - 10, 0, ROCKS.z + 50), Math.PI);
  log.push(`hunt ${t.toFixed(1)}s`);
  return step((st) => st.player.control && st.rn?.amon?.engaged !== false && st.ui.el.objective?.textContent?.includes('Stop'), { maxT: 90, ...opts });
}

export async function fight({ cheat = false, secs = 120, ...opts } = {}) {
  const g = G(), s = g.story, amon = s.rn.amon;
  if (cheat) { amon.tg.health = amon.tg.maxHealth * 0.29; amon.yieldFight(); }
  return step(() => !s.player.control, { maxT: secs, ...opts });
}

export async function toEnd({ until = (s) => !s.rnActive && !s.vdActive && !s.vdDeep, ...opts } = {}) {
  return step(until, { maxT: 200, ...opts });
}
