// What Coast City's build can have begun before it's wanted, in workers (city/OffThread.js, city/CityWorker.js), while
// the city's props load (Ferris.js loadCity): the terrain's grids and Highway 1's geometry, neither of which needs a
// prop. The build takes each when it comes to it, or works it out itself if it isn't there (no workers, one failed,
// a build that didn't begin them).
import { ahead } from './OffThread.js';
import { adoptTerrain, terrainReady } from './Terrain.js';

const terrain = ahead('terrain'), highway = ahead('highway');
export function beginCity() {
  if (!terrainReady()) terrain.start().then(() => adoptTerrain(terrain.take()));
  highway.start();
}
// (Ferris.buildAsync, before it builds: the grids in, if their bake was begun)
export const terrainIn = () => terrain.wait().then(() => adoptTerrain(terrain.take()));
// Highway 1's geometry (city/Landmarks.js), for buildHighway's `made`: a generator's steps, yielding while it's still
// coming (4 s at most) if `wait`, then what came, or null to work it out here. Only a build in slices waits (Ferris.
// buildAsync): one run straight through (Ferris.build) never lets the worker's answer in, and would wait out its 4 s.
export function* highwayMade(wait = false) {
  const t0 = performance.now();
  while (wait && highway.pending && performance.now() - t0 < 4000) yield;
  return highway.take();
}
