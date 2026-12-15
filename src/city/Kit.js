// Coast City's building kit: the shared materials (stucco that weathers toward the ground, painted
// and old brick, barrel tiles, shutters, frames, iron, roofing, canvas) and the glass with rooms
// behind it (interior mapping: each pane looks into a box of a room, its walls, floor, ceiling and a
// little furniture, blinds or curtains in front, lit or dark at night). Geometry goes into a Batch by
// material, merged into one mesh each at the end, so a whole block is a dozen draw calls.
import { runSteps } from '../engine/Slice.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { pbrMaterial } from '../fx/Textures.js';

// the time of day the city's materials share: 0 day, 1 night (windows lit, signs on)
export const cityU = {
  uNight: { value: 0 },
  uTime: { value: 0 },
  uSkyTop: { value: new THREE.Color(0x4f86c6) },
  uSkyHor: { value: new THREE.Color(0xd9e4ec) },
  uGround: { value: new THREE.Color(0x6b6660) },
  uDayLight: { value: new THREE.Color(1, 0.97, 0.92) },
  uWear: { value: 1 }, // (the roads' tyre tracks and bump: city/Ground.js)
};

const NOISE = /* glsl */`
float cHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float cNoise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(cHash(i), cHash(i + vec3(1, 0, 0)), f.x), mix(cHash(i + vec3(0, 1, 0)), cHash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(cHash(i + vec3(0, 0, 1)), cHash(i + vec3(1, 0, 1)), f.x), mix(cHash(i + vec3(0, 1, 1)), cHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}`;

// Weathering on a wall material (world space): grime splashed up from the pavement, a darker band
// under the coping where rain runs off, and broad sun-faded patches.
function weather(mat, { base = 0.3, fade = 0.1 } = {}) {
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCWorld; varying float vCUp;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvCWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvCUp = normalize(mat3(modelMatrix) * objectNormal).y;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vCWorld; varying float vCUp;\n${NOISE}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      {
        float n = cNoise(vCWorld * vec3(0.9, 1.6, 0.9)), n2 = cNoise(vCWorld * 0.23 + 7.0);
        float grime = (1.0 - smoothstep(0.12, 1.25 + 0.5 * n, vCWorld.y)) * ${base.toFixed(2)};
        diffuseColor.rgb *= 1.0 - grime * (0.55 + 0.45 * n);
        diffuseColor.rgb *= 1.0 - ${fade.toFixed(2)} + ${(fade * 2).toFixed(2)} * n2;
        // the ground's shade up the foot of a wall (the light the street and the pavement don't send back up:
        // ambient occlusion, as a gradient), on walls only, not the tops of sills and parapets
        diffuseColor.rgb *= mix(1.0, mix(0.62, 1.0, smoothstep(0.1, 3.2, vCWorld.y)), 1.0 - smoothstep(0.5, 0.8, abs(vCUp)));
      }`);
  };
  mat.customProgramCacheKey = () => `cityWeather${base}${fade}`;
  return mat;
}

// The materials, made once per scene (textures are cached by fx/Textures). Geometry UVs are in
// metres, so each repeat is 1 / the texture's size on the wall.
export function cityMaterials() {
  const m = {};
  const pbr = (id, size, opts = {}) => pbrMaterial(id, { repeat: [1 / size, 1 / size], ...opts });
  m.stucco = weather(Object.assign(pbr('painted_plaster_wall', 3, { normalScale: 0.9 }), { vertexColors: true }));
  m.stucco.color.setScalar(1.38); // (the plaster's texture is a mid grey: lifted, a building's paint reads as its colour)
  m.pbrick = weather(Object.assign(pbr('painted_worn_brick', 2.2, { normalScale: 1.1 }), { vertexColors: true }), { base: 0.25 });
  m.pbrick.color.setScalar(1.15);
  m.brick = weather(Object.assign(pbr('red_brick_plaster_patch_02', 2.6, { normalScale: 1.2 }), { vertexColors: true }), { base: 0.2, fade: 0.06 });
  m.tile = Object.assign(pbr('clay_roof_tiles_02', 2.2, { normalScale: 1.3 }), { vertexColors: true });
  // the houses' painted lap siding (the Craftsmen's, a ranch's gable ends: Stream.js's lots) and their cedar shake
  // roofs, each tinted by its vertex colour (the planks' texture is a pale grey: lifted, the paint reads as its colour)
  m.siding = weather(Object.assign(pbr('brown_planks_05', 1.45, { normalScale: 0.9 }), { vertexColors: true }));
  m.siding.color.setScalar(1.45);
  m.shake = Object.assign(pbr('roof_slates_02', 2.4, { normalScale: 1.2 }), { vertexColors: true });
  m.shake.color.setScalar(1.5); // (weathered cedar: silver-brown from the air, not a dark roof)
  m.shutter = Object.assign(pbr('painted_metal_shutter', 1.6, { metalness: 0.5, roughness: 0.75 }), { vertexColors: true });
  m.patio = Object.assign(pbr('patio_tiles', 1.6), { vertexColors: true });
  m.checker = Object.assign(pbr('floor_tiles_06', 1.2), { vertexColors: true });
  m.facadeTiles = Object.assign(pbr('rectangular_facade_tiles', 1.2, { roughness: 0.55 }), { vertexColors: true });
  m.concrete = weather(Object.assign(pbr('concrete_floor_02', 3), { vertexColors: true }), { base: 0.15, fade: 0.08 });
  m.roofing = Object.assign(pbr('concrete_floor_02', 2.5, { roughness: 1 }), { vertexColors: true });
  // painted wood and metal: frames, sills' paint, fascia boards, doors
  m.paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.05 });
  // paint on the road and the kerbs: worn and rough, so the sun doesn't glare off it
  m.roadpaint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, polygonOffset: true, polygonOffsetFactor: -1 });
  m.metal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.75 });
  m.iron = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.55 });
  m.dark = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.1 }); // doors, rubber, shadows
  m.glass = glassMaterial();
  // the glass of a shop you can see into: clear, the sky in it at a grazing angle
  m.clearGlass = new THREE.MeshStandardMaterial({ color: 0xa8bcc0, transparent: true, opacity: 0.14, roughness: 0.04, metalness: 0, envMapIntensity: 1.6, side: THREE.DoubleSide, depthWrite: false });
  // light fittings: always lit (a shop is open by day too)
  m.glow = new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(0.95, 0.95, 0.95) }); // (brighter, the bloom hazes a room white)
  m.canvas = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide, map: awningTexture() });
  m.canvas.map.colorSpace = THREE.SRGBColorSpace;
  m.lamp = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, emissive: new THREE.Color(1, 0.66, 0.34), emissiveIntensity: 0 }); // (a sodium lamp's orange-white)
  return m;
}

// --------------------------------------------------------------------------------- the glass
// Each pane carries its room: aCell = (u0, floor y, room width, room height) in the block's frame
// along the pane's own tangent, aRoom = (depth, seed, kind, lit share). kind 0 a home, 1 a shop, 2 an
// office, 3 the diner. The camera's ray is followed into the box; what it meets is painted.
// Room IDs and dimensions are constant per triangle. Interpolation error on
// the seed can change the lighting hash between neighbouring pixels.
function glassMaterial() {
  const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]);
  Object.assign(uniforms, cityU, { uCamObj: { value: new THREE.Vector3() } });
  const mat = new THREE.ShaderMaterial({
    uniforms, fog: true, vertexColors: true, // (white on a window; a tower's curtain wall its glass's tint)
    vertexShader: /* glsl */`
      attribute vec4 aCell; attribute vec4 aRoom;
      varying vec3 vP; varying vec3 vN; flat varying vec4 vCell; flat varying vec4 vRoom; varying vec3 vTint;
      #include <fog_pars_vertex>
      void main() {
        vP = position; vN = normal; vCell = aCell; vRoom = aRoom;
        #ifdef USE_COLOR
        vTint = color;
        #else
        vTint = vec3(1.0);
        #endif
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      uniform float uNight; uniform float uTime; uniform vec3 uSkyTop; uniform vec3 uSkyHor; uniform vec3 uGround; uniform vec3 uDayLight; uniform vec3 uCamObj;
      varying vec3 vP; varying vec3 vN; flat varying vec4 vCell; flat varying vec4 vRoom; varying vec3 vTint;
      #include <common>
      #include <fog_pars_fragment>
      float h1(float s) { return fract(sin(s * 91.731 + 3.17) * 43758.5453); }
      vec3 pick4(float r, vec3 a, vec3 b, vec3 c, vec3 d) { return r < 0.25 ? a : r < 0.5 ? b : r < 0.75 ? c : d; }
      void main() {
        vec3 N = normalize(vN), Tc = cross(vec3(0.0, 1.0, 0.0), N);
        vec3 T = dot(Tc, Tc) > 1e-6 ? normalize(Tc) : vec3(1.0, 0.0, 0.0);
        vec3 D = normalize(vP - uCamObj);
        vec3 dims = vec3(vCell.z, vCell.w, vRoom.x);
        vec3 p = vec3((dot(vP, T) - vCell.x) / vCell.z, (vP.y - vCell.y) / vCell.w, 0.0);
        vec3 ds = vec3(dot(D, T), D.y, max(-dot(D, N), 1e-3)) / dims;
        // Axis-aligned sight lines must also have a finite slab intersection.
        vec3 invRay = (step(vec3(0.0), ds) * 2.0 - 1.0) / max(abs(ds), vec3(1e-6));
        vec3 tt = (step(0.0, ds) - p) * invRay;
        float t = min(min(tt.x, tt.y), tt.z);
        vec3 h = clamp(p + ds * t, 0.0, 1.0);
        float sd = vRoom.y, kind = vRoom.z;
        float r1 = h1(sd), r2 = h1(sd + 1.7), r3 = h1(sd + 3.1), r4 = h1(sd + 5.3), r5 = h1(sd + 7.9), r6 = h1(sd + 9.4), r7 = h1(sd + 11.2);
        vec3 wallC = pick4(r1, vec3(0.86, 0.81, 0.7), vec3(0.64, 0.71, 0.76), vec3(0.7, 0.74, 0.6), vec3(0.88, 0.74, 0.62));
        vec3 floorC = r2 < 0.55 ? vec3(0.42, 0.27, 0.15) * (0.85 + 0.15 * step(0.5, fract(h.x * 9.0))) : vec3(0.52, 0.47, 0.42);
        vec3 ceilC = vec3(0.9, 0.88, 0.84);
        bool tinted = kind > 3.5; // (4: an office behind a tower's tinted curtain wall)
        bool shop = kind > 0.5 && kind < 1.5, office = (kind > 1.5 && kind < 2.5) || tinted, diner = kind > 2.5 && kind < 3.5;
        bool cafe = shop && kind > 1.1;
        if (shop || diner) { floorC = mix(vec3(0.75), vec3(0.18), step(0.5, mod(floor(h.x * 10.0) + floor(h.z * 8.0), 2.0))); wallC = pick4(r1, vec3(0.92, 0.9, 0.84), vec3(0.95, 0.88, 0.72), vec3(0.78, 0.86, 0.84), vec3(0.94, 0.94, 0.94)); }
        if (cafe) {
          wallC = mix(vec3(.22,.31,.28),vec3(.81,.59,.36),r3);
          floorC = vec3(.32,.19,.11) * (.78 + .22 * step(.5,fract(h.x * 22.)));
        }
        if (diner) { wallC = h.y < 0.3 ? vec3(0.7, 0.1, 0.1) : vec3(0.93, 0.9, 0.82); floorC = mix(vec3(0.85), vec3(0.08), step(0.5, mod(floor(h.x * 14.0) + floor(h.z * 10.0), 2.0))); }
        if (office) { wallC = vec3(0.82, 0.83, 0.82); floorC = vec3(0.42, 0.44, 0.48); }
        vec3 col; float face;
        if (t == tt.z) { // the back wall, and what stands against it
          col = wallC * 0.88; face = 0.0;
          if (!shop && !diner && !office) {
            if (h.y < 0.3 && abs(h.x - 0.5) < 0.3) col = pick4(r3, vec3(0.35, 0.2, 0.16), vec3(0.2, 0.26, 0.34), vec3(0.45, 0.42, 0.36), vec3(0.28, 0.3, 0.22)) * (0.8 + 0.2 * step(0.22, h.y));
            if (abs(h.x - 0.32 - r4 * 0.36) < 0.09 && abs(h.y - 0.62) < 0.08) col = mix(vec3(0.22, 0.16, 0.1), pick4(r5, vec3(0.6, 0.5, 0.3), vec3(0.3, 0.45, 0.6), vec3(0.7, 0.62, 0.55), vec3(0.4, 0.5, 0.3)), step(abs(h.x - 0.32 - r4 * 0.36), 0.075) * step(abs(h.y - 0.62), 0.065));
          }
          if (office) { if (h.y < 0.36) col = vec3(0.35, 0.3, 0.26); if (abs(h.y - 0.6) < 0.12 && fract(h.x * 3.0) < 0.7) col = vec3(0.55, 0.52, 0.46); }
        } else if (t == tt.x) { col = wallC; face = 1.0; }
        else if (ds.y < 0.0) { col = floorC; face = 2.0; }
        else { col = ceilC; face = 3.0; }
        // shops: shelves of goods down the walls, a counter
        if (cafe && face < 1.5) {
          float u = face < .5 ? h.x : h.z;
          if (h.y < .34) col = vec3(.26,.12,.055) * (.68 + .32 * smoothstep(.0,.14,fract(u * 38.)));
          else if (h.y < .37) col = vec3(.61,.39,.19);
          else if (h.y > .45 && h.y < .73 && abs(u - .5) < .32) {
            vec2 panel = vec2(fract(u * 7. + .5), (h.y - .45)/.28);
            float line = step(.8,fract(panel.y * 7.)) * step(.14,panel.x) * step(panel.x,.77);
            col = mix(vec3(.048,.071,.06),vec3(.58,.53,.42),line);
          }
        } else if (shop && face < 1.5) {
          float u = face < 0.5 ? h.x : h.z, sh = fract(h.y * 5.0);
          if (h.y > 0.06 && h.y < 0.62) {
            float row = floor(h.y * 9.0), sh9 = fract(h.y * 9.0), item = floor(u * (40.0 + 20.0 * r3) + row * 3.1);
            vec3 goods = pick4(h1(item + row * 7.0 + sd), vec3(0.62, 0.32, 0.24), vec3(0.3, 0.4, 0.55), vec3(0.72, 0.66, 0.44), vec3(0.42, 0.5, 0.36));
            goods = mix(goods, vec3(0.55), 0.35) * (0.75 + 0.25 * h1(item * 1.7 + sd));
            col = sh9 < 0.14 ? vec3(0.28, 0.27, 0.26) : mix(goods, col * 0.7, step(0.82 - 0.3 * h1(item), sh9));
          }
        }
        if (diner && face < 0.5) { if (h.y < 0.32) col = vec3(0.6, 0.08, 0.08) * (0.8 + 0.2 * step(0.26, h.y)); if (abs(h.y - 0.34) < 0.02) col = vec3(0.8); }
        // A short cabinet, display counter or desk standing clear of the back
        // wall. Intersect its volume in room space so its sides and top
        // disocclude with the camera. Fade out before the distant window LOD.
        float eyeDist = length(vP - uCamObj);
        if (eyeDist < 82.0) {
          float reach = 1.0 - smoothstep(55.0, 82.0, eyeDist);
          float cx = 0.32 + 0.36 * r3, halfW = shop || diner ? 0.30 : 0.17 + 0.1 * r1;
          float front = shop ? 0.20 : 0.36 + 0.26 * r2;
          float high = min(0.48, (office ? 0.78 : shop || diner ? 1.05 : 0.62 + 0.56 * r4) / dims.y);
          vec3 low = vec3(cx - halfW, 0.0, front);
          vec3 extent = vec3(halfW * 2.0, high, 0.17);
          vec3 ta = (low - p) * invRay, tb = (low + extent - p) * invRay;
          vec3 ent = min(ta, tb), leave = max(ta, tb);
          float hit = max(ent.x, max(ent.y, ent.z));
          if (hit > 0.0 && hit < min(t, min(leave.x, min(leave.y, leave.z)))) {
            vec3 pt = p + ds * hit, q = (pt - low) / extent;
            vec3 wood = pick4(r7, vec3(0.29,0.15,0.08), vec3(0.44,0.32,0.21), vec3(0.19,0.22,0.24), vec3(0.58,0.53,0.42));
            vec3 surface = hit == ent.y ? wood * 1.42 : wood * (hit == ent.x ? 0.52 : 0.84);
            if (q.y > 0.91) surface = mix(surface, wallC, 0.28);
            else surface *= 0.55 + 0.45 * smoothstep(0.0, 0.22, q.y);
            col = mix(col, surface, reach);
            h = mix(h, pt, reach);
          } else if (face == 2.0) {
            vec2 gap = max(abs(h.xz - vec2(cx, front + 0.085)) - vec2(halfW, 0.085), 0.0);
            col *= 1.0 - 0.45 * reach * (1.0 - smoothstep(0.0, 0.08, length(gap)));
          }
        }
        // light: the daylight through the window, less of it deeper in; at night a ceiling lamp, or the TV
        float day = 1.0 - uNight;
        // (the polish pass, 2026-11-23: a city at 11 PM is mostly dark; whole floors lit together or not at all,
        // a building's floors told apart by where the pane is (its block frame) and its floor's height. Homes
        // and offices about 23% lit; shops and the diner by their own share, as built)
        float lit = step(r6, vRoom.w);
        if (!shop && !diner) {
          float fl = fract(sin(dot(vec3(floor(vP.x / 26.0), floor(vCell.y / max(vCell.w, 2.5) + 0.5), floor(vP.z / 26.0)), vec3(12.9898, 78.233, 37.719))) * 43758.5453);
          float pf = fl < 0.4 ? 0.04 : fl < 0.7 ? 0.15 : fl < 0.9 ? 0.45 : 0.8;
          lit = step(r6, pf);
        }
        float dk = h.z;
        vec3 light = day * uDayLight * mix(0.5, 0.14, dk) * (shop || diner ? 0.75 : 0.85);
        if (!cafe && (shop || office || diner) && face > 2.5) light += vec3(0.9, 0.95, 1.0) * step(0.86, fract(h.z * 3.0 + 0.2)) * step(abs(h.x - 0.5), 0.36) * (shop ? 0.9 : 0.6); // fluorescent tubes
        vec2 c2 = h.xz - vec2(0.5, 0.45);
        // (kept under the bloom's threshold: a lit room reads as a room, crisp; the bloom is for the ring, neon, lamps
        // and cars. Its light warm amber, a softer tungsten, or an office's cool white)
        float lamp = lit * uNight * (face > 2.5 ? 0.85 * (1.0 - smoothstep(0.0, 0.55, length(c2))) + 0.18 : 0.34 + 0.26 * (1.0 - h.z * 0.6));
        float rc = h1(sd + 13.7);
        vec3 lampC = office ? (rc < 0.5 ? vec3(0.82, 0.9, 1.0) : rc < 0.85 ? vec3(1.0, 0.86, 0.66) : vec3(1.0, 0.74, 0.46)) : shop ? vec3(0.95, 0.97, 1.0) : (rc < 0.55 ? vec3(1.0, 0.7, 0.4) : rc < 0.92 ? vec3(1.0, 0.82, 0.6) : vec3(0.85, 0.9, 1.0));
        if (cafe) {
          lampC = vec3(1.,.60,.31);
          light += vec3(.28,.15,.063) * (day + lit * uNight);
        }
        vec3 inside = col * (light + lampC * lamp * (shop || diner ? 1.1 : 0.85));
        if (!shop && !diner && lit < 0.5 && r7 < 0.12) inside += uNight * vec3(0.12, 0.18, 0.34) * (0.6 + 0.4 * sin(uTime * 7.0 + sd * 30.0) * sin(uTime * 2.3)); // a television
        // Dining rooms have milk-glass pendants in front of the counter.
        // Work in metres so each globe keeps its size across storefront widths.
        if (cafe && eyeDist < 52.0) {
          float reach = 1.0 - smoothstep(34.0,52.0,eyeDist);
          float pitch = dims.x / max(2.0, floor(dims.x / 2.1));
          float depth = min(.95, dims.z * .13);
          vec3 ray = ds * dims;
          float alongRay = depth / ray.z;
          vec3 at = p * dims + alongRay * ray;
          float x = (floor(at.x / pitch) + .5) * pitch;
          float y = min(dims.y - .55, 2.12 + .16 * r1);
          vec3 rel = vec3(x,y,depth) - p * dims;
          float nearT = dot(rel,ray);
          float gap = length(rel - ray * nearT);
          if (x > 0. && x < dims.x && nearT > 0. && nearT < t) {
            float on = .38 * day + lit * uNight;
            vec3 amber = vec3(1.,.57,.22);
            float core = 1. - smoothstep(.128,.147,gap);
            inside += amber * on * reach * .39 * exp(-5. * gap);
            if (at.y > y + .10 && abs(at.x - x) < (at.y < y + .20 ? .057 : .009))
              inside = mix(inside,vec3(.068,.047,.027),reach);
            inside = mix(inside,vec3(.38,.29,.17) * day + amber * on * (1.95 - 4.0 * gap),reach * core);
          }
        }
        // blinds and curtains, in the window's own plane
        float blind = step(r5, kind > 0.5 ? 0.15 : 0.45) * (0.15 + 0.7 * r4);
        if (p.y > 1.0 - blind) {
          float slat = 0.78 + 0.22 * smoothstep(0.0, 0.6, fract(p.y * vCell.w / 0.045));
          inside = vec3(0.84, 0.82, 0.76) * slat * (day * 0.5 * uDayLight + lit * uNight * vec3(0.9, 0.7, 0.45));
        }
        float cw = step(r7, kind > 0.5 ? 0.0 : 0.35) * (0.16 + 0.12 * r3);
        if (p.x < cw || p.x > 1.0 - cw) {
          vec3 cc = pick4(r2, vec3(0.75, 0.68, 0.55), vec3(0.55, 0.2, 0.18), vec3(0.3, 0.4, 0.55), vec3(0.85, 0.85, 0.8));
          inside = cc * (0.72 + 0.28 * sin(p.x * vCell.z * 42.0)) * (day * 0.48 * uDayLight + lit * uNight * vec3(0.95, 0.72, 0.45));
        }
        // the glass itself: the sky and the street in it, more at a grazing angle
        vec3 R = reflect(D, N);
        vec3 sky = R.y > 0.0 ? mix(uSkyHor, uSkyTop, pow(R.y, 0.55)) : mix(uSkyHor * 0.6, uGround, min(-R.y * 4.0, 1.0));
        // Approximate the opposite street on a plane beyond the glass.
        // One continuous reflection across panes instead of wrapping per UV.
        float along = dot(vP, T), distanceAcross = 34.0 / max(dot(R, N), 0.12);
        vec2 reflected = vec2(along, vP.y) + vec2(dot(R, T), R.y) * distanceAcross;
        float block = floor(reflected.x / 16.0);
        float roofLine = 6.0 + 27.0 * h1(block + floor(dot(vP, N) / 20.0));
        float blur = clamp(fwidth(reflected.y) + 0.6, 0.6, 6.0);
        float silhouette = (1.0 - smoothstep(roofLine - blur, roofLine + blur, reflected.y))
                         * smoothstep(-1.0, 1.0, reflected.y) * (1.0 - smoothstep(70.0, 150.0, eyeDist));
        vec2 grid = abs(fract(reflected / vec2(3.2, 3.5)) - 0.5);
        float panes = 1.0 - smoothstep(0.19, 0.32, max(grid.x, grid.y));
        vec3 street = mix(uGround * 0.55, uSkyHor * 0.49, panes * (1.0 - smoothstep(0.8, 2.3, blur)));
        sky = mix(sky, street, silhouette * 0.68);
        sky *= mix(1.0, 0.12, uNight);
        float grazing = 1.0 - clamp(dot(-D, N), 0.0, 1.0);
        float F = 0.05 + 0.95 * pow(grazing, 5.0);
        if (tinted) { inside *= 0.28 + 0.34 * uNight; F = 0.3 + 0.7 * pow(grazing, 3.0); sky *= mix(vec3(1.0), vTint * 1.7, 0.6); }
        float smudge = 0.9 + 0.1 * fract(sin(dot(floor(p.xy * vec2(vCell.z, vCell.w) * 3.0), vec2(12.9, 78.2))) * 4375.0);
        vec3 outc = inside * (1.0 - F) * smudge + sky * (F * 0.8 + 0.09);
        gl_FragColor = vec4(outc, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  mat.onBeforeRender = (renderer, scene, camera, geometry, object) => {
    mat.uniforms.uCamObj.value.copy(camera.position).applyMatrix4(_inv.copy(object.matrixWorld).invert());
  };
  return mat;
}
const _inv = new THREE.Matrix4();

// Awning canvas: four stripe patterns side by side (u 0-0.25, 0.25-0.5, ...), each across in u
function awningTexture() {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 64;
  const g = c.getContext('2d');
  const styles = [['#7d1a17', '#efe6d2'], ['#1f4f3a', '#ece4cc'], ['#25466e', '#f1ece0'], ['#a0521c', '#f0dfb8']];
  styles.forEach(([a, b], i) => {
    for (let s = 0; s < 16; s++) { g.fillStyle = s % 2 ? b : a; g.fillRect(i * 256 + s * 16, 0, 16, 64); }
  });
  const img = g.getImageData(0, 0, 1024, 64), d = img.data; // the weave and sun-fading
  for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - 0.5) * 18; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

// ---------------------------------------------------------------------------------- batches
const GLASS_ATTR = ['aCell', 'aRoom'];
export class Batch {
  constructor() { this.parts = new Map(); }

  // geometry in the building's frame, `m` its matrix into the block's frame; `color` a THREE.Color
  // or [r, g, b]; glass panes carry their room (see glassMaterial)
  add(key, geo, m, color = 0xffffff, room = null) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
    if (!g.attributes.normal) g.computeVertexNormals();
    const n = g.attributes.position.count;
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2));
    if (m) g.applyMatrix4(m);
    const c = color.isColor ? color : Array.isArray(color) ? new THREE.Color(...color) : new THREE.Color(color);
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    if (key === 'glass') {
      const cell = new Float32Array(n * 4), rm = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) { cell.set(room.cell, i * 4); rm.set(room.room, i * 4); }
      g.setAttribute('aCell', new THREE.BufferAttribute(cell, 4));
      g.setAttribute('aRoom', new THREE.BufferAttribute(rm, 4));
    }
    (this.parts.get(key) ?? this.parts.set(key, []).get(key)).push(g);
    return g;
  }

  // one mesh per material in each `cell` metres square: a mesh the length of two blocks is always in
  // view and in the shadow's box, so all of it was drawn twice a frame; cut into cells, the camera and
  // the shadow leave out what they can't see
  build(mats, opts) { return runSteps(this.buildSteps(mats, opts)); }
  // (`chunk`: at most that many parts in one mesh, so a merge never holds a frame up long: the
  // streamed blocks', city/Stream.js)
  // (`at`: where the cells' grid starts, x and z)
  *buildSteps(mats, { shadows = true, cell = 80, chunk = Infinity, at = [0, 0] } = {}) {
    const group = new THREE.Group(), _c = new THREE.Vector3();
    for (const [key, list] of this.parts) {
      const cells = new Map();
      for (const g of list) {
        g.computeBoundingBox();
        g.boundingBox.getCenter(_c);
        const k = `${Math.floor((_c.x - at[0]) / cell)},${Math.floor((_c.z - at[1]) / cell)}`;
        let arr = cells.get(k) ?? cells.set(k, [[]]).get(k);
        if (arr.at(-1).length >= chunk) arr.push([]);
        arr.at(-1).push(g);
      }
      for (const [k, runs] of cells) for (const geos of runs) {
        const geo = mergeGeometries(geos, false);
        if (!geo) { console.warn('city: could not merge', key); continue; }
        geo.computeBoundingSphere();
        const mesh = new THREE.Mesh(geo, mats[key]);
        mesh.name = `city_${key}`;
        mesh.userData.cell = k;
        mesh.castShadow = shadows && !NO_SHADOW.test(key);
        mesh.receiveShadow = true;
        group.add(mesh);
        yield;
      }
    }
    return group;
  }
}
export { GLASS_ATTR };

// A Batch's small trim gathered by material and colour as it's added, each gathering one part when it's flushed (the
// residential streets' rework, 2026-11-24: a block of houses was thousands of window rails, sills, door panels, fence
// posts and pickets, each a part of its own, and a material's mesh holds `chunk` of them: the near trim came to a dozen
// draws a block; Stream.js wraps a block of lots' batch in one). Glass (its rooms) and everything else go straight on.
const SINK_KEYS = new Set(['paint', 'iron', 'concrete', 'metal', 'dark', 'tile', 'lamp', 'roadpaint', 'patio']);
export class Sink {
  constructor(batch) { this.batch = batch; this.parts = batch.parts; this.lists = new Map(); }
  add(key, geo, m, color = 0xffffff, room = null) {
    if (room || !SINK_KEYS.has(key)) return this.batch.add(key, geo, m, color, room);
    const c = color.isColor ? color : Array.isArray(color) ? new THREE.Color(...color) : new THREE.Color(color);
    const k = `${key}|${c.r.toFixed(3)},${c.g.toFixed(3)},${c.b.toFixed(3)}`;
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    if (m) g.applyMatrix4(m);
    (this.lists.get(k) ?? this.lists.set(k, { key, c, list: [] }).get(k)).list.push(g);
    return g;
  }
  // into the batch: each gathering one part
  flush() {
    for (const { key, c, list } of this.lists.values()) {
      const g = list.length === 1 ? list[0] : mergeGeometries(list, false);
      if (g) this.batch.add(key, g, null, c);
    }
    this.lists.clear();
    return this.batch;
  }
}
// what the batches draw that casts no shadow worth its draw: glass and lamps (light comes through, or from them),
// and what's flat on a wall or the ground (signs and their lit faces, glow planes, road paint, floor tiles and
// decals: the polish pass, 2026-11-23, when the sun's wider box took in another 50 of them; and the painted trim,
// frames, sills and fascias, a street's worth of them 116 k shadow triangles: the walls' shadows are what show)
const NO_SHADOW = /^(glass|clearGlass|lamp|wheelLamp|sign\d*|signLit\d*|glow|roadpaint|patio|checker|decal|paint|lawn|pavers|water)$/;
