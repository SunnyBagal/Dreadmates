import { describe, expect, it } from 'vitest';
import { his, many, share } from './brawl.ts';

describe('how hard the black island is for a full crew', () => {
  it('four win about seven times in ten', () => {
    const a = many(4, 20);
    console.log(`four win ${share(a).toFixed(2)}, ${his(a).toFixed(0)} s with him`);
    expect(share(a)).toBeGreaterThan(0.5); expect(share(a)).toBeLessThan(0.95);
    expect(his(a)).toBeGreaterThan(170);
  }, 180_000);
});
