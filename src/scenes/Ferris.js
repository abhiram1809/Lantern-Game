import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Physics } from '../engine/Physics.js';
import { createSky, skyColor } from '../fx/Sky.js';
import { Particles } from '../fx/Particles.js';
import { noiseTexture, pbrMaterial } from '../fx/Textures.js';
import { prop, piece, meshes, boundsIn, hasProp, loadProps } from '../props/Props.js';
import { Smash } from '../props/Smash.js';
import { makeCar } from '../props/Car.js';
import { blockSteps, BLOCK_PROPS } from '../city/HalsBlock.js';
import { HOME_LOT, HOME_TRASH } from '../city/HalsHome.js';
import { PalmField } from '../city/Palms.js';
import { ContactShadows } from '../fx/ContactShadows.js';
import { wearRoad, DESERT_GLSL, buildCityGround, groundU } from '../city/Ground.js';
import { sliced, runSteps } from '../engine/Slice.js';
import { buildFerrisOffice } from '../city/Office.js';
import { LampPool } from '../city/Lamps.js';
import { Lod, mergeByMaterial, flatCopy, releaseMerged, average } from '../city/Lod.js';
import { CityStream } from '../city/Stream.js';
import { CITY, LOT_Z, coastX as oldCoastX } from '../city/Plan.js';
import { BRIDGE, MEMORIAL, coastAt, highwayDistance } from '../city/Layout.js';
import { bakeTerrain, terrainTextures, TERRAIN_GLSL, sdfAt, zoneAt, terrainY, hillsY, bankY, kindAt, WATER_Y, COARSE, W_BANK } from '../city/Terrain.js';
import { ReliefTiles } from '../city/Relief.js';
import { cityWater, quayWalls, quayColliders, WATER_AREA } from '../city/Water.js';
import { beginCity, terrainIn } from '../city/Ahead.js';
import { signsPainted } from '../city/Signs.js';
// The ground's colliders round the city (Ferris.roadGround; the lot's frame): a heightfield every 4 m over the city and
// its waters (the beds under them), another up the river into the valley, every 2 m over the hills
const CITY_FIELD = { x0: -2200, x1: 1952, z0: -2100, z1: 4400, step: 4 };
const RIVER_FIELD = { x0: 1952, x1: 3800, z0: 2400, z1: 7400, step: 4 };
const HILL_FIELD = { x0: 96, x1: 1296, z0: 430, z1: 2078, step: 2 };
// The desert round the field and the city (world), in 125 m tiles; a hair under the city's level ground
const DESERT = { x0: -8000, x1: 8000, z0: -5000, z1: 13250, tile: 125, y: -0.03 };
// The road in from the field (Ferris.buildRoad, world z): it stops at the bay's bridge (city/Layout.js BRIDGE, the
// south end) and comes on again past it only for Hal's street (from the block south of his to his lot); between,
// the boulevard is the city's ground's (city/Ground.js), the bridge the highway's (built by its own code)
export const ROAD_CUT = { bridgeSouth: LOT_Z + BRIDGE.z1, bridgeNorth: LOT_Z + BRIDGE.z0, halsStreet: LOT_Z - 404 };
const inCoarse = (x, z) => x > COARSE.x0 && x < COARSE.x0 + COARSE.nx * COARSE.step && z > COARSE.z0 && z < COARSE.z0 + COARSE.nz * COARSE.step;
// The city's sprawl round it in the valley, seen from the air (the airspace's boxes, the desert's paving under them):
// across the river, on the bay's far shore, up the coast past the shipyards, thinning out into the desert; never in
// the water or by it, on the city's own ground, or along the road's corridor to the field. In the lot's frame; the
// shader's and the boxes' the same.
const SPRAWL_GLSL = /* glsl */`
float sprawlAt(vec2 lp, float sdf, float zone) {
  float r = length((lp - vec2(300.0, 900.0)) / vec2(3300.0, 3500.0)) + (dNoise(lp / 1400.0) - 0.5) * 0.5 + (dNoise(lp / 380.0) - 0.5) * 0.16;
  float k = (1.0 - smoothstep(0.7, 0.95, r)) * smoothstep(70.0, 140.0, sdf) * (1.0 - smoothstep(0.05, 0.35, zone));
  return k * (1.0 - step(abs(lp.x - 6.0), 380.0) * step(lp.y, -1700.0));
}
// (whole blocks of it, 120 m, built or not: its edge ragged by the block, not a fog fading into the sand)
float sprawlBlock(vec2 lp) {
  vec2 b = floor(lp / 120.0), c = (b + 0.5) * 120.0;
  return step(dHash(b) * 0.5 + 0.38, sprawlAt(c, tSdf(c), tInfo(c).b));
}`;
const dHash = (x, z) => { const v = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return v - Math.floor(v); };
const dNoise = (x, z) => {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz, u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = dHash(ix, iz), b = dHash(ix + 1, iz), c = dHash(ix, iz + 1), d = dHash(ix + 1, iz + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
};
const sss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function sprawlAt(x, z) {
  const r = Math.hypot((x - 300) / 3300, (z - 900) / 3500) + (dNoise(x / 1400, z / 1400) - 0.5) * 0.5 + (dNoise(x / 380, z / 380) - 0.5) * 0.16;
  const k = (1 - sss(0.7, 0.95, r)) * sss(70, 140, sdfAt(x, z)) * sss(0.35, 0.05, zoneAt(x, z));
  return Math.abs(x - 6) < 380 && z < -1700 ? 0 : k;
}
// whether the block of it (x, z) is in is built (the shader's sprawlBlock), and how thick it is there
function sprawlBlock(x, z) {
  const bx = Math.floor(x / 120), bz = Math.floor(z / 120), k = sprawlAt((bx + 0.5) * 120, (bz + 0.5) * 120);
  return k > dHash(bx, bz) * 0.5 + 0.38 ? k : 0;
}

// Ferris Aircraft, mid-morning: the airfield in the desert outside Coast City where Martin Jordan
// flew (the dream's airfield, in daylight, twenty years on). North to south: the runway, a taxiway,
// the apron with the prototype parked on it, three hangars with their doors open onto the apron, the
// staff lot behind them, the gate, and the access road running south to the highway. Far down the
// road, out of sight, the lot behind Hal's apartment building, where his car is parked.
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const _d = new THREE.Vector3(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _fw = new THREE.Vector3(), _ahead = new THREE.Vector3();
const _hz = new THREE.Color();
export const JET_SPOT = V(14, 0, -26); // the prototype on the apron, nose to the east
export const CAROL_SPOT = V(19.5, 0, -20.5);
export const CAR_SPOT = V(36, 0, 54); // Hal's space in the staff lot, nose to the north
export const HAL_BAY = V(36, 0, 51); // the painted space itself (its lines run z 48.5 to 53.5); CAR_SPOT, where Part Three leaves the car, is 3 m back in its mouth
export const GATE = V(4, 0, 112);
export const LOT = V(0, 0, LOT_Z); // behind the apartment building (Hal's car)
export const CEMETERY = V(150, 0, 5150); // the memorial park on the edge of town, east of the road (Martin Jordan's grave)
export const GRAVE = V(24, 0, 4); // his father's stone, in the park's frame (CEMETERY): at the far end of the path, past the rows, under two cypresses by a bench
export const RUNWAY_Z = -150;
const JET_PARTS = /Fuselage|Wing|Keel|Stabilizer|Nozzle|Gear/;
const HANGARS = [{ x: -62, n: '1' }, { x: 0, n: '2' }, { x: 62, n: '3' }];
const HANGAR = { w: 54, d: 30, h: 15, z0: 8 }; // doors on the north face (z0), facing the apron
// the downloaded models the scene uses (src/props, CREDITS.md): load them before build()
export const CEMETERY_PROPS = ['tombstones', 'cemgate', 'ironfence', 'cypress', 'bench'];
// how the downloaded things round the field are made (props/Smash.js): their weight, and which are vehicles
// (the stand is up against the jet's side: fixed there until a blow knocks it loose)
const LOOSE = {
  stand: { kind: 'breaks', strong: 16, mass: 350 }, toolbox: { mass: 140 }, drums: { mass: 240 }, cones: { mass: 20, stuff: 'plastic', glass: false },
  tug: { kind: 'car', mass: 1600 }, forklift: { kind: 'car', mass: 2600 }, fueltruck: { kind: 'car', mass: 9000, give: 8 },
};
// The city's props loaded (with any others asked for), and meanwhile, in workers, what its build can have ahead of
// them: the terrain and Highway 1 (city/Ahead.js). Every chapter that builds the city loads through this.
export function loadCity(names = FERRIS_PROPS, onProgress = null) {
  beginCity();
  return loadProps(names, onProgress);
}
export const FERRIS_PROPS = ['phoenix', 'fairheaven', 'negotiator', 'sialia', 'fairheaven_sw', 'prototype', 'palms', 'apartment', 'stand', 'fueltruck', 'tug', 'cones', 'toolbox', 'drums', 'forklift',
  'office1', 'office2', 'office3', 'office4', 'office5', 'office6', 'cityprops', 'busstop', 'billboard', 'booth', 'f104', ...BLOCK_PROPS]; // (the F-104: the offices' model of it)
// the street kit's pieces (cityprops), by part name
export const KIT = {
  mast: /low_poly_metal_street_props_0$/, signal: /low_poly011_/, lamp: /low_poly012_/, sign: /low_poly008_/, stop: /low_poly005_/,
  hydrant: /low_poly002_/, bin: /low_poly001_/, can: /low_poly007_/, dumpster: /low_poly006_/,
};
export const BOULEVARD = { x0: 2, x1: 10, z0: -24, z1: -440, cross: -210 }; // in the lot's frame (LOT): the road out of town
const SOUTH_END = -404; // where the block over the crossing (city/HalsBlock.js) gives the boulevard back
// The coastline, west of Coast City: x of the shore at a given z (the world's frame; the sea is west of it). (The
// bay, the river and the basins are water too: Ferris.waterAt.)
export const coastX = (z) => coastAt(z - LOT_Z);
// whether a point (the world's frame) is in the water: the sea, the bay, the river, the port, the marina
export const waterAtW = (x, z) => sdfAt(x, z - LOT_Z) < 0;
// The desert's relief past the field (the airspace's mountains), in metres above the flats: nothing
// within 9 km of the field, ranges beyond, the coast's plain falling to the sea in the west.
const hash2 = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
const vnoise = (x, z) => {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz, u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz), b = hash2(ix + 1, iz), c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
};
export function reliefAt(x, z) {
  const r = Math.hypot(x, z - 3000), ss = (a, b, t) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
  let ridge = 0, amp = 1, f = 1 / 9000;
  for (let o = 0; o < 5; o++) { const n = 1 - Math.abs(vnoise(x * f + o * 7.1, z * f - o * 3.3) * 2 - 1); ridge += n * n * amp; amp *= 0.5; f *= 2.1; }
  let h = (ridge - 0.45) * 2100 * ss(9000, 17000, r);
  // the coast: the plain toward the sea, under it past the shore
  const c = coastX(z);
  h *= ss(c - 400, c + 9000, x);
  if (x < c) h = -8 - (c - x) * 0.01;
  return Math.max(h, x < c ? h : 0);
}

let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const canvas = (w, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const tex = (c, repeat) => {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
};
// A flat patch of ground (w across x, d along z), cut into tiles no bigger than `tile` metres. One
// pair of triangles kilometres across loses its depth to float error where it's clipped at the
// near plane: the desert came up through the asphalt laid 3 cm over it, and swapped with it from
// frame to frame (the flicker on the roads and lots).
const flat = (w, d, tile = 25) => new THREE.PlaneGeometry(w, d, Math.ceil(w / tile), Math.ceil(d / tile)).rotateX(-Math.PI / 2);

export class Ferris {
  constructor({ engine }) {
    this.engine = engine;
    this.scene = new THREE.Scene();
    this.physics = new Physics();
    this.interactables = [];
    this.updaters = [];
  }

  build() { runSteps(this.steps()); return this; }
  // built a stage at a time, the browser let in between (in one frame it held the page 1.7 s)
  async buildAsync(onProgress) {
    beginCity(); // (if loadCity didn't: the highway's still the worker's while the rest is built)
    await terrainIn(); // (the terrain's grids, baked in a worker while the props loaded)
    this.sliced = true; // (in slices: what's still coming from a worker can be waited for, city/Ahead.js)
    await sliced(this.steps(), 24, { key: 'ferris', expect: 900, onProgress });
    await signsPainted(); // (the shops' signs, painted by workers while the town was built: city/Signs.js)
    return this;
  }

  *steps() {
    const s = this.scene;
    s.fog = new THREE.FogExp2(0xd9d6cc, 0.00042);
    this.fogBase = s.fog.color.clone(); // (the haze's own colour; update() turns it toward the sky's in view)
    this.hazeSky = 0.5;
    s.environment = this.engine.envMap;
    s.userData.skyEnv = true; // (lit and reflected by its own sky: fx/SkyEnv.js)
    s.environmentIntensity = 0.85; // (the sky's light is dimmer than the studio room's: scenes/DayCycle.js's day)
    s.userData.grade = { sat: 1.08, contrast: 1.06 };
    s.userData.exposure = 0.82;
    s.userData.far = 2400;
    s.userData.near = 0.1; // outdoors, no shot is closer: 3x the depth precision of the default 3 cm
    this.sky = createSky('desert', 1500);
    s.add(this.sky);
    this.smash = new Smash(this.physics, s); // (everything placed here can be touched: props/Smash.js)
    this.lamps = new LampPool(s, 4, { decay: 1.6 }); // (its point lights, pooled: city/Lamps.js; a softer falloff than physical, the street lamps' pools wider)
    this.palms = new PalmField(s, this.engine.renderer); // (every palm here: the tree near, cards further out: city/Palms.js)
    // the footprints under the cars and the people (fx/ContactShadows.js): Smash's cars and Hal's own
    const carHalf = new THREE.Vector3(0.93, 0.65, 2.45);
    this.contacts = new ContactShadows(s, this.physics, { cars: () => {
      const list = (this.carList ??= { t: -1, cars: [] });
      if (this.contactT !== list.t) { list.cars = this.smash.items.filter((it) => it.kind === 'car' && it.half).map((it) => ({ object: it.object, half: it.half })); if (this.car) list.cars.push({ object: this.car, half: carHalf }); list.t = this.contactT; }
      return list.cars;
    } });
    this.contactT = 0;
    this.blockOn = hasProp('ac_units'); // Hal's block is built (city/HalsBlock.js): what stood on its stretch steps aside
    this.cityOn = this.blockOn; // (and the rest of the city round it, streamed: city/Stream.js; free roam's)
    // the lie of the land: where the water is, the shores, the hills (city/Terrain.js), baked once for everything
    // (the names on the yields: where each part begins, for the load's profile, engine/Slice.js)
    yield 'terrain';
    yield* bakeTerrain();
    this.buildLight();
    this.buildGround();
    yield 'relief';
    s.add(yield* this.desertRelief.build());
    // the city's ground (city/Ground.js: Stream.js puts it in the scene)
    yield 'cityGround';
    if (this.cityOn) yield* buildCityGround();
    yield 'field';
    this.buildRunway();
    this.buildHangars();
    yield 'office';
    this.buildTower();
    this.buildOffice();
    yield 'road';
    this.buildRoad();
    this.buildMesas();
    yield 'apron';
    this.jet = prop('prototype');
    this.jet.position.copy(JET_SPOT);
    this.jet.rotation.y = Math.PI / 2;
    s.add(this.jet);
    this.jetBodies = this.solid(this.jet, JET_PARTS);
    this.buildApronProps();
    this.buildStaffLot();
    yield 'lots';
    this.buildApartmentLot();
    yield 'buildCity';
    // Hal's block (src/city): the boulevard from his lot to the crossing, built to the open world's
    // standard; buildCity leaves that stretch to it
    this.buildCity();
    yield 'halsBlock';
    // things far from the camera aren't drawn (city/Lod.js): the block's own tiers, and everything else
    // Smash holds by its size (a bin from 75 m, a crate from 200, a car from 260, a shed from 600; buildings always)
    this.lod = new Lod(s); // (its far cars batched into the scene: city/Lod.js FarCars)
    const drawn = new Set();
    if (this.blockOn) this.block = yield* blockSteps(this, LOT, this.lod, drawn);
    // (with the blocks round Hal's lot built now: every chapter that starts there opens on them, not on their boxes)
    yield 'cityStream';
    if (this.cityOn) { this.city = new CityStream(this); yield* this.city.steps(); yield 'cityFill'; yield* this.city.fill(0, 0, 200); }
    yield 'cars';
    // Hal's home's trees and bushes (city/HalsHome.js) in the city's tree field
    if (this.city && this.block) for (const t of this.block.homeTrees) this.city.trees.add(t.kind, t.x + LOT.x, t.y, t.z + LOT.z, t.h, t.w, undefined, t.tint);
    // Hal's car: sun-faded maroon, the driver's door in primer
    this.car = makeCar('phoenix', { paint: 0x5a1d19, primer: true, dust: 0.7 });
    this.car.position.copy(CAR_SPOT);
    s.add(this.car);
    drawn.add(this.car); // (the story's car: always drawn)
    this.carBox = this.physics.fixedBox({ x: CAR_SPOT.x, y: 0.65, z: CAR_SPOT.z }, { x: 0.93, y: 0.65, z: 2.45 }); // the body, not the mirrors
    this.exhaust = new Particles(300, { additive: false, puffy: true, drag: 0.8, turbulence: 0.4 });
    s.add(this.exhaust.points);
    for (const it of this.smash.items) {
      if (drawn.has(it.object) || !it.object.children.length && !it.object.isMesh) continue;
      if (it.kind === 'car') { this.lod.addCar(it.object, 260, it, { near: 6, low: 16, far: 32 }); continue; } // (parked: merged beyond 6 m, simplified beyond 16, batched beyond 32)
      const r = it.radius ?? 1;
      this.lod.add(it.object, r < 1.2 ? 75 : r < 4 ? 200 : r < 12 ? 600 : Infinity, { moves: it.kind !== 'solid', shadow: r < 1.2 ? 25 : r < 4 ? 60 : r < 12 ? 120 : Infinity });
    }
    // the prototypes: the one on the apron (it flies: measured where it is), the airframe in Hangar Two
    const onApron = (o) => { for (let a = o; a; a = a.parent) if (a === this.jet) return true; return false; };
    s.traverse((o) => { if (o.name === 'prototype') this.lod.add(o, onApron(o) ? 1800 : 300, { moves: true }); });
  }

  // ------------------------------------------------------------------------------------- light
  buildLight() {
    const s = this.scene;
    this.hemi = new THREE.HemisphereLight(0x6b8fb5, 0x8c7458, 0.65); // (a cooler, deeper sky fill against the warm sun: scenes/DayCycle.js)
    s.add(this.hemi);
    const sun = (this.sun = new THREE.DirectionalLight(0xfff0d6, 2.9));
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    // (the polish pass, 2026-11-23: a box 120 m across round the player, not 90, so the street's shadows reach
    // further before they stop, and softened: three.js's PCF filter samples a disc `radius` texels wide)
    Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 1, far: 260 });
    sun.shadow.radius = 2.5;
    sun.shadow.bias = -0.0003;
    sun.shadow.normalBias = 0.05;
    s.add(sun, sun.target);
    this.focus(V(10, 0, -10));
  }

  // Keep the sun's shadow box on the action. The box moves in whole shadow texels across the light:
  // slid smoothly after a moving car, every shadow in it crawled and shimmered along its edges.
  focus(at) {
    const sun = this.sun, cam = sun.shadow.camera, d = _d.copy(this.sky.userData.uniforms.uSunDir.value).normalize();
    const texel = (cam.right - cam.left) / sun.shadow.mapSize.x;
    _x.crossVectors(_up, d).normalize(); // the shadow camera's own axes (it looks down -d, up +Y)
    _y.crossVectors(d, _x);
    const snap = (v) => Math.round(v / texel) * texel;
    sun.target.position.copy(_x).multiplyScalar(snap(at.dot(_x))).addScaledVector(_y, snap(at.dot(_y))).addScaledVector(d, at.dot(d));
    sun.position.copy(sun.target.position).addScaledVector(d, 60 + cam.right); // (far enough back for a tower's top at the box's edge)
    sun.target.updateMatrixWorld();
  }

  // The shadow box's half-width (60 m by default): wider for a shot whose view is bigger than that,
  // so the box can stay put instead of chasing the car (softer shadows, none popping in at its edge).
  shadowSpan(half = 60) {
    this.spanBase = half;
    this.setSpan(half);
  }
  setSpan(half) {
    const cam = this.sun.shadow.camera;
    if (cam.right === half) return;
    Object.assign(cam, { left: -half, right: half, top: half, bottom: -half, far: 140 + half * 2 });
    cam.updateProjectionMatrix();
  }
  // Coarse far shadows (the perf and looks pass, 2026-11-23): with the camera high over the city the box round the
  // player (120 m across) left all the city it looked out on shadowless, a field of flat lit boxes. Up there the box
  // widens a step at a time (half again each, to 450 m either way at 260 m up; a step's hysteresis so it doesn't
  // flicker between two), out ahead of the camera, and the far boxes cast too; the texels grow with it (40 cm at the
  // widest: sharp enough from that high). Never narrower than the story's own span.
  spanFor(camera, at) {
    const base = this.spanBase ?? 60, alt = camera.position.y - Math.max(0, at.y - 20);
    const kf = THREE.MathUtils.smoothstep(alt, 30, 260) * 5;
    let k = this.spanStep ?? 0;
    if (kf > k + 0.6) k = Math.min(5, Math.floor(kf + 0.4));
    else if (kf < k - 0.6) k = Math.max(0, Math.ceil(kf - 0.4));
    this.spanStep = k;
    const half = Math.max(base, Math.round(60 * 1.5 ** k));
    this.setSpan(half);
    this.city?.farCast(k >= 2);
    if (half <= base) return at;
    camera.getWorldDirection(_fw);
    _fw.y = 0;
    const flat = _fw.length();
    if (flat < 0.05) return at; // (looking straight down: round what's under it)
    return _ahead.copy(at).addScaledVector(_fw, (half * 0.55) / flat);
  }

  // ------------------------------------------------------------------------------------- ground
  buildGround() {
    const s = this.scene, terr = terrainTextures(), D = DESERT;
    // desert: pale sand, scrubby patches, tyre-worn dirt near the buildings. Large-scale variation by world
    // position (city/Ground.js DESERT_GLSL, which the city's waste ground turns into at its edge): patches of redder
    // hardpan and pale wash, darker where the scrub grows thick, so the flats don't read as one tiled colour.
    // Not in the water (city/Terrain.js), nor on the city's own ground (but under Hal's lot, its asphalt's edges)
    const sand = (this.desertMat = pbrMaterial('gravelly_sand', { repeat: [5300, 5300], normalScale: 0.8 }));
    sand.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, terr.uniforms);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vGw; varying float vGy;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvec4 gWp = modelMatrix * vec4(transformed, 1.0); vGw = gWp.xz; vGy = gWp.y;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec2 vGw; varying float vGy;
        ${TERRAIN_GLSL}
        ${DESERT_GLSL}
        ${SPRAWL_GLSL}`)
        .replace('#include <map_fragment>', `
        vec2 lp = vec2(vGw.x, vGw.y - ${LOT.z.toFixed(1)});
        float sdf = tSdf(lp);
        if (sdf < 0.0 && vGy > ${(WATER_Y + 0.05).toFixed(2)}) discard; // (the water's: city/Water.js; a bank goes on down under it)
        if (vGy < ${(WATER_Y - 0.03).toFixed(2)}) discard; // (under the water: from high up the depth can't tell a bank from the water over it)
        float zone = tInfo(lp).b;
${this.cityOn ? `        if (zone >= 0.5 && !(abs(vGw.x) < 30.0 && lp.y > -17.0 && lp.y < 13.0)) discard; // (the city's ground: city/Ground.js)
` : ''}        vec3 c = desertLook(map, vGw);
        // Coast City's sprawl round it, seen from the air (the airspace's boxes stand on it): paved, in blocks (not in a
        // layer of its own over the sand: two layers fought from up high); from the ground it's the desert
        float gCity = sprawlBlock(lp) * smoothstep(45.0, 140.0, cameraPosition.y);
        vec2 gGr = abs(fract(lp / 120.0) - 0.5), gLot = floor(lp / 30.0);
        // (its lots: roofs, yards, a tree or two, in the valley's dust; its streets darker round each block)
        float lh = dHash(gLot), lg = dHash(gLot + 7.0);
        vec3 lots = mix(mix(vec3(0.16, 0.14, 0.12), vec3(0.24, 0.2, 0.16), lh), vec3(0.07, 0.085, 0.04), step(0.7, lg) * 0.8) * (0.85 + 0.3 * dHash(gLot + 3.0));
        c = mix(c, mix(lots, vec3(0.085, 0.085, 0.085), step(0.45, max(gGr.x, gGr.y))), gCity);
        // a bank down to the water: darker, wet at the water's edge
        c = mix(c, c * vec3(0.62, 0.6, 0.56), (1.0 - smoothstep(${(WATER_Y + 0.15).toFixed(2)}, -0.25, vGy)));
        diffuseColor.rgb *= c;`);
    };
    sand.customProgramCacheKey = () => `desert${this.cityOn ? 1 : 0}`;
    // its tiles: level ones a quad each, the shores' its relief (city/Relief.js), none under the water or the city's own
    const uvOf = (x, z) => [(x + 8000) / 16000, (11000 - z) / 16000]; // (as the 16 km plane the desert was: its maps' repeat)
    const flatT = [], reliefT = [];
    for (let z0 = D.z0; z0 < D.z1; z0 += D.tile) for (let x0 = D.x0; x0 < D.x1; x0 += D.tile) {
      let land = false, city = true, bumpy = false;
      for (let j = 0; j <= 5; j++) for (let i = 0; i <= 5; i++) {
        const x = x0 + i * 25, z = z0 + j * 25 - LOT.z, d = sdfAt(x, z);
        if (d > -2) land = true;
        if (!this.cityOn || zoneAt(x, z) < 0.55) city = false;
        if (d > -60 && d < W_BANK + 14 && inCoarse(x, z)) bumpy = true;
      }
      if (!land || city) continue;
      (bumpy ? reliefT : flatT).push({ x0, z0 });
    }
    const nf = flatT.length, fPos = new Float32Array(nf * 12), fUv = new Float32Array(nf * 8), fNor = new Float32Array(nf * 12), fIdx = new Uint32Array(nf * 6);
    flatT.forEach((t, k) => {
      [[0, 0], [D.tile, 0], [0, D.tile], [D.tile, D.tile]].forEach(([dx, dz], c) => { fPos.set([t.x0 + dx, 0, t.z0 + dz], (k * 4 + c) * 3); fNor.set([0, 1, 0], (k * 4 + c) * 3); fUv.set(uvOf(t.x0 + dx, t.z0 + dz), (k * 4 + c) * 2); });
      fIdx.set([k * 4, k * 4 + 2, k * 4 + 1, k * 4 + 1, k * 4 + 2, k * 4 + 3], k * 6);
    });
    const fGeo = new THREE.BufferGeometry();
    fGeo.setAttribute('position', new THREE.BufferAttribute(fPos, 3));
    fGeo.setAttribute('normal', new THREE.BufferAttribute(fNor, 3));
    fGeo.setAttribute('uv', new THREE.BufferAttribute(fUv, 2));
    fGeo.setIndex(new THREE.BufferAttribute(fIdx, 1));
    fGeo.computeBoundingSphere();
    const ground = new THREE.Mesh(fGeo, sand);
    ground.position.y = D.y;
    ground.receiveShadow = true;
    ground.name = 'desert';
    ground.matrixAutoUpdate = false;
    ground.updateMatrix();
    s.add(ground);
    this.desertRelief = new ReliefTiles({ material: sand, tiles: reliefT, size: D.tile, height: (x, z, level) => terrainY(x, z - LOT.z, true, level), uv: uvOf, origin: V(0, D.y, 0), name: 'desert banks' });
    // the water round the city (city/Water.js: the sea, the bay, the river, the port, the marina) and its quays
    s.add(cityWater());
    s.add((this.quays = quayWalls()));
    // (a heightfield, not a box: Hal sank into a box this size as soon as he walked, and stuck)
    this.physics.fixedGround(600);
    // concrete: the apron, and the lot behind the hangars
    const [c, g] = canvas(1024);
    g.fillStyle = '#aaa69c';
    g.fillRect(0, 0, 1024, 1024);
    for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '255,255,255' : '40,36,30'},${rnd() * 0.05})`; g.beginPath(); g.arc(rnd() * 1024, rnd() * 1024, 2 + rnd() * 26, 0, 7); g.fill(); }
    // oil stains, and the joints between slabs (a 6 m grid at this scale)
    for (let i = 0; i < 18; i++) { g.fillStyle = `rgba(30,26,22,${0.05 + rnd() * 0.08})`; g.beginPath(); g.ellipse(rnd() * 1024, rnd() * 1024, 10 + rnd() * 40, 6 + rnd() * 20, rnd() * 3, 0, 7); g.fill(); }
    g.strokeStyle = 'rgba(40,36,32,0.55)';
    g.lineWidth = 2;
    for (let k = 0; k <= 1024; k += 128) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k, 1024); g.stroke(); g.beginPath(); g.moveTo(0, k); g.lineTo(1024, k); g.stroke(); }
    const canvasTex = tex(c, [1, 1]);
    const slab = (x0, x1, z0, z1) => {
      const map = canvasTex.clone();
      map.repeat.set((x1 - x0) / 48, (z1 - z0) / 48);
      map.needsUpdate = true;
      const m = new THREE.Mesh(flat(x1 - x0, z1 - z0), pbrMaterial('concrete_floor_02', { map, detailRepeat: [(x1 - x0) / 3, (z1 - z0) / 3], roughness: 0.95 }));
      m.position.set((x0 + x1) / 2, 0.005, (z0 + z1) / 2);
      m.receiveShadow = true;
      s.add(m);
    };
    slab(-100, 100, -75, 8);
    slab(-40, 70, 40, 84);
    // the staff lot's painted bays
    const paint = new THREE.MeshBasicMaterial({ color: 0xe8e4da });
    for (let x = -36; x <= 66; x += 3) {
      for (const z of [48, 72]) {
        const l = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 5).rotateX(-Math.PI / 2), paint);
        l.position.set(x - 1.5, 0.02, z + (z < 60 ? 3 : -3));
        s.add(l);
      }
    }
    // scrub: low grey-green bushes scattered over the desert, thinning near the field
    const bushGeo = new THREE.IcosahedronGeometry(1, 1);
    bushGeo.scale(1, 0.55, 1);
    const pos = bushGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setXYZ(i, pos.getX(i) * (0.8 + rnd() * 0.4), pos.getY(i) * (0.8 + rnd() * 0.4), pos.getZ(i) * (0.8 + rnd() * 0.4));
    bushGeo.computeVertexNormals();
    const bushes = (this.bushes = new THREE.InstancedMesh(bushGeo, new THREE.MeshStandardMaterial({ color: 0x7d7f5c, roughness: 1, flatShading: true }), 2400));
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3(), col = new THREE.Color();
    let n = 0;
    for (let i = 0; i < 6000 && n < 2400; i++) {
      const x = (rnd() - 0.5) * 2400, z = -1000 + rnd() * 7400;
      if (x > -160 && x < 160 && z > -200 && z < 130) continue; // the field
      if (Math.abs(x - 6) < 14 && z > 100) continue; // the road
      if (z > LOT.z - 480 && z < LOT.z + 320 && Math.abs(x) < 260) continue; // the lot and the city round it
      if (Math.abs(z - CEMETERY.z) < 40 && x > 0 && x < CEMETERY.x + 45) continue; // the memorial park and its drive
      const r = 0.3 + rnd() * rnd() * 1.4;
      m4.compose(p.set(x, r * 0.25, z), q.setFromAxisAngle(V(0, 1, 0), rnd() * 6), sc.set(r, r, r));
      col.setHSL(0.17 + rnd() * 0.06, 0.15 + rnd() * 0.1, 0.32 + rnd() * 0.12);
      // (not in the bay, nor in the city: tested after its numbers are drawn, so the rest of the scene's come out as before)
      if (x < oldCoastX(z) + 4 || (this.cityOn && x > CITY.x0 - 40 && x < CITY.x1 + 20 && z > LOT.z + CITY.z0 - 20 && z < LOT.z + CITY.z1 + 20)) continue;
      // (nor in the water or on a bank, nor on the city's ground: counted all the same, so the sequence is as it was)
      if (sdfAt(x, z - LOT.z) < W_BANK + 6 || (this.cityOn && zoneAt(x, z - LOT.z) > 0.4)) m4.makeScale(0, 0, 0);
      bushes.setMatrixAt(n, m4);
      bushes.setColorAt(n, col);
      n++;
    }
    bushes.count = n;
    bushes.castShadow = true;
    s.add(bushes);
  }

  buildRunway() {
    const s = this.scene;
    const [c, g] = canvas(256, 2048);
    g.fillStyle = '#4a4845';
    g.fillRect(0, 0, 256, 2048);
    for (let i = 0; i < 4000; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '255,255,255' : '0,0,0'},${rnd() * 0.06})`; g.fillRect(rnd() * 256, rnd() * 2048, 2 + rnd() * 6, 2 + rnd() * 10); }
    // tyre marks down the middle
    for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(20,18,16,${0.08 + rnd() * 0.12})`; g.fillRect(100 + rnd() * 56, rnd() * 2048, 3 + rnd() * 4, 60 + rnd() * 200); }
    g.fillStyle = '#e6e2d6';
    for (let y = 0; y < 2048; y += 128) g.fillRect(124, y, 8, 64); // centre line
    g.fillRect(8, 0, 4, 2048); g.fillRect(244, 0, 4, 2048); // edges
    const runway = new THREE.Mesh(new THREE.PlaneGeometry(45, 1800, 2, 72).rotateX(-Math.PI / 2).rotateY(Math.PI / 2), pbrMaterial('asphalt_02', { map: tex(c), detailRepeat: [15, 600] }));
    runway.position.set(0, 0.01, RUNWAY_Z);
    runway.receiveShadow = true;
    s.add(runway);
    // the taxiway joining the apron to the runway, its yellow centre line
    const tz0 = -75, tz1 = RUNWAY_Z + 22.5, tlen = tz0 - tz1;
    const twy = new THREE.Mesh(flat(22, tlen), new THREE.MeshStandardMaterial({ color: 0x55524d, roughness: 0.9 }));
    twy.position.set(-20, 0.008, (tz0 + tz1) / 2);
    twy.receiveShadow = true;
    s.add(twy);
    const tl = new THREE.Mesh(flat(0.3, tlen), new THREE.MeshBasicMaterial({ color: 0xd8b23a }));
    tl.position.set(-20, 0.022, twy.position.z);
    s.add(tl);
    // runway edge lights
    const lightGeo = new THREE.CylinderGeometry(0.12, 0.15, 0.4, 8);
    const lm = new THREE.InstancedMesh(lightGeo, new THREE.MeshStandardMaterial({ color: 0xd9d4c4, emissive: 0x554422, roughness: 0.4 }), 120);
    const m4 = new THREE.Matrix4();
    let k = 0;
    for (let x = -880; x <= 880; x += 30) for (const z of [RUNWAY_Z - 24, RUNWAY_Z + 24]) { m4.makeTranslation(x, 0.2, z); lm.setMatrixAt(k++, m4); }
    lm.count = k;
    s.add(lm);
  }

  // Three steel hangars: corrugated walls, a shallow roof, the company name across the front, and
  // the great doors slid open onto the apron. Hangar Two has the work lights on.
  buildHangars() {
    const s = this.scene, { w, d, h, z0 } = HANGAR;
    // corrugated iron (ribs about 11 cm apart, a 1.4 m sheet), painted a pale warm grey
    const wallMat = (rx, ry) => pbrMaterial('corrugated_iron_02', { repeat: [rx * 5, ry * h / 1.4], tint: new THREE.Color(2.3, 2.25, 2.15), metalness: 0.35, roughness: 0.9 });
    const roofMat = pbrMaterial('corrugated_iron_02', { repeat: [d / 1.4, w / 2.8], tint: new THREE.Color(1.6, 1.58, 1.55), metalness: 0.4 });
    const trim = new THREE.MeshStandardMaterial({ color: 0x3d4046, roughness: 0.5, metalness: 0.6 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x4a4e54, roughness: 0.8, metalness: 0.2 }); // the inside of the back wall
    const floorMat = new THREE.MeshStandardMaterial({ color: 0x8e8b84, roughness: 0.68, metalness: 0.05 }); // (sealed concrete: at 0.35 the work lights made a white blot of it from eye height)
    for (const H of HANGARS) {
      const gx = new THREE.Group();
      gx.position.set(H.x, 0, z0);
      s.add(gx);
      const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; gx.add(m); return m; };
      // back and side walls (the front is open but for its frame)
      add(new THREE.BoxGeometry(w, h, 0.4), wallMat(w / 7, 1), 0, h / 2, d);
      for (const sx of [-1, 1]) add(new THREE.BoxGeometry(0.4, h, d), wallMat(d / 7, 1), sx * w / 2, h / 2, d / 2);
      // the roof: two shallow pitches, and the front gable above the door opening
      const rise = 2.6;
      for (const sx of [-1, 1]) {
        const r = add(new THREE.BoxGeometry(Math.hypot(w / 2, rise) + 0.6, 0.35, d + 0.8), roofMat, sx * w / 4, h + rise / 2, d / 2);
        r.rotation.z = -sx * Math.atan2(rise, w / 2);
      }
      const gable = new THREE.Shape();
      gable.moveTo(-w / 2, 0); gable.lineTo(w / 2, 0); gable.lineTo(w / 2, 3); gable.lineTo(0, 3 + rise); gable.lineTo(-w / 2, 3); gable.closePath();
      add(new THREE.ExtrudeGeometry(gable, { depth: 0.4, bevelEnabled: false }), wallMat(w / 7, 0.4), 0, h - 3, -0.2);
      // door frame and the doors slid back behind the side walls
      add(new THREE.BoxGeometry(w + 0.6, 0.8, 0.8), trim, 0, h - 3.2, 0);
      for (const sx of [-1, 1]) {
        add(new THREE.BoxGeometry(0.8, h - 3, 0.8), trim, sx * (w / 2 - 0.1), (h - 3) / 2, 0);
        add(new THREE.BoxGeometry(10, h - 3.4, 0.25), wallMat(10 / 7, 1), sx * (w / 2 - 5.6), (h - 3.4) / 2, 0.9);
      }
      // inside: a dark interior, a polished floor, roof trusses
      add(flat(w - 0.4, d), floorMat, 0, 0.02, d / 2);
      const backIn = add(new THREE.BoxGeometry(w - 1, h - 0.5, 0.1), dark, 0, h / 2, d - 0.3);
      for (let z = 3; z < d; z += 5) add(new THREE.BoxGeometry(w - 1, 0.5, 0.3), trim, 0, h - 0.6, z);
      // the name, and the hangar's number
      const [nc, ng] = canvas(1024, 160);
      ng.clearRect(0, 0, 1024, 160);
      ng.fillStyle = '#a3191b';
      ng.font = '900 96px "Arial Black", Arial, sans-serif';
      ng.textAlign = 'center';
      ng.fillText('FERRIS AIRCRAFT', 512, 110);
      const name = new THREE.Mesh(new THREE.PlaneGeometry(26, 4), new THREE.MeshStandardMaterial({ map: tex(nc), transparent: true, roughness: 0.6 }));
      name.position.set(0, h + 0.4, -0.45);
      name.rotation.y = Math.PI;
      gx.add(name);
      const [kc, kg] = canvas(256);
      kg.fillStyle = '#e8e4da'; kg.beginPath(); kg.arc(128, 128, 120, 0, 7); kg.fill();
      kg.fillStyle = '#23262b'; kg.font = '900 170px Arial, sans-serif'; kg.textAlign = 'center'; kg.fillText(H.n, 128, 188);
      const num = new THREE.Mesh(new THREE.CircleGeometry(1.8, 40), new THREE.MeshStandardMaterial({ map: tex(kc), roughness: 0.6 }));
      num.position.set(w / 2 - 4, h - 1.6, -0.45);
      num.rotation.y = Math.PI;
      gx.add(num);
      // a dark dado round the foot, a red stripe above it, a band of clerestory glass under the eaves
      const band = (y, hh, mat, out = 0.06) => {
        add(new THREE.BoxGeometry(w + out * 2, hh, 0.08), mat, 0, y, d + 0.24);
        for (const sx of [-1, 1]) add(new THREE.BoxGeometry(0.08, hh, d + out * 2), mat, sx * (w / 2 + 0.24), y, d / 2);
      };
      band(0.7, 1.4, new THREE.MeshStandardMaterial({ color: 0x3b4450, roughness: 0.7, metalness: 0.3 }));
      band(1.55, 0.3, new THREE.MeshStandardMaterial({ color: 0xa3191b, roughness: 0.5 }));
      band(h - 1.4, 1.1, new THREE.MeshStandardMaterial({ color: 0x2a3640, metalness: 0.8, roughness: 0.12 }));
      for (const sx of [-1, 1]) add(new THREE.BoxGeometry(0.5, 0.5, d + 1.2), trim, sx * (w / 2 + 0.1), h + 0.15, d / 2); // eaves
      for (const sx of [-1, 1]) for (const z of [2, d - 2]) add(new THREE.CylinderGeometry(0.09, 0.09, h, 8), trim, sx * (w / 2 + 0.32), h / 2, z); // downpipes
      // colliders: walls only (walk in under the open front)
      this.physics.fixedBox({ x: H.x, y: h / 2, z: z0 + d }, { x: w / 2, y: h / 2, z: 0.3 });
      for (const sx of [-1, 1]) this.physics.fixedBox({ x: H.x + sx * w / 2, y: h / 2, z: z0 + d / 2 }, { x: 0.3, y: h / 2, z: d / 2 });
      if (H.n === '2') {
        // a second airframe inside, its canopy off, under work lights
        const shell = prop('prototype');
        shell.position.set(-6, 0, d / 2 + 2);
        shell.rotation.y = Math.PI / 2 + 0.3;
        for (const m of meshes(shell, (n) => /Cabin_Glass/.test(n))) m.visible = false;
        gx.add(shell);
        for (const x of [-14, 0, 14]) {
          const lamp = new THREE.Object3D();
          lamp.position.set(x, h - 2, d / 2);
          gx.add(lamp);
          this.lamps.add(lamp, { color: 0xfff0d8, power: 30, reach: 26 });
          add(new THREE.BoxGeometry(1.4, 0.15, 0.6), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 2.1, 1.9) }), x, h - 1.2, d / 2);
        }
        // tool chests, drums, the forklift, a work stand at the cockpit
        const place = (name, x, z, r) => { const o = prop(name); o.position.set(x, 0, z); o.rotation.y = r; gx.add(o); this.smash.add(o, LOOSE[name]); return o; };
        place('toolbox', 8, 6, 0.3);
        place('toolbox', 11, 9.5, -0.2 + Math.PI);
        place('drums', -19, 25, 0.6);
        place('forklift', 15, 22, -2.2);
        place('stand', 0.5, d / 2 - 1.2, 0.3);
        place('toolbox', -16, 27.5, Math.PI + 0.1);
        place('drums', 21, 26, -0.4);
        // its back wall lit (the corrugated sheet), and along its foot the shop office: plaster, a
        // band of lit windows, a door, its roof railed as a mezzanine
        backIn.material = pbrMaterial('corrugated_iron_02', { repeat: [(w / 7) * 5, h / 1.4], tint: new THREE.Color(1.35, 1.32, 1.27), metalness: 0.35, roughness: 0.9 });
        const plaster = pbrMaterial('white_plaster_02', { repeat: [5, 1], tint: new THREE.Color(1.1, 1.06, 1.0) });
        const OW = 22, OD = 4.4, OH = 3.4, ox = 6, oz = d - 0.35 - OD / 2;
        add(new THREE.BoxGeometry(OW, OH, OD), plaster, ox, OH / 2, oz);
        add(new THREE.BoxGeometry(OW + 0.3, 0.25, OD + 0.3), trim, ox, OH + 0.12, oz);
        const win = new THREE.MeshStandardMaterial({ color: 0x1d2a30, emissive: 0xffd9a0, emissiveIntensity: 0.42, roughness: 0.35, metalness: 0.2 });
        for (let i = 0; i < 6; i++) add(new THREE.BoxGeometry(2.6, 1.25, 0.06), win, ox - OW / 2 + 2.2 + i * 3.1, 1.9, oz - OD / 2 - 0.02).castShadow = false;
        add(new THREE.BoxGeometry(1.05, 2.2, 0.06), new THREE.MeshStandardMaterial({ color: 0x5a6068, roughness: 0.6, metalness: 0.4 }), ox + OW / 2 - 1.3, 1.1, oz - OD / 2 - 0.03);
        for (let x = ox - OW / 2; x <= ox + OW / 2 + 0.01; x += 1.1) add(new THREE.BoxGeometry(0.05, 1.0, 0.05), trim, x, OH + 0.75, oz - OD / 2 + 0.1);
        add(new THREE.BoxGeometry(OW, 0.06, 0.08), trim, ox, OH + 1.25, oz - OD / 2 + 0.1);
        this.physics.fixedBox({ x: H.x + ox, y: OH / 2, z: z0 + oz }, { x: OW / 2, y: OH / 2, z: OD / 2 });
        // the floor's safety lines round the airframe's bay, and the back wall: the company's sign
        // and the flag (Hangar Two is where Carol's people work; Part Six spends a scene in it)
        const paint = new THREE.MeshStandardMaterial({ color: 0xd8b23a, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
        for (const [w, dd, x, z] of [[30, 0.18, -6, 9.5], [30, 0.18, -6, 26.5], [0.18, 17, -21, 18], [0.18, 17, 9, 18]]) add(new THREE.PlaneGeometry(w, dd).rotateX(-Math.PI / 2), paint, x, 0.03, z).castShadow = false;
        const [sc, sg] = canvas(2048, 384);
        sg.fillStyle = '#e9e5dc'; sg.fillRect(0, 0, 2048, 384);
        sg.fillStyle = '#a3191b'; sg.fillRect(0, 300, 2048, 34);
        sg.fillStyle = '#23262b'; sg.font = '900 170px "Arial Black", Arial, sans-serif'; sg.textAlign = 'center'; sg.fillText('FERRIS AIRCRAFT', 1024, 190);
        sg.font = '700 64px Arial, sans-serif'; sg.fillText('TEST  &  DEVELOPMENT  ·  HANGAR TWO', 1024, 272);
        const sign = add(new THREE.PlaneGeometry(20, 3.75), new THREE.MeshStandardMaterial({ map: tex(sc), roughness: 0.7 }), 4, 9.2, d - 0.38);
        sign.rotation.y = Math.PI;
        const [fc, fg] = canvas(760, 400);
        for (let i = 0; i < 13; i++) { fg.fillStyle = i % 2 ? '#f2efe8' : '#b22234'; fg.fillRect(0, (i * 400) / 13, 760, 400 / 13 + 1); }
        fg.fillStyle = '#3c3b6e'; fg.fillRect(0, 0, 304, (400 * 7) / 13);
        fg.fillStyle = '#f2efe8';
        for (let r = 0; r < 9; r++) for (let c = 0; c < (r % 2 ? 5 : 6); c++) { fg.beginPath(); fg.arc(25 + c * 50 + (r % 2 ? 25 : 0), 18 + r * 22.5, 6, 0, 7); fg.fill(); }
        const flag = add(new THREE.PlaneGeometry(7.6, 4), new THREE.MeshStandardMaterial({ map: tex(fc), roughness: 0.9 }), -17, 9.2, d - 0.38);
        flag.rotation.y = Math.PI;
        for (const m of [sign, flag]) m.castShadow = false;
      }
    }
  }

  buildTower() {
    const s = this.scene, g = new THREE.Group();
    g.position.set(-128, 0, -16);
    s.add(g);
    const concrete = pbrMaterial('white_plaster_02', { repeat: [4, 8], tint: new THREE.Color(1.25, 1.18, 1.08) });
    const glass = new THREE.MeshStandardMaterial({ color: 0x2a3a46, metalness: 0.9, roughness: 0.08 });
    const add = (geo, mat, y) => { const m = new THREE.Mesh(geo, mat); m.position.y = y; m.castShadow = m.receiveShadow = true; g.add(m); return m; };
    add(new THREE.BoxGeometry(9, 4, 9), concrete, 2);
    add(new THREE.CylinderGeometry(2.4, 2.8, 22, 8), concrete, 13);
    add(new THREE.CylinderGeometry(5.2, 4.2, 1.2, 8), concrete, 24.4);
    add(new THREE.CylinderGeometry(5.0, 4.4, 3.4, 8, 1, true), glass, 26.6);
    add(new THREE.CylinderGeometry(5.6, 5.6, 0.6, 8), concrete, 28.6);
    add(new THREE.CylinderGeometry(0.08, 0.08, 6, 6), new THREE.MeshStandardMaterial({ color: 0x777777 }), 31.9);
    const beacon = add(new THREE.SphereGeometry(0.3, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 0.4, 0.2) }), 35);
    this.beacon = beacon;
    this.physics.fixedBox({ x: -128, y: 13, z: -16 }, { x: 4.5, y: 13, z: 4.5 });
  }

  // (with the city's kit loaded, the offices are a building to walk into: city/Office.js)
  buildOffice() {
    if (this.blockOn) { this.office = buildFerrisOffice(this); return; }
    const s = this.scene, g = new THREE.Group();
    g.position.set(98, 0, 62);
    s.add(g);
    const wall = pbrMaterial('white_plaster_02', { repeat: [10, 3], tint: new THREE.Color(1.3, 1.25, 1.15) });
    const glass = new THREE.MeshStandardMaterial({ color: 0x31414c, metalness: 0.85, roughness: 0.1 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(34, 8, 18), wall);
    body.position.y = 4;
    body.castShadow = body.receiveShadow = true;
    g.add(body);
    for (const y of [2.2, 6.0]) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(32, 1.8, 18.2), glass);
      band.position.y = y;
      g.add(band);
    }
    const [nc, ng] = canvas(1024, 160);
    ng.fillStyle = '#a3191b'; ng.font = '900 110px "Arial Black", Arial, sans-serif'; ng.textAlign = 'center'; ng.fillText('FERRIS', 512, 120);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(14, 2.2), new THREE.MeshStandardMaterial({ map: tex(nc), transparent: true }));
    sign.position.set(0, 8.9, -9.2);
    sign.rotation.y = Math.PI;
    g.add(sign);
    this.physics.fixedBox({ x: 98, y: 4, z: 62 }, { x: 17, y: 4, z: 9 });
  }

  // The access road south to the highway, the gate and its sign, power poles; the road ends at
  // Hal's building far down (out of sight from the field).
  buildRoad() {
    const s = this.scene;
    const [c, g] = canvas(128, 1024);
    g.fillStyle = '#4d4a46'; g.fillRect(0, 0, 128, 1024);
    for (let i = 0; i < 1500; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '255,255,255' : '0,0,0'},${rnd() * 0.06})`; g.fillRect(rnd() * 128, rnd() * 1024, 2 + rnd() * 4, 2 + rnd() * 8); }
    g.fillStyle = '#d9b23e'; for (let y = 0; y < 1024; y += 64) g.fillRect(61, y, 6, 34);
    g.fillStyle = '#dcd8cc'; g.fillRect(4, 0, 3, 1024); g.fillRect(121, 0, 3, 1024);
    const roadTex = tex(c);
    roadTex.wrapT = THREE.RepeatWrapping;
    const len = LOT.z - 14 - 80; // to the north edge of the apartment lot
    roadTex.repeat.set(1, len / 40);
    const roadMat = wearRoad(pbrMaterial('asphalt_02', { map: roadTex, detailRepeat: [2.7, len / 3] }), 6); // (worn in tyre tracks: city/Ground.js)
    // with the city: from the field to the bay's bridge, and Hal's street (ROAD_CUT); the bridge and the boulevard
    // between are the city's. (Each piece's texture lies as the one road's did, so the dashes run on.)
    const spans = this.cityOn ? [[80, ROAD_CUT.bridgeSouth], [ROAD_CUT.halsStreet, LOT.z - 14]] : [[80, LOT.z - 14]];
    for (const [z0, z1] of spans) {
      const g2 = flat(8, z1 - z0), uv = g2.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - (z0 - 80 + (1 - uv.getY(i)) * (z1 - z0)) / len);
      const road = new THREE.Mesh(g2, roadMat);
      road.position.set(6, 0.012, (z0 + z1) / 2);
      road.receiveShadow = true;
      road.name = 'road';
      s.add(road);
    }
    // power poles down the east side
    const pole = new THREE.MeshStandardMaterial({ color: 0x5a4636, roughness: 0.95 });
    const poleGeo = new THREE.CylinderGeometry(0.13, 0.17, 10, 6).translate(0, 5, 0), armGeo = new THREE.BoxGeometry(2.2, 0.14, 0.14);
    const n = Math.floor(len / 55);
    const poles = new THREE.InstancedMesh(poleGeo, pole, n), arms = new THREE.InstancedMesh(armGeo, pole, n);
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < n; i++) {
      const z = 130 + i * 55;
      if (this.blockOn && z > LOT.z + SOUTH_END && z < LOT.z - 20) { m4.makeScale(0, 0, 0); poles.setMatrixAt(i, m4); arms.setMatrixAt(i, m4); continue; } // (the block's pavement: its poles are in the alleys)
      if (this.cityOn && z > ROAD_CUT.bridgeSouth - 30 && z < LOT.z - 20) { m4.makeScale(0, 0, 0); poles.setMatrixAt(i, m4); arms.setMatrixAt(i, m4); continue; } // (the bridge, and the city's street lamps)
      m4.makeTranslation(13, 0, z); poles.setMatrixAt(i, m4); m4.makeTranslation(13, 9.4, z); arms.setMatrixAt(i, m4); this.physics.fixedBox({ x: 13, y: 5, z }, { x: 0.15, y: 5, z: 0.15 });
    }
    poles.castShadow = true;
    s.add(poles, arms);
    // the gate: a guard booth with its barrier raised, the company's sign on a low wall
    const booth = prop('booth');
    booth.position.copy(GATE).add(V(-6.9, 0, 0.5));
    s.add(booth);
    this.physics.fixedBox({ x: booth.position.x - 1, y: 1.3, z: booth.position.z }, { x: 1.6, y: 1.3, z: 1.6 });
    const white = new THREE.MeshStandardMaterial({ color: 0xe9e4d8, roughness: 0.7 });
    const [sc, sg] = canvas(1024, 256);
    sg.fillStyle = '#ece7dc'; sg.fillRect(0, 0, 1024, 256);
    sg.fillStyle = '#a3191b'; sg.font = '900 112px "Arial Black", Arial, sans-serif'; sg.textAlign = 'center'; sg.fillText('FERRIS AIRCRAFT', 512, 140);
    sg.fillStyle = '#3a3c40'; sg.font = '600 40px Arial, sans-serif'; sg.fillText('EST. 1947  ·  AUTHORIZED PERSONNEL ONLY', 512, 210);
    const wall = new THREE.Mesh(new THREE.BoxGeometry(10, 2, 0.6), white);
    wall.position.set(GATE.x - 16, 1, GATE.z + 6);
    wall.rotation.y = -0.4;
    wall.castShadow = true;
    s.add(wall);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 2.2), new THREE.MeshStandardMaterial({ map: tex(sc), roughness: 0.7 }));
    face.position.set(0, 0.1, 0.31);
    wall.add(face);
    // a chain-link fence along the field's south side, with the gate in it
    // the wire: a diamond mesh, cut out (it fades to a haze where it's finer than a pixel)
    const [wc, wg] = canvas(64);
    wg.clearRect(0, 0, 64, 64);
    wg.strokeStyle = 'rgba(170,174,178,1)';
    wg.lineWidth = 3;
    wg.beginPath(); wg.moveTo(0, 32); wg.lineTo(32, 0); wg.lineTo(64, 32); wg.lineTo(32, 64); wg.closePath(); wg.stroke();
    const wire = tex(wc);
    wire.wrapS = wire.wrapT = THREE.RepeatWrapping;
    for (const [x0, x1] of [[-170, GATE.x - 8], [GATE.x + 6, 170]]) {
      // (alpha to coverage: the wire's cut-out edges are smoothed by the MSAA instead of crawling)
      const mat = new THREE.MeshStandardMaterial({ map: wire.clone(), metalness: 0.6, roughness: 0.45, alphaTest: 0.25, alphaToCoverage: true, side: THREE.DoubleSide });
      mat.map.repeat.set((x1 - x0) / 0.12, 2.2 / 0.12);
      mat.map.needsUpdate = true;
      const f = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, 2.2), mat);
      f.position.set((x0 + x1) / 2, 1.1, GATE.z - 4);
      s.add(f);
    }
    const postGeo = new THREE.CylinderGeometry(0.04, 0.04, 2.3, 6);
    const posts = new THREE.InstancedMesh(postGeo, new THREE.MeshStandardMaterial({ color: 0x8b8e92, metalness: 0.6 }), 120);
    let k = 0;
    for (let x = -170; x <= 170 && k < 120; x += 3) { if (x > GATE.x - 8 && x < GATE.x + 6) continue; m4.makeTranslation(x, 1.15, GATE.z - 4); posts.setMatrixAt(k++, m4); }
    posts.count = k;
    s.add(posts);
  }

  buildMesas() {
    const s = this.scene;
    const mat = new THREE.MeshStandardMaterial({ color: 0xa8775a, roughness: 1, flatShading: true });
    // on the horizon all round, never near the field or the road
    for (let i = 0, made = 0; i < 200 && made < 26; i++) {
      const a = rnd() * Math.PI * 2, r = 1100 + rnd() * 900;
      const x = Math.cos(a) * r, z = Math.sin(a) * r + 1200;
      if (Math.hypot(x, z) < 1000 || (Math.abs(x - 6) < 500 && z > -200 && z < LOT.z + 300)) continue;
      made++;
      const top = 40 + rnd() * 120, h = 40 + rnd() * 110;
      const geo = new THREE.CylinderGeometry(top, top * (1.4 + rnd() * 0.6), h, 9, 3);
      const p = geo.attributes.position;
      for (let j = 0; j < p.count; j++) p.setXYZ(j, p.getX(j) * (0.85 + rnd() * 0.3), p.getY(j), p.getZ(j) * (0.85 + rnd() * 0.3));
      geo.computeVertexNormals();
      // (none standing in the water or on its shore: its numbers drawn all the same, so the scene's sequence is as it was)
      if (sdfAt(x, z - LOT.z) < top * 2 + 60) continue;
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, h / 2 - 2, z);
      s.add(m);
      (this.mesas ??= []).push({ x, z, r: top * 1.15, h: h - 2 });
    }
  }

  // Around the prototype: the access stand at the cockpit, the tug at its nose, the fuel truck, a
  // tool chest and cones; it was ready to fly at nine.
  buildApronProps() {
    const s = this.scene, J = JET_SPOT;
    const place = (name, x, z, r, solid = true) => {
      const o = prop(name);
      o.position.set(J.x + x, 0, J.z + z);
      o.rotation.y = r;
      s.add(o);
      if (solid) this.smash.add(o, LOOSE[name]);
      return o;
    };
    // (the jet's nose is east, +x; its right side, the one Carol stands on, is south, +z)
    place('stand', 4.4, 2.3, Math.PI);
    place('tug', 12.6, 0, -Math.PI / 2);
    place('fueltruck', -12, 12.5, 0.35 - Math.PI / 2);
    place('toolbox', 1.5, 4.4, 0.2);
    place('cones', -16, -14, 0.5);
    // cones at the wingtips and the tail: one cone out of the pack, moved to stand at its origin
    const pack = prop('cones');
    pack.updateMatrixWorld(true);
    const src = meshes(pack, (n) => /^Traffic_Cone_2_1001/.test(n))[0];
    const cb = boundsIn(pack, [src]), cc = cb.getCenter(V(0, 0, 0));
    const at = new THREE.Matrix4().makeTranslation(-cc.x, -cb.min.y, -cc.z).multiply(src.matrixWorld);
    for (const [x, z, r] of [[-1.5, 7.6, 0.3], [-1.5, -7.6, 1.2], [-10.6, 0, 2.1]]) {
      const cone = new THREE.Mesh(src.geometry, src.material), holder = new THREE.Group();
      cone.castShadow = true;
      cone.matrixAutoUpdate = false;
      cone.matrix.copy(at);
      holder.add(cone);
      holder.position.set(J.x + x, 0, J.z + z);
      holder.rotation.y = r;
      s.add(holder);
      this.smash.add(holder, { mass: 4, stuff: 'plastic', glass: false }); // (one boot sends it skittering)
    }
  }

  // The staff lot behind the hangars: the day shift's cars nose to the hangars, in the painted bays,
  // the mouth of the aisle off the road left clear (Hal drives in that way: Coast.drive).
  buildStaffLot() {
    const cars = [[18, 51, 'negotiator', 0x8f8a80], [24, 51, 'fairheaven', 0xb9b2a1], [30, 51, 'sialia', 0x3b5b74], [45, 51, 'fairheaven_sw', 0x5b6f52],
      [51, 51, 'negotiator', 0x2c2f35], [15, 69, 'fairheaven', 0x7a1f1c], [27, 69, 'fairheaven_sw', 0xc8c2b2], [39, 69, 'sialia', 0xd6d0c0], [57, 69, 'fairheaven', 0x354c66]];
    for (const [x, z, name, paint] of cars) this.park(name, V(x, 0, z), (z < 60 ? Math.PI : 0) + (rnd() - 0.5) * 0.05, paint);
  }

  // The lot in front of Hal's building, where the road from the field ends: the bays, a dumpster, palms, the
  // neighbours' cars. The house itself and its grounds are city/HalsHome.js's, built with Hal's block (Las Palmas, in
  // the town's own Spanish Revival: the downloaded brick block that stood here looked shipped in from somewhere
  // else, the user's "like he teleported somewhere else"); without the block, the old block stands in.
  buildApartmentLot() {
    const s = this.scene, L = LOT, home = this.blockOn;
    const g = new THREE.Group();
    g.position.copy(L);
    s.add(g);
    let block = null;
    if (!home) {
      block = prop('apartment');
      block.position.set(0, 0, 26);
      block.rotation.y = Math.PI;
      g.add(block);
    }
    // asphalt, bays, a dumpster, palms
    const A = home ? HOME_LOT : { x0: -30, x1: 30, z0: -17, z1: 13 };
    const asphalt = new THREE.Mesh(flat(A.x1 - A.x0, A.z1 - A.z0), home
      ? pbrMaterial('asphalt_02', { repeat: [(A.x1 - A.x0) / 3, (A.z1 - A.z0) / 3], tint: new THREE.Color(0.9, 0.88, 0.86) })
      : new THREE.MeshStandardMaterial({ map: noiseTexture({ base: '#4f4c48', spots: 1600, spread: 12, alpha: 0.07, repeat: [8, 4], fine: 0.2 }), roughness: 0.95 }));
    asphalt.position.set((A.x0 + A.x1) / 2, 0.015, (A.z0 + A.z1) / 2);
    asphalt.receiveShadow = true;
    g.add(asphalt);
    const paint = new THREE.MeshBasicMaterial({ color: 0xdcd6c8 });
    for (let x = -18; x <= 18; x += 3.2) { const l = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 5).rotateX(-Math.PI / 2), paint); l.position.set(x, 0.027, 5); g.add(l); }
    const bin = new THREE.Mesh(new RoundedBoxGeometry(2.2, 1.4, 1.4, 2, 0.06), new THREE.MeshStandardMaterial({ color: 0x2f5a3a, roughness: 0.6, metalness: 0.4 }));
    if (home) bin.position.set(HOME_TRASH.x, 0.7, HOME_TRASH.z); else bin.position.set(-24, 0.7, 9); // (in its pen: city/HalsHome.js)
    bin.castShadow = bin.receiveShadow = true;
    g.add(bin);
    const palms = [];
    for (const [x, z, h, r] of home ? [[-29.4, -7.5, 11, 0.4], [33.6, 10.6, 12, 2.2]] : [[-27, -8, 11, 0.4], [26, -6, 12.5, 2.2], [31, 4, 9.5, 4.1]]) {
      const p = prop('palms');
      palms.push(p);
      p.position.set(x, 0, z);
      p.rotation.y = r;
      p.scale.setScalar(h / 10.5);
      g.add(p);
    }
    // (and with Las Palmas, two of the neighbours' nose in at their garages down the lot's east side: city/HalsHome.js)
    for (const [x, name, col, r, z = 4.8] of [[-11.2, 'fairheaven', 0x2b4a6b, 0.04], [8, 'sialia', 0xc9c3b4, -0.03], [14.4, 'negotiator', 0x6d6a5f, 0.02], ...(home ? [[33.1, 'fairheaven_sw', 0x7a6a4e, Math.PI / 2 + 0.03, -15.05], [33.3, 'negotiator', 0x3d4a3a, Math.PI / 2 - 0.04, -8.45]] : [])]) {
      const car = makeCar(name, { paint: col });
      car.position.set(x, 0, z);
      car.rotation.y = r;
      g.add(car);
      this.smash.add(car, { kind: 'car', mass: 1300, shrink: 0.97 });
    }
    // the block, the dumpster and the palms are there to be touched too
    if (block) this.smash.solid(block, { stuff: 'stone', mesh: true });
    this.smash.add(bin, { mass: 420 });
    // (their colliders from their meshes, then the meshes handed to the palm field to draw)
    for (const p of palms) {
      this.smash.solid(p, { stuff: 'wood', mesh: true });
      p.updateMatrixWorld(true);
      this.palms.addPair(p.matrixWorld);
      for (const m of [...p.children]) m.removeFromParent();
    }
    // the lawn in front of the block kerbed in concrete where it meets the asphalt (the polish pass: its grass
    // ran straight into the lot), 15 cm up: Hal steps over it (the controller climbs 25 cm)
    const kerb = pbrMaterial('concrete_pavement', { repeat: [8, 0.1], tint: new THREE.Color(1.05, 1.02, 0.97) });
    for (const [x, z, w, d] of home ? [] : [[0, 13.92, 48.9, 0.2], [-24.42, 25.85, 0.2, 23.9], [24.42, 25.85, 0.2, 23.9]]) {
      const k = new THREE.Mesh(new THREE.BoxGeometry(w, 0.15, d), kerb);
      k.position.set(x, 0.075, z);
      k.castShadow = k.receiveShadow = true;
      g.add(k);
      k.updateWorldMatrix(true, false);
      this.smash.solid(k, { stuff: 'stone', shrink: 1, box: new THREE.Box3(V(-w / 2, -0.075, -d / 2), V(w / 2, 0.075, d / 2)) });
    }
    this.lotCarSpot = L.clone().add(V(-1.6, 0, 4.8)); // nose in, toward the building
    this.physics.fixedGround(120, 0, 12, L.x, L.z); // he walks out to his car here
  }

  // Coast City round the lot: the boulevard out of town (office blocks on both sides, kerbs and
  // pavements, palms and street lamps, a signalled crossing with a cross street, a bus shelter, a
  // billboard), and downtown's towers behind Hal's building. Seen from the car and from the lot.
  buildCity() {
    const s = this.scene, g = new THREE.Group(), B = BOULEVARD;
    g.position.copy(LOT);
    s.add(g);
    const put = (o, x, z, yaw = 0, sc = 1, y = 0) => { o.position.set(x, y, z); o.rotation.y = yaw; o.scale.setScalar(sc); g.add(o); return o; };
    // (what stands along the street can be driven into and knocked down: palms are solid at the
    // trunk, the lamps' and signals' poles snap; their boxes are the pole, not the arm out over the road)
    const trunk = (o) => this.smash.solid(o, { stuff: 'wood', shrink: 1, box: new THREE.Box3(V(-0.28, 0, -0.28), V(0.28, 7, 0.28)) });
    // a palm: its trunk's collider here, the tree drawn by the palm field (city/Palms.js)
    const palm = (kind, x, z, yaw, sc) => { const o = put(new THREE.Object3D(), x, z, yaw, sc); o.updateWorldMatrix(true, false); this.palms.add(kind, o.matrixWorld); trunk(o); };
    const pole = (o, mass, strong) => this.smash.add(o, { kind: 'breaks', mass, strong, shrink: 1, glass: false, box: new THREE.Box3(V(-0.14, 0, -0.14), V(0.14, 6.5, 0.14)) });
    const len = B.z0 - B.z1;
    // pavements, kerbs, the cross street
    const pave = (x0, x1, z0, z1) => {
      const m = new THREE.Mesh(flat(x1 - x0, z0 - z1), pbrMaterial('concrete_floor_02', { repeat: [(x1 - x0) / 3, (z0 - z1) / 3], tint: new THREE.Color(1.12, 1.08, 1.03) }));
      m.position.set((x0 + x1) / 2, 0.14, (z0 + z1) / 2);
      m.receiveShadow = true;
      g.add(m);
    };
    // the stretch from the lot to the crossing is Hal's block's (city/HalsBlock.js), and the next one
    // south of it to z -404, the old boulevard going on from there
    const own = this.blockOn, south = own, from = south ? SOUTH_END : B.cross - 8;
    for (const [x0, x1] of [[B.x0 - 5.5, B.x0], [B.x1, B.x1 + 5.5]]) {
      if (!own) pave(x0, x1, B.z0, B.cross + 8);
      pave(x0, x1, from, B.z1);
    }
    const kerbMat = new THREE.MeshStandardMaterial({ color: 0xb9b4aa, roughness: 0.85 });
    const spans = own ? [[from, B.z1]] : [[B.z0, B.cross + 8], [B.cross - 8, B.z1]];
    for (const x of [B.x0, B.x1]) for (const [z0, z1] of spans) {
      const k = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.15, z0 - z1), kerbMat);
      k.position.set(x, 0.075, (z0 + z1) / 2);
      g.add(k);
    }
    // the pavements are solid (a car mounts the kerb with a bump; Hal walks on them), 14 cm up
    for (const [x0, x1] of [[B.x0 - 5.5, B.x0], [B.x1, B.x1 + 5.5]]) for (const [z0, z1] of spans) {
      this.physics.fixedBox({ x: LOT.x + (x0 + x1) / 2, y: 0.07, z: LOT.z + (z0 + z1) / 2 }, { x: (x1 - x0) / 2, y: 0.07, z: (z0 - z1) / 2 });
    }
    if (!this.cityOn) { // (the city's ground paints its streets: city/Ground.js)
      const cross = new THREE.Mesh(flat(320, 12), pbrMaterial('asphalt_02', { repeat: [60, 2.2] }));
      cross.position.set(6, 0.02, B.cross); // over the boulevard (it was 1 mm under it, and fought it)
      cross.receiveShadow = true;
      g.add(cross);
    }
    const ground = new THREE.Mesh(flat(420, len + 520), pbrMaterial('asphalt_02', { repeat: [70, 160], tint: new THREE.Color(0.85, 0.83, 0.8) }));
    if (this.cityOn) { // only south of the city's edge: the road out to the field
      ground.material.onBeforeCompile = (sh) => {
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vOz;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvOz = (modelMatrix * vec4(transformed, 1.0)).z;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vOz;').replace('#include <map_fragment>', `if (vOz > ${LOT.z + CITY.z0 - 8}.0) discard;\n#include <map_fragment>`);
      };
      ground.material.customProgramCacheKey = () => 'boulevardSouth';
    }
    ground.position.set(6, 0, (B.z0 + B.z1) / 2 + 120);
    ground.receiveShadow = true;
    if (!this.cityOn || (B.z0 + B.z1) / 2 + 120 - (len + 520) / 2 < CITY.z0 - 8) g.add(ground); // (with the city's ground reaching the bay it's all the city's)
    // the blocks: fronts to the street, a few metres of plaza between them
    const blocks = ['office5', 'office2', 'office4', 'office1', 'office6', 'office5', 'office4', 'office2', 'office1', 'office3'];
    for (const side of [-1, 1]) {
      let z = own ? from - 1 : B.z0 - 6, i = side > 0 ? 3 : 0;
      while (z > B.z1 + 20) {
        const name = blocks[i++ % blocks.length], o = prop(name);
        const b = new THREE.Box3().setFromObject(o), w = b.max.x - b.min.x, dep = b.max.z - b.min.z;
        if (z - w < B.cross + 9 && z > B.cross - 9) { z = B.cross - 9; continue; } // leave the crossing clear
        const x = side < 0 ? B.x0 - 5.5 - dep / 2 - 1 : B.x1 + 5.5 + dep / 2 + 1;
        this.smash.solid(put(o, x, z - w / 2, side < 0 ? Math.PI / 2 : -Math.PI / 2), { stuff: 'stone', mesh: true });
        z -= w + 4 + rnd() * 8;
      }
    }
    // the blocks round the lot, so it sits in town and not at the edge of the desert (the city's own, streamed, when it's on)
    if (!this.cityOn) for (const [name, x, z, r] of [['office2', -78, 10, Math.PI / 2], ['office5', -70, -50, Math.PI / 2], ['office4', -76, 70, Math.PI / 2], ['office6', 92, 30, -Math.PI / 2], ['office5', 66, -48, -Math.PI / 2], ['office1', 70, 96, -Math.PI / 2], ['office4', -20, 86, Math.PI], ['office2', 40, 70, Math.PI]]) this.smash.solid(put(prop(name), x, z, r), { stuff: 'stone', mesh: true });
    // downtown, behind Hal's building: the towers through the haze
    if (!this.cityOn) for (const [name, x, z, sc, r] of [['office3', -120, 190, 2.3, 0.3], ['office1', -40, 260, 2.0, -0.2], ['office3', 70, 230, 1.9, 1.2], ['office4', 150, 170, 1.7, 0.5], ['office6', -210, 120, 1.2, 0.9]]) this.smash.solid(put(prop(name), x, z, r, sc), { stuff: 'stone', mesh: true });
    // street furniture: palms in the verge, lamps at the kerb, hydrants, bins
    for (let z = B.z0 - 10, n = 0; z > B.z1 + 10; z -= 18, n++) {
      if (Math.abs(z - B.cross) < 12 || (own && z > from)) continue;
      for (const side of [-1, 1]) {
        const xk = side < 0 ? B.x0 - 0.9 : B.x1 + 0.9;
        if (n % 2 === 0) {
          // the palms model is two trees 3.5 m apart: stood one by one on their trunks along the kerb
          // (as a pair, turned at random, one could land out on the road in the car's way)
          const yaw = rnd() * 6, sc = 0.62 + rnd() * 0.12;
          palm(0, xk - side * 0.6, z + side * 4 + 1.8, yaw, sc);
          palm(1, xk - side * 0.6, z + side * 4 - 1.8, yaw + 2.1, sc * 0.95);
        }
        else pole(put(piece('cityprops', KIT.lamp, { root: true }), xk, z, side < 0 ? 0 : Math.PI, 1, 0.14), 45, 14);
        if (n % 5 === 2) this.smash.add(put(piece('cityprops', rnd() < 0.5 ? KIT.bin : KIT.can, { root: true }), xk + side * 3.6, z + 2, 0, 1, 0.14), { mass: 18, stuff: 'plastic' }); // on the pavement, back from the kerb
        if (n % 7 === 3) {
          const hx = xk + side * 0.1, hz = z - 3;
          this.smash.add(put(piece('cityprops', KIT.hydrant, { root: true }), hx, hz, 0, 1, 0.14), { kind: 'breaks', mass: 70, strong: 12, glass: false, onBreak: (item, at, dir, k, smash) => smash.geyser(V(LOT.x + hx, 0.3, LOT.z + hz)) });
        }
      }
    }
    // the crossing: signals on the corners, a sign, a car waiting on the cross street
    // (the block's kerbs are out at the parking lanes: its corners' signals stand there)
    const xw = own ? -1.0 : B.x0 - 1, xe = own ? 13.0 : B.x1 + 1;
    // (and the south corners', once the block over the crossing is built)
    const sw = south ? -1.0 : B.x0 - 1, se = south ? 13.0 : B.x1 + 1, sy = south ? 0.14 : 0;
    for (const [x, z, yaw, y] of [[xw, B.cross + 7, 0, own ? 0.14 : 0], [se, B.cross - 7, Math.PI, sy]]) pole(put(piece('cityprops', KIT.mast, { root: true }), x, z, yaw, 1, y), 160, 30);
    for (const [x, z, yaw, y] of [[xe, B.cross + 7, -Math.PI / 2, own ? 0.14 : 0], [sw, B.cross - 7, Math.PI / 2, sy]]) pole(put(piece('cityprops', KIT.signal, { root: true }), x, z, yaw, 1, y), 60, 16);
    this.smash.add(put(piece('cityprops', KIT.sign, { root: true }), own ? 13.4 : B.x1 + 1.4, B.cross + 8.5, 0.4, 1, 0.14), { kind: 'breaks', mass: 35, strong: 9, glass: false });
    this.smash.add(put(makeCar('negotiator', { paint: 0x6b6f72, dust: 0.25 }), 24, B.cross + 2.2, -Math.PI / 2), { kind: 'car', mass: 1300, shrink: 0.97 });
    this.smash.add(put(makeCar('fairheaven', { paint: 0x8e8a7c, dust: 0.25 }), -30, B.cross - 2.2, Math.PI / 2), { kind: 'car', mass: 1300, shrink: 0.97 });
    if (!own) { // (the block has its own bus stop, and the billboard is up on the taqueria's roof)
      this.smash.add(put(prop('busstop'), B.x1 + 3.2, -120, -Math.PI / 2, 1, 0.14), { kind: 'breaks', mass: 380, strong: 30 });
      const bb = put(prop('billboard'), -26, -60, 0.6);
      bb.scale.setScalar(1.3);
      this.smash.solid(bb, { stuff: 'metal' });
    }
  }

  // whether a point is inside a room he can walk into (the block's shops, the offices): no rain there
  indoors(at) { return !!(this.block?.indoors(at) || this.office?.indoors(at)); }

  // Boxes round a placed model's parts (those whose names pass `test`), so Hal walks round its
  // fuselage and under its wings rather than through them.
  solid(obj, test) {
    const parts = meshes(obj, (n) => test.test(n));
    const groups = new Map(), bodies = [];
    for (const m of parts) { const k = m.name.replace(/[-_]FACES.*$|_\d+$/, ''); (groups.get(k) ?? groups.set(k, []).get(k)).push(m); }
    for (const list of groups.values()) {
      const b = boundsIn(this.scene, list);
      if (b.max.y - b.min.y < 0.05 && b.max.y > 2.2) continue; // thin and overhead: walk under it
      const c = b.getCenter(V(0, 0, 0)), h = b.getSize(V(0, 0, 0)).multiplyScalar(0.5);
      bodies.push(this.physics.fixedBox({ x: c.x, y: c.y, z: c.z }, { x: Math.max(h.x, 0.05), y: Math.max(h.y, 0.05), z: Math.max(h.z, 0.05) }));
    }
    return bodies; // (axis-aligned boxes: right for a model standing square to the world's axes)
  }

  // ------------------------------------------------------------------------------------- the test
  // The prototype leaves the apron (Part Three's afternoon): its boxes come out of the world and it
  // hangs from a pivot at its middle (`jetRig`, nose along the pivot's +Z), so it can roll down the
  // runway, climb, and fall; its gear folds away and comes back down; the nozzles' points (in the
  // pivot's frame) are where the smoke streams from.
  freeJet() {
    for (const b of this.jetBodies) this.physics.world.removeRigidBody(b);
    this.jetBodies = [];
    if (this.jetRig) return this.jetRig;
    const jet = this.jet, rig = (this.jetRig = new THREE.Group());
    jet.rotation.set(0, 0, 0);
    jet.position.set(0, 0, 0);
    jet.updateMatrixWorld(true);
    const all = boundsIn(jet, meshes(jet, () => true)), hc = (all.min.y + all.max.y) / 2;
    jet.position.y = -hc;
    rig.userData.hc = hc;
    rig.add(jet);
    this.scene.add(rig);
    rig.position.copy(JET_SPOT).setY(hc);
    rig.rotation.y = Math.PI / 2;
    const nozzle = (side) => boundsIn(jet, meshes(jet, (n) => new RegExp(`^${side}_Nozzle`).test(n))).getCenter(V(0, 0, 0)).add(V(0, -hc, 0));
    rig.userData.nozzles = { L: nozzle('Left'), R: nozzle('Right') };
    // its belly with the gear up: what sits in the hand that catches it
    rig.userData.belly = hc - boundsIn(jet, meshes(jet, (n) => /^(Fuselage|Left_Wing|Right_Wing|Left_Intake|Right_Intake)/.test(n))).min.y;
    rig.userData.gear = meshes(jet, (n) => /Wheel|Gear_(Pnevmatic|Porshen|Cylinder|Holder|Disk|Door)|MGear_Door_Shtok|Nose_Gear_Door|Rocket_Bay_Door/.test(n));
    rig.userData.canopy = meshes(jet, (n) => /^Cabin_Glass/.test(n));
    // the canopy tinted gold, as the real thing's is: the pilot's a voice on the radio
    for (const m of rig.userData.canopy) m.material = Object.assign(m.material.clone(), { map: null, alphaMap: null, color: new THREE.Color(0.55, 0.42, 0.16), metalness: 0.9, roughness: 0.14, opacity: 0.97, transparent: true, envMapIntensity: 1 });
    return rig;
  }
  gear(down) { for (const m of this.jetRig?.userData.gear ?? []) m.visible = down; }
  // Back on its wheels at `at`, nose along `yaw`, solid again.
  parkJet(at, yaw) {
    const rig = this.freeJet();
    rig.position.set(at.x, rig.userData.hc, at.z);
    rig.quaternion.setFromAxisAngle(_up, yaw);
    this.gear(true);
    rig.updateMatrixWorld(true);
    // the boxes are axis-aligned: parked square to the field (yaw a multiple of 90°) they fit
    this.jetBodies = this.solid(this.jet, JET_PARTS);
  }

  // ------------------------------------------------------------------------------------- dusk
  // The evening light (Part Three's last scene): the sky's dusk preset, the sun low in the west and
  // amber, the shade bluer, the haze warm.
  dusk() {
    const s = this.scene;
    this.sky.removeFromParent();
    this.sky = createSky('dusk', 1500);
    s.add(this.sky);
    this.sun.color.set(0xffb27a);
    this.sun.intensity = 1.9;
    this.hemi.color.set(0x76849f);
    this.hemi.groundColor.set(0x6a4a38);
    this.hemi.intensity = 0.58;
    s.fog.color.set(0xc49a86);
    this.fogBase.copy(s.fog.color);
    s.fog.density = 0.00055;
    s.userData.exposure = 0.95;
    s.environmentIntensity = 0.85;
    s.userData.grade = { sat: 1.06, contrast: 1.06 };
  }

  // Night over the valley and the town (free roam): the night sky, the moon for the key light, the
  // town's windows, signs, neon and street lamps on (city/HalsBlock.js)
  night() {
    const s = this.scene;
    this.sky.removeFromParent();
    this.sky = createSky('night', 1500);
    s.add(this.sky);
    this.sun.color.set(0x9fb2d8);
    this.sun.intensity = 0.36;
    this.hemi.color.set(0x5a6c9c);
    this.hemi.groundColor.set(0x2a282e);
    this.hemi.intensity = 0.62;
    s.fog.color.set(0x121722);
    this.fogBase.copy(s.fog.color);
    s.fog.density = 0.0009;
    s.userData.exposure = 1.0;
    s.environmentIntensity = 1.6;
    s.userData.grade = { sat: 0.92, contrast: 1.06 };
    this.isNight = true;
    this.block?.setNight(1);
  }

  // Back to the day the scene was built with (free roam, sleeping through the night)
  day() {
    const s = this.scene;
    this.sky.removeFromParent();
    this.sky = createSky('desert', 1500);
    s.add(this.sky);
    this.sun.color.set(0xfff0d6);
    this.sun.intensity = 2.9;
    this.hemi.color.set(0x6b8fb5);
    this.hemi.groundColor.set(0x8c7458);
    this.hemi.intensity = 0.65;
    s.fog.color.set(0xd9d6cc);
    this.fogBase.copy(s.fog.color);
    s.fog.density = 0.00042;
    s.userData.exposure = 0.82;
    s.environmentIntensity = 0.85;
    s.userData.grade = { sat: 1.08, contrast: 1.06 };
    this.isNight = false;
    this.block?.setNight(0);
  }

  // First light (Part Six): the sun just over the mesas in the east, the field still grey and cool.
  dawn() {
    const s = this.scene;
    this.sky.removeFromParent();
    this.sky = createSky('dawn', 1500);
    s.add(this.sky);
    this.sun.color.set(0xffbc86);
    this.sun.intensity = 1.7;
    this.hemi.color.set(0x7f8fb8);
    this.hemi.groundColor.set(0x5e4a40);
    this.hemi.intensity = 0.56;
    s.fog.color.set(0xbba4a0);
    this.fogBase.copy(s.fog.color);
    s.fog.density = 0.0006;
    s.userData.exposure = 0.95;
    s.environmentIntensity = 0.65;
    s.userData.grade = { sat: 1.04, contrast: 1.04 };
  }

  // The memorial park on the edge of Coast City where Martin Jordan is buried (built when first
  // needed; the downloaded models in CEMETERY_PROPS): a lawn in the desert behind an iron fence, its
  // gate onto a drive from the road, rows of headstones, cypresses, his stone by a bench. Walkable.
  cemetery() {
    if (this.cem) return this.cem;
    groundU.uCemetery.value = 1; // (the city's ground leaves the lawn and the drive to it: city/Ground.js)
    const s = this.scene, C = CEMETERY, g = (this.cem = new THREE.Group()), before = new Set(s.children);
    g.position.copy(C);
    s.add(g);
    const W = 64, D = 52; // the lawn: x -32..32, z -26..26 in the park's frame; the gate on the west side
    const lawn = new THREE.Mesh(flat(W, D, 13), new THREE.MeshStandardMaterial({
      map: noiseTexture({ size: 512, base: '#55703a', light: '#86a356', dark: '#2e3e1e', spots: 2600, spread: 14, alpha: 0.1, repeat: [10, 8] }), roughness: 1 }));
    lawn.position.y = 0.02;
    lawn.receiveShadow = true;
    g.add(lawn);
    // its grounds round it, out to the streets (the map rework, 2026-11-24: it's in town now, a block of its own on the
    // bluff over the bay, Layout.js MEMORIAL), around the fenced lawn and the drive; in the park's frame
    const M = MEMORIAL, ox = C.x, oz = C.z - LOT_Z, grounds = new THREE.MeshStandardMaterial({
      map: noiseTexture({ size: 512, base: '#556a3a', light: '#7c9450', dark: '#323f26', spots: 2400, spread: 16, alpha: 0.12, repeat: [6, 6] }), roughness: 1 });
    for (const [x0, x1, z0, z1] of [[M.x0, M.x1, M.z0, oz - D / 2], [M.x0, ox - W / 2, oz - D / 2, oz - 3], [M.x0, ox - W / 2, oz + 3, M.z1], [ox + W / 2, M.x1, oz - D / 2, M.z1]]) {
      const m = new THREE.Mesh(flat(x1 - x0, z1 - z0, 13), grounds);
      m.position.set((x0 + x1) / 2 - ox, 0.02, (z0 + z1) / 2 - oz);
      m.receiveShadow = true;
      g.add(m);
    }
    // the drive in from the road, and the path up the middle to his row
    const asphalt = pbrMaterial('asphalt_02', { repeat: [20, 1.2] });
    const drive = new THREE.Mesh(flat(C.x - 10 - W / 2, 6), asphalt);
    drive.position.set((10 - C.x - W / 2) / 2, 0.025, 0); // from the road (x 10) to the gate
    drive.receiveShadow = true;
    g.add(drive);
    const conc = pbrMaterial('concrete_floor_02', { repeat: [14, 0.6] });
    const path = new THREE.Mesh(flat(W - 4, 2.2), conc);
    path.position.set(2, 0.03, 0);
    path.receiveShadow = true;
    g.add(path);
    const put = (o, x, z, yaw = 0) => { o.position.set(x, 0, z); o.rotation.y = yaw; g.add(o); return o; };
    if (hasProp('cemgate')) {
      // the gates stand open: the doors are one mesh in the model, so they're left out, the arch kept
      const gate = put(prop('cemgate'), -W / 2, 0, Math.PI / 2);
      for (const m of meshes(gate, (n) => /^Object_8/.test(n))) m.visible = false;
    }
    if (hasProp('ironfence')) for (const side of [-1, 1]) for (let z = 6.4; z < D / 2; z += 2.85) put(prop('ironfence'), -W / 2, side * (z + 1.42), Math.PI / 2);
    // the gate's walls and the fence are solid; the opening isn't
    for (const side of [-1, 1]) {
      this.physics.fixedBox({ x: C.x - W / 2, y: 1, z: C.z + side * 3.2 }, { x: 0.3, y: 1, z: 1.8 });
      this.physics.fixedBox({ x: C.x - W / 2, y: 1, z: C.z + side * 16.2 }, { x: 0.12, y: 1, z: 9.9 });
    }
    // rows of stones either side of the path (the scan's seven tablets, by turns), facing the path's end
    const kinds = hasProp('tombstones') ? [1, 2, 3, 4, 5, 6].map((i) => piece('tombstones', new RegExp(`^Tombstone_${i}_`))) : [];
    this.graveBoxes = [];
    let k = 0;
    for (let row = 0; row < 7; row++) {
      for (const side of [-1, 1]) {
        for (let i = 0; i < 9; i++) {
          const x = -22 + row * 6.4, z = side * (4 + i * 2.4);
          if (Math.abs(x - GRAVE.x) < 1 && Math.abs(z - GRAVE.z) < 1) continue; // his
          if (!kinds.length || (row * 31 + i * 7 + side * 3) % 11 === 0) continue; // a few empty plots
          const st = put(kinds[k++ % kinds.length].clone(), x + (rnd() - 0.5) * 0.3, z + (rnd() - 0.5) * 0.2, Math.PI / 2 + (rnd() - 0.5) * 0.08);
          st.scale.setScalar(1.05 + rnd() * 0.25);
          this.physics.fixedBox({ x: C.x + st.position.x, y: 0.45, z: C.z + st.position.z }, { x: 0.12, y: 0.45, z: 0.32 });
        }
      }
    }
    // his: the plain grey one, a little apart, by a bench under two cypresses; the name cut into it
    if (kinds.length) {
      const st = put(kinds[1].clone(), GRAVE.x, GRAVE.z, Math.PI / 2);
      st.scale.setScalar(1.25);
      this.physics.fixedBox({ x: C.x + GRAVE.x, y: 0.5, z: C.z + GRAVE.z }, { x: 0.13, y: 0.5, z: 0.36 });
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.37), new THREE.MeshStandardMaterial({ map: engraving(), transparent: true, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2 }));
      plate.position.set(0, 0.4, 0.0875);
      st.add(plate);
      this.graveStone = st;
    }
    if (hasProp('bench')) this.smash.solid(put(prop('bench'), GRAVE.x - 0.4, GRAVE.z + 3.2, 0), { stuff: 'wood' });
    const cypresses = [];
    if (hasProp('cypress')) {
      // (each with a trunk to walk into)
      const tree = (o) => { cypresses.push(o); this.smash.solid(o, { stuff: 'wood', shrink: 1, box: new THREE.Box3(V(-0.35, 0, -0.35), V(0.35, 5.5 * o.scale.y, 0.35)) }); };
      for (const [x, z] of [[GRAVE.x - 1.7, GRAVE.z - 1.8], [GRAVE.x - 1.5, GRAVE.z + 1.9]]) tree(put(prop('cypress'), x, z, rnd() * 6)); // behind it, either side
      for (let x = -28; x <= 28; x += 7) for (const side of [-1, 1]) { const o = put(prop('cypress'), x + (rnd() - 0.5) * 2, side * (D / 2 + 1.5), rnd() * 6); o.scale.setScalar(0.85 + rnd() * 0.35); tree(o); }
      for (let z = -22; z <= 22; z += 7) { const o = put(prop('cypress'), W / 2 + 1.5, z + (rnd() - 0.5) * 2, rnd() * 6); o.scale.setScalar(0.85 + rnd() * 0.35); tree(o); }
      // an avenue of them up the drive from the road, across the grounds
      for (let x = 24 - C.x; x < -W / 2 - 6; x += 13) for (const side of [-1, 1]) { const o = put(prop('cypress'), x + (rnd() - 0.5) * 1.5, side * 5.5, rnd() * 6); o.scale.setScalar(0.9 + rnd() * 0.3); tree(o); }
    }
    this.physics.fixedGround(110, 0, 12, C.x - 20, C.z);
    // merged by material once it's all placed (built for the grave chapter's close-ups, it's seen from all over town
    // now, and piece by piece it was 500 draws); its colliders stay as they were, and nothing in it moves
    const all = new THREE.Group();
    s.add(all);
    for (const o of [...g.children, ...s.children.filter((o) => !before.has(o) && o !== g && o !== all)]) all.attach(o);
    // (the headstones' model is detailed: 790 k triangles, all of it drawn from across town; beyond 280 m a copy
    // simplified to 4%, no shadows: Ferris.update swaps them. The cypresses' leaf cards don't simplify (500 k
    // triangles at 4%): far off each is a spindle of its outline instead. The far copy one mesh, each part's colour
    // in its vertices: by material it was 20 draws, from Hal's street down the boulevard)
    const near = mergeByMaterial(all);
    cypresses[0]?.traverse((m) => { const a = m.isMesh && /2_sided/.test(m.material.name) && average(m.material.map); if (a) spindleMat.color.copy(a).multiply(m.material.color); });
    for (const o of cypresses) o.visible = false;
    const simple = mergeByMaterial(all, { simplify: 0.04 });
    for (const o of cypresses) o.visible = true;
    if (cypresses.length) simple.add(cypressSpindles(cypresses));
    const far = flatCopy(simple, new Set(), { simplify: 1, material: farMatte });
    releaseMerged(simple);
    far.traverse((m) => { if (m.isMesh) m.castShadow = false; });
    s.remove(all);
    g.attach(near);
    g.attach(far);
    far.visible = false;
    const L = (this.cemLod = { near, far, at: C.clone(), seen: true });
    // and hidden behind the town's blocks, as they are (city/Stream.js)
    const occ = s.userData.occlusion;
    if (occ) { g.updateMatrixWorld(true); L.occ = occ.add(new THREE.Box3().setFromObject(near), (v) => { L.seen = v; }); }
    return g;
  }

  // Ground for a car the whole way from town to the field and out over the desert (built when first
  // driven: walking needs only the patches round the lot, the field and the park).
  roadGround() {
    if (this.roadGroundBody) return;
    // The valley's ground every 100 m, the beds under the sea well down; dropped out of sight under the fields round
    // the city: there the ground's height every 4 m (city/Terrain.js: the shores going down, the beds under the bay,
    // the river and the basins, a quay's last metres held up by its own boxes: Water.quayColliders), and the hills'
    // every 2 m over that (a field each: a heightfield's cells stay local, a box this size let him sink)
    const fields = [CITY_FIELD, RIVER_FIELD].map((F) => ({ x0: F.x0 + 100, x1: F.x1 - 100, z0: LOT.z + F.z0 + 100, z1: LOT.z + F.z1 - 100 }));
    const under = (x, z) => (fields.some((F) => x > F.x0 && x < F.x1 && z > F.z0 && z < F.z1) ? -10 : sdfAt(x, z - LOT.z) < -50 ? -20 : 0);
    this.roadGroundBody = this.physics.fixedHeights(16000, 18000, 160, 180, under, 0, 4000);
    const field = (F, h) => this.physics.fixedHeights(F.x1 - F.x0, F.z1 - F.z0, Math.round((F.x1 - F.x0) / F.step), Math.round((F.z1 - F.z0) / F.step), (x, z) => h(x, z - LOT.z), (F.x0 + F.x1) / 2, LOT.z + (F.z0 + F.z1) / 2);
    const shore = (x, z) => { const d = sdfAt(x, z); return d < 40 ? bankY(kindAt(x, z), d, false) : 0; };
    this.cityGroundBody = field(CITY_FIELD, shore);
    this.riverGroundBody = field(RIVER_FIELD, shore);
    this.hillGroundBody = field(HILL_FIELD, (x, z) => hillsY(x, z));
    this.quayBodies = quayColliders(this.physics);
  }
  // The ground's height under (x, z) in the world's frame, for whatever stands, lands or builds on it: the hills,
  // the shores going down, the water's surface over the water (city/Terrain.js)
  groundAt(x, z) { return Math.max(WATER_Y, terrainY(x, z - LOT.z)); }
  // whether it's water there (the sea, the bay, the river, the port, the marina)
  waterAt(x, z) { return sdfAt(x, z - LOT.z) < 0; }
  // The car is driven out of its bay: its stand-in box goes (carSolid puts one back where it stops).
  freeCar() {
    if (this.carBox) { this.physics.world.removeRigidBody(this.carBox); this.carBox = null; }
  }
  // The test range, for the prototype's flight (built when first flown): the desert out to the
  // horizon from altitude (a 160 km relief of ranges and dry lake beds round the flats), the coast
  // and the Pacific west of town, Coast City's spread of blocks and towers from the boulevard to the
  // shore, and the haze and draw distance for flying high (`flightAir(on)`).
  airspace() {
    if (this.air) return this.air;
    const s = this.scene, g = (this.air = new THREE.Group());
    s.add(g);
    // the relief: a grid of 160 km at 384 cells, its height by reliefAt, sunk 2 m under the near flats
    const N = 384, SIZE = 160000, geo = new THREE.PlaneGeometry(SIZE, SIZE, N, N).rotateX(-Math.PI / 2);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i) + 3000; p.setY(i, reliefAt(x, z) - 2); }
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }), terr = terrainTextures(), D = DESERT;
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, terr.uniforms);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRw; varying vec3 vRn;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvRw = (modelMatrix * vec4(transformed, 1.0)).xyz; vRn = normalize(mat3(modelMatrix) * objectNormal);');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vRw; varying vec3 vRn;
        ${TERRAIN_GLSL}
        float rH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float rN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(rH(i), rH(i + vec2(1, 0)), f.x), mix(rH(i + vec2(0, 1)), rH(i + vec2(1, 1)), f.x), f.y); }`)
        .replace('#include <map_fragment>', `#include <map_fragment>
        vec2 lp = vec2(vRw.x, vRw.z - ${LOT.z.toFixed(1)});
        // (the near desert's there, the city's ground, and the city's water: from high up the depth buffer can't tell
        // its floor here, 2 m down, from the water half a metre over it)
        if (vRw.x > ${(D.x0 + 10).toFixed(1)} && vRw.x < ${(D.x1 - 10).toFixed(1)} && vRw.z > ${(D.z0 + 10).toFixed(1)} && vRw.z < ${(D.z1 - 10).toFixed(1)} && (tSdf(lp) > -1.0 || vRw.z > ${(LOT.z + WATER_AREA.z0 + 10).toFixed(1)})) discard;
        vec2 q = vRw.xz;
        float n1 = rN(q / 2600.0) * 0.6 + rN(q / 700.0) * 0.3 + rN(q / 160.0) * 0.1;
        vec3 sand = mix(vec3(0.62, 0.5, 0.38), vec3(0.5, 0.36, 0.26), smoothstep(0.4, 0.75, n1));
        // dry lake beds: pale, flat, round-ish pans on the flats
        float lake = smoothstep(0.62, 0.66, rN(q / 5200.0 + 3.7)) * (1.0 - smoothstep(4.0, 30.0, vRw.y + 2.0));
        sand = mix(sand, vec3(0.86, 0.82, 0.74), lake);
        // the ranges: darker rock on the slopes, paler scree in the gullies, a dusting high up
        float slope = 1.0 - vRn.y;
        vec3 rock = mix(vec3(0.36, 0.27, 0.22), vec3(0.24, 0.2, 0.19), rN(q / 400.0));
        vec3 c = mix(sand, rock, smoothstep(0.08, 0.3, slope) * smoothstep(20.0, 160.0, vRw.y));
        c = mix(c, vec3(0.8, 0.78, 0.76), smoothstep(1500.0, 1900.0, vRw.y) * (1.0 - smoothstep(0.35, 0.6, slope)));
        // the coast: a pale beach, then the coastal plain greener toward the sea
        float cx = tFar(lp.y); // (out here the coast is the world's far one: the city's own stretch is under the near desert)
        c = mix(c, vec3(0.42, 0.44, 0.3), (1.0 - smoothstep(cx, cx + 6000.0, vRw.x)) * 0.6);
        c = mix(c, vec3(0.85, 0.78, 0.62), 1.0 - smoothstep(cx, cx + 120.0, vRw.x));
        diffuseColor.rgb = c;`);
    };
    const relief = new THREE.Mesh(geo, mat);
    relief.position.z = 3000;
    relief.receiveShadow = false;
    g.add(relief);
    // the sea, west of the shore: deep blue, the sun glinting off it
    const seaGeo = flat(80000, 160000, 4000);
    const sea = new THREE.Mesh(seaGeo, new THREE.MeshStandardMaterial({ color: 0x1c4660, roughness: 0.28, metalness: 0.1 }));
    const WA = WATER_AREA;
    sea.material.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, terr.uniforms);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSw;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvSw = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vSw;
        ${TERRAIN_GLSL}`)
        .replace('#include <map_fragment>', `#include <map_fragment>
        float sx = tFar(vSw.z - ${LOT.z.toFixed(1)});
        if (vSw.x > sx) discard;
        if (vSw.x > ${(WA.x0 + 10).toFixed(1)} && vSw.z > ${(LOT.z + WA.z0 + 10).toFixed(1)} && vSw.z < ${(LOT.z + WA.z1 - 10).toFixed(1)}) discard; // (the city's own water, nearer: city/Water.js)
        diffuseColor.rgb = mix(vec3(0.16, 0.42, 0.46), diffuseColor.rgb, smoothstep(0.0, 900.0, sx - vSw.x));`);
    };
    sea.position.set(-46000, WATER_Y + 0.02, 3000); // (at the city's water's height: they meet out at sea)
    g.add(sea);
    // Coast City's sprawl from the air: the valley's suburbs and yards round the city (across the river, on the bay's
    // far shore, up the coast past the shipyards: sprawlAt), low boxes on the paving the desert's shader lays under
    // them (the city itself is the real one, streamed: these stand only where it isn't)
    const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    const cityMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75, metalness: 0.1 });
    cityMat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCw; varying vec3 vCn;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvCw = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz; vCn = normalize(mat3(modelMatrix * instanceMatrix) * objectNormal);');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCw; varying vec3 vCn;\nfloat cH(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 15731.7); }')
        .replace('#include <map_fragment>', `#include <map_fragment>
        vec3 bc = mix(vec3(0.7, 0.68, 0.64), vec3(0.42, 0.45, 0.5), cH(floor(vCw.xz / 37.0)));
        float side = 1.0 - step(0.9, abs(vCn.y));
        vec2 w = vec2(dot(vCw.xz, normalize(vec2(-vCn.z, vCn.x) + 1e-4)), vCw.y);
        float win = step(0.35, fract(w.x / 3.2)) * step(0.4, fract(w.y / 3.6));
        bc = mix(bc, vec3(0.16, 0.2, 0.26), win * side * 0.8);
        bc *= mix(1.0, 0.7, (1.0 - side));
        diffuseColor.rgb = bc;`);
    };
    const spots = [];
    for (let i = 0; i < 9000 && spots.length < 1700; i++) {
      const x = -3400 + rnd() * 7800, lz = -3200 + rnd() * 8400, k = sprawlBlock(x, lz), r1 = rnd(), r2 = rnd(), r3 = rnd(), r4 = rnd(), r5 = rnd();
      const ex = Math.abs(((x % 120) + 120) % 120 - 60), ez = Math.abs(((lz % 120) + 120) % 120 - 60);
      if (k < 0.2 || r1 > k * 0.95 || ex > 42 || ez > 42) continue; // (on its blocks, off the streets round them)
      if (highwayDistance(x, lz) < 40) continue; // (Highway 1's spurs out to the valley go over them)
      if (Math.abs(x - 6) < 40) continue; // (the road)
      const w = 12 + r2 * 22, d = 12 + r3 * 22, h = 6 + r4 * 12 + k * k * r5 * 20;
      spots.push([x, LOT.z + lz, w, h, d, (r2 - 0.5) * 0.12]);
    }
    const city = new THREE.InstancedMesh(box, cityMat, spots.length);
    const m4 = new THREE.Matrix4(), qy = new THREE.Quaternion();
    spots.forEach(([x, z, w, h, d, r], i) => { qy.setFromAxisAngle(_up, r); m4.compose(V(x, 0, z), qy, V(w, h, d)); city.setMatrixAt(i, m4); });
    city.frustumCulled = false;
    g.add(city);
    g.visible = false;
    return g;
  }

  // Flying high: the range shown, the haze thinned and the view out to 90 km; and back.
  flightAir(on) {
    this.airspace().visible = on;
    this.highAir = on; // (free roam's day cycle reads it: scenes/DayCycle.js)
    const s = this.scene;
    s.fog.density = on ? 0.000032 : 0.00042;
    s.userData.far = on ? 90000 : 2400;
    this.sky.scale.setScalar(on ? 40 : 1);
  }

  // The ground's height at (x, z) for something flying low: the flats, the mesas round the field, the
  // ranges past them.
  terrainAt(x, z) {
    let h = Math.max(0, reliefAt(x, z) - 2);
    for (const m of this.mesas ?? []) if (Math.hypot(x - m.x, z - m.z) < m.r) h = Math.max(h, m.h);
    // round the city: its hills, and the water's surface over the water (city/Terrain.js)
    if (inCoarse(x, z - LOT.z)) h = Math.max(h > 0.01 ? h : -Infinity, this.groundAt(x, z));
    return h;
  }

  // The parked car solid again, where it stopped.
  carSolid() {
    if (this.carBox) this.physics.world.removeRigidBody(this.carBox);
    const c = this.car, q = c.quaternion;
    this.carBox = this.physics.fixedBox({ x: c.position.x, y: 0.65, z: c.position.z }, { x: 0.93, y: 0.65, z: 2.45 }, { x: q.x, y: q.y, z: q.z, w: q.w });
  }

  // Flight inside the field and well past it: everything that bounds Hal in the air at Ferris.
  airBounds() {
    return { ground: () => 0, floor: () => 0, canLand: (x, z) => Math.abs(x) < 900 && z > -900 && z < 400, center: V(0, 0, -120), radius: 900, ceiling: 420 };
  }

  // a parked car, with its collider
  park(name, at, yaw, paint) {
    const car = makeCar(name, { paint, dust: 0.45 + rnd() * 0.3 });
    car.position.copy(at);
    car.rotation.y = yaw;
    this.scene.add(car);
    this.smash.add(car, { kind: 'car', mass: 1300, shrink: 0.97 });
    return car;
  }

  interact(def) {
    const it = { radius: 1.4, key: 'E', enabled: true, ...def };
    this.interactables.push(it);
    return it;
  }

  update(dt, t, camera, renderer) {
    this.physics.step(dt);
    this.smash.update(dt, t, camera, renderer);
    if (this.cemLod) { const L = this.cemLod, close = camera.position.distanceToSquared(L.at) < 280 * 280; L.near.visible = L.seen && close; L.far.visible = L.seen && !close; }
    // high over the field the near plane goes out with the camera's height: from 150 m up, 3.5 cm
    // between the apron's slab and the desert under it was inside one step of the depth buffer
    const near = THREE.MathUtils.clamp((camera.position.y - 4) * 0.01, 0.1, this.nearMax ?? 2); // (a cockpit view holds it close)
    if (Math.abs(near - camera.near) > 0.02) { camera.near = near; camera.updateProjectionMatrix(); }
    this.sky.position.copy(camera.position); // the dome goes with the camera (the lot is 6 km away)
    this.sky.userData.uniforms.uTime.value = t;
    // the haze the colour of the sky behind what the camera looks at (its horizon where it meets the ground:
    // gold toward the sun, blue away from it), one colour for the frame, from the camera's heading
    camera.getWorldDirection(_d);
    _d.y = 0.03;
    this.scene.fog.color.copy(this.fogBase).lerp(skyColor(this.sky.userData.uniforms, _d.normalize(), _hz), this.hazeSky);
    if (this.follow) this.focus(this.spanFor(camera, this.follow(camera)));
    this.exhaust.update(dt, t, camera, renderer);
    if (this.beacon) this.beacon.visible = Math.sin(t * 3) > 0;
    this.block?.update(dt, t, camera);
    this.city?.update(dt, camera);
    // the ground that isn't level, at the detail its distance wants (city/Relief.js)
    this.city?.ground?.userData.update?.(camera);
    this.desertRelief?.update(camera);
    this.office?.update(dt, t, camera);
    this.lamps.update(dt, camera);
    this.lod.update(dt, camera);
    this.lod.farCars?.update();
    this.palms.update(camera);
    // (the desert's shrubs, 2,400 of them, all one draw: not from down in the city's streets, where the blocks hide
    // them, and they were 192 k triangles in each pass)
    if (this.bushes) { const c = camera.position, inCity = this.cityOn && c.y < 90 && c.z > LOT.z + CITY.z0 - 40 && c.x > CITY.x0 - 60 && c.x < CITY.x1 + 60; if (this.bushes.visible === inCity) this.bushes.visible = !inCity; }
    this.contactT = Math.floor(t / 2); // (the cars listed again every two seconds: traffic tows and replaces them)
    this.contacts.update(camera);
    this.palms.daylight(Math.min(1, this.sun.intensity / 2.4) * (this.isNight ? 0 : 1));
    for (const fn of this.updaters) fn(dt, t);
  }

  dispose() { this.physics.dispose(); }
}

// The memorial park's cypresses seen from across town: each a spindle of the model's outline as it reads from 300 m
// (its leaf cards thin out with distance: the outline measured from the model, a column a metre across, was a bolder
// thing than the pointed trees it stood in for), eight sides, in its leaves' colour (their texture's average), one
// mesh in the frame the trees are placed in.
const SPINDLE = [[0.08, 0], [0.3, 0.5], [0.72, 0.9], [0.78, 1.6], [0.68, 2.6], [0.55, 3.6], [0.4, 4.6], [0.22, 5.6], [0.03, 6.5]];
const spindleMat = new THREE.MeshStandardMaterial({ color: '#4d6236', roughness: 1, name: 'cypressFar' });
const farMatte = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, name: 'memorialFar' });
function cypressSpindles(trees) {
  const one = new THREE.LatheGeometry(SPINDLE.map(([r, y]) => new THREE.Vector2(r, y)), 8);
  const n = one.attributes.position.count, idx = one.index.array, pos = new Float32Array(n * 3 * trees.length), nor = new Float32Array(n * 3 * trees.length), index = [];
  const v = new THREE.Vector3(), nm = new THREE.Matrix3();
  trees.forEach((o, k) => {
    o.updateWorldMatrix(true, false);
    nm.getNormalMatrix(o.matrixWorld);
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(one.attributes.position, i).applyMatrix4(o.matrixWorld).toArray(pos, (k * n + i) * 3);
      v.fromBufferAttribute(one.attributes.normal, i).applyMatrix3(nm).normalize().toArray(nor, (k * n + i) * 3);
    }
    for (const i of idx) index.push(k * n + i);
  });
  one.dispose();
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setIndex(index);
  geo.computeBoundingSphere();
  const m = new THREE.Mesh(geo, spindleMat);
  m.receiveShadow = true;
  return m;
}

// Martin Jordan's name cut into his stone: dark letters with a lit lower edge, as if incised.
function engraving() {
  const [c, g] = canvas(256, 280);
  g.clearRect(0, 0, 256, 280);
  g.textAlign = 'center';
  const cut = (text, y, size, weight = 600) => {
    g.font = `${weight} ${size}px Georgia, 'Times New Roman', serif`;
    g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillText(text, 128, y + 1.5);
    g.fillStyle = 'rgba(28,26,24,0.85)'; g.fillText(text, 128, y);
  };
  cut('MARTIN', 70, 34);
  cut('JORDAN', 112, 34);
  cut('1969 – 2006', 158, 20, 500);
  g.fillStyle = 'rgba(28,26,24,0.6)'; g.fillRect(78, 178, 100, 2);
  cut('HE FLEW', 214, 20, 500);
  return tex(c);
}
