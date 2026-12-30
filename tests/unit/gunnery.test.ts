import { describe, expect, it } from 'vitest';
import { DT, GUN, SHIPS, Sea, hullHalfWidth, layFor, reachOf, rng, shipPose, type ShipDef } from '@dreadmates/shared';
import { Battle, freshShip } from '../../server/src/battle.ts';
import { ShipSchema, VoyageState } from '../../server/src/schema.ts';

/** Fire `n` shots for one distance from every gun in turn, with her sailing on, and say how far from it each fell, as seen from her deck. */
function shoot(d: ShipDef, range: number, storm: number, speed: number, n: number, flood = 0): number[] {
  const st = new VoyageState(), ours = freshShip(), pose = { x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0 }, sea = new Sea(), off: number[] = [];
  let shot: any;
  st.ship = new ShipSchema(); st.enemy = new ShipSchema(); st.t = 100; st.storm = storm; st.foe = 0;
  const b = new Battle(st, d, (type, m: any) => {
    if (type === 'fire') shot = m;
    if (type !== 'hit') return;
    expect(m.k).toBe('sea');
    const fly = m.t - shot.t, x = m.x - shot.x - Math.sin(ours.heading) * speed * fly, z = m.z - shot.z - Math.cos(ours.heading) * speed * fly;
    // Straight along the barrel, and so far out.
    expect(Math.atan2(x, z)).toBeCloseTo(ours.heading + d.cannons[shot.gun].side * (Math.PI / 2) + 0.2, 5);
    off.push(Math.abs(Math.hypot(x, z) - range));
  }, () => {}, rng(1));
  b.next = Infinity;
  Object.assign(ours, { heading: 0.4, speed, flood });
  for (let i = 0; off.length < n; i++) {
    st.t += DT; ours.x = ours.z = 0; ours.flood = flood;
    sea.set(st.t, storm); shipPose(d, ours, 0, sea, pose);
    if (i % 180 === 0) expect(b.fire(off.length % 4, 0.2, layFor(d, range), pose, ours)).toBe(true);
    b.step(ours, pose, sea, DT);
  }
  return off.sort((p, q) => p - q);
}

describe.each(SHIPS)('gunnery: $name', (d) => {
  it.each([[0, 0], [0, 8], [1, 0], [1, 8]])('puts the ball at the distance shown (storm %d, speed %d)', (storm, speed) => {
    for (const range of [25, 50, 75, 100, 150]) {
      const off = shoot(d, range, storm, speed, 60);
      expect(off[59]).toBeLessThan(0.5);
    }
  });
  it('still shoots true with her decks nearly awash', () => {
    const off = shoot(d, 50, 1, 0, 60, 0.95);
    // Now and then one buries itself in a steep sea.
    expect(off[55]).toBeLessThan(1);
  });
  it('turns a tilt into a distance and back', () => {
    for (const range of [12, 40, 90, 160]) expect(reachOf(d, layFor(d, range))).toBeCloseTo(range, 6);
    expect(reachOf(d, GUN.low)).toBeLessThan(20); expect(reachOf(d, GUN.high)).toBeGreaterThan(GUN.far);
    expect(hullHalfWidth(d, 0)).toBeLessThan(reachOf(d, GUN.low));
  });
});
