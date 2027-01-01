import { expect, test } from 'vitest';
import { ISLANDS, hourAt } from '@dreadmates/shared';
import { distances } from '../../client/src/burn.ts';
import { Sunset } from '../../client/src/sunset.ts';
import { RAID, S, SNAPSHOT_SIZE } from '../../client/src/timeline.ts';

test('the title shows its own evening and gives the voyage back as it was', () => {
  const T = Float64Array.from({ length: SNAPSHOT_SIZE }, (_, i) => i + 0.5), was = T.slice(), s = new Sunset();
  s.strike(T); expect(T).toEqual(was);
  s.raise(T, 0.016);
  expect(hourAt(s.when)).toBeCloseTo(21.6);
  expect([T[S.storm], T[S.flood], T[S.anchor], T[S.foe], T[S.foe + RAID], T[S.sail]]).toEqual([0, 0, 0, 0, 0, 1]);
  // The crew stand on deck as they really do.
  expect(T.slice(S.crew)).toEqual(was.slice(S.crew));
  s.strike(T); expect(T).toEqual(was);
});

test('however long the title stands, she keeps to open water', () => {
  const T = new Float64Array(SNAPSHOT_SIZE), s = new Sunset();
  let last = Infinity;
  for (let i = 0; i < 3600; i++) {
    s.raise(T, 1);
    for (const o of ISLANDS) expect(Math.hypot(o.x - T[S.x], o.z - T[S.z])).toBeGreaterThan(o.r + 60);
    expect(T[S.speed]).toBeLessThanOrEqual(last); last = T[S.speed];
    s.strike(T);
  }
});

test('the fire knows how far it is from the skull', () => {
  const n = 64, d = distances((i) => i === 32 * n + 32, n);
  expect(d[32 * n + 32]).toBe(0); expect(d[32 * n + 42] * n).toBeCloseTo(10); expect(d[22 * n + 32] * n).toBeCloseTo(10);
  expect(Math.abs(d[0] * n - Math.hypot(32, 32))).toBeLessThan(1);
});
