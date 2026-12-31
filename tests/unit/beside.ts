// T twice and three times on a raider: does Bo hold the ship where he was asked to? `node tests/unit/beside.ts [2|3] [cases each] [name]`. `FROM=100` takes seeds nobody has steered by.
import { HAVEN, ISLANDS, RAIDER, ROCKS, STATION, rng, wrapAngle } from '@dreadmates/shared';
import { safeHeading } from '../../server/src/pilot.ts';
import { gapOf } from './alongside.ts';
import { TestRoom } from './room.ts';

/** What she does while we close with her. `play` is what her captain does; the last two let her do as she likes. She keeps off the land in all of them, and one that runs goes at about three quarters of what our own ship then makes: nobody lies beside a ship that is faster. */
export const WAYS = ['still', 'running', 'circling', 'rocks', 'storm', 'two raiders'] as const;
export type Way = (typeof WAYS)[number];
/** Seconds he has to get there, and for which we then watch him keep it; and what counts as keeping it: metres from our rail to her keel, how far from parallel, and the leap from rail to rail. */
const TIME = { there: 60, keeps: 30 } as const, FITS = { least: 9, most: 21.5, askew: 0.45, leap: 2.5 } as const;
export interface Held { /** Seconds until he first was there, or -1. */ first: number; /** Share of the time after the minute that he kept it, 0 to 1. */ kept: number; far: number; askew: number; lost: boolean }
export function beside(way: Way, seed: number, presses: number, trace = false): Held {
  const real = Math.random; Math.random = rng(seed * 13 + 1);
  try {
    const level = [4, 1, 2, 3][seed % 4], r = new TestRoom({ seed, mates: 1, level, storm: way === 'storm' ? 1 : 0 }), { room } = r, a = r.join('a', { hero: 3, level }), f = room.battle.foes[0], other = room.battle.foes[1], g = { gap: 99, x: 0, z: 0 };
    // Past the rock and on over the middle of the map, where the others are: outward, both would come to the edge of the world and have to turn. Round and round needs open water.
    const rock = ROCKS[seed % ROCKS.length], out = Math.atan2(rock.x, rock.z) + (seed % 5 - 2) * 0.3, at = way === 'rocks' ? [rock.x + Math.sin(out) * (rock.r + 60), rock.z + Math.cos(out) * (rock.r + 60), out + Math.PI] : way === 'circling' ? [520, -380, seed] : [0, 0, seed];
    r.cheat('a', { at, anchor: 0, sail: 1, speed: 6, holdFire: true, foe: { far: way === 'running' ? 60 : 110, bearing: (seed % 7 - 3) * 0.6, heading: seed * 1.7 }, ...(way === 'two raiders' ? { foe2: { far: 130, bearing: (seed % 5 - 2) * 0.9 + 1, heading: seed } } : {}) });
    Object.assign(a, { x: 0, y: room.ship.deck, z: 0, station: STATION.NONE });
    room.battle.fire = () => false;
    // Only her sailing is under test: nobody boards, throws a line or fires.
    for (const e of room.battle.foes) { e.tricks.deal(0); e.aces.deal([]); }
    let run: number | undefined;
    if (way === 'still' || way === 'running' || way === 'circling') f.captain.step = (e: any, ours: any, _d: any, _o: any, dt: number) => {
      const away = Math.atan2(e.x - ours.x, e.z - ours.z), want = safeHeading(RAIDER, e, way === 'running' ? run ??= away : e.heading + (seed % 2 ? 0.12 : -0.12), HAVEN);
      e.pace = way === 'still' ? 0 : way === 'running' ? 0.75 * Math.min(1, room.ship.handling.top / RAIDER.handling.top) : 0.5; e.sail = way === 'still' ? 0 : 1; if (way === 'still') e.speed *= 1 - dt; if (way === 'running') e.speed = Math.min(e.speed, 0.6 * room.ship.handling.top);
      e.wheel += Math.max(-1.4 * dt, Math.min(1.4 * dt, (way === 'still' ? 0 : -wrapAngle(want - e.heading) * 1.8) - e.wheel));
    };
    r.run(0.5); for (let i = 0; i < presses; i++) { room.brains.mark(f.id, a.slot); r.run(0.4); }
    const o: Held = { first: -1, kept: 0, far: 0, askew: 0, lost: false }; let n = 0;
    for (let i = 0; i < (TIME.there + TIME.keeps) * 60; i++) {
      for (const p of room.state.players.values()) room.state.hp[p.slot] = 100;
      room.sim.flood = 0; f.flood = 0; other.flood = 0; r.step();
      if (!f.sailing) { o.lost = true; break; }
      const s = room.sim, dx = s.x - f.x, dz = s.z - f.z, off = Math.abs(dx * Math.cos(f.heading) - dz * Math.sin(f.heading)), on = Math.abs(dx * Math.sin(f.heading) + dz * Math.cos(f.heading)), turn = wrapAngle(s.heading - f.heading), askew = Math.min(Math.abs(turn), Math.PI - Math.abs(turn));
      const rail = Math.hypot(off, Math.max(0, on - RAIDER.bow)) - room.ship.beam;
      const fits = presses === 3 ? gapOf(room.ship, room.pose, f.pose, g).gap < FITS.leap : rail > FITS.least && rail < FITS.most && askew < FITS.askew && on < 14;
      if (trace && i % 180 === 0) console.log((i / 60).toFixed(0).padStart(3), 'do', room.state.mate, 'rail', rail.toFixed(1), 'on', on.toFixed(0), 'askew', askew.toFixed(2), 'v', s.speed.toFixed(1), f.speed.toFixed(1), 'turn', f.turn.toFixed(2), 'mood', f.captain.mood, 'shore', Math.min(...[...ROCKS, ...ISLANDS].map((k) => Math.hypot(k.x - s.x, k.z - s.z) - k.r)).toFixed(0), 'pace', s.pace.toFixed(1), fits ? 'yes' : '');
      if (fits && o.first < 0) o.first = i / 60;
      if (i >= TIME.there * 60) { n++; if (fits) o.kept += 1; o.far += rail; o.askew += askew; }
    }
    if (n) { o.kept /= n; o.far /= n; o.askew /= n; }
    return o;
  } finally { Math.random = real; }
}
/** Is that holding it? There within the minute, and for nine tenths of the time after. */
export const holds = (h: Held): boolean => !h.lost && h.first >= 0 && h.first <= TIME.there && h.kept >= 0.9;
if (process.argv[1]?.endsWith('beside.ts')) {
  const presses = Number(process.argv[2] ?? 2), cases = Number(process.argv[3] ?? 12), one = Number(process.env.SEED ?? 0), from = Number(process.env.FROM ?? 0);
  for (const way of WAYS) {
    if (process.argv[4] && way !== process.argv[4]) continue;
    const all = Array.from({ length: one ? 1 : cases }, (_, i) => beside(way, one || from + i + 1, presses, !!one));
    const mean = (f: (h: Held) => number): string => (all.reduce((s, h) => s + f(h), 0) / all.length).toFixed(1);
    console.log(`T ${presses}, ${way.padEnd(11)} held ${all.filter(holds).length}/${all.length}; there after ${mean((h) => h.first)} s, ${mean((h) => h.far)} m, ${mean((h) => h.askew * 57)} deg | ${all.map((h) => (h.lost ? 'gone' : (h.kept * 100).toFixed(0))).join(' ')}`);
  }
  process.exit(0);
}
