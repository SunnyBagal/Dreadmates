import { expect, it } from 'vitest';
import { STATION, rng } from '@dreadmates/shared';
import { TestRoom, idle } from './room.ts';
import { raid } from './raid.ts';

// Before, he sailed round and round her: 2.7 whole circles a minute, turning four fifths of the time, and never fired. She sank us ten times in ten.
// Now he holds a course, and keeps her off. But a raid is a crew's work: by himself he keeps the wheel, fires nothing, and is knocked about. The guns are for whoever is with him.
it('Bo alone holds a raider off without waltzing round her, and a crew beats her far sooner', () => {
  const all = [1, 2, 3, 4, 5, 6, 7, 8].map((s) => raid(s, 'idle', 1, 0, 420, { mates: 1, voyage: 2 })), mean = (f: (r: (typeof all)[number]) => number) => all.reduce((n, r) => n + f(r), 0) / all.length;
  // Up to seven minutes with nobody at the guns. She may well sink him, but never soon: he gives a crew two minutes at the very least to come to their senses.
  const kept = all.map((r) => (r.lostUs ? r.seconds : Infinity)).sort((a, b) => a - b);
  expect(kept[0]).toBeGreaterThanOrEqual(120); expect(kept[3]).toBeGreaterThanOrEqual(150);
  expect(all.map((r) => r.shots)).toEqual(all.map(() => 0));
  expect(mean((r) => r.hurt)).toBeGreaterThan(3);
  expect(mean((r) => r.circles) / mean((r) => r.seconds) * 60).toBeLessThan(1);
  expect(mean((r) => r.turning)).toBeLessThan(0.35);
  const crew = [1, 2, 3, 4].map((s) => raid(s, 'idle', 1, 0, 200, { mates: 1, voyage: 2, team: [1, 4] }));
  expect(crew.filter((r) => r.sunkHer).length).toBeGreaterThanOrEqual(3);
  // Together they win the race: they have done with her, on average, before she sinks Bo alone in the quickest of his eight. It used to say in 0.6 of the time his raids last,
  // from when those ran on for minutes with nobody winning. Now she sinks him, and every raid has an end, so that share measured something else.
  expect(crew.reduce((n, r) => n + r.seconds, 0) / 4).toBeLessThan(kept[0]);
});

it('Bo shows her to the gun a player has manned', () => {
  for (const [seed, gun] of [[1, 0], [2, 1], [3, 1], [4, 0]]) {
    const random = Math.random; Math.random = rng(seed);
    try {
      const r = new TestRoom({ seed, mates: 1 }), room = r.room, d = room.ship, side = d.cannons[gun].side;
      r.join('a');
      // She starts on the side away from that gun.
      r.cheat('a', { at: [0, 0, seed], anchor: 0, sail: 1, speed: 6, station: STATION.CANNON + gun, holdFire: true, foe: { far: 60, bearing: -side * 1.5, heading: 0 } });
      let bears = 0;
      for (let i = 0; i < 40 * 60; i++) {
        r.step({ a: idle({ yaw: side * Math.PI / 2 }) });
        const s = room.sim, f = room.battle.foes[0], off = Math.atan2(f.x - s.x, f.z - s.z) - s.heading;
        if (i > 15 * 60 && Math.sin(off) * side > 0.7 && Math.hypot(f.x - s.x, f.z - s.z) < 95) bears++;
      }
      expect(bears / (25 * 60)).toBeGreaterThan(0.6);
    } finally { Math.random = random; }
  }
});
