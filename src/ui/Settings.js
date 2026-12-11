import { Save } from '../engine/Save.js';
import { LOOK_SPEEDS } from '../engine/Gamepad.js';

// Settings, from the title and the pause menu (`show` is the card to draw it with: ui.screen or ui.pauseMenu): the voices,
// and the controller (engine/Gamepad.js): on or off, how fast the right stick looks, inverted or not, the vibration, and
// a card of what each button does. Kept in Part One's store, so every part has them.
export async function settingsMenu(show, { input, voice }) {
  const pad = input.gamepad;
  let at = 0;
  for (;;) {
    const on = (k, d = true) => (Save.setting(k) ?? d) !== false;
    const voices = on('voice'), padOn = on('pad'), invert = Save.setting('padInvert') === true, rumble = on('padRumble');
    const speed = Save.setting('padLook') ?? 1;
    const found = pad?.connected ? pad.name.replace(/\s*\((?:STANDARD GAMEPAD\s*)?Vendor.*\)$/i, '').trim() || 'A controller' : null;
    const status = !padOn ? 'Off: the controller is ignored' : found ? `${found} · connected` : 'None found: connect one and press a button on it';
    const p = show({
      kicker: 'Settings', title: 'SETTINGS', stack: true,
      buttons: [
        { label: `Voices · ${voices ? 'on' : 'off'}`, sub: 'The spoken lines (V while playing)' },
        { label: `Controller · ${padOn ? 'on' : 'off'}`, sub: status },
        { label: `Look speed · ${LOOK_SPEEDS[speed]?.[0] ?? 'Medium'}`, sub: 'How fast the right stick turns the view', disabled: !padOn },
        { label: `Invert look · ${invert ? 'on' : 'off'}`, sub: invert ? 'Up on the stick looks down' : 'Up on the stick looks up', disabled: !padOn },
        { label: `Vibration · ${rumble ? 'on' : 'off'}`, sub: 'Blows taken, blocked and parried', disabled: !padOn },
        { label: 'Controller layout', sub: 'What each button does, and a test of the sticks' },
        'Back',
      ],
    });
    // (the highlight stays on the setting just changed: the card's drawn again for each change)
    document.querySelector(`#pause.show button[data-i="${at}"], #screen.show button[data-i="${at}"]`)?.focus();
    const pick = await p;
    at = pick;
    if (pick === 0) { Save.setting('voice', !voices); if (voice) { voice.enabled = !voices; voice.cancel?.(); } }
    else if (pick === 1) Save.setting('pad', !padOn);
    else if (pick === 2) Save.setting('padLook', (speed + 1) % LOOK_SPEEDS.length);
    else if (pick === 3) Save.setting('padInvert', !invert);
    else if (pick === 4) { Save.setting('padRumble', !rumble); if (!rumble) setTimeout(() => pad?.rumble(0.6, 0.3, 160), 50); }
    else if (pick === 5) await controllerLayout(show, pad);
    else return;
    pad?.load();
  }
}

// The sticks and triggers as the controller reports them, live: a stick whose bar doesn't fill when it's pushed all the
// way turns the view slowly
const meter = (name, v) => `<span class="m">${name}<span class="bar"><i style="width:${Math.round(v * 100)}%"></i></span>${Math.round(v * 100)}%</span>`;
function readout(pad) {
  const g = pad?.pad;
  if (!g) return 'No controller found: connect one and press a button on it';
  const a = g.axes, b = g.buttons, stick = (i) => Math.min(1, Math.hypot(a[i] ?? 0, a[i + 1] ?? 0));
  return meter('L stick', stick(0)) + meter('R stick', stick(2)) + meter('LT', b[6]?.value ?? 0) + meter('RT', b[7]?.value ?? 0);
}

const row = (title, keys) => `<span class="padrow"><span class="h">${title}</span>${keys.map(([k, what]) => `<span class="k"><b>${k}</b>${what}</span>`).join('')}</span>`;

// Every button, by where he is
export function controllerLayout(show, pad) {
  const body = [
    row('On foot', [['L stick', 'move'], ['L3', 'run'], ['R stick', 'look (held at the edge, faster)'], ['A', 'twice: fly · skip a line · held: skip a cutscene seen'], ['X', 'interact'], ['Y', 'Hal / Green Lantern'], ['RT', 'use the construct'], ['LT', 'guard · parry'], ['LB', 'hold: constructs, aim, let go'], ['RB', 'Energy Blast'], ['RS', 'put it away']]),
    row('Flying', [['A', 'up'], ['B', 'down'], ['L3', 'boost'], ['X', 'high up: star chart']]),
    row('D-pad', [['▲', 'phone'], ['▼', 'lantern'], ['◀', 'hope (the blue ring)'], ['▶', 'inventory · hold: ring stats']]),
    row('Anywhere', [['View', 'map · hold: travel'], ['Menu', 'pause']]),
    row('His car', [['RT', 'gas'], ['LT', 'brake · reverse'], ['L stick', 'steer'], ['A', 'handbrake'], ['B', 'view'], ['X', 'get out']]),
    row('The jet', [['R stick', 'point where to fly'], ['RT LT', 'throttle'], ['L stick', 'roll'], ['LB RB', 'rudder'], ['A', 'brakes'], ['B', 'view'], ['▲', 'gear']]),
    row('Menus', [['L stick · D-pad', 'choose'], ['A', 'select'], ['B', 'back']]),
    `<span class="padrow"><span class="h">Try it</span><span class="padlive" data-live>${readout(pad)}</span></span>`,
  ].join('');
  const p = show({ kicker: 'Settings', title: 'CONTROLLER', body: `<span class="padmap">${body}</span>`, buttons: ['Back'] });
  const live = () => {
    const el = document.querySelector('.show [data-live]');
    if (!el) return; // (the card's gone)
    el.innerHTML = readout(pad);
    requestAnimationFrame(live);
  };
  requestAnimationFrame(live);
  return p;
}
