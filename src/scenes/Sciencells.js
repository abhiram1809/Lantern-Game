import * as THREE from 'three';
import { Physics, RAPIER } from '../engine/Physics.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { glowTexture } from '../fx/Textures.js';

// The Sciencells (Part Eight's `laws`): Oa's prison, a well of cells sunk into one of the city's towers. Tier on tier of
// them round an open shaft, each cell's front a wall of the Corps' light; a walkway with a lit rail round every tier; Oa's
// sky through the opening at the top, the bottom lost in the dark. After the war its cells hold the Sinestro Corps.
// The shaft's axis is the scene's origin and tier 0's walkway is at y 0 (Sinestro's tier). Cell c of a tier faces the
// shaft at angle (c + 0.5) of n turns round it (cellDir).
const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const CELLS = { n: 20, rIn: 8.5, rFront: 12, rBack: 16, h: 5.4, open: 3.6, lo: -5, hi: 6, slab: 0.6 };
const TIERS = CELLS.hi - CELLS.lo + 1;
export const ROOF = (CELLS.hi + 1) * CELLS.h - CELLS.slab; // (the underside of the roof)
export const BOTTOM = CELLS.lo * CELLS.h - 7; // the well's floor, far down
export const cellAngle = (c) => ((c + 0.5) / CELLS.n) * Math.PI * 2;
export const cellDir = (c, out = V(0, 0, 0)) => out.set(Math.sin(cellAngle(c)), 0, Math.cos(cellAngle(c)));
// a point in front of cell c on tier t's walkway (`r`: how far from the axis; the walkway runs 8.5 to 12), or in it
export const cellFront = (t, c, r = CELLS.rFront - 1.3) => cellDir(c).multiplyScalar(r).setY(t * CELLS.h);
export const WALL_R = CELLS.rFront * Math.cos(Math.PI / CELLS.n); // (the wall of light's plane, at the middle of the cell)
export const cellAt = (t, c, r = (CELLS.rFront + CELLS.rBack) / 2) => cellDir(c).multiplyScalar(r).setY(t * CELLS.h);
const GREEN = new THREE.Color(0.22, 1.25, 0.55);

let seed = 17;
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

export class Sciencells {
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
    s.fog = new THREE.FogExp2(0x030806, 0.019);
    s.background = new THREE.Color(0x020403);
    s.environment = this.engine.envMap;
    s.environmentIntensity = 0.22;
    s.userData.exposure = 1.05;
    s.userData.far = 420;
    s.userData.near = 0.05;
    s.userData.ao = 0.6;
    s.add(new THREE.HemisphereLight(0x5f8f78, 0x070b09, 0.5));
    // Oa's sky through the opening, the light down the shaft from it
    const key = (this.key = new THREE.SpotLight(0xd6f2e4, 15000, 0, 0.34, 0.7, 2));
    key.position.set(0, 120, 0);
    key.target.position.set(0, BOTTOM, 0);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 60;
    key.shadow.camera.far = 200;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.04;
    s.add(key, key.target);
    // the walls' own light, at the axis, kept at the height of whoever's watching (story: `follow`): the cells round
    // the camera lit through their fronts, as their light would
    this.wallLight = new THREE.PointLight(0x55ff99, 60, 26, 1.6);
    s.add(this.wallLight);
    this.buildTiers();
    this.buildWalls();
    this.buildTopAndBottom();
    this.buildColliders();
    this.buildFigures();
    return this;
  }

  // ---- the tiers: one tier's walkway, cells, rail and lights, merged by material, drawn twelve times
  buildTiers() {
    const { n, rIn, rFront, rBack, h, open, slab } = CELLS, s = this.scene;
    const band = (pts, seg = 120) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);
    const da = (Math.PI * 2) / n;
    // (each band its own two-point lathe: a lathe of more points smooths its corners. Normals: (dy, -dx) of the
    // profile, so each runs the way that turns its face out of the stone)
    const stone = [
      band([[rBack, 0], [rIn, 0]]), // the walkway and the cells' floors
      band([[rIn, 0], [rIn, -0.22]]),
      band([[rIn, -0.22], [rIn + 0.7, -slab]]),
      band([[rIn + 0.7, -slab], [rFront, -slab]]),
    ];
    const metal = [
      band([[rFront, h - slab], [rFront, open]]), // the lintel over the cells' fronts
      band([[rFront, open], [rBack, open]]), // the cells' ceilings
      band([[rBack, open], [rBack, 0]]), // their back walls
    ];
    const trim = [], col = (g, c) => { const a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) a.set([c.r, c.g, c.b], i); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
    const torus = (r, y, tube, c, flat = 1) => trim.push(col(new THREE.TorusGeometry(r, tube, 5, 160).rotateX(Math.PI / 2).scale(1, flat, 1).translate(0, y, 0), c));
    const lit = GREEN.clone(), dim = GREEN.clone().multiplyScalar(0.45), pale = new THREE.Color(0.75, 1.05, 0.9), back = new THREE.Color(0.013, 0.036, 0.026);
    torus(rIn - 0.005, -0.1, 0.03, lit); // the walkway's edge
    torus(rIn + 0.15, 1.08, 0.034, lit); // the rail
    torus(rFront - 0.35, 0.004, 0.025, dim, 0.25); // a line along the floor in front of the cells
    torus(rFront - 0.02, h - slab - 0.5, 0.03, dim); // along the lintel
    for (let c = 0; c < n; c++) {
      const a = c * da, ca = cellAngle(c), d = V(Math.sin(a), 0, Math.cos(a)), dc = V(Math.sin(ca), 0, Math.cos(ca)), tc = V(dc.z, 0, -dc.x);
      // the pillar between this cell and the last, its front a little proud of the walls, a seam of light up it
      const pillar = new THREE.BoxGeometry(0.85, open, rBack - rFront + 0.25).translate(0, open / 2, 0).rotateY(a);
      pillar.translate(...d.clone().multiplyScalar((rFront + rBack) / 2 - 0.1).toArray());
      metal.push(pillar);
      trim.push(col(new THREE.BoxGeometry(0.05, open - 0.5, 0.05).translate(0, open / 2, 0).rotateY(a).translate(...d.clone().multiplyScalar(rFront - 0.24).toArray()), lit));
      // a bench along one side of the cell, the cell's light strip under its ceiling near the back
      const bench = new THREE.BoxGeometry(0.6, 0.46, 2.3).translate(0, 0.23, 0).rotateY(ca);
      bench.translate(...dc.clone().multiplyScalar(rBack - 1.45).addScaledVector(tc, 1.45).toArray());
      metal.push(bench);
      trim.push(col(new THREE.BoxGeometry(1.8, 0.04, 0.22).rotateY(ca).translate(...dc.clone().multiplyScalar(rBack - 0.9).setY(open - 0.03).toArray()), pale));
      // a panel of soft light on the back wall (whoever's in the cell stands dark against it, seen through the front)
      trim.push(col(new THREE.PlaneGeometry(1.7, 2.5).translate(0, 1.55, 0).rotateY(ca + Math.PI).translate(...dc.clone().multiplyScalar(rBack - 0.02).toArray()), back));
      // the rail's post
      metal.push(new THREE.BoxGeometry(0.06, 1.08, 0.06).translate(0, 0.54, 0).translate(...d.clone().multiplyScalar(rIn + 0.15).toArray()));
    }
    metal.push(new THREE.TorusGeometry(rIn + 0.15, 0.02, 5, 160).rotateX(Math.PI / 2).translate(0, 0.56, 0));
    const strip = (g) => { const o = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(o.attributes)) if (!['position', 'normal', 'color'].includes(k)) o.deleteAttribute(k); return o; };
    const geoS = mergeGeometries(stone.map(strip)), geoM = mergeGeometries(metal.map(strip)), geoT = mergeGeometries(trim.map(strip));
    const stoneMat = panelled(new THREE.MeshStandardMaterial({ color: 0x161b1d, roughness: 0.6, metalness: 0.35 }), 0.32);
    const metalMat = panelled(new THREE.MeshStandardMaterial({ color: 0x20282c, roughness: 0.5, metalness: 0.6 }), 0.45);
    const trimMat = new THREE.MeshBasicMaterial({ vertexColors: true });
    const m4 = new THREE.Matrix4();
    const tiers = (geo, mat, shadow) => {
      const im = new THREE.InstancedMesh(geo, mat, TIERS);
      for (let i = 0; i < TIERS; i++) im.setMatrixAt(i, m4.makeTranslation(0, (CELLS.lo + i) * h, 0));
      im.castShadow = im.receiveShadow = shadow;
      im.computeBoundingSphere();
      s.add(im);
      return im;
    };
    tiers(geoS, stoneMat, true);
    tiers(geoM, metalMat, true);
    tiers(geoT, trimMat, false);
    this.mats = { stoneMat, metalMat, trimMat };
  }

  // ---- the cells' fronts: walls of light, one instanced draw. Each its own state (`aState`: how far it's open, a blow's
  // flash and where on it, in metres from its middle)
  buildWalls() {
    const { n, rFront, open } = CELLS, w = 2 * rFront * Math.sin(Math.PI / n) - 0.85;
    const geo = new THREE.PlaneGeometry(w, open).translate(0, open / 2, 0);
    const count = n * TIERS;
    const state = (this.wallState = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aState', state);
    this.wallU = { uTime: this.time, uSize: { value: new THREE.Vector2(w, open) }, uColor: { value: GREEN.clone() } };
    const mat = new THREE.ShaderMaterial({
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...this.wallU }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: true,
      vertexShader: /* glsl */ `
        attribute vec4 aState;
        varying vec2 vM; varying vec4 vState; varying float vSeed; varying float vDist;
        #include <fog_pars_vertex>
        uniform vec2 uSize;
        void main() {
          vM = vec2((uv.x - 0.5) * uSize.x, uv.y * uSize.y);
          vState = aState;
          vSeed = float(gl_InstanceID) * 0.37;
          vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          vDist = -mvPosition.z;
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime; uniform vec2 uSize; uniform vec3 uColor;
        varying vec2 vM; varying vec4 vState; varying float vSeed; varying float vDist;
        #include <fog_pars_fragment>
        float aaLine(float d, float w) { float px = max(fwidth(d), 1e-4); return clamp((w * 0.5 - abs(d)) / px + 0.5, 0.0, 1.0) * min(1.0, w / px); }
        void main() {
          float open = vState.x;
          // the frame: bright at the edges of the opening
          vec2 e = vec2(uSize.x * 0.5 - abs(vM.x), min(vM.y, uSize.y - vM.y));
          float edge = exp(-min(e.x, e.y) * 9.0);
          // a lattice of hexagons, fine lines (a pixel wide at least, dimmed to match), fainter close to the eye (a face
          // behind it stays a face), and a scan rising through it
          vec2 p = vM * 7.5, q = vec2(p.x * 1.1547, p.y + p.x * 0.57735);
          vec2 cA = floor(q), fA = fract(q);
          // (the hexagon's edges: the distance to the nearest of three line families of the triangular lattice)
          float l1 = abs(fract(q.x) - 0.5), l2 = abs(fract(q.y) - 0.5), l3 = abs(fract(q.x - q.y + 0.5) - 0.5);
          float hx = max(aaLine(min(min(l1, l2), l3), 0.035), 0.0);
          hx = mix(hx, 0.1, smoothstep(0.25, 0.8, fwidth(q.x))) * mix(0.3, 1.0, smoothstep(1.5, 5.0, vDist));
          float scan = pow(0.5 + 0.5 * sin(vM.y * 6.0 - uTime * 1.7 + vSeed * 4.0), 6.0);
          float fl = 0.93 + 0.07 * sin(uTime * 23.0 + vSeed * 9.0);
          // a blow on it: a ring of light from where it landed
          float hit = vState.y, rd = length(vM - vec2(vState.z, vState.w));
          float ring = hit * exp(-pow((rd - (1.0 - hit) * 0.9) * 10.0, 2.0)) * 0.45 + hit * hit * exp(-rd * 7.0) * 0.6;
          float a = (0.022 + edge * 0.34 + hx * 0.07 + scan * 0.03) * fl * (1.0 - open) + ring * 0.8;
          // opening: the light drawn in to the frame from the middle out
          float gone = smoothstep(0.0, 0.25, uSize.x * 0.5 * open - abs(vM.x) + 0.05);
          a *= 1.0 - gone * (1.0 - edge);
          gl_FragColor = vec4(uColor * a, 1.0);
          #include <fog_fragment>
        }`,
    });
    const walls = (this.walls = new THREE.InstancedMesh(geo, mat, count));
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), one = V(1, 1, 1);
    for (let t = 0; t < TIERS; t++) for (let c = 0; c < n; c++) {
      const a = cellAngle(c), p = V(Math.sin(a) * WALL_R, (CELLS.lo + t) * CELLS.h, Math.cos(a) * WALL_R);
      q.setFromAxisAngle(V(0, 1, 0), a + Math.PI); // (facing the shaft)
      walls.setMatrixAt(t * n + c, m4.compose(p, q, one));
    }
    walls.renderOrder = 4;
    walls.frustumCulled = false;
    this.scene.add(walls);
    this.flashes = []; // { i, k }
  }
  wallIndex(t, c) { return (t - CELLS.lo) * CELLS.n + (((c % CELLS.n) + CELLS.n) % CELLS.n); }
  // how far a cell's wall is open (0 shut, 1 open)
  setOpen(t, c, k) { const i = this.wallIndex(t, c); this.wallState.setX(i, k); this.wallState.needsUpdate = true; }
  // a blow on a cell's wall, at a point (world) on it
  strike(t, c, at) {
    const i = this.wallIndex(t, c), d = cellDir(c), side = V(d.z, 0, -d.x);
    this.wallState.setZ(i, -at.clone().sub(d.clone().multiplyScalar(WALL_R)).dot(side));
    this.wallState.setW(i, at.y - t * CELLS.h);
    this.flashes = this.flashes.filter((f) => f.i !== i);
    this.flashes.push({ i, k: 1 });
  }

  // ---- the roof and its opening on Oa's sky; the well's floor far below
  buildTopAndBottom() {
    const { rIn, rBack } = CELLS, s = this.scene;
    const metal = this.mats.metalMat;
    const roof = new THREE.Mesh(new THREE.RingGeometry(rIn + 1.2, rBack + 2, 96).rotateX(Math.PI / 2).translate(0, ROOF, 0), metal);
    s.add(roof);
    // (a material of its own, not a clone: a clone drops the panels' onBeforeCompile)
    const throat = new THREE.Mesh(new THREE.CylinderGeometry(rIn + 1.2, rIn + 1.2, 6, 96, 1, true).translate(0, ROOF + 3, 0), panelled(new THREE.MeshStandardMaterial({ color: 0x20282c, roughness: 0.5, metalness: 0.6, side: THREE.BackSide }), 0.45));
    s.add(throat);
    const lip = new THREE.Mesh(new THREE.TorusGeometry(rIn + 1.2, 0.06, 6, 160).rotateX(Math.PI / 2).translate(0, ROOF + 0.05, 0), new THREE.MeshBasicMaterial({ color: GREEN }));
    s.add(lip);
    // the sky over the opening: Oa's indigo, a glow toward the battery, a few stars (fog off: it's far)
    const c = document.createElement('canvas');
    c.width = c.height = 512;
    const g = c.getContext('2d'), gr = g.createRadialGradient(330, 200, 10, 256, 256, 300);
    gr.addColorStop(0, '#1d5a48'); gr.addColorStop(0.45, '#0e2235'); gr.addColorStop(1, '#070a1a');
    g.fillStyle = gr; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(255,255,255,${0.25 + rnd() * 0.6})`; const r = rnd() < 0.08 ? 1.3 : 0.7; g.beginPath(); g.arc(rnd() * 512, rnd() * 512, r, 0, 7); g.fill(); }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sky = new THREE.Mesh(new THREE.CircleGeometry(rIn + 1.3, 64).rotateX(Math.PI / 2).translate(0, ROOF + 6, 0), new THREE.MeshBasicMaterial({ map: tex, fog: false, side: THREE.DoubleSide }));
    s.add(sky);
    // the floor of the well: a disc with the emblem in light, barely seen through the dark
    const floor = new THREE.Mesh(new THREE.CircleGeometry(rBack, 64).rotateX(-Math.PI / 2).translate(0, BOTTOM, 0), this.mats.stoneMat);
    floor.receiveShadow = true;
    s.add(floor);
    const em = new THREE.Mesh(new THREE.RingGeometry(3.4, 3.9, 64).rotateX(-Math.PI / 2).translate(0, BOTTOM + 0.02, 0), new THREE.MeshBasicMaterial({ color: GREEN.clone().multiplyScalar(0.8) }));
    s.add(em);
    // a pale haze of the walls' light hanging in the shaft (sprites, soft)
    const haze = glowTexture('rgba(255,255,255,1)', 'rgba(120,255,180,0.25)');
    for (let i = 0; i < 9; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: haze, color: new THREE.Color(0.06, 0.24, 0.13), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
      sp.position.set((rnd() - 0.5) * 6, BOTTOM + 8 + i * 7.5, (rnd() - 0.5) * 6);
      sp.scale.setScalar(16);
      s.add(sp);
    }
  }

  // ---- what's solid: each tier's walkway, its rail and its cells' fronts as boxes on one fixed body; the roof's ring;
  // the well's floor
  buildColliders() {
    const { n, rIn, rFront, h, slab } = CELLS, w = this.physics.world;
    const body = w.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    const q = new THREE.Quaternion(), Y = V(0, 1, 0);
    const box = (x, y, z, hx, hy, hz, a) => {
      q.setFromAxisAngle(Y, a);
      w.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setRotation(q).setFriction(0.9), body);
    };
    const chord = (r) => r * Math.sin(Math.PI / n) + 0.05;
    for (let t = CELLS.lo; t <= CELLS.hi; t++) {
      const y = t * h;
      for (let c = 0; c < n; c++) {
        const a = cellAngle(c), s = Math.sin(a), co = Math.cos(a);
        const rw = (rIn + rFront) / 2;
        box(s * rw, y - slab / 2, co * rw, chord(rFront), slab / 2, (rFront - rIn) / 2, a); // the walkway
        box(s * (rIn + 0.15), y + 0.55, co * (rIn + 0.15), chord(rIn + 0.15), 0.55, 0.06, a); // the rail
        box(s * (rFront + 0.1), y + (h - slab) / 2, co * (rFront + 0.1), chord(rFront + 0.1), (h - slab) / 2, 0.15, a); // the cell's front
      }
    }
    for (let c = 0; c < 24; c++) {
      const a = (c / 24) * Math.PI * 2, r = rIn + 1.2 + 4;
      box(Math.sin(a) * r, ROOF + 0.5, Math.cos(a) * r, r * Math.sin(Math.PI / 24) + 0.4, 0.5, 4, a);
    }
    w.createCollider(RAPIER.ColliderDesc.cuboid(CELLS.rBack, 0.5, CELLS.rBack).setTranslation(0, BOTTOM - 0.5, 0), body);
  }

  // ---- the far prisoners: figures behind the walls across the shaft and far up and down it (instanced: a body and the
  // emblem on its chest), standing in their cells; the near cells' people are the story's own (story/Laws.js)
  buildFigures() {
    const parts = [
      new THREE.CapsuleGeometry(0.2, 0.62, 4, 10).translate(0, 1.2, 0),
      new THREE.SphereGeometry(0.13, 12, 8).translate(0, 1.72, 0),
      new THREE.CapsuleGeometry(0.085, 0.78, 3, 8).translate(-0.11, 0.47, 0),
      new THREE.CapsuleGeometry(0.085, 0.78, 3, 8).translate(0.11, 0.47, 0),
      new THREE.CapsuleGeometry(0.065, 0.62, 3, 8).rotateZ(0.12).translate(-0.29, 1.12, 0),
      new THREE.CapsuleGeometry(0.065, 0.62, 3, 8).rotateZ(-0.12).translate(0.29, 1.12, 0),
    ].map((g) => g.toNonIndexed());
    for (const g of parts) for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    const bodyGeo = mergeGeometries(parts), embGeo = new THREE.CircleGeometry(0.08, 16).translate(0, 1.36, 0.205);
    this.figureSpots = [];
    this.taken = new Set();
    const spots = [];
    for (let t = CELLS.lo; t <= CELLS.hi; t++) for (let c = 0; c < CELLS.n; c++) {
      const off = Math.abs(((cellAngle(c) - cellAngle(0) + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
      // (across the shaft from tier 0's cell 0, or well above or below where the story's own people are)
      if (off > 1.4 || t < -2 || t > 4) if (rnd() < 0.62) spots.push([t, c]);
    }
    this.figureSpots = spots;
    const bodies = new THREE.InstancedMesh(bodyGeo, new THREE.MeshStandardMaterial({ color: 0x15130c, roughness: 0.75, metalness: 0.2 }), spots.length);
    const embs = new THREE.InstancedMesh(embGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(1.3, 0.85, 0.12) }), spots.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = V(1, 1, 1), Y = V(0, 1, 0);
    spots.forEach(([t, c], i) => {
      const d = cellDir(c), side = V(d.z, 0, -d.x), k = 0.88 + rnd() * 0.35;
      const at = d.clone().multiplyScalar(CELLS.rFront + 0.9 + rnd() * 2).addScaledVector(side, (rnd() - 0.5) * 1.6).setY(t * CELLS.h);
      q.setFromAxisAngle(Y, cellAngle(c) + Math.PI + (rnd() - 0.5) * 0.9);
      sc.set(k * (0.9 + rnd() * 0.25), k, k);
      bodies.setMatrixAt(i, m4.compose(at, q, sc));
      embs.setMatrixAt(i, m4);
      this.taken.add(`${t},${c}`);
    });
    bodies.castShadow = false;
    bodies.computeBoundingSphere();
    embs.computeBoundingSphere();
    this.scene.add(bodies, embs);
  }

  // the floor under (x, z) for someone at height y: the tier whose walkway he's over (or in a cell of), or the well's
  // floor under the open shaft
  floorAt(x, z, y) {
    const r = Math.hypot(x, z);
    if (r < CELLS.rIn - 0.05 || r > CELLS.rBack) return BOTTOM;
    const t = Math.max(CELLS.lo, Math.min(CELLS.hi, Math.floor((y + 0.35) / CELLS.h)));
    return t * CELLS.h;
  }
  canLand(x, z) { const r = Math.hypot(x, z); return r > CELLS.rIn + 0.35 && r < CELLS.rFront - 0.25; }

  interact(def) {
    const it = { radius: 1.4, key: 'E', enabled: true, ...def };
    this.interactables.push(it);
    return it;
  }

  // `follow`: the height the walls' light keeps to (the camera's, or Hal's)
  update(dt, t, camera) {
    this.physics.step(dt);
    this.time.value = t;
    this.wallLight.position.set(0, (this.follow?.() ?? camera.position.y) + 0.8, 0);
    if (this.flashes.length) {
      for (const f of this.flashes) { f.k = Math.max(0, f.k - dt * 2.2); this.wallState.setY(f.i, f.k); }
      this.flashes = this.flashes.filter((f) => f.k > 0);
      this.wallState.needsUpdate = true;
    }
    for (const fn of this.updaters) fn(dt, t);
  }

  dispose() { this.physics.dispose(); }
}

// Panel lines pressed into a material by where it is (no textures: seams every 1.35 m up and along, a fainter grid
// between), dimmer and rougher in the grooves; `depth` how dark a seam goes. Instanced or not.
function panelled(mat, depth) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uDepth = { value: depth };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPW;')
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
        #ifdef USE_INSTANCING
          vPW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
        #else
          vPW = (modelMatrix * vec4(transformed, 1.0)).xyz;
        #endif`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vPW;\nuniform float uDepth;\nfloat pGroove(float v, float w) { float d = abs(fract(v + 0.5) - 0.5); float px = max(fwidth(v), 1e-4); return clamp((w - d) / px + 0.5, 0.0, 1.0); }')
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        float pr = length(vPW.xz), pa = atan(vPW.x, vPW.z) * pr;
        float pg = max(max(pGroove(vPW.y / 1.35, 0.012), pGroove(pa / 1.35, 0.01)), max(pGroove(pr / 1.35, 0.01), 0.45 * pGroove(vPW.y / 0.45, 0.012)));
        pg *= 1.0 - smoothstep(0.25, 0.6, fwidth(vPW.y / 1.35) + fwidth(pa / 1.35));
        diffuseColor.rgb *= 1.0 - uDepth * pg;
        roughnessFactor = min(1.0, roughnessFactor + pg * 0.3);`);
  };
  mat.customProgramCacheKey = () => 'sciencell-panel';
  return mat;
}

// ---- the tower on Oa the Sciencells are sunk in (Oa's scene, for the flight back down to them: `laws`): a drum of the
// city's stone and lit windows from the city floor up to a deck level with the range, the shaft's opening in the deck
// with a light in its throat. Its deck is one of Oa's platforms (a disc with the opening for its hole), so he can land.
export const CELL_TOWER = V(46, 0, -118);
export const TOWER_TOP = 4.4;
export function buildCellTower(oa) {
  if (oa.cellTower) return oa.cellTower;
  const C = CELL_TOWER, R = 19, hole = CELLS.rIn + 1.2, s = oa.scene;
  const group = new THREE.Group();
  group.position.copy(C);
  s.add(group);
  const lathe = (pts) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 96);
  // (bands, outside in from the top: each two points, so its edges stay hard)
  const prof = [[R, TOWER_TOP], [R + 0.6, TOWER_TOP - 0.6], [R + 0.6, TOWER_TOP - 2.4], [R - 0.6, TOWER_TOP - 3.4], [R - 0.6, -30], [R + 1.8, -34], [R + 1.8, -37], [R - 1.2, -41], [R - 2.2, -120], [R + 1.5, -126], [R + 3, -232]];
  const body = [];
  for (let i = 0; i < prof.length - 1; i++) body.push(lathe([prof[i], prof[i + 1]].reverse().map(([x, y]) => [x, y])).toNonIndexed());
  for (const g of body) for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  const drum = new THREE.Mesh(mergeGeometries(body), oa.cityMat ?? new THREE.MeshStandardMaterial({ color: 0x2c343c, roughness: 0.5, metalness: 0.3 }));
  drum.receiveShadow = true;
  group.add(drum);
  // the deck: dark metal, the Corps' lines in light round the opening, its throat going down into the dark
  const deckMat = panelled(new THREE.MeshStandardMaterial({ color: 0x1b2226, roughness: 0.5, metalness: 0.6 }), 0.4);
  const deck = new THREE.Mesh(lathe([[R, TOWER_TOP], [hole, TOWER_TOP]]), deckMat);
  deck.receiveShadow = true;
  group.add(deck);
  const throatMat = panelled(new THREE.MeshStandardMaterial({ color: 0x1b2226, roughness: 0.5, metalness: 0.6, side: THREE.BackSide }), 0.4);
  const throat = new THREE.Mesh(new THREE.CylinderGeometry(hole, hole, 14, 96, 1, true).translate(0, TOWER_TOP - 7, 0), throatMat);
  group.add(throat);
  const lit = (r, y, tube, k = 1) => { const m = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 6, 160).rotateX(Math.PI / 2).translate(0, y, 0), new THREE.MeshBasicMaterial({ color: GREEN.clone().multiplyScalar(k) })); group.add(m); return m; };
  lit(hole + 0.02, TOWER_TOP + 0.02, 0.05);
  lit(hole + 1.4, TOWER_TOP + 0.01, 0.025, 0.5);
  lit(R - 0.5, TOWER_TOP + 0.01, 0.03, 0.6);
  for (let i = 0; i < 5; i++) lit(hole - 0.02, TOWER_TOP - 2 - i * 2.4, 0.04, 0.9 - i * 0.15);
  // the light at the bottom of the throat: the walls' glow from the shaft below
  const glow = new THREE.Mesh(new THREE.CircleGeometry(hole, 48).rotateX(-Math.PI / 2).translate(0, TOWER_TOP - 14, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.05, 0.3, 0.15) }));
  group.add(glow);
  const haze = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,255,255,1)', 'rgba(120,255,180,0.2)'), color: new THREE.Color(0.08, 0.4, 0.2), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  haze.position.set(0, TOWER_TOP - 6, 0);
  haze.scale.setScalar(20);
  group.add(haze);
  // solid: the deck's ring and the drum's wall as boxes on one body; the deck is a platform of Oa's
  const w = oa.physics.world, rb = w.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(C.x, 0, C.z));
  const q = new THREE.Quaternion(), Y = V(0, 1, 0);
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * Math.PI * 2, rm = (R + hole) / 2;
    q.setFromAxisAngle(Y, a);
    w.createCollider(RAPIER.ColliderDesc.cuboid(R * Math.sin(Math.PI / 32) + 0.2, 0.6, (R - hole) / 2).setTranslation(Math.sin(a) * rm, TOWER_TOP - 0.6, Math.cos(a) * rm).setRotation(q).setFriction(0.9), rb);
    w.createCollider(RAPIER.ColliderDesc.cuboid((R + 0.6) * Math.sin(Math.PI / 32) + 0.2, 60, 0.6).setTranslation(Math.sin(a) * (R + 0.1), TOWER_TOP - 61, Math.cos(a) * (R + 0.1)).setRotation(q), rb);
  }
  oa.platforms.push({ x: C.x, z: C.z, r: R, y: TOWER_TOP, hole });
  oa.cellTower = { group, at: C, top: TOWER_TOP, hole, mouth: V(C.x, TOWER_TOP, C.z) };
  return oa.cellTower;
}
