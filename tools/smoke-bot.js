// A quick look that a chapter still starts: in the page at `/?r=N#id`, `const M = await import('/tools/smoke-bot.js'); await
// M.run()`. Continues into the hashed checkpoint with voices off, waits out its loading screen (by message, so a hidden pane
// gets there), steps six seconds of it with the engine paused (crypt-bot.js's `step`, clicking lines along) and says what
// it came to: its scene, whether a card took over (the "story stopped" one says so), the console's errors since.
import { step } from './crypt-bot.js';

const errors = [];
const onErr = (e) => errors.push(String(e?.message ?? e?.reason?.message ?? e?.reason ?? e).slice(0, 160));
window.addEventListener('error', onErr);
window.addEventListener('unhandledrejection', onErr);
const warn0 = console.error.bind(console);
console.error = (...a) => { errors.push(a.map(String).join(' ').slice(0, 160)); warn0(...a); };

export async function run({ secs = 6, maxMs = 38000 } = {}) {
  sessionStorage.clear();
  for (let i = 0; i < 200 && !window.__game; i++) await new Promise((r) => setTimeout(r, 100));
  const S = await import('/src/engine/Save.js');
  S.Save.setting('voice', false);
  const g = window.__game;
  for (let i = 0; i < 80 && !g.story; i++) { document.querySelector('#screen.show button')?.click(); await new Promise((r) => setTimeout(r, 200)); }
  const mc = new MessageChannel(), y = () => new Promise((r) => { mc.port1.onmessage = r; mc.port2.postMessage(0); });
  const t0 = performance.now();
  while (performance.now() - t0 < maxMs && (g.ui.load || !g.story?.current)) await y();
  const loaded = !g.ui.load;
  if (loaded) await step((s, t) => t > secs, { maxT: secs + 1 });
  const card = document.querySelector('#screen.show')?.textContent?.replace(/\s+/g, ' ').slice(0, 90) ?? '';
  return { hash: location.hash, loaded, scene: g.story?.current?.constructor?.name, control: g.story?.player?.control, card, errors: errors.slice(0, 6), secs: +((performance.now() - t0) / 1000).toFixed(1) };
}
