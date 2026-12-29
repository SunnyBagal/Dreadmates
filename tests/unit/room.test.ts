import { expect, test } from 'vitest';
import { FRAME, ISLANDS, STATION } from '@dreadmates/shared';
import { fuzz } from './fuzz.ts';
import { TestRoom, idle } from './room.ts';

const [HOME] = ISLANDS;

test('knocked out ashore while the ship goes down, you wake up on the new one', () => {
  const r = new TestRoom(), p = r.join('a');
  r.cheat('a', { land: [HOME.x + HOME.side * 25, HOME.z], flood: 1.95 });
  r.step();
  expect(p.frame).toBe(FRAME.LAND);
  r.cheat('a', { hurt: 100 });
  r.run(10);
  expect(r.room.state.hp[0]).toBe(100);
  expect(p.station).toBe(STATION.NONE);
  const { x, z } = p;
  r.run(1, { a: idle({ mz: 1 }) });
  expect(Math.hypot(p.x - x, p.z - z)).toBeGreaterThan(1);
});

test.each([3, 4, 5, 6])('whatever the crew do, nobody is stuck, no loot is lost and every number is a number: voyage %i', (seed) => {
  expect(fuzz(seed, 3, 1 + (seed % 2)).faults).toEqual([]);
});
