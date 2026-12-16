// Pages serves .pack as opaque bytes. Inflate once per clip/model in the existing loader caches.
export async function readAsset(url, options) {
  const response = await fetch(url,options);
  if (!response.ok) throw Error('Asset unavailable ' + url);
  if (!url.split('?')[0].endsWith('.pack')) return response.arrayBuffer();
  if (typeof DecompressionStream === 'function' && response.body) {
    return new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  }
  const { gunzipSync } = await import('three/addons/libs/fflate.module.js');
  return gunzipSync(new Uint8Array(await response.arrayBuffer())).buffer;
}
