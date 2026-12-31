import { clamp, smoothstep } from './constants.ts';

/**
 * A storm is part of the voyage. It is seen coming for two minutes as a dark bank over the sea, builds, blows itself out and passes on.
 * The server says when one arrives and from which side; how hard it blows at any moment follows from that and the clock.
 */
export const STORM = {
  /** Seconds it is seen before it arrives, takes to build, holds at least and up to so many more, and takes to pass. */
  seen: 120, build: 80, least: 100, more: 70, passes: 80,
  /** Seconds of fair weather before the first and between two, and up to so many more. */
  first: 300, calm: 420, spread: 300,
  /** Above this it thunders overhead. Seconds between two bolts: never fewer than `apart`, so the sky never flickers. */
  thunder: 0.6, apart: 5, most: 13,
  /** Metres from the ship at which a bolt comes down: never nearer than `near`, unless it is meant for her mast. */
  near: 110, far: 850,
  /** How often one storm strikes her mast, seconds her masthead hums first, metres round the mast that are not safe, what it takes from whoever stands there, and from her timbers. */
  strikes: 0.4, hums: 5, reach: 2.6, harm: 22, scorch: 0.05,
} as const;
export interface Front { /** When it arrives, by the voyage's clock. 0 for none. */ from: number; /** Where it comes from. */ dir: number; holds: number }

/** How hard it blows, 0 to 1, `age` seconds after it arrived. */
export const stormAt = (age: number, holds: number): number => smoothstep(0, STORM.build, age) * (1 - smoothstep(0, STORM.passes, age - STORM.build - holds));
export const stormOver = (age: number, holds: number): boolean => age > STORM.build + holds + STORM.passes + 30;
/** How much of the horizon its bank of cloud has taken: rising before it comes, lost in the general dark while it blows, and sinking on the far side (below zero) once it has gone over. */
export function bankAt(age: number, holds: number): number {
  const gone = age - STORM.build - holds;
  return gone > 0 ? -smoothstep(0, STORM.passes * 0.6, gone) * (1 - smoothstep(STORM.passes * 0.6, STORM.passes + 30, gone)) : smoothstep(-STORM.seen, 0, age) * (1 - smoothstep(STORM.build * 0.3, STORM.build, age));
}

/** Gusts: one now and then, for a few seconds. What they do to a ship in open water, in metres a second and radians a second. */
export const SQUALL = { every: 15, lasts: 4.6, push: 1.5, yaw: 0.03, knots: 15 } as const;
const chance = (n: number): number => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };
/** How hard it gusts now, 0 to 1. The same for everyone who has the clock. */
export function gustAt(t: number, storm: number): number {
  if (storm < 0.45) return 0;
  const n = Math.floor(t / SQUALL.every), u = (t - n * SQUALL.every - chance(n) * (SQUALL.every - SQUALL.lasts)) / SQUALL.lasts;
  return u <= 0 || u >= 1 ? 0 : Math.sin(Math.PI * u) ** 2 * (0.6 + 0.4 * chance(n + 0.5)) * clamp((storm - 0.45) / 0.4, 0, 1);
}
/** How fast sound travels, in metres a second. Thunder keeps to it. */
export const SOUND = 340;
