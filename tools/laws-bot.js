// A scripted player for Part Eight's last chapter (`#laws`): down the Sciencells' shaft with the cage to the cell
// (over the rail, then down onto the walkway), the Hall's choice (`pick` 0: speak up, 1: say nothing), the walk to
// Ganthet, the flight back to the Sciencells' tower and down its throat, the walk to Sinestro's cell, on through Ysmault
// to the end card. In the page on the dev server: `const B = await import('/tools/laws-bot.js'); await B.run()`.
//   stopAt    a regex on the objective, to stop there with control
//   atPick    stop when the Hall's choice comes up, unanswered
//   shot      { prefix, every, n, from }: a capture every so often (from a time on)
// Not shipped.
const G = () => window.__game;
const ch = new MessageChannel();
let res = null;
ch.port1.onmessage = () => { const r = res; res = null; r?.(); };
const yieldNow = () => new Promise((r) => { res = r; ch.port2.postMessage(0); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const cv = () => G().engine.renderer.domElement;
const click = () => { cv().dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true })); window.dispatchEvent(new MouseEvent('mouseup', { button: 0 })); cv().dispatchEvent(new MouseEvent('click', { button: 0, bubbles: true })); };
const key = (code, on) => window.dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code }));

export async function run({ pick = 0, maxT = 900, shot = null, log = 10, stopAt = null, atPick = false } = {}) {
  const g = G();
  for (let i = 0; i < 60 && !g.story; i++) { document.querySelector('#screen.show button')?.click(); await sleep(200); }
  for (let i = 0; i < 600 && document.querySelector('#loading')?.className !== 'done'; i++) await sleep(100);
  const s = g.story, p = s.player;
  g.engine.paused = true;
  const { cellFront } = await import('/src/scenes/Sciencells.js');
  const { HALL } = await import('/src/scenes/Hall.js');
  const out = { timeline: [], phases: [], lines: [], end: null, errors: [] };
  const say0 = s.ui.say.bind(s.ui);
  s.ui.say = (o) => { out.lines.push(`${t.toFixed(0)} ${o.who}: ${String(o.text).slice(0, 40)}`); return say0(o); };
  const held = new Set(), press = (c, on) => { if (on === held.has(c)) return; key(c, on); if (on) held.add(c); else held.delete(c); };
  const tap = (c) => { key(c, true); taps.push(c); };
  let taps = [];
  let t = 0, n = 0, lastObj = '', flew = -9, lastE = -9, picked = false;
  const aim = (tp) => { const pp = p.position; p.camYaw = Math.atan2(pp.x - tp.x, pp.z - tp.z); p.camPitch = 0.25; };
  const flyTo = (goal, { over = 2.0, near = 1.4 } = {}) => {
    if (!p.flying && t - flew > 0.8 && p.position.distanceTo(goal) > 3) { key('Space', true); key('Space', false); key('Space', true); key('Space', false); flew = t; }
    const dx = goal.x - p.position.x, dz = goal.z - p.position.z, h = Math.hypot(dx, dz);
    aim(goal);
    const wantY = h > near ? Math.max(goal.y + over, Math.min(p.position.y, goal.y + over + h * 0.9)) : goal.y - 1;
    press('KeyW', h > near * 0.6);
    press('ShiftLeft', h > 30);
    press('KeyC', p.position.y > wantY + 0.3);
    press('Space', p.flying && p.position.y < wantY - 0.6);
  };
  const walkTo = (goal, stop = 1.6) => {
    aim(goal);
    press('KeyW', Math.hypot(goal.x - p.position.x, goal.z - p.position.z) > stop);
  };
  while (t < maxT) {
    for (const c of taps) key(c, false);
    taps = [];
    const obj = s.ui.el.objective.classList.contains('show') ? s.ui.el.objective.textContent : '';
    if (obj !== lastObj) { out.phases.push(`${t.toFixed(0)}s ${obj}`); lastObj = obj; }
    if (stopAt && stopAt.test(obj) && p.control) { out.end = `${t.toFixed(1)}s stopped at "${obj}"`; break; }
    const pickShown = s.ui.el.choice?.classList.contains('show') && !s.ui.el.choice.classList.contains('arming');
    if (pickShown && atPick) { out.end = `${t.toFixed(1)}s at the pick`; break; }
    if (pickShown && !picked) { tap(`Digit${pick + 1}`); picked = true; }
    if (p.control && !s.busy) {
      if (/Take Sinestro|Sinestro’s cell/.test(obj)) {
        // (down the open shaft first, inside the walkways; out over the first tier's only once down to it)
        const goal = cellFront(0, 0), high = p.position.y - goal.y > 1.6;
        if (high) {
          const inner = new THREE_V(goal.x * 0.55, goal.y, goal.z * 0.55), r = Math.hypot(p.position.x, p.position.z);
          aim(inner);
          press('KeyW', Math.hypot(inner.x - p.position.x, inner.z - p.position.z) > 0.8 && r > 0);
          press('KeyC', r < 7.6);
          press('Space', r >= 7.6 && p.flying);
          press('ShiftLeft', false);
          if (!p.flying && t - flew > 0.8) { key('Space', true); key('Space', false); key('Space', true); key('Space', false); flew = t; }
        } else flyTo(goal, { over: 1.5 });
      }
      else if (/after Ganthet/.test(obj)) {
        const e = new THREE_V(HALL.x, HALL.y, HALL.z + 15.4);
        walkTo(e, 2.0);
        if (p.position.distanceTo(e) < 2.6 && t - lastE > 1) { tap('KeyE'); lastE = t; }
      } else if (/back down to the Sciencells/.test(obj)) {
        const tw = s.oa.cellTower, h = Math.hypot(tw.at.x - p.position.x, tw.at.z - p.position.z);
        flyTo(new THREE_V(tw.at.x, h < 4 ? -20 : tw.top + 10, tw.at.z), { over: 0, near: 2 });
      } else for (const c of [...held]) press(c, false);
      // E at the cell, once he's on the walkway before it
      if (/Sinestro’s cell/.test(obj) && !p.flying && p.position.distanceTo(cellFront(0, 0)) < 2.4 && t - lastE > 1) { for (const c of [...held]) press(c, false); tap('KeyE'); lastE = t; }
    } else {
      for (const c of [...held]) press(c, false);
      if (!p.control && ++n % 45 === 0) click();
    }
    try { g.engine.frame(1 / 30, false); } catch (e) { out.errors.push(String(e)); break; }
    t += 1 / 30;
    if (Math.round(t * 30) % 5 === 0) await yieldNow();
    if (shot && t >= (shot.from ?? 0) && Math.round(t * 30) % Math.round(shot.every * 30) === 0) await g.shot(`${shot.prefix}${String(shot.n++).padStart(3, '0')}`, 1 / 30);
    if (Math.round(t * 30) % (log * 30) === 0 && out.timeline.push(`${t.toFixed(0)}s ${s.current?.constructor?.name} pos ${p.position.toArray().map((v) => v.toFixed(1)).join(',')} fly ${p.flying} ctl ${p.control}`) > 40) out.timeline.shift();
    if (document.querySelector('#screen.show')) { out.end = `${t.toFixed(1)}s ${document.querySelector('#screen.show')?.textContent.replace(/\s+/g, ' ').slice(0, 90)}`; break; }
  }
  for (const c of held) key(c, false);
  return out;
}
class THREE_V { constructor(x, y, z) { this.x = x; this.y = y; this.z = z; } }
