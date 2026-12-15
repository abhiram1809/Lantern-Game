import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Local +Z is the beak. Three instanced draws for all five flocks.
// Bent elbows and swept black tips keep a readable silhouette while gliding.
function colour(geo, hex) {
  const rgb = new THREE.Color(hex), a = new Float32Array(geo.attributes.position.count * 3);
  for (let i = 0; i < a.length; i += 3) rgb.toArray(a, i);
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return geo;
}

function wing() {
  const geo = new THREE.BufferGeometry(), positions = [], colors = [];
  const ribs = [[0,0,.12,-.13],[.29,.11,.16,-.09],[.52,.07,.065,-.13],[.68,.025,-.075,-.17],[.8,-.035,-.23,-.24]];
  for (let i = 0; i < ribs.length - 1; i++) {
    const a = ribs[i], b = ribs[i+1], rgb = new THREE.Color([0xdee4e8,0xb4c2cf,0x556070,0x222932][i]);
    for (const [r,k] of [[a,2],[b,2],[a,3],[a,3],[b,2],[b,3]]) {
      positions.push(r[0],r[1],r[k]);
      colors.push(rgb.r,rgb.g,rgb.b);
    }
  }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

export class Gulls {
  constructor(root, pier, offsetZ) {
    this.time = 0;
    this.origin = new THREE.Vector3(pier.x1, 0, pier.z + offsetZ);
    this.birds = [];
    for (const [x,z,count,radius,y] of [[18,45,7,42,22],[202,-40,5,33,14],[295,120,8,60,32],[230,-245,6,70,26],[-72,-100,4,50,9]]) {
      for (let i = 0; i < count; i++) this.birds.push({ x,z,radius,y,i,phase: this.birds.length * 4.73 });
    }
    const body = mergeGeometries([
      colour(new THREE.SphereGeometry(1,8,5).scale(.093,.09,.26), 0xf7f5ec),
      colour(new THREE.SphereGeometry(.078,7,4).translate(0,.06,.21), 0xfffcf2),
      colour(new THREE.ConeGeometry(.032,.106,5).rotateX(Math.PI/2).translate(0,.056,.315), 0xffb02a),
      colour(new THREE.BoxGeometry(.18,.022,.18).translate(0,.018,-.26), 0xf7f5ee),
    ]);
    const mat = new THREE.MeshStandardMaterial({ vertexColors:true, side:THREE.DoubleSide, roughness:.86 });
    const instances = (geo,n) => {
      const m = new THREE.InstancedMesh(geo,mat,n);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.position.copy(this.origin);
      m.boundingSphere = new THREE.Sphere(new THREE.Vector3(140,20,-70), 367);
      m.visible = false;
      root.add(m);
      return m;
    };
    this.bodies = instances(body,this.birds.length);
    const left = wing().scale(-1,1,1);
    left.computeVertexNormals();
    this.left = instances(left,this.birds.length);
    this.right = instances(wing(),this.birds.length);
    this.pose = new THREE.Object3D();
    this.hinge = new THREE.Matrix4();
  }

  update(dt, camera, night) {
    const t = this.time += dt;
    const visible = night < .84 && camera.position.distanceToSquared(this.origin) < 920 ** 2;
    this.bodies.visible = this.left.visible = this.right.visible = visible;
    if (!visible) return;
    const p = this.pose;
    for (let j = 0; j < this.birds.length; j++) {
      const {x,z,i,y,phase,radius} = this.birds[j];
      const r = radius + 5 * Math.sin(phase), a = (t * 8 - i * 4.8) / radius + x;
      const rise = Math.sin(t * .62 + phase);
      p.position.set(x + r * Math.sin(a), y + 1.3 * rise + i * .54 + 3 * Math.sin(a), z + .79 * r * Math.cos(a));
      p.rotation.set(-.10 * Math.cos(t * .62 + phase), Math.atan2(Math.cos(a), -.79 * Math.sin(a)), -.19 + .08 * rise, 'YXZ');
      p.scale.setScalar(.94 + .13 * Math.sin(phase));
      p.updateMatrix();
      this.bodies.setMatrixAt(j,p.matrix);
      const flap = .06 + .49 * Math.sin(18 * t + phase) * THREE.MathUtils.smoothstep(rise,-.05,.68);
      this.left.setMatrixAt(j,this.hinge.makeRotationZ(-flap).premultiply(p.matrix));
      this.right.setMatrixAt(j,this.hinge.makeRotationZ(flap).premultiply(p.matrix));
    }
    this.bodies.instanceMatrix.needsUpdate = this.left.instanceMatrix.needsUpdate = this.right.instanceMatrix.needsUpdate = true;
  }
}

// The tower builder emits positions in the same frame as each streamed block.
// Share timing and material across blocks. The block owns the point geometry.
export function beaconMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { clock: { value: 0 }, night: { value: 0 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      uniform float clock, night;
      varying float strength;
      void main() {
        vec4 v = modelViewMatrix * vec4(position, 1.);
        float beat = sin(clock * 3.8 + floor(position.x / 32.) * 1.9);
        strength = night * (.16 + .84 * smoothstep(.58,.96,beat))
          * (1. - smoothstep(650.,920.,-v.z));
        gl_Position = projectionMatrix * v;
        gl_PointSize = clamp(1750. / max(1.,-v.z), 5., 48.);
      }`,
    fragmentShader: `
      varying float strength;
      void main() {
        float d = length(gl_PointCoord - .5);
        float halo = pow(max(0., 1. - 2. * d), 3.);
        gl_FragColor = vec4(1., .025, .008, strength * (halo + .6 * (1. - smoothstep(.02,.12,d))));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
