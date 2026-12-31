// What a crew's chances are in the raids the game really deals: `node tests/unit/odds.ts [raids] [line]`, `FROM=1000` for seeds nobody has steered by.
// Lines: first, 1, 2, 3, 4 (people in the crew, one raider), pair1, pair2, pair3, pair4. Bo sails, patches and mans a gun; every raider has her heroes, her ultimate and her names.
//
// The people here are practised, and no more. They work the guns with a hand that wanders, use Q when it is plainly the moment and the ultimate once it is full, shoot with the rifle at whoever is about to use a power, and fight those who come aboard
// with the pistol. What they do not do: steer, give Bo an order, press T, board her, use the sword or its guard, eat, patch, bail, dodge or take cover, or plan two moves together.
import { rng } from '@dreadmates/shared';
import { fight, type Fight, type Play } from './crews.ts';

export const LINES = { first: 'first', 1: 'next', 2: 'next', 3: 'next', 4: 'next', pair1: 'pair', pair2: 'pair', pair3: 'pair', pair4: 'pair' } as const;
export type Line = keyof typeof LINES;
/** A crew drawn from all ten, no hero twice. */
function crew(people: number, seed: number): number[] {
  const deal = rng(seed * 31 + 5), left = Array.from({ length: 10 }, (_, i) => i + 1), out: number[] = [];
  while (out.length < people) out.push(left.splice(Math.floor(deal() * left.length), 1)[0]);
  return out;
}
export function odds(line: Line, seed: number): Fight {
  const people = line === 'first' ? 1 : Number(String(line).replace('pair', '')), play: Play = { raid: LINES[line], aims: true };
  return fight(crew(people, seed), seed, 0, Number(process.env.LIMIT ?? 260), play);
}
if (process.argv[1]?.endsWith('odds.ts')) {
  const raids = Number(process.argv[2] ?? 24), from = Number(process.env.FROM ?? 0);
  for (const line of Object.keys(LINES) as unknown as Line[]) {
    if (process.argv[3] && String(line) !== process.argv[3]) continue;
    const all = Array.from({ length: raids }, (_, i) => odds(line, from + i + 1)), mean = (f: (o: Fight) => number): string => (all.reduce((n, o) => n + f(o), 0) / raids).toFixed(1), won = all.filter((o) => o.won).length, lost = all.filter((o) => o.lost).length;
    // As wide as chance alone throws it, 19 times in 20.
    const sure = 196 * Math.sqrt(won / raids * (1 - won / raids) / raids);
    console.log(`${String(line).padEnd(6)} won ${won}/${raids} = ${(100 * won / raids).toFixed(0)}% (give or take ${sure.toFixed(0)}), lost ${lost}, neither ${raids - won - lost}${['time', 'haven', 'spared', 'fled', 'gone'].map((w) => { const n = all.filter((o) => o.why === w).length; return n ? ` ${w} ${n}` : ''; }).join('')} | ${mean((o) => o.seconds)} s, holed ${mean((o) => o.hurt)}, powers begun ${mean((o) => o.begun)} stopped ${mean((o) => o.stopped)}, shots at men ${mean((o) => o.aimed)}, seconds boarded ${mean((o) => o.aboard)}, Q ${mean((o) => o.qs)} X ${mean((o) => o.ults)} | lengths ${all.map((o) => `${o.seconds.toFixed(0)}${o.won ? 'w' : o.lost ? 'l' : o.why[0]}`).join(' ')}`);
  }
  process.exit(0);
}
