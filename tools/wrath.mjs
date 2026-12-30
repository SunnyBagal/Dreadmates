// Writes the guardians' sounds to .shots/wrath.wav, one after another, and measures them. `node tools/wrath.mjs`
// It says how long, how loud and how low each is: it cannot say whether they frighten anybody.
import { mkdirSync, writeFileSync } from 'node:fs';
import { TOLD, WRATHS, wrath } from '../client/src/wrath.ts';
import { RATE } from '../client/src/music/synth.ts';
import { loudness, picture, spectrum, wav } from './music.mjs';

const only = process.argv.slice(3), L = [], R = []; let all = 0;
console.log('sound    seconds  made in   peak  loudest moment   first hit   <60  <150  <500   <2k   more');
for (const kind of WRATHS) for (let s = 1; s <= TOLD[kind][0]; s++) {
  if (only.length && !only.includes(kind)) continue;
  const t0 = performance.now(), { l, r } = wrath(kind, s), ms = performance.now() - t0, peak = l.reduce((m, v, i) => Math.max(m, Math.abs(v), Math.abs(r[i])), 0), bands = [0, 60, 150, 500, 2000, 16000], e = new Float64Array(5);
  if (!l.every(Number.isFinite)) throw new Error(`${kind} is not a sound`);
  all += ms;
  for (let at = 0; at < l.length; at += 4096) { const q = spectrum(l, at); for (let k = 2; k < q.length; k++) { const b = bands.findIndex((x, i) => k * RATE / 8192 < bands[i + 1]); e[b] += q[k] ** 2; } }
  const sum = e.reduce((a, b) => a + b), first = l.findIndex((v) => Math.abs(v) > peak * 0.5);
  if (s === 1) console.log(kind.padEnd(8), (l.length / RATE).toFixed(2).padStart(6), `${ms.toFixed(0)} ms`.padStart(9), peak.toFixed(2).padStart(6), `${loudness(l, r).most.toFixed(1)} LUFS`.padStart(15), `${(first / RATE * 1000).toFixed(0)} ms`.padStart(11), '  ', [...e].map((v) => `${Math.round(v / sum * 100)}%`.padStart(4)).join('  '));
  for (let i = 0; i < l.length + RATE * 0.2; i++) { L.push(l[i] ?? 0); R.push(r[i] ?? 0); }
}
mkdirSync('.shots', { recursive: true }); writeFileSync('.shots/wrath.wav', wav(L, R)); writeFileSync('.shots/wrath.png', picture(Float32Array.from(L), L.length / RATE));
console.log(`.shots/wrath.wav: ${(L.length / RATE).toFixed(0)} seconds, made in ${all.toFixed(0)} ms`);
