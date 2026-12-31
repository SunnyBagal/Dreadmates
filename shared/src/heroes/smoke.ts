import type { Vec3 } from '../sailing.ts';
import { smoothstep } from '../constants.ts';

/**
 * The smoke bomb: how it is thrown and falls, seconds before it bursts by itself, and how near an enemy it bursts sooner. Its ball of smoke is `wide` from the middle to the edge,
 * with the middle `high` over the planks, and stands `lasts` seconds. A man in it is blind for `blind` seconds from the last moment he breathes it; beasts and guardians only once, for `beasts`;
 * and gunners who serve their pieces in it for `gunners`. Whoever of us stands in it is seen only for `glimpse` seconds in every `every`.
 */
export const BOMB = { speed: 30, up: 0.15, gravity: 12, fuse: 1.25, near: 0.7, wide: 4.2, high: 1.5, lasts: 6, blind: 3, beasts: 2, gunners: 5, every: 2.4, glimpse: 0.25, marks: 14 } as const;
export function bombAway(dir: Vec3, out: Vec3): Vec3 {
  const flat = Math.hypot(dir.x, dir.z) || 1e-6, up = Math.min(1.35, Math.atan2(dir.y, flat) + BOMB.up), c = Math.cos(up) * BOMB.speed;
  out.x = dir.x / flat * c; out.y = Math.sin(up) * BOMB.speed; out.z = dir.z / flat * c;
  return out;
}
export function bombAt(from: Vec3, v: Vec3, age: number, out: Vec3): Vec3 {
  out.x = from.x + v.x * age; out.y = from.y + v.y * age - BOMB.gravity * age * age / 2; out.z = from.z + v.z * age;
  return out;
}
/** Is this moment one of those in which somebody in the smoke is seen after all? Everybody has their own. */
export const glimpsed = (t: number, who: number): boolean => { const k = (t + who * 0.7) % BOMB.every; return k < BOMB.glimpse; };

/**
 * The great fog: metres from our keel to its edge, how high it stands, seconds it takes to roll out, how long there is any of it and for how much of that it thins.
 * A raider nearer than `sees` finds us in it all the same. `glow` is how long the flash of a gun of ours shows through, and `gropes` how long a captain holds his course before he comes looking.
 */
export const FOG = { wide: 34, high: 32, roll: 1.6, lasts: 16, thin: 3, sees: 27, glow: 0.9, gropes: 6 } as const;
/** How thick it stands so long after it began, 0 to 1. */
export const fogAt = (age: number): number => (age <= 0 || age >= FOG.lasts ? 0 : smoothstep(0, FOG.roll, age) * (1 - smoothstep(FOG.lasts - FOG.thin, FOG.lasts, age)));
