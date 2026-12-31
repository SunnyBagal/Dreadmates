import type { Vec3 } from '../sailing.ts';

/**
 * The flare: how it is thrown and falls, seconds before it bursts by itself, and how near an enemy it bursts sooner. It hangs no lower than `high` over whatever is under it.
 * Each enemy within `reach` who faces it is blind for `blind` seconds, once. Whoever is within `marks` of it is seen through anything. `glare` is how long it dazzles one of us who stares.
 */
export const FLARE = { speed: 30, up: 0.2, gravity: 12, fuse: 1.25, near: 4, high: 3.4, reach: 10, blind: 3.2, gunners: 4.5, marks: 16, glare: 0.9 } as const;
export function flareAway(dir: Vec3, out: Vec3): Vec3 {
  const flat = Math.hypot(dir.x, dir.z) || 1e-6, up = Math.min(1.35, Math.atan2(dir.y, flat) + FLARE.up), c = Math.cos(up) * FLARE.speed;
  out.x = dir.x / flat * c; out.y = Math.sin(up) * FLARE.speed; out.z = dir.z / flat * c;
  return out;
}
export function flareAt(from: Vec3, v: Vec3, age: number, out: Vec3): Vec3 {
  out.x = from.x + v.x * age; out.y = from.y + v.y * age - FLARE.gravity * age * age / 2; out.z = from.z + v.z * age;
  return out;
}

/**
 * The false beacon: how near and how far off it can be lit, how wide its rocks lie from its middle and what they do to a raider who finds them, how far off she still
 * believes in it, how many balls put it out, how high and wide a ball finds it, and seconds each gun of ours breaks the spell.
 */
export const BEACON = { near: 22, far: 95, clear: 17, rocks: 5.5, flood: 0.25, holes: 2, fast: 3, reach: 150, balls: 3, high: 12, girth: 3, shown: 2 } as const;
/** Where it is lit, for somebody at `eye` looking along `dir`: where they look at the sea, within bounds. */
export function beaconAt(eye: Vec3, dir: Vec3, out: { x: number; z: number }): void {
  const flat = Math.hypot(dir.x, dir.z) || 1e-6, drop = -dir.y / flat, far = Math.max(BEACON.near, Math.min(BEACON.far, drop > 0.01 ? eye.y / drop : BEACON.far));
  out.x = eye.x + dir.x / flat * far; out.z = eye.z + dir.z / flat * far;
}
