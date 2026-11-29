// Coast City's work done off the main thread (the user, 2026-11-28: the load's wait is the town being built): a job
// run in a worker of its own (city/CityWorker.js), one worker a job so two run side by side, put away when it's
// answered. `cityWork(job)` resolves with what the job made (its typed arrays handed over, not copied), or rejects,
// and the caller builds it on the main thread instead.
export function cityWork(job, args = {}) {
  if (typeof Worker === 'undefined') return Promise.reject(new Error('no workers'));
  return new Promise((resolve, reject) => {
    let w;
    try { w = new Worker(new URL('./CityWorker.js', import.meta.url), { type: 'module' }); } catch (e) { reject(e); return; }
    const done = () => w.terminate();
    w.onmessage = ({ data }) => { done(); if (data.error) reject(new Error(data.error)); else resolve(data.result); };
    w.onerror = (e) => { done(); reject(new Error(e.message || 'city worker failed')); };
    w.postMessage({ job, args });
  });
}

// A job begun ahead and taken when it's wanted: `start()` once (more calls are the same job), `take()` its result if
// it's in (once: it isn't kept), `wait()` the promise (null if it failed: build it here)
export function ahead(job) {
  let p = null, result = null, state = 'idle'; // idle, running, done, failed, taken
  return {
    start(args) {
      if (p) return p;
      state = 'running';
      p = cityWork(job, args).then((r) => { result = r; state = 'done'; return r; }, (e) => { state = 'failed'; console.warn(`city worker (${job}):`, e); return null; });
      return p;
    },
    get pending() { return state === 'running'; },
    take() { if (state !== 'done') return null; const r = result; result = null; state = 'taken'; return r; },
    wait() { return p ?? Promise.resolve(null); },
  };
}
