// Part Ten's island (the user's rework, 2026-12-11: "the uplifted island where Hand's house is"): at the black battery's
// hundred percent Nekron tears the Hand family's street out of Coastville and lifts it into the sky over Coast City. The
// street (scenes/HandHouse.js) never moves: the world under it does. The island's top is the street's own ground, cut to a
// ragged outline (`isleSdf`, the same function in the shaders, which drop what's past it); under it, a cone of earth and
// rock hanging forty metres down (topsoil, clay, stone), its roots and the street's cut mains; and round it, `below`:
// Coastville at night, a grid of streets under sodium lamps, its houses, the traffic, downtown's towers far off, all of it
// drawn without the scene's fog (a haze of its own), with the pit the island came out of. `lift(drop)` puts the world
// `drop` metres under the island. Everything on the island keeps its place, so the chapters' positions all hold.
import * as THREE from 'three';
import { glowTexture } from '../fx/Textures.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const ISLE = { cx: 0, cz: 2, ax: 52, az: 35, depth: 40 };
// (the outline's radius at an angle, as a share of the ellipse's: a few slow lobes and some ragged ones)
const R_JS = (a) => 1 + 0.055 * Math.sin(3 * a + 0.7) + 0.035 * Math.sin(5 * a + 2.1) + 0.022 * Math.sin(9 * a + 0.3) + 0.012 * Math.sin(17 * a + 1.3) + 0.006 * Math.sin(31 * a + 0.9);
export function isleSdf(x, z) {
  const dx = (x - ISLE.cx) / ISLE.ax, dz = (z - ISLE.cz) / ISLE.az;
  return (Math.hypot(dx, dz) - R_JS(Math.atan2(dz, dx))) * Math.min(ISLE.ax, ISLE.az);
}
export const ISLE_GLSL = /* glsl */ `
  float isleSdf(vec2 p) {
    vec2 d = (p - vec2(${ISLE.cx.toFixed(2)}, ${ISLE.cz.toFixed(2)})) / vec2(${ISLE.ax.toFixed(2)}, ${ISLE.az.toFixed(2)});
    float a = atan(d.y, d.x);
    float r = 1.0 + 0.055 * sin(3.0 * a + 0.7) + 0.035 * sin(5.0 * a + 2.1) + 0.022 * sin(9.0 * a + 0.3) + 0.012 * sin(17.0 * a + 1.3) + 0.006 * sin(31.0 * a + 0.9);
    return (length(d) - r) * ${Math.min(ISLE.ax, ISLE.az).toFixed(2)};
  }`;
// the outline's points, `n` round
export function isleOutline(n = 256, inset = 0) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, r = R_JS(a);
    const k = 1 - inset / (Math.min(ISLE.ax, ISLE.az) * r);
    pts.push(new THREE.Vector2(ISLE.cx + Math.cos(a) * r * ISLE.ax * k, ISLE.cz + Math.sin(a) * r * ISLE.az * k));
  }
  return pts;
}

function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }
// value noise in 3D, for the rock's lumps (on the CPU, once)
function noise3(x, y, z) {
  const h = (i, j, k) => { const n = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return n - Math.floor(n); };
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = x - xi, yf = y - yi, zf = z - zi;
  const s = (t) => t * t * (3 - 2 * t), u = s(xf), v = s(yf), w = s(zf);
  const l = (a, b, t) => a + (b - a) * t;
  return l(l(l(h(xi, yi, zi), h(xi + 1, yi, zi), u), l(h(xi, yi + 1, zi), h(xi + 1, yi + 1, zi), u), v), l(l(h(xi, yi, zi + 1), h(xi + 1, yi, zi + 1), u), l(h(xi, yi + 1, zi + 1), h(xi + 1, yi + 1, zi + 1), u), v), w);
}
const fbm3 = (x, y, z) => noise3(x, y, z) * 0.55 + noise3(x * 2.1, y * 2.1, z * 2.1) * 0.28 + noise3(x * 4.3, y * 4.3, z * 4.3) * 0.17;

// a material's pixels past the island's edge dropped (the street's ground, cut to the outline)
export function clipToIsle(mat) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev?.(sh, r);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vIsleW;').replace('#include <project_vertex>', '#include <project_vertex>\nvIsleW = (modelMatrix * vec4(transformed, 1.0)).xz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vIsleW;\n${ISLE_GLSL}`).replace('void main() {', 'void main() {\nif (isleSdf(vIsleW) > 0.0) discard;');
  };
  const key = mat.customProgramCacheKey.call(mat);
  mat.customProgramCacheKey = () => key + '|isle';
  mat.needsUpdate = true;
  return mat;
}

// the haze the world below is drawn in (no scene fog: at 260 m the street's fog was a wall)
const HAZE_GLSL = /* glsl */ `
  uniform vec3 uHazeCol; uniform float uHaze, uFogD, uDarkR;
  // (the city's lights out to uDarkR from the island: Nekron's death spreading through Coastville, a ragged ring)
  uniform float uLightR;
  float cityLit(vec2 p) { float r = length(p) + 40.0 * sin(atan(p.y, p.x) * 7.0 + length(p) * 0.004); return max(smoothstep(uDarkR - 50.0, uDarkR + 10.0, r), 1.0 - smoothstep(uLightR - 10.0, uLightR + 50.0, r)); }
  vec3 haze(vec3 c, float dist) { float f = max(1.0 - exp(-dist * uHaze), 1.0 - exp(-uFogD * uFogD * dist * dist)); return mix(c, uHazeCol, f); }`;

export function buildIsland(street, { engine } = {}) {
  const s = street.scene;
  const isle = { group: new THREE.Group(), below: new THREE.Group(), drop: 0, time: { value: 0 } };
  // (on the ground, the street's own fog over it all; up in the air, a thinner haze the colour of the city's glow)
  const hazeU = { uHazeCol: { value: new THREE.Color() }, uHaze: { value: 0.00042 }, uFogD: { value: 0.016 }, uDarkR: { value: -1 }, uLightR: { value: -100 } };
  const fog0 = s.fog?.color.clone() ?? new THREE.Color(0, 0, 0), fogD0 = s.fog?.density ?? 0.016, glowCol = new THREE.Color(0.026, 0.022, 0.03);
  isle.hazeU = hazeU;
  s.add(isle.group, isle.below);

  // ---- the underside: rings of the outline down to a point, lumped by noise, banded by depth
  {
    const N = 220, rings = [], D = ISLE.depth;
    // (the profile: the topsoil's lip straight down, then the clay and the rock drawn in to a ragged point)
    const prof = [[0.02, 1.0], [-0.5, 1.004], [-1.3, 0.998], [-2.4, 0.975], [-4, 0.94], [-6.5, 0.88], [-9.5, 0.8], [-13, 0.7], [-17, 0.58], [-21, 0.47], [-25, 0.36], [-29, 0.26], [-33, 0.17], [-36.5, 0.09], [-D, 0.02]];
    const pos = [], col = [], idx = [];
    const out = isleOutline(N);
    prof.forEach(([y, k], j) => {
      const ring = [];
      for (let i = 0; i < N; i++) {
        const p = out[i], dx = p.x - ISLE.cx, dz = p.y - ISLE.cz;
        const t = -y / D, lump = j < 2 ? 0 : (fbm3(dx * 0.08, y * 0.12, dz * 0.08) - 0.5);
        // (spurs: lobes of rock hanging lower than the rest, by the angle round; and the whole bottom off its middle)
        const ang = Math.atan2(dz, dx), spur = Math.pow(Math.max(0, fbm3(Math.cos(ang) * 4.5, Math.sin(ang) * 4.5, 1.7) - 0.42) / 0.4, 1.6);
        const kk = Math.max(0.01, k + lump * 0.42 * Math.min(1, t * 3) + spur * 0.12 * t);
        const yy = y * (1 + spur * 0.5 * Math.min(1, t * 1.6)) + (j > 1 ? (fbm3(dx * 0.11 + 7, 3, dz * 0.11) - 0.5) * 3.5 * t : 0);
        ring.push(pos.length / 3);
        pos.push(ISLE.cx + dx * kk, yy, ISLE.cz + dz * kk);
        // the bands: dark topsoil, the roots' brown, clay, then grey stone with ochre streaks
        const n = fbm3(dx * 0.2, y * 0.6, dz * 0.2);
        let c;
        const band = Math.sin(-yy * 1.3 + n * 4) * 0.5 + 0.5;
        if (-yy < 0.6) c = [0.05, 0.035, 0.022];
        else if (-yy < 2.0) c = [0.085, 0.058, 0.035];
        else if (-yy < 5.5) c = [0.13, 0.09, 0.055];
        else c = [0.085 + n * 0.05 + band * 0.02, 0.08 + n * 0.045 + band * 0.015, 0.078 + n * 0.04];
        if (-yy > 5.5 && n > 0.66) c = [0.15, 0.1, 0.055];
        const v = 0.75 + n * 0.5;
        col.push(c[0] * v, c[1] * v, c[2] * v);
      }
      rings.push(ring);
    });
    for (let j = 0; j + 1 < rings.length; j++) for (let i = 0; i < N; i++) {
      const a = rings[j][i], b = rings[j][(i + 1) % N], c = rings[j + 1][i], d = rings[j + 1][(i + 1) % N];
      idx.push(a, b, c, b, d, c); // (facing out and down)
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const rock = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0 });
    // (a finer grain in the stone than the mesh has: its colour broken by noise in the world, its normal by the noise's slope)
    rock.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRockW;').replace('#include <project_vertex>', '#include <project_vertex>\nvRockW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vRockW;
        float rH(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
        float rN(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(rH(i), rH(i + vec3(1, 0, 0)), f.x), mix(rH(i + vec3(0, 1, 0)), rH(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(rH(i + vec3(0, 0, 1)), rH(i + vec3(1, 0, 1)), f.x), mix(rH(i + vec3(0, 1, 1)), rH(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
        float rF(vec3 p) { return rN(p) * 0.5 + rN(p * 2.3) * 0.3 + rN(p * 5.1) * 0.2; }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          float rg = rF(vRockW * vec3(0.9, 2.6, 0.9));
          diffuseColor.rgb *= 0.72 + 0.56 * rg;`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          {
            float h0 = rF(vRockW * 1.3);
            vec3 gx = dFdx(vRockW), gy = dFdy(vRockW);
            float hx = dFdx(h0), hy = dFdy(h0);
            vec3 r1 = cross(gy, normal), r2 = cross(normal, gx);
            float det = dot(gx, r1);
            vec3 grad = sign(det) * (hx * r1 + hy * r2);
            normal = normalize(abs(det) * normal - grad * 0.9);
          }`);
    };
    const under = new THREE.Mesh(g, rock);
    under.receiveShadow = true;
    under.castShadow = false;
    isle.group.add(under);
    isle.under = under;
    // the roots hanging out of the topsoil's lip, and the street's mains cut off at its ends
    const r = rng(77), roots = [];
    for (let i = 0; i < 70; i++) {
      const p = out[Math.floor(r() * N)], dx = p.x - ISLE.cx, dz = p.y - ISLE.cz, len = 1.2 + r() * 3.8;
      const a = V(ISLE.cx + dx * 0.995, -0.4 - r() * 0.8, ISLE.cz + dz * 0.995);
      const pts = [a];
      for (let k = 1; k <= 4; k++) pts.push(a.clone().add(V(dx * 0.004 * k * r(), -len * (k / 4), dz * 0.004 * k * r())).add(V((r() - 0.5) * 0.5, 0, (r() - 0.5) * 0.5)));
      roots.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 6, 0.025 + r() * 0.05, 4, false));
    }
    const merge = (geos) => {
      const out2 = new THREE.BufferGeometry(), P = [], Nn = [], I = [];
      let o = 0;
      for (const gg of geos) { const pp = gg.attributes.position, nn = gg.attributes.normal; for (let i = 0; i < pp.count; i++) { P.push(pp.getX(i), pp.getY(i), pp.getZ(i)); Nn.push(nn.getX(i), nn.getY(i), nn.getZ(i)); } const ii = gg.index; for (let i = 0; i < ii.count; i++) I.push(ii.getX(i) + o); o += pp.count; gg.dispose(); }
      out2.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); out2.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); out2.setIndex(I);
      return out2;
    };
    isle.group.add(new THREE.Mesh(merge(roots), new THREE.MeshStandardMaterial({ color: 0x2a1c12, roughness: 0.9 })));
    // (the mains: a water main and a sewer under the street at each end, broken off, the water still coming)
    const pipeMat = new THREE.MeshStandardMaterial({ color: 0x3a3c40, roughness: 0.55, metalness: 0.5 });
    isle.mains = [];
    for (const sx of [-1, 1]) {
      for (const [z, rad, y] of [[10.6, 0.32, -1.6], [13.6, 0.5, -2.6]]) {
        const ex = sx * Math.sqrt(Math.max(0, 1 - ((z - ISLE.cz) / ISLE.az) ** 2)) * ISLE.ax * R_JS(Math.atan2((z - ISLE.cz) / ISLE.az, sx)) - sx * 0.2;
        const pipe = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, 2.4, 14, 1, true).rotateZ(Math.PI / 2), pipeMat);
        pipe.position.set(ex + sx * 0.4, y, z);
        pipe.material.side = THREE.DoubleSide;
        isle.group.add(pipe);
        isle.mains.push({ at: V(ex + sx * 1.6, y, z), dir: V(sx, 0, 0), water: rad < 0.4 });
      }
    }
  }

  // ---- the world below: Coastville's streets under their lamps, its houses, the traffic, downtown, the pit
  const below = isle.below;
  {
    const BX = 108, BZ = 72, ST = 12; // (a block, and the streets' width)
    // the ground: one big plane with the island's hole, its streets and yards and the lamps' pools worked out in its shader
    const shape = new THREE.Shape([V(-5000, 0, -5000), V(5000, 0, -5000), V(5000, 0, 5000), V(-5000, 0, 5000)].map((p) => new THREE.Vector2(p.x, p.z)));
    shape.holes.push(new THREE.Path(isleOutline(200, 0).slice().reverse()));
    const gg = new THREE.ShapeGeometry(shape, 2);
    gg.rotateX(Math.PI / 2); // (the shape's y is the world's z)
    gg.computeVertexNormals();
    const ground = new THREE.Mesh(gg, new THREE.ShaderMaterial({
      uniforms: { ...hazeU, uTime: isle.time, uLamp: { value: 1 } },
      side: THREE.DoubleSide,
      vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: /* glsl */ `
        varying vec3 vW; uniform float uTime, uLamp;
        ${HAZE_GLSL}
        float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        void main() {
          vec2 p = vW.xz - vec2(0.0, 12.0); // (the grid's streets lined up with Hand's, which runs on past the island)
          vec2 cell = vec2(${BX}.0, ${BZ}.0);
          vec2 id = floor((p + cell * 0.5) / cell);
          vec2 q = p - id * cell; // (from the crossing at the block's corner: streets along q.x = 0 and q.y = 0)
          float ax = abs(q.x), az = abs(q.y);
          float wide = step(0.5, fract(id.x * 0.25)) * 0.0 + (mod(id.x, 4.0) < 0.5 ? 1.0 : 0.0);
          float sw = ${ST / 2}.0 + wide * 4.0;
          float road = 1.0 - smoothstep(sw - 0.6, sw + 0.6, min(ax, az));
          // what a block is: most of them houses, some a park or a school's field (no lamps inside, darker), some a mall's
          // lot (paler, lit all over); and far out, the city thinning into dark hills with lit clusters
          float kind = h(id * 1.37 + 0.5);
          float park = step(0.86, kind), lot = step(0.8, kind) * (1.0 - park);
          float far = smoothstep(1300.0, 2600.0, length(p));
          float dev = smoothstep(0.32, 0.55, n2(p * 0.0011 + 3.0));
          float built = mix(1.0, dev, far);
          // the yards: dark, broken by trees' crowns (darker) and the odd pool's or patio's paler square
          float tree = smoothstep(0.58, 0.75, n2(p * 0.11)) * (0.6 + park * 0.5);
          vec3 c = vec3(0.011, 0.014, 0.01) * (0.6 + 0.8 * n2(p * 0.05));
          c *= 1.0 - tree * 0.55;
          c = mix(c, vec3(0.022, 0.021, 0.02), lot * (1.0 - road));
          vec3 asph = vec3(0.014, 0.014, 0.016);
          c = mix(c, asph, road * mix(1.0, 0.0, far * (1.0 - dev)));
          // the lamps: one every 36 m down each street (a few out), a small pool of sodium round its foot
          float lx = mod(p.y + 18.0, 36.0) - 18.0, lz = mod(p.x + 18.0, 36.0) - 18.0;
          float dA = length(vec2(ax - sw + 1.0, lx)), dB = length(vec2(az - sw + 1.0, lz));
          float pool = exp(-dA * dA / 40.0) + exp(-dB * dB / 40.0);
          float on = step(0.18, h(id * 3.1 + floor((p.y + 18.0) / 36.0))) * built * cityLit(vW.xz);
          c += vec3(0.75, 0.36, 0.09) * pool * 0.09 * on * uLamp;
          c += vec3(0.6, 0.45, 0.3) * lot * 0.012 * uLamp * cityLit(vW.xz);
          float dist = length(vW - cameraPosition);
          gl_FragColor = vec4(haze(c, dist), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      fog: false,
    }));
    ground.renderOrder = -0.5;
    below.add(ground);
    isle.ground = ground;
    // the lamps themselves: points of sodium over the streets, near and far
    const R = 1600, lampPos = [], seed = rng(5);
    for (let x = -R; x <= R; x += 36) for (let z = -R; z <= R; z += BZ) { if (seed() < 0.1) continue; const zz = Math.round(z / BZ) * BZ + (seed() < 0.5 ? 1 : -1) * (ST / 2 - 1); if (isleSdf(x, zz + 12) < 4) continue; lampPos.push(x, 7, zz + 12); }
    for (let z = -R; z <= R; z += 36) for (let x = -R; x <= R; x += BX) { if (seed() < 0.1) continue; const xx = Math.round(x / BX) * BX + (seed() < 0.5 ? 1 : -1) * (ST / 2 - 1); if (isleSdf(xx, z + 12) < 4) continue; lampPos.push(xx, 7, z + 12); }
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.Float32BufferAttribute(lampPos, 3));
    const lampMat = new THREE.ShaderMaterial({
      uniforms: { ...hazeU, uMap: { value: glowTexture('rgba(255,220,170,1)', 'rgba(255,140,40,0.0)') }, uLamp: { value: 1 } },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
      vertexShader: `uniform float uLamp; varying float vD; varying float vLit; ${HAZE_GLSL} void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vD = -mv.z; vLit = cityLit((modelMatrix * vec4(position, 1.0)).xz); gl_PointSize = clamp(2600.0 / vD, 1.5, 22.0) * step(0.02, vLit); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D uMap; uniform float uLamp; varying float vD; varying float vLit; ${HAZE_GLSL} void main(){ vec4 t = texture2D(uMap, gl_PointCoord); vec3 c = vec3(1.0, 0.55, 0.18) * t.a * 0.9 * uLamp * vLit; gl_FragColor = vec4(c * exp(-vD * uHaze * 1.2), 1.0); }`,
    });
    below.add(new THREE.Points(lg, lampMat));
    isle.lampMats = [ground.material, lampMat];
    // the houses near the pit: boxes under hip roofs, a lit window here and there (instanced: two draws)
    const houses = [], hr = rng(19);
    for (let bx = -7; bx <= 7; bx++) for (let bz = -10; bz <= 10; bz++) {
      const cx = bx * BX, cz = bz * BZ;
      if (Math.hypot(cx, cz) > 760) continue;
      for (const side of [-1, 1]) for (let i = 0; i < 6; i++) {
        const x = cx - BX / 2 + ST / 2 + 8 + i * ((BX - ST - 16) / 5), z = cz + 12 + side * (BZ / 4);
        if (isleSdf(x, z) < 7) continue;
        // (not every lot built on, and not every house square to its lot: from above, a grid of boxes read as a waffle)
        if (hr() < 0.22) continue;
        const turn = hr() < 0.35, w = 9 + hr() * 5, d = 9 + hr() * 4;
        houses.push([x + (hr() - 0.5) * 3, z + (hr() - 0.5) * 4, turn ? d : w, 3.2 + hr() * 3.4, turn ? w : d, hr(), (hr() - 0.5) * 0.12]);
      }
    }
    // the yards' trees: dark crowns between and behind the houses (one draw)
    const trees = [], trr = rng(29);
    for (const [x, z, w, , d] of houses) for (let k = 0; k < 2; k++) { if (trr() < 0.35) continue; trees.push([x + (trr() - 0.5) * (w + 8), z + (trr() < 0.5 ? -1 : 1) * (d / 2 + 2 + trr() * 5), 2.2 + trr() * 2.6, trr()]); }
    const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    const roofG = new THREE.ConeGeometry(0.75, 0.42, 4, 1).rotateY(Math.PI / 4).translate(0, 0.21, 0);
    const houseMat = new THREE.ShaderMaterial({
      uniforms: { ...hazeU, uLamp: { value: 1 } },
      fog: false,
      vertexShader: 'attribute float aSeed; varying vec3 vW; varying vec3 vN; varying vec3 vL; varying float vS; void main(){ vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix * instanceMatrix) * normal); vL = position; vS = aSeed; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: /* glsl */ `
        varying vec3 vW; varying vec3 vN; varying vec3 vL; varying float vS; uniform float uLamp;
        ${HAZE_GLSL}
        float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        void main() {
          // (dark at night: walls lit only a little by the street's lamps, the tops darker; what reads is their lit windows)
          vec3 c = mix(vec3(0.011, 0.01, 0.009), vec3(0.02, 0.018, 0.015), vS);
          c *= (0.55 + 0.45 * (1.0 - abs(vN.y))) * (0.5 + 0.5 * cityLit(vW.xz));
          // two windows a face, one in five of them lit warm
          vec2 f = abs(vN.x) > 0.5 ? vL.zy : vL.xy;
          vec2 g = vec2(fract(f.x * 2.0 + 0.5), f.y);
          float win = step(0.25, g.x) * step(g.x, 0.75) * step(0.35, g.y) * step(g.y, 0.62) * (1.0 - step(0.5, abs(vN.y)));
          float lit = step(0.8, h(vec2(vS * 91.0, floor(f.x * 2.0 + 0.5) + vN.x * 3.0 + vN.z * 7.0))) * cityLit(vW.xz);
          c += vec3(1.0, 0.62, 0.28) * win * lit * 0.5 * uLamp;
          gl_FragColor = vec4(haze(c, length(vW - cameraPosition)), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const roofMat = new THREE.ShaderMaterial({
      uniforms: { ...hazeU },
      fog: false,
      vertexShader: 'varying vec3 vW; varying vec3 vN; void main(){ vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix * instanceMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }',
      vertexShader: 'attribute float aSeed; varying vec3 vW; varying vec3 vN; varying float vS; void main(){ vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = w.xyz; vS = aSeed; vN = normalize(mat3(modelMatrix * instanceMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }',
      // (clay tile, or grey shingle, or a flat tar roof; lit a little by the street's light while it's on, and the moon)
      fragmentShader: `varying vec3 vW; varying vec3 vN; varying float vS; ${HAZE_GLSL} void main(){ vec3 base = vS < 0.55 ? vec3(0.035, 0.018, 0.013) : vS < 0.85 ? vec3(0.02, 0.02, 0.022) : vec3(0.014, 0.013, 0.014); float moon = 0.45 + 0.55 * max(0.0, dot(vN, normalize(vec3(-0.5, 0.8, 0.4)))); vec3 c = base * moon * (0.45 + 0.55 * cityLit(vW.xz)); gl_FragColor = vec4(haze(c, length(vW - cameraPosition)), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    });
    const treeMat = new THREE.ShaderMaterial({
      uniforms: { ...hazeU },
      fog: false,
      vertexShader: 'attribute float aSeed; varying vec3 vW; varying vec3 vN; varying float vS; void main(){ vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = w.xyz; vS = aSeed; vN = normalize(mat3(modelMatrix * instanceMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `varying vec3 vW; varying vec3 vN; varying float vS; ${HAZE_GLSL} void main(){ vec3 c = mix(vec3(0.006, 0.01, 0.006), vec3(0.011, 0.014, 0.008), vS) * (0.45 + 0.55 * max(0.0, vN.y)) * (0.6 + 0.4 * cityLit(vW.xz)); gl_FragColor = vec4(haze(c, length(vW - cameraPosition)), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    });
    const hm = new THREE.InstancedMesh(box, houseMat, houses.length), rm = new THREE.InstancedMesh(roofG, roofMat, houses.length);
    const seeds = new Float32Array(houses.length), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = V(1, 1, 1), P = V(0, 0, 0);
    const UP = V(0, 1, 0);
    houses.forEach(([x, z, w, h, d, sd, yaw], i) => {
      Q.setFromAxisAngle(UP, yaw);
      P.set(x, 0, z); S.set(w, h, d); M.compose(P, Q, S); hm.setMatrixAt(i, M);
      // (a flat roof is a slab, low; the rest hips)
      P.set(x, h, z); S.set(w * 1.06, sd > 0.85 ? 0.25 : Math.min(w, d) * 0.9, d * 1.06); M.compose(P, Q, S); rm.setMatrixAt(i, M);
      seeds[i] = sd;
    });
    box.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 1));
    roofG.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 1));
    // (crowns lumped, not balls: an icosahedron pushed in and out by noise)
    const treeG = new THREE.IcosahedronGeometry(1, 2); // (nearly three thousand of them: at detail 3 they were 0.9 M triangles)
    { const tp = treeG.attributes.position; for (let i = 0; i < tp.count; i++) { const x = tp.getX(i), y = tp.getY(i), z = tp.getZ(i), k = 0.78 + 0.42 * fbm3(x * 1.7 + 3, y * 1.7, z * 1.7); tp.setXYZ(i, x * k, y * k * (y < 0 ? 0.75 : 1), z * k); } treeG.computeVertexNormals(); }
    const tm0 = new THREE.InstancedMesh(treeG, treeMat, trees.length), tseeds = new Float32Array(trees.length);
    Q.identity();
    trees.forEach(([x, z, r, sd], i) => { P.set(x, r * 1.3, z); S.set(r, r * 0.9, r); M.compose(P, Q, S); tm0.setMatrixAt(i, M); tseeds[i] = sd; });
    treeG.setAttribute('aSeed', new THREE.InstancedBufferAttribute(tseeds, 1));
    hm.frustumCulled = rm.frustumCulled = tm0.frustumCulled = false;
    below.add(hm, rm, tm0);
    isle.houseMat = houseMat;
    // the traffic: cars' lights moving down the avenues (every fourth street), stopping when the lamps go
    const cars = [], cr = rng(23);
    for (let i = 0; i < 260; i++) {
      const alongX = cr() < 0.5, line = Math.round((cr() - 0.5) * 30) * (alongX ? BZ : BX * 4) + (cr() < 0.5 ? 2.2 : -2.2) + (alongX ? 12 : 0);
      cars.push(alongX ? 1 : 0, line, cr() * 3200 - 1600, (cr() < 0.5 ? -1 : 1) * (9 + cr() * 8));
    }
    const cg = new THREE.BufferGeometry();
    const cpos = new Float32Array(260 * 3);
    cg.setAttribute('position', new THREE.BufferAttribute(cpos, 3));
    cg.setAttribute('aCar', new THREE.Float32BufferAttribute(cars, 4));
    const carMat = new THREE.ShaderMaterial({
      uniforms: { ...hazeU, uTime: isle.time, uMap: { value: glowTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0)') }, uGo: { value: 1 } },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
      vertexShader: /* glsl */ `
        attribute vec4 aCar; uniform float uTime, uGo; varying vec3 vC; varying float vD;
        ${HAZE_GLSL}
        void main() {
          float t = mod(aCar.z + aCar.w * uTime * uGo + 1600.0, 3200.0) - 1600.0;
          vec3 p = aCar.x > 0.5 ? vec3(t, 0.7, aCar.y) : vec3(aCar.y, 0.7, t);
          vec4 mv = viewMatrix * modelMatrix * vec4(p, 1.0);
          vD = -mv.z;
          // (coming at the camera's side of the street, a car's two white lamps; going, red)
          vC = aCar.w > 0.0 ? vec3(1.0, 0.92, 0.75) : vec3(1.0, 0.12, 0.05);
          gl_PointSize = clamp(1400.0 / vD, 1.0, 9.0) * step(0.5, cityLit((modelMatrix * vec4(p, 1.0)).xz));
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `uniform sampler2D uMap; varying vec3 vC; varying float vD; ${HAZE_GLSL} void main(){ vec4 t = texture2D(uMap, gl_PointCoord); gl_FragColor = vec4(vC * t.a * 0.8 * exp(-vD * uHaze), 1.0); }`,
    });
    const carPts = new THREE.Points(cg, carMat);
    carPts.frustumCulled = false;
    below.add(carPts);
    isle.carMat = carMat;
    // downtown: towers to the north-west, their windows lit, the tallest with red lamps on top
    const towers = [], tr = rng(41);
    for (let i = 0; i < 70; i++) { const a = tr() * Math.PI * 2, rr = Math.pow(tr(), 0.7) * 520; towers.push([-1900 + Math.cos(a) * rr, -1500 + Math.sin(a) * rr * 0.7, 28 + tr() * 30, 40 + Math.pow(tr(), 2.2) * 230 * (1 - rr / 700), 28 + tr() * 30, tr()]); }
    const towMat = new THREE.ShaderMaterial({
      uniforms: { ...hazeU, uLamp: { value: 1 } },
      fog: false,
      vertexShader: 'attribute float aSeed; varying vec3 vW; varying vec3 vN; varying vec3 vL; varying float vS; varying vec3 vSc; void main(){ vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix * instanceMatrix) * normal); vSc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)); vL = position * vSc; vS = aSeed; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: /* glsl */ `
        varying vec3 vW; varying vec3 vN; varying vec3 vL; varying float vS; varying vec3 vSc; uniform float uLamp;
        ${HAZE_GLSL}
        float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        void main() {
          vec3 c = vec3(0.02, 0.022, 0.03);
          vec2 f = abs(vN.x) > 0.5 ? vL.zy : vL.xy;
          vec2 cell = floor(f / vec2(3.2, 3.6));
          vec2 g = fract(f / vec2(3.2, 3.6));
          float win = step(0.18, g.x) * step(g.x, 0.82) * step(0.25, g.y) * step(g.y, 0.8) * (1.0 - step(0.5, abs(vN.y)));
          float lit = step(0.58, h(cell + vS * 37.0)) * cityLit(vW.xz);
          c += mix(vec3(0.9, 0.7, 0.45), vec3(0.6, 0.75, 1.0), step(0.7, h(cell * 1.7 + vS))) * win * lit * 0.32 * uLamp;
          gl_FragColor = vec4(haze(c, length(vW - cameraPosition) * 0.7), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const tm = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), towMat, towers.length);
    const ts = new Float32Array(towers.length);
    towers.forEach(([x, z, w, h, d, sd], i) => { P.set(x, 0, z); S.set(w, h, d); M.compose(P, Q, S); tm.setMatrixAt(i, M); ts[i] = sd; });
    tm.geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(ts, 1));
    tm.frustumCulled = false;
    below.add(tm);
    isle.towMat = towMat;
    // the pit the island came out of: its walls down to a floor of broken earth, cut pipes, a little water pooling
    const N = 200, out = isleOutline(N, 0), prof = [[0, 1], [-1.2, 0.995], [-4, 0.96], [-10, 0.86], [-18, 0.7], [-26, 0.5], [-31, 0.3], [-33, 0.0]];
    const pp = [], pc = [], pi = [], rings = [];
    prof.forEach(([y, k], j) => { const ring = []; for (let i = 0; i < N; i++) { const p = out[i], dx = p.x - ISLE.cx, dz = p.y - ISLE.cz, lump = j ? (fbm3(dx * 0.07, y * 0.1, dz * 0.07) - 0.5) * 0.2 : 0; ring.push(pp.length / 3); pp.push(ISLE.cx + dx * (k + lump * k), y, ISLE.cz + dz * (k + lump * k)); const v = 0.5 + fbm3(dx * 0.3, y, dz * 0.3) * 0.6; pc.push(0.035 * v, 0.028 * v, 0.022 * v); } rings.push(ring); });
    for (let j = 0; j + 1 < rings.length; j++) for (let i = 0; i < N; i++) { const a = rings[j][i], b = rings[j][(i + 1) % N], c = rings[j + 1][i], d = rings[j + 1][(i + 1) % N]; pi.push(a, c, b, b, c, d); }
    const pitG = new THREE.BufferGeometry();
    pitG.setAttribute('position', new THREE.Float32BufferAttribute(pp, 3));
    pitG.setAttribute('color', new THREE.Float32BufferAttribute(pc, 3));
    pitG.setIndex(pi);
    pitG.computeVertexNormals();
    const pit = new THREE.Mesh(pitG, new THREE.ShaderMaterial({
      uniforms: { ...hazeU },
      vertexColors: true, fog: false, side: THREE.DoubleSide,
      vertexShader: 'varying vec3 vW; varying vec3 vC; varying vec3 vN; varying float vLY; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vC = color; vN = normal; vLY = position.y; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: /* glsl */ `
        varying vec3 vW; varying vec3 vC; varying vec3 vN; varying float vLY;
        ${HAZE_GLSL}
        float ph(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float pn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(ph(i), ph(i + vec2(1, 0)), f.x), mix(ph(i + vec2(0, 1)), ph(i + vec2(1, 1)), f.x), f.y); }
        void main() {
          float depth = clamp(-vLY / 33.0, 0.0, 1.0);
          // (seen from above it's the inside: the side toward the camera, whichever way the ring's winding left its normal)
          vec3 n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);
          vec2 wall = vec2(atan(vW.z, vW.x) * 60.0, vLY);
          // the earth's layers down the walls: topsoil dark with roots, then bands of clay and sandstone, wavering, broken
          float band = 0.5 + 0.5 * sin(vLY * 1.3 + pn(wall * vec2(0.05, 0.3)) * 4.0);
          vec3 c = vC * mix(0.75, 1.5, band) * (0.8 + 0.4 * pn(wall * vec2(0.4, 1.5)));
          c = mix(c * vec3(0.55, 0.5, 0.45), c, smoothstep(-0.8, -2.2, vLY));
          // (lit by the moon from above where the walls face it, and less and less light the deeper)
          float moon = 0.3 + 0.7 * max(0.0, dot(n, normalize(vec3(-0.5, 0.8, 0.4))));
          c *= moon * mix(1.15, 0.2, depth);
          // the lip: torn turf and broken kerb, a paler line round the top
          c += vec3(0.03, 0.027, 0.022) * (1.0 - smoothstep(0.0, 0.8, -vLY));
          // at its floor, the dark light it was torn out by, seeping
          c += vec3(0.4, 0.22, 1.0) * 0.022 * smoothstep(0.7, 1.0, depth) * (0.6 + 0.4 * pn(vW.xz * 0.2));
          gl_FragColor = vec4(haze(c, length(vW - cameraPosition)), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    below.add(pit);
    isle.pit = pit;
    // the tear's line round the edge: a crack of black light on the ground where it's coming away (`tearK`)
    const tearPts = isleOutline(240, -0.6);
    const tpos = [], tidx = [];
    tearPts.forEach((p, i) => { const dx = p.x - ISLE.cx, dz = p.y - ISLE.cz, l = Math.hypot(dx, dz); for (const w of [-0.5, 0.9]) tpos.push(p.x + (dx / l) * w, 0.05, p.y + (dz / l) * w); const a = i * 2, b = ((i + 1) % tearPts.length) * 2; tidx.push(a, b, a + 1, b, b + 1, a + 1); });
    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.Float32BufferAttribute(tpos, 3));
    tg.setIndex(tidx);
    isle.tearMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.55, 0.35, 1.4), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    const tear = new THREE.Mesh(tg, isle.tearMat);
    below.add(tear);
  }

  // ---- the light from below: the city's glow up on everything's undersides (the island's rock, and the figures)
  isle.uplight = new THREE.DirectionalLight(0xff9a50, 0);
  isle.uplight.position.set(10, -40, 15);
  isle.uplight.target.position.set(0, 0, 0);
  s.add(isle.uplight, isle.uplight.target);

  // (the sky's fill from below: the town's glow on the island's rock and on everyone's undersides, once it's under them)
  let hemi = null;
  s.traverse((o) => { if (o.isHemisphereLight && !hemi) hemi = o; });
  const ground0 = hemi?.groundColor.clone(), groundUp = new THREE.Color(0.2, 0.13, 0.08);
  isle.lift = (drop) => {
    isle.drop = drop;
    if (drop > 0.3) street.dropGround?.();
    if (hemi) hemi.groundColor.copy(ground0).lerp(groundUp, Math.min(1, drop / 120));
    below.position.y = -drop - 0.01;
    const k = Math.min(1, drop / 120);
    // (the glow from below as the air opens under it; the street's fog thinning to the sky's haze)
    isle.uplight.intensity = Math.min(1, drop / 40) * 0.42;
    hazeU.uHaze.value = 0.00042 + 0.00018 * Math.min(1, drop / 200);
    hazeU.uFogD.value = fogD0 * (1 - k);
    hazeU.uHazeCol.value.copy(fog0).lerp(glowCol, k);
    if (s.fog) { s.fog.density = fogD0 * (1 - 0.68 * k); s.fog.color.copy(fog0).lerp(glowCol, k * 0.6); }
  };
  isle.darkness = (r) => (hazeU.uDarkR.value = r);
  isle.relight = (r) => (hazeU.uLightR.value = r); // (and back on, out to `r`: the life coming back)
  isle.lamps = (k) => { for (const m of [...isle.lampMats, isle.houseMat, isle.towMat]) m.uniforms.uLamp.value = k; isle.carMat.uniforms.uGo.value = k; };
  isle.update = (dt) => { isle.time.value += dt; };
  isle.lift(0);
  return isle;
}
