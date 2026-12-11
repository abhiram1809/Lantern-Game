import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { wait, waitFor, tween, ease, onFrame, clamp } from '../engine/Time.js';
import { assetUrl } from '../engine/Assets.js';
import { createSinestro, yellowLantern, createRing, createSapphire, createIndigo, createLaira, createKilowog, createCorpsman, createRedLantern, createBlackLantern } from '../characters/Characters.js';
import { makePose, still, copyPose, POSES, rageFlight, flight } from '../characters/Poses.js';
import { sapFlight } from '../enemies/StarSapphire.js';
import { FearCorps, DEAD } from '../enemies/FearCorps.js';
import { Particles } from '../fx/Particles.js';
import { glowTexture } from '../fx/Textures.js';
import { constructMesh, constructInfo, rageLight } from '../powers/Constructs.js';
import { loadProps } from '../props/Props.js';
import { Bloodlake, BLOOD_PROPS, LAKE, SINESTRO_POST, SPIT_ROOT, bloodGround } from '../scenes/Bloodlake.js';
import { blackRing, fearRing, indigoRing, redRing } from './Exile.js';
import { ownSkin } from './Gym.js';
import { seize, between, fall, landFx, riseFrom, ARCH } from './Rising.js';

// Part Ten's sixth chapter (`laira`, mixed into story/Night.js; methods and state `ly`): Ysmault's lake of blood, out of
// Indigo-1's flash from Korugar with Sinestro and Carol, the black rings ahead of them. The comics' (Blackest Night #4-5,
// Green Lantern vol. 4 #48-49): the leaders of the Corps gathered against the dead, Atrocitus among them, who swears he'll
// kill the Guardians after. Ours: Kilowog and two of his rookies come for Laira's body (Part Nine left it on the spit) and
// the Reds fighting them over it under the dome of green he's put over her; the black ring raising her between the two
// sides; the dead of the lake out of the blood; her end by her own two lights, red and green, his beam held on her with
// Atrocitus's stream; Kilowog catching her. It uses the Zamaron chapter's helpers (story/Kept.js: kpLoose, kpMind, kpBack,
// kpBeam, kpTargets) and the park's (story/Remembrance.js: mpBlink, mpMarks, mpStaff) on its own state.
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const yawTo = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const onGround = (p) => p.clone().setY(bloodGround(p.x, p.z));
// (the spit out into the blood from the east shore to Sinestro's empty post: north is -z, the battery's dais north)
const ALONG = V(SINESTRO_POST.x - SPIT_ROOT.x, 0, SINESTRO_POST.z - SPIT_ROOT.z).normalize(); // (out along it, shore to post)
const ACROSS = V(-ALONG.z, 0, ALONG.x);
const spit = (d, x = 0) => onGround(SPIT_ROOT.clone().addScaledVector(ALONG, d).addScaledVector(ACROSS, x));
const BODY_AT = spit(11); // where Laira lies (where she fell, near his post)
const KW_AT = spit(7.6, 0.6); // Kilowog, over her on the shore side
const ARRIVE = onGround(V(60, 0, -24)); // out of her flash on the crater's floor, east of the shore
const ATRO_AT = spit(14.6, -0.4); // where Atrocitus comes down, the post's side of her
const HAL_AT = spit(9.0, 1.1); // between them, by her
const SIN_AT = spit(5.6, -1.0), CAROL_AT = spit(5.0, 1.3), IG_AT = spit(3.6, 0.2);
const DOME = { r: 4.6 }; // Kilowog's green over her
const RISE_FROM = [V(-14, 0, -2), V(-2, 0, -22), V(10, 0, -14), V(-22, 0, -14), V(6, 0, 8), V(-10, 0, 10), V(16, 0, -2), V(-26, 0, 2)]; // out of the blood
const FIGHT = { floor: 22, pairs: 3, maxT: 180, open: 60 };
const HOLD = { fill: 7.5, leak: 0.05, wide: 1.0, pull: 0.3 };
const _a = V(0, 0, 0);

export const LairaChapter = {
  async buildLaira(stage) {
    stage('props', 0);
    await loadProps(BLOOD_PROPS, (k) => stage('props', k * 0.7));
    await this.assets.characters.more(['laira', 'atrocitus', 'sapphire', 'indigo1', 'kilowog']).catch(console.warn);
    stage('props', 1);
    stage('scene', 0);
    await this.lyFor();
    stage('scene', 0.7);
    // (the past Atrocitus tells at the end, story/Past.js, built now: cut to in the middle of the talk, it would be built
    // in the dark there and its first shots would stutter while they compiled)
    await this.fbFor?.().catch(console.warn);
    stage('scene', 1);
    await this.warmUp(this.ly.z.scene, null, [this.ly.z.scene], (k) => stage('shaders', k * (this.fb ? 0.75 : 1)), { near: BODY_AT, radius: 120 });
    if (this.fb) {
      for (const g of this.fb.gs) g.root.visible = true;
      await this.warmUp(this.fb.set.scene, null, [this.fb.set.scene], (k) => stage('shaders', 0.75 + 0.25 * k));
      for (const g of this.fb.gs) g.root.visible = false;
    }
  },

  async lyFor() {
    if (this.ly) return this.ly;
    const ch = this.assets.characters, { engine, powers, player, audio, director } = this;
    const lake = new Bloodlake({ engine }).build();
    const ly = (this.ly = { z: lake, f: lake, floorY: 0 });
    const active = () => this.lyActive;
    const shade = (rig) => rig.root.traverse((o) => { if (o.isMesh) { o.castShadow = !o.userData.twin; o.receiveShadow = true; } });
    const greenRing = (rig) => { const r = createRing(); this.attachRing(r, rig); return r; };
    // ---- ours: Sinestro, Carol, Indigo-1 (each a companion of the lake's), as Korugar left them
    if (ch.abin) {
      const sr = createSinestro(ch.abin);
      yellowLantern(sr, 1);
      sr.su.uEyeGlow.value = 0.8;
      shade(sr);
      const s = (ly.sin = this.companion(lake, sr, { spread: 0, look: 0.85, stances: {}, active }));
      s.mode = 'stand';
      s.ring = fearRing(createRing());
      this.attachRing(s.ring, sr, 'middle', 'R');
      s.holder.visible = false;
    }
    if (ch.sapphire) {
      const rig = createSapphire(ch.sapphire);
      shade(rig);
      rig.eyeGlow(0.25);
      const c = (ly.carol = this.companion(lake, rig, { spread: 0.05, adduct: 0.04, look: 0.75, stances: {}, groundStance: true, active }));
      c.mode = 'stand';
      c.ring = this.violetRing();
      this.attachRing(c.ring, rig, 'middle', 'R');
      c.holder.visible = false;
    }
    if (ch.indigo1) {
      const rig = createIndigo(ch.indigo1);
      ownSkin(rig);
      const c = (ly.indigo = this.companion(lake, rig, { spread: 0.08, adduct: 0.06, look: 0.7, stances: {}, active }));
      c.mode = 'stand';
      c.holder.visible = false;
      c.ring = indigoRing(createRing());
      this.attachRing(c.ring, rig, 'middle', 'L');
      const staff = await new GLTFLoader().loadAsync(assetUrl('models/indigo_staff.glb')).then((g) => g.scene).catch(() => null);
      if (staff) ly.staff = this.mpStaff(c, staff, lake.scene);
    }
    // ---- Kilowog and two of his rookies, come for her
    ly.squad = [];
    const squad = [ch.kilowog ? createKilowog(ch.kilowog) : null, createCorpsman(ch.abin, { seed: 57 }), createCorpsman(ch.abin, { seed: 133 })];
    squad.forEach((rig, i) => {
      if (!rig) return;
      shade(rig);
      const c = this.companion(lake, rig, { spread: i ? 0.08 : 0.17, adduct: i ? 0.08 : 0, look: 0.7, groundStance: true, stances: i ? {} : undefined, active });
      c.ring = greenRing(rig);
      c.mode = 'stand';
      c.holder.visible = false;
      c.kilowog = i === 0;
      ly.squad.push(c);
    });
    ly.kw = ly.squad.find((c) => c.kilowog) ?? null;
    // ---- Laira, where she fell: her uniform the Reds' still, no ring (Part Nine's red ring is on Hal's hand)
    if (ch.laira) {
      const rig = createLaira(ch.laira, { red: 1 });
      shade(rig);
      const c = (ly.laira = this.companion(lake, rig, { spread: 0, adduct: 0.14, look: 0.85, stances: {}, groundStance: true, active }));
      c.mode = 'script';
      c.ring = blackRing(createRing());
      c.ring.visible = false;
      this.attachRing(c.ring, rig, 'middle', 'R');
      ly.lie = () => {
        const yaw = (ly.lieYaw = yawTo(BODY_AT, SPIT_ROOT)); // (her head to the shore)
        c.place(BODY_AT.clone().add(V(0, 0.12 - c.hips, 0)), yaw);
        c.holder.position.copy(BODY_AT).add(V(0, 0.14, 0));
        c.holder.rotation.set(-Math.PI / 2, yaw + Math.PI, 0, 'YXZ');
        c.anim.play(still(POSES.lieBack, 0.15), 0);
        c.lying = true;
        rig.setDead(0);
      };
    }
    // ---- Atrocitus (his figure as the convoy made it), and his Reds
    if (ch.atrocitus) ly.atro = this.cvMakeAtrocitus(lake, ch);
    ly.reds = Array.from({ length: 6 }, (_, i) => {
      const r = createRedLantern(ch.abin, { seed: 410 + i * 37 });
      shade(r);
      r.ring = redRing(createRing());
      this.attachRing(r.ring, r);
      r.root.visible = false;
      lake.scene.add(r.root);
      return r;
    });
    // ---- the dead of the lake: Black Lanterns of the blood's dead
    ly.dead = RISE_FROM.map((p, i) => {
      const r = createBlackLantern(ch.abin, { seed: 520 + i * 41 });
      shade(r);
      const ring = blackRing(createRing());
      this.attachRing(ring, r);
      r.root.visible = false;
      r.root.position.set(0, -300, 0);
      lake.scene.add(r.root);
      return { rig: r, ring, member: null, from: V(LAKE.x + p.x, LAKE.y, LAKE.z + p.z) };
    });
    // Kilowog's dome of green over her: a post for the battle (the Reds burn at it, his rookies keep them off)
    ly.dome = constructMesh(new THREE.SphereGeometry(DOME.r, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), { uPattern: 1, uScale: 0.3, outline: 0.016 });
    ly.dome.position.copy(BODY_AT);
    ly.dome.userData.set('uOpacity', 0.42);
    ly.dome.visible = false;
    lake.scene.add(ly.dome);
    ly.post = {
      name: 'Kilowog’s dome', x: BODY_AT.x, z: BODY_AT.z, top: BODY_AT.y, w: 0, col: { r: DOME.r + 0.3, top: BODY_AT.y + DOME.r }, integrity: 1, wreckers: 0, down: false, centre: ly.dome.position, reach: 7,
      anchor(k, a, out = V(0, 0, 0)) { const el = 0.15 + k * 1.1; return out.set(BODY_AT.x + Math.sin(a) * DOME.r * Math.cos(el), BODY_AT.y + DOME.r * Math.sin(el), BODY_AT.z + Math.cos(a) * DOME.r * Math.cos(el)); },
      sync() {},
    };
    // (lamps made now, at nothing, so none is added later: her flash's, the pale one on her as the dead, the dome's green)
    ly.glow = new THREE.PointLight(0x7a5cff, 0, 9, 2);
    ly.lairaLight = new THREE.PointLight(0xb8b0ff, 0, 6, 2);
    ly.domeLight = new THREE.PointLight(0x50ff90, 0, 12, 2);
    lake.scene.add(ly.glow, ly.lairaLight, ly.domeLight);
    ly.flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,255,255,1)', 'rgba(160,120,255,0.4)'), color: new THREE.Color(0.9, 0.6, 2.2), blending: THREE.AdditiveBlending, transparent: true, opacity: 0, depthWrite: false }));
    ly.flash.visible = false;
    lake.scene.add(ly.flash);
    ly.ringGlint = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,255,255,1)', 'rgba(150,130,255,0.35)'), color: new THREE.Color(0.9, 0.85, 1.4), blending: THREE.AdditiveBlending, transparent: true, opacity: 0, depthWrite: false }));
    ly.ringGlint.scale.setScalar(0.55);
    ly.ringGlint.visible = false;
    lake.scene.add(ly.ringGlint);
    ly.motes = new Particles(600, { additive: true, drag: 0.6, turbulence: 0.6, gravity: -0.3 });
    ly.ash = new Particles(600, { additive: false, soft: 0.5, puffy: true, gravity: -0.3, drag: 1.2, turbulence: 0.8 });
    ly.blood = new Particles(900, { drag: 0.8, gravity: 9 });
    lake.scene.add(ly.motes.points, ly.ash.points, ly.blood.points);
    // his beam and Atrocitus's stream on her, at the end
    ly.green = this.kpBeam(lake, new THREE.Color(0.3, 1.5, 0.55));
    ly.red = this.kpBeam(lake, new THREE.Color(1.6, 0.12, 0.05));
    ly.black = this.kpBeam(lake, new THREE.Color(0.32, 0.28, 0.48));
    ly.rain = this.crRingRain(lake, { from: (t) => t.from ?? V((Math.random() - 0.5) * 60, 120 + Math.random() * 30, -20 + (Math.random() - 0.5) * 60), rise: [3, 5], glint: 6.5, streak: { life: 0.55, size: [0.7, 0.05], color: [[0.55, 0.45, 1.1, 0.85], [0.15, 0.1, 0.35, 0]] } });
    // ---- the battle over the lake
    const fc = (ly.fc = new FearCorps({ scene: lake.scene, physics: lake.physics, powers, player, audio, director, engine, centre: V(LAKE.x + 14, 0, LAKE.z - 18), radius: 70, floor: 1.2, away: V(0, 160, -300), towers: [ly.post] }));
    fc.halLight = () => 'will';
    fc.bodiesStay = 1e9;
    lake.updaters.push((dt, t) => {
      if (!this.lyActive) return;
      fc.update(dt, t);
      ly.atro?.update(dt, t);
      for (const p of [ly.motes, ly.ash, ly.blood]) p.update(dt, t, engine.camera, engine.renderer);
      ly.staff?.update();
      if (ly.dome.visible) { ly.dome.userData.set('uTime', engine.time); ly.post.integrity = Math.max(0.32, ly.post.integrity); }
      // (the pale light on her once she's the dead's: in front of her and over her, toward the camera when she speaks)
      const l = ly.laira;
      if (l && ly.dead_ && l.holder.visible) {
        const h = l.head();
        if (ly.lit) ly.lairaLight.position.copy(engine.camera.position).sub(h).setLength(1.2).add(h).add(V(0, 0.5, 0));
        else ly.lairaLight.position.copy(h).add(V(Math.sin(l.yaw) * 1.1, 0.9, Math.cos(l.yaw) * 1.1));
        ly.lairaLight.intensity = ly.lit ? 3.2 : 2.0;
      } else ly.lairaLight.intensity = 0;
    });
    return ly;
  },

  lyEnter(ly, at, yaw) {
    const { player, powers, audio } = this, v = ly.z;
    this.show(v);
    this.world = 'ysmault';
    this.playerActive = true;
    if (player.rig !== this.suit) this.putOnSuit();
    player.spawn(v.physics, v.scene, at, yaw);
    player.ground = (x, z) => bloodGround(x, z);
    player.surface = 'gravel';
    powers.attach({ scene: v.scene, physics: v.physics, ...v.airBounds() });
    this.ambience(audio.wind(0.05), audio.pad([36.7, 43.7, 55], 0.03, { cutoff: 300 }));
  },

  lySay(c, key, extra) { return this.kpSay(c, key, extra); },

  // ---- the chapter
  async lairaOnYsmault() {
    const { ui } = this;
    this.takeControl();
    ui.objective(null);
    ui.clock(this.save.info('laira').clock);
    if (!this.ly) {
      ui.loadStart('Part Ten · Ysmault', [['props', 'Loading Ysmault', 2], ['scene', 'The lake of blood, the Reds and the Corps', 3], ['shaders', 'Getting the light right', 3]]);
      await this.buildLaira((k, x) => ui.loadStage(k, x));
    }
    const ly = this.ly;
    this.arActive = this.kpActive = false;
    this.lyActive = true;
    await this.lyArrive(ly);
    await this.lyDome(ly);
    await this.lyStandoff(ly);
    await this.lyRise(ly);
    await this.lyFight(ly);
    await this.lyHold(ly);
    await this.lyEnd(ly);
  },

  // ---- 1. Out of her flash on the crater's floor: the Reds over the spit, burning at a dome of green, three Lanterns under it
  async lyArrive(ly) {
    const { ui, director, audio, player, powers, engine } = this, g = engine.gradeUniforms, fc = ly.fc;
    this.lyEnter(ly, ARRIVE.clone(), yawTo(ARRIVE, BODY_AT));
    powers.setCharge(100);
    powers.health = powers.maxHealth ?? 100;
    Object.assign(powers.enabled, { hud: false, constructs: false, flight: false });
    this.hud.show(false);
    g.uFlash.value = 0;
    const hal = player.rig;
    hal.u.uDissolveOn.value = 1; hal.u.uDissolveSign.value = -1; hal.u.uEdgeColor.value.setRGB(0.9, 0.55, 3.0); hal.u.uDissolve.value = -0.1;
    const side = V(-Math.cos(yawTo(ARRIVE, BODY_AT)), 0, Math.sin(yawTo(ARRIVE, BODY_AT))); // (his left, facing the spit)
    const spots = [[ly.sin, ARRIVE.clone().addScaledVector(side, 2.2)], [ly.carol, ARRIVE.clone().addScaledVector(side, -2.0)], [ly.indigo, ARRIVE.clone().addScaledVector(side, -3.6).add(V(1.2, 0, 1.0))]];
    for (const [c, at] of spots) if (c) { const p = onGround(at); c.holder.visible = true; c.place(p, yawTo(p, BODY_AT)); c.anim.play(c.loco, 0); }
    this.mpReady(ly.sin, ly.carol); // (in out of her flash with him)
    // her on the spit under the dome, the squad over her, the Reds round it
    ly.lie?.();
    ly.laira && (ly.laira.holder.visible = true);
    ly.dome.visible = true;
    ly.domeLight.position.copy(BODY_AT).add(V(0, 3, 0));
    ly.domeLight.intensity = 2.2;
    const guard = [[ly.kw, KW_AT], [ly.squad[1], spit(10.5, 2.6).add(V(0, 2.2, 0))], [ly.squad[2], spit(12.5, -2.4).add(V(0, 2.8, 0))]];
    for (const [c, at] of guard) if (c) { c.holder.visible = true; c.place(at, yawTo(at, BODY_AT)); }
    if (ly.kw) { ly.kw.anim.play(still(POSES.ringForward, 0.3), 0); ly.kw.anim.lookAt(() => ly.dome.position.clone().add(V(0, 2, 0)), 0.5); }
    // (the rookies in the battle as ours, at the dome: its own mind keeps them on it, shooting at what's nearest it)
    ly.rookies = guard.slice(1).map(([c]) => c && this.kpLoose(ly, c, { kind: 'fighter', bolt: 'will' })).filter(Boolean);
    for (const m of ly.rookies) { m.tower = ly.post; m.mind = null; }
    // the Reds: four burning at the dome, two at large
    ly.redM = ly.reds.map((rig, i) => {
      const a = (i / ly.reds.length) * Math.PI * 2, at = BODY_AT.clone().add(V(Math.sin(a) * 14, 6 + (i % 3) * 2, Math.cos(a) * 14));
      rig.root.visible = true;
      const m = fc.add({ rig, ring: rig.ring, side: 'rage', kind: i < 4 ? 'burner' : 'red', tower: ly.post, at, fly: rageFlight });
      if (i >= 4) m.state = 'fight';
      return m;
    });
    // Atrocitus over it all, on the dais's edge, watching
    const a = ly.atro;
    if (a) {
      a.holder.visible = true;
      const p = onGround(V(4, 0, -48)).add(V(0, 7, 0));
      a.place(p, yawTo(p, BODY_AT));
      a.glow.material.opacity = 0.14;
      a.glow.scale.setScalar(4.5);
      a.light.intensity = 0.6;
    }
    this.ambience(audio.wind(0.05), audio.pad?.([36.7, 43.7, 55], 0.03, { cutoff: 300 }));
    // (low on the shore, past them at the spit: the dome, the red on it, the green under it)
    director.cut(ARRIVE.clone().addScaledVector(side, -1.4).add(V(0, 1.3, 3.2)), BODY_AT.clone().add(V(0, 3.2, 0)), 46);
    director.move(ARRIVE.clone().addScaledVector(side, -1.0).add(V(0, 1.35, 2.4)), BODY_AT.clone().add(V(0, 2.8, 0)), 7, ease.inOut, 44);
    ui.loadEnd?.();
    await ui.fade(0, 0.6);
    this.mpBlink(ly, spots[2][1], true, [ly.sin, ly.carol]).catch(console.warn);
    audio.whoosh?.(0.6, 0.3);
    await tween(0.6, (k) => (hal.u.uDissolve.value = -0.1 + 1.25 * k), ease.linear);
    hal.u.uDissolveOn.value = 0; hal.u.uDissolve.value = 0; hal.u.uEdgeColor.value.setRGB(0.5, 4, 1.4);
    await wait(0.6);
    await this.ringSay('ringLy1');
    this.halClose(1.0);
    await this.say('halLy1');
    if (ly.carol) { this.qwClose(ly.carol, 1.0, -1); await this.lySay(ly.carol, 'carolLy1'); }
  },

  // ---- 2. His: through the Reds to the dome, to Kilowog
  async lyDome(ly) {
    const { hud, powers, player, engine } = this, fc = ly.fc;
    for (const c of [ly.sin, ly.carol, ly.indigo]) if (c) c.anim.lookAt(() => ly.dome.position, 0.5);
    powers.attach({ scene: ly.z.scene, physics: ly.z.physics, ...ly.z.airBounds() });
    this.kpTargets(ly);
    powers.setCharge(100);
    powers.regen = 1.2;
    Object.assign(powers.enabled, { hud: true, constructs: true, flight: true });
    hud.show(true);
    if (!powers.selected) powers.arm(constructInfo('fist'));
    player.lookAt(null);
    this.giveControl('Get to Kilowog: the dome on the spit');
    hud.callout?.('Fly · double-tap Space', 'fly');
    const floor = onFrame(() => (powers.health = Math.max(powers.health, FIGHT.floor)));
    wait(1.2).then(() => player.control && this.sgLine('kwLy1', ly.kw?.rig ?? null)).catch(console.warn);
    const t0 = engine.time;
    await waitFor(() => player.position.distanceTo(BODY_AT) < 7.5 || engine.time - t0 > FIGHT.open);
    floor();
    this.takeControl();
    hud.show(false);
  },

  // ---- 3. Between them, by her: Kilowog's word, Atrocitus down onto the spit, Sinestro's
  async lyStandoff(ly) {
    const { director, audio, player, engine, ui } = this, fc = ly.fc, kw = ly.kw, a = ly.atro, s = ly.sin;
    // (everyone held where they are; the burners off the dome)
    for (const m of fc.members) if (m.alive) { m.endAction?.(0.4); m.mode = 'hold'; m.vel?.set(0, 0, 0); }
    await ui.fade(1, 0.35);
    for (const m of ly.rookies) this.kpBack(ly, m.c ?? ly.squad.find((c) => c.member === m), null);
    for (const c of ly.squad) if (c && c.member == null && !c.kilowog) c.anim.play(c.loco, 0.3);
    await this.touchDownAt(HAL_AT, yawTo(HAL_AT, ATRO_AT), null);
    player.place(HAL_AT, yawTo(HAL_AT, ATRO_AT));
    // the Reds round the spit's end, held over the blood; Atrocitus down onto it
    ly.redM.forEach((m, i) => { const at = ATRO_AT.clone().add(V(-4 + i * 1.6, 3.2 + (i % 2) * 1.4, -4 - (i % 3) * 1.5)); m.place(at, yawTo(at, HAL_AT)); });
    if (kw) { kw.place(KW_AT, yawTo(KW_AT, HAL_AT)); kw.anim.play(kw.loco, 0.3); kw.anim.lookAt(() => player.rig.bonePosition('head', V(0, 0, 0)), 0.6); }
    for (const [c, at] of [[s, SIN_AT], [ly.carol, CAROL_AT], [ly.indigo, IG_AT]]) if (c) { c.place(at, yawTo(at, BODY_AT)); c.anim.play(c.loco, 0); }
    ly.squad.forEach((c, i) => { if (!c || c.kilowog) return; const at = spit(8.2 + i * 0.4, i === 1 ? 2.0 : -1.8); c.place(at, yawTo(at, HAL_AT)); c.anim.play(c.loco, 0); });
    if (a) { a.place(ATRO_AT.clone().add(V(0, 6, 0)), yawTo(ATRO_AT, HAL_AT)); a.anim.play(still(POSES.descend, 0.4), 0); }
    // (low beside her, the dome over the three of them)
    // (Kilowog's let the dome down as he landed in it: seen through, the frame went green)
    ly.dome.visible = false;
    ly.domeLight.intensity = 0;
    director.cut(BODY_AT.clone().addScaledVector(ACROSS, 6.0).addScaledVector(ALONG, -1.0).add(V(0, 1.3, 0)), HAL_AT.clone().add(V(0, 1.4, 0)), 44);
    await ui.fade(0, 0.45);
    await this.say('halLy2');
    this.qwClose(kw, 1.0, 1);
    await this.lySay(kw, 'kwLy2');
    // Atrocitus down onto the spit's end
    if (a) {
      a.anim.lookAt(() => player.rig.bonePosition('head', V(0, 0, 0)), 0.6);
      director.cut(HAL_AT.clone().addScaledVector(ALONG, -2.2).addScaledVector(ACROSS, 1.4).add(V(0, 1.5, 0)), ATRO_AT.clone().add(V(0, 2.6, 0)), 44);
      const top = a.holder.position.clone();
      await tween(1.2, (k) => a.holder.position.lerpVectors(top, ATRO_AT, ease.in(k)), ease.linear);
      landFx(ly.ash, ATRO_AT.clone().add(V(0, 0.05, 0)), { audio, director, strength: 1.0, color: [[0.35, 0.05, 0.04, 0.9], [0.12, 0.02, 0.02, 0]] });
      a.anim.play(still(POSES.land, 0), 0.06);
      await wait(0.4);
      await riseFrom(a.anim, POSES.land, POSES.stand, 1.2);
      this.arkClose?.({ rig: a.rig, yaw: a.yaw }, 1.0, -1, 3.2);
      await this.say('atroLy1');
    }
    this.qwClose(kw, 1.0, -1);
    await this.lySay(kw, 'kwLy3');
    if (a) { this.arkClose?.({ rig: a.rig, yaw: a.yaw }, 1.0, 1, 3.4); await this.say('atroLy2'); }
    // his eyes past Hal to Sinestro
    if (a && s) {
      a.anim.lookAt(() => s.head(), 0.6);
      s.anim.lookAt(() => a.rig.bonePosition('head', V(0, 0, 0)), 0.6);
      this.arkClose?.({ rig: a.rig, yaw: yawTo(ATRO_AT, SIN_AT) }, 1.0, 1, 3.6);
      await this.say('atroLy3');
      this.qwClose(s, 1.0, 1);
      s.anim.lookAt(() => V(0, 90, -30), 0.5);
      await this.lySay(s, 'sinLy1');
    }
    void engine;
  },

  // ---- 4. The black rings down on the lake; one to her: she's taken, and up between them; the dead out of the blood
  async lyRise(ly) {
    const { director, audio, player, engine } = this, l = ly.laira, fc = ly.fc;
    // everyone's eyes up: the rings out of the red sky, into the lake all round the spit
    for (const c of [ly.sin, ly.carol, ly.indigo, ...ly.squad]) c?.anim.lookAt(() => V(-20, 60, -30), 0.4);
    player.lookAt(() => V(-20, 60, -30), 0.5);
    director.cut(HAL_AT.clone().addScaledVector(ALONG, -3).add(V(0, 1.0, 2.4)), V(-20, 50, -30), 54);
    ly.rain.go(ly.dead.map((d, i) => ({ at: d.from.clone(), delay: 0.2 + i * 0.22, dur: 2.2 + Math.random() * 0.6 })), (i) => {
      const d = ly.dead[i];
      ly.blood.emit(40, (q, v) => { q[0] = d.from.x; q[1] = LAKE.y; q[2] = d.from.z; v[0] = (Math.random() - 0.5) * 3; v[1] = 3 + Math.random() * 4; v[2] = (Math.random() - 0.5) * 3; }, { life: 1.1, size: [0.12, 0.05], color: [[0.5, 0.03, 0.02, 1], [0.25, 0.01, 0.01, 0.8]] });
      audio.splash?.(0.6);
    });
    await this.ringSay('ringLy2');
    await wait(1.4);
    if (!l) return;
    // one to her: hung over her, still, then onto her hand
    const ring = l.ring, hand = () => l.rig.bonePosition('hand_R', V(0, 0, 0));
    const over = BODY_AT.clone().add(V(0, 1.6, 0));
    ring.removeFromParent(); ly.z.scene.add(ring); ring.visible = true;
    ring.position.copy(over).add(V(0, 30, 0));
    // (black on the red sky it was nothing: a pale glint on it)
    const glint = ly.ringGlint;
    glint.visible = true;
    const keep = onFrame(() => { glint.position.copy(ring.position); glint.material.opacity = 0.75 + 0.2 * Math.sin(engine.time * 7); });
    director.cut(BODY_AT.clone().addScaledVector(ALONG, -2.6).addScaledVector(ACROSS, -1.3).add(V(0, 1.3, 0)), BODY_AT.clone().lerp(over, 0.55), 44);
    await tween(1.4, (k) => { ring.position.lerpVectors(over.clone().add(V(0, 30, 0)), over, ease.out(k)); ring.rotation.y += 0.1; }, ease.linear);
    await this.say('blrLy1');
    // onto her finger; the black up her; she's seized, arched off the rock
    await tween(0.35, (k) => ring.position.lerp(hand(), k), ease.in);
    this.attachRing(ring, l.rig, 'middle', 'R');
    keep(); glint.visible = false;
    audio.ringChime?.();
    engine.gradeUniforms.uFlash.value = 0.25; tween(0.5, (k) => (engine.gradeUniforms.uFlash.value = 0.25 * (1 - k)), ease.out);
    const st = { k: 0, calm: 0 };
    l.anim.play(seize(POSES.lieBack, st), 0.1);
    ly.dead_ = true;
    director.cut(BODY_AT.clone().addScaledVector(ACROSS, 2.2).add(V(0, 1.6, 0)), BODY_AT.clone().add(V(0, 0.2, 0)), 42);
    await tween(1.8, (k) => { st.k = Math.min(1, k * 1.6); l.rig.setDead(k); }, ease.inOut);
    // up off it, turned upright in the air over her rock, the black finished
    const p0 = l.holder.position.clone(), p1 = BODY_AT.clone().add(V(0, l.hips + 1.4, 0)), r0 = l.holder.rotation.x, yaw = yawTo(BODY_AT, HAL_AT);
    const y0 = (ly.lieYaw ?? 0) + Math.PI, dy = Math.atan2(Math.sin(yaw - y0), Math.cos(yaw - y0)); // (the short way round)
    const up = { k: 0 };
    l.anim.play(between(ARCH, POSES.descend, up), 0.2);
    l.anim.lookAt(this.headOf(player.rig), 0.4);
    audio.whoosh?.(0.7, 0.3);
    director.cut(HAL_AT.clone().addScaledVector(ACROSS, 1.4).add(V(0, 1.3, 0.4)), p1.clone(), 44);
    await tween(1.1, (k) => {
      const e = ease.inOut(k);
      up.k = e;
      l.holder.position.lerpVectors(p0, p1, e);
      l.holder.rotation.set(r0 * (1 - e), y0 + dy * e, 0, 'YXZ');
      st.calm = e;
    }, ease.linear);
    l.lying = false;
    l.yaw = yaw;
    l.anim.play(still(POSES.descend, 0.5), 0.4);
    l.rig.setDead(1);
    // her face: what she sees in each of them
    ly.lit = true;
    this.qwClose(l, 1.0, 1);
    await this.lySay(l, 'lairaLy1');
    this.halClose(1.0);
    await this.say('halLy3');
    this.qwClose(l, 1.0, -1);
    await this.lySay(l, 'lairaLy2');
    if (ly.sin) {
      l.anim.lookAt(() => ly.sin.head(), 0.5);
      this.qwClose(l, 0.9, 1);
      await this.lySay(l, 'lairaLy3');
    }
    if (ly.atro) {
      l.anim.lookAt(() => ly.atro.rig.bonePosition('head', V(0, 0, 0)), 0.5);
      this.qwClose(l, 0.9, -1);
      await this.lySay(l, 'lairaLy4');
    }
    ly.lit = false;
    // the dead up out of the blood all round the spit, dripping
    director.cut(HAL_AT.clone().addScaledVector(ALONG, 4).addScaledVector(ACROSS, 2.4).add(V(0, 2.4, 0)), V(LAKE.x - 4, 1.4, LAKE.z - 10), 50);
    ly.dead.forEach((d, i) => {
      const rig = d.rig;
      rig.root.visible = true;
      d.member = fc.add({ rig, ring: d.ring, side: 'death', kind: 'dead', at: d.from.clone().add(V(0, -1.6, 0)), damage: 6 });
      d.member.place(d.from.clone().add(V(0, -1.6, 0)), yawTo(d.from, HAL_AT));
      d.member.mode = 'hold';
      const top = d.from.clone().add(V(0, 0.4, 0));
      wait(i * 0.12).then(() => tween(1.0, (k) => { d.member.place(d.from.clone().add(V(0, -1.6 + 2.2 * ease.out(k), 0)), yawTo(d.from, HAL_AT)); if (Math.random() < 0.3) ly.blood.emit(3, (q, v) => { q[0] = top.x + (Math.random() - 0.5) * 0.6; q[1] = top.y + Math.random() * 1.6; q[2] = top.z + (Math.random() - 0.5) * 0.6; v[0] = (Math.random() - 0.5); v[1] = Math.random(); v[2] = (Math.random() - 0.5); }, { life: 0.7, size: [0.06, 0.03], color: [[0.45, 0.02, 0.02, 1], [0.2, 0.01, 0.01, 0.8]] }); }, ease.linear)).catch(console.warn);
    });
    await this.ringSay('ringLy3');
    if (ly.atro) { this.arkClose?.({ rig: ly.atro.rig, yaw: ly.atro.yaw }, 0.9, 1, 3.2); await this.say('atroLy4'); }
    this.qwClose(ly.kw, 0.9, 1);
    await this.lySay(ly.kw, 'kwLy4');
  },

  // ---- 5. The fight: the dead of the lake and Laira; every light here theirs and ours, the Reds with us. She's back up
  // from any two, three times: her own two, red and green, will end her
  async lyFight(ly) {
    const { hud, powers, player, engine } = this, fc = ly.fc, l = ly.laira;
    powers.attach({ scene: ly.z.scene, physics: ly.z.physics, ...ly.z.airBounds() });
    // the Reds, now ours: out of their side and back in with us, their light red
    ly.redAllies = [];
    for (const m of ly.redM) {
      if (!m.alive) continue;
      const p = m.pos.clone(), rig = m.rig;
      fc.drop(m);
      rig.root.visible = true;
      // (each its own way now: Styles.js 'red', its stream and its claws, at a foe of its own)
      const n = fc.add({ rig, ring: rig.ring, side: 'will', kind: 'red', bolt: 'rage', damage: 6, at: p, fly: rageFlight });
      ly.redAllies.push(n);
    }
    ly.redM = [];
    // the dead into the fight
    for (const d of ly.dead) if (d.member) { d.member.mode = 'fight'; d.member.state = 'fight'; }
    // her among them: back up from any two lights, three times; held at the last for her own two
    ly.pairs = 0;
    if (l) {
      const at = l.holder.position.clone().sub(V(0, l.hips, 0));
      l.rig.root.removeFromParent();
      // (her own way, a Red's claws (Styles.js 'laira'), after Hal more than anyone, and Kilowog, who brought her in)
      const m = (ly.lairaM = fc.add({ rig: l.rig, ring: l.ring, side: 'death', kind: 'dead', at: at.clone(), damage: 8, anim: l.anim, name: 'Laira', target: () => (Math.random() < 0.65 ? 'player' : 'kilowog') }));
      m.place(at.add(V(0, 0.3, 0)), l.yaw);
      l.holder.visible = true;
      if (m.tg) { m.tg.maxHealth *= 2; m.tg.health = m.tg.maxHealth; }
      const end = m.lightHit.bind(m);
      m.hold = 10; // (ten of ours on the lake: at one bolt her pairs came in seconds)
      m.lightHit = (light, p, amount) => {
        if (!m.takesHold(light, amount)) return false; // (one of ours' light only once enough of it's on her)
        const now = engine.time, mk = m.mark, pair = mk && mk.light !== light && now - mk.t < DEAD.window;
        if (!pair) return end(light, p);
        ly.pairs++;
        m.mark = null;
        m.stagger = Math.max(m.stagger ?? 0, 1.4);
        m.endAction?.(0.8);
        m.vel?.copy(m.pos).sub(player.position).setY(0).setLength(8).add(V(0, 3, 0));
        m.ashBurst?.(40, 3, p);
        this.audio.impact?.(0.8);
        if (ly.pairs === 1) this.sgLine('carolLy2', ly.carol?.rig ?? null);
        if (ly.pairs === 2) wait(0.6).then(() => this.sgLine('ringLy4', null));
        if (ly.pairs === 3) wait(0.4).then(() => this.sgLine('sinLy2', ly.sin?.rig ?? null));
        return true;
      };
    }
    // ours: Sinestro's yellow, Carol's violet, Indigo-1's, Kilowog's rookies' green (green's no second light to his)
    this.kpLoose(ly, ly.carol, { kind: 'carol', bolt: 'love', fly: sapFlight });
    this.kpLoose(ly, ly.indigo, { kind: 'indigo', bolt: 'indigo', blink: true });
    this.kpLoose(ly, ly.sin, { kind: 'sinestro', bolt: 'fear' });
    for (const c of ly.squad) if (c && !c.kilowog) this.kpLoose(ly, c, { kind: 'fighter', bolt: 'will' });
    if (ly.kw) this.kpLoose(ly, ly.kw, { kind: 'kilowog', bolt: 'will' });
    // Atrocitus in it, his own way (Styles.js: his stream through whatever's before him, his claws)
    const a = ly.atro;
    if (a) this.kpLooseAtro(ly, a);
    powers.setCharge(100);
    powers.health = powers.maxHealth ?? 100;
    powers.regen = 1.2;
    Object.assign(powers.enabled, { hud: true, constructs: true, flight: true });
    hud.show(true);
    if (!powers.selected) powers.arm(constructInfo('fist'));
    this.kpTargets(ly);
    ly.marks = this.mpMarks(ly);
    player.lookAt(null);
    this.standDown?.();
    this.giveControl('The dead of the lake, and Laira: green, then a second light');
    hud.tutorial({ kicker: 'Ysmault', n: 1, of: 1, title: 'Every light here', html: 'The Reds are with you: their red ends the dead after your green as Carol’s violet does. <b>Laira</b> gets back up.' });
    wait(9).then(() => hud.tutorial(null));
    const floor = onFrame(() => (powers.health = Math.max(powers.health, FIGHT.floor)));
    const t0 = engine.time;
    const ranks = () => ly.dead.every((d) => !d.member?.alive);
    await waitFor(() => (ranks() && ly.pairs >= FIGHT.pairs) || engine.time - t0 > FIGHT.maxT);
    for (const d of ly.dead) if (d.member?.alive) { d.member.lightHit('love', d.member.pos.clone()); d.member.lightHit('will', d.member.pos.clone()); }
    floor();
    this.takeControl();
    hud.show(false); hud.tutorial(null);
  },

  // ---- 6. Her own two lights: his green held on her, Atrocitus's red with it, her black back at him
  async lyHold(ly) {
    const { director, audio, player, powers, engine, input, hud, ui } = this, l = ly.laira, a = ly.atro, fc = ly.fc;
    if (!l) return;
    ly.held = true;
    // (everyone out of the battle: ours set down along the spit, her held out of it over the blood before him)
    const m = ly.lairaM;
    if (m) { fc.drop(m); l.member = null; }
    l.holder.add(l.rig.root);
    l.rig.root.position.set(0, -l.hips, 0);
    l.rig.root.rotation.set(0, 0, 0);
    const u = l.rig.u;
    if (u?.uDissolveOn) { u.uDissolveOn.value = 0; u.uDissolve.value = 0; }
    l.rig.root.visible = true;
    l.holder.visible = true;
    for (const c of [ly.sin, ly.carol, ly.indigo, ...ly.squad]) if (c?.member) this.kpBack(ly, c, null);
    this.kpBackAtro(ly, a);
    for (const n of ly.redAllies) if (n.alive) { n.mind = null; n.mode = 'hold'; }
    await ui.fade(1, 0.4);
    const at = spit(6.2, 0.4), her = spit(11.0, -0.2).add(V(0, 2.1, 0));
    player.place(at, yawTo(at, her));
    await this.touchDownAt(at, yawTo(at, her), null);
    player.place(at, yawTo(at, her));
    l.place(her, yawTo(her, at));
    l.anim.play(still(makePose({ sx: 0.2, cx: 0.1, kL: 0.22, kR: 0.18, aR: [-0.3, -0.3, 0.9], eR: 0.3 }), 0.3), 0.2);
    l.anim.lookAt(this.headOf(player.rig), 0.6);
    const atAt = spit(9.4, -3.4).add(V(0, 2.2, 0));
    if (a) { a.place(atAt, yawTo(atAt, her)); a.anim.play(still(POSES.hover, 0.4), 0); a.anim.lookAt(() => l.head(), 0.6); }
    // (Sinestro and Carol up over the blood either side of her, Indigo-1 by him; Kilowog and his two back along the spit, out
    // of the camera's way: his shoulder filled a third of the frame)
    for (const [c, p, air] of [[ly.sin, spit(8.6, -3.6).add(V(0, 2.2, 0)), true], [ly.carol, spit(8.8, 3.8).add(V(0, 2.6, 0)), true], [ly.indigo, spit(7.4, 2.0), false], [ly.kw, spit(1.2, 1.2), false]]) if (c) { c.place(p, yawTo(p, her)); c.anim.play(air ? still(POSES.hover, 0.4) : c.loco, 0.2); c.anim.lookAt(() => l.head(), 0.6); }
    ly.squad.forEach((c, i) => { if (c && !c.kilowog) { const p = spit(0.4 + i * 0.5, i === 1 ? -1.6 : 1.8); c.place(p, yawTo(p, her)); c.anim.play(c.loco, 0.2); } });
    ly.lit = true;
    director.cut(at.clone().addScaledVector(ALONG, -3.4).addScaledVector(ACROSS, 2.0).add(V(0, 1.8, 0)), her.clone(), 44);
    await ui.fade(0, 0.45);
    this.halClose(1.0);
    await this.say('halLy4');
    if (a) { this.arkClose?.({ rig: a.rig, yaw: a.yaw }, 0.9, 1, 3.2); await this.say('atroLy5'); }
    // his: hold his light on her
    const shoulder = player.shoulder, moveScale = player.moveScale;
    player.shoulder = 0.85;
    player.moveScale = 0;
    player.camYaw = yawTo(at, her) + Math.PI;
    player.camPitch = -Math.atan2(her.y - at.y - 1.6, Math.hypot(her.x - at.x, her.z - at.z));
    Object.assign(powers.enabled, { hud: true, constructs: false, flight: false });
    powers.holster();
    let k = 0, on = false, held = false, wasHeld = false, t = 0;
    powers.reticleOverride = () => ({ valid: on || !held, label: `${Math.round(k * 100)}%` });
    this.giveControl('Hold your light on her');
    hud.tutorial({ kicker: 'Ysmault', n: 1, of: 1, title: 'Red and green', html: '<b>Hold the mouse button</b> and keep your light on her. Her black pulls your aim off her: hold it there.' });
    const cam = engine.camera, fwd = V(0, 0, 0), toR = V(0, 0, 0), aimPt = V(0, 0, 0), from = V(0, 0, 0), reachAt = V(0, 0, 0), pos = V(0, 0, 0);
    const reach = () => { const sh = player.rig.bonePosition('upperArm_R', reachAt); return sh.addScaledVector(_a.subVectors(on ? pos : aimPt, sh).normalize(), 0.6); };
    let told = 0;
    const run = onFrame((dt) => {
      t += dt;
      // (her in the air before him, pulling against it: a slow sway, a jerk now and then, worse the nearer she is to gone)
      const jerk = Math.sin(t * 2.7) * Math.sin(t * 0.9 + 1) * (0.6 + 0.8 * k);
      l.holder.position.copy(her).addScaledVector(ACROSS, 1.1 * Math.sin(t * 0.55) + 0.4 * jerk).add(V(0, 0.45 * Math.sin(t * 0.8 + 1.2), 0));
      l.rig.bonePosition('chest', pos);
      held = player.control && input.down('Mouse0');
      const cp = Math.cos(player.camPitch);
      fwd.set(-Math.sin(player.camYaw) * cp, -Math.sin(player.camPitch), -Math.cos(player.camYaw) * cp);
      toR.subVectors(pos, cam.position);
      aimPt.copy(cam.position).addScaledVector(fwd, Math.max(2, toR.dot(fwd)));
      on = held && aimPt.distanceTo(pos) < HOLD.wide;
      if (held) {
        player.camYaw += (Math.sin(t * 1.9) * 0.6 + Math.sin(t * 3.3 + 2) * 0.4) * HOLD.pull * dt;
        player.camPitch += Math.sin(t * 2.1 + 0.5) * 0.14 * dt;
      }
      k = clamp(k + (on ? dt / HOLD.fill : -dt * HOLD.leak), 0, 1);
      if (held !== wasHeld) { wasHeld = held; player.animator.reach('R', held ? reach : null, { rate: 5 }); if (held) audio.constructForm?.(0.5); }
      if (held) { this.ring.getWorldPosition(from); ly.green.set(from, on ? pos : aimPt, 0.95); } else ly.green.set(null);
      // (Atrocitus's stream on her with it while his green is; her black back at Hal from her ring)
      if (a && on) ly.red.set(a.rig.bonePosition('head', V(0, 0, 0)).add(V(Math.sin(a.yaw) * 0.25, -0.12, Math.cos(a.yaw) * 0.25)), pos, 0.85);
      else ly.red.set(null);
      a && (a.yaw = yawTo(a.holder.position, l.holder.position), a.holder.rotation.set(0, a.yaw, 0));
      ly.black.set(l.ring.getWorldPosition(V(0, 0, 0)), player.rig.bonePosition('chest', V(0, 0, 0)), 0.55 + 0.3 * Math.sin(t * 9));
      if (on && Math.random() < 0.6) ly.motes.emit(2, (q, v) => { q[0] = pos.x; q[1] = pos.y; q[2] = pos.z; v[0] = (Math.random() - 0.5) * 3; v[1] = Math.random() * 2; v[2] = (Math.random() - 0.5) * 3; }, { life: 0.5, size: [0.05, 0], color: [[1.3, 0.6, 0.4, 1], [0.5, 0.2, 0.1, 0]] });
      hud.towers([{ name: 'Red and green', integrity: k, wreckers: held && !on ? 1 : 0, down: false }]);
      if (told === 0 && k > 0.35) { told = 1; this.sgLine('lairaLy5', l.rig); }
      if (told === 1 && k > 0.7) { told = 2; this.sgLine('atroLy6', null); }
    });
    await waitFor(() => k >= 1);
    run();
    hud.towers(null); hud.tutorial(null);
    powers.reticleOverride = null;
    player.animator.reach('R', null, { rate: 4 });
    player.shoulder = shoulder; player.moveScale = moveScale;
    this.takeControl();
    hud.show(false);
    for (const b of [ly.green, ly.red, ly.black]) b.set(null);
    // ---- the black off her: her ring torn off and up, her voice her own for a word, and down: Kilowog catches her
    const g = engine.gradeUniforms;
    g.uFlash.value = 0.5; tween(0.8, (kk) => (g.uFlash.value = 0.5 * (1 - kk)), ease.out);
    audio.impact?.(1.2);
    audio.shatter?.();
    const rp = l.ring.getWorldPosition(V(0, 0, 0)), ring = l.ring;
    ring.removeFromParent(); ly.z.scene.add(ring); ring.position.copy(rp);
    tween(1.6, (kk) => { ring.position.copy(rp).add(V(0, 24 * kk * kk, 0)); ring.rotation.y += 0.25; }, ease.linear).then(() => (ring.visible = false)).catch(console.warn);
    ly.ash.emit(60, (q, v) => { q[0] = rp.x + (Math.random() - 0.5) * 0.8; q[1] = rp.y + (Math.random() - 0.5) * 1.2; q[2] = rp.z + (Math.random() - 0.5) * 0.8; v[0] = (Math.random() - 0.5) * 2; v[1] = Math.random() * 2; v[2] = (Math.random() - 0.5) * 2; }, { life: 1.4, size: [0.25, 0.9], color: [[0.04, 0.03, 0.05, 0.85], [0.01, 0.01, 0.01, 0]] });
    tween(1.0, (kk) => l.rig.setDead(1 - kk * 0.6), ease.inOut).catch(console.warn);
    ly.dead_ = false;
    director.cut(l.holder.position.clone().addScaledVector(ACROSS, 2.0).addScaledVector(ALONG, -1.6).add(V(0, 0.2, 0)), l.head().clone(), 36);
    l.anim.play(still(makePose({ sx: 0.15, cx: 0.2, nx: 0.3, aL: [0.2, -1.1, 0.2], aR: [-0.2, -1.1, 0.2], kL: 0.3, kR: 0.25 }), 0.2), 0.3);
    await this.say('lairaLy6');
    // (down, limp, into Kilowog's arms on the spit)
    ly.lit = false;
    await this.lyCatch(ly, at);
    void input; void ui;
  },

  // Kilowog catches her (the user, 2026-12-11: the catch "looks very odd": she was a board tweened to a point before him,
  // turning as it went, his arms out in a pose that never touched her). Down out of the air, limp, tipping back as she
  // falls; he steps in under her and his arms come up under her by IK, his right under her back, his left under her knees;
  // he gives at the knees with her weight, her head and her free arm swinging; then he holds her there, her head back over
  // his arm (`ly.carry`: placed off his chest each frame, until the chapter's end puts her down)
  async lyCatch(ly, halAt) {
    const { director, audio } = this, l = ly.laira, kw = ly.kw;
    const p0 = l.holder.position.clone();
    const dAlong = (p0.x - SPIT_ROOT.x) * ALONG.x + (p0.z - SPIT_ROOT.z) * ALONG.z, dAcross = (p0.x - SPIT_ROOT.x) * ACROSS.x + (p0.z - SPIT_ROOT.z) * ACROSS.z;
    const at = spit(dAlong - 0.6, clamp(dAcross, -1.3, 1.3)), yaw = yawTo(at, halAt);
    const f = V(Math.sin(yaw), 0, Math.cos(yaw)), left = V(f.z, 0, -f.x);
    const herYaw = Math.atan2(left.x, left.z), TILT = 0.95; // (her front up and to his left, her head on his right)
    // (and turned a little about her spine toward his front, where the camera is: lying flat across him, her face was to the sky)
    const TWIST = 0.45, q0 = l.holder.quaternion.clone(), _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _qc = new THREE.Quaternion();
    const lieQ = (pitch) => _qa.setFromAxisAngle(V(0, 1, 0), herYaw).multiply(_qb.setFromAxisAngle(V(1, 0, 0), pitch)).multiply(_qc.setFromAxisAngle(V(0, 1, 0), TWIST));
    // (her body across his arms: hips a little to his left of the middle, her back on his right forearm, her knees over his left)
    // (lying back, her body's forward is up: her near arm down along her side and over her belly, the free one hanging down
    // behind her, her head back a little over his arm)
    const CRADLE = makePose({ sx: 0.12, cx: 0.06, nx: -0.3, kx: -0.12, aL: [0.3, -0.6, -0.78], eL: 0.18, aR: [0.22, -0.9, 0.3], eR: 0.95, lLx: -0.78, lRx: -0.72, kL: 1.5, kR: 1.4, lLz: 0.03, lRz: -0.05, fL: 0.45, fR: 0.4 });
    // (falling: her arms trailing up from her, her knees loose)
    const FALL = makePose({ sx: -0.06, cx: -0.08, nx: -0.2, aL: [0.5, 0.3, -0.25], eL: 0.5, aR: [-0.5, 0.3, -0.25], eR: 0.5, lLx: -0.35, kL: 0.6, lRx: -0.25, kR: 0.5, fL: 0.5, fR: 0.5 });
    let swing = 0, swingT = 0;
    l.anim.lookAt(null);
    l.anim.play((out, t) => {
      // her free (left) arm and her head swinging after the catch, and settling
      copyPose(out, l.cradled ? CRADLE : FALL);
      if (l.cradled) {
        const sw = swing * Math.exp(-swingT * 2.6) * Math.sin(swingT * 7.5);
        out.aL[2] += 0.32 * sw; out.aL[1] += 0.1 * sw; out.nx += 0.12 * sw; out.kx += 0.06 * sw;
        out.cx += 0.012 * Math.sin(t * 1.3); // (breathing, barely)
      }
      return out;
    }, 0.25);
    // where his arms hold her, off his chest
    const C = V(0, 0, 0), H = V(0, 0, 0);
    // (her hips at the height of his forearms, held up before his chest: at his belt she read as dropped)
    const holdAt = (out) => kw.rig.bonePosition('chest', out).addScaledVector(f, 0.52).add(V(0, -0.2, 0)).addScaledVector(left, 0.1);
    // ---- him: a step back from under her, then in as she comes, his arms up
    const k0 = at.clone().addScaledVector(f, -0.7);
    kw.mode = 'script';
    kw.place(k0, yaw);
    kw.body?.stance?.(null);
    kw.body?.hold?.('L', true); kw.body?.hold?.('R', true);
    kw.anim.play(still(makePose({ sx: 0.06, cx: 0.04, nx: 0.25, kL: 0.12, kR: 0.12, aL: [0.3, -0.6, 0.6], eL: 0.9, aR: [-0.3, -0.6, 0.6], eR: 0.9 }), 0.4), 0.3);
    kw.anim.lookAt(() => l.head(), 0.7);
    let dip = 0, dipV = 0;
    const knees = (k) => kw.anim.play(still(makePose({ hy: -0.16 * k, sx: 0.1 + 0.06 * k, cx: 0.04, nx: 0.35, kL: 0.12 + 0.42 * k, kR: 0.12 + 0.42 * k, lLx: -0.2 * k, lRx: -0.2 * k, aL: [0.3, -0.6, 0.6], eL: 0.9, aR: [-0.3, -0.6, 0.6], eR: 0.9 }), 0.4), 0.12);
    // his hands on her: the right under her back below her shoulder blades, the left under her knees
    const backAt = V(0, 0, 0), kneeAt = V(0, 0, 0), _k = V(0, 0, 0);
    const handR = () => l.rig.bonePosition('chest', backAt).add(V(0, -0.15, 0)).addScaledVector(f, -0.04);
    const handL = () => l.rig.bonePosition('shin_L', kneeAt).add(l.rig.bonePosition('shin_R', _k)).multiplyScalar(0.5).add(V(0, -0.09, 0));
    // ---- the shots: low from before him and to his left as she comes down (from across the spit his back hid her), then
    // closer on the two of them
    const w = ly.z.physics.world, mid0 = at.clone().add(V(0, 1.7, 0)).lerp(p0, 0.3), body = at.clone().add(V(0, 1.5, 0));
    const from = (d, s, y) => at.clone().addScaledVector(f, d).addScaledVector(left, s).add(V(0, y, 0));
    director.cut(this.blShot([from(3.6, -2.6, 0.9), from(4.4, -1.4, 1.1), from(3.6, 2.6, 0.9), from(4.4, 1.4, 1.1), from(3.0, -0.8, 0.8)], [mid0, body], w), mid0, 42);
    await wait(0.15);
    // ---- the fall: under gravity from where she hung, tipping back as she goes; his step in under her
    const T = clamp(Math.sqrt(Math.max(0.4, p0.y - at.y - 1.2) * 2 / 9.8), 0.55, 0.95);
    tween(T * 0.8, (k) => kw.place(k0.clone().lerp(at, ease.inOut(k)), yaw), ease.linear).catch(console.warn);
    wait(T * 0.45).then(() => {
      kw.anim.reach('R', handR, { pole: V(-0.8, -0.7, -0.2), rate: 7 });
      kw.anim.reach('L', handL, { pole: V(0.8, -0.7, -0.2), rate: 7 });
    }).catch(console.warn);
    await tween(T, (k) => {
      holdAt(C);
      // (across: eased; down: falling, faster as it goes)
      H.lerpVectors(p0, C, ease.inOut(k)).setY(p0.y + (C.y - p0.y) * k * k);
      l.holder.position.copy(H);
      l.holder.quaternion.copy(q0).slerp(lieQ(-TILT), ease.inOut(Math.min(1, k * 1.15)));
    }, ease.linear);
    // ---- in his arms: his knees give with her weight, her head and arm swing on
    l.cradled = true;
    swing = 1; swingT = 0;
    dipV = -1.6;
    audio.impact?.(0.45);
    knees(1);
    wait(0.35).then(() => knees(0.25)).catch(console.warn);
    let tt = 0;
    ly.carry?.();
    ly.carry = onFrame((dt) => {
      tt += dt;
      swingT += dt;
      // (a spring for the dip: down with her weight, and back)
      dipV += (-dip * 60 - dipV * 9) * dt;
      dip += dipV * dt;
      holdAt(C).add(V(0, Math.min(0, dip) * 0.12, 0));
      l.holder.position.copy(C);
      l.holder.quaternion.copy(lieQ(-TILT + 0.04 * Math.sin(tt * 1.1)));
    });
    await wait(0.9);
    kw.anim.lookAt(() => l.head(), 0.95);
    // ---- closer: her face in his arms, his head bowed over her
    const face = l.head().clone(), mid = face.clone().lerp(kw.head(), 0.4);
    const near = (d, s, y) => mid.clone().addScaledVector(f, d).addScaledVector(left, s).add(V(0, y, 0));
    director.cut(this.blShot([near(2.0, 0.6, -0.2), near(2.0, -0.6, -0.2), near(1.6, 0.9, 0)], [face, mid], w), mid, 34);
    await wait(1.4);
  },

  // ---- 7. Kilowog with her; Atrocitus's word, and Sinestro's; Indigo-1 showing them where next
  async lyEnd(ly) {
    const { ui, director, player } = this, kw = ly.kw, a = ly.atro, s = ly.sin, ig = ly.indigo;
    // (Atrocitus down onto the spit beside them, out of the air his stream was in)
    if (a) { const p = spit(8.6, -1.7); a.place(p, yawTo(p, player.position)); a.anim.play(still(POSES.stand, 0.3), 0.3); }
    if (kw) { this.qwClose(kw, 1.0, 1); await this.lySay(kw, 'kwLy5'); }
    if (a) {
      a.anim.lookAt(() => kw?.head() ?? player.rig.bonePosition('head', V(0, 0, 0)), 0.6);
      this.arkClose?.({ rig: a.rig, yaw: a.yaw }, 1.0, -1, 3.4);
      await this.say('atroLy7');
      player.lookAt(() => a.rig.bonePosition('head', V(0, 0, 0)), 0.6);
      this.halClose(1.0);
      await this.say('halLy5');
      a.anim.lookAt(this.headOf(player.rig), 0.6);
      this.arkClose?.({ rig: a.rig, yaw: a.yaw }, 1.0, 1, 3.0);
      await this.say('atroLy8');
      // what they did: his telling, as it happened (story/Past.js; the user's rework, 2026-12-11)
      this.halClose(1.0);
      await this.say('halFb1');
      this.arkClose?.({ rig: a.rig, yaw: a.yaw }, 1.0, -1, 3.2);
      await this.say('atroFb1');
      await this.fbTell(() => { this.arkClose?.({ rig: a.rig, yaw: a.yaw }, 0.05, 1, 3.0); });
      await this.say('atroFb8');
      this.halClose(1.0);
      await this.say('halFb2');
      this.arkClose?.({ rig: a.rig, yaw: a.yaw }, 1.0, 1, 3.0);
      await this.say('atroLy10');
      await this.say('atroLy9');
    }
    if (s) { s.anim.lookAt(() => a?.rig.bonePosition('head', V(0, 0, 0)) ?? s.head(), 0.6); this.qwClose(s, 1.0, -1); await this.lySay(s, 'sinLy3'); }
    if (kw) { kw.anim.lookAt(this.headOf(player.rig), 0.6); this.qwClose(kw, 1.0, -1); await this.lySay(kw, 'kwLy6'); }
    if (ig) {
      player.lookAt(() => ig.head(), 0.6);
      this.mpOver(player.rig, ig.rig, 1);
      await this.lySay(ig, 'igLy1');
      await this.ringSay('ringLy5');
      this.halClose(1.0);
      await this.say('halLy6');
    }
    // her flash, the four of them in it
    const halAt = player.position.clone();
    director.cut(halAt.clone().addScaledVector(ACROSS, 6).addScaledVector(ALONG, -3).add(V(0, 2.2, 0)), halAt.clone().add(V(0, 1.1, 0)), 46);
    await wait(0.5);
    await this.mpBlink(ly, halAt.clone(), false, [s, ly.carol, player.rig]);
    for (const f of [s, ly.carol, ig]) if (f) f.holder.visible = false;
    player.object.visible = false;
    await wait(0.8);
    await ui.fade(1, 1.6);
    player.object.visible = true;
    ly.carry?.(); ly.carry = null;
    if (kw) { kw.anim.reach('L', null); kw.anim.reach('R', null); kw.body?.hold?.('L', false); kw.body?.hold?.('R', false); }
    ly.marks?.();
    this.lyActive = false;
    this.ambience();
    // (on to Odym, played on: story/Walker.js, behind its own loading screen)
  },
};
void flight; void rageLight;
