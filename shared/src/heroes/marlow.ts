import type { Pose, Vec3 } from '../sailing.ts';

/**
 * The harpoon: how hard it is thrown and how much above the crosshair, how it falls, how near a man it must pass, and what it does to him. A man is nailed
 * for `holds` seconds, unless a friend spends `free` of them pulling it out. In a raider's side it tows a cask for `tows` seconds, unless they chop the line for `chop`:
 * she loses `drags` of her way each second, down to `least` metres a second, and her wheel turns no further than `helm`.
 */
export const IRON = { speed: 38, up: 0.05, gravity: 12, near: 0.4, harm: 38, holds: 4, free: 1.1, tows: 10, chop: 4.2, drags: 0.45, least: 2.2, helm: 0.22, life: 3 } as const;
/** How it leaves the hand, for somebody looking along `dir`. */
export function ironAway(dir: Vec3, out: Vec3): Vec3 {
  const flat = Math.hypot(dir.x, dir.z) || 1e-6, up = Math.min(1.3, Math.atan2(dir.y, flat) + IRON.up), c = Math.cos(up) * IRON.speed;
  out.x = dir.x / flat * c; out.y = Math.sin(up) * IRON.speed; out.z = dir.z / flat * c;
  return out;
}
/** Where it is after `age` seconds. */
export function ironAt(from: Vec3, v: Vec3, age: number, out: Vec3): Vec3 {
  out.x = from.x + v.x * age; out.y = from.y + v.y * age - IRON.gravity * age * age / 2; out.z = from.z + v.z * age;
  return out;
}

/**
 * The whale. It settles on a place `rises` seconds before it comes up there, so whoever turns hard in that time is missed. Hull within `full` metres of it is thrown
 * `high` metres out of the sea, and within `near` half as much. Its tail comes down at `slap`. `soaks` is how near it our own ship is wetted and we are thrown.
 */
export const WHALE = { reach: 90, rises: 1, slap: 3.7, lasts: 5, full: 6, near: 13, high: 3.4, flood: 0.12, harm: 34, flat: 2.6, gag: 6, tail: 0.04, soaks: 17, thump: 24, wet: 4, /** seconds a man of hers reels, and how many holes it makes in her, struck in full */ dazes: 5, holes: 2, hole: 1.1 } as const;
/** How far up a ship it has struck is thrown, 0 to 1, so many seconds after it settled on the place. */
export function tossed(age: number): number {
  const t = age - WHALE.rises;
  if (t <= 0 || t >= 2.3) return 0;
  return t < 0.55 ? Math.sin(t / 0.55 * Math.PI / 2) : t < 1.35 ? Math.cos((t - 0.55) / 0.8 * Math.PI / 2) : -0.22 * Math.sin((t - 1.35) / 0.95 * Math.PI);
}
/** Lay that on how she lies. `n` has a bit for each raider struck in full, and four places up for each that was only grazed. Both sides do it alike. */
export function heave(w: { n: number; from: number }, id: number, t: number, pose: Pose): void {
  const much = w.n >> id & 1 ? 1 : w.n >> (id + 4) & 1 ? 0.45 : 0, up = much && much * tossed(t - w.from);
  if (!up) return;
  pose.y += up * WHALE.high; pose.pitch -= up * 0.3; pose.roll += up * 0.26;
}
