import { expect, it } from 'vitest';
import { STATION } from '@dreadmates/shared';
import { TestRoom } from './room.ts';
it('Bo asks for T again before he goes in with a sinking ship, and it may come from any of us', () => {
  const r = new TestRoom({ seed: 5, mates: 1 }), { brains, bo } = r.room, a = r.join('a', { hero: 3 }), b = r.join('b', { hero: 1 });
  r.cheat('a', { at: [0, 0, 1], anchor: 0, sail: 1, speed: 6, holdFire: true, foe: { far: 90, bearing: 0, heading: 1 } }); r.run(1);
  expect(r.player('bo').station).toBe(STATION.HELM);
  brains.mark(0, a.slot); r.cheat('a', { flood: 0.85 }); r.run(1);
  expect(r.sent.some((s) => s.type === 'say' && /T again/.test(s.m.text))).toBe(true);
  brains.mark(0, b.slot); r.step(); expect(bo.reck).toBe(true);
});
