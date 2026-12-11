// Part Ten's death and life (the user's rework, 2026-12-11: "the grass and flowers dying, colour flooding back into the
// picture... I need that level of detailing to actually be there"). One field over a stretch of ground, painted by its
// sources each frame and kept: a map seen from above (`res` texels over `size` metres from x0, z0), r how dead the ground
// is there (0 to 1), g how far past itself life has grown (0 to 1). Death's sources (Nekron, the black battery) eat life and
// raise death; life's (the Entity, the white light) do the opposite: where they meet is the fight, drawn. Each source's
// front is ragged (fingers of it reaching ahead of the rest: noise in the world's x and z), and it creeps at its `rate` a
// second. What reads it: Engine's ScenePass, which drains or floods every pixel's colour by where it is in the world (its
// depth taken back to a place) and cracks the ground under death; fx/Meadow.js's grass and flowers; and anything on the
// CPU through `at(x, z)` (a coarse copy painted by the same rule without the noise: the lamps going out as it reaches them).
// A scene that has one sets `scene.userData.field = field`.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const MAX = 8;
const NOISE_GLSL = /* glsl */ `
  float fHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float fNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(fHash(i), fHash(i + vec2(1.0, 0.0)), f.x), mix(fHash(i + vec2(0.0, 1.0)), fHash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float fFbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * fNoise(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }
`;

// what a consumer's shader needs to read the field: its uniforms (shared with every material that reads it: give them
// `field.uniforms`) and `fieldAt(xz)` (death, life; nothing outside the map)
export const FIELD_GLSL = /* glsl */ `
  uniform sampler2D uField;
  uniform vec4 uFieldRect; // (x0, z0, size, on)
  ${NOISE_GLSL}
  vec2 fieldAt(vec2 xz) {
    vec2 uv = (xz - uFieldRect.xy) / uFieldRect.z;
    if (uFieldRect.w < 0.5 || uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return vec2(0.0);
    return texture2D(uField, uv).rg;
  }
`;

export class LifeField {
  constructor(engine, { x0 = -64, z0 = -64, size = 128, res = 512 } = {}) {
    this.engine = engine;
    const rt = () => new THREE.WebGLRenderTarget(res, res, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping });
    this.rts = [rt(), rt()];
    this.flip = 0;
    this.x0 = x0; this.z0 = z0; this.size = size;
    this.uniforms = { uField: { value: this.rts[0].texture }, uFieldRect: { value: new THREE.Vector4(x0, z0, size, 1) } };
    this.sources = [];
    // (the sky's own share: no depth to put it anywhere, so the scene says how dead or alive the sky is)
    this.sky = new THREE.Vector2(0, 0);
    this.strength = 1;
    this.src = Array.from({ length: MAX }, () => new THREE.Vector4());
    this.srcK = Array.from({ length: MAX }, () => new THREE.Vector4());
    this.paint = new FullScreenQuad(new THREE.ShaderMaterial({
      uniforms: { tPrev: { value: null }, uRect: { value: this.uniforms.uFieldRect.value }, uDt: { value: 0 }, uCount: { value: 0 }, uSrc: { value: this.src }, uSrcK: { value: this.srcK }, uSet: { value: new THREE.Vector2(-1, -1) } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform sampler2D tPrev; uniform vec4 uRect; uniform float uDt; uniform int uCount;
        uniform vec4 uSrc[${MAX}]; uniform vec4 uSrcK[${MAX}]; uniform vec2 uSet;
        varying vec2 vUv;
        ${NOISE_GLSL}
        void main() {
          vec2 xz = uRect.xy + vUv * uRect.z;
          vec2 c = texture2D(tPrev, vUv).rg;
          if (uSet.x >= 0.0) c = uSet; // (a reset: the whole map to one state)
          for (int i = 0; i < ${MAX}; i++) {
            if (i >= uCount) break;
            vec4 s = uSrc[i], k = uSrcK[i]; // (s: where, and its reach; k: death a second, life a second, the front's raggedness, a hard edge)
            float d = length(xz - s.xz);
            // the front: a slow wobble round it and fingers of it out ahead (ridged noise), so it never reads as a circle
            float wob = fFbm(xz * 0.13 + float(i) * 5.7) - 0.5;
            float fing = pow(1.0 - abs(fNoise(xz * 0.42 + float(i) * 3.1) * 2.0 - 1.0), 3.0);
            float reach = s.w * (1.0 + wob * k.z) + fing * k.z * s.w * 0.35;
            float inside = smoothstep(reach + 0.5 + k.w, reach - 0.5 - k.w, d);
            c.r = clamp(c.r + (k.x - k.y * 1.6) * inside * uDt, 0.0, 1.0);
            c.g = clamp(c.g + (k.y - k.x * 1.6) * inside * uDt, 0.0, 1.0);
          }
          gl_FragColor = vec4(c, 0.0, 1.0);
        }`,
      depthTest: false, depthWrite: false,
    }));
    // the CPU's copy, coarse, without the noise
    this.n = 64;
    this.cpu = new Float32Array(this.n * this.n * 2);
    this.resetTo = null;
    this.reset(0, 0);
  }

  // a source: `at` a vector or a function giving one, `r` its reach (a number or a function), `death`/`life` how fast a
  // second it changes the ground inside its front, `ragged` how far the front wanders (a share of its reach)
  add({ at, r = 6, death = 0, life = 0, ragged = 0.35, edge = 0 } = {}) {
    const s = { at, r, death, life, ragged, edge, on: true };
    this.sources.push(s);
    return s;
  }
  remove(s) { const i = this.sources.indexOf(s); if (i >= 0) this.sources.splice(i, 1); }
  clear() { this.sources.length = 0; }

  // the whole map to one state (on the next update)
  reset(death = 0, life = 0) {
    this.resetTo = [death, life];
    for (let i = 0; i < this.n * this.n; i++) { this.cpu[i * 2] = death; this.cpu[i * 2 + 1] = life; }
  }

  // how dead and how alive the ground is at x, z, from the CPU's copy: { death, life }
  at(x, z, out = { death: 0, life: 0 }) {
    const n = this.n, u = ((x - this.x0) / this.size) * n - 0.5, v = ((z - this.z0) / this.size) * n - 0.5;
    const i = Math.max(0, Math.min(n - 2, Math.floor(u))), j = Math.max(0, Math.min(n - 2, Math.floor(v)));
    const fu = Math.max(0, Math.min(1, u - i)), fv = Math.max(0, Math.min(1, v - j));
    const g = (a, b, k) => this.cpu[((j + b) * n + (i + a)) * 2 + k];
    for (const [k, key] of [[0, 'death'], [1, 'life']]) out[key] = (g(0, 0, k) * (1 - fu) + g(1, 0, k) * fu) * (1 - fv) + (g(0, 1, k) * (1 - fu) + g(1, 1, k) * fu) * fv;
    return out;
  }

  update(dt) {
    const live = this.sources.filter((s) => s.on).slice(0, MAX);
    const pos = (s) => (typeof s.at === 'function' ? s.at() : s.at);
    const reach = (s) => (typeof s.r === 'function' ? s.r() : s.r);
    live.forEach((s, i) => { const p = pos(s); this.src[i].set(p.x, p.y, p.z, Math.max(0.01, reach(s))); this.srcK[i].set(s.death, s.life, s.ragged, s.edge); });
    // the CPU's copy, by the same rule
    if (dt > 0 && live.length) {
      const n = this.n, cell = this.size / n;
      for (const s of live) {
        const p = pos(s), r = reach(s), r2 = (r + 1) * (r + 1);
        const i0 = Math.max(0, Math.floor((p.x - r - 1 - this.x0) / cell)), i1 = Math.min(n - 1, Math.ceil((p.x + r + 1 - this.x0) / cell));
        const j0 = Math.max(0, Math.floor((p.z - r - 1 - this.z0) / cell)), j1 = Math.min(n - 1, Math.ceil((p.z + r + 1 - this.z0) / cell));
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
          const x = this.x0 + (i + 0.5) * cell, z = this.z0 + (j + 0.5) * cell, d2 = (x - p.x) ** 2 + (z - p.z) ** 2;
          if (d2 > r2) continue;
          const k = Math.min(1, Math.max(0, (r + 0.5 - Math.sqrt(d2)) / 1.0)), o = (j * n + i) * 2;
          this.cpu[o] = Math.min(1, Math.max(0, this.cpu[o] + (s.death - s.life * 1.6) * k * dt));
          this.cpu[o + 1] = Math.min(1, Math.max(0, this.cpu[o + 1] + (s.life - s.death * 1.6) * k * dt));
        }
      }
    }
    if (!live.length && !this.resetTo) return;
    const r = this.engine.renderer, m = this.paint.material.uniforms;
    m.tPrev.value = this.rts[this.flip].texture;
    m.uDt.value = dt;
    m.uCount.value = live.length;
    m.uSet.value.set(...(this.resetTo ?? [-1, -1]));
    this.resetTo = null;
    const prev = r.getRenderTarget();
    this.flip ^= 1;
    r.setRenderTarget(this.rts[this.flip]);
    this.paint.render(r);
    r.setRenderTarget(prev);
    this.uniforms.uField.value = this.rts[this.flip].texture;
  }

  dispose() { for (const t of this.rts) t.dispose(); this.paint.dispose(); }
}
