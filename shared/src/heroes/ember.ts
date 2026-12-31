import type { Vec3 } from '../sailing.ts';

/** The keg: how hard it is lobbed and how much above the crosshair, how it falls, how near it must pass to stick, how far its blast reaches, and what that does. `heave` is how long a man needs to lift it, and nobody dares for `dares` seconds and up to `wavers` more. `shake` is how long a man has it on him before he tears it off. `holes` is a share of what a whole keg of powder does to a ship. */
export const STICKY = { speed: 25, up: 0.16, gravity: 15, near: 0.45, reach: 5.6, harm: 85, crew: 45, throw: 6.5, holes: 0.5, heave: 1.6, dares: 1, wavers: 3.5, shun: 6, shake: 1.4 } as const;
/** The choir: seconds between guns, how often a ball skips, how low the guns lie, how wide they stray, and seconds each hit burns and how fast, and how big a hole such a ball makes. */
export const CHOIR = { beat: 0.85, skips: 3, spread: 0.018, burns: 3, heat: 9, bite: 0.4 } as const;

/** Where something lobbed is after `age` seconds. */
export function lobbed(from: Vec3, v: Vec3, age: number, out: Vec3): Vec3 {
  out.x = from.x + v.x * age; out.y = from.y + v.y * age - STICKY.gravity * age * age / 2; out.z = from.z + v.z * age;
  return out;
}
/** How it leaves the hand, for somebody looking along `dir`. */
export function lob(dir: Vec3, out: Vec3): Vec3 {
  const flat = Math.hypot(dir.x, dir.z) || 1e-6, up = Math.min(1.2, Math.atan2(dir.y, flat) + STICKY.up), c = Math.cos(up) * STICKY.speed;
  out.x = dir.x / flat * c; out.y = Math.sin(up) * STICKY.speed; out.z = dir.z / flat * c;
  return out;
}
