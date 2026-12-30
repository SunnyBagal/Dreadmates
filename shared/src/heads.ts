import { clamp } from './constants.ts';
import type { Vec3 } from './sailing.ts';
import { passes } from './weapons.ts';

/** What a ball to the head does, against one to the body. The one number for raiders and guardians alike. */
export const HEADSHOT = { times: 2 } as const;

/**
 * Where a head is on a body: `y` up from the feet, `out` in front of them, and how big. It is a shape of its own, so it counts even where it hangs out past the body.
 * `trunk` and `neck` are how wide and how tall the rest of the body stands: a ball that would have to go through that first has hit the body.
 */
export interface Head { y: number; out: number; r: number; trunk: number; neck: number }
export const MAN_HEAD: Head = { y: 1.5, out: 0, r: 0.24, trunk: 0.3, neck: 1.18 };

/** Does a ball going from `a` to `b` strike the head of someone whose feet are at x, y, z and who faces `yaw`? How far along, 0 to 1, or -1. `ball` is how near it need pass. */
export function hitsHead(a: Vec3, b: Vec3, x: number, y: number, z: number, yaw: number, h: Head, ball: number): number {
  const ox = a.x - x - Math.sin(yaw) * h.out, oy = a.y - y - h.y, oz = a.z - z - Math.cos(yaw) * h.out, dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, r = h.r + ball;
  const dd = dx * dx + dy * dy + dz * dz, half = ox * dx + oy * dy + oz * dz, c = ox * ox + oy * oy + oz * oz - r * r, root = half * half - dd * c;
  if (dd < 1e-9 || root < 0) return -1;
  const near = (-half - Math.sqrt(root)) / dd, far = (-half + Math.sqrt(root)) / dd;
  if (far < 0 || near > 1) return -1;
  const along = clamp(near, 0, 1), trunk = passes(a, b, x, z, y + h.trunk, y + h.neck - h.trunk, h.trunk);
  return trunk >= 0 && trunk < along ? -1 : along;
}
