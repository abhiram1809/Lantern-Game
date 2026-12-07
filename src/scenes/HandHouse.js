import * as THREE from 'three';
import { Physics } from '../engine/Physics.js';
import { pbrMaterial, glowTexture } from '../fx/Textures.js';
import { prop, hasProp } from '../props/Props.js';
import { drawBlackLanternSymbol } from '../characters/Characters.js';

// Part Ten's cold open (`william`): the Hand family's funeral home from the street, Coastville (a suburb of Coast City, the
// comics'), two in the morning. A Spanish Revival house of two storeys under a clay-tiled hip roof, an arched porch, the
// porte-cochère the hearse goes under, the family's sign on the lawn with their mark (the Black Lanterns' symbol: the comics
// make it the Hands' own). Upstairs, the family's windows lit; the story puts them out one at a time (`setWindow`). The house
// is ours. Its front faces +z, onto the street; the street runs along x.
const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const HAND_HOUSE_PROPS = ['palms', 'shrub', 'old_car', 'powerpole'];
const H = { w: 14, d: 12, gh: 3.8, fh: 3.3, eave: 0.6, rise: 2.0 };
const TOP = H.gh + H.fh;
export const STREET_Z = 12; // the street's middle
export const HOUSE_LOOK = V(0, 4.2, 0); // what the street looks at
// the upstairs windows (x), left to right as seen from the street: the family's rooms
export const UPSTAIRS = [-5.4, -2.7, 0, 2.7, 5.4];

export class HandHouse {
  constructor({ engine }) {
    this.engine = engine;
    this.scene = new THREE.Scene();
    this.physics = new Physics();
    this.interactables = [];
    this.updaters = [];
  }

  build() {
    const s = this.scene;
    s.background = new THREE.Color(0x04060b);
    s.fog = new THREE.FogExp2(0x0a0f1a, 0.016);
    s.environment = this.engine.envMap;
    s.environmentIntensity = 0.05;
    s.userData.exposure = 1.1;
    s.userData.far = 400;
    // the night: a little moonlight from high on the left, the sky's blue in the shadows
    s.add(new THREE.HemisphereLight(0x34405e, 0x0a0908, 0.5));
    const moon = new THREE.DirectionalLight(0x9fb2d8, 1.15);
    moon.position.set(-30, 40, 25);
    moon.target.position.set(0, 0, 0);
    moon.castShadow = true;
    moon.shadow.mapSize.set(2048, 2048);
    Object.assign(moon.shadow.camera, { left: -30, right: 30, top: 25, bottom: -15, near: 1, far: 120 });
    moon.shadow.bias = -0.0005;
    moon.shadow.normalBias = 0.03;
    moon.shadow.radius = 3;
    s.add(moon, moon.target);
    this.buildGround();
    // (the house in a group of its own: Part Ten's black battery comes down on it, story/Nekron.js)
    const n0 = s.children.length;
    this.buildHouse();
    this.house = new THREE.Group();
    for (const o of s.children.slice(n0)) this.house.add(o);
    s.add(this.house);
    this.buildSign();
    this.buildStreet();
    this.buildNeighbours();
    this.buildSky();
    this.physics.fixedBox(V(0, -0.5, 0), V(60, 0.5, 60));
    return this;
  }

  // the lawn, the path to the door, the drive to the porte-cochère, the pavement, the kerb and the street
  buildGround() {
    const s = this.scene;
    const plane = (w, d, mat, x, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), mat); m.position.set(x, y, z); m.receiveShadow = true; s.add(m); return m; };
    plane(80, 40, pbrMaterial('grass_ground', { repeat: [80 / 3, 40 / 3], tint: 0x7c8a66 }), 0, 0, -12);
    plane(1.6, 2.8, pbrMaterial('concrete_pavement', { repeat: [0.8, 1.4], tint: 0x9a968c }), 0, 0.012, 3.7);
    plane(4.2, 10.5, pbrMaterial('concrete_pavement', { repeat: [2, 5], tint: 0x8c897f }), 9.3, 0.012, 1.5);
    plane(80, 2.2, pbrMaterial('concrete_pavement', { repeat: [40, 1.1], tint: 0x9c988e }), 0, 0.14, 6.0);
    const kerb = new THREE.Mesh(new THREE.BoxGeometry(80, 0.15, 0.25), new THREE.MeshStandardMaterial({ color: 0x8d8a82, roughness: 0.85 }));
    kerb.position.set(0, 0.075, 7.1);
    kerb.receiveShadow = true;
    s.add(kerb);
    plane(80, 10, pbrMaterial('asphalt_02', { repeat: [20, 2.5], tint: 0x6c6c70, roughness: 0.9 }), 0, 0.0, STREET_Z);
    // the far kerb and pavement
    const far = kerb.clone();
    far.position.z = STREET_Z + 5.1;
    s.add(far);
    plane(80, 3, pbrMaterial('concrete_pavement', { repeat: [40, 1.5], tint: 0x9c988e }), 0, 0.14, STREET_Z + 6.6);
  }

  // the house: walls, windows (arched below, square above), the porch, the porte-cochère, the roof
  buildHouse() {
    const s = this.scene, { w, d, gh, eave, rise } = H;
    const plaster = pbrMaterial('white_plaster_02', { repeat: [w / 3, TOP / 3], tint: 0xd8ccb4 });
    const trim = new THREE.MeshStandardMaterial({ color: 0x3b2a1f, roughness: 0.7 });
    const iron = new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.5, metalness: 0.6 });
    const shadow = (m) => { m.castShadow = m.receiveShadow = true; return m; };
    const body = shadow(new THREE.Mesh(new THREE.BoxGeometry(w, TOP, d), plaster));
    body.position.set(0, TOP / 2, -d / 2);
    s.add(body);
    // a band between the floors, a little proud
    const band = shadow(new THREE.Mesh(new THREE.BoxGeometry(w + 0.12, 0.18, d + 0.12), plaster));
    band.position.set(0, gh, -d / 2);
    s.add(band);
    // the roof: a hip of clay tiles over its eaves, the rafters' ends under them
    const roof = shadow(new THREE.Mesh(hipRoof(w + eave * 2, d + eave * 2, rise), pbrMaterial('clay_roof_tiles_02', { repeat: [1, 1], tint: 0xa8735a })));
    roof.position.set(0, TOP, -d / 2);
    s.add(roof);
    const soffit = new THREE.Mesh(new THREE.PlaneGeometry(w + eave * 2, d + eave * 2).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x4a3626, roughness: 0.9 }));
    soffit.position.set(0, TOP - 0.02, -d / 2);
    s.add(soffit);
    for (let x = -w / 2 - eave + 0.3; x < w / 2 + eave; x += 0.7) { const r = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.14, eave), trim)); r.position.set(x, TOP - 0.09, eave / 2 - 0.02); s.add(r); }
    // the windows: glass panes lit from inside (a canvas of the curtains' glow), framed and recessed
    const curtain = curtainTexture();
    this.windows = [];
    const win = (x, y, ww, wh, { arch = false, lit = 0, grille = false } = {}) => {
      const shape = archShape(ww, wh, arch);
      const mat = new THREE.MeshStandardMaterial({ color: 0x080706, emissive: 0xffc78a, emissiveMap: curtain, emissiveIntensity: lit, roughness: 0.35, metalness: 0.1, envMapIntensity: 0.1 });
      const glass = new THREE.Mesh(new THREE.ShapeGeometry(shape, 12), mat);
      glass.position.set(x, y, 0.02);
      s.add(glass);
      // the reveal (dark) and the frame round it
      const outer = archShape(ww + 0.22, wh + 0.16, arch, 0, -0.08);
      outer.holes.push(new THREE.Path(archShape(ww, wh, arch).getPoints(16)));
      const frame = shadow(new THREE.Mesh(new THREE.ExtrudeGeometry(outer, { depth: 0.1, bevelEnabled: false, curveSegments: 12 }), trim));
      frame.position.set(x, y, 0);
      s.add(frame);
      const sill = shadow(new THREE.Mesh(new THREE.BoxGeometry(ww + 0.4, 0.08, 0.22), plaster));
      sill.position.set(x, y - 0.12, 0.1);
      s.add(sill);
      if (grille) for (let i = 1; i < 6; i++) { const b = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, wh, 6), iron)); b.position.set(x - ww / 2 + (ww * i) / 6, y + wh / 2, 0.14); s.add(b); }
      return { mat, lit };
    };
    // downstairs (the viewing rooms, dark): two each side of the porch, arched, behind grilles
    for (const x of [-5.4, -3.4, 3.4, 5.4]) win(x, 0.95, 1.1, 2.0, { arch: true, lit: 0.02, grille: true });
    // upstairs: the family's rooms, lit
    for (const x of UPSTAIRS) this.windows.push(win(x, gh + 0.85, 1.05, 1.45, { lit: 0.9 }));
    this.windows.forEach((wi, i) => { wi.base = 0.55 + 0.4 * ((i * 37) % 5) / 4; wi.mat.emissiveIntensity = wi.base; });
    // the porch: a portico with an arch, its tiled cap, the door in its shade and the lamp by it
    const por = new THREE.Shape();
    por.moveTo(-2, 0); por.lineTo(2, 0); por.lineTo(2, 3.6); por.lineTo(-2, 3.6); por.closePath();
    por.holes.push(new THREE.Path(archShape(2.4, 3.0, true, 0, 0).getPoints(20)));
    const portico = shadow(new THREE.Mesh(new THREE.ExtrudeGeometry(por, { depth: 1.8, bevelEnabled: false, curveSegments: 16 }), plaster));
    s.add(portico);
    const cap = shadow(new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.25, 2.1), pbrMaterial('clay_roof_tiles_02', { repeat: [2.1, 1], tint: 0xa8735a })));
    cap.position.set(0, 3.72, 0.9);
    s.add(cap);
    const door = shadow(new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.4, 0.08), new THREE.MeshStandardMaterial({ color: 0x2c1d14, roughness: 0.55 })));
    door.position.set(0, 1.2, 0.04);
    s.add(door);
    const step = shadow(new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.14, 0.5), pbrMaterial('concrete_pavement', { repeat: [1.4, 0.25], tint: 0x8f8a80 })));
    step.position.set(0, 0.07, 2.05);
    s.add(step);
    const lantern = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.3, 0.18), new THREE.MeshStandardMaterial({ color: 0x110d08, emissive: 0xffb060, emissiveIntensity: 1.2, roughness: 0.4 }));
    lantern.position.set(0.95, 2.3, 0.2);
    s.add(lantern);
    const porchLight = new THREE.PointLight(0xffb070, 3.2, 7, 2);
    porchLight.position.set(0.95, 2.3, 0.6);
    s.add(porchLight);
    this.porchLight = porchLight;
    // the porte-cochère on the east side: an arched front, a flat roof, the drive under it
    const pc = new THREE.Shape();
    pc.moveTo(0, 0); pc.lineTo(4.4, 0); pc.lineTo(4.4, 4.4); pc.lineTo(0, 4.4); pc.closePath();
    pc.holes.push(new THREE.Path(archShape(3.4, 3.4, true, 2.2, 0).getPoints(20)));
    const pcf = shadow(new THREE.Mesh(new THREE.ExtrudeGeometry(pc, { depth: 0.45, bevelEnabled: false, curveSegments: 16 }), plaster));
    pcf.position.set(w / 2, 0, -1.6);
    s.add(pcf);
    const pcr = shadow(new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.35, 6), plaster));
    pcr.position.set(w / 2 + 2.2, 4.25, -4.4);
    s.add(pcr);
    const pier = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.5, 4.1, 0.5), plaster));
    pier.position.set(w / 2 + 4.15, 2.05, -7.1);
    s.add(pier);
    // the planting along the front
    if (hasProp('shrub')) for (const [x, z, k] of [[-6.2, 0.7, 0.9], [-4.4, 0.75, 0.7], [-2.7, 0.7, 0.8], [2.7, 0.7, 0.85], [4.4, 0.7, 0.7], [6.2, 0.75, 0.9]]) { const sh = prop('shrub'); sh.scale.multiplyScalar(k); sh.position.set(x, 0, z); sh.rotation.y = x * 1.7; sh.traverse((m) => { if (m.isMesh) m.castShadow = m.receiveShadow = true; }); s.add(sh); }
  }

  // the family's sign on the lawn: a low stucco wall, its face lit from the ground, their name and their mark
  buildSign() {
    const s = this.scene;
    const c = document.createElement('canvas');
    c.width = 1024; c.height = 384;
    const g = c.getContext('2d');
    g.fillStyle = '#1b1713'; g.fillRect(0, 0, c.width, c.height);
    g.strokeStyle = '#a89a80'; g.lineWidth = 6; g.strokeRect(16, 16, c.width - 32, c.height - 32);
    drawBlackLanternSymbol(g, 180, 192, 120, '#d8ccb0');
    g.fillStyle = '#e4d8bc';
    g.textBaseline = 'middle';
    g.font = '600 80px Georgia, "Times New Roman", serif';
    g.fillText('HAND & SONS', 330, 150);
    g.font = '400 46px Georgia, "Times New Roman", serif';
    g.fillText('F U N E R A L   H O M E', 334, 250);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    const wall = new THREE.Mesh(new THREE.BoxGeometry(3.0, 1.15, 0.4), pbrMaterial('white_plaster_02', { repeat: [1, 0.4], tint: 0xcfc2a8 }));
    wall.position.set(-4.6, 0.575, 3.5);
    wall.castShadow = wall.receiveShadow = true;
    s.add(wall);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.975), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.06 }));
    face.position.set(-4.6, 0.6, 3.705);
    s.add(face);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.12, 0.5), pbrMaterial('clay_roof_tiles_02', { repeat: [1.6, 0.25], tint: 0xa8735a }));
    cap.position.set(-4.6, 1.21, 3.5);
    s.add(cap);
    const up = new THREE.SpotLight(0xfff0d8, 3.6, 5, 0.9, 0.8, 2);
    up.position.set(-4.6, 0.1, 5.0);
    up.target.position.set(-4.6, 0.8, 3.5);
    s.add(up, up.target);
    this.signAt = V(-4.6, 0.7, 3.7);
  }

  // the street: a sodium lamp on its pole, the palms in the parkway, a car at the kerb, the mailbox, a power pole
  buildStreet() {
    const s = this.scene, shadow = (o) => o.traverse((m) => { if (m.isMesh) m.castShadow = m.receiveShadow = true; });
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 8, 10), new THREE.MeshStandardMaterial({ color: 0x55575a, roughness: 0.6, metalness: 0.5 }));
    pole.position.set(-10, 4, 7.6);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 2.2), pole.material);
    arm.position.set(-10, 7.8, 8.6);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.16, 0.8), pole.material);
    head.position.set(-10, 7.75, 9.7);
    const bulb = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.6).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 0.85, 0.35) }));
    bulb.position.set(-10, 7.66, 9.7);
    s.add(pole, arm, head, bulb);
    shadow(pole); shadow(arm); shadow(head);
    const lamp = new THREE.SpotLight(0xff9a40, 260, 30, 1.0, 0.65, 2);
    lamp.position.set(-10, 7.6, 9.7);
    lamp.target.position.set(-8, 0, 6);
    lamp.castShadow = true;
    lamp.shadow.mapSize.set(1024, 1024);
    lamp.shadow.bias = -0.0008;
    s.add(lamp, lamp.target);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,210,150,1)', 'rgba(255,140,40,0.25)'), color: 0xffa050, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.55 }));
    halo.position.set(-10, 7.55, 9.7);
    halo.scale.setScalar(2.4);
    s.add(halo);
    if (hasProp('palms')) for (const [x, k, yaw] of [[-14, 1.0, 0.4], [-7.6, 0.9, 2.1], [17, 1.05, 4.0]]) { const p = prop('palms'); p.scale.multiplyScalar(k); p.position.set(x, 0, 6.6); p.rotation.y = yaw; shadow(p); s.add(p); }
    if (hasProp('old_car')) { const car = prop('old_car'); car.position.set(9.3, 0, -3.6); car.rotation.y = Math.PI / 2 + 0.03; shadow(car); s.add(car); }
    if (hasProp('powerpole')) { const pp = prop('powerpole'); pp.position.set(22, 0.14, 6.4); shadow(pp); s.add(pp); }
  }

  // the houses either side: dark, one window lit far down (somebody up), a television's flicker in the other
  buildNeighbours() {
    const s = this.scene;
    const mk = (x, w, h, col) => {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 10), pbrMaterial('white_plaster_02', { repeat: [w / 3, h / 3], tint: col }));
      b.position.set(x, h / 2, -6);
      b.castShadow = b.receiveShadow = true;
      s.add(b);
      const r = new THREE.Mesh(hipRoof(w + 1, 11, 1.6), pbrMaterial('clay_roof_tiles_02', { tint: 0x8a6250 }));
      r.position.set(x, h, -6);
      r.castShadow = true;
      s.add(r);
    };
    mk(-22, 10, 3.6, 0xc4b8a2);
    mk(23, 11, 6.4, 0xb8b4a8);
    const tv = (this.tv = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.3), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.1, 0.14, 0.26) })));
    tv.position.set(20.5, 1.7, -0.98);
    s.add(tv);
    const lit = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.2), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 0.34, 0.16) }));
    lit.position.set(-25.5, 1.6, -0.98);
    s.add(lit);
    this.updaters.push((dt, t) => { const f = 0.6 + 0.4 * Math.sin(t * 7.3) * Math.sin(t * 2.1 + 1); tv.material.color.setRGB(0.08 * f, 0.12 * f, 0.24 * f); });
  }

  // the night sky (a dome from the town's glow low down to black overhead, so the roofs stand against it) and its stars
  buildSky() {
    const dome = new THREE.Mesh(new THREE.SphereGeometry(320, 32, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec3 vP; void main(){ float h = normalize(vP).y; vec3 c = mix(vec3(0.045, 0.05, 0.075), vec3(0.006, 0.008, 0.016), smoothstep(-0.02, 0.45, h)); gl_FragColor = vec4(c, 1.0); }',
    }));
    dome.renderOrder = -1;
    this.scene.add(dome);
    const n = 600, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI - Math.PI / 2, e = 0.12 + Math.random() * 1.2, r = 300;
      pos.set([Math.sin(a) * Math.cos(e) * r, Math.sin(e) * r, -Math.cos(a) * Math.cos(e) * r], i * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const stars = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0x9aa4c0, size: 1.4, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.7 }));
    this.scene.add(stars);
  }

  // an upstairs window's light, 0 (out) .. 1
  setWindow(i, k) {
    const w = this.windows[i];
    w.mat.emissiveIntensity = Math.max(0.015, w.base * k);
  }

  update(dt, t) {
    this.physics.step(dt); // (each scene steps its own world: Part Ten's fight in the street has bodies in it)
    for (const u of this.updaters) u(dt, t);
  }

  dispose() {
    this.scene.traverse((o) => { o.geometry?.dispose?.(); });
  }
}

// a hip roof over a w by d rectangle, its eaves at y 0 and its ridge `rise` up (along x, the longer side), uvs in metres
// along each slope (the tiles' texture repeats every 2 m)
function hipRoof(w, d, rise) {
  const hw = w / 2, hd = d / 2, ridge = Math.max(0, hw - hd);
  const A = [-hw, 0, hd], B = [hw, 0, hd], C = [hw, 0, -hd], D = [-hw, 0, -hd], R1 = [-ridge, rise, 0], R2 = [ridge, rise, 0];
  const pos = [], uv = [];
  const slope = Math.hypot(hd, rise);
  const tri = (a, b, c) => { for (const p of [a, b, c]) { pos.push(...p); } };
  const face = (pts, uvs) => { for (let i = 1; i + 1 < pts.length; i++) { tri(pts[0], pts[i], pts[i + 1]); uv.push(...uvs[0], ...uvs[i], ...uvs[i + 1]); } };
  const k = 0.5;
  face([A, B, R2, R1], [[-hw * k, 0], [hw * k, 0], [ridge * k, slope * k], [-ridge * k, slope * k]]);
  face([C, D, R1, R2], [[-hw * k, 0], [hw * k, 0], [ridge * k, slope * k], [-ridge * k, slope * k]]);
  const ss = Math.hypot(hw - ridge, rise);
  face([B, C, R2], [[-hd * k, 0], [hd * k, 0], [0, ss * k]]);
  face([D, A, R1], [[-hd * k, 0], [hd * k, 0], [0, ss * k]]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

// an opening's outline, w wide about x = cx, from y0 up h: square, or with a round arch over it
function archShape(w, h, arch, cx = 0, oy = 0) {
  const sh = new THREE.Shape(), sx0 = cx - w / 2, sx1 = cx + w / 2;
  sh.moveTo(sx0, oy);
  sh.lineTo(sx1, oy);
  if (arch) {
    const r = w / 2;
    sh.lineTo(sx1, oy + h - r);
    sh.absarc(sx0 + r, oy + h - r, r, 0, Math.PI, false);
  } else {
    sh.lineTo(sx1, oy + h);
    sh.lineTo(sx0, oy + h);
  }
  sh.closePath();
  return sh;
}

// the curtains drawn across a lit window, as the light comes through them: warm, folded, brighter at the gap between
function curtainTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 128, 0);
  for (let i = 0; i <= 16; i++) { const x = i / 16, fold = 0.55 + 0.35 * Math.sin(x * Math.PI * 9) ** 2, gap = Math.exp(-((x - 0.5) ** 2) / 0.004); grad.addColorStop(x, `rgba(${Math.round(255 * Math.min(1, fold * 0.8 + gap))},${Math.round(200 * Math.min(1, fold * 0.75 + gap * 0.9))},${Math.round(140 * Math.min(1, fold * 0.7 + gap * 0.7))},1)`); }
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const v = g.createLinearGradient(0, 0, 0, 128);
  v.addColorStop(0, 'rgba(0,0,0,0.35)'); v.addColorStop(0.3, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.25)');
  g.fillStyle = v;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  // (a shape geometry's uvs are its own x and y in metres: one curtain to a window)
  t.repeat.set(1 / 1.05, 1 / 1.45);
  t.offset.set(0.5, 0);
  return t;
}
