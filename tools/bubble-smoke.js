import * as THREE from 'three';
import { Physics, RAPIER, initPhysics } from '../src/engine/Physics.js';
import { Player } from '../src/characters/Player.js';
import { RingPowers } from '../src/powers/RingPowers.js';
import { TRAP } from '../src/story/Trap.js';

export async function checkBubble() {
  await initPhysics();
  const ok = (condition, message) => { if (!condition) throw Error(message); };
  const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const physics = new Physics(), w = physics.world, scene = new THREE.Scene();
  physics.fixedBox(v(0, -0.5, 0), v(100, 0.5, 100));
  const player = new Player({});
  player.spawn(physics, scene, v());
  player.control = true;
  const rb = w.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, 0, 0.7));
  const person = { pos: v(0, 0, 0.7), active: true, rb, anim: { reach() {} } };
  const capsule = w.createCollider(RAPIER.ColliderDesc.capsule(0.55, 0.28).setTranslation(0, 0.86, 0), rb);
  const story = { ...TRAP, cityLife: { people: [person] }, ferrisScene: { smash: { items: [] } } };
  let down = true, time = 0;
  const p = Object.assign(Object.create(RingPowers.prototype), {
    player, physics, scene, water: -0.5, selected: 'bubble', charge: 100, mods: { cost: 1 },
    live: [], walls: [], audio: { dissolve() {} }, watchers: new Set(), cooldown: 0,
    geo: { bubble: new THREE.SphereGeometry(1) }, director: { pos: v(), look: v(0, 0, 1) },
    ringPos(out) { return out.copy(player.position); }, castArm() {}, formSparks() {},
    input: { hit: k => k === 'Mouse0', down: k => down && k === 'Mouse0' },
  });
  const step = n => {
    for (let i = 0; i < n; i++) {
      time += 1 / 60;
      for (const b of p.live) b.update(1 / 60, time);
      physics.step(1 / 60);
    }
  };
  const cast = ent => { p.cooldown = 0; p.aim = { trap: ent, point: ent.center(v()), valid: true }; p.updateCast(); };
  cast(story.personTrap(person));
  const b = person.trapped;
  step(3);
  down = false; step(20);
  ok(!b.carry.beam && person.pos.z === 0.7, 'tap must stay stationary');
  ok(!player.filter(capsule) && !player.filter(b.col), 'payload or shell blocks Hal');
  w.createCollider(RAPIER.ColliderDesc.ball(0.45).setTranslation(0, 0.9, 2.2).setSensor(true));
  step(1);
  player.computeMovement(v(0, 0, 3));
  ok(player.kcc.computedMovement().z > 2.95, 'close bubble blocks walking');
  down = true;
  const charge = p.charge;
  cast(story.personTrap(person));
  ok(p.live.length === 1 && p.charge === charge, 're-grab charged twice');
  step(50);
  ok(b.carry.beam?.visible && person.pos.z > 2.8, 'carry did not start');
  player.place(v(7, 12, 1)); player.flying = true;
  step(950);
  ok(!b.ending && person.pos.y > 12 && person.pos.x > 4, 'flight or timeout');
  down = false; step(100);
  ok(!p.tether && !b.carry.landing && Math.abs(person.pos.y) < 0.08 && person.pos.x > 4, 'landing');
  p.clearConstructs();
  ok(!person.trapped && player.filter(capsule) && !player.bubblePass.size, 'cleanup');
  player.place(v());
  const body = w.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0, 0, 3));
  w.createCollider(RAPIER.ColliderDesc.cuboid(0.9, 0.65, 1.9).setTranslation(0, 0.75, 0), body);
  const it = { body, object: new THREE.Group(), kind: 'car' };
  it.object.position.z = 3;
  story.ferrisScene.smash.items.push(it);
  physics.dynamics.push({ body, mesh: it.object });
  down = true;
  cast(story.carTrap(it)); step(65);
  ok(it.shielded && it.object.position.y > 2 && !player.filter(body.collider(0)), 'car pickup');
  const wall = physics.fixedBox(v(0, 5, 9), v(15, 5, 0.25));
  step(1); player.position.z = 12; step(40);
  ok(it.object.position.z < 7 && Number.isFinite(it.object.position.z), 'swept car crossed wall');
  w.removeRigidBody(wall);
  step(40);
  p.clearConstructs();
  ok(body.isDynamic() && !it.shielded && !it.trapped && !player.bubblePass.size, 'car cleanup');
  player.removeFromPhysics();
  physics.dispose();
  return 'near cast, walk, re-grab, flight, landing, car, obstruction and cleanup';
}
