import { describe, expect, it } from 'vitest';
import { nextBatch } from '../../client/src/warm.ts';

describe('getting shaders ready behind the title', () => {
  const after = (n: number, each: number): number => { let batch = 3; for (let i = 0; i < n; i++) batch = nextBatch(batch, batch * each); return batch; };
  it('takes many at once when they cost little', () => expect(after(5, 0.3)).toBe(24));
  it('goes down to one when each of them is a halt, and never below', () => expect(after(9, 50)).toBe(1));
  it('settles where a batch is worth a frame or two', () => { const n = after(20, 5); expect(n * 5).toBeGreaterThan(10); expect(n * 5).toBeLessThanOrEqual(40); });
});
