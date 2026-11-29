// A shop sign's lettering, painted on a 2D canvas (city/Signs.js puts it in its page): no imports, nothing but the
// canvas, so a worker can paint it on an OffscreenCanvas (city/SignDrawWorker.js) as the main thread would.
export const FONTS = {
  serif: '"Didot", "Bodoni 72", "Georgia", serif',
  slab: '"Rockwell", "American Typewriter", "Courier New", serif',
  sans: '"Futura", "Avenir Next Condensed", "Helvetica Neue", Arial, sans-serif',
  condensed: '"Avenir Next Condensed", "Helvetica Neue", "Arial Narrow", sans-serif',
  script: '"Brush Script MT", "Snell Roundhand", "Apple Chancery", cursive',
  deco: '"Copperplate", "Futura", "Gill Sans", sans-serif',
};

export const FONT_OF = (f) => FONTS[f] ?? f ?? FONTS.serif;

// Fit text to a box: the biggest size up to `max` that fits the width
function fit(g, text, font, maxW, max) {
  let s = max;
  g.font = `${font.weight ?? 700} ${s}px ${font.face}`;
  while (g.measureText(text).width > maxW && s > 8) { s -= 2; g.font = `${font.weight ?? 700} ${s}px ${font.face}`; }
  return s;
}

// A shop sign. style 'board' (a painted board with a border), 'lightbox' (a lit panel), 'letters'
// (painted straight on the wall's colour), 'neon' (tubes on a dark backing).
export function drawSign(g, w, h, { text, sub = '', style = 'board', bg = '#1d3b2a', fg = '#f2e6c8', accent = null, font = 'serif', weight = 700, wear = 0.5, vertical = false }) {
  const face = FONTS[font] ?? font;
  if (style !== 'letters') { g.fillStyle = bg; g.fillRect(0, 0, w, h); } // (letters on a wall: the wall shows round them)
  if (style === 'board' || style === 'lightbox') {
    const b = Math.max(4, h * 0.06);
    g.strokeStyle = accent ?? fg;
    g.lineWidth = b * 0.5;
    g.strokeRect(b, b, w - 2 * b, h - 2 * b);
  }
  if (style === 'lightbox') { // a glow from inside the panel, brightest in the middle
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, 'rgba(255,255,255,0.0)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.18)'); gr.addColorStop(1, 'rgba(255,255,255,0.0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  }
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  if (vertical) { // a blade sign: the letters one under another
    const n = text.length, step = h / (n + 0.4), size = Math.min(w * 0.78, step * 0.86);
    g.font = `${weight} ${size}px ${face}`;
    for (let i = 0; i < n; i++) {
      const y = step * (i + 0.7);
      if (style === 'neon') { g.shadowColor = fg; g.shadowBlur = size * 0.25; g.strokeStyle = fg; g.lineWidth = Math.max(2, size * 0.08); g.strokeText(text[i], w / 2, y); g.shadowBlur = 0; g.fillStyle = 'rgba(255,255,255,0.45)'; g.fillText(text[i], w / 2, y); }
      else { g.fillStyle = fg; g.fillText(text[i], w / 2, y); }
    }
    return;
  }
  const main = sub ? h * 0.56 : h * 0.7;
  const s = fit(g, text, { face, weight }, w * 0.9, main);
  const y = sub ? h * 0.4 : h * 0.53;
  if (style === 'neon') {
    g.shadowColor = fg; g.shadowBlur = h * 0.12;
    g.strokeStyle = fg; g.lineWidth = Math.max(2, s * 0.07);
    g.strokeText(text, w / 2, y);
    g.shadowBlur = h * 0.05; g.fillStyle = '#fff'; g.globalAlpha = 0.5; g.fillText(text, w / 2, y); g.globalAlpha = 1;
    g.shadowBlur = 0;
  } else {
    if (style !== 'letters') { g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillText(text, w / 2 + s * 0.04, y + s * 0.05); }
    g.fillStyle = fg;
    g.fillText(text, w / 2, y);
  }
  if (sub) {
    fit(g, sub.toUpperCase(), { face: FONTS.sans, weight: 600 }, Math.min(w * 0.82, s * sub.length * 0.5), h * 0.17);
    g.fillStyle = accent ?? fg;
    g.fillText(sub.toUpperCase(), w / 2, h * 0.79);
  }
  // sun, salt air and years: faded, flecked, a few chips out of the paint (read where the sign is: the pixels
  // ignore the canvas's transform, and a page's corner was worn again for every sign put on it), the same each time
  // the sign's drawn (seeded by its words and size)
  if (wear > 0) {
    const { e: ox, f: oy } = g.getTransform(), img = g.getImageData(ox, oy, w, h), d = img.data;
    let s = 2166136261; // (FNV-1a of its words, then mulberry32)
    for (const c of `${text}|${sub}|${w}|${h}`) s = Math.imul(s ^ c.charCodeAt(0), 16777619);
    const rnd = () => {
      s = (s + 0x6d2b79f5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] === 0) continue;
      const n = rnd();
      const fade = wear * 0.16;
      d[i] = d[i] * (1 - fade) + 235 * fade; d[i + 1] = d[i + 1] * (1 - fade) + 225 * fade; d[i + 2] = d[i + 2] * (1 - fade) + 205 * fade;
      if (n < wear * 0.004) { d[i] *= 0.55; d[i + 1] *= 0.55; d[i + 2] *= 0.55; }
      const k = (rnd() - 0.5) * 14 * wear; d[i] += k; d[i + 1] += k; d[i + 2] += k;
    }
    g.putImageData(img, ox, oy);
  }
}
