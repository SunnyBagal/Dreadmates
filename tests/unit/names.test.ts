import { describe, expect, it } from 'vitest';
import { label, stack, type Label } from '../../client/src/scene/stack.ts';

const row = (at: [x: number, y: number, far: number][]): Label[] => at.map(([x, y, far]) => ({ ...label(), on: true, x, y, far, wide: 90, tall: 30 }));
const clash = (all: Label[]): number => { let n = 0; all.forEach((a, i) => all.slice(i + 1).forEach((b) => { if (Math.abs(a.x - b.x) < 90 && Math.abs(a.y + a.lift - b.y - b.lift) < 29.9) n++; })); return n; };

describe('names over heads', () => {
  it('never lie over one another, even five at one spot, and the nearest stays where it is', () => {
    const all = row([[0, 0, 30], [20, 4, 31], [-30, 2, 33], [10, -5, 29], [5, 0, 35]]);
    stack(all, 1 / 60); expect(clash(all)).toBe(0); expect(all[3].lift).toBe(0);
    const apart = row([[0, 0, 5], [200, 0, 6]]); stack(apart, 1 / 60); expect(apart.map((l) => l.lift)).toEqual([0, 0]);
  });
  it('glide rather than jump as people walk about, and settle clear of each other', () => {
    const all = row([[0, 0, 6], [60, 0, 7], [-60, 3, 8], [120, 1, 9], [30, 2, 10]]);
    stack(all, 1 / 60);
    let most = 0;
    for (let n = 0; n < 60 * 40; n++) {
      const t = n / 60, was = all.map((l) => l.lift);
      if (t < 30) all.forEach((l, i) => { l.x = Math.sin(t * 0.4 + i * 1.7) * 130; l.far = 8 + Math.sin(t * 0.5 + i * 2.1) * 2; });
      stack(all, 1 / 60);
      all.forEach((l, i) => { most = Math.max(most, Math.abs(l.lift - was[i])); });
    }
    expect(most).toBeLessThan(22); expect(clash(all)).toBe(0);
  });
  it('do not change places for a step this way or that', () => {
    const all = row([[0, 0, 10], [10, 0, 10.1]]); stack(all, 1 / 60);
    const first = all[0].to;
    for (let n = 0; n < 200; n++) { all[0].far = 10 + (n % 2 ? 0.25 : -0.2); all[1].far = 10; all[1].x = 10 + n % 3; stack(all, 1 / 60); expect(all[0].to).toBe(first); }
  });
});
