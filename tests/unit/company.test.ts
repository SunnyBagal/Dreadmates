import { expect, it } from 'vitest';
import { walkabout } from './company.ts';

it('mates who follow somebody each keep a place of their own, along a pier and about a beach', () => {
  for (const seed of [1, 2]) { const w = walkabout(seed); expect(w.end).toBeGreaterThan(4); expect(w.tangled).toBeLessThan(0.02); expect(w.far).toBeLessThan(5.5); expect(w.wet).toBeLessThan(0.05); }
});
