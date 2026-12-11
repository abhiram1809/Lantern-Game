import { padKey } from '../engine/Gamepad.js';
import { PARTS, RoamSave } from '../engine/Save.js';
import { FREE } from './Life.js';

// Skipping cutscenes (the user, 2026-12-11: "Once I have seen the cutscene, let the user have the ability to skip them",
// everywhere; and the jet mission's first one the first time too). A cutscene is a stretch of a chapter with the
// letterbox up and the player out of control. It's named by its part, its checkpoint and its place in the chapter
// (`kept:2`, the third); in free roam, where nothing comes in order, by the interaction that began it or else its first
// line. Played to its end it's seen, kept in localStorage (`gl_seen_v1`); a chapter finished before this was kept (the
// next checkpoint reached) counts as seen. Space or Enter held (A on the controller) through a seen one fast-forwards it:
// the chapter's own code run many steps a frame behind a black veil (Engine `fastForward`), its lines over at once with
// their cues fired, the mix silent, so everything ends where it would have. It gives the picture back where the player's
// wanted: control handed over or the letterbox down, a choice, a card, a menu, a tutorial, a prompt, an objective, a
// callout to act, the next checkpoint, or `LONG` seconds of the story's time.
const STORE = 'gl_seen_v1';
const HOLD = 0.8; // (s held)
const KEYS = ['Space', 'Enter'];
const LONG = 300;
// skippable the first time: the jet mission's opening, the walk out to the prototype (Part Five's first shift; a crash
// starts the chapter again from it)
const ALWAYS = new Set(['probation:testflight:0']);
const ORDER = Object.values(PARTS).filter((p) => p !== RoamSave);

function load() {
  try { return new Set(JSON.parse(localStorage.getItem(STORE) ?? '[]')); } catch { return new Set(); }
}
function store(seen) {
  try { localStorage.setItem(STORE, JSON.stringify([...seen])); } catch { /* storage blocked */ }
}
// a chapter played through before: the checkpoint after it reached (the part's last: the next part begun)
function finished(save, id) {
  const i = save.index(id);
  if (i < 0) return false;
  if (i + 1 < save.checkpoints.length) return save.load().reached.includes(save.checkpoints[i + 1].id);
  const next = ORDER[ORDER.indexOf(save) + 1];
  return !!next && next.load().reached.length > 0;
}
// an interaction's name: its action's source (a shop's door is every shop's door)
function tagOf(it) {
  const s = String(it.action);
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}

export class Cutscenes {
  constructor(story) {
    this.story = story;
    this.seen = load();
    this.cur = null; // { id, skippable }
    this.chapterId = null;
    this.n = 0;
    this.fast = false;
    this.held = 0;
    this.release = false; // (after a skip, the keys let go before another)
    this.showUntil = 0;
    this.last = performance.now();
    this.veil = document.getElementById('skipveil');
    this.hint = document.getElementById('skiphint');
    this.ring = this.hint?.querySelector('.arc');
    this.key = this.hint?.querySelector('kbd');
    story.ui.onAsk = story.hud.onAsk = (why) => this.halt(why);
  }

  active() {
    const s = this.story;
    return s.started && s.ui.cinematicOn && !s.player.control;
  }

  // a checkpoint: the cutscene running into it is over, and the chapter's are counted from it
  chapter(id) {
    this.end();
    this.chapterId = id;
    this.n = 0;
  }

  // E at something in free roam: the cutscene it begins is named by it (or by `name`: travel's, by its route)
  tagged(it) { this.named(tagOf(it)); }
  named(name) {
    this.tag = name;
    this.tagAt = this.story.engine.time;
  }

  // a line said (Story.say): a free roam cutscene with no name yet takes its first line's
  line(key) {
    const c = this.cur;
    if (!c || c.id || !FREE.has(this.chapterId)) return;
    this.name(`${this.story.save.part}:${this.chapterId}:line:${key}`);
  }

  begin() {
    const s = this.story, ch = this.chapterId;
    this.cur = { id: null, skippable: false };
    if (!ch) return; // (before the first checkpoint: the chapter's setting up)
    if (!FREE.has(ch)) this.name(`${s.save.part}:${ch}:${this.n++}`);
    else if (this.tag && s.engine.time - this.tagAt < 3) this.name(`${s.save.part}:${ch}:${this.tag}`);
    this.tag = null;
  }

  name(id) {
    const c = this.cur, s = this.story;
    c.id = id;
    c.skippable = this.seen.has(id) || ALWAYS.has(id) || (!FREE.has(this.chapterId) && finished(s.save, this.chapterId));
    if (c.skippable) this.showUntil = performance.now() + 3500;
  }

  end() {
    const c = this.cur;
    this.cur = null;
    this.halt('end');
    if (c) this.mark(c);
  }

  mark(c) {
    if (!c.id || this.seen.has(c.id)) return;
    this.seen.add(c.id);
    store(this.seen);
  }

  // every frame the story runs (each of a skip's steps too)
  update() {
    const s = this.story, on = this.active();
    if (on && !this.cur) this.begin();
    else if (!on && this.cur) this.end();
    if (this.fast) {
      if (s.engine.time - this.t0 > LONG) this.halt('long');
      return;
    }
    const now = performance.now(), real = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    const down = KEYS.some((k) => s.input.down(k));
    if (!down) this.release = false;
    if (!this.cur?.skippable || s.ui.load || s.paused) { this.held = 0; this.show(false); return; }
    if (s.input.hit(...KEYS, 'Click')) this.showUntil = now + 3000;
    this.held = down && !this.release ? this.held + real : 0;
    this.show(this.held > 0 || now < this.showUntil, this.held / HOLD);
    if (this.held >= HOLD) this.start();
  }

  show(on, k = 0) {
    const h = this.hint;
    if (!h) return;
    h.classList.toggle('show', on);
    if (!on) return;
    const key = padKey('Space');
    if (this.key.textContent !== key) this.key.textContent = key;
    this.ring.style.strokeDashoffset = String(50.3 * (1 - Math.min(1, k)));
  }

  start() {
    const s = this.story;
    this.fast = this.release = true;
    this.held = 0;
    this.t0 = s.engine.time;
    s.engine.fastForward = s.ui.fastForward = s.voice.fast = true;
    s.voice.cancel();
    s.audio.hush(true);
    s.ui.hideSubtitle();
    this.show(false);
    this.veil?.classList.add('on');
  }

  // the picture back (and a card shown counts the cutscene seen: the page goes from it, a restart's or the part's end)
  halt(why) {
    if (why === 'card' && this.cur) this.mark(this.cur);
    if (!this.fast) return;
    const s = this.story;
    this.fast = false;
    s.engine.fastForward = s.ui.fastForward = s.voice.fast = false;
    s.audio.hush(false);
    this.veil?.classList.remove('on');
    this.last = performance.now();
  }
}
