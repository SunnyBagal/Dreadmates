import type { Vec3 } from '@dreadmates/shared';

/** Taking hold of a moving ship: the climb is about 5 m/s by itself, and closing the gap may add this much at most. */
export const CLIMB_GLIDE = { ease: 3.5, most: 4.5 } as const;
/**
 * Closes the gap between where someone was drawn and where they are now. A share of it each second, so it ends softly,
 * but never faster than `most` metres a second: the gap grows with the delay, and on a slow connection a share of a
 * large one is a lurch.
 */
export function close(gap: Vec3, dt: number, ease: number, most = Infinity): void {
  const far = Math.hypot(gap.x, gap.y, gap.z), k = Math.max(Math.exp(-dt * ease), 1 - (most * dt) / Math.max(far, 1e-6));
  gap.x *= k; gap.y *= k; gap.z *= k;
}
