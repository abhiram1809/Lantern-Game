import * as THREE from 'three';
import { Physics } from '../engine/Physics.js';
import { pbrMaterial, glowTexture } from '../fx/Textures.js';
import { prop, hasProp } from '../props/Props.js';
import { drawBlackLanternSymbol } from '../characters/Characters.js';
import { clipToIsle, isleSdf } from './Island.js';
import { FIELD_GLSL } from '../fx/Field.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Part Ten's cold open (`william`): the Hand family's funeral home from the street, Coastville (a suburb of Coast City, the
// comics'), two in the morning. A Spanish Revival house of two storeys under a clay-tiled hip roof, an arched porch, the
// porte-cochère the hearse goes under, the family's sign on the lawn with their mark (the Black Lanterns' symbol: the comics
// make it the Hands' own). Upstairs, the family's windows lit; the story puts them out one at a time (`setWindow`). The house
// is ours. Its front faces +z, onto the street; the street runs along x.
const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const HAND_HOUSE_PROPS = ['palms', 'shrub', 'old_car', 'powerpole', 'mailbox'];
const H = { w: 14, d: 12, gh: 3.8, fh: 3.3, eave: 0.6, rise: 2.0 };
const TOP = H.gh + H.fh;
export const STREET_Z = 12; // the street's middle
export const HOUSE_LOOK = V(0, 4.2, 0); // what the street looks at
// the upstairs windows (x), left to right as seen from the street: the family's rooms
export const UPSTAIRS = [-5.4, -2.7, 0, 2.7, 5.4];

export class HandHouse {
  // (`island`: Part Ten's last chapters, the street as Nekron tears it out of the ground, scenes/Island.js: its ground runs
  // out to the island's edge and is cut to it, the far side of the street has its yards and houses, and its colliders end
  // where it does)
  constructor({ engine, island = false }) {
    this.engine = engine;
    this.island = island;
    this.scene = new THREE.Scene();
    this.physics = new Physics();
    this.interactables = [];
    this.updaters = [];
    // (every light on the street, by where it stands, `set(k)` 0 (out) to 1: Part Ten's death puts them out as it reaches them)
    this.lights = [];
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
    if (this.island) this.buildFarSide();
    if (!this.island) this.physics.fixedBox(V(0, -0.5, 0), V(60, 0.5, 60));
    else {
      // (till it's torn up, the town round it is ground too: a slab over everything, taken away as the world drops: `dropGround`)
      this.townGround = this.physics.fixedBox(V(0, -0.52, 0), V(400, 0.5, 400));
      // the ground as strips across it, each from the edge to the edge (walked off, there's nothing under him)
      for (let x = -55; x < 55; x += 2) {
        let z0 = null;
        for (let z = -42; z <= 42.01; z += 0.5) {
          const inside = isleSdf(x + 1, z) < -0.3 && isleSdf(x, z) < 0 && isleSdf(x + 2, z) < 0;
          if (inside && z0 === null) z0 = z;
          if ((!inside || z >= 42) && z0 !== null) { const z1 = z; this.physics.fixedBox(V(x + 1, -0.5, (z0 + z1) / 2), V(1, 0.5, (z1 - z0) / 2)); z0 = null; }
        }
      }
    }
    return this;
  }

  // the lawn, the path to the door, the drive to the porte-cochère, the pavement, the kerb and the street
  buildGround() {
    const s = this.scene;
    const isl = this.island, W = isl ? 112 : 80;
    const plane = (w, d, mat, x, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), isl ? clipToIsle(mat) : mat); m.position.set(x, y, z); m.receiveShadow = true; s.add(m); return m; };
    if (isl) plane(W, 48, pbrMaterial('grass_ground', { repeat: [W / 3, 48 / 3], tint: 0x7c8a66 }), 0, 0, -19);
    else plane(80, 40, pbrMaterial('grass_ground', { repeat: [80 / 3, 40 / 3], tint: 0x7c8a66 }), 0, 0, -12);
    plane(1.6, 2.8, pbrMaterial('concrete_pavement', { repeat: [0.8, 1.4], tint: 0x9a968c }), 0, 0.012, 3.7);
    plane(4.2, 10.5, pbrMaterial('concrete_pavement', { repeat: [2, 5], tint: 0x8c897f }), 9.3, 0.012, 1.5);
    plane(W, 2.2, pbrMaterial('concrete_pavement', { repeat: [W / 2, 1.1], tint: 0x9c988e }), 0, 0.14, 6.0);
    const kerbMat = new THREE.MeshStandardMaterial({ color: 0x8d8a82, roughness: 0.85 });
    const kerb = new THREE.Mesh(new THREE.BoxGeometry(W, 0.15, 0.25), isl ? clipToIsle(kerbMat) : kerbMat);
    kerb.position.set(0, 0.075, 7.1);
    kerb.receiveShadow = true;
    s.add(kerb);
    plane(W, 10, pbrMaterial('asphalt_02', { repeat: [W / 4, 2.5], tint: 0x6c6c70, roughness: 0.9 }), 0, 0.0, STREET_Z);
    // the far kerb and pavement
    const far = kerb.clone();
    far.position.z = STREET_Z + 5.1;
    s.add(far);
    plane(W, 3, pbrMaterial('concrete_pavement', { repeat: [W / 2, 1.5], tint: 0x9c988e }), 0, 0.14, STREET_Z + 6.6);
    // (the far side's yards, out to the island's edge)
    if (isl) plane(W, 24, pbrMaterial('grass_ground', { repeat: [W / 3, 8], tint: 0x76845f }), 0, 0, STREET_Z + 8.1 + 12);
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
    this.lights.push({ at: V(0.95, 0, 0.6), set: (k) => { porchLight.intensity = 3.2 * k; lantern.material.emissiveIntensity = 1.2 * k; } });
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
    if (hasProp('shrub')) for (const [x, z, k] of [[-6.2, 0.7, 0.9], [-4.4, 0.75, 0.7], [-2.7, 0.7, 0.8], [2.7, 0.7, 0.85], [4.4, 0.7, 0.7], [6.2, 0.75, 0.9]]) { const sh = prop('shrub', { ownMaterials: this.island }); sh.scale.multiplyScalar(k); sh.position.set(x, 0, z); sh.rotation.y = x * 1.7; sh.traverse((m) => { if (m.isMesh) m.castShadow = m.receiveShadow = true; }); s.add(sh); this.plant(sh, 'shrub'); }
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
    this.lights.push({ at: V(-4.6, 0, 4.6), set: (k) => { up.intensity = 3.6 * k; face.material.emissiveIntensity = 0.06 * k; } });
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
    this.lights.push({ at: V(-10, 0, 8.5), set: (k) => { lamp.intensity = 260 * k; lamp.shadow.autoUpdate = k > 0.05; if (k > 0.05) lamp.shadow.needsUpdate = true; halo.material.opacity = 0.55 * k; bulb.material.color.setRGB(0.08 + 1.52 * k, 0.06 + 0.79 * k, 0.04 + 0.31 * k); } });
    if (hasProp('palms')) for (const [x, k, yaw] of [[-14, 1.0, 0.4], [-7.6, 0.9, 2.1], [17, 1.05, 4.0]]) { const p = prop('palms', { ownMaterials: this.island }); p.scale.multiplyScalar(k); p.position.set(x, 0, 6.6); p.rotation.y = yaw; shadow(p); s.add(p); this.plant(p, 'palm'); }
    if (hasProp('old_car')) { const car = prop('old_car'); car.position.set(9.3, 0, -3.6); car.rotation.y = Math.PI / 2 + 0.03; shadow(car); s.add(car); }
    if (hasProp('powerpole')) { const pp = prop('powerpole'); pp.position.set(22, 0.14, 6.4); shadow(pp); s.add(pp); }
  }

  // the houses either side: dark, one window lit far down (somebody up), a television's flicker in the other
  buildNeighbours() {
    const s = this.scene;
    const tv = (this.tv = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.1, 0.14, 0.26) }));
    const lit = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 0.34, 0.16) });
    const { group } = streetHouses([
      { x: -22, z: -6, w: 10, h: 3.6, d: 10, col: 0xc4b8a2, trim: 0x4a3a2c, wins: [[-3.5, 1.1], [-1.4, 1.1], [3.0, 1.6]], door: 1.0, lit: { 0: lit }, chimney: -2.6, shutters: true },
      { x: 23, z: -6, w: 11, h: 6.4, d: 10, col: 0xb8b4a8, trim: 0xe4ddd0, wins: [[-2.5, 1.1], [-4.2, 1.1], [3.4, 1.1], [-2.5, 1.1, 4.6], [0.6, 1.1, 4.6], [3.4, 1.1, 4.6]], door: 0.9, lit: { 0: tv } },
    ]);
    group.traverse((m) => { if (m.isMesh) m.receiveShadow = true; });
    s.add(group);
    this.physics.fixedBox(V(-22, 1.8, -6), V(5, 1.8, 5));
    this.physics.fixedBox(V(23, 3.2, -6), V(5.5, 3.2, 5));
    let tvOn = 1;
    this.updaters.push((dt, t) => { const f = (0.6 + 0.4 * Math.sin(t * 7.3) * Math.sin(t * 2.1 + 1)) * tvOn; tv.color.setRGB(0.08 * f + 0.004, 0.12 * f + 0.004, 0.24 * f + 0.006); });
    this.lights.push({ at: V(20.5, 0, 0), set: (k) => (tvOn = k) });
    this.lights.push({ at: V(-25.5, 0, 0), set: (k) => lit.color.setRGB(0.01 + 0.49 * k, 0.008 + 0.33 * k, 0.006 + 0.15 * k) });
    // (the family's windows upstairs: out already by the time the battery's down, but they'd come back with life)
    this.lights.push({ at: V(0, 0, 0.5), set: (k) => { for (let i = 0; i < this.windows.length; i++) this.setWindow(i, k * (this.windowK?.[i] ?? 1)); } });
  }

  // the far side of the street on the island: two houses facing it across their yards, a low wall, a hedge, a mailbox, a
  // jacaranda; and the near side's last houses out toward the edge (the island's whole width is a block of Coastville)
  buildFarSide() {
    const s = this.scene, shadow = (o) => { o.traverse((m) => { if (m.isMesh) m.castShadow = m.receiveShadow = true; }); return o; };
    const fz = STREET_Z + 16.5;
    const lit = new THREE.MeshStandardMaterial({ color: 0x0b0a09, emissive: 0xffb36a, emissiveIntensity: 0.45, roughness: 0.4 });
    const houses = [
      { x: -15, z: fz, w: 11, h: 3.6, d: 9, col: 0xc9bda5, trim: 0x3e4a3a, facing: -1, wins: [[3.6, 1.6], [1.4, 1.1], [-3.0, 1.1]], door: -1.0, shutters: true, chimney: 3.0 },
      { x: 13, z: fz, w: 10, h: 3.4, d: 9, col: 0xb9b2a0, trim: 0xe8e2d6, facing: -1, wins: [[3.2, 1.1], [-3.4, 1.6]], door: 1.0, garage: -0.8, lit: { 1: lit } },
      { x: -38, z: -6, w: 10, h: 3.5, d: 10, col: 0xbeb39c, trim: 0x553f2e, facing: 1, wins: [[-3.4, 1.1], [-1.4, 1.1], [3.2, 1.6]], door: 1.0, chimney: -2.0 },
      { x: 39, z: -6, w: 9, h: 3.3, d: 10, col: 0xc6baa4, trim: 0xd9d2c4, facing: 1, wins: [[-2.8, 1.6], [2.9, 1.1]], door: 0.7, shutters: true },
    ];
    const { group, at } = streetHouses(houses);
    s.add(shadow(group));
    const lp = at[1][1];
    this.lights.push({ at: V(lp.x, 0, lp.z), set: (k) => (lit.emissiveIntensity = 0.45 * k) });
    for (const h of houses) this.physics.fixedBox(V(h.x, h.h / 2, h.z), V(h.w / 2, h.h / 2, h.d / 2));
    // the garage's drive, out to the pavement
    const drive = new THREE.Mesh(new THREE.PlaneGeometry(3.2, fz - 4.5 - (STREET_Z + 8.1)).rotateX(-Math.PI / 2), pbrMaterial('concrete_pavement', { repeat: [1.6, 2], tint: 0x8c897f }));
    drive.position.set(13 + 0.8, 0.012, (fz - 4.5 + STREET_Z + 8.1) / 2);
    drive.receiveShadow = true;
    s.add(drive);
    // a low stucco wall along one yard, the other's hedge (the shrub prop in a row)
    const wall = new THREE.Mesh(new THREE.BoxGeometry(11, 0.7, 0.3), pbrMaterial('white_plaster_02', { repeat: [4, 0.3], tint: 0xc4b79e }));
    wall.position.set(-15, 0.35, STREET_Z + 8.6);
    shadow(wall);
    s.add(wall);
    this.physics.fixedBox(wall.position.clone(), V(5.5, 0.35, 0.15));
    if (hasProp('shrub')) for (let i = 0; i < 7; i++) { const sh = prop('shrub', { ownMaterials: true }); sh.scale.multiplyScalar(0.75 + (i % 3) * 0.08); sh.position.set(8.6 + i * 1.4, 0, STREET_Z + 8.8); sh.rotation.y = i * 2.3; shadow(sh); s.add(sh); this.plant(sh, 'shrub'); }
    if (hasProp('mailbox')) { const mb = prop('mailbox'); mb.position.set(15.6, 0.14, STREET_Z + 7.4); mb.rotation.y = Math.PI; shadow(mb); s.add(mb); }
    if (hasProp('palms')) { const p = prop('palms', { ownMaterials: true }); p.scale.multiplyScalar(0.95); p.position.set(25, 0, STREET_Z + 7.6); p.rotation.y = 1.3; shadow(p); s.add(p); this.plant(p, 'palm'); }
  }

  // the night sky (a dome from the town's glow low down to black overhead, so the roofs stand against it) and its stars
  buildSky() {
    // (`dawn(k)`: the first light, warm low in the east, the night lifting off the rest of it)
    const dk = { value: 0 };
    this.dawn = (k) => (dk.value = k);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(320, 32, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uDawn: dk },
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform float uDawn; varying vec3 vP; void main(){ vec3 d = normalize(vP); float h = d.y; vec3 c = mix(vec3(0.045, 0.05, 0.075), vec3(0.006, 0.008, 0.016), smoothstep(-0.02, 0.45, h)); float east = pow(max(0.0, dot(normalize(vec3(d.x, 0.0, d.z)), vec3(1.0, 0.0, 0.25))), 2.0); vec3 dawn = mix(mix(vec3(0.55, 0.26, 0.1), vec3(0.2, 0.18, 0.26), smoothstep(0.0, 0.3, h)), vec3(0.08, 0.12, 0.22), smoothstep(0.15, 0.7, h)); dawn = mix(vec3(0.07, 0.1, 0.18) * (1.0 - smoothstep(0.0, 0.8, h)) + vec3(0.03, 0.05, 0.1), dawn, 0.3 + 0.7 * east); vec3 o = mix(c, dawn, uDawn); o += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.004; gl_FragColor = vec4(o, 1.0); }',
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
    // the sky as Part Ten's last chapters open it (`cosmic(k)`): the galaxy's band right across it, thick with stars, its
    // dust dark along it, more stars everywhere than a city's sky has ever shown (Nekron and the Entity grown out there)
    const ck = { value: 0 };
    const deep = new THREE.Mesh(new THREE.SphereGeometry(316, 64, 32), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, transparent: true, blending: THREE.AdditiveBlending, uniforms: { uK: ck },
      vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        varying vec3 vD; uniform float uK;
        float h3(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
        float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(h3(i), h3(i + vec3(1, 0, 0)), f.x), mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), f.x), mix(h3(i + vec3(0, 1, 1)), h3(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
        float stars(vec3 d, float scale, float th) { vec3 p = d * scale; vec3 i = floor(p); float r = h3(i); vec3 c = i + 0.5 + (vec3(h3(i + 1.3), h3(i + 2.7), h3(i + 4.1)) - 0.5) * 0.7; float k = smoothstep(0.45, 0.0, length(p - c)); return k * step(th, r) * (0.4 + 0.6 * h3(i + 9.1)); }
        void main() {
          vec3 d = normalize(vD);
          if (d.y < -0.05) discard;
          // the band: a great circle tipped across the sky, brightest toward its core
          vec3 pole = normalize(vec3(0.55, 0.45, 0.7));
          float lat = dot(d, pole);
          float band = exp(-lat * lat / 0.012) * (0.55 + 0.45 * n3(d * 6.0)) * (0.6 + 0.4 * smoothstep(-0.6, 0.9, dot(d, normalize(vec3(-0.5, 0.35, -0.8)))));
          float dust = smoothstep(0.45, 0.75, n3(d * 14.0 + 3.0)) * exp(-lat * lat / 0.004);
          vec3 c = vec3(0.07, 0.065, 0.08) * band * (1.0 - 0.75 * dust);
          float s = stars(d, 260.0, 0.82) * (0.5 + 3.0 * band) + stars(d, 120.0, 0.93) * 1.6;
          c += vec3(0.85, 0.88, 1.0) * s * 0.35;
          gl_FragColor = vec4(c * uK * smoothstep(-0.05, 0.12, d.y), 1.0);
        }`,
    }));
    deep.renderOrder = -0.9;
    deep.visible = false;
    this.scene.add(deep);
    this.cosmic = (k) => { ck.value = k; deep.visible = k > 0.001; stars.material.opacity = 0.7 * (1 - 0.6 * k); };
  }

  // (on the island, its palms and shrubs are kept to take Part Ten's death and life: `takeField`)
  plant(o, kind) { if (this.island) (this.plants ??= []).push({ o, kind }); }

  // the island's palms and shrubs in the field (fx/Field.js): under death the fronds hang and go to straw, the shrubs sag
  // and brown; under life the fronds lift and green. By the field where each stands, in their vertex shaders
  takeField(field) {
    for (const { o, kind } of this.plants ?? []) {
      o.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(o), base = o.position.clone();
      const crown = kind === 'palm' ? box.min.y + (box.max.y - box.min.y) * 0.72 : box.min.y;
      const u = { uBase: { value: base }, uCrown: { value: crown }, uSag: { value: kind === 'palm' ? 0.75 : 0.0 }, uSink: { value: kind === 'palm' ? 0.0 : 0.3 } };
      o.traverse((m) => {
        if (!m.isMesh) return;
        for (const mat of [m.material].flat()) {
          mat.onBeforeCompile = (sh) => {
            Object.assign(sh.uniforms, field.uniforms, u);
            sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
              ${FIELD_GLSL}
              uniform vec3 uBase; uniform float uCrown, uSag, uSink; varying float vWither;`)
              .replace('#include <begin_vertex>', `#include <begin_vertex>
              {
                vec4 pw = modelMatrix * vec4(transformed, 1.0);
                vec2 F = fieldAt(uBase.xz);
                float above = max(0.0, pw.y - uCrown), reach = length(pw.xz - uBase.xz);
                float k = F.x * smoothstep(0.0, 0.5, above);
                // (the fronds hung down by how far out from the crown they reach; a shrub sinks into itself)
                pw.y -= k * reach * uSag + F.x * uSink * (pw.y - uBase.y);
                pw.y += F.y * reach * uSag * 0.15;
                transformed = (inverse(modelMatrix) * pw).xyz;
                vWither = max(k, F.x * step(0.01, uSink));
              }`);
            sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vWither;')
              .replace('#include <color_fragment>', `#include <color_fragment>
              diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15))) * vec3(1.25, 0.95, 0.6), clamp(vWither, 0.0, 1.0) * 0.85);`);
          };
          mat.customProgramCacheKey = () => 'plant-field|' + kind;
          mat.needsUpdate = true;
        }
      });
    }
  }

  // the town's ground gone from round the island (it's dropping away under it)
  dropGround() { if (this.townGround) { this.physics.world.removeRigidBody(this.townGround); this.townGround = null; } }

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

// the street's plain houses (the neighbours', the far side's), all of them in one draw a material: stucco under a hip roof
// of clay tiles, the fascia and the soffit under its eaves, a skirt along the foot of the walls, framed windows (a sill, a
// head, the mullions' cross; shutters on some) with dark glass, one or other lit (`lit`: { window: its material }), a door in
// its surround under a little hood on brackets, its step and its lamp, a garage door of panels, a chimney, a downspout. Each:
// { x, z, w, h, d, col, trim, facing (+1: its front to +z), wins: [[x, width, y?]], door (x), garage (x), chimney (x),
// shutters, lit }. Returns the group and where each window is (`at[house][window]`, in the world).
function streetHouses(list) {
  const put = {}, mats = {};
  const P = (key, g, x, y, z, col = null, ry = 0) => {
    const m = new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z);
    g.applyMatrix4(m);
    const n = g.attributes.position.count, c = new Float32Array(n * 3), cc = new THREE.Color(col ?? 0xffffff);
    for (let i = 0; i < n; i++) c.set([cc.r, cc.g, cc.b], i * 3);
    g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    (put[key] ??= []).push(g);
  };
  // (box-projected uvs in metres, for the stucco and the concrete: a texture over a box's faces at its own scale)
  const metric = (g) => {
    const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i));
      if (ax > 0.5) uv.setXY(i, p.getZ(i), p.getY(i)); else if (ay > 0.5) uv.setXY(i, p.getX(i), p.getZ(i)); else uv.setXY(i, p.getX(i), p.getY(i));
    }
    return g;
  };
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const at = [];
  const lits = [];
  list.forEach((H0, hi) => {
    const { x, z, w, h, d, col, trim = 0x4a3a2c, facing = 1, wins = [], door = 0, garage = null, chimney = null, shutters = false, lit = {} } = H0;
    const ry = facing > 0 ? 0 : Math.PI, cs = Math.cos(ry);
    // a piece placed in the house's frame (its front at +d/2), turned to face its way
    const L = (key, g, lx, ly, lz, c = null) => P(key, g, x + lx * cs, ly, z + lz * cs, c, ry);
    const F = d / 2;
    const stucco = new THREE.Color(col);
    L('plaster', box(w, h, d), 0, h / 2, 0, stucco);
    L('skirt', box(w + 0.06, 0.32, d + 0.06), 0, 0.16, 0, new THREE.Color(col).multiplyScalar(0.62));
    // the eaves: the soffit's board, the fascia round it
    const ew = w + 1, ed = d + 1;
    L('trim', new THREE.PlaneGeometry(ew, ed).rotateX(Math.PI / 2), 0, h - 0.005, 0, new THREE.Color(trim).lerp(new THREE.Color(0x2c241c), 0.5));
    for (const [gw, gd, gx, gz] of [[ew + 0.04, 0.05, 0, ed / 2], [ew + 0.04, 0.05, 0, -ed / 2], [0.05, ed, ew / 2, 0], [0.05, ed, -ew / 2, 0]]) L('trim', box(gw, 0.17, gd), gx, h - 0.06, gz, trim);
    P('roof', hipRoof(ew, ed, 1.5), x, h, z);
    // the windows
    at[hi] = [];
    wins.forEach(([wx, ww, wy = 1.0], wi) => {
      const wh = 1.25, cy = wy + wh / 2, tc = new THREE.Color(trim);
      if (lit[wi]) { const pane = new THREE.Mesh(new THREE.PlaneGeometry(ww, wh), lit[wi]); pane.position.set(x + wx * cs, cy, z + (F + 0.012) * cs); pane.rotation.y = ry; lits.push(pane); }
      else L('glass', new THREE.PlaneGeometry(ww, wh), wx, cy, F + 0.012);
      at[hi].push(V(x + wx * cs, cy, z + F * cs));
      // the frame, the sill, the head, the mullions
      L('trim', box(ww + 0.16, 0.08, 0.07), wx, cy + wh / 2 + 0.04, F + 0.02, tc);
      L('trim', box(0.08, wh, 0.07), wx - ww / 2 - 0.04, cy, F + 0.02, tc);
      L('trim', box(0.08, wh, 0.07), wx + ww / 2 + 0.04, cy, F + 0.02, tc);
      L('skirt', box(ww + 0.3, 0.06, 0.16), wx, cy - wh / 2 - 0.03, F + 0.06, new THREE.Color(col).multiplyScalar(0.85));
      L('plaster', box(ww + 0.34, 0.12, 0.05), wx, cy + wh / 2 + 0.14, F + 0.02, stucco);
      L('trim', box(0.035, wh, 0.03), wx, cy, F + 0.02, tc);
      L('trim', box(ww, 0.035, 0.03), wx, cy + 0.12, F + 0.02, tc);
      if (ww > 1.3) { L('trim', box(0.035, wh, 0.03), wx - ww / 4, cy, F + 0.02, tc); L('trim', box(0.035, wh, 0.03), wx + ww / 4, cy, F + 0.02, tc); }
      if (shutters && ww < 1.3) for (const sd of [-1, 1]) {
        const sx = wx + sd * (ww / 2 + 0.32);
        L('trim', box(0.42, wh + 0.04, 0.035), sx, cy, F + 0.03, tc.clone().multiplyScalar(0.8));
        for (let k = 0; k < 7; k++) L('trim', box(0.36, 0.025, 0.02), sx, cy - wh / 2 + 0.12 + k * 0.17, F + 0.055, tc.clone().multiplyScalar(0.62));
      }
    });
    // the door: its surround, the door itself in its panels, the hood on its brackets, the step, the lamp
    const dc = new THREE.Color(0x2a1a10).lerp(new THREE.Color(trim), 0.15);
    L('wood', box(0.96, 2.06, 0.05), door, 1.03 + 0.16, F + 0.02, dc);
    for (const [px, py] of [[-0.22, 0.6], [0.22, 0.6], [-0.22, 1.45], [0.22, 1.45]]) L('wood', box(0.34, 0.62, 0.02), door + px, py + 0.16, F + 0.05, dc.clone().multiplyScalar(0.72));
    L('trim', box(1.24, 0.12, 0.08), door, 2.28, F + 0.03, trim);
    L('trim', box(0.12, 2.1, 0.08), door - 0.56, 1.2, F + 0.03, trim);
    L('trim', box(0.12, 2.1, 0.08), door + 0.56, 1.2, F + 0.03, trim);
    L('roofing', box(1.7, 0.07, 0.62), door, 2.62, F + 0.31, 0x3b2c22);
    for (const sd of [-1, 1]) L('roofing', box(0.06, 0.3, 0.42), door + sd * 0.72, 2.45, F + 0.21, 0x2e2219);
    L('skirt', metric(box(1.7, 0.16, 0.6)), door, 0.08, F + 0.3, 0x8c877d);
    L('metal', box(0.13, 0.22, 0.1), door + 0.82, 1.92, F + 0.05, 0x141210);
    L('lamp', box(0.09, 0.15, 0.04), door + 0.82, 1.9, F + 0.1);
    // the garage door: its panels, a frame
    if (garage !== null) {
      L('trim', box(2.7, 2.15, 0.04), garage, 1.08 + 0.1, F + 0.02, new THREE.Color(trim).multiplyScalar(0.92));
      for (let k = 1; k < 4; k++) L('roofing', box(2.6, 0.02, 0.02), garage, 0.1 + k * 0.54, F + 0.045, 0x5a554c);
      for (const sd of [-1, 1]) L('trim', box(0.1, 2.25, 0.08), garage + sd * 1.4, 1.12 + 0.1, F + 0.03, trim);
    }
    // a chimney through the roof's back slope, its cap
    if (chimney !== null) {
      L('plaster', metric(box(0.7, 2.6, 0.7)), chimney, h + 0.6, -d / 4, stucco.clone().multiplyScalar(0.9));
      L('roofing', box(0.86, 0.1, 0.86), chimney, h + 1.95, -d / 4, 0x2e2a26);
    }
    // a downspout down the front corner
    L('metal', box(0.07, h - 0.1, 0.07), w / 2 - 0.08, h / 2, F + 0.06, 0x8a867c);
  });
  // the materials, each made once, the pieces merged into one mesh each
  const base = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, ...o });
  mats.plaster = pbrMaterial('white_plaster_02', { repeat: [1 / 3, 1 / 3], tint: 0xffffff });
  mats.plaster.vertexColors = true;
  mats.skirt = pbrMaterial('concrete_pavement', { repeat: [1 / 2, 1 / 2], tint: 0xffffff });
  mats.skirt.vertexColors = true;
  mats.roof = pbrMaterial('clay_roof_tiles_02', { tint: 0x8a6250 });
  mats.roof.vertexColors = true;
  mats.trim = base({ roughness: 0.72 });
  mats.wood = base({ roughness: 0.6 });
  mats.roofing = base({ roughness: 0.8 });
  mats.metal = base({ roughness: 0.45, metalness: 0.5 });
  mats.glass = base({ color: 0x0b0a09, roughness: 0.25, metalness: 0.1, envMapIntensity: 0.3 });
  mats.lamp = base({ color: 0x110d08, emissive: 0xffb060, emissiveIntensity: 0.9, roughness: 0.4 });
  const group = new THREE.Group();
  for (const [key, gs] of Object.entries(put)) {
    if (key === 'plaster') for (const g of gs) metric(g);
    const g = mergeGeometries(gs, false);
    for (const g0 of gs) g0.dispose();
    const mesh = new THREE.Mesh(g, mats[key]);
    mesh.castShadow = !['glass', 'lamp', 'trim'].includes(key);
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  for (const pane of lits) group.add(pane);
  return { group, at, lamp: mats.lamp };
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
