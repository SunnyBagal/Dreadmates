import { ITEM, clamp, wrapAngle } from './constants.ts';
import type { Vec3 } from './sailing.ts';

/**
 * How a cutlass moves. There is one path for each cut, and everyone reads it from here: the server to see what the steel
 * passes through, and the client to draw it, in our own hand and in everybody else's. So what you see is what cuts.
 *
 * Points are measured from the eyes, along the line of sight: [right, up, forward], in metres.
 */
export type Aim3 = readonly [number, number, number];
/** Where the fist is, and which way the blade points from it. */
export interface Grip { hand: [number, number, number]; dir: [number, number, number] }
export const grip = (): Grip => ({ hand: [0, 0, 0], dir: [0, 1, 0] });

export const CUT = { /** Right shoulder to left hip. */ FALL: 0, /** Back again, level. */ BACK: 1, /** Over the head and down, slower and heavier. */ CLEAVE: 2, /** The point, straight ahead, with a step behind it. */ LUNGE: 3 } as const;
/** One stroke, in steps of a sixtieth: drawing back, the stroke itself, and how long before another may begin. Then what it does. */
export interface Stroke { wind: number; sweep: number; next: number; damage: number; push: number; keys: { at: number; hand: Aim3; dir: Aim3 }[] }

/** Length of steel beyond the fist. */
export const BLADE = 0.78;
/** What the steel is given beyond its drawn length, since nobody can judge a hand's breadth on a screen, and how near it need pass. */
export const EDGE = { more: 0.8, near: 0.22 } as const;

/** From when to when, through a stroke, the blade is before your eyes. Whatever the crosshair is on then, within reach, is cut too: that is what you aimed at. */
export const SIGHT = { from: 0.35, to: 0.9 } as const;

/** Keys are timed 0 to 1 through the stroke, and a little past it as the weight carries on. The hand leads and the point trails, then whips past. */
export const STROKES: readonly Stroke[] = [
  { wind: 5, sweep: 8, next: 24, damage: 30, push: 4, keys: [
    { at: 0, hand: [0.37, 0.03, 0.42], dir: [0.42, 0.86, -0.3] },
    { at: 0.3, hand: [0.32, 0.0, 0.52], dir: [0.42, 0.86, 0.3] },
    { at: 0.55, hand: [0.18, -0.1, 0.6], dir: [0.0, 0.64, 0.77] },
    { at: 0.78, hand: [0.0, -0.17, 0.6], dir: [-0.66, 0.18, 0.73] },
    { at: 1, hand: [-0.16, -0.24, 0.52], dir: [-0.95, -0.2, 0.24] },
    { at: 1.5, hand: [-0.22, -0.28, 0.44], dir: [-0.95, -0.28, -0.14] },
  ] },
  { wind: 5, sweep: 8, next: 24, damage: 30, push: 4, keys: [
    { at: 0, hand: [-0.24, -0.17, 0.42], dir: [-0.8, 0.52, -0.3] },
    { at: 0.3, hand: [-0.15, -0.17, 0.54], dir: [-0.86, 0.36, 0.36] },
    { at: 0.55, hand: [0.05, -0.19, 0.6], dir: [-0.3, 0.42, 0.86] },
    { at: 0.78, hand: [0.24, -0.17, 0.57], dir: [0.45, 0.42, 0.79] },
    { at: 1, hand: [0.33, -0.15, 0.5], dir: [0.88, 0.38, 0.28] },
    { at: 1.5, hand: [0.35, -0.13, 0.47], dir: [0.84, 0.54, -0.05] },
  ] },
  { wind: 14, sweep: 7, next: 42, damage: 55, push: 7, keys: [
    { at: 0, hand: [0.2, 0.17, 0.42], dir: [0.12, 0.62, -0.77] },
    { at: 0.3, hand: [0.19, 0.18, 0.54], dir: [0.1, 0.99, 0.0] },
    { at: 0.55, hand: [0.15, 0.04, 0.64], dir: [0.0, 0.76, 0.65] },
    { at: 0.78, hand: [0.1, -0.16, 0.62], dir: [-0.12, 0.12, 0.98] },
    { at: 1, hand: [0.07, -0.25, 0.58], dir: [-0.44, -0.22, 0.87] },
    { at: 1.6, hand: [0.05, -0.29, 0.54], dir: [-0.56, -0.36, 0.74] },
  ] },
  { wind: 5, sweep: 6, next: 34, damage: 40, push: 6, keys: [
    { at: 0, hand: [0.31, -0.24, 0.34], dir: [-0.3, 0.24, 0.92] },
    { at: 0.4, hand: [0.27, -0.24, 0.52], dir: [-0.2, 0.2, 0.96] },
    { at: 0.8, hand: [0.21, -0.23, 0.69], dir: [-0.14, 0.17, 0.98] },
    { at: 1, hand: [0.2, -0.23, 0.72], dir: [-0.13, 0.17, 0.98] },
    { at: 2, hand: [0.2, -0.24, 0.7], dir: [-0.14, 0.18, 0.98] },
  ] },
];

/** In the water a cut and its recovery take this much longer: there is nothing to stand on, and one hand is busy keeping you up. */
const DRAG = 1.5;
const WET: readonly Stroke[] = STROKES.map((s) => ({ ...s, wind: s.wind, sweep: Math.round(s.sweep * DRAG), next: Math.round(s.next * DRAG) }));
/** A raider's: the same cuts, but he draws back long enough for you to see it and get your guard up, and hits less hard. */
const THEIRS: readonly Stroke[] = STROKES.map((s, i) => ({ ...s, wind: [26, 24, 38, 26][i], sweep: s.sweep + 1, next: [50, 48, 74, 60][i], damage: [16, 16, 28, 18][i] }));
/** Whose hand it is in, and where: ours on dry planks, ours in the water, or a raider's. */
export const HAND = { DRY: 0, WET: 1, RAIDER: 2 } as const;
const HANDS_OF = [STROKES, WET, THEIRS];
export const strokeOf = (cut: number, hand: boolean | number): Stroke => HANDS_OF[+hand][cut] ?? STROKES[0];
/** Steps after a cut is over in which the next still follows from it. */
export const CHAIN = 18;
/** How near something must be, from your middle to its edge, for all three cuts to find it. */
export const REACH = 2.1;
/** The lunge carries you forward this fast, in metres a second, from its first step until the point is home. */
export const DASH = 6.5;
/** Is this one being carried forward by a lunge? */
export const lunging = (p: { item?: number; cut?: number; charge?: number }): boolean =>
  p.item === ITEM.SWORD && p.cut === CUT.LUNGE && p.charge! > 0 && p.charge! <= STROKES[CUT.LUNGE].wind + STROKES[CUT.LUNGE].sweep;

/**
 * A raised guard. `snap`: steps after raising it in which it turns the whole of a blow. `most`: where the count stops. `again`: steps before
 * it can be raised once more. `arc`: how far to each side of where you look it covers, in radians. Then what still gets through it: of a blow,
 * and of a heavy one. `pace` is what it leaves of your walking speed.
 */
export const WARD = { snap: 11, most: 40, again: 10, arc: 1.1, through: 0.25, heavy: 0.6, pace: 0.6 } as const;
export const MET = { /** It found you open. */ NOT: 0, /** Most of it was turned. */ TURNED: 1, /** All of it, just in time. */ CLEAN: 2 } as const;
/** How a blow is met. (dx, dz) points from the one struck to the one striking, in the same frame as `yaw`. */
export function meets(p: { guard?: number; yaw: number }, dx: number, dz: number): number {
  if (!p.guard || Math.abs(wrapAngle(Math.atan2(dx, dz) - p.yaw)) > WARD.arc) return MET.NOT;
  return p.guard <= WARD.snap ? MET.CLEAN : MET.TURNED;
}

const spline = (a: number, b: number, c: number, d: number, t: number, ta: number, tb: number, tc: number, td: number): number => {
  // Through b and c, with the slope at each taken from its neighbours. The keys are not evenly spaced.
  const m1 = tc > ta ? (c - a) / (tc - ta) * (tc - tb) : 0, m2 = td > tb ? (d - b) / (td - tb) * (tc - tb) : 0, t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * b + (t3 - 2 * t2 + t) * m1 + (3 * t2 - 2 * t3) * c + (t3 - t2) * m2;
};
/** The blade `u` of the way through a stroke: 0 drawn back, 1 the end of the cut, and beyond that where its weight takes it. */
export function gripAt(cut: number, u: number, out: Grip): Grip {
  const k = STROKES[cut].keys, last = k.length - 1, t = clamp(u, 0, k[last].at);
  let i = 0;
  while (i < last - 1 && k[i + 1].at < t) i++;
  const a = k[Math.max(0, i - 1)], b = k[i], c = k[i + 1], d = k[Math.min(last, i + 2)], s = (t - b.at) / (c.at - b.at);
  let far = 0;
  for (let n = 0; n < 3; n++) {
    out.hand[n] = spline(a.hand[n], b.hand[n], c.hand[n], d.hand[n], s, a.at, b.at, c.at, d.at);
    out.dir[n] = spline(a.dir[n], b.dir[n], c.dir[n], d.dir[n], s, a.at, b.at, c.at, d.at);
    far += out.dir[n] * out.dir[n];
  }
  far = Math.sqrt(far) || 1;
  for (let n = 0; n < 3; n++) out.dir[n] /= far;
  return out;
}

/** A point given as [right, up, forward] from the eyes, for someone looking along these angles, added to `from`. */
export function outward(from: Vec3, yaw: number, pitch: number, at: Aim3, out: Vec3): Vec3 {
  const s = Math.sin(yaw), c = Math.cos(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch), [r, u, f] = at, flat = f * cp - u * sp;
  out.x = from.x - c * r + s * flat; out.y = from.y + f * sp + u * cp; out.z = from.z + s * r + c * flat;
  return out;
}
