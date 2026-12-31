import { describe, expect, it } from 'vitest';
import { FRAME, ORDER, TREASURE, TRADER, berthOf, digSite, landFloor, onShip } from '@dreadmates/shared';
import { TestRoom, idle } from './room.ts';

/** Bo and three heroes, with the ship at her berth beside an island and somebody ashore, or out at sea with them on deck. */
function crew(cheat: object, seed = 3) {
  const r = new TestRoom({ seed, mates: 1 }), room = r.room, a = r.join('a', { hero: 3, team: [1, 2, 4] });
  r.cheat('a', cheat); r.step();
  const bots = () => [...room.state.players.values()].filter((p: any) => p.bot) as any[], job = (p: any): string => room.brains.mindOf(p.slot).job?.name ?? '';
  return { r, room, a, bots, job, tell: (order: number, who = -1) => room.brains.order(a, order, who) };
}
const lying = (isle: typeof TRADER, land: number[]) => { const b = berthOf(isle, 3); return { at: [b.x, b.z, 0], anchor: 1, sail: 0, speed: 0, land }; };
const pier = [TRADER.quay.x + Math.sign(TRADER.x - TRADER.quay.x) * 6, TRADER.quay.z];

describe('Mates who were told nothing', () => {
  it('do not come along when somebody walks about the deck', () => {
    const v = crew({ at: [0, 0, 1], anchor: 0, sail: 1, speed: 6 }); let along = 0;
    Object.assign(v.a, { x: 0, y: v.room.ship.deck, z: 3, station: 0 });
    for (let i = 0; i < 40 * 60; i++) { v.r.step({ a: idle({ mz: 0.6, yaw: Math.floor(i / 90) % 2 ? Math.PI : 0 }) }); if (v.bots().some((p) => v.job(p) === 'go along')) along++; }
    expect(along).toBe(0);
  });
  it('stay aboard when somebody goes ashore, and come only when called, and go back when let go', () => {
    const v = crew(lying(TRADER, pier)); let off = 0;
    for (let i = 0; i < 30 * 60; i++) { v.r.step(); off += v.bots().filter((p) => !onShip(p.frame)).length; }
    expect(off).toBe(0);
    v.tell(ORDER.FOLLOW); v.r.run(20); expect(v.bots().some((p) => onShip(p.frame))).toBe(false);
    v.tell(ORDER.FREE); v.r.run(30); expect(v.bots().every((p) => onShip(p.frame))).toBe(true);
  });
  it('one called by name comes alone', () => {
    const v = crew(lying(TRADER, pier)), one = v.bots().find((p) => p.hero === 1);
    v.tell(ORDER.FOLLOW, one.slot); v.r.run(20);
    expect(v.bots().filter((p) => p.frame === FRAME.LAND).map((p) => p.slot)).toEqual([one.slot]);
  });
  it('stay aboard though somebody digs for the chest, until they are told to loot', () => {
    const v = crew(lying(TREASURE, [0, 0])); let off = 0;
    const s = digSite(v.room.state.site);
    Object.assign(v.a, { frame: FRAME.LAND, station: 0, x: s.x + 1, z: s.z, y: landFloor(s.x + 1, s.z, 9, 9) });
    for (let i = 0; i < 25 * 60; i++) { v.r.step(); off += v.bots().filter((p) => !onShip(p.frame)).length; }
    expect(off).toBe(0);
    v.tell(ORDER.LOOT); v.r.run(15); expect(v.bots().some((p) => p.frame === FRAME.LAND)).toBe(true);
  });
});
