// Writes the sounds of blades to .shots/ring.wav and measures them. `node tools/ring.mjs`
// It says how long, how loud and how bright each is: it cannot say whether they please the ear.
import { mkdirSync, writeFileSync } from 'node:fs';
import { BLADES, forge } from '../client/src/forge.ts';

const RATE = 44100, all = [];
/** How the power is spread: the middle of it, and where nine tenths lies below. */
function spectrum(x) {
  const N = 4096, power = new Float64Array(N / 2);
  for (let at = 0; at === 0 || at + N / 2 < x.length; at += N / 2) {
    const re = new Float64Array(N), im = new Float64Array(N);
    for (let i = 0; i < N; i++) re[i] = (x[at + i] ?? 0) * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / N));
    for (let i = 1, j = 0; i < N; i++) { let bit = N >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) [re[i], re[j]] = [re[j], re[i]]; }
    for (let len = 2; len <= N; len <<= 1) for (let i = 0; i < N; i += len) for (let k = 0; k < len / 2; k++) {
      const a = -2 * Math.PI * k / len, c = Math.cos(a), s = Math.sin(a), p = i + k, q = p + len / 2, r = re[q] * c - im[q] * s, m = re[q] * s + im[q] * c;
      re[q] = re[p] - r; im[q] = im[p] - m; re[p] += r; im[p] += m;
    }
    for (let i = 0; i < N / 2; i++) power[i] += re[i] ** 2 + im[i] ** 2;
  }
  const total = power.reduce((a, b) => a + b, 0), hz = RATE / N, share = (lo, hi) => { let s = 0; for (let i = 0; i < N / 2; i++) if (i * hz >= lo && i * hz < hi) s += power[i]; return s / total; };
  let sum = 0, mid = 0, most = 0;
  for (let i = 0; i < N / 2; i++) { sum += power[i]; if (!mid && sum > total / 2) mid = i * hz; if (!most && sum > total * 0.9) most = i * hz; }
  return { mid, most, bands: [[0, 250], [250, 1000], [1000, 4000], [4000, 22050]].map(([a, b]) => share(a, b)) };
}
console.log('sound     seconds  peak  loudest-at   rms dB  middle Hz  90% below   <250  <1k  <4k  above   varies');
for (const kind of BLADES) {
  const four = [1, 2, 3, 4].map((s) => forge(kind, s, RATE)), x = four[0], s = spectrum(x), peak = Math.max(...x.map(Math.abs)), rms = Math.sqrt(x.reduce((a, b) => a + b * b, 0) / x.length);
  let at = 0, best = 0;
  for (let i = 0; i + 441 < x.length; i += 220) { let e = 0; for (let k = 0; k < 441; k++) e += x[i + k] ** 2; if (e > best) { best = e; at = i + 220; } }
  const mids = four.map((f) => spectrum(f).mid);
  console.log(kind.padEnd(9), (x.length / RATE).toFixed(2).padStart(6), peak.toFixed(2).padStart(6), `${Math.round(at / RATE * 1000)} ms`.padStart(9), (20 * Math.log10(rms)).toFixed(1).padStart(9), String(Math.round(s.mid)).padStart(9), String(Math.round(s.most)).padStart(10), '  ', s.bands.map((b) => `${Math.round(b * 100)}%`.padStart(4)).join(' '), '  ', mids.map(Math.round).join('/'));
  for (const f of four) { all.push(...f, ...new Array(RATE * 0.25).fill(0)); }
  if (x.some((v) => !Number.isFinite(v))) throw new Error(`${kind} is not a sound`);
}
const pcm = Buffer.alloc(44 + all.length * 2);
pcm.write('RIFF', 0); pcm.writeUInt32LE(36 + all.length * 2, 4); pcm.write('WAVEfmt ', 8); pcm.writeUInt32LE(16, 16); pcm.writeUInt16LE(1, 20); pcm.writeUInt16LE(1, 22); pcm.writeUInt32LE(RATE, 24); pcm.writeUInt32LE(RATE * 2, 28); pcm.writeUInt16LE(2, 32); pcm.writeUInt16LE(16, 34); pcm.write('data', 36); pcm.writeUInt32LE(all.length * 2, 40);
all.forEach((v, i) => pcm.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(v * 32767))), 44 + i * 2));
mkdirSync('.shots', { recursive: true }); writeFileSync('.shots/ring.wav', pcm);
console.log(`.shots/ring.wav: ${(all.length / RATE).toFixed(0)} seconds, four of each in this order`);
