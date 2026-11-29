import * as THREE from 'three';

export const NOISE_GLSL = /* glsl */ `
  float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
  float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash12(i), hash12(i + vec2(1, 0)), f.x), mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), f.x), f.y);
  }
  float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 6; i++) { s += a * vnoise(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }
`;

export const PRESETS = {
  storm: { top: 0x05070c, horizon: 0x1a2130, bottom: 0x040506, sun: 0x9fb4d8, sunDir: [0.4, 0.5, -0.8], sunSize: 0.0004, glow: 0.25, cloud: 0.75, cloudColor: 0x0b0e14, cloudLit: 0x35405a, stars: 0.0 },
  night: { top: 0x04070d, horizon: 0x1b2433, bottom: 0x05070a, sun: 0xdfe8ff, sunDir: [-0.25, 0.55, -0.8], sunSize: 0.0009, glow: 0.6, cloud: 0.58, cloudColor: 0x0c1018, cloudLit: 0x6d7a94, stars: 1.0 },
  // a clear morning after the storm (the apartment), and the desert at mid-morning (Ferris Aircraft)
  morning: { top: 0x3d72b6, horizon: 0xcbdcea, bottom: 0x7d847c, sun: 0xfff0d2, sunDir: [0.8, 0.32, -0.3], sunSize: 0.0016, glow: 1.1, cloud: 0.32, cloudColor: 0xc4cfdc, cloudLit: 0xffffff, stars: 0.0 },
  desert: { top: 0x2c66b0, horizon: 0xd9e2e6, bottom: 0xb59a7a, sun: 0xfff6e4, sunDir: [-0.35, 0.72, -0.5], sunSize: 0.0012, glow: 0.8, cloud: 0.16, cloudColor: 0xdde5ee, cloudLit: 0xffffff, stars: 0.0 },
  // dusk over the desert east of Coast City: the sun low in the west, the sky going to rose and slate
  dusk: { top: 0x24406e, horizon: 0xf0a578, bottom: 0x5c4636, sun: 0xd8955e, sunDir: [-0.86, 0.1, 0.22], sunSize: 0.0009, glow: 1.2, cloud: 0.3, cloudColor: 0xa8746a, cloudLit: 0xffd2a0, stars: 0.0 },
  // first light over the desert (Part Six's morning at Ferris): the sun just up in the east, rose and grey
  dawn: { top: 0x2b3f6a, horizon: 0xf3b48e, bottom: 0x584640, sun: 0xffc994, sunDir: [0.88, 0.09, -0.32], sunSize: 0.001, glow: 1.3, cloud: 0.3, cloudColor: 0x8e7484, cloudLit: 0xffd6b0, stars: 0.0 },
  // Ysmault (Sector 666): a dead world under a swollen red sun low over its cliffs
  ysmault: { top: 0x14070a, horizon: 0x6e2a18, bottom: 0x160806, sun: 0xff7448, sunDir: [-0.72, 0.16, -0.62], sunSize: 0.006, glow: 1.6, cloud: 0.22, cloudColor: 0x2e100c, cloudLit: 0x8c3c22, stars: 0.35 },
  // Korugar: a hazed amber afternoon under a big white-gold sun, a violet zenith
  korugarNight: { top: 0x07051a, horizon: 0x3a2346, bottom: 0x120a10, sun: 0xd8d2ff, sunDir: [-0.5, 0.42, -0.6], sunSize: 0.0016, glow: 0.7, cloud: 0.35, cloudColor: 0x1a1222, cloudLit: 0x6a5a8a, stars: 1.0 },
  qward: { top: 0x020103, horizon: 0x2a0c34, bottom: 0x050206, sun: 0x120418, sunDir: [0.3, 0.32, -0.9], sunSize: 0.012, glow: 2.4, cloud: 0.55, cloudColor: 0x0a040e, cloudLit: 0x6a2a7a, stars: 0.35 },
  korugar: { top: 0x2c2f52, horizon: 0xe2a978, bottom: 0x3a2c2a, sun: 0xfff1cc, sunDir: [0.62, 0.24, -0.58], sunSize: 0.0042, glow: 1.5, cloud: 0.3, cloudColor: 0x7c5c60, cloudLit: 0xffd6a4, stars: 0.0 },
  // Zamaron (Part Seven): a long rose evening under a pale sun, the zenith already violet and starred
  zamaron: { top: 0x140828, horizon: 0xc27aa6, bottom: 0x3a1c30, sun: 0x9a8290, sunDir: [0.52, 0.2, -0.83], sunSize: 0.0022, glow: 0.95, cloud: 0.36, cloudColor: 0x7a3e6e, cloudLit: 0xffc4e4, stars: 0.5 },
  // Varva, Sector 786 (Part Nine's `remnants`): a cold dusk, the sky a deep teal over an amber band, the sun low in the west
  varva: { top: 0x0d2230, horizon: 0xc8905a, bottom: 0x2a2018, sun: 0xffb87a, sunDir: [-0.9, 0.1, -0.25], sunSize: 0.0018, glow: 1.4, cloud: 0.34, cloudColor: 0x5a4a48, cloudLit: 0xf2b27a, stars: 0.25 },
  // Odym, Sector 1 (Part Nine's `odym`): a clear high morning over the clouds, the sky deep blue overhead and pale at the edge
  odym: { top: 0x2a68b8, horizon: 0xd6ecf4, bottom: 0xa9c4d6, sun: 0xfff4de, sunDir: [0.42, 0.62, -0.66], sunSize: 0.0018, glow: 1.0, cloud: 0.26, cloudColor: 0xdbe6f0, cloudLit: 0xffffff, stars: 0.0 },
  // Okaara, the Vega system (Part Nine's `okaara`): a dry hazed afternoon, amber dust low down and a steel-blue zenith,
  // Vega's blue-white sun high in the south-west
  okaara: { top: 0x26466e, horizon: 0xd8a86e, bottom: 0x4a3018, sun: 0xeef4ff, sunDir: [-0.5, 0.62, 0.42], sunSize: 0.0034, glow: 1.2, cloud: 0.22, cloudColor: 0xa47a52, cloudLit: 0xfff0d8, stars: 0.0 },
  // Ryut, Sector 666 (Part Nine's sting): a dead world's night that isn't quite, the sky black over a dull violet-grey
  // band, a small white sun far off and cold
  ryut: { top: 0x020203, horizon: 0x2a2630, bottom: 0x09080a, sun: 0xd8dce8, sunDir: [0.55, 0.18, -0.8], sunSize: 0.0012, glow: 0.7, cloud: 0.4, cloudColor: 0x0a090c, cloudLit: 0x3a3644, stars: 0.6 },
  sunset: { top: 0x3a5d8a, horizon: 0xffb070, bottom: 0x6b4a32, sun: 0xffd6a0, sunDir: [0.0, 0.08, -1], sunSize: 0.002, glow: 2.2, cloud: 0.35, cloudColor: 0xd08a6a, cloudLit: 0xffe0b0, stars: 0.0 },
};

// The sky's colour looking along `dir` (its gradient and the sun's glow, as the shader paints them; no clouds
// or stars): what the haze should be where the ground meets it (scenes/DayCycle.js).
export function skyColor(u, dir, out) {
  const h = dir.y, sd = Math.max(0, dir.dot(u.uSunDir.value));
  if (h > 0) out.copy(u.uHorizon.value).lerp(u.uTop.value, Math.sqrt(h)); else out.copy(u.uHorizon.value).lerp(u.uBottom.value, Math.pow(-h, 0.35));
  const g = u.uGlow.value, k = Math.pow(sd, 18) * g * 0.6 + Math.pow(sd, 4) * g * 0.08;
  return out.add(_glow.copy(u.uSunColor.value).multiplyScalar(k));
}
const _glow = new THREE.Color();

export function createSky(preset = 'night', radius = 450) {
  const p = PRESETS[preset];
  const uniforms = {
    uTop: { value: new THREE.Color(p.top) }, uHorizon: { value: new THREE.Color(p.horizon) }, uBottom: { value: new THREE.Color(p.bottom) },
    uSunColor: { value: new THREE.Color(p.sun) }, uSunDir: { value: new THREE.Vector3(...p.sunDir).normalize() },
    uSunSize: { value: p.sunSize }, uGlow: { value: p.glow }, uCloud: { value: p.cloud },
    uCloudColor: { value: new THREE.Color(p.cloudColor) }, uCloudLit: { value: new THREE.Color(p.cloudLit) },
    uStars: { value: p.stars }, uTime: { value: 0 }, uFlash: { value: 0 }, uFlashTint: { value: new THREE.Color(0.55, 0.6, 0.8) },
    uDisc: { value: 1 }, // (the sun's disc: 0 while the sky's drawn for the image light, fx/SkyEnv.js)
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() { vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTop, uHorizon, uBottom, uSunColor, uSunDir, uCloudColor, uCloudLit, uFlashTint;
      uniform float uSunSize, uGlow, uCloud, uStars, uTime, uFlash, uDisc;
      varying vec3 vDir;
      ${NOISE_GLSL}
      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 col = h > 0.0 ? mix(uHorizon, uTop, pow(h, 0.5)) : mix(uHorizon, uBottom, pow(-h, 0.35));
        if (uStars > 0.0 && h > 0.0) {
          vec2 sp = d.xz / (h + 0.25) * 260.0;
          float s = hash12(floor(sp));
          float tw = 0.6 + 0.4 * sin(uTime * 3.0 + s * 90.0);
          col += vec3(0.85, 0.9, 1.0) * step(0.9965, s) * tw * uStars * smoothstep(0.0, 0.25, h) * smoothstep(0.42, 0.1, length(fract(sp) - 0.5));
        }
        float sd = dot(d, uSunDir);
        col += uSunColor * (smoothstep(1.0 - uSunSize, 1.0 - uSunSize * 0.5, sd) * 4.0 * uDisc + pow(max(sd, 0.0), 18.0) * uGlow * 0.6 + pow(max(sd, 0.0), 4.0) * uGlow * 0.08);
        if (h > -0.03) {
          vec2 uv = d.xz / (h + 0.14) * 0.9 + vec2(uTime * 0.006, uTime * 0.0025);
          float n = fbm(uv * 1.3);
          float c = smoothstep(1.0 - uCloud - 0.12, 1.0 - uCloud + 0.38, n);
          float lit = pow(max(sd, 0.0), 5.0) * (1.0 - c * 0.5) + (n - 0.5) * 0.4;
          vec3 cc = mix(uCloudColor, uCloudLit, clamp(lit + uFlash * 1.5, 0.0, 1.5));
          col = mix(col, cc, c * smoothstep(-0.03, 0.12, h));
        }
        col += uFlash * uFlashTint * 0.25;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 48, 24), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  mesh.userData.uniforms = uniforms;
  mesh.userData.isSky = true;
  return mesh;
}
