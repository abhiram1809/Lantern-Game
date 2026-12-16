// Runtime performance adjustments leave the recorded files intact. Values are
// [presence frequency, boost dB, low-mid cut frequency, cut dB, output gain].
const profiles = {
  hal:       [2350, 1.2, 350, -1.6, .96],
  thought:   [1850, 1.0, 300, -1.1, .95],
  larfleeze: [1650, 1.8, 3900,-2.2, .94],
  sinestro:  [3600, 1.1, 270, -1.8, .95],
  hand:      [2100, 1.0, 450, -1.2, .98],
  dhand:     [2500, 1.7, 320, -2.0, .94],
  scar:      [3100, 1.9, 490, -2.0, .93],
  nekron:    [1950, 2.2, 220, -2.5, .94],
};

function deliveryRate({who,text,key}) {
  switch (who) {
    case 'hal': return text.includes('!') ? 1.045 : text.endsWith('?') ? 1.018 : 1;
    case 'thought': return .985;
    case 'larfleeze': return text.includes('!') ? 1.067 : text.includes('…') ? .974 : 1.015;
    case 'sinestro': return text.length < 24 ? .963 : .99;
    case 'hand': return key === 'handWt1' || key === 'handWt2' ? 1.052 : .975;
    case 'dhand': return .945;
    case 'scar': return .982;
    case 'nekron': return text.length < 30 ? .946 : .978;
    default: return 1;
  }
}

export function connectDialogue(ctx,src,out,clip) {
  const profile = profiles[clip.who];
  if (!profile) { src.connect(out); return 1; }
  const [presence,boost,low,cut,gain] = profile;
  const peak = (hz,db) => {
    const node = ctx.createBiquadFilter();
    node.type = 'peaking';
    node.frequency.value = hz;
    node.Q.value = .85;
    node.gain.value = db;
    return node;
  };
  // The new takes already have directed delivery. Preserve their original timing.
  const rate = clip.directed ? 1 : deliveryRate(clip);
  src.playbackRate.value = rate;
  const trim = ctx.createGain();
  trim.gain.value = gain;
  src.connect(peak(low,cut)).connect(peak(presence,boost)).connect(trim).connect(out);
  return rate;
}
