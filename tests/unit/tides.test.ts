import { describe, expect, it } from 'vitest';
import {
  BTN, DT, FRAME, HOME, ISLANDS, PLAYER, SHIPS, Sea, TIDE, TIDEWATER, TIDE_ROUND, aground, berthOf, digSite, ebb, groundHeight, rng, sandAt, seaBed, shipPose, siteCount, standAt, stepPlayer, stepShip, strokeAt, tideAt, tideTurns, worldY,
  type PlayerInput, type PlayerState,
} from '@dreadmates/shared';
import { TestRoom, idle } from './room.ts';

const LOW = TIDE.high + TIDE.fall + 5, I = TIDEWATER, bank = { x: I.x + 1, z: I.z + 60 }, cave = { x: I.x + 54, z: I.z + 4 };
const freshShip = () => ({ x: 0, z: 0, heading: 0, speed: 0, flood: 0, wheel: 0, sail: 0, trim: 0, anchor: 0, pace: 0, turn: 0 });
const input = (o: Partial<PlayerInput> = {}): PlayerInput => ({ mx: 0, mz: 0, yaw: 0, pitch: 0, buttons: 0, ...o });
/** A room whose clock stands at `t`, with one of the crew at a place. */
const at = (t: number, x: number, z: number) => { const r = new TestRoom({ t }); const p = r.join('a'); r.cheat('a', { land: [x, z] }); r.run(1); return { r, p }; };

describe('the tide', () => {
  it('falls and comes back once a round, smoothly, and turns when the bell says', () => {
    let most = 0;
    for (let t = 0; t < TIDE_ROUND * 2; t += 0.1) most = Math.max(most, Math.abs(ebb(I.x, I.z, t + 0.1) - ebb(I.x, I.z, t)) / 0.1);
    expect(most).toBeLessThan(0.12);
    expect(tideAt(0)).toBe(0); expect(tideAt(LOW)).toBe(1); expect(tideAt(TIDE_ROUND)).toBe(0);
    const turn = TIDE.high + TIDE.fall + TIDE.low;
    expect(tideTurns(turn - 7)).toBeCloseTo(7); expect(strokeAt(turn - TIDE.bell - 0.1)).toBe(-1); expect(strokeAt(turn - TIDE.bell + 0.1)).toBe(0); expect(strokeAt(turn + 1)).toBeGreaterThan(5); expect(strokeAt(turn + 20)).toBe(-1);
  });
  it('is felt round the one island and nowhere else', () => {
    for (const i of ISLANDS) if (i !== I) expect(ebb(i.x + i.r, i.z, LOW)).toBe(0);
    const s = new Sea().set(LOW, 0), far = new Sea().set(LOW, 0);
    expect(s.height(I.x - I.r - 10, I.z)).toBeLessThan(-2.4); expect(far.height(I.x - TIDE.gone - 5, I.z)).toBeGreaterThan(-1.2);
  });
  it('bares the way to the wreck and the cave, and drowns it again', () => {
    for (const p of [bank, cave, { x: I.x + 5, z: I.z + 46 }, { x: I.x + 42, z: I.z + 4 }]) { const y = groundHeight(p.x, p.z); expect(y).toBeGreaterThan(-TIDE.drop + 0.6); expect(y).toBeLessThan(-1.4); }
  });
});

describe('what is said of the tide', () => {
  it('calls the sand bare only once it stands clear of the waves, and for two minutes', () => {
    const way = I.shoals!.flatMap((b) => [0.5, 1].map((k) => ({ x: I.x + b.x0 + (b.x1 - b.x0) * k, z: I.z + b.z0 + (b.z1 - b.z0) * k }))), sea = new Sea();
    let bare = 0, was = 0; const order: number[] = [];
    for (let t = 0; t < TIDE_ROUND; t += 0.25) {
      const s = sandAt(t); if (s !== was) order.push(was = s);
      // At high water every part of the way is covered.
      sea.set(t, 0); const dry = way.map((p) => groundHeight(p.x, p.z) > sea.height(p.x, p.z));
      if (s === 2) { expect(dry.every(Boolean), `at ${t}`).toBe(true); }
      if (s === 0) expect(dry.some(Boolean), `at ${t}`).toBe(false);
      if (dry.every(Boolean)) bare += 0.25;
    }
    expect(order).toEqual([1, 2, 3]); expect(bare).toBeGreaterThan(110); expect(bare).toBeLessThan(140);
  });
});

describe('people and the tide', () => {
  /** On foot from the beach to a place, straight, for so many seconds. */
  const walk = (t: number, from: [number, number], to: { x: number; z: number }, seconds = 20): PlayerState => {
    const p = { frame: FRAME.LAND, x: from[0], y: groundHeight(...from), z: from[1], vx: 0, vy: 0, vz: 0, grounded: true, station: 0, ctl: 0, ctl2: 0, held: 0, load: 0, yaw: 0, pitch: 0 } as PlayerState;
    for (let i = 0; i < seconds * 60 && Math.hypot(to.x - p.x, to.z - p.z) > 0.5; i++) stepPlayer(SHIPS[0], p, input({ mz: 1, yaw: Math.atan2(to.x - p.x, to.z - p.z) }), DT, ebb(p.x, p.z, t));
    return p;
  };
  it('walk dry to the wreck and into the cave at low water, and not at high', () => {
    for (const [from, to] of [[[I.x + 3, I.z + 30], bank], [[I.x + 30, I.z + 4], cave]] as const) {
      const p = walk(LOW, [...from], to); expect(Math.hypot(p.x - to.x, p.z - to.z)).toBeLessThan(0.6); expect(p.grounded).toBe(true);
      const q = walk(0, [...from], to); expect(Math.hypot(q.x - to.x, q.z - to.z)).toBeGreaterThan(5);
    }
  });
  it('are floated off the bank when it comes back, without a jump, and set down on it when it goes', () => {
    const turn = TIDE.high + TIDE.fall + TIDE.low, { r, p } = at(turn - 2, bank.x, bank.z);
    const y = () => (p.frame === FRAME.WATER ? worldY(p.y, r.room.sea.height(p.x, p.z)) : p.y);
    expect(p.frame).toBe(FRAME.LAND); let was = y(), most = 0;
    for (let i = 0; i < 60 * 50; i++) { r.step(); most = Math.max(most, Math.abs(y() - was)); was = y(); }
    expect(p.frame).toBe(FRAME.WATER); expect(most).toBeLessThan(0.1); expect(r.room.state.hp[p.slot]).toBe(100);
    const down = at(TIDE.high - 2, I.x + 5, I.z + 46); expect(down.p.frame).toBe(FRAME.WATER);
    was = -99; most = 0;
    for (let i = 0; i < 60 * 42; i++) { down.r.step(); const h = down.p.frame === FRAME.WATER ? worldY(down.p.y, down.r.room.sea.height(down.p.x, down.p.z)) : down.p.y; if (was > -90) most = Math.max(most, Math.abs(h - was)); was = h; }
    expect(down.p.frame).toBe(FRAME.LAND); expect(most).toBeLessThan(0.1);
  });
  it('can always breathe in the cave, and swim out of it', () => {
    const { r, p } = at(0, cave.x, cave.z);
    expect(p.frame).toBe(FRAME.WATER); expect(p.y).toBeGreaterThan(-1.45);
    for (let i = 0; i < 60 * 9; i++) r.step({ a: idle({ mz: 1, yaw: -Math.PI / 2 }) });
    expect(p.x).toBeLessThan(I.x + 47);
  });
  it('swim into no wall of it', () => {
    const r = rng(4), inside = (x: number, z: number) => I.walls.some((b) => x > b.x0 + 0.05 && x < b.x1 - 0.05 && z > b.z0 + 0.05 && z < b.z1 - 0.05);
    const p = { frame: FRAME.WATER, x: cave.x - 3, y: PLAYER.float, z: cave.z, vx: 0, vy: 0, vz: 0, grounded: false, station: 0, ctl: 0, ctl2: 0, held: 0, load: 0, yaw: 0, pitch: 0 } as PlayerState;
    let yaw = 0;
    for (let i = 0; i < 6000; i++) { if (i % 60 === 0) yaw = r() * 6.28; const was = { ...p }; stepPlayer(SHIPS[0], p, input({ mz: 1, yaw, buttons: r() < 0.02 ? BTN.JUMP : 0 }), DT); expect(inside(p.x, p.z)).toBe(false); expect(Math.hypot(p.x - was.x, p.z - was.z)).toBeLessThan(0.2); if (Math.hypot(p.x - cave.x, p.z - cave.z) > 9) { p.x = cave.x - 3; p.z = cave.z; } }
  });
});

describe('ships and the tide', () => {
  it.each(SHIPS)('the $name floats at her berth at high water and lies on the sand at low, and can still creep away', (d) => {
    const b = berthOf(I, d.beam), pose = { x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0 }, s = Object.assign(freshShip(), { ...b, heading: 0, speed: 0, anchor: 1, turn: 0 }), sea = new Sea();
    expect(aground(d, b, 0)).toBe(false); expect(shipPose(d, s, 0, sea.set(0, 0), pose).y).toBeGreaterThan(seaBed(b.x, b.z) - d.keel);
    expect(aground(d, b, LOW)).toBe(true); expect(shipPose(d, s, 0, sea.set(LOW, 0), pose).y).toBeCloseTo(seaBed(b.x, b.z) - d.keel, 1);
    let was = NaN, most = 0;
    for (let t = 0; t < TIDE_ROUND; t += DT) { const { y } = shipPose(d, s, 0, sea.set(t, 0), pose); if (was === was) most = Math.max(most, Math.abs(y - was)); was = y; }
    expect(most).toBeLessThan(0.02);
    Object.assign(s, { anchor: 0, sail: 1, pace: 1 }); for (let i = 0; i < 60 * 30; i++) stepShip(d, s, LOW, 0, DT);
    expect(Math.hypot(s.x - b.x, s.z - b.z)).toBeGreaterThan(15);
  });
});

describe('treasure and the tide', () => {
  it('has a place to dig at high water and one that must wait for low', () => {
    const all = Array.from({ length: siteCount }, (_, n) => digSite(n)).filter((s) => s.isle === I).map((s) => groundHeight(s.x, s.z));
    expect(all.some((y) => y > 1)).toBe(true); expect(all.some((y) => y < -1.4)).toBe(true);
  });
  it('floats wood off the bank and lays it down again', () => {
    const turn = TIDE.high + TIDE.fall + TIDE.low, { r } = at(turn - 2, HOME.x, HOME.z), n = r.room.haul.lodge(2, bank.x, bank.z, 0), a = r.room.state.loot[n];
    expect(a.frame).toBe(FRAME.LAND); expect(a.y).toBeCloseTo(standAt(bank.x, bank.z)); r.run(45); expect(a.frame).toBe(FRAME.WATER);
    a.x = bank.x; r.run(TIDE.high + TIDE.fall); expect(a.kind === 0 || a.frame === FRAME.LAND).toBe(true);
  });
});
