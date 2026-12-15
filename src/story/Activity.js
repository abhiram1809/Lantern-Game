// Story chapters don't own a wallet. Accumulate only their activity deltas
// and merge with the latest save, leaving XP, items and settings untouched.
export class Activity {
  constructor(store) {
    this.store = store;
    this.pending = {};
    this.elapsed = 0;
  }
  add(life, key, amount = 1) {
    if (!Number.isFinite(amount) || amount <= 0) return;
    if (life) life.tally(key, amount);
    else this.pending[key] = (this.pending[key] ?? 0) + amount;
  }
  tick(story, dt) {
    if (!(dt > 0) || story.engine.fastForward) return;
    const { player, life, drv } = story;
    if (drv?.enabled) {
      const speed = Math.abs(drv.speed ?? 0);
      this.add(life, 'driven', speed * dt);
      if (life && this.lastSpeed - speed > 4) life.knock((this.lastSpeed - speed) * 1.5);
      this.lastSpeed = speed;
    } else {
      this.lastSpeed = null;
      if (story.playerActive && player.control && player.flying) this.add(life, 'flown', player.vel.length() * dt);
    }
    this.elapsed += dt;
    if (this.elapsed >= 5) this.flush(life);
  }
  flush(life) {
    this.elapsed = 0;
    if (life?.unsaved) { life.save(); life.unsaved = false; }
    if (!Object.keys(this.pending).length) return;
    this.store.update(d => {
      const counts = d.tally ??= {};
      for (const [key, amount] of Object.entries(this.pending)) counts[key] = (counts[key] ?? 0) + amount;
    });
    this.pending = {};
  }
}

export function distanceLabel(m) {
  return m < 1000 ? Math.round(m) + ' m' : (m / 1000).toFixed(m < 10000 ? 2 : 1) + ' km';
}
