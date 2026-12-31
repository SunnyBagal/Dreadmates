import { approach, clamp, wrapAngle } from './constants.ts';
import { groundHeight } from './islands.ts';
import { ROCKS, shipToWorld, worldToShip, type Pose, type Vec3 } from './sailing.ts';
import { hullHalfWidth, hullProfile, holdHalfWidth, keelLine, railTop, type CannonSpot, type ShipDef } from './ship.ts';

/**
 * A cannon: the ball leaves along the barrel, always at the same speed, and drops in a shallow arc. Angles in radians, distances in metres.
 * `traverse` is how far it swings to each side, `low` and `high` how far it tips. `far` is about as far as it carries. `rest` is how an untended one lies.
 */
export const GUN = { gravity: 20, speed: 75, reload: 1.3, traverse: 0.8, low: -0.24, high: 0.32, far: 170, rest: 0.05 } as const;
/**
 * A mortar: you choose where the ball comes down and the powder is measured to suit. Every ball climbs at the same `lob`.
 * The Galleon carries one behind her wheel. It turns all the way round.
 */
export const MORTAR = { lob: 0.56, reload: 4.5, traverse: Math.PI, near: 14, far: 170 } as const;
/** Looking down this far aims at the near limit, and up this far at the far one. */
const LOOK = { down: -0.5, up: 0.6 } as const;
/** The most holes any ship can have open at once. Each ship has a number of her own, no greater. */
export const HOLES = 12;
/** Water in the hold: per second per hole, pumped out per second once she is tight, and seconds of work to patch one. */
export const LEAK = { rate: 0.0054, pump: 0.022, mend: 1.5, reach: 1.9 } as const;
/** Past `tide` the pumps cannot cope and someone must bail. Each bucket over the side takes out `bucket`, whatever the level: a little water is one throw, a full hold eight. */
export const BAIL = { tide: 0.25, bucket: 0.125 } as const;
/** `flood` runs 0 to 1 as the hold fills, then on to 2 as she goes down. */
export const SINK_SECONDS = 8;
export const HP = { full: 100, blast: 35, radius: 2.4, down: 4 } as const;

/** Which way a gun points when you look this way, measured from straight out over its side. */
export const traverseOf = (c: CannonSpot, yaw: number): number => clamp(wrapAngle(yaw - c.side * Math.PI / 2), -swingOf(c), swingOf(c));
const swingOf = (c: CannonSpot): number => (c.kind === 'mortar' ? MORTAR.traverse : GUN.traverse);
export const reloadOf = (c: CannonSpot): number => (c.kind === 'mortar' ? MORTAR.reload : GUN.reload);
/** What a gun's second setting means: how far a cannon is tipped up from the horizon, or how far out a mortar drops the ball. */
export const layOf = (c: CannonSpot, pitch: number): number => (c.kind === 'mortar' ? rangeOf(pitch) : clamp(pitch, GUN.low, GUN.high));
/** How far out a mortar drops the ball. Close in, the aim is finer. */
export const rangeOf = (pitch: number): number => MORTAR.near + (MORTAR.far - MORTAR.near) * Math.pow(clamp((pitch - LOOK.down) / (LOOK.up - LOOK.down), 0, 1), 1.5);
export const pitchFor = (range: number): number => LOOK.down + (LOOK.up - LOOK.down) * Math.pow(clamp((range - MORTAR.near) / (MORTAR.far - MORTAR.near), 0, 1), 1 / 1.5);

/** Where the ball leaves the barrel, in the ship's own space. `traverse` and `lift` are as the barrel lies against the ship. */
export function muzzle(d: ShipDef, c: CannonSpot, traverse: number, at: Vec3, lift: number = GUN.rest): void {
  if (c.kind === 'mortar') { at.x = c.x + Math.sin(c.side * Math.PI / 2 + traverse) * 0.5; at.y = c.y + 1.3; at.z = c.z + Math.cos(c.side * Math.PI / 2 + traverse) * 0.5; return; }
  // The gun swings about its port, so the barrel never cuts through the ship's side.
  const yaw = c.side * Math.PI / 2 + traverse, back = c.wall - Math.abs(c.x), long = back + 0.5 * d.fit, out = long * Math.cos(lift) - back;
  at.x = c.side * c.wall + Math.sin(yaw) * out; at.y = c.y + 0.68 * d.fit + Math.sin(lift) * long; at.z = c.z + Math.cos(yaw) * out;
}
/**
 * How a barrel lies against the ship to point `traverse` round from her side and `lift` above the horizon.
 * The gunner holds it on the horizon while she rolls under it, so what is in the sights stays there.
 */
export function barrel(pose: Pose, c: CannonSpot, traverse: number, lift: number, out: { traverse: number; lift: number }): void {
  const yaw = pose.heading + c.side * Math.PI / 2 + traverse, flat = Math.cos(lift);
  worldToShip(pose, pose.x + Math.sin(yaw) * flat, pose.y + Math.sin(lift), pose.z + Math.cos(yaw) * flat, way);
  out.traverse = wrapAngle(Math.atan2(way.x, way.z) - c.side * Math.PI / 2);
  out.lift = Math.asin(clamp(way.y, -1, 1));
}
const way: Vec3 = { x: 0, y: 0, z: 0 }, lie = { traverse: 0, lift: 0 };

/** A shot is one message. Everyone works out the same arc from it. */
export interface Shot { id: number; ship: number; gun: number; t: number; x: number; y: number; z: number; vx: number; vy: number; vz: number }
/** Fire a gun. `lay` is what `layOf` gave. `speed` is the ship's own way through the water: a cannonball keeps it, so from the deck it goes just where the barrel points. */
export function launch(d: ShipDef, pose: Pose, gun: number, traverse: number, lay: number, speed: number, out: Shot): void {
  const c = d.cannons[gun], yaw = pose.heading + c.side * Math.PI / 2 + traverse;
  if (c.kind === 'mortar') return lob(d, pose, c, traverse, lay, out);
  barrel(pose, c, traverse, lay, lie);
  muzzle(d, c, lie.traverse, at, lie.lift);
  shipToWorld(pose, at.x, at.y, at.z, a);
  const flat = GUN.speed * Math.cos(lay);
  out.x = a.x; out.y = a.y; out.z = a.z;
  out.vx = Math.sin(yaw) * flat + Math.sin(pose.heading) * speed; out.vy = GUN.speed * Math.sin(lay); out.vz = Math.cos(yaw) * flat + Math.cos(pose.heading) * speed;
}
/** How far to tip a cannon to hit something `range` metres off and `rise` metres above the muzzle. Beyond its reach it tips as far as helps. */
export function liftFor(range: number, rise: number): number {
  const v2 = GUN.speed * GUN.speed, g = GUN.gravity, r = Math.max(range, 0.1), under = v2 * v2 - g * (g * r * r + 2 * rise * v2);
  return under < 0 ? GUN.high : clamp(Math.atan((v2 - Math.sqrt(under)) / (g * r)), GUN.low, GUN.high);
}
/** How far a cannon tipped this much carries before it meets the sea, from `y` metres up. */
export function carry(lift: number, y = 2): number {
  const up = GUN.speed * Math.sin(lift);
  return GUN.speed * Math.cos(lift) * (up + Math.sqrt(up * up + 2 * GUN.gravity * Math.max(0, y))) / GUN.gravity;
}

/** How far a cannon of hers tipped this much carries over a flat sea, with her on an even keel. */
export const reachOf = (d: ShipDef, lay: number, y = d.deck): number => carry(lay, y + 0.68 * d.fit);

/** A mortar's ball comes down on the sea `range` metres from the muzzle. The ship's roll and speed are allowed for, so it lands where the ring was. */
function lob(d: ShipDef, pose: Pose, c: CannonSpot, traverse: number, range: number, out: Shot): void {
  const yaw = pose.heading + c.side * Math.PI / 2 + traverse;
  muzzle(d, c, traverse, at);
  shipToWorld(pose, at.x, at.y, at.z, a);
  const flat = powder(range, a.y);
  out.x = a.x; out.y = a.y; out.z = a.z;
  out.vx = Math.sin(yaw) * flat; out.vy = flat * Math.tan(MORTAR.lob); out.vz = Math.cos(yaw) * flat;
}
/** Speed over the water that carries a mortar's ball from height `y` down to the sea `range` metres away. */
const powder = (range: number, y: number): number => range * Math.sqrt(GUN.gravity / (2 * (range * Math.tan(MORTAR.lob) + Math.max(0, y))));
/** Seconds in the air for a mortar shot of this range. */
export const flightTime = (range: number, y = 2): number => range / powder(range, y);
const at: Vec3 = { x: 0, y: 0, z: 0 }, a: Vec3 = { x: 0, y: 0, z: 0 };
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
/** Has a ball struck a rock, or an island? */
export const inRock = (p: Vec3): boolean => p.y < groundHeight(p.x, p.z) || ROCKS.some((r) => p.y < r.h && Math.hypot(p.x - r.x, p.z - r.z) < r.r);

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

/** One step of water in the hold. Returns the new level. A tight ship pumps out a little water by herself, but not a lot. A `roomy` one takes longer to fill. */
export function stepFlood(flood: number, holes: number, dt: number, roomy = 1): number {
  if (flood >= 1) return Math.min(2, flood + dt / SINK_SECONDS);
  return clamp(flood + (holes > 0 ? holes * LEAK.rate : flood < BAIL.tide ? -LEAK.pump : 0) * dt / roomy, 0, 1);
}

/** A ship held over on one side by something from below, as her `list` in radians: it comes on and goes off slowly. She is dragged down by it too. Gives the new list. */
export function heelOver(p: Pose, list: number, to: number, dt: number): number {
  const now = approach(list, to, 0.4 * dt);
  p.roll += now; p.y -= Math.abs(now) * 1.6;
  return now;
}

/** What is left of a ship's speed after one step against another whose speed along her own way is `other`. It never drives her on. */
const rub = (speed: number, other: number): number => speed - 0.03 * (speed * other <= 0 ? speed : Math.sign(speed) * Math.max(0, Math.abs(speed) - Math.abs(other)));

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
  if (touched) {
    // They rub away only what one goes faster than the other. Two that go the same way at the same speed lose nothing by it, or each would hold the other fast.
    const same = Math.cos(p.heading - q.heading), a = rub(p.speed, q.speed * same), b = rub(q.speed, p.speed * same);
    p.speed = a; q.speed = b;
  }
  return touched;
}
