// A scripted player for the convoy (Part Nine, `#convoy`), as tools/siege-bot.js is for the siege (in the page on the dev
// server: `const B = await import('/tools/convoy-bot.js'); await B.toFight(); await B.run(240)`). It plays through the keys
// and the mouse as a player does: the camera turned to what it's after, W and Shift to fly there, a hook when it's in
// reach, the shield on a tell it can block, and out of the way (sideways and up) of a Red's blood, which no shield
// stops. Not shipped.
//   toFight()              the checkpoint's card to the Sinestro Corps' fight, the flight in and the cutscenes stepped
//   run(secs, { cheat })   the fight for the cage (both of them: it carries on through the Reds' cutscene); `cheat` beats
//                          whatever it aims at (to get through to what's after); `still`: it never dodges (what a spew
//                          does to a player who stands in it)
//   toEnd()                Atrocitus, Hal adrift, on to Odym's start (story/Odym.js: tools/odym-bot.js plays it)
const G = () => window.__game;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ch = new MessageChannel();
let res = null;
ch.port1.onmessage = () => { const r = res; res = null; r?.(); };
const yieldNow = () => new Promise((r) => { res = r; ch.port2.postMessage(0); });
const click = () => { const cv = G().engine.renderer.domElement; cv.dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true })); window.dispatchEvent(new MouseEvent('mouseup', { button: 0 })); cv.dispatchEvent(new MouseEvent('click', { button: 0, bubbles: true })); };
const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }));

// step the game a frame at a time (the engine paused), clicking cutscene lines along, until `until(s)`
async function step(until, { maxT = 200, shot = null, near = false } = {}) {
  const g = G();
  g.engine.paused = true;
  let t = 0, n = 0;
  while (t < maxT) {
    const s = g.story;
    // (flying with the convoy: kept by the cage, as a player keeps up)
    if (near && s?.player.control && s.cv && s.player.position.distanceTo(s.cv.cage.position) > 16) {
      const c = s.cv.cage.position, p = s.player.position;
      s.player.place(p.clone().lerp(c.clone().add({ x: -7, y: 2, z: 6 }), 0.2), Math.PI);
      s.player.airborne(s.player.vel?.clone?.().set(0, 0, -s.cv.speed) ?? undefined);
    }
    g.engine.frame(1 / 30, false);
    t += 1 / 30;
    if (++n % 5 === 0) await yieldNow();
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
  return step((s) => s.player.control && s.cv?.fc.alive.length > 0 && !s.cv.towed, { near: true, maxT: 260, ...opts });
}

export async function run(secs, { cheat = false, still = false, log = 5 } = {}) {
  const g = G(), s = g.story, p = s.player, pw = s.powers, cv = s.cv, fc = cv.fc, post = cv.post;
  g.engine.paused = true;
  const { CONSTRUCTS } = await import('/src/powers/Constructs.js');
  const out = { took: 0, burned: 0, beaten: 0, hooks: 0, parries: 0, blocks: 0, dodges: 0, timeline: [], end: null };
  const od = pw.damage.bind(pw);
  pw.damage = (a, f, k) => { const d = od(a, f, k); if (d > 0) { out.took += d; if (k === 'fire') out.burned += d; } return d; };
  const b0 = pw.stats.blocks, p0 = pw.stats.parries ?? 0;
  const seen = new Set();
  let guarding = false, lastHook = -9, dodgeT = 0, dodgeKey = 'KeyD', held = new Set(), beat0 = 0;
  const press = (code, on) => { if (on === held.has(code)) return; key(code, on); if (on) held.add(code); else held.delete(code); };
  const guard = (on) => { if (on !== guarding) { key('KeyF', on); guarding = on; } };
  let t = 0;
  for (let f = 0; f < secs * 30; f++) {
    t += 1 / 30;
    pw.health = Math.max(pw.health, 1); // (it can't lose to its own clumsiness: what it took is counted)
    const alive = fc.alive;
    if (p.control && alive.length) {
      if (pw.selected !== 'fist') pw.choose(CONSTRUCTS.findIndex((c) => c.id === 'fist'));
      // what to go after: whoever's at the cage (chained, or burning it), else whoever's nearest
      const atCage = alive.filter((m) => (m.state === 'chain' || m.state === 'burn') && m.tower === post);
      const pick = (atCage.length ? atCage : alive).reduce((b, m) => (m.pos.distanceTo(p.position) < (b?.pos.distanceTo(p.position) ?? 1e9) ? m : b), null);
      const tp = pick.tg.position, pp = p.position, d = tp.distanceTo(pp);
      p.camYaw = Math.atan2(pp.x - tp.x, pp.z - tp.z);
      p.camPitch = -Math.atan2(tp.y - pp.y - 1.4, Math.hypot(tp.x - pp.x, tp.z - pp.z)) + 0.08;
      const chest = fc.halChest();
      // a Red's blood on its way at him (its tell, aimed his way, near), or on him: out of its line
      // (only the stream whose line he's on: the rest of the time it fights)
      const onLine = (m) => { const a = m.action, from = a.mouth ?? m.pos, rel = chest.clone().sub(from), along = rel.dot(a.dir); return along > 0 && along < 17 && rel.addScaledVector(a.dir, -along).length() < 2.6; };
      const spew = !still && alive.some((m) => m.action?.kind === 'spew' && !m.action.post && (m.action.phase === 'fire' ? onLine(m) : m.action.t > 0.5 && m.pos.distanceTo(chest) < 16));
      if (spew) { if (dodgeT <= 0) { dodgeKey = Math.random() < 0.5 ? 'KeyA' : 'KeyD'; out.dodges++; } dodgeT = 0.7; }
      dodgeT -= 1 / 30;
      const dodging = dodgeT > 0;
      press(dodgeKey, dodging);
      press(dodgeKey === 'KeyA' ? 'KeyD' : 'KeyA', false);
      press('Space', dodging);
      press('ShiftLeft', dodging || d > 10);
      press('KeyW', !dodging && d > 8);
      // a blow it can block: a lance or claws in their dash, bolts close and closing
      const threat = !dodging && (alive.some((m) => (m.action?.kind === 'lance' || m.action?.kind === 'claw') && m.action.phase === 'dash' && m.pos.distanceTo(chest) < 7)
        || fc.bolts.some((b) => b.side === 'fear' && !b.back && b.pos.distanceTo(chest) < 9 && b.vel.dot(chest.clone().sub(b.pos)) > 0));
      if (threat) guard(true);
      else {
        guard(false);
        if (!dodging && d < 10.5 && t - lastHook > 0.55 && pw.charge >= 13) {
          if (cheat) { pick.tg.health = 0; pick.beaten(null); }
          else { click(); out.hooks++; }
          lastHook = t;
        }
      }
    } else {
      for (const c of [...held]) press(c, false);
      guard(false);
      if (!p.control && f % 45 === 0) click();
    }
    g.engine.frame(1 / 30, false);
    if (f % 5 === 0) await yieldNow();
    for (const m of alive) seen.add(m);
    out.beaten = [...seen].filter((m) => !m.alive).length;
    if (f % (log * 30) === 0) out.timeline.push(`${t.toFixed(0)}s cage ${(post.integrity * 100).toFixed(0)}%${post.wreckers ? `*${post.wreckers}` : ''} | left ${alive.length} (${alive.map((m) => m.side[0] + m.kind[0]).join('')}) | hp ${pw.health.toFixed(0)} | ${s.ui.el.objective?.textContent ?? ''}`);
    if (document.querySelector('#screen.show')) { out.end = `${t.toFixed(1)}s card: ${document.querySelector('#screen.show h1')?.textContent}`; break; }
    if (s.cv.atro.holder.visible) { out.end = `${t.toFixed(1)}s (Atrocitus)`; break; }
  }
  void beat0;
  for (const c of [...held]) press(c, false);
  guard(false);
  pw.damage = od;
  out.blocks = pw.stats.blocks - b0;
  out.parries = (pw.stats.parries ?? 0) - p0;
  out.took = Math.round(out.took);
  out.burned = Math.round(out.burned);
  out.cage = `${(post.integrity * 100).toFixed(0)}%`;
  return out;
}

// Atrocitus to the end card, the cutscenes clicked through
export async function toEnd({ shot = null } = {}) {
  return step((s) => !!document.querySelector('#screen.show') || s?.save?.load?.().checkpoint === 'odym', { maxT: 120, shot });
}
