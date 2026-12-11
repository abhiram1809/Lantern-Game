import * as THREE from 'three';
import { glowTexture } from '../fx/Textures.js';

// A Central Power Battery: a lantern hundreds of metres tall, a globe open front and back with a lens of light in each
// opening, its frame, neck, cap and handle ring above and its stepped base below (Oa's, Part Two; scaled down, the
// Sinestro Corps' on Qward, Part Eight). Its local +Z and -Z are the lenses; the globe's centre is the origin, the
// base's foot 240 below it. `palette`: 'green' (the Guardians'), 'yellow' (the Weaponers' copy, in fear's colour), 'blue' (the Blue Lanterns' on Odym) or 'black' (Ryut's).
const PALETTES = {
  green: { shell: [0x1f5c36, 0x0a3a1c], trim: [0x173a25, 0x06200f], seam: [0.3, 1.5, 0.75], deep: [0.06, 0.72, 0.27], core: [0.6, 1.3, 0.75], lamp: 0x44ff88, glow: 'rgba(90,255,150,0.35)', halo: [0.3, 1, 0.5] },
  blue: { shell: [0x1d3c6c, 0x0a1d40], trim: [0x15243e, 0x060f22], seam: [0.4, 0.85, 1.7], deep: [0.06, 0.3, 0.8], core: [0.65, 0.95, 1.5], lamp: 0x6ab0ff, glow: 'rgba(110,170,255,0.35)', halo: [0.38, 0.66, 1] },
  // the Black Central Battery (Part Nine's sting, on Ryut): black, its seams a dead grey-white, its lens a black with a
  // faint grey core; next to no light out of it
  black: { shell: [0x0a0a0c, 0x000000], trim: [0x101013, 0x000000], seam: [0.36, 0.36, 0.4], deep: [0.0, 0.0, 0.0], core: [0.05, 0.05, 0.06], lamp: 0x8a8a9a, glow: 'rgba(170,170,190,0.18)', halo: [0.32, 0.32, 0.36] },
  // the white (Part Ten's end, by the road to the field): pale pearl, its seams and lens a soft blue-white light
  white: { shell: [0xc8ccd6, 0x5a6070], trim: [0x9aa0ae, 0x30343e], seam: [1.3, 1.36, 1.55], deep: [0.55, 0.62, 0.78], core: [1.4, 1.45, 1.6], lamp: 0xe8eeff, glow: 'rgba(230,238,255,0.35)', halo: [0.9, 0.94, 1] },
  yellow: { shell: [0x3a2c0a, 0x2a1a02], trim: [0x15110a, 0x0a0702], seam: [1.6, 1.05, 0.2], deep: [0.78, 0.42, 0.04], core: [1.5, 1.05, 0.35], lamp: 0xffb030, glow: 'rgba(255,190,60,0.35)', halo: [1, 0.68, 0.18] },
};

export function powerBattery({ time, palette = 'green' }) {
  const P = PALETTES[palette];
  const RG = 75, RL = 54; // globe and lens radius
  const battery = new THREE.Group();
  const shell = new THREE.MeshStandardMaterial({ color: P.shell[0], roughness: 0.32, metalness: 0.65, emissive: P.shell[1], emissiveIntensity: 0.5, fog: false });
  const trim = new THREE.MeshStandardMaterial({ color: P.trim[0], roughness: 0.4, metalness: 0.75, emissive: P.trim[1], emissiveIntensity: 0.45, fog: false });
  const seam = new THREE.MeshBasicMaterial({ color: new THREE.Color(...P.seam), fog: false });
  const add = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); battery.add(m); return m; };
  const lathe = (pts, mat) => add(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 72), mat);
  const oct = (top, bottom, y0, y1, mat, open = false) => add(new THREE.CylinderGeometry(top, bottom, y1 - y0, 8, 1, open).rotateY(Math.PI / 8), mat, 0, (y0 + y1) / 2);

  // the globe: a shell open front and back, a gently domed lens of light set in each opening
  const capAngle = Math.asin(RL / RG), zRim = Math.sqrt(RG * RG - RL * RL), RS = 110, dome = Math.asin(RL / RS);
  add(new THREE.SphereGeometry(RG, 72, 48, 0, Math.PI * 2, capAngle, Math.PI - 2 * capAngle).rotateX(Math.PI / 2), shell);
  const lensMat = new THREE.ShaderMaterial({
    uniforms: { uTime: time, uR: { value: RL }, uDeep: { value: new THREE.Vector3(...P.deep) }, uCore: { value: new THREE.Vector3(...P.core) } },
    vertexShader: 'varying vec3 vP, vN, vV; void main(){ vP = position; vec4 w = modelMatrix * vec4(position, 1.0); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform float uTime, uR; uniform vec3 uDeep, uCore; varying vec3 vP, vN, vV;
      void main() {
        float r = clamp(length(vP.xy) / uR, 0.0, 1.0), a = atan(vP.y, vP.x);
        float core = pow(1.0 - r, 2.2);
        // light turning slowly inside the glass
        float swirl = 0.5 + 0.5 * sin(a * 3.0 + r * 9.0 - uTime * 0.6) * sin(a * 2.0 - r * 6.0 + uTime * 0.4);
        float f = abs(dot(normalize(vN), normalize(vV)));
        vec3 col = uDeep * (0.55 + 0.35 * swirl * (1.0 - core)) + uCore * core * 0.95;
        col *= (0.85 + 0.15 * f) * mix(1.0, 0.55, smoothstep(0.84, 1.0, r));
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  for (const side of [1, -1]) {
    add(new THREE.SphereGeometry(RS, 72, 16, 0, Math.PI * 2, 0, dome).rotateX(side * Math.PI / 2), lensMat, 0, 0, side * (zRim - RS * Math.cos(dome)));
    // the bezel: a heavy rim round the glass, a lit line and a stepped ring outside it
    add(new THREE.TorusGeometry(RL + 1.6, 4.6, 16, 112), trim, 0, 0, side * zRim);
    add(new THREE.TorusGeometry(58.5, 0.8, 6, 112), seam, 0, 0, side * (Math.sqrt(RG * RG - 58.5 * 58.5) + 0.4));
    add(new THREE.TorusGeometry(62, 2.2, 10, 112), trim, 0, 0, side * (Math.sqrt(RG * RG - 62 * 62) + 0.8));
  }
  // the frame ring round the globe's sides (where the emblem's circle is), and the side brackets
  add(new THREE.TorusGeometry(RG + 1, 3.2, 12, 128), trim);
  for (const side of [1, -1]) {
    const from = -0.87, to = 1.08, R = RG + 12; // radians round the side, measured from the horizontal
    const arc = add(new THREE.TorusGeometry(R, 3.6, 12, 64, to - from), shell);
    arc.rotation.z = side > 0 ? from : Math.PI - to;
    for (const t of [from, 0.1, to]) {
      const spoke = add(new THREE.BoxGeometry(12, 4.5, 5), trim, side * Math.cos(t) * (RG + 6), Math.sin(t) * (RG + 6), 0);
      spoke.rotation.z = side > 0 ? t : Math.PI - t;
    }
    // the bracket's foot comes down to the slab
    const fx = Math.cos(from) * R, fy = Math.sin(from) * R, leg = new THREE.Vector3(66 - fx, -88 - fy, 0);
    const foot = add(new THREE.CylinderGeometry(3, 3.6, leg.length(), 10), shell, side * (fx + leg.x / 2), fy + leg.y / 2, 0);
    foot.rotation.z = side * Math.atan2(leg.x, -leg.y);
  }
  // above: the neck, the cap (the emblem's top bar) and the handle ring
  lathe([[0, 58], [40, 58], [38, 72], [35, 96], [0, 96]], trim);
  add(new THREE.TorusGeometry(36.4, 2.4, 10, 72).rotateX(Math.PI / 2), shell, 0, 88);
  lathe([[0, 95], [36, 95], [46, 99], [82, 105], [86, 109], [86, 123], [82, 127], [60, 132], [44, 138], [28, 141], [0, 141]], shell);
  add(new THREE.TorusGeometry(86.3, 0.9, 6, 128).rotateX(Math.PI / 2), seam, 0, 116);
  add(new THREE.TorusGeometry(83, 1.8, 8, 128).rotateX(Math.PI / 2), trim, 0, 106);
  add(new THREE.CylinderGeometry(9, 14, 10, 24), trim, 0, 145);
  add(new THREE.TorusGeometry(30, 5, 16, 72), shell, 0, 178);
  add(new THREE.TorusGeometry(30, 1.1, 8, 72), seam, 0, 178, 4.6);
  add(new THREE.TorusGeometry(30, 1.1, 8, 72), seam, 0, 178, -4.6);
  // below: the collar, the slab (the bottom bar) and the stepped base
  lathe([[0, -88], [62, -88], [58, -80], [50, -71], [44, -62], [38, -56]], shell);
  add(new THREE.TorusGeometry(51, 1.8, 8, 72).rotateX(Math.PI / 2), trim, 0, -72);
  oct(88, 94, -100, -88, shell);
  oct(91.3, 91.3, -94.7, -93.3, seam, true);
  oct(72, 74, -118, -100, trim);
  oct(84, 90, -150, -118, shell);
  oct(94, 98, -190, -150, trim);
  oct(100, 100, -240, -190, shell);
  for (const [r, y] of [[84.3, -119], [94.3, -151], [100.3, -191]]) oct(r, r, y - 0.5, y + 0.5, seam, true);
  // lit strips down the corners of the upper tiers
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * Math.PI * 2;
    for (const [r, y0, y1] of [[87.5, -148, -121], [96.5, -188, -153]]) add(new THREE.BoxGeometry(1.4, y1 - y0, 1.4), seam, Math.sin(a) * r, (y0 + y1) / 2, Math.cos(a) * r);
  }

  // its light on the citadel round it, and the glow off the lens
  const lamp = new THREE.PointLight(P.lamp, 1.6, 420, 0);
  lamp.position.set(0, 0, RG + 40);
  battery.add(lamp);
  const glow = glowTexture('rgba(255,255,255,1)', P.glow);
  for (const [sc, op] of [[230, 0.2], [520, 0.08]]) {
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: new THREE.Color(...P.halo), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: op, fog: false }));
    halo.scale.setScalar(sc);
    halo.position.set(0, 0, RG + 6);
    battery.add(halo);
  }
  battery.userData.lamp = lamp;
  battery.userData.lens = lensMat; // (its uDeep and uCore: Part Eight's siege turns Oa's to fear's)
  battery.userData.palettes = PALETTES;
  return battery;
}
