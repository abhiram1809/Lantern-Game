// A scripted player for Arkillo's fight (Part Eight, `#capture`), as tools/fight-bots.js is for Sinestro's and
// Atrocitus's (in the page on the dev server: `const B = await import('/tools/arkillo-bot.js'); await B.toFight();
// await B.run(40, 'blocker')`). Not shipped.
const G = () => window.__game;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// From the checkpoint's card to the fight: the flight north skipped (set down by the forge), the cutscenes stepped.
export async function toFight() {
  const g = G();
  for (let i = 0; i < 60 && !g.story; i++) { document.querySelector('#screen.show button')?.click(); await sleep(200); }
  const s = g.story;
  for (let i = 0; i < 200 && document.querySelector('#loading')?.className !== 'done'; i++) await sleep(100);
  const V3 = s.player.position.constructor;
  for (let i = 0; i < 2000 && !(s.ark?.state === 'fight' && s.player.control); i++) {
    if (s.player.control && s.ark?.state !== 'fight' && s.current?.constructor.name === 'Qward' && s.player.position.z > -205) s.player.place(new V3(-2, 0, -212), Math.PI);
    await g.engine.advance(0.25);
    if (i % 4 === 0) await sleep(0);
  }
  s.powers.maxHealth = 1e6;
  return s.ark?.state === 'fight';
}

// One run: `mode` 'hookSpam' (a hook every `every` frames), 'gunSpam' (the gun held), 'blocker' (the guard raised on a
// tell, `late` for a parry, early for a block; off the ground for the slam; hooks while he's open) or 'turtle' (the guard
// held throughout). Returns the damage dealt and taken, by stance and by attack.
export async function run(secs, mode, opts = {}) {
  const g = G();
  const s = g.story, p = s.player, pw = s.powers, b = s.ark, cv = g.engine.renderer.domElement;
  const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }));
  const aim = (t) => { const pp = p.position; p.camYaw = Math.atan2(pp.x - t.x, pp.z - t.z); p.camPitch = -Math.atan2(t.y - pp.y - 1.4, Math.hypot(t.x - pp.x, t.z - pp.z)) + 0.1; };
  const click = async () => { cv.dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true })); await g.engine.advance(1 / 30); window.dispatchEvent(new MouseEvent('mouseup', { button: 0 })); };
  const { CONSTRUCTS } = await import('/src/powers/Constructs.js');
  pw.choose(CONSTRUCTS.findIndex((c) => c.id === (mode === 'gunSpam' ? 'gatling' : 'fist')));
  b.endAction?.(1);
  // (both back on the forge's floor, 8 m apart: knocked about, a run can end with Hal off the floor Arkillo's held to)
  const V3 = p.position.constructor;
  p.stopFlying?.(true);
  p.place(new V3(-2, 0, -238), Math.PI);
  b.place(new V3(-1, 0, -246), 0);
  b.stun = b.exposed = b.steady = b.answered = 0;
  b.tg.health = b.tg.maxHealth;
  pw.setCharge(100);
  await g.engine.advance(0.4);
  const log = [], took = [], od = pw.damage.bind(pw), odd = pw.dealDamage.bind(pw);
  pw.damage = (amt, from, kind) => { const d = od(amt, from, kind); if (d > 0) took.push([Math.round(d), b.action?.kind ?? '-']); return d; };
  pw.dealDamage = (t, amt, pt, dir, kind) => { const st = b.stance(); const d = odd(t, amt, pt, dir, kind); if (t === b.tg) log.push([kind, d, st]); return d; };
  const p0 = pw.stats.parries ?? 0, b0 = pw.stats.blocks;
  let guarding = false, firing = false, lastHook = -99, openSince = -1;
  const guard = (on) => { if (on !== guarding) { key('KeyF', on); guarding = on; } };
  for (let f = 0; f < secs * 30; f++) {
    pw.health = pw.maxHealth;
    if (opts.fullCharge) pw.setCharge(100);
    b.tg.health = Math.max(b.tg.health, b.tg.maxHealth * 0.4);
    aim(b.tg.position);
    const a = b.action, d = Math.hypot(b.position.x - p.position.x, b.position.z - p.position.z), st = b.stance();
    if (mode === 'hookSpam') { if (f % (opts.every ?? 24) === 0 && pw.charge >= 13) await click(); }
    else if (mode === 'gunSpam') { if (!firing) { cv.dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true })); firing = true; } }
    else if (mode === 'turtle') guard(true);
    else if (mode === 'blocker') {
      let threat = false, early = false;
      if (a?.kind === 'charge') { early = true; threat = a.phase === 'rush' && d < (opts.late ? 5 : 30); }
      if (a?.kind === 'maul') { early = a.phase === 'wind' && a.t > 0.3; threat = (a.phase === 'down' && a.t < 0.2 && (!opts.late || a.t > 0.04)) || (a.phase === 'sweep' && a.t > (opts.late ? 0.34 : 0.2) && a.t < 0.45) || (a.phase === 'wind' && a.t > (opts.late ? 10 : 0.55)); }
      if (a?.kind === 'shards') { early = true; threat = a.phase === 'fling' || (!opts.late && a.phase === 'wind' && a.t > 0.4); }
      // (the slam: a player who reads it is off the ground when its ring goes out; the bot can't fly, so it's counted
      // as cleared)
      if (a?.kind === 'slam' && a.landed) b.waves.length = 0;
      const open = st === 'exposed' || st === 'reeling' || (opts.greedy && st === 'open');
      if (!open) openSince = -1; else if (openSince < 0) openSince = f;
      if (open && f - openSince >= (opts.react ?? 8) && f - lastHook > 9 && pw.charge >= 13) { guard(false); await click(); lastHook = f; }
      else guard(threat || (!opts.late && early));
    }
    await g.engine.advance(1 / 30);
    if (f % 15 === 0) await sleep(0);
  }
  if (firing) window.dispatchEvent(new MouseEvent('mouseup', { button: 0 }));
  guard(false);
  pw.damage = od; pw.dealDamage = odd;
  await g.engine.advance(0.5);
  const byStance = {};
  for (const [k, d, st] of log) byStance[`${k}@${st}`] = Math.round((byStance[`${k}@${st}`] ?? 0) + d);
  return { mode, late: !!opts.late, secs, dealt: Math.round(log.reduce((x, l) => x + l[1], 0)), hits: log.length, byStance, took: took.reduce((x, t) => x + t[0], 0), tookBy: took.reduce((m, t) => ((m[t[1]] = (m[t[1]] ?? 0) + t[0]), m), {}), parries: (pw.stats.parries ?? 0) - p0, blocks: pw.stats.blocks - b0, chargeLeft: Math.round(pw.charge) };
}
