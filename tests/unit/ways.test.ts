import { describe, expect, it } from 'vitest';
import { BASKETS, CUTTER, DT, FRAME, HOARD_AT, ISLANDS, PLACES_ON, COUNTER_AT, digSite, freshArms, TIDE, standAt, SHIPS, rng, siteCount, stepPlayer, type ShipDef } from '@dreadmates/shared';
import { Body } from '../../server/src/brain/body.ts';
import { PlayerSchema } from '../../server/src/schema.ts';
import { Ways, deckOf, shoreOf } from '../../server/src/brain/way.ts';

function walker(frame: number, x: number, y: number, z: number): PlayerSchema {
  const p = new PlayerSchema();
  return Object.assign(p, { slot: 4, frame, x, y, z, vx: 0, vy: 0, vz: 0, grounded: true, station: 0, ctl: 0, ctl2: 0, held: 0, load: 0, yaw: 0, pitch: 0, ...freshArms() });
}
/** Walk by the real rules. Gives the seconds it took and the metres covered, or -1. */
function trip(d: ShipDef, p: PlayerSchema, x: number, y: number, z: number, limit: number, low = 0): { took: number; body: Body; spun: number } {
  const body = new Body(), ways = new Ways();
  let spun = 0;
  for (let i = 0; i < limit * 60; i++) {
    ways.begin(); body.begin(p, 0);
    const there = body.walk(d, ways, x, y, z, 0.3);
    const was = body.input.yaw;
    const [input] = body.finish(0, 0, DT);
    spun += Math.abs(Math.atan2(Math.sin(input.yaw - was), Math.cos(input.yaw - was)));
    stepPlayer(d, p, input, DT, low);
    if (there) return { took: i / 60, body, spun };
  }
  return { took: -1, body, spun };
}

describe.each(SHIPS)('finding a way about the $name', (d) => {
  it('gets from anywhere to anywhere on foot, up and down every stair, without sticking or spinning', () => {
    const net = deckOf(d), r = rng(4);
    let lost = 0, all = 0, spun = 0;
    for (let n = 0; n < 60; n++) {
      const pick = (): number => { for (;;) { const i = Math.floor(r() * net.size); if (!Number.isNaN(net.y[i])) return i; } }, a = pick(), b = pick(), p = walker(FRAME.SHIP, net.x(a), net.y[a], net.z(a));
      const t = trip(d, p, net.x(b), net.y[b], net.z(b), 40), where = `${net.x(a).toFixed(2)},${net.y[a].toFixed(2)},${net.z(a).toFixed(2)} to ${net.x(b).toFixed(2)},${net.y[b].toFixed(2)},${net.z(b).toFixed(2)}, stopped at ${p.x.toFixed(2)},${p.y.toFixed(2)},${p.z.toFixed(2)}`;
      expect(t.took, where).toBeGreaterThanOrEqual(0);
      lost += t.body.lost; all += t.took; spun += t.spun;
    }
    expect(lost).toBeLessThan(all * 0.03);
    // A few turns to a trip, not a top.
    expect(spun / 60).toBeLessThan(12);
  });
  it('reaches every station', () => {
    for (const s of d.stations) if (s.y !== d.nest.y) for (const from of d.spawns) expect(trip(d, walker(FRAME.SHIP, from.x, d.deck, from.z), s.x, s.y, s.z, 20).took, s.name).toBeGreaterThanOrEqual(0);
  });
});

describe('finding a way ashore', () => {
  it('goes from the landing to everything worth going to, and back', () => {
    const goals: [number, number][] = [...BASKETS.map((b): [number, number] => [b.x, b.z]), ...Array.from({ length: siteCount }, (_, i): [number, number] => [digSite(i).x + 1, digSite(i).z]), ...PLACES_ON.flat().map((o): [number, number] => [o.x, o.z]), [COUNTER_AT.x, COUNTER_AT.z], [HOARD_AT.x - 1.2, HOARD_AT.z]];
    for (const [x, z] of goals) {
      const isle = ISLANDS.find((i) => Math.hypot(i.x - x, i.z - z) < i.r + 45)!, low = isle.shoals ? TIDE.drop : 0, net = shoreOf(isle), a = isle.pier ? net.near(isle.quay.x - isle.side, 1.3, isle.quay.z, 3) : net.near(isle.quay.x - isle.side * 4, 0, isle.quay.z, 4);
      const p = walker(FRAME.LAND, net.x(a), net.y[a], net.z(a)), y = standAt(x, z), where = `${isle.name} ${(x - isle.x).toFixed(0)}, ${(z - isle.z).toFixed(0)}`;
      const t = trip(CUTTER, p, x, y, z, 60, low);
      expect(t.took, `${where}, stopped at ${(p.x - isle.x).toFixed(1)}, ${p.y.toFixed(1)}, ${(p.z - isle.z).toFixed(1)}`).toBeGreaterThanOrEqual(0);
      expect(t.body.lost, where).toBeLessThan(1.5);
      expect(trip(CUTTER, p, net.x(a), net.y[a], net.z(a), 60, low).took, `${where} and back`).toBeGreaterThanOrEqual(0);
    }
  });
  it('works out no more than its share in one step', () => {
    const ways = new Ways(), net = shoreOf(ISLANDS[1]), a = net.near(ISLANDS[1].quay.x - 6, 0, ISLANDS[1].z, 8), b = net.near(digSite(0).x, 2, digSite(0).z, 3);
    let steps = 1;
    for (ways.begin(); !ways.to(net, b, a); ways.begin()) steps++;
    expect(steps).toBeGreaterThan(3); expect(steps).toBeLessThan(30);
  });
});
