// A raw scan over the repo's 25 MB a file cut down to a copy that fits, for committing: the same model and its maps, its
// triangles simplified to `TRIS` (the build simplifies to 90k from there; 2 M is far past anything it can tell apart)
// and stored with meshopt's compression, as the originals came. Parallax-meshopt.glb was made the same way.
//   node tools/shrink-raw.mjs assets/raw/Laira.glb assets/raw/Laira-2m.glb [tris]
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { weld, simplify, reorder, quantize, meshopt } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { stat } from 'node:fs/promises';

const [src, out, trisArg] = process.argv.slice(2);
const TRIS = Number(trisArg ?? 2e6);
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(src);
const count = () => doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives()).reduce((a, p) => a + (p.getIndices()?.getCount() ?? 0) / 3, 0);
const before = count();
await doc.transform(
  weld(),
  simplify({ simplifier: MeshoptSimplifier, ratio: Math.min(1, TRIS / before), error: 0.0005 }),
  reorder({ encoder: MeshoptEncoder }),
  quantize(),
  meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
);
await io.write(out, doc);
const mb = (await stat(out)).size / 1e6;
console.log(`${out}: ${before} -> ${count()} triangles, ${mb.toFixed(1)} MB${mb > 25 ? '  (STILL OVER 25 MB)' : ''}`);
