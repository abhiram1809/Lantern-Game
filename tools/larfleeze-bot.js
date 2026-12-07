// A scripted run of Part Ten's Okaara (`#larfleeze`, story/Larfleeze.js): a cutscene but for nothing. In the page:
// `const B = await import('/tools/larfleeze-bot.js'); await B.start(); await B.toEnd()`. Steps the game a frame at a time with
// the engine paused (crypt-bot.js's `step`) and clicks the lines along.
import { step, log } from './crypt-bot.js';
export { step, log };
const G = () => window.__game;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export async function start(opts = {}) {
  const g = G();
  for (let i = 0; i < 60 && !g.story; i++) { document.querySelector('#screen.show button')?.click(); await sleep(250); }
  for (let i = 0; i < 900 && g.ui.load; i++) await sleep(100);
  return step((s) => s.lzActive, { maxT: 30, ...opts });
}
export async function toEnd(opts = {}) {
  return step(() => !!document.querySelector('#screen.show'), { maxT: 240, ...opts });
}
