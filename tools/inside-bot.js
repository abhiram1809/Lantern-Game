// A scripted player for Part Eight's inside (`#parallax`): through the memory's cutscenes, then the walk to the crash
// as a player walks it (the camera turned to the wreck, W held, the shield raised as a jet comes down), on to the end
// card. In the page on the dev server: `const B = await import('/tools/inside-bot.js'); await B.run({ shot })`.
// `mode`: 'guard' (shield on every dive), 'parry' (raised late, as it lands), 'none' (walk through them). Not shipped.
const G = () => window.__game;
const ch = new MessageChannel();
let res = null;
ch.port1.onmessage = () => { const r = res; res = null; r?.(); };
const yieldNow = () => new Promise((r) => { res = r; ch.port2.postMessage(0); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const click = () => { const cv = G().engine.renderer.domElement; cv.dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true })); window.dispatchEvent(new MouseEvent('mouseup', { button: 0 })); cv.dispatchEvent(new MouseEvent('click', { button: 0, bubbles: true })); };
const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }));

export async function run({ mode = 'guard', maxT = 400, shot = null } = {}) {
  const g = G();
  for (let i = 0; i < 60 && !g.story; i++) { document.querySelector('#screen.show button')?.click(); await sleep(200); }
  for (let i = 0; i < 300 && document.querySelector('#loading')?.className !== 'done'; i++) await sleep(100);
  const s = g.story, p = s.player, pw = s.powers;
  g.engine.paused = true;
  const out = { took: 0, hits: 0, blocks: 0, parries: 0, walk: null, end: null, lines: [] };
  const od = pw.damage.bind(pw);
  pw.damage = (a, f, k) => { const d = od(a, f, k); if (d > 0) { out.took += d; out.hits++; } return d; };
  const say0 = s.ui.say.bind(s.ui);
  s.ui.say = (o) => { out.lines.push(`${t.toFixed(1)} ${o.who}: ${String(o.text).slice(0, 40)}`); return say0(o); };
  const held = new Set(), press = (c, on) => { if (on === held.has(c)) return; key(c, on); if (on) held.add(c); else held.delete(c); };
  let t = 0, n = 0, walkFrom = null;
  const b0 = pw.stats.blocks, p0 = pw.stats.parries ?? 0;
  while (t < maxT) {
    const walking = p.control && s.ui.el.objective.textContent.includes('crash') && s.ui.el.objective.classList.contains('show');
    if (walking) {
      walkFrom ??= t;
      const W = s.inside.wreck.position, pp = p.position;
      p.camYaw = Math.atan2(pp.x - W.x, pp.z - W.z);
      p.camPitch = 0.1;
      press('KeyW', true);
      const jet = s.inJet, d = jet.visible ? jet.position.distanceTo(pp) : 1e9;
      const raise = mode === 'guard' ? d < 34 : mode === 'parry' ? d < 9 : false;
      press('KeyF', raise);
    } else { press('KeyW', false); press('KeyF', false); if (walkFrom != null && out.walk == null) out.walk = `${(t - walkFrom).toFixed(1)}s`; }
    if (!p.control && ++n % 45 === 0) click();
    g.engine.frame(1 / 30, false);
    t += 1 / 30;
    if (n % 5 === 0) await yieldNow();
    if (shot && Math.round(t * 30) % Math.round(shot.every * 30) === 0) await g.shot(`${shot.prefix}${String(shot.n++).padStart(2, '0')}`, 1 / 30);
    if (document.querySelector('#screen.show')) { out.end = `${t.toFixed(1)}s ${document.querySelector('#screen.show')?.textContent.replace(/\s+/g, ' ').slice(0, 80)}`; break; }
  }
  for (const c of held) key(c, false);
  pw.damage = od;
  out.blocks = pw.stats.blocks - b0;
  out.parries = (pw.stats.parries ?? 0) - p0;
  out.took = Math.round(out.took);
  return out;
}
