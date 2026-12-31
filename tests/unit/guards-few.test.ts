import { describe, expect, it } from 'vitest';
import { CAREFUL, EXCELLENT, FENCER, GREEN, his, many, share } from './brawl.ts';

describe('how hard the black island is for one or two', () => {
  it('one excellent player wins at most once in twenty, whether they step out of his blows or meet them', () => {
    expect(share(many(1, 30, EXCELLENT))).toBeLessThanOrEqual(0.05);
    expect(share(many(1, 30, FENCER))).toBeLessThanOrEqual(0.05);
  }, 180_000);
  it('two good players win about one time in four, and it is a long fight', () => {
    const a = many(2, 24);
    console.log(`two win ${share(a).toFixed(2)}, ${his(a).toFixed(0)} s with him`);
    expect(share(a)).toBeGreaterThan(0.12); expect(share(a)).toBeLessThan(0.45);
    expect(his(a)).toBeGreaterThan(180); expect(his(a)).toBeLessThan(360);
  }, 180_000);
  it('two who are only careful, or new to it, had better bring friends', () => { expect(share(many(2, 12, CAREFUL))).toBeLessThan(0.2); expect(share(many(2, 12, GREEN))).toBe(0); }, 180_000);
});
