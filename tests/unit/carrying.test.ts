import { describe, expect, it } from 'vitest';
import { FRAME, LOOT, ORDER, TRADER, berthOf, rng } from '@dreadmates/shared';
import { TestRoom } from './room.ts';

const seeded = (work: () => void): void => { const real = Math.random; Math.random = rng(7); try { work(); } finally { Math.random = real; } };
/** Runs until `done`, and gives the seconds it took and every trip: who had what in his arms, and for how long. */
function watch(r: TestRoom, limit: number, done: () => boolean) {
  const { state } = r.room, trips: { slot: number; item: number; seconds: number }[] = [], now = new Map<number, (typeof trips)[number]>();
  const things = [...state.loot];
  let i = 0, most = 0;
  for (; i < limit * 60 && !done(); i++) {
    r.step();
    for (const p of state.players.values()) {
      let mine = -1, has = 0;
      for (let k = 0; k < things.length; k++) if (things[k].kind && things[k].by === p.slot + 1) { mine = k; has++; }
      most = Math.max(most, has);
      const t = now.get(p.slot);
      if (t && t.item !== mine) now.delete(p.slot);
      if (has && !now.has(p.slot)) { const n = { slot: p.slot, item: mine, seconds: 0 }; now.set(p.slot, n); trips.push(n); }
      if (has) now.get(p.slot)!.seconds += 1 / 60;
    }
  }
  expect(most).toBeLessThanOrEqual(1);
  return { seconds: i / 60, trips };
}

describe.each([[[], 'Bo alone', 95, 215], [[1], 'two mates', 45, 120]] as const)('mates carry one thing at a time: %j', (team, who, gather, sale) => {
  it(`${who} bring ten barrels aboard in ten trips`, () => seeded(() => {
    const r = new TestRoom({ seed: 3, mates: 1 }), { state, haul, brains } = r.room, a = r.join('a', { hero: 3, team: [...team] });
    r.cheat('a', { at: [0, 0, 0], anchor: 1, sail: 0, speed: 0 }); r.step();
    for (let i = 0; i < 10; i++) haul.float(LOOT.BARREL, Math.cos(i) * (5 + i * 0.9), Math.sin(i) * (7 + i * 0.9));
    brains.order(a, ORDER.LOOT, -1);
    const aboard = () => state.loot.filter((l: any) => l.kind === LOOT.BARREL && !l.by && l.frame === FRAME.SHIP).length;
    const { seconds, trips } = watch(r, 150, () => aboard() === 10);
    expect(aboard()).toBe(10); expect(seconds).toBeLessThan(gather);
    expect(trips.length).toBe(10);
    // Seen in his arms every time, and not flicked over the rail.
    for (const t of trips) expect(t.seconds).toBeGreaterThan(0.8);
  }));
  it(`${who} sell ten barrels in ten sales`, () => seeded(() => {
    const r = new TestRoom({ seed: 3, mates: 1 }), { state, haul, ship, brains } = r.room, b = berthOf(TRADER, ship.beam), a = r.join('a', { hero: 3, team: [...team] });
    r.cheat('a', { at: [b.x, b.z, 0], anchor: 1, sail: 0, speed: 0 }); haul.stow(Array(10).fill(LOOT.BARREL), ship.hold.floor, -1.6); r.step(); brains.order(a, ORDER.LOOT, -1);
    const { seconds, trips } = watch(r, 300, () => state.gold >= 700), sales = r.sent.filter((s) => s.type === 'sold');
    expect(state.gold).toBe(700); expect(seconds).toBeLessThan(sale);
    expect(sales.length).toBe(10); for (const s of sales) expect(s.m.n).toBeUndefined();
    expect(trips.length).toBe(10); expect(new Set(trips.map((t) => t.slot)).size).toBe(team.length + 1);
  }));
});
