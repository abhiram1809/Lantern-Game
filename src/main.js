import * as THREE from 'three';
import { Engine } from './engine/Engine.js';
import { Input } from './engine/Input.js';
import { Gamepad } from './engine/Gamepad.js';
import { AudioBank } from './engine/Audio.js';
import { Voice } from './engine/Voice.js';
import { initPhysics } from './engine/Physics.js';
import { tick } from './engine/Time.js';
import { ktx2Support } from './engine/Ktx2.js';
import { UI } from './ui/UI.js';
import { PerfHud } from './ui/PerfHud.js';
import { settingsMenu } from './ui/Settings.js';
import { assetUrl, trackAssets } from './engine/Assets.js';
import { loadCharacters, CORE_SCAN_COUNT, PART_SCANS } from './characters/Characters.js';
import { Story, chapterMenu } from './story/Story.js';
import { Save, CorpsSave, CoastSave, PrisonerSave, ProbationSave, ExileSave, SapphireSave, FearSave, RageSave, NightSave, RoamSave, PARTS, partOf, takeResume, latestCheckpoint, freeRoamOpen, moveFreeRoam } from './engine/Save.js';

const POSTERS = ['airforce', 'jets', 'testpilot', 'flightseat', 'sidewall', 'squadron', 'whitejet'];
// the loading screen's stages after the title, [key, what it says, its share of the bar] (the shares
// are what each took, measured: ui/UI.js's loadStart)
const LOAD_PLANS = {
  boot: [['physics', 'Starting game physics', 1], ['assets', 'Loading models, animation and textures', CORE_SCAN_COUNT + POSTERS.length], ['ready', 'Preparing the title screen', 1]],
  world: [['code', 'Loading chapter files', 1], ['props', 'Loading Coast City', 3], ['scene', 'Building the valley and Hal’s blocks', 6], ['city', 'Building the streets round him', 3], ['shaders', 'Getting the light right', 3]],
  chapter: [['code', 'Loading chapter files', 1], ['props', 'Loading scene assets', 3], ['scene', 'Building the scene', 4], ['shaders', 'Getting the light right', 1]],
  // Part Seven's pier: the valley, then the city's blocks round the pier's head
  pier: [['code', 'Loading chapter files', 1], ['props', 'Loading Coast City', 3], ['scene', 'Building the valley', 4], ['city', 'Building the waterfront', 3], ['shaders', 'Getting the light right', 3]],
};
LOAD_PLANS.strike = LOAD_PLANS.hold = LOAD_PLANS.pier;
// Part Seven's way out after her: the wake through space, and the Zamarons' valley
LOAD_PLANS.trail = [['code', 'Loading chapter files', 1], ['props', 'Loading the crystal', 2], ['scene', 'Following the wake', 3], ['shaders', 'Getting the light right', 2]];
LOAD_PLANS.zamaron = [['code', 'Loading chapter files', 1], ['props', 'Loading the crystal', 3], ['scene', 'Building the valley', 4], ['shaders', 'Getting the light right', 2]];
LOAD_PLANS.predator = [['code', 'Loading chapter files', 1], ['props', 'Loading the crystal', 3], ['scene', 'Building the valley', 4], ['creature', 'Waking the Predator', 2], ['shaders', 'Getting the light right', 2]];
LOAD_PLANS.queen = LOAD_PLANS.zamaron;
// and home: the pier (the flight in from orbit, the wheel), the field the morning after; and the sting's room
LOAD_PLANS.return = LOAD_PLANS.wheel = LOAD_PLANS.pier;
LOAD_PLANS.hangar = [['code', 'Loading chapter files', 1], ['props', 'Loading Coast City', 3], ['scene', 'Building the valley', 4], ['shaders', 'Getting the light right', 2]];
LOAD_PLANS.hand = [['code', 'Loading chapter files', 1], ['props', 'Loading the room', 2], ['scene', 'Building the room', 1], ['shaders', 'Getting the light right', 1]];
// Part Eight: the field on the Monday, and the hunt from it into town
LOAD_PLANS.monday = LOAD_PLANS.hunted = LOAD_PLANS.world;
LOAD_PLANS.amon = [['code', 'Loading chapter files', 1], ['shaders', 'Getting the light right', 2]]; // (the lake: built in a moment)
LOAD_PLANS.rings = [['code', 'Loading chapter files', 1], ['oa', 'Building Oa and the Hall', 2], ['shaders', 'Getting the light right', 3]]; // (the lake, and Oa with the Corps in it)
LOAD_PLANS.capture = [['code', 'Loading chapter files', 1], ['props', 'Loading Qward', 1], ['qward', 'Building the forge', 2], ['shaders', 'Getting the light right', 3]];
LOAD_PLANS.siege = [['code', 'Loading chapter files', 1], ['parallax', 'Loading what sleeps in the battery', 2], ['oa', 'Building the battery’s crown', 2], ['shaders', 'Getting the light right', 3]];
LOAD_PLANS.parallax = [['code', 'Loading chapter files', 1], ['props', 'Loading the memory', 1], ['dream', 'Building the airfield', 1], ['oa', 'Building Oa’s crown', 2], ['shaders', 'Getting the light right', 2]];
LOAD_PLANS.invasion = [['code', 'Loading chapter files', 1], ['props', 'Loading Coast City', 3], ['city', 'Building the city', 4], ['shaders', 'Getting the light right', 3]];
LOAD_PLANS.rematch = LOAD_PLANS.invasion;
LOAD_PLANS.laws = [['code', 'Loading chapter files', 1], ['oa', 'Building Oa and the Sciencells', 3], ['shaders', 'Getting the light right', 3]];
// Part Nine: the cold open in Coast City (the cat), the way to Korugar
LOAD_PLANS.stray = [['code', 'Loading chapter files', 1], ['props', 'Loading Coast City', 3], ['city', 'Building the city', 4], ['shaders', 'Getting the light right', 3]];
LOAD_PLANS.remnants = [['code', 'Loading chapter files', 1], ['props', 'Loading Varva', 1], ['scene', 'Building the steppe', 2], ['shaders', 'Getting the light right', 2]];
LOAD_PLANS.verdict = [['code', 'Loading chapter files', 1], ['oa', 'Building Oa and the Hall', 3], ['shaders', 'Getting the light right', 3]];
LOAD_PLANS.redring = [['code', 'Loading chapter files', 1], ['props', 'Loading Ysmault', 1], ['scene', 'Building the lake of blood', 2], ['shaders', 'Getting the light right', 2]];
LOAD_PLANS.vega = [['code', 'Loading chapter files', 1], ['props', 'Loading', 1], ['oa', 'Building Oa and the Hall', 2], ['shaders', 'Getting the light right', 3]];
LOAD_PLANS.okaara = [['code', 'Loading chapter files', 1], ['props', 'Loading', 1], ['okaara', 'Building Okaara', 2], ['shaders', 'Getting the light right', 3]];
LOAD_PLANS.avarice = LOAD_PLANS.okaara;
LOAD_PLANS.ryut = [['code', 'Loading chapter files', 1], ['props', 'Loading', 1], ['ryut', 'Building Ryut', 2], ['shaders', 'Getting the light right', 3]];
LOAD_PLANS.interlude = [['code', 'Loading chapter files', 1], ['props', 'Loading Coast City', 3], ['scene', 'Building the valley', 4], ['shaders', 'Getting the light right', 2]];
LOAD_PLANS.hope = [['code', 'Loading chapter files', 1], ['props', 'Loading Odym', 1], ['scene', 'Building Odym', 2], ['oa', 'Building Oa and the Hall', 2], ['shaders', 'Getting the light right', 3]];
LOAD_PLANS.bloodlake = [['code', 'Loading chapter files', 1], ['props', 'Loading Ysmault', 1], ['scene', 'Building the lake of blood', 2], ['shaders', 'Getting the light right', 2]];
LOAD_PLANS.odym = [['code', 'Loading chapter files', 1], ['props', 'Loading Odym', 1], ['scene', 'Building the plateau', 2], ['shaders', 'Getting the light right', 2]];
LOAD_PLANS.convoy = [['code', 'Loading chapter files', 1], ['props', 'Loading the lane', 1], ['scene', 'Building the convoy', 2], ['shaders', 'Getting the light right', 2]];
// Part Ten: the funeral home (its street and its basement, and Ryut's battery), the crypt on Oa, the memorial park
LOAD_PLANS.william = [['code', 'Loading chapter files', 1], ['props', 'Loading the house', 2], ['scene', 'Building the street and the room', 2], ['ryut', 'Building Ryut', 1], ['shaders', 'Getting the light right', 2]];
LOAD_PLANS.crypt = [['code', 'Loading chapter files', 1], ['props', 'Loading', 1], ['crypt', 'Building the crypt', 2], ['shaders', 'Getting the light right', 3]];
LOAD_PLANS.remembrance = [['code', 'Loading chapter files', 1], ['props', 'Loading Coast City', 3], ['city', 'Building the city', 4], ['people', 'Bringing the people', 1], ['shaders', 'Getting the light right', 3]];
// Act Two: Zamaron, Korugar
LOAD_PLANS.white = [['code', 'Loading chapter files', 1], ['props', 'Loading Coast City', 2], ['people', 'The living, the dead and the lord of them', 3], ['entity', 'The first light', 1], ['vessel', 'The galaxies', 2], ['shaders', 'Getting the light right', 3]];
LOAD_PLANS.vessel = [['code', 'Loading chapter files', 1], ['props', 'Loading Coast City', 2], ['people', 'The living, the dead and the lord of them', 3], ['entity', 'The first light', 1], ['vessel', 'The galaxies', 2], ['shaders', 'Getting the light right', 3]];
LOAD_PLANS.entity = [['code', 'Loading chapter files', 1], ['props', 'Loading Coast City', 2], ['people', 'The living, the dead and the lord of them', 3], ['entity', 'The first light', 1], ['shaders', 'Getting the light right', 3]];
LOAD_PLANS.nekron = [['code', 'Loading chapter files', 1], ['props', 'Loading Coast City', 2], ['people', 'The living, the dead and the lord of them', 3], ['shaders', 'Getting the light right', 3]];
LOAD_PLANS.larfleeze = [['code', 'Loading chapter files', 1], ['props', 'Loading Okaara and its hoard', 3], ['scene', 'Larfleeze’s heaps', 2], ['shaders', 'Getting the light right', 3]];
LOAD_PLANS.walker = [['code', 'Loading chapter files', 1], ['props', 'Loading Odym', 2], ['scene', 'The plateau, the Blue Lanterns’ battery', 2], ['shaders', 'Getting the light right', 3]];
LOAD_PLANS.laira = [['code', 'Loading chapter files', 1], ['props', 'Loading Ysmault', 2], ['scene', 'The lake of blood, the Reds and the Corps', 3], ['shaders', 'Getting the light right', 3]];
LOAD_PLANS.arin = [['code', 'Loading chapter files', 1], ['props', 'Loading Korugar', 1], ['scene', 'Building the city', 3], ['people', 'Bringing the living and the dead', 1], ['shaders', 'Getting the light right', 3]];
LOAD_PLANS.kept = [['code', 'Loading chapter files', 1], ['props', 'Loading Zamaron', 2], ['scene', 'Building the valley and the citadel', 3], ['people', 'Bringing the Sapphires and the Corps', 1], ['shaders', 'Getting the light right', 3]];
// each part's code, loaded when it's chosen (Part Six's brings the whole valley and its town with it)
const PART_CODE = {
  corps: () => import('./story/Corps.js').then((m) => m.Corps),
  coast: () => import('./story/Coast.js').then((m) => m.Coast),
  prisoner: () => import('./story/Prisoner.js').then((m) => m.Prisoner),
  probation: () => import('./story/Probation.js').then((m) => m.Probation),
  exile: () => import('./story/Roam.js').then((m) => m.Roam),
  sapphire: () => import('./story/Sapphire.js').then((m) => m.Sapphire),
  fear: () => import('./story/Fear.js').then((m) => m.Fear),
  rage: () => import('./story/Rage.js').then((m) => m.Rage),
  night: () => import('./story/Night.js').then((m) => m.Night),
  roam: () => import('./story/Roam.js').then((m) => m.FreeRoam), // (free roam: its own, every part's after Six)
};

// (dev only: every main-thread stall over 50 ms, for finding what freezes the page while it loads)
if (import.meta.env.DEV && typeof PerformanceObserver !== 'undefined' && PerformanceObserver.supportedEntryTypes?.includes('longtask')) {
  window.__longtasks = [];
  new PerformanceObserver((list) => window.__longtasks.push(...list.getEntries().map((e) => ({ at: Math.round(e.startTime), ms: Math.round(e.duration) })))).observe({ type: 'longtask', buffered: true });
}

// (dev, tests: `localStorage.gl_seed` makes Math.random a seeded sequence, so a benchmark's traffic and people
// come out the same run to run: tools/perf-probe.js `bench`)
if (import.meta.env.DEV && Number(globalThis.localStorage?.gl_seed)) {
  let a = Number(localStorage.gl_seed) | 0;
  Math.random = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export async function boot() {
  document.querySelector('#loading .label').textContent = 'Starting graphics…';
  // the assets kept in the browser between visits (public/sw.js). Not on a local dev server: there the files are on this
  // machine, and a browser that can't fetch through a worker (the app's browser pane, 2026-12-01: Part Nine's trash bag
  // and tin failed with ERR_FAILED, never cached, and the cat's chapter stopped) can't fetch its script to update it
  // either. One left from before is taken off, and the page loaded again once without it.
  if ('serviceWorker' in navigator) {
    if (/^(localhost|127\.0\.0\.1|\[::1\])$|\.localhost$/.test(location.hostname)) {
      const regs = await navigator.serviceWorker.getRegistrations().catch(() => []);
      for (const r of regs) await r.unregister().catch(() => {});
      if (navigator.serviceWorker.controller && !sessionStorage.getItem('gl_sw_off')) { sessionStorage.setItem('gl_sw_off', '1'); location.reload(); await new Promise(() => {}); }
    } else navigator.serviceWorker.register(assetUrl('sw.js')).catch(() => {});
  }
  const engine = new Engine(document.getElementById('app'));
  ktx2Support(engine.renderer); // (the props', people's and surfaces' compressed textures: engine/Ktx2.js)
  const input = new Input(engine.renderer.domElement);
  const audio = new AudioBank();
  const voice = new Voice();
  voice.audio = audio; // clips play through the game's own mix
  const ui = new UI({ input, audio, voice });
  engine.veiled = () => ui.load != null;
  const perf = new PerfHud(engine); // (` shows it)
  // The controller (engine/Gamepad.js): which layout its buttons take is where he is in the story
  let story = null;
  const saveActivity = () => story?.activity?.flush(story.life);
  window.addEventListener('pagehide', saveActivity);
  document.addEventListener('visibilitychange', () => { if (document.hidden) saveActivity(); });
  const gamepad = new Gamepad(input, {
    where: () => story && {
      car: story.drv?.enabled, jet: story.jet?.enabled, phone: story.phoneUI?.open, chart: story.chart?.isOpen,
      map: story.cityMap?.fullOpen, mapBack: !!story.cityMap?.onBack, pick: ui.el.pick.classList.contains('show'),
    },
    onConnect: (g, on) => { if (!ui.load) ui.toast(on ? 'Controller connected' : 'Controller disconnected'); },
    onMove: () => audio.wheelTick?.(),
  });
  engine.onTick = () => gamepad.poll();

  ui.loadStart('Green Lantern', LOAD_PLANS.boot);
  const texLoader = new THREE.TextureLoader();
  const mark = (name, p) => (import.meta.env.DEV ? Promise.resolve(p).then((v) => ((window.__boot ??= {})[name] = Math.round(performance.now()), v)) : p);
  await mark('physics', initPhysics());
  const track = trackAssets(CORE_SCAN_COUNT + POSTERS.length, (fraction, detail) => ui.loadStage('assets', fraction, detail));
  const [characters, posterTex] = await Promise.all([
    mark('characters', loadCharacters(track)),
    mark('posters', Promise.all(POSTERS.map((name) => track(() => texLoader.loadAsync(assetUrl(`textures/posters/${name}.jpg`)))))),
  ]);
  ui.loadStage('ready');
  const posters = Object.fromEntries(POSTERS.map((n, i) => {
    posterTex[i].colorSpace = THREE.SRGBColorSpace;
    posterTex[i].anisotropy = 8;
    return [n, posterTex[i]];
  }));

  // The story object depends on the part chosen at the title, so it's made after the title card.
  window.__game = {
    engine, ui, input, perf, gamepad,
    get story() { return story; },
    // Debug: step the game and save a capture of the canvas (dev server only).
    async shot(name, seconds = 0) {
      if (seconds > 0) await engine.advance(seconds);
      else engine.frame(0);
      const url = engine.renderer.domElement.toDataURL('image/png');
      await fetch(`/__shot?name=${name}`, { method: 'POST', body: url });
      return name;
    },
  };
  engine.start((dt, t, real) => {
    tick(dt);
    story?.update(dt, t, real);
    input.endFrame();
  });
  moveFreeRoam(); // (a save from when free roam was Part Six's last checkpoint)
  const { part, id } = await titleFlow(ui, { input, voice });
  audio.init();
  // from here to the first frame of the scene, the loading screen (not the dark): its stages are the
  // way in's (story code reports each: Props, Ferris's steps, the city's blocks, the shaders)
  const save = PARTS[part];
  ui.loadStart(`${save.label} · ${save.info(id).label}`, LOAD_PLANS[id] ?? LOAD_PLANS.chapter);
  try {
    const scans = PART_SCANS[part] ?? [];
    const track = trackAssets(1 + scans.length, (fraction, detail) => ui.loadStage('code', fraction, detail));
    const [Part] = await Promise.all([
      track(() => PART_CODE[part]?.() ?? Promise.resolve(Story)),
      characters.more(scans, track),
    ]);
    story = new Part({ engine, ui, input, audio, voice, assets: { characters, posters } });
    await story.run(id);
  } catch (err) {
    // a step that throws would leave Hal in a scene that never moves on: say so, and offer the
    // checkpoint again (it rebuilds the scene from scratch)
    console.error(err);
    ui.loadEnd(false);
    try { story?.takeControl(); } catch { /* the card still shows */ }
    await ui.screen({ kicker: 'Something went wrong', title: 'THE STORY STOPPED', body: 'The chapter could not continue. Check your connection and restart the checkpoint.', buttons: ['Restart checkpoint'] });
    save.resumeAfterReload(story?.checkpointId ?? id);
  }
}

// Title card: Begin, or Continue (the checkpoint played last, in whichever part) / Parts / Chapters
// / New game once there's a save; Part Two once Part One is finished, Part Three once Part Two is, and
// so on to Part Ten. A restart from the pause menu reloads the page and lands here with the
// checkpoint to resume. Resolves with { part, id }.
async function titleFlow(ui, settings) {
  const resume = takeResume();
  const debug = location.hash.slice(1);
  if (resume || debug) {
    const r = resume ?? { part: partOf(debug), id: debug };
    const save = PARTS[r.part];
    await ui.screen({ kicker: save.label, title: save.info(r.id).label.toUpperCase(), subtitle: 'Checkpoint', buttons: ['Continue'] });
    return r;
  }
  for (;;) {
    const save = Save.load(), corps = CorpsSave.load(), coast = CoastSave.load(), prisoner = PrisonerSave.load(), probation = ProbationSave.load(), exile = ExileSave.load(), sapphire = SapphireSave.load(), fear = FearSave.load(), rage = RageSave.load(), night = NightSave.load();
    // Part One's end card went on to Part Two before `free` was saved, so those saves still read
    // "The ring's power" (the user, 2026-11-18: "stuck at the ring's power chapter"). Part One is done.
    if (save.checkpoint === 'powers' && corps.reached.length && !save.reached.includes('free')) Save.update((d) => { d.checkpoint = 'free'; d.reached.push('free'); });
    const parts = [
      Save,
      ...(save.reached.includes('free') || corps.reached.length ? [CorpsSave] : []),
      ...(corps.reached.includes('homeward') || coast.reached.length ? [CoastSave] : []),
      ...(coast.reached.includes('grave') || prisoner.reached.length ? [PrisonerSave] : []),
      ...(prisoner.reached.includes('trial') || probation.reached.length ? [ProbationSave] : []),
      ...(probation.reached.includes('report') || exile.reached.length ? [ExileSave] : []),
      ...(exile.reached.includes('yellow') || sapphire.reached.length ? [SapphireSave] : []),
      ...(sapphire.reached.includes('hand') || fear.reached.length ? [FearSave] : []),
      ...(fear.reached.includes('laws') || rage.reached.length ? [RageSave] : []),
      ...(rage.reached.includes('ryut') || night.reached.length ? [NightSave] : []),
    ];
    const short = (p) => p.label.split(' · ')[0], last = short(parts.at(-1)).replace('Part ', '');
    const latest = latestCheckpoint();
    const buttons = latest ? [{ label: 'Continue', sub: latest.save === RoamSave ? 'Free roam' : `${short(latest.save)} · ${latest.save.info(latest.id).label}` }] : ['Begin'];
    if (freeRoamOpen()) buttons.push({ label: 'Free roam', sub: 'Every world the story has charted' });
    if (parts.length > 1) buttons.push('Parts');
    if (latest || save.reached.length > 1) buttons.push('Chapters');
    if (latest) buttons.push('New game');
    buttons.push({ label: 'Settings', sub: 'Voices · controller' });
    const pick = await ui.screen({
      emblem: true,
      kicker: parts.length === 1 ? 'Part One' : parts.length === 2 ? 'Parts One and Two' : `Parts One to ${last}`,
      title: 'GREEN LANTERN',
      subtitle: parts.map((p) => p.label.split(' · ')[1]).join(' · '),
      body: 'Test pilot Hal Jordan is coming home after a long day. Tonight, something in the sky has other plans.',
      small: 'Headphones recommended &nbsp;·&nbsp; WASD move &nbsp;·&nbsp; Mouse look &nbsp;·&nbsp; E interact &nbsp;·&nbsp; L lantern &nbsp;·&nbsp; Space advance &nbsp;·&nbsp; V voices &nbsp;·&nbsp; Esc pause',
      smallPad: 'Headphones recommended &nbsp;·&nbsp; L stick move &nbsp;·&nbsp; R stick look &nbsp;·&nbsp; X interact &nbsp;·&nbsp; ▼ lantern &nbsp;·&nbsp; A advance &nbsp;·&nbsp; Menu pause',
      buttons,
      stack: buttons.length > 2,
    });
    const label = typeof buttons[pick] === 'string' ? buttons[pick] : buttons[pick].label;
    if (label === 'Continue') return { part: latest.part, id: latest.id };
    if (label === 'Free roam') return { part: 'roam', id: 'world' };
    if (label === 'Begin' || label === 'New game') { Save.newGame(); return { part: 'awakening', id: 'home' }; }
    if (label === 'Settings') { await settingsMenu(ui.screen.bind(ui), settings); continue; }
    if (label === 'Parts') {
      const data = parts.map((p) => p.load());
      const p = await ui.screen({
        kicker: 'Parts', title: 'CHOOSE A PART', stack: true,
        buttons: [...parts.map((x, i) => ({ label: x.label.replace(' · ', ': '), sub: data[i].checkpoint ? `Continue · ${x.info(data[i].checkpoint).label}` : x.info(x.first).label })), 'Back'],
      });
      if (p === parts.length) continue;
      return { part: parts[p].part, id: data[p].checkpoint ?? parts[p].first };
    }
    let chapters = Save;
    if (parts.length > 1) {
      const p = await ui.screen({ kicker: 'Chapters', title: 'CHOOSE A PART', stack: true, buttons: [...parts.map((x) => x.label.replace(' · ', ': ')), 'Back'] });
      if (p === parts.length) continue;
      chapters = parts[p];
    }
    const id = await chapterMenu(ui.screen.bind(ui), chapters);
    if (id) return { part: chapters.part, id };
  }
}
