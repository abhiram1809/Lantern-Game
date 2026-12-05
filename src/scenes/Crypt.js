import * as THREE from 'three';
import { Physics, RAPIER } from '../engine/Physics.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { glowTexture } from '../fx/Textures.js';

// Part Ten's `crypt`: the crypt of the Corps under Oa (the comics' crypt of fallen Lanterns that the black rings break
// into, Blackest Night #1; the place as built is ours). A well sunk deep under the city: tier on tier of vaults round an
// open shaft, two rows of them to a tier, each a niche in the stone with a Lantern laid on a bier in it and its mouth
// sealed with a veil of the Corps' light; a ledge with a lit edge round every tier; on the floor a ring of light and the
// dais the dead are laid on before they're carried to their vaults; at the top the mouth, Oa's sky through it, and the
// seal that closes it (`setSeal`). The shaft's axis is the scene's origin, the floor at y 0. Vault c of a tier faces the
// shaft at angle (c + 0.5) of n turns round it; row 0 is the lower of a tier's two.
const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const CRYPT = { n: 20, rIn: 8, rWall: 12.5, rBack: 15, h: 4.6, tiers: 8, ledge: 0.5, rows: [[0.6, 1.6], [2.45, 3.45]], vw: 2.0 };
export const TOP = CRYPT.tiers * CRYPT.h; // the ceiling, and the mouth in it
export const DAIS = { r: 2.6, h: 0.4 };
export const vaultAngle = (c) => ((c + 0.5) / CRYPT.n) * Math.PI * 2;
export const vaultDir = (c, out = V(0, 0, 0)) => out.set(Math.sin(vaultAngle(c)), 0, Math.cos(vaultAngle(c)));
// the middle of a vault's mouth (on the wall), or a point `out` metres in front of it, out over the shaft
export const vaultAt = (t, c, row, out = 0) => vaultDir(c).multiplyScalar(CRYPT.rWall - out).setY(t * CRYPT.h + (CRYPT.rows[row][0] + CRYPT.rows[row][1]) / 2);
export const vaultIndex = (t, c, row) => (t * CRYPT.n + (((c % CRYPT.n) + CRYPT.n) % CRYPT.n)) * 2 + row;
const GREEN = new THREE.Color(0.22, 1.25, 0.55);
const COUNT = CRYPT.tiers * CRYPT.n * 2;

let seed = 1417;
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

export class Crypt {
  constructor({ engine }) {
    this.engine = engine;
    this.scene = new THREE.Scene();
    this.physics = new Physics();
    this.interactables = [];
    this.updaters = [];
    this.time = { value: 0 };
    this.bounds = new Set();
  }

  build() {
    const s = this.scene;
    s.fog = new THREE.FogExp2(0x020504, 0.024);
    s.background = new THREE.Color(0x010302);
    s.environment = this.engine.envMap;
    s.environmentIntensity = 0.16;
    s.userData.exposure = 1.08;
    s.userData.far = 300;
    s.userData.near = 0.05;
    s.userData.ao = 0.6;
    s.add(new THREE.HemisphereLight(0x3d6e58, 0x050806, 0.32));
    // Oa's sky through the mouth, its light down the shaft
    const key = (this.key = new THREE.SpotLight(0xcfeee0, 9000, 0, 0.36, 0.75, 2));
    key.position.set(0, TOP + 60, 0);
    key.target.position.set(0, 0, 0);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 40;
    key.shadow.camera.far = 120;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.04;
    s.add(key, key.target);
    // the vaults' light round whoever watches (the story keeps it at the camera's height: `follow`), and the floor's ring
    this.wallLight = new THREE.PointLight(0x55ff99, 46, 24, 1.6);
    s.add(this.wallLight);
    this.poolLight = new THREE.PointLight(0x55ff99, 22, 16, 1.6);
    this.poolLight.position.set(0, 0.35, 0);
    s.add(this.poolLight);
    this.buildTiers();
    this.buildFaces();
    this.buildBodies();
    this.buildFloor();
    this.buildTop();
    this.buildColliders();
    return this;
  }

  // ---- a tier: its ledge, the wall's bands between the rows, the pillars between the vaults, the vaults' insides and
  // their biers, the lit lines; merged by material and drawn once a tier
  buildTiers() {
    const { n, rIn, rWall, rBack, h, ledge, rows, vw } = CRYPT, s = this.scene;
    const band = (pts, seg = 140) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);
    const stone = [], dark = [], trim = [];
    // the ledge (the floor is the bottom tier's) and its underside
    stone.push(band([[rWall, 0], [rIn, 0]]), band([[rIn, 0], [rIn, -0.18]]), band([[rIn, -0.18], [rIn + 0.8, -ledge]]), band([[rIn + 0.8, -ledge], [rWall, -ledge]]));
    // the wall's face between and round the rows (its normals face the shaft)
    const [r0, r1] = rows;
    for (const [y0, y1] of [[0, r0[0]], [r0[1], r1[0]], [r1[1], h - ledge]]) stone.push(band([[rWall, y1], [rWall, y0]]));
    // the vaults' insides: their floors, ceilings and backs, rings at the rows' heights
    for (const [y0, y1] of rows) {
      dark.push(band([[rBack, y0], [rWall, y0]]), band([[rWall, y1], [rBack, y1]]), band([[rBack, y0], [rBack, y1]]));
    }
    const col = (g, c) => { const a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) a.set([c.r, c.g, c.b], i); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
    const lit = GREEN.clone(), dim = GREEN.clone().multiplyScalar(0.4);
    trim.push(col(new THREE.TorusGeometry(rIn - 0.005, 0.03, 5, 180).rotateX(Math.PI / 2).translate(0, -0.09, 0), lit)); // the ledge's edge
    trim.push(col(new THREE.TorusGeometry(rWall - 0.03, 0.022, 5, 180).rotateX(Math.PI / 2).translate(0, r0[0] - 0.12, 0), dim));
    trim.push(col(new THREE.TorusGeometry(rWall - 0.03, 0.022, 5, 180).rotateX(Math.PI / 2).translate(0, r1[1] + 0.12, 0), dim));
    const chord = (r) => 2 * r * Math.sin(Math.PI / n);
    for (let c = 0; c < n; c++) {
      const a = (c / n) * Math.PI * 2, ca = vaultAngle(c), d = V(Math.sin(a), 0, Math.cos(a)), dc = V(Math.sin(ca), 0, Math.cos(ca)), tc = V(dc.z, 0, -dc.x);
      // the pillar between this vault and the last (as wide as what's left of the column), a seam of light up its face
      const pw = chord(rWall) - vw;
      const pillar = new THREE.BoxGeometry(pw, h - ledge, rBack - rWall + 0.1).translate(0, (h - ledge) / 2, 0).rotateY(a);
      pillar.translate(...d.clone().multiplyScalar((rWall + rBack) / 2).toArray());
      stone.push(pillar);
      trim.push(col(new THREE.BoxGeometry(0.05, h - ledge - 0.6, 0.05).translate(0, (h - ledge) / 2, 0).rotateY(a).translate(...d.clone().multiplyScalar(rWall - 0.03).toArray()), dim));
      // each vault's bier: a slab along its depth, the body's length into the wall
      for (const [y0] of rows) {
        const bier = new THREE.BoxGeometry(0.9, 0.16, 2.2).translate(0, 0.08, 0).rotateY(ca);
        bier.translate(...dc.clone().multiplyScalar((rWall + rBack) / 2 + 0.05).setY(y0).toArray());
        dark.push(bier);
        // the mouth's frame of light, top and bottom
        for (const yy of [y0 + 0.02, rows[rows.findIndex((r) => r[0] === y0)][1] - 0.02]) trim.push(col(new THREE.BoxGeometry(vw, 0.035, 0.035).rotateY(ca).translate(...dc.clone().multiplyScalar(rWall - 0.02).setY(yy).toArray()), lit));
        void tc;
      }
    }
    // the ledge's rail posts and its rail
    const metal = [];
    for (let c = 0; c < n * 2; c++) { const a = (c / (n * 2)) * Math.PI * 2; metal.push(new THREE.BoxGeometry(0.06, 0.95, 0.06).translate(Math.sin(a) * (rIn + 0.18), 0.475, Math.cos(a) * (rIn + 0.18))); }
    metal.push(new THREE.TorusGeometry(rIn + 0.18, 0.025, 5, 160).rotateX(Math.PI / 2).translate(0, 0.95, 0));
    trim.push(col(new THREE.TorusGeometry(rIn + 0.18, 0.012, 4, 160).rotateX(Math.PI / 2).translate(0, 0.97, 0), dim));
    const strip = (g) => { const o = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(o.attributes)) if (!['position', 'normal', 'color'].includes(k)) o.deleteAttribute(k); return o; };
    const stoneMat = carved(new THREE.MeshStandardMaterial({ color: 0x1a1f1c, roughness: 0.72, metalness: 0.2 }), 0.3);
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x0b0e0c, roughness: 0.85, metalness: 0.1 });
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x20282a, roughness: 0.45, metalness: 0.7 });
    const trimMat = new THREE.MeshBasicMaterial({ vertexColors: true });
    const m4 = new THREE.Matrix4();
    const tiers = (geo, mat, shadow, from = 0) => {
      const im = new THREE.InstancedMesh(geo, mat, CRYPT.tiers - from);
      for (let i = from; i < CRYPT.tiers; i++) im.setMatrixAt(i - from, m4.makeTranslation(0, i * h, 0));
      im.castShadow = im.receiveShadow = shadow;
      im.computeBoundingSphere();
      s.add(im);
      return im;
    };
    // (the bottom tier's floor is the crypt's own: its ledge rings start at the first)
    const ledgeGeo = mergeGeometries(stone.slice(0, 4).map(strip)), wallGeo = mergeGeometries(stone.slice(4).map(strip));
    tiers(ledgeGeo, stoneMat, true, 1);
    tiers(wallGeo, stoneMat, true);
    tiers(mergeGeometries(dark.map(strip)), darkMat, false);
    tiers(mergeGeometries(metal.map(strip)), metalMat, true, 1);
    tiers(mergeGeometries(trim.map(strip)), trimMat, false);
    this.mats = { stoneMat, darkMat, metalMat, trimMat };
  }

  // ---- the vaults' mouths: veils of the Corps' light, one instanced draw. Each its own state (`aState`): x its light
  // (1 sealed .. 0 out), y broken (0 .. 1, its veil cracked and gone), z a blow's flash
  buildFaces() {
    const { n, rWall, rows, vw } = CRYPT, hh = rows[0][1] - rows[0][0];
    const geo = new THREE.PlaneGeometry(vw, hh).translate(0, hh / 2, 0);
    const state = (this.faceState = new THREE.InstancedBufferAttribute(new Float32Array(COUNT * 4), 4).setUsage(THREE.DynamicDrawUsage));
    for (let i = 0; i < COUNT; i++) state.setXYZW(i, 1, 0, 0, 0);
    geo.setAttribute('aState', state);
    const u = (this.faceU = { uTime: this.time, uSize: { value: new THREE.Vector2(vw, hh) }, uColor: { value: GREEN.clone() } });
    const mat = new THREE.ShaderMaterial({
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...u }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: true,
      vertexShader: /* glsl */ `
        attribute vec4 aState;
        varying vec2 vM; varying vec4 vState; varying float vSeed;
        #include <fog_pars_vertex>
        uniform vec2 uSize;
        void main() {
          vM = vec2((uv.x - 0.5) * uSize.x, uv.y * uSize.y);
          vState = aState;
          vSeed = float(gl_InstanceID) * 0.61;
          vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime; uniform vec2 uSize; uniform vec3 uColor;
        varying vec2 vM; varying vec4 vState; varying float vSeed;
        #include <fog_pars_fragment>
        float aaLine(float d, float w) { float px = max(fwidth(d), 1e-4); return clamp((w * 0.5 - abs(d)) / px + 0.5, 0.0, 1.0) * min(1.0, w / px); }
        float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        void main() {
          float lit = vState.x, broke = vState.y;
          vec2 c = vM - vec2(0.0, uSize.y * 0.5);
          // the veil: brighter at its edges, a slow drift of light through it, the Corps' emblem in the middle (a ring
          // between two bars), faint
          vec2 e = vec2(uSize.x * 0.5 - abs(vM.x), min(vM.y, uSize.y - vM.y));
          float edge = exp(-min(e.x, e.y) * 10.0);
          float drift = 0.5 + 0.5 * sin(vM.x * 2.3 + vM.y * 3.1 - uTime * 0.6 + vSeed * 5.0);
          float r = length(c);
          float emb = aaLine(r - 0.2, 0.05) + aaLine(c.y - 0.31, 0.035) * step(abs(c.x), 0.34) + aaLine(c.y + 0.31, 0.035) * step(abs(c.x), 0.34);
          float a = (0.03 + edge * 0.26 + drift * 0.03 + emb * 0.16) * (0.94 + 0.06 * sin(uTime * 17.0 + vSeed * 7.0));
          // broken: cracks of black through it that widen till the veil's in pieces, and gone
          vec2 cell = floor(vM * 7.0);
          float crack = step(h21(cell + floor(vSeed)), broke * 1.3 - 0.15);
          a *= lit * (1.0 - crack);
          a += vState.z * exp(-r * 2.5) * 0.9;
          gl_FragColor = vec4(uColor * a, 1.0);
          #include <fog_fragment>
        }`,
    });
    const faces = (this.faces = new THREE.InstancedMesh(geo, mat, COUNT));
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), one = V(1, 1, 1);
    for (let t = 0; t < CRYPT.tiers; t++) for (let c = 0; c < n; c++) for (let row = 0; row < 2; row++) {
      const a = vaultAngle(c), p = vaultDir(c).multiplyScalar(rWall - 0.03).setY(t * CRYPT.h + rows[row][0]);
      q.setFromAxisAngle(V(0, 1, 0), a + Math.PI);
      faces.setMatrixAt(vaultIndex(t, c, row), m4.compose(p, q, one));
    }
    faces.renderOrder = 4;
    faces.frustumCulled = false;
    this.scene.add(faces);
    this.flashes = [];
  }
  // a vault's veil: its light (0 out .. 1) and how broken it is (0 .. 1)
  setFace(t, c, row, lit, broke = this.faceState.getY(vaultIndex(t, c, row))) {
    const i = vaultIndex(t, c, row);
    this.faceState.setX(i, lit); this.faceState.setY(i, broke);
    this.faceState.needsUpdate = true;
  }
  strikeFace(t, c, row) { const i = vaultIndex(t, c, row); this.flashes = this.flashes.filter((f) => f.i !== i); this.flashes.push({ i, k: 1 }); }

  // ---- the dead in their vaults: a shrouded shape on each bier (one instanced draw), seen through the veils; one that
  // rises is taken off its bier (`empty`)
  buildBodies() {
    const parts = [
      new THREE.CapsuleGeometry(0.22, 1.3, 4, 10).rotateX(Math.PI / 2).scale(1, 0.55, 1),
      new THREE.SphereGeometry(0.13, 10, 8).scale(1, 0.8, 1.1).translate(0, 0.04, 0.9),
    ].map((g) => g.toNonIndexed());
    for (const g of parts) for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    const geo = mergeGeometries(parts);
    const mesh = (this.bodies = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: 0x2c332e, roughness: 0.9 }), COUNT));
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = V(1, 1, 1), Y = V(0, 1, 0);
    this.bodyMatrix = [];
    for (let t = 0; t < CRYPT.tiers; t++) for (let c = 0; c < CRYPT.n; c++) for (let row = 0; row < 2; row++) {
      const i = vaultIndex(t, c, row), k = 0.88 + rnd() * 0.3;
      // (on its back along the bier, its head into the wall)
      q.setFromAxisAngle(Y, vaultAngle(c));
      sc.set(k, k, k);
      const p = vaultDir(c).multiplyScalar((CRYPT.rWall + CRYPT.rBack) / 2 + 0.05).setY(t * CRYPT.h + CRYPT.rows[row][0] + 0.16 + 0.12 * k);
      m4.compose(p, q, sc);
      mesh.setMatrixAt(i, m4);
      this.bodyMatrix[i] = m4.clone();
    }
    mesh.castShadow = false;
    mesh.computeBoundingSphere();
    this.scene.add(mesh);
  }
  // a vault's body gone off its bier (or back on it)
  empty(t, c, row, gone = true) {
    const i = vaultIndex(t, c, row);
    this.bodies.setMatrixAt(i, gone ? new THREE.Matrix4().makeScale(0, 0, 0) : this.bodyMatrix[i]);
    this.bodies.instanceMatrix.needsUpdate = true;
  }

  // ---- the floor: stone, a ring of the Corps' light let into it, and the dais in the middle with its bier
  buildFloor() {
    const s = this.scene, { stoneMat, darkMat } = this.mats;
    const floor = new THREE.Mesh(new THREE.CircleGeometry(CRYPT.rBack, 96).rotateX(-Math.PI / 2), stoneMat);
    floor.receiveShadow = true;
    s.add(floor);
    const ring = new THREE.Mesh(new THREE.RingGeometry(5.1, 5.55, 96).rotateX(-Math.PI / 2).translate(0, 0.012, 0), new THREE.MeshBasicMaterial({ color: GREEN.clone().multiplyScalar(0.75) }));
    s.add(ring);
    const dais = new THREE.Mesh(new THREE.CylinderGeometry(DAIS.r, DAIS.r + 0.15, DAIS.h, 48).translate(0, DAIS.h / 2, 0), stoneMat);
    dais.castShadow = dais.receiveShadow = true;
    s.add(dais);
    const lip = new THREE.Mesh(new THREE.TorusGeometry(DAIS.r, 0.025, 5, 96).rotateX(Math.PI / 2).translate(0, DAIS.h + 0.005, 0), new THREE.MeshBasicMaterial({ color: GREEN }));
    s.add(lip);
    // the bier on the dais (along z): a slab of dark stone on a plinth
    const bier = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.7, 2.3).translate(0, DAIS.h + 0.35, 0), darkMat);
    bier.castShadow = bier.receiveShadow = true;
    s.add(bier);
    this.bierTop = DAIS.h + 0.7;
    // a pale haze of the light hanging in the shaft
    const haze = glowTexture('rgba(255,255,255,1)', 'rgba(120,255,180,0.25)');
    for (let i = 0; i < 8; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: haze, color: new THREE.Color(0.05, 0.2, 0.11), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
      sp.position.set((rnd() - 0.5) * 6, 4 + i * 4.2, (rnd() - 0.5) * 6);
      sp.scale.setScalar(14);
      s.add(sp);
    }
  }

  // ---- the ceiling and its mouth, the throat up to Oa's sky, and the seal: eight leaves that turn in across the mouth
  buildTop() {
    const s = this.scene, { rIn, rBack } = CRYPT, { stoneMat } = this.mats;
    const ceil = new THREE.Mesh(new THREE.RingGeometry(rIn + 0.6, rBack + 1, 96).rotateX(Math.PI / 2).translate(0, TOP, 0), stoneMat);
    s.add(ceil);
    const throat = new THREE.Mesh(new THREE.CylinderGeometry(rIn + 0.6, rIn + 0.6, 8, 96, 1, true).translate(0, TOP + 4, 0), new THREE.MeshStandardMaterial({ color: 0x1a1f1c, roughness: 0.7, metalness: 0.2, side: THREE.BackSide }));
    s.add(throat);
    const lip = new THREE.Mesh(new THREE.TorusGeometry(rIn + 0.6, 0.05, 6, 160).rotateX(Math.PI / 2).translate(0, TOP + 0.04, 0), new THREE.MeshBasicMaterial({ color: GREEN }));
    s.add(lip);
    const c = document.createElement('canvas');
    c.width = c.height = 512;
    const g = c.getContext('2d'), gr = g.createRadialGradient(300, 220, 10, 256, 256, 300);
    gr.addColorStop(0, '#1d5a48'); gr.addColorStop(0.45, '#0e2235'); gr.addColorStop(1, '#070a1a');
    g.fillStyle = gr; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 220; i++) { g.fillStyle = `rgba(255,255,255,${0.25 + rnd() * 0.6})`; g.beginPath(); g.arc(rnd() * 512, rnd() * 512, rnd() < 0.08 ? 1.3 : 0.7, 0, 7); g.fill(); }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.sky = new THREE.Mesh(new THREE.CircleGeometry(rIn + 0.7, 64).rotateX(Math.PI / 2).translate(0, TOP + 8, 0), new THREE.MeshBasicMaterial({ map: tex, fog: false, side: THREE.DoubleSide }));
    s.add(this.sky);
    // the seal's leaves: each a blade from the rim to past the middle, turned about a pin at the rim; open, they lie
    // back over the ceiling out of the mouth
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x252c29, roughness: 0.5, metalness: 0.65, emissive: 0x0a3a1c, emissiveIntensity: 0.2 });
    const R = rIn + 0.6, shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.absarc(0, 0, R * 1.04, -0.42, 0.42, false);
    shape.lineTo(0, 0);
    const leafGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.3, bevelEnabled: false, curveSegments: 10 }).rotateX(Math.PI / 2);
    // (the blade's point at the shaft's axis when shut; its pin on the rim)
    leafGeo.translate(-R, 0, 0);
    this.leaves = [];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2, pin = new THREE.Group();
      pin.position.set(Math.cos(a) * R, TOP + 0.1 + i * 0.002, -Math.sin(a) * R);
      pin.rotation.y = a;
      const leaf = new THREE.Mesh(leafGeo, leafMat);
      leaf.castShadow = true;
      pin.add(leaf);
      s.add(pin);
      this.leaves.push(pin);
    }
    this.sealMat = leafMat;
    this.setSeal(0);
  }
  // the seal: 0 open .. 1 shut
  setSeal(k) {
    this.sealK = k;
    this.leaves.forEach((p, i) => { p.rotation.y = (i / 8) * Math.PI * 2 + (1 - k) * 1.35; });
    const shut = k >= 0.98;
    if (shut !== this.sealShut && this.sealCol) this.sealCol.setEnabled(shut);
    this.sealShut = shut;
  }

  // ---- what's solid: each tier's ledge and rail and the wall behind it as boxes on one fixed body; the dais and its
  // bier; the ceiling's ring; the floor; and the seal, when it's shut
  buildColliders() {
    const { n, rIn, rWall, h, ledge } = CRYPT, w = this.physics.world;
    const body = w.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    const q = new THREE.Quaternion(), Y = V(0, 1, 0);
    const box = (x, y, z, hx, hy, hz, a = 0) => { q.setFromAxisAngle(Y, a); return w.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setRotation(q).setFriction(0.9), body); };
    const half = (r) => r * Math.sin(Math.PI / n) + 0.05;
    for (let t = 0; t < CRYPT.tiers; t++) {
      const y = t * h;
      for (let c = 0; c < n; c++) {
        const a = vaultAngle(c), s = Math.sin(a), co = Math.cos(a);
        if (t > 0) {
          const rw = (rIn + rWall) / 2;
          box(s * rw, y - ledge / 2, co * rw, half(rWall), ledge / 2, (rWall - rIn) / 2, a); // the ledge
          box(s * (rIn + 0.18), y + 0.5, co * (rIn + 0.18), half(rIn + 0.18), 0.5, 0.05, a); // the rail
        }
        box(s * (rWall + 0.2), y + h / 2, co * (rWall + 0.2), half(rWall + 0.2), h / 2, 0.2, a); // the wall and its veils
      }
    }
    for (let c = 0; c < 24; c++) {
      const a = (c / 24) * Math.PI * 2, r = rIn + 0.6 + 3.5;
      box(Math.sin(a) * r, TOP + 0.5, Math.cos(a) * r, r * Math.sin(Math.PI / 24) + 0.4, 0.5, 3.5, a); // the ceiling round the mouth
      const rt = rIn + 0.9;
      box(Math.sin(a) * rt, TOP + 4, Math.cos(a) * rt, rt * Math.sin(Math.PI / 24) + 0.1, 4, 0.3, a); // the throat's wall
    }
    box(0, -0.5, 0, CRYPT.rBack, 0.5, CRYPT.rBack);
    // (the dais as an octagon of two boxes; its bier)
    for (const a of [0, Math.PI / 4]) box(0, DAIS.h / 2, 0, DAIS.r * 0.92, DAIS.h / 2, DAIS.r * 0.92, a);
    box(0, DAIS.h + 0.35, 0, 0.5, 0.35, 1.15);
    this.sealCol = box(0, TOP + 0.25, 0, rIn + 0.6, 0.25, rIn + 0.6);
    this.sealCol.setEnabled(false);
  }

  // the floor under (x, z) for someone at height y: the ledge he's over, or the crypt's floor (the dais's top on it)
  floorAt(x, z, y) {
    const r = Math.hypot(x, z);
    if (r < DAIS.r) return DAIS.h;
    if (r < CRYPT.rIn - 0.05) return 0;
    return Math.max(0, Math.min(CRYPT.tiers - 1, Math.floor((y + 0.35) / CRYPT.h))) * CRYPT.h;
  }
  canLand(x, z) { const r = Math.hypot(x, z); return r < CRYPT.rIn - 0.3 || (r > CRYPT.rIn + 0.4 && r < CRYPT.rWall - 0.3); }

  update(dt, t) {
    this.physics.step(dt);
    this.time.value = t;
    if (this.flashes.length) {
      for (const f of this.flashes) { f.k = Math.max(0, f.k - dt * 2.2); this.faceState.setZ(f.i, f.k); }
      this.flashes = this.flashes.filter((f) => f.k > 0);
      this.faceState.needsUpdate = true;
    }
    for (const u of this.updaters) u(dt, t);
  }

  dispose() {
    this.scene.traverse((o) => { o.geometry?.dispose?.(); });
  }
}

// carved stone: grooves cut in a grid of panels by world position (rings round the shaft, lines up it), darker in them
function carved(mat, depth) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uDepth = { value: depth };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPW;')
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
        #ifdef USE_INSTANCING
          vPW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
        #else
          vPW = (modelMatrix * vec4(transformed, 1.0)).xyz;
        #endif`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vPW;\nuniform float uDepth;\nfloat cGroove(float v, float w) { float d = abs(fract(v + 0.5) - 0.5); float px = max(fwidth(v), 1e-4); return clamp((w - d) / px + 0.5, 0.0, 1.0); }')
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        float cr = length(vPW.xz), ca = atan(vPW.x, vPW.z) * cr;
        float cg = max(max(cGroove(vPW.y / 1.15, 0.01), cGroove(ca / 2.3, 0.008)), cGroove(cr / 1.5, 0.008));
        cg *= 1.0 - smoothstep(0.25, 0.6, fwidth(vPW.y / 1.15) + fwidth(ca / 2.3));
        diffuseColor.rgb *= 1.0 - uDepth * cg;
        roughnessFactor = min(1.0, roughnessFactor + cg * 0.25);`);
  };
  mat.customProgramCacheKey = () => 'crypt-carved';
  return mat;
}
