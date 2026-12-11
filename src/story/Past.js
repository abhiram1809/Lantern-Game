import * as THREE from 'three';
import { wait, tween, ease, onFrame } from '../engine/Time.js';
import { createGuardian } from '../characters/Guardian.js';
import { still, POSES, makePose } from '../characters/Poses.js';
import { Particles } from '../fx/Particles.js';
import { createShaft } from '../fx/GreenLight.js';
import { loadProps } from '../props/Props.js';
import { Primordial, PRIMORDIAL_PROPS, FISSURE, STANDS, SHORE_CAMS, ORBIT, ORBIT_CAMS } from '../scenes/Primordial.js';

// Part Ten's flashback (the user's rework, 2026-12-11): at the lake of blood, when Hal asks him what he means, Atrocitus tells
// the Guardians' lie as it happened (`laira`, story/Laira.js, before his oath). The comics' (Blackest Night #6-7, Green Lantern
// #50): the Life Entity, the first light, life itself, woke on Earth; the Guardians hid it in a tear inside the world and wrote
// that life began on Oa. The user's: Atrocitus tells it, shown as the past. The young Earth (scenes/Primordial.js): from
// orbit, the first light rising out of its night side; on the shore, the light pouring up out of a fissure and the first life
// in the water by it; six Guardians come down out of the sky and press it down into the crack with their green until it's
// dark; and in orbit again, the Book of Oa open before the world, the lie written in it. Atrocitus's memory, so his red at
// its edges (the grade's dream, tinted). Prefix `fb`.
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const yawTo = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
const _a = V(0, 0, 0);
// (a Guardian's hands out over the crack, palms down: the arms by IK to points above it, the rest of him leaning in)
const PRESS = makePose({ sx: 0.12, cx: 0.08, nx: 0.18 });

export const PastChapter = {
  async fbFor() {
    if (this.fb) return this.fb;
    const { engine } = this, ch = this.assets.characters;
    await loadProps(PRIMORDIAL_PROPS).catch(console.warn);
    const set = new Primordial({ engine });
    await set.build();
    const fb = (this.fb = { set });
    // the six, robed, blue, small (Guardian.js), each where it'll stand round the crack, out of sight till they come
    fb.gs = STANDS.map((st, i) => {
      const g = createGuardian(ch.abin, this.mocap, { seed: 30 + i * 7, hairCount: i === 2 ? 1500 : 0 });
      g.root.visible = false;
      g.root.position.copy(st.at);
      g.root.rotation.y = st.yaw;
      g.root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      set.scene.add(g.root);
      return g;
    });
    // their green into the crack, one from each pair of hands
    fb.beams = fb.gs.map(() => { const s = createShaft({ from: V(0, 0, 0), to: V(0, -1, 0), radiusFrom: 0.05, radiusTo: 0.16, color: new THREE.Color(0.3, 1.5, 0.55) }); s.visible = false; s.frustumCulled = false; set.scene.add(s); return s; });
    fb.trail = new Particles(500, { additive: true, drag: 1.2 });
    fb.sparks = new Particles(600, { additive: true, drag: 0.8, turbulence: 0.5 });
    set.scene.add(fb.trail.points, fb.sparks.points);
    // the Book of Oa (story/Laws.js's pages of light), in orbit before the young world
    fb.time = { value: 0 };
    fb.book = this.lwBook({ scene: set.scene, time: fb.time });
    // (off to the left of the world as the wide shot sees it, so the lie and the truth are in one frame)
    const dir = ORBIT_CAMS.wide.look.clone().sub(ORBIT_CAMS.wide.pos).normalize(), left = V(0, 1, 0).cross(dir).normalize();
    const upv = dir.clone().cross(left).normalize().negate();
    if (upv.y < 0) upv.negate();
    // (left of the world and below the Moon, which sits high on the left)
    fb.bookAt = ORBIT_CAMS.wide.pos.clone().addScaledVector(dir, 62).addScaledVector(left, 13).addScaledVector(upv, -15);
    fb.book.group.position.copy(fb.bookAt);
    fb.book.group.lookAt(ORBIT_CAMS.wide.pos);
    fb.book.group.scale.setScalar(3.6);
    set.updaters.push((dt, t) => {
      if (!this.fbActive) return;
      fb.time.value += dt;
      for (const g of fb.gs) if (g.root.visible) { g.bl.update(dt); g.anim.update(dt); }
      fb.trail.update(dt, t, engine.camera, engine.renderer);
      fb.sparks.update(dt, t, engine.camera, engine.renderer);
      for (const b of fb.beams) if (b.visible) b.userData.uniforms.uTime.value = t;
    });
    return fb;
  },

  // the cut into the past: the memory's look up (his red at the edges), the set shown
  fbLook(k) {
    const g = this.engine.gradeUniforms;
    g.uDream.value = 0.32 * k;
    g.uTint.value.setRGB(1 + 0.14 * k, 1 - 0.1 * k, 1 - 0.14 * k);
    g.uVignette.value = 0.35 + 0.25 * k;
  },

  fbShot(cam, fov = 45) { this.director.cut(cam.pos.clone(), cam.look.clone(), fov); },

  // ---- the telling: from Ysmault (`back`: the set and how to put everyone back) into the past and out again
  async fbTell(back) {
    const { ui, audio, director } = this;
    await ui.fade(1, 1.2);
    const fb = await this.fbFor(), set = fb.set;
    this.fbActive = true;
    const home = this.current;
    this.show(set);
    set.view('orbit');
    this.fbLook(1);
    this.ambience(audio.pad?.([41.2, 61.7, 82.4], 0.03, { cutoff: 500, fadeIn: 2 }));
    // ---- the young world from space, more than half in night, the Moon huge beside it
    this.fbShot(ORBIT_CAMS.wide, 42);
    director.move(ORBIT_CAMS.wide.pos.clone().lerp(ORBIT_CAMS.wide.look, 0.08), ORBIT_CAMS.wide.look.clone(), 9, ease.inOut, 40);
    await ui.fade(0, 1.6);
    await this.say('atroFb2');
    // the first light: a point on its night side, and its beam up out into space
    this.fbShot(ORBIT_CAMS.night, 44);
    audio.riser?.(4, 0.25);
    tween(5, (k) => set.firstLight(ease.inOut(k)), ease.linear).catch(console.warn);
    await wait(1.2);
    await this.say('atroFb3');
    await ui.fade(1, 0.8);
    // ---- on the shore under it: the light out of the crack, the first life in the water by it
    set.view('shore');
    set.fissureLight(1);
    set.motes(0);
    this.fbShot(SHORE_CAMS.wide, 50);
    director.move(SHORE_CAMS.wide.pos.clone().add(V(1.5, -0.6, -2)), SHORE_CAMS.wide.look.clone(), 9, ease.inOut, 48);
    await ui.fade(0, 1.0);
    tween(6, (k) => set.motes(k), ease.inOut).catch(console.warn);
    await wait(1.5);
    this.fbShot(SHORE_CAMS.motes, 50);
    await this.say('atroFb4');
    // ---- the Guardians: six streaks of green down out of the red sky, round the crack
    this.fbShot(SHORE_CAMS.sea, 44);
    audio.whoosh?.(1.2, 0.5);
    await Promise.all(fb.gs.map((g, i) => wait(i * 0.22).then(() => this.fbArrive(fb, g, STANDS[i]))));
    // (round them, three-quarter, the crack's light between them: in the column's way the frame went white)
    const round = (a, r, h) => { const p = FISSURE.clone().add(V(Math.cos(a) * r, h, Math.sin(a) * r)); return { pos: p, look: FISSURE.clone().add(V(0, 0.7, 0)) }; };
    this.fbShot(round(2.3, 9.5, 3.0), 44);
    for (const g of fb.gs) g.anim.lookAt(() => FISSURE.clone().add(V(0, 0.4, 0)), 0.5);
    await this.say('atroFb5');
    // their hands out over it; their green down into it, and the light pressed down until the crack is dark
    for (const [i, g] of fb.gs.entries()) {
      g.anim.play(still(PRESS, 0.4), 0.6);
      const st = STANDS[i], over = FISSURE.clone().lerp(st.at, 0.45).add(V(0, 0.9, 0));
      for (const side of ['L', 'R']) { g.bl?.hold?.(side, true); g.anim.reach(side, () => over.clone().add(V(side === 'L' ? -0.12 : 0.12, 0, 0)), { rate: 4 }); }
    }
    await wait(0.8);
    // (over one of them's shoulder, down at the crack under his hands)
    const st0 = STANDS[0], back0 = st0.at.clone().sub(FISSURE).setY(0).normalize();
    this.director.cut(st0.at.clone().addScaledVector(back0, 1.5).add(V(0.4, 1.8, 0)), FISSURE.clone().add(V(0, 0.2, 0)), 50);
    audio.constructForm?.(1.0);
    audio.strain?.(4, 0.3);
    const beam = (i, k) => { const g = fb.gs[i], b = fb.beams[i]; const h = g.rig ? g.rig.bonePosition('hand_R', _a) : g.bonePosition?.('hand_R', _a) ?? STANDS[i].at; const to = FISSURE.clone().add(V(0, 0.1, 0)); b.visible = k > 0; b.position.copy(h); b.lookAt(to); b.rotateX(-Math.PI / 2); b.scale.set(1, h.distanceTo(to), 1); b.userData.uniforms.uOpacity.value = 0.8 * k; };
    let said = false;
    await tween(6.5, (k) => {
      for (let i = 0; i < fb.gs.length; i++) beam(i, Math.min(1, k * 4));
      set.fissureLight(1 - ease.in(k));
      set.motes(1 - 0.85 * ease.in(k));
      if (Math.random() < 0.6) fb.sparks.emit(2, (q, v) => { q[0] = FISSURE.x + (Math.random() - 0.5) * 5; q[1] = FISSURE.y + 0.2; q[2] = FISSURE.z + (Math.random() - 0.5) * 1.2; v[0] = 0; v[1] = -1.5; v[2] = 0; }, { life: 0.6, size: [0.1, 0], color: [[0.5, 2.4, 1.0, 1], [0.1, 0.6, 0.25, 0]] });
      if (!said && k > 0.25) { said = true; this.fbShot(round(-0.6, 7.5, 2.6), 48); this.say('atroFb6').catch(console.warn); }
    }, ease.linear);
    for (let i = 0; i < fb.beams.length; i++) beam(i, 0);
    await wait(1.0);
    await ui.fade(1, 0.8);
    // ---- in orbit again: the Book of Oa open before the world, and the lie written in it
    set.view('orbit');
    set.firstLight(0);
    for (const g of fb.gs) g.root.visible = false;
    // (the book before the world: the lie in front of the truth)
    this.director.cut(ORBIT_CAMS.wide.pos.clone(), fb.bookAt.clone().lerp(ORBIT_CAMS.wide.look, 0.25), 46);
    this.director.move(ORBIT_CAMS.wide.pos.clone().lerp(fb.bookAt, 0.25), fb.bookAt.clone().lerp(ORBIT_CAMS.wide.look, 0.25), 8, ease.inOut, 44);
    await ui.fade(0, 1.0);
    await fb.book.open(1.6);
    this.say('atroFb7').catch(console.warn);
    await fb.book.write(0, 0.18, 3.6);
    await wait(1.6);
    await ui.fade(1, 1.0);
    await fb.book.close(0.1);
    // ---- back at the lake
    this.fbActive = false;
    this.fbLook(0);
    this.show(home);
    back?.();
    await ui.fade(0, 1.0);
  },

  // one of them down out of the sky onto its place: a green streak, landing light, and him standing
  async fbArrive(fb, g, st) {
    const from = st.at.clone().add(V((Math.random() - 0.5) * 30, 60, -30 + (Math.random() - 0.5) * 20));
    g.root.visible = true;
    g.anim.play(still(POSES.hover, 0.4), 0);
    await tween(1.3, (k) => {
      g.root.position.lerpVectors(from, st.at, ease.out(k));
      g.root.rotation.y = st.yaw;
      fb.trail.emit(3, (q, v) => { q[0] = g.root.position.x; q[1] = g.root.position.y + 0.6; q[2] = g.root.position.z; v[0] = v[1] = v[2] = 0; }, { life: 0.5, size: [0.4, 0], color: [[0.3, 1.6, 0.6, 1], [0.1, 0.6, 0.25, 0]] });
    }, ease.linear);
    g.root.position.copy(st.at);
    g.anim.play(still(POSES.stand, 0.4), 0.4);
  },
};
void onFrame; void yawTo; void ORBIT;
