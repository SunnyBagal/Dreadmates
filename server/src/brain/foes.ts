import type { Foe } from '../foe.ts';

/** Metres a sinking ship counts as further off, and how much nearer the one we are at already seems, so nobody swaps targets at every wave. */
const HARMLESS = 60, SETTLED = 25;
/** What there is to know of a raider before going for her. */
type Threat = Pick<Foe, 'id' | 'x' | 'z' | 'flood' | 'boarded'>;
/** Whom to go for: the one the crew marked, or the most dangerous, which is the nearest that is not already going under. `spare` leaves out those with friends aboard. */
export function choose<T extends Threat>(foes: readonly T[], mark: number, ours: { x: number; z: number }, now: T | undefined, spare = false): T | undefined {
  let best: T | undefined, least = Infinity;
  for (const f of foes) {
    if (spare && f.boarded) continue;
    if (f.id === mark) return f;
    const worry = Math.hypot(f.x - ours.x, f.z - ours.z) + f.flood * HARMLESS - (f === now ? SETTLED : 0);
    if (worry < least) { least = worry; best = f; }
  }
  return best;
}
