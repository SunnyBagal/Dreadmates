// A person at the wheel under real fire, and how long the guns stand empty: node tests/unit/helmed.ts [seeds]
// `before` is the same fight without the rule that one mate stays on the guns.
import { HERO, STATION, rng } from '@dreadmates/shared';
import { TestRoom, idle } from './room.ts';

export interface Helmed { seconds: number; empty: number; shots: number; sunk: boolean; lost: boolean; holes: number }
export function helmed(seed: number, team: number[], rule = true, limit = 120): Helmed {
  const real = Math.random; Math.random = rng(seed * 17 + 3);
  try {
    const r = new TestRoom({ seed, mates: 1 }), room = r.room, o: Helmed = { seconds: 0, empty: 0, shots: 0, sunk: false, lost: false, holes: 0 };
    if (!rule) room.brains.post = () => {};
    r.join('a', { hero: HERO.NIX, team });
    r.cheat('a', { at: [0, 0, seed], anchor: 0, sail: 1, speed: 6, station: STATION.HELM, foe: { far: 120, bearing: 1.2, heading: 0 } });
    let manned = false;
    for (let i = 0; i < limit * 60; i++) {
      const s = room.sim, f = room.battle.foe;
      // They sail a gentle weave at three quarters, as somebody does who is minding rocks and not gunnery.
      r.step({ a: idle({ mz: s.speed < 7 ? 1 : 0, mx: Math.sin(i / 400 + seed) * 0.35 }) });
      if (s.flood >= 1) { o.lost = true; break; }
      if (room.state.foe !== 1) { o.sunk = true; break; }
      const on = [...room.state.players.values()].some((p: any) => p.bot && p.station >= STATION.CANNON && p.station < STATION.CANNON + room.ship.cannons.length);
      // From his first taking hold of one.
      if (!(manned ||= on) || Math.hypot(f.x - s.x, f.z - s.z) > 130) continue;
      o.seconds += 1 / 60; if (!on) o.empty += 1 / 60;
      o.holes = Math.max(o.holes, room.battle.openHoles);
    }
    o.shots = r.sent.filter((l) => l.type === 'fire' && l.m.ship === 0).length;
    return o;
  } finally { Math.random = real; }
}
if (process.argv[1]?.endsWith('helmed.ts')) {
  const n = Number(process.argv[2] ?? 6);
  for (const team of [[], [HERO.TULLY]]) for (const rule of [false, true]) {
    const all = Array.from({ length: n }, (_, i) => helmed(i + 1, team, rule)), sum = (f: (h: Helmed) => number) => all.reduce((k, h) => k + f(h), 0);
    console.log(team.length ? 'Bo and Tully' : 'Bo alone', rule ? 'now   ' : 'before', JSON.stringify({ guns_empty: `${Math.round(sum((h) => h.empty) / sum((h) => h.seconds) * 100)}%`, seconds: Math.round(sum((h) => h.seconds) / n), shots: +(sum((h) => h.shots) / n).toFixed(1), most_holes: +(sum((h) => h.holes) / n).toFixed(1), sank_her: all.filter((h) => h.sunk).length, lost_us: all.filter((h) => h.lost).length }));
  }
  process.exit(0);
}
