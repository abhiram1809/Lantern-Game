// Captures of a stretch of a chapter: from the line `start` is said to the line `stop` is (keys in story/lines.js), a capture
// every `every` frames (30 fps, the engine paused and stepped), cutscene lines clicked along before it. In the page, on a
// chapter's hash: `const W = await import('/tools/window-shots.js'); W.run({ start: 'blrCr1', stop: 'dtorvCr1', prefix: 'tv_' })`,
// then poll `window.RUN` (done, shots, err). Captures go to the dev server's SHOT_DIR. Not shipped.
export function run({ start, stop, every = 4, prefix = 'w_', maxT = 240, after = 30 } = {}) {
  const RUN = (window.RUN = { stage: 'load', done: false, err: null, shots: 0 });
  (async () => {
    try {
      const errs = (window.__errs = []);
      window.addEventListener('error', (e) => errs.push(e.message));
      window.addEventListener('unhandledrejection', (e) => errs.push(String(e.reason?.stack ?? e.reason).slice(0, 300)));
      const g = window.__game, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const ch = new MessageChannel();
      let res = null;
      ch.port1.onmessage = () => { const r = res; res = null; r?.(); };
      const yieldNow = () => new Promise((r) => { res = r; ch.port2.postMessage(0); });
      const click = () => { const cv = g.engine.renderer.domElement; for (const t of ['mousedown', 'mouseup', 'click']) cv.dispatchEvent(new MouseEvent(t, { button: 0, bubbles: true })); };
      for (let i = 0; i < 200 && !g.story; i++) { document.querySelector('#screen.show button')?.click(); await sleep(200); }
      const s = g.story, proto = Object.getPrototypeOf(s);
      let on = false, done = false;
      const mark = (key) => { if (key === start) on = true; if (key === stop) done = true; };
      s.say = async function (key, extra) { mark(key); return proto.say.call(this, key, extra); };
      s.perform = async function (body, key, ...rest) { mark(key); return proto.perform.call(this, body, key, ...rest); };
      for (let i = 0; i < 600 && g.ui.load; i++) await sleep(100);
      g.engine.paused = true;
      RUN.stage = 'stepping';
      let n = 0, f = 0;
      for (let i = 0; i < 30 * maxT && !done; i++) {
        g.engine.frame(1 / 30, false);
        if (++f % 4 === 0) await yieldNow();
        if (!s.player.control && f % 40 === 0 && !on) click();
        if (on && f % every === 0) { await g.shot(prefix + String(n++).padStart(3, '0'), 1 / 30); RUN.shots = n; }
      }
      for (let i = 0; i < after; i++) g.engine.frame(1 / 30, false);
      await g.shot(prefix + String(n++).padStart(3, '0'), 1 / 30);
      RUN.shots = n;
      RUN.stage = done ? 'done' : 'timed out';
    } catch (e) { RUN.err = String(e.stack ?? e).slice(0, 600); }
    RUN.done = true;
  })();
  return RUN;
}
