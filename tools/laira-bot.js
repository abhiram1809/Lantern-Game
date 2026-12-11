// A scripted player for Part Ten's Ysmault (`#laira`, story/Laira.js). In the page: `const B = await import('/tools/laira-bot.js');
// await B.start(); await B.dome(); await B.fight(); await B.hold(); await B.toEnd()`. Steps the game a frame at a time with the
// engine paused (crypt-bot.js's `step`), clicks the cutscenes' lines along, flies and fights by the keys and the mouse.
//   start()   the arrival, to the first control
//   dome()    into the air and to the spit, to Kilowog's dome (hitting the Reds in the way, if `fight`)
//   fight()   the dead of the lake (the nearest of them, then Laira); the guard raised as a grab rushes him
//   hold()    his light held on her (the camera turned onto her each frame, against her pull; `off` s looking away part way)
//   toEnd()   to the end card
import { step, log } from './crypt-bot.js';
export { step, log };
const G = () => window.__game;
const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }));
const mouse = (type) => { const cv = G().engine.renderer.domElement; cv.dispatchEvent(new MouseEvent(type, { button: 0, bubbles: true })); if (type === 'mouseup') window.dispatchEvent(new MouseEvent('mouseup', { button: 0 })); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function start(opts = {}) {
  const g = G();
  for (let i = 0; i < 60 && !g.story; i++) { document.querySelector('#screen.show button')?.click(); await sleep(250); }
  for (let i = 0; i < 900 && g.ui.load; i++) await sleep(100);
  return step((s) => s.player.control, { maxT: 160, ...opts });
}

function aim(p, at, lift = 0.12) {
  const d = { x: at.x - p.position.x, y: at.y - p.position.y - 1.2, z: at.z - p.position.z };
  p.camYaw = Math.atan2(-d.x, -d.z);
  p.camPitch = -Math.atan2(d.y, Math.hypot(d.x, d.z)) * 0.8 + lift;
  return Math.hypot(d.x, d.y, d.z);
}

export async function dome(opts = {}) {
  const g = G(), s = g.story, p = s.player, body = s.ly.dome.position;
  key('Space', true); g.engine.frame(1 / 30, false); key('Space', false); g.engine.frame(1 / 30, false);
  key('Space', true); g.engine.frame(1 / 30, false); key('Space', false);
  const t = await step((st) => !st.player.control, { maxT: 80, clicks: false, ...opts, onStep: (st) => {
    if (!st.player.control) return;
    aim(p, { x: body.x, y: body.y + 3, z: body.z }, 0.02);
    key('KeyW', true);
  } });
  key('KeyW', false);
  log.push(`dome ${t.toFixed(1)}s`);
  return step((st) => st.player.control, { maxT: 200, ...opts });
}

export async function fight(opts = {}) {
  const g = G(), s = g.story, fc = s.ly.fc, ly = s.ly, p = s.player;
  const st = { swings: 0, guards: 0, guarding: false, minH: s.powers.health };
  let finished = 0;
  const f0 = fc.onFinished;
  fc.onFinished = (m) => { finished++; f0?.(m); };
  const t = await step((S) => !S.player.control, { maxT: 240, clicks: false, ...opts, onStep: (S, n) => {
    if (!S.player.control) return;
    st.minH = Math.min(st.minH, s.powers.health);
    const dead = fc.members.filter((m) => m.alive && m.side === 'death');
    const ranks = dead.filter((m) => m !== ly.lairaM && m.state !== 'apart');
    const her = dead.filter((m) => m === ly.lairaM && m.state !== 'apart');
    const f = (ranks.length ? ranks : her).sort((a, b) => a.pos.distanceTo(p.position) - b.pos.distanceTo(p.position))[0];
    const rushing = dead.find((m) => m.action?.kind === 'grab' && (!m.action.foe || m.action.foe.isHal) && (m.action.phase === 'dash' || m.action.phase === 'feed') && m.pos.distanceTo(p.position) < 10);
    if (rushing && !st.guarding) { key('KeyF', true); st.guarding = true; st.guards++; } else if (!rushing && st.guarding) { key('KeyF', false); st.guarding = false; }
    if (!f) { key('KeyW', false); return; }
    const dist = aim(p, { x: f.pos.x, y: f.pos.y + f.hips, z: f.pos.z });
    if (!st.guarding && dist < 12 && n % 14 === 0) { mouse('mousedown'); mouse('mouseup'); st.swings++; }
    key('KeyW', dist > 6); // (on at it behind the shield: standing still behind it, it never got in reach)
  } });
  key('KeyW', false); key('KeyF', false);
  fc.onFinished = f0;
  log.push(`fight ${t.toFixed(1)}s: ${st.swings} swings, ${st.guards} guards, ${finished} finished, her pairs ${ly.pairs}, health min ${st.minH.toFixed(0)}`);
  return step((S) => S.player.control, { maxT: 120, ...opts });
}

export async function hold({ off = 0, ...opts } = {}) {
  const g = G(), s = g.story, p = s.player, l = s.ly.laira;
  const at = { x: 0, y: 0, z: 0 };
  let t = 0, down = false, looked = 0;
  const r = await step((S) => !S.player.control, { maxT: 90, clicks: false, ...opts, onStep: (S) => {
    if (!S.player.control) return;
    t += 1 / 30;
    if (!down) { mouse('mousedown'); down = true; }
    if (off && t > 2 && looked < off) { looked += 1 / 30; return; }
    const c = l.rig.bonePosition('chest', l.holder.position.clone());
    const cam = g.engine.camera.position, d = { x: c.x - cam.x, y: c.y - cam.y, z: c.z - cam.z };
    p.camYaw = Math.atan2(-d.x, -d.z);
    p.camPitch = -Math.atan2(d.y, Math.hypot(d.x, d.z));
    void at;
  } });
  if (down) mouse('mouseup');
  log.push(`hold ${r.toFixed(1)}s (off ${off}s)`);
  return r;
}

export async function toEnd(opts = {}) {
  return step(() => !!document.querySelector('#screen.show'), { maxT: 200, ...opts });
}
