// A scripted player for the siege of Oa (Part Eight, `#siege`), as tools/arkillo-bot.js is for Arkillo's fight (in the
// page on the dev server: `const B = await import('/tools/siege-bot.js'); await B.toFight(); await B.run(240)`). It
// plays through the keys and the mouse as a player does: the camera turned to what it's after, W and Shift to fly
// there, a hook when it's in reach, the shield on a tell. Not shipped.
//   toFight()               the checkpoint's card to the fight, the cutscenes clicked through
//   run(secs, { mode })     'smart': to the tower that's worst off, its wreckers first; 'idle': nothing (how long the
//                           towers last alone); `cheat`: beats whatever it aims at (to get through to what's after)
//   toEnd()                 the lens, Parallax and the end card, the cutscenes clicked through
const G = () => window.__game;
let _v = null;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ch = new MessageChannel();
let res = null;
ch.port1.onmessage = () => { const r = res; res = null; r?.(); };
const yieldNow = () => new Promise((r) => { res = r; ch.port2.postMessage(0); });
const click = () => { const cv = G().engine.renderer.domElement; cv.dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true })); window.dispatchEvent(new MouseEvent('mouseup', { button: 0 })); cv.dispatchEvent(new MouseEvent('click', { button: 0, bubbles: true })); };
const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }));

// step the game a frame at a time (the engine paused), clicking cutscene lines along, until `until(s)`
async function step(until, { maxT = 200, shot = null } = {}) {
  const g = G();
  g.engine.paused = true;
  let t = 0, n = 0;
  while (t < maxT) {
    g.engine.frame(1 / 30, false);
    t += 1 / 30;
    if (++n % 5 === 0) await yieldNow();
    const s = g.story;
    if (s && !s.player.control && n % 45 === 0) click();
    if (shot && n % Math.round(shot.every * 30) === 0) await g.shot(`${shot.prefix}${String(shot.n++).padStart(2, '0')}`, 1 / 30);
    if (s && until(s)) return t;
  }
  return -1;
}

export async function toFight(opts) {
  const g = G();
  for (let i = 0; i < 60 && !g.story; i++) { document.querySelector('#screen.show button')?.click(); await sleep(200); }
  for (let i = 0; i < 300 && document.querySelector('#loading')?.className !== 'done'; i++) await sleep(100);
  return step((s) => s.player.control && s.sg?.fc.wrecking, opts);
}

export async function run(secs, { mode = 'smart', cheat = false, log = 5 } = {}) {
  const g = G(), s = g.story, p = s.player, pw = s.powers, sg = s.sg, fc = sg.fc, crown = sg.crown;
  g.engine.paused = true;
  const { CONSTRUCTS } = await import('/src/powers/Constructs.js');
  _v ??= p.position.clone();
  pw.choose(CONSTRUCTS.findIndex((c) => c.id === 'fist'));
  const out = { mode, took: 0, beaten: 0, hooks: 0, parries: 0, blocks: 0, timeline: [], end: null };
  const od = pw.damage.bind(pw);
  pw.damage = (a, f, k) => { const d = od(a, f, k); if (d > 0) out.took += d; return d; };
  const b0 = pw.stats.blocks, p0 = pw.stats.parries ?? 0;
  const ob = fc.onBeaten;
  fc.onBeaten = (m) => { out.beaten++; ob?.(m); };
  let flying = -9, guarding = false, lastHook = -9, held = new Set();
  const press = (code, on) => { if (on === held.has(code)) return; key(code, on); if (on) held.add(code); else held.delete(code); };
  const guard = (on) => { if (on !== guarding) { key('KeyF', on); guarding = on; } };
  let t = 0;
  for (let f = 0; f < secs * 30; f++) {
    t += 1 / 30;
    pw.health = Math.max(pw.health, 1); // (it can't lose to its own clumsiness: what it took is counted)
    const alive = fc.alive;
    if (mode === 'smart' && alive.length) {
      // what to go after: the worst-off tower's chained wreckers, else whoever's nearest
      const worst = crown.towers.filter((tw) => !tw.down && tw.wreckers > 0).sort((a, b) => a.integrity - b.integrity)[0];
      const pool = worst ? alive.filter((m) => m.tower === worst && m.kind === 'wrecker') : [];
      const pick = (pool.length ? pool : alive).reduce((b, m) => (m.pos.distanceTo(p.position) < (b?.pos.distanceTo(p.position) ?? 1e9) ? m : b), null);
      const tp = pick.tg.position, pp = p.position, d = tp.distanceTo(pp);
      p.camYaw = Math.atan2(pp.x - tp.x, pp.z - tp.z);
      p.camPitch = -Math.atan2(tp.y - pp.y - 1.4, Math.hypot(tp.x - pp.x, tp.z - pp.z)) + 0.08;
      // (up again whenever it's come down onto a platform: two taps of Space)
      if (!p.flying && t - flying > 0.6) { key('Space', true); key('Space', false); key('Space', true); key('Space', false); flying = t; }
      const far = d > 8;
      press('KeyW', far);
      press('ShiftLeft', d > 10);
      // a tell aimed at him: the shield (late, for a parry, as a lance comes in or a volley flies)
      // (what's actually coming at him: a lance in its dash, or a bolt in flight within a few metres and closing)
      const chest = fc.halChest();
      const threat = alive.some((m) => m.action?.kind === 'lance' && m.action.phase === 'dash' && m.hand.distanceTo(chest) < 7)
        || fc.bolts.some((b) => b.side === 'fear' && !b.back && b.pos.distanceTo(chest) < 9 && b.vel.dot(_v.subVectors(chest, b.pos)) > 0);
      if (threat) guard(true);
      else {
        guard(false);
        if (d < 10.5 && t - lastHook > 0.55 && pw.charge >= 13) {
          if (cheat) { pick.tg.health = 0; pick.beaten(null); }
          else { click(); out.hooks++; }
          lastHook = t;
        }
      }
    } else { press('KeyW', false); press('ShiftLeft', false); guard(false); }
    g.engine.frame(1 / 30, false);
    if (f % 5 === 0) await yieldNow();
    if (alive.length) out.cleared = null; else out.cleared ??= `${t.toFixed(0)}s`, (out.clears ??= new Set()).add(out.cleared);
    if (f % (log * 30) === 0) out.timeline.push(`${t.toFixed(0)}s ${crown.towers.map((tw) => (tw.down ? 'DOWN' : (tw.integrity * 100).toFixed(0) + (tw.wreckers ? `*${tw.wreckers}` : ''))).join(' / ')} | left ${alive.length} | hp ${pw.health.toFixed(0)}`);
    if (!s.sg.fc.wrecking || document.querySelector('#screen.show') || s.ui.el.objective.classList.contains('show') && s.ui.el.objective.textContent.includes('lens')) { out.end = `${t.toFixed(1)}s`; break; }
    if (!alive.length && mode === 'smart' && !s.player.control) { out.end = `${t.toFixed(1)}s (cutscene)`; break; }
  }
  for (const c of held) key(c, false);
  guard(false);
  pw.damage = od;
  fc.onBeaten = ob;
  out.blocks = pw.stats.blocks - b0;
  out.parries = (pw.stats.parries ?? 0) - p0;
  out.took = Math.round(out.took);
  out.clears = [...(out.clears ?? [])];
  delete out.cleared;
  out.towers = crown.towers.map((tw) => `${tw.name} ${tw.down ? 'down' : (tw.integrity * 100).toFixed(0) + '%'}`);
  return out;
}

// from the fight's end to the end card: to Sinestro at the lens (flown there), the cutscenes, the shield held
export async function toEnd({ shot = null } = {}) {
  const g = G(), s = g.story, p = s.player;
  return step((st) => {
    if (st.player.control && st.powers.markerTarget?.label === 'Sinestro') {
      // (flown there as fast as the ring goes: placed along the way)
      const to = st.powers.markerTarget.pos, d = to.distanceTo(p.position);
      if (d > 40) p.place(p.position.clone().lerp(to, Math.min(1, 1.2 / Math.max(1, d / 30))), p.yaw);
    }
    if (st.player.control && st.ui.el.objective.textContent.includes('Hold')) key('KeyF', true);
    return !!document.querySelector('#screen.show');
  }, { maxT: 240, shot });
}
