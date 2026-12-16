// Offline only. No key, model client or billable requests in the game.
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { LINES } from '../src/story/lines.js';

const direct = process.argv.includes('--direct');
const model = direct ? 'eleven_v4' : 'elevenlabs/eleven-v4';
const envName = direct ? 'ELEVENLABS_API_KEY' : 'OPENROUTER_API_KEY';
// ElevenLabs Infinity voices for the direct endpoint.
const voiceIds = {
  roger:'gOupLcAkjEnguROwi4oS', callum:'fs2OqxduwXgp9foh2xjK', george:'6WwXjDDEMyNmFG95zycZ',
  harry:'10NkTYmU7tSz3Kkl3Lex', lily:'22N9cF8z0o7y23njdyaY', brian:'8dEUmyPMdDdK91vboYih',
};
const cast = {
  hal:'roger', thought:'roger', larfleeze:'callum', sinestro:'george',
  hand:'harry', dhand:'harry', scar:'lily', nekron:'brian',
};
const audition = ['home1','larOk1','sin3','handW2','scarWh1','nekNk2'];
const direction = {
  home1:'[mature, weary, wry]', halHurt:'[concerned]', halYes:'[hesitates]', oath4:'[shouts]',
  sin2:'[quietly, with contempt]', sin3:'[commanding, contemptuous]', sin4:'[coldly]',
  larOk1:'[raspy, furious]', larOk6:'[stunned]', larOk7:'[softly]', larOk8:'[sadly]',
  larOk16:'[bitter laugh]', larOk17:'[panicked]', larAo3:'[pleading]', larLz6:'[curious]',
  handW2:'[softly]', handW5:'[calling out]', handNk1:'[reverently]', handWt1:'[panicking]', handWt2:'[terrified]',
  scarWh1:'[coldly]', scarNk2:'[mocking]', scarEt1:'[reverently]',
  nekNk2:'[very low, resonant, slow]', nekNk4:'[commanding]', nekEt6:'[quietly]', nekWt3:'[incredulous]',
};
function delivery(key,line) {
  if (line.style === 'whisper') return '[whispers]';
  if (direction[key]) return direction[key];
  const shout = line.text.includes('!');
  switch (line.who) {
    case 'thought': return '[quietly]';
    case 'hal': return shout ? '[urgent]' : '';
    case 'sinestro': return shout ? '[sharply]' : '[commanding]';
    case 'larfleeze': return /^larOk(9|1[0-5])$/.test(key) ? '[wistfully]' : shout ? '[snarling]' : '[raspy]';
    case 'hand': return '[softly]';
    case 'dhand': return '[slow, hollow]';
    case 'scar': return '[cold, calm]';
    case 'nekron': return '[very low, resonant, slow]';
  }
}
const args = new Set(process.argv.slice(2));
const render = args.has('--render');
const selected = Object.keys(LINES).filter(k => !LINES[k].alien && Object.hasOwn(cast,LINES[k].who));
let ids = [...new Set(process.env.ONLY?.split(',').map(k=>k.trim()) ?? (args.has('--cast') ? selected : audition))];
// Resume from the checked-in takes without billing twice for identical speaker/text.
if (args.has('--remaining')) {
  if (!args.has('--cast') || process.env.ONLY) throw Error('Use --remaining with --cast and no ONLY');
  const {lines} = JSON.parse(readFileSync(new URL('../public/voices/manifest.json', import.meta.url), 'utf8'));
  const seen = new Set();
  ids = ids.filter(k => {
    const clip = lines[k];
    if (!clip || clip.text !== LINES[k].text || clip.who !== LINES[k].who) throw Error('Stale dialogue '+k);
    const signature = JSON.stringify([clip.who,clip.text]);
    if (clip.directed || seen.has(signature)) return false;
    seen.add(signature);
    return true;
  });
}
const folder = resolve(process.env.VOICE_TAKES || 'voice-takes');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const jobs = ids.map(key => {
  const line = LINES[key];
  if (!/^\w+$/.test(key) || !line || line.alien || !cast[line.who]) throw Error('No casting for '+key);
  const cue = delivery(key,line);
  const input = [cue,line.text].filter(Boolean).join(' ');
  const request = { model, voice:direct ? voiceIds[cast[line.who]] : cast[line.who], input, response_format:'mp3',
    timestamp_granularities:['word'], provider:{ only:['elevenlabs'] } };
  const id = hash(JSON.stringify(request));
  const stem = key+'-'+id.slice(0,12);
  return { key, line, request, id, file:stem+'.mp3', meta:join(folder,stem+'.json') };
});
const chars = jobs.reduce((sum,j)=>sum+[...j.request.input].length,0);
console.log('Eleven v4',jobs.length,'lines,',chars,'characters',direct ? '(direct ElevenLabs billing)' : 'estimated USD '+(chars*.00008).toFixed(4));
console.log('Six roles including thoughts and risen Hand',selected.length,'lines');
if (!render) {
  for (const j of jobs.slice(0,10)) console.log(j.key,j.line.who,j.request.voice,j.request.input);
} else {
  if (!process.env[envName]) throw Error('Set '+envName+' outside the game');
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
    const url = direct
      ? 'https://api.elevenlabs.io/v1/text-to-speech/'+request.voice+'/with-timestamps?output_format=mp3_44100_128'
      : 'https://openrouter.ai/api/v1/audio/speech';
    const auth = direct ? {'xi-api-key':process.env[envName]} : {Authorization:'Bearer '+process.env[envName]};
    const res = await fetch(url,{
      method:'POST', redirect:'error', signal:AbortSignal.timeout(120000),
      headers:{ ...auth,'Content-Type':'application/json' },
      body:JSON.stringify(direct ? {text:request.input,model_id:model} : request),
    });
    if (!res.ok) throw Error(key+' '+model+' HTTP '+res.status);
    const response = await res.json();
    const data = direct ? fromAlignment(response) : response;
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

function fromAlignment({audio_base64,alignment}) {
  if (!alignment) throw Error('Missing character alignment');
  const {characters,character_start_times_seconds:start,character_end_times_seconds:end} = alignment;
  const words = [];
  let first = -1, inTag = false;
  for (let i=0;i<=characters.length;i++) {
    const c = characters[i] ?? ' ';
    if (c === '[') inTag = true;
    if (inTag || /\s/.test(c)) {
      if (first !== -1) words.push({word:characters.slice(first,i).join(''),start:start[first],end:end[i-1]});
      first = -1;
    } else if (first === -1) first = i;
    if (c === ']') inTag = false;
  }
  return {audio:audio_base64,words};
}

