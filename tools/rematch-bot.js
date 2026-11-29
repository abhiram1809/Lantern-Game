// A scripted player for Part Eight's rematch (`#rematch`): through the cutscenes; the duel over Civic Plaza flown by
// the keys (the fist in reach, the gatling farther, the shield on a tell, up out of the vice, moving under the rain);
// the beam lock held; the fist fight in the street played one of three ways; on to the end card. In the page on the
// dev server: `const B = await import('/tools/rematch-bot.js'); await B.run({ brawl: 'parry' })`.
//   cheat     the duel won outright (to get to the street)
//   brawl     'parry' (covered as his punch comes, then two or three into him), 'cover' (covered all the time, punched
//             back only when he's open), 'spam' (punches, never covered)
//   stopAt    a regex on the objective, to stop there with control
// Not shipped.
const G = () => window.__game;
const ch = new MessageChannel();
let res = null;
ch.port1.onmessage = () => { const r = res; res = null; r?.(); };
const yieldNow = () => new Promise((r) => { res = r; ch.port2.postMessage(0); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const cv = () => G().engine.renderer.domElement;
const down = () => cv().dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true }));
const up = () => window.dispatchEvent(new MouseEvent('mouseup', { button: 0 }));
const click = () => { down(); up(); cv().dispatchEvent(new MouseEvent('click', { button: 0, bubbles: true })); };
const key = (code, on) => window.dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code }));

export async function run({ cheat = false, brawl = 'parry', maxT = 900, shot = null, log = 10, stopAt = null, floor = true } = {}) {
  const g = G();
  for (let i = 0; i < 60 && !g.story; i++) { document.querySelector('#screen.show button')?.click(); await sleep(200); }
  for (let i = 0; i < 400 && document.querySelector('#loading')?.className !== 'done'; i++) await sleep(100);
  const s = g.story, p = s.player, pw = s.powers;
  g.engine.paused = true;
  const { CONSTRUCTS } = await import('/src/powers/Constructs.js');
  const FIST = CONSTRUCTS.findIndex((c) => c.id === 'fist'), GAT = CONSTRUCTS.findIndex((c) => c.id === 'gatling');
  const out = { took: 0, duelTook: 0, timeline: [], end: null, lines: [], phases: [], brawl: null };
  const od = pw.damage.bind(pw);
  pw.damage = (a, f, k) => { const d = od(a, f, k); if (d > 0) { out.took += d; if (s.sin?.state === 'duel') out.duelTook += d; } return d; };
  const say0 = s.ui.say.bind(s.ui);
  s.ui.say = (o) => { out.lines.push(`${t.toFixed(0)} ${o.who}: ${String(o.text).slice(0, 34)}`); return say0(o); };
  const held = new Set(), press = (c, on) => { if (on === held.has(c)) return; key(c, on); if (on) held.add(c); else held.delete(c); };
  let t = 0, n = 0, lastHook = -9, flew = -9, firing = false, mouse = false, lastObj = '', lastPunch = -9;
  const fire = (on) => { if (on === firing) return; if (on) down(); else up(); firing = on; };
  const hold = (on) => { if (on === mouse) return; if (on) down(); else up(); mouse = on; };
  const use = (i) => { if (CONSTRUCTS[i] && pw.selected !== CONSTRUCTS[i].id) { fire(false); pw.choose(i); } };
  const aim = (tp) => { const pp = p.position; p.camYaw = Math.atan2(pp.x - tp.x, pp.z - tp.z); p.camPitch = -Math.atan2(tp.y - pp.y - 1.4, Math.hypot(tp.x - pp.x, tp.z - pp.z)) + 0.06; };
  while (t < maxT) {
    const rm = s.rm, sin = rm?.sin, B = rm?.brawl, obj = s.ui.el.objective.classList.contains('show') ? s.ui.el.objective.textContent : '';
    if (obj !== lastObj) { out.phases.push(`${t.toFixed(0)}s ${obj}`); lastObj = obj; }
    if (stopAt && stopAt.test(obj) && p.control) { out.end = `${t.toFixed(1)}s stopped at "${obj}"`; break; }
    if (floor && sin?.state === 'duel') pw.health = Math.max(pw.health, 1);
    if (B && !B.over && rm.brawling) {
      // ---- the street
      out.brawl = B.stats;
      const F = B.foe, pu = F.punch, open = B.ai.open > 0;
      // (his knuckles on their way: how long till they land)
      const left = !pu ? 9 : pu.phase === 'wind' ? pu.wind - pu.t + pu.pu.ext : pu.phase === 'ext' ? pu.pu.ext - pu.t : 9;
      if (brawl === 'parry') press('KeyF', left < 0.22 && left > -0.05);
      else if (brawl === 'cover') press('KeyF', !open);
      else press('KeyF', false);
      const want = brawl === 'spam' ? t - lastPunch > 0.4 : open && t - lastPunch > 0.3;
      if (want && !(brawl !== 'spam' && held.has('KeyF') && !open)) { click(); lastPunch = t; }
    } else if (rm?.clashing) {
      hold(true);
    } else if (p.control && sin?.state === 'duel') {
      hold(false);
      // ---- the duel
      if (!p.flying && t - flew > 0.6) { key('Space', true); key('Space', false); key('Space', true); key('Space', false); flew = t; }
      const tp = sin.tg.position, d = tp.distanceTo(p.position);
      aim(tp);
      const a = sin.action;
      const vice = a?.kind === 'vice' && a.phase !== 'recover', rain = a?.kind === 'rain' || sin.rain?.some((b) => b.falling && b.t < 0.7 && Math.hypot(b.at.x - p.position.x, b.at.z - p.position.z) < 2.5);
      const threat = (a && /lunge|fearJet/.test(a.kind) && sin.position.distanceTo(p.position) < 9) || (a?.kind === 'volley' && a.phase === 'fire');
      press('Space', vice); // (up out from between the walls)
      press('KeyD', rain);  // (moving: across under the blades)
      press('KeyW', d > 8 && !vice);
      press('ShiftLeft', d > 14);
      if (cheat) { sin.tg.health = Math.min(sin.tg.health, sin.tg.maxHealth * (rm.lawDone ? 0.31 : 0.6)); }
      if (threat) { fire(false); key('KeyF', true); out.guarding = true; }
      else {
        if (out.guarding) { key('KeyF', false); out.guarding = false; }
        if (d > 12 && d < 40) { use(GAT); fire(pw.charge > 4); }
        else { fire(false); if (d < 10.5 && t - lastHook > 0.55 && pw.charge >= 13) { use(FIST); click(); lastHook = t; } }
      }
    } else {
      hold(false);
      fire(false);
      if (out.guarding) { key('KeyF', false); out.guarding = false; }
      for (const c of held) key(c, false);
      held.clear();
      if (!p.control && ++n % 45 === 0) click();
      if (p.control && !sin) { /* nothing to do */ }
    }
    g.engine.frame(1 / 30, false);
    t += 1 / 30;
    if (Math.round(t * 30) % 5 === 0) await yieldNow();
    if (shot && Math.round(t * 30) % Math.round(shot.every * 30) === 0) await g.shot(`${shot.prefix}${String(shot.n++).padStart(3, '0')}`, 1 / 30);
    if (Math.round(t * 30) % (log * 30) === 0) out.timeline.push(`${t.toFixed(0)}s hp ${pw.health.toFixed(0)} sin ${sin ? (sin.health * 100).toFixed(0) : '-'}${B ? ` fists ${(B.health * 100).toFixed(0)}` : ''} ${sin?.state ?? ''} pos ${p.position.toArray().map((v) => v.toFixed(0)).join(',')}`);
    if (document.querySelector('#screen.show')) { out.end = `${t.toFixed(1)}s ${document.querySelector('#screen.show')?.textContent.replace(/\s+/g, ' ').slice(0, 70)}`; break; }
  }
  for (const c of held) key(c, false);
  hold(false);
  fire(false);
  pw.damage = od;
  out.took = Math.round(out.took);
  out.duelTook = Math.round(out.duelTook);
  return out;
}
