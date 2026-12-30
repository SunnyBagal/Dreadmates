// Renders the game's music to WAV files and measures it: node tools/music.mjs [outdir] [tune ...]
// Nobody who wrote it could hear it, so it is judged here by numbers: loudness, peaks, tempo, pitch, change from minute to minute, and the joins.
import { mkdirSync, writeFileSync } from 'node:fs';
import { crc32, deflateSync } from 'node:zlib';
import { TUNES, partOf } from '../shared/src/music.ts';
import { LEAD } from '../client/src/music/band.ts';
import { play, LAYERS } from '../client/src/music/pieces.ts';
import { RATE } from '../client/src/music/synth.ts';

const [out = '.shots/music', ...only] = process.argv.slice(2);
mkdirSync(out, { recursive: true });

export function wav(l, r, rate = RATE) {
  const n = l.length, b = Buffer.alloc(44 + n * 4);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 4, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 4, 40);
  const s = (x) => Math.max(-32768, Math.min(32767, Math.round(x * 32767)));
  for (let i = 0; i < n; i++) { b.writeInt16LE(s(l[i]), 44 + i * 4); b.writeInt16LE(s(r[i]), 46 + i * 4); }
  return b;
}
/** Loudness as broadcasters measure it (BS.1770): the ear's own weighting, 400 ms windows, silence left out. */
export function loudness(l, r) {
  const weigh = (x) => {
    const y = Float32Array.from(x);
    const run = (b0, b1, b2, a1, a2) => { let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < y.length; i++) { const v = y[i], o = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = o; y[i] = o; } };
    let K = Math.tan(Math.PI * 1681.97 / RATE), Q = 0.7072, V = 10 ** (4 / 20), Vb = V ** 0.49967, a = 1 + K / Q + K * K;
    run((V + Vb * K / Q + K * K) / a, 2 * (K * K - V) / a, (V - Vb * K / Q + K * K) / a, 2 * (K * K - 1) / a, (1 - K / Q + K * K) / a);
    K = Math.tan(Math.PI * 38.135 / RATE); Q = 0.5003; a = 1 + K / Q + K * K;
    run(1, -2, 1, 2 * (K * K - 1) / a, (1 - K / Q + K * K) / a);
    return y;
  };
  const a = weigh(l), b = weigh(r), w = 0.4 * RATE, blocks = [];
  for (let i = 0; i + w <= a.length; i += w / 4) { let e = 0; for (let j = i; j < i + w; j++) e += a[j] ** 2 + b[j] ** 2; blocks.push(e / w); }
  const db = (e) => -0.691 + 10 * Math.log10(e || 1e-12), mean = (x) => x.reduce((s, v) => s + v, 0) / (x.length || 1);
  const loud = blocks.filter((e) => db(e) > -70), gate = db(mean(loud)) - 10;
  return { lufs: db(mean(loud.filter((e) => db(e) > gate))), most: db(Math.max(...blocks)) };
}
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; } }
  for (let len = 2; len <= n; len <<= 1) for (let i = 0; i < n; i += len) for (let k = 0; k < len / 2; k++) { const g = -2 * Math.PI * k / len, c = Math.cos(g), s = Math.sin(g), p = i + k, q = p + len / 2, x = re[q] * c - im[q] * s, y = re[q] * s + im[q] * c; re[q] = re[p] - x; im[q] = im[p] - y; re[p] += x; im[p] += y; }
}
export function spectrum(x, at, n = 8192) { const re = new Float64Array(n), im = new Float64Array(n); for (let i = 0; i < n; i++) re[i] = (x[at + i] ?? 0) * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / n)); fft(re, im); return Float64Array.from({ length: n / 2 }, (_, i) => Math.hypot(re[i], im[i])); }

/** A whole tune, its parts laid end to end just as the game lays them. */
export function whole(id, parts, take = 0, layers = LAYERS(id)) {
  const step = partOf(id), n = Math.ceil((step * parts + 3) * RATE), l = new Float32Array(n), r = new Float32Array(n);
  let ms = 0;
  for (let p = 0; p < parts; p++) {
    const t0 = performance.now(), stems = play(id, p, take); ms += performance.now() - t0;
    const at = Math.round((p * step) * RATE);
    for (const s of stems.slice(0, layers)) for (let i = 0; i < s.l.length && at + i < n; i++) { l[at + i] += s.l[i]; r[at + i] += s.r[i]; }
  }
  return { l, r, ms, seconds: step * parts };
}
/** A picture of the sound: time across, pitch up from 40 Hz to 12 kHz, with the loudness along the bottom. */
export function picture(x, seconds, w = 1400, h = 420) {
  const px = Buffer.alloc((w * 3 + 1) * h), low = Math.log(40), high = Math.log(12000), foot = 60;
  for (let c = 0; c < w; c++) {
    const at = Math.round((c / w) * seconds * RATE), s = spectrum(x, at, 4096); let top = 0;
    for (let i = at; i < at + (seconds / w) * RATE; i++) top = Math.max(top, Math.abs(x[i] ?? 0));
    for (let y = 0; y < h; y++) {
      const o = y * (w * 3 + 1) + 1 + c * 3; let v = 0;
      if (y >= h - foot) v = (h - y) / foot < top * 2.5 ? 0.6 : 0;
      else { const a = Math.exp(low + (high - low) * (1 - (y + 1) / (h - foot))) * 4096 / RATE, b = Math.max(a + 1, Math.exp(low + (high - low) * (1 - y / (h - foot))) * 4096 / RATE); for (let k = Math.floor(a); k < b; k++) v = Math.max(v, s[k]); v = Math.max(0, Math.min(1, (20 * Math.log10(v + 1e-6) + 45) / 75)); }
      px[o] = 255 * Math.min(1, v * 1.7); px[o + 1] = 255 * Math.max(0, v * 1.7 - 0.6); px[o + 2] = 255 * Math.max(0.12 - v, v * 3 - 2, 0);
    }
  }
  const chunk = (t, d) => { const b = Buffer.alloc(12 + d.length); b.writeUInt32BE(d.length, 0); b.write(t, 4); d.copy(b, 8); b.writeUInt32BE(crc32(b.subarray(4, 8 + d.length)), 8 + d.length); return b; }, head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 2;
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', head), chunk('IDAT', deflateSync(px)), chunk('IEND', Buffer.alloc(0))]);
}
const f1 = (x, d = 1) => x.toFixed(d);
if (process.argv[1].endsWith('music.mjs')) {
  const NAMES = 'CC#DD#EFF#GG#AA#B'.match(/[A-G]#?/g);
  for (let id = 1; id < TUNES.length; id++) {
    const d = TUNES[id], slug = d.name.toLowerCase().replaceAll(' ', '-');
    if (only.length && !only.some((o) => slug.includes(o))) continue;
    const parts = d.parts || 16, m = whole(id, parts), mono = m.l.map((v, i) => (v + m.r[i]) / 2);
    writeFileSync(`${out}/${slug}.wav`, wav(m.l, m.r));
    writeFileSync(`${out}/${slug}.png`, picture(mono, m.seconds + 2));
    let peak = 0, jump = 0, where = 0; for (let i = 1; i < m.l.length; i++) { peak = Math.max(peak, Math.abs(m.l[i]), Math.abs(m.r[i])); const j = Math.abs(mono[i] - mono[i - 1]); if (j > jump) { jump = j; where = i / RATE; } }
    // Where the energy lies, which notes are heard, and how alike one part is to the next.
    const bands = [0, 120, 250, 500, 1000, 2000, 4000, 8000, 14000], e = new Float64Array(8), pcs = new Float64Array(12), shape = [];
    for (let p = 0; p < parts; p++) { const v = new Float64Array(24); for (let at = 0; at < d.beats * d.beat * RATE - 8192; at += 8192) { const s = spectrum(mono, Math.round(p * partOf(id) * RATE) + at); for (let k = 3; k < 4096; k++) { const f = k * RATE / 8192, w = s[k] ** 2, b = bands.findIndex((x, i) => f >= x && f < bands[i + 1]); if (b >= 0) e[b] += w; if (f > 120 && f < 1300 && s[k] > s[k - 1] && s[k] > s[k + 1]) { const n = 69 + 12 * Math.log2(f / 440), r = Math.round(n); if (Math.abs(n - r) < 0.35) pcs[((r % 12) + 12) % 12] += w; } v[Math.min(23, Math.floor(Math.log2(f / 20) * 2.5))] += w; } } shape.push(v.map(Math.sqrt)); }
    const alike = shape.slice(1).map((v, i) => { const u = shape[i]; let a = 0, b = 0, c = 0; for (let k = 0; k < 24; k++) { a += u[k] * v[k]; b += u[k] ** 2; c += v[k] ** 2; } return a / Math.sqrt(b * c); });
    const sum = e.reduce((a, b) => a + b), ps = pcs.reduce((a, b) => a + b), L = loudness(m.l, m.r);
    // The beat: rises in loudness folded over one beat. A tune in time piles them up near nought.
    const hop = 160, env = []; for (let i = 0; i + hop < mono.length; i += hop) { let q = 0; for (let j = 0; j < hop; j++) q += (mono[i + j] - (mono[i + j - 1] ?? 0)) ** 2; env.push(Math.log(q + 1e-7)); }
    const fold = (beat) => { let x = 0, y = 0, w = 0; for (let i = 3; i < env.length; i++) { const rise = Math.max(0, env[i] - env[i - 3]); const g = 2 * Math.PI * ((i * hop / RATE - LEAD) / beat); x += rise * Math.cos(g); y += rise * Math.sin(g); w += rise; } return { strength: Math.hypot(x, y) / w, off: Math.atan2(y, x) / (2 * Math.PI) * beat }; };
    const best = [...Array(121)].map((_, i) => d.beat * (0.9 + i / 600)).map((b) => [b, fold(b).strength]).sort((a, b) => b[1] - a[1])[0][0], on = fold(d.beat);
    const levels = shape.map((_, p) => loudness(m.l.subarray(Math.round(p * partOf(id) * RATE), Math.round((p + 1) * partOf(id) * RATE)), m.r.subarray(Math.round(p * partOf(id) * RATE), Math.round((p + 1) * partOf(id) * RATE))).lufs);
    console.log(`\n${d.name}  ${f1(m.seconds)} s, ${f1(60 / d.beat, 0)} beats a minute, made in ${f1(m.ms, 0)} ms (${f1(m.ms / m.seconds / 10, 2)}% of a core)`);
    console.log(`  loudness ${f1(L.lufs)} LUFS, loudest moment ${f1(L.most)}, peak ${f1(20 * Math.log10(peak))} dB, sharpest step ${f1(jump / peak, 2)} of peak at ${f1(where, 2)} s`);
    console.log(`  energy by band  ${[...e].map((v, i) => `${bands[i]}:${f1(10 * Math.log10(v / sum), 0)}`).join('  ')}`);
    console.log(`  notes heard  ${[...pcs].map((v, i) => [NAMES[i], v / ps]).filter((x) => x[1] > 0.004).sort((a, b) => b[1] - a[1]).map(([n, v]) => `${n} ${f1(v * 100, 0)}%`).join('  ')}`);
    console.log(`  beat  strongest at ${f1(60 / best)} a minute, rises fall ${f1(on.off * 1000, 0)} ms from the beat`);
    console.log(`  part by part  ${levels.map((v) => f1(v, 0)).join(' ')}   alikeness of neighbours ${alike.map((v) => f1(v, 2)).join(' ')}`);
  }
}
