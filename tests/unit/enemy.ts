import { expect, it } from 'vitest';
import { fight } from './fight.ts';

/** Twelve fights of 100 seconds in one kind of weather. Each file named enemy-*.test.ts runs some of these, so they run side by side. */
export const fights = (...cases: [storm: number, pace: number, sail: number][]) => it.each(cases)('closes, lies alongside, hits some and misses some, and stays off the rocks (storm %d, pace %d, sail %d)', (storm, pace, sail) => {
  const runs = Array.from({ length: 12 }, (_, i) => fight(i, 100, storm, pace, sail));
  const fired = runs.reduce((s, r) => s + r.fired, 0), hits = runs.reduce((s, r) => s + r.hits, 0);
  expect(fired / 12).toBeGreaterThan(4);
  expect(hits / fired).toBeGreaterThan(0.2); expect(hits / fired).toBeLessThan(0.8);
  // Even with nobody at the pumps there is time to notice, run below and start patching.
  const sunk = runs.map((r) => r.sunkAt).filter(Boolean).sort((a, b) => a - b);
  for (const at of sunk) expect(at).toBeGreaterThan(40);
  // It was 55 before the raiders learned to shoot faster and straighter. Nobody aboard lifts a hand here.
  if (sunk.length) expect(sunk[sunk.length >> 1]).toBeGreaterThan(50);
  for (const r of runs) { expect(r.near).toBeLessThan(60); expect(r.rocks).toBe(0); }
});
