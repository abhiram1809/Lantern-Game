// The tear Nekron opens into the dimension the Guardians hid the Entity in (Part Ten's rework, 2026-12-11; the comics': "a
// dimensional tear in the Earth"). A ragged opening hung upright in the air, and through it another place with depth: a
// white-gold space of fog and drifting motes, roots of light running in from everywhere to the chrysalis curled far inside.
// That place is a scene of its own (`pocket`), drawn each frame with the game's camera into a target of its own and shown
// through the opening by the screen's place: it's built behind the opening in the world's own coordinates, so it moves
// with the camera as if it really were there, and only the opening shows it. Its edge: burnt black lips, a white-hot rim.
import * as THREE from 'three';
import { glowTexture } from './Textures.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }

export class Breach {
  // `at` the opening's foot (its middle at the ground), `facing` the yaw its front looks along, `h` and `w` its size open
  constructor(engine, { at, facing = 0, h = 9, w = 4.2, depth = 26 } = {}) {
    this.engine = engine;
    this.at = at.clone();
    this.facing = facing;
    this.h = h; this.w = w; this.depth = depth;
    this.open = 0;
    this.flash = 0; // (a burst of its light out over the street as it tears, 0 to 1: `flashOut`)
    this.time = { value: 0 };
    const f = V(Math.sin(facing), 0, Math.cos(facing));
    this.front = f;
    this.mid = at.clone().add(V(0, h * 0.55, 0));
    // ---- the pocket: everything behind the opening, in the world's own frame
    const pk = (this.pocket = new THREE.Scene());
    pk.background = new THREE.Color(0.05, 0.03, 0.015);
    const back = this.mid.clone().addScaledVector(f, -depth); // (deep in: where the chrysalis hangs)
    this.deep = back;
    // the space: a sphere round it, from a pale gold where the light is to a soft white, banded slowly
    const sky = new THREE.Mesh(new THREE.SphereGeometry(120, 48, 24), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uTime: this.time, uC: { value: back }, uIn: { value: f.clone().negate() } },
      vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        varying vec3 vD; uniform float uTime; uniform vec3 uIn;
        float h(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
        float n(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(h(i), h(i + vec3(1, 0, 0)), f.x), mix(h(i + vec3(0, 1, 0)), h(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(h(i + vec3(0, 0, 1)), h(i + vec3(1, 0, 1)), f.x), mix(h(i + vec3(0, 1, 1)), h(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
        void main() {
          vec3 d = vD;
          float bands = n(d * 3.0 + vec3(0.0, uTime * 0.03, 0.0)) * 0.6 + n(d * 7.0 - uTime * 0.05) * 0.4;
          // (the light is behind the chrysalis as the opening sees it, deep in: a well of gold-white there, falling off to a
          // dim amber all round and near dark behind the one looking in, so the space has a far end and sides)
          float toward = max(0.0, dot(d, uIn));
          float well = pow(toward, 14.0), core = pow(toward, 260.0);
          vec3 c = mix(vec3(0.035, 0.022, 0.01), vec3(0.13, 0.085, 0.04), smoothstep(-0.3, 0.8, dot(d, uIn)));
          c = mix(c, vec3(0.4, 0.3, 0.16), well * (0.55 + 0.45 * bands));
          c += vec3(0.95, 0.85, 0.66) * core + vec3(0.2, 0.15, 0.08) * pow(toward, 40.0);
          c *= 0.75 + 0.5 * bands;
          gl_FragColor = vec4(c, 1.0);
        }`,
    }));
    sky.position.copy(back);
    pk.add(sky);
    // the roots of light: curves in from all round to the chrysalis, thinning as they come, each lit along its length
    const r = rng(9), roots = [];
    for (let i = 0; i < 46; i++) {
      const dir = V(r() - 0.5, (r() - 0.5) * 1.4, r() - 0.5).normalize();
      if (dir.dot(f) > 0.55) dir.addScaledVector(f, -1.2).normalize(); // (none straight at the opening)
      const a = back.clone().addScaledVector(dir, 40 + r() * 50), b = back.clone().addScaledVector(dir, 1.5);
      const mid = a.clone().lerp(b, 0.5).add(V((r() - 0.5) * 14, (r() - 0.5) * 10, (r() - 0.5) * 14));
      roots.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([a, mid, b]), 40, 0.05 + r() * 0.16, 5, false));
    }
    const rootMat = new THREE.ShaderMaterial({
      uniforms: { uTime: this.time },
      // (solid strands, dark near and lighter as they go off into the light, so they stand against it; along each its light
      // running in toward the chrysalis in pulses, brighter the nearer it gets)
      vertexShader: 'varying vec2 vUv; varying float vD; varying vec3 vN; void main(){ vUv = uv; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'varying vec2 vUv; varying float vD; varying vec3 vN; uniform float uTime; void main(){ float pulse = smoothstep(0.75, 1.0, 0.5 + 0.5 * sin(vUv.x * 26.0 - uTime * 3.0)); float rim = pow(1.0 - abs(vN.z), 2.0); vec3 c = vec3(0.07, 0.05, 0.025) * (0.6 + 0.8 * rim); c += vec3(1.0, 0.84, 0.55) * (0.04 + 0.5 * pulse) * (0.2 + 0.8 * vUv.x * vUv.x); float far = 1.0 - exp(-max(0.0, vD - 6.0) / 38.0); c = mix(c, vec3(0.5, 0.39, 0.22), far * 0.8); gl_FragColor = vec4(c, 1.0); }',
    });
    for (const g of roots) { const m = new THREE.Mesh(g, rootMat); pk.add(m); }
    // the motes: thousands, slow, toward the chrysalis
    const N = 2400, pos = new Float32Array(N * 3), seed = new Float32Array(N);
    for (let i = 0; i < N; i++) { const d = V(r() - 0.5, r() - 0.5, r() - 0.5).normalize(), k = 3 + Math.pow(r(), 0.6) * 60; pos.set([back.x + d.x * k, back.y + d.y * k * 0.7, back.z + d.z * k], i * 3); seed[i] = r(); }
    const mg = new THREE.BufferGeometry();
    mg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    mg.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    const motes = new THREE.Points(mg, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: this.time, uC: { value: back }, uMap: { value: glowTexture('rgba(255,255,255,1)', 'rgba(255,240,200,0)') } },
      vertexShader: 'attribute float aSeed; uniform float uTime; uniform vec3 uC; varying float vA; void main(){ vec3 d = position - uC; float k = fract(aSeed + uTime * 0.012 * (0.5 + aSeed)); vec3 p = uC + d * (1.0 - k * 0.85); vA = smoothstep(0.0, 0.1, k) * (1.0 - smoothstep(0.8, 1.0, k)); vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_PointSize = clamp(90.0 / -mv.z, 1.0, 10.0); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform sampler2D uMap; varying float vA; void main(){ gl_FragColor = vec4(vec3(1.0, 0.95, 0.8) * texture2D(uMap, gl_PointCoord).a * vA * 0.7, 1.0); }',
    }));
    motes.frustumCulled = false;
    pk.add(motes);
    // banks of light at every depth round it (big soft sprites: their parallax as the camera moves is the space's depth)
    const cloudMap = glowTexture('rgba(255,250,235,1)', 'rgba(255,220,160,0.18)');
    const shadeMap = glowTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0)');
    for (let i = 0; i < 34; i++) {
      const d = V(r() - 0.5, (r() - 0.5) * 0.8, r() - 0.5).normalize(), k = 8 + r() * 55;
      // (some of them lit, some of them dark banks in front of the light: the space's depth is the one behind the other)
      const dark = i % 3 === 0;
      const sp = new THREE.Sprite(dark
        ? new THREE.SpriteMaterial({ map: shadeMap, color: new THREE.Color(0.12, 0.08, 0.04), transparent: true, depthWrite: false, opacity: 0.38 })
        : new THREE.SpriteMaterial({ map: cloudMap, color: new THREE.Color(0.9, 0.78, 0.55).multiplyScalar(0.12 + r() * 0.18), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.5 }));
      sp.position.copy(back).addScaledVector(d, k);
      sp.scale.setScalar(8 + r() * 22);
      sp.renderOrder = dark ? 1 : 2;
      pk.add(sp);
    }
    // a glow round where it sleeps, and the light on it
    this.core = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,255,255,1)', 'rgba(255,230,180,0.2)'), color: new THREE.Color(0.9, 0.8, 0.6), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.24 }));
    this.core.position.copy(back);
    this.core.scale.setScalar(11);
    pk.add(this.core);
    pk.add(new THREE.HemisphereLight(0xfff2d8, 0x8a7550, 0.9));
    const key = new THREE.DirectionalLight(0xffffff, 1.4);
    key.position.copy(this.mid).addScaledVector(f, 10).add(V(0, 8, 0));
    key.target.position.copy(back);
    pk.add(key, key.target);
    // ---- the opening, in the world: its outline a lens with ragged lips, opened by `open`
    const target = (this.target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: true }));
    this.uniforms = { uPocket: { value: target.texture }, uRes: { value: new THREE.Vector2(1, 1) }, uTime: this.time, uOpen: { value: 0 } };
    const shape = (s, rag) => {
      const pts = [], n = 64;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2, y = Math.sin(a), x = Math.cos(a);
        const jag = 1 + rag * (0.5 * Math.sin(a * 11 + 1.7) + 0.3 * Math.sin(a * 23 + 0.4) + 0.2 * Math.sin(a * 47 + 2.2));
        // (a lens: wide in its middle, to points top and bottom)
        pts.push(new THREE.Vector2(x * (w / 2) * Math.pow(Math.abs(Math.cos(Math.asin(y))), 0.6) * jag * s, y * (h / 2) * (1 + rag * 0.05 * Math.sin(a * 7))));
      }
      return new THREE.Shape(pts);
    };
    const hole = new THREE.Mesh(new THREE.ShapeGeometry(shape(1, 0.12), 2), new THREE.ShaderMaterial({
      uniforms: this.uniforms, depthWrite: true, transparent: false,
      vertexShader: 'varying vec2 vL; void main(){ vL = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform sampler2D uPocket; uniform vec2 uRes; uniform float uTime, uOpen;
        varying vec2 vL;
        void main() {
          vec2 uv = gl_FragCoord.xy / uRes;
          // (a shimmer in it near the lips)
          uv += 0.003 * vec2(sin(vL.y * 9.0 + uTime * 2.3), cos(vL.x * 11.0 - uTime * 1.9));
          vec3 c = texture2D(uPocket, uv).rgb;
          gl_FragColor = vec4(c * (0.75 + 0.25 * uOpen), 1.0);
        }`,
    }));
    const rim = new THREE.Mesh(new THREE.ShapeGeometry((() => { const o = shape(1.18, 0.2); o.holes.push(new THREE.Path(shape(0.98, 0.12).getPoints(64))); return o; })(), 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.3, 1.2, 1.0), transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    const lips = new THREE.Mesh(new THREE.ShapeGeometry((() => { const o = shape(1.42, 0.34); o.holes.push(new THREE.Path(shape(1.12, 0.2).getPoints(64))); return o; })(), 2), new THREE.MeshBasicMaterial({ color: 0x050407, transparent: true, opacity: 0.92, depthWrite: false, side: THREE.DoubleSide }));
    rim.position.z = 0.01; lips.position.z = -0.01;
    const g = (this.group = new THREE.Group());
    g.add(lips, hole, rim);
    g.position.copy(this.mid);
    g.rotation.y = facing;
    g.scale.set(0.001, 0.001, 1);
    g.visible = false;
    this.hole = hole; this.rim = rim;
    this.light = new THREE.PointLight(0xfff0d8, 0, 40, 1.6);
    this.light.position.copy(this.mid).addScaledVector(f, 2.2);
    this.halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,255,255,1)', 'rgba(255,235,200,0.25)'), color: new THREE.Color(1, 0.95, 0.85), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0 }));
    this.halo.position.copy(this.mid).addScaledVector(f, 0.3);
    this.halo.scale.set(w * 3.2, h * 1.6, 1);
    this._s = new THREE.Vector2();
  }

  // into the world's scene
  addTo(scene) { scene.add(this.group, this.light, this.halo); return this; }

  // 0 shut .. 1 open
  setOpen(k) {
    this.open = k;
    this.group.visible = k > 0.001;
    const e = Math.max(0.001, k);
    this.group.scale.set(Math.max(0.001, Math.pow(e, 1.4)), Math.max(0.001, Math.min(1, e * 1.6)), 1);
    this.uniforms.uOpen.value = k;
    this.light.intensity = 3.2 * k + 40 * this.flash;
    this.halo.material.opacity = 0.08 * k;
    this.rim.material.opacity = 0.85 * Math.min(1, k * 2.5);
  }

  // each frame it's open: the pocket drawn from the game's camera into its target
  update(dt, camera) {
    this.time.value += dt;
    if (this.flash > 0) { this.flash = Math.max(0, this.flash - dt / 0.9); this.light.intensity = 3.2 * this.open + 40 * this.flash * this.flash; }
    if (!this.group.visible) return;
    const r = this.engine.renderer, s = r.getDrawingBufferSize(this._s);
    const w = Math.max(4, Math.floor(s.x * 0.6)), h = Math.max(4, Math.floor(s.y * 0.6));
    if (this.target.width !== w || this.target.height !== h) this.target.setSize(w, h);
    this.uniforms.uRes.value.set(s.x, s.y);
    camera.updateMatrixWorld();
    const prev = r.getRenderTarget(), auto = r.autoClear;
    r.setRenderTarget(this.target);
    r.autoClear = true;
    r.render(this.pocket, camera);
    r.setRenderTarget(prev);
    r.autoClear = auto;
  }

  dispose() { this.target.dispose(); this.pocket.traverse((o) => { o.geometry?.dispose?.(); o.material?.dispose?.(); }); }
}
