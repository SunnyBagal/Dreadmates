import { describe, expect, it } from 'vitest';
import { BTN, FRAME, HULL, LEAK, SHIPS, canPlank, STATION, holdHalfWidth, leakage, rng, stationInReach, type PlayerState } from '@dreadmates/shared';
import { TestRoom, idle } from './room.ts';

const SEAS = { at: [0, 0, 0], anchor: 1, speed: 0 };
/** A room with one hand below, at the first hole, and `planks` in the store. */
function holed(planks: number, size?: number): { r: TestRoom; st: any; beside(): void } {
  const r = new TestRoom(); r.join('a'); r.cheat('a', { ...SEAS, planks });
  const st = r.room.state;
  r.room.battle.breach(1, 0, size);
  const h = st.holes[0], at = [h.x - Math.sign(h.x) * 0.8, r.room.ship.hold.floor, h.z];
  const beside = (): void => r.cheat('a', { place: at });
  beside();
  return { r, st, beside };
}
const mend = { a: idle({ buttons: BTN.MEND }) };
/** Seconds of holding R until `done`. */
const until = (r: TestRoom, done: () => boolean): number => { let n = 0; while (!done() && n < 60 * 20) { r.step(mend); n++; } return n / 60; };

describe('the hull', () => {
  it('is hurt by a hole as much as the hole is big, and a patch gives back only a little', () => {
    for (const size of [HULL.least, 1, HULL.most, HULL.blast]) {
      const { r, st } = holed(1, size);
      expect(st.hull).toBeCloseTo(1 - HULL.hole * size, 6);
      expect(until(r, () => !st.holes[0].open)).toBeCloseTo(LEAK.mend, 1);
      expect(st.hull).toBeCloseTo(1 - HULL.hole * size * (1 - HULL.patched), 6);
      // The patch is not a plank: none has been used, and it can still be seen.
      expect(st.planks).toBe(1); expect(st.holes[0].x).not.toBe(0);
    }
  });
  it('can always be patched with scrap, which takes longer and gives nothing back', () => {
    const { r, st } = holed(0, 1);
    expect(until(r, () => !st.holes[0].open)).toBeCloseTo(LEAK.mend * HULL.scrap, 1);
    expect(st.hull).toBeCloseTo(1 - HULL.hole, 6);
    // And with no plank there is nothing more to be done.
    r.run(4, mend);
    expect(st.hull).toBeCloseTo(1 - HULL.hole, 6);
  });
  it('is made good with planks, one at a time, until she is sound or they are gone', () => {
    const { r, st, beside } = holed(3, 1);
    r.cheat('a', { hull: 0.6 }); st.holes[0].open = false; beside();
    expect(until(r, () => st.planks === 2)).toBeCloseTo(HULL.set, 1);
    expect(st.hull).toBeCloseTo(0.75, 6);
    expect(st.holes[0].x).toBe(0); // The old patch has gone.
    until(r, () => st.planks === 0);
    expect(st.hull).toBe(1);
    r.run(4, mend); expect(st.planks).toBe(0);
  });
  it('takes no plank when she is sound, and loses an unfinished job slowly', () => {
    const { r, st, beside } = holed(3, 1);
    r.cheat('a', { hull: 1 }); st.holes[0].open = false; beside();
    r.run(4, mend); expect(st.planks).toBe(3);
    r.cheat('a', { hull: 0.5 });
    r.run(1.5, mend); expect(st.repair).toBeGreaterThan(0.5); expect(st.planks).toBe(3);
    r.run(4); expect(st.repair).toBe(0); expect(st.hull).toBeCloseTo(0.5, 6);
  });
  it('lets the sea in faster the more it is worn', () => {
    const one = [{ open: true, size: 1 }];
    expect(leakage(one, 1)).toBe(1);
    expect(leakage(one, 0)).toBeCloseTo(1 + HULL.worn, 9);
    expect(leakage([{ open: false, size: 1 }], 0)).toBe(0);
    expect(leakage([{ open: true, size: HULL.blast }], 0.5)).toBeGreaterThan(leakage(one, 0.5));
    // One hole in the worst of ships still leaves a minute and a half.
    expect(1 / (LEAK.rate * leakage(one, 0))).toBeGreaterThan(85);
  });
  it('never leaves nought to one, whatever is done to her, and a new ship is sound', () => {
    const r = new TestRoom(), rand = rng(3), st = r.room.state; r.join('a');
    for (let i = 0; i < 400; i++) {
      if (rand() < 0.6) r.room.battle.breach(rand() - 0.5, rand() * 8 - 4); else r.room.battle.timbers.patch(st.holes[i % 8], 1);
      expect(st.hull).toBeGreaterThanOrEqual(0); expect(st.hull).toBeLessThanOrEqual(1);
    }
    r.room.battle.patchAll();
    expect(st.hull).toBe(1); expect(r.room.battle.openHoles).toBe(0);
  });
});

describe.each(SHIPS)('nailing planks: $name', (d) => {
  const at = (x: number, y: number, z: number, more: object = {}): PlayerState => ({ frame: FRAME.SHIP, x, y, z, vx: 0, vy: 0, vz: 0, grounded: true, station: 0, ctl: 0, ctl2: 0, held: 0, load: 0, yaw: 0, pitch: 0, ...more });
  it('can be done all along both sides of the hold, and nowhere else', () => {
    const f = d.hold.floor;
    for (let z = d.hold.z0 + 0.5; z < d.hold.z1 - 0.5; z += 0.4) for (const s of [1, -1]) {
      const x = s * Math.max(0, holdHalfWidth(d, z, f + 0.25) - 0.3);
      expect(canPlank(d, at(x, f, z), 0.5, 1)).toBe(true);
      expect(canPlank(d, at(x, d.deck, z), 0.5, 1)).toBe(false);
      expect(canPlank(d, at(x, f, z), 1, 1)).toBe(false); expect(canPlank(d, at(x, f, z), 0.5, 0)).toBe(false);
      expect(canPlank(d, at(x, f, z, { load: 1 }), 0.5, 1)).toBe(false);
      // Another key does the nailing, so a gun down there is not in its way. Nothing else is within reach.
      expect(stationInReach(d, at(x, f, z), 0)?.id ?? STATION.CANNON).toBeGreaterThanOrEqual(STATION.CANNON);
    }
  });
});
