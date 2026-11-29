// The Energy Blast tried on Oa's range (`#range`, Part Two): drones put up away from Kilowog, the blast armed on 3 and
// held on one of them, shots from the player's camera and from the side, and what it did. In the page on the dev server:
// `const T = await import('/tools/blast-test.js'); await T.run({ hold: 2.6 })`. Not shipped.
const G = () => window.__game;
const key = (c, on) => window.dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code: c }));
//   ground  aim at the floor 15 m ahead instead (a beam that keeps landing, to look at)
//   far     one tough drone 26 m off over the open deck (turned `turn` from where he faces), held on
export async function run({ hold = 2.6, prefix = 'bt_', shots = [0.4, 1.2, 2.2], side = true, ground = false, far = false, turn = Math.PI * 0.6 } = {}) {
  const g = G(), s = g.story, P = s.powers, p = s.player, cam = g.engine.camera, V3 = p.position.constructor;
  g.engine.paused = true;
  const step = (n = 1) => { for (let i = 0; i < n; i++) g.engine.frame(1 / 30, false); };
  // two drones off to his left, clear of Kilowog
  if (far) { p.camYaw += turn; step(30); }
  const f = new V3(Math.sin(p.yaw), 0, Math.cos(p.yaw)), left = new V3(f.z, 0, -f.x);
  for (const d of s.swarm.drones) if (d.alive) d.hit(999, d.position, new V3(0, 1, 0)); // (the last run's: downed, not removed under the swarm)
  step(45);
  const ds = far ? [s.swarm.spawn(p.position.clone().addScaledVector(f, 26).add(new V3(0, 4, 0)), 'target')] : [s.swarm.spawn(p.position.clone().addScaledVector(f, 12).addScaledVector(left, 9).add(new V3(0, 3, 0)), 'target'), s.swarm.spawn(p.position.clone().addScaledVector(f, 20).addScaledVector(left, 14).add(new V3(0, 5, 0)), 'target')];
  if (far) ds[0].health = ds[0].maxHealth = 400;
  step(10);
  if (P.selected !== 'blast') { key('Digit3', true); step(); key('Digit3', false); step(); }
  // (the camera turned and pitched until its look passes through the drone: the aim assist takes it from there)
  const tp = ground ? p.position.clone().addScaledVector(left, -6).addScaledVector(f, 14) : ds[0].position;
  p.camYaw = Math.atan2(p.position.x - tp.x, p.position.z - tp.z);
  for (let i = 0; i < 12; i++) {
    step(2);
    const d = g.story.director, dir = d.look.clone().sub(d.pos).normalize(), to = tp.clone().sub(d.pos).normalize();
    p.camPitch -= Math.asin(Math.max(-1, Math.min(1, to.y))) - Math.asin(Math.max(-1, Math.min(1, dir.y)));
    p.camYaw += Math.atan2(to.x, to.z) - Math.atan2(dir.x, dir.z);
  }
  step(10);
  const cv = g.engine.renderer.domElement, out = { charge0: P.charge, log: [], shots: [] };
  cv.dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true }));
  let t = 0, si = 0;
  while (t < hold) {
    step(); t += 1 / 30;
    if (si < shots.length && t >= shots[si]) { const n = `${prefix}${si}`; await g.shot(n, 1 / 30); out.shots.push(n); si++; }
    if (Math.round(t * 30) % 6 === 0) out.log.push(`${t.toFixed(1)} heat ${P.heat.toFixed(2)} charge ${P.charge.toFixed(1)} hp ${ds.map((d) => Math.round(d.health)).join('/')} ${P.blast ? 'on' : 'off'}${P.burned ? ' BURNED' : ''}`);
    await new Promise((r) => setTimeout(r, 0));
  }
  if (side && P.blast) {
    const b = P.blast, mid = b.from.clone().lerp(b.end_, 0.5), sd = b.end_.clone().sub(b.from).normalize().cross(new V3(0, 1, 0)).normalize();
    const keep = { p: cam.position.clone(), q: cam.quaternion.clone(), fov: cam.fov };
    cam.position.copy(mid).addScaledVector(sd, 7).add(new V3(0, 1, 0)); cam.lookAt(mid); cam.fov = 55; cam.updateProjectionMatrix();
    b.beam.userData.span(b.from, b.end_, cam, 0.3);
    g.engine.composer.render(0);
    await fetch(`/__shot?name=${prefix}side`, { method: 'POST', body: g.engine.renderer.domElement.toDataURL('image/png') });
    out.shots.push(`${prefix}side`);
    cam.position.copy(keep.p); cam.quaternion.copy(keep.q); cam.fov = keep.fov; cam.updateProjectionMatrix();
  }
  window.dispatchEvent(new MouseEvent('mouseup', { button: 0 }));
  step(40);
  out.log.push(`after: heat ${P.heat.toFixed(2)} burned ${P.burned} charge ${P.charge.toFixed(1)}`);
  return out;
}
