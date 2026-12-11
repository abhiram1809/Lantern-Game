// A figure's mouth shut and open, and its middle (where a jaw put in the wrong units would move), from the front and
// the side, as `$SHOT_DIR/<prefix><view>.png`. In the page: `const J = await import('/tools/jaw-shots.js');
// await J.jaws('scar_', rig)`. Not shipped.
export async function jaws(prefix, rig, { open = [0, 1], dist = 0.55, fov = 30, sides = false, mid = true } = {}) {
  const g = window.__game, cam = g.engine.camera, V3 = cam.position.constructor;
  const keep = { p: cam.position.clone(), q: cam.quaternion.clone(), fov: cam.fov };
  rig.root.updateWorldMatrix(true, true);
  const s = rig.root.getWorldScale(new V3()).y;
  const fwd = new V3(0, 0, 1).transformDirection(rig.root.matrixWorld).setY(0).normalize();
  const side = new V3(fwd.z, 0, -fwd.x);
  const head = rig.bonePosition('head', new V3()), hips = rig.bonePosition('hips', new V3());
  const mw = rig.u.uMouth.value, mouth = rig.root.localToWorld(new V3(0, mw.x, mw.z * 0.7)); // (the seam, off the feet: the bind pose's metres)
  const snap = async (name, look, from, f) => {
    cam.position.copy(from); cam.fov = f; cam.updateProjectionMatrix(); cam.up.set(0, 1, 0); cam.lookAt(look);
    g.engine.composer.render(0);
    await fetch(`/__shot?name=${prefix}${name}`, { method: 'POST', body: g.engine.renderer.domElement.toDataURL('image/png') });
    return `${prefix}${name}`;
  };
  const out = [], j0 = rig.u.uJaw.value;
  for (const k of open) {
    rig.u.uJaw.value = k;
    const tag = `j${Math.round(k * 100)}`;
    out.push(await snap(`${tag}_front`, mouth, mouth.clone().addScaledVector(fwd, dist * s).add(new V3(0, 0.02 * s, 0)), fov));
    out.push(await snap(`${tag}_three`, mouth, mouth.clone().addScaledVector(fwd, dist * s * 0.75).addScaledVector(side, dist * s * 0.6), fov));
    if (sides) {
      out.push(await snap(`${tag}_threeR`, mouth, mouth.clone().addScaledVector(fwd, dist * s * 0.75).addScaledVector(side, -dist * s * 0.6), fov));
      out.push(await snap(`${tag}_prof`, mouth, mouth.clone().addScaledVector(fwd, dist * s * 0.2).addScaledVector(side, -dist * s), fov));
    }
    if (mid) out.push(await snap(`${tag}_mid`, hips, hips.clone().addScaledVector(fwd, 1.4 * s).addScaledVector(side, 0.5 * s), 40));
  }
  rig.u.uJaw.value = j0;
  cam.position.copy(keep.p); cam.quaternion.copy(keep.q); cam.fov = keep.fov; cam.updateProjectionMatrix();
  return out;
}
