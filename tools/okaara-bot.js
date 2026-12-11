// A scripted player for Part Nine's Okaara (`#okaara`, story/Okaara.js). In the page: `const B = await
// import('/tools/okaara-bot.js'); await B.start(); await B.descent(); await B.fight(); await B.chase(); await B.palace();
// await B.toEnd()`. Steps the game a frame at a time with the engine paused, clicks the cutscenes' lines along, flies Hal
// by the keys (the camera turned where he's to go, W held) and fights by the keys and the mouse. Not shipped.
//   start({ shot })            the card, the descent, to the first control (flying with the squad)
//   descent({ shot })          on to the great heap until the Orange Lanterns come up out of the hoard
//   fight({ shot, hope })      the Orange Lanterns, as vega-bot's (H when ready with one near; the guard raised as a grab
//                              rushes him and held; the fist at the stilled or opened), to Larfleeze over his door
//   chase({ shot })            after him into the mouth, the cave-in, down the tunnel into the palace
//   palace({ shot, hope })     Larfleeze's lunges: the guard as he comes (`parry`: raised late, as he reaches); H when he's
//                              close (`hope` false: never), to his quiet
//   toEnd({ shot })            the origin, the battery's voice, to the end card
const G = () => window.__game;
const ch = new MessageChannel();
let res = null;
ch.port1.onmessage = () => { const r = res; res = null; r?.(); };
const yieldNow = () => new Promise((r) => { res = r; ch.port2.postMessage(0); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }));
const tap = (code) => { key(code, true); G().engine.frame(1 / 30, false); key(code, false); };
const mouse = (type) => { const cv = G().engine.renderer.domElement; cv.dispatchEvent(new MouseEvent(type, { button: 0, bubbles: true })); if (type === 'mouseup') window.dispatchEvent(new MouseEvent('mouseup', { button: 0 })); };
const takeOff = () => { tap('Space'); for (let i = 0; i < 4; i++) G().engine.frame(1 / 30, false); tap('Space'); };
const click = () => { mouse('mousedown'); mouse('mouseup'); G().engine.renderer.domElement.dispatchEvent(new MouseEvent('click', { button: 0, bubbles: true })); };
export const log = [], trace = [];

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
    if (shot && n % Math.round(shot.every * 30) === 0) await g.shot(`${shot.prefix}${String(shot.n++).padStart(3, '0')}`, 1 / 30);
    if (s && until(s)) return t;
  }
  return -1;
}

// the camera turned at a point (so he flies at it with W held)
function aimAt(p, T) {
  const d = { x: T.x - p.position.x, y: T.y - p.position.y - 1.2, z: T.z - p.position.z };
  p.camYaw = Math.atan2(-d.x, -d.z);
  p.camPitch = -Math.atan2(d.y, Math.hypot(d.x, d.z)) * 0.9 + 0.1;
  return Math.hypot(d.x, d.y, d.z);
}

export async function start(opts = {}) {
  const g = G();
  for (let i = 0; i < 60 && !g.story; i++) { document.querySelector('#screen.show button')?.click(); await sleep(250); }
  for (let i = 0; i < 600 && document.querySelector('#loading')?.className !== 'done'; i++) await sleep(100);
  return step((s) => s.player.control, { maxT: 200, ...opts });
}

export async function descent(opts = {}) {
  const s = G().story, p = s.player;
  const { MOUTH } = await import('/src/scenes/Okaara.js');
  key('KeyW', true);
  const t = await step((st) => st.ok?.fighting && st.player.control, { maxT: 90, ...opts, onStep: () => aimAt(p, { x: MOUTH.x, y: 40, z: MOUTH.z }) });
  key('KeyW', false);
  log.push(`descent ${t.toFixed(1)}s, at z ${p.position.z.toFixed(0)}`);
  return t;
}

// the Orange Lanterns, as vega-bot fights them
async function brawl(fc, until, { hope = true, maxT = 240, ...opts } = {}) {
  const g = G(), s = g.story, p = s.player;
  let swings = 0, pulses = 0, raises = 0, guarding = false, opened = 0;
  const quip = fc.onQuip;
  fc.onQuip = (k, m) => { if (k === 'parried') opened++; quip?.(k, m); };
  const h0 = s.powers.health;
  let minH = h0;
  const t = await step(until, { maxT, clicks: false, ...opts, onStep: (st, n) => {
    if (!st.player.control) return;
    minH = Math.min(minH, st.powers.health);
    const foes = fc.members.filter((m) => m.alive && m.side === 'avarice').sort((a, b) => a.pos.distanceTo(p.position) - b.pos.distanceTo(p.position));
    const f = foes[0];
    if (!f) return;
    const dist = aimAt(p, { x: f.pos.x, y: f.pos.y + f.hips, z: f.pos.z });
    const o = st.orange;
    if (hope && o?.on && o.k >= 1 && o.lit <= 0 && dist < 11) { tap('KeyH'); pulses++; }
    const rushing = foes.find((m) => m.action?.kind === 'grab' && (!m.action.foe || m.action.foe.isHal) && (m.action.phase === 'dash' || m.action.phase === 'feed') && m.pos.distanceTo(p.position) < 12);
    if (rushing && !guarding) { key('KeyF', true); guarding = true; raises++; } else if (!rushing && guarding) { key('KeyF', false); guarding = false; }
    const open = foes.find((m) => (m.stilled > 0 || m.exposed > 0) && m.pos.distanceTo(p.position) < 11);
    if (open && !guarding) { aimAt(p, { x: open.pos.x, y: open.pos.y + open.hips, z: open.pos.z }); if (n % 24 === 0) { mouse('mousedown'); mouse('mouseup'); swings++; } }
    key('KeyW', dist > 9 && !guarding);
  } });
  key('KeyW', false); key('KeyF', false);
  fc.onQuip = quip;
  return { t, swings, pulses, raises, opened, h0, minH };
}

export async function fight({ hope = true, ...opts } = {}) {
  const s = G().story;
  const r = await brawl(s.ok.fc, (st) => !st.player.control, { hope, ...opts });
  log.push(`fight ${r.t.toFixed(1)}s, ${r.swings} swings, ${r.pulses} hope, ${r.raises} guards, ${r.opened} parried, health ${r.h0.toFixed(0)} → min ${r.minH.toFixed(0)}, charge ${s.powers.charge.toFixed(0)}`);
  return r.t;
}

export async function chase(opts = {}) {
  const s = G().story, p = s.player;
  const { MOUTH, DAIS } = await import('/src/scenes/Okaara.js');
  await step((st) => st.player.control, { maxT: 120, ...opts });
  if (!p.flying) takeOff();
  // at the mouth, then in along the tunnel
  key('KeyW', true);
  const t1 = await step((st) => !st.player.control, { maxT: 90, ...opts, onStep: () => { const T = p.position.z > MOUTH.z + 6 ? { x: MOUTH.x, y: 7, z: MOUTH.z } : { x: MOUTH.x, y: 6.5, z: MOUTH.z - 60 }; aimAt(p, T); } });
  key('KeyW', false);
  log.push(`to the mouth ${t1.toFixed(1)}s`);
  await step((st) => st.player.control, { maxT: 60, ...opts });
  if (!p.flying) takeOff();
  key('KeyW', true);
  const t2 = await step((st) => !st.player.control, { maxT: 60, ...opts, onStep: () => aimAt(p, { x: DAIS.x, y: 5, z: DAIS.z }) });
  key('KeyW', false);
  log.push(`down the tunnel ${t2.toFixed(1)}s`);
  return t2;
}

export async function palace({ hope = true, parry = false, ...opts } = {}) {
  const g = G(), s = g.story, p = s.player, ok = s.ok;
  const { HOPE } = await import('/src/story/Orange.js');
  await step((st) => st.player.control, { maxT: 120, ...opts });
  if (!p.flying) takeOff();
  let raises = 0, pulses = 0, guarding = false, wasted = 0;
  const h0 = s.powers.health;
  let minH = h0;
  const t = await step((st) => !st.player.control, { maxT: 240, clicks: false, ...opts, onStep: () => {
    if (!s.player.control) return;
    minH = Math.min(minH, s.powers.health);
    const lf = ok.larf, L = ok.lfs, pos = lf.holder.position;
    const d = aimAt(p, { x: pos.x, y: pos.y, z: pos.z });
    if ((trace.n = (trace.n ?? 0) + 1) % 10 === 1 && trace.n < 400) trace.push(`${L.phase} ${d.toFixed(1)} lit ${s.orange?.lit?.toFixed(1)} k ${s.orange?.k?.toFixed(2)}`);
    // (the guard as he comes: raised at the lunge's start, or late, as he reaches, for a parry)
    const coming = L.phase === 'lunge' && (parry ? d < 5 : d < 16) || L.phase === 'feed';
    if (coming && !guarding) { key('KeyF', true); guarding = true; raises++; } else if (!coming && guarding) { key('KeyF', false); guarding = false; }
    const o = s.orange;
    if (hope && o?.on && o.k >= 1 && o.lit <= 0 && d < HOPE.radius - 1) { tap('KeyH'); pulses++; }
    else if (hope && o?.on && o.k >= 1 && o.lit <= 0 && d < HOPE.radius + 4 && L.phase === 'reel') { tap('KeyH'); pulses++; wasted++; }
    // (he won't be caught: waiting for him to come, closing only when he's far off)
    key('KeyW', !guarding && d > 24 && L.phase === 'circle');
  } });
  key('KeyW', false); key('KeyF', false);
  log.push(`palace ${t.toFixed(1)}s, ${raises} guards, ${pulses} hope (${wasted} at the edge), health ${h0.toFixed(0)} → min ${minH.toFixed(0)}, charge ${s.powers.charge.toFixed(0)}`);
  return t;
}

export async function toEnd(opts = {}) {
  return step(() => !!document.querySelector('#screen.show'), { maxT: 200, ...opts });
}
