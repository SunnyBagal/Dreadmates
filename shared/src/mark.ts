import type { Vec3 } from './sailing.ts';
import { hides } from './spying.ts';

/** T on an enemy ship marks her for the guns. How far off her side still counts, as an angle; how far above or below, for the view from astern looks down; and half her length. */
export const MARK = { slack: 0.08, tall: 0.5, half: 7 } as const;
const to: Vec3 = { x: 0, y: 0, z: 0 };
/**
 * Which of these ships somebody looking this way means, by her place in the list, or -1. Of two it is the one nearer the middle of the view.
 * Through a spyglass everything is `zoom` times closer, so a near miss is a smaller angle, though never less than her own size.
 */
export function meant(eye: Vec3, dir: Vec3, ships: ArrayLike<Vec3>, n: number, sight: number, zoom = 1): number {
  const yaw = Math.atan2(dir.x, dir.z), up = Math.asin(Math.max(-1, Math.min(1, dir.y)));
  let best = -1, least = Infinity;
  for (let i = 0; i < n; i++) {
    const s = ships[i], dx = s.x - eye.x, dz = s.z - eye.z, far = Math.hypot(dx, dz);
    if (far < 1 || far > sight) continue;
    const turn = Math.atan2(dx, dz) - yaw, off = Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn)));
    if (off > MARK.slack / Math.min(3, zoom) + Math.atan2(MARK.half, far) || Math.abs(Math.atan2(s.y - eye.y, far) - up) > MARK.tall || off >= least) continue;
    // A masthead showing over a rock is enough.
    to.x = dx / far; to.y = (s.y + 7 - eye.y) / far; to.z = dz / far;
    if (hides(eye, to, far - MARK.half - 5)) continue;
    best = i; least = off;
  }
  return best;
}
