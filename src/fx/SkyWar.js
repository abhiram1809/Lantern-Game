import * as THREE from 'three';

// The war over a city at night as it's seen from the streets (Part Eight's invasion): the two Corps as streaks of
// their light wheeling over the roofs, a green one now and then on a yellow one's tail (one instanced draw); flashes
// where they meet (one draw of points); and the fires below, seen from far off as glows over the roofs (one more).
// Unlit and additive, under the bloom's whites; brighter than the haze they're in, as lights are, a little dimmer far
// off for the depth.
const YELLOW = [1.45, 0.98, 0.16], GREEN = [0.3, 1.35, 0.45];
const _v = new THREE.Vector2();

export class SkyWar {
  // `centre` (x, z) and `spread`: the ground they wheel over; `floor` / `ceiling`: how high; `n` streaks, a share of
  // them `green`
  // (`chaseCol`: the chasers' colour, green by default; Part Ten's dead over Korugar are the black rings' pale violet, as
  // black can't be drawn in an additive streak)
  constructor({ centre, spread = 1500, n = 72, green = 0.22, floor = 140, ceiling = 430, seed = 7, chaseCol = GREEN } = {}) {
    let s = seed;
    const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
    this.group = new THREE.Group();
    this.group.name = 'skyWar';
    // the flights: each a circle over the city, rising and falling as it goes; a green one chases the yellow before it
    this.fl = [];
    for (let i = 0; i < n; i++) {
      const chase = i > 0 && rnd() < green;
      const prev = this.fl[i - 1];
      const f = chase && !prev.chase
        ? { ...prev, th: prev.th - 0.05 - rnd() * 0.05, col: chaseCol, chase: true, width: 2.2, len: prev.len * 0.8 }
        : {
            cx: centre.x + (rnd() - 0.5) * spread * 2, cz: centre.z + (rnd() - 0.5) * spread * 2,
            r: 120 + rnd() * 520, h: floor + rnd() * (ceiling - floor), th: rnd() * Math.PI * 2,
            speed: (70 + rnd() * 90) * (rnd() < 0.5 ? -1 : 1), bobA: 10 + rnd() * 50, bobW: 0.1 + rnd() * 0.3, ph: rnd() * 6.3,
            len: 40 + rnd() * 50, width: 2.6, col: rnd() < green * 0.4 ? chaseCol : YELLOW, chase: false,
          };
      this.fl.push(f);
    }
    const geo = new THREE.InstancedBufferGeometry();
    const quad = new THREE.PlaneGeometry(1, 1);
    geo.index = quad.index;
    geo.setAttribute('position', quad.getAttribute('position'));
    geo.setAttribute('uv', quad.getAttribute('uv'));
    this.aHead = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.aDir = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.aCol = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4);
    this.fl.forEach((f, i) => this.aCol.array.set([...f.col, f.width], i * 4));
    geo.setAttribute('aHead', this.aHead);
    geo.setAttribute('aDir', this.aDir);
    geo.setAttribute('aCol', this.aCol);
    geo.instanceCount = n;
    this.u = { uOn: { value: 0 } };
    const fade = /* glsl */ `float farFade(float d) { return mix(1.0, 0.4, smoothstep(600.0, 3200.0, d)); }`;
    const streaks = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        attribute vec3 aHead; attribute vec4 aDir; attribute vec4 aCol;
        uniform float uOn;
        varying vec2 vUv; varying vec3 vCol;
        ${fade}
        void main() {
          vec3 along = aDir.xyz, toCam = cameraPosition - aHead;
          float dist = length(toCam);
          vec3 sx = cross(along, toCam);
          float sl = length(sx);
          vec3 side = sl > 1e-4 ? sx / sl : vec3(1.0, 0.0, 0.0);
          // (never thinner than about a pixel and a half: dimmer for it, so a far one isn't a bar)
          float w = max(aCol.w, dist * 0.0018);
          vec3 p = aHead - along * aDir.w * (1.0 - uv.y) + side * (uv.x - 0.5) * w;
          vUv = uv;
          vCol = aCol.rgb * sqrt(aCol.w / w) * farFade(dist) * uOn;
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vUv; varying vec3 vCol;
        void main() {
          float across = 1.0 - abs(vUv.x - 0.5) * 2.0;
          float a = vUv.y * vUv.y * across * across + smoothstep(0.92, 1.0, vUv.y) * across * 0.5;
          gl_FragColor = vec4(vCol * a, 1.0);
        }`,
    }));
    streaks.frustumCulled = false;
    streaks.renderOrder = 2;
    this.group.add(streaks);
    // the flashes where they meet, and the fires' glows: points, sized in metres
    const points = (count) => {
      const g = new THREE.BufferGeometry();
      const pos = new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage);
      const col = new THREE.BufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage);
      g.setAttribute('position', pos);
      g.setAttribute('aCol', col);
      const m = new THREE.Points(g, new THREE.ShaderMaterial({
        uniforms: { ...this.u, uScale: { value: 600 }, uNear: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        vertexShader: /* glsl */ `
          attribute vec4 aCol; uniform float uScale, uOn, uNear;
          varying vec3 vCol;
          ${fade}
          void main() {
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            float d = -mv.z;
            // (a glow gives way to the fire itself as the camera comes close)
            vCol = aCol.rgb * farFade(d) * uOn * (uNear > 0.0 ? smoothstep(uNear, uNear * 2.5, d) : 1.0);
            gl_PointSize = aCol.a <= 0.0 ? 0.0 : min(aCol.a * uScale / max(1.0, d), 420.0);
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: /* glsl */ `
          varying vec3 vCol;
          void main() {
            float r = length(gl_PointCoord - 0.5) * 2.0;
            float a = pow(max(0.0, 1.0 - r), 2.2);
            if (a < 0.002) discard;
            gl_FragColor = vec4(vCol * a, 1.0);
          }`,
      }));
      m.frustumCulled = false;
      m.renderOrder = 2;
      this.group.add(m);
      return { m, pos, col, count };
    };
    this.flashes = points(16);
    this.flashes.life = new Float32Array(16);
    this.flashes.size = new Float32Array(16);
    this.flashes.next = 0;
    this.flashes.tints = [];
    this.glows = null;
    this.t = 0;
    this.on = 0;
    this.onFlash = null; // (pos): a flash, for its sound
  }

  // the fires' places, for their glows (`size` in metres)
  setGlows(list, size = 46) {
    if (this.glows) { this.glows.m.removeFromParent(); this.glows.m.geometry.dispose(); }
    const g = new THREE.BufferGeometry(), n = list.length;
    const pos = new THREE.BufferAttribute(new Float32Array(n * 3), 3), col = new THREE.BufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage);
    list.forEach((p, i) => pos.setXYZ(i, p.x, p.y + 5, p.z));
    g.setAttribute('position', pos);
    g.setAttribute('aCol', col);
    const m = new THREE.Points(g, this.flashes.m.material.clone());
    m.material.uniforms.uOn = this.u.uOn;
    m.material.uniforms.uNear.value = 70;
    m.frustumCulled = false;
    m.renderOrder = 2;
    this.group.add(m);
    this.glows = { m, pos, col, count: n, size, ph: list.map((_, i) => i * 1.7) };
  }

  update(dt, camera, renderer) {
    this.t += dt;
    this.u.uOn.value += (this.on - this.u.uOn.value) * Math.min(1, dt * 1.5);
    this.group.visible = this.u.uOn.value > 0.01;
    if (!this.group.visible) return;
    const t = this.t, H = this.aHead.array, D = this.aDir.array;
    this.fl.forEach((f, i) => {
      f.th += (f.speed / f.r) * dt;
      const c = Math.cos(f.th), s = Math.sin(f.th), bob = Math.sin(t * f.bobW + f.ph);
      H[i * 3] = f.cx + c * f.r; H[i * 3 + 1] = f.h + bob * f.bobA; H[i * 3 + 2] = f.cz + s * f.r;
      // (along its path: the circle's tangent, the bob's climb)
      const k = Math.sign(f.speed), dx = -s * k, dz = c * k, dy = (Math.cos(t * f.bobW + f.ph) * f.bobA * f.bobW) / Math.abs(f.speed);
      const l = Math.hypot(dx, dy, dz);
      D[i * 4] = dx / l; D[i * 4 + 1] = dy / l; D[i * 4 + 2] = dz / l; D[i * 4 + 3] = f.len;
    });
    this.aHead.needsUpdate = this.aDir.needsUpdate = true;
    // a flash at a chased one's head now and then (its chaser's hit), or where two pass
    const F = this.flashes;
    if (Math.random() < dt * 5) {
      const chasers = this.fl.map((f, i) => (f.chase ? i - 1 : -1)).filter((i) => i >= 0), i = chasers.length && Math.random() < 0.7 ? chasers[Math.floor(Math.random() * chasers.length)] : Math.floor(Math.random() * this.fl.length);
      const j = F.next++ % F.count;
      F.pos.setXYZ(j, H[i * 3], H[i * 3 + 1], H[i * 3 + 2]);
      F.life[j] = 1;
      F.size[j] = 18 + Math.random() * 26;
      F.tints[j] = this.fl[i + 1]?.chase || Math.random() < 0.5 ? GREEN : YELLOW;
      this.onFlash?.(new THREE.Vector3(H[i * 3], H[i * 3 + 1], H[i * 3 + 2]));
    }
    for (let j = 0; j < F.count; j++) {
      if (F.life[j] <= 0) { F.col.setW(j, 0); continue; }
      F.life[j] -= dt * 2.6;
      const k = Math.max(0, F.life[j]), c = F.tints[j];
      // (white-hot as it bursts, its colour as it goes)
      const w = k * k;
      F.col.setXYZW(j, (c[0] + w * 0.6) * k, (c[1] + w * 0.6) * k, (c[2] + w * 0.6) * k, F.size[j] * (1.4 - 0.4 * k));
    }
    F.pos.needsUpdate = F.col.needsUpdate = true;
    // the fires' glows, flickering
    const G = this.glows;
    if (G) {
      for (let i = 0; i < G.count; i++) {
        const fl = 0.82 + 0.12 * Math.sin(t * 7.3 + G.ph[i]) + 0.06 * Math.sin(t * 17.1 + G.ph[i] * 3);
        G.col.setXYZW(i, 0.55 * fl, 0.2 * fl, 0.04 * fl, G.size);
      }
      G.col.needsUpdate = true;
    }
    // (the points' size in pixels a metre at unit distance: half the drawing buffer's height over tan(fov / 2))
    const scale = (renderer?.getDrawingBufferSize(_v).y ?? 960) / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    F.m.material.uniforms.uScale.value = scale;
    if (G) G.m.material.uniforms.uScale.value = scale;
  }

  dispose() {
    this.group.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
    this.group.removeFromParent();
  }
}
