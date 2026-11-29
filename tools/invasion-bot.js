// A scripted player for Part Eight's invasion (`#invasion`): through the cutscenes, flown by the keys to the ring's
// marker, fighting what's there (a tower's wreckers first, the dome once nothing feeds it), then Amon Sur at Ferris, on to
// the end card. In the page on the dev server: `const B = await import('/tools/invasion-bot.js'); await B.run()`.
// `cheat`: what it hooks is beaten outright (to get through to what's after); `floor`: it can't go down (what it took is
// counted, and each site's share: for the balance); `stopAt`: a regex on the objective, to stop there with control (Amon's
// fight: `stopAt: /Amon/`, then tools/fight-bots.js `setupT()` and `run(secs, mode)` on him, `story.sin`). Not shipped.
const G = () => window.__game;
const ch = new MessageChannel();
let res = null;
ch.port1.onmessage = () => { const r = res; res = null; r?.(); };
const yieldNow = () => new Promise((r) => { res = r; ch.port2.postMessage(0); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const click = () => { const cv = G().engine.renderer.domElement; cv.dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true })); window.dispatchEvent(new MouseEvent('mouseup', { button: 0 })); cv.dispatchEvent(new MouseEvent('click', { button: 0, bubbles: true })); };
const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }));

export async function run({ cheat = false, floor = false, maxT = 900, shot = null, log = 15, stopAt = null } = {}) {
  const g = G();
  for (let i = 0; i < 60 && !g.story; i++) { document.querySelector('#screen.show button')?.click(); await sleep(200); }
  for (let i = 0; i < 400 && document.querySelector('#loading')?.className !== 'done'; i++) await sleep(100);
  const s = g.story, p = s.player, pw = s.powers;
  g.engine.paused = true;
  // (the fist in reach, the gatling held on what's farther, as a player fights them: the wheel's choice made directly)
  const { CONSTRUCTS } = await import('/src/powers/Constructs.js');
  const FIST = CONSTRUCTS.findIndex((c) => c.id === 'fist'), GAT = CONSTRUCTS.findIndex((c) => c.id === 'gatling');
  let firing = false;
  const fire = (on) => { if (on === firing) return; if (on) g.engine.renderer.domElement.dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true })); else window.dispatchEvent(new MouseEvent('mouseup', { button: 0 })); firing = on; };
  const use = (i) => { if (CONSTRUCTS[i] && pw.selected !== CONSTRUCTS[i].id) { fire(false); pw.choose(i); } };
  const out = { took: 0, hooks: 0, timeline: [], end: null, lines: [], phases: [], sites: [] };
  let site = null;
  const _v = p.position.clone();
  const od = pw.damage.bind(pw);
  pw.damage = (a, f, k) => { const d = od(a, f, k); if (d > 0) out.took += d; return d; };
  const say0 = s.ui.say.bind(s.ui);
  s.ui.say = (o) => { out.lines.push(`${t.toFixed(0)} ${o.who}: ${String(o.text).slice(0, 34)}`); return say0(o); };
  const held = new Set(), press = (c, on) => { if (on === held.has(c)) return; key(c, on); if (on) held.add(c); else held.delete(c); };
  let t = 0, n = 0, lastHook = -9, flew = -9, guarding = false, lastObj = '';
  const guard = (on) => { if (on !== guarding) { key('KeyF', on); guarding = on; } };
  const aim = (tp) => { const pp = p.position; p.camYaw = Math.atan2(pp.x - tp.x, pp.z - tp.z); p.camPitch = -Math.atan2(tp.y - pp.y - 1.4, Math.hypot(tp.x - pp.x, tp.z - pp.z)) + 0.06; };
  while (t < maxT) {
    const inv = s.inv, obj = s.ui.el.objective.classList.contains('show') ? s.ui.el.objective.textContent : '';
    if (stopAt && stopAt.test(obj) && p.control) { out.end = `${t.toFixed(1)}s stopped at "${obj}"`; break; }
    if (obj !== lastObj) {
      out.phases.push(`${t.toFixed(0)}s ${obj}`);
      lastObj = obj;
      // (a site's fight: from its objective to the next, with what it cost)
      if (site) { site.secs = Math.round(t - site.t0); site.took = Math.round(out.took - site.took0); site.lowest = Math.round(site.lowest); out.sites.push(site); site = null; }
      if (/^(Hold|Free|Save|Stop)/.test(obj)) site = { name: obj.split(':')[0], t0: t, took0: out.took, lowest: pw.health };
    }
    if (floor) pw.health = Math.max(pw.health, 1);
    if (site) site.lowest = Math.min(site.lowest, pw.health);
    if (p.control && inv) {
      if (!p.flying && t - flew > 0.6) { key('Space', true); key('Space', false); key('Space', true); key('Space', false); flew = t; }
      const alive = inv.fc.alive, amon = inv.amon, chest = inv.fc.halChest();
      let target = null, hitIt = null;
      if (amon.state === 'duel') { target = amon.tg.position; hitIt = () => { if (cheat) amon.tg.health = 0, amon.yieldFight(); }; }
      else if (alive.length) {
        const posts = inv.fc.towers.filter((tw) => !tw.down && tw.wreckers > 0 && !tw.held).sort((a, b) => a.integrity - b.integrity);
        const pool = posts.length ? alive.filter((m) => m.tower === posts[0] && m.kind === 'wrecker') : alive.filter((m) => m.kind === 'wrecker').length && inv.dome.mesh.visible ? alive.filter((m) => m.kind === 'wrecker') : alive;
        const m = (pool.length ? pool : alive).reduce((b, x) => (x.pos.distanceTo(p.position) < (b?.pos.distanceTo(p.position) ?? 1e9) ? x : b), null);
        target = m.tg.position;
        hitIt = () => { if (cheat) { m.tg.health = 0; m.beaten(null); } };
      } else if (inv.dome.mesh.visible && !inv.dome.broken) { target = inv.dome.tg.position.clone().add({ x: 0, y: 1, z: 0 }); hitIt = () => { if (cheat) inv.dome.hit(9999); }; }
      // (between sites, high over the roofs, as a player would fly it; down to it once near)
      else if (pw.markerTarget) { const m = pw.markerTarget.pos, far = Math.hypot(m.x - p.position.x, m.z - p.position.z); target = far > 180 ? m.clone().setY(Math.max(m.y, 90)) : m; }
      if (target) {
        aim(target);
        const d = target.distanceTo(p.position);
        // (stuck against something, still pushing: back off and up a moment, then round it to the side, as a player
        // steers out from under a cornice)
        if (t - (out.lastCheck ?? 0) > 1.5) { out.stuck = (held.has('KeyW') || held.has('KeyS')) && out.lastPos && out.lastPos.distanceTo(p.position) < 1.0 && d > 9 ? t : out.stuck; out.lastPos = p.position.clone(); out.lastCheck = t; }
        const since = out.stuck != null ? t - out.stuck : 9, unstick = since < 2.2;
        press('Space', unstick);
        press('KeyS', since < 1.0);
        press('KeyD', since >= 1.0 && since < 2.2);
        const threat = inv.fc.bolts.some((b) => b.side === 'fear' && !b.back && b.pos.distanceTo(chest) < 9 && b.vel.dot(_v.subVectors(chest, b.pos)) > 0) || alive.some((m) => m.action?.kind === 'lance' && m.action.phase === 'dash' && m.hand.distanceTo(chest) < 7) || (amon.state === 'duel' && amon.action && /lunge|fearJet/.test(amon.action.kind) && amon.position.distanceTo(p.position) < 8);
        const fightable = hitIt && (amon.state === 'duel' || alive.length || inv.dome.mesh.visible);
        press('KeyW', d > (fightable ? 8 : 4) && !(since < 1.0));
        press('ShiftLeft', d > (fightable ? 10 : 20));
        const ranged = !cheat && fightable && (alive.length || amon.state === 'duel') && d > 12 && d < 40;
        if (threat) { fire(false); guard(true); }
        else {
          guard(false);
          if (ranged) { use(GAT); fire(pw.charge > 4); }
          else {
            fire(false);
            if (fightable && d < (inv.dome.mesh.visible && !alive.length ? 13 : 10.5) && t - lastHook > 0.55 && pw.charge >= 13) { use(FIST); if (cheat) hitIt(); else click(); out.hooks++; lastHook = t; }
          }
        }
      } else { press('KeyW', false); press('ShiftLeft', false); guard(false); fire(false); }
    } else { press('KeyW', false); press('ShiftLeft', false); guard(false); fire(false); if (++n % 45 === 0) click(); }
    g.engine.frame(1 / 30, false);
    t += 1 / 30;
    if (Math.round(t * 30) % 5 === 0) await yieldNow();
    if (shot && Math.round(t * 30) % Math.round(shot.every * 30) === 0) await g.shot(`${shot.prefix}${String(shot.n++).padStart(3, '0')}`, 1 / 30);
    if (Math.round(t * 30) % (log * 30) === 0) out.timeline.push(`${t.toFixed(0)}s hp ${pw.health.toFixed(0)} alive ${s.inv?.fc.alive.length ?? '-'} pos ${p.position.toArray().map((v) => v.toFixed(0)).join(',')}`);
    if (document.querySelector('#screen.show')) { out.end = `${t.toFixed(1)}s ${document.querySelector('#screen.show')?.textContent.replace(/\s+/g, ' ').slice(0, 70)}`; break; }
  }
  for (const c of held) key(c, false);
  guard(false);
  fire(false);
  pw.damage = od;
  out.took = Math.round(out.took);
  return out;
}

// From the checkpoint's card to the moment he's given control over the sea, cutscenes clicked through; then he's put
// at `at` (one site's fight on its own, before he's come near another)
export async function toSite(at) {
  const g = G();
  for (let i = 0; i < 60 && !g.story; i++) { document.querySelector('#screen.show button')?.click(); await sleep(200); }
  for (let i = 0; i < 400 && document.querySelector('#loading')?.className !== 'done'; i++) await sleep(100);
  const s = g.story, p = s.player;
  g.engine.paused = true;
  for (let n = 0; n < 30 * 120; n++) {
    if (p.control && s.inv && s.ui.el.objective.classList.contains('show')) { p.place(p.position.clone().set(at.x, at.y, at.z), -Math.PI / 2); return g.engine.time; }
    g.engine.frame(1 / 30, false);
    if (!p.control && n % 45 === 0) click();
    if (n % 5 === 0) await yieldNow();
  }
  return -1;
}
