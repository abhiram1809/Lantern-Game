// A scripted player for Part Nine's lake of blood (`#bloodlake`, story/Bloodlake.js), as tools/odym-bot.js is for Odym. In
// the page: `const B = await import('/tools/bloodlake-bot.js'); await B.start(); await B.canyon(); await B.ambush(); await
// B.toEnd()`. It steps the game a frame at a time with the engine paused, clicks the cutscenes' lines along, and plays Hal
// by the keys where he has control. Not shipped.
//   start({ shot })              the card to the first control (the canyon's mouth)
//   canyon({ high, shot })       run up the canyon's floor to the crater (`high`: fly over the rim, to be seen); then its
//                                scene, to the ambush's control
//   ambush({ shot, hit })        the fight in the blood, swinging at the nearest Red (`hit`), to Atrocitus
//   toEnd({ shot })              Atrocitus, the posts, Laira, the Sinestro Corps, to the end card (or the red ring's start)
// and the red ring (`#redring`, story/Redring.js), after start():
//   toPost({ shot })             run to Sinestro's post and press E, to the rage's control
//   rage({ shot })               flown at Sinestro over the lake, to the end card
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

export async function step(until, { maxT = 120, shot = null, onStep = null } = {}) {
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
    if (s && !s.player.control && n % 40 === 0) click();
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

export async function canyon({ high = false, ...opts } = {}) {
  const g = G(), s = g.story, p = s.player;
  const { canyonX, CANYON } = await import('/src/scenes/Bloodlake.js');
  if (high) { key('Space', true); g.engine.frame(1 / 30, false); key('Space', false); for (let i = 0; i < 3; i++) g.engine.frame(1 / 30, false); key('Space', true); g.engine.frame(1 / 30, false); key('Space', false); }
  key('KeyW', true); key('ShiftLeft', true);
  let fights = 0;
  const t = await step((st) => !st.player.control, { maxT: 150, ...opts, onStep: (st) => {
    if (!st.player.control) return;
    // (in a fight: the nearest Red's way; else up the canyon's line, 20 m ahead)
    const foe = st.bl?.fc?.members.find((m) => m.alive && m.mode === 'fight' && m.side === 'rage');
    const z = p.position.z - 20, to = foe ? foe.pos : { x: canyonX(z), y: high ? 34 : 0, z };
    p.camYaw = Math.atan2(-(to.x - p.position.x), -(to.z - p.position.z));
    p.camPitch = high ? -0.25 : 0.2;
    if (foe && p.position.distanceTo(foe.pos) < 14) { if (Math.random() < 0.3) { mouse('mousedown'); mouse('mouseup'); } fights++; } // (only at a Red: clicking walking fires the fist)
  } });
  key('KeyW', false); key('ShiftLeft', false);
  log.push(`canyon ${t.toFixed(1)}s, fighting ${fights} frames`);
  void CANYON;
  return step((st) => st.player.control, { maxT: 120, ...opts });
}

export async function ambush({ hit = true, ...opts } = {}) {
  const g = G(), s = g.story, p = s.player;
  const t = await step((st) => !st.player.control, { maxT: 90, ...opts, onStep: (st, n) => {
    const foe = st.bl?.fc?.members.filter((m) => m.alive && m.side === 'rage').sort((a, b) => a.pos.distanceTo(p.position) - b.pos.distanceTo(p.position))[0];
    if (!foe || !st.player.control) return;
    p.camYaw = Math.atan2(-(foe.pos.x - p.position.x), -(foe.pos.z - p.position.z));
    if (hit && n % 9 === 0) { mouse('mousedown'); mouse('mouseup'); }
  } });
  log.push(`ambush ${t.toFixed(1)}s, health ${s.powers.health.toFixed(0)}`);
  return t;
}

export async function toEnd(opts = {}) {
  return step((s) => !!document.querySelector('#screen.show') || (s.save.load?.().checkpoint === 'redring' && s.player.control), { maxT: 260, ...opts });
}

export async function toPost(opts = {}) {
  const g = G(), s = g.story, p = s.player, post = s.bl.lake.sinestroPost;
  const at = post.foot.clone().addScaledVector(post.front, 1.4);
  key('KeyW', true); key('ShiftLeft', true);
  let pressed = 0;
  const t = await step((st) => !st.player.control, { maxT: 90, ...opts, onStep: (st, n) => {
    if (!st.player.control) return;
    p.camYaw = Math.atan2(-(at.x - p.position.x), -(at.z - p.position.z));
    p.camPitch = 0.2;
    if (Math.hypot(at.x - p.position.x, at.z - p.position.z) < 1.6) { key('KeyW', false); key('ShiftLeft', false); if (n % 6 === 0) { key('KeyE', true); key('KeyE', false); pressed++; } }
  } });
  key('KeyW', false); key('ShiftLeft', false);
  log.push(`to the post ${t.toFixed(1)}s, E ${pressed}, health ${s.powers.health.toFixed(0)}`);
  return step((st) => st.player.control, { maxT: 120, ...opts });
}

export async function rage(opts = {}) {
  const g = G(), s = g.story, p = s.player;
  key('Space', true); g.engine.frame(1 / 30, false); key('Space', false);
  for (let i = 0; i < 3; i++) g.engine.frame(1 / 30, false);
  key('Space', true); g.engine.frame(1 / 30, false); key('Space', false);
  key('KeyW', true); key('ShiftLeft', true);
  const t = await step((st) => !st.player.control, { maxT: 40, ...opts, onStep: (st) => {
    const to = st.bl.sin.holder.position, d = { x: to.x - p.position.x, y: to.y - p.position.y, z: to.z - p.position.z };
    p.camYaw = Math.atan2(-d.x, -d.z);
    p.camPitch = -Math.atan2(d.y, Math.hypot(d.x, d.z));
  } });
  key('KeyW', false); key('ShiftLeft', false);
  log.push(`rage ${t.toFixed(1)}s`);
  return step(() => !!document.querySelector('#screen.show'), { maxT: 200, ...opts });
}
