// A fight on the black island in the real room, and the measure of how the mates do in it.
// `node tests/unit/lair.ts [seeds] [mates] [good|idle|excellent] [seconds]` prints the table. The friend is one of the pretend players of `brawl.ts`, or stands by the hoard and does nothing. Either lands again each time they are knocked down.
import { ACT, DT, FRAME, GUARD, HOARD_AT, HP, ITEM, LAIR, ORDER, berthOf, onShip, rng } from '@dreadmates/shared';
import { EXCELLENT, GOOD, bout, decide, fighter, watchThem, type Skill } from './brawl.ts';
import { TestRoom, idle } from './room.ts';

export interface Lair {
  won: boolean; seconds: number;
  /** The lowest the great one got, 0 to 1, and how many of the pair died at least once. */
  least: number; pair: number;
  /** Damage dealt to the guardians, after everything that turns some of it, by the friend and by the mates. */
  friend: number; mates: number;
  /** Health the mates lost to each kind of blow, and how often mates and friend were knocked down. */
  lost: Record<number, number>; falls: number; fell: number;
  /** Seconds, summed over the mates, at each thing they do. */
  spent: Record<string, number>;
}
const TEAM = [1, 2, 4];
/** `count` mates, Bo among them, told to fight, beside a friend. If `skill` is given the friend fights too, and it is lost once none of us is left standing ashore. */
export function lair(seed: number, count: number, skill: Skill | undefined, limit = 600): Lair {
  const real = Math.random; Math.random = rng(seed * 13 + 1);
  try {
    const r = new TestRoom({ seed, mates: count ? 1 : 0 }), { room } = r, st = room.state, a = r.join('a', { hero: 3, team: TEAM.slice(0, Math.max(0, count - 1)) });
    const b = berthOf(LAIR, room.ship.beam), dice = rng(seed * 77 + 5), shore = LAIR.x - 36, home = skill ? [shore, LAIR.z] : [HOARD_AT.x - 12, HOARD_AT.z];
    r.cheat('a', { at: [b.x, b.z, 0], anchor: 1, sail: 0, speed: 0, land: home });
    r.step();
    const bots = [...st.players.values()].filter((p: any) => p.bot) as any[], W = st.guards.findIndex((g: any) => g.kind === GUARD.BELLWARDEN);
    if (skill && count) bots.forEach((p, i) => { Object.assign(p, { frame: FRAME.LAND, station: 0, x: shore, z: LAIR.z + 2 * (i % 2 ? -1 - (i >> 1) : 1 + (i >> 1)), vx: 0, vy: 0, vz: 0 }); p.y = 9; });
    if (count) room.brains.order(a, ORDER.FIGHT, -1);
    const o = bout(st, count + 1, skill ?? GOOD, dice, 4), f = fighter(a, dice);
    const out: Lair = { won: false, seconds: limit, least: 1, pair: 0, friend: 0, mates: 0, lost: {}, falls: 0, fell: 0, spent: {} };
    const dead = new Set<number>(), was = bots.map((p) => st.hp[p.slot]), strike = room.guards.strike.bind(room.guards), minds = room.guards.minds;
    room.guards.strike = (id: number, by: number, x: number, z: number, slot: number, ...rest: any[]) => { const h = minds[id].hp; strike(id, by, x, z, slot, ...rest); const d = Math.max(0, h - minds[id].hp); if (slot === a.slot) out.friend += d; else if (slot >= 0) out.mates += d; };
    let away = 0;
    for (let n = 0; n < limit * 60; n++) {
      const t = n * DT;
      let hands = idle();
      watchThem(o, t);
      if (away > 0) { if ((away -= DT) <= 0) { away = 0; r.cheat('a', { land: home }); st.hp[a.slot] = HP.full; f.way = undefined; f.bite = 0; f.seen.clear(); } }
      else if (st.hp[a.slot] <= 0) { away = HP.down + 14; out.fell++; }
      else if (skill && a.frame === FRAME.LAND) {
        f.busy = Math.max(0, f.busy - DT);
        if (f.bite > 0 && (f.bite -= DT) <= 0) st.hp[a.slot] = Math.min(HP.full, st.hp[a.slot] + 15);
        decide(f, o, t); hands = { ...hands, ...o.input, hands: o.input.hands };
      }
      r.step({ a: hands });
      let standing = st.hp[a.slot] > 0 && a.frame === FRAME.LAND;
      bots.forEach((p, i) => {
        const hp = st.hp[p.slot], l = room.guards.last[p.slot];
        if (hp < was[i]) { const act = l.act; out.lost[act] = (out.lost[act] ?? 0) + was[i] - hp; if (hp <= 0) out.falls++; }
        was[i] = hp;
        if (count && hp > 0 && p.frame === FRAME.LAND) standing = true;
        const m = room.brains.mindOf(p.slot), job = m?.job?.name ?? 'nothing';
        const what = hp <= 0 ? 'down' : onShip(p.frame) ? (hp < 66 ? 'aboard, hurt' : 'aboard') : job !== 'fight' ? job : m.way.any && m.way.until > st.t - 0.1 ? 'dodging' : p.item === ITEM.SWORD ? 'cutting' : p.charge > 0 ? 'loading' : p.rifle + p.pistol ? 'loaded' : 'empty';
        out.spent[what] = (out.spent[what] ?? 0) + DT;
      });
      out.least = Math.min(out.least, st.guards[W].act === ACT.DEAD ? 0 : st.guards[W].hp);
      st.guards.forEach((g: any, i: number) => { if (g.act === ACT.DEAD && i !== W) dead.add(i); });
      out.pair = dead.size;
      if (st.guards.every((g: any) => g.act === ACT.DEAD)) { out.won = true; out.seconds = t; break; }
      if (skill && !standing && t > 5) { out.seconds = t; break; }
    }
    return out;
  } finally { Math.random = real; }
}

if (process.argv[1]?.endsWith('lair.ts')) {
  const [seeds, count, who, limit] = [Number(process.argv[2] ?? 6), Number(process.argv[3] ?? 3), process.argv[4] ?? 'good', Number(process.argv[5] ?? 600)], first = Number(process.env.FROM ?? 1);
  const all = Array.from({ length: seeds }, (_, i) => lair(first + i, count, who === 'good' ? GOOD : who === 'excellent' ? EXCELLENT : undefined, limit));
  const mean = (k: (o: Lair) => number): number => all.reduce((s, o) => s + k(o), 0) / all.length, sum = (k: (o: Lair) => Record<string | number, number>): Record<string, number> => { const t: Record<string, number> = {}; for (const o of all) for (const [q, v] of Object.entries(k(o))) t[q] = (t[q] ?? 0) + v; return t; };
  const name = (id: string): string => Object.entries(ACT).find(([, v]) => v === +id)?.[0] ?? id, line = (o: Record<string, number>, by: number, call = (s: string) => s): string => Object.entries(o).sort((x, y) => y[1] - x[1]).map(([q, v]) => `${call(q)} ${(v / by).toFixed(by === all.length ? 0 : 2)}`).join(', ');
  const spent = sum((o) => o.spent), total = Object.values(spent).reduce((x, y) => x + y, 0);
  console.log(`${count} mates, ${who} friend, ${seeds} fights: won ${all.filter((o) => o.won).length}, ${mean((o) => o.seconds).toFixed(0)} s, Bellwarden down to ${mean((o) => o.least).toFixed(2)} (${all.map((o) => o.least.toFixed(2)).join(' ')}), pair ${mean((o) => o.pair).toFixed(1)}`);
  console.log(`  harm by friend ${mean((o) => o.friend).toFixed(0)}, by mates ${mean((o) => o.mates).toFixed(0)}; mates down ${mean((o) => o.falls).toFixed(1)}, friend down ${mean((o) => o.fell).toFixed(1)}`);
  console.log(`  mates' health lost to: ${line(sum((o) => o.lost), all.length, name)}`);
  if (total) console.log(`  their time: ${line(spent, total)}`);
  process.exit(0);
}
