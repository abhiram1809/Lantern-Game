// A scripted player for Part Nine's blue ring (`#hope`, story/Hope.js), as tools/bloodlake-bot.js is for the lake. In the
// page: `const B = await import('/tools/hope-bot.js'); await B.start(); await B.land(); await B.wall(); await B.forge();
// await B.wall(); await B.toOa(); await B.toEnd()`. It steps the game a frame at a time with the engine paused, clicks
// the cutscenes' lines along, and plays Hal by the keys and the mouse where he has control. Not shipped.
//   start({ shot })             the card to the first control (in the air over Odym's clouds)
//   land({ shot })              flown down to the terrace by the lantern, to the wall's control
//   wall({ shot })              a wall raised out over the terrace (twice, if it comes apart), to the next control
//   forge({ shot, wobble })     the beam held on Walker's new ring (`wobble`: the aim off it now and then), to the wall again
//   toOa({ shot })              the talk, the ring's question (its first answer), up off Odym, the jump, down into the Hall
//   toEnd({ shot })             the Guardians, out of the Hall to Kilowog, to the end card
const G = () => window.__game;
const ch = new MessageChannel();
let res = null;
ch.port1.onmessage = () => { const r = res; res = null; r?.(); };
const yieldNow = () => new Promise((r) => { res = r; ch.port2.postMessage(0); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }));
const mouse = (type) => { const cv = G().engine.renderer.domElement; cv.dispatchEvent(new MouseEvent(type, { button: 0, bubbles: true })); if (type === 'mouseup') window.dispatchEvent(new MouseEvent('mouseup', { button: 0 })); };
const click = () => { mouse('mousedown'); mouse('mouseup'); G().engine.renderer.domElement.dispatchEvent(new MouseEvent('click', { button: 0, bubbles: true })); };
export const log = [];

export async function step(until, { maxT = 120, shot = null, onStep = null, clicks = true } = {}) {
  const g = G();
  g.engine.paused = true;
  let t = 0, n = 0, last = '';
  while (t < maxT) {
    const s = g.story;
    onStep?.(s, n);
    g.engine.frame(1 / 30, false);
    t += 1 / 30;
    if (++n % 4 === 0) await yieldNow();
    const sub = document.querySelector('#subtitle.show .text')?.textContent ?? '';
    if (sub && sub.length > 3 && !last.startsWith(sub.slice(0, 4))) log.push(`${(g.engine.time ?? 0).toFixed(1)} ${document.querySelector('#subtitle .speaker')?.textContent ?? ''}: ${sub}`);
    if (sub) last = sub;
    if (clicks && s && !s.player.control && n % 40 === 0) click();
    // (a choice: its first answer)
    const opt = document.querySelector('#choice.show button');
    if (opt && n % 20 === 0) opt.click();
    if (shot && n % Math.round(shot.every * 30) === 0) await g.shot(`${shot.prefix}${String(shot.n++).padStart(2, '0')}`, 1 / 30);
    if (s && until(s)) return t;
  }
  return -1;
}

export async function start(opts = {}) {
  const g = G();
  for (let i = 0; i < 60 && !g.story; i++) { document.querySelector('#screen.show button')?.click(); await sleep(250); }
  for (let i = 0; i < 400 && document.querySelector('#loading')?.className !== 'done'; i++) await sleep(100);
  return step((s) => s.player.control, { maxT: 160, ...opts });
}

// fly at a point (yaw and pitch of the camera at it), W and Shift held; stop when `until`
async function flyAt(to, until, opts) {
  const s = G().story, p = s.player;
  key('KeyW', true); key('ShiftLeft', true);
  const t = await step((st) => until(st), { ...opts, onStep: (st) => {
    if (!st.player.control) return;
    const d = { x: to.x - p.position.x, y: to.y - p.position.y, z: to.z - p.position.z };
    p.camYaw = Math.atan2(-d.x, -d.z);
    p.camPitch = -Math.atan2(d.y, Math.hypot(d.x, d.z)) * 0.8;
    const flat = Math.hypot(d.x, d.z);
    if (flat < 6) { key('KeyW', false); key('ShiftLeft', false); key('KeyC', true); } // (over it: down)
  } });
  key('KeyW', false); key('ShiftLeft', false); key('KeyC', false);
  return t;
}

export async function land(opts = {}) {
  const { TERRACE } = await import('/src/scenes/Odym.js');
  const t = await flyAt({ x: TERRACE.x, y: 1, z: TERRACE.z + 4 }, (st) => !st.player.control, { maxT: 60, ...opts });
  log.push(`land ${t.toFixed(1)}s`);
  return step((st) => st.player.control, { maxT: 160, ...opts });
}

// aim a little down ahead of him and click, every 2 s, until control is taken
export async function wall(opts = {}) {
  const s = G().story, p = s.player;
  let clicks = 0;
  p.camPitch = 0.45;
  const t = await step((st) => !st.player.control, { maxT: 40, ...opts, onStep: (st, n) => { if (st.player.control && n % 60 === 30) { mouse('mousedown'); mouse('mouseup'); clicks++; } } });
  log.push(`wall ${t.toFixed(1)}s, ${clicks} clicks, ${s.powers.live.length} live`);
  return step((st) => st.player.control, { maxT: 160, ...opts });
}

// the camera kept on the ring, the button held (with `wobble`, off it a second in every five)
export async function forge({ wobble = false, ...opts } = {}) {
  const g = G(), s = g.story, p = s.player, cam = g.engine.camera;
  mouse('mousedown');
  let on = 0, n0 = 0;
  const t = await step((st) => !st.player.control, { maxT: 90, clicks: false, ...opts, onStep: (st, n) => {
    if (!st.player.control) return;
    n0++;
    const r = st.hp.hoop.position, c = cam.position;
    const d = { x: r.x - c.x, y: r.y - c.y, z: r.z - c.z };
    const off = wobble && n % 150 < 30 ? 0.25 : 0;
    p.camYaw = Math.atan2(-d.x, -d.z) + off;
    p.camPitch = -Math.atan2(d.y, Math.hypot(d.x, d.z));
    if (st.hud?.towerbars?.querySelector('.t:not(.chained)')) on++;
  } });
  mouse('mouseup');
  log.push(`forge ${t.toFixed(1)}s (${n0} frames, ${on} on it)`);
  return step((st) => st.player.control, { maxT: 160, ...opts });
}

export async function toOa(opts = {}) {
  const g = G(), s = g.story, p = s.player;
  // up off the plateau
  key('Space', true); g.engine.frame(1 / 30, false); key('Space', false);
  for (let i = 0; i < 3; i++) g.engine.frame(1 / 30, false);
  key('Space', true); g.engine.frame(1 / 30, false); key('Space', false);
  key('Space', true);
  const t = await step((st) => !st.player.control, { maxT: 30, ...opts });
  key('Space', false);
  log.push(`up ${t.toFixed(1)}s`);
  await step((st) => st.player.control && st.world === 'oa', { maxT: 120, ...opts });
  const { HALL } = await import('/src/scenes/Hall.js');
  const t2 = await flyAt({ x: HALL.x, y: HALL.y + 4, z: HALL.z + 4 }, (st) => !st.player.control, { maxT: 60, ...opts });
  log.push(`to the Hall ${t2.toFixed(1)}s`);
  return step((st) => st.player.control, { maxT: 160, ...opts });
}

export async function toEnd(opts = {}) {
  const s = G().story, p = s.player, kw = s.kilowog.root.position;
  key('KeyW', true);
  const t = await step((st) => !st.player.control, { maxT: 40, ...opts, onStep: () => { p.camYaw = Math.atan2(-(kw.x - p.position.x), -(kw.z - p.position.z)); p.camPitch = 0.2; } });
  key('KeyW', false);
  log.push(`out ${t.toFixed(1)}s`);
  return step(() => !!document.querySelector('#screen.show'), { maxT: 120, ...opts });
}
