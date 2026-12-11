import { wait, waitFor, tween, onFrame, ease } from '../engine/Time.js';
import { padText, padKey } from '../engine/Gamepad.js';

// Alien script: a fixed letter-for-glyph cipher, so translating the ring's text is literal decoding.
const GLYPHS = [...'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗᛚᛜᛞᛟ◆◇'];
export const toGlyphs = (s) => [...s].map((c) => {
  const k = c.toLowerCase().charCodeAt(0) - 97;
  if (k >= 0 && k < 26) return GLYPHS[k];
  return /\s/.test(c) ? c : '·';
}).join('');
const randomGlyph = () => GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const SPEAKERS = { nekron: 'Nekron', blring: '', dhand: 'Black Hand', dtorvin: 'Torvin', mayor: 'The mayor', indigo: 'Indigo-1', dreyes: 'Daniel Reyes', druiz: 'Elena Ruiz', warth: 'Brother Warth', walker: 'Saint Walker', sayd: 'Sayd', dexter: '', thug1: 'A man', thug2: 'His friend', rring: '', bring: '', larfleeze: 'Larfleeze', scar: 'Scar', gretti: 'Gretti', olight: 'The orange light', ophidian: 'Ophidian', ash: 'Ash', saarek: 'Saarek', laira: 'Laira', hannu: 'Hannu', amon: 'Amon Sur', hal: 'Hal Jordan', abin: 'Abin Sur', light: '', dad: 'Martin Jordan', kid: 'Young Hal', thought: '', kilowog: 'Kilowog', arkillo: 'Arkillo', parallax: 'Parallax', rookie: 'A rookie', rookief: 'A rookie', sinestro: 'Sinestro', guardian: 'The Guardians', ganthet: 'Ganthet', carol: 'Carol Ferris', sapphire: 'Star Sapphire', zamaron: 'The Zamarons', warden: 'A Star Sapphire', warden2: 'A Star Sapphire', keeper: 'A Star Sapphire', keeper2: 'A Star Sapphire', agapo: 'Aga’po', gem: '', carolThought: '', hand: 'William Hand', handDad: 'His father', vendor: 'The hot dog man', tom: 'Tom Kalmaku', landlord: 'Sal Delgado', pilot: 'Viper One-One', hammond: 'Hector Hammond', tech: 'Air Force technician', tech2: 'Air Force technician', atrocitus: 'Atrocitus', katma: 'Katma Tui', radio: 'KCST 1040', caller: 'Caller', korugar: 'Korugarian', korugarf: 'Korugarian', guard: 'A guard', crowd: 'The crowd', weaponer: 'A Weaponer of Qward', rosie: 'Rosie', cook: 'Dot', clerk: 'Ray', sami: 'Sami', townm1: 'A passer-by', townm2: 'A passer-by', townm3: 'A passer-by', townf1: 'A passer-by', townf2: 'A passer-by', townf3: 'A passer-by', citykid: 'A kid' };
const ADVANCE = ['Space', 'Enter', 'Click', 'KeyE'];
// what the loading screen says while it waits (the controls and what there is to find)
const LOAD_TIPS = [
  '<b>4</b> opens the construct wheel; time stops while it’s open.',
  'Hold <b>F</b> or the right button to guard. Raised just as a blow lands, it parries.',
  'Double-tap <b>Space</b> to fly. <b>Shift</b> boosts, <b>C</b> comes down.',
  '<b>T</b> changes between Hal Jordan and Green Lantern where nobody can see him: the eye by his money says.',
  '<b>L</b> brings the lantern from wherever it is. Below a quarter of a charge, say the oath.',
  'Fly high and press <b>E</b> for the ring’s star chart. <b>M</b> is the same places by name.',
  'Rosie’s Diner is open all night. The patty melt is $5.25 with the pie.',
  'Ferris pays $120 a shift. Sal wants the rent on Mondays.',
  'What Green Lantern breaks in town, the town remembers.',
  'Hal’s car is in his space by the hangars. The ring makes the key.',
  'The pier’s Ferris wheel turns all night. The beach runs the length of the city.',
];

export class UI {
  constructor({ input, audio, voice }) {
    Object.assign(this, { input, audio, voice });
    const $ = (s) => document.querySelector(s);
    this.el = {
      body: document.body, loading: $('#loading'), fill: $('#loading .fill'), fade: $('#fade'), flash: $('#flash'),
      loadBar: $('#loading .bar'), loadLabel: $('#loading .label'), loadDetail: $('#loading .detail'), loadPercent: $('#loading .percent'),
      chapter: $('#chapter'), objective: $('#objective'), clock: $('#clock'), prompt: $('#prompt'), controls: $('#controls'),
      sub: $('#subtitle'), speaker: $('#subtitle .speaker'), text: $('#subtitle .text'),
      over: $('#overheard'), overSpeaker: $('#overheard .speaker'), overText: $('#overheard .text'),
      watched: $('#watched'), watchedLabel: $('#watched .label'), life: $('#life'),
      pick: $('#pick'), pickTitle: $('#pick .title'), pickOptions: $('#pick .options'),
      choice: $('#choice'), question: $('#choice .question'), options: $('#choice .options'), keys: $('#choice .keys'),
      screen: $('#screen'), letterbox: $('#letterbox'), frame: $('#frame'), hud: $('#hud'),
      pause: $('#pause'), checkpoint: $('#checkpoint'),
    };
    this.fadeLevel = 1;
    // the hints and prompts name the controller's buttons while it's the one in use (engine/Gamepad.js)
    input.onDevice?.add(() => {
      if (this.shownPrompt) this.prompt(...this.shownPrompt);
      if (this.controlsShown) this.controls(true);
      for (const el of document.querySelectorAll('.small[data-pad]')) el.innerHTML = input.usingPad ? el.dataset.pad : el.dataset.kb;
      document.body.classList.toggle('pad', input.usingPad); // (no mouse pointer over the game while the controller plays it)
    });
  }

  // Each stage reports progress from the work it completes. Keep the overlay through the first draw.
  loadStart(title, stages) {
    const L = this.el.loading;
    this.finishedLoad = null;
    this.load = { stages, key: stages[0][0], total: stages.reduce((s, x) => s + x[2], 0), t0: performance.now(), shown: 0 };
    L.style.display = '';
    L.style.transition = 'none';
    L.classList.remove('done');
    void L.offsetWidth;
    L.style.transition = '';
    L.querySelector('.title').textContent = title ?? '';
    const tip = LOAD_TIPS[Math.floor(Math.random() * LOAD_TIPS.length)];
    L.querySelector('.tip').innerHTML = padText(tip);
    if (import.meta.env.DEV) window.__load = [];
    this.loadStage(this.load.key, 0);
  }
  loadStage(key, k = 0, detail = '') {
    const L = this.load;
    if (!L || this.el.loading.classList.contains('failed')) return;
    const i = L.stages.findIndex((s) => s[0] === key);
    if (i < 0) return;
    if (key !== L.key || !L.began) {
      L.began = true;
      if (import.meta.env.DEV) window.__load.push([key, Math.round(performance.now() - L.t0)]);
    }
    L.key = key;
    const done = L.stages.slice(0, i).reduce((s, x) => s + x[2], 0) + L.stages[i][2] * Math.min(1, Math.max(0, k));
    L.shown = Math.max(L.shown, done / L.total); // (it never goes backwards)
    this.showLoadProgress(Math.min(99, Math.floor(L.shown * 100)));
    const label = L.stages[i][1];
    if (this.el.loadLabel.textContent !== label) this.el.loadLabel.textContent = label;
    this.el.loadDetail.textContent = detail;
    clearTimeout(this.loadDog);
    this.loadDog = setTimeout(() => {
      if (this.load === L && !this.el.loading.classList.contains('failed')) {
        this.el.loadDetail.textContent = detail ? `${detail} · Still loading…` : 'Still loading…';
      }
    }, 15000);
  }
  showLoadProgress(percent) {
    this.el.fill.style.width = `${percent}%`;
    this.el.loadPercent.textContent = `${percent}%`;
    this.el.loadBar.setAttribute('aria-valuenow', String(percent));
  }
  loadEnd(completed = true) {
    if (!this.load) return;
    if (import.meta.env.DEV) window.__load.push(['end', Math.round(performance.now() - this.load.t0)]);
    clearTimeout(this.loadDog);
    const finished = this.finishedLoad = this.load;
    this.load = null;
    // kept up two frames more: the scene's first draw uploads its geometry (half a second for the
    // valley), and that stall is better under the loading screen than on the scene's first frame
    // (and a second and a half at most, if no frames come: a window that isn't drawn still has the game)
    const finish = () => {
      if (this.finishedLoad !== finished || this.el.loading.matches('.done, .failed')) return;
      if (completed) this.showLoadProgress(100);
      this.el.loading.classList.add('done');
      setTimeout(() => {
        if (this.finishedLoad === finished && !this.el.loading.classList.contains('failed')) this.el.loading.style.display = 'none';
      }, 900);
    };
    requestAnimationFrame(() => requestAnimationFrame(finish));
    setTimeout(finish, 1500);
  }

  chapter(text) { this.el.chapter.textContent = text ?? ''; }
  clock(text) { this.el.clock.textContent = text ?? ''; }
  // (`onAsk(why)`: story/Skip.js's, called wherever the player's asked to act, which ends a skip)
  objective(text) {
    const o = this.el.objective;
    if (!text) { o.classList.remove('show'); return; }
    this.onAsk?.('objective');
    o.textContent = text;
    o.classList.remove('show');
    void o.offsetWidth;
    o.classList.add('show');
    this.audio.tone({ freq: 880, peak: 0.05, dur: 0.4, wet: 0.5 });
  }
  prompt(key, text) {
    const p = this.el.prompt;
    this.shownPrompt = text ? [key, text] : null;
    if (!text) { p.classList.remove('show'); return; }
    if (key) this.onAsk?.('prompt');
    const k = padKey(key);
    p.innerHTML = `${k ? `<kbd${k !== key ? ' class="pad"' : ''}>${esc(k)}</kbd>` : ''}${esc(text)}`;
    p.classList.add('show');
  }
  toast(text) {
    this.prompt('', text);
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.prompt(), 1600);
  }
  // `powerKeys` (set once the ring is charged) adds a line for constructs and flight.
  controls(show) {
    this.controlsShown = show;
    const keys = this.powerKeys ? `${padText(this.powerKeys)}<br>` : '';
    this.el.controls.innerHTML = !show ? ''
      : this.input.usingPad ? `<b>L stick</b> move &nbsp; <b>L3</b> run &nbsp; <b>R stick</b> look<br>${keys}<b>X</b> interact &nbsp; <b>A</b> advance dialogue &nbsp; <b>Menu</b> pause`
      : `<b>WASD</b> move &nbsp; <b>Shift</b> run &nbsp; <b>Mouse</b> look (click to capture)<br>${keys}<b>E</b> interact &nbsp; <b>Space</b> advance dialogue &nbsp; <b>V</b> voice &nbsp; <b>Esc</b> / <b>P</b> pause`;
  }
  cinematic(on) {
    this.cinematicOn = on;
    if (!on) this.onAsk?.('play');
    this.el.letterbox.classList.toggle('on', on);
    this.el.body.classList.toggle('cinematic', on);
    if (on) this.prompt();
  }
  hud(on) {
    this.el.hud.style.opacity = on ? 1 : 0;
    this.el.frame.style.opacity = on ? 1 : 0;
  }

  fade(to, duration = 1) {
    if (to < this.fadeLevel) this.loadEnd(); // (the scene's coming up: the loading screen goes)
    const from = this.fadeLevel;
    return tween(duration, (k) => {
      this.fadeLevel = from + (to - from) * k;
      this.el.fade.style.opacity = this.fadeLevel;
    });
  }
  async flash(duration = 1.2, peak = 1) {
    await tween(0.12, (k) => (this.el.flash.style.opacity = k * peak), ease.out);
    await tween(duration, (k) => (this.el.flash.style.opacity = (1 - k) * peak), ease.inOut);
  }

  // Shows one subtitle line, voices it and waits for it to finish (or for the player to skip).
  // skip: false for lines spoken while the player has control (clicks and Space are theirs then).
  // onWord(charIndex) is called as the voice reaches each word (when the speech engine reports it).
  // A cutscene being skipped (`fastForward`, story/Skip.js): over at once, every cue on its words fired.
  async say({ who = 'hal', text, alien = false, style, voice = true, hold, keep = false, name, skip = true, onWord }) {
    const { sub, speaker, text: textEl } = this.el;
    sub.className = '';
    if (alien) sub.classList.add('alien');
    if (style) sub.classList.add(style);
    speaker.textContent = name ?? SPEAKERS[who] ?? '';
    const shown = [...(alien ? toGlyphs(text) : text)];
    if (this.fastForward) {
      onWord?.(text.length);
      textEl.textContent = shown.join('');
      if (keep) sub.classList.add('show');
      return;
    }
    textEl.textContent = '';
    sub.classList.add('show');

    let presses = 0;
    const stop = onFrame(() => { if (skip && this.input.hit(...ADVANCE)) presses++; });
    let voiceDone = Promise.resolve();
    if (voice && alien) voiceDone = wait(this.audio.alienVoice(text));
    else if (voice && (who !== 'thought' || this.voice.has(text, who))) voiceDone = this.voice.speak(text, who, onWord);

    const rate = alien ? 0.03 : 0.024;
    for (let i = 1; i <= shown.length && presses === 0 && !this.fastForward; i++) {
      textEl.textContent = shown.slice(0, i).join('');
      await wait(rate);
    }
    textEl.textContent = shown.join('');
    const typedPresses = presses;
    const minHold = hold ?? Math.max(1.3, shown.length * 0.04);
    await Promise.race([Promise.all([voiceDone, wait(minHold)]), waitFor(() => presses > typedPresses || this.fastForward)]);
    if (presses > typedPresses || this.fastForward) this.voice.cancel();
    if (this.fastForward) onWord?.(text.length); // (skipped partway: the cues still to come)
    stop();
    if (!keep) this.hideSubtitle();
    await wait(0.12);
  }

  hideSubtitle() { this.el.sub.classList.remove('show'); }

  // What Hal overhears: people talking among themselves, or whispering. A smaller line of its own above
  // the subtitles, so it never takes the dialogue's place; `whisper` sets it in italics, dimmer.
  overhear({ name = '', text, whisper = false }) {
    const { over, overSpeaker, overText } = this.el;
    over.classList.toggle('whisper', whisper);
    overSpeaker.textContent = name;
    overText.textContent = text;
    over.classList.add('show');
  }
  overhearHide() { this.el.over.classList.remove('show'); }

  // A small menu over the scene (an order at the diner): number keys or a click; the scene keeps going.
  // Resolves with the option's index; `cancel()` on the returned promise closes it unanswered (-1).
  pick(title, options) {
    this.onAsk?.('pick');
    const { pick, pickTitle, pickOptions } = this.el;
    pickTitle.textContent = title;
    pickOptions.innerHTML = options.map((o, i) => `<button data-i="${i}"><span class="key">${i + 1}</span>${esc(o)}</button>`).join('');
    pick.classList.add('show');
    let stop, done;
    const p = new Promise((resolve) => {
      done = (i) => { stop?.(); pick.classList.remove('show'); if (i >= 0) this.audio.bell(i === 0 ? 880 : 988, 0.05, 0.6); resolve(i); };
      pickOptions.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => done(Number(b.dataset.i))));
      stop = onFrame(() => { options.forEach((_, i) => { if (this.input.hit(`Digit${i + 1}`)) { this.input.consume?.(`Digit${i + 1}`); done(i); } }); });
    });
    p.cancel = () => done(-1);
    return p;
  }

  // free roam's panel under the clock (story/Life.js): his money (and Rosie's tab), his level and the
  // XP into it, points to spend, and as Green Lantern what the city thinks; null hides it
  life(s) {
    const L = this.el.life;
    if (!s) { L.classList.remove('show'); return; }
    L.classList.add('show');
    L.querySelector('.cash b').textContent = s.money;
    L.querySelector('.cash .tab').textContent = s.tab > 0 ? `tab $${s.tab.toFixed(2)}` : '';
    L.querySelector('.n').textContent = `LV ${s.level}`;
    L.querySelector('.bar i').style.width = `${Math.round(s.xp * 100)}%`;
    L.querySelector('.pts').textContent = s.points > 0 ? `${s.points} · K` : '';
    const op = L.querySelector('.op');
    op.textContent = s.opinion == null ? '' : `${s.mood.toUpperCase()} ${s.opinion > 0 ? '+' : ''}${s.opinion}`;
    op.className = `op ${s.opinion == null ? '' : s.opinion >= 25 ? 'good' : s.opinion > -10 ? 'mid' : 'bad'}`;
  }

  // Whether anyone can see him (his secret: he changes only out of sight). n: how many are watching;
  // null hides it (off Earth's streets, in a cutscene)
  watching(n) {
    const w = this.el.watched;
    if (!w) return;
    if (n == null) { w.classList.remove('show'); return; }
    w.classList.add('show');
    w.classList.toggle('seen', n > 0);
    const label = n > 0 ? (n === 1 ? 'SEEN · 1 PERSON' : `SEEN · ${n} PEOPLE`) : 'OUT OF SIGHT';
    if (this.el.watchedLabel.textContent !== label) this.el.watchedLabel.textContent = label;
  }

  // Morph the glyph line on screen into English, character by character.
  async decode(english, duration = 2.2) {
    const { sub, text } = this.el;
    const chars = [...english], glyphs = [...toGlyphs(english)];
    sub.classList.add('show');
    this.audio.riser(duration * 0.8, 0.18);
    await tween(duration, (k) => {
      let html = '';
      chars.forEach((c, i) => {
        const local = (k - (i / chars.length) * 0.7) / 0.3;
        if (local >= 1 || /\s/.test(c)) html += esc(c);
        else html += `<span class="g">${local <= 0 ? glyphs[i] : randomGlyph()}</span>`;
      });
      text.innerHTML = html;
      if (k > 0.5) sub.classList.remove('alien');
    }, ease.linear);
    text.textContent = english;
  }

  // A story's choice, big in the middle of the screen: a click on an option, or its key (the first letter, or with
  // `numbers` 1, 2...). `kicker` a small line over the question; `scrim` darkens the scene behind it (over a lit
  // set); `delay` s before it takes an answer (a key or a click left over from skipping the line before it picked
  // for the player: the Hall's, played with Enter).
  choice(question, options, { numbers = false, kicker = '', scrim = false, delay = 0 } = {}) {
    this.onAsk?.('choice');
    const { choice, question: q, options: box, keys } = this.el;
    q.textContent = question;
    choice.dataset.kicker = kicker;
    choice.classList.toggle('scrim', scrim);
    choice.classList.toggle('long', question.length > 14);
    box.innerHTML = '';
    const keyOf = (label, i) => (numbers ? `${i + 1}` : label[0].toUpperCase());
    keys.textContent = options.map((o, i) => `${keyOf(o, i)} — ${o}`).join('   ·   ');
    choice.classList.add('show', 'arming');
    this.input.setLook(false);
    return new Promise((resolve) => {
      let stop, t = 0, done = false;
      const pick = (i) => {
        if (done || t < delay) return;
        done = true;
        stop();
        choice.classList.remove('show');
        box.innerHTML = ''; // (its buttons out of the way: left in, they took clicks in the middle of the screen)
        this.audio.bell(i === 0 ? 523 : 659, 0.12, 1.6);
        resolve(i);
      };
      options.forEach((label, i) => {
        const b = document.createElement('button');
        b.textContent = label;
        b.addEventListener('click', () => pick(i));
        box.appendChild(b);
      });
      stop = onFrame((dt) => {
        if ((t += dt) >= delay) choice.classList.remove('arming');
        options.forEach((label, i) => { const k = keyOf(label, i); if (this.input.hit(numbers ? `Digit${k}` : `Key${k}`, ...(numbers ? [`Numpad${k}`] : []))) pick(i); });
      });
    });
  }

  // Full-screen card. Resolves with the index of the button pressed. A button is a label or
  // { label, sub, disabled }; `stack` lays them out as a vertical menu.
  screen(opts) { this.loadEnd(); this.onAsk?.('card'); return this.card(this.el.screen, opts); } // (a card, the error's included: over the scene, not under the loading screen)

  // The pause menu uses its own layer so it can open over anything.
  pauseMenu(opts) { return this.card(this.el.pause, opts); }
  closePause() { this.el.pause.classList.remove('show', 'any'); this.el.pause.innerHTML = ''; }

  // `anyKey`: the pause the game made itself when its window was left: any button on the controller (engine/Gamepad.js)
  // or a click off the buttons carries on, the first button (Resume)
  card(el, { kicker = '', title = '', subtitle = '', body = '', small = '', smallPad = '', emblem = false, buttons = ['Continue'], stack = false, anyKey = false }) {
    const btn = (b, i) => {
      const o = typeof b === 'string' ? { label: b } : b;
      return `<button data-i="${i}" ${o.disabled ? 'disabled' : ''}>${esc(o.label)}${o.sub ? `<span class="sub">${esc(o.sub)}</span>` : ''}</button>`;
    };
    el.innerHTML = `
      ${emblem ? '<div class="emblem-css"></div>' : ''}
      ${kicker ? `<div class="kicker">${kicker}</div>` : ''}
      ${title ? `<h1>${title}</h1>` : ''}
      ${subtitle ? `<h2>${subtitle}</h2>` : ''}
      ${body ? `<p>${body}</p>` : ''}
      <div class="buttons${stack ? ' stack' : ''}">${buttons.map(btn).join('')}</div>
      ${small ? `<div class="small"${smallPad ? ` data-kb="${esc(small)}" data-pad="${esc(smallPad)}"` : ''}>${smallPad && this.input.usingPad ? smallPad : small}</div>` : ''}
      ${anyKey ? '<div class="anykey">Press any button or click to carry on</div>' : ''}`;
    el.classList.toggle('any', anyKey);
    el.onclick = anyKey ? (e) => { if (el.classList.contains('any') && !e.target.closest('button')) el.querySelector('button[data-i="0"]')?.click(); } : null;
    el.classList.add('show');
    this.input.setLook(false);
    return new Promise((resolve) => {
      el.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
        el.classList.remove('show');
        resolve(Number(b.dataset.i));
      }));
      el.querySelector('button:not([disabled])')?.focus();
    });
  }

  // Small "checkpoint saved" notice under the clock.
  checkpoint(label) {
    const c = this.el.checkpoint;
    c.innerHTML = `<span class="disk"></span>Checkpoint · ${esc(label)}`;
    c.classList.remove('show');
    void c.offsetWidth;
    c.classList.add('show');
    clearTimeout(this.cpTimer);
    this.cpTimer = setTimeout(() => c.classList.remove('show'), 3200);
  }
}
