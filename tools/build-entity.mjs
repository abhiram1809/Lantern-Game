// The Life Entity, the white light (Part Ten): the user's model (assets/raw/Life-Entity-2m.glb, 2026-12-06: not Tripo,
// named parts in two figures side by side) cut into the game's two:
//
//   public/models/entity_chrysalis.glb   the chrysalis: the sleeper in its woven cage, its eye, the veil, the silk, the
//                                        silver edging (`Chrysalis`)
//   public/models/entity.glb             the winged form: its body and wings, its eyes, the lights at its knees, the
//                                        trailing vanes and the wing filaments behind it (`Ascendant`)
//
// Each figure is put on the ground at the origin (its group's turn in the file kept: it faces +Z), each mesh simplified to
// its own share (the sleeper's 1.24 M triangles and the winged form's 514 k are what's cut; the eyes and lights are kept),
// welded, quantized, its textures WebP. The game scales them (a half metre in the file).
//
//   node tools/build-entity.mjs        (DEBUG=1 lists each mesh before and after)
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, weld, quantize, dequantize, simplifyPrimitive, textureCompress } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { stat } from 'node:fs/promises';

const SRC = 'assets/raw/Life-Entity-2m.glb';
const DEBUG = !!process.env.DEBUG;
// each output: the group it keeps, and each mesh's triangle budget (by its name; an unlisted mesh is kept whole)
const OUT = [
  { file: 'public/models/entity_chrysalis.glb', group: 'Chrysalis', tris: { 'Sleeping form and woven cage': 90000, 'Orbital silk': 12000, 'Silver edging': 12000 } },
  { file: 'public/models/entity.glb', group: 'Ascendant', tris: { 'Winged form': 80000, 'Trailing vanes': 20000, 'Wing filaments': 20000 } },
];
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });

const count = (prim) => (prim.getIndices()?.getCount() ?? prim.getAttribute('POSITION').getCount()) / 3;
for (const out of OUT) {
  const doc = await io.read(SRC);
  const root = doc.getRoot(), scene = root.listScenes()[0];
  // (the other figure out)
  for (const n of scene.listChildren()) if (n.getName() !== out.group) n.dispose();
  const group = scene.listChildren()[0];
  await doc.transform(dequantize(), weld());
  // each mesh to its budget
  for (const node of group.listChildren()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const want = out.tris[node.getName()] ?? out.tris[mesh.getName()];
    for (const prim of mesh.listPrimitives()) {
      const before = count(prim);
      if (want && before > want) simplifyPrimitive(prim, { simplifier: MeshoptSimplifier, ratio: want / before, error: 0.004, lockBorder: false });
      if (DEBUG) console.log(`${out.group} ${node.getName().padEnd(30)} ${String(before).padStart(8)} -> ${count(prim)}`);
    }
  }
  // on the ground at the origin: its bounds' middle in x and z, their foot at y 0 (the group's own translation set so)
  const { getBounds } = await import('@gltf-transform/core');
  const b = getBounds(scene), t = group.getTranslation();
  group.setTranslation([t[0] - (b.min[0] + b.max[0]) / 2, t[1] - b.min[1], t[2] - (b.min[2] + b.max[2]) / 2]);
  const b2 = getBounds(scene);
  await doc.transform(
    prune(),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [1024, 1024], quality: 88 }),
    quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12 }),
  );
  // (written plain, quantized only: the source's meshopt compression wants a decoder on every loader that reads it)
  for (const ext of root.listExtensionsUsed()) if (ext.extensionName === 'EXT_meshopt_compression') ext.dispose();
  await io.write(out.file, doc);
  const tris = root.listMeshes().reduce((s, m) => s + m.listPrimitives().reduce((a, p) => a + count(p), 0), 0);
  console.log(`${out.file}: ${tris} tris, ${((await stat(out.file)).size / 1e6).toFixed(1)} MB, ${b2.max.map((v, i) => (v - b2.min[i]).toFixed(3)).join(' x ')} (file units)`);
}
