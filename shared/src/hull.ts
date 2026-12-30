import { FRAME } from './constants.ts';
import { LEAK } from './combat.ts';
import type { PlayerState } from './player.ts';
import { holdHalfWidth, type ShipDef } from './ship.ts';

/**
 * Her timbers, 0 to 1, beside `flood`, which is the water in her. A hole costs hull when it is made, by its size.
 * Patching stops the leak and gives back only a little. New planks bring back the rest, one at a time.
 */
export const HULL = {
  /** What a hole of size 1 costs, and the share of that which patching it gives back. */
  hole: 0.1, patched: 0.25,
  /** What one new plank gives back, and the seconds of work it takes. */
  plank: 0.15, set: 2.5,
  /** How much slower a hole is closed with scrap, when there is not a plank aboard. Scrap gives no hull back. */
  scrap: 2,
  /** How much faster water comes in when her timbers are quite gone. */
  worn: 0.5,
  /** Sizes of hole: the least and the most a cannonball makes, and what gunpowder does. */
  least: 0.75, most: 1.25, blast: 1.5,
  /** How near the ship's side you must stand to nail a plank to it. */
  reach: 1.25,
  /** Below this she looks and sounds in a bad way, and the crew should think about running. */
  low: 0.35,
} as const;

/** All the holes she has open, by size, and how loose the timbers round them are. None comes in on the side that is `shut`, 1 or -1. In holes of size 1 in a sound ship, for `stepFlood`. */
export function leakage(holes: Iterable<{ open: boolean; size: number; x?: number }>, hull: number, shut = 0): number {
  let n = 0;
  for (const h of holes) if (h.open && !((h.x ?? 0) * shut > 0)) n += h.size;
  return n * (1 + HULL.worn * (1 - hull));
}
/** Seconds of work to close a hole. */
export const patchTime = (planks: number): number => LEAK.mend * (planks > 0 ? 1 : HULL.scrap);

/** Can someone standing here nail a new plank to her side? Anywhere below deck will do, up against either side, with a plank aboard and something to mend. */
export function canPlank(d: ShipDef, p: PlayerState, hull: number, planks: number): boolean {
  return hull < 0.999 && planks > 0 && p.frame === FRAME.SHIP && p.station === 0 && !p.load && p.y < d.deck - 1
    && Math.abs(p.x) > holdHalfWidth(d, p.z, d.hold.floor + 0.25) - HULL.reach;
}
