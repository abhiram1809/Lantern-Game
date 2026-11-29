import * as THREE from 'three';
import { wait, waitFor, tween, ease, onFrame, clamp } from '../engine/Time.js';
import { RAPIER } from '../engine/Physics.js';
import { FearCorps } from '../enemies/FearCorps.js';
import { Sinestro } from '../enemies/Sinestro.js';
import { sapFlight } from '../enemies/StarSapphire.js';
import { createRing, createKilowog, createKatma, createAmonSur, createSinestroCorpsman, yellowLantern, amonYellowEyes, amonFrame } from '../characters/Characters.js';
import { loadPeople, createPerson } from '../characters/People.js';
import { still, makePose, POSES } from '../characters/Poses.js';
import { Animator } from '../characters/Rig.js';
import { fearRing, HANGAR_MOUTH } from './Exile.js';
import { constructMesh, fearLight, fistGeometry, CONSTRUCTS } from '../powers/Constructs.js';
import { Fire } from '../fx/Particles.js';
import { SkyWar } from '../fx/SkyWar.js';
import { createShaft } from '../fx/GreenLight.js';
import { loadProps } from '../props/Props.js';
import { FERRIS_PROPS, LOT, coastX, loadCity } from '../scenes/Ferris.js';
import { WATER_Y } from '../city/Terrain.js';
import { BRIDGE, DOWNTOWN_CORE } from '../city/Layout.js';
import { streetSegments } from '../city/Plan.js';
import { voyage } from './Voyage.js';

// Part Eight, chapter eight: the invasion of Coast City (`invasion`), mixed into the part's story (story/Fear.js). (The
// comics': the Sinestro Corps War ends in Coast City, the Corps over it in the night, the Lanterns come after it. Ours:
// the staging over the new map, the three emergencies and who holds each, Carol on the pier with her violet light, St.
// Mary's sealed in a construct its makers feed, the bridge's towers chained, Amon Sur at Ferris in his first fight with
// the yellow ring, and Sinestro's light standing over Civic Plaza for the next.)
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const yawTo = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
// over the sea west of the city (Part Seven's way home); the pier's head (Sapphire.js: its deck 4.2 m up); St. Mary's
// emergency room on Hal's second block (HalsBlock.js: the east side, its south end at -321, the ER's door 36 m along);
// the bridge's towers (Bridge.js: 112 m, the deck about 18 m up at them); the apron at Ferris; downtown's heart
const SEA = V(-2140, 70, LOT.z + 364);
const DECK = 4.2, PIER = V(-1470.5, DECK, LOT.z + 352.4);
const ER = V(17.9, 0, LOT.z - 285);
const TOWERS = BRIDGE.towers.map((z) => V(BRIDGE.x, 0, LOT.z + z));
// (Ferris: the open ground north of the apron, between its planes and the runway, the burning hangar behind Amon)
const APRON = V(-12, 0, -92), AMON_AT = V(-10, 11, -66);
const CIVIC = V(DOWNTOWN_CORE.x, 0, LOT.z + DOWNTOWN_CORE.z);
// the rifts over the city the Corps came through, high (big enough to read from across the bay)
const SKY_RIFTS = [V(-900, 300, LOT.z + 700), V(-260, 340, LOT.z + 160), V(-1250, 280, LOT.z + 1500), V(220, 320, LOT.z - 900), V(-500, 380, LOT.z + 2300)];
// the street's fires (Hal's boulevard at x 6 to 10; the rest picked off the city's streets: invFires) and the construct
// driven into the boulevard
const FIRES = [V(9, 0, LOT.z - 120), V(-4, 0, LOT.z - 260), V(16, 0, LOT.z - 470), V(-14, 0, LOT.z - 610)];
const FIST_AT = V(7, 0, LOT.z - 175);
const COWER = makePose({ hy: -0.55, sx: 0.55, cx: 0.3, nx: 0.35, kx: 0.25, aL: [0.35, 0.55, 0.6], eL: 1.9, aR: [-0.35, 0.55, 0.6], eR: 1.9, lLx: -1.4, kL: 1.9, lRx: -1.3, kR: 2.0, fL: -0.4, fR: -0.4 });
const _a = V(0, 0, 0), _h = V(0, 0, 0);

// A light that moves with its owner (a boss's at his ring hand) lit through the city's lamp pool (city/Lamps.js): its
// own kept out of the scene's count (hidden: three.js leaves an invisible light out), a marker following it instead.
export function poolLight(f, light) {
  light.visible = false;
  const mk = new THREE.Object3D();
  f.scene.add(mk);
  const src = f.lamps.add(mk, { color: light.color, power: 0, reach: light.distance || 5 });
  src.from = { visible: true, get intensity() { return light.intensity; } };
  f.updaters.push(() => mk.position.copy(light.position));
  return src;
}

export const InvasionChapter = {
  // ---- the set: the city at night with the Corps over it; ours at their posts; the three; Amon at Ferris
  async buildInvasion(stage) {
    stage('props', 0);
    await loadCity(FERRIS_PROPS, (k) => stage('props', k));
    stage('city', 0);
    if (!this.ferrisScene?.city || !this.pierReady) { await this.setupFerrisAsync(); await this.prepPier(); }
    stage('city', 0.8);
    this.invFor();
    await this.invPeople();
    stage('city', 1);
    await this.warmUp(this.ferrisScene.scene, null, [this.ferrisScene.scene], (k) => stage('shaders', k), { near: PIER, radius: 400 });
  },

  invFor() {
    if (this.inv) return this.inv;
    const f = this.ferrisScene, ch = this.assets.characters, { powers, player, audio, director, engine } = this;
    // (the city's ground to stand on: its streets have no colliders of their own, and a Hal who came down on one fell
    // through it)
    f.roadGround?.();
    const fc = new FearCorps({ scene: f.scene, physics: f.physics, powers, player, audio, director, engine, centre: V(-700, 0, LOT.z), radius: 4500, floor: 5, away: V(-400, 500, LOT.z + 1800), towers: [] });
    const ring = (rig, fear = false) => { const r = createRing(); if (fear) fearRing(r); this.attachRing(r, rig); return r; };
    // ours: Kilowog and Katma (made for Earth; the Oa ones stay there), and Carol in her violet light
    const ally = (rig, kind, damage, opts = {}) => { const m = fc.add({ rig, ring: opts.ring ?? ring(rig), side: 'will', kind, damage, at: V(0, -200, 0), ...opts }); m.mode = 'hold'; m.holder.visible = false; return m; };
    const kw = ally(createKilowog(ch.kilowog), 'kilowog', 7);
    const kt = ally(createKatma(ch.katma, { uniform: true }), 'katma', 6);
    // the Sinestro Corps' figures, kept for the city's fights (the beaten go back to the pool)
    const pool = [];
    for (let i = 0; i < 8; i++) {
      const rig = createSinestroCorpsman(ch.abin, { seed: 300 + i * 17 });
      rig.ring = ring(rig, true);
      rig.root.visible = false;
      f.scene.add(rig.root);
      pool.push(rig);
    }
    fc.onGone = (m) => { if (m.side !== 'fear') return; const u = m.rig.u; u.uDissolveOn.value = 0; u.uDissolve.value = 0; m.rig.root.visible = false; f.scene.add(m.rig.root); pool.push(m.rig); };
    // Amon Sur, as he fights: Sinestro's way in the air (enemies/Sinestro.js), his own face, the yellow ring
    const amonRig = createAmonSur(ch.abin);
    yellowLantern(amonRig, 1);
    amonYellowEyes(amonRig, 1);
    const amonRing = createRing();
    fearRing(amonRing);
    const amon = new Sinestro({ scene: f.scene, physics: f.physics, powers, player, audio, director, mocap: this.mocap, abin: ch.abin, ring: amonRing, attachRing: (r, rig) => this.attachRing(r, rig), arena: 46, blocks: [], health: 380, yieldAt: 0.3, centre: APRON, rig: amonRig, harm: 0.75 }); // (his first fight with it: less sure than his teacher)
    amon.turnYellow();
    poolLight(f, amon.light);
    amon.place(V(0, -300, 0), 0);
    amon.object.visible = false;
    // St. Mary's dome: a shell of yellow light over the emergency room's door, fed by two of them on chains
    const dome = this.invDome(f);
    // the street: fires, and a fist of yellow light driven into the boulevard
    const fires = this.invFires(f);
    // the Corps over the city: both of them, wheeling (fx/SkyWar.js), with the fires' glows seen from far off
    const war = new SkyWar({ centre: V(-450, 0, LOT.z + 700), spread: 1500 });
    war.setGlows(fires.map((fire) => fire.position));
    f.scene.add(war.group);
    let lastBoom = 0;
    war.onFlash = (p) => {
      // (the nearer ones heard, late by their distance)
      const d = p.distanceTo(engine.camera.position), t = engine.time;
      if (d > 1400 || t - lastBoom < 1.2) return;
      lastBoom = t;
      wait(d / 343).then(() => this.invActive && audio.thunder(0.05 + 0.2 * (1 - d / 1400)));
    };
    const fist = fearLight(constructMesh(fistGeometry().scale(6, 6, 6), { uPattern: 1, uScale: 0.35, outline: 0.06 }));
    fist.position.copy(FIST_AT).add(V(0, 3.2, 0));
    fist.rotation.set(Math.PI * 0.55, 0.3, 0);
    fist.visible = false;
    f.scene.add(fist);
    // Sinestro's light over Civic Plaza, for the end
    const pillar = createShaft({ from: CIVIC.clone().add(V(0, 600, 0)), to: CIVIC.clone().add(V(0, 40, 0)), radiusFrom: 22, radiusTo: 9, color: new THREE.Color(2.2, 1.5, 0.25) });
    pillar.userData.uniforms.uOpacity.value = 0;
    pillar.visible = false;
    f.scene.add(pillar);
    f.updaters.push((dt, t) => {
      if (!this.invActive) return;
      fc.update(dt, t);
      // (the fires near the camera drawn and lit, the rest seen as their glows: SkyWar)
      const cam = engine.camera.position;
      for (const fire of fires) {
        const near = fire.intensity > 0 && fire.position.distanceToSquared(cam) < 650 * 650;
        fire.group.visible = near;
        if (!near) continue;
        fire.update(dt, t, engine.camera, engine.renderer);
        fire.light.intensity = fire.intensity * (fire.power ?? 14) * (0.85 + 0.15 * Math.sin(t * 11 + fire.position.x));
      }
      war.update(dt, engine.camera, engine.renderer);
      fist.userData.set('uTime', engine.time);
      dome.update(dt, t);
      if (amon.object.visible) amonFrame(amonRig, engine.camera);
      if (pillar.visible) pillar.userData.uniforms.uTime.value += dt;
    });
    f.updaters.push((dt, t) => amon.update(dt, t));
    this.inv = { f, fc, kw, kt, pool, amon, amonRig, dome, fires, war, fist, pillar, people: [], rifts: [], done: new Set() };
    return this.inv;
  },

  // The city's fires: Hal's boulevard's, and a score more on streets over the city (one at a street's middle, none
  // within 160 m of another, from the shore to the hills). Their lights go to the city's lamp pool (city/Lamps.js),
  // which lights the four nearest the camera: a point light more in the scene recompiles every material.
  invFires(f) {
    const picks = [...FIRES];
    let s = 91;
    const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
    const segs = streetSegments().map((g) => (g.ns ? V(g.x, 0, LOT.z + (g.z0 + g.z1) / 2) : V((g.x0 + g.x1) / 2, 0, LOT.z + g.z))).filter((p) => Math.hypot(p.x + 450, p.z - LOT.z - 700) < 1500);
    for (let i = segs.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [segs[i], segs[j]] = [segs[j], segs[i]]; }
    for (const p of segs) { if (picks.length >= 24) break; if (picks.every((q) => q.distanceTo(p) > 160) && !f.waterAt(p.x, p.z)) picks.push(p); }
    return picks.map((p, i) => {
      p.y = f.groundAt(p.x, p.z);
      const big = i % 3 === 0;
      const fire = new Fire(p, { radius: big ? 2.4 : 1.6, rate: big ? 80 : 60, height: big ? 6 : 4, embers: true });
      fire.intensity = 0;
      fire.power = big ? 22 : 14;
      fire.light.intensity = 0;
      fire.light.distance = big ? 30 : 22;
      f.scene.add(fire.group);
      f.lamps.adopt(fire.light);
      return fire;
    });
  },

  // The night of the invasion over the city's own night (Ferris.night()): the sky's foot gone amber over the fires,
  // the clouds lit from under by them, the haze warm, and a little more light on the faces in it.
  invNight() {
    const f = this.inv.f, s = f.scene, u = f.sky.userData.uniforms;
    u.uHorizon.value.set(0x4a301c);
    u.uBottom.value.set(0x120c08);
    u.uCloudColor.value.set(0x1c130c);
    u.uCloudLit.value.set(0xc08a3c);
    u.uTop.value.set(0x07080e);
    s.fog.color.set(0x2a1e14);
    f.fogBase.copy(s.fog.color);
    f.hemi.color.set(0x8a7a5c);
    f.hemi.groundColor.set(0x3a2618);
    f.hemi.intensity = 0.72;
    s.userData.exposure = 1.12;
  },

  // the dome: its light, a target for Hal's blows (the hook finds it by its place and size), and the post its keepers
  // chain (FearCorps: a `held` tower, fed, not pulled down)
  invDome(f) {
    const R = 8.5, at = ER.clone().add(V(-4.5, 0, 0));
    const mesh = fearLight(constructMesh(new THREE.SphereGeometry(R, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), { uPattern: 1, uScale: 0.4, outline: 0.03 }));
    mesh.position.copy(at);
    mesh.visible = false;
    f.scene.add(mesh);
    const MAX = 320;
    const dome = {
      name: 'St. Mary’s', x: at.x, z: at.z, top: R * 0.55, w: R / 1.5, col: { r: R * 0.6, top: R + 2 }, held: true, integrity: 1, wreckers: 0, down: false,
      centre: at.clone(), mesh, broken: false,
      anchor(k, a, out = V(0, 0, 0)) { const el = 0.5 + 0.5 * k; return out.set(at.x + Math.sin(a) * R * Math.cos(el), R * Math.sin(el), at.z + Math.cos(a) * R * Math.cos(el)); },
      tg: { position: at.clone().add(V(0, 4, 0)), radius: R, health: MAX, maxHealth: MAX, alive: true, hit: (amount, point) => dome.hit(amount, point) },
      hit(amount, point) {
        if (dome.broken) return 0;
        // (fed by its chains it takes a blow as glass takes rain; unfed, it breaks)
        const d = amount * (dome.wreckers > 0 ? 0.2 : 1);
        dome.tg.health -= d;
        dome.flash = 0.25;
        this.onHit?.(point);
        if (dome.tg.health <= 0) dome.shatter();
        return d;
      },
      // (solid while it stands: he can't fly in under it, nor the camera; a ball, its lower half in the ground)
      solid(on) {
        if (on && !dome.body) dome.body = f.physics.fixedCollider(RAPIER.ColliderDesc.ball(R), at);
        else if (!on && dome.body) { f.physics.world.removeRigidBody(dome.body); dome.body = null; }
      },
      shatter: () => { dome.broken = true; dome.tg.alive = false; dome.solid(false); dome.onBroken?.(); },
      update(dt) {
        if (!mesh.visible) return;
        mesh.userData.set('uTime', performance.now() / 1000);
        dome.flash = Math.max(0, (dome.flash ?? 0) - dt);
        if (!dome.broken) {
          if (dome.wreckers > 0) dome.tg.health = Math.min(MAX, dome.tg.health + 22 * dt);
          const k = dome.tg.health / MAX;
          mesh.userData.set('uForm', 0.55 + 0.45 * k + dome.flash * 0.4);
        }
      },
    };
    return dome;
  },

  // people on the pier's head, keeping down behind Carol (Rocketbox's, as the city's are)
  async invPeople() {
    const inv = this.inv;
    if (inv.peopleMade) return;
    inv.peopleMade = true;
    const ids = ['male-adult-21', 'female-adult-13', 'male-adult-07', 'female-adult-15'];
    const gls = await loadPeople(ids).catch(() => []);
    const f = this.ferrisScene, spots = [V(-1478, DECK, LOT.z + 356), V(-1480, DECK, LOT.z + 352.5), V(-1477, DECK, LOT.z + 349), V(-1482.5, DECK, LOT.z + 355)];
    gls.forEach((gl, i) => {
      if (!gl) return;
      const person = createPerson(gl, { seed: 40 + i * 9 }), rig = person.rig;
      rig.root.position.copy(spots[i]);
      rig.root.rotation.y = yawTo(spots[i], PIER.clone().add(V(20, 0, 0))) + Math.PI;
      rig.root.visible = false;
      f.scene.add(rig.root);
      const anim = new Animator(rig);
      anim.play(still(COWER, 0.6), 0);
      anim.feet.ground = () => DECK;
      f.updaters.push((dt) => { if (rig.root.visible) anim.update(dt); });
      inv.people.push({ rig, anim });
    });
  },

  // one of theirs out of the sky (a figure from the pool)
  invSpawn(kind, post, at) {
    const inv = this.inv, rig = inv.pool.pop() ?? (() => { const r = createSinestroCorpsman(this.assets.characters.abin, { seed: 500 + Math.floor(Math.random() * 900) }); r.ring = (() => { const g = createRing(); fearRing(g); this.attachRing(g, r); return g; })(); return r; })();
    rig.root.visible = true;
    const m = inv.fc.add({ rig, ring: rig.ring, side: 'fear', kind, tower: post, at: at.clone().add(_a.set((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 14)) });
    if (kind === 'fighter') m.state = 'fight';
    return m;
  },

  // ---- the chapter
  async invasion() {
    const { ui } = this;
    this.takeControl();
    ui.objective(null);
    ui.clock(this.save.info('invasion').clock);
    const fromOa = this.current === this.oa;
    if (!this.inv) {
      ui.loadStart('Part Eight · Coast City', [['props', 'Loading Coast City', 3], ['city', 'Building the city', 4], ['shaders', 'Getting the light right', 3]]);
      await this.buildInvasion((k, x) => ui.loadStage(k, x));
    }
    ui.loadEnd?.();
    // (to Earth with the two of them: from Oa's crown when it's played on, through the transit alone from here)
    await voyage(this, { from: 'oa', to: 'earth', launch: fromOa });
    await this.invArrive();
    await this.invCity();
    await this.invFerris();
    await this.invEnd();
  },

  // The city's state for the night (the invasion's, and the rematch's when it's started from its own checkpoint):
  // night and the war's light over it, the suit and the ring, the powers bound to the city, the fires lit, the fist in
  // the boulevard, the rifts in the sky
  invState() {
    const { ui, audio, player, powers } = this, inv = this.invFor(), f = inv.f;
    this.invActive = true;
    this.sgActive = false;
    this.pierSet('night');
    this.invNight();
    this.pierWheel?.(false);
    this.show(f);
    this.world = 'earth';
    ui.clock('COAST CITY · 1:12 AM');
    this.lanternUp();
    for (const id of ['hammer', 'staff', 'bubble']) this.learn(id, false);
    this.halTaken?.(0);
    this.playerActive = true;
    powers.attach({ scene: f.scene, physics: f.physics, ground: (x, z) => (f.city?.onPier(x, z) ? DECK : f.groundAt?.(x, z) ?? 0), floor: (x, z) => (f.city?.onPier(x, z) ? DECK : 0.6), water: WATER_Y,
      canLand: (x, z) => !!f.city?.onPier(x, z) || (x > coastX(z) + 1 && !f.waterAt?.(x, z)), solid: f.city ? (x, y, z) => f.city.solidAt(x, y, z) : undefined, center: V(-800, 0, LOT.z - 1200), radius: 4200, ceiling: 420 });
    powers.health = powers.maxHealth;
    powers.setCharge(100);
    powers.regen = 2; // (three fights a city apart and Amon after them, no battery on Earth: the ring holds more tonight)
    powers.healDelay = 4; powers.healRate = 8;
    player.boostScale = 3; // (the city's three are kilometres apart)
    this.ambience(audio.wind(0.06), audio.pad([55, 82.4, 110], 0.03, { cutoff: 500 }));
    for (const fire of inv.fires) fire.intensity = 1;
    inv.fist.visible = true;
    inv.war.on = 1;
    // (their lights out of the scene before it's drawn: 300 m up they light nothing, and five more point lights cost
    // every lit pixel in the city)
    if (!inv.rifts.length) inv.rifts = SKY_RIFTS.map((at, i) => { const r = this.openRift(f, at, 80 + (i % 3) * 25, 1.2, { palette: 'antimatter' }); r.open = 1; r.light.removeFromParent(); r.group.lookAt(V(-300, 0, LOT.z + 300)); return r; });
    return inv;
  },

  // the city as they come in over the sea: night, the rifts over it, the fires, the Corps in the sky
  async invArrive() {
    const { director, audio, player } = this, inv = this.invState(), f = inv.f;
    f.focus(PIER);
    // Hal out of the transit over the sea, Kilowog and Katma beside him
    await this.arriveFlying(SEA, Math.PI / 2, V(18, -2, 0));
    this.takeControl();
    const hold = this.sgHold(null, 0);
    player.animator.play(player.flightGen, 0.2);
    player.object.position.copy(SEA);
    player.object.rotation.set(0, Math.PI / 2, 0);
    const kw = inv.kw, kt = inv.kt;
    for (const [m, off] of [[kw, V(-3, 1, -5)], [kt, V(-3, 0.6, 5)]]) {
      m.holder.visible = true;
      m.mode = 'hold';
      m.anim.play(m.flyGen(m.flyState), 0.2);
      m.flyState.k = 0.9;
      m.place(SEA.clone().add(off), Math.PI / 2);
    }
    // in over the water toward the lights, the yellow over them
    const to = V(-1650, 46, LOT.z + 352);
    director.cut(SEA.clone().add(V(-14, 4, -8)), to.clone().add(V(0, 40, 0)), 46);
    const start = SEA.clone();
    const glide = tween(7, (k) => {
      const p = start.clone().lerp(to, ease.inOut(k));
      player.object.position.copy(p);
      kw.place(p.clone().add(V(-3, 1, -5)), Math.PI / 2);
      kt.place(p.clone().add(V(-3, 0.6, 5)), Math.PI / 2);
      director.look.lerp(_a.copy(p).add(V(220, 30, 0)), 0.05);
    }, ease.linear);
    await wait(1.4);
    this.ringSay('ringInv1');
    await wait(2.0);
    director.cut(to.clone().add(V(-6, 2, 9)), to.clone().add(V(400, 60, -200)), 50);
    await this.sayAs(kw.rig, 'kwInv1');
    await glide;
    // held over the sea off the pier: the three of them, the city in front
    const here = to.clone();
    player.object.position.copy(here);
    player.animator.play(still(POSES.hover, 0.6), 0.6);
    for (const m of [kw, kt]) { m.anim.play(still(POSES.hover, 0.6), 0.6); m.flyState.k = 0; }
    kw.place(here.clone().add(V(0, 0.4, -3.2)), Math.PI / 2);
    kt.place(here.clone().add(V(0, 0, 3.0)), Math.PI / 2);
    kw.anim.lookAt(this.headOf(player.rig), 0.5);
    kt.anim.lookAt(this.headOf(player.rig), 0.5);
    player.lookAt(this.headOf(kt.rig), 0.5);
    await this.sgClose(kt, 1.0, 1);
    await this.sayAs(kt.rig, 'katmaInv1');
    player.lookAt(() => _h.copy(PIER).add(V(0, 8, 0)), 0.6);
    director.cut(here.clone().add(V(-3.2, 0.5, 1.6)), here.clone().add(V(0, 1.6, 0)), 36);
    await this.say('halInv1');
    this.audio.ringBlip?.();
    await this.say('ringInv2');
    player.lookAt(this.headOf(kw.rig), 0.6);
    await this.sgClose(null, 1.0, -1);
    await this.say('halInv2');
    await this.sgClose(kw, 0.9, 1);
    await this.sayAs(kw.rig, 'kwInv2');
    player.lookAt(null);
    // they go: Kilowog to the bridge, Katma to the block (out of sight, they're there)
    audio.whoosh(1.6, 0.4);
    for (const m of [kw, kt]) { m.anim.play(m.flyGen(m.flyState), 0.4); m.flyState.k = 1; }
    const kw0 = kw.pos.clone(), kt0 = kt.pos.clone();
    await tween(1.6, (k) => { kw.place(kw0.clone().add(V(40 * k * k, 30 * k * k, -60 * k * k)), yawTo(kw0, TOWERS[0])); kt.place(kt0.clone().add(V(60 * k * k, 25 * k * k, -30 * k * k)), yawTo(kt0, ER)); }, ease.linear);
    for (const m of [kw, kt]) m.holder.visible = false;
    hold.release(V(4, 0, 0));
    player.camYaw = -Math.PI / 2;
    player.camPitch = 0.15;
  },

  // the three, in whatever order he takes them: each starts as he comes near it
  async invCity() {
    const { ui, powers, player } = this, inv = this.inv;
    const sites = [
      { id: 'pier', label: 'The pier: Carol', at: PIER.clone().add(V(0, 6, 0)), near: 160, run: () => this.invPier() },
      { id: 'stmarys', label: 'St. Mary’s', at: ER.clone().add(V(-6, 8, 0)), near: 150, run: () => this.invStMarys() },
      { id: 'bridge', label: 'The Bay Bridge', at: TOWERS[0].clone().lerp(TOWERS[1], 0.5).add(V(0, 40, 0)), near: 330, run: () => this.invBridge() },
    ];
    this.giveControl('Coast City: the pier, St. Mary’s, the Bay Bridge');
    powers.choose(CONSTRUCTS.findIndex((c) => c.id === 'fist'));
    this.hud.tutorial({ kicker: 'Coast City', n: 1, of: 1, title: 'Three emergencies', html: 'The Sinestro Corps is over the whole city. The ring marks where it’s worst: <b>the pier</b>, <b>St. Mary’s</b> and <b>the Bay Bridge</b>. Take them in any order. The ring gives you more tonight: <kbd>Shift</kbd> boosts further, and its charge comes back faster. The <b>gatling</b> reaches what the fist can’t.' });
    wait(12).then(() => this.hud.tutorial(null));
    while (inv.done.size < sites.length) {
      const left = sites.filter((s) => !inv.done.has(s.id));
      // the marker on the nearest still to do, all of them named on the objective
      let site = null;
      await waitFor(() => {
        const near = left.reduce((b, s) => (s.at.distanceTo(player.position) < (b?.at.distanceTo(player.position) ?? 1e9) ? s : b), null);
        powers.markerTarget = { pos: near.at, label: near.label };
        site = left.find((s) => Math.hypot(player.position.x - s.at.x, player.position.z - s.at.z) < s.near) ?? null;
        return !!site;
      });
      powers.markerTarget = null;
      await site.run();
      inv.done.add(site.id);
      powers.health = Math.max(powers.health, powers.maxHealth * 0.6);
      const n = sites.length - inv.done.size;
      if (n === 2) this.ringSay('ringInvP2'); else if (n === 1) this.ringSay('ringInvP1');
      if (n) ui.objective(`Coast City: ${sites.filter((s) => !inv.done.has(s.id)).map((s) => s.label.replace('The pier: Carol', 'the pier')).join(', ')}`);
    }
    ui.objective(null);
  },

  // a fight with one of ours beside him: `post` they keep to, the wave's spawns, the lines; ends when none are left
  async invFight({ post, ally, spawns, barks = [], barkIf = null, until = null }) {
    const { powers } = this, inv = this.inv, fc = inv.fc;
    fc.towers = [post];
    fc.wrecking = true;
    if (ally) {
      ally.tower = post;
      ally.holder.visible = true;
      ally.mode = 'fight';
      ally.anim.play(ally.flyGen(ally.flyState), 0.4);
      ally.place(post.centre.clone().add(V(-6, 6, 4)), 0);
    }
    for (const [kind, after, from] of spawns) { await wait(after); this.invSpawn(kind, kind === 'wrecker' ? post : null, from); }
    let lastBark = 0;
    const barker = onFrame(() => {
      const t = this.engine.time;
      if (t - lastBark < 9 || !barks.length || (barkIf && !barkIf())) return;
      if (this.sgLine(barks[Math.floor(Math.random() * barks.length)], ally?.rig)) lastBark = t;
    });
    await waitFor(() => (until ? until() : fc.alive.length === 0));
    barker();
    if (ally) { ally.mode = 'hold'; ally.anim.play(ally.flyGen(ally.flyState), 0.4); }
    powers.markerTarget = null;
  },

  // ---- the pier: Carol holding it, people down behind her
  async invPier() {
    const inv = this.inv;
    const carol = this.addCarol();
    const sap = this.sapphireOn();
    sap.eyeGlow?.(0.3);
    sap.glowUp?.(1);
    carol.root.visible = true;
    const ring = (this.carolRing ??= this.violetRing());
    ring.removeFromParent();
    this.attachRing(ring, sap);
    this.carolAnim.feet.ground = null;
    // (fighting beside him, flown by the battle: her own animator, run by the scene; her own flight pose)
    inv.carol ??= inv.fc.add({ rig: carol, ring, side: 'will', kind: 'carol', damage: 6, at: PIER.clone().add(V(-6, 10, 2)), anim: this.carolAnim, fly: sapFlight, bolt: 'love' });
    const c = inv.carol;
    for (const p of inv.people) p.rig.root.visible = true;
    const post = { name: 'the pier', x: PIER.x, z: PIER.z, top: DECK + 2, w: 6, col: { r: 2, top: DECK + 4 }, centre: PIER.clone(), anchor: (k, a, out = V(0, 0, 0)) => out.copy(PIER) };
    this.sgLine('carolInv1', carol);
    wait(4).then(() => this.sgLine('carolInv2', carol));
    this.ui.objective('Hold the pier with Carol');
    const sea = PIER.clone().add(V(-120, 30, 0));
    await this.invFight({ post, ally: c, barks: ['carolInvB1', 'carolInvB2'], spawns: [['fighter', 0, sea], ['fighter', 0.4, sea], ['fighter', 0.4, sea], ['fighter', 7, sea.clone().add(V(0, 0, 60))], ['fighter', 0.5, sea.clone().add(V(0, 0, -60))]] });
    await wait(0.8);
    this.sgLast = -99;
    this.sgLine('carolInv3', carol);

  },

  // ---- St. Mary's: the dome over its emergency room, the two feeding it, Katma
  async invStMarys() {
    const inv = this.inv, dome = inv.dome;
    dome.mesh.visible = true;
    dome.mesh.userData.set('uForm', 1);
    dome.solid(true);
    inv.fc.towers = [dome];
    this.powers.addTarget(dome.tg);
    this.sgLine('katmaInv2', inv.kt.rig);
    wait(3.5).then(() => this.ringSay('ringInv3'));
    this.ui.objective('Free St. Mary’s: break their hold on it, then break it');
    let freed = false;
    dome.onBroken = () => {
      this.audio.explosion(0.6);
      this.audio.glass?.();
      this.powers.removeTarget(dome.tg);
      const c = dome.tg.position;
      inv.fc.sparks.emit(120, (q, v) => { q[0] = c.x; q[1] = c.y; q[2] = c.z; _a.set(Math.random() - 0.5, Math.random() * 0.7, Math.random() - 0.5).normalize().multiplyScalar(5 + Math.random() * 12); v[0] = _a.x; v[1] = _a.y; v[2] = _a.z; }, { life: 1.3, size: [0.3, 0.05], color: [[3.4, 2.2, 0.4, 1], [1.5, 0.5, 0.05, 0]] });
      tween(0.6, (k) => dome.mesh.userData.set('uForm', 1 - k)).then(() => (dome.mesh.visible = false));
      freed = true;
    };
    const high = ER.clone().add(V(-40, 40, 0));
    let toldBreak = false;
    const told = onFrame(() => { if (!toldBreak && dome.wreckers === 0 && inv.fc.alive.filter((m) => m.kind === 'wrecker').length === 0 && inv.fc.members.some((m) => m.side === 'fear')) { toldBreak = true; this.sgLast = -99; this.sgLine('katmaInv3', inv.kt.rig); } });
    await this.invFight({ post: dome, ally: inv.kt, barks: ['katmaInvB1'], barkIf: () => dome.wreckers > 0, spawns: [['wrecker', 0, high], ['wrecker', 0.4, high], ['fighter', 0.4, high], ['fighter', 6, high]], until: () => freed && inv.fc.alive.length === 0 });
    told();
    await wait(0.8);
    this.sgLast = -99;
    this.sgLine('katmaInv4', inv.kt.rig);
  },

  // ---- the bridge: both towers chained, Kilowog
  async invBridge() {
    const { hud } = this, inv = this.inv;
    const towers = TOWERS.map((t, i) => {
      const head = 92;
      return {
        name: i ? 'The south tower' : 'The north tower', x: t.x, z: t.z, top: head, w: 3, col: { r: 2.6, top: 112 }, integrity: 1, wreckers: 0, down: false, centre: t.clone().setY(head),
        anchor(k, a, out = V(0, 0, 0)) { return out.set(t.x + Math.sin(a) * 2.8, head + 18 * k, t.z + Math.cos(a) * 2.8); },
        // (they pull from across the bridge, east and west of the head, in the open: north and south of it are the stays)
        slot: () => (Math.random() < 0.5 ? 1 : -1) * Math.PI / 2 + (Math.random() - 0.5) * 0.6, reach: 22,
        drain: 0.5, // (a bridge's tower stands longer than Oa's: two of them, 320 m apart, and the bay between)
      };
    });
    const fc = inv.fc;
    this.sgLine('kwInv3', inv.kw.rig);
    this.ui.objective('Save the bridge: break the chains on its towers');
    const bars = onFrame(() => hud.towers(towers.map((t) => ({ name: t.name, integrity: t.integrity, wreckers: t.wreckers, down: t.down }))));
    let fallen = false;
    const watch = onFrame(() => {
      for (const t of towers) {
        if (t.integrity < 0.45 && t.wreckers > 0 && !t.called) { t.called = true; this.sgLast = -99; this.sgLine(t === towers[0] ? 'kwInvB1' : 'kwInvB2', inv.kw.rig); }
        if (!t.down && t.integrity <= 0) { t.down = true; fallen = true; }
      }
    });
    // (one post for the ally and the avoidance, the towers both: the wreckers are given theirs below)
    const sky = TOWERS[0].clone().lerp(TOWERS[1], 0.5).add(V(140, 120, 0));
    let spawned = false;
    // (Kilowog holding the south tower, where he went first; Hal comes in from the city's end, to the north one)
    const fight = this.invFight({ post: towers[1], ally: inv.kw, barks: [], spawns: [], until: () => fallen || (fc.alive.length === 0 && spawned) });
    fc.towers = towers;
    // (the north tower's two first, a fighter on him; the south tower's two a quarter-minute on, out of the south's
    // sky; another fighter after them)
    const south = TOWERS[1].clone().add(V(160, 130, -120));
    for (const after of [0.2, 0.4]) { await wait(after); this.invSpawn('wrecker', towers[0], sky); }
    await wait(0.5);
    this.invSpawn('fighter', null, sky);
    await wait(15);
    for (const after of [0, 0.4]) { await wait(after); this.invSpawn('wrecker', towers[1], south); }
    await wait(6);
    this.invSpawn('fighter', null, south);
    spawned = true;
    await fight;
    bars();
    watch();
    hud.towers(null);
    if (fallen) return this.invLost();
    await wait(0.6);
    this.sgLast = -99;
    this.sgLine('kwInv4', inv.kw.rig);
  },

  async invLost() {
    const { ui, audio } = this;
    this.takeControl();
    audio.explosion(1.2);
    audio.failure();
    await this.say('ringInvF', { skip: false });
    await ui.fade(1, 1.6);
    await ui.screen({ kicker: 'Coast City', title: 'THE BRIDGE IS DOWN', body: 'A tower of the Bay Bridge came down with the cars on it. Get to the bridge’s towers before their chains have them: hit a wrecker to break its chain.', buttons: ['Restart checkpoint'] });
    this.save.resumeAfterReload('invasion');
    await new Promise(() => {});
  },

  // ---- Ferris: Amon Sur over the field, a hangar burning behind him
  async invFerris() {
    const { ui, director, audio, player, powers, hud } = this, inv = this.inv, amon = inv.amon, f = inv.f;
    this.takeControl();
    this.audio.ringBlip?.();
    await this.say('ringInv5');
    await this.say('halInv3');
    // (six kilometres down the coast road: the ring has him there)
    await ui.fade(1, 0.8);
    // (hangar two burning across its doors: one big fire in the mouth, two beside it)
    const fires = (inv.hangarFires ??= [[-4, -2, 3.2, 9], [-14, -1, 2.2, 6], [9, -1.5, 2.4, 6.5]].map(([x, z, radius, height], i) => {
      const fr = new Fire(HANGAR_MOUTH.clone().add(V(x, 0, z)), { radius, rate: 70 + radius * 12, height, embers: true });
      fr.power = i ? 18 : 30;
      fr.light.distance = i ? 28 : 40;
      f.scene.add(fr.group);
      f.lamps.adopt(fr.light);
      inv.fires.push(fr);
      return fr;
    }));
    for (const fr of fires) fr.intensity = 1;
    f.focus(APRON);
    // in over the hangars from the city and down onto the open ground; Amon between him and the fire
    const land = APRON.clone(), from = land.clone().add(V(16, 26, 70));
    player.place(from, Math.PI);
    player.airborne?.(V(0, -2, -10));
    amon.object.visible = true;
    amon.place(AMON_AT, yawTo(AMON_AT, land));
    amon.anim.play(amon.flyGen, 0);
    amon.flyState.k = 0.1;
    amon.bl.lookHome = () => this.headOf(player.rig);
    // (from off his shoulder on the runway's side: him coming down, Amon and the burning hangar beyond)
    await this.touchDownAt(land, yawTo(land, AMON_AT), [land.clone().add(V(-7, 2.2, -10)), land.clone().lerp(AMON_AT, 0.3).add(V(0, 3, 0)), 46]);
    this.takeControl();
    await ui.fade(0, 0.8);
    player.lookAt(() => amon.rig.bonePosition('head', _h), 0.6);
    this.sin = amon;
    await this.sinClose(1.2, 1);
    await this.sinSay('amonInv1', [['chose', 'present']]);
    await this.sgClose(null, 1.0, 1);
    await this.say('halInv4');
    await this.sinClose(1.0, -1);
    await this.sinSay('amonInv2', [['Tonight', () => amon.anim.gesture('chin', 1, 0.4)]]);
    // the fight: Sinestro's way, his son's temper
    player.lookAt(null);
    this.giveControl('Stop Amon Sur');
    powers.choose(CONSTRUCTS.findIndex((c) => c.id === 'fist'));
    amon.onQuip = () => this.sgLine(['amonF1', 'amonF2', 'amonF3'][Math.floor(Math.random() * 3)], amon.rig);
    amon.onHurtHal = () => (Math.random() < 0.3 ? this.sgLine('amonF1', amon.rig) : null);
    amon.engage();
    hud.boss('AMON SUR', 1, 0.3);
    const bar = onFrame(() => hud.boss('AMON SUR', amon.health, 0.3));
    await new Promise((resolve) => (amon.onYield = resolve));
    bar();
    hud.boss(null);
    this.takeControl();
    await this.touchDown?.();
    // down on the field, his ring's light guttering (the two of them set where the shots have room: a blink)
    await ui.fade(1, 0.35);
    amon.disengage();
    const at = APRON.clone().add(V(0, 0, 5.5));
    player.place(APRON, yawTo(APRON, at));
    amon.place(at, yawTo(at, APRON));
    amon.anim.play(still(POSES.kneel, 0.8), 0);
    amon.bl.stance(null); // (his hands the kneel's, not clasped behind him at a standing man's height)
    player.lookAt(() => amon.rig.bonePosition('head', _h), 0.6);
    await wait(0.15); // (his head where the kneel has it, for the camera)
    await this.sinClose(0.01, 1);
    await ui.fade(0, 0.4);
    await this.sinSay('amonInv3');
    await this.sgClose(null, 1.0, -1);
    await this.say('halInv5');
    // and the ring takes him, whether he will or not
    await this.sinClose(0.8, -1);
    await this.say('yringInv1');
    amon.anim.play(amon.flyGen, 0.3);
    amon.flyState.k = 0.9;
    this.sinSay('amonInv4');
    audio.whoosh(2, 0.6);
    const a0 = amon.position.clone();
    // (from behind Hal, on the runway's side: Amon pulled up over the burning hangar, toward the city, a streak of the
    // yellow ring's light behind him; the camera stays on the hangars and the sky over them)
    director.cut(player.position.clone().add(V(-3, 1.6, -7)), a0.clone().add(V(0, 4, 0)), 50);
    const trail = [[3.2, 2.2, 0.35, 1], [1.2, 0.5, 0.05, 0]], view = a0.clone().add(V(0, 30, 60));
    await tween(2.4, (k) => {
      amon.place(a0.clone().add(V(-20 * k * k, 170 * k * k, 120 * k * k)), amon.yaw);
      director.look.lerp(_a.copy(a0).lerp(view, Math.min(1, k * 1.6)), 0.12);
      const c = amon.position;
      inv.fc.sparks.emit(4, (q, v) => { q[0] = c.x + (Math.random() - 0.5) * 0.6; q[1] = c.y + 1 + (Math.random() - 0.5) * 0.6; q[2] = c.z + (Math.random() - 0.5) * 0.6; v[0] = v[1] = v[2] = 0; }, { life: 0.9, size: [0.9, 0.2], color: trail });
    }, ease.linear);
    amon.object.visible = false;
    amon.place(V(0, -300, 0), 0);
    for (const fr of fires) fr.intensity = 0.7;
  },

  // ---- the end: Sinestro's light standing over Civic Plaza, seen down the coast from Ferris and then from over the bay
  async invEnd() {
    const { ui, director, audio, player } = this, inv = this.inv;
    const pillar = inv.pillar;
    pillar.visible = true;
    audio.riser?.(3, 0.3);
    this.ringSay('ringInv6');
    // from over the field (up past the hangars' roofs, which hide the city from the ground): up the coast to it, the
    // yellow in its sky, and the light standing over it
    const g = player.position.clone(), yaw = yawTo(g, CIVIC);
    this.rmHold?.stop();
    // (Ferris draws to 2.4 km and the plaza's 7 km up the coast: further for this. The card after reloads the page)
    inv.f.scene.userData.far = 12000;
    this.engine.camera.far = 12000;
    this.engine.camera.updateProjectionMatrix();
    this.rmHold = this.sgHold(null, 0); // (kept for the rematch: story/Rematch.js lets him go)
    player.animator.play(still(POSES.hover, 0.6), 0.5);
    player.object.rotation.set(0, yaw, 0);
    player.lookAt(() => _h.copy(CIVIC).add(V(0, 300, 0)), 0.6);
    const p = g.clone().add(V(0, 44, 0)), f = V(Math.sin(yaw), 0, Math.cos(yaw)), r = V(f.z, 0, -f.x);
    audio.whoosh(1.6, 0.35);
    // (the camera going up with him a little below and behind, the burning hangars dropping away under them)
    const cp = V(0, 0, 0);
    director.cut(g.clone().addScaledVector(f, -6).addScaledVector(r, 2).add(V(0, 1.2, 0)), g.clone().add(V(0, 1.8, 0)), 50);
    await tween(2.6, (k) => {
      const o = player.object.position.lerpVectors(g, p, ease.inOut(k));
      director.pos.lerp(cp.copy(o).addScaledVector(f, -6.5).addScaledVector(r, 2.4).add(V(0, -1.2 + 2.4 * k, 0)), 0.12);
      director.look.lerp(_a.copy(o).add(V(0, 1.2, 0)), 0.2);
    }, ease.linear);
    director.cut(p.clone().addScaledVector(f, -2.6).addScaledVector(r, -1.1).add(V(0, 1.9, 0)), CIVIC.clone().add(V(0, 260, 0)), 38);
    director.move(p.clone().addScaledVector(f, -2.2).addScaledVector(r, -0.9).add(V(0, 1.8, 0)), CIVIC.clone().add(V(0, 240, 0)), 6, ease.inOut, 30);
    await tween(2.5, (k) => (pillar.userData.uniforms.uOpacity.value = 0.9 * k), ease.inOut);
    await wait(1.2);
    // over the bay: the city under it
    const over = V(-1900, 180, LOT.z - 600);
    director.cut(over, CIVIC.clone().add(V(0, 120, 0)), 42);
    inv.f.focus(CIVIC);
    director.move(over.clone().add(V(220, -30, 260)), CIVIC.clone().add(V(0, 160, 0)), 7, ease.inOut, 38);
    await this.say('kwInv5');
    await wait(1.0);
    // and back to him
    director.cut(p.clone().addScaledVector(f, 2.2).addScaledVector(r, 0.6).add(V(0, 1.55, 0)), p.clone().add(V(0, 1.6, 0)), 34);
    inv.f.focus(p);
    await this.say('halInv6');
    await wait(0.5);
    // (on up the coast to him: story/Rematch.js)
    await ui.fade(1, 0.9);
  },
};
