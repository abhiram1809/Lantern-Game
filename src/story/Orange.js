import * as THREE from 'three';
import { tween, ease, onFrame } from '../engine/Time.js';
import { constructMesh } from '../powers/Constructs.js';
import { padText, padActive } from '../engine/Gamepad.js';

// The blue ring's light against the orange (Part Nine's second act, mixed into the part's story, story/Rage.js). The comics'
// (Agent Orange): the orange light eats green constructs and can't take blue ones, and a Blue Lantern near Larfleeze quiets
// his hunger. Ours, played: `H` lights the blue ring on Hal's hand (`HOPE.time` seconds). The Orange Lanterns in reach
// (`HOPE.radius`) are stilled, their hunger gone (enemies/FearCorps.js `stilled`: they hang there and a blow lands), and
// his constructs come out with the blue in them; then it needs `HOPE.cool` seconds to come back. The meter sits under the
// ring's charge. Lit, it gives the green ring back some of its light (`HOPE.charge`), and while it's on his hand the green
// tops itself up (`HOPE.regen` %/s: ours, after the comics' blue beside a green making it more), where there's no lantern
// and the Orange Lanterns drink it. `orHope(fc)` turns it on for a battle; `orPulse()` lights it (the story's first time,
// on its own).
const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const HOPE = { time: 3.2, cool: 10, radius: 12, charge: 20, regen: 1.4 };
const BLUE = { color: new THREE.Color(0.06, 0.25, 0.8), rim: new THREE.Color(0.4, 0.75, 1.6) };
const _a = V(0, 0, 0);

export const OrangeKit = {
  // the wave of it out from him, its meter in the HUD, the state (made once; moved into whichever scene)
  orFor() {
    if (this.orange) return this.orange;
    const o = (this.orange = { k: 1, lit: 0, on: false, fc: null, seen: new Set() });
    o.wave = constructMesh(new THREE.SphereGeometry(1, 40, 20), { uPattern: 1, uScale: 0.3, outline: 0.01 });
    for (const u of [o.wave.userData.u, o.wave.userData.ou]) { u.uColor.value.copy(BLUE.color); u.uRim.value.copy(BLUE.rim); }
    o.wave.visible = false;
    const hud = this.hud.ringhud;
    o.el = document.createElement('div');
    o.el.className = 'hope';
    o.el.innerHTML = `<div class="bar"><i class="fill"></i></div><div class="lbl">${padText('Hope · <b>H</b>')}</div>`;
    hud.appendChild(o.el);
    onFrame((dt) => this.orUpdate(dt));
    return o;
  },

  // on for a battle (FearCorps), or off (null)
  orHope(fc) {
    const o = this.orFor();
    o.on = !!fc;
    o.fc = fc;
    o.k = 1;
    o.lit = 0;
    this.powers.regen = o.on ? HOPE.regen : 0;
    this.hud.ringhud.classList.toggle('hoped', o.on);
    if (fc && o.wave.parent !== fc.scene) fc.scene.add(o.wave);
  },

  // light it (the key, or the story)
  orPulse() {
    const o = this.orFor(), { audio, player } = this;
    if (o.lit > 0) return false;
    o.lit = HOPE.time;
    o.k = 0;
    this.powers.setCharge(Math.min(100, this.powers.charge + HOPE.charge));
    audio.ringChime?.();
    audio.constructForm?.(1.0);
    const wave = o.wave;
    wave.visible = true;
    const from = player.position.clone().add(V(0, 1.2, 0));
    tween(0.7, (k) => {
      wave.position.copy(player.position).y += 1.2;
      const r = 1 + HOPE.radius * ease.out(k), inside = this.engine.camera.position.distanceTo(wave.position) < r;
      wave.scale.setScalar(r);
      // (from inside it, a camera sees its body all round and the frame goes blue: barely there then)
      wave.userData.set('uOpacity', 0.5 * (1 - k) * (inside ? 0.12 : 1));
      wave.userData.set('uTime', this.engine.time);
    }, ease.linear).then(() => (wave.visible = false));
    this.onHope?.(from);
    return true;
  },

  orUpdate(dt) {
    const o = this.orange;
    if (!o?.on) return;
    const { player, powers, input } = this;
    if (player.control && input.hit('KeyH') && o.k >= 1) this.orPulse();
    if (o.lit > 0) {
      o.lit = Math.max(0, o.lit - dt);
      // (the Orange Lanterns in reach of it stilled, for as long as it's lit and a moment after)
      for (const m of o.fc?.members ?? []) if (m.side === 'avarice' && m.alive && m.pos.distanceTo(player.position) < HOPE.radius) m.stilled = Math.max(m.stilled, o.lit + 0.6);
      // (his constructs made while it's lit: the blue in their light)
      for (const c of powers.live) {
        if (o.seen.has(c) || !c.mesh?.userData?.u) continue;
        o.seen.add(c);
        c.mesh.userData.u.uRim.value.lerp(BLUE.rim, 0.7);
        c.mesh.userData.u.uColor.value.lerp(BLUE.color, 0.35);
      }
    } else o.k = Math.min(1, o.k + dt / HOPE.cool);
    // the blue ring's own light, and the meter
    const b = this.blueOn?.userData.materials, glow = o.lit > 0 ? 1.8 : 0.4 + 0.3 * o.k;
    if (b) { b[0].emissiveIntensity = glow; b[1].emissiveIntensity = glow * 1.2; }
    const fill = o.el.querySelector('.fill');
    fill.style.width = `${Math.round((o.lit > 0 ? o.lit / HOPE.time : o.k) * 100)}%`;
    o.el.classList.toggle('ready', o.k >= 1 && o.lit <= 0);
    o.el.classList.toggle('lit', o.lit > 0);
    // (a word, if he's let the ring run dry or is down to his last with the blue ready and not lit: without it the orange
    // light drinks him and there's no shield to raise)
    const low = powers.charge < 10 || powers.health < 30;
    o.nag = (o.nag ?? 0) + dt;
    if (!(player.control && low && o.k >= 1 && o.lit <= 0)) o.nag = Math.min(o.nag, 0);
    if (o.nag > 2.5) {
      o.nag = -9;
      this.hud.callout?.(padActive() ? 'Hope · ◀' : 'Hope · H', 'hope');
      o.el.classList.remove('nag'); void o.el.offsetWidth; o.el.classList.add('nag');
    }
    void _a;
  },
};
