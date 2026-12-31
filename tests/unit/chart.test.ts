import { describe, expect, it } from 'vitest';
import { CHART, ISLANDS, PLACE, ROCKS, SHIPS, TRADER, WORLD_RADIUS, openWater, placeOf } from '@dreadmates/shared';
import { TestRoom } from './room.ts';

const out = { x: 0, z: 0 };
describe('places on the sea chart', () => {
  it('has every island and rock on the paper', () => {
    for (const o of [...ISLANDS, ...ROCKS]) { expect(Math.abs(o.x - CHART.x) + o.r).toBeLessThan(CHART.wide); expect(Math.abs(o.z - CHART.z) + o.r).toBeLessThan(CHART.tall); }
  });
  it('moves any place to open water inside the world, and leaves open water alone', () => {
    for (let x = -1200; x <= 1200; x += 23) for (let z = -1200; z <= 1200; z += 23) {
      openWater(x, z, out);
      expect(Math.hypot(out.x, out.z)).toBeLessThan(WORLD_RADIUS - PLACE.edge + 1);
      for (const r of ROCKS) expect(Math.hypot(out.x - r.x, out.z - r.z)).toBeGreaterThan(r.r + PLACE.rock - 2);
      for (const i of ISLANDS) expect(Math.hypot(out.x - i.x, out.z - i.z)).toBeGreaterThan(i.r * 1.1 + PLACE.shore - 2);
    }
    expect(openWater(0, 0, out)).toEqual({ x: 0, z: 0 });
  });
  it('takes nothing for a place that is none', () => {
    for (const m of [undefined, null, 5, 'x', {}, { x: 1 }, { x: NaN, z: 0 }, { x: '1', z: 2 }, { x: Infinity, z: 0 }]) expect(placeOf(m)).toBeUndefined();
    expect(placeOf({ x: 9e9, z: 3 })).toEqual({ x: WORLD_RADIUS, z: 3 });
  });
});

const say = (t: TestRoom, id: string, m: unknown) => t.room.plot(id, m);
describe('the captain points at the chart', () => {
  it.each(SHIPS)('and Bo takes the $name there and stops', (d) => {
    const t = new TestRoom({ level: d.level }), st = t.room.state as any;
    t.join('a'); t.cheat('a', { at: [0, 0, 0], anchor: 0, sail: 0, speed: 0, holdFire: true, storm: 0 });
    say(t, 'a', { x: -90, z: 130 });
    t.run(0.1); expect([st.toX, st.toZ]).toEqual([-90, 130]);
    let there = Infinity;
    for (let i = 0; i < 120 && st.toX; i++) { t.run(1); there = Math.hypot(st.ship.x + 90, st.ship.z - 130); }
    expect(st.toX).toBe(0); expect(there).toBeLessThan(PLACE.near * 3);
    t.run(25); expect(Math.abs(st.ship.speed)).toBeLessThan(0.5);
  });
  it('docks at an island, and leaves the place behind for one, for a course or for a stop', () => {
    const t = new TestRoom({}), st = t.room.state as any;
    t.join('a'); t.cheat('a', { at: [0, 0, 0], anchor: 0 });
    say(t, 'a', { x: 100, z: -100 }); t.run(0.1); expect(st.toX).toBe(100);
    say(t, 'a', { x: TRADER.x + 5, z: TRADER.z }); t.run(0.1); expect(st.bound).toBe(TRADER.id + 1); expect(st.toX).toBe(0);
    say(t, 'a', { x: 100, z: -100 }); t.run(0.1); expect(st.bound).toBe(0); expect(st.toX).toBe(100);
    t.room.bo.stop(); t.run(0.1); expect(st.toX).toBe(0);
  });
  it('and nobody else', () => {
    const t = new TestRoom({}), st = t.room.state as any;
    t.join('a'); t.join('b'); t.cheat('a', { at: [0, 0, 0], anchor: 0 });
    say(t, 'b', { x: 100, z: -100 }); say(t, 'a', { x: 'no', z: 2 }); t.run(0.1);
    expect(st.toX).toBe(0); expect(st.toZ).toBe(0);
  });
});
