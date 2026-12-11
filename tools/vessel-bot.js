// A scripted player for Part Ten's vessel and the White Lanterns (`#vessel`, `#white`: story/Vessel.js, story/White.js). In the
// page: `const B = await import('/tools/vessel-bot.js'); await B.start(); await B.fight()`. Steps the game a frame at a time
// with the engine paused (crypt-bot.js's `step`), clicks the cutscenes' lines along, fights by the keys and the mouse.
//   start()          to the first control (the fight among the galaxies)
//   fight({ guard }) Nekron: at him to his keep, aimed at his chest, a blow every half second; the guard raised as each of his
//                    moves strikes (`guard: false` takes everything); until control's taken away
//   hold()           the banishment's beam: held on him (story/White.js)
import { step, log } from './crypt-bot.js';
export { step, log };
const G = () => window.__game;
const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }));
const mouse = (type) => { const cv = G().engine.renderer.domElement; cv.dispatchEvent(new MouseEvent(type, { button: 0, bubbles: true })); if (type === 'mouseup') window.dispatchEvent(new MouseEvent('mouseup', { button: 0 })); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function start(opts = {}) {
  const g = G();
  for (let i = 0; i < 60 && !g.story; i++) { document.querySelector('#screen.show button')?.click(); await sleep(250); }
  for (let i = 0; i < 1200 && g.ui.load; i++) await sleep(100);
  return step((s) => s.player.control, { maxT: 260, ...opts });
}

function aim(p, at) {
  const d = { x: at.x - p.position.x, y: at.y - p.position.y - 1.2, z: at.z - p.position.z };
  p.camYaw = Math.atan2(-d.x, -d.z);
  p.camPitch = -Math.atan2(d.y, Math.hypot(d.x, d.z)) * 0.8;
  return Math.hypot(d.x, d.y, d.z);
}

export async function fight({ guard = true, maxT = 120, ...opts } = {}) {
  const g = G(), s = g.story, vs = s.vs, p = s.player;
  const st = { swings: 0, guards: 0, guarding: false, minH: s.powers.health, moves: {} };
  const t = await step((S) => !S.player.control, { maxT, clicks: false, ...opts, onStep: (S, n) => {
    if (!S.player.control) return;
    const b = vs.boss;
    st.minH = Math.min(st.minH, s.powers.health);
    if (b?.state === 'tell' && b.t < 0.05) st.moves[b.move] = (st.moves[b.move] ?? 0) + 1;
    const c = s.nk.nekron.rig.bonePosition('chest', p.position.clone());
    const dist = aim(p, c);
    const danger = b && ((b.state === 'tell' && b.t < 0.25) || b.state === 'strike');
    if (guard && danger && !st.guarding) { key('KeyF', true); st.guarding = true; st.guards++; } else if ((!danger || !guard) && st.guarding) { key('KeyF', false); st.guarding = false; }
    if (!st.guarding && dist < 16 && n % 14 === 0) { mouse('mousedown'); mouse('mouseup'); st.swings++; }
    key('KeyW', dist > 11 && !st.guarding);
  } });
  key('KeyW', false); key('KeyF', false);
  const b = vs.boss;
  log.push(`fight ${t.toFixed(1)}s: ${st.swings} swings, ${st.guards} guards, ${b?.hits ?? 0} hits, health min ${st.minH.toFixed(0)}, Nekron ${((b?.health ?? 0) / 10).toFixed(0)}%, moves ${JSON.stringify(st.moves)}`);
  return t;
}

export async function hold({ maxT = 60, ...opts } = {}) {
  const g = G(), s = g.story, p = s.player;
  let down = false;
  const t = await step((S) => !S.player.control, { maxT, clicks: false, ...opts, onStep: (S) => {
    if (!S.player.control) return;
    aim(p, s.nk.nekron.rig.bonePosition('chest', p.position.clone()));
    if (!down) { mouse('mousedown'); down = true; }
  } });
  mouse('mouseup');
  log.push(`hold ${t.toFixed(1)}s`);
  return t;
}
