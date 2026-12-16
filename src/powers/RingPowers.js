import * as THREE from 'three';
import { BubbleCarry } from './BubbleCarry.js';
import { RAPIER } from '../engine/Physics.js';
import { damp, clamp } from '../engine/Time.js';
import { Particles } from '../fx/Particles.js';
import { CONSTRUCTS, TIER2, constructInfo, createBlastBeam, constructMesh, ghostMesh, fistGeometry, mirrorX, shieldGeometry, wallGeometry, gatlingGeometry, swordGeometry, staffGeometry, hammerGeometry, bubbleGeometry, HAMMER, Blade, WALL, createBeam, surfaceSamples } from './Constructs.js';
import { glowTexture } from '../fx/Textures.js';
import { LINES } from '../story/lines.js';

const WATER = -0.03;
const KEY4 = ['Digit4', 'Numpad4'], KEY3 = ['Digit3', 'Numpad3'];
const UP = new THREE.Vector3(0, 1, 0);
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _e = new THREE.Vector3();
const _hw = new THREE.Vector3(), _hw2 = new THREE.Vector3(), _hw3 = new THREE.Vector3(), _hw4 = new THREE.Vector3(), _e2 = new THREE.Vector3();
const FACE = new THREE.Vector3(0, 0, 1);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const GUARD_KEYS = ' &nbsp; <b>Right-click</b> / <b>F</b> guard';
const KEYS = {
  fist: `<b>Click</b> right hook → left hook → uppercut → double smash${GUARD_KEYS} &nbsp; <b>Q</b> holster`,
  shield: '<b>Hold click</b> raise &nbsp; <b>Q</b> holster',
  wall: `<b>Click</b> place &nbsp; <b>Scroll</b> range${GUARD_KEYS}`,
  gatling: `<b>Hold click</b> fire${GUARD_KEYS} &nbsp; <b>Q</b> holster`,
  sword: `<b>Click</b> cut (in rhythm: combo)${GUARD_KEYS}`,
  staff: `<b>Click</b> sweep (in rhythm: combo)${GUARD_KEYS}`,
  bubble: '<b>Click / RT</b> trap · <b>Hold</b> carry · <b>Release</b> set down',
  hammer: `<b>Click</b> smash &nbsp; <b>Scroll</b> range${GUARD_KEYS}`,
  blast: `<b>Hold click</b> pour it out, let it cool${GUARD_KEYS} &nbsp; <b>3</b> / <b>Q</b> put away`,
};
// The guard: the shield raised this long before a blow meets it turns that blow into a parry (an
// opponent who reads Hal is thrown wide open by one); raised again sooner than PARRY_REST after
// the last raise, it only blocks (no parrying by mashing the button).
export const PARRY = .29, PARRY_REST = .68;

// The power ring: charge, the bearer's health, the construct wheel (game time stops while it's
// open), aiming with a hologram preview of the construct, the constructs themselves (physical: they
// shove debris, block it, and the player collides with walls), and the effects of flight.
export class RingPowers {
  constructor({ engine, input, audio, voice, hud, player, director }) {
    Object.assign(this, { engine, input, audio, voice, hud, player, director });
    this.charge = 100;
    this.health = this.maxHealth = 100;
    // what the ring's stats do (story/Life.js, free roam's levels): costs, damage, the drain in flight,
    // the parry's window (s added), the aim assist's reach
    this.mods = { cost: 1, damage: 1, drain: 1, parry: 0, aim: 1 };
    this.level = 1; // (his level: the second tier opens at its constructs' `level`, Constructs.js TIER2)
    this.heat = 0; // the Energy Blast's: 1 is burned out (`burned` till it has cooled)
    this.burned = false;
    this.blast = null;
    this.unlocked = new Set();
    this.enabled = { hud: false, constructs: false, flight: false };
    this.suited = false;
    this.selected = null;
    this.wheelState = null;
    this.shield = null;
    this.live = [];
    this.walls = [];
    this.hazards = [];
    this.stats = { strikes: 0, walls: 0, blocks: 0 };
    this.cooldown = 0;
    this.hitStop = 0;
    this.hurtFx = 0;
    this.lastHurt = 99;
    this.armTimer = 0;
    this.reach = null; // range cap set with the scroll wheel
    this.ring = null; // the ring object on Hal's finger
    this.markerTarget = null; // { pos, label }
    this.targets = new Set(); // things constructs can damage: { body, collider, position, radius, health, maxHealth, alive, hit() }
    this.regen = 0; // %/s, near a power source (Oa's Central Battery)
    this.freeze = false; // another ring interface (the star chart) has stopped time
    this.gatling = null;
    this.onImpact = this.onSelect = this.onDeath = null;
    this.geo = { fist: fistGeometry(), shield: shieldGeometry(), wall: wallGeometry(), hammer: hammerGeometry(), bubble: bubbleGeometry() };
    this.geo.fistL = mirrorX(this.geo.fist);
    this.samples = Object.fromEntries(Object.entries(this.geo).map(([k, g]) => [k, surfaceSamples(g, 240)]));
    this.geo.gatling = gatlingGeometry();
    this.samples.gatling = surfaceSamples(this.geo.gatling.body, 120);
    this.geo.sword = swordGeometry();
    this.samples.sword = surfaceSamples(this.geo.sword.geo, 80);
    this.geo.staff = staffGeometry();
    this.samples.staff = surfaceSamples(this.geo.staff.geo, 100);
    this.sword = null;
    this.ghost = {
      fist: ghostMesh(this.geo.fist, { uPattern: 1, uScale: 0.16, uFadeZ: new THREE.Vector2(-1.5, -0.6) }),
      fistL: ghostMesh(this.geo.fistL, { uPattern: 1, uScale: 0.16, uFadeZ: new THREE.Vector2(-1.5, -0.6) }),
      shield: ghostMesh(this.geo.shield, { uPattern: 1, uScale: 0.13, uEmblem: 1 }),
      wall: ghostMesh(this.geo.wall, { uPattern: 2, uScale: 0.34 }),
      hammer: ghostMesh(this.geo.hammer, { uPattern: 1, uScale: 0.12, uEmblem: 1 }),
      bubble: ghostMesh(this.geo.bubble, { uPattern: 1, uScale: 0.22 }),
    };
    const pathGeo = new THREE.BufferGeometry().setFromPoints(Array.from({ length: ARC }, () => new THREE.Vector3())); // (the hook's arc)
    this.path = new THREE.Line(pathGeo, new THREE.LineBasicMaterial({ color: new THREE.Color(0.5, 1.7, 1.2), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.path.frustumCulled = false;
    this.aim = { active: false, point: new THREE.Vector3(), end: new THREE.Vector3(), dir: new THREE.Vector3(), from: new THREE.Vector3(), travel: new THREE.Vector3(), dist: 0, valid: false, body: null, target: null, water: false, yaw: 0, base: 0 };
    this.aimFilter = (c) => !this.bounds?.has(c.handle) && !this.player.ignore.has(c.handle);
    this.hook = { next: 'R', until: 0, queued: false }; // combo stage and expiry
    this.healDelay = 4; // health comes back this long after the last hurt, at this rate (a boss fight sets them slower)
    this.healRate = 8;
    this.watchers = new Set(); // opponents reading what Hal casts: { onCast(id, data) }
  }

  // Enter a scene: { scene, physics, ground(x, z), bounds: Set of invisible-wall collider handles,
  // canLand(x, z), solid(x, y, z), center, radius, floor(x, z), ceiling } (the rest bound flight).
  attach({ scene, physics, ground, bounds = new Set(), canLand = () => true, solid = null, center = new THREE.Vector3(), radius = 80, floor = null, ceiling = 48, water = WATER }) {
    this.water = water; // (where the scene's water is, for splashes, aim and hovering over it: Coast City's is Terrain.js WATER_Y)
    this.detach();
    Object.assign(this, { scene, physics, ground, bounds });
    if (physics.smash) physics.smash.fx = this; // (the scene's props: their effects and sounds through the ring's)
    this.sparks = new Particles(1200, { additive: true, drag: 1.8, turbulence: 0.6 });
    this.trail = new Particles(600, { additive: true, drag: 2.5, turbulence: 0.4 });
    this.dust = new Particles(300, { additive: false, soft: 0.15, puffy: true, drag: 1.6, gravity: 0.25 });
    this.spray = new Particles(500, { additive: true, gravity: -9.8, drag: 0.4 });
    for (const p of [this.sparks, this.trail, this.dust, this.spray]) scene.add(p.points);
    for (const g of Object.values(this.ghost)) { g.visible = false; scene.add(g); }
    scene.add(this.path);
    this.aura = new THREE.PointLight(0x55ff88, 0, 5, 2);
    this.flash = new THREE.PointLight(0x66ffa0, 0, 9, 2);
    scene.add(this.aura, this.flash);
    // gatling tracers: one instanced additive streak mesh
    this.tracers = [];
    this.tracerMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.03, 0.03, 1, 6).rotateX(Math.PI / 2).translate(0, 0, -0.5), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 3.6, 1.4), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), 64);
    this.tracerMesh.count = 0;
    this.tracerMesh.frustumCulled = false;
    scene.add(this.tracerMesh);
    this.muzzleGlow = glowTexture('rgba(255,255,255,1)', 'rgba(90,255,150,0.5)');
    floor ??= (x, z) => { const h = ground(x, z); return h < water + 0.3 ? water + 0.45 : h; }; // hover over water
    this.player.air = { floor, canLand, solid, ignoreInFlight: bounds, center, radius, ceiling };
    this.player.onTakeoff = () => this.takeoffFx();
    this.player.onLand = (v, soft) => this.landFx(v, soft);
    this.player.onNoLanding = () => this.say('No ground to land on here.', { voice: false });
  }

  // ------------------------------------------------------------------------------- frame
  // Leave the current scene (travelling, or entering another): held and standing constructs,
  // hazards, targets and the effect layers go with it.
  detach() {
    if (!this.scene) return;
    this.closeWheel();
    this.holster();
    this.clearConstructs();
    this.hazards = [];
    this.targets.clear();
    this.aim.target = null;
    this.markerTarget = null;
    for (const o of [this.sparks.points, this.trail.points, this.dust.points, this.spray.points, ...Object.values(this.ghost), this.path, this.aura, this.flash, this.tracerMesh]) o.removeFromParent();
    this.wind?.set(0);
    if (this.physics?.smash?.fx === this) this.physics.smash.fx = null;
    this.scene = null;
    // nothing drives time or the grade until the next scene is attached
    this.engine.timeScale = 1;
    this.engine.gradeUniforms.uFocus.value = 0;
    this.engine.gradeUniforms.uHurt.value = 0;
    if (this.parryFlash > 0) { this.parryFlash = 0; this.engine.gradeUniforms.uFlash.value = 0; }
  }

  update(dt, real) {
    if (!this.scene) return;
    const { input, player, engine } = this;
    const t = engine.time;
    // time: the wheel stops it, a strike freezes it for a few frames (hit-stop)
    this.hitStop = Math.max(0, this.hitStop - real);
    const target = this.wheelState || this.freeze ? 0 : this.hitStop > 0 ? 0.03 : 1;
    engine.timeScale = target < engine.timeScale ? target : damp(engine.timeScale, target, 14, real);
    if (engine.timeScale > 0.995) engine.timeScale = 1;
    const grade = engine.gradeUniforms;
    grade.uFocus.value = damp(grade.uFocus.value, this.wheelState || this.freeze ? 1 : 0, 16, real);
    this.hurtFx = Math.max(0, this.hurtFx - real * 1.4);
    grade.uHurt.value = this.hurtFx;
    if (this.parryFlash > 0) { this.parryFlash = Math.max(0, this.parryFlash - real * 0.45); grade.uFlash.value = this.parryFlash; }

    const acting = player.control && !player.offBalance;
    if (!acting) { this.hook.queued = false; this.hook.next = 'R'; }
    if (!input.down('Mouse2','KeyF') && !(this.selected === 'shield' && input.down('Mouse0'))) this.guardSpent = false;
    if (!this.shield || this.shield.ending) this.strain = Math.max(0,(this.strain ?? 0) - dt*.65);
    if (this.wheelState) { if (acting) this.updateWheel(real); else this.closeWheel(); }
    else if (acting && input.hit(...KEY4)) {
      if (this.enabled.constructs) this.openWheel();
      else if (this.enabled.hud) { this.audio.denied(); this.say(LINES.ringOffline.text); }
    } else if (acting && input.hit(...KEY3)) this.tier2();
    if (acting && !this.wheelState && this.selected && input.hit('KeyQ')) this.holster();

    this.cooldown = Math.max(0, this.cooldown - dt);
    // the ring cools while the blast isn't pouring (from burned out to lit again in its `cool`)
    if (!this.blast?.pouring) {
      this.heat = Math.max(0, this.heat - dt * (0.7 / TIER2[0].cool));
      if (this.burned && this.heat <= 0.3) { this.burned = false; if (this.selected === 'blast') this.audio.constructForm(0.3); }
    }
    if (this.armTimer > 0 && (this.armTimer -= dt) <= 0 && !this.shield) player.animator.reach('R', null, { rate: 7 });
    this.updateGuard(acting && !this.wheelState);
    if (this.selected && acting && input.wheel) {
      const [lo, hi] = constructInfo(this.selected).range ?? [0, 0];
      if (hi) this.reach = clamp((this.reach ?? Math.min(hi, this.aim.dist || hi)) + input.wheel * -1.0, lo, hi);
    }
    if (this.regen > 0 && !this.wheelState && this.enabled.constructs) this.charge = Math.min(100, this.charge + this.regen * dt);
    this.updateAim();
    this.updateGhost(t);
    if (acting && !this.wheelState && this.selected) this.updateCast(dt);
    else { if (!this.shield?.quick) this.shield?.release(); if (this.gatling) this.gatling.firing = false; if (this.blast) this.blast.firing = false; }

    for (const c of this.live) c.update(dt, t);
    this.live = this.live.filter((c) => !c.done || (c.dispose(), false));
    // a held construct up: Hal squares up to where the camera looks and strafes (Player.strafe)
    player.strafe = !!((this.shield && !this.shield.ending) || (this.gatling && !this.gatling.ending) || (this.sword && !this.sword.ending) || (this.blast && !this.blast.ending));
    // the Energy Blast armed: the camera wider over his right shoulder and higher (over it as usual, the beam out of his
    // right fist ran down the camera's own line and showed only end on; over the left, his body hid where it left the fist)
    const aimBlast = this.selected === 'blast' && acting;
    player.aimShoulder = aimBlast ? 0.85 : null;
    player.aimLift = aimBlast ? 0.3 : null;
    this.flash.intensity = Math.max(0, this.flash.intensity - dt * 60);
    for (const p of [this.sparks, this.trail, this.dust, this.spray]) p.update(dt, t, engine.camera, engine.renderer);
    this.updateTracers(dt);

    this.updateFlight(dt);
    this.updateVitals(dt, real);
    this.updateMarker();
    this.updateTargetHud();
    this.hud.setCharge(this.charge);
  }

  // ------------------------------------------------------------------------------- the wheel
  openWheel() {
    this.wheelState = { cursor: new THREE.Vector2(), hover: CONSTRUCTS.findIndex((c) => c.id === this.selected), t: 0 };
    this.player.inputBlocked = true;
    this.shield?.release();
    this.hud.openWheel(this.unlocked, this.selected, this.charge, this.mods.cost);
    this.audio.muffle(true);
  }

  closeWheel() {
    if (!this.wheelState) return;
    this.wheelState = null;
    this.player.inputBlocked = false;
    this.hud.closeWheel();
    this.audio.muffle(false);
  }

  updateWheel(real) {
    const w = this.wheelState, input = this.input;
    w.t += real;
    // a virtual cursor from mouse motion while the pointer is captured, the real one otherwise; a controller's stick
    // points at one (and left in the middle, it stays on the one it was on)
    if (input.pad.on) { if (input.pad.aim) w.cursor.set(input.pad.aim.x, input.pad.aim.y).multiplyScalar(150); }
    else if (input.locked) {
      w.cursor.x += input.mouse.dx;
      w.cursor.y += input.mouse.dy;
      if (w.cursor.length() > 150) w.cursor.setLength(150);
    } else w.cursor.set(input.mouse.x - innerWidth / 2, input.mouse.y - innerHeight / 2);
    if (w.cursor.length() > 28) {
      const deg = ((Math.atan2(w.cursor.x, -w.cursor.y) * 180) / Math.PI + 360) % 360;
      const i = Math.round(deg / (360 / CONSTRUCTS.length)) % CONSTRUCTS.length;
      if (i !== w.hover) { w.hover = i; this.audio.wheelTick(); }
    }
    this.hud.hoverWheel(w.hover, w.cursor);
    // click to choose; holding 4 and letting go also chooses (the quick weapon-wheel habit)
    if (input.hit('Mouse0') || (input.up(...KEY4) && w.t > 0.35 && w.hover >= 0)) {
      input.consume('Mouse0', 'Click');
      this.choose(w.hover);
    } else if (input.hit('Mouse2', 'KeyQ', ...KEY4)) this.closeWheel();
  }

  choose(i) {
    const c = CONSTRUCTS[i];
    if (!c) { this.closeWheel(); return; }
    if (!this.unlocked.has(c.id)) { this.hud.denyWheel(i); this.audio.denied(); return; }
    this.closeWheel();
    this.arm(c);
  }

  // 3: the second tier (TIER2), opened at its level; its one construct armed at once (a wheel of its own once it has
  // more than one), or put away again
  tier2() {
    const c = TIER2[0];
    if (!this.enabled.constructs) { if (this.enabled.hud) { this.audio.denied(); this.say(LINES.ringOffline.text); } return; }
    if (this.level < c.level) { this.audio.denied(); this.say(`The second tier opens at level ${c.level}. You are level ${this.level}.`, { voice: false }); return; }
    if (this.selected === c.id) { this.holster(); return; }
    this.arm(c);
  }

  arm(c) {
    this.selected = c.id;
    this.reach = null;
    if (c.id !== 'shield') this.shield?.release();
    if (c.id !== 'gatling') this.gatling?.end();
    if (c.id !== this.sword?.kind) this.sword?.end();
    if (c.id !== 'blast') this.blast?.end();
    this.audio.constructForm(0.45);
    this.hud.setArmed(c, KEYS[c.id], this.mods.cost);
    this.onSelect?.(c.id);
  }

  // what a construct takes to make, at his level and stats
  need(id) { return (constructInfo(id)?.cost ?? 0) * this.mods.cost; }

  holster() {
    this.selected = null;
    this.hud.setArmed(null);
    this.shield?.release();
    this.gatling?.end();
    this.sword?.end();
    this.blast?.end();
  }

  // ------------------------------------------------------------------------------- aiming
  // A ray from the camera through the reticle (skipping what's between the camera and Hal), capped
  // to the construct's range measured from Hal's chest; water counts as a surface.
  updateAim() {
    const a = this.aim, info = constructInfo(this.selected), rig = this.player.rig;
    a.active = !!(info && rig && this.physics);
    if (!a.active) return;
    const dir = a.dir.copy(this.director.look).sub(this.director.pos).normalize();
    rig.bonePosition('chest', a.from);
    const origin = _a.copy(this.director.pos);
    origin.addScaledVector(dir, Math.max(0, _b.subVectors(a.from, origin).dot(dir)));
    const [rMin, rMax] = info.range ?? [0, 3];
    const cap = Math.min(this.reach ?? rMax, rMax);
    const hit = this.physics.world.castRay(new RAPIER.Ray(origin, dir), 90, true, undefined, undefined, this.player.collider, undefined, this.aimFilter);
    let toi = hit ? hit.timeOfImpact : Infinity;
    a.water = false;
    a.body = null;
    if (dir.y < -1e-3) { const tw = ((this.water ?? WATER) - origin.y) / dir.y; if (tw > 0 && tw < toi) { toi = tw; a.water = true; } }
    if (hit && !a.water) { const b = hit.collider.parent(); a.body = b?.isDynamic() ? b : null; }
    a.point.copy(origin).addScaledVector(dir, Number.isFinite(toi) ? toi : cap);
    _c.subVectors(a.point, a.from);
    let d = _c.length();
    if (d > cap) { a.point.copy(a.from).addScaledVector(_c.divideScalar(d), cap); d = cap; a.body = null; a.water = false; }
    if (d < rMin) { a.point.copy(a.from).addScaledVector(_c.normalize(), rMin); d = rMin; }
    a.dist = d;
    // aim assist: a target close to the reticle pulls the aim onto it (attack constructs only)
    a.target = info.kind === 'attack' ? this.assist(origin, dir, rMax) : null;
    if (a.target) {
      a.point.copy(a.target.position);
      a.body = a.target.body;
      a.water = false;
      a.dist = a.point.distanceTo(a.from);
    }
    a.valid = this.charge >= this.need(info.id);
    if (info.id === 'fist') {
      // the hook's arc is round Hal, through the aim point: travel is the way to it, level
      a.travel.set(a.point.x - a.from.x, 0, a.point.z - a.from.z);
      if (a.travel.lengthSq() < 1e-4) a.travel.set(Math.sin(this.player.yaw), 0, Math.cos(this.player.yaw));
      a.travel.normalize();
    } else if (info.id === 'hammer') {
      // it comes down from over Hal's head: the swing's plane is the way he faces the point
      a.travel.set(a.point.x - a.from.x, 0, a.point.z - a.from.z);
      if (a.travel.lengthSq() < 1e-4) a.travel.set(Math.sin(this.player.yaw), 0, Math.cos(this.player.yaw));
      a.travel.normalize();
    } else if (info.id === 'wall') {
      // stand it on the ground under the aim point, square to Hal, horizontal range limits
      _c.set(a.point.x - a.from.x, 0, a.point.z - a.from.z);
      let hd = _c.length();
      if (hd < 0.01) { _c.set(Math.sin(this.player.yaw), 0, Math.cos(this.player.yaw)); hd = 1; }
      _c.divideScalar(hd);
      hd = clamp(hd, rMin, cap);
      a.point.set(a.from.x + _c.x * hd, 0, a.from.z + _c.z * hd);
      a.yaw = Math.atan2(-_c.x, -_c.z);
      let lo = Infinity, hiG = -Infinity;
      for (const s of [-0.5, -0.25, 0, 0.25, 0.5]) {
        const x = a.point.x + Math.cos(a.yaw) * WALL.width * s, z = a.point.z - Math.sin(a.yaw) * WALL.width * s;
        const h = this.ground(x, z);
        lo = Math.min(lo, h);
        hiG = Math.max(hiG, h);
      }
      a.point.y = a.base = lo;
      a.dist = hd;
      a.valid &&= lo > (this.water ?? WATER) + 0.02 && hiG - lo < 1.4;
    } else if (info.id === 'bubble') {
      // what it would hold: whoever or whatever is under the aim (`trappable`, the story's: its people
      // and cars), or nothing
      a.trap = this.trappable?.(a.body, a.point, origin, dir) ?? null;
      const held = a.trap?.trapped;
      if (held && (!held.carry || held.ending || held.carry.landing)) a.trap = null;
      if (held && a.trap) a.valid = true; // lifting an existing bubble costs nothing
      if (a.trap) { a.trap.center(a.point); a.dist = a.point.distanceTo(a.from); }
      a.valid &&= !!a.trap && a.dist <= rMax + 2;
    }
  }

  // The target nearest the reticle within a few degrees (wider for small, distant ones), in range
  // and in clear view.
  assist(origin, dir, range) {
    let best = null, bestA = Infinity;
    for (const tg of this.targets) {
      if (!tg.alive) continue;
      _b.subVectors(tg.position, origin);
      const dist = _b.length();
      if (dist < 0.5 || tg.position.distanceTo(this.aim.from) > range + tg.radius) continue;
      const ang = Math.acos(clamp(_b.dot(dir) / dist, -1, 1));
      const lim = Math.max(0.055, Math.atan((tg.radius * 1.6) / dist)) * this.mods.aim;
      if (ang > lim || ang >= bestA) continue;
      const hit = this.physics.world.castRay(new RAPIER.Ray(origin, _b.divideScalar(dist)), dist, true, undefined, undefined, this.player.collider, undefined, this.aimFilter);
      if (hit && hit.collider !== tg.collider && hit.timeOfImpact < dist - tg.radius - 0.2) continue;
      best = tg;
      bestA = ang;
    }
    return best;
  }

  addTarget(t) { this.targets.add(t); }
  removeTarget(t) { this.targets.delete(t); if (this.aim.target === t) this.aim.target = null; }
  targetOf(body) { for (const t of this.targets) if (t.body === body) return t; return null; }

  // tell whoever is reading Hal (Sinestro, Atrocitus) what he just cast
  // Count each successfully created construct once. Combat watchers only see
  // selected attacks and must not react to a shield or an equipped blade.
  addConstruct(obj) {
    this.live.push(obj);
    this.onConstruct?.();
  }

  cast(id, data = {}) { for (const w of this.watchers) w.onCast?.(id, data); }

  // Damage a target and show the number where it was hit.
  // `kind` says what landed ('hook', 'gatling', 'sword', 'hammer', 'blast', 'spike'): opponents guard
  // against some and not others.
  dealDamage(target, amount, point, dir, kind = 'hit') {
    const counter = this.engine.time < this.counterUntil && (kind === 'hook' || kind === 'hammer' || kind === 'sword');
    const dealt = target.hit(Math.round(amount * this.mods.damage * (counter ? 1.25 : 1)), point, dir, kind);
    if (counter && dealt > 0) { this.counterUntil = 0; this.hud.callout('Riposte +25%', 'counter'); }
    if (dealt > 0) {
      this.audio.hitTick();
      _e.copy(point).project(this.engine.camera);
      if (_e.z < 1) this.hud.damageNumber((_e.x * 0.5 + 0.5) * innerWidth, (-_e.y * 0.5 + 0.5) * innerHeight, dealt, !target.alive, target);
    }
    return dealt;
  }

  // Brackets and a health bar on the aimed-at target, or the one nearest the reticle.
  updateTargetHud() {
    const cam = this.engine.camera;
    let tg = this.aim.active ? this.aim.target : null;
    if (!tg && this.player.control && this.targets.size) {
      let bestA = 0.22;
      cam.getWorldDirection(_a);
      for (const t of this.targets) {
        if (!t.alive) continue;
        _b.subVectors(t.position, cam.position);
        const d = _b.length(), ang = Math.acos(clamp(_b.dot(_a) / d, -1, 1));
        if (d < 60 && ang < bestA) { bestA = ang; tg = t; }
      }
    }
    if (!tg || !this.player.control) { this.hud.setTarget(null); return; }
    _a.copy(tg.position).project(cam);
    if (_a.z > 1) { this.hud.setTarget(null); return; }
    const dist = cam.position.distanceTo(tg.position);
    const px = (tg.radius * 1.4 * innerHeight) / (2 * Math.tan((cam.fov * Math.PI) / 360) * dist);
    this.hud.setTarget({ x: (_a.x * 0.5 + 0.5) * innerWidth, y: (-_a.y * 0.5 + 0.5) * innerHeight, size: Math.max(22, px), health: tg.health / tg.maxHealth, locked: tg === this.aim.target, open: tg.openState?.() });
  }

  updateGhost(t) {
    for (const g of Object.values(this.ghost)) g.visible = false;
    this.path.visible = false;
    const a = this.aim, id = this.selected;
    // (`reticleOverride`: a story's aim with nothing armed, Part Nine's beam on Odym, says what the reticle shows)
    if (!a.active || this.wheelState || !this.player.control) { this.hud.setReticle(this.player.control && !this.wheelState ? this.reticleOverride?.() ?? null : null); return; }
    const g = this.ghost[id];
    if (!g) {
      // (the blast's: the ring's heat under the reticle, and why it won't light)
      const blast = id === 'blast', why = blast && this.burned ? '  · burned out' : a.valid ? '' : '  · low charge';
      this.hud.setReticle({ valid: a.valid && !(blast && this.burned), label: `${a.dist.toFixed(1)} m${why}`, heat: blast ? this.heat : null, burned: blast && this.burned });
      return;
    }
    g.userData.u.uTime.value = t;
    g.userData.valid(a.valid);
    if (id === 'fist') {
      // the next hook at the middle of its swing, and the arc it will sweep
      const side = this.hookSide(), gh = side === 'L' ? this.ghost.fistL : g;
      g.visible = false;
      gh.visible = true;
      gh.userData.u.uTime.value = t;
      gh.userData.valid(a.valid);
      if (side === 'S') {
        const point = smashPoint(this,a);
        for (const hand of [g,this.ghost.fistL]) {
          hand.visible = true;
          hand.userData.valid(a.valid);
          hand.userData.u.uTime.value = t;
          placeSmash(hand,point,a.travel,hand === g ? -1 : 1,1,1,0);
        }
        this.hud.setReticle({ valid:a.valid, label:a.valid ? 'Double smash' : 'Low charge' });
        return;
      }
      const H = hookFrame(a.from, a.travel, a.dist, a.point.y, side);
      H.at(0, gh);
      const p = this.path.geometry.attributes.position;
      for (let i = 0; i < ARC; i++) { H.pos(H.th0 + ((H.th1 - H.th0) * i) / (ARC - 1), _c); p.setXYZ(i, _c.x, _c.y, _c.z); }
      p.needsUpdate = true;
      this.path.material.color.copy(gh.userData.u.uColor.value);
      this.path.visible = true;
    } else if (id === 'hammer') {
      g.visible = true;
      hammerFrame(a.point, a.travel, hammerScale(a.dist), 0, g);
    } else if (id === 'wall') {
      g.visible = true;
      g.position.copy(a.point);
      g.rotation.set(0, a.yaw, 0);
    } else if (id === 'bubble') {
      if (this.tether || a.trap?.trapped) {
        const held = this.tether ?? a.trap.trapped;
        this.hud.setReticle({ valid: true, label: held.ent.name + (held.carry.beam ? ' · release to set down' : ' · hold to carry') });
        return;
      }
      g.visible = !!a.trap;
      if (a.trap) { g.position.copy(a.point); g.scale.setScalar(a.trap.radius); }
    } else if (id === 'shield' && !this.shield) {
      g.visible = true;
      this.shieldPose(g.position, g.quaternion);
    }
    const why = this.charge < this.need(id) ? '  · low charge' : id === 'bubble' ? '  · nothing to hold' : '  · no footing';
    const label = id === 'shield' ? '' : `${id === 'bubble' && a.trap ? `${a.trap.name} · ` : ''}${a.dist.toFixed(1)} m${a.valid ? '' : why}`;
    this.hud.setReticle({ valid: a.valid, label });
  }

  // ------------------------------------------------------------------------------- casting
  updateCast() {
    const input = this.input, id = this.selected, info = constructInfo(id), a = this.aim;
    if (this.shield?.quick && !this.shield.ending) {
      // behind the guard: a click drops it and strikes (block, then hit back)
      if (!input.hit('Mouse0') || id === 'shield') return;
      this.shield.release(true);
      this.guardLatch = true;
      this.cooldown = 0;
    }
    if (id === 'bubble' && a.trap?.trapped && a.valid && input.hit('Mouse0')) {
      this.tether = a.trap.trapped;
      return;
    }
    if (id === 'blast') {
      // held: it pours while the button's down; out of charge or burned out it stops
      const held = input.down('Mouse0');
      if (held && !this.blast && this.cooldown <= 0) {
        if (this.burned) { if (input.hit('Mouse0')) { this.audio.denied(); this.hud.callout('Too hot', 'block'); } }
        else if (this.spend(info.cost)) this.addConstruct((this.blast = new BlastConstruct(this)));
        else if (input.hit('Mouse0')) this.lowCharge();
      }
      if (this.blast) this.blast.firing = held;
      return;
    }
    if (id === 'gatling') {
      const held = input.down('Mouse0');
      if (held && !this.gatling && this.cooldown <= 0) {
        if (this.spend(info.cost)) this.addConstruct((this.gatling = new GatlingConstruct(this)));
        else if (input.hit('Mouse0')) this.lowCharge();
      }
      if (this.gatling) this.gatling.firing = held;
      return;
    }
    if (id === 'sword' || id === 'staff') {
      // the blade (or the staff) forms on the first click and stays in hand while it's armed
      if (input.hit('Mouse0')) {
        if (!this.sword) { if (this.spend(info.cost)) this.addConstruct((this.sword = new SwordConstruct(this, id))); else this.lowCharge(); }
        else this.sword.queue();
      }
      return;
    }
    if (id === 'shield') {
      const held = input.down('Mouse0');
      if (this.guardSpent || this.engine.time < this.guardUntil) return;
      if (held && !this.shield && this.cooldown <= 0 && this.spend(info.cost)) this.raiseShield();
      else if (held && !this.shield && input.hit('Mouse0') && this.charge < this.need(id)) this.lowCharge();
      if (!held && this.shield && this.shield.t > 0.35) this.shield.release();
      return;
    }
    if (id === 'fist') {
      // buffer one tap during recovery
      if (input.hit('Mouse0')) this.hook.queued = true;
      if (!this.hook.queued || this.cooldown > 0) return;
      this.hook.queued = false;
      if (!a.valid) { if (this.charge < this.need(id)) this.lowCharge(); else this.audio.denied(); return; }
      this.spend(info.cost);
      this.throwHook();
      return;
    }
    if (!input.hit('Mouse0') || this.cooldown > 0) return;
    if (!a.valid) { if (this.charge < this.need(id)) this.lowCharge(); else this.audio.denied(); return; }
    this.spend(info.cost);
    if (id === 'hammer') this.smash();
    else if (id === 'wall') this.raiseWall();
    else if (id === 'bubble') this.trapIt();
  }

  // the bubble round what's under the aim (four at most: the oldest lets go)
  trapIt() {
    const a = this.aim, ent = a.trap;
    if (!ent) return;
    this.castArm(ent.center(_a).clone(), 0.6);
    this.cooldown = 0.6;
    const live = this.live.filter((c) => c instanceof BubbleTrap && !c.ending);
    if (live.length >= 4) live[0].expire();
    const bubble = new BubbleTrap(this, ent);
    this.addConstruct(bubble);
    if (bubble.carry) this.tether = bubble;
    this.cast('bubble', { at: a.point.clone(), ent });
  }

  spend(n) {
    n *= this.mods.cost;
    if (this.charge < n) return false;
    this.charge -= n;
    if (this.charge < 20 && this.charge + n >= 20) this.say(LINES.ringBelow20.text);
    return true;
  }

  lowCharge() {
    this.audio.denied();
    this.say(LINES.ringLowCharge.text);
  }

  ringPos(out) {
    if (this.ring?.parent) return this.ring.getWorldPosition(out);
    return this.player.rig.bonePosition('hand_R', out);
  }

  // The ring arm thrusts toward a point, Hal turning to face it.
  castArm(target, hold = 0.45) {
    const p = this.player, sh = new THREE.Vector3(), aim = target.clone();
    p.turnTo(Math.atan2(aim.x - p.position.x, aim.z - p.position.z), 14);
    p.animator.reach('R', () => {
      p.rig.bonePosition('upperArm_R', sh);
      return sh.add(_e.copy(aim).sub(sh).normalize().multiplyScalar(0.75));
    }, { pole: new THREE.Vector3(-0.55, -0.75, -0.25), rate: 18 });
    this.armTimer = hold;
  }

  // Next strike in the chain. A pause resets to the right hook.
  hookSide() { return this.engine.time < this.hook.until ? this.hook.next : 'R'; }

  throwHook() {
    const a = this.aim, side = this.hookSide(), p = this.player;
    p.turnTo(Math.atan2(a.travel.x, a.travel.z), 14);
    this.cooldown = side === 'S' ? .94 : side === 'U' ? .46 : side === 'R' ? .34 : .39;
    this.hook.next = side === 'R' ? 'L' : side === 'L' ? 'U' : side === 'U' ? 'S' : 'R';
    this.hook.until = this.engine.time + 1.05;
    this.stats.strikes++;
    this.audio.punch();
    if (side === 'S') {
      const smash = new DoubleSmash(this,a);
      this.addConstruct(smash);
      this.cast('fist', { side:'both', smash:true, at:smash.point.clone(), radius:a.dist, target:a.target });
      return;
    }
    this.addConstruct(new HookStrike(this, hookFrame(a.from, a.travel, a.dist, a.point.y, side)));
    this.cast('fist', { side: side === 'U' ? 'R' : side, uppercut: side === 'U', at: a.point.clone(), radius: clamp(a.dist, ...HOOK.radius), target: a.target });
  }

  smash() {
    const a = this.aim;
    this.cast('hammer', { at: a.point.clone(), target: a.target });
    this.castArm(_a.copy(a.point).setY(a.point.y + 3), 0.8);
    this.cooldown = 0.9;
    this.stats.strikes++;
    this.addConstruct(new HammerStrike(this, a.point.clone(), a.travel.clone(), hammerScale(a.dist), a.body));
  }

  raiseWall() {
    const a = this.aim;
    this.castArm(_a.copy(a.point).setY(a.base + 1.2), 0.6);
    this.cooldown = 0.7;
    this.stats.walls++;
    const wall = new WallConstruct(this, a.point.clone(), a.yaw);
    this.addConstruct(wall);
    this.walls.push(wall);
    if (this.walls.filter((w) => !w.ending).length > 3) this.walls.find((w) => !w.ending).expire();
  }

  raiseShield(quick = false) {
    const now = this.engine.time;
    this.shield = new HeldShield(this, { quick, parry: now - (this.lastRaise ?? -9) > PARRY_REST });
    this.lastRaise = now;
    this.addConstruct(this.shield);
  }

  // The guard, whatever is armed: held on the right button or F, the shield goes up before Hal's
  // fist (a held gatling or blade goes away), and down when it's let go. A click behind it drops it
  // and strikes (`updateCast`); the button has to come up before it raises again.
  updateGuard(acting) {
    const input = this.input, held = acting && this.enabled.constructs && this.unlocked.has('shield') && (input.down('Mouse2') || input.down('KeyF'));
    if (!held) this.guardLatch = false;
    const s = this.shield;
    if (s?.quick && !s.ending && !held && s.t > 0.1) s.release(true);
    if (this.guardSpent || this.engine.time < this.guardUntil) return;
    if (!held || this.guardLatch || (s && !s.ending)) return;
    if (s?.ending && s.endT < 0.12) return;
    if (!this.spend(constructInfo('shield').cost)) { if (input.hit('Mouse2', 'KeyF')) this.lowCharge(); return; }
    this.gatling?.end();
    this.sword?.end();
    this.blast?.end();
    this.hook.queued = false;
    this.hook.next = 'R';
    if (s) { s.done = true; } // (the last one, still fading, makes way)
    this.raiseShield(true);
  }

  breakGuard(direction) {
    this.shield.release(true);
    this.guardUntil = this.engine.time + .92;
    this.guardSpent = true;
    this.strain = .42;
    this.hook.queued = false;
    this.player.receiveImpact(direction,12.5);
    this.director.shake(.36,.27);
    this.hud.callout('Guard broken · release', 'block');
  }

  // A blow meeting Hal's shield (an opponent's attack, from `from`, striking at `at`): 'parry' when
  // the shield went up just before it (see PARRY), 'block' otherwise, null if the shield isn't in
  // its way. Either way it does Hal no harm; a parry is loud (it stops time a moment, rings, flashes
  // and gives back a little charge).
  guardHit(from, at = from, force = 8, incoming = null) {
    const s = this.shield;
    if (!s?.blocks(from) && !(incoming && s && !s.ending && s.form > .5 && incoming.dot(s.normal) < -.15)) return null;
    const dir = incoming ? incoming.clone().normalize() : this.player.position.clone().sub(from).setY(0).normalize();
    if (dir.lengthSq() < .001) dir.copy(s.normal).negate();
    s.ripple(at);
    this.stats.blocks++;
    if (!s.fresh()) {
      const fatigue = Math.min(1,Math.max(0,s.t-.35));
      this.strain = (this.strain ?? 0) + force * (.034 + fatigue*.018);
      this.charge = Math.max(0,this.charge - force * (.23 + fatigue*.22) * this.mods.cost);
      this.audio.shieldHit(.9);
      this.input.rumble(.25,.4,90);
      if (this.strain >= 1 || this.charge <= 0) this.breakGuard(dir);
      else {
        this.player.receiveImpact(dir,Math.min(10,force*(.31+.24*fatigue)));
        this.hud.callout(this.strain > .65 ? 'Guard strained' : 'Blocked','block');
      }
      return 'block';
    }
    if (s.t < s.parryUntil) return 'parry'; // a volley shares one fixed reward window
    s.parryOk = false;
    s.parryUntil = s.t + .52;
    this.strain = 0;
    this.counterUntil = this.engine.time + 1.15;
    if (this.engine.time - (this.lastParry ?? -9) > 0.3) {
      this.lastParry = this.engine.time;
      this.hitStop = 0.16;
      this.director.shake(0.32, 0.3);
      this.flash.position.copy(at);
      this.flash.intensity = 16;
      this.parryFlash = 0.16; // (a flash of the grade, faded out in `update`)
      this.audio.parry();
      this.input.rumble(0.9, 0.5, 140);
      this.charge = Math.min(100, this.charge + 8);
      this.hud.callout('Parry', 'parry');
      this.stats.parries = (this.stats.parries ?? 0) + 1;
    }
    this.sparks.emit(60, (q, v) => {
      q[0] = at.x; q[1] = at.y; q[2] = at.z;
      v[0] = s.normal.x * 5 + (Math.random() - 0.5) * 7; v[1] = Math.random() * 5; v[2] = s.normal.z * 5 + (Math.random() - 0.5) * 7;
    }, { life: 0.55, size: [0.09, 0], color: [[3, 6, 3, 1], [0.2, 1.4, 0.5, 0]] });
    return 'parry';
  }

  // Where the held shield sits: in front of Hal's chest, square to where he faces.
  shieldPose(pos, quat) {
    const p = this.player;
    p.rig.bonePosition('chest', pos);
    const yaw = p.yaw;
    const pitch = clamp(_a.subVectors(this.director.look,this.director.pos).normalize().y, -.4, .94);
    const flat = Math.sqrt(1-pitch*pitch);
    _a.set(Math.sin(yaw)*flat,pitch,Math.cos(yaw)*flat);
    pos.addScaledVector(_a,.7).y -= .1;
    quat.setFromEuler(new THREE.Euler(-Math.asin(pitch),yaw,0,'YXZ'));
    return _a;
  }

  // An impulse from a blow: heavy things move less (capped impulse), light ones fly. One of the
  // scene's props (`physics.smash`) takes it as a blow first: it may dent, shatter or break loose,
  // and a heavy one is shoved past the usual cap (`give`); a fixed one stays where it is.
  shove(body, dir, at, k = 1, power = 14, cap = 700, kind = 'blow') {
    const item = this.physics.smash?.of(body);
    if (item) { this.physics.smash.blow(item, k * power, at, dir, kind); cap *= item.give; }
    if (!body.isDynamic()) return;
    const J = Math.min(body.mass() * power, cap) * k;
    _d.copy(dir).addScaledVector(UP, item?.give > 2 ? 0.2 : 0.35).normalize().multiplyScalar(J);
    // (a heavy prop is pushed level with its middle: it slides and rocks, it doesn't roll over every time)
    const y = item?.give > 2 ? THREE.MathUtils.lerp(at.y, body.worldCom().y, 0.7) : at.y;
    body.applyImpulseAtPoint({ x: _d.x, y: _d.y, z: _d.z }, { x: at.x, y, z: at.z }, true);
  }

  impact(point, dir, { body = null, water = false, hits = new Set(), radius = 2.2, damage = 45, splash = 30, power = 1, shake = 0.22, kind = 'blast' } = {}) {
    this.hitStop = 0.07 * Math.sqrt(power);
    this.director.shake(shake, 0.35 + 0.1 * (power - 1));
    this.audio.impact(power);
    const struck = [];
    for (const { body: b } of this.physics.dynamics) {
      const t = b.translation();
      const dist = Math.hypot(t.x - point.x, t.y - point.y, t.z - point.z);
      if (hits.has(b)) { struck.push(b); continue; }
      if (b !== body && dist > radius) continue;
      this.shove(b, dir, b === body ? point : t, (b === body ? 1.2 : 0.85 * (1 - dist / radius)) * power, 14, 700, kind);
      struck.push(b);
      const tg = this.targetOf(b);
      if (tg) this.dealDamage(tg, b === body ? damage : splash * (1 - dist / radius) + 8, _b.set(t.x, t.y, t.z), dir, kind);
    }
    this.flash.position.copy(point).addScaledVector(dir, -0.6);
    this.flash.intensity = 10;
    // green shards thrown back off the surface
    this.sparks.emit(70, (p, v) => {
      p[0] = point.x; p[1] = point.y; p[2] = point.z;
      _a.set(Math.random() - 0.5, Math.random() - 0.3, Math.random() - 0.5).normalize().multiplyScalar(2 + Math.random() * 7).addScaledVector(dir, -3);
      v[0] = _a.x; v[1] = _a.y + 1.5; v[2] = _a.z;
    }, { life: 0.7, size: [0.09, 0.0], color: [[1.2, 5, 2, 1], [0.1, 1.2, 0.4, 0]] });
    if (water) this.splashFx(point, 1);
    else this.dustFx(point, 16, 1.6);
    this.live.push(new Shockwave(this, point, _a.copy(dir).negate(), 1.5, 0.28));
    this.onImpact?.(point, struck);
  }

  // ------------------------------------------------------------------------------- effects
  formSparks(id, mesh, n = 30) {
    const s = this.samples[id];
    mesh.updateMatrixWorld(true);
    this.sparks.emit(n, (p, v) => {
      _a.copy(s[Math.floor(Math.random() * s.length)]).applyMatrix4(mesh.matrixWorld);
      p[0] = _a.x; p[1] = _a.y; p[2] = _a.z;
      v[0] = (Math.random() - 0.5) * 1.2; v[1] = Math.random() * 1.2; v[2] = (Math.random() - 0.5) * 1.2;
    }, { life: 0.45, size: [0.06, 0], color: [[1.5, 6, 2.5, 1], [0.2, 1.5, 0.5, 0]] });
  }

  dustFx(at, n = 20, speed = 1.5) {
    this.dust.emit(n, (p, v) => {
      const a = Math.random() * Math.PI * 2;
      p[0] = at.x + Math.cos(a) * 0.2; p[1] = at.y + 0.05; p[2] = at.z + Math.sin(a) * 0.2;
      v[0] = Math.cos(a) * speed * (0.5 + Math.random()); v[1] = Math.random() * 0.6; v[2] = Math.sin(a) * speed * (0.5 + Math.random());
    }, { life: 1.8, size: [0.35, 1.3], color: [[0.13, 0.11, 0.09, 0.55], [0.1, 0.09, 0.08, 0]] });
  }

  splashFx(at, scale = 1) {
    this.audio.splash(scale);
    this.spray.emit(Math.round(90 * scale), (p, v) => {
      const a = Math.random() * Math.PI * 2, r = Math.random() * 0.5 * scale;
      p[0] = at.x + Math.cos(a) * r; p[1] = (this.water ?? WATER) + 0.02; p[2] = at.z + Math.sin(a) * r;
      v[0] = Math.cos(a) * (0.5 + Math.random() * 2); v[1] = (2 + Math.random() * 4.5) * Math.sqrt(scale); v[2] = Math.sin(a) * (0.5 + Math.random() * 2);
    }, { life: 1.2, size: [0.07, 0.03], color: [[0.5, 0.65, 0.75, 0.7], [0.25, 0.35, 0.45, 0]] });
    this.live.push(new Shockwave(this, _a.set(at.x, (this.water ?? WATER) + 0.02, at.z), UP, 2.2 * scale, 0.9, new THREE.Color(0.35, 0.5, 0.6)));
  }

  takeoffFx() {
    const p = this.player.position;
    this.audio.takeoff();
    this.director.shake(0.14, 0.4);
    this.physics.burst(p, 2.2, 3.2, 1.4, 0.6);
    this.dustFx(p, 26, 2.4);
    this.live.push(new Shockwave(this, _a.copy(p).setY(p.y + 0.05), UP, 3.4, 0.45));
    this.sparks.emit(40, (q, v) => {
      const a = Math.random() * Math.PI * 2;
      q[0] = p.x + Math.cos(a) * 0.4; q[1] = p.y + 0.1; q[2] = p.z + Math.sin(a) * 0.4;
      v[0] = Math.cos(a) * 2; v[1] = 1 + Math.random() * 3; v[2] = Math.sin(a) * 2;
    }, { life: 0.6, size: [0.07, 0], color: [[1.2, 5, 2, 1], [0.1, 1.2, 0.4, 0]] });
  }

  landFx(v, soft) {
    const p = this.player.position;
    if (v > 9) {
      this.audio.land(1);
      this.director.shake(0.35, 0.5);
      this.physics.burst(p, 3, 4, 1.5, 0.8);
      this.dustFx(p, 34, 3);
      this.live.push(new Shockwave(this, _a.copy(p).setY(p.y + 0.05), UP, 4.5, 0.5));
    } else {
      this.audio.land(soft ? 0.35 : 0.5 + v / 20);
      this.dustFx(p, 10, 1.2);
    }
  }

  // ------------------------------------------------------------------------------- flight
  updateFlight(dt) {
    const p = this.player;
    p.canFly = this.enabled.flight && this.charge > 0.5 && !this.wheelState;
    const speed = p.flying ? p.vel.length() : 0;
    // (the Energy Blast pouring: the aura's light on his fist, lighting his arm and the suit)
    const pour = this.blast && !this.blast.ending ? this.blast.form : 0;
    this.aura.intensity = damp(this.aura.intensity, pour ? 5 * pour : p.flying ? 2.6 : 0, pour ? 24 : 4, dt);
    if (pour) this.aura.position.copy(this.blast.from);
    else if (p.rig) this.aura.position.copy(p.rig.bonePosition('chest', _a));
    if (!p.flying) { this.wind?.set(0); return; }
    this.wind ??= this.audio.airflow();
    this.wind.set(smooth(0, 20, speed));
    this.charge = Math.max(0, this.charge - dt * (0.12 + (p.boosting ? 0.35 : 0)) * this.mods.drain);
    if (this.charge <= 0) { p.stopFlying(true); this.say(LINES.ringDepleted.text); }
    // light trailing off the ring fist and the boots
    if (speed > 3 && dt > 0) {
      const n = speed > 12 ? 3 : 1;
      for (const bone of ['hand_R', 'foot_L', 'foot_R']) {
        p.rig.bonePosition(bone, _b);
        this.trail.emit(bone === 'hand_R' ? n + 1 : n, (q, v) => {
          q[0] = _b.x + (Math.random() - 0.5) * 0.06; q[1] = _b.y + (Math.random() - 0.5) * 0.06; q[2] = _b.z + (Math.random() - 0.5) * 0.06;
          v[0] = -p.vel.x * 0.15; v[1] = -p.vel.y * 0.15; v[2] = -p.vel.z * 0.15;
        }, { life: 0.45, size: [bone === 'hand_R' ? 0.07 : 0.045, 0], color: [[0.8, 4, 1.6, 0.9], [0.1, 1, 0.35, 0]] });
      }
    }
  }

  // ------------------------------------------------------------------------------- vitals
  updateVitals(dt, real) {
    if (!this.enabled.hud) return;
    this.lastHurt += dt;
    const p = this.player.position;
    for (const h of this.hazards) {
      if (h.active && !h.active()) continue;
      const c = h.position;
      if (Math.hypot(p.x - c.x, p.z - c.z) < h.radius && p.y < c.y + (h.height ?? 1.3) && p.y > c.y - 0.8) this.damage(h.dps * dt, null, 'fire');
    }
    if (this.lastHurt > this.healDelay && this.health < this.maxHealth && !this.dead) this.health = Math.min(this.maxHealth, this.health + this.healRate * (this.healBoost ?? 1) * dt);
    if (this.trickle && this.lastHurt > 8 && this.charge < 100 && this.enabled.hud) this.setCharge(this.charge + this.trickle * dt); // (willpower, out of a fight)
    this.hud.setHealth(this.health, this.maxHealth, real);
  }

  // Returns the damage taken. A raised shield facing the source blocks it; the uniform's aura
  // absorbs part of anything else.
  damage(amount, from = null, kind = 'hit', force = undefined, incoming = null) {
    if (!this.enabled.hud || this.dead || amount <= 0) return 0;
    const speed = force ?? (amount >= 18 ? 14 : amount >= 9 ? 7 : amount >= 4 ? 3 : 0);
    if (from && this.shield && this.guardHit(from,from,speed || 5,incoming)) return 0;
    if (kind !== 'fire' && speed && (incoming || from)) {
      const dir = incoming ?? this.player.position.clone().sub(from).addScaledVector(UP,1);
      this.player.receiveImpact(dir,speed);
    }
    amount *= this.suited ? 0.55 : 1;
    this.health = Math.max(0, this.health - amount);
    this.lastHurt = 0;
    const now = performance.now();
    if (kind !== 'fire' || now - (this.lastHurtFx ?? 0) > 450) {
      this.lastHurtFx = now;
      this.hurtFx = Math.min(0.85, this.hurtFx + (kind === 'fire' ? 0.3 : 0.2 + amount / 35));
      this.audio.hurt();
      this.hud.hurt();
      this.input.rumble(kind === 'fire' ? 0.2 : Math.min(1, 0.35 + amount / 30), 0.6, kind === 'fire' ? 120 : 200);
      if (kind !== 'fire') this.director.shake(0.25, 0.3);
    }
    if (this.health <= 0) { this.dead = true; this.onDeath?.(); }
    return amount;
  }

  // ------------------------------------------------------------------------------- ring voice
  say(text, { voice = true, hold } = {}) {
    const now = performance.now();
    if (this.lastSay === text && now - this.lastSayAt < 4000) return Promise.resolve();
    this.lastSay = text;
    this.lastSayAt = now;
    this.audio.ringBlip();
    this.hud.ringMessage(text, hold);
    return voice ? this.voice.speak(text, 'ring') : Promise.resolve();
  }

  updateMarker() {
    const m = this.markerTarget, cam = this.engine.camera;
    if (!m || !this.player.control) { this.hud.setMarker(null); return; }
    _a.copy(m.pos).project(cam);
    const behind = _a.z > 1;
    let x = _a.x, y = _a.y;
    if (behind) { x = -x; y = -y; }
    const off = behind || Math.abs(x) > 0.92 || Math.abs(y) > 0.86;
    if (off) { const s = 1 / Math.max(Math.abs(x) / 0.92, Math.abs(y) / 0.86, 1e-3); x *= s; y *= s; }
    const dist = this.player.position.distanceTo(m.pos);
    this.hud.setMarker((x * 0.5 + 0.5) * innerWidth, (-y * 0.5 + 0.5) * innerHeight, `${m.label}${dist > 3 ? ` · ${Math.round(dist)} m` : ''}`, off);
  }

  // A green streak from the muzzle to where a gatling round landed.
  tracer(from, to) {
    if (this.tracers.length >= 64) this.tracers.shift();
    const dir = to.clone().sub(from), len = dir.length();
    this.tracers.push({ from: from.clone(), dir: dir.divideScalar(Math.max(len, 1e-3)), len, t: 0 });
  }

  updateTracers(dt) {
    const SPEED = 220, L = 3.5;
    this.tracers = this.tracers.filter((tr) => (tr.t += dt) * SPEED < tr.len + L);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
    this.tracers.forEach((tr, i) => {
      const head = Math.min(tr.len, tr.t * SPEED), tail = Math.max(0, tr.t * SPEED - L);
      _a.copy(tr.from).addScaledVector(tr.dir, head);
      q.setFromUnitVectors(FACE, tr.dir);
      sc.set(1, 1, Math.max(0.01, head - tail));
      m.compose(_a, q, sc);
      this.tracerMesh.setMatrixAt(i, m);
    });
    this.tracerMesh.count = this.tracers.length;
    this.tracerMesh.instanceMatrix.needsUpdate = true;
  }

  // Refill (the lantern), e.g. over a tween.
  setCharge(v) { this.charge = clamp(v, 0, 100); this.hud.setCharge(this.charge); }

  clearConstructs() {
    for (const c of this.live) c.dispose();
    this.live = [];
    this.walls = [];
    this.strain = this.guardUntil = this.counterUntil = 0;
    this.guardSpent = false;
    this.lastRaise = this.lastParry = undefined;
    this.hook = { next:'R', until:0, queued:false };
    this.shield = null;
    this.gatling = null;
    this.sword = null;
    this.player.strafe = false;
    this.player.moveScale = 1;
  }
}

// ------------------------------------------------------------------------------------- constructs
// The hook: a giant fist swung round Hal in a level arc through where he aims, the ring's beam its
// arm. Everything in the arc it sweeps (from Hal's side out past the fist) is hit once, an area and
// not a point, and knocked the way the fist goes. A right hook comes in from his right; a click
// during it chains the left, from his left, harder. Hal throws the punch himself: the ring hand drawn
// back out to the side and whipped across in front, the chest turning into it.
const HOOK = { wind: 0.11, swing: 0.24, hold: 0.07, fade: 0.28, from: 1.25, to: 1.05, radius: [3, 11] };
const ARC = 24; // points in the aim's arc line
// The arc of a hook thrown from `from` (Hal's chest) toward `travel` (level), `dist` out, at `height`:
// angles from the aim's line (+ toward Hal's left); `pos(th)` on it, `at(th, obj)` places the fist.
function hookFrame(from, travel, dist, height, side) {
  const pivot = from.clone(), dir = travel.clone(), sign = side === 'R' ? 1 : -1;
  const R = clamp(dist, ...HOOK.radius), y = clamp(height, from.y - 1.4, from.y + 3);
  const S = clamp(R / 4.2, 1.18, 2.15);
  const upper = side === 'U';
  // Retract into the load, extend at contact and turn the wrist on exit.
  const pos = (th,out) => {
    const phase = th * sign;
    const reach = R * (1 - (upper ? .19 : .12) * phase * phase);
    const rise = upper ? 1.65 * phase + .36 * phase * phase : .26 * Math.sin(phase * 2);
    return out.copy(dir).applyAxisAngle(UP,upper ? .13 * th : th).multiplyScalar(reach).add(pivot).setY(y + rise);
  };
  const tangent = new THREE.Vector3();
  const along = (th,out) => {
    pos(th - sign*.015,tangent);
    return pos(th + sign*.015,out).sub(tangent).normalize();
  };
  const at = (th,obj) => {
    pos(th,obj.position);
    along(th,_hz);
    _hx.crossVectors(UP,_hz).normalize();
    _hy.crossVectors(_hz,_hx);
    obj.quaternion.setFromRotationMatrix(_hm.makeBasis(_hx,_hy,_hz));
    obj.rotateZ(upper ? Math.PI * .91 : sign * (.4 + .28 * Math.sin(th * sign)));
    obj.scale.setScalar(S * (1 - .16 * Math.min(1,th*th)));
  };
  return { pivot, dir, side, upper, sign, R, y, S, reach: 0.62 * S, th0: -sign * HOOK.from, th1: sign * HOOK.to, pos, along, at };
}

// Hal's ring arm through a hook, in his frame (x toward his left, y up, z ahead; the right hand's, the
// left's mirrored): the fist cocked by his shoulder, the elbow out and up, then whipped across in front
// at shoulder height, the elbow bent, and through.
// Hand position, torso yaw, weight drop and forward pitch keyed to the sweep.
const HOOK_HAND = [
  [0,[-.19,1.47,.24],[0,0,0]], [.11,[-.44,1.37,.02],[-.41,.074,.14]],
  [.22,[-.22,1.47,.57],[.18,.046,.12]], [.33,[.20,1.42,.39],[.55,.03,.06]],
  [.48,[-.08,1.46,.29],[.13,.02,.03]], [.69,[-.21,1.38,.22],[0,0,0]],
];
const UPPER_HAND = [
  [0,[-.21,1.4,.2],[0,0,0]], [.115,[-.36,1.03,.14],[-.42,.155,.23]],
  [.19,[-.24,1.22,.41],[-.06,.082,.11]], [.26,[-.11,1.62,.46],[.33,0,-.10]],
  [.36,[-.05,1.82,.24],[.44,0,-.13]], [.52,[-.2,1.53,.27],[.12,.026,.03]],
  [.7,[-.22,1.37,.2],[0,0,0]],
];

class FistArm {
  constructor(P, H) {
    Object.assign(this, { P, H });
    const left = H.side === 'L';
    this.id = left ? 'fistL' : 'fist';
    this.mesh = constructMesh(left ? P.geo.fistL : P.geo.fist, { uPattern: 0, uFadeZ: new THREE.Vector2(-1.5, -0.6) });
    this.mesh.userData.set('uForm', 0);
    this.beam = createBeam(0.035);
    P.scene.add(this.mesh, this.beam);
    this.ring = new THREE.Vector3();
    this.wrist = new THREE.Vector3();
    this.push = new THREE.Vector3();
    this.hand = new THREE.Vector3();
    const p = P.player, side = left ? 'L' : 'R';
    this.side = side;
    p.animator.reach(side, () => this.hand, { pole: new THREE.Vector3(left ? 0.85 : -0.85, H.upper ? -.9 : .34, -0.35), rate: 26 });
    P.armTimer = 0;
    P.hooks ??= {};
    P.hooks[side] = P.hooks.last = this; // (the newest hook owns its arm, and the chest)
  }

  dispose() {
    const p = this.P.player;
    this.mesh.removeFromParent();
    this.beam.removeFromParent();
    // Only the fist geometry is shared between casts.
    for (const part of this.mesh.children) part.material.dispose();
    this.beam.geometry.dispose();
    this.beam.material.dispose();
    const H = this.P.hooks;
    if (H[this.side] === this) {
      if (this.side !== 'R' || !this.P.shield) p.animator.reach(this.side, null, { rate: 8 });
      H[this.side] = null;
    }
    if (H.last === this) { p.animator.lean.yaw = 0; p.animator.punch = null; H.last = null; }
  }
}

class HookStrike extends FistArm {
  constructor(P,H) {
    super(P,H);
    const left = this.side === 'L';
    this.t = 0;
    this.k = 0; // time through the whole punch (the arm's keys)
    this.state = 'wind';
    this.th = H.th0;
    this.hits = new Set();
    this.landed = 0;
    this.damage = constructInfo('fist').damage[H.upper ? 2 : left ? 1 : 0];
    H.at(this.th, this.mesh);
  }

  update(dt, time) {
    const P = this.P, H = this.H, set = this.mesh.userData.set, bu = this.beam.userData.u;
    if (P.player.offBalance && this.state !== 'fade') { this.state = 'fade'; this.t = 0; }
    this.t += dt;
    this.k += dt;
    set('uTime', time);
    bu.uTime.value = time;
    P.ringPos(this.ring);
    if (this.state === 'wind') {
      // forming off to the side, drawn back
      const k = Math.min(1, this.t / HOOK.wind);
      set('uForm', k);
      bu.uOpacity.value = k;
      this.th = H.th0 - H.sign * 0.12 * k;
      if (this.t < 0.06) P.formSparks(this.id, this.mesh, 10);
      if (k >= 1) { this.state = 'swing'; this.t = 0; this.from = this.th; P.audio.whoosh(0.4, 0.95); }
    } else if (this.state === 'swing') {
      // round through the arc, fastest in the middle
      const k = Math.min(1, this.t / HOOK.swing), e = k < 0.5 ? 2 * k * k : 1 - 2 * (1 - k) ** 2;
      const prev = this.th;
      this.th = this.from + (H.th1 - this.from) * e;
      this.sweep(prev, this.th);
      if (this.hitWall(prev, this.th)) { this.state = 'hold'; this.t = 0; } // (stopped dead against it)
      else if (k >= 1) { this.state = 'hold'; this.t = 0; }
    } else if (this.state === 'hold') {
      this.th += H.sign * dt * 0.6;
      if (this.t > HOOK.hold) { this.state = 'fade'; this.t = 0; P.audio.dissolve(); }
    } else if (this.state === 'fade') {
      const k = Math.min(1, this.t / HOOK.fade);
      set('uForm', 1 - k);
      bu.uOpacity.value = Math.max(0, 1 - k * 1.6);
      this.th += H.sign * dt * 0.4;
      if (this.t < 0.1) P.formSparks(this.id, this.mesh, 6);
      if (k >= 1) this.done = true;
    }
    H.at(this.th, this.mesh);
    this.wrist.copy(this.mesh.position).addScaledVector(H.along(this.th, _a), -1.0 * H.S);
    this.beam.userData.span(this.ring, this.wrist);
    this.arm();
  }

  // his hand on its keys (mirrored for the left), the chest turning into the punch
  arm() {
    const p = this.P.player, root = p.rig.root, m = this.side === 'L' ? -1 : 1;
    const [h,[yaw,dip,pitch]] = sampleSwing(this.H.upper ? UPPER_HAND : HOOK_HAND,this.k);
    root.updateMatrixWorld(true);
    this.hand.set(h[0]*m,h[1],h[2]).applyMatrix4(root.matrixWorld);
    if (this.P.hooks.last !== this) return;
    p.animator.lean.yaw = yaw * m;
    const pose = p.animator.punch ??= {};
    pose.turn = yaw * m * .6;
    pose.roll = -m * dip * 1.2;
    pose.dip = p.flying ? 0 : dip;
    pose.pitch = pitch;
    pose.side = this.side;
  }

  // what the arc swept between two angles: targets take the blow once, loose things are knocked along
  sweep(a0, a1) {
    const P = this.P, H = this.H, lo = Math.min(a0, a1), hi = Math.max(a0, a1);
    H.along((a0 + a1) * .5, this.push);
    if (H.upper) this.push.copy(H.dir).multiplyScalar(.55).addScaledVector(UP,.84).normalize();
    if (H.upper) {
      H.pos(a0,this.upStart ??= new THREE.Vector3());
      H.pos(a1,this.upEnd ??= new THREE.Vector3());
    }
    const inArc = (pt, rad) => {
      if (H.upper) return segDist(pt,this.upStart,this.upEnd) <= H.reach + rad;
      _a.set(pt.x - H.pivot.x, 0, pt.z - H.pivot.z);
      const r = _a.length();
      if (r < 0.6 || r > H.R + H.reach + rad || Math.abs(pt.y - H.y) > H.reach + rad + 0.7) return false;
      _b.crossVectors(H.dir, _a);
      const th = Math.atan2(_b.y, H.dir.dot(_a)), pad = Math.min(0.6, (H.reach + rad) / r);
      return th >= lo - pad && th <= hi + pad;
    };
    for (const tg of P.targets) {
      if (!tg.alive || this.hits.has(tg) || !inArc(tg.position, tg.radius)) continue;
      this.hits.add(tg);
      if (tg.body) this.hits.add(tg.body);
      const dealt = P.dealDamage(tg, this.damage, tg.position, this.push, 'hook');
      if (dealt > 0 && tg.body?.isDynamic()) P.shove(tg.body, this.push, tg.position, H.upper ? 1.48 : .91, 14, 900);
      this.land(tg.position, true, dealt > 0);
    }
    const S = P.physics.smash;
    for (const e of P.physics.dynamics) {
      const body = e.body;
      if (this.hits.has(body) || P.targetOf(body)) continue;
      if (e.item) S.toWorld(e.item, e.item.center, _c); else { const t = body.translation(); _c.set(t.x, t.y, t.z); }
      if (!inArc(_c, e.radius ?? 0.4)) continue;
      this.hits.add(body);
      if (e.item) {
        // a prop: struck where the fist meets it, with weight (a moment's stop)
        const at = S.nearest(e.item, H.pos(this.th, _hw), _hw2);
        P.shove(body, this.push, at, 1.6, 16, 900, 'hook');
        if (this.landed++ === 0) { P.hitStop = this.side === 'L' ? 0.07 : 0.05; P.director.shake(0.22, 0.3); P.flash.position.copy(at); P.flash.intensity = 6; }
      } else {
        P.shove(body, this.push, _c, 1.6, 16, 900, 'hook');
        this.land(_c, false, false);
      }
    }
  }

  // The fist meeting something fixed (a wall, a column, a parked container): it stops there with a
  // crack of light and dust, and a prop takes the blow, instead of passing through. Found along the
  // fist's path this frame (its knuckles leading), level, so the floor it skims over doesn't count.
  hitWall(a0, a1) {
    const P = this.P, H = this.H, from = H.pos(a0, _hw), to = H.pos(a1, _hw3).addScaledVector(H.along(a1, _hw4), 0.45 * H.S);
    // (aimed at the ground, the fist skims it: the ray runs a little above it)
    from.y = Math.max(from.y, (P.ground?.(from.x, from.z) ?? 0) + 0.3);
    to.y = Math.max(to.y, (P.ground?.(to.x, to.z) ?? 0) + 0.3);
    const dir = to.sub(from), len = dir.length();
    if (len < 1e-4) return false;
    dir.divideScalar(len);
    const hit = P.physics.world.castRay(new RAPIER.Ray(from, dir), len, true, undefined, undefined, P.player.collider, undefined, (c) => {
      const b = c.parent();
      return !!b?.isFixed() && !c.isSensor() && !P.bounds?.has(c.handle) && !P.player.ignore.has(c.handle);
    });
    if (!hit) return false;
    const touch = _hw2.copy(from).addScaledVector(dir, hit.timeOfImpact);
    const item = P.physics.smash?.ofCollider(hit.collider);
    if (item && !this.hits.has(item.body)) { this.hits.add(item.body); P.physics.smash.blow(item, 1.6 * 16, touch, this.push, 'hook'); }
    if (this.landed++ === 0) { P.hitStop = 0.06; P.director.shake(0.3, 0.3); }
    P.dustFx(touch, 14, 1.8);
    P.flash.position.copy(touch);
    P.flash.intensity = 8;
    this.land(touch, false, false);
    return true;
  }

  // the blow landing: the first opponent it meets stops time a moment, shakes the view, flashes (loose
  // things it bats aside just throw sparks)
  land(at, target, hurt) {
    const P = this.P, left = this.side === 'L';
    if (!target) P.audio.impact(0.6);
    else if (this.landed++ === 0) {
      P.hitStop = this.H.upper ? .13 : left ? .095 : .065;
      P.director.shake(this.H.upper ? .48 : left ? .38 : .28,.35);
      P.audio.impact(left ? 1.5 : 1.2);
      P.flash.position.copy(at);
      P.flash.intensity = 10;
      P.live.push(new Shockwave(P, at.clone(), _d.copy(this.push).negate(), left ? 2.6 : 2, 0.3));
    }
    const push = this.push;
    P.sparks.emit(hurt ? 46 : 24, (q, v) => {
      q[0] = at.x; q[1] = at.y; q[2] = at.z;
      v[0] = push.x * 4 + (Math.random() - 0.5) * 6; v[1] = Math.random() * 4; v[2] = push.z * 4 + (Math.random() - 0.5) * 6;
    }, { life: 0.5, size: [0.08, 0], color: [[1.2, 5, 2, 1], [0.1, 1.2, 0.4, 0]] });
  }

}

// A single committed strike owns both arms. Freeze the aim on cast so a dodge can escape it.
function smashPoint(P,a) {
  const point = a.point.clone();
  const floor = Math.max(P.ground(point.x,point.z), P.water ?? WATER);
  point.y = point.y - floor <= 2.6 ? floor : point.y - .85;
  return point;
}

// Local +Z points out of the knuckles. Draw wide, lift, then close the gap at the floor.
function placeSmash(mesh,point,dir,sign,lift,drop,rebound) {
  const scale = 1.25 + .55 * lift;
  _hx.crossVectors(UP,dir).normalize();
  mesh.position.copy(point).addScaledVector(_hx,sign * (1.05 + .74*lift - .86*drop))
    .addScaledVector(dir,-1.15*(1-drop) + .38*Math.sin(Math.PI*drop));
  mesh.position.y += .535*scale + (1.35+2.45*lift)*(1-drop) + rebound;
  mesh.quaternion.setFromRotationMatrix(_hm.makeBasis(_hx,UP,dir));
  mesh.rotateX(.18 - .66*lift + 2.05*drop);
  mesh.rotateZ(sign * (.48 - .38*drop));
  mesh.scale.setScalar(scale);
}

const SMASH_HAND = [
  [0,[.24,1.34,.24],[0,0,0]], [.12,[.49,1.62,.17],[0,.09,.08]],
  [.27,[.17,2.07,.03],[0,0,-.23]], [.38,[.13,1.74,.55],[0,.05,.09]],
  [.47,[.15,.81,.62],[0,.245,.65]], [.57,[.17,.85,.59],[0,.22,.6]],
  [.73,[.27,1.11,.43],[0,.09,.19]], [.91,[.22,1.38,.22],[0,0,0]],
];

class DoubleSmash {
  constructor(P,a) {
    this.P = P;
    this.point = smashPoint(P,a);
    this.dir = a.travel.clone();
    this.arms = ['L','R'].map(side => new FistArm(P,{side}));
    this.t = 0;
  }

  update(dt,time) {
    const P = this.P, player = P.player;
    if (!this.landed && (player.offBalance || (P.shield && !P.shield.ending))) {
      this.done = true;
      return;
    }
    const prev = this.t, t = this.t += dt;
    const lift = smooth(0,.27,t), drop = clamp((t-.27)/.2) ** 2;
    const form = smooth(0,.13,t) * (1-smooth(.62,.91,t));
    const [hand,[,dip,pitch]] = sampleSwing(SMASH_HAND,t);
    player.rig.root.updateMatrixWorld(true);
    if (prev < .27 && t >= .27) P.audio.whoosh(1,.72);
    for (const arm of this.arms) {
      const sign = arm.side === 'L' ? 1 : -1;
      arm.hand.set(sign*hand[0],hand[1],hand[2]).applyMatrix4(player.rig.root.matrixWorld);
      placeSmash(arm.mesh,this.point,this.dir,sign,lift,drop,.32*smooth(.54,.86,t));
      arm.mesh.userData.set('uTime',time);
      arm.mesh.userData.set('uForm',form);
      if (t < .1) P.formSparks(arm.id,arm.mesh,8);
      arm.beam.userData.u.uTime.value = time;
      arm.beam.userData.u.uOpacity.value = form;
      arm.wrist.set(0,0,-1.15).applyQuaternion(arm.mesh.quaternion).multiplyScalar(arm.mesh.scale.x).add(arm.mesh.position);
      arm.beam.userData.span(arm.hand,arm.wrist);
    }
    if (P.hooks.last === this.arms[1]) {
      player.animator.lean.yaw = 0;
      const pose = player.animator.punch ??= {};
      Object.assign(pose,{ turn:0, roll:0, side:'both', dip:player.flying ? 0 : dip, pitch });
    }
    if (!this.landed && t >= .47) {
      this.landed = true;
      this.land();
    }
    if (t >= .91) this.done = true;
  }

  land() {
    const P = this.P, point = this.point;
    const down = this.dir.clone().multiplyScalar(.32).add(DOWN).normalize();
    const radius = 3.3;
    // Resolve targets once, including story actors without dynamic bodies.
    for (const tg of P.targets) {
      if (!tg.alive) continue;
      const delta = tg.position.clone().sub(point);
      const r = tg.radius ?? .4;
      if (delta.y < -r || delta.y > 3.25+r) continue;
      delta.y = 0;
      const distance = delta.length();
      if (distance > radius+r) continue;
      const direct = distance <= 1.45+r;
      const force = direct ? down : delta.normalize().addScaledVector(UP,.17).normalize();
      const damage = direct ? constructInfo('fist').damage[3] : 14 + 32*clamp(1-distance/radius);
      // Use the existing overhead heavy reaction and guard rules for direct hits.
      const dealt = P.dealDamage(tg,damage,tg.position,force,direct ? 'hammer' : 'hook');
      if (dealt > 0 && tg.body?.isDynamic()) P.shove(tg.body,force,tg.position,direct ? 1.65 : .65);
    }
    for (const {body} of P.physics.dynamics) {
      if (P.targetOf(body)) continue;
      const at = body.translation(), out = new THREE.Vector3().copy(at).sub(point);
      const d = out.length();
      if (d < radius) P.shove(body,out.setY(.45).normalize(),at,1.4*(1-d/radius));
    }
    P.hitStop = .155;
    P.director.shake(.66,.42);
    P.input.rumble(.95,.8,180);
    P.audio.impact(1.9);
    P.flash.position.copy(point).addScaledVector(UP,.65);
    P.flash.intensity = 18;
    P.live.push(new Shockwave(P,point.clone().addScaledVector(UP,.07),UP,radius,.46));
    if (point.y <= (P.water ?? WATER) + .02) P.splashFx(point,1.5);
    else if (point.y <= P.ground(point.x,point.z)+.12) P.dustFx(point,48,4.5);
    for (const arm of this.arms) P.formSparks(arm.id,arm.mesh,36);
  }

  dispose() { for (const arm of this.arms) arm.dispose(); }
}

// The hammer: it forms raised over the point, its handle leaning back toward Hal, and comes down
// about its pommel in a fifth of a second (accelerating, as a swung weight does), its face meeting
// the point; a heavy impact (hammer damage, a wide splash, a hard shove), a ring of dust, then it
// lifts a little and dissolves. A beam joins the ring to the pommel throughout.
class HammerStrike {
  constructor(P, point, travel, scale, body) {
    Object.assign(this, { P, point, travel, scale, body });
    this.mesh = constructMesh(P.geo.hammer, { uPattern: 1, uScale: 0.12, uEmblem: 1, outline: 0.02 });
    this.mesh.userData.set('uForm', 0);
    this.beam = createBeam(0.03);
    P.scene.add(this.mesh, this.beam);
    this.t = 0;
    this.state = 'form';
    this.hits = new Set();
    this.head = new THREE.Vector3();
    this.ring = new THREE.Vector3();
    this.phi = RAISED;
    P.audio.constructForm(1.0);
    P.audio.tone({ type: 'sawtooth', freq: 90, to: 240, attack: 0.25, peak: 0.05, dur: 0.4, wet: 0.5 });
  }

  update(dt, time) {
    const P = this.P, set = this.mesh.userData.set, bu = this.beam.userData.u;
    this.t += dt;
    set('uTime', time);
    bu.uTime.value = time;
    P.ringPos(this.ring);
    if (this.state === 'form') {
      const k = Math.min(1, this.t / 0.32);
      set('uForm', k);
      this.phi = RAISED + 0.15 * (1 - (1 - k) ** 2); // drawn back as it forms
      if (this.t < 0.1) P.formSparks('hammer', this.mesh, 14);
      bu.uOpacity.value = k;
      if (k >= 1) { this.state = 'swing'; this.t = 0; this.from = this.phi; P.audio.whoosh(0.9, 0.9); }
    } else if (this.state === 'swing') {
      const k = Math.min(1, this.t / 0.2);
      this.phi = this.from * (1 - k * k); // (no sweep on the way down: it comes from above, and the blow lands whole)
      if (k >= 1) {
        this.state = 'hold';
        this.t = 0;
        this.phi = 0;
        P.impact(this.point, _hd.crossVectors(UP, this.travel).normalize().add(DOWN).normalize(), { body: this.body, hits: this.hits, radius: 3.6, damage: constructInfo('hammer').damage, splash: 45, power: 1.8, shake: 0.55, kind: 'hammer' });
        P.dustFx(this.point, 46, 4.2);
        P.live.push(new Shockwave(P, this.point.clone().setY(this.point.y + 0.05), UP, 5, 0.55));
        P.physics.burst?.(this.point, 4, 4.5, 1.5, 0.5);
        P.audio.explosion(0.35);
      }
    } else if (this.state === 'hold') {
      this.phi = 0.05 * Math.min(1, this.t / 0.2);
      if (this.t > 0.22) { this.state = 'fade'; this.t = 0; P.audio.dissolve(); }
    } else if (this.state === 'fade') {
      const k = Math.min(1, this.t / 0.38);
      set('uForm', 1 - k);
      this.phi = 0.05 + 0.25 * k;
      bu.uOpacity.value = Math.max(0, 1 - k * 1.6);
      if (this.t < 0.1) P.formSparks('hammer', this.mesh, 6);
      if (k >= 1) this.done = true;
    }
    hammerFrame(this.point, this.travel, this.scale, this.phi, this.mesh, this.head);
    _hp.set(0, HAMMER.pommel, 0).applyMatrix4(this.mesh.matrix);
    this.beam.userData.span(this.ring, _hp);
  }

  dispose() {
    this.mesh.removeFromParent();
    this.beam.removeFromParent();
  }
}

// Where the hammer is at angle `phi` (0: its face on the point; RAISED: lifted up and over its
// pommel), for a swing at a point Hal faces along `travel`; sets the object's position, rotation and
// scale, and the head's centre into `head`. It swings across his view, its pommel to the right of
// the point, so from behind him it's a mallet seen side-on (swung down the line of sight it read as
// a pillar, then a barrel); raised, it leans back over him a little. Its scale grows with the
// distance.
const RAISED = 1.95, TILT = 0.35, DOWN = new THREE.Vector3(0, -1, 0);
const hammerScale = (dist) => clamp((dist - 0.6) / 2.8, 1.0, 1.7);
function hammerFrame(point, travel, S, phi, obj, head) {
  const len = (HAMMER.centre - HAMMER.pommel) * S;
  const left = _hs.crossVectors(UP, travel).normalize(), tilt = TILT * clamp(phi / RAISED, 0, 1.2);
  const up = _hu.copy(UP).multiplyScalar(Math.cos(tilt)).addScaledVector(travel, -Math.sin(tilt)); // leaning back over Hal
  const pommel = _hp.copy(point).addScaledVector(left, -len).addScaledVector(UP, HAMMER.face * S);
  const y = _hy.copy(left).multiplyScalar(Math.cos(phi)).addScaledVector(up, Math.sin(phi)); // pommel to head
  const x = _hx.copy(up).multiplyScalar(Math.cos(phi)).addScaledVector(left, -Math.sin(phi)); // the back face's way
  _hz.crossVectors(x, y);
  _hm.makeBasis(x, y, _hz);
  obj.quaternion.setFromRotationMatrix(_hm);
  obj.scale.setScalar(S);
  obj.position.copy(pommel).addScaledVector(y, -HAMMER.pommel * S);
  obj.updateMatrix();
  if (head) head.copy(obj.position).addScaledVector(y, HAMMER.centre * S);
}
const _hp = new THREE.Vector3(), _hs = new THREE.Vector3(), _hu = new THREE.Vector3(), _hz = new THREE.Vector3(), _hx = new THREE.Vector3(), _hy = new THREE.Vector3(), _hd = new THREE.Vector3(), _hm = new THREE.Matrix4();

// Held in front of Hal while the button is down. A kinematic body, so debris bounces off it; the
// player's controller and camera pass through it.
class HeldShield {
  constructor(P, { quick = false, parry = true } = {}) {
    this.P = P;
    this.quick = quick; // raised as the guard (not the armed construct)
    this.parryOk = parry;
    this.parryUntil = 0;
    this.mesh = constructMesh(P.geo.shield, { uPattern: 1, uScale: 0.13, uEmblem: 1, outline: 0.018 });
    this.mesh.userData.set('uForm', 0);
    P.scene.add(this.mesh);
    const world = P.physics.world;
    this.rb = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
    this.col = world.createCollider(RAPIER.ColliderDesc.cuboid(0.67, 0.86, 0.1).setRestitution(0.45), this.rb);
    P.player.ignore.add(this.col.handle);
    this.t = 0;
    this.ending = false;
    this.form = 0;
    this.hit = 0;
    this.normal = new THREE.Vector3();
    this.center = new THREE.Vector3();
    this.seen = new Map();
    this.hand = new THREE.Vector3();
    P.audio.shieldUp();
    this.hum = P.audio.hum();
    const p = P.player, rig = p.rig;
    p.animator.reach('R', () => {
      rig.bonePosition('chest', this.hand);
      return this.hand.addScaledVector(this.normal, 0.56).addScaledVector(_e.set(-this.normal.z, 0, this.normal.x), 0.1).setY(this.hand.y - 0.06);
    }, { pole: new THREE.Vector3(-0.8, -0.6, -0.1), rate: 16 });
  }

  update(dt, time) {
    const P = this.P, set = this.mesh.userData.set;
    this.t += dt;
    if (this.ending) this.endT += dt;
    this.form = this.ending ? 1 - Math.min(1, this.endT / 0.22) : Math.min(1, this.t / 0.18);
    set('uForm', this.form);
    set('uTime', time);
    this.normal.copy(P.shieldPose(this.center, this.mesh.quaternion));
    this.mesh.position.copy(this.center);
    this.mesh.scale.setScalar(0.7 + 0.3 * this.form);
    this.rb.setNextKinematicTranslation(this.center);
    this.rb.setNextKinematicRotation(this.mesh.quaternion);
    if (this.t < 0.12) P.formSparks('shield', this.mesh, 10);
    // debris striking the face: ripple and a ring
    for (const { body } of P.physics.dynamics) {
      const tr = body.translation();
      _a.set(tr.x - this.center.x, tr.y - this.center.y, tr.z - this.center.z);
      const depth = _a.dot(this.normal);
      if (depth < -0.2 || depth > 0.75) continue;
      _a.addScaledVector(this.normal, -depth);
      if (_a.length() > 0.95) continue;
      const lv = body.linvel(), toward = -(lv.x * this.normal.x + lv.y * this.normal.y + lv.z * this.normal.z);
      const last = this.seen.get(body) ?? -1;
      if (toward > 2 && this.t - last > 0.3) {
        this.seen.set(body, this.t);
        this.ripple(_b.set(tr.x, tr.y, tr.z));
        P.audio.shieldHit(Math.min(1, toward / 10));
        P.stats.blocks++;
      }
    }
    this.hit = Math.max(0, this.hit - dt * 2.4);
    set('uHit', this.hit);
    const drain = constructInfo('shield').drain + Math.min(14,Math.max(0,this.t-.4)*7);
    if (!this.ending && P.targets.size && this.t > .55 && this.t >= this.parryUntil) {
      P.strain = (P.strain ?? 0) + dt * .42;
      if (P.strain >= 1) P.breakGuard(this.normal.clone().negate());
      else if (P.strain > .63 && !this.warned) {
        this.warned = true;
        P.hud.callout('Release guard', 'block');
      }
    }
    if (!this.ending) {
      P.charge = Math.max(0, P.charge - drain * P.mods.cost * dt);
      if (P.charge <= 0) { this.release(); P.say('Charge depleted.'); }
    }
    if (this.ending && this.endT > 0.22) this.done = true;
  }

  blocks(from) { return !this.ending && this.form > 0.5 && _c.subVectors(from, this.center).normalize().dot(this.normal) > 0.15; }
  // just raised (see PARRY), or still ringing from a parry a moment ago
  fresh() { return (this.parryOk && this.t < PARRY + this.P.mods.parry) || this.t < this.parryUntil; }

  ripple(at) {
    this.hit = 1;
    this.mesh.userData.u.uHitPos.value.copy(at);
    this.P.sparks.emit(16, (p, v) => {
      p[0] = at.x; p[1] = at.y; p[2] = at.z;
      v[0] = this.normal.x * 2 + (Math.random() - 0.5) * 3; v[1] = Math.random() * 2; v[2] = this.normal.z * 2 + (Math.random() - 0.5) * 3;
    }, { life: 0.4, size: [0.06, 0], color: [[1.2, 5, 2, 1], [0.1, 1.2, 0.4, 0]] });
  }

  release(quick = false) {
    if (this.ending) return;
    this.ending = true;
    this.endT = 0;
    this.hum.stop();
    this.P.audio.dissolve();
    this.P.player.animator.reach('R', null, { rate: quick ? 12 : 7 });
    this.P.cooldown = quick ? 0.05 : 0.25;
  }

  dispose() {
    const P = this.P;
    P.physics.world.removeRigidBody(this.rb);
    P.player.ignore.delete(this.col.handle);
    this.mesh.removeFromParent();
    if (P.shield === this) P.shield = null;
  }
}

// A brick wall that rises out of the ground (a kinematic body, so it lifts what it comes up under),
// holds for its lifetime, then sinks and dissolves.
class WallConstruct {
  constructor(P, base, yaw) {
    this.P = P;
    this.base = base;
    this.mesh = constructMesh(P.geo.wall, { uPattern: 2, uScale: 0.34, outline: 0.025 });
    this.mesh.userData.set('uForm', 0);
    this.mesh.position.copy(base);
    this.mesh.rotation.y = yaw;
    P.scene.add(this.mesh);
    const h = WALL.height + WALL.buried;
    this.rb = P.physics.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(base.x, base.y - WALL.height, base.z).setRotation(this.mesh.quaternion));
    P.physics.world.createCollider(RAPIER.ColliderDesc.cuboid(WALL.width / 2, h / 2, WALL.depth / 2).setTranslation(0, h / 2 - WALL.buried, 0), this.rb);
    this.t = 0;
    this.life = constructInfo('wall').life;
    this.ending = false;
    P.audio.wallRise();
    P.director.shake(0.1, 0.4);
    const along = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    for (let i = -2; i <= 2; i++) P.dustFx(_a.copy(base).addScaledVector(along, i * 0.9), 5, 1.2);
  }

  expire() { if (!this.ending) { this.ending = true; this.endT = 0; this.P.audio.dissolve(); } }

  update(dt, time) {
    const set = this.mesh.userData.set;
    this.t += dt;
    set('uTime', time);
    let y;
    if (!this.ending) {
      const k = Math.min(1, this.t / 0.42), back = 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2; // ease out with a little overshoot
      y = this.base.y - WALL.height * (1 - back);
      set('uForm', Math.min(1, this.t / 0.3));
      if (this.t < 0.3) this.P.formSparks('wall', this.mesh, 8);
      if (this.t > this.life) this.expire();
    } else {
      this.endT += dt;
      const k = Math.min(1, this.endT / 0.7);
      y = this.base.y - WALL.height * 0.35 * k * k;
      set('uForm', 1 - k);
      if (k >= 1) this.done = true;
    }
    this.mesh.position.y = y;
    this.rb.setNextKinematicTranslation({ x: this.base.x, y, z: this.base.z });
  }

  dispose() {
    this.P.physics.world.removeRigidBody(this.rb);
    this.mesh.removeFromParent();
    const i = this.P.walls.indexOf(this);
    if (i >= 0) this.P.walls.splice(i, 1);
  }
}

// A sphere of light round someone or something (the user, 2026-11-19: "a bubble trap. It traps any
// entity in a bubble. It can be a car, it can be an NPC... It also acts as a shield for them... they
// cannot escape out of"). `ent` is what the story found under the aim (Roam.trappable): `center(out)`,
// `radius`, `name`, `hold(on)` (stopped where it is, and nothing hurts it), `criminal` (held until the
// police come: `free()` says when), `gone()`. The ball stops loose objects while Hal can pass through.
class BubbleTrap {
  constructor(P, ent) {
    this.P = P;
    this.ent = ent;
    this.r = ent.radius;
    this.mesh = constructMesh(P.geo.bubble, { uPattern: 1, uScale: 0.34, uOpacity: 0.42, outline: 0.018 }); // (thin: who's in it shows through)
    this.mesh.userData.set('uForm', 0);
    this.mesh.scale.setScalar(this.r);
    ent.center(this.mesh.position);
    P.scene.add(this.mesh);
    const w = P.physics.world, pos = this.mesh.position;
    this.rb = w.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(pos.x, pos.y, pos.z));
    this.col = w.createCollider(RAPIER.ColliderDesc.ball(this.r), this.rb);
    this.handles = [this.col.handle];
    if (ent.body) for (let i = 0; i < ent.body.numColliders(); i++) this.handles.push(ent.body.collider(i).handle);
    for (const handle of this.handles) P.player.bubblePass.add(handle);
    if (ent.move) this.carry = new BubbleCarry(this);
    this.t = 0;
    this.life = ent.criminal ? Infinity : constructInfo('bubble').life;
    this.ending = false;
    ent.trapped = this;
    ent.hold(true);
    P.audio.shieldUp?.();
  }

  expire() { if (!this.ending) { this.ending = true; this.endT = 0; this.P.audio.dissolve(); } }

  update(dt, time) {
    const set = this.mesh.userData.set, m = this.mesh;
    this.t += dt;
    set('uTime', time);
    if (this.ent.gone?.()) { this.done = true; return; }
    this.ent.center(m.position);
    this.carry?.update(dt, time);
    if (this.carry?.beam || this.carry?.landing) this.life += dt;
    this.rb.setNextKinematicTranslation(m.position);
    if (!this.ending) {
      set('uForm', Math.min(1, this.t / 0.35));
      m.scale.setScalar(this.r * (1 + Math.sin(time * 3.1) * 0.012));
      if (this.t < 0.35) this.P.formSparks('bubble', m, 10);
      if (this.t > this.life || this.ent.free?.()) this.expire();
    } else {
      this.endT += dt;
      const k = Math.min(1, this.endT / 0.5);
      set('uForm', 1 - k);
      m.scale.setScalar(this.r * (1 + 0.15 * k));
      if (k >= 1) this.done = true;
    }
  }

  dispose() {
    this.carry?.dispose();
    for (const handle of this.handles) this.P.player.bubblePass.delete(handle);
    this.P.physics.world.removeRigidBody(this.rb);
    this.mesh.traverse(o => o.material?.dispose());
    this.mesh.removeFromParent();
    if (this.ent.trapped === this) { this.ent.trapped = null; this.ent.hold(false); }
  }
}

// The rotary cannon, held at Hal's right hip with both hands on it. Holding the button spins the
// barrels up, then it fires hitscan rounds with tracers at the aim point (aim assist applies), each
// costing a little charge; let go and it spins down, and dissolves after a moment's rest.
class GatlingConstruct {
  constructor(P) {
    this.P = P;
    const G = P.geo.gatling;
    this.G = G;
    this.group = new THREE.Group();
    this.body = constructMesh(G.body, { uPattern: 0, outline: 0.012 });
    this.barrels = constructMesh(G.barrels, { uPattern: 0, outline: 0.01 });
    for (const m of [this.body, this.barrels]) m.userData.set('uForm', 0);
    this.group.add(this.body, this.barrels);
    this.flashSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: P.muzzleGlow, color: new THREE.Color(0.5, 2.2, 1), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
    this.flashSprite.position.copy(G.muzzle).z += 0.08;
    this.group.add(this.flashSprite);
    P.scene.add(this.group);
    this.t = 0;
    this.spin = 0;
    this.angle = 0;
    this.idle = 0;
    this.acc = 0;
    this.recoil = 0;
    this.firing = false;
    this.ending = false;
    this.info = constructInfo('gatling');
    this.muzzle = new THREE.Vector3();
    this.hands = { R: new THREE.Vector3(), L: new THREE.Vector3() };
    const p = P.player;
    p.animator.reach('R', () => this.group.localToWorld(this.hands.R.copy(G.grip)), { pole: new THREE.Vector3(-0.8, -0.5, -0.4), rate: 14 });
    p.animator.reach('L', () => this.group.localToWorld(this.hands.L.copy(G.fore)), { pole: new THREE.Vector3(0.7, -0.6, -0.2), rate: 14 });
    P.audio.constructForm(0.7);
    this.whine = P.audio.spin();
    this.place(0);
  }

  // At the hip on Hal's right, pointing at the aim point.
  place(dt) {
    const P = this.P, p = P.player;
    p.rig.bonePosition('chest', _a);
    const yaw = p.yaw;
    const fwd = _b.set(Math.sin(yaw), 0, Math.cos(yaw)), right = _c.set(-Math.cos(yaw), 0, Math.sin(yaw));
    _a.addScaledVector(right, 0.2).addScaledVector(fwd, 0.36).y -= 0.34;
    this.group.position.copy(_a);
    _d.copy(P.aim.active ? P.aim.point : _e.copy(_a).addScaledVector(fwd, 10));
    if (_d.distanceTo(_a) < 1.5) _d.copy(_a).addScaledVector(fwd, 10);
    this.group.lookAt(_d);
    this.group.translateZ(-this.recoil);
  }

  end() {
    if (this.ending) return;
    this.ending = true;
    this.endT = 0;
    this.whine.stop();
    this.P.audio.dissolve();
    const p = this.P.player;
    p.animator.reach('R', null, { rate: 7 });
    p.animator.reach('L', null, { rate: 7 });
    p.moveScale = 1;
  }

  update(dt, time) {
    const P = this.P, p = P.player;
    this.t += dt;
    if (this.ending) this.endT += dt;
    const form = this.ending ? 1 - Math.min(1, this.endT / 0.25) : Math.min(1, this.t / 0.18);
    for (const m of [this.body, this.barrels]) { m.userData.set('uForm', form); m.userData.set('uTime', time); }
    if (this.t < 0.15) P.formSparks('gatling', this.body, 8);
    if (!this.ending) {
      p.moveScale = this.firing ? 0.45 : 0.8;
      this.spin = damp(this.spin, this.firing ? 1 : 0, this.firing ? 5 : 2.2, dt);
      this.whine.set(this.spin);
      if (this.firing && this.spin > 0.7 && form >= 1) {
        this.idle = 0;
        this.acc += dt * this.info.rate;
        while (this.acc >= 1 && !this.ending) { this.acc -= 1; this.shoot(); }
      } else if (!this.firing && (this.idle += dt) > 1.4) this.end();
    } else this.spin = damp(this.spin, 0, 4, dt);
    this.angle += this.spin * 32 * dt;
    this.barrels.rotation.z = this.angle;
    this.recoil = damp(this.recoil, 0, 18, dt);
    this.flashSprite.material.opacity = Math.max(0, this.flashSprite.material.opacity - dt * 30);
    this.place(dt);
    if (this.ending && this.endT > 0.25) this.done = true;
  }

  shoot() {
    const P = this.P;
    if (!P.spend(this.info.perShot)) { P.lowCharge(); this.end(); return; }
    this.group.updateMatrixWorld(true);
    this.group.localToWorld(this.muzzle.copy(this.G.muzzle));
    const aim = P.aim.target ? P.aim.target.position : P.aim.point;
    const dir = _d.subVectors(aim, this.muzzle).normalize();
    dir.x += (Math.random() - 0.5) * 0.022; dir.y += (Math.random() - 0.5) * 0.022; dir.z += (Math.random() - 0.5) * 0.022;
    dir.normalize();
    const range = 60;
    const hit = P.physics.world.castRay(new RAPIER.Ray(this.muzzle, dir), range, true, undefined, undefined, P.player.collider, undefined, P.aimFilter);
    const end = this.muzzle.clone().addScaledVector(dir, hit ? hit.timeOfImpact : range);
    P.tracer(this.muzzle, end);
    if (hit) {
      const body = hit.collider.parent(), tg = body && P.targetOf(body);
      if (tg) P.dealDamage(tg, this.info.damage, end, dir, 'gatling');
      else if (body) P.shove(body, dir, end, 1, 2.5, 30, 'gatling');
      if (tg) tg.body.applyImpulse({ x: dir.x * 1.2, y: 0.2, z: dir.z * 1.2 }, true);
      P.sparks.emit(6, (q, v) => {
        q[0] = end.x; q[1] = end.y; q[2] = end.z;
        v[0] = -dir.x * 2 + (Math.random() - 0.5) * 3; v[1] = Math.random() * 2.5; v[2] = -dir.z * 2 + (Math.random() - 0.5) * 3;
      }, { life: 0.3, size: [0.05, 0], color: [[1.2, 5, 2, 1], [0.1, 1.2, 0.4, 0]] });
    }
    this.flashSprite.material.opacity = 1;
    this.flashSprite.scale.setScalar(0.28 + Math.random() * 0.2);
    this.recoil = 0.035;
    P.director.shake(0.035, 0.08);
    P.audio.gatShot();
  }

  dispose() {
    this.group.removeFromParent();
    if (this.P.gatling === this) this.P.gatling = null;
  }
}

// The Energy Blast (Constructs.js TIER2): while the button's held, the ring's light poured out of his fist at the aim,
// the ring arm out at it and the other hand bracing its wrist. It lands on the first thing in its way, a tick of damage
// at a time (rate a second), shoving and breaking what it meets; sparks, a glow and the flash light where it lands,
// steam off water. It drinks the charge while it pours and heats the ring: burned out it stutters, dies, and won't
// light again till the ring has cooled (RingPowers.heat).
class BlastConstruct {
  constructor(P) {
    this.P = P;
    this.info = constructInfo('blast');
    this.beam = createBlastBeam();
    const glow = (scale, color) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: P.muzzleGlow, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 })); s.scale.setScalar(scale); s.renderOrder = 24; return s; };
    this.muzzle = glow(0.6, new THREE.Color(0.45, 1.6, 0.8));
    this.landGlow = glow(1.4, new THREE.Color(0.4, 1.4, 0.7));
    P.scene.add(this.beam, this.muzzle, this.landGlow);
    Object.assign(this, { t: 0, acc: 0, ticks: 0, firing: true, ending: false, pouring: true, form: 0 });
    this.from = new THREE.Vector3();
    this.end_ = new THREE.Vector3();
    this.dir = new THREE.Vector3();
    this.normal = new THREE.Vector3(0, 1, 0);
    this.aimAt = new THREE.Vector3();
    this.hit = null;
    this.water = false;
    // the ring arm out at the aim, short of straight (held straight an arm shakes), the left hand on its wrist
    // (the fist held out from the chest, under the shoulder: the camera looks over that shoulder, and a beam from a
    // fist on its line showed only end on, a dot at the reticle)
    // (the left is solved first, so it takes the right hand's target, not where the right hand is before its IK: at
    // his hip)
    const p = P.player, sh = new THREE.Vector3(), hr = new THREE.Vector3(), hl = new THREE.Vector3(), along = new THREE.Vector3();
    const ringHand = (out) => { p.rig.bonePosition('upperArm_R', sh).y -= 0.2; along.copy(this.aimAt).sub(sh).normalize(); return out.copy(sh).addScaledVector(along, 0.56).add(_hw3.set(0, 0.06, 0)); };
    this.aimPoint(this.aimAt);
    p.animator.reach('R', () => ringHand(hr), { pole: new THREE.Vector3(-0.6, -0.8, -0.2), rate: 16 });
    p.animator.reach('L', () => ringHand(hl).addScaledVector(along, -0.11).add(_hw4.set(0, -0.045, 0)), { pole: new THREE.Vector3(0.7, -0.8, -0.1), rate: 12 });
    this.hum = P.audio.blastBeam?.() ?? { set() {}, stop() {} };
    P.audio.constructForm(0.8);
    P.director.shake(0.12, 0.2);
    P.cast('blast', { at: this.aimAt.clone(), target: P.aim.target });
  }

  aimPoint(out) { const a = this.P.aim; return out.copy(a.target ? a.target.position : a.point); }

  end() {
    if (this.ending) return;
    this.ending = true;
    this.pouring = false;
    this.endT = 0;
    this.hum.stop(0.25);
    const p = this.P.player;
    p.animator.reach('R', null, { rate: 7 });
    p.animator.reach('L', null, { rate: 7 });
    p.moveScale = 1;
  }

  // burned out: the ring sputters, smokes and dies
  burnOut() {
    const P = this.P;
    P.heat = 1;
    P.burned = true;
    P.hud.callout('Burned out', 'block');
    P.audio.burnout?.();
    P.ringPos(_hw);
    P.dust.emit(14, (q, v) => { q[0] = _hw.x; q[1] = _hw.y; q[2] = _hw.z; v[0] = (Math.random() - 0.5) * 0.6; v[1] = 0.5 + Math.random() * 0.6; v[2] = (Math.random() - 0.5) * 0.6; }, { life: 1.4, size: [0.08, 0.45], color: [[0.2, 0.24, 0.21, 0.5], [0.12, 0.13, 0.12, 0]] });
    P.sparks.emit(26, (q, v) => { q[0] = _hw.x; q[1] = _hw.y; q[2] = _hw.z; v[0] = (Math.random() - 0.5) * 4; v[1] = Math.random() * 3; v[2] = (Math.random() - 0.5) * 4; }, { life: 0.4, size: [0.05, 0], color: [[1, 4, 1.6, 1], [0.1, 1, 0.3, 0]] });
    this.end();
  }

  update(dt, time) {
    const P = this.P, p = P.player, info = this.info;
    this.t += dt;
    if (this.ending) this.endT += dt;
    if (!this.ending) {
      if (!this.firing) this.end();
      else {
        const drain = info.drain * P.mods.cost * dt;
        if (P.charge <= drain) { P.charge = 0; P.lowCharge(); this.end(); }
        else {
          P.charge -= drain;
          P.heat = Math.min(1, P.heat + dt / info.burn);
          if (P.heat >= 1) this.burnOut();
        }
      }
    }
    this.form = this.ending ? Math.max(0, 1 - this.endT / 0.18) : Math.min(1, this.t / 0.1);
    if (!this.ending) p.moveScale = 0.5;
    // from the ring at the aim, to the first thing in its way (or the water)
    P.ringPos(this.from);
    this.aimPoint(this.aimAt);
    const dir = this.dir.subVectors(this.aimAt, this.from);
    if (dir.lengthSq() < 0.25) dir.set(Math.sin(p.yaw), 0, Math.cos(p.yaw)); // (aimed at his own hand: straight ahead)
    dir.normalize();
    this.from.addScaledVector(dir, 0.1);
    const range = info.range[1];
    const hit = P.physics.world.castRayAndGetNormal(new RAPIER.Ray(this.from, dir), range, true, undefined, undefined, p.collider, undefined, P.aimFilter);
    let toi = hit ? hit.timeOfImpact : range;
    this.water = false;
    if (dir.y < -1e-3) { const tw = ((P.water ?? WATER) - this.from.y) / dir.y; if (tw > 0 && tw < toi) { toi = tw; this.water = true; } }
    this.hit = hit && !this.water ? hit : null;
    if (this.hit) this.normal.set(hit.normal.x, hit.normal.y, hit.normal.z); else this.normal.copy(dir).negate();
    const end = this.end_.copy(this.from).addScaledVector(dir, toi), landed = !!this.hit || this.water;
    // the beam: thinner and stuttering as the ring heats; a flicker in its width
    const heat = P.heat, flick = 0.9 + 0.1 * Math.sin(time * 61) * Math.sin(time * 23);
    this.beam.userData.span(this.from, end, P.engine.camera, 0.3 * this.form * (1 - 0.35 * heat) * flick);
    this.beam.userData.u.uTime.value = time;
    this.beam.userData.u.uOpacity.value = this.form;
    this.beam.userData.u.uHeat.value = heat;
    this.muzzle.position.copy(this.from);
    this.muzzle.material.opacity = this.form * (0.8 + 0.2 * Math.random());
    this.muzzle.scale.setScalar(0.5 + 0.2 * Math.random());
    this.landGlow.visible = landed;
    if (landed) {
      this.landGlow.position.copy(end).addScaledVector(dir, -0.15);
      this.landGlow.material.opacity = this.form * 0.85;
      this.landGlow.scale.setScalar(1.1 + 0.5 * Math.random());
      P.flash.position.copy(end).addScaledVector(dir, -0.5);
      P.flash.intensity = Math.max(P.flash.intensity, 9 * this.form * (0.8 + 0.4 * Math.random()));
    }
    this.hum.set(this.form, heat);
    if (this.ending) { if (this.endT > 0.2) this.done = true; return; }
    // where it lands: sparks thrown off it every frame, and the ticks
    if (landed && dt > 0) {
      const n = this.normal;
      P.sparks.emit(3, (q, v) => {
        q[0] = end.x; q[1] = end.y; q[2] = end.z;
        _hw.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(5).addScaledVector(n, 3 + Math.random() * 3);
        v[0] = _hw.x; v[1] = _hw.y + 1; v[2] = _hw.z;
      }, { life: 0.4, size: [0.07, 0], color: [[1.2, 5, 2, 1], [0.1, 1.2, 0.4, 0]] });
    }
    this.acc += dt * info.rate;
    while (this.acc >= 1) { this.acc -= 1; this.tick(end, dir); }
  }

  tick(end, dir) {
    const P = this.P, info = this.info;
    this.ticks++;
    P.director.shake(0.04, 0.1);
    if (this.water) { if (this.ticks % 3 === 0) P.splashFx(end, 0.35); return; }
    if (!this.hit) return;
    const body = this.hit.collider.parent(), tg = body && P.targetOf(body);
    if (tg) {
      P.dealDamage(tg, info.damage, end, dir, 'energy');
      if (tg.body?.isDynamic?.()) tg.body.applyImpulse({ x: dir.x * 2.5, y: 0.3, z: dir.z * 2.5 }, true);
    } else if (body && this.ticks % 2 === 0) P.shove(body, dir, end, 0.6, 10, 300, 'blast'); // (props: five blows a second)
    if (this.ticks % 4 === 0 && this.normal.y > 0.6) P.dustFx(end, 3, 1.4);
  }

  dispose() {
    for (const o of [this.beam, this.muzzle, this.landGlow]) o.removeFromParent();
    this.beam.geometry.dispose();
    this.beam.material.dispose();
    for (const s of [this.muzzle, this.landGlow]) s.material.dispose();
    if (this.P.blast === this) this.P.blast = null;
  }
}

// A sword of light in the ring hand. A click cuts; clicks in rhythm chain three cuts (a forehand
// diagonal, a backhand, an overhead chop that lands hardest). Each cut is a keyed path for the hand
// in Hal's own frame (x toward his left, y up, z forward), solved with the arm IK, with the blade's
// direction keyed alongside; the blade sweeps between frames, so a fast cut can't skip a target.
// Cutting at a target you aim at within a lunge, Hal throws himself at it.
const SWINGS = [
  { dur: 0.42, hit: [0.1, 0.27], dmg: 24, keys: [[0, [-0.3, 1.38, 0.18], [-0.35, 0.85, 0.35]], [0.09, [-0.36, 1.52, 0.06], [-0.5, 0.8, -0.3]], [0.25, [0.08, 1.04, 0.38], [0.75, -0.4, 0.55]], [0.42, [0.04, 1.06, 0.34], [0.55, -0.25, 0.8]]] },
  { dur: 0.42, hit: [0.09, 0.26], dmg: 24, keys: [[0, [0.04, 1.06, 0.34], [0.55, -0.25, 0.8]], [0.08, [0.12, 1.2, 0.26], [0.85, 0.15, 0.25]], [0.24, [-0.42, 1.18, 0.3], [-0.9, 0.08, 0.45]], [0.42, [-0.36, 1.14, 0.3], [-0.55, 0.35, 0.78]]] },
  { dur: 0.58, hit: [0.22, 0.36], dmg: 38, heavy: true, keys: [[0, [-0.36, 1.14, 0.3], [-0.55, 0.35, 0.78]], [0.16, [-0.16, 1.8, 0.04], [0.0, 0.55, -0.85]], [0.33, [-0.1, 1.08, 0.48], [0.0, -0.5, 0.86]], [0.58, [-0.24, 1.06, 0.36], [0.05, 0.45, 0.9]]] },
];
const GUARD = { hand: [-0.27, 1.06, 0.33], blade: [0.12, 0.62, 0.78] };
// The staff's (Sinestro's lesson on Korugar): wide sweeps across the front, right to left and back,
// then a stroke down from over the head. Both hands on it: the left one slides along the shaft.
const STAFF_SWINGS = [
  { dur: 0.5, hit: [0.12, 0.34], dmg: 18, push: 2.4, keys: [[0, [-0.28, 1.12, 0.28], [0.55, 0.55, 0.62]], [0.1, [-0.46, 1.2, 0.1], [-0.95, 0.12, 0.3]], [0.3, [0.0, 1.14, 0.5], [0.15, 0.05, 1.0]], [0.5, [0.34, 1.14, 0.26], [0.95, 0.1, 0.2]]] },
  { dur: 0.5, hit: [0.12, 0.34], dmg: 18, push: 2.4, keys: [[0, [0.34, 1.14, 0.26], [0.95, 0.1, 0.2]], [0.1, [0.4, 1.22, 0.12], [0.9, 0.2, -0.3]], [0.3, [0.0, 1.12, 0.5], [-0.15, 0.05, 1.0]], [0.5, [-0.4, 1.12, 0.24], [-0.95, 0.1, 0.25]]] },
  { dur: 0.62, hit: [0.24, 0.4], dmg: 30, push: 3.4, heavy: true, keys: [[0, [-0.4, 1.12, 0.24], [-0.95, 0.1, 0.25]], [0.18, [-0.12, 1.78, 0.02], [0.0, 0.6, -0.8]], [0.36, [-0.08, 1.02, 0.5], [0.0, -0.4, 0.92]], [0.62, [-0.26, 1.08, 0.34], [0.5, 0.5, 0.7]]] },
];
const STAFF_GUARD = { hand: [-0.28, 1.12, 0.28], blade: [0.55, 0.55, 0.62] };

class SwordConstruct {
  constructor(P, kind = 'sword') {
    this.P = P;
    this.kind = kind;
    this.swings = kind === 'staff' ? STAFF_SWINGS : SWINGS;
    this.guard = kind === 'staff' ? STAFF_GUARD : GUARD;
    this.blade = new Blade(P.scene, P.geo[kind]);
    this.info = constructInfo(kind);
    this.t = 0;
    this.swing = null; // { def, t, hits, n }
    this.combo = 0;
    this.ending = false;
    this.hand = new THREE.Vector3();
    this.dir = new THREE.Vector3(...this.guard.blade);
    this.edge = new THREE.Vector3(1, 0, 0);
    this.prevDir = new THREE.Vector3(...this.guard.blade);
    const p = P.player;
    this.target = new THREE.Vector3();
    p.animator.reach('R', () => this.target, { pole: new THREE.Vector3(-0.8, -0.55, -0.35), rate: 20 });
    // the staff in both hands: the left one 45 cm up the shaft
    this.left = new THREE.Vector3();
    if (kind === 'staff') p.animator.reach('L', () => this.left, { pole: new THREE.Vector3(0.8, -0.55, -0.35), rate: 18 });
    P.audio.constructForm(0.6);
    this.humSnd = P.audio.swordHum();
    this.queued = true; // the click that formed it also cuts
  }

  // a click: cut now, or as the next in the combo if one is under way
  queue() { if (!this.ending) this.queued = true; }

  // while a cut is in its hitting part (Sinestro's blade can be parried then)
  get cutting() { return !!this.swing && this.swing.t >= this.swing.def.hit[0] && this.swing.t <= this.swing.def.hit[1]; }

  start() {
    const P = this.P, p = P.player;
    if (!P.spend(this.info.perSwing)) { P.lowCharge(); this.queued = false; return; }
    const sw = this.swings;
    const n = this.swing && this.swing.t > this.swing.def.dur * 0.45 ? (this.swing.n + 1) % sw.length : this.combo;
    this.swing = { def: sw[n], t: 0, hits: new Set(), n };
    this.combo = (n + 1) % sw.length;
    this.queued = false;
    this.idle = 0;
    P.audio.swordSwing(n === 2 ? 1.3 : 1);
    // lunge at an aimed target that's close but out of reach
    const tg = P.aim.target;
    if (tg?.alive) {
      const d = _a.subVectors(tg.position, p.position), dist = d.length();
      if (dist > 1.7 && dist < this.info.range[1]) p.dash(d.normalize(), (dist - 1.4) / 0.2, 0.2);
    }
  }

  end() {
    if (this.ending) return;
    this.ending = true;
    this.endT = 0;
    this.humSnd.stop();
    this.P.audio.dissolve();
    this.P.player.animator.reach('R', null, { rate: 7 });
    if (this.kind === 'staff') this.P.player.animator.reach('L', null, { rate: 7 });
  }

  update(dt, time) {
    const P = this.P, p = P.player;
    this.t += dt;
    if (this.ending) this.endT += dt;
    this.blade.form = this.ending ? 1 - Math.min(1, this.endT / 0.25) : Math.min(1, this.t / 0.16);
    if (this.t < 0.14) P.formSparks(this.kind, this.blade.mesh, 6);
    if (!this.ending) {
      const sw = this.swing;
      if (sw) {
        sw.t += dt;
        // the next cut starts as this one follows through
        if (this.queued && sw.t > sw.def.dur * 0.55) this.start();
        else if (sw.t >= sw.def.dur) { this.swing = null; this.combo = 0; }
      } else if (this.queued && this.t > 0.1) this.start();
      if (!this.swing) this.idle = (this.idle ?? 0) + dt;
    }
    // the hand's path and the blade's direction, in Hal's frame
    const root = p.rig.root;
    root.updateMatrixWorld(true);
    let hand = this.guard.hand, dir = this.guard.blade;
    if (this.swing && !this.ending) [hand, dir] = sampleSwing(this.swing.def.keys, this.swing.t);
    this.target.set(hand[0], hand[1], hand[2]).applyMatrix4(root.matrixWorld);
    this.prevDir.copy(this.dir);
    root.getWorldQuaternion(_q);
    this.dir.set(dir[0], dir[1], dir[2]).normalize().applyQuaternion(_q);
    // the edge leads the cut
    _b.subVectors(this.dir, this.prevDir);
    if (_b.lengthSq() > 1e-6) this.edge.lerp(_b.normalize(), 0.5);
    _c.set(1, 0, 0).applyQuaternion(_q);
    if (!this.swing) this.edge.lerp(_c, 0.1);
    // in the fist: just past the wrist, along the forearm
    p.rig.bonePosition('hand_R', this.hand);
    p.rig.bonePosition('foreArm_R', _d);
    this.hand.addScaledVector(_e.subVectors(this.hand, _d).normalize(), 0.075);
    this.blade.place(this.hand, this.dir, this.edge);
    if (this.kind === 'staff') this.left.copy(this.hand).addScaledVector(this.dir, 0.45);
    this.blade.update(dt, time);
    this.humSnd.set(this.swing ? 1 : 0.35);
    if (this.cutting) this.cut();
    if (this.ending && this.endT > 0.25) this.done = true;
  }

  // sweep the blade from where it was to where it is: targets take the cut once per swing, loose
  // things get knocked aside
  cut() {
    const P = this.P, sw = this.swing, bl = this.blade;
    const dmg = sw.def.dmg;
    for (const tg of P.targets) {
      if (!tg.alive || sw.hits.has(tg)) continue;
      let best = Infinity;
      for (let k = 0; k <= 3; k++) {
        const f = k / 3;
        _a.lerpVectors(bl.prevBase, bl.base, f);
        _b.lerpVectors(bl.prevTip, bl.tip, f);
        best = Math.min(best, segDist(tg.position, _a, _b));
      }
      if (best > tg.radius + 0.12) continue;
      sw.hits.add(tg);
      const dir = _c.subVectors(tg.position, P.player.position).setY(0).normalize();
      if (tg.parry?.(P.player.position)) { P.audio.clash(); P.hitStop = 0.08; continue; }
      P.dealDamage(tg, dmg, tg.position, dir, this.kind);
      const push = (sw.def.heavy ? 9 : 4) * (sw.def.push ?? 1);
      tg.body?.applyImpulse({ x: dir.x * push * tg.body.mass() * 0.1, y: 0.6, z: dir.z * push * tg.body.mass() * 0.1 }, true);
      P.hitStop = sw.def.heavy ? 0.09 : 0.045;
      P.director.shake(sw.def.heavy ? 0.25 : 0.12, 0.25);
      P.audio.swordHit(sw.def.heavy ? 1.3 : 1);
      P.sparks.emit(sw.def.heavy ? 50 : 24, (q, v) => {
        q[0] = tg.position.x; q[1] = tg.position.y; q[2] = tg.position.z;
        v[0] = dir.x * 3 + (Math.random() - 0.5) * 5; v[1] = Math.random() * 4; v[2] = dir.z * 3 + (Math.random() - 0.5) * 5;
      }, { life: 0.45, size: [0.06, 0], color: [[1.2, 5, 2, 1], [0.1, 1.2, 0.4, 0]] });
    }
    for (const e of P.physics.dynamics) {
      const body = e.body;
      if (sw.hits.has(body) || P.targetOf(body)) continue;
      if (e.item) P.physics.smash.toWorld(e.item, e.item.center, _d); else { const t = body.translation(); _d.set(t.x, t.y, t.z); }
      if (segDist(_d, bl.base, bl.tip) > 0.45 + (e.item ? e.radius * 0.8 : 0)) continue;
      sw.hits.add(body);
      const at = e.item ? P.physics.smash.nearest(e.item, bl.tip, _e2) : _d;
      P.shove(body, _e.subVectors(_d, P.player.position).setY(0).normalize(), at, 0.6 * (sw.def.push ?? 1), 10, 400, this.kind);
    }
  }

  dispose() {
    this.blade.dispose();
    if (this.P.sword === this) this.P.sword = null;
  }
}

function sampleSwing(keys, t) {
  if (t <= keys[0][0]) return [keys[0][1], keys[0][2]];
  for (let i = 0; i < keys.length - 1; i++) {
    const [t0, h0, d0] = keys[i], [t1, h1, d1] = keys[i + 1];
    if (t < t1) {
      const k = (t - t0) / (t1 - t0), e = k * k * (3 - 2 * k);
      return [h0.map((v, j) => v + (h1[j] - v) * e), d0.map((v, j) => v + (d1[j] - v) * e)];
    }
  }
  const last = keys[keys.length - 1];
  return [last[1], last[2]];
}

// distance from point p to the segment a-b
function segDist(p, a, b) {
  _sd.subVectors(b, a);
  const k = clamp(_se.subVectors(p, a).dot(_sd) / Math.max(1e-6, _sd.lengthSq()));
  return _se.copy(a).addScaledVector(_sd, k).distanceTo(p);
}
const _q = new THREE.Quaternion(), _sd = new THREE.Vector3(), _se = new THREE.Vector3();

// An expanding ring of light (impacts, takeoffs), facing `normal`.
const RING_GEO = new THREE.RingGeometry(0.82, 1, 48);
class Shockwave {
  constructor(P, at, normal, size = 3, life = 0.4, color = new THREE.Color(0.18, 1.1, 0.45)) {
    this.mesh = new THREE.Mesh(RING_GEO, new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    this.mesh.position.copy(at);
    this.mesh.quaternion.setFromUnitVectors(FACE, normal.clone().normalize());
    this.mesh.renderOrder = 24;
    P.scene.add(this.mesh);
    Object.assign(this, { size, life, t: 0 });
  }
  update(dt) {
    this.t += dt;
    const k = Math.min(1, this.t / this.life);
    this.mesh.scale.setScalar(0.15 + this.size * (1 - (1 - k) ** 3));
    this.mesh.material.opacity = 0.8 * (1 - k) ** 2;
    if (k >= 1) this.done = true;
  }
  dispose() { this.mesh.removeFromParent(); this.mesh.material.dispose(); }
}
