import { clamp, wrapAngle } from './constants.ts';
import { ROCKS, shipToWorld, worldToShip, type Pose, type Vec3 } from './sailing.ts';
import { hullHalfWidth, hullProfile, holdHalfWidth, keelLine, railTop, type CannonSpot, type ShipDef } from './ship.ts';

/** Cannon handling. Angles in radians, speeds in m/s. The ball falls slower than you do, so its arc is easy to read. */
export const GUN = { speed: 46, gravity: 12, reload: 2.8, traverse: 0.4, low: -0.08, high: 0.3, rest: 0.05 } as const;
export const HOLES = 8;
/** Water in the hold: per second per hole, pumped out per second once she is tight, and seconds of work to patch one. */
export const LEAK = { rate: 0.0065, pump: 0.022, mend: 1.5, reach: 1.9 } as const;
/** `flood` runs 0 to 1 as the hold fills, then on to 2 as she goes down. */
export const SINK_SECONDS = 9;
export const HP = { full: 100, blast: 35, radius: 2.4, down: 4 } as const;

/** Which way a gun points when you look this way. The gun follows your eyes, a little above where you look. */
export const traverseOf = (c: CannonSpot, yaw: number): number => clamp(wrapAngle(yaw - c.side * Math.PI / 2), -GUN.traverse, GUN.traverse);
export const liftOf = (pitch: number): number => clamp(pitch + 0.1, GUN.low, GUN.high);

/** Where the ball leaves the barrel, and its direction, both in the ship's own space. */
export function muzzle(d: ShipDef, c: CannonSpot, traverse: number, lift: number, at: Vec3, dir: Vec3): void {
  // The gun swings about its port, so the barrel never cuts through the ship's side. It tips about its trunnions, further in.
  const yaw = c.side * Math.PI / 2 + traverse, flat = Math.cos(lift), out = 0.5 * d.fit, wall = hullHalfWidth(d, c.z);
  dir.x = Math.sin(yaw) * flat; dir.y = Math.sin(lift); dir.z = Math.cos(yaw) * flat;
  at.x = c.side * wall + dir.x * out; at.y = d.deck + 0.68 * d.fit + dir.y * (out + wall - Math.abs(c.x)); at.z = c.z + dir.z * out;
}

/** A shot is one message. Everyone works out the same arc from it. */
export interface Shot { id: number; ship: number; gun: number; t: number; x: number; y: number; z: number; vx: number; vy: number; vz: number }
export function launch(d: ShipDef, pose: Pose, speed: number, gun: number, traverse: number, lift: number, out: Shot): void {
  muzzle(d, d.cannons[gun], traverse, lift, at, dir);
  shipToWorld(pose, at.x, at.y, at.z, a);
  shipToWorld(pose, at.x + dir.x, at.y + dir.y, at.z + dir.z, b);
  out.x = a.x; out.y = a.y; out.z = a.z;
  out.vx = (b.x - a.x) * GUN.speed + Math.sin(pose.heading) * speed;
  out.vy = (b.y - a.y) * GUN.speed;
  out.vz = (b.z - a.z) * GUN.speed + Math.cos(pose.heading) * speed;
}
const at: Vec3 = { x: 0, y: 0, z: 0 }, dir: Vec3 = { x: 0, y: 0, z: 0 }, a: Vec3 = { x: 0, y: 0, z: 0 }, b: Vec3 = { x: 0, y: 0, z: 0 };
export function ballAt(s: Shot, age: number, out: Vec3): Vec3 {
  out.x = s.x + s.vx * age;
  out.y = s.y + s.vy * age - GUN.gravity * 0.5 * age * age;
  out.z = s.z + s.vz * age;
  return out;
}

/** Is this point, in a ship's own space, inside her hull? */
export function inHull(d: ShipDef, x: number, y: number, z: number): boolean {
  if (z <= d.stern || z >= d.bow) return false;
  const k = keelLine(d, z), top = railTop(d, z);
  return y > k && y < top && Math.abs(x) < hullHalfWidth(d, z) * hullProfile((y - k) / (top - k)) + 0.08;
}
/** Follow a ball between two moments and find where it first enters a ship. `hit` is in that ship's space. */
export function sweepShip(d: ShipDef, pose: Pose, s: Shot, from: number, to: number, hit: Vec3): number {
  const n = 5;
  for (let i = 1; i <= n; i++) {
    const age = from + (to - from) * (i / n);
    ballAt(s, age, a);
    if (Math.abs(a.x - pose.x) > 20 || Math.abs(a.z - pose.z) > 20) continue;
    worldToShip(pose, a.x, a.y, a.z, hit);
    if (inHull(d, hit.x, hit.y, hit.z)) return age;
  }
  return -1;
}
export const inRock = (p: Vec3): boolean => ROCKS.some((r) => p.y < r.h && Math.hypot(p.x - r.x, p.z - r.z) < r.r);

/** The low angle that carries a ball `far` metres along and `up` metres above the muzzle, or NaN if it is out of reach. */
export function liftFor(far: number, up: number): number {
  const v2 = GUN.speed ** 2, g = GUN.gravity;
  return Math.atan((v2 - Math.sqrt(v2 * v2 - g * (g * far * far + 2 * up * v2))) / (g * far));
}

/** A hit opens a hole below deck, on the side it came from, where someone standing in the hold can reach it. */
export function holeFor(d: ShipDef, x: number, z: number, jitter: number, out: Vec3): Vec3 {
  const h = d.hold;
  out.z = clamp(z, h.z0 + 0.8, h.z1 - 1);
  out.y = h.floor + 0.45 + jitter * 0.45;
  out.x = (x < 0 ? -1 : 1) * (holdHalfWidth(d, out.z, out.y) - 0.02);
  return out;
}

/** The nearest open hole someone standing here can work on. */
export function holeInReach<H extends Vec3 & { open: boolean }>(holes: ArrayLike<H>, p: Vec3): H | undefined {
  let best: H | undefined, near: number = LEAK.reach;
  for (let i = 0; i < holes.length; i++) {
    const h = holes[i], far = Math.hypot(h.x - p.x, h.z - p.z);
    // Holes are below deck, so someone standing on the deck above cannot reach one.
    if (h.open && far < near && p.y < h.y + 0.3 && h.y - p.y < 1.6) { near = far; best = h; }
  }
  return best;
}

/** One step of water in the hold. Returns the new level. */
export function stepFlood(flood: number, holes: number, dt: number): number {
  if (flood >= 1) return Math.min(2, flood + dt / SINK_SECONDS);
  return clamp(flood + (holes > 0 ? holes * LEAK.rate : -LEAK.pump) * dt, 0, 1);
}

/** Two ships never share the same water. Each is three circles along her keel; both are moved half the overlap. */
export function shipsApart(da: ShipDef, p: { x: number; z: number; heading: number; speed: number }, db: ShipDef, q: { x: number; z: number; heading: number; speed: number }): boolean {
  let touched = false;
  for (const i of [-0.6, 0, 0.6]) for (const j of [-0.6, 0, 0.6]) {
    const li = i * (da.bow - da.stern) / 2, lj = j * (db.bow - db.stern) / 2, r = da.beam + db.beam;
    const dx = p.x + Math.sin(p.heading) * li - q.x - Math.sin(q.heading) * lj, dz = p.z + Math.cos(p.heading) * li - q.z - Math.cos(q.heading) * lj;
    const far = Math.hypot(dx, dz);
    if (far >= r || far < 1e-6) continue;
    const push = (r - far) / 2 / far;
    p.x += dx * push; p.z += dz * push; q.x -= dx * push; q.z -= dz * push;
    touched = true;
  }
  if (touched) { p.speed *= 0.97; q.speed *= 0.97; }
  return touched;
}
