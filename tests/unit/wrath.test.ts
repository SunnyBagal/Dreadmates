import { describe, expect, it } from 'vitest';
import { RATE } from '../../client/src/music/synth.ts';
import { TOLD, WRATHS, wrath } from '../../client/src/wrath.ts';

const made = WRATHS.map((kind) => [kind, wrath(kind, 1)] as const);
describe("the guardians' sounds", () => {
  it.each(made)('%s is whole, as loud as it should be, and starts and ends in silence', (kind, { l, r }) => {
    let top = 0; for (const x of [l, r]) for (let i = 0; i < x.length; i++) { if (!Number.isFinite(x[i])) throw new Error(`${kind} breaks at ${i}`); top = Math.max(top, Math.abs(x[i])); }
    expect(top).toBeCloseTo(TOLD[kind][1], 2);
    for (const x of [l, r]) { expect(Math.abs(x[0])).toBeLessThan(1e-3); expect(Math.abs(x[x.length - 1])).toBeLessThan(1e-3); }
  });
  it('lands every blow at once, so that ear and eye agree', () => {
    for (const [kind, { l }] of made) if (['smash', 'crater', 'step', 'crack', 'bone', 'hurt', 'toll'].includes(kind)) expect(l.findIndex((v) => Math.abs(v) > TOLD[kind][1] * 0.5) / RATE, kind).toBeLessThan(0.015);
  });
  it('never tells it quite the same way twice', () => { const a = wrath('smash', 1).l, b = wrath('smash', 2).l; let off = 0; for (let i = 0; i < a.length; i++) off += Math.abs(a[i] - b[i]); expect(off / a.length).toBeGreaterThan(0.005); });
});
