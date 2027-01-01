import { describe, expect, it } from 'vitest';
import { BLADE, STROKES, grip, gripAt } from '@dreadmates/shared';
import { BLADES, forge, type BladeSound } from '../../client/src/forge.ts';

/** Crossings of the middle line in a second, weighed by loudness: a fair measure of how high a noise sounds. */
const high = (x: Float32Array): number => { let n = 0, w = 0; for (let i = 1; i < x.length; i++) { const e = x[i] * x[i]; w += e; if (x[i] * x[i - 1] < 0) n += e + x[i - 1] ** 2; } return n / w; };
const loudest = (x: Float32Array): number => { let at = 0, best = 0; for (let i = 0; i + 600 < x.length; i += 100) { let e = 0; for (let k = 0; k < 600; k++) e += x[i + k] ** 2; if (e > best) { best = e; at = i + 300; } } return at / 44100; };

describe('the sound of blades', () => {
  it('is always a clean, short sound that begins and ends in silence', () => {
    for (const k of BLADES) for (const seed of [1, 2, 3, 4]) {
      const x = forge(k, seed);
      expect(x.every((v) => Number.isFinite(v) && Math.abs(v) <= 0.71)).toBe(true);
      expect(Math.max(...x)).toBeGreaterThan(0.15); expect(x.length / 44100).toBeLessThan(1.1);
      expect(Math.abs(x[0])).toBeLessThan(0.001); expect(Math.abs(x[x.length - 1])).toBeLessThan(0.002);
    }
  });
  it('is never twice the same, and the same again for the same number', () => {
    for (const k of BLADES) { expect(forge(k, 1)).toEqual(forge(k, 1)); expect(forge(k, 1).length === forge(k, 2).length && forge(k, 1).every((v, i) => v === forge(k, 2)[i])).toBe(false); }
  });
  it('tells the cuts apart: the heavy one is longer, lower and louder, and each is loudest as the blade goes by', () => {
    const of = (k: BladeSound) => forge(k, 1);
    expect(of('cleave').length).toBeGreaterThan(of('fall').length * 1.4);
    expect(high(of('cleave'))).toBeLessThan(high(of('fall'))); expect(high(of('fall'))).toBeLessThan(high(of('back')));
    expect(loudest(of('fall'))).toBeGreaterThan(0.09); expect(loudest(of('fall'))).toBeLessThan(0.2);
    // Something struck is loudest at once.
    for (const k of ['steel', 'turned', 'wood', 'flesh', 'shell'] as const) expect(loudest(of(k))).toBeLessThan(0.04);
    expect(high(of('flesh'))).toBeLessThan(high(of('steel')) / 3);
  });
  it('rushes at the very moment the blade is quickest on the screen', () => {
    (['fall', 'back', 'cleave', 'lunge'] as const).forEach((k, cut) => {
      const { wind, sweep } = STROKES[cut], at = (u: number) => { const g = gripAt(cut, u, grip()); return [0, 1, 2].map((n) => g.hand[n] + g.dir[n] * BLADE); }; let best = 0, when = 0;
      for (let u = 0; u < 1; u += 0.01) { const a = at(u), b = at(u + 0.01), d = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); if (d > best) { best = d; when = (wind + u * sweep) / 60; } }
      for (const seed of [1, 2, 3, 4]) expect(Math.abs(loudest(forge(k, seed)) - when), `${k} ${seed}`).toBeLessThan(0.035);
    });
  });
});
