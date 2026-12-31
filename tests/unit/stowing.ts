// How tidy is the hold? `node tests/unit/stowing.ts` lets four mates stow 24 barrels on each ship, and prints how near any two came and where they lie.
import { FRAME, HERO, LINEUP, LOOT, ORDER, rng, type Loot, type ShipDef } from '@dreadmates/shared';
import { between } from '../../server/src/stowage.ts';
import { TestRoom } from './room.ts';

/** The closest any two things in one space lie, as a share of the room they need. Below 1 they are in one another. The finds still buried in one pit lie under each other. */
export function closest(loot: Loot[]): number {
  let least = Infinity;
  const buried = (a: Loot): boolean => a.deep && a.frame === FRAME.LAND;
  for (const a of loot) for (const b of loot) if (a !== b && !buried(a) && a.kind && b.kind && !a.by && !b.by && a.frame === b.frame && a.deep === b.deep && Math.abs(a.y - b.y) < 0.8) least = Math.min(least, Math.hypot(a.x - b.x, a.z - b.z) / between(a.kind, b.kind));
  return least;
}
export interface Stowed { ship: ShipDef; seconds: number; aboard: Loot[]; /** Over the whole time, and not only at the end. */ least: number; /** Whatever did not come aboard, for a look at why. */ rest: string }
/** So many barrels lie round a ship at anchor, and everybody was told to loot. */
export function stowing(level: number, n = 24, limit = 240): Stowed {
  const real = Math.random; Math.random = rng(level * 7 + 1);
  try {
    const r = new TestRoom({ seed: 3, mates: 1, level }), { state, haul, ship, brains } = r.room, a = r.join('a', { hero: HERO.GALE, team: [HERO.ROOK, HERO.EMBER, HERO.NIX], level });
    r.cheat('a', { at: [0, 0, 0], anchor: 1, sail: 0, speed: 0 }); r.step();
    // More than are ever adrift at once: the slots the pit and the plots keep are not free.
    let left = n;
    brains.order(a, ORDER.LOOT, -1);
    const aboard = (): Loot[] => state.loot.filter((l: Loot) => l.kind === LOOT.BARREL && !l.by && l.frame === FRAME.SHIP);
    let i = 0, least = Infinity;
    for (; i < limit * 60 && aboard().length < n; i++) {
      if (left && i % 20 === 0) { const g = left * 2.4; haul.float(LOOT.BARREL, Math.cos(g) * (ship.beam + 3), Math.sin(g) * ship.bow * 0.9); left--; }
      r.step(); if (i % 15 === 0) least = Math.min(least, closest([...state.loot]));
    }
    return { ship, seconds: i / 60, aboard: aboard(), least: Math.min(least, closest([...state.loot])), rest: state.loot.filter((l: Loot) => l.kind === LOOT.BARREL && l.frame !== FRAME.SHIP || l.by).map((l: Loot) => `${l.x.toFixed(1)} ${l.y.toFixed(1)} ${l.z.toFixed(1)} by ${l.by} deep ${l.deep} frame ${l.frame}`).join('; ') + ' | ' + brains.minds.map((m: any) => `${m.p.slot} ${m.job?.name} at ${m.at} load ${m.p.load} ${m.p.x.toFixed(1)} ${m.p.y.toFixed(1)} ${m.p.z.toFixed(1)} frame ${m.p.frame} berth ${JSON.stringify(m.berth)}`).join('; ') };
  } finally { Math.random = real; }
}

if (process.argv[1] === import.meta.filename) {
  for (const d of LINEUP) {
  const s = stowing(d.level), below = s.aboard.filter((l) => l.y < d.deck - 0.5);
  if (s.aboard.length < 24) console.log('   left:', s.rest);
  console.log(`${d.name}: ${s.aboard.length} aboard in ${s.seconds.toFixed(0)} s, ${below.length} below, closest ${s.least.toFixed(2)}; along the hold ${Math.min(...below.map((l) => l.z)).toFixed(1)} to ${Math.max(...below.map((l) => l.z)).toFixed(1)}, foot of the stairs ${d.hold.open.z0}`);
}
  process.exit(0);
}
