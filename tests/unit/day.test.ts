import { describe, expect, it } from 'vitest';
import { DAY, darkness, hourAt, whenHour } from '@dreadmates/shared';

describe('the day', () => {
  it('starts in the morning, and comes round every twelve minutes', () => {
    expect(DAY).toBe(12 * 60);
    expect(hourAt(0)).toBe(6);
    expect(hourAt(DAY * 7)).toBeCloseTo(6, 9);
    expect(hourAt(DAY / 2)).toBeCloseTo(18, 9);
  });
  it('is fully dark for about three minutes', () => {
    let dark = 0;
    for (let t = 0; t < DAY; t++) if (darkness(hourAt(t)) > 0.99) dark++;
    expect(dark).toBeGreaterThan(170);
    expect(dark).toBeLessThan(200);
  });
  it('never jumps from light to dark', () => {
    for (let t = 0; t < DAY * 2; t += 0.1) expect(Math.abs(darkness(hourAt(t + 0.1)) - darkness(hourAt(t)))).toBeLessThan(0.01);
  });
  it('finds an hour without turning the clock back', () => {
    for (const from of [0, 51, 700, 3599.5, 80000]) for (const hour of [0, 6, 13.5, 18, 23]) {
      const t = whenHour(hour, from);
      expect(t).toBeGreaterThanOrEqual(from);
      expect(t - from).toBeLessThanOrEqual(DAY);
      // Midnight is as good as 24 as 0.
      expect(Math.cos(((hourAt(t) - hour) / 12) * Math.PI)).toBeCloseTo(1, 9);
    }
  });
});
