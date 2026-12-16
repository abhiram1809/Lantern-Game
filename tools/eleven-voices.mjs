// Offline only. No key, model client or billable requests in the game.
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { LINES } from '../src/story/lines.js';

const model = 'elevenlabs/eleven-v4';
const cast = {
  hal:'brian', thought:'brian', carol:'sarah', carolThought:'sarah', sinestro:'george',
  kilowog:'adam', ring:'alice', dad:'roger', tom:'will', guardian:'daniel',
};
const direction = {
  home1:'[sighs]', halHurt:'[concerned]', oath4:'[shouts]', carol1:'[dryly]',
  sin2:'[quietly, with contempt]', kwBack:'[chuckles]',
};
const args = new Set(process.argv.slice(2));
const render = args.has('--render');
const ids = [...new Set(process.env.ONLY?.split(',').map(k=>k.trim()) ?? Object.keys(direction))];
const folder = resolve(process.env.VOICE_TAKES || 'voice-takes');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const jobs = ids.map(key => {
  const line = LINES[key];
  if (!/^\w+$/.test(key) || !line || line.alien || !cast[line.who]) throw Error('No casting for '+key);
  const cue = direction[key] ?? (line.who.endsWith('hought') ? '[quietly]' : '');
  const input = [cue,line.text].filter(Boolean).join(' ');
  const request = { model, voice:cast[line.who], input, response_format:'mp3',
    timestamp_granularities:['word'], provider:{ only:['elevenlabs'] } };
  const id = hash(JSON.stringify(request));
  const stem = key+'-'+id.slice(0,12);
  return { key, line, request, id, file:stem+'.mp3', meta:join(folder,stem+'.json') };
});
const chars = jobs.reduce((sum,j)=>sum+[...j.request.input].length,0);
console.log('Eleven v4',jobs.length,'lines,',chars,'characters, estimated USD', (chars*.00008).toFixed(4));
console.log('All non-alien dialogue before delivery cues',Object.values(LINES).filter(l=>!l.alien).reduce((n,l)=>n+[...l.text].length,0),'characters');
if (!render) {
  for (const j of jobs) console.log(j.key,j.line.who,j.request.voice,j.request.input);
} else {
  if (!process.env.OPENROUTER_API_KEY) throw Error('Set OPENROUTER_API_KEY outside the game');
  const cap = Number(process.env.VOICE_MAX_CHARS ?? 500);
  if (!Number.isSafeInteger(cap) || chars > cap) throw Error('Selection exceeds VOICE_MAX_CHARS');
  if (spawnSync('ffmpeg',['-version']).status !== 0) throw Error('Install ffmpeg before rendering');
  mkdirSync(folder,{recursive:true});
  const takes = {};
  for (const job of jobs) {
    const {key,line,request,id,file,meta} = job, path = join(folder,file);
    if (existsSync(meta) && existsSync(path)) {
      const cached = JSON.parse(readFileSync(meta));
      if (cached.id === id && cached.sha256 === hash(readFileSync(path))) {
        takes[key] = cached;
        continue;
      }
    }
    const res = await fetch('https://openrouter.ai/api/v1/audio/speech',{
      method:'POST', redirect:'error', signal:AbortSignal.timeout(120000),
      headers:{ Authorization:'Bearer '+process.env.OPENROUTER_API_KEY,'Content-Type':'application/json' },
      body:JSON.stringify(request),
    });
    if (!res.ok) throw Error(key+' OpenRouter HTTP '+res.status);
    const data = await res.json();
    if (!data.audio || !data.words?.length) throw Error(key+' missing audio or word timings');
    const bytes = Buffer.from(data.audio,'base64');
    const clip = analyse(line,bytes,data.words);
    takes[key] = {id,file,model,voice:request.voice,sha256:hash(bytes),...clip};
    writeFileSync(path,bytes);
    writeFileSync(meta,JSON.stringify(takes[key]));
    console.log(key,clip.dur,'seconds',bytes.length,'bytes');
  }
  writeFileSync(join(folder,'takes.json'),JSON.stringify(takes,null,2));
}

function analyse({who,text},bytes,timings) {
  // Decoding is only for animation. Keep the returned MP3 unchanged.
  const pcm = spawnSync('ffmpeg',['-v','error','-f','mp3','-i','pipe:0','-ac','1','-ar','24000','-f','s16le','pipe:1'],
    {input:bytes,maxBuffer:32*1024*1024});
  if (pcm.status !== 0 || pcm.stdout.length < 2400) throw Error('Invalid MP3');
  const dur = pcm.stdout.length/48000;
  const levels = [];
  let env = 0;
  for (let i=0;i<pcm.stdout.length;i+=800) {
    let energy = 0;
    for (let j=i;j<Math.min(i+800,pcm.stdout.length);j+=2) energy += pcm.stdout.readInt16LE(j)**2;
    const rms = Math.sqrt(energy/400);
    env += (rms-env)*(rms>env ? .62 : .24);
    levels.push(env);
  }
  const peak = [...levels].sort((a,b)=>a-b)[Math.floor(levels.length*.95)];
  if (!(peak > 2)) throw Error('Silent take');
  const mouth = Buffer.from(levels.map((_,i)=>Math.round(255*Math.min(1,Math.max(0,(levels[i+1]??0)/peak-.055))))).toString('base64');
  const words = [];
  let cursor = 0, end = 0;
  for (const w of timings) {
    const start = Number(w.start), stop = Number(w.end);
    if (!(start >= 0 && stop >= start && stop <= dur+.2)) throw Error('Invalid word timing');
    end = Math.max(end,stop);
    const token = (w.word ?? w.text ?? '').replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu,'');
    if (!token) continue;
    const index = text.toLowerCase().indexOf(token.toLowerCase(),cursor);
    if (index < 0) continue;
    words.push([index,start]);
    cursor = index+token.length;
  }
  if (!words.length) throw Error('Cannot align subtitles');
  return { who,text,dur,end:Math.min(end,dur),words,mouth };
}
