import { expect, test } from 'vitest';
import { clearOf, type Patch } from '../../client/src/clear.ts';

const compass: Patch = { left: 710, right: 940, top: 14, bottom: 250 };
const box = (x: number, y: number, w = 200, h = 38): Patch => ({ left: x - w / 2, right: x + w / 2, top: y - h, bottom: y });
const over = (a: Patch, b: Patch): boolean => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

test('a bubble stays where it is unless it would cover the compass', () => {
  expect(clearOf(box(400, 200), compass)).toEqual({ x: 0, y: 0 });
  expect(clearOf(box(820, 420), compass)).toEqual({ x: 0, y: 0 });
});
test('one that would cover it goes the shorter way, to the left or down', () => {
  expect(clearOf(box(650, 150), compass)).toEqual({ x: -50, y: 0 });
  expect(clearOf(box(860, 270), compass)).toEqual({ x: 0, y: 28 });
});
test('from anywhere on the screen it ends clear, short words or long', () => {
  for (const w of [40, 200, 420]) for (let x = 0; x <= 960; x += 15) for (let y = 0; y <= 540; y += 15) {
    const a = box(x, y, w), m = clearOf(a, compass);
    expect(over({ left: a.left + m.x, right: a.right + m.x, top: a.top + m.y, bottom: a.bottom + m.y }, compass)).toBe(false);
  }
});
