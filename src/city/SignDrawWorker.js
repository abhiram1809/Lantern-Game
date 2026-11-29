// A sign painted off the main thread (city/Signs.js, SignPages' painters): drawSign on an OffscreenCanvas of the
// sign's size, its pixels handed back (RGBA, rows from the top, as getImageData gives them).
import { drawSign } from './SignDraw.js';

self.onmessage = ({ data: { id, w, h, spec } }) => {
  try {
    const g = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true });
    drawSign(g, w, h, spec);
    const { data } = g.getImageData(0, 0, w, h);
    self.postMessage({ id, data: data.buffer }, [data.buffer]);
  } catch (e) {
    self.postMessage({ id, error: String(e?.message ?? e) });
  }
};
