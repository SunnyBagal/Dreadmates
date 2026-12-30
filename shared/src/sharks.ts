/**
 * Sharks. The server moves them (`sharks.ts` there); the numbers here are what the client needs to show the same thing at
 * the same moment. One always shows itself before it does anything: it comes in sight, goes round you, turns to face you
 * and stops, and only then rushes, in a straight line you can leave.
 */
export const SHARK = {
  GONE: 0, /** Coming to have a look. */ CRUISE: 1, /** Round and round you, its fin out of the water if you are near the top. */ CIRCLE: 2,
  /** Facing you, jaws opening, for `SHARKS.turn` seconds. */ TURN: 3, RUSH: 4, /** Past you, bitten or not, and out for another go. */ PASS: 5,
  /** Had enough. */ FLEE: 6, DEAD: 7,
} as const;
export const SHARKS = {
  /** Never more than this at once. */
  most: 2,
  /** Metres from nose to tail, and how thick it is to a blade. */
  long: 4.4, r: 0.5,
  health: 150,
  /** One bite, out of a hundred. Four of them, with time to get away between each. */
  bite: 22,
  /** Seconds it faces you before it comes, and seconds into the rush in which it still bends a little towards you. */
  turn: 1.25, bend: 0.25,
  /** Metres a second: looking about, circling, rushing, leaving. A swimmer does about three. */
  cruise: 3.4, circle: 3.8, rush: 10.5, flee: 8.5,
  /** It keeps to water at least this deep. */
  shoal: 8,
  /** How near its jaws must pass to close on somebody. */
  jaws: 1.05,
} as const;
/** Swimming this high, its fin cuts the surface. */
export const FIN = -0.95;
