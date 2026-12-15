import * as THREE from 'three';
import { Physics, RAPIER, initPhysics } from '../src/engine/Physics.js';
import { Player } from '../src/characters/Player.js';
import { impactPose } from '../src/characters/Impact.js';
import { RingPowers } from '../src/powers/RingPowers.js';
import { fistGeometry, mirrorX, shieldGeometry } from '../src/powers/Constructs.js';
import { FearCorps } from '../src/enemies/FearCorps.js';

export async function checkCombat() {
  await initPhysics();
  const v = (x=0,y=0,z=0) => new THREE.Vector3(x,y,z);
  const ok = (value,msg) => { if (!value) throw Error(msg); };
  const physics = new Physics(), scene = new THREE.Scene(), player = new Player({});
  const noop = () => {};
  player.spawn(physics,scene,v());
  player.control = true;
  player.animator = { lean:{}, reach:noop };
  player.rig = { root:new THREE.Group(), bonePosition:(_,out) => out.set(0,1,0) };
  const fist = fistGeometry(), hits = [];
  const target = { alive:true, radius:.4, position:v(0,1,4), hit(amount,pt,dir) { hits.push([amount,dir.clone()]); return amount; } };
  const p = Object.assign(Object.create(RingPowers.prototype), {
    scene, player, physics, engine:{ time:1, camera:new THREE.PerspectiveCamera() },
    input:{ rumble:noop }, director:{ pos:v(), look:v(0,0,1), shake:noop },
    geo:{ fist, fistL:mirrorX(fist), shield:shieldGeometry() }, stats:{ strikes:0,blocks:0 },
    mods:{ cost:1, damage:1, parry:0 }, live:[], walls:[], targets:new Set([target]), watchers:new Set(),
    hook:{ next:'R', until:0 }, aim:{ from:v(0,1,0), travel:v(0,0,1), point:target.position, dist:4 },
    audio:{ punch:noop, impact:noop, hitTick:noop, whoosh:noop, shieldUp:noop, hum:()=>({stop:noop}), dissolve:noop, parry:noop, shieldHit:noop },
    charge:60, hud:{ callout:noop, damageNumber:noop }, sparks:{ emit:noop }, flash:{ position:v() },
    formSparks:noop, ringPos:out=>out.set(0,1,0),
  });
  for (const side of ['R','L','U']) {
    ok(p.hookSide() === side,'combo order');
    p.throwHook();
    const strike = p.live.at(-1);
    for (let i=0;i<28;i++) {
      strike.update(1/60,i/60);
      ok(Math.abs(strike.mesh.quaternion.length()-1)<.001,'bad wrist rotation');
    }
    p.engine.time += .47;
  }
  ok(hits.length === 3 && hits[0][1].x*hits[1][1].x < 0 && hits[2][1].y > .5,'strike directions or duplicate hits');
  p.clearConstructs();
  const source = v(0,1,4);
  p.raiseShield(true);
  p.shield.update(.17,1);
  ok(p.guardHit(source) === 'parry' && p.charge > 60 && !player.offBalance,'fresh parry');
  const refund = p.charge;
  ok(p.guardHit(source) === 'parry' && p.charge === refund && p.stats.parries === 1,'volley refund');
  ok(p.dealDamage(target,40,source,source,'hook') === 50 && p.dealDamage(target,40,source,source,'hook') === 40,'one counter');
  p.shield.update(.75,2);
  ok(p.guardHit(source) === 'block' && player.recoil.z < 0,'early guard');
  ok(p.guardHit(source,source,24) === 'block' && player.offBalance && p.shield.ending,'break');
  const root = new THREE.Group(), bones = {};
  const bone = (key,parent,y) => { const b = bones[key] = new THREE.Bone(); parent.add(b); b.position.y=y; return b; };
  const hips = bone('hips',root,1), chest = bone('chest',bone('spine',hips,.25),.25);
  bone('head',chest,.34);
  for (const side of ['L','R']) {
    bone('foot_'+side,bone('shin_'+side,bone('thigh_'+side,hips,0),-.46),-.46);
    bone('hand_'+side,bone('upperArm_'+side,chest,0),-.52);
  }
  player.animator.impact.t = .44;
  impactPose({ root,bones,hipsHeight:1 },player.animator.impact);
  ok(hips.position.y < .55 && Math.abs(hips.quaternion.x) > .5,'body stayed upright');
  p.clearConstructs();
  player.clearReaction();
  p.engine.time += 2;
  p.raiseShield(true);
  for (let i=0;i<190 && !p.shield.ending;i++) p.shield.update(1/60,i/60);
  ok(p.shield.ending && p.guardSpent,'passive guard');
  p.clearConstructs();
  player.clearReaction();
  physics.fixedBox(v(0,-.5,0),v(50,.5,50));
  player.place(v(0,3,0));
  player.flying = true;
  player.grounded = false;
  player.kcc.disableSnapToGround();
  player.kcc.disableAutostep();
  player.autoAnim = false;
  Object.assign(player.animator,{ feet:{}, update:noop, twist:0, lean:{ pitch:0, roll:0 } });
  player.input = { moveAxis:()=>({ x:0,z:0 }), down:()=>false };
  player.air = { floor:()=>0, canLand:()=>true, center:v(), radius:200, ceiling:80 };
  physics.step(1/60);
  player.vel.set(0,7,0);
  player.receiveImpact(v(0,-1,-.25),22);
  ok(player.vel.y < -16 && player.offBalance && !player.animator.impact.down,'airborne slam');
  const facing = player.yaw;
  for (let i=0;i<32 && player.flying;i++) {
    player.updateFlight(1/60);
    physics.step(1/60);
  }
  ok(!player.flying && player.grounded && player.animator.impact?.down && player.position.y>=-.04,'slam landing');
  ok(Math.abs(player.yaw-facing)<.01,'turned into the knockback');
  const ally = { vel:v(), anim:{}, stagger:0 };
  FearCorps.prototype.knock.call({},ally,v(0,-1,0),15,.35);
  ok(ally.vel.y === -15 && ally.stagger > 0 && ally.anim.impact,'AI against ally');
  const foe = { anim:{}, stagger:0, rb:physics.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic()) };
  physics.world.createCollider(RAPIER.ColliderDesc.ball(.4),foe.rb);
  FearCorps.prototype.knock.call({},foe,v(1,0,0),13,.35);
  ok(foe.rb.linvel().x > 12 && foe.anim.impact,'AI dynamic impulse');
  player.removeFromPhysics();
  physics.dispose();
  return 'combo, parry, counter, guard break, knockdown, air slam and AI momentum';
}
