import { describe, expect, it } from 'vitest';
import { BO, CUTTER, SHIPS, STATION, floorAt, hullHalfWidth, isClimbing, rng, solidTop, type ShipDef } from '@dreadmates/shared';
import { FOE } from '../../server/src/battle.ts';
import { TestRoom } from './room.ts';

/** The real room with a player at the wheel, or not, and a raider kept abreast of us. Bo has a body like anybody's and walks by the ordinary rules. */
function deck(d: ShipDef, seed = 1) {
  const random = Math.random; Math.random = rng(seed);
  const r = new TestRoom({ seed, level: d.level }), room = r.room, bo = r.player('bo'), manned = new Set<number>();
  Math.random = random;
  r.join('a'); r.join('b');
  r.cheat('a', { at: [0, 0, 0], anchor: 0, sail: 0, speed: 0, holdFire: true, foe: { far: 45, bearing: 1.57 } });
  let hop = 0, blocked = 0;
  /** `side` keeps the raider abreast of us on that side: +1 port. 0 for no raider. */
  const run = (seconds: number, helm: boolean, side: number, until?: () => boolean) => {
    for (let i = 0; i < seconds * 60; i++) {
      const a = r.player('a'), b = r.player('b');
      if (helm) a.station = STATION.HELM; else if (a.station === STATION.HELM) { a.station = 0; a.x = 0; a.z = d.mast.z + 2; a.y = d.deck; }
      if (manned.size) b.station = STATION.CANNON + [...manned][0]; else { b.station = 0; b.x = 0; b.z = d.mast.z + 3; b.y = d.deck; }
      if (side) { room.state.foes[0].is = FOE.SAILING; Object.assign(room.battle.foes[0], { x: side * 45, z: 0, heading: 0, speed: 0, flood: 0 }); } else room.state.foes[0].is = FOE.NONE;
      Object.assign(room.sim, { x: 0, z: 0, heading: 0, turn: 0, speed: 0 });
      const { x, y, z } = bo;
      r.step();
      // Taking hold of something draws him onto the spot, as it does anybody. On foot he never jumps.
      if (bo.station === STATION.NONE) hop = Math.max(hop, Math.hypot(bo.x - x, bo.z - z), Math.abs(bo.y - y));
      // His middle never goes through anything solid, nor over the side, and his feet are on something.
      if (bo.station === STATION.NONE) {
        for (const s of d.solids) if (bo.x > s.x0 && bo.x < s.x1 && bo.z > s.z0 && bo.z < s.z1 && bo.y + 1.6 > s.bot && bo.y < solidTop(s, bo.z) - 0.45) blocked++;
        if (Math.abs(bo.x) > hullHalfWidth(d, bo.z) - 0.3 || Math.abs(floorAt(d, bo.x, bo.z, bo.y) - bo.y) > 0.3) blocked++;
      }
      room.battle.patchAll();
      if (until?.()) return i / 60;
    }
    return seconds;
  };
  return { r, bo, run, manned, state: room.state, check: () => { expect(hop).toBeLessThanOrEqual(0.1001); expect(blocked).toBe(0); expect(isClimbing(bo.station)).toBe(false); } };
}
const sideOf = (d: ShipDef, station: number) => d.cannons[station - STATION.CANNON]?.side;

describe.each(SHIPS)('Bo on his feet: $name', (d) => {
  it('leaves the wheel for the gun that bears, changes sides with her, and takes the wheel back', () => {
    const v = deck(d);
    expect(v.bo.slot).toBe(BO);
    expect(v.bo.station).toBe(STATION.HELM);
    // Somebody takes the wheel.
    expect(v.run(9, true, 1, () => v.bo.station >= STATION.CANNON)).toBeLessThan(d === CUTTER ? 4 : 7);
    expect(sideOf(d, v.bo.station)).toBe(1);
    v.run(10, true, 1);
    const shots = v.r.sent.filter((l) => l.type === 'fire' && l.m.ship === 0);
    expect(shots.length).toBeGreaterThan(2);
    for (const s of shots) expect(d.cannons[s.m.gun].side).toBe(1);
    // She crosses to the other side.
    v.run(9, true, -1, () => v.bo.station >= STATION.CANNON && sideOf(d, v.bo.station) === -1);
    expect(sideOf(d, v.bo.station)).toBe(-1);
    // The wheel is let go, and she is gone.
    v.run(9, false, 0, () => v.bo.station === STATION.HELM);
    expect(v.bo.station).toBe(STATION.HELM);
    v.check();
  });
  it('steps aside when there is nobody to fight, and leaves the crew their own guns', () => {
    const v = deck(d);
    v.run(4, true, 0);
    expect(v.bo.station).toBe(STATION.NONE);
    expect(v.bo.z).toBeLessThan(d.quarterZ);
    if (d.cannons.length === 2) {
      // One gun a side: with a person at it, there is none for him.
      v.manned.add(0); v.run(6, true, 1); expect(v.bo.station).toBeLessThan(STATION.CANNON); v.check(); return;
    }
    v.manned.add(0);
    v.run(9, true, 1);
    const his = v.bo.station - STATION.CANNON;
    expect(his).toBeGreaterThan(0); expect(d.cannons[his].side).toBe(1);
    v.manned.clear(); v.manned.add(his);
    v.run(6, true, 1);
    expect(v.bo.station).not.toBe(STATION.CANNON + his); expect(sideOf(d, v.bo.station)).toBe(1);
    v.check();
  });
  it('gives up the wheel to anybody who asks for it', () => {
    const v = deck(d), a = v.r.player('a');
    v.run(1, false, 0);
    expect(v.bo.station).toBe(STATION.HELM);
    v.r.room.use(Object.assign(a, { station: 0, x: v.bo.x, y: v.bo.y, z: v.bo.z, yaw: 0, load: 0 }));
    expect(a.station).toBe(STATION.HELM);
    expect(v.bo.station).toBe(STATION.NONE);
  });
});

it('Bo aims well, but not perfectly', () => {
  let hits = 0, shots = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const v = deck(CUTTER, seed);
    v.run(40, true, seed % 2 ? 1 : -1);
    shots += v.r.sent.filter((l) => l.type === 'fire').length; hits += v.r.sent.filter((l) => l.type === 'hit' && l.m.k === 'ship').length;
    expect(v.state.foes[0].is).toBe(FOE.SAILING);
  }
  expect(shots).toBeGreaterThan(60);
  expect(hits / shots).toBeGreaterThan(0.4); expect(hits / shots).toBeLessThan(0.9);
});
