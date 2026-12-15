import * as THREE from 'three';
import { rotateBoneWorld } from './IK.js';

const { smoothstep } = THREE.MathUtils;
const up = new THREE.Vector3(0,1,0), axis = new THREE.Vector3(), local = new THREE.Vector3();
const q = new THREE.Quaternion(), basis = new THREE.Quaternion(), foot = new THREE.Vector3();

// World-space force. Pose time belongs to the animator so offscreen characters
// that advance several frames at once still recover at the same rate.
export function react(anim, direction, speed, grounded = false) {
  if (!anim || !direction || speed < 2) return;
  const landing = grounded && speed >= 12 && !anim.impact?.down;
  if (!landing && anim.impact && anim.impact.t < anim.impact.lock && speed < anim.impact.speed) return;
  const dir = new THREE.Vector3().copy(direction).normalize();
  const hard = speed >= 12;
  const down = hard && grounded;
  const duration = down ? 1.04 : hard ? .76 : .24 + speed * .023;
  anim.impact = { dir, speed, down, t: 0, duration, lock: down ? .78 : hard ? .38 : 0 };
}

export function locked(anim) {
  const r = anim?.impact;
  return !!r && r.t < r.lock;
}

// Kinematic walkers consume velocity in their own arena controller. A dynamic
// flier reads Rapier velocity next frame, so apply the change there directly.
export function knockActor(actor, dir, speed, grounded = false) {
  if (!dir || !speed) return;
  const v = new THREE.Vector3().copy(dir);
  if (grounded) v.y = 0;
  v.normalize();
  if (v.lengthSq() === 0) v.set(-Math.sin(actor.yaw || 0),0,-Math.cos(actor.yaw || 0));
  react(actor.anim, v, speed, grounded);
  const rb = actor.rb;
  if (rb?.isDynamic()) {
    const next = new THREE.Vector3().copy(rb.linvel()).multiplyScalar(.46).addScaledVector(v,speed).clampLength(0,26);
    rb.setLinvel(next,true);
  } else if (actor.vel) {
    actor.vel.multiplyScalar(.46).addScaledVector(v,speed).clampLength(0,26);
  }
}

export function impactPose(rig, r) {
  const b = rig.bones, root = rig.root;
  const u = r.t / r.duration;
  const hit = smoothstep(u,0,.14) * (1 - smoothstep(u,.22,.94));
  const fall = r.down ? smoothstep(u,0,.34) * (1 - smoothstep(u,.54,1)) : 0;
  const force = Math.min(1,r.speed/16);
  root.updateMatrixWorld(true);
  root.getWorldQuaternion(basis);
  axis.crossVectors(up,r.dir);
  if (axis.lengthSq() < .025) axis.set(1,0,0).applyQuaternion(basis);
  axis.normalize();
  const turn = (bone, around, amount) => {
    rotateBoneWorld(bone,q.setFromAxisAngle(around,amount));
    bone.updateMatrixWorld(true);
  };
  // The pelvis follows first, then the shoulders fold and the head trails.
  turn(b.hips,axis,fall * 1.39 + (r.down ? .06 : .69) * hit * force);
  local.set(1,0,0).applyQuaternion(basis);
  const curl = r.down ? .32 * Math.sin(Math.PI * u) : .14 * hit * force;
  turn(b.spine,axis,.21 * hit * force);
  turn(b.chest,local,curl);
  turn(b.head,axis,-.24 * hit * force);
  for (const side of ['L','R']) {
    const k = side === 'L' ? 1 : .62;
    turn(b['thigh_'+side],local,-k * (.42 * fall + .29 * force * hit));
    turn(b['shin_'+side],local,k * (.68 * fall + .46 * force * hit));
    turn(b['upperArm_'+side],axis,-.48 * hit * force * k);
  }
  if (fall > 0) {
    // Lower the pelvis with the tilt, limited by actual limb positions.
    const y = root.getWorldPosition(foot).y;
    let drop = rig.hipsHeight * .8 * fall * fall;
    for (const key of ['foot_L','foot_R','shin_L','shin_R','head','chest','hand_L','hand_R','hips']) {
      drop = Math.min(drop,b[key].getWorldPosition(foot).y - y - (key === 'head' ? .14 : .055));
    }
    b.hips.position.y -= Math.max(0,drop) / Math.max(.001,root.getWorldScale(foot).y);
    root.updateMatrixWorld(true);
  }
}
