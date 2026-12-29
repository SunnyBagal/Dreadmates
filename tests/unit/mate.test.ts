import { describe, expect, it } from 'vitest';
import { BRIG, CUTTER, DT, STATION, Sea, floorAt, hullHalfWidth, rng, shipPose, solidTop, type ShipDef } from '@dreadmates/shared';
import { Battle, FOE, freshShip } from '../../server/src/battle.ts';
import { Mate } from '../../server/src/mate.ts';
import { ShipSchema, VoyageState } from '../../server/src/schema.ts';

function deck(d: ShipDef, seed = 1) {
  const st = new VoyageState(), ours = freshShip(), pose = { x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0 }, sea = new Sea(), log: { type: string; m: any }[] = [];
  st.ship = new ShipSchema(); st.enemy = new ShipSchema(); st.t = seed * 30; st.storm = 0; st.foe = 0;
  const b = new Battle(st, d, (type, m) => log.push({ type, m }), () => {}, rng(seed)), bo = new Mate(d, rng(seed + 5)), manned = new Set<number>();
  b.holdFire = true;
  b.arrive(ours, 45, Math.PI / 2);
  let hop = 0, blocked = 0;
  /** `side` keeps the raider abreast of us on that side: +1 port. 0 for no raider. */
  const run = (seconds: number, helm: boolean, side: number, until?: () => boolean) => {
    for (let i = 0; i < seconds * 60; i++) {
      st.t += DT; sea.set(st.t, 0);
      shipPose(d, ours, 0, sea, pose);
      if (side) Object.assign(b.foe, { x: side * 45, z: 0, heading: 0, speed: 0, flood: 0 });
      const { x, y, z } = bo;
      bo.step(helm, (g) => manned.has(g), ours, pose, side ? b.foe : undefined, b.foePose, b, DT);
      hop = Math.max(hop, Math.hypot(bo.x - x, bo.z - z), Math.abs(bo.y - y));
      // His middle never goes through anything solid, nor over the side, and his feet are on something.
      for (const s of d.solids) if (bo.x > s.x0 && bo.x < s.x1 && bo.z > s.z0 && bo.z < s.z1 && bo.y + 1.6 > s.bot && bo.y < solidTop(s, bo.z) - 0.45) blocked++;
      if (Math.abs(bo.x) > hullHalfWidth(d, bo.z) - 0.3 || Math.abs(floorAt(d, bo.x, bo.z, bo.y) - bo.y) > 0.3) blocked++;
      b.step(ours, pose, sea, DT); b.patchAll();
      if (until?.()) return i / 60;
    }
    return seconds;
  };
  return { st, bo, b, run, manned, log, check: () => { expect(hop).toBeLessThan(0.1); expect(blocked).toBe(0); } };
}
const sideOf = (d: ShipDef, station: number) => d.cannons[station - STATION.CANNON]?.side;

describe.each([CUTTER, BRIG])('Bo on his feet: $name', (d) => {
  it('leaves the wheel for the gun that bears, changes sides with her, and takes the wheel back', () => {
    const v = deck(d);
    v.run(2, false, 1);
    expect(v.bo.station).toBe(STATION.HELM);
    // Somebody takes the wheel.
    expect(v.run(9, true, 1, () => v.bo.station >= STATION.CANNON)).toBeLessThan(d === CUTTER ? 4 : 7);
    expect(sideOf(d, v.bo.station)).toBe(1);
    v.run(10, true, 1);
    const shots = v.log.filter((l) => l.type === 'fire' && l.m.ship === 0);
    expect(shots.length).toBeGreaterThan(2);
    for (const s of shots) expect(d.cannons[s.m.gun].side).toBe(1);
    // She crosses to the other side.
    v.run(9, true, -1, () => v.bo.station >= STATION.CANNON && sideOf(d, v.bo.station) === -1);
    expect(sideOf(d, v.bo.station)).toBe(-1);
    // The wheel is let go.
    v.run(9, false, -1, () => v.bo.station === STATION.HELM);
    expect(v.bo.station).toBe(STATION.HELM);
    v.check();
  });
  it('steps aside when there is nobody to fight, and leaves the crew their own guns', () => {
    const v = deck(d);
    v.run(4, true, 0);
    expect(v.bo.station).toBe(STATION.NONE);
    expect(v.bo.z).toBeLessThan(d.quarterZ);
    v.manned.add(0);
    v.run(9, true, 1);
    expect(v.bo.station).toBe(STATION.CANNON + 2);
    v.manned.add(2); v.manned.delete(0);
    v.run(6, true, 1);
    expect(v.bo.station).toBe(STATION.CANNON);
    v.check();
  });
});

it('Bo aims well, but not perfectly', () => {
  let hits = 0, shots = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const v = deck(CUTTER, seed);
    v.run(40, true, seed % 2 ? 1 : -1);
    shots += v.log.filter((l) => l.type === 'fire').length; hits += v.log.filter((l) => l.type === 'hit' && l.m.k === 'ship').length;
    expect(v.st.foe).toBe(FOE.SAILING);
  }
  expect(shots).toBeGreaterThan(60);
  expect(hits / shots).toBeGreaterThan(0.4); expect(hits / shots).toBeLessThan(0.9);
});
