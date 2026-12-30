// A raid on the real room, with nobody at the browser, and the measure of how well the crew handle it.
// `[TEAM=2,4] [VOYAGE=3] node tests/unit/raid.ts [seeds] [level] [storm] [idle|guns]` prints the table.
import { DT, GUN, STATION, rng } from '@dreadmates/shared';
import { solve } from '../../server/src/mate.ts';
import { TestRoom, idle } from './room.ts';

export interface Raid {
  /** Seconds from her coming within 130 m to the end, and how it ended. */
  seconds: number; sunkHer: number; lostUs: boolean;
  /** Share of that time one of our guns bore on her within 95 m, the mean range, and how far it strayed from that. */
  bears: number; range: number; stray: number;
  /** Whole circles turned, and share of the time spent turning faster than 6 degrees a second. */
  circles: number; turning: number;
  shots: number; hits: number; theirs: number; hurt: number; flood: number; /** Our timbers at the end, 0 to 1. */ hull: number;
  /** What the helm said it was doing, in seconds. */
  doing: Record<number, number>;
}
/** `owner` stands about on deck, or works the guns himself about as well as a person does. `each` is called before every step. */
export function raid(seed: number, owner: 'idle' | 'guns' = 'idle', level = 1, storm = 0, limit = 150, options: object = {}, each?: (r: TestRoom, seconds: number) => void): Raid {
  const real = Math.random; Math.random = rng(seed * 13 + 1);
  try {
    const r = new TestRoom({ seed, level, storm, ...options }), room = r.room, d = room.ship, hand = rng(seed + 99), shake = () => hand() + hand() + hand() - 1.5;
    r.join('a', { hero: 3, team: (options as { team?: number[] }).team });
    room.state.voyage = (options as { voyage?: number }).voyage ?? room.state.voyage;
    r.cheat('a', { at: [0, 0, seed], anchor: 0, sail: 1, speed: 6, foe: { far: 190, bearing: (seed % 5 - 2) * 0.7, heading: Math.PI, trick: (options as { trick?: number }).trick } });
    const o: Raid = { seconds: 0, sunkHer: 0, lostUs: false, bears: 0, range: 0, stray: 0, circles: 0, turning: 0, shots: 0, hits: 0, theirs: 0, hurt: 0, flood: 0, hull: 1, doing: {} };
    let n = 0, sum = 0, square = 0, wait = 0, gun = -1; const lay = { traverse: 0, lift: 0, range: 0 };
    for (let i = 0; i < limit * 60; i++) {
      const s = room.sim, f = room.battle.foes[0], input = idle();
      if (owner === 'guns') {
        // One gun at a time, moving to whichever bears.
        let best = -1, off = 9;
        d.cannons.forEach((_c: unknown, g: number) => { solve(d, room.pose, g, s.speed, room.battle.foes[0].pose.x, room.battle.foes[0].pose.z, room.battle.foes[0].pose.y + 1.1, Math.sin(f.heading) * f.speed, Math.cos(f.heading) * f.speed, lay); const k = Math.abs(lay.traverse) - (g === gun ? 0.3 : 0); if (k < off) { off = k; best = g; } });
        if (best !== gun) { gun = best; wait = 2.5; r.cheat('a', { station: STATION.CANNON + gun }); }
        solve(d, room.pose, gun, s.speed, room.battle.foes[0].pose.x, room.battle.foes[0].pose.z, room.battle.foes[0].pose.y + 1.1, Math.sin(f.heading) * f.speed, Math.cos(f.heading) * f.speed, lay);
        wait -= DT;
        input.yaw = d.cannons[gun].side * Math.PI / 2 + lay.traverse; input.pitch = lay.lift;
        if (wait <= 0 && lay.range < 90 && Math.abs(lay.traverse) < GUN.traverse) { input.yaw += shake() * 0.16; input.pitch += shake() * 0.06; input.buttons = 4; wait = 1.6; }
      }
      each?.(r, i / 60);
      r.step({ a: input });
      const far = Math.hypot(f.x - s.x, f.z - s.z);
      if (s.flood >= 1) { o.lostUs = true; break; }
      if (room.state.foes[0].is >= 2) { o.sunkHer = n / 60; break; }
      if (!room.state.foes[0].is || (!n && far > 130)) continue;
      if (process.env.TRACE && n % 90 === 0) console.log((n / 60).toFixed(1), 'off', Math.round(Math.atan2(Math.sin(Math.atan2(f.x - s.x, f.z - s.z) - s.heading), Math.cos(Math.atan2(f.x - s.x, f.z - s.z) - s.heading)) * 57), 'far', far.toFixed(0), 'turn', s.turn.toFixed(2), 'gun', gun, 'does', room.state.mate, room.brains.minds[0].job?.name, 'pace', s.pace.toFixed(1), 'v', s.speed.toFixed(1), f.speed.toFixed(1), 'side', room.bo.war.side);
      n++; sum += far; square += far * far;
      if (d.cannons.some((_c: unknown, g: number) => { solve(d, room.pose, g, s.speed, f.x, f.z, 1.1, Math.sin(f.heading) * f.speed, Math.cos(f.heading) * f.speed, lay); return Math.abs(lay.traverse) < GUN.traverse && lay.range < 95; })) o.bears++;
      o.circles += Math.abs(s.turn) * DT / 6.283;
      if (Math.abs(s.turn) > 0.105) o.turning++;
      o.doing[room.state.mate] = (o.doing[room.state.mate] ?? 0) + DT;
    }
    o.seconds = n / 60; o.range = sum / n; o.stray = Math.sqrt(Math.max(0, square / n - o.range ** 2)); o.bears /= n; o.turning /= n; o.flood = room.sim.flood; o.hull = room.state.hull;
    for (const { type, m } of r.sent) { if (type === 'fire') m.ship ? o.theirs++ : o.shots++; if (type === 'hit' && m.k === 'ship') m.ship ? o.hits++ : o.hurt++; }
    return o;
  } finally { Math.random = real; }
}

if (process.argv[1]?.endsWith('raid.ts')) {
  const seeds = Number(process.argv[2] ?? 10), level = Number(process.argv[3] ?? 1), storm = Number(process.argv[4] ?? 0);
  const only = process.argv[5];
  for (const owner of ['idle', 'guns'] as const) {
    if (only && only !== owner) continue;
    const all = Array.from({ length: seeds }, (_, i) => raid(i + 1, owner, level, storm, Number(process.env.LIMIT ?? 150), { mates: 1, voyage: Number(process.env.VOYAGE ?? 0), team: process.env.TEAM?.split(',').map(Number) })), mean = (f: (r: Raid) => number) => all.reduce((s, r) => s + f(r), 0) / seeds;
    const doing: Record<string, number> = {};
    for (const r of all) for (const k in r.doing) doing[k] = Math.round((doing[k] ?? 0) + r.doing[k]);
    console.log(owner.padEnd(5), JSON.stringify({ seconds: +mean((r) => r.seconds).toFixed(0), sunkHer: all.filter((r) => r.sunkHer).length, lostUs: all.filter((r) => r.lostUs).length, bears: +mean((r) => r.bears).toFixed(2), range: +mean((r) => r.range).toFixed(0), stray: +mean((r) => r.stray).toFixed(0), circlesPerMin: +(mean((r) => r.circles) / mean((r) => r.seconds) * 60).toFixed(2), turning: +mean((r) => r.turning).toFixed(2), shots: +mean((r) => r.shots).toFixed(1), hits: +mean((r) => r.hits).toFixed(1), theirs: +mean((r) => r.theirs).toFixed(1), hurt: +mean((r) => r.hurt).toFixed(1), hull: +mean((r) => r.hull).toFixed(2) }), JSON.stringify(doing));
  }
  process.exit(0);
}
