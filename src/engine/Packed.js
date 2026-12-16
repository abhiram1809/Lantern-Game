// Pages serves .pack as opaque bytes. Inflate once per clip/model in the existing loader caches.
export async function readAsset(url, options, onProgress) {
  const response = await fetch(url,options);
  if (!response.ok) throw Error('Asset unavailable ' + url);
  if (!url.split('?')[0].endsWith('.pack')) return response.arrayBuffer();
  if (typeof DecompressionStream === 'function' && response.body) {
    let stream = response.body;
    const total = Number(response.headers.get('content-length'));
    if (onProgress && total > 0) {
      let loaded = 0;
      stream = stream.pipeThrough(new TransformStream({
        transform(chunk,controller) {
          loaded += chunk.length;
          onProgress({ loaded,total,lengthComputable:true });
          controller.enqueue(chunk);
        },
      }));
    }
    return new Response(stream.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  }
  const { gunzipSync } = await import('three/addons/libs/fflate.module.js');
  return gunzipSync(new Uint8Array(await response.arrayBuffer())).buffer;
}
