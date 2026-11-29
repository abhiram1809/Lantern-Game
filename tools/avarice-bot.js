// A scripted player for Part Nine's Agent Orange (`#avarice`, story/Avarice.js). In the page: `const B = await
// import('/tools/avarice-bot.js'); await B.start(); await B.fight(); await B.toEnd()`. Steps the game a frame at a time with
// the engine paused, clicks the cutscenes' lines along, answers the blue ring's question, and fights Larfleeze by the keys
// and the mouse. Not shipped.
//   start({ shot })                 the card, the taking, the snatch, to the fight's control
//   fight({ shot, answers, parry, hope })  Larfleeze: the guard raised as a lunge comes (late, at `parry`, for a parry) and
//                                   as his shots come; H when he's close; the fist when he's open (reeling, stunned, or the
//                                   ring blue); `answers` the choice's picks in turn (default: wrong once, then right)
//   toEnd({ shot })                 him down, the squad, the ring gone, to the end card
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
export const log = [], dists = [];
let answers = [0, 2];

export async function step(until, { maxT = 120, shot = null, onStep = null, clicks = true } = {}) {
  const g = G();
  g.engine.paused = true;
  let t = 0, n = 0, last = '', picked = false;
  while (t < maxT) {
    const s = g.story;
    onStep?.(s, n);
    g.engine.frame(1 / 30, false);
    t += 1 / 30;
    if (++n % 4 === 0) await yieldNow();
    const sub = document.querySelector('#subtitle.show .text')?.textContent ?? '';
    if (sub && sub.length > 3 && !last.startsWith(sub.slice(0, 4))) log.push(`${(g.engine.time ?? 0).toFixed(1)} ${document.querySelector('#subtitle .speaker')?.textContent ?? ''}: ${sub}`);
    if (sub) last = sub;
    // (the ring's question: its answer clicked each frame until it goes)
    const choice = document.querySelectorAll('#choice.show button');
    if (choice.length) { const i = answers[0] ?? 2; choice[i]?.click(); picked = true; }
    else if (picked) { picked = false; log.push(`answered ${answers[0] ?? 2}`); answers.shift(); }
    if (clicks && s && !s.player.control && n % 40 === 0 && !choice.length) click();
    if (shot && n % Math.round(shot.every * 30) === 0) await g.shot(`${shot.prefix}${String(shot.n++).padStart(3, '0')}`, 1 / 30);
    if (s && until(s)) return t;
  }
  return -1;
}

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
  return step((s) => s.player.control && s.ao?.boss, { maxT: 200, ...opts });
}

export async function fight({ answers: a = [0, 2], parry = true, hope = true, ...opts } = {}) {
  answers = [...a];
  const g = G(), s = g.story, p = s.player, ao = s.ao;
  const { HOPE } = await import('/src/story/Orange.js');
  let swings = 0, raises = 0, pulses = 0, guarding = false;
  const h0 = s.powers.health;
  let minH = h0;
  const t = await step((st) => ao.boss.done, { maxT: 360, ...opts, clicks: false, onStep: (st, n) => {
    if (!st.player.control) { if (guarding) { key('KeyF', false); guarding = false; } if (n % 40 === 0 && !document.querySelector('#choice.show')) click(); return; }
    minH = Math.min(minH, st.powers.health);
    const B = ao.boss, pos = st.ok.larf.holder.position;
    const d = aimAt(p, { x: pos.x, y: pos.y, z: pos.z });
    if (n % 30 === 0) dists.push(`${B.phase} ${d.toFixed(0)}`);
    const shotNear = ao.shots.some((x) => !x.back && x.pos.distanceTo(p.position) < (x.kind === 'claw' ? 7 : 9));
    const coming = (B.phase === 'lunge' && (parry ? d < 4.5 : d < 14)) || B.phase === 'feed' || shotNear;
    if (coming && !guarding) { key('KeyF', true); guarding = true; raises++; } else if (!coming && guarding) { key('KeyF', false); guarding = false; }
    const o = st.orange;
    if (hope && o?.on && o.k >= 1 && o.lit <= 0 && d < HOPE.radius - 1 && !ao.blue) { tap('KeyH'); pulses++; }
    const open = B.phase === 'reel' || B.phase === 'stun' || ao.blue;
    if (open && !guarding && d < 12 && n % 18 === 0) { mouse('mousedown'); mouse('mouseup'); swings++; }
    key('KeyW', !guarding && (open ? d > 4 : d > 20));
  } });
  key('KeyW', false); key('KeyF', false);
  log.push(`fight ${t.toFixed(1)}s, ${swings} swings, ${raises} guards, ${pulses} hope, ${ao.boss.asked} asked, blue ${ao.blue}, health ${h0.toFixed(0)} → min ${minH.toFixed(0)}, his ${ao.boss.health.toFixed(0)}`);
  return t;
}

export async function toEnd(opts = {}) {
  return step(() => !!document.querySelector('#screen.show'), { maxT: 200, ...opts });
}
