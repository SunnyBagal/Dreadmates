import { describe, expect, it } from 'vitest';
import { TestRoom, idle } from './room.ts';
import { BAIL, BTN, throwsLeft, CUTTER, DT, FRAME, LEAK, LOAD, SHIPS, STATION, bucketFree, bucketHook, floorAt, handy, isBucket, stationInReach, stepFlood, stepShip, wallow, type Handy, type PlayerState } from '@dreadmates/shared';

const pose = { x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0 };
const crew = (x: number, y: number, z: number, load = 0): PlayerState => ({ frame: FRAME.SHIP, x, y, z, vx: 0, vy: 0, vz: 0, grounded: true, station: 0, ctl: 0, ctl2: 0, held: 0, load, yaw: 0, pitch: 0 });

describe.each(SHIPS)('the bucket: $name', (d) => {
  const act = (p: PlayerState, yaw: number, flood: number, free = !isBucket(p.load)) => { const h: Handy = { act: '', item: -1 }; handy(d, pose, 0, p, yaw, [], h, { flood, free }); return h.act; };
  const hook = bucketHook(d);
  it('is taken from the mast, filled below, and thrown over either side', () => {
    const by = { x: hook.x, z: hook.z + 0.6 };
    expect(floorAt(d, by.x, by.z, d.deck)).toBeCloseTo(d.deck, 6);
    expect(act(crew(by.x, d.deck, by.z), Math.PI, 0.5)).toBe('bucket');
    expect(act(crew(by.x, d.deck, by.z), Math.PI, 0.5, false)).not.toBe('bucket');
    const below = crew(0.9, d.hold.floor, 0);
    expect(act({ ...below, load: LOAD.BUCKET }, 0, 0.5)).toBe('fill');
    expect(act({ ...below, load: LOAD.BUCKET }, 0, 0)).toBe('hang');
    expect(act({ ...below, load: LOAD.BUCKET_FULL }, Math.PI / 2, 0.5)).toBe('');
    for (const s of [1, -1]) {
      expect(act(crew(s * (d.beam - 1.2), d.deck, 1.5, LOAD.BUCKET_FULL), s * Math.PI / 2, 0.5)).toBe('throw');
      expect(act(crew(s * (d.beam - 1.2), d.deck, 1.5, LOAD.BUCKET_FULL), 0, 0.5)).toBe('');
    }
    // Empty again: it goes back on its hook at the mast, or by itself when you take hold of something else.
    expect(act(crew(by.x, d.deck, by.z, LOAD.BUCKET), Math.PI, 0.5)).toBe('hang');
    const gun = d.stations.find((s) => s.id === STATION.CANNON)!, idle = { ...crew(gun.x, gun.y, gun.z), load: LOAD.BUCKET };
    expect(act(idle, Math.PI / 2, 0.5)).toBe('station');
    expect(act(idle, Math.PI / 2, 0)).toBe('hang');
    // A second tap right after a throw does nothing.
    const h: Handy = { act: '', item: -1 };
    expect(handy(d, pose, 0, idle, Math.PI / 2, [], h, { flood: 0.5, free: false, thrown: true }).act).toBe('');
  });
  it('leaves the mast ladder and the winch their own places', () => {
    for (const s of d.stations.filter((s) => s.y === d.deck)) {
      const yaw = Math.atan2(s.prop.x - s.x, s.prop.z - s.z);
      expect(stationInReach(d, s, yaw)?.id).toBe(s.id);
      expect(act(crew(s.x, s.y, s.z), yaw, 0.5)).not.toBe('bucket');
    }
  });
});
it('there are two buckets, so two can bail and a third must wait', () => {
  expect(bucketFree([{ load: 0 }, { load: LOAD.CHEST }])).toBe(true);
  expect(bucketFree([{ load: 0 }, { load: LOAD.BUCKET_FULL }])).toBe(true);
  expect(bucketFree([{ load: LOAD.BUCKET }, { load: LOAD.BUCKET_FULL }])).toBe(false);
});

describe('a flooded ship', () => {
  it('takes as many throws as there is water: one for a little, eight for a full hold, and the pumps are no help above a quarter', () => {
    for (let f = 0.05; f < 1; f += 0.05) {
      let left = f, n = 0;
      while (left > 1e-9) { left = Math.max(0, left - BAIL.bucket); n++; }
      expect(throwsLeft(f)).toBe(n);
    }
    expect([0, 0.05, 0.5, 1].map((f) => throwsLeft(f))).toEqual([0, 1, 4, 8]);
    expect(stepFlood(0.6, 0, DT)).toBe(0.6);
    expect(stepFlood(0.2, 0, DT)).toBeCloseTo(0.2 - LEAK.pump * DT, 9);
  });
  it('is emptied by two in half the throws each', () => {
    const empty = (hands: number): number => {
      const r = new TestRoom(), ids = ['a', 'b'].slice(0, hands); ids.forEach((id) => r.join(id));
      r.cheat('a', { at: [0, 0, 0], anchor: 1, flood: 0.99 });
      let n = 0;
      for (; r.room.sim.flood > 0 && n < 20; n++) for (const [i, id] of ids.entries()) {
        r.cheat(id, { bucket: 2, place: [1.3 * (i ? -1 : 1), 1.5, 2.4] });
        r.step({ [id]: idle({ yaw: (i ? -1 : 1) * Math.PI / 2, buttons: BTN.USE }) }); r.step({ [id]: idle({ yaw: (i ? -1 : 1) * Math.PI / 2 }) });
      }
      return n;
    };
    const alone = empty(1), two = empty(2);
    // The pumps finish off the last quarter between throws.
    expect(alone).toBeGreaterThanOrEqual(7); expect(alone).toBeLessThanOrEqual(8); expect(two).toBe(Math.ceil(alone / 2));
  });
  it('sails slowly: hardly at all for a little water, about half speed when nearly full', () => {
    const run = (flood: number) => { const s = { x: 0, z: 0, heading: 0.5, speed: 0, flood, wheel: 0, sail: 1, trim: 0, anchor: 0, pace: 1, turn: 0 }; for (let i = 0; i < 14 * 60; i++) stepShip(CUTTER, s, 0, 0, DT); return s.speed; };
    const dry = run(0);
    expect(run(0.08) / dry).toBeCloseTo(1, 2);
    expect(run(0.4) / dry).toBeLessThan(0.82);
    expect(run(0.9) / dry).toBeGreaterThan(0.45); expect(run(0.9) / dry).toBeLessThan(0.55);
    expect(wallow(2)).toBeGreaterThan(0.4);
  });
});
