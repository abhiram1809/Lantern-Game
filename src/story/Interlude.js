import * as THREE from 'three';
import { wait, waitFor, tween, ease, onFrame, clamp } from '../engine/Time.js';
import { glowTexture } from '../fx/Textures.js';
import { FERRIS_PROPS, JET_SPOT, RUNWAY_Z, LOT, loadCity } from '../scenes/Ferris.js';
import { BRIDGE } from '../city/Layout.js';
import { Jet, FT, KT } from '../vehicles/Jet.js';
import { CAROL_IN, HANGAR_MOUTH } from './Exile.js';

// Part Nine's interlude at Ferris (`interlude`), between the acts, mixed into the part's story (story/Rage.js). All ours
// (the user's yes, 2026-11-28): home from Oa and straight to work; Carol in Hangar Two, her violet ring and his blue one
// lit by each other; the prototype's flight with the blue ring in its instruments, asking its question at ten thousand
// feet with Carol in the tower; the apron at dusk, what happened to Laira, the red ring and what took it off him; the
// Guardians' call (the comics' Agent Orange opens with them sending the Corps into the Vega system), and "Hope so".
// Built on Part Five's test flight (story/Probation.js: the seat, the jet, the radio) and Part Eight's Monday at the field
// (story/Fear.js: Hangar Two by day, the prototype's crew).
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const yawTo = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
const _a = V(0, 0, 0), _h = V(0, 0, 0), _r = V(0, 0, 0), _e = V(0, 0, 0), _u = V(0, 0, 0), _f = V(0, 0, 0), _w = V(0, 0, 0);
const UP = V(0, 1, 0);
// the runway's east end, where the prototype's towed out to; the tower (story/Probation.js's)
const ROLL = V(720, 0, RUNWAY_Z), TOWER = V(-128, 0, -16);
const AIRFRAME = V(-6, 0, 25);
// the Bay Bridge's main span, between its towers (city/Layout.js: the city's frame, its origin at Hal's lot, 6 km down the
// road from the field)
const SPAN = V(BRIDGE.x, 0, LOT.z + (BRIDGE.towers[0] + BRIDGE.towers[1]) / 2);
// at dusk, out on the apron past the prototype's nose and its tug (Ferris.js JET_SPOT, nose to the east; the tug at its
// nose, 12.6 m out): where Hal waits, where she comes from (the hangars, to the south) and where she stops
const DUSK_HAL = JET_SPOT.clone().add(V(18, 0, 5.5)), DUSK_FROM = DUSK_HAL.clone().add(V(-6.5, 0, 8.5)), DUSK_CAROL = DUSK_HAL.clone().add(V(-0.9, 0, 1.5));

export const InterludeChapter = {
  // ---- the set: the field and the town (Ferris), behind the loading screen
  async buildInterlude(stage) {
    stage('props', 0);
    await loadCity(FERRIS_PROPS, (k) => stage('props', k));
    const f = await this.setupFerrisAsync();
    await this.warmUp(f.scene, null, [f.scene], (k) => stage('shaders', k), { near: HANGAR_MOUTH, radius: 300 });
  },

  // ---- the chapter
  async interlude() {
    const { ui } = this;
    this.takeControl();
    ui.objective(null);
    ui.clock(this.save.info('interlude').clock);
    if (!this.ferrisScene) {
      ui.loadStart('Part Nine · Two rings', [['props', 'Loading Coast City', 3], ['scene', 'Building the valley', 4], ['shaders', 'Getting the light right', 2]]);
      await this.buildInterlude((k, x) => ui.loadStage(k, x));
    }
    this.hpOa = this.hallActive = this.odActive = this.blActive = false;
    for (const side of ['L', 'R']) this.player.animator.reach(side, null, { rate: 30 });
    this.inCasual = this.hal;
    await this.inMorning();
    await this.inFlight();
    await this.inDusk();
    await this.inCall();
  },

  // The two rings' light: his blue (and its glow at his hand), her violet; 0 at rest, 1 lit by each other
  inGlow(k, carol = true) {
    const b = this.blueOn?.userData.materials;
    // (their peaks kept under the bloom's white: at twice this her ring was a ball of light, not a ring)
    if (b) { b[0].emissiveIntensity = 0.4 + 0.7 * k; b[1].emissiveIntensity = 0.5 + 0.8 * k; }
    const c = carol ? this.carolRing?.userData.materials : null;
    if (c) { c[0].emissiveIntensity = 0.35 + 0.55 * k; c[1].emissiveIntensity = 0.45 + 0.6 * k; }
  },

  // a glow at the blue ring, a little toward the camera from it (so his finger doesn't hide it)
  inSpark() {
    if (this.inSpr) return this.inSpr;
    const s = (this.inSpr = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,255,255,1)', 'rgba(90,150,255,0.35)'), color: new THREE.Color(0.45, 0.8, 1.6), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 })));
    s.visible = false;
    s.k = 0;
    onFrame(() => {
      s.visible = s.k > 0.01 && !!this.blueOn && this.current === this.ferrisScene;
      if (!s.visible) return;
      if (s.parent !== this.ferrisScene.scene) this.ferrisScene.scene.add(s);
      const at = this.blueOn.getWorldPosition(_w);
      s.position.copy(at).addScaledVector(_a.subVectors(this.engine.camera.position, at).normalize(), 0.03);
      s.material.opacity = 0.55 * s.k;
      s.scale.setScalar(0.08 + 0.22 * s.k);
    });
    return s;
  },

  // ---- 1. Hangar Two at seven: Carol at the second airframe; the two rings; out to the prototype and its crew
  async inMorning() {
    const { ui, director, audio, player } = this;
    const f = this.stageField(), cock = this.cockpitOf(f);
    ui.clock(this.save.info('interlude').clock);
    this.hpBlue(this.hal);
    this.inGlow(0);
    const spark = this.inSpark();
    const crew = await this.addCrew();
    const carol = this.carol, ca = this.carolAnim, cb = this.cb;
    this.enterFerris(HANGAR_MOUTH.clone().add(V(0, 0, -9)), 0);
    // (the camera behind him, at the hangar: played on from Oa it kept the Hall's turn, and opened on his face)
    player.camYaw = Math.PI;
    player.camPitch = 0.2;
    this.ambience(audio.wind(0.03));
    f.focus(V(0, 0, 12));
    ui.loadEnd?.();
    await ui.fade(0, 0.9);
    this.giveControl('Carol’s in Hangar Two');
    wait(1.4).then(() => this.bark('halFe0'));
    await waitFor(() => player.position.distanceTo(CAROL_IN) < 4.6);
    this.takeControl();
    const stand = CAROL_IN.clone().add(V(-0.35, 0, -1.5)); // (near enough to talk, and for their hands to meet between them)
    if (player.position.distanceTo(stand) > 0.5) await Promise.race([player.walkTo(stand, player.walkSpeed), wait(6)]);
    player.turnTo(yawTo(stand, CAROL_IN));
    f.focus(CAROL_IN);
    if (carol) {
      player.lookAt(() => carol.bonePosition('head', _h), 0.8);
      await this.overHal(1.6);
      await this.carolSay('carolFe1', [['never', () => ca.gesture('tilt', 1, 0.3)]]);
      { const y0 = carol.root.rotation.y, y1 = yawTo(CAROL_IN, stand); await tween(1.0, (k) => (carol.root.rotation.y = y0 + wrap(y1 - y0) * ease.inOut(k))); }
      ca.lookAt(this.headOf(player.rig), 0.6);
      cb.lookHome = () => this.headOf(player.rig);
      cb.stance(null);
      await this.halClose(1.0);
      await this.say('halFe1');
      // her eyes to his hand: the blue beside the green
      const ringP = V(0, 0, 0), ringAt = () => this.blueOn.getWorldPosition(ringP);
      ca.lookAt(ringAt, 0.7);
      await this.carolClose(1.1, -1, 30);
      await this.carolSay('carolFe2');
      // his hand up between them, and hers: the two lights
      const lift = V(0, 0, 0);
      player.animator.reach('R', () => { const y = player.yaw; return lift.copy(player.position).add(V(Math.sin(y) * 0.34 - Math.cos(y) * 0.1, 1.22, Math.cos(y) * 0.34 + Math.sin(y) * 0.1)); }, { pole: V(-0.6, -0.8, -0.1), rate: 4 });
      // (the back of it up, a little to her and to the side the two-shot sees them from, the fingers toward her: the rings
      // on show, not their bands' undersides; a third of a turn either way off palm-down, which both wrists take)
      const toCarol = _f.subVectors(carol.root.position, player.position).setY(0).normalize().clone(), fromHal = toCarol.clone().negate();
      const seen = V(toCarol.z, 0, -toCarol.x);
      if (seen.dot(_a.subVectors(AIRFRAME, player.position)) > 0) seen.negate();
      const halShow = this.showHand(player.animator, player.rig, 'R', () => V(0, 1, 0).addScaledVector(toCarol, 0.25).addScaledVector(seen, 0.55), () => toCarol);
      player.lookAt(ringAt, 0.7);
      await wait(0.5);
      await this.halClose(1.0, 1);
      await this.say('halFe2');
      player.lookAt(() => carol.bonePosition('head', _h), 0.8);
      ca.lookAt(this.headOf(player.rig), 0.6);
      const held = V(0, 0, 0);
      ca.reach('R', () => held.copy(carol.bonePosition('chest', _r)).add(V(Math.sin(carol.root.rotation.y) * 0.38, 0.02, Math.cos(carol.root.rotation.y) * 0.38)), { rate: 3, pole: V(-0.4, -0.85, -0.3) });
      const carolShow = this.showHand(ca, carol, 'R', () => V(0, 1, 0).addScaledVector(fromHal, 0.25).addScaledVector(seen, 0.55), () => fromHal);
      await this.carolClose(1.0, 1, 30);
      await this.carolSay('carolFe3', [['stopped', () => ca.gesture('tilt', 1, 0.35)]]);
      // (the two of them, the hands between them; the lights come up in each other)
      {
        const hp = player.position, cp = carol.root.position, mid = _a.lerpVectors(hp, cp, 0.5).clone(), d = _f.subVectors(cp, hp).setY(0).normalize().clone(), n = V(d.z, 0, -d.x);
        if (n.dot(_u.subVectors(AIRFRAME, mid)) > 0) n.negate();
        director.cut(mid.clone().addScaledVector(n, 2.7).add(V(0, 1.62, 0)), mid.clone().add(V(0, 1.2, 0)), 36); // (a little above the hands: the rings' faces, not their edges)
      }
      audio.ringChime?.();
      await tween(1.4, (k) => { const e = ease.inOut(k); this.inGlow(e); spark.k = e; }, ease.linear);
      await this.carolSay('carolFe4');
      await this.say('halFe3');
      await tween(1.0, (k) => { const e = 1 - ease.inOut(k); this.inGlow(e); spark.k = e; }, ease.linear);
      spark.k = 0;
      ca.reach('R', null, { rate: 2.5 });
      player.animator.reach('R', null, { rate: 3 });
      halShow(); carolShow();
      await this.carolClose(1.1, -1, 30);
      await this.carolSay('carolFe5', [['prototype', () => cb.pointAt(JET_SPOT.clone().setY(2.2), 1.4)], ['heroics', () => ca.gesture('chin', 1, 0.3)]]);
      await this.halClose(0.9, -1);
      player.animator.gesture('tilt', 0.8, 0.3);
      await this.say('halFe4');
      await this.carolClose(0.9, 1, 30);
      await this.carolSay('carolFe6');
      ca.lookAt(cock, 0.5);
      cb.lookHome = () => () => cock;
      { const y0 = carol.root.rotation.y, y1 = yawTo(CAROL_IN, AIRFRAME); tween(0.9, (k) => (carol.root.rotation.y = y0 + wrap(y1 - y0) * ease.inOut(k))); }
    }
    player.lookAt(null);
    // out to the prototype: the crew at its pre-flight
    this.powers.markerTarget = { pos: JET_SPOT.clone().setY(3), label: 'The prototype' };
    this.giveControl('The prototype, on the apron');
    await waitFor(() => player.position.distanceTo(JET_SPOT) < 22);
    this.powers.markerTarget = null;
    const chief = crew[0];
    if (chief) { chief.anim.lookAt(this.headOf(player.rig), 0.7); await this.perform(chief.body, 'mechFe1', [['Morning', 'open']], { skip: false }); }
    await waitFor(() => player.position.distanceTo(JET_SPOT) < 12);
    this.takeControl();
    chief?.anim.lookAt(chief.face, 0.5);
    await ui.fade(1, 0.8);
  },

  // ---- 2. The prototype: ten thousand feet, steady (the blue ring in its instruments, and its question), low over the
  // bridge, home
  async inFlight() {
    const { ui, director, audio, player, input, engine } = this, f = this.ferrisScene;
    f.roadGround();
    if (this.carol) this.carol.root.visible = false;
    this.wearFlightSuit();
    this.hpBlue(this.pilotRig);
    const rig = f.freeJet();
    f.gear(true);
    for (const m of rig.userData.canopy) Object.assign(m.material, { color: new THREE.Color(0.62, 0.68, 0.66), metalness: 0.2, roughness: 0.05, opacity: 0.32, envMapIntensity: 1.2 });
    const yaw0 = -Math.PI / 2;
    rig.position.set(ROLL.x, rig.userData.hc, ROLL.z);
    rig.quaternion.setFromAxisAngle(UP, yaw0);
    rig.updateMatrixWorld(true);
    this.enterFerris(ROLL.clone().add(V(-6.5, 0, 4.2)), 0);
    const seat = this.seatInJet(rig);
    f.flightAir(true);
    engine.camera.far = f.scene.userData.far;
    engine.camera.updateProjectionMatrix();
    const jet = (this.jet = new Jet({ rig, input, director, audio, hud: this.vhud, ground: (x, z) => f.terrainAt(x, z), engine }));
    jet.eye = () => this.pilotRig.bones.head.getWorldPosition(_e).addScaledVector(_u.set(0, 1, 0).applyQuaternion(rig.quaternion), 0.09).addScaledVector(_f.set(0, 0, 1).applyQuaternion(rig.quaternion), 0.05);
    jet.onView = (v) => { this.pilotRig.u.uHideBone.value = v === 'cockpit' ? 4 : -1; this.pilotRig.helmet.visible = v !== 'cockpit'; f.nearMax = v === 'cockpit' ? 0.3 : 2; };
    jet.onGear = (down) => f.gear(down);
    jet.offField = (x, z) => !(Math.abs(z - RUNWAY_Z) < 24 && Math.abs(x) < 820);
    jet.snap = true;
    let crashed = false;
    jet.onCrash = () => { crashed = true; };
    const engineSnd = audio.jetEngine();
    let wasSuper = false, boomT = 0, blue = 0, t = 0;
    const cone = this.vaporCone(rig), spark = this.inSpark();
    const hudEls = [this.vhud.canvas, this.vhud.panel];
    const flying = onFrame((dt) => {
      t += dt;
      jet.update(dt);
      f.focus(jet.pos);
      seat.update(dt);
      const th = jet.throttle;
      engineSnd.set(jet.view === 'cockpit' ? 0.22 + th * 0.12 : 0.3 + th * 0.25, 0.75 + Math.min(1.25, th) * 0.4);
      const sup = jet.mach > 1.0;
      if (sup && !wasSuper) { audio.sonicBoom(1.2); director.shake(0.25, 0.6); boomT = 0.7; }
      wasSuper = sup;
      boomT = Math.max(0, boomT - dt);
      cone.material.opacity = boomT * 0.9;
      cone.scale.setScalar(1 + (0.7 - boomT));
      this.vhud.gloc(clamp((jet.g - 6.2) / 3.2, 0, 1) * 0.95);
      // (the blue ring in the instruments: the HUD's green turned to its blue, flickering; the ring lit at his hand)
      for (const e of hudEls) {
        e.style.filter = blue > 0.01 ? `hue-rotate(${Math.round(blue * 95)}deg) saturate(${(1 + 0.6 * blue).toFixed(2)}) brightness(${(1 + 0.25 * blue).toFixed(2)})` : '';
        e.style.opacity = blue > 0.01 ? (1 - blue * 0.45 * (0.5 + 0.5 * Math.sin(t * 31) * Math.sin(t * 7))).toFixed(2) : '';
      }
      spark.k = blue;
      this.inGlow(blue, false);
    });
    const unBlue = () => { for (const e of hudEls) { e.style.filter = ''; e.style.opacity = ''; } };
    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      flying();
      unBlue();
      spark.k = 0;
      engineSnd.stop(1.2);
      this.vhud.hide();
      this.vhud.setCard(null);
      f.flightAir(false);
      engine.camera.far = f.scene.userData.far;
      engine.camera.updateProjectionMatrix();
      director.up = null;
      f.nearMax = 2;
      seat.release();
    };
    this.inCleanup = cleanup;
    director.mode = 'follow';
    await ui.fade(0, 1.0);
    ui.cinematic(false);
    input.setLook(true);
    ui.controls(false); // (the jet's keys are on its panel)
    jet.enabled = true;
    this.hud.tutorial({ kicker: 'Ferris Two-Seven', title: 'The prototype', pad: 'jet', n: 1, of: 1, html: '<b>Mouse</b> point where to fly &nbsp; <b>W</b> <b>S</b> throttle (past 100% is afterburner) &nbsp; <b>A</b> <b>D</b> roll &nbsp; <b>Q</b> <b>E</b> rudder &nbsp; <b>G</b> gear &nbsp; <b>B</b> brakes &nbsp; <b>C</b> cockpit view' });
    const card = [
      { text: 'Take off, gear up', done: false },
      { text: 'Climb to 10,000 ft', done: false },
      { text: 'Steady and level, Mach 0.8 (20 s)', done: false },
      { text: 'Low over the Bay Bridge', done: false },
      { text: 'Land on runway 27 and stop', done: false },
    ];
    this.vhud.setCard(card);
    const tick = (i) => { card[i].done = true; this.vhud.setCard(card); audio.ringChime?.(); };
    ui.objective('Fly the test card');
    this.radio('towerFe1');
    const outOfRange = () => Math.hypot(jet.pos.x, jet.pos.z + 150) > 42000;
    let warned = 0, last = engine.time;
    const watch = () => {
      const dt = engine.time - last;
      last = engine.time;
      if (outOfRange() && (warned -= dt) < 0) { warned = 12; this.radio('towerRange'); }
      return crashed;
    };
    const down = () => this.inJetDown(engineSnd, cleanup);
    // 1. off the ground, the gear up
    await waitFor(() => watch() || (!jet.onGround && jet.alt > 40 && !jet.gearDown));
    if (crashed) return down();
    tick(0);
    this.hud.tutorial(null);
    this.radio('towerFe2');
    // 2. ten thousand
    await waitFor(() => watch() || jet.alt * FT > 9600);
    if (crashed) return down();
    tick(1);
    this.radio('towerFe3');
    // 3. steady and level: wings level, the climb and the sink under 1,500 ft a minute, Mach 0.8 or more, for 20 s (a
    // slip of under a second forgiven); five seconds in, the blue ring in the instruments and its question
    let held = 0, slip = 0, asked = false;
    const steady = () => {
      const bank = Math.abs(_r.set(1, 0, 0).applyQuaternion(jet.quat).y);
      return jet.alt * FT > 8000 && Math.abs(jet.vel.y) < 7.6 && bank < 0.3 && jet.mach > 0.78;
    };
    let lastH = engine.time;
    await waitFor(() => {
      const dt = engine.time - lastH;
      lastH = engine.time;
      if (steady()) { held += dt; slip = 0; } else if ((slip += dt) > 0.9) held = Math.max(0, held - dt * 2);
      if (!asked && held > 5) {
        asked = true;
        audio.ringChime?.();
        tween(0.7, (k) => (blue = k), ease.out);
        this.radio('bringHp1').then(() => this.radio('halFe5')).then(() => this.radio('towerFe4')).then(() => this.radio('halFe6')).then(() => this.radio('towerFe5'))
          .then(() => tween(1.2, (k) => (blue = 1 - k), ease.inOut)).catch(console.warn);
      }
      return watch() || (held > 20 && blue < 0.02);
    });
    if (crashed) return down();
    tick(2);
    this.radio('towerFe6');
    this.mark(SPAN.clone().setY(60), 'The Bay Bridge');
    // 4. low over the bridge's main span
    await waitFor(() => watch() || (Math.hypot(jet.pos.x - SPAN.x, jet.pos.z - SPAN.z) < 280 && jet.alt * FT < 1500));
    if (crashed) return down();
    tick(3);
    this.mark(null);
    this.radio('towerFe7');
    this.mark(V(300, 2, RUNWAY_Z), 'Runway 27');
    // 5. down on the runway, stopped
    let gearNag = 0, lastG = engine.time;
    await waitFor(() => {
      const dt = engine.time - lastG;
      lastG = engine.time;
      if (!jet.gearDown && jet.alt < 150 && jet.vel.y < -2 && (gearNag -= dt) < 0) { gearNag = 8; this.radio('towerGear'); }
      return watch() || (jet.onGround && jet.speed < 4 && !jet.offField(jet.pos.x, jet.pos.z));
    });
    if (crashed) return down();
    tick(4);
    this.mark(null);
    jet.enabled = false;
    jet.throttle = 0;
    ui.objective(null);
    this.hushRadio();
    await this.radio('towerFe8');
    await this.say('halFe7', { skip: false });
    await wait(0.6);
    await ui.fade(1, 1.4);
    cleanup();
    void TOWER; void KT;
  },

  // The prototype gone into the desert, or the bay: the card, and the chapter again
  async inJetDown(engineSnd, cleanup) {
    const { ui, audio, director } = this;
    engineSnd.stop(0.2);
    audio.explosion(1.2);
    director.shake(0.6, 1.4);
    this.engine.gradeUniforms.uFlash.value = 0.5;
    tween(0.8, (k) => (this.engine.gradeUniforms.uFlash.value = 0.5 * (1 - k)));
    this.mark(null);
    this.takeControl();
    this.say('jetCrash', { skip: false });
    await wait(2.2);
    await ui.fade(1, 1.0);
    cleanup();
    await ui.screen({ kicker: 'Ferris Two-Seven', title: 'JET LOST', body: 'The prototype went in. Hal walks away from it in the ring’s light, but the test card needs flying.', buttons: ['Try again'] });
    this.save.resumeAfterReload('interlude');
    await new Promise(() => {});
  },

  // ---- 3. Dusk on the apron: the prototype back on its wheels; she comes out to him; Laira, the red ring, the blue
  async inDusk() {
    const { ui, director, audio, player } = this, f = this.ferrisScene;
    f.parkJet(JET_SPOT, Math.PI / 2);
    f.dusk();
    this.pierMode = 'dusk';
    this.pierLamps?.('dusk');
    ui.clock('FERRIS AIRCRAFT · 6:50 PM');
    for (const c of this.crew ?? []) c.rig.root.visible = false;
    this.standDown?.();
    this.enterFerris(DUSK_HAL.clone(), yawTo(DUSK_HAL, DUSK_HAL.clone().add(V(10, 0, -2))));
    player.autoAnim = true;
    player.animator.play(player.loco, 0);
    this.ambience(audio.wind(0.05));
    f.focus(DUSK_HAL);
    const carol = this.carol, ca = this.carolAnim, cb = this.cb;
    const ringP = V(0, 0, 0), ringAt = () => this.blueOn.getWorldPosition(ringP);
    // Hal alone off the prototype's nose, looking down the field into the low sun; she comes out to him
    director.cut(DUSK_HAL.clone().add(V(-6.5, 1.7, 7.5)), DUSK_HAL.clone().add(V(2, 1.3, -1)), 40);
    director.move(DUSK_HAL.clone().add(V(-5.6, 1.6, 6.4)), DUSK_HAL.clone().add(V(1.4, 1.3, -0.6)), 9, ease.inOut, 40);
    if (carol) {
      carol.root.visible = true;
      for (const m of carol.meshes) m.visible = true;
      carol.root.position.copy(DUSK_FROM);
      ca.play(this.carolLoco, 0);
      ca.feet.ground = () => 0;
      cb.stance(null);
      ca.lookAt(this.headOf(player.rig), 0.6);
      cb.lookHome = () => this.headOf(player.rig);
    }
    await ui.fade(0, 1.4);
    if (carol) await this.carolTo(DUSK_CAROL, 1.25);
    if (!carol) return;
    carol.root.rotation.y = yawTo(DUSK_CAROL, DUSK_HAL);
    player.turnTo(yawTo(DUSK_HAL, DUSK_CAROL));
    player.lookAt(() => carol.bonePosition('head', _h), 0.8);
    await wait(0.4);
    await this.carolClose(1.2, 1, 32);
    await this.carolSay('carolFe7');
    await this.halClose(1.0, 1);
    await this.say('halFe8');
    await this.carolClose(1.0, -1, 30);
    await this.carolSay('carolFe8');
    await this.halClose(1.0, -1);
    await this.say('halFe9');
    await this.carolClose(1.0, 1, 30);
    await this.carolSay('carolFe9', [['isn’t', () => ca.gesture('tilt', 1, 0.3)]]);
    // his hand: what took the red off him
    const lift = V(0, 0, 0), spark = this.inSpark();
    player.animator.reach('R', () => { const y = player.yaw; return lift.copy(player.position).add(V(Math.sin(y) * 0.34 - Math.cos(y) * 0.1, 1.2, Math.cos(y) * 0.34 + Math.sin(y) * 0.1)); }, { pole: V(-0.6, -0.8, -0.1), rate: 4 });
    player.lookAt(ringAt, 0.7);
    ca.lookAt(ringAt, 0.7);
    await wait(0.5);
    await this.halClose(1.0, 1);
    await this.say('halFe10');
    ca.lookAt(this.headOf(player.rig), 0.6);
    await this.carolClose(1.0, -1, 30);
    await this.carolSay('carolFe10');
    // and it asks him again, there between them
    {
      const r = ringAt().clone(), y = player.yaw, fw = V(Math.sin(y), 0, Math.cos(y)), s = V(fw.z, 0, -fw.x);
      director.cut(r.clone().addScaledVector(fw, 1.15).addScaledVector(s, -0.5).add(V(0, 0.3, 0)), r.clone().add(V(0, 0.24, 0)).addScaledVector(fw, -0.1), 36);
    }
    player.lookAt(ringAt, 0.7);
    audio.ringBlip?.();
    await tween(0.8, (k) => { spark.k = k * 0.8; this.inGlow(k * 0.8); }, ease.out);
    await this.say('bringHp1');
    await tween(0.8, (k) => { spark.k = 0.8 * (1 - k); this.inGlow(0.8 * (1 - k)); }, ease.inOut);
    spark.k = 0;
    player.animator.reach('R', null, { rate: 3 });
    player.lookAt(() => carol.bonePosition('head', _h), 0.8);
    await this.carolClose(1.0, 1, 30);
    await this.carolSay('carolFe11');
    await this.halClose(0.9, -1);
    await this.say('halFe11');
    await this.carolClose(0.9, -1, 30);
    await this.carolSay('carolFe12');
    await this.halClose(0.9, 1);
    await this.say('halFe12');
  },

  // ---- 4. The Guardians' call; "Hope so"; up into the dusk in the ring's light
  async inCall() {
    const { ui, director, audio, player, powers } = this, f = this.ferrisScene, carol = this.carol, ca = this.carolAnim;
    const ringAt = () => this.ring.getWorldPosition(_r);
    this.ringGlow = 2.2;
    audio.ringChime?.();
    player.lookAt(ringAt, 0.6);
    await wait(0.3);
    await this.say('ringFe1');
    this.ringGlow = 0.6;
    if (carol) {
      player.lookAt(() => carol.bonePosition('head', _h), 0.8);
      await this.carolClose(1.1, 1, 30);
      await this.carolSay('carolFe13', [['Go', () => ca.gesture('chin', 1, 0.3)]]);
      await this.halClose(1.0, -1);
      await this.say('halFe13');
      // (the blue ring heard that: a flicker of it, and her ring with it)
      const spark = this.inSpark();
      audio.ringBlip?.();
      await tween(0.9, (k) => { const e = Math.sin(Math.PI * k); spark.k = e * 0.7; this.inGlow(e * 0.7); }, ease.linear);
      spark.k = 0;
      this.inGlow(0);
      await this.carolClose(1.0, 1, 30);
      await this.carolSay('carolFe14');
    }
    // the suit in the ring's light; up
    const hal = this.hal;
    {
      const p = player.position, y = player.yaw, s = V(Math.cos(y), 0, -Math.sin(y));
      director.cut(p.clone().addScaledVector(s, 3.6).add(V(0, 1.4, 0)).addScaledVector(V(Math.sin(y), 0, Math.cos(y)), 1.2), p.clone().add(V(0, 1.1, 0)), 40);
    }
    await this.suitUp(1.6);
    this.hal = this.inCasual ?? hal; // (his own clothes for T, not the kit he flew in)
    this.hpBlue(this.suit);
    powers.attach({ scene: f.scene, physics: f.physics, ...f.airBounds() });
    Object.assign(powers.enabled, { hud: true, constructs: false, flight: true });
    this.hud.show(true);
    powers.setCharge(100);
    ca?.lookAt(this.headOf(player.rig), 0.6);
    player.camYaw = player.yaw + Math.PI;
    player.camPitch = 0.35;
    this.giveControl('Fly to Oa');
    await waitFor(() => player.flying && player.position.y > 60);
    this.takeControl();
    if (carol) {
      // her, on the apron, watching the light go up; the ring on her hand
      const c = carol.bonePosition('head', _h).clone(), to = V(Math.sin(carol.root.rotation.y), 0, Math.cos(carol.root.rotation.y)), side = V(to.z, 0, -to.x);
      ca.lookAt(() => player.position, 0.8);
      director.cut(c.clone().addScaledVector(to, 1.6).addScaledVector(side, 0.5).add(V(0, -0.25, 0)), c.clone().add(V(0, 0.2, 0)), 40);
      const cr = this.carolRing?.userData.materials;
      if (cr) tween(1.6, (k) => { const e = Math.sin(Math.PI * k); cr[0].emissiveIntensity = 0.35 + 1.2 * e; cr[1].emissiveIntensity = 0.45 + 1.4 * e; }, ease.linear);
      await wait(2.6);
    }
    await ui.fade(1, 1.4);
    // (on to Oa, and the Vega system: story/Vega.js, the voyage first)
  },
};
