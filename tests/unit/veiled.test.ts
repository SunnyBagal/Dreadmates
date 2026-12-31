// A raider's name goes with him into smoke and fog, and comes back with him.
import { expect, test } from 'vitest';
import { BOMB, FOG, fogAt } from '@dreadmates/shared';
import { GREAT, both, hazed, hides, unnamed, type Veil } from '../../client/src/heroes/veiled.ts';

const eye = { x: 0, y: 3, z: 0 }, man = (far: number) => ({ x: far, y: 3, z: 0 }), name = (c: Veil, a: { x: number; y: number; z: number }, b: typeof a): number => 1 - unnamed(hides(c, a, b)), misty = (thick: number, far: number): number => 1 - unnamed(both(hides(fog(thick), eye, man(far)), hazed(GREAT.haze * thick, far)));
const fog = (thick = 1): Veil => ({ x: 0, y: 0, z: 0, wide: FOG.wide, high: FOG.high, thick, veil: GREAT.veil });
const bomb = (thick = 1): Veil => ({ x: 25, y: 3, z: 0, wide: BOMB.wide, high: BOMB.wide * 0.78, thick, veil: 0.74 });

test('the great fog takes the name of whoever is farther off than one sees in it, and leaves it to those close by', () => {
  for (const far of [FOG.sees, 30, 45, 60]) expect(misty(1, far)).toBeLessThan(0.02);
  for (const far of [2, 4]) expect(misty(1, far)).toBeGreaterThan(0.95);
  // And the same from outside it, looking in.
  expect(name(fog(), man(60), eye)).toBeLessThan(0.02);
});
test('it fades with him and is never cut off', () => {
  let last = 1; for (let far = 1; far < 50; far += 0.25) { const n = misty(1, far); expect(n).toBeLessThanOrEqual(last + 1e-9); expect(last - n).toBeLessThan(0.05); last = n; }
});
test('the bomb hides who is in it or behind it, and nobody before it or beside it', () => {
  expect(name(bomb(), eye, man(25))).toBeLessThan(0.02); expect(name(bomb(), eye, man(32))).toBeLessThan(0.02);
  expect(name(bomb(), eye, man(20))).toBe(1); expect(name(bomb(), eye, { x: 25, y: 3, z: 6 })).toBe(1);
});
test('once it clears every name is back', () => {
  for (const age of [FOG.lasts, FOG.lasts + 5, 0]) for (const far of [10, 30, 45]) expect(misty(fogAt(age), far)).toBe(1);
  expect(name(bomb(0), eye, man(25))).toBe(1);
  // It comes back bit by bit while the fog thins.
  const half = misty(fogAt(FOG.lasts - FOG.thin * 0.45), 30); expect(half).toBeGreaterThan(0.05); expect(half).toBeLessThan(1);
});
