// T on a raider who is getting away: does Bo go after her? node tests/unit/chase.ts [seeds] [raids|far]
// `raids` are whole second-chest raids, five minutes at most, with T pressed on her whenever she is past 120 m and in sight. `far` begins with her astern of us, 83% flooded and a long way off, as testers met her.
import { rng } from '@dreadmates/shared';
import { raid } from './raid.ts';
import { TestRoom } from './room.ts';

/** T on the first raider, as the page sends it. */
export const press = (r: TestRoom): void => { r.room.brains.mark(0); };
export const apart = (r: TestRoom): number => { const s = r.room.sim, f = r.room.battle.foes[0]; return Math.hypot(f.x - s.x, f.z - s.z); };
export interface Chase { near: number; /** Seconds until she was within reach of the guns, or -1. */ caught: number; holes: number }
export function chase(seed: number, far: number, sent = false, more: object = {}, seconds = 120): Chase {
  const real = Math.random; Math.random = rng(seed * 13 + 1);
  try {
    const r = new TestRoom({ seed, mates: 1 }); r.join('a', { hero: 3 });
    r.cheat('a', { at: [0, 0, seed], anchor: 0, sail: 1, speed: 7, foe: { far, bearing: Math.PI + (seed % 5 - 2) * 0.3, heading: (seed % 3 - 1) * 0.8, flood: 0.83 }, ...more });
    // Told to sail on, before anybody thought of her.
    if (sent) r.room.order(r.player('a'), r.room.sim.heading);
    const o: Chase = { near: far, caught: -1, holes: 0 };
    for (let i = 0; i < seconds * 60; i++) {
      if (i === 60) press(r);
      r.step();
      if (!r.room.battle.foes[0].sailing) { if (o.caught < 0) o.caught = i / 60; break; }
      const d = apart(r); o.near = Math.min(o.near, d);
      if (d < 85 && o.caught < 0) { o.caught = i / 60; break; }
    }
    o.holes = r.room.battle.openHoles;
    return o;
  } finally { Math.random = real; }
}
if (process.argv[1]?.endsWith('chase.ts')) {
  const n = Number(process.argv[2] ?? 12), part = process.argv[3], ids = Array.from({ length: n }, (_, i) => i + 1);
  if (part !== 'far') for (const owner of ['guns', 'idle'] as const) {
    let past = 0, most = 0;
    const all = ids.map((i) => { let last = -99; return raid(i, owner, 1, 0, 300, { mates: 1, voyage: 1 }, (r, t) => {
      const f = r.room.battle.foes[0], d = apart(r);
      if (!f.sailing || t < 20) return;
      if (d > 150) past += 1 / 60;
      most = Math.max(most, d);
      if (d > 120 && d < 600 && t - last > 10) { last = t; press(r); }
    }); });
    console.log(`raids, person ${owner}`.padEnd(20), `she sank or struck ${all.filter((o) => o.sunkHer).length} of ${n}, we sank ${all.filter((o) => o.lostUs).length}, undecided ${all.filter((o) => !o.sunkHer && !o.lostUs).length}; ${(past / n).toFixed(0)} s a raid past 150 m, furthest ${most.toFixed(0)} m, ${(all.reduce((k, o) => k + o.seconds, 0) / n).toFixed(0)} s each`);
  }
  if (part !== 'raids') for (const sent of [false, true]) for (const far of [200, 300, 425]) { const all = ids.map((i) => chase(i, far, sent)), got = all.filter((o) => o.caught >= 0); console.log(`${far} m off, T${sent ? ', on a course' : ''}`.padEnd(28), `caught ${got.length} of ${n}${got.length ? ` after ${(got.reduce((k, o) => k + o.caught, 0) / got.length).toFixed(0)} s` : ''}, nearest ${(all.reduce((k, o) => k + o.near, 0) / n).toFixed(0)} m`); }
  process.exit(0);
}
