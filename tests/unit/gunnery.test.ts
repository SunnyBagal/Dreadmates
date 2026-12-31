import { describe, expect, it } from 'vitest';
import { DT, GUN, SHIPS, Sea, ballAt, liftFor, reachOf, rng, shipPose, type ShipDef, type Vec3 } from '@dreadmates/shared';
import { Gunner } from '../../client/src/gunner.ts';
import { Battle, freshShip } from '../../server/src/battle.ts';
import { ShipSchema, VoyageState } from '../../server/src/schema.ts';

interface Fall { /** How far out it fell, as seen from her deck, and how far the line of marks said. */ fell: number; said: number; /** How far the real ball passed above or below each mark on its way. */ off: number[] }
/** Click `n` times from every gun in turn, with her sailing on. The server fires `lag` seconds after the marks were looked at, as it does over a network. */
function shoot(d: ShipDef, range: number, storm: number, speed: number, lag: number, n: number, flood = 0): Fall[] {
  const st = new VoyageState(), ours = freshShip(), pose = { x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0 }, sea = new Sea(), g = new Gunner(), falls: Fall[] = [], p: Vec3 = { x: 0, y: 0, z: 0 }, q: Vec3 = { x: 0, y: 0, z: 0 };
  const lay = liftFor(range, -(d.deck + 0.68 * d.fit)), late = Math.round(lag / DT);
  let shot: any, now: Fall;
  st.ship = new ShipSchema(); st.t = 100; st.storm = storm;
  const b = new Battle(st, d, (type, m: any) => {
    if (type === 'fire') shot = m;
    if (type !== 'hit') return;
    expect(m.k).toBe('sea');
    const fly = m.t - shot.t, x = m.x - shot.x - Math.sin(ours.heading) * speed * fly, z = m.z - shot.z - Math.cos(ours.heading) * speed * fly;
    // Straight along the barrel.
    expect(Math.atan2(x, z)).toBeCloseTo(ours.heading + d.cannons[shot.gun].side * (Math.PI / 2) + 0.2, 5);
    now.fell = Math.hypot(x, z);
    falls.push(now);
  }, () => {}, rng(1));
  b.next = Infinity; g.lag = lag;
  Object.assign(ours, { heading: 0.4, speed, flood });
  for (let i = 0, flies = false; falls.length < n; i++) {
    st.t += DT; ours.flood = flood; ours.x += Math.sin(0.4) * speed * DT; ours.z += Math.cos(0.4) * speed * DT;
    // Round and round in clear water.
    if (Math.hypot(ours.x, ours.z) > 60 && i % 180 === 100) ours.x = ours.z = 0;
    // From the fall of one ball to the next look along the barrel, nobody asks how the sea or the ship lies.
    if (flies || i % 180 === 0 || i % 180 === late) { sea.set(st.t, storm); shipPose(d, ours, 0, sea, pose); }
    const gun = falls.length % Math.min(4, d.cannons.length);
    if (i % 180 === 0) { g.solve(d, gun, pose, speed, 0.2, lay, sea); now = { fell: 0, said: g.range, off: [] }; }
    if (i % 180 === late) {
      expect(b.fire(gun, 0.2, lay, pose, ours)).toBe(true); flies = true;
      const flat = Math.hypot(g.aim.vx, g.aim.vz);
      for (let r = 25; r < now!.said; r += 25) now!.off.push(Math.abs(ballAt(shot, r / flat, p).y - ballAt(g.aim, r / flat, q).y));
    }
    const down = falls.length;
    b.step(ours, pose, sea, DT);
    if (falls.length > down) flies = false;
  }
  return falls;
}
const sorted = (a: number[]): number[] => a.sort((x, y) => x - y);

describe.each(SHIPS)('gunnery: $name', (d) => {
  it.each([[0, 0], [0, 8], [1, 0], [1, 8]])('lands where the line of marks ends (storm %d, speed %d)', (storm, speed) => {
    // In a storm a low shot skims the waves, and now and then clips one a little sooner or later than the line says.
    for (const range of storm ? [50, 75, 100, 150] : [25, 50, 75, 100, 150]) {
      const all = shoot(d, range, storm, speed, 0.17, 60), off = sorted(all.map((f) => Math.abs(f.fell - f.said)));
      expect(off[storm ? 45 : 56], `${range} m`).toBeLessThan(2);
      expect(off[56], `${range} m`).toBeLessThan(storm ? 6 : 2);
    }
  });
  it.each([0, 1])('passes every mark on the way as near as makes no odds (storm %d)', (storm) => {
    // A raider's side is some two metres high.
    const off = sorted([50, 100, 150].flatMap((range) => shoot(d, range, storm, 8, 0.17, 60)).flatMap((f) => f.off));
    expect(off[Math.floor(off.length * 0.95)]).toBeLessThan(storm ? 0.7 : 0.2);
  });
  it('still shoots with her decks nearly awash', () => { expect(shoot(d, 50, 1, 0, 0.17, 12, 0.95)).toHaveLength(12); });
  it('turns a distance into a tilt and back', () => {
    for (const range of [20, 40, 90, 160]) expect(reachOf(d, liftFor(range, -(d.deck + 0.68 * d.fit)))).toBeCloseTo(range, 6);
    expect(reachOf(d, GUN.low)).toBeLessThan(20); expect(reachOf(d, GUN.high)).toBeGreaterThan(GUN.far);
  });
});
