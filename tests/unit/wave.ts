// Gale calls her great wave with Bo or a mate at the wheel. How often does it roll us? node tests/unit/wave.ts [seeds] [level] [raid|calm|hard]
// First in a raid, then with no raider near, then with a rock or an island in the way it carries us.
import { DT, HERO, ISLANDS, ROCKS, SWELL, clamp, keepAfloat, rng } from '@dreadmates/shared';
import { TestRoom, idle } from './room.ts';

export interface Wave { rolled: boolean; /** Health lost by all of us to it. */ harm: number; /** Seconds against a rock or in the shallows, from the call until ten seconds after the wave has gone. */ aground: number; /** The furthest it carried us, and seconds until she went on with what she was doing, or -1. */ carried: number; back: number; called: boolean }
/** `look` is where Gale looks as she calls, off our heading, and the wave runs that way. Left out, she looks at the raider. */
export function wave(seed: number, o: { raid?: boolean; look?: number; level?: number; team?: number[]; at?: [number, number, number]; own?: boolean } = {}): Wave {
  const real = Math.random; Math.random = rng(seed * 13 + 1);
  try {
    const r = new TestRoom({ seed, mates: 1, level: o.level ?? 1 }), { room } = r, s = room.sim, f = room.battle.foes[0], p = r.join('a', { hero: HERO.GALE, team: o.team });
    r.cheat('a', { at: o.at ?? [0, 0, seed], anchor: 0, sail: 1, speed: 6, ult: 100, ...(o.raid ? { foe: { far: 190, bearing: (seed % 5 - 2) * 0.7, heading: Math.PI } } : {}) });
    if (!o.raid && !o.at) room.bo.sail(s.heading, false);
    const out: Wave = { rolled: false, harm: 0, aground: 0, carried: 0, back: -1, called: false };
    let since = -1, x = 0, z = 0, was = 0;
    // In a raid she waits until he has settled to it, so that she does not always find him on the same course.
    const when = o.raid ? 14 + seed % 7 * 2 : o.at ? 0.5 : 6;
    for (let i = 0; i < 160 * 60; i++) {
      const t = i / 60, input = idle();
      if (since < 0 && t > when && (!o.raid || f.boardable && Math.hypot(f.x - s.x, f.z - s.z) < 85)) {
        input.hands = 1 << 0; input.aimYaw = o.look === undefined ? Math.atan2(f.x - s.x, f.z - s.z) : s.heading + o.look;
        room.ables.ults.press(p, input);
        if (room.state.calling.hero) { since = 0; out.called = true; x = s.x; z = s.z; was = room.state.mate; }
      }
      const hp = [...room.state.players.values()].map((q: any) => room.state.hp[q.slot]), n = r.sent.length;
      r.step({ a: idle() });
      if (since < 0) continue;
      since += DT;
      if (r.sent.slice(n).some((m) => m.type === 'able' && m.m.k === 'rolled' && m.m.ship === 0)) { out.rolled = true; [...room.state.players.values()].forEach((q: any, k) => { out.harm += Math.max(0, hp[k] - room.state.hp[q.slot]); }); }
      const beam = room.ship.beam, probe = { ...s, x: s.x + Math.sin(s.heading) * 0.1, z: s.z + Math.cos(s.heading) * 0.1 };
      if (since < SWELL.lasts + 11.5 && (ROCKS.some((k) => Math.hypot(k.x - s.x, k.z - s.z) < k.r + beam + 1.35) || keepAfloat(room.ship, probe))) out.aground += DT;
      if (since < SWELL.lasts + 1.5) out.carried = Math.max(out.carried, Math.hypot(s.x - x, s.z - z));
      if (out.back < 0 && since > SWELL.lasts + 1.5 && (o.raid ? f.sailing && Math.hypot(f.x - s.x, f.z - s.z) < 90 : room.state.mate === was)) out.back = since;
      if (since > SWELL.lasts + 1.5 + (o.at ? 10 : 90)) break;
    }
    return out;
  } finally { Math.random = real; }
}
/** Places from which a wave runs straight at something hard, a little to one side of its middle or the other. */
export const reefs = (): [number, number, number][] => [...ROCKS, ...ISLANDS].flatMap((k, i) => [70, 130, 210].map((far, j): [number, number, number] => {
  const dir = i * 1.9 + j * 0.8, back = k.r + far, aside = ((i + j) % 3 - 1) * 8;
  return [k.x - Math.sin(dir) * back + Math.cos(dir) * aside, k.z - Math.cos(dir) * back - Math.sin(dir) * aside, dir];
})).filter(([x, z]) => Math.hypot(x, z) < 900 && [...ROCKS, ...ISLANDS].every((k) => Math.hypot(k.x - x, k.z - z) > k.r + 45));

if (process.argv[1]?.endsWith('wave.ts')) {
  const seeds = Number(process.argv[2] ?? 16), level = clamp(Number(process.argv[3] ?? 1), 1, 3), ids = Array.from({ length: seeds }, (_, i) => i + 1);
  const say = (name: string, all: Wave[]) => { const n = all.filter((w) => w.called), mean = (g: (w: Wave) => number) => +(n.reduce((k, w) => k + g(w), 0) / Math.max(1, n.length)).toFixed(1); console.log(name.padEnd(26), `rolled ${n.filter((w) => w.rolled).length} of ${n.length}, health lost ${n.reduce((k, w) => k + w.harm, 0).toFixed(0)}, aground in ${n.filter((w) => w.aground > 0.1).length} (${mean((w) => w.aground)} s each), carried ${mean((w) => w.carried)} m, back at it in ${n.filter((w) => w.back >= 0).length}`); };
  const part = process.argv[4];
  if (!part || part === 'raid') for (const [name, look] of [['raid, looks at her', undefined], ['raid, looks ahead', 0], ['raid, looks astern', Math.PI], ['raid, looks abeam', Math.PI / 2]] as const) say(name, ids.map((i) => wave(i, { raid: true, look, level })));
  if (!part || part === 'calm') for (const [name, look] of [['no raider, looks ahead', 0], ['no raider, looks abeam', Math.PI / 2], ['no raider, looks astern', Math.PI]] as const) say(name, ids.slice(0, Math.ceil(seeds / 2)).map((i) => wave(i, { look, level })));
  if (!part || part === 'hard') say('something hard in the way', reefs().map((at, i) => wave(i + 1, { look: 0, at, level })));
  process.exit(0);
}
