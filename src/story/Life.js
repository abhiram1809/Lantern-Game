// Hal's life in free roam (the open world the user agreed, 2026-11-18): his money, tight (Ferris pays
// him by the shift, the rent goes out each week, coffee and food cost, rescues don't pay); his XP,
// mostly from the story's chapters and some from what he does in the city; every level a little better
// ring all round (levelGrowth, in every part), a point to spend on its six stats on top of that, and at
// level 10 its second tier; and what Coast City thinks of Green Lantern (public opinion,
// instead of a wanted level). Kept in the open world's own store (engine/Save.js LifeSave) beside the
// clock; the HUD's panel under the clock shows it.
import { LifeSave, PARTS, SapphireSave } from '../engine/Save.js';

// the ring's stats: what a point does (powers.mods, the player, the ring's health), at most ten each
export const STATS = {
  efficiency: { name: 'Efficiency', what: 'Every construct costs 4% less charge' },
  power: { name: 'Power', what: 'Constructs hit 6% harder' },
  willpower: { name: 'Willpower', what: 'Flight drains 6% less, and the ring tops itself up a little' },
  endurance: { name: 'Endurance', what: '+12 health, and he heals faster' },
  flight: { name: 'Flight', what: 'He flies 5% faster' },
  focus: { name: 'Focus', what: 'A longer window to parry, a wider aim assist' },
};
export const MAX_STAT = 10;
// XP to go from level n to n + 1: 100, 150, 200...
const STEP = (n) => 100 + 50 * (n - 1);
export const levelOf = (xp) => { let n = 1, need = STEP(1); while (xp >= need) { xp -= need; n++; need = STEP(n); } return { level: n, into: xp, need }; };
export const CHAPTER_XP = 60; // each of the story's chapters played (the user: XP mostly from the main missions)
export const FREE = new Set(['free', 'range', 'earth', 'world']); // (free roam's checkpoints aren't chapters)
export const TIER2_LEVEL = 10; // the ring's second tier of constructs, on 3 (the Energy Blast first: Constructs.js TIER2)

// What every level makes of the ring over base Hal, before any point is spent (the user, 2026-11-27: every level
// better at all of it, by half a percent at the least, and the constructs' costs most: about half from level 7 to
// 15). `e` counts the levels gained, those past 15 at half the rate (it keeps getting better, more slowly).
export function levelGrowth(level) {
  const e = Math.min(level - 1, 14) + Math.max(0, level - 15) * 0.5;
  return {
    e,
    cost: 0.93 ** e, // every construct's charge, held ones' drain too
    damage: 1 + 0.025 * e, // what a blow does
    drain: 0.96 ** e, // what flight takes
    health: 1 + 0.02 * e, heal: 1 + 0.03 * e,
    fly: 1 + 0.01 * e,
    parry: 0.005 * e, aim: 1 + 0.012 * e, // seconds on the parry's window; the aim assist's reach
    trickle: 0.012 * e, // charge a second the ring tops itself up by, out of a fight
  };
}

// The XP of the chapters he's played (the open world's store counts them once, when it's first made)
export const chaptersXp = () => Object.values(PARTS).reduce((n, p) => n + p.load().reached.filter((id) => !FREE.has(id)).length, 0) * CHAPTER_XP;
// His level and the points he's spent, wherever he is (a story chapter has no Life: it reads the store)
export function ringProgress() {
  const d = LifeSave.load(), xp = d.money == null ? chaptersXp() : d.xp ?? 0;
  return { xp, level: levelOf(xp).level, stats: d.stats ?? {} };
}
// The level and the points into the ring and the player (story/Story.js on every part; Life on free roam's)
export function applyRing(story, level, stats = {}) {
  const s = (k) => stats[k] ?? 0, L = levelGrowth(level), { powers, player } = story;
  Object.assign(powers.mods, {
    cost: L.cost * (1 - 0.04 * s('efficiency')), damage: L.damage * (1 + 0.06 * s('power')), drain: L.drain * (1 - 0.06 * s('willpower')),
    parry: L.parry + 0.03 * s('focus'), aim: L.aim * (1 + 0.08 * s('focus')),
  });
  const was = powers.maxHealth;
  powers.maxHealth = Math.round(100 * L.health) + 12 * s('endurance');
  powers.health = Math.min(powers.maxHealth, powers.health + Math.max(0, powers.maxHealth - was));
  powers.healBoost = L.heal * (1 + 0.08 * s('endurance'));
  powers.trickle = L.trickle + 0.01 * s('willpower');
  powers.level = level;
  player.flyScale = L.fly * (1 + 0.05 * s('flight'));
}
// A level gained, said: the toast, the chime, and at TIER2_LEVEL the ring's second tier
export function announceLevel(story, before, after, points = true) {
  if (after <= before) return;
  story.ui.toast(`LEVEL ${after} · the ring grows stronger${points ? ` · ${after - before > 1 ? `${after - before} points` : 'a point'} to spend (K)` : ''}`);
  story.audio?.ringChime?.();
  if (before < TIER2_LEVEL && after >= TIER2_LEVEL) story.powers?.say?.('Second tier open. Energy Blast: press 3.', { voice: false, hold: 6 });
}

export const RENT = 75, RENT_EVERY = 7, SHIFT_PAY = 120;
export const money = (v) => `$${v.toFixed(2)}`;

export class Life {
  constructor(story) {
    this.story = story;
    const d = LifeSave.load();
    // the first time: his wallet as the story left it, and the XP of every chapter he's played
    if (d.money == null) {
      Object.assign(d, { money: 38.5, tab: 0, rentDue: (d.day ?? 1) + RENT_EVERY, xp: 0, points: 0, stats: Object.fromEntries(Object.keys(STATS).map((k) => [k, 0])), opinion: 35, worked: 0 });
      d.xp = chaptersXp();
      d.points = levelOf(d.xp).level - 1;
      LifeSave.write(d);
    }
    // Older saves may predate individual upgrades. Preserve all allocated
    // points and never infer manually spent upgrades from a level.
    d.stats = { ...d.stats };
    for (const key of Object.keys(STATS)) d.stats[key] ??= 0;
    d.points ??= Math.max(0, levelOf(d.xp ?? 0).level - 1 - Object.keys(STATS).reduce((n, k) => n + d.stats[k], 0));
    this.d = d;
  }

  get level() { return levelOf(this.d.xp).level; }
  save() { LifeSave.update((s) => { for (const k of ['money', 'tab', 'rentDue', 'xp', 'points', 'stats', 'opinion', 'worked', 'lateNoted', 'ledger', 'events', 'tally', 'slept', 'ate', 'flowers', 'oilDay', 'carDamage']) s[k] = this.d[k]; }); }

  // ---------------------------------------------------------------- money
  // (each in and out kept for the phone's bank, the last forty)
  record(amount, why) {
    const dc = this.story.dayCycle;
    (this.d.ledger ??= []).unshift({ day: dc?.day ?? 1, hour: dc?.hour ?? 0, amount, why });
    this.d.ledger.length = Math.min(this.d.ledger.length, 40);
  }
  // what happened in town, for the phone's paper (the emergencies and what came of them)
  note(text, good = true) {
    const dc = this.story.dayCycle;
    (this.d.events ??= []).unshift({ day: dc?.day ?? 1, hour: dc?.hour ?? 0, text, good });
    this.d.events.length = Math.min(this.d.events.length, 12);
    this.save();
  }
  pay(amount, why) {
    this.record(amount, why);
    this.d.money += amount;
    this.save();
    this.story.ui.toast(`+${money(amount)} · ${why}`);
    this.hud();
  }
  // false (and nothing spent) if he hasn't got it
  spend(amount, why) {
    if (this.d.money + 1e-6 < amount) return false;
    this.record(-amount, why ?? 'cash');
    this.d.money -= amount;
    this.save();
    if (why) this.story.ui.toast(`−${money(amount)} · ${why}`);
    this.hud();
    return true;
  }
  // the rent: due every week; late, it's noted (and Sal won't wait for ever)
  rentState(day) {
    const late = day - this.d.rentDue;
    return { due: this.d.rentDue, late: Math.max(0, late), owed: RENT + Math.max(0, late) * 5, soon: late >= -1 };
  }
  payRent(day) {
    const st = this.rentState(day);
    if (!this.spend(st.owed, 'the rent, to Sal')) return false;
    this.d.rentDue += RENT_EVERY * Math.max(1, Math.ceil((day - this.d.rentDue + 1) / RENT_EVERY));
    this.d.lateNoted = 0;
    this.save();
    return true;
  }

  // ---------------------------------------------------------------- XP and the stats
  gain(xp, why) {
    const before = this.level;
    this.d.xp += xp;
    const after = this.level;
    if (after > before) this.d.points += after - before;
    this.save();
    if (after > before) { announceLevel(this.story, before, after); this.apply(); } else this.story.ui.toast(`+${xp} XP · ${why}`);
    this.hud();
  }
  raise(stat) {
    if (!Object.hasOwn(STATS, stat) || this.d.points < 1 || this.d.stats[stat] >= MAX_STAT) return false;
    this.d.points--;
    this.d.stats[stat]++;
    this.save();
    this.apply();
    this.hud();
    return true;
  }
  // the level and the stats into the ring and the player
  apply() { applyRing(this.story, this.level, this.d.stats); }

  // ---------------------------------------------------------------- what he's done, and how he is
  // (the inventory's Life and Stats, ui/Inventory.js) Counts: constructs made, metres flown and driven, what the ring
  // broke in town in dollars, people saved; and when he last slept and ate, flowers for Carol, the car's oil and knocks
  tally(key, n = 1) { const t = (this.d.tally ??= {}); t[key] = (t[key] ?? 0) + n; this.unsaved = true; }
  count(key) { return this.d.tally?.[key] ?? 0; }
  get clock() { const dc = this.story.dayCycle; return (dc?.day ?? 1) * 24 + (dc?.hour ?? 12); } // (hours since the first day began)
  fed() { this.d.ate = this.clock; this.save(); }
  rested() { this.d.slept = this.clock; this.save(); }
  flowersFor() { (this.d.flowers ??= []).push(this.story.dayCycle?.day ?? 1); this.save(); }
  oiled() { this.d.oilDay = this.story.dayCycle?.day ?? 1; this.d.carDamage = Math.max(0, (this.d.carDamage ?? 0) - 10); this.save(); }
  knock(n) { this.d.carDamage = Math.min(100, (this.d.carDamage ?? 0) + n); this.unsaved = true; }
  // dates with Carol: the story's (Part Seven's night at the pier, the wheel) and any since
  get dates() { const r = SapphireSave.load().reached ?? []; return ['pier', 'wheel'].filter((id) => r.includes(id)).length + this.count('dates'); }
  // how he is, a grade each (S to D) and a word on why: himself (sleep, food, hurt), his car, him and Carol
  condition() {
    const G = ['S', 'A', 'B', 'C', 'D'], at = (n) => G[Math.max(0, Math.min(4, n))], now = this.clock, day = this.story.dayCycle?.day ?? 1;
    const awake = now - (this.d.slept ?? now - 4), hungry = now - (this.d.ate ?? now - 2), powers = this.story.powers;
    const hurt = powers ? powers.health / (powers.maxHealth || 100) : 1;
    const self = [], car = [], carol = [];
    let s = 0, c = 0, r = 1;
    if (awake > 30) { s += 3; self.push('exhausted'); } else if (awake > 18) { s += 2; self.push('more sleep needed'); } else if (awake > 14) { s += 1; self.push('could use some sleep'); }
    if (hungry > 9) { s += 2; self.push('starving'); } else if (hungry > 5) { s += 1; self.push('hungry'); }
    if (hurt < 0.4) { s += 2; self.push('hurt'); } else if (hurt < 0.75) { s += 1; self.push('banged up'); }
    const oil = day - (this.d.oilDay ?? -99), dmg = this.d.carDamage ?? 0;
    if (oil > 14) { c += 1; car.push('due an oil change'); }
    if (dmg > 60) { c += 3; car.push('smashed up'); } else if (dmg > 30) { c += 2; car.push('dented'); } else if (dmg > 10) { c += 1; car.push('scraped'); }
    if (!car.length) car.push(oil <= 3 ? 'excellent: fresh oil' : 'excellent');
    car.push('the door still in primer');
    const recent = (this.d.flowers ?? []).filter((d) => day - d <= 7).length;
    r -= Math.min(2, recent) + (this.dates > 0 ? 1 : 0);
    if (!recent) carol.push('get Carol more flowers'); else carol.push(recent > 1 ? 'she kept the roses' : 'she liked the flowers');
    if (this.dates) carol.push(`${this.dates} date${this.dates > 1 ? 's' : ''}`);
    return {
      self: { grade: at(s), note: self.length ? self.join(', ') : 'rested and fed' },
      car: { grade: at(c), note: car.join(', ') },
      carol: { grade: at(r + 1), note: carol.join(', ') },
    };
  }

  // ---------------------------------------------------------------- what the city thinks
  // the city's opinion moved; small moves add up before they're shown (a toast each two points or so)
  opine(delta, why) {
    const o = this.d.opinion, n = Math.max(-100, Math.min(100, o + delta));
    this.d.opinion = n;
    this.moved = (this.moved ?? 0) + (n - o);
    if (why && Math.abs(this.moved) >= 2) { this.story.ui.toast(`Public opinion ${this.moved > 0 ? '▲' : '▼'} · ${why}`); this.moved = 0; }
    if (Math.round(n) !== Math.round(o)) { this.save(); this.hud(); }
  }
  get opinion() { return this.d.opinion; }
  // how the city sees Green Lantern, in a word
  get mood() { const o = this.d.opinion; return o > 60 ? 'Beloved' : o > 25 ? 'Trusted' : o > -10 ? 'Unsure' : o > -45 ? 'Wary' : o > -75 ? 'Feared' : 'Hunted'; }

  // the panel under the clock: his money, his level, and as Green Lantern what the city thinks
  hud() {
    const { level, into, need } = levelOf(this.d.xp);
    this.story.ui.life?.({ money: money(this.d.money), level, xp: into / need, points: this.d.points, opinion: this.story.civilian ? null : Math.round(this.d.opinion), mood: this.mood, tab: this.d.tab });
  }
}
