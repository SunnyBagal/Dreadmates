import { inRock } from './combat.ts';
import type { Vec3 } from './sailing.ts';

/** What the spyglass can pick out, and point out to the whole crew. */
export const SPY = { NONE: 0, RAIDER: 1, LOOT: 2, ISLAND: 3, SWIMMER: 4, SHARK: 5, /** Only to say how far off it is. */ ROCK: 6 } as const;
/** Three steps of zoom, how long to hold it on something to mark it, how long the mark lasts, in seconds, and how far it sees. */
export const GLASS = { zooms: [2.5, 5, 10], hold: 1, lasts: 20, far: 1400 } as const;
/** Something in the world to look at: which it is, where its middle is, and how big. */
export interface Spied extends Vec3 { what: number; id: number; r: number }

const p: Vec3 = { x: 0, y: 0, z: 0 };
/** Is land or a rock in the way? The last stretch does not count: a thing may lie on a beach. */
export function hides(eye: Vec3, dir: Vec3, far: number): boolean {
  for (let d = 4; d < far; d += 4) {
    p.x = eye.x + dir.x * d; p.y = eye.y + dir.y * d; p.z = eye.z + dir.z * d;
    if (inRock(p)) return true;
  }
  return false;
}

const to: Vec3 = { x: 0, y: 0, z: 0 };
/**
 * Which of these the glass is on, or -1. `slack` is how far off the middle still counts, as an angle: it shrinks as the glass zooms in.
 * Small things win over big ones, so a chest can be picked out on its island.
 */
export function spot(eye: Vec3, dir: Vec3, things: ArrayLike<Spied>, n: number, slack: number): number {
  let best = -1, size = Infinity;
  for (let i = 0; i < n; i++) {
    const s = things[i];
    if (s.r >= size) continue;
    const x = s.x - eye.x, y = s.y - eye.y, z = s.z - eye.z, far = Math.hypot(x, y, z);
    if (far > GLASS.far || far < 1) continue;
    const off = Math.acos(Math.min(1, (x * dir.x + y * dir.y + z * dir.z) / far));
    if (off > slack + Math.atan2(s.r, far)) continue;
    to.x = x / far; to.y = y / far; to.z = z / far;
    if (hides(eye, to, far - s.r - 5)) continue;
    best = i; size = s.r;
  }
  return best;
}
