import type { Vec3 } from '../sailing.ts';

/**
 * Juno's heart. It flies dead straight, `speed` metres a second for `reach` metres, and takes hold of the first enemy it passes within `near` of.
 * He is charmed for `charms` seconds: he turns on his nearest mate. Her captain shakes it off sooner, as he does everything.
 */
export const HEART = { speed: 32, reach: 46, near: 0.4, charms: 7, /** a ship going round in Nix's whirlpool: it holds so many times as long */ spun: 1.5, /** and how near a second man must stand, when all of them gape at Silk's double */ twice: 14 } as const;
/** All of them at once: every raider with a hull this near her, or ashore every guardian that is awake this near. */
export const SWOON = { reach: 80, isle: 26, charms: 8 } as const;
/**
 * What a charmed man does to his own. His blade does `blow` times what it does to us, before his mate's guard has its say, and his musket `ball`. He fires it only at a mate on another deck,
 * `aim` seconds after he has found him and then `every` so many. A guardian's bite counts `bite` times on another of its kind.
 */
export const CHARM = { blow: 1.5, ball: 34, aim: 0.9, every: 2.1, bite: 1.6 } as const;
/** Where a heart is after `age` seconds. */
export function heartAt(from: Vec3, dir: Vec3, age: number, out: Vec3): Vec3 {
  const far = Math.min(HEART.reach, age * HEART.speed);
  out.x = from.x + dir.x * far; out.y = from.y + dir.y * far; out.z = from.z + dir.z * far;
  return out;
}
