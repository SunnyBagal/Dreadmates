import { expect, test } from 'vitest';
import { rng } from '@dreadmates/shared';
import { Mouths } from '../../client/src/mouths.ts';

test('one mouth never says two things at once, but a scream cuts small talk short', () => {
  const m = new Mouths(rng(1)); let cut = 0;
  expect(m.open('2', 'thanks', 0, [2, 2])).toBeGreaterThanOrEqual(0);
  expect(m.open('2', 'chest', 1, [2])).toBe(-1);
  expect(m.open('2', 'ult', 1.2, [2], () => cut++)).toBe(0);
  expect(cut).toBe(1);
  // Nothing smaller breaks into the scream, nor a second one.
  expect(m.open('2', 'felled', 2, [1])).toBe(-1);
  expect(m.open('2', 'ult', 2, [2])).toBe(-1);
  // Another mouth is free to.
  expect(m.open('4', 'ult', 2, [2])).toBe(0);
  expect(m.busy('2', 3)).toBe(true); expect(m.busy('2', 3.3)).toBe(false);
});

test('no take is heard twice running, and all of them turn up', () => {
  const m = new Mouths(rng(7)), heard = new Set<number>(); let last = -1;
  for (let i = 0; i < 200; i++) { const n = m.open('5', 'ult', i * 10, [1, 1, 1]); expect(n).not.toBe(last); heard.add(n); last = n; }
  expect(heard.size).toBe(3);
});

test('small lines leave room to breathe, over the whole crew', () => {
  const m = new Mouths(rng(3));
  expect(m.open('1', 'thanks', 0, [0.5])).toBe(0);
  expect(m.open('2', 'chest', 0.6, [0.5])).toBe(-1);
  expect(m.open('2', 'chest', 1.5, [0.5])).toBe(0);
  // The same words from the same mouth wait longer.
  expect(m.open('1', 'thanks', 5, [0.5])).toBe(-1);
  expect(m.open('1', 'thanks', 13, [0.5])).toBe(0);
  // A lookout's call never waits for small talk.
  expect(m.open('3', 'left', 13.1, [1])).toBe(0);
});

test('nothing recorded, nothing said', () => { expect(new Mouths().open('1', 'q', 0, [])).toBe(-1); });
