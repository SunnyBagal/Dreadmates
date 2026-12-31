import { describe, expect, it } from 'vitest';
import { his, many, share } from './brawl.ts';

describe('how hard the black island is for a crew', () => {
  it('three win about every other time', () => {
    const a = many(3, 24);
    console.log(`three win ${share(a).toFixed(2)}, ${his(a).toFixed(0)} s with him`);
    expect(share(a)).toBeGreaterThan(0.3); expect(share(a)).toBeLessThan(0.7);
    expect(his(a)).toBeGreaterThan(170);
  }, 180_000);
});
