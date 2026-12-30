import { describe, expect, it } from 'vitest';
import { WRITTEN, lengthOf } from '../../client/src/music/pieces.ts';
import { RATE, box, fiddle, hz, low, pluck, rng, throat, voice } from '../../client/src/music/synth.ts';
import { tune } from '../../client/src/music/band.ts';

/** The pitch of a steady note, by how well it matches itself one turn later, in cents off `f`. */
function cents(x: Float32Array, f: number): number {
  const from = Math.round(0.25 * RATE), n = Math.round(0.35 * RATE), at = (lag: number) => { let s = 0, a = 0, b = 0; for (let i = from; i < from + n; i++) { s += x[i] * x[i + lag]; a += x[i] ** 2; b += x[i + lag] ** 2; } return s / Math.sqrt(a * b); };
  // Eight turns at once, for a finer answer.
  const turns = 8, mid = (RATE / f) * turns, lo = Math.floor(mid * 0.972), hi = Math.ceil(mid * 1.028);
  let best = lo, top = -2;
  for (let l = lo; l <= hi; l++) { const v = at(l); if (v > top) { top = v; best = l; } }
  const a = at(best - 1), c = at(best + 1), peak = best + (a - c) / (2 * (a - 2 * top + c));
  return 1200 * Math.log2(mid / peak);
}
describe('the band', () => {
  it('writes every bar full', () => { for (const [name, abc, bar, bars] of WRITTEN) { expect(lengthOf(abc), name).toBeCloseTo(bar * bars, 6); abc.split('|').forEach((b, i) => expect(lengthOf(b), `${name} bar ${i + 1}`).toBeCloseTo(bar, 6)); } });
  it('keeps every tune inside its scale and within a voice or a fiddle', () => { for (const [name, abc, , , sharps, flats] of WRITTEN) for (const n of tune(abc, sharps, flats)) expect(n.midi > 55 && n.midi < 84, `${name} ${n.midi}`).toBe(true); });
  it('plays in tune', () => {
    const r = rng(1), off: Record<string, number> = {};
    for (const m of [57, 62, 67, 69, 74, 77]) off[`box ${m}`] = cents(box(m, 1, r), hz(m));
    for (const m of [55, 62, 69, 76]) off[`fiddle ${m}`] = cents(fiddle(m, 1, r), hz(m));
    for (const m of [38, 45, 50]) off[`low ${m}`] = cents(low(m, 1, r), hz(m));
    for (const m of [43, 50, 57, 62, 69, 74]) off[`pluck ${m}`] = cents(pluck(m, 1.2, r), hz(m));
    for (const m of [45, 50, 57, 62]) for (const v of ['a', 'o', 'e']) off[`voice ${m}${v}`] = cents(voice(throat(3), m, 1, v, 0.6, r), hz(m));
    if (process.env.SHOW) console.log(off);
    for (const [k, v] of Object.entries(off)) expect(Math.abs(v), `${k} is ${v.toFixed(1)} cents off`).toBeLessThan(k.startsWith('voice') ? 30 : k.startsWith('fiddle') ? 22 : 12);
  });
});
