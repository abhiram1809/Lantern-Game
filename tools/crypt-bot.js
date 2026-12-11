// A scripted player for Part Ten's crypt (`#crypt`, story/Crypt.js). In the page: `const B = await import('/tools/crypt-bot.js');
// await B.start(); await B.fight(); await B.climb(); await B.seal(); await B.toEnd()`. Steps the game a frame at a time with
// the engine paused, clicks the cutscenes' lines along, flies and fights by the keys and the mouse. Not shipped.
//   start({ shot })      the card, the funeral, the rings, Scar, to the first control
//   fight({ shot })      the floor: at the nearest of the dead, the guard raised as a grab rushes him, the fist; counts
//                        how often they came apart and back
//   climb({ shot })      up the well to the mouth (Abin Sur's vault on the way)
//   seal({ shot, idle }) under the seal, at whichever of them is tearing at it (`idle`: does nothing, to see it lost); then
//                        out through the mouth when Kilowog calls
//   toEnd({ shot })      to the end card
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
    if (s && until(s, t)) return t;
  }
  return -1;
}

export async function start(opts = {}) {
  const g = G();
  for (let i = 0; i < 60 && !g.story; i++) { document.querySelector('#screen.show button')?.click(); await sleep(250); }
  for (let i = 0; i < 600 && g.ui.load; i++) await sleep(100);
  return step((s) => s.player.control, { maxT: 300, ...opts });
}

// aim the camera (and so the constructs) at a point
function aim(p, at) {
  const d = { x: at.x - p.position.x, y: at.y - p.position.y - 1.2, z: at.z - p.position.z };
  p.camYaw = Math.atan2(-d.x, -d.z);
  p.camPitch = -Math.atan2(d.y, Math.hypot(d.x, d.z)) * 0.8 + 0.12;
  return Math.hypot(d.x, d.y, d.z);
}

// at the dead: the nearest (or the one `pick` says), the guard raised as a grab rushes him and held through it, the fist
function fighter(s, { pick = null } = {}) {
  const p = s.player, fc = s.cr.fc;
  const st = { swings: 0, guards: 0, guarding: false, minH: s.powers.health };
  st.step = (n, extra) => {
    st.minH = Math.min(st.minH, s.powers.health);
    const dead = fc.members.filter((m) => m.alive && m.side === 'death' && m.state !== 'apart');
    const f = pick?.(dead) ?? dead.sort((a, b) => a.pos.distanceTo(p.position) - b.pos.distanceTo(p.position))[0];
    const rushing = dead.find((m) => m.action?.kind === 'grab' && (!m.action.foe || m.action.foe.isHal) && (m.action.phase === 'dash' || m.action.phase === 'feed') && m.pos.distanceTo(p.position) < 10);
    if (rushing && !st.guarding) { key('KeyF', true); st.guarding = true; st.guards++; } else if (!rushing && st.guarding) { key('KeyF', false); st.guarding = false; }
    if (!f) { extra?.(); return; }
    const dist = aim(p, { x: f.pos.x, y: f.pos.y + f.hips, z: f.pos.z });
    if (!st.guarding && dist < 12 && n % 16 === 0) { mouse('mousedown'); mouse('mouseup'); st.swings++; }
    key('KeyW', dist > 7 && !st.guarding);
    extra?.(f, dist);
  };
  st.stop = () => { key('KeyW', false); key('KeyF', false); };
  return st;
}

export async function fight(opts = {}) {
  const g = G(), s = g.story, fc = s.cr.fc;
  let apart = 0, rebuilt = 0;
  const a0 = fc.onApart, r0 = fc.onRebuilt;
  fc.onApart = (m) => { apart++; a0?.(m); };
  fc.onRebuilt = (m) => { rebuilt++; r0?.(m); };
  const f = fighter(s);
  const t = await step((st) => !st.player.control, { maxT: 120, clicks: false, ...opts, onStep: (st, n) => { if (st.player.control) f.step(n); } });
  f.stop();
  log.push(`fight ${t.toFixed(1)}s: ${f.swings} swings, ${f.guards} guards, ${apart} apart, ${rebuilt} rebuilt, health min ${f.minH.toFixed(0)}`);
  // (on through Kilowog's call to the climb's control)
  await step((st) => st.player.control, { maxT: 30, ...opts });
  return t;
}

export async function climb(opts = {}) {
  const g = G(), s = g.story, p = s.player;
  // (into the air: Space twice)
  tap('Space'); for (let i = 0; i < 4; i++) g.engine.frame(1 / 30, false); tap('Space');
  const f = fighter(s);
  let cut = 0;
  const t = await step((st) => st.player.position.y > 29.8, { maxT: 120, ...opts, onStep: (st, n) => {
    if (!st.player.control) { cut++; return; }
    // up the middle of the shaft, swinging at anything close on the way
    key('Space', true);
    const r = Math.hypot(p.position.x, p.position.z);
    f.step(n, (m, dist) => { if (!m || dist > 6) aim(p, { x: 0, y: p.position.y + 6, z: 0 }); });
    key('KeyW', r > 2.5);
    if (r > 2.5) aim(p, { x: 0, y: p.position.y + 2, z: 0 });
  } });
  key('Space', false);
  f.stop();
  log.push(`climb ${t.toFixed(1)}s, at ${p.position.y.toFixed(1)} m, ${cut} frames of cutscene`);
  return t;
}

export async function seal({ idle = false, ...opts } = {}) {
  const g = G(), s = g.story, p = s.player, post = s.cr.sealPost;
  await step((st) => st.player.control && /seal/.test(document.querySelector('#objective')?.textContent ?? ''), { maxT: 60, ...opts });
  const f = fighter(s, { pick: (dead) => dead.filter((m) => m.state === 'tear').sort((a, b) => a.pos.distanceTo(p.position) - b.pos.distanceTo(p.position))[0] ?? null });
  let minI = 1;
  const t = await step((st) => !st.player.control || !!document.querySelector('#screen.show'), { maxT: 120, clicks: false, ...opts, onStep: (st, n) => {
    minI = Math.min(minI, post.integrity);
    if (!st.player.control || idle) return;
    // out through the mouth when he's called up
    if (st.powers.markerTarget?.label === 'Out') { f.stop(); key('Space', true); aim(p, { x: 0, y: p.position.y + 3, z: 0 }); key('KeyW', Math.hypot(p.position.x, p.position.z) > 1); return; }
    f.step(n);
  } });
  f.stop(); key('Space', false);
  log.push(`seal ${t.toFixed(1)}s, integrity min ${(minI * 100).toFixed(0)}%, health min ${f.minH.toFixed(0)}`);
  return t;
}

export async function toEnd(opts = {}) {
  return step(() => !!document.querySelector('#screen.show'), { maxT: 160, ...opts });
}
