// A scripted player for Part Nine's interlude at Ferris (`#interlude`, story/Interlude.js). In the page: `const B = await
// import('/tools/interlude-bot.js'); await B.start(); await B.morning(); await B.fly(); await B.toEnd()`. It steps the
// game a frame at a time with the engine paused, clicks the cutscenes' lines along, walks Hal by the keys, and flies the
// prototype by its mouse-aim (the jet's `aim`, `throttle`) and keys (G gear, B brakes). Not shipped.
//   start({ shot })               the card to the first control (at Hangar Two's mouth)
//   morning({ shot })             in to Carol, the talk, out to the prototype, to the flight's control
//   fly({ shot, land: 'cheat' })  the card: off, up to 10,000 ft, held level, down over the bridge, and home (`land`
//                                 'cheat' puts it on the runway at the last leg; 'fly' flies the approach)
//   toEnd({ shot })               the dusk, the call, up into the sky, to the end card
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
    if (shot && n % Math.round(shot.every * 30) === 0) await g.shot(`${shot.prefix}${String(shot.n++).padStart(2, '0')}`, 1 / 30);
    if (s && until(s)) return t;
  }
  return -1;
}

export async function start(opts = {}) {
  const g = G();
  for (let i = 0; i < 60 && !g.story; i++) { document.querySelector('#screen.show button')?.click(); await sleep(250); }
  for (let i = 0; i < 600 && document.querySelector('#loading')?.className !== 'done'; i++) await sleep(100);
  return step((s) => s.player.control, { maxT: 160, ...opts });
}

// walk Hal at a point (the camera turned at it, W held) while `until` is false
async function walkAt(to, until, opts) {
  const s = G().story, p = s.player;
  key('KeyW', true);
  const t = await step(until, { ...opts, onStep: (st) => { if (!st.player.control) { key('KeyW', false); return; } key('KeyW', true); const T = typeof to === 'function' ? to() : to; p.camYaw = Math.atan2(-(T.x - p.position.x), -(T.z - p.position.z)); p.camPitch = 0.2; } });
  key('KeyW', false);
  return t;
}

export async function morning(opts = {}) {
  const { CAROL_IN } = await import('/src/story/Exile.js');
  const { JET_SPOT } = await import('/src/scenes/Ferris.js');
  const t1 = await walkAt(CAROL_IN, (st) => !st.player.control, { maxT: 40, ...opts });
  log.push(`to Carol ${t1.toFixed(1)}s`);
  await step((st) => st.player.control, { maxT: 160, ...opts });
  const t2 = await walkAt(JET_SPOT, (st) => !st.player.control, { maxT: 60, ...opts });
  log.push(`to the prototype ${t2.toFixed(1)}s`);
  return step((st) => st.player.control && st.jet?.enabled, { maxT: 60, ...opts });
}

// fly the card by the jet's own aim: yaw and pitch level with the horizon, the throttle set
export async function fly({ land = 'cheat', ...opts } = {}) {
  const g = G(), s = g.story, jet = s.jet;
  const { FT } = await import('/src/vehicles/Jet.js');
  const { BRIDGE } = await import('/src/city/Layout.js');
  const { LOT } = await import('/src/scenes/Ferris.js');
  const span = { x: BRIDGE.x, z: LOT.z + (BRIDGE.towers[0] + BRIDGE.towers[1]) / 2 };
  const card = () => [...document.querySelectorAll('#testcard li')].map((l) => l.className);
  const doneN = () => card().filter((c) => c === 'done').length;
  let phase = 'roll', gearUp = false, t0 = g.engine.time;
  const yawTo = (x, z) => Math.atan2(x - jet.pos.x, z - jet.pos.z);
  const t = await step(() => doneN() >= 5 || jet.crashed, { maxT: 400, clicks: false, ...opts, onStep: () => {
    if (!jet.enabled) return;
    const n = doneN(), ft = jet.alt * FT;
    if (n === 0) { jet.throttle = 1.1; jet.aim.pitch = jet.speed > 75 ? 0.22 : 0; if (!gearUp && jet.alt > 50) { gearUp = true; tap('KeyG'); } }
    else if (n === 1) { jet.throttle = 1.0; jet.aim.pitch = ft < 9000 ? 0.32 : 0.05; }
    else if (n === 2) { jet.aim.pitch = (10200 - ft) / 40000; jet.throttle = jet.mach < 0.84 ? 0.95 : 0.7; }
    else if (n === 3) {
      phase = 'bridge';
      jet.aim.yaw = yawTo(span.x, span.z);
      const d = Math.hypot(span.x - jet.pos.x, span.z - jet.pos.z);
      // (down gently toward a thousand feet: a dive at speed couldn't pull out before the water)
      jet.aim.pitch = Math.max(-0.12, Math.min(0.1, (1000 - ft) / 20000));
      jet.throttle = jet.mach > 0.7 ? 0.45 : 0.75;
      void d;
    } else if (n === 4) {
      if (land === 'cheat' && phase !== 'down') {
        phase = 'down';
        jet.pos.set(200, jet.hc + jet.ground(200, -150), -150);
        jet.vel.set(0, 0, 0);
        jet.quat.setFromAxisAngle({ x: 0, y: 1, z: 0, isVector3: true }, -Math.PI / 2);
        jet.rig.position.copy(jet.pos); jet.rig.quaternion.copy(jet.quat);
        jet.throttle = 0;
        if (!jet.gearDown) tap('KeyG');
        key('KeyB', true);
      }
    }
  } });
  key('KeyB', false);
  log.push(`flight ${t.toFixed(1)}s, card ${card().join(' ')}, crashed ${jet.crashed}, ${(g.engine.time - t0).toFixed(0)}s game time`);
  return t;
}

export async function toEnd(opts = {}) {
  const g = G(), s = g.story, p = s.player;
  await step((st) => st.player.control && !st.jet?.enabled, { maxT: 200, ...opts });
  log.push(`dusk to the call: control, ${document.querySelector('#objective')?.textContent}`);
  tap('Space'); for (let i = 0; i < 3; i++) g.engine.frame(1 / 30, false); tap('Space');
  key('Space', true);
  const t = await step((st) => !st.player.control, { maxT: 30, ...opts });
  key('Space', false);
  log.push(`up ${t.toFixed(1)}s, y ${p.position.y.toFixed(0)}`);
  return step(() => !!document.querySelector('#screen.show'), { maxT: 60, ...opts });
}
