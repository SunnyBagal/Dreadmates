import { describe, expect, it } from 'vitest';
import { BO, LOOT, ORDER, STATION, rng } from '@dreadmates/shared';
import { TestRoom } from './room.ts';

/** Seconds of fifteen in which Bo is off the wheel of a ship under way with nobody else near it. */
function off(order: number, barrels: boolean): number {
  const real = Math.random; Math.random = rng(2);
  try {
    const r = new TestRoom({ seed: 5, mates: 1 }), q = r.room, a = r.join('a', { hero: 3 }), bo = r.player('bo');
    r.cheat('a', { at: [0, 0, 1], anchor: 0, sail: 1, speed: 6 }); r.run(4); expect(bo.station).toBe(STATION.HELM);
    if (order) q.brains.order(a, order, BO);
    r.run(1); let n = 0;
    for (let i = 0; i < 15 * 60; i++) {
      if (barrels && !i) { const s = q.sim; q.haul.float(LOOT.BARREL, s.x + Math.sin(s.heading) * 30 + Math.cos(s.heading) * 5, s.z + Math.cos(s.heading) * 30 - Math.sin(s.heading) * 5); }
      r.step(); if (bo.station !== STATION.HELM) n++;
    }
    return n / 60;
  } finally { Math.random = real; }
}
describe('Bo keeps the wheel of a ship under way', () => {
  it('and does not leave it for a barrel nobody sent him for', () => expect(off(ORDER.NONE, true)).toBe(0));
  it('and does not let go of it when he is told to stay where he is', () => expect(off(ORDER.HOLD, false)).toBe(0));
  it('and not for being told to come along, while we are both aboard', () => expect(off(ORDER.FOLLOW, true)).toBe(0));
  it('and does go for one lying close by when she lies still and nobody is about', () => {
    const real = Math.random; Math.random = rng(2);
    try {
      const r = new TestRoom({ seed: 5, mates: 1 }), q = r.room; r.join('a', { hero: 3 });
      r.cheat('a', { at: [0, 0, 1], anchor: 0, sail: 0, speed: 0 }); r.run(4);
      const s = q.sim, i = q.haul.float(LOOT.BARREL, s.x + Math.cos(s.heading) * 7, s.z - Math.sin(s.heading) * 7); void i;
      let had = false; for (let k = 0; k < 60 * 60 && !had; k++) { r.step(); had = [...q.state.loot].some((a: any) => a.kind === LOOT.BARREL && (a.by || a.frame === 0)); }
      expect(had).toBe(true);
    } finally { Math.random = real; }
  });
});
