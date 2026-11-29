// A figure's head from the views a model is reviewed by (front, three-quarter, profile, back, the eyes) and the
// whole figure, wherever it stands in the scene being drawn, as `$SHOT_DIR/<prefix><view>.png`. In the page on the dev
// server: `const H = await import('/tools/head-shots.js'); await H.heads('gan_', rig)`.
//   dist   the head's distance (metres, scaled by the figure's size)
//   at     how far up the head bone the views look (0 the bone, 1 its crown)
// Not shipped.
export async function heads(prefix, rig, { dist = 0.62, fov = 34, at = 0.5, body = true } = {}) {
  const g = window.__game, cam = g.engine.camera, V3 = cam.position.constructor;
  const keep = { p: cam.position.clone(), q: cam.quaternion.clone(), fov: cam.fov };
  rig.root.updateWorldMatrix(true, true);
  const s = rig.root.getWorldScale(new V3()).y;
  const fwd = new V3(0, 0, 1).transformDirection(rig.root.matrixWorld).setY(0).normalize();
  const turned = (a) => fwd.clone().applyAxisAngle(new V3(0, 1, 0), a);
  const head = rig.bonePosition('head', new V3()), neck = rig.bonePosition('neck', new V3());
  const mid = head.clone().addScaledVector(head.clone().sub(neck).normalize(), (0.12 + at * 0.1) * s * (rig.gu?.uHeadScale?.value ?? 1));
  const snap = async (name, look, from, f) => {
    cam.position.copy(from); cam.fov = f; cam.updateProjectionMatrix(); cam.up.set(0, 1, 0); cam.lookAt(look);
    g.engine.composer.render(0);
    await fetch(`/__shot?name=${prefix}${name}`, { method: 'POST', body: g.engine.renderer.domElement.toDataURL('image/png') });
    return `${prefix}${name}`;
  };
  const d = dist * s * 1.6, out = [];
  for (const [name, a, up] of [['front', 0, 0.05], ['three', 0.75, 0.08], ['profile', Math.PI / 2, 0.04], ['back', Math.PI * 0.8, 0.18], ['top', 0.3, 0.75]]) {
    out.push(await snap(name, mid, mid.clone().addScaledVector(turned(a), d).add(new V3(0, up * d, 0)), fov));
  }
  const eye = mid.clone().add(new V3(0, -0.1 * s * (rig.gu?.uHeadScale?.value ?? 1), 0)).addScaledVector(fwd, 0.04 * s);
  out.push(await snap('eyes', eye, eye.clone().addScaledVector(turned(0.25), d * 0.6), 30));
  if (body) {
    const hips = rig.bonePosition('hips', new V3());
    out.push(await snap('body', hips.clone().lerp(head, 0.45), hips.clone().addScaledVector(turned(0.5), 2.6 * s * 1.6).add(new V3(0, 0.25 * s, 0)), 40));
  }
  cam.position.copy(keep.p); cam.quaternion.copy(keep.q); cam.fov = keep.fov; cam.updateProjectionMatrix();
  return out;
}
