import { smoothstep } from './constants.ts';
import { LAIR } from './islands.ts';

/**
 * What sleeps on the black island. The server moves them; the client only needs the numbers here to draw the same
 * blow at the same moment. Every blow is one act with a fixed shape in time: wind up, strike, stand open.
 */
export const GUARD = { /** A crab the size of a cart, living in a dead giant's skull. */ SKULLBACK: 0, /** A giant of wreck timber with a ship's bell for a head. */ BELLWARDEN: 1 } as const;
export const ACT = {
  ASLEEP: 0, /** Half awake: a light in the eyes, and no more. Walk away and it sleeps again. */ STIRRING: 1, /** Getting up, for `wake` seconds. */ WAKING: 2, HUNTING: 3,
  /** Lost you. It stands and looks about, then goes home. */ SEARCHING: 4, HOMING: 5, DEAD: 6,
  /** The Skullback's blows. */ SNAP: 7, POUNCE: 8, /** The Bellwarden's. */ SMASH: 9, THROW: 10,
} as const;

export interface Blow {
  /** Seconds of warning, of the blow itself, and of standing open after it. It stops turning to follow you `aim` seconds before it lands. */
  wind: number; strike: number; rest: number; aim: number;
  hurt: number;
  /** It is tried from this far off, to this far off. */
  from: number; to: number;
}
export const BLOWS: Record<number, Blow> = {
  [ACT.SNAP]: { wind: 0.5, strike: 0.14, rest: 0.6, aim: 0.16, hurt: 25, from: 0, to: 2.5 },
  [ACT.POUNCE]: { wind: 0.7, strike: 0.34, rest: 0.9, aim: 0.2, hurt: 32, from: 3.2, to: 8 },
  [ACT.SMASH]: { wind: 1.05, strike: 0.14, rest: 1.25, aim: 0.36, hurt: 60, from: 0, to: 3.6 },
  [ACT.THROW]: { wind: 1, strike: 0.34, rest: 1.2, aim: 0.26, hurt: 45, from: 4.5, to: 13 },
};
/** How far each blow reaches and how wide it is, in metres. */
export const SWEEP = { snap: 2.7, snapArc: 1, pounce: 7.6, pounceWide: 1.25, smashOut: 2.5, smashWide: 2.35, throwFar: 13.5, throwWide: 0.95 } as const;

export interface GuardKind {
  health: number; speed: number; /** Radians a second. */ turn: number;
  /** Its own width, and the upright cylinder a shot or a blade can hit. */
  body: number; r: number; low: number; high: number;
  /** How near you may come before it stirs, and seconds of that before it wakes. */
  notice: number; patience: number; wake: number;
  blows: number[];
}
export const GUARDS: GuardKind[] = [
  { health: 295, speed: 6.1, turn: 5.5, body: 0.85, r: 1.05, low: 0, high: 1.75, notice: 7.5, patience: 2.4, wake: 1.2, blows: [ACT.SNAP, ACT.POUNCE] },
  { health: 1550, speed: 4.1, turn: 2.4, body: 1.05, r: 1, low: 0, high: 3.5, notice: 9, patience: 3, wake: 2.2, blows: [ACT.SMASH, ACT.THROW] },
];

/** How far along a pounce it has got, 0 to 1. */
export const leap = (t: number): number => smoothstep(0, 1, t);
/** How far out the anchor is, in metres, `t` seconds after it was let go: out in a blink, then dragged back along the ground. */
export function anchorOut(t: number): number {
  const b = BLOWS[ACT.THROW];
  if (t <= 0) return 0;
  return t < b.strike ? SWEEP.throwFar * Math.sin((t / b.strike) * Math.PI / 2) : SWEEP.throwFar * (1 - smoothstep(b.strike + 0.35, b.strike + b.rest * 0.95, t));
}

/** Ground they will set foot on. Wade out past this and they lose you. */
export const GUARD_SHORE = 0.1;
export const LAIR_AT = { x: LAIR.x + LAIR.lair!.x, z: LAIR.z + LAIR.lair!.z, r: LAIR.lair!.r } as const;
export const GUARD_POSTS = LAIR.lair!.guards.map((g) => ({ kind: g.kind, x: LAIR.x + g.x, z: LAIR.z + g.z, yaw: g.yaw }));
