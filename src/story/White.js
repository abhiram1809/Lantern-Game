import * as THREE from 'three';
import { wait, waitFor, tween, ease, onFrame } from '../engine/Time.js';
import { createRing, blackHand, deadPersonK, blackLantern } from '../characters/Characters.js';
import { still, POSES } from '../characters/Poses.js';
import { Particles } from '../fx/Particles.js';
import { glowTexture } from '../fx/Textures.js';
import { createShaft } from '../fx/GreenLight.js';
import { constructInfo } from '../powers/Constructs.js';
import { FIGHT as COSMOS_FIGHT } from '../scenes/Cosmos.js';
import { whiteRing } from './Exile.js';
import { ARCH, landFx } from './Rising.js';
import { NK } from './Nekron.js';
import { TITAN } from './Vessel.js';

// Part Ten's last chapter (`white`, mixed into story/Night.js; methods and state `wt`), the user's rework of the ending
// (2026-12-11). Hal's answer to Ganthet: every light there is, together, is white. On the island, round William Hand, every
// lantern there pours their light into one (Carol's violet, Indigo-1's, Atrocitus's red, Walker's blue, Larfleeze's
// orange, Sinestro's yellow, Kilowog's and Katma's green) while out among the galaxies Hal holds Nekron off (played); it goes
// white and into Hand, and "William Hand of Earth… live." (the comics' words, Hal's). His anchor cut, Nekron can be hurt, but
// there's too much of him; Hal makes White Lanterns of Carol, Indigo-1, Atrocitus, Saint Walker, Kilowog and Katma (the
// user's: everyone but Sinestro, Larfleeze, Ganthet and Sayd), they grow up into the sky to him, and seven lights banish
// Nekron into the dark between the galaxies (played: the beam held on him). Life goes out across everything after him:
// the stars he put out light again, and on the island the colour floods back, the grass and the flowers come up, the city's
// lights come on, the dead are at rest, and it's dawn. The banishment ends the part (the user's).
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const yawTo = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const { HAL_AT, NEK_AT, HOUSE } = NK;
const HAND_AT = NEK_AT.clone().add(V(-1.6, 0, 1.4));
const BALL = HAND_AT.clone().add(V(0, 3.4, 0)); // (the lights' one light, over him)
// who stands round him (by angle), and their light's colour
const CIRCLE = [
  ['carol', 0.0, [0.9, 0.3, 1.5]], ['indigo', 0.9, [0.55, 0.4, 1.6]], ['atro', 1.7, [1.6, 0.12, 0.05]], ['walker', 2.5, [0.35, 0.7, 1.6]],
  ['larf', 3.3, [1.6, 0.7, 0.1]], ['sin', 4.1, [1.6, 1.15, 0.2]], ['kw', 4.9, [0.3, 1.5, 0.55]], ['kt', 5.6, [0.3, 1.5, 0.55]],
];
const CHOSEN = ['carol', 'indigo', 'atro', 'walker', 'kw', 'kt']; // (the White Lanterns: the user's six)
const FIGHT_B = { time: 30 }, FIGHT_C = { time: 18 };
const HOLD = { fill: 10, wide: 3.2, leak: 0.3, pull: 0.5 };
const _a = V(0, 0, 0);
const _wc = new THREE.Color(0.95, 0.96, 1.0), _we = new THREE.Color(0.42, 0.43, 0.48), _wg = new THREE.Color(1.25, 1.3, 1.45);

export const WhiteChapter = {
  async buildWhite(stage) {
    if (!this.vs) await this.buildVessel(stage);
    this.wtFor();
  },

  wtFor() {
    if (this.wt) return this.wt;
    const nk = this.nk, vs = this.vs, street = nk.street, scene = street.scene, cs = vs.cosmos.scene, { engine } = this;
    const wt = (this.wt = {});
    // on the island: each one's light to the ball over Hand, the ball, its white down into him, his tether up to Nekron
    wt.beams = CIRCLE.map(([, , c]) => this.kpBeam(street, new THREE.Color(...c)));
    wt.ball = new THREE.Mesh(new THREE.SphereGeometry(0.9, 32, 20), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 1, 1), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    wt.ball.position.copy(BALL);
    wt.ball.visible = false;
    wt.ballGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0.2)'), color: new THREE.Color(1, 1, 1), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0 }));
    wt.ballGlow.position.copy(BALL);
    wt.ballGlow.scale.setScalar(4);
    wt.ballLight = new THREE.PointLight(0xffffff, 0, 16, 1.7);
    wt.ballLight.position.copy(BALL).add(V(0, 1, 1.5));
    scene.add(wt.ball, wt.ballGlow, wt.ballLight);
    wt.into = this.kpBeam(street, new THREE.Color(1.3, 1.32, 1.45));
    wt.motes = new Particles(1200, { additive: true, drag: 0.5, turbulence: 0.6, gravity: 0.4 });
    wt.trail = new Particles(600, { additive: true, drag: 1.2 });
    scene.add(wt.motes.points, wt.trail.points);
    // the six white rings (one per lantern), down out of the sky to them
    wt.rings = CHOSEN.map(() => { const r = whiteRing(createRing()); r.scale.setScalar(2.2); r.visible = false; scene.add(r); return r; });
    // a white light each, for once they're white, and the white round them (a soft halo behind each)
    wt.glows = CHOSEN.map(() => { const l = new THREE.PointLight(0xf4f6ff, 0, 5, 2); scene.add(l); return l; });
    wt.halos = CHOSEN.map(() => { const h = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,255,255,1)', 'rgba(235,240,255,0.25)'), color: new THREE.Color(0.9, 0.92, 1.0), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0 })); h.scale.setScalar(2.4); scene.add(h); return h; });
    // ---- out there: seven beams on him (his, and theirs), and the dark he's banished into
    wt.cBeams = [0, 1, 2, 3, 4, 5, 6].map(() => { const s = createShaft({ from: V(0, 0, 0), to: V(0, -1, 0), radiusFrom: 0.14, radiusTo: 0.3, color: new THREE.Color(1.1, 1.12, 1.2) }); s.visible = false; s.frustumCulled = false; cs.add(s); return s; });
    wt.void = new THREE.Mesh(new THREE.CircleGeometry(1, 96), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uK: { value: 0 }, uTime: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform float uK, uTime; varying vec2 vUv;
        void main() {
          vec2 d = vUv - 0.5; float r = length(d) * 2.0, a = atan(d.y, d.x);
          // (its edge ragged and moving; a burning band just inside it, tongues of it licking in; inside, nothing: black,
          // a faint indigo spiral far down in it; a thin glow just outside)
          float edge = 0.84 + 0.05 * sin(a * 7.0 + uTime * 1.3) + 0.035 * sin(a * 13.0 - uTime * 2.1) + 0.02 * sin(a * 29.0 + uTime * 3.7);
          float inside = 1.0 - smoothstep(edge - 0.012, edge + 0.004, r);
          float band = exp(-pow((r - edge + 0.03) / 0.045, 2.0));
          float tongues = pow(0.5 + 0.5 * sin(a * 11.0 + r * 30.0 - uTime * 4.0), 3.0) * smoothstep(edge - 0.28, edge, r) * inside;
          vec3 rimC = mix(vec3(0.3, 0.13, 0.78), vec3(0.85, 0.7, 1.35), band);
          float spiral = 0.5 + 0.5 * sin(a * 3.0 + log(max(r, 0.02)) * 8.0 + uTime * 1.6);
          vec3 c = vec3(0.012, 0.004, 0.03) * spiral * smoothstep(0.05, 0.7, r);
          c += rimC * (band * 1.1 + tongues * 0.4);
          float outer = exp(-pow(max(0.0, r - edge) / 0.05, 2.0)) * (1.0 - inside);
          c += vec3(0.38, 0.18, 0.85) * outer * 0.7;
          gl_FragColor = vec4(c, max(inside, outer * 0.75) * uK);
        }`,
    }));
    // (drawn after the galaxies' far layers, which take no depth: drawn before them, they showed through it)
    wt.void.renderOrder = 10;
    wt.void.visible = false;
    cs.add(wt.void);
    wt.cMotes = new Particles(1200, { additive: true, drag: 0.4, turbulence: 0.6 });
    cs.add(wt.cMotes.points);
    let t = 0;
    const run = (dt) => {
      if (!this.wtActive) return;
      t += dt;
      wt.motes.update(dt, t, engine.camera, engine.renderer);
      wt.trail.update(dt, t, engine.camera, engine.renderer);
      wt.cMotes.update(dt, t, engine.camera, engine.renderer);
      wt.void.material.uniforms.uTime.value = t;
      for (const b of wt.cBeams) if (b.visible) b.userData.uniforms.uTime.value = t;
      // (their white lights on them)
      CHOSEN.forEach((k, i) => {
        const c = this.wtWho(k), l = wt.glows[i], h = wt.halos[i];
        if (!c || !(wt.whiteK?.[k] > 0) || !c.holder.visible || c.holder.parent !== scene) { l.intensity = 0; h.visible = false; return; }
        c.rig.bonePosition('chest', l.position);
        h.visible = true; h.position.copy(l.position).add(V(0, 0.1, 0)); h.material.opacity = 0.2 * wt.whiteK[k] * (0.85 + 0.15 * Math.sin(t * 2 + i));
        l.position.add(V(0, 0.6, 0.8)); l.intensity = 0.9 * wt.whiteK[k];
      });
    };
    street.updaters.push(run);
    vs.cosmos.updaters.push(run);
    return wt;
  },

  // a close-up of one of them (Atrocitus is the convoy's figure: framed by his facing)
  wtClose(c, side = 1) { if (c.pivot) this.arkClose?.({ rig: c.rig, yaw: c.yaw }, 0.05, side, 3.0); else this.qwClose(c, 0.05, side); },

  wtWho(k) { const nk = this.nk, vs = this.vs; return k === 'kw' ? vs.kw : k === 'kt' ? vs.kt : k === 'atro' ? nk.atro : nk[k]; },

  // one of them in the white: their colour pulled toward it and lit from inside (their rings white too); `k` 0 .. 1
  wtWhiten(c, k, key) {
    if (!c) return;
    this.wt.whiteK = this.wt.whiteK ?? {};
    this.wt.whiteK[key] = k;
    c.rig.root.traverse((o) => {
      if (!o.isMesh) return;
      for (const m of [o.material].flat()) {
        if (!m?.color) continue;
        const b = (m.userData.wtBase ??= { c: m.color.clone(), e: m.emissive?.clone() ?? null, ei: m.emissiveIntensity ?? 0 });
        m.color.copy(b.c).lerp(_wc, 0.38 * k);
        if (m.emissive && b.e) { m.emissive.copy(b.e).lerp(_we, k); m.emissiveIntensity = b.ei + (0.16 - b.ei) * k; }
      }
    });
    const u = c.rig.u;
    if (u?.uGlowCol) { u.wtGlow0 ??= u.uGlowCol.value.clone(); u.uGlowCol.value.copy(u.wtGlow0).lerp(_wg, k); }
    if (c.ring && k > 0.5 && !c.ring.userData.wtWhite) { c.ring.userData.wtWhite = true; whiteRing(c.ring); }
    // (Atrocitus's own glow and lamp, red, to white)
    if (c.glow?.material?.color) { c.glow.userData.wt0 ??= c.glow.material.color.clone(); c.glow.material.color.copy(c.glow.userData.wt0).lerp(_wg, k); }
    if (c.light?.color) { c.light.userData.wt0 ??= c.light.color.clone(); c.light.color.copy(c.light.userData.wt0).lerp(_wc, k); }
  },

  // (started from its own checkpoint: the island and the galaxies as the vessel's chapter leaves them)
  async wtSetup(nk, vs) {
    const { player } = this;
    this.et.entityGone = true; // (its light is in Hal now: its shape isn't in the sky)
    this.vsSetup(nk, this.et);
    whiteRing(this.ring);
    this.et.setWhite?.(1);
    this.vsWhite(true);
    if (nk.sin) nk.sin.place(HAL_AT.clone().add(V(-4, 0, 1)), yawTo(HAL_AT, HAND_AT));
    for (const [c, at] of [[vs.kw, HAL_AT.clone().add(V(2.2, 0, 3.6))], [vs.kt, HAL_AT.clone().add(V(-6.0, 0, 1.0))]]) if (c) { c.holder.visible = true; c.place(at, yawTo(at, HAND_AT)); }
    player.place(HAL_AT, yawTo(HAL_AT, HAND_AT));
  },

  // ---- the chapter
  async whiteLanterns() {
    const { ui } = this;
    this.takeControl();
    ui.objective(null);
    ui.clock(this.save.info('white').clock);
    const playedOn = !!this.vs && this.vsActive;
    if (playedOn) await ui.fade(1, 0.5);
    if (!this.vs) {
      ui.loadStart('Part Ten · The White Lanterns', [['props', 'Loading Coast City', 2], ['people', 'The living, the dead and the lord of them', 3], ['entity', 'The first light', 1], ['vessel', 'The galaxies', 2], ['shaders', 'Getting the light right', 3]]);
      await this.buildWhite((k, x) => ui.loadStage(k, x));
    }
    const nk = this.nk, vs = this.vs, wt = this.wtFor();
    this.arActive = this.kpActive = this.lyActive = this.wkActive = this.lzActive = false;
    this.nkActive = this.etActive = this.vsActive = true;
    this.wtActive = true;
    if (!playedOn) { this.nkEnter(nk, HAL_AT.clone(), yawTo(HAL_AT, HAND_AT)); await this.wtSetup(nk, vs); }
    await this.wtGather(nk, vs, wt);
    await this.wtHoldOff(nk, vs, wt);
    await this.wtLive(nk, vs, wt);
    await this.wtCut(nk, vs, wt);
    await this.wtRings(nk, vs, wt);
    await this.wtBanish(nk, vs, wt);
    await this.wtBanished(nk, vs, wt);
    await this.wtDawn(nk, vs, wt);
    await this.wtEnd(nk, vs, wt);
  },

  // ---- 1. On the island, round Hand: every one of them, their light into one over him
  async wtGather(nk, vs, wt) {
    const { director, audio, player, ui } = this, h = nk.hand;
    if (vs.inCosmos) await this.vsCosmosOut(nk, this.et, vs);
    // (Hal's up there: on the street, only them)
    player.object.visible = false;
    if (h) { h.holder.visible = true; h.place(HAND_AT, yawTo(HAND_AT, HAL_AT)); h.anim.play(still(POSES.kneel, 0.4), 0); h.anim.lookAt(() => V(1000, 1500, -2300), 0.4); }
    vs.tetherOn = true; vs.tetherK = 1;
    // everyone round him, their ring hands up at the ball
    CIRCLE.forEach(([k, a]) => {
      const c = this.wtWho(k); if (!c) return;
      const air = k === 'atro', at = HAND_AT.clone().add(V(Math.cos(a) * 4.6, air ? 2.6 : 0, Math.sin(a) * 4.6));
      c.holder.visible = true;
      c.mode = 'script';
      c.place(at, yawTo(at, HAND_AT));
      c.anim.play(air ? still(POSES.hover, 0.4) : c.loco, 0.2);
      c.anim.lookAt(() => BALL, 0.5);
    });
    if (nk.larf) this.nkHug(nk, true);
    const gp = HAND_AT.clone().add(V(-7.5, 0, 3.0));
    nk.gan.root.visible = true; nk.gan.root.position.copy(gp); nk.gan.root.rotation.y = yawTo(gp, HAND_AT);
    if (nk.sayd) { const sp = HAND_AT.clone().add(V(-8.6, 0, 1.4)); nk.sayd.holder.visible = true; nk.sayd.place(sp, yawTo(sp, HAND_AT)); }
    director.cut(HAND_AT.clone().add(V(-8.5, 3.4, 9.5)), HAND_AT.clone().add(V(0, 1.8, 0)), 50);
    ui.loadEnd?.();
    await ui.fade(0, 0.6);
    await this.gClose(nk.gan, 0.05, 0.3, 30);
    await this.gSay('ganWt10', nk.gan);
    if (nk.sin) { this.qwClose(nk.sin, 0.05, -1); await this.kpSay(nk.sin, 'sinWt10'); }
    if (nk.larf) { this.qwClose(nk.larf, 0.05, 1); await this.kpSay(nk.larf, 'larWt10'); }
    // the lights in, one by one, to the ball
    wt.ball.visible = true;
    const from = (k) => { const c = this.wtWho(k); if (!c) return null; if (k === 'larf') return nk.orange?.position.clone().add(V(0, 0.4, 0)) ?? c.head(); if (k === 'atro') return c.rig.bonePosition('head', V(0, 0, 0)).add(V(Math.sin(c.yaw) * 0.25, -0.12, Math.cos(c.yaw) * 0.25)); return c.ring?.getWorldPosition(V(0, 0, 0)) ?? c.rig.bonePosition('hand_R', V(0, 0, 0)); };
    CIRCLE.forEach(([k]) => { const c = this.wtWho(k); if (c && k !== 'larf' && k !== 'atro') this.etAim(c, () => BALL); });
    director.cut(HAND_AT.clone().add(V(6.5, 1.4, 7.0)), BALL.clone().add(V(0, -1.0, 0)), 54);
    director.move(HAND_AT.clone().add(V(5.5, 2.4, 6.0)), BALL.clone(), 6, ease.inOut, 52);
    audio.constructForm?.(1.0);
    wt.gatherK = 0;
    wt.gather = onFrame(() => {
      CIRCLE.forEach(([k], i) => { const f = from(k); const on = f && i < (wt.gatherN ?? 0); wt.beams[i].set(on ? f : null, BALL, 0.85); });
      const k = wt.gatherK, t = this.engine.time;
      wt.ball.material.opacity = 0.2 + 0.6 * k;
      wt.ball.scale.setScalar(0.4 + 0.6 * k);
      // (the colours turning in it, whiter the fuller it is)
      wt.ball.material.color.setRGB(1 - 0.4 * (1 - k) * (0.5 + 0.5 * Math.sin(t * 3)), 1 - 0.4 * (1 - k) * (0.5 + 0.5 * Math.sin(t * 3 + 2)), 1 - 0.4 * (1 - k) * (0.5 + 0.5 * Math.sin(t * 3 + 4)));
      wt.ballGlow.material.opacity = 0.15 + 0.25 * k;
      wt.ballLight.intensity = 2 + 4 * k;
    });
    for (let i = 0; i < CIRCLE.length; i++) { wt.gatherN = i + 1; audio.constructForm?.(0.5); await wait(0.45); }
    if (nk.carol) { this.qwClose(nk.carol, 0.05, 1); await this.kpSay(nk.carol, 'carolWt10'); }
  },

  // ---- 2. Out there: hold him off them while it fills (played)
  async wtHoldOff(nk, vs, wt) {
    const { hud, powers, player, engine } = this;
    await this.vsCosmosIn(nk, this.et, vs);
    player.object.visible = true;
    this.vsTitan(nk, COSMOS_FIGHT.nekron.clone(), yawTo(COSMOS_FIGHT.nekron, player.position));
    nk.nekron.anim.lookAt(this.headOf(player.rig), 0.4);
    this.director.cut(player.position.clone().add(V(3, 2.5, 8)), COSMOS_FIGHT.nekron.clone().add(V(0, 8, 0)), 50);
    await this.ui.fade(0, 0.4);
    this.vsBossStart(nk, vs, { phase: 'sealed' });
    powers.setCharge(100);
    Object.assign(powers.enabled, { hud: true, constructs: true, flight: true });
    hud.show(true);
    if (!powers.selected) powers.arm(constructInfo('fist'));
    powers.addTarget(vs.tg);
    player.camExtra = 6;
    this.giveControl('Hold Nekron off');
    const floor = onFrame(() => (powers.health = Math.max(powers.health, 20)));
    const t0 = engine.time;
    let told = 0;
    const run = onFrame(() => {
      const k = Math.min(1, (engine.time - t0) / FIGHT_B.time);
      wt.gatherK = k;
      hud.towers([{ name: 'William Hand', integrity: k, wreckers: 0, down: false }]);
      if (told === 0 && k > 0.3) { told = 1; this.sgLine('nekWt10', nk.nekron.rig); }
      if (told === 1 && k > 0.6) { told = 2; this.sgLine('ganWt11', null); }
    });
    await waitFor(() => engine.time - t0 >= FIGHT_B.time);
    run(); floor();
    await this.vsBossHold(vs);
    this.takeControl();
    hud.towers(null); hud.show(false); hud.boss(null);
  },

  // ---- 3. White, and into him: "William Hand of Earth… live." The black off him; the tether snaps
  async wtLive(nk, vs, wt) {
    const { director, audio, engine, player } = this, h = nk.hand, g = engine.gradeUniforms;
    await this.vsCosmosOut(nk, this.et, vs);
    player.object.visible = false;
    wt.gatherK = 1;
    director.cut(HAND_AT.clone().add(V(-3.8, 1.2, 4.6)), BALL.clone().lerp(HAND_AT, 0.4).add(V(0, 0.8, 0)), 48);
    await this.ui.fade(0, 0.4);
    // (his voice through every ring there)
    await this.say('halWt2');
    const chest = () => h.rig.bonePosition('chest', V(0, 0, 0));
    audio.riser?.(1.6, 0.4);
    await tween(1.6, (k) => wt.into.set(BALL, chest(), 0.95 * Math.min(1, k * 3)), ease.linear);
    // the gasp: his back arched, the black down off him, his ring gone to pieces
    g.uFlash.value = 0.55;
    tween(0.8, (k) => (g.uFlash.value = 0.55 * (1 - k)), ease.out).catch(console.warn);
    audio.impact?.(1.3);
    h.anim.play(still(ARCH, 0.2), 0.1);
    director.cut(chest().add(V(-1.6, 0.2, 2.4)), chest(), 40);
    await tween(2.0, (k) => blackHand(h.rig, 1 - k), ease.inOut);
    if (h.ring) { const p = h.ring.getWorldPosition(V(0, 0, 0)); h.ring.visible = false; nk.ash.emit(30, (q, v) => { q[0] = p.x; q[1] = p.y; q[2] = p.z; v[0] = (Math.random() - 0.5) * 3; v[1] = Math.random() * 2; v[2] = (Math.random() - 0.5) * 3; }, { life: 1.2, size: [0.06, 0.02], color: [[0.05, 0.04, 0.06, 1], [0.02, 0.02, 0.03, 0]] }); }
    // (the tether snaps: whipped up into the sky)
    audio.snap?.(1.2);
    await tween(0.6, (k) => (vs.tetherK = 1 - k), ease.in);
    vs.tetherOn = false;
    wt.into.set(null);
    wt.gather?.(); wt.gather = null;
    for (const b of wt.beams) b.set(null);
    CIRCLE.forEach(([k]) => { const c = this.wtWho(k); if (c && k !== 'larf' && k !== 'atro') this.etAim(c, null); });
    tween(1.0, (k) => { wt.ball.material.opacity = 0.8 * (1 - k); wt.ballGlow.material.opacity = 0.4 * (1 - k); wt.ballLight.intensity = 6 * (1 - k); }, ease.out).then(() => (wt.ball.visible = false)).catch(console.warn);
    h.anim.play(still(POSES.kneel, 0.4), 0.5);
    h.anim.lookAt(() => nk.gan.bonePosition('head', V(0, 0, 0)), 0.4);
    this.qwClose(h, 0.05, 1);
    await this.kpSay(h, 'handWt1');
    // the sky: him reeling up there
    director.cut(HAND_AT.clone().add(V(-2.0, 1.0, 4.0)), V(1000, 1300, -2300), 60);
    await this.ringSay('ringWt10');
  },

  // ---- 4. Out there: he can be hurt now, slowly, and there's too much of him (played, short)
  async wtCut(nk, vs, wt) {
    const { hud, powers, player, engine } = this;
    await this.vsCosmosIn(nk, this.et, vs);
    player.object.visible = true;
    this.vsTitan(nk, COSMOS_FIGHT.nekron.clone(), yawTo(COSMOS_FIGHT.nekron, player.position));
    this.director.cut(player.position.clone().add(V(3, 2.5, 8)), nk.nekron.holder.position.clone().add(V(0, 4, 0)), 50);
    await this.ui.fade(0, 0.4);
    this.qwClose(nk.nekron, 0.05, 0.35);
    await this.kpSay(nk.nekron, 'nekWt3');
    this.vsBossStart(nk, vs, { phase: 'cut' });
    Object.assign(powers.enabled, { hud: true, constructs: true, flight: true });
    hud.show(true);
    if (!powers.selected) powers.arm(constructInfo('fist'));
    powers.addTarget(vs.tg);
    player.camExtra = 6;
    this.giveControl('Fight Nekron');
    const floor = onFrame(() => (powers.health = Math.max(powers.health, 20)));
    const t0 = engine.time;
    wait(7).then(() => this.ringSay('ringWt11')).catch(console.warn);
    await waitFor(() => engine.time - t0 >= FIGHT_C.time);
    floor();
    await this.vsBossHold(vs);
    this.takeControl();
    hud.show(false); hud.boss(null);
    this.halClose(0.05);
    await this.say('halWt10');
    void wt;
  },

  // ---- 5. Six white rings out of his, and down to them: White Lanterns; up to him
  async wtRings(nk, vs, wt) {
    const { director, audio, player, engine } = this, g = engine.gradeUniforms;
    // (his ring up, the six out of it, away toward the Sun's star)
    player.autoAnim = false;
    player.animator.play(still(POSES.ringForward, 0.3), 0.25);
    const f = V(Math.sin(player.yaw), 0, Math.cos(player.yaw)), r = V(f.z, 0, -f.x);
    director.cut(player.position.clone().addScaledVector(f, 3.4).addScaledVector(r, 1.2).add(V(0, 1.4, 0)), player.position.clone().add(V(0, 1.4, 0)), 44);
    await this.say('halWt11');
    const sol = vs.cosmos.sol(V(0, 0, 0)), from = this.ring.getWorldPosition(V(0, 0, 0));
    const cr = CHOSEN.map(() => { const m = whiteRing(createRing()); m.scale.setScalar(4); vs.cosmos.scene.add(m); return m; });
    audio.ringChime?.();
    director.cut(from.clone().add(V(-2.5, 1.0, 4.0)), sol.clone(), 50);
    await tween(1.6, (k) => cr.forEach((m, i) => { const a = (i / cr.length) * Math.PI * 2; m.position.lerpVectors(from, sol, ease.in(k)).add(V(Math.cos(a) * 2 * Math.sin(k * Math.PI), Math.sin(a) * 2 * Math.sin(k * Math.PI), 0)); m.rotation.set(k * 9 + i, k * 7, 0); wt.cMotes.emit(1, (q, v) => { q[0] = m.position.x; q[1] = m.position.y; q[2] = m.position.z; v[0] = v[1] = v[2] = 0; }, { life: 0.6, size: [0.3, 0], color: [[1.3, 1.3, 1.4, 1], [0.4, 0.4, 0.5, 0]] }); }), ease.linear);
    for (const m of cr) m.removeFromParent();
    player.animator.play(player.loco, 0.3);
    player.autoAnim = true;
    // ---- the island: each ring down out of the sky to one of them
    await this.vsCosmosOut(nk, this.et, vs);
    player.object.visible = false;
    for (const [k] of CIRCLE) { const c = this.wtWho(k); if (c && !CHOSEN.includes(k)) c.anim.lookAt(() => V(0, 300, 0), 0.4); }
    director.cut(HAND_AT.clone().add(V(-9, 2.2, 10)), HAND_AT.clone().add(V(0, 6, 0)), 56);
    await this.ui.fade(0, 0.3);
    for (let i = 0; i < CHOSEN.length; i++) {
      const key = CHOSEN[i], c = this.wtWho(key), ring = wt.rings[i];
      if (!c) continue;
      const hand = () => c.rig.bonePosition('hand_R', V(0, 0, 0)), top = hand().add(V(-30 + i * 12, 160, -60));
      c.anim.lookAt(() => ring.position, 0.6);
      ring.visible = true;
      this.wtClose(c, i % 2 ? -1 : 1);
      audio.whoosh?.(0.5, 0.3);
      await tween(0.9, (k) => { ring.position.lerpVectors(top, hand(), ease.out(k)); ring.rotation.set(k * 8, k * 6, 0); wt.trail.emit(2, (q, v) => { q[0] = ring.position.x; q[1] = ring.position.y; q[2] = ring.position.z; v[0] = v[1] = v[2] = 0; }, { life: 0.5, size: [0.25, 0], color: [[1.3, 1.3, 1.45, 1], [0.4, 0.4, 0.5, 0]] }); }, ease.linear);
      ring.visible = false;
      audio.ringChime?.();
      g.uFlash.value = 0.25;
      tween(0.4, (k) => (g.uFlash.value = 0.25 * (1 - k)), ease.out).catch(console.warn);
      await tween(0.9, (k) => this.wtWhiten(c, k, key), ease.inOut);
      const line = { carol: 'carolWt11', indigo: 'igWt10', atro: 'atroWt11', walker: 'walkerWt10', kw: 'kwWt10', kt: 'ktWt10' }[key];
      if (line) await (c.pivot ? this.say(line) : this.kpSay(c, line));
      if (key === 'indigo') this.ringSay('ringWt7');
    }
    if (nk.larf) { this.qwClose(nk.larf, 0.05, 1); await this.kpSay(nk.larf, 'larWt11'); }
    // up: six streaks of white off the street into the sky
    director.cut(HAND_AT.clone().add(V(-4, 0.8, 7)), HAND_AT.clone().add(V(0, 10, 0)), 64);
    audio.takeoff?.();
    const ups = CHOSEN.map((k) => this.wtWho(k)).filter(Boolean);
    const p0s = ups.map((c) => c.holder.position.clone());
    await tween(2.0, (k) => ups.forEach((c, i) => { const e = ease.in(Math.min(1, Math.max(0, k * 1.3 - i * 0.05))); c.holder.position.copy(p0s[i]).add(V(0, 200 * e * e, 0)); if (Math.random() < 0.7) wt.trail.emit(2, (q, v) => { q[0] = c.holder.position.x; q[1] = c.holder.position.y; q[2] = c.holder.position.z; v[0] = v[1] = v[2] = 0; }, { life: 0.6, size: [0.5, 0], color: [[1.3, 1.3, 1.4, 1], [0.5, 0.5, 0.55, 0]] }); }), ease.linear);
    for (const c of ups) c.holder.visible = false;
  },

  // ---- 6. Seven of them out there; every light on him at once (played: hold it on him)
  async wtBanish(nk, vs, wt) {
    const { director, player, powers, engine, input, hud, ui } = this, n = nk.nekron, cs = vs.cosmos.scene;
    await this.vsCosmosIn(nk, this.et, vs);
    player.object.visible = true;
    const np = COSMOS_FIGHT.nekron.clone(), hp = player.position.clone();
    this.vsTitan(nk, np, yawTo(np, hp));
    n.anim.lookAt(this.headOf(player.rig), 0.4);
    // the six beside him, in a line either side, white
    const toN = np.clone().sub(hp).setY(0).normalize(), side = V(toN.z, 0, -toN.x);
    const six = CHOSEN.map((k) => this.wtWho(k)).filter(Boolean);
    wt.six = six;
    six.forEach((c, i) => {
      cs.add(c.holder);
      const s = (i % 2 ? 1 : -1) * (2.6 + Math.floor(i / 2) * 2.4), at = hp.clone().addScaledVector(side, s).addScaledVector(toN, -Math.abs(s) * 0.25).add(V(0, (i % 3) * 0.6 - 0.4, 0));
      c.holder.visible = true;
      c.holder.scale.setScalar(1);
      c.yaw = yawTo(at, np);
      c.holder.position.copy(at).add(V(0, c.pivot ? 0 : c.hips, 0));
      c.holder.rotation.set(0, c.yaw, 0, 'YXZ');
      c.anim.play(still(POSES.hover, 0.4), 0.2);
      c.anim.lookAt(() => n.head(), 0.5);
    });
    // (their animators out here: the street's frame doesn't run)
    wt.carryOff = onFrame((dt) => { for (const c of six) if (c.holder.parent === cs) { if (c.pivot) c.update?.(dt, 0); else { c.body.update(dt); c.anim.update(dt); } } });
    director.cut(hp.clone().addScaledVector(toN, -9).add(V(0, 3.5, 0)), np.clone().add(V(0, 8, 0)), 56);
    await ui.fade(0, 0.5);
    await this.say('halWt12');
    // his: hold the white on him; theirs on him too while his is
    const shoulder = player.shoulder;
    player.shoulder = 0.85;
    player.camExtra = 6;
    Object.assign(powers.enabled, { hud: true, constructs: false, flight: false });
    powers.holster();
    let k = 0, on = false, held = false, t = 0;
    powers.reticleOverride = () => ({ valid: on || !held, label: `${Math.round(k * 100)}%` });
    this.giveControl('Hold the light on Nekron');
    hud.tutorial({ kicker: 'Among the galaxies', n: 1, of: 1, title: 'White', html: '<b>Hold the mouse button</b> and keep your light on him. His dark pulls your aim off him: hold it there.' });
    const cam = engine.camera, fwd = V(0, 0, 0), toR = V(0, 0, 0), aimPt = V(0, 0, 0), pos = V(0, 0, 0);
    const beam = (s, a, b, o) => { if (!a) { s.visible = false; return; } s.visible = true; s.position.copy(a); s.lookAt(b); s.rotateX(-Math.PI / 2); s.scale.set(1.2, a.distanceTo(b), 1.2); s.userData.uniforms.uOpacity.value = o; };
    const run = onFrame((dt) => {
      t += dt;
      n.rig.bonePosition('chest', pos);
      vs.nekAura.position.copy(pos).addScaledVector(_a.copy(pos).sub(engine.camera.position).normalize(), 3 * TITAN.scale);
      vs.nekAura.material.opacity = 0.55 * (1 - 0.5 * k);
      // (him fighting it: swaying, pushed back toward the dark behind him as it fills)
      n.holder.position.copy(np).add(V(0, n.hips * TITAN.scale, 0)).addScaledVector(side, 2.2 * Math.sin(t * 0.7) + 0.8 * Math.sin(t * 2.3)).addScaledVector(toN, 3 * k).add(V(0, 1.2 * Math.sin(t * 0.9), 0));
      held = player.control && input.down('Mouse0');
      const cp = Math.cos(player.camPitch);
      fwd.set(-Math.sin(player.camYaw) * cp, -Math.sin(player.camPitch), -Math.cos(player.camYaw) * cp);
      toR.subVectors(pos, cam.position);
      aimPt.copy(cam.position).addScaledVector(fwd, Math.max(2, toR.dot(fwd)));
      on = held && aimPt.distanceTo(pos) < HOLD.wide;
      if (held) { player.camYaw += (Math.sin(t * 1.9) * 0.6 + Math.sin(t * 3.3 + 2) * 0.4) * HOLD.pull * dt; player.camPitch += Math.sin(t * 2.1 + 0.5) * 0.12 * dt; }
      k = clamp(k + (on ? dt / HOLD.fill : -dt * HOLD.leak), 0, 1);
      wt.banishK = k;
      // (the light in him, the Entity's, screaming at him as it fills; him straining against it)
      if (k > 0.45 && !wt.screamA) { wt.screamA = true; this.audio.cosmicScream?.(3.6, 0.45, 0.15); }
      if (k > 0.85 && !wt.screamB) { wt.screamB = true; this.audio.cosmicScream?.(4.0, 0.55, 0); this.audio.strain?.(2.4, 0.4); }
      hud.towers([{ name: 'The white', integrity: k, wreckers: 0, down: false }]);
      const f = this.ring.getWorldPosition(_a);
      beam(wt.cBeams[0], held ? f : null, on ? pos : aimPt, 0.85);
      six.forEach((c, i) => beam(wt.cBeams[i + 1], on || k > 0.05 ? c.rig.bonePosition('hand_R', V(0, 0, 0)) : null, pos, 0.7 * Math.min(1, k * 4 + (on ? 0.4 : 0))));
      if (on && Math.random() < 0.6) wt.cMotes.emit(2, (q, v) => { q[0] = pos.x + (Math.random() - 0.5) * 3; q[1] = pos.y + (Math.random() - 0.5) * 4; q[2] = pos.z + (Math.random() - 0.5) * 3; v[0] = (Math.random() - 0.5) * 3; v[1] = (Math.random() - 0.5) * 3; v[2] = (Math.random() - 0.5) * 3; }, { life: 0.6, size: [0.4, 0], color: [[1.3, 1.3, 1.4, 1], [0.4, 0.4, 0.5, 0]] });
    });
    wait(3).then(() => this.sgLine('kwWt11', vs.kw?.rig ?? null)).catch(console.warn);
    await waitFor(() => k >= 1);
    run();
    powers.reticleOverride = null;
    player.shoulder = shoulder;
    this.takeControl();
    hud.towers(null); hud.tutorial(null); hud.show(false);
    for (const s of wt.cBeams) s.visible = false;
  },

  // ---- 7. Into the dark between the galaxies: the white through him, his scythe gone, the dark behind him, him into it
  async wtBanished(nk, vs, wt) {
    const { director, audio, engine } = this, n = nk.nekron, g = engine.gradeUniforms;
    this.player.camExtra = 0;
    tween(2.0, (k) => (vs.nekAura.material.opacity = 0.3 * (1 - k)), ease.out).catch(console.warn);
    const np = n.holder.position.clone().sub(V(0, n.hips * TITAN.scale, 0)), back = np.clone().sub(this.player.position).setY(0).normalize();
    const at = np.clone().addScaledVector(back, 14).add(V(0, 9, 0));
    wt.void.visible = true;
    wt.void.position.copy(at);
    wt.void.lookAt(this.player.position);
    const mid = np.clone().lerp(this.player.position, 0.5), across = V(back.z, 0, -back.x);
    director.cut(mid.clone().addScaledVector(across, 26).add(V(0, 6, 0)), np.clone().add(V(0, 8, 0)), 52);
    audio.rift?.(true);
    audio.rumble?.(5, 0.6);
    await tween(1.6, (k) => { wt.void.material.uniforms.uK.value = k; wt.void.scale.setScalar(2 + 22 * ease.out(k)); }, ease.linear);
    this.qwClose(n, 0.05, 0.35);
    await this.kpSay(n, 'nekWt11');
    // the white through him: cracks of it, from inside out
    const u = n.rig.u;
    if (u?.uDissolveOn) { u.uDissolveOn.value = 1; u.uDissolveSign.value = 1; u.uEdgeColor.value.setRGB(1.4, 1.42, 1.55); u.uDissolve.value = -0.1; }
    director.cut(mid.clone().addScaledVector(across, 30).add(V(0, 4, 0)), np.clone().lerp(at, 0.5), 54);
    audio.strain?.(3, 0.5);
    // (his scream as it takes him: his jaw thrown open, shaking, his head back, the sound falling away into the dark)
    audio.nekronScream?.(3.8, 0.6);
    this.mouths?.delete(n.rig);
    n.anim.lookAt(() => at.clone().add(V(0, 30, 0)), 0.6);
    const p0 = n.holder.position.clone();
    for (const c of wt.six ?? []) this.etAim(c, () => n.rig.bonePosition('chest', V(0, 0, 0)));
    await tween(3.4, (k) => {
      if (n.rig.u) n.rig.u.uJaw.value = Math.min(1, k * 6) * (0.78 + 0.22 * Math.sin(k * 90));
      n.holder.position.lerpVectors(p0, at, ease.in(k));
      n.holder.scale.setScalar(TITAN.scale * (1 - 0.85 * ease.in(k)));
      if (u?.uDissolveOn) u.uDissolve.value = -0.1 + 1.2 * k;
      if (nk.scythe) nk.scythe.visible = k < 0.45;
      if (Math.random() < 0.7) { const c = n.rig.bonePosition('chest', V(0, 0, 0)); vs.cDark.emit(3, (q, v) => { q[0] = c.x + (Math.random() - 0.5) * 4; q[1] = c.y + (Math.random() - 0.5) * 6; q[2] = c.z + (Math.random() - 0.5) * 4; v[0] = (at.x - c.x) * 0.6; v[1] = (at.y - c.y) * 0.6; v[2] = (at.z - c.z) * 0.6; }, { life: 1.2, size: [1.2, 0.2], color: [[0.04, 0.02, 0.08, 0.8], [0.01, 0.005, 0.02, 0]] }); }
    }, ease.linear);
    n.holder.visible = false;
    if (n.rig.u) n.rig.u.uJaw.value = 0;
    if (nk.scythe) nk.scythe.visible = false;
    if (u?.uDissolveOn) { u.uDissolveOn.value = 0; u.uDissolve.value = 0; }
    // the dark shut, under a flash of white
    g.uFlashColor.value.setRGB(1.2, 1.22, 1.3);
    g.uFlash.value = 0.9;
    audio.explosion?.(0.7);
    await tween(0.5, (k) => wt.void.scale.setScalar(24 * (1 - k) + 0.1), ease.in);
    wt.void.visible = false;
    tween(1.6, (k) => (g.uFlash.value = 0.9 * (1 - k)), ease.out).catch(console.warn);
    vs.boss?.off?.();
    if (vs.boss?.deathSrc) vs.cosmos.field.remove(vs.boss.deathSrc);
    for (const c of wt.six ?? []) this.etAim(c, null);
    await this.ringSay('ringWt13');
    // ---- the life after him: out across everything, the stars he put out lit again
    director.cut(this.player.position.clone().add(V(-6, 9, 18)), V(0, 0, 0), 62);
    vs.cosmos.wave?.(at, 2200);
    await wait(4.5);
  },

  // ---- 8. The island: it comes back. The colour into everything, the grass and the flowers, the lights, the city's lights,
  // the dead at rest, the dawn; and them back down on the street round him
  async wtDawn(nk, vs, wt) {
    const { director, audio, player } = this, f = nk.field, street = nk.street, isle = nk.isle;
    await this.vsCosmosOut(nk, this.et, vs);
    wt.carryOff?.();
    // (no one in the sky: the giants gone)
    nk.nekron.holder.visible = false;
    if (nk.scythe) nk.scythe.visible = false;
    if (this.et.E) this.et.E.entity.visible = false;
    for (const sp of [this.et.skyDark, this.et.skyHalo]) if (sp) sp.visible = false;
    for (const s of f.sources.slice()) f.remove(s);
    nk.nekDeath = null;
    player.object.visible = false;
    director.cut(HAL_AT.clone().add(V(-6, 2.2, 10)), HOUSE.clone().add(V(0, 3, 6)), 54);
    await this.ui.fade(0, 0.8);
    // the wave: from the street out, life up past itself over everything
    let r = 0;
    f.add({ at: HAND_AT.clone(), r: () => r, life: 1.6, ragged: 0.5 });
    audio.pad?.([65.4, 98, 130.8, 196], 0.03, { cutoff: 1400, fadeIn: 3 });
    audio.riser?.(4, 0.3);
    nk.dead.filter((d) => d.rig.root.visible).forEach((d, i) => wait(0.6 + i * 0.35).then(() => this.wtRest(nk, wt, d)).catch(console.warn));
    // (low across the front yard, the colour coming at us through the grass; then the street; then the island from outside)
    director.cut(V(-12.6, 0.62, 1.9), V(-2.5, 1.3, -2.6), 54);
    director.move(V(-12.2, 0.55, 2.3), V(-3, 1.0, -2.2), 6, ease.inOut, 52);
    // (motes of gold up off the ground all along the front: what it's just given back)
    const front = (n) => { for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, rr = r * (0.9 + Math.random() * 0.15); const x = HAND_AT.x + Math.cos(a) * rr, z = HAND_AT.z + Math.sin(a) * rr; wt.motes.emit(1, (q, v) => { q[0] = x; q[1] = 0.1; q[2] = z; v[0] = 0; v[1] = 0.8 + Math.random() * 1.4; v[2] = 0; }, { life: 2.0, size: [0.07, 0], color: [[1.3, 1.15, 0.6, 1], [0.5, 0.4, 0.15, 0]] }); } };
    await tween(5, (k) => { r = 3 + 26 * ease.inOut(k); street.cosmic?.(1 - k); street.dawn?.(k * 0.6); front(6); }, ease.linear);
    director.cut(HAL_AT.clone().add(V(-3.6, 1.4, 4.6)), HAL_AT.clone().add(V(8, 1.4, -6)), 50);
    await tween(4, (k) => { r = 29 + 30 * k; street.dawn?.(0.6 + 0.2 * k); front(6); }, ease.linear);
    // (from off the island: the city's lights coming back on out from under it)
    director.cut(V(230, -55, 270), V(0, -18, 0), 40);
    isle.relight(0);
    await tween(6, (k) => { isle.relight(60 + 3000 * k * k); r = 59 + 30 * k; street.dawn?.(0.8 + 0.2 * k); }, ease.linear);
    // them down out of the sky round him, white
    const ring = CHOSEN.map((k) => this.wtWho(k)).filter(Boolean);
    // (them down out of the dawn sky onto the street, streaks of white, him last; then behind him in an arc, toward the
    // house, so the close-ups of him have them past his shoulders)
    const spots = ring.map((c, i) => { const x = (i - (ring.length - 1) / 2) * 1.9; return HAL_AT.clone().add(V(x - 0.6, 0, -3.0 - Math.abs(x) * 0.35)); });
    ring.forEach((c) => { street.scene.add(c.holder); c.holder.visible = false; c.holder.scale.setScalar(1); c.mode = 'script'; });
    director.cut(HAL_AT.clone().add(V(-5.5, 1.3, 9.0)), HAL_AT.clone().add(V(0, 6, -3)), 58);
    audio.whoosh?.(1.2, 0.5);
    await Promise.all(ring.map((c, i) => wait(i * 0.25).then(async () => {
      const at = spots[i], top = at.clone().add(V((Math.random() - 0.5) * 30, 90, -40 + (Math.random() - 0.5) * 20)), hip = c.pivot ? 1.8 : c.hips;
      c.holder.visible = true;
      c.anim.play(still(POSES.flyFast, 0.3), 0);
      await tween(1.3, (k) => {
        const p = top.clone().lerp(at, ease.out(k)).add(V(0, c.pivot ? 1.8 : hip, 0));
        if (c.pivot) c.place(p.clone().sub(V(0, 0, 0)), yawTo(at, HAL_AT)); else { c.holder.position.copy(p); c.holder.rotation.set(0.8 * (1 - k), yawTo(top, at), 0, 'YXZ'); }
        wt.trail.emit(2, (q, v) => { q[0] = p.x; q[1] = p.y; q[2] = p.z; v[0] = v[1] = v[2] = 0; }, { life: 0.6, size: [0.5, 0], color: [[1.3, 1.3, 1.4, 1], [0.5, 0.5, 0.55, 0]] });
      }, ease.linear);
      c.place(c.pivot ? at.clone().add(V(0, 1.8, 0)) : at, yawTo(at, HAL_AT));
      c.anim.play(c.loco ?? still(POSES.hover, 0.4), 0.3);
      c.mode = 'stand';
      landFx(nk.ash, at.clone().add(V(0, 0.05, 0)), { audio: null, director: null, strength: 0.5, color: [[0.9, 0.9, 0.85, 0.6], [0.4, 0.4, 0.38, 0]] });
    })));
    // (and him, last, down among them)
    player.object.visible = true;
    player.autoAnim = false;
    player.animator.play(still(POSES.flyFast, 0.3), 0);
    const hTop = HAL_AT.clone().add(V(10, 80, -30));
    await tween(1.2, (k) => { player.object.position.lerpVectors(hTop, HAL_AT, ease.out(k)); wt.trail.emit(2, (q, v) => { const p = player.object.position; q[0] = p.x; q[1] = p.y + 1; q[2] = p.z; v[0] = v[1] = v[2] = 0; }, { life: 0.6, size: [0.5, 0], color: [[1.3, 1.3, 1.4, 1], [0.5, 0.5, 0.55, 0]] }); }, ease.linear);
    player.place(HAL_AT, yawTo(HAL_AT, HOUSE));
    player.animator.play(player.loco, 0.3);
    player.autoAnim = true;
    landFx(nk.ash, HAL_AT.clone().add(V(0, 0.05, 0)), { audio, director: null, strength: 0.6, color: [[0.9, 0.9, 0.85, 0.6], [0.4, 0.4, 0.38, 0]] });
    director.cut(HAL_AT.clone().add(V(1.5, 1.6, 5.5)), HAL_AT.clone().add(V(-0.5, 1.5, 0)), 46);
    this.halClose(0.05);
    await this.say('halWt13');
    if (nk.carol) { this.qwClose(nk.carol, 0.05, 1); await this.kpSay(nk.carol, 'carolWt12'); }
    // (down at it: flowers open in the street's cracks)
    // (low beside him, down at the road before him: flowers come up through its cracks)
    director.cut(HAL_AT.clone().add(V(1.4, 0.4, 0.7)), HAL_AT.clone().add(V(2.4, 0, 2.8)), 46);
    director.move(HAL_AT.clone().add(V(1.6, 0.32, 1.0)), HAL_AT.clone().add(V(2.6, 0, 3.0)), 3, ease.inOut, 44);
    await wait(2.5);
    await this.gClose(nk.gan, 0.05, 0.3, 30);
    await this.gSay('ganWt12', nk.gan);
  },

  // one of the dead at rest: its ring off it, the black out of it, into white light and gone
  wtRest(nk, wt, d) {
    const rig = d.rig, u = rig.u, p = rig.root.getWorldPosition(V(0, 0, 0));
    if (d.ring) d.ring.visible = false;
    this.audio.ringChime?.();
    return (async () => {
      await tween(1.2, (k) => { if (rig.dp) deadPersonK(rig, 1 - 0.7 * k); else blackLantern(rig, 1 - k); }, ease.inOut);
      if (u?.uDissolveOn) { u.uDissolveOn.value = 1; u.uDissolveSign.value = 1; u.uEdgeColor.value.setRGB(1.2, 1.25, 1.45); u.uDissolve.value = -0.1; }
      await tween(2.2, (k) => {
        if (u?.uDissolveOn) u.uDissolve.value = -0.1 + 1.25 * k;
        if (Math.random() < 0.5) wt.motes.emit(2, (q, v) => { q[0] = p.x + (Math.random() - 0.5) * 1.4; q[1] = p.y + 0.2 + Math.random() * 1.4; q[2] = p.z + (Math.random() - 0.5) * 1.4; v[0] = 0; v[1] = 0.8 + Math.random(); v[2] = 0; }, { life: 1.6, size: [0.06, 0], color: [[1.1, 1.15, 1.35, 1], [0.3, 0.32, 0.4, 0]] });
      }, ease.linear);
      rig.root.visible = false;
      if (u?.uDissolveOn) { u.uDissolveOn.value = 0; u.uDissolve.value = 0; }
    })();
  },

  // ---- 9. THE END, to free roam
  async wtEnd(nk, vs) {
    const { ui } = this;
    await ui.fade(1, 2.0);
    this.vsWhite(false);
    if (this.suit?.u?.uRim) this.suit.u.uRim.value = 0;
    if (vs) vs.inCosmos = false;
    this.wtActive = this.vsActive = this.etActive = this.nkActive = false;
    this.ambience();
    const { RoamSave } = await import('../engine/Save.js');
    const pick = await ui.screen({ kicker: 'Part Ten · Blackest Night', title: 'THE END', subtitle: 'of Part Ten', body: 'Nekron is banished into the dark between the galaxies, and the dead are at rest. William Hand lives. Six White Lanterns stood with Hal at the edge of everything, and life, which began on Earth, is out in the universe again.', buttons: ['Free roam', 'Quit to title'] });
    if (pick === 0) { RoamSave.resumeAfterReload('world'); await new Promise(() => {}); return; }
    location.hash = '';
    location.reload();
    await new Promise(() => {});
    void nk;
  },
};
