import { describe, expect, it } from 'vitest';
import { BTN, FRAME, LINEUP, spritTop, LOOT, LOOT_SLOTS, RAIDER, TRADER, WADE, berthOf, foeFrame, landFloor, rng, type Loot } from '@dreadmates/shared';
import { berths, rowsOf } from '../../server/src/stowage.ts';
import { TestRoom, idle } from './room.ts';
import { closest, stowing } from './stowing.ts';

const TOUCH = 0.999;
/** A room with somebody in it, everything that lay about put away. */
function crew(level = 1): { r: TestRoom; a: any; loot: Loot[] } {
  const r = new TestRoom({ seed: 3, mates: 0, level }), a = r.join('a', { hero: 3, level });
  r.cheat('a', { at: [0, 0, 0], anchor: 1, sail: 0, speed: 0 }); r.step();
  return { r, a, loot: [...r.room.state.loot] };
}
/** Something in their arms, and F pressed where they stand. */
function put(r: TestRoom, a: any, kind: number, at: object): void { Object.assign(a, { vx: 0, vy: 0, vz: 0, station: 0, grounded: true }, at); r.room.haul.give(a, kind); r.room.haul.drop(a, false); }

describe.each(LINEUP.map((d) => [d.name, d] as const))('the hold of the %s', (_, d) => {
  it('takes 24 barrels from four mates, no two in one another, near the middle and clear of stairs and guns', () => {
    const s = stowing(d.level), { open } = d.hold;
    expect(s.aboard.length).toBe(24);
    expect(s.least).toBeGreaterThan(TOUCH);
    for (const b of s.aboard) {
      expect(b.z > open.z0 - 0.9 && b.z < open.z1 && Math.abs(b.x) < open.x + 0.3, `on the stairs at ${b.x}, ${b.z}`).toBe(false);
      for (const c of d.cannons) if (c.kind !== 'mortar' && Math.abs(c.y - b.y) < 0.8 && b.x * c.side > 0.3) expect(Math.abs(c.z - b.z)).toBeGreaterThan(0.75);
    }
    // The rows below are full before anything is left on deck.
    const below = s.aboard.filter((b) => b.y < d.deck - 0.5).length;
    expect(below).toBeGreaterThanOrEqual(Math.min(24, rowsOf(d).hold.length));
    // In the great holds nothing is carried to the far end.
    if (d.house) for (const b of s.aboard) expect(Math.abs(b.z - open.z0)).toBeLessThan(5);
  });
  it('has room for everything the sea can hold', () => { expect([...berths(d, false)].length).toBeGreaterThanOrEqual(24); });
  it('keeps things apart wherever a player lets go of them', () => {
    const { r, a, loot } = crew(d.level), roll = rng(5);
    let put_ = 0;
    for (let i = 0; i < 60; i++) {
      const b = [...berths(d, false)][Math.floor(roll() * 8)];
      put(r, a, [LOOT.BARREL, LOOT.COFFER, LOOT.POWDER, LOOT.PLANKS][i % 4], { frame: FRAME.SHIP, x: b.x * 0.6, y: b.y, z: b.z, yaw: roll() * 6.28 });
      if (!a.load) put_++; else r.room.haul.drop(a);
      expect(closest(loot)).toBeGreaterThan(TOUCH);
    }
    expect(put_).toBeGreaterThan(8);
  });
});

describe('nothing is ever put down in anything else', () => {
  it('ashore, by one player on one spot', () => {
    const { r, a, loot } = crew(), at = { x: TRADER.x + 12, z: TRADER.z + 14 };
    for (let i = 0; i < 16; i++) { put(r, a, i % 3 ? LOOT.BARREL : LOOT.COFFER, { frame: FRAME.LAND, ...at, y: 3, yaw: 0 }); expect(a.load).toBe(0); }
    expect(closest(loot)).toBeGreaterThan(TOUCH);
  });
  it('afloat, and over the side', () => {
    const { r, loot } = crew();
    for (let i = 0; i < 12; i++) r.room.haul.float(LOOT.BARREL, 40, 40);
    expect(loot.filter((l) => l.kind === LOOT.BARREL && l.frame === FRAME.WATER).length).toBe(12);
    expect(closest(loot)).toBeGreaterThan(TOUCH);
  });
  it('from the bowsprit, back on to the deck behind it', () => {
    for (const d of LINEUP) {
      const { r, a, loot } = crew(d.level), z = d.bow + 1;
      for (let i = 0; i < 6; i++) { put(r, a, [LOOT.BARREL, LOOT.SILVER, LOOT.PEARLS][i % 3], { frame: FRAME.SHIP, x: 0, y: spritTop(d, z), z, yaw: 0 }); r.room.haul.drop(a); }
      const lying = loot.filter((l) => l.kind && l.frame === FRAME.SHIP);
      expect(lying.length, d.name).toBe(6);
      for (const l of lying) expect(l.z, d.name).toBeLessThan(d.bow - 0.5);
      expect(closest(loot), d.name).toBeGreaterThan(TOUCH);
    }
  });
  it('when an island deals its treasure where something lies already, and that still counts as untouched', () => {
    let met = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const r = new TestRoom({ seed, mates: 0, drawn: 1 }), a = r.join('a', { hero: 3 }), { haul, riches, state } = r.room; r.step();
      for (const t of (riches as any).troves) {
        if (!t?.pieces.length) continue;
        const n = t.pieces.length, p = t.pieces[0], { x, z } = p, sunk = t.pieces.every((q: any) => landFloor(q.x, q.z, 9, 9) <= WADE.float);
        const i = sunk ? haul.sink(LOOT.CHEST, x, z, 0) : haul.lodge(LOOT.CHEST, x, z, 0);
        Object.assign(a, sunk ? { frame: FRAME.WATER, x: x + 6, y: 0, z } : { frame: FRAME.LAND, x, y: landFloor(x, z, 9, 9), z });
        for (let k = 0; k < 90; k++) riches!.step(1 / 60);
        expect(t.pieces.length, `seed ${seed}`).toBe(n);
        expect(closest([...state.loot]), `seed ${seed}`).toBeGreaterThan(TOUCH);
        if (Math.hypot(p.x - x, p.z - z) > 0.3) met++;
        state.loot[i].kind = LOOT.NONE;
      }
    }
    expect(met).toBeGreaterThan(8);
  });
  it('on a raider', () => {
    const { r, a, loot } = crew();
    for (let i = 0; i < 6; i++) put(r, a, LOOT.BARREL, { frame: foeFrame(0), x: 0, y: RAIDER.deck, z: -1.8, yaw: 1.5 });
    expect(closest(loot)).toBeGreaterThan(TOUCH);
  });
  it('when the ship is changed for a smaller one', () => {
    const { r, a, loot } = crew(3); r.cheat('a', { at: [berthOf(TRADER, 4.6).x, berthOf(TRADER, 4.6).z, 0], anchor: 1, sail: 0, speed: 0 });
    for (let i = 0; i < 18; i++) put(r, a, LOOT.BARREL, { frame: FRAME.SHIP, x: 0, y: 0, z: 1, yaw: i });
    r.room.haul.def = LINEUP[0]; r.room.haul.reload();
    expect(loot.filter((l) => l.kind === LOOT.BARREL && l.frame === FRAME.SHIP).length).toBe(18);
    expect(closest(loot)).toBeGreaterThan(TOUCH);
  });
  it('a player with no room keeps hold of it and is told, one who must let go does so all the same', () => {
    const { r, a, loot } = crew(4), { haul, state } = r.room, told: any[] = [];
    r.room.clients.push({ sessionId: 'a', send: (type: string, m: any) => told.push([type, m.id]) } as never);
    while (loot.filter((l) => l.kind).length < LOOT_SLOTS - 1) { const n = loot.filter((l) => l.kind).length; put(r, a, LOOT.BARREL, { frame: FRAME.SHIP, x: 0, y: -0.5, z: 0, yaw: 0 }); if (a.load) haul.drop(a); if (loot.filter((l) => l.kind).length === n) break; }
    expect(closest(loot)).toBeGreaterThan(TOUCH);
    // Everything about them is taken by one great heap of hoards, as wide as she is.
    for (const l of loot) if (l.frame === FRAME.SHIP) l.kind = LOOT.HOARD;
    const spare = state.loot.find((l: Loot) => l.kind === LOOT.HOARD)!; spare.kind = LOOT.NONE;
    Object.assign(a, { frame: FRAME.SHIP, x: 0, y: -0.5, z: 0, yaw: 0, station: 0 }); haul.give(a, LOOT.BARREL);
    r.step({ a: idle() }); r.step({ a: idle({ buttons: BTN.USE }) });
    expect(a.load).toBe(LOOT.BARREL); expect(told.some(([type, id]) => type === 'news' && (id === 'no-room' || id === 'ship-full'))).toBe(true);
    haul.drop(a); expect(a.load).toBe(0);
  });
});
