// Do the mates move like people? `node tools/mates/calm.ts [seeds] [seconds]`: for each scene and mate, a minute at a time,
// flicks (the look thrown one way and back within half a second, 20 degrees or more each way), full turns on the spot,
// changes of job, and the share of time spent pushing against something without getting anywhere.
import { FRAME, HOARD_AT, LAIR, ORDER, TREASURE, berthOf, digSite, rng } from '@dreadmates/shared';
import { TestRoom } from '../../tests/unit/room.ts';
const seeds = Number(process.argv[2] ?? 3), limit = Number(process.argv[3] ?? 90), turn = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
for (const scene of ['wait', 'raid', 'holed', 'dig', 'lair', 'trip']) {
  const sum = new Map<string, { min: number; flicks: number; spins: number; jobs: number; stuck: number }>();
  for (let seed = 1; seed <= seeds; seed++) {
    Math.random = rng(seed * 13 + 1);
    const r = new TestRoom({ seed, mates: 1 }), room = r.room, a = r.join('a', { hero: 3, team: [1, 4] }), sail = { at: [0, 0, seed], anchor: 0, sail: 1, speed: 6 };
    const lie = (isle: Parameters<typeof berthOf>[0], land: number[]): void => { const b = berthOf(isle, room.ship.beam); r.cheat('a', { at: [b.x, b.z, b.heading], anchor: 1, sail: 0, speed: 0, land }); r.step(); };
    if (scene === 'raid') r.cheat('a', { ...sail, foe: { far: 190, bearing: 0.5, heading: Math.PI } });
    if (scene === 'holed') r.cheat('a', { ...sail, breach: 4, flood: 0.3 });
    if (scene === 'dig') { const s = digSite(room.state.site); lie(TREASURE, [s.x + 1, s.z]); room.brains.order(a, ORDER.LOOT, -1); }
    if (scene === 'lair') { lie(LAIR, [HOARD_AT.x - 12, HOARD_AT.z]); room.brains.order(a, ORDER.FIGHT, -1); }
    if (scene === 'trip') { r.step(); room.brains.order(a, ORDER.LOOT, -1); }
    r.step();
    const was = room.brains.minds.map((m: any) => ({ yaw: m.p.yaw, x: m.p.x, z: m.p.z, frame: m.p.frame, job: m.job?.name, run: 0, end: -99, last: 0, whole: 0, stuck: 0 }));
    for (let i = 1; i < limit * 60; i++) {
      r.step();
      room.brains.minds.forEach((m: any, k: number) => {
        const w = was[k], p = m.p, name = p.name || String(p.slot);
        let s = sum.get(name); if (!s) sum.set(name, s = { min: 0, flicks: 0, spins: 0, jobs: 0, stuck: 0 });
        s.min += 1 / 3600;
        const dy = turn(p.yaw - w.yaw), gone = Math.hypot(p.x - w.x, p.z - w.z);
        // One throw of the look ends when it turns the other way.
        if (dy * w.run < 0) { if (Math.abs(w.run) > 0.35) { if (w.last * w.run < 0 && i - w.end < 30) s.flicks++; w.last = w.run; w.end = i; } w.run = 0; }
        w.run += dy;
        w.whole = gone < 0.01 ? w.whole + dy : 0; if (Math.abs(w.whole) > 6.2) { s.spins++; w.whole = 0; }
        if (Math.hypot(m.body.wx ?? 0, m.body.wz ?? 0) > 0.3 && gone < 0.004 && w.frame === p.frame) s.stuck += 1 / 3600;
        if (m.job?.name !== w.job) { s.jobs++; w.job = m.job?.name; }
        w.yaw = p.yaw; w.x = p.x; w.z = p.z; w.frame = p.frame;
      });
    }
  }
  for (const [n, s] of sum) console.log(scene.padEnd(6), n.padEnd(8), `flicks ${(s.flicks / s.min).toFixed(1)}  spins ${(s.spins / s.min).toFixed(2)}  jobs ${(s.jobs / s.min).toFixed(1)}  pushing ${(100 * s.stuck / s.min).toFixed(1)}%`);
}
process.exit(0);
