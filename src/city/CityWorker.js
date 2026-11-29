// Coast City's jobs off the main thread (city/OffThread.js runs each in a worker of its own): the terrain's grids
// (city/Terrain.js) and Highway 1's geometry (city/Highway.js), worked out from the layout as the main thread would,
// their typed arrays handed back. No scene here: plain data and three's maths.
import { runSteps } from '../engine/Slice.js';
import { bakeTerrain } from './Terrain.js';
import { generateHighway, packHighway } from './Highway.js';

// every typed array in what's sent, its buffer handed over (not copied)
function buffers(o, out = new Set()) {
  if (!o || typeof o !== 'object') return out;
  if (ArrayBuffer.isView(o)) { out.add(o.buffer); return out; }
  for (const v of Array.isArray(o) ? o : Object.values(o)) buffers(v, out);
  return out;
}

self.onmessage = ({ data: { job } }) => {
  try {
    let result;
    if (job === 'terrain') result = runSteps(bakeTerrain());
    else if (job === 'highway') result = packHighway(runSteps(generateHighway()));
    else throw new Error(`no such job: ${job}`);
    self.postMessage({ result }, [...buffers(result)]);
  } catch (e) {
    self.postMessage({ error: String(e?.stack ?? e) });
  }
};
