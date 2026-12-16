import { packAssets } from './tools/pack-assets.mjs';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import { writeFileSync, mkdirSync, rmSync } from 'node:fs';

// Dev-only: POST a PNG data URL to /__shot?name=x to save a canvas capture (used for testing
// when the browser is throttled and screenshots go stale). Set SHOT_DIR to choose the folder.
const shots = () => ({
  name: 'debug-shots',
  apply: 'serve',
  configureServer(server) {
    const dir = process.env.SHOT_DIR || 'shots';
    server.middlewares.use('/__shot', (req, res) => {
      let body = '';
      req.on('data', (c) => (body += c));
      req.on('end', () => {
        const name = new URL(req.url, 'http://x').searchParams.get('name') || 'shot';
        mkdirSync(dir, { recursive: true });
        writeFileSync(`${dir}/${name.replace(/[^\w-]/g, '')}.png`, Buffer.from(body.split(',')[1], 'base64'));
        res.end('ok');
      });
    });
  },
});

// tools/build-voices.mjs keeps its incremental hashes and pitch calibration beside
// the clips. Ship the playback manifest and clips, leaving that cache in public/.
const omitVoiceCache = {
  name: 'omit-voice-build-cache',
  apply: 'build',
  writeBundle({ dir }) {
    if (dir && resolve(dir) !== resolve('public')) {
      rmSync(resolve(dir, 'voices/build.json'), { force: true });
      packAssets(dir);
    }
  },
};

export default defineConfig({
  plugins: [shots(), omitVoiceCache],
  server: { port: 5173, strictPort: true },
  build: { chunkSizeWarningLimit: 6000 },
  worker: { format: 'es' }, // (city/CityWorker.js imports the city's layout modules and three)
});
