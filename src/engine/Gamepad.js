import { Save } from './Save.js';

// The controller: a gamepad (the browser's Gamepad API, its standard mapping: an Xbox or PlayStation pad) played as the
// keyboard and mouse the game already reads. Each frame `poll` works out where the player is (a menu, one of the game's
// own interfaces, the car, the jet, on foot), presses and lets go of the keys that place's layout gives its buttons (as
// keydown and keyup events, so every listener sees them, double taps included; the mouse's buttons through
// `Input.press`), turns the right stick into mouse look and the left into an analog move (`input.pad`). In a menu it
// moves a highlight between the menu's buttons and clicks the one it's on with A.
// Settings (Part One's store, ui/Settings.js): `pad` (off: the controller is ignored), `padLook` (an index into
// LOOK_SPEEDS), `padInvert`, `padRumble`.

const NAMES = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'VIEW', 'MENU', 'LS', 'RS', 'UP', 'DOWN', 'LEFT', 'RIGHT'];
const DEAD = 0.18; // the sticks' dead zone (radial)
const TRIGGER = [0.35, 0.22]; // a trigger counts as pressed past the first, let go under the second
const HOLD = 0.45; // s: a button with two jobs, tapped or held
const REPEAT = [0.38, 0.12]; // s: a direction held in a menu steps again after the first, then every second
const LOOK = { yaw: 900, pitch: 640 }; // px a second at full tilt, in the mouse's own units (Player.updateCamera)
export const LOOK_SPEEDS = [['Low', 0.6], ['Medium', 1], ['High', 1.45], ['Very high', 2]];

const ARROWS = { UP: 'ArrowUp', DOWN: 'ArrowDown', LEFT: 'ArrowLeft', RIGHT: 'ArrowRight' };
// What each button presses, by where he is: a code (or several) held while the button is, or { tap, hold }, two jobs.
// `stick: 'arrows'` makes the left stick a d-pad (with the d-pad's repeats).
export const LAYOUTS = {
  foot: { A: 'Space', B: 'KeyC', X: 'KeyE', Y: 'KeyT', LB: 'Digit4', RB: 'Digit3', LT: 'Mouse2', RT: ['Mouse0', 'Click'], RS: 'KeyQ',
    VIEW: { tap: 'KeyN', hold: 'KeyM' }, MENU: 'Escape', UP: 'KeyG', DOWN: 'KeyL', LEFT: 'KeyH', RIGHT: { tap: 'KeyI', hold: 'KeyK' } },
  // (the car: the triggers and the stick are analog, read by Drive from `input.pad`)
  car: { A: 'Space', RB: 'Space', B: 'KeyC', X: 'KeyE', Y: 'KeyT', VIEW: { tap: 'KeyN', hold: 'KeyM' }, MENU: 'Escape' },
  // (the jet: the stick's roll is analog, read by Jet; the right stick moves the aim, as the mouse does)
  jet: { RT: 'KeyW', LT: 'KeyS', LB: 'KeyQ', RB: 'KeyE', A: 'KeyB', B: 'KeyC', X: 'KeyE', UP: 'KeyG', MENU: 'Escape' },
  phone: { A: 'Enter', B: 'KeyQ', UP: 'ArrowUp', DOWN: 'ArrowDown', LEFT: 'ArrowLeft', RIGHT: 'ArrowRight', MENU: 'Escape', stick: 'arrows' },
  map: { A: 'Enter', X: 'Backspace', B: 'KeyN', VIEW: 'KeyN', RT: 'KeyE', LT: 'KeyQ', ...ARROWS, MENU: 'Escape', stick: 'arrows' },
  mapBack: { A: 'Enter', X: 'Backspace', B: 'KeyQ', VIEW: 'KeyN', RT: 'KeyE', ...ARROWS, MENU: 'Escape', stick: 'arrows' }, // (opened from the phone: Q goes back to it)
  chart: { A: 'Enter', B: 'KeyQ', ...ARROWS, MENU: 'Escape', stick: 'arrows' },
};
// The menus over the game, highlighted and clicked: the topmost shown wins. `back` is what B presses (a button whose
// words say back, or a key).
const MENUS = [
  { root: '#pause.show', items: 'button:not([disabled])', back: 'button' },
  { root: '#screen.show', items: 'button:not([disabled])', back: 'button' },
  { root: '#choice.show', items: '.options button' },
  { root: '#inventory.show', items: '[data-slot]:not(.empty), [data-act], [data-app]', back: 'KeyI' },
];
const BACK_WORDS = /^(back|done|resume|stay here|close|cancel|not now)\b/i;

// The keys' names as the controller's buttons, by where they're shown, for the hints and prompts (`padText`): '' drops
// a key that has no button of its own there.
const FOOT_GLYPHS = {
  E: 'X', Space: 'A', C: 'B', T: 'Y', 4: 'LB', 3: 'RB', F: 'LT', 'Right-click': 'LT', Click: 'RT', Q: 'RS', L: '▼', G: '▲',
  H: '◀', I: '▶', K: 'hold ▶', N: 'View', M: 'hold View', Shift: 'L3', WASD: 'L stick', Mouse: 'R stick', Esc: 'Menu', P: '', Enter: 'A',
};
const GLYPHS = {
  foot: FOOT_GLYPHS,
  car: { W: 'RT', S: 'LT', A: 'L stick', D: '', Space: 'A', C: 'B', E: 'X', T: 'Y', Mouse: 'R stick' },
  jet: { Mouse: 'R stick', W: 'RT', S: 'LT', A: 'L stick', D: '', Q: 'LB', E: 'RB', G: '▲', B: 'A', C: 'B' },
};
let usingPad = false;
export const padActive = () => usingPad;
// A hint's keys (each in <b>) as the controller's buttons while it's the one in use
export function padText(html, ctx = 'foot') {
  if (!usingPad || !html) return html;
  const g = GLYPHS[ctx] ?? FOOT_GLYPHS;
  return html
    .replace(/<b>([^<]*)<\/b>/g, (m, k) => (k in g ? `<b>${g[k]}</b>` : m))
    .replace(/(\s*(?:\/|or)\s*)?<b><\/b>(\s*(?:\/|or)\s*)?/g, (m, a, b) => (a && b ? a : '')) // (a key with no button)
    .replace(/<b>([^<]+)<\/b>\s*(?:\/|or)\s*<b>\1<\/b>/g, '<b>$1</b>'); // (two keys that are one button: F or right-click)
}
// What a prompt's key is on the controller
export const padKey = (key, ctx = 'foot') => (usingPad && key ? (GLYPHS[ctx]?.[key] ?? FOOT_GLYPHS[key] ?? key) : key);

const pressedOf = (b, name, was) => {
  if (!b) return false;
  if (name === 'LT' || name === 'RT') return b.value > (was ? TRIGGER[1] : TRIGGER[0]);
  return b.pressed;
};
const dead = (x, y) => {
  const m = Math.hypot(x, y);
  if (m < DEAD) return [0, 0, 0];
  const k = Math.min(1, (m - DEAD) / (1 - DEAD)) / m;
  return [x * k, y * k, Math.min(1, m * k)];
};
const visible = (el) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';

export class Gamepad {
  // `where()`: the story's state for picking a layout ({ car, jet, phone, map, mapBack, chart, pick })
  constructor(input, { where = () => ({}), onConnect, onMove } = {}) {
    Object.assign(this, { input, where, onConnect, onMove });
    this.held = new Map(); // button -> { t, codes, fired, ignore }
    this.down = new Set(); // codes this controller holds down
    this.pulse = []; // codes pressed for one frame, let go at the next poll
    this.nav = { dir: null, next: 0 };
    this.sprint = false;
    this.calm = 0;
    this.focus = null;
    this.mode = null;
    this.last = performance.now();
    this.load();
    input.gamepad = this;
    input.onDevice.add((p) => (usingPad = p));
    addEventListener('gamepadconnected', (e) => { this.name = e.gamepad.id; this.onConnect?.(e.gamepad, true); });
    addEventListener('gamepaddisconnected', (e) => { this.releaseAll(); this.onConnect?.(e.gamepad, false); });
  }

  load() {
    this.on = Save.setting('pad') !== false;
    this.lookSpeed = LOOK_SPEEDS[Save.setting('padLook') ?? 1]?.[1] ?? 1;
    this.invert = Save.setting('padInvert') === true;
    this.rumbleOn = Save.setting('padRumble') !== false;
  }

  get pad() {
    const list = navigator.getGamepads?.() ?? [];
    let best = null;
    for (const g of list) if (g?.connected && (!best || (g.mapping === 'standard' && best.mapping !== 'standard'))) best = g;
    return best;
  }
  get connected() { return !!this.pad; }

  // A buzz in the hands: `strong` the big motor, `weak` the small, 0 to 1, for `ms`
  rumble(strong, weak = strong, ms = 120) {
    if (!this.on || !this.rumbleOn || !this.input.usingPad) return;
    this.pad?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: Math.min(1, strong), weakMagnitude: Math.min(1, weak) })?.catch?.(() => {});
  }

  // ---------------------------------------------------------------- the keys it presses
  key(code, down) {
    if (down === this.down.has(code)) return;
    if (down) this.down.add(code); else this.down.delete(code);
    if (code === 'Click') { if (down) this.input.pressed.add('Click'); return; }
    if (code.startsWith('Mouse')) { if (down) this.input.press(code); else this.input.release(code); return; }
    dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code, bubbles: true }));
  }
  tap(code) { this.key(code, true); this.pulse.push(code); }
  releaseAll() {
    for (const c of [...this.down]) this.key(c, false);
    this.pulse.length = 0;
    this.sprint = false;
    for (const h of this.held.values()) h.ignore = true;
  }

  // ---------------------------------------------------------------- each frame
  poll() {
    const now = performance.now(), dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    for (const c of this.pulse.splice(0)) this.key(c, false);
    const input = this.input, pad = input.pad, gp = this.on ? this.pad : null;
    if (!gp) {
      if (this.down.size) this.releaseAll();
      pad.on = false;
      pad.mx = pad.mz = pad.lx = pad.ly = pad.rx = pad.ry = pad.lt = pad.rt = 0;
      pad.aim = null;
      return;
    }
    this.name = gp.id;
    const ax = gp.axes;
    const [lx, ly, lm] = dead(ax[0] ?? 0, ax[1] ?? 0), [rx, ry, rm] = dead(ax[2] ?? 0, ax[3] ?? 0);
    const btn = {};
    let any = lm > 0.3 || rm > 0.3;
    NAMES.forEach((n, i) => { btn[n] = pressedOf(gp.buttons[i], n, this.held.has(n)); any ||= btn[n]; });
    const lt = gp.buttons[6]?.value ?? 0, rt = gp.buttons[7]?.value ?? 0;
    const woke = any && !input.usingPad; // (the first touch after the keyboard shows the menu's highlight; it doesn't move it)
    if (woke) input.device(true);
    pad.on = input.usingPad;
    if (!pad.on) { if (this.down.size) this.releaseAll(); return; }

    // where he is: a menu over the game, one of its interfaces, a vehicle, on foot
    const w = this.where() ?? {};
    const menu = MENUS.find((m) => document.querySelector(m.root));
    const mode = menu ? `menu:${menu.root}` : w.map ? (w.mapBack ? 'mapBack' : 'map') : w.chart ? 'chart' : w.phone ? 'phone' : w.jet ? 'jet' : w.car ? 'car' : w.pick ? 'pick' : 'foot';
    if (mode !== this.mode) {
      this.mode = mode;
      this.releaseAll(); // (and what's held stays dead till it's let go: the A that clicked a card doesn't then fly)
      this.nav.dir = null;
      if (!menu) this.setFocus(null);
    }
    const fresh = {};
    for (const n of NAMES) if (btn[n] && !this.held.has(n)) { this.held.set(n, { t: now, fired: false, ignore: false }); fresh[n] = true; }

    // analog: the move (on foot only), the vehicles' own
    const onFoot = mode === 'foot' || mode === 'pick';
    pad.lx = lx; pad.ly = ly; pad.rx = rx; pad.ry = ry; pad.lt = lt; pad.rt = rt;
    pad.mx = onFoot ? lx : 0;
    pad.mz = onFoot ? -ly : 0;
    pad.aim = rm > 0.35 ? { x: rx, y: ry } : lm > 0.35 ? { x: lx, y: ly } : null; // (the construct wheel's pointer)
    // the right stick looks (a curve: fine near the middle, quick at the edge)
    if (input.lookEnabled && rm > 0 && !menu) {
      const k = rm * this.lookSpeed * dt;
      input.look.dx += rx * k * LOOK.yaw;
      input.look.dy += (this.invert ? -ry : ry) * k * LOOK.pitch;
    }
    // L3 runs (and boosts in flight) until the stick comes back to the middle
    if (onFoot) {
      if (fresh.LS) this.sprint = !this.sprint;
      this.calm = lm < 0.2 ? this.calm + dt : 0;
      if (this.calm > 0.3) this.sprint = false;
      this.key('ShiftLeft', this.sprint);
    } else this.sprint = false;

    if (menu) this.menu(menu, btn, fresh, lx, ly, now, woke);
    else {
      const layout = LAYOUTS[mode === 'pick' ? 'foot' : mode];
      if (mode === 'pick') this.pick(btn, fresh, now);
      this.buttons(btn, layout, now, mode === 'pick' ? new Set(['UP', 'DOWN', 'A']) : null);
      if (layout.stick === 'arrows') this.arrows(btn, lx, ly, now);
    }
    for (const n of NAMES) if (!btn[n]) this.held.delete(n);
  }

  // Each button as its layout says: held codes follow the button; { tap, hold } fires one when it's let go or held.
  buttons(btn, layout, now, skip) {
    for (const n of NAMES) {
      if (n === 'LS' && layout === LAYOUTS.foot) continue; // (the sprint's)
      const job = skip?.has(n) || (layout.stick === 'arrows' && ARROWS[n]) ? null : layout[n];
      const h = this.held.get(n);
      if (!h || h.ignore || !job) continue;
      if (typeof job === 'object' && !Array.isArray(job)) {
        if (btn[n] && !h.fired && job.hold && now - h.t > HOLD * 1000) { h.fired = true; this.tap(job.hold); }
        if (!btn[n] && !h.fired) this.tap(job.tap);
        continue;
      }
      const codes = Array.isArray(job) ? job : [job];
      for (const c of codes) this.key(c, btn[n]);
    }
  }

  // A direction from the d-pad or the left stick, stepping again while it's held: `step(dir)` on each
  direction(btn, lx, ly, now, step) {
    const dir = btn.UP || ly < -0.55 ? 'UP' : btn.DOWN || ly > 0.55 ? 'DOWN' : btn.LEFT || lx < -0.55 ? 'LEFT' : btn.RIGHT || lx > 0.55 ? 'RIGHT' : null;
    const nav = this.nav;
    if (dir !== nav.dir) { nav.dir = dir; nav.next = now + REPEAT[0] * 1000; nav.first = true; if (dir) step(dir, true); return dir; }
    if (dir && now >= nav.next) { nav.next = now + REPEAT[1] * 1000; step(dir, false); }
    return dir;
  }
  // the interfaces' arrows: held while the direction is, pressed again on each repeat (the map pans on held ones)
  arrows(btn, lx, ly, now) {
    const dir = this.direction(btn, lx, ly, now, (d, first) => { if (!first) this.input.pressed.add(ARROWS[d]); });
    for (const [n, code] of Object.entries(ARROWS)) this.key(code, n === dir);
  }

  // ---------------------------------------------------------------- menus
  menu(m, btn, fresh, lx, ly, now, woke) {
    const root = document.querySelector(m.root);
    const items = [...root.querySelectorAll(m.items)].filter(visible);
    if (!items.includes(this.focus)) this.setFocus(items.includes(document.activeElement) ? document.activeElement : items[0] ?? null);
    this.direction(btn, lx, ly, now, (d) => { if (!woke) this.step(items, d); });
    if (fresh.A) this.focus?.click();
    if (fresh.B && m.back) {
      if (m.back === 'button') items.findLast((b) => BACK_WORDS.test(b.textContent.trim()))?.click();
      else this.tap(m.back);
    }
    if (fresh.MENU) this.tap('Escape');
  }
  // the diner's order: up and down through it, A takes the one highlighted; the rest is on foot's
  pick(btn, fresh, now) {
    const items = [...document.querySelectorAll('#pick.show .options button')].filter(visible);
    if (!items.includes(this.focus)) this.setFocus(items[0] ?? null);
    this.direction({ UP: btn.UP, DOWN: btn.DOWN }, 0, 0, now, (d) => this.step(items, d));
    if (fresh.A) this.focus?.click();
  }
  // The nearest item that way (ahead of it, little off its line), or round to the far side
  step(items, d) {
    const cur = this.focus;
    if (!cur || items.length < 2) return;
    const v = { UP: [0, -1], DOWN: [0, 1], LEFT: [-1, 0], RIGHT: [1, 0] }[d];
    const c = (el) => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
    const [ax, ay] = c(cur);
    let best = null, bs = Infinity, far = null, fs = -Infinity;
    for (const it of items) {
      if (it === cur) continue;
      const [bx, by] = c(it), dx = bx - ax, dy = by - ay;
      const along = dx * v[0] + dy * v[1], across = Math.abs(v[0] ? dy : dx);
      if (along > 4) { const s = along + across * 2.5; if (s < bs) { bs = s; best = it; } }
      else if (across < 40 && -along > fs) { fs = -along; far = it; }
    }
    this.setFocus(best ?? far ?? cur);
  }
  setFocus(el) {
    if (el === this.focus) return;
    this.focus?.classList.remove('pad-focus');
    this.focus = el;
    if (!el) return;
    el.classList.add('pad-focus');
    el.focus?.({ preventScroll: true });
    el.scrollIntoView?.({ block: 'nearest' });
    this.onMove?.();
  }
}
