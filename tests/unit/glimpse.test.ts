import { describe, expect, it } from 'vitest';
import { RAIDER_SIZE, glimpse } from '../../client/src/goal.ts';

describe('what the display says of a raider', () => {
  it('is all there in plain sight, nothing beyond it, and eased between so it never flickers', () => {
    expect(glimpse(40, 90, 99)).toBe(1);
    expect(glimpse(200, 90, 99)).toBe(0);
    const edge = 90 + RAIDER_SIZE;
    expect(glimpse(edge, 90, 99)).toBe(0);
    for (let far = edge - 15; far < edge + 5; far += 0.5) expect(Math.abs(glimpse(far, 90, 99) - glimpse(far + 0.5, 90, 99))).toBeLessThan(0.06);
  });
  it('gives her away for six seconds after she fires', () => {
    for (const since of [0, 3, 5.4]) expect(glimpse(200, 90, since)).toBe(1);
    expect(glimpse(200, 90, 5.9)).toBeGreaterThan(0);
    expect(glimpse(200, 90, 6)).toBe(0);
  });
});
