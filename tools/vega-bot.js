// A scripted player for Part Nine's Vega (`#vega`, story/Vega.js). In the page: `const B = await import('/tools/vega-bot.js');
// await B.start(); await B.markers(); await B.fight(); await B.toEnd()`. Steps the game a frame at a time with the engine
// paused, clicks the cutscenes' lines along, flies Hal by the keys and fights by the keys and the mouse. Not shipped.
//   start({ shot })            the card, the Hall (Stel, the image, Scar, the orders), the jump, to the first control
//   markers({ shot })          flown on with the squad past the markers, to the fight's start
//   fight({ shot, hope })      the Orange Lanterns: at the nearest, H when it's ready and one's near (`hope` false: never),
//                              F raised as a grab rushes him and held through it (a parry), the fist at the stilled
//                              or opened ones
//   toEnd({ shot })            to the end card
const G = () => window.__game;
const ch = new MessageChannel();
let res = null;
ch.port1.onmessage = () => { const r = res; res = null; r?.(); };
const yieldNow = () => new Promise((r) => { res = r; ch.port2.postMessage(0); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }));
const tap = (code) => { key(code, true); G().engine.frame(1 / 30, false); key(code, false); };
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
    if (shot && n % Math.round(shot.every * 30) === 0) await g.shot(`${shot.prefix}${String(shot.n++).padStart(3, '0')}`, 1 / 30);
    if (s && until(s)) return t;
  }
  return -1;
}

export async function start(opts = {}) {
  const g = G();
  for (let i = 0; i < 60 && !g.story; i++) { document.querySelector('#screen.show button')?.click(); await sleep(250); }
  for (let i = 0; i < 600 && document.querySelector('#loading')?.className !== 'done'; i++) await sleep(100);
  return step((s) => s.player.control, { maxT: 200, ...opts });
}

export async function markers(opts = {}) {
  const s = G().story, p = s.player;
  key('KeyW', true);
  const t = await step((st) => !st.player.control, { maxT: 60, ...opts, onStep: (st) => { p.camYaw = 0; p.camPitch = 0.1; } });
  key('KeyW', false);
  log.push(`markers ${t.toFixed(1)}s`);
  return step((st) => st.player.control, { maxT: 60, ...opts });
}

export async function fight({ hope = true, ...opts } = {}) {
  const g = G(), s = g.story, p = s.player, fc = s.vg.fc;
  await step((st) => st.player.control && fc.members.some((m) => m.alive), { maxT: 60, ...opts });
  let swings = 0, pulses = 0, parries = 0, n0 = 0, guarding = false, opened = 0;
  const quip = fc.onQuip;
  fc.onQuip = (k, m) => { if (k === 'parried') opened++; quip?.(k, m); };
  const h0 = s.powers.health;
  let minH = h0;
  const t = await step((st) => !st.player.control, { maxT: 240, clicks: false, ...opts, onStep: (st, n) => {
    if (!st.player.control) return;
    n0++;
    minH = Math.min(minH, st.powers.health);
    const foes = fc.members.filter((m) => m.alive && m.side === 'avarice').sort((a, b) => a.pos.distanceTo(p.position) - b.pos.distanceTo(p.position));
    const f = foes[0];
    if (!f) return;
    const d = { x: f.pos.x - p.position.x, y: f.pos.y + f.hips - p.position.y - 1.2, z: f.pos.z - p.position.z };
    p.camYaw = Math.atan2(-d.x, -d.z);
    p.camPitch = -Math.atan2(d.y, Math.hypot(d.x, d.z)) * 0.8 + 0.12;
    const dist = Math.hypot(d.x, d.y, d.z);
    // (the ring's hope: when it's ready and one of them is near)
    const o = st.orange;
    if (hope && o?.on && o.k >= 1 && o.lit <= 0 && dist < 16) { tap('KeyH'); pulses++; }
    // (a grab's rush at him: the guard raised as it comes, once, and held till it's over)
    const rushing = foes.find((m) => m.action?.kind === 'grab' && (!m.action.foe || m.action.foe.isHal) && (m.action.phase === 'dash' || m.action.phase === 'feed') && m.pos.distanceTo(p.position) < 12);
    if (rushing && !guarding) { key('KeyF', true); guarding = true; parries++; } else if (!rushing && guarding) { key('KeyF', false); guarding = false; }
    // the fist at a stilled or opened one in reach; closing in on one that isn't
    const open = foes.find((m) => (m.stilled > 0 || m.exposed > 0) && m.pos.distanceTo(p.position) < 11);
    if (open && !guarding) {
      const od = { x: open.pos.x - p.position.x, y: open.pos.y + open.hips - p.position.y - 1.2, z: open.pos.z - p.position.z };
      p.camYaw = Math.atan2(-od.x, -od.z);
      p.camPitch = -Math.atan2(od.y, Math.hypot(od.x, od.z)) * 0.8 + 0.12;
      if (n % 24 === 0) { mouse('mousedown'); mouse('mouseup'); swings++; }
    } else if (!o?.on && !guarding && n % 18 === 0) { mouse('mousedown'); mouse('mouseup'); swings++; } // (before the ring's lit: at them anyway)
    key('KeyW', dist > 9 && !guarding);
  } });
  key('KeyW', false); key('KeyF', false);
  fc.onQuip = quip;
  log.push(`fight ${t.toFixed(1)}s, ${swings} swings, ${pulses} hope, ${parries} guards raised, ${opened} parried, health ${h0.toFixed(0)} → min ${minH.toFixed(0)}, now ${s.powers.health.toFixed(0)}, charge ${s.powers.charge.toFixed(0)}`);
  return t;
}

export async function toEnd(opts = {}) {
  return step(() => !!document.querySelector('#screen.show'), { maxT: 120, ...opts });
}
