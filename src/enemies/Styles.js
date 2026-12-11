import * as THREE from 'three';
import { clamp } from '../engine/Time.js';
import { constructMesh } from '../powers/Constructs.js';

// How each of them fights (the user, 2026-12-11: "Make AIs fight independently... several AIs with different fighting
// styles, unique for Atrocitus, Sinestro and Larfleeze, Nekron and all the other unique villains... not depend on Hal to
// lead them").
//
// Ours (a FearCorps member of side 'will' with a `style`): its foe is its own choice (FearCorps.foeForOurs: what its style
// likes, spread over theirs, one of the dead another light is on first, since its own light ends that one), its own place
// round that foe, its own moves each on its own clock, its own guard when one of theirs comes at it (warned at the tell:
// its shield up, a dodge, a flash away), and its own health: beaten, it falls back, gets its breath and comes again (ours
// aren't killed). Hal is only the one most of theirs go for.
//   gunner     the rookies, Katma: at range round their foe, bolts in twos and threes, out of the way of what comes
//   brawler    Kilowog: in close, a hammer of green light on it, a bolt now and then; his shield up for what comes
//   duelist    Sinestro: the one worth his time; a fan of yellow shards, a lance through it, bolts; parries what he can
//   blinker    Indigo-1: out of her flash beside it, her staff on it, and away; bolts from her staff between
//   lover      Carol: whatever's at Hal first; violet shards, and a crystal round one of them that holds it open
//   healer     Saint Walker: his light into whoever's hurt worst (Hal too); a bolt of it at theirs between
//   atrocitus  slow, hard to hurt, uncaring: his blood in a stream through whatever's in front of him, and his claws
//   red        one of the Reds on our side: the stream, and in with its claws
//   larfleeze  his battery clutched to him: his orange light out of it to snatch whatever's near, held and drunk
// Theirs (the dead): what they reach for, by kind (`ENEMY`): the rank and file grab for the heart or shoot, some more one
// than the other; the leaders have their own: Abin Sur a Lantern still, his black chain and a construct's slam; Arin at
// the heart, fast; Amon his father's lance; Laira a Red's claws.
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const _a = V(0, 0, 0), _b = V(0, 0, 0), _c = V(0, 0, 0), _up = V(0, 1, 0);

export const STYLES = {
  gunner: { hp: 105, range: [9, 13], orbit: 0.35, alt: 2.5, block: 0.4, parry: 0.1, dodge: 0.45, moves: { volley: [2.0, 3.2] } },
  brawler: { hp: 185, armor: 0.7, range: [2.6, 3.6], orbit: 0.25, alt: 0.6, block: 0.7, parry: 0.25, dodge: 0.05, moves: { strike: [1.8, 2.8], volley: [4.5, 6.5] } },
  duelist: { hp: 165, armor: 0.8, range: [6, 9], orbit: 0.3, alt: 1.5, block: 0.5, parry: 0.45, dodge: 0.2, big: 16, moves: { fan: [3.8, 5.2], lance: [4.5, 6.5], volley: [2.2, 3.2] } },
  blinker: { hp: 115, range: [6, 10], orbit: 0.4, alt: 1.5, block: 0.2, parry: 0.15, dodge: 0.1, blink: 0.7, moves: { blinkStrike: [5.5, 8], volley: [1.8, 2.8] } },
  lover: { hp: 125, range: [8, 12], orbit: 0.35, alt: 2.0, block: 0.45, parry: 0.15, dodge: 0.35, guard: 12, moves: { shards: [2.6, 3.8], crystal: [8, 12] } },
  healer: { hp: 125, range: [8, 12], orbit: 0.3, alt: 1.5, block: 0.6, parry: 0.1, dodge: 0.25, moves: { heal: [3.2, 4.6], volley: [2.6, 3.6] } },
  atrocitus: { hp: 300, armor: 0.45, range: [6, 10], orbit: 0.2, alt: 2.0, block: 0, parry: 0, dodge: 0, moves: { stream: [4, 5.5], claw: [4.5, 6.5] } },
  red: { hp: 110, range: [6, 10], orbit: 0.5, alt: 1.5, block: 0, parry: 0, dodge: 0.25, moves: { stream: [3.6, 5.2], claw: [2.6, 4] } },
  larfleeze: { hp: 190, armor: 0.7, range: [3.5, 6], orbit: 0.3, alt: 0.8, block: 0.15, parry: 0, dodge: 0.3, moves: { snatch: [4.2, 6] } },
};
const STYLE_OF = { kilowog: 'brawler', katma: 'gunner', fighter: 'gunner', rookie: 'gunner', sinestro: 'duelist', indigo: 'blinker', carol: 'lover', walker: 'healer', atrocitus: 'atrocitus', larfleeze: 'larfleeze', red: 'red' };
export const styleFor = (kind) => STYLE_OF[kind] ?? 'gunner';

// theirs: [move, weight, nearest, furthest] (metres to its foe)
export const ENEMY = {
  dead: { range: [6.5, 9.5], moves: [['grab', 0.55, 0, 99], ['bolt', 0.45, 8, 99]] },
  shooter: { range: [10, 14], moves: [['bolt', 0.8, 0, 99], ['grab', 0.2, 0, 8]] },
  grabber: { range: [5, 7], moves: [['grab', 0.8, 0, 99], ['claw', 0.2, 0, 9]] },
  abin: { range: [6, 9], moves: [['chain', 0.35, 3, 15], ['slam', 0.3, 0, 9], ['bolt', 0.35, 0, 99]] },
  arin: { range: [4, 6.5], moves: [['grab', 0.7, 0, 99], ['claw', 0.3, 0, 9]] },
  amon: { range: [7, 11], moves: [['lance', 0.45, 0, 24], ['bolt', 0.55, 0, 99]] },
  laira: { range: [5, 8], moves: [['claw', 0.55, 0, 11], ['grab', 0.25, 0, 99], ['bolt', 0.2, 0, 99]] },
};
export function enemyStyleFor(m) {
  if (m.side !== 'death') return null;
  const n = (m.name ?? '').toLowerCase();
  for (const k of ['abin', 'arin', 'amon', 'laira']) if (n.includes(k)) return k;
  if (m.kind !== 'dead') return null; // (a breaker keeps to its post)
  const r = Math.random();
  return r < 0.25 ? 'shooter' : r < 0.5 ? 'grabber' : 'dead';
}
export function pickMove(es, d) {
  const ok = es.moves.filter(([, , lo, hi]) => d >= lo && d <= hi), list = ok.length ? ok : es.moves;
  let r = Math.random() * list.reduce((s, x) => s + x[1], 0);
  for (const x of list) if ((r -= x[1]) <= 0) return x[0];
  return list[0][0];
}

// each light's construct colour and rim (the shield, the hammer, the crystal)
const LIGHT = {
  will: [[0.05, 0.72, 0.2], [0.16, 1.45, 0.42]], fear: [[0.75, 0.46, 0.02], [1.5, 0.95, 0.1]], love: [[0.55, 0.08, 0.7], [1.6, 0.4, 2.1]],
  indigo: [[0.22, 0.12, 0.75], [0.85, 0.5, 2.4]], hope: [[0.06, 0.25, 0.85], [0.35, 0.85, 2.3]], rage: [[0.7, 0.03, 0.015], [1.6, 0.14, 0.05]],
  avarice: [[0.85, 0.36, 0.02], [2.2, 1.0, 0.1]],
};
const SPARKS = {
  will: [[0.8, 3.5, 1.4, 1], [0.1, 1.2, 0.4, 0]], fear: [[3.5, 2.2, 0.4, 1], [1.5, 0.5, 0.05, 0]], love: [[2.8, 0.8, 3.4, 1], [0.9, 0.1, 1.2, 0]],
  indigo: [[1.4, 0.9, 4.0, 1], [0.3, 0.15, 1.2, 0]], hope: [[0.6, 1.6, 4.0, 1], [0.1, 0.3, 1.2, 0]], rage: [[3.6, 0.45, 0.15, 1], [1.2, 0.04, 0.02, 0]],
  avarice: [[3.6, 1.6, 0.3, 1], [1.2, 0.35, 0.02, 0]],
};
function lit(g, light) {
  const [c, r] = LIGHT[light] ?? LIGHT.will;
  for (const u of [g.userData.u, g.userData.ou]) { u.uColor.value.setRGB(...c); u.uRim.value.setRGB(...r); }
  return g;
}
// (a construct of one of ours, made once and kept)
function made(C, m, key, geo, light = m.bolt) {
  m.fx ??= {};
  if (!m.fx[key]) { const g = lit(constructMesh(geo, { uPattern: 0, outline: 0.02 }), light); g.visible = false; C.scene.add(g); m.fx[key] = g; }
  return m.fx[key];
}
const sparks = (C, at, n, light, speed = 5) => C.sparks.emit(n, (q, v) => { q[0] = at.x; q[1] = at.y; q[2] = at.z; v[0] = (Math.random() - 0.5) * speed; v[1] = Math.random() * speed * 0.7; v[2] = (Math.random() - 0.5) * speed; }, { life: 0.4, size: [0.07, 0], color: SPARKS[light] ?? SPARKS.will });
const gather = (C, at, k, light, size = 1) => { if (Math.random() > 0.6) return; C.flare.emit(1, (q, v) => { q[0] = at.x; q[1] = at.y; q[2] = at.z; v[0] = v[1] = v[2] = 0; }, { life: 0.12, size: [(0.22 + 0.5 * Math.min(1, k)) * size, 0], color: SPARKS[light] ?? SPARKS.will }); };

// ---- one of ours, each frame: where it wants to be and what it looks at
// (what goes on for every one of ours, posted at a tower or fighting its own way: its guard, its breath, its shield)
export function tickWill(m, C, dt) {
  m.guardT = Math.max(0, (m.guardT ?? 0) - dt);
  m.hitT = (m.hitT ?? 9) + dt;
  if (m.hitT > 5 && m.hp < m.maxHp) m.hp = Math.min(m.maxHp, m.hp + m.maxHp * 0.025 * dt); // (its breath back, unhit a while)
  if (m.reel > 0 && m.tower) { m.reel -= dt; if (m.reel <= 0) m.hp = m.maxHp * 0.6; }
  shield(m, C);
  crystal(m, C, dt);
}

export function thinkWill(m, C, dt) {
  const st = m.st;
  tickWill(m, C, dt);
  if (m.blink) return stepBlink(m, C, dt);
  // fallen back: up and out of it toward Hal's side, its breath got back, and in again
  if (m.reel > 0) {
    m.reel -= dt;
    if (m.act) endAct(m, C);
    const h = C.player.position;
    m.goal.set(h.x + Math.sin(m.seed) * 7, Math.max(h.y, C.floor) + 4, h.z + Math.cos(m.seed) * 7);
    if (m.reel <= 0) { m.hp = m.maxHp * 0.6; m.foe = null; }
    return null;
  }
  if (m.act) return runAct(m, C, dt);
  const f = m.foe;
  if (!C.fightable(f) || f.isHal) {
    // (nothing of theirs left to fight: by Hal)
    const h = C.player.position;
    m.goal.set(h.x + Math.sin(m.seed + m.t * 0.1) * 5, Math.max(h.y + 1.2, C.floor + 0.8), h.z + Math.cos(m.seed + m.t * 0.1) * 5);
    return null;
  }
  const fp = C.chestOf(f, (m._fp ??= V(0, 0, 0)));
  m.orbit += m.orbitDir * dt * st.orbit;
  if (Math.random() < dt * 0.12) m.orbitDir *= -1;
  if (Math.random() < dt * 0.08) m.alt = (Math.random() - 0.3) * st.alt * 2;
  const r = st.range[0] + (Math.sin(m.t * 0.37 + m.seed) * 0.5 + 0.5) * (st.range[1] - st.range[0]);
  if (m.stagger > 0.3) m.goal.copy(m.pos);
  else m.goal.set(fp.x + Math.sin(m.orbit) * r, fp.y - 0.4 + m.alt, fp.z + Math.cos(m.orbit) * r);
  if (m.dodgeT > 0) { m.dodgeT -= dt; m.goal.addScaledVector(m.dodgeDir, 5); }
  m.goal.y = Math.max(m.goal.y, C.floor + 0.6);
  // its moves, each on its own clock
  for (const k in st.moves) { const e = st.moves[k]; m.cd[k] = (m.cd[k] ?? e[0] * (0.3 + Math.random() * 0.8)) - dt; }
  if (m.stagger <= 0.2) {
    const d = m.pos.distanceTo(fp);
    for (const k in st.moves) {
      if (m.cd[k] > 0 || !canMove(m, C, k, f, fp, d)) continue;
      const e = st.moves[k];
      m.cd[k] = e[0] + Math.random() * (e[1] - e[0]);
      beginAct(m, C, k, f);
      break;
    }
  }
  return fp;
}

function canMove(m, C, kind, f, fp, d) {
  switch (kind) {
    case 'strike': case 'claw': case 'snatch': return d < 14;
    case 'lance': return d < 22 && C.sees(m, fp);
    case 'blinkStrike': return d < 32;
    case 'heal': return !!(m.friend = hurtWorst(m, C));
    default: return d < 34 && C.sees(m, fp);
  }
}

// whoever of ours (or Hal) is hurt worst, if anyone's under four fifths
function hurtWorst(m, C) {
  const P = C.powers;
  let best = null, bk = 0.8;
  const hk = (P.health ?? 100) / (P.maxHealth ?? 100);
  if (hk < bk) { best = C.hal; bk = hk; }
  for (const o of C.members) if (o !== m && o.side === 'will' && o.alive && o.maxHp && o.hp / o.maxHp < bk) { best = o; bk = o.hp / o.maxHp; }
  return best;
}

function beginAct(m, C, kind, f) {
  const a = (m.act = { kind, t: 0, phase: 'tell', foe: f, n: 0 });
  const at = () => C.chestOf(a.foe, (m._fp2 ??= V(0, 0, 0)));
  if (kind === 'heal') { a.friend = m.friend; m.point(() => C.chestOf(a.friend, (m._fp2 ??= V(0, 0, 0)))); C.audio.ringChime?.(); return; }
  if (kind === 'stream') { C.audio.growl?.(1.0); a.dir = _a.subVectors(at(), m.mouthAt(_b)).normalize().clone(); return; }
  if (kind === 'claw') { C.audio.growl?.(0.7, 1.4); return; }
  if (kind === 'blinkStrike') return;
  if (kind === 'lance') { a.lance = C.lanceFor(m); if (m.bolt !== 'fear') lit(a.lance, m.bolt); a.lance.visible = true; C.audio.constructForm?.(0.6); }
  if (kind === 'strike' || kind === 'crystal' || kind === 'snatch') C.audio.constructForm?.(0.5);
  m.point(at);
}

export function endAct(m, C, cool = null) {
  const a = m.act;
  if (a?.lance) a.lance.visible = false;
  if (a?.kind === 'stream' && m.stream) m.stream.visible = false;
  if (m.fx?.claw) m.fx.claw.visible = false;
  m.act = null;
  m.dashing = false;
  m.point(null);
  if (cool != null) for (const k in m.cd) m.cd[k] = Math.max(m.cd[k], cool);
  void C;
}

// a blow of one of ours landing: its light on it (the dead: a light's mark, or the second that ends it), knocked back
function strike(m, C, f, at, dmg, knock) {
  C.allyHit(f, m, at, dmg);
  if (f.rb) { const mass = f.rb.mass(), d = _c.subVectors(f.pos, m.pos).setY(0.25).normalize(); f.rb.applyImpulse({ x: d.x * knock * mass, y: d.y * knock * mass, z: d.z * knock * mass }, true); }
  f.stagger = Math.max(f.stagger, 0.6);
  sparks(C, at, 16, m.bolt, 6);
  C.audio.impact?.(0.55);
}

// a stream or a drinking: so much a second on it, landing a few times a second (the dead: each a mark of its light)
function burn(m, C, f, amount, at) {
  f._burn = (f._burn ?? 0) + amount;
  const now = C.engine.time;
  if (now - (f._burnAt ?? -9) < 0.3) return;
  f._burnAt = now;
  C.allyHit(f, m, at, f._burn);
  f._burn = 0;
}

function runAct(m, C, dt) {
  const a = m.act, f = a.foe;
  a.t += dt;
  if (a.kind !== 'heal' && !C.fightable(f)) { endAct(m, C); return null; }
  const fp = a.kind === 'heal' ? C.chestOf(a.friend, (m._fp ??= V(0, 0, 0))) : C.chestOf(f, (m._fp ??= V(0, 0, 0)));
  const hand = m.ringAt((m._hand ??= V(0, 0, 0)));
  switch (a.kind) {
    // bolts in a burst: Carol's shards quicker and lighter
    case 'volley': case 'shards': {
      m.goal.copy(m.pos);
      const shards = a.kind === 'shards', tell = 0.3, n = shards ? 4 : m.style === 'brawler' ? 2 : 3, gap = shards ? 0.09 : 0.16;
      if (a.t < tell) { gather(C, hand, a.t / tell, m.bolt); break; }
      if (a.t - tell >= a.n * gap) { C.allyBolt(m, f, { damage: m.damage * (shards ? 0.7 : 1) }); a.n++; m.onShoot?.(f); }
      if (a.n >= n) endAct(m, C);
      break;
    }
    // Sinestro's fan: his light gathering, then five shards at once, the middle one at it, the rest at whatever's by it
    case 'fan': {
      m.goal.copy(m.pos);
      if (a.t < 0.45) { gather(C, hand, a.t / 0.45, m.bolt, 1.3); break; }
      for (const s of [-0.26, -0.13, 0, 0.13, 0.26]) C.allyBolt(m, f, { spread: s, damage: m.damage * 0.8 });
      C.audio.droneShot?.();
      endAct(m, C);
      break;
    }
    // his lance: forming in his ring hand along the line to it, then through it
    case 'lance': {
      const L = a.lance;
      if (a.phase === 'tell') {
        m.goal.copy(m.pos);
        L.userData.set('uForm', Math.min(1, a.t / 0.35));
        a.dir = _a.subVectors(fp, hand).normalize().clone();
        if (a.t >= 0.5) { a.phase = 'dash'; a.t = 0; a.to = fp.clone(); m.dashing = true; C.audio.whoosh?.(0.6, 0.5); }
      } else {
        m.goal.copy(a.to).addScaledVector(a.dir, 4).y -= m.hips;
        if (!a.struck && hand.distanceTo(fp) < 2.4) { a.struck = true; strike(m, C, f, fp, m.damage * 3, 9); }
        if (a.t > 1.0 || (a.struck && a.t > 0.3)) { endAct(m, C); break; }
      }
      L.position.copy(hand).addScaledVector(a.dir, 1.1);
      L.quaternion.setFromUnitVectors(V(0, 0, 1), a.dir);
      L.userData.set('uTime', C.engine.time);
      break;
    }
    // in at it and a blow: Kilowog's hammer of green light, a Red's (or Atrocitus's) claws
    case 'strike': case 'claw': {
      const claw = a.kind === 'claw';
      if (a.phase === 'tell') {
        m.goal.copy(m.pos);
        gather(C, hand, a.t / 0.35, m.bolt, claw ? 0.8 : 1.2);
        if (a.t >= 0.35) { a.phase = 'close'; a.t = 0; m.dashing = true; C.audio.whoosh?.(0.6, 0.5); }
        break;
      }
      if (a.phase === 'close') {
        const d = _a.subVectors(fp, m.pos).setY(0).normalize();
        m.goal.copy(fp).addScaledVector(d, -1.3).y -= m.hips + 0.2;
        if (m.pos.distanceTo(fp) < m.hips + 1.6) {
          a.phase = 'back'; a.t = 0; m.dashing = false;
          if (!claw) {
            const h = made(C, m, 'hammer', new THREE.BoxGeometry(0.75, 0.6, 0.6));
            h.visible = true; h.position.copy(fp).lerp(m.pos.clone().setY(fp.y), 0.25); h.lookAt(fp); h.userData.set('uForm', 1); h.userData.set('uOpacity', 1);
            a.fx = h;
          }
          strike(m, C, f, fp, m.damage * (claw ? 2.4 : 2.8), claw ? 8 : 12);
        } else if (a.t > 1.6) endAct(m, C);
        break;
      }
      m.goal.copy(m.pos).addScaledVector(_a.subVectors(m.pos, fp).setY(0).normalize(), 3);
      if (a.fx) { a.fx.userData.set('uOpacity', Math.max(0, 1 - a.t / 0.3)); a.fx.userData.set('uTime', C.engine.time); }
      if (a.t > 0.4) { if (a.fx) a.fx.visible = false; endAct(m, C); }
      break;
    }
    // Indigo-1: out of her flash, in beside it, her staff on it, a moment there, and out to where she was
    case 'blinkStrike': {
      if (a.phase === 'tell') {
        a.phase = 'in';
        const side = _a.subVectors(m.pos, f.pos).setY(0).normalize(), across = _b.set(-side.z, 0, side.x).multiplyScalar(Math.random() < 0.5 ? 1 : -1);
        a.back = m.pos.clone();
        const p = f.pos.clone().addScaledVector(side, 1.4).addScaledVector(across, 1.0);
        p.y = Math.max(C.floor, f.pos.y);
        startBlink(m, C, p, f);
        break;
      }
      if (a.phase === 'in') { a.phase = 'swing'; a.t = 0; m.point(() => C.chestOf(f, (m._fp2 ??= V(0, 0, 0)))); break; }
      if (a.phase === 'swing') {
        m.goal.copy(m.pos);
        gather(C, hand, a.t / 0.25, m.bolt, 1.2);
        if (a.t >= 0.25) { strike(m, C, f, fp, m.damage * 2.2, 10); m.onShoot?.(f); a.phase = 'stay'; a.t = 0; }
        break;
      }
      if (a.phase === 'stay') { m.goal.copy(m.pos); if (a.t > 0.5) { a.phase = 'out'; startBlink(m, C, a.back, f); } break; }
      endAct(m, C);
      break;
    }
    // Carol's crystal: her light gathering, then a crystal round it that holds it (and opens it to whoever's on it)
    case 'crystal': {
      m.goal.copy(m.pos);
      if (a.t < 0.6) { gather(C, hand, a.t / 0.6, m.bolt, 1.2); break; }
      encase(m, C, f, 2.4);
      endAct(m, C);
      break;
    }
    // Walker's light: into whoever's hurt worst, a while
    case 'heal': {
      const fr = a.friend;
      if (!fr || (!fr.isHal && !fr.alive)) { endAct(m, C); break; }
      m.goal.lerp(_a.copy(fp).add(V(Math.sin(m.seed) * 4, 1.2, Math.cos(m.seed) * 4)), Math.min(1, dt * 2));
      if (a.t < 0.35) { gather(C, hand, a.t / 0.35, 'hope', 1.2); break; }
      const k = Math.min(1, (a.t - 0.35) / 1.4);
      healFx(C, hand, fp);
      if (fr.isHal) { const P = C.powers; P.health = Math.min(P.maxHealth ?? 100, (P.health ?? 0) + 7 * dt); } else fr.hp = Math.min(fr.maxHp, fr.hp + fr.maxHp * 0.16 * dt);
      if (k >= 1) endAct(m, C);
      break;
    }
    // a Red's blood, ours (Atrocitus's): the stream through whatever of theirs is in it, following its foe
    case 'stream': {
      m.goal.copy(m.pos);
      const from = m.mouthAt((m._mouth ??= V(0, 0, 0))), want = _a.subVectors(fp, from).normalize();
      if (a.phase === 'tell') {
        a.dir.copy(want);
        gather(C, from, a.t / 0.8, 'rage', 1.2);
        if (a.t >= 0.8) { a.phase = 'fire'; a.t = 0; C.audio.spew?.(1.4); }
        break;
      }
      const ang = a.dir.angleTo(want), step = 0.9 * dt;
      if (ang > 1e-4) a.dir.lerp(want, Math.min(1, step / ang)).normalize();
      C.spewFx(from, a.dir, dt);
      const reach = C.reachOf(m, from, a.dir, 15);
      C.streamFor(m).show(from, a.dir, reach, Math.min(1, a.t * 6) * (1 - Math.max(0, (a.t - 1.2) / 0.2)));
      for (const o of C.members) {
        if (!o.enemy || !o.alive || !o.tg) continue;
        const rel = _b.subVectors(o.tg.position, from), along = rel.dot(a.dir);
        if (along < 0 || along > reach) continue;
        if (rel.addScaledVector(a.dir, -along).length() > 1.3) continue;
        burn(m, C, o, 20 * dt * (m.damage / 6), o.tg.position);
      }
      if (a.t >= 1.4) endAct(m, C);
      break;
    }
    // Larfleeze's: his orange light out of his battery in a claw, onto it, held there and drunk, and pulled to him
    case 'snatch': {
      m.goal.copy(m.pos);
      const src = m.batteryAt?.(_c) ?? m.rig.bonePosition('chest', _c);
      const cl = made(C, m, 'claw', new THREE.ConeGeometry(0.35, 1.0, 5).rotateX(Math.PI / 2), 'avarice');
      if (a.phase === 'tell') { gather(C, src, a.t / 0.5, 'avarice', 1.4); if (a.t >= 0.5) { a.phase = 'reach'; a.t = 0; cl.visible = true; C.audio.whoosh?.(0.5, 0.7); } break; }
      const k = a.phase === 'reach' ? Math.min(1, a.t / 0.25) : 1;
      cl.position.lerpVectors(src, fp, k);
      cl.lookAt(fp);
      cl.userData.set('uTime', C.engine.time);
      if (a.phase === 'reach') { if (k >= 1) { a.phase = 'hold'; a.t = 0; sparks(C, fp, 18, 'avarice'); f.expose?.(1.6); C.audio.growl?.(0.5, 0.7); } break; }
      // (held there and drunk, its light up the claw into his)
      burn(m, C, f, 16 * dt, fp);
      f.vel?.lerp(_a.subVectors(m.pos, f.pos).setLength(3), Math.min(1, dt * 2));
      if (Math.random() < 0.5) C.sparks.emit(1, (q, v) => { q[0] = fp.x; q[1] = fp.y; q[2] = fp.z; v[0] = (src.x - fp.x) * 3; v[1] = (src.y - fp.y) * 3; v[2] = (src.z - fp.z) * 3; }, { life: 0.3, size: [0.06, 0.02], color: SPARKS.avarice });
      if (a.t > 1.5) endAct(m, C);
      break;
    }
    default: endAct(m, C);
  }
  return a.kind === 'heal' ? null : fp;
}

// ---- its flash: Indigo-1's (the story's own, `blinkFx`, the indigo light out of nothing), or dissolved out and in
function startBlink(m, C, to, f = null) {
  m.blink = { to: to.clone(), t: 0, phase: 'out', look: f ? C.chestOf(f, V(0, 0, 0)) : null };
  m.goal.copy(m.pos);
  if (m.blinkFx) {
    m.blink.story = true;
    (async () => {
      await m.blinkFx(m.pos.clone(), false);
      m.place(m.blink.to, Math.atan2((m.blink.look?.x ?? m.pos.x) - m.blink.to.x, (m.blink.look?.z ?? m.pos.z + 1) - m.blink.to.z));
      await m.blinkFx(m.blink.to.clone(), true);
    })().catch(console.warn).finally(() => { m.blink = null; });
    return;
  }
  const u = m.rig.u;
  u.uDissolveOn.value = 1; u.uDissolveSign.value = 1; m.blink.edge = u.uEdgeColor.value.clone(); u.uEdgeColor.value.setRGB(0.9, 0.55, 3.0);
  sparks(C, C.chestOf(m, _a), 30, 'indigo', 3);
  C.audio.whoosh?.(0.6, 0.3);
}
function stepBlink(m, C, dt) {
  const b = m.blink;
  m.goal.copy(m.pos);
  if (b.story) return b.look;
  b.t += dt;
  const u = m.rig.u;
  if (b.phase === 'out') {
    u.uDissolve.value = -0.1 + 1.45 * Math.min(1, b.t / 0.3);
    if (b.t >= 0.3) { m.place(b.to, b.look ? Math.atan2(b.look.x - b.to.x, b.look.z - b.to.z) : m.yaw); b.phase = 'in'; b.t = 0; u.uDissolveSign.value = -1; sparks(C, C.chestOf(m, _a), 30, 'indigo', 3); }
  } else {
    u.uDissolve.value = -0.1 + 1.45 * Math.min(1, b.t / 0.3);
    if (b.t >= 0.3) { u.uDissolveOn.value = 0; u.uDissolve.value = 0; u.uDissolveSign.value = 1; if (b.edge) u.uEdgeColor.value.copy(b.edge); m.blink = null; }
  }
  return b.look;
}

// ---- its guard: warned at the tell of what's coming at it (`kind`): its shield up in time, a dodge, its flash away
const TELL = { grab: 0.7, claw: 0.6, slam: 0.75, lance: 0.75, bolt: 0.55, chain: 0.55, spew: 0.85 };
export function warnWill(m, by, kind, C) {
  const st = m.st;
  if (!st || m.reel > 0 || m.blink) return;
  m.threat = by;
  const r = Math.random();
  // (Indigo-1: away in her flash, from anything but a stream that's already on her)
  if (st.blink && !m.act && r < st.blink * 0.5) {
    const away = _a.subVectors(m.pos, by.pos).setY(0).normalize(), across = _b.set(-away.z, 0, away.x).multiplyScalar(Math.random() < 0.5 ? 1 : -1);
    const to = m.pos.clone().addScaledVector(away, 5).addScaledVector(across, 4);
    to.y = Math.max(C.floor + 0.6, m.pos.y);
    startBlink(m, C, to, by);
    return;
  }
  // (a stream can't be blocked: out of its way)
  if (kind === 'spew') { if (r < st.dodge + st.block * 0.5) dodge(m, by); return; }
  if (r < st.block) m.guardT = (TELL[kind] ?? 0.6) + (kind === 'bolt' ? 0.8 : 0.45);
  else if (r < st.block + st.dodge) dodge(m, by);
}
function dodge(m, by) {
  const away = _a.subVectors(m.pos, by.pos).normalize();
  m.dodgeDir = (m.dodgeDir ?? V(0, 0, 0)).set(-away.z, 0.3, away.x).multiplyScalar(Math.random() < 0.5 ? 1 : -1);
  m.dodgeT = 0.7;
}
// what its guard does when the blow comes: blocked, or parried (and the one that threw it opened)
export function guardWill(m, by, C) {
  if (!(m.guardT > 0)) return null;
  const st = m.st, parry = Math.random() < (st.parry ?? 0) / Math.max(0.01, st.block ?? 1);
  m.shieldHit = 1;
  sparks(C, C.chestOf(m, _a).addScaledVector(_b.subVectors(by?.pos ?? m.pos, m.pos).normalize(), 0.6), 14, m.bolt);
  if (parry) { C.audio.clash?.(); return 'parry'; }
  return 'block';
}
// hurt: its health down (its style's armour), flinching; beaten, it falls back out of it a while
export function hurtWill(m, amount, from, by, C) {
  if (!m.st) return;
  m.hp -= amount * (m.st.armor ?? 1) * (m.reel > 0 ? 0.3 : 1);
  m.hitT = 0;
  m.stagger = Math.max(m.stagger, 0.3);
  if (Math.random() < 0.5) sparks(C, C.chestOf(m, _a), 8, by?.side === 'death' ? 'will' : by?.side ?? 'will', 3);
  // (something hanging on it: its shield up to shove it off)
  if (by?.action?.phase === 'feed' && Math.random() < 0.55) m.guardT = Math.max(m.guardT, 0.5);
  if (m.hp <= 0 && !(m.reel > 0)) {
    m.hp = 0;
    m.reel = 3.5;
    m.guardT = 0;
    if (m.act) endAct(m, C);
    C.audio.impact?.(0.5);
    C.onOursDown?.(m);
  }
}

// its shield: a dish of its light before its chest, toward what's coming, while its guard's up
function shield(m, C) {
  const on = m.guardT > 0 && !m.blink;
  if (!on && !m.fx?.shield?.visible) return;
  const g = made(C, m, 'shield', new THREE.SphereGeometry(0.85, 20, 8, 0, Math.PI * 2, 0, 0.7));
  g.visible = on;
  if (!on) return;
  const chest = C.chestOf(m, _a), to = m.threat?.alive ? _b.subVectors(m.threat.pos, m.pos).normalize() : _b.set(Math.sin(m.yaw), 0, Math.cos(m.yaw));
  g.position.copy(chest).addScaledVector(to, 0.35);
  g.quaternion.setFromUnitVectors(_up, to);
  m.shieldHit = Math.max(0, (m.shieldHit ?? 0) - 0.08);
  g.userData.set('uTime', C.engine.time);
  g.userData.set('uForm', Math.min(1, (g.userData.u.uForm.value ?? 0) + 0.25));
  g.userData.set('uOpacity', 0.75 + 0.25 * m.shieldHit);
}

// Carol's crystal round one of them: grown round it, held there (the one in it open to whatever hits it), then shattered
function encase(m, C, f, dur) {
  const g = made(C, m, 'crystal', new THREE.IcosahedronGeometry(1, 0), 'love');
  g.visible = true;
  m.crystalOn = { f, t: 0, dur };
  f.expose?.(dur);
  f.stagger = Math.max(f.stagger ?? 0, dur);
  C.audio.constructForm?.(0.8);
  sparks(C, C.chestOf(f, _a), 24, 'love');
}
function crystal(m, C, dt) {
  const c = m.crystalOn;
  if (!c) return;
  c.t += dt;
  const g = m.fx.crystal, f = c.f, h = f.hips ?? 1;
  g.position.set(f.pos.x, f.pos.y + h, f.pos.z);
  g.scale.set(h * 0.95, h * 1.25, h * 0.95);
  g.rotation.y += dt * 0.3;
  g.userData.set('uForm', Math.min(1, c.t / 0.25));
  g.userData.set('uTime', C.engine.time);
  if (c.t >= c.dur || !f.alive) {
    g.visible = false;
    m.crystalOn = null;
    sparks(C, g.position, 30, 'love', 7);
    C.audio.shatter?.();
  }
}

// Walker's light into one of them: a line of blue motes from his ring to them
function healFx(C, from, to) {
  if (Math.random() > 0.7) return;
  C.sparks.emit(2, (q, v) => { const s = Math.random(); q[0] = from.x + (to.x - from.x) * s; q[1] = from.y + (to.y - from.y) * s; q[2] = from.z + (to.z - from.z) * s; v[0] = (to.x - from.x) * 0.8; v[1] = (to.y - from.y) * 0.8 + 0.4; v[2] = (to.z - from.z) * 0.8; }, { life: 0.35, size: [0.08, 0.02], color: SPARKS.hope });
  C.flare.emit(1, (q, v) => { q[0] = to.x; q[1] = to.y; q[2] = to.z; v[0] = v[1] = v[2] = 0; }, { life: 0.15, size: [0.6, 0], color: SPARKS.hope });
}

// (for the story: how one of ours is doing)
export const healthOf = (m) => (m.maxHp ? clamp(m.hp / m.maxHp, 0, 1) : 1);
