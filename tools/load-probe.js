// How long a chapter's load takes, stage by stage, and what its build spends its time on (engine/Slice.js's profile:
// the named yields). Loads the page at `hash` again and again (`n` times), each from a reload, and keeps every run's
// numbers in localStorage (`gl_loadruns`, by `label`). In the page on the dev server, visible (a hidden pane's timers
// run once a second, and the shaders' compile is polled by a timer):
//   const L = await import('/tools/load-probe.js'); L.start('base', '#world', 3)   (it reloads; read it with L.report())
// Not shipped.
const KEY = 'gl_loadruns', PLAN = 'gl_loadplan';
const get = (k, d) => { try { return JSON.parse(localStorage[k] ?? 'null') ?? d; } catch { return d; } };

export function start(label, hash = '#world', n = 3) {
  localStorage[PLAN] = JSON.stringify({ label, hash, left: n });
  sessionStorage.clear();
  location.href = `/?lp=${Date.now()}${hash}`;
}

// one run: called on each load while a plan is running (from the tool driving the page), it waits for the load to end,
// keeps its numbers and loads the page again for the next
export async function step() {
  const plan = get(PLAN, null);
  if (!plan) return;
  window.__sliceProfile = {};
  const t0 = performance.now();
  for (let i = 0; i < 100 && !window.__game?.story; i++) { document.querySelector('#screen.show button')?.click(); await new Promise((r) => setTimeout(r, 200)); }
  for (let i = 0; i < 600 && document.querySelector('#loading')?.className !== 'done'; i++) await new Promise((r) => setTimeout(r, 100));
  const L = window.__load ?? [], stages = {};
  for (let i = 0; i + 1 < L.length; i++) stages[L[i][0]] = L[i + 1][1] - L[i][1];
  const runs = get(KEY, {});
  (runs[plan.label] ??= []).push({ total: L.at(-1)?.[1], stages, wall: Math.round(performance.now() - t0), profile: Object.fromEntries(Object.entries(window.__sliceProfile).map(([k, v]) => [k, Math.round(v)])) });
  localStorage[KEY] = JSON.stringify(runs);
  if (--plan.left > 0) { localStorage[PLAN] = JSON.stringify(plan); sessionStorage.clear(); location.href = `/?lp=${Date.now()}${plan.hash}`; }
  else localStorage.removeItem(PLAN);
}

export const running = () => !!get(PLAN, null);

// each label's runs: the median of each stage, and of the build's parts
export function report(labels = Object.keys(get(KEY, {}))) {
  const runs = get(KEY, {}), med = (a) => { const b = a.filter((x) => x != null).sort((x, y) => x - y); return b.length ? b[Math.floor((b.length - 1) / 2)] : null; };
  const out = [];
  for (const l of labels) {
    const r = runs[l] ?? [];
    if (!r.length) continue;
    const stages = [...new Set(r.flatMap((x) => Object.keys(x.stages)))];
    out.push(`${l} (${r.length} runs): total ${med(r.map((x) => x.total))} ms · ${stages.map((s) => `${s} ${med(r.map((x) => x.stages[s]))}`).join(' · ')}`);
    const parts = [...new Set(r.flatMap((x) => Object.keys(x.profile)))].map((k) => [k, med(r.map((x) => x.profile[k] ?? 0))]).sort((a, b) => b[1] - a[1]).slice(0, 8);
    out.push(`   ${parts.map(([k, v]) => `${k} ${v}`).join(' · ')}`);
  }
  return out.join('\n');
}
export function clear() { localStorage.removeItem(KEY); localStorage.removeItem(PLAN); }
