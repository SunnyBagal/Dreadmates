import { clamp, wrapAngle } from '../constants.ts';
import type { ShipState } from '../sailing.ts';
import { deckHeight, hullHalfWidth, inHouse, type ShipDef } from '../ship.ts';
import { SWELL, aheadOf, swellShape, type Crest } from '../swell.ts';

/** Gale's wind blows the way she looks, and what it does there depends on what there is to blow on. */
export const WIND = {
  lasts: 8,
  /** Looking this near the bow, in radians, fills the sail. Anywhere else it stands as a wall on that side. */
  bow: 0.75,
  /** The wall: metres off her side, how high over the sea, and how far past each end of her. */
  off: 9, high: 13, past: 7,
  /** What a ball keeps of its way in, and how fast it is flung up. */
  keep: 0.32, up: 27,
  /** The sail: how much faster than her best she goes, and how quickly she gets there. */
  best: 1.55, gather: 1.3,
  /** The gust: how far, how wide a cone, metres a second at the mouth of it, and seconds of it. */
  reach: 11, cone: 0.62, push: 10, blows: 0.55,
  /** On our own deck it is a gust only if one of them is this near the middle of her view, in radians, and no deck above or below her. And how near the rail a man is thrown right over it. */
  looks: 0.4, level: 2.2, over: 1.5,
  /** How much further Rook goes, letting go of a swing while it blows. */
  flings: 1.5,
} as const;
/** What pressing the key would do. The server acts on it and the display names it beforehand, so they cannot disagree. */
export const BLOWS_ON = { NOTHING: 0, SAIL: 1, WALL: 2, GUST: 3 } as const;
/** `aboard` is true on our own deck, `foot` where there are people to blow over: on our own deck, only when one of them is before her (`inWind`). `off` is where she looks, from the bow. */
export const windOn = (aboard: boolean, foot: boolean, off: number): number =>
  (foot ? BLOWS_ON.GUST : !aboard ? BLOWS_ON.NOTHING : Math.abs(wrapAngle(off)) < WIND.bow ? BLOWS_ON.SAIL : BLOWS_ON.WALL);
/** Is someone so far from her, in metres, within so many radians of the way she looks and within reach of the gust? The same in the world and in a ship's own space, as long as `yaw` is as well. */
export function inWind(dx: number, dy: number, dz: number, yaw: number, cone: number): boolean {
  return Math.abs(dy) < WIND.level && Math.hypot(dx, dz) < WIND.reach && Math.abs(wrapAngle(Math.atan2(dx, dz) - yaw)) < cone;
}
/** A man at this place aboard, blown this way: is the rail so near behind him that he goes over it? The way need not be of any length in particular. */
export function overRail(d: ShipDef, x: number, z: number, dx: number, dz: number): boolean {
  const k = WIND.over / (Math.hypot(dx, dz) || 1), to = z + dz * k;
  return to < d.stern || to > d.bow || Math.abs(x + dx * k) > hullHalfWidth(d, to);
}
/** Which side a wall would stand on: 1 or -1, as the ship's own x has it. */
export const windSide = (off: number): 1 | -1 => (Math.sin(off) < 0 ? -1 : 1);

/** Does something going from one point to another, in the ship's own space, come in through the wall? */
export function meetsWall(d: ShipDef, side: number, from: { x: number; y: number; z: number }, to: { x: number; y: number; z: number }): boolean {
  const at = d.beam + WIND.off, a = from.x * side - at, b = to.x * side - at;
  if (a < 0 || b >= 0) return false;
  const k = a / (a - b || 1), y = from.y + (to.y - from.y) * k, z = from.z + (to.z - from.z) * k;
  return y < WIND.high && z > d.stern - WIND.past && z < d.bow + WIND.past;
}
/** What becomes of its way: up, and over us. `heading` is our ship's, `side` the wall's. */
export function flungAside(v: { vx: number; vy: number; vz: number }, heading: number, side: number): void {
  // Straight across her, and along her.
  const ax = Math.cos(heading) * side, az = -Math.sin(heading) * side, across = v.vx * ax + v.vz * az;
  v.vx -= ax * across * (1 - WIND.keep); v.vz -= az * across * (1 - WIND.keep);
  v.vy = Math.max(v.vy, 0) + WIND.up;
}
/** With the wind in her sail, one step of it. Her anchor or a wreck's weight of water keeps her where she is. */
export function windFill(d: ShipDef, s: ShipState, dt: number): void {
  if (s.anchor > 0.6 || s.flood >= 1) return;
  const to = d.handling.top * WIND.best * (1 - 0.4 * clamp(s.flood, 0, 1));
  if (s.speed < to) s.speed += (to - s.speed) * (1 - Math.exp(-WIND.gather * dt));
}

/** The wave right over a ship: how near the rail it takes anybody, and seconds a raider's man swims before he is back at her rail. */
export const WASH = { rail: 1.2, swims: 14 } as const;
/** Metres from the nearest rail to somebody on deck here, in her own space, and in `out` the way to it. Infinity for whoever is below, in the cabin or up the mast: nothing takes them. */
export function railGap(d: ShipDef, x: number, y: number, z: number, out: { x: number; z: number }): number {
  out.x = x < 0 ? -1 : 1; out.z = 0;
  if (Math.abs(y - deckHeight(d, z)) > 1.2 || inHouse(d, y, z)) return Infinity;
  const side = hullHalfWidth(d, z) - Math.abs(x), aft = z - d.stern, fore = d.bow - z;
  if (Math.min(aft, fore) < side) { out.x = 0; out.z = aft < fore ? -1 : 1; }
  return Math.max(0, Math.min(side, aft, fore));
}

/** How a ship stands to the great wave: not in it, bow to it, carried along, or caught side-on. */
export const MEETS = { NOT: 0, BOW: 1, RIDES: 2, ROLLED: 3 } as const;
export const RIDE = {
  /** Within this of the way it runs she rides it, and within this of the other way she cuts through. */
  stern: 0.95, bow: 0.8,
  /** Where on its face she settles, in metres ahead of the crest, and how hard it holds her there. */
  sits: 9, grip: 0.7,
  /** How much of its height it must have where she is. */
  least: 0.25,
  /** Rolled: the water it puts in a raider, seconds her guns are drowned, seconds her men are off their feet. We only lose the guns and our feet. What is left of her speed. */
  water: 0.24, guns: 8, down: 2.5, stops: 0.35,
} as const;
export function meetsWave(c: Crest, s: { x: number; z: number; heading: number }): number {
  if (c.high < SWELL.high * 0.4 || swellShape(c, s.x, s.z) < RIDE.least) return MEETS.NOT;
  const off = Math.abs(wrapAngle(s.heading - Math.atan2(c.dx, c.dz)));
  return off < RIDE.stern ? MEETS.RIDES : off > Math.PI - RIDE.bow ? MEETS.BOW : MEETS.ROLLED;
}
/** Carried down the face of it, one step. She keeps her place there however her sail is set, and her bow comes round to the way it runs. */
export function rideWave(s: ShipState & { turn: number }, c: Crest, dt: number): void {
  if (s.anchor > 0.6 || s.flood >= 1) return;
  const off = wrapAngle(Math.atan2(c.dx, c.dz) - s.heading), want = clamp(SWELL.speed + (RIDE.sits - aheadOf(c, s.x, s.z)) * RIDE.grip, 0, SWELL.speed + 6) / Math.max(0.6, Math.cos(off));
  if (s.speed < want) s.speed += (want - s.speed) * (1 - Math.exp(-2.6 * dt));
  s.heading = wrapAngle(s.heading + off * (1 - Math.exp(-0.9 * dt)));
}
