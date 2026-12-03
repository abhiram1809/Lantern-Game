// Keyboard + mouse-look. Pointer lock is only requested while the player has control.
// Mouse buttons report as 'Mouse0' (left) and 'Mouse2' (right) besides the generic 'Click'.
// A controller (engine/Gamepad.js) presses the same keys; its sticks are `pad` (analog), and `usingPad` says which the
// player last touched (the hints and prompts name its buttons then: `onDevice`).
export class Input {
  constructor(dom) {
    this.dom = dom;
    this.keys = new Set();
    this.pressed = new Set();
    this.released = new Set();
    this.taps = new Map(); // code -> time of the previous press, for double taps
    this.doubled = new Set();
    this.look = { dx: 0, dy: 0 };
    this.mouse = { dx: 0, dy: 0, x: innerWidth / 2, y: innerHeight / 2 }; // raw, whether or not looking is enabled
    this.wheel = 0;
    this.locked = false;
    this.lookEnabled = false;
    this.dragging = false;
    this.pad = { on: false, mx: 0, mz: 0, lx: 0, ly: 0, rx: 0, ry: 0, lt: 0, rt: 0, aim: null };
    this.usingPad = false;
    this.onDevice = new Set();
    this.gamepad = null;

    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      if (e.isTrusted) this.device(false); // (the controller's own presses are events too: engine/Gamepad.js)
      this.press(e.code);
    });
    window.addEventListener('keyup', (e) => this.release(e.code));
    window.addEventListener('blur', () => this.keys.clear());
    // (a click anywhere, the pause menu's too, is the mouse's: its Resume then locks it, Story.resume)
    window.addEventListener('mousedown', (e) => { if (e.isTrusted) this.device(false); }, true);
    dom.addEventListener('mousedown', (e) => {
      this.device(false);
      this.pressed.add('Click');
      this.press(`Mouse${e.button}`);
      if (!this.lookEnabled) return;
      this.lock();
      this.dragging = true;
    });
    window.addEventListener('mouseup', (e) => {
      this.dragging = false;
      this.release(`Mouse${e.button}`);
    });
    dom.addEventListener('contextmenu', (e) => e.preventDefault());
    dom.addEventListener('wheel', (e) => { this.wheel += Math.sign(e.deltaY); e.preventDefault(); }, { passive: false });
    this.onLockLost = null; // the player pressed Esc to release the mouse (the game pauses)
    document.addEventListener('pointerlockchange', () => {
      const was = this.locked;
      this.locked = document.pointerLockElement === dom;
      if (was && !this.locked && this.lookEnabled && !this.releasing) this.onLockLost?.();
      this.releasing = false;
    });
    window.addEventListener('mousemove', (e) => {
      if (Math.abs(e.movementX) + Math.abs(e.movementY) > 6) this.device(false);
      this.mouse.dx += e.movementX;
      this.mouse.dy += e.movementY;
      this.mouse.x = e.clientX;
      this.mouse.y = e.clientY;
      if (this.lookEnabled && (this.locked || this.dragging)) {
        this.look.dx += e.movementX;
        this.look.dy += e.movementY;
      }
    });
  }

  press(code) {
    const now = performance.now(), last = this.taps.get(code) ?? -1e9;
    if (now - last < 300) { this.doubled.add(code); this.taps.set(code, -1e9); } else this.taps.set(code, now);
    this.pressed.add(code);
    this.keys.add(code);
  }
  release(code) { this.keys.delete(code); this.released.add(code); }
  // the controller or the keyboard and mouse, whichever was touched last
  device(pad) {
    if (pad === this.usingPad) return;
    this.usingPad = pad;
    for (const f of this.onDevice) f(pad);
  }
  rumble(strong, weak, ms) { this.gamepad?.rumble(strong, weak, ms); }

  down(code) { return this.keys.has(code); }
  hit(...codes) { return codes.some((c) => this.pressed.has(c)); }
  up(...codes) { return codes.some((c) => this.released.has(c)); }
  // Two presses of the same key within 300 ms (the second press reports it).
  doubleTap(code) { return this.doubled.has(code); }
  // Swallow this frame's presses (so one click doesn't act twice).
  consume(...codes) { for (const c of codes) { this.pressed.delete(c); this.doubled.delete(c); } }

  moveAxis() {
    const x = (this.down('KeyD') || this.down('ArrowRight') ? 1 : 0) - (this.down('KeyA') || this.down('ArrowLeft') ? 1 : 0);
    const z = (this.down('KeyW') || this.down('ArrowUp') ? 1 : 0) - (this.down('KeyS') || this.down('ArrowDown') ? 1 : 0);
    if (x || z || !this.pad.on) return { x, z };
    return { x: this.pad.mx, z: this.pad.mz };
  }
  // How far the move is pushed, 0.3 to 1: the stick's tilt walks slower (the keys are all or nothing)
  moveAmount() {
    const { x, z } = this.moveAxis(), m = Math.hypot(x, z);
    return !this.pad.on || m >= 1 ? 1 : Math.max(0.3, Math.min(1, m / 0.85));
  }

  // The mouse taken for looking (a click's or a key's gesture lets the browser lock it: Story.resume takes it back with
  // the click on Resume)
  lock() { if (this.lookEnabled && !this.locked) this.dom.requestPointerLock?.()?.catch?.(() => {}); }

  setLook(enabled) {
    this.lookEnabled = enabled;
    if (!enabled && this.locked) { this.releasing = true; document.exitPointerLock(); }
  }

  endFrame() {
    this.pressed.clear();
    this.released.clear();
    this.doubled.clear();
    this.look.dx = 0;
    this.look.dy = 0;
    this.mouse.dx = 0;
    this.mouse.dy = 0;
    this.wheel = 0;
  }
}
