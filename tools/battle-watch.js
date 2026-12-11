// What a battle (enemies/FearCorps.js) is doing, sampled every frame it runs: who of theirs is on Hal and who on each of
// ours, what each of ours is doing (its style's moves: enemies/Styles.js), their health, falls back, blocks, and who ended
// each of the dead. In the page: `const W = await import('/tools/battle-watch.js'); W.watch(__game.story.nk.fc)`, fight,
// then `W.report()`. Not shipped.
let S = null;

export function watch(fc) {
  if (fc.__watched) { S = fc.__watched; return S; }
  S = fc.__watched = { fc, frames: 0, onHal: 0, onOurs: 0, theirs: 0, acts: {}, theirActs: {}, ours: {}, ended: {}, downs: {}, blocks: {}, seen: new Set(), tAt: performance.now() };
  const up = fc.update.bind(fc);
  fc.update = (dt, t) => {
    up(dt, t);
    if (fc.paused || dt <= 0) return;
    S.frames++;
    for (const m of fc.members) {
      if (m.enemy && m.alive) {
        S.theirs++;
        if (m.foe?.isHal) S.onHal++; else if (m.foe) S.onOurs++;
        if (m.action && !S.seen.has(m.action)) { S.seen.add(m.action); const k = `${m.style ?? m.kind}:${m.action.kind}${m.action.foe?.isHal ? '>hal' : m.action.foe ? `>${m.action.foe.kind}` : ''}`; S.theirActs[k] = (S.theirActs[k] ?? 0) + 1; }
      }
      if (m.side === 'will') {
        const o = (S.ours[m.kind] ??= { style: m.style, minHp: Infinity, reels: 0, foes: new Set() });
        if (m.maxHp) o.minHp = Math.min(o.minHp, Math.round(m.hp));
        if (m.foe) o.foes.add(m.foe.id);
        if (m.reel > 0 && !m._wReel) { m._wReel = true; o.reels++; }
        if (!(m.reel > 0)) m._wReel = false;
        if (m.act && !S.seen.has(m.act)) { S.seen.add(m.act); S.acts[`${m.kind}:${m.act.kind}`] = (S.acts[`${m.kind}:${m.act.kind}`] ?? 0) + 1; }
        if (m.shieldHit > 0.95 && !m._wBlock) { m._wBlock = true; S.blocks[m.kind] = (S.blocks[m.kind] ?? 0) + 1; }
        if (!(m.shieldHit > 0.95)) m._wBlock = false;
      }
    }
  };
  const fin = fc.onFinished;
  fc.onFinished = (m) => { const by = m.lastBy?.isHal ? 'hal' : m.lastBy?.kind ?? '?'; S.ended[by] = (S.ended[by] ?? 0) + 1; fin?.(m); };
  return S;
}

export function report() {
  if (!S) return null;
  const ours = Object.fromEntries(Object.entries(S.ours).map(([k, o]) => [k, { style: o.style, minHp: o.minHp === Infinity ? null : o.minHp, reels: o.reels, foes: o.foes.size }]));
  return { frames: S.frames, shareOnHal: +(S.onHal / Math.max(1, S.onHal + S.onOurs)).toFixed(2), ourMoves: S.acts, theirMoves: S.theirActs, ours, endedBy: S.ended, blocks: S.blocks };
}
