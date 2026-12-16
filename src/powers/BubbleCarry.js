import * as THREE from 'three';
import { RAPIER } from '../engine/Physics.js';
import { createBeam } from './Constructs.js';

const DOWN = { x: 0, y: -1, z: 0 };

// Only free-roam passengers expose a move operation. Scripted traps keep
// their chapter's positioning, duration and release conditions.
export class BubbleCarry {
  constructor(bubble) {
    this.b = bubble;
    this.press = 0;
    this.blocker = c => !c.isSensor() && c.handle !== bubble.P.player.collider?.handle && !bubble.handles.includes(c.handle);
  }

  start() {
    const { P, ent, mesh } = this.b;
    ent.pickup?.();
    this.safe = mesh.position.clone();
    this.goal = new THREE.Vector3();
    this.delta = new THREE.Vector3();
    this.from = new THREE.Vector3();
    this.to = new THREE.Vector3();
    this.beam = createBeam(0.032);
    this.beam.userData.u.uOpacity.value = 0.92;
    P.scene.add(this.beam);
    this.checkAt = 0;
  }

  // Retain the last supported position over water or obstructed ground.
  landingPoint() {
    const { P, ent, mesh } = this.b, pos = mesh.position;
    if (P.player.air?.canLand && !P.player.air.canLand(pos.x, pos.z)) return this.safe;
    const world = P.physics.world;
    const hit = world.castRayAndGetNormal(new RAPIER.Ray(pos, DOWN), 800, true,
      undefined, undefined, undefined, undefined, c => this.blocker(c) && c.parent()?.isFixed());
    if (!hit || hit.normal.y < 0.65 || hit.timeOfImpact < ent.lift - 0.08) return this.safe;
    const y = pos.y - hit.timeOfImpact;
    if (y <= P.water) return this.safe;
    const goal = this.goal.set(pos.x, y + ent.lift + 0.025, pos.z);
    const col = ent.body.collider(0);
    this.from.copy(col.translation()).sub(ent.body.translation()).add(goal);
    this.from.y -= ent.lift;
    if (!world.intersectionWithShape(this.from, col.rotation(), col.shape,
      undefined, undefined, undefined, undefined, this.blocker)) this.safe.copy(goal);
    return this.safe;
  }

  follow(dt, time) {
    const { P, ent, mesh, r } = this.b, { delta, goal, from, to } = this;
    const pos = mesh.position, player = P.player;
    // Ahead and to the side, keeping the camera and reticle clear.
    delta.subVectors(P.director.look, P.director.pos).setY(0);
    if (delta.lengthSq() < 1e-6) delta.set(Math.sin(player.yaw), 0, Math.cos(player.yaw));
    delta.normalize();
    goal.copy(player.position).addScaledVector(delta, r + 2.2);
    goal.x -= delta.z * (r + 0.55);
    goal.z += delta.x * (r + 0.55);
    goal.y += r + 1.05 + 0.075 * Math.sin(time * 2.3);
    delta.subVectors(goal, pos).multiplyScalar(1 - Math.exp(-10 * dt));
    // Sweep the actual passenger, not the oversized light effect.
    const col = ent.body.collider(0);
    if (delta.lengthSq() > 1e-8) {
      const hit = P.physics.world.castShape(col.translation(), col.rotation(), delta, col.shape,
        0, 1, false, undefined, undefined, undefined, undefined, this.blocker);
      if (hit) delta.multiplyScalar(Math.max(0, hit.time_of_impact - 0.01));
      pos.add(delta);
      ent.move(pos);
    }
    if ((this.checkAt -= dt) <= 0) { this.landingPoint(); this.checkAt = 0.18; }
    P.ringPos(from);
    to.subVectors(from, pos).normalize().multiplyScalar(r).add(pos);
    this.beam.userData.span(from, to);
    this.beam.userData.u.uTime.value = time;
    if (pos.distanceToSquared(player.position) > 48 ** 2) this.release();
  }

  release() {
    const { P, ent } = this.b;
    if (P.tether === this.b) P.tether = null;
    this.press = 0;
    if (!this.beam) return;
    this.beam.removeFromParent();
    this.beam.geometry.dispose();
    this.beam.material.dispose();
    this.beam = null;
    if (!ent.gone?.()) this.landing = this.landingPoint().clone();
  }

  settle() {
    const { ent, mesh } = this.b;
    if (!this.landing || ent.gone?.()) return;
    mesh.position.copy(this.landing);
    ent.move(this.landing);
    ent.body.setTranslation(ent.body.nextTranslation(), true);
    ent.delivered?.();
    this.landing = null;
  }

  update(dt, time) {
    const { P, ent, mesh, ending } = this.b;
    const held = !ending && P.tether === this.b && P.selected === 'bubble' && P.player.control &&
      !P.wheelState && !P.freeze && P.input.down('Mouse0');
    if (!held) this.release();
    else if (!this.beam && (this.press += dt) >= 0.28) this.start();
    if (this.beam) this.follow(dt, time);
    if (this.landing) {
      const dist = mesh.position.distanceTo(this.landing);
      if (dist <= Math.max(0.04, 16 * dt)) this.settle();
      else {
        mesh.position.lerp(this.landing, Math.min(1, dt * Math.max(16 / dist, 3)));
        ent.move(mesh.position);
      }
    }
  }

  dispose() {
    this.release();
    this.settle();
  }
}
