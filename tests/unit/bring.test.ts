import { describe, expect, it } from 'vitest';
import { BO, FRAME, HERO, LOOT, ORDER, TRADER, TREASURE, berthOf, landFloor, onShip, rng } from '@dreadmates/shared';
import { TestRoom, idle } from './room.ts';

const seeded = (work: () => void): void => { const real = Math.random; Math.random = rng(7); try { work(); } finally { Math.random = real; } };
/** She lies at a pier with these mates and Bo aboard, and one of us stands ashore, a little way up from her. */
function ashore(team: number[], isle = TRADER) {
  const r = new TestRoom({ seed: 3, mates: 1 }), { room } = r, a = r.join('a', { hero: HERO.TULLY, team }), b = berthOf(isle, room.ship.beam), y = (x: number, z: number): number => landFloor(x, z, 9, 9);
  r.cheat('a', { at: [b.x, b.z, 0], anchor: 1, sail: 0, speed: 0 }); room.battle.next = Infinity; r.run(1);
  const put = (p: any, x: number, z: number): void => { Object.assign(p, { frame: FRAME.LAND, station: 0, x, z, y: y(x, z), vx: 0, vy: 0, vz: 0 }); };
  const at = { x: isle.x + 4, z: isle.z + 10 }; put(a, at.x, at.z);
  const bot = (hero: number): any => [...room.state.players.values()].find((p: any) => p.bot && p.slot !== BO && p.hero === hero);
  return { r, room, a, at, put, bot, bo: r.player('bo'), lay: (kind: number, dx: number, dz: number): number => room.haul.lodge(kind, at.x + dx, at.z + dz, 0), until: (seconds: number, done: () => boolean, hand = idle()): number => { let i = 0; for (; i < seconds * 60 && !done(); i++) r.step({ a: hand }); return i / 60; } };
}
const said = (r: TestRoom, slot: number): string[] => r.sent.filter((s) => s.type === 'say' && s.m.slot === slot).map((s) => s.m.text);

describe('T on something lying about', () => {
  it('sends the nearest hired mate for that very piece, and he comes back to whoever asked; Bo stays aboard', () => seeded(() => {
    const v = ashore([HERO.ROOK, HERO.EMBER]), other = v.lay(LOOT.BARREL, 2, 0), it = v.lay(LOOT.COFFER, 6, 3), rook = v.bot(HERO.ROOK); v.put(rook, v.at.x - 2, v.at.z);
    const m = v.room.brains.bring(v.a, it); expect(m.p.slot).toBe(rook.slot);
    const took = v.until(90, () => v.room.state.loot[it].frame === FRAME.SHIP && !v.room.state.loot[it].by);
    expect(took).toBeLessThan(90); expect(said(v.r, rook.slot).length).toBeGreaterThan(0);
    expect(v.room.state.loot[other]).toMatchObject({ frame: FRAME.LAND, by: 0 });
    expect(v.until(60, () => rook.frame === FRAME.LAND && Math.hypot(rook.x - v.a.x, rook.z - v.a.z) < 6)).toBeLessThan(60);
    expect(onShip(v.bo.frame)).toBe(true); expect(onShip(v.bot(HERO.EMBER).frame)).toBe(true);
  }));
  it('sends one from the ship when nobody is ashore, and Bo when he is the only one', () => seeded(() => {
    const v = ashore([HERO.ROOK]), it = v.lay(LOOT.BARREL, 5, 2);
    expect(v.room.brains.bring(v.a, it).p.slot).toBe(v.bot(HERO.ROOK).slot);
    const w = ashore([]), one = w.lay(LOOT.BARREL, 5, 2);
    expect(w.room.brains.bring(w.a, one).p.slot).toBe(BO);
    expect(w.until(120, () => w.room.state.loot[one].frame === FRAME.SHIP && !w.room.state.loot[one].by)).toBeLessThan(120);
  }));
  it('is taken aboard and not over the counter, also beside the trader', () => seeded(() => {
    const v = ashore([HERO.ROOK]), it = v.lay(LOOT.BARREL, 1, 1); v.room.brains.bring(v.a, it);
    v.until(90, () => v.room.state.loot[it].frame === FRAME.SHIP && !v.room.state.loot[it].by);
    expect(v.room.state.gold).toBe(0); expect(v.room.state.loot[it].kind).toBe(LOOT.BARREL);
  }));
  it('is fished out of the sea as well', () => seeded(() => {
    const v = ashore([HERO.ROOK]); Object.assign(v.a, { frame: FRAME.SHIP, x: 0, y: v.room.ship.deck, z: 0 }); v.r.cheat('a', { at: [0, 0, 0], anchor: 1, sail: 0, speed: 0 });
    v.room.haul.float(LOOT.BARREL, 14, 3); const it = v.room.state.loot.findIndex((l: any) => l.kind === LOOT.BARREL);
    expect(v.room.brains.bring(v.a, it).p.slot).toBe(v.bot(HERO.ROOK).slot);
    expect(v.until(60, () => v.room.state.loot[it].frame === FRAME.SHIP && !v.room.state.loot[it].by)).toBeLessThan(60);
  }));
  it('is nothing for what is buried, carried or aboard already; a newer order comes first', () => seeded(() => {
    const v = ashore([HERO.ROOK], TREASURE), { brains, haul, state } = v.room;
    expect(brains.bring(v.a, 0)).toBeUndefined();
    haul.stow([LOOT.BARREL]); expect(brains.bring(v.a, state.loot.findIndex((l: any) => l.frame === FRAME.SHIP && l.kind))).toBeUndefined();
    const it = v.lay(LOOT.BARREL, 5, 0), m = brains.bring(v.a, it); brains.order(v.a, ORDER.HOLD, -1); v.r.run(20);
    expect(m.bring.item).toBe(-1); expect(state.loot[it].frame).toBe(FRAME.LAND);
  }));
});

describe('Carry and follow', () => {
  it('they pick up what lies near us, bring it along behind us, and stow it when we go aboard', () => seeded(() => {
    const v = ashore([HERO.ROOK, HERO.EMBER]), hands = [v.bot(HERO.ROOK), v.bot(HERO.EMBER)], things = [v.lay(LOOT.BARREL, 3, 0), v.lay(LOOT.BARREL, -3, 1)];
    hands.forEach((p, i) => v.put(p, v.at.x - 1 - i, v.at.z + 2));
    for (const p of hands) v.room.brains.order(v.a, ORDER.CARRY, p.slot);
    expect(v.until(25, () => hands.every((p) => p.load === LOOT.BARREL))).toBeLessThan(25);
    // Off they go with it, and nothing is put down on the way.
    v.until(5, () => false, idle({ mz: 1, yaw: Math.PI }));
    v.r.run(3); for (const p of hands) { expect(p.load).toBe(LOOT.BARREL); expect(p.frame).toBe(FRAME.LAND); expect(Math.hypot(p.x - v.a.x, p.z - v.a.z)).toBeLessThan(7); }
    Object.assign(v.a, { frame: FRAME.SHIP, x: 0, y: v.room.ship.deck, z: 0, vx: 0, vy: 0, vz: 0 });
    expect(v.until(90, () => things.every((i) => v.room.state.loot[i].frame === FRAME.SHIP && !v.room.state.loot[i].by))).toBeLessThan(90);
  }));
  it('"stay here" has them set it down', () => seeded(() => {
    const v = ashore([HERO.ROOK]), rook = v.bot(HERO.ROOK), it = v.lay(LOOT.BARREL, 3, 0); v.put(rook, v.at.x + 1, v.at.z + 2);
    v.room.brains.order(v.a, ORDER.CARRY, rook.slot); v.until(25, () => rook.load === LOOT.BARREL); expect(rook.load).toBe(LOOT.BARREL);
    v.room.brains.order(v.a, ORDER.HOLD, rook.slot); v.r.run(4);
    expect(rook.load).toBe(0); expect(v.room.state.loot[it]).toMatchObject({ frame: FRAME.LAND, by: 0 });
  }));
});
