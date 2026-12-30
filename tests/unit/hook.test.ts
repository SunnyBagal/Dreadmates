import { describe, expect, it } from 'vitest';
import { BRIG, CUTTER, FRAME, GALLEON, LOOT, LOOT_SLOTS, deckHeight, floorAt, handy, hullHalfWidth, stationInReach, type Handy, type Loot, type PlayerState, type ShipDef } from '@dreadmates/shared';
import { nearestAfloat } from '../../client/src/goal.ts';

const pose = { x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0 }, out: Handy = { act: '', item: -1 };
const nothing = (): Loot => ({ kind: LOOT.NONE, frame: FRAME.WATER, x: 0, y: 0, z: 0, yaw: 0, by: 0, deep: false, work: 0 });
const lying = (...some: Partial<Loot>[]): Loot[] => Array.from({ length: LOOT_SLOTS }, (_, i) => ({ ...nothing(), ...some[i] }));
const stand = (d: ShipDef, x: number, z: number): PlayerState => ({ slot: 0, frame: FRAME.SHIP, x, y: deckHeight(d, z), z, vx: 0, vy: 0, vz: 0, grounded: true, station: 0, load: 0, ctl: 0, ctl2: 0, yaw: 0, pitch: 0 }) as unknown as PlayerState;
const ask = (d: ShipDef, p: PlayerState, yaw: number, loot: Loot[]) => ({ ...handy(d, pose, 0, p, yaw, loot, out) });
/** Every place on deck from which something floating abreast is in reach of the hook, and which way to look at it. */
function* places(d: ShipDef) {
  for (let z = d.stern + 1; z < d.bow - 1; z += 0.4) for (const side of [-1, 1]) {
    const x0 = hullHalfWidth(d, z), at = { x: side * (x0 + 2), z };
    for (let x = -x0 + 0.4; x < x0 - 0.3; x += 0.4) {
      if (Math.abs(floorAt(d, x, z, deckHeight(d, z)) - deckHeight(d, z)) > 0.1 || Math.abs(at.x - x) > 7) continue;
      yield { p: stand(d, x, z), at, yaw: Math.atan2(at.x - x, 0) };
    }
  }
}

describe.each([['cutter', CUTTER], ['brig', BRIG], ['galleon', GALLEON]] as const)('F on the deck of the %s', (_name, d) => {
  it('hooks what floats by, wherever you stand and whatever gun or lever is in front of you, if you look at it', () => {
    let all = 0, inWay = 0, hooked = 0;
    for (const { p, at, yaw } of places(d)) {
      all++;
      if (stationInReach(d, p, yaw)) inWay++;
      if (ask(d, p, yaw, lying({ kind: LOOT.BARREL, ...at })).act === 'hook') hooked++;
    }
    expect(all).toBeGreaterThan(100); expect(inWay).toBeGreaterThan(all * 0.1);
    expect(hooked).toBe(all);
  });
  it('mans the gun when you look at the gun, though something floats elsewhere in reach', () => {
    const gun = d.stations.find((s) => s.name === 'Man the cannon')!, side = Math.sign(gun.prop.x), p = stand(d, gun.prop.x - side * 0.9, gun.prop.z), yaw = Math.atan2(side, 0);
    p.y = gun.y;
    expect(ask(d, p, yaw, lying()).act).toBe('station');
    const aft = lying({ kind: LOOT.BARREL, x: side * (hullHalfWidth(d, gun.prop.z) + 1), z: gun.prop.z - 5 });
    expect(ask(d, p, yaw, aft).act).toBe('station');
    expect(ask(d, p, Math.atan2(aft[0].x - p.x, aft[0].z - p.z), aft).act).toBe('hook');
  });
  it('gives the gun to whoever looks straight at it, as the mates do, unless something floats right behind it', () => {
    for (const s of d.stations.filter((s) => s.name === 'Man the cannon')) {
      const side = Math.sign(s.prop.x), p = stand(d, s.prop.x - side * 0.9, s.prop.z), out = hullHalfWidth(d, s.prop.z) + 3 - Math.abs(p.x);
      p.y = s.y;
      for (const deg of [-35, -20, 20, 35]) expect(ask(d, p, Math.atan2(side, 0), lying({ kind: LOOT.BARREL, x: p.x + side * out, z: p.z + out * Math.tan((deg * Math.PI) / 180) })).act, `${deg} degrees off`).toBe('station');
      expect(ask(d, p, Math.atan2(side, 0), lying({ kind: LOOT.BARREL, x: p.x + side * out, z: p.z })).act).toBe('hook');
    }
  });
  it('takes the next thing drifting past, and not the barrel just set down in front of you', () => {
    const x = hullHalfWidth(d, 0) - 1.5, p = stand(d, x, 0), down = { kind: LOOT.BARREL, frame: FRAME.SHIP, x: x + 0.85, y: p.y, z: 0 };
    expect(ask(d, p, Math.PI / 2, lying(down))).toMatchObject({ act: 'lift', item: 0 });
    expect(ask(d, p, Math.PI / 2, lying(down, { kind: LOOT.PLANKS, x: x + 4 }))).toMatchObject({ act: 'hook', item: 1 });
    // Turned to a barrel that lies elsewhere, F lifts it.
    expect(ask(d, p, 0, lying({ ...down, x, z: 0.85 }, { kind: LOOT.PLANKS, x: x + 4 }))).toMatchObject({ act: 'lift', item: 0 });
  });
  it('hooks the one you look at, of two', () => {
    const x = hullHalfWidth(d, 0) - 0.6, p = stand(d, x, 0), two = lying({ kind: LOOT.BARREL, x: x + 3, z: -3 }, { kind: LOOT.FRUIT, x: x + 3.4, z: 3.4 });
    expect(ask(d, p, Math.atan2(3, -3), two)).toMatchObject({ act: 'hook', item: 0 });
    expect(ask(d, p, Math.atan2(3, 3), two)).toMatchObject({ act: 'hook', item: 1 });
  });
});

describe('the marks on what is afloat', () => {
  it('point to the nearest three, nearest first, and to nothing sunk, carried, aboard or far away', () => {
    const at = (x: number, more: Partial<Loot> = {}) => ({ kind: LOOT.BARREL, x, ...more });
    const loot = lying(at(40), at(10), at(30), at(20), at(1, { deep: true }), at(2, { by: 1 }), at(3, { frame: FRAME.SHIP }), at(200));
    expect([...nearestAfloat(loot, { x: 0, z: 0 }, new Int8Array(3))]).toEqual([1, 3, 2]);
    expect([...nearestAfloat(lying(at(200), at(50)), { x: 0, z: 0 }, new Int8Array(3))]).toEqual([1, -1, -1]);
  });
});
