import { readFileSync, writeFileSync, unlinkSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { gzipSync, gunzipSync } from 'node:zlib';

// Only touch Vite's copied output. Keep the source MP3 frames, tags and gapless headers intact.
export function packAssets(dir) {
  const root = resolve(dir);
  if (root === resolve('public')) throw Error('Refusing to pack source assets');
  const totals = new Map();
  function pack(name, destination, group, optional = false) {
    const src = join(root,name), raw = readFileSync(src);
    const zip = gzipSync(raw,{ level:9 });
    if (!gunzipSync(zip).equals(raw)) throw Error('Round trip failed for ' + name);
    const useZip = !optional || zip.length < raw.length;
    const out = useZip ? zip : raw;
    const key = destination ?? 'voices/' + createHash('sha256').update(raw).digest('hex').slice(0,32) + (useZip ? '.pack' : '.mp3');
    const stats = totals.get(group) ?? { files:new Set(), bytes:0, saved:0, count:0 };
    totals.set(group,stats);
    stats.bytes += raw.length;
    stats.count++;
    stats.saved += raw.length;
    if (!stats.files.has(key)) {
      writeFileSync(join(root,key),out);
      stats.saved -= out.length;
      stats.files.add(key);
    } else if (!readFileSync(join(root,key)).equals(out)) throw Error('Asset hash collision');
    if (name !== key) unlinkSync(src);
    return key;
  }
  const voiceDir = join(root,'voices');
  const manifest = JSON.parse(readFileSync(join(voiceDir,'manifest.json'),'utf8'));
  const byName = new Map();
  for (const clip of Object.values(manifest.lines)) {
    const name = clip.file;
    if (!/^voices\/[\w.-]+\.mp3$/.test(name)) throw Error('Invalid clip path '+name);
    if (!byName.has(name)) byName.set(name,pack(name,null,'MP3',true));
    clip.file = byName.get(name);
  }
  writeFileSync(join(voiceDir,'manifest.json'),JSON.stringify(manifest));
  pack('voices/manifest.json','voices/manifest.pack','dialogue index');
  for (const name of readdirSync(join(root,'models/people'))) {
    if (name.endsWith('.glb')) pack('models/people/'+name,'models/people/'+name+'.pack','city people');
  }
  for (const [key,s] of totals) console.log('Packed',key,s.count,'files',s.bytes,'bytes, saved',s.saved,'bytes, unique',s.files.size);
}
