import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { assetUrl } from '../engine/Assets.js';
import { solveTwoBone, rotateBoneWorld } from './IK.js';
import { damp, clamp } from '../engine/Time.js';

// Dex-Starr (Part Nine's cold open): a cat on his own skeleton (tools/build-cat.mjs: translation-only bones at the
// joints of the download's rig, the rest pose standing), moved procedurally, the way games do four legs: the body
// carried at its height over the ground, a gait's phase advanced by the distance covered (a walk's lateral sequence,
// hind then fore on each side; a trot's diagonal pairs; a bound's pairs), each paw planted in the world while it bears
// and swung on an arc to its next footfall (where it should be under the shoulder or hip, a half-stance ahead at the
// speed it's going), and the legs reached there by IK (the two long bones solved, the wrist or hock and the paw set
// after). Standing, a paw left out of place by a turn steps back under him, one at a time. The spine bends into the
// turn and flexes with the gait, the head looks (gently), the tail is carried by its mood. Poses blend over the walk:
// `sit` (haunches down, front legs straight), `crouch` (low, the head down to what he eats), `arch` (back up, legs
// stiff, the tail up: a hiss) and `fly` (the red ring's: held in its light, legs reaching, claws out).
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const _a = V(0, 0, 0), _b = V(0, 0, 0), _c = V(0, 0, 0), _d = V(0, 0, 0), _q = new THREE.Quaternion(), _e = new THREE.Euler();
const _m = new THREE.Matrix4(), _up = V(0, 1, 0);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// the legs: their chains, which way the middle joint bends (in the body's frame: elbows back, knees forward), the gait
// phase each sets down at (walk, trot, bound), and front or hind
const LEGS = [
  { id: 'FL', chain: ['upperArmF_L', 'foreArmF_L', 'wristF_L', 'pawF_L', 'toeF_L'], pole: V(0, 0, -1), phase: [0.25, 0.5, 0.0], front: true },
  { id: 'FR', chain: ['upperArmF_R', 'foreArmF_R', 'wristF_R', 'pawF_R', 'toeF_R'], pole: V(0, 0, -1), phase: [0.75, 0.0, 0.08], front: true },
  { id: 'HL', chain: ['thighH_L', 'shinH_L', 'hockH_L', 'pawH_L', 'toeH_L'], pole: V(0, 0, 1), phase: [0.0, 0.0, 0.5], front: false },
  { id: 'HR', chain: ['thighH_R', 'shinH_R', 'hockH_R', 'pawH_R', 'toeH_R'], pole: V(0, 0, 1), phase: [0.5, 0.5, 0.58], front: false },
];
const TAIL = ['tail1', 'tail2', 'tail3', 'tail4', 'tail5', 'tail6'];

let gltfPromise = null;
export const loadCat = () => (gltfPromise ??= new GLTFLoader().loadAsync(assetUrl('models/dexstarr.glb')));

export class Cat {
  constructor(gltf) {
    this.root = new THREE.Group();
    this.root.name = 'dexstarr';
    this.model = gltf.scene;
    this.root.add(this.model);
    this.bones = {};
    this.meshes = [];
    this.model.traverse((o) => {
      if (o.isBone) this.bones[o.name] = o;
      if (o.isSkinnedMesh) {
        this.meshes.push(o);
        o.castShadow = true;
        o.receiveShadow = true;
        o.frustumCulled = false;
        const m = o.material;
        m.envMapIntensity = 0.5;
        if (m.name === 'whiskers') { m.roughness = 0.5; o.castShadow = false; }
        // (the coat drawn, not photographed: its fur's bumps mostly flattened, no sheen)
        if (m.name === 'SHD_frip') { m.roughness = Math.max(m.roughness, 0.85); m.normalScale?.setScalar(0.35); this.fur = m; }
        if (m.name === 'SHD_eye') this.eye = m;
      }
    });
    // the rest: each bone's place (they never move, only turn) and every joint's in the cat's own frame
    this.model.updateMatrixWorld(true);
    this.rest = {};
    for (const [n, b] of Object.entries(this.bones)) this.rest[n] = { local: b.position.clone(), at: b.getWorldPosition(V(0, 0, 0)) };
    const r = (n) => this.rest[n].at;
    for (const leg of LEGS) {
      const [up, lo, wr, pw, toe] = leg.chain.map(r);
      leg.lenUp = up.distanceTo(lo); leg.lenLo = lo.distanceTo(wr);
      leg.foot = pw.clone().sub(wr); // (the wrist's or hock's place over the paw, standing)
      leg.toe = toe.clone().sub(pw);
      leg.home = V(pw.x, 0, pw.z); // (where the paw stands, in his frame)
      leg.hip = up.clone();
      leg.at = V(0, 0, 0); leg.from = V(0, 0, 0); leg.to = V(0, 0, 0);
      leg.planted = true; leg.swing = 0; leg.k = 0; leg.ground = 0; leg.placed = false;
    }
    this.hipH = r('hips').y;
    this.legs = LEGS.map((l) => ({ ...l, pole: l.pole.clone() }));
    // what moves him (set by whoever drives him: the player's controls, a script)
    this.vel = V(0, 0, 0);
    this.heading = 0;
    this.turnRate = 0;
    this.phase = 0;
    this.gait = 0; // 0 walk, 1 trot, 2 bound (blended)
    this.pose = { sit: 0, crouch: 0, arch: 0, fly: 0, eat: 0 };
    this.want = { sit: 0, crouch: 0, arch: 0, fly: 0, eat: 0 };
    this.look = null; // a point to look at (world), or null
    this.ground = () => 0;
    this.time = 0;
    this.lean = 0;
    this.bob = 0;
    this.headAim = { yaw: 0, pitch: 0 };
    this.tailWave = Math.random() * 6;
    this.buildGlow();
  }

  get position() { return this.root.position; }

  // where he stands now (paws reset under him: a cut, a place)
  place(at, heading = this.heading) {
    this.root.position.copy(at);
    this.heading = heading;
    this.root.rotation.y = heading;
    this.vel.set(0, 0, 0);
    for (const leg of this.legs) leg.placed = false;
  }

  // ---- the red: his eyes lit and a glow round him (the ring's light), 0 to 1
  buildGlow() {
    this.glowU = { uK: { value: 0 }, uPush: { value: 0.006 }, uColor: { value: new THREE.Color(1.05, 0.05, 0.02) }, uTime: { value: 0 } };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.glowU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */`
        #include <common>
        #include <skinning_pars_vertex>
        uniform float uPush;
        varying vec3 vN; varying vec3 vV;
        void main() {
          #include <beginnormal_vertex>
          #include <skinbase_vertex>
          #include <skinnormal_vertex>
          #include <begin_vertex>
          #include <skinning_vertex>
          transformed += normalize(objectNormal) * uPush;
          vec4 mv = modelViewMatrix * vec4(transformed, 1.0);
          vN = normalize(normalMatrix * objectNormal);
          vV = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */`
        uniform float uK; uniform vec3 uColor; uniform float uTime;
        varying vec3 vN; varying vec3 vV;
        void main() {
          float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.2);
          float flick = 0.85 + 0.15 * sin(uTime * 13.0 + gl_FragCoord.y * 0.05);
          gl_FragColor = vec4(uColor * (rim * 0.9 + 0.03) * uK * flick, 1.0);
        }`,
    });
    const body = this.meshes.find((m) => m.material === this.fur);
    this.glow = new THREE.SkinnedMesh(body.geometry, mat);
    this.glow.bind(body.skeleton, body.bindMatrix);
    this.glow.frustumCulled = false;
    this.glow.visible = false;
    this.glow.renderOrder = 2;
    body.parent.add(this.glow);
    if (this.eye) { this.eye.emissive = new THREE.Color(0, 0, 0); this.eye.emissiveMap = this.eye.map; }
  }

  rage(k) {
    this.rageK = k;
    this.glowU.uK.value = k;
    this.glow.visible = k > 0.001;
    if (this.eye) this.eye.emissive.setRGB(2.2 * k, 0.12 * k, 0.04 * k);
  }

  // ---- each frame
  update(dt) {
    if (dt <= 0) return;
    this.time += dt;
    this.glowU.uTime.value = this.time;
    for (const k of Object.keys(this.pose)) this.pose[k] = damp(this.pose[k], this.want[k], k === 'arch' ? 7 : 4, dt);
    const P = this.pose, root = this.root;
    const speed = Math.hypot(this.vel.x, this.vel.z);
    // heading follows where he's going (a script may set it outright for a turn on the spot)
    root.position.addScaledVector(this.vel, dt);
    const dh = Math.atan2(Math.sin(this.heading - root.rotation.y), Math.cos(this.heading - root.rotation.y));
    this.turnRate = dh / Math.max(dt, 1e-3);
    root.rotation.y += dh;
    const fwd = _a.set(Math.sin(root.rotation.y), 0, Math.cos(root.rotation.y));
    // the gait for the speed: walk to 0.9 m/s, trot to 2.4, then the bound
    this.gait = damp(this.gait, speed < 0.9 ? 0 : speed < 2.4 ? 1 : 2, 3, dt);
    const g = this.gait, gw = Math.max(0, 1 - g), gt = 1 - Math.abs(g - 1), gb = Math.max(0, g - 1);
    const freq = 0.9 + speed * 0.75 - gb * speed * 0.18; // strides a second
    const duty = 0.66 * gw + 0.5 * gt + 0.34 * gb;
    const moving = speed > 0.04 && P.fly < 0.5 && P.sit < 0.5;
    if (moving) this.phase = (this.phase + freq * dt) % 1;
    const strideT = 1 / freq;
    // the body's height and pitch over the ground under its two ends
    // (held up in the ring's light he's wherever he's put: only on his feet does the ground carry him)
    if (this.want.fly < 0.5) root.position.y = damp(root.position.y, this.ground(root.position.x, root.position.z), 12, dt);
    const lift = (gw * 0.006 + gt * 0.012 + gb * 0.03) * (moving ? 1 : 0);
    this.bob = moving ? Math.sin(this.phase * Math.PI * 4) * lift : damp(this.bob, 0, 6, dt);
    this.lean = damp(this.lean, clamp(-this.turnRate * speed * 0.08, -0.25, 0.25), 5, dt);
    // ---- the pose, bone by bone (every bone back to its rest turn first)
    for (const b of Object.values(this.bones)) b.quaternion.identity();
    const B = this.bones;
    const hipsDrop = P.sit * 0.175 + P.crouch * 0.07 + P.eat * 0.05 - P.arch * 0.045;
    B.hips.position.copy(this.rest.hips.local).add(_b.set(0, this.bob - hipsDrop + P.fly * 0.02, 0));
    // the spine: sitting, the whole body tips back about the hips; arched, the middle rises; bounding, it flexes
    const flex = gb * Math.sin(this.phase * Math.PI * 2) * 0.22;
    const sitPitch = -P.sit * 0.75;
    // (an arch: the back rises from the hips to its middle and comes down to the shoulders; a pitch about x that's
    // negative lifts what's ahead)
    B.hips.quaternion.setFromEuler(_e.set(sitPitch - P.arch * 0.46 + flex * 0.5 - P.eat * 0.08, -this.lean * 0.4, this.lean * 0.3));
    B.spine.quaternion.setFromEuler(_e.set(P.arch * 0.12 - flex * 0.6 + P.crouch * 0.1, -this.turnRate * 0.05, 0));
    B.chest.quaternion.setFromEuler(_e.set(P.arch * 0.58 + flex + P.sit * 0.18 + P.eat * 0.25 + P.crouch * 0.05, -this.turnRate * 0.06, -this.lean * 0.2));
    // the head: where it looks, eased; down to eat; low and forward in a hiss
    let yaw = 0, pitch = 0;
    if (this.look) {
      this.model.updateMatrixWorld(true);
      B.neck.getWorldPosition(_b);
      _c.copy(this.look).sub(_b);
      _d.copy(_c).applyQuaternion(_q.copy(root.quaternion).invert());
      yaw = clamp(Math.atan2(_d.x, _d.z), -1.1, 1.1);
      pitch = clamp(Math.atan2(_d.y, Math.hypot(_d.x, _d.z)), -0.7, 0.6);
    }
    this.headAim.yaw = damp(this.headAim.yaw, yaw, 4, dt);
    this.headAim.pitch = damp(this.headAim.pitch, pitch, 4, dt);
    const nod = moving ? Math.sin(this.phase * Math.PI * 4 + 0.6) * (0.03 + gt * 0.03) : 0;
    // (sitting, against the body's tip back: level; eating, the head working at it)
    const chew = P.eat > 0.5 ? (Math.sin(this.time * 7.5) * 0.06 + Math.sin(this.time * 3.1) * 0.04) * P.eat : 0;
    const headDown = P.eat * 0.9 + P.arch * 0.3 + P.crouch * 0.2 + P.sit * 0.5 + chew;
    B.neck.quaternion.setFromEuler(_e.set(headDown * 0.6 - this.headAim.pitch * 0.45 + nod, this.headAim.yaw * 0.45, 0, 'YXZ'));
    B.head.quaternion.setFromEuler(_e.set(headDown * 0.4 - this.headAim.pitch * 0.55 - nod * 0.5 - P.fly * 0.2, this.headAim.yaw * 0.55, 0, 'YXZ'));
    // the tail: carried a little low and swaying as he walks, up in a hiss and lashing, wrapped round him sitting,
    // streaming behind in flight
    this.tailWave += dt * (1.2 + speed * 1.5 + P.arch * 5);
    for (let i = 0; i < TAIL.length; i++) {
      const k = i / (TAIL.length - 1), w = Math.sin(this.tailWave - i * 0.7);
      // (a pitch about x that's positive lifts a tail that points back; sitting, the first bone takes back the body's tip
      // so the tail lies along the ground, the rest curling it round his paws)
      const up = -0.08 * (1 - P.sit) * (1 - P.arch) + P.arch * [1.0, 0.55, 0.15, 0.05, -0.05, -0.1][i] + P.fly * (i < 2 ? 0.15 : 0.05) + gb * 0.06 + P.sit * [1.05, 0.12, 0, 0, 0, 0][i];
      const side = w * (0.08 + 0.1 * k) * (1 + P.arch * 1.5) * (1 - P.sit * 0.8) + P.sit * (i > 0 ? 0.38 : 0.1);
      B[TAIL[i]].quaternion.setFromEuler(_e.set(up, side, 0));
      B[TAIL[i]].scale.setScalar(i === 0 ? 1 + P.arch * 0.14 : 1); // (puffed: once, at its root; a scale on each bone compounds down it)
    }
    this.model.updateMatrixWorld(true);
    // (held in the light he hangs and turns a little, as a thing in water does)
    this.model.position.y = P.fly * Math.sin(this.time * 2.1) * 0.025;
    this.model.rotation.z = P.fly * Math.sin(this.time * 1.3) * 0.05;
    // ---- the legs
    root.updateMatrixWorld(true);
    const ctx = { fwd, speed, moving, duty, strideT, g, gw, gt, gb, dt, P };
    for (const leg of this.legs) this.legHome(leg, P);
    // standing: a paw a turn left out of place steps home, one at a time, the farthest first
    if (!moving && P.fly <= 0.5 && !this.legs.some((l) => l.swing > 0)) {
      let worst = null, wd = 0.035;
      for (const l of this.legs) { const d = l.placed ? Math.hypot(l.at.x - l.homeW.x, l.at.z - l.homeW.z) : 0; if (d > wd) { wd = d; worst = l; } }
      if (worst) { worst.swing = 1e-3; worst.planted = false; worst.from.copy(worst.at); }
    }
    for (const leg of this.legs) this.legUpdate(leg, ctx);
  }

  // where a paw belongs now (world): under its shoulder or hip, tucked forward sitting
  legHome(leg, P) {
    const home = (leg.homeW ??= V(0, 0, 0)).copy(leg.home);
    if (!leg.front) home.z += P.sit * 0.17 + P.crouch * 0.02;
    else home.z -= P.eat * 0.015;
    home.applyMatrix4(this.root.matrixWorld);
    home.y = this.ground(home.x, home.z);
  }

  legUpdate(leg, { moving, duty, strideT, gw, gt, gb, dt, P }) {
    const M = this.root.matrixWorld, home = leg.homeW;
    if (P.fly > 0.5) {
      // held in the light: the legs out, the claws reaching (in his own frame, under the body)
      const reach = leg.front ? V(leg.home.x * 1.2, 0.1 + Math.sin(this.time * 3 + (leg.id === 'FL' ? 0 : 1.5)) * 0.015, leg.home.z + 0.09) : V(leg.home.x * 1.3, 0.12, leg.home.z - 0.12);
      leg.at.copy(reach.applyMatrix4(M));
      leg.planted = false;
      leg.placed = false;
      this.solveLeg(leg, leg.at, 0.9, P);
      return;
    }
    const gy = home.y;
    if (!leg.placed) { leg.at.copy(home); leg.placed = true; leg.planted = true; leg.swing = 0; }
    let curl = 0;
    if (moving) {
      const ph = ((this.phase - leg.phase[0] * gw - leg.phase[1] * gt - leg.phase[2] * gb) % 1 + 1) % 1;
      if (ph < duty) {
        if (!leg.planted) { leg.planted = true; leg.at.copy(leg.to); }
      } else {
        if (leg.planted) { leg.planted = false; leg.from.copy(leg.at); }
        const k = (ph - duty) / (1 - duty);
        // (the footfall: a half-stance ahead of home at this speed)
        leg.to.copy(home).addScaledVector(this.vel, duty * strideT * 0.5);
        leg.to.y = this.ground(leg.to.x, leg.to.z);
        leg.at.lerpVectors(leg.from, leg.to, smooth(0, 1, k));
        const h = 0.025 * gw + 0.04 * gt + 0.06 * gb;
        leg.at.y += Math.sin(k * Math.PI) * h;
        curl = Math.sin(k * Math.PI) * (leg.front ? 1.0 : 0.7);
      }
    } else {
      // standing: a paw a turn left out of place steps home, one at a time (the farthest first)
      if (leg.swing > 0) {
        leg.swing = Math.min(1, leg.swing + dt / 0.22);
        leg.at.lerpVectors(leg.from, home, smooth(0, 1, leg.swing));
        leg.at.y += Math.sin(leg.swing * Math.PI) * 0.02;
        curl = Math.sin(leg.swing * Math.PI) * 0.8;
        if (leg.swing >= 1) { leg.swing = 0; leg.planted = true; }
      } else leg.at.y = damp(leg.at.y, gy, 10, dt);
    }
    this.solveLeg(leg, leg.at, curl, P);
  }

  // reach a paw to `at` (world): the wrist or hock over it, the two long bones solved to that, then the wrist or
  // hock turned onto the paw and the paw's toes laid forward (curled back in a swing)
  solveLeg(leg, at, curl, P) {
    const B = leg.chain.map((n) => this.bones[n]);
    const Q = this.root.quaternion;
    // the foot's bones from the paw up: standing they rise from it as at rest; curled, swung back under
    // (sitting, the hind feet lie flat, the hocks on the ground behind the paws)
    const flat = leg.front ? 0 : P.sit * 1.35;
    const foot = _c.copy(leg.foot).applyAxisAngle(V(1, 0, 0), -curl * (leg.front ? 0.9 : 0.6) - flat).applyQuaternion(Q);
    const wrist = _d.copy(at).sub(foot);
    const pole = _a.copy(leg.pole).applyQuaternion(Q);
    if (!leg.front && P.sit > 0.3) pole.y += P.sit; // (sitting, the knee folds up in front of him)
    solveTwoBone(B[0], B[1], B[2], wrist, pole, 1);
    // the wrist or hock onto the paw
    B[2].updateMatrixWorld(true);
    B[2].getWorldPosition(_b);
    B[3].getWorldPosition(_a);
    const want = V(0, 0, 0).copy(at).sub(_b).normalize(), now = _a.sub(_b).normalize();
    rotateBoneWorld(B[2], _q.setFromUnitVectors(now, want));
    B[2].updateMatrixWorld(true);
    // the toes along the ground, forward (curled under in a swing)
    B[3].getWorldPosition(_b);
    B[4].getWorldPosition(_a);
    const toeWant = V(0, 0, 0).copy(leg.toe).applyAxisAngle(V(1, 0, 0), curl * 1.1).applyQuaternion(Q).normalize();
    rotateBoneWorld(B[3], _q.setFromUnitVectors(_a.sub(_b).normalize(), toeWant));
    B[3].updateMatrixWorld(true);
  }

  dispose() {
    this.root.removeFromParent();
  }
}
