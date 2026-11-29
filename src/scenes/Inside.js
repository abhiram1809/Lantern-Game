import * as THREE from 'three';
import { RAPIER, Physics } from '../engine/Physics.js';
import { Fire } from '../fx/Particles.js';
import { prop, hasProp } from '../props/Props.js';
import { Dream } from './Dream.js';

// Part One's dream as Parallax keeps it (Part Eight, `parallax`): the same airfield at sunset, seen from where the boy
// stood at the fence, with ground to walk on and the fence behind; the crash brought in off the runway's far side,
// near enough to walk to (Part One's was a fire on the horizon), and the wreck there once the jet has come down.
export const START = new THREE.Vector3(0, 0, -10.5);
export const WRECK = new THREE.Vector3(12, 0, -64);

export class Inside extends Dream {
  build() {
    super.build();
    const s = this.scene;
    this.physics = new Physics();
    this.interactables = [];
    this.physics.fixedGround(400, 0);
    // the fence at his back (he came through it, a boy; a man, he only walks away from it)
    this.physics.fixedCollider(RAPIER.ColliderDesc.cuboid(30, 1.2, 0.2), { x: 0, y: 1.2, z: -7 });
    // the far edge of what he can walk: the crash is the only way to go
    this.physics.fixedCollider(RAPIER.ColliderDesc.cuboid(0.5, 3, 60), { x: -34, y: 3, z: -40 });
    this.physics.fixedCollider(RAPIER.ColliderDesc.cuboid(0.5, 3, 60), { x: 46, y: 3, z: -40 });
    this.physics.fixedCollider(RAPIER.ColliderDesc.cuboid(40, 3, 0.5), { x: 6, y: 3, z: -96 });
    // the wreck: his father's jet nose first into the dirt, burnt black (shown when it comes down)
    this.wreck = new THREE.Group();
    if (hasProp('f104')) {
      const j = prop('f104');
      j.traverse((o) => {
        if (!o.isMesh) return;
        o.material = o.material.clone();
        o.material.color?.multiplyScalar(0.14);
        o.material.roughness = 0.92;
        o.material.metalness = 0.15;
        o.material.emissive?.setRGB(0.05, 0.012, 0);
        o.castShadow = true;
      });
      // (nose down at 34 degrees, the tail up, sunk to the cockpit; the fin torn to one side)
      j.rotation.set(0.6, 0.9, 0.35);
      j.position.set(0, 1.4, 0);
      this.wreck.add(j);
    }
    this.wreck.position.copy(WRECK);
    this.wreck.visible = false;
    s.add(this.wreck);
    this.physics.fixedCollider(RAPIER.ColliderDesc.cuboid(3.2, 2, 3.2), { x: WRECK.x, y: 2, z: WRECK.z });
    this.fire = new Fire(WRECK.clone(), { radius: 3.5, rate: 70, height: 7, embers: true });
    this.fire.intensity = 0;
    this.fire.light.distance = 70;
    this.fire.light.intensity = 0;
    s.add(this.fire.group);
    return this;
  }

  ground() { return 0; }

  update(dt, t, camera, renderer) {
    super.update(dt, t, camera, renderer);
    this.physics.step(dt);
    this.fire.update(dt, t, camera, renderer);
    this.fire.light.intensity = this.fire.intensity * 22; // (more, and the wreck and Hal before it bloomed white)
  }
}
