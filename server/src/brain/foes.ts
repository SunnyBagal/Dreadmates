import type { Pose, ShipDef } from '@dreadmates/shared';
import type { Sim } from '../battle.ts';
import type { World } from './mind.ts';

/** A ship to fight, as the mates know her. `id` is her number for the mark and does not change while she is about. */
export interface Enemy { id: number; sim: Sim; pose: Pose; def: ShipDef; /** Some of ours are on her deck. */ boarded: boolean }

const SAILING = 1;
const one: Enemy = { id: 0, sim: undefined!, pose: undefined!, def: undefined!, boarded: false };
/** Every enemy there is to fight. This is the one place the mates ask: when there are more raiders than one, only this changes. */
export function enemies(w: World, out: Enemy[]): Enemy[] {
  out.length = 0;
  if (w.st.foe !== SAILING || w.battle.spared) return out;
  one.sim = w.battle.foe; one.pose = w.battle.foePose; one.def = w.foeDef; one.boarded = w.battle.boarded;
  out.push(one);
  return out;
}

/** Metres a sinking ship counts as further off, and how much nearer the one we are at already seems, so nobody swaps targets at every wave. */
const HARMLESS = 60, SETTLED = 25;
/** Whom to go for: the one the crew marked, or the most dangerous, which is the nearest that is not already going under. */
export function choose(foes: readonly Enemy[], mark: number, ours: { x: number; z: number }, now: number): Enemy | undefined {
  let best: Enemy | undefined, least = Infinity;
  for (const e of foes) {
    if (e.id === mark) return e;
    const worry = Math.hypot(e.sim.x - ours.x, e.sim.z - ours.z) + e.sim.flood * HARMLESS - (e.id === now ? SETTLED : 0);
    if (worry < least) { least = worry; best = e; }
  }
  return best;
}
