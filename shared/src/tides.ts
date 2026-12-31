import { smoothstep } from './constants.ts';

/**
 * The tide island. Every five minutes the sea round it falls away and comes back, and only there: further out it has faded into the open sea.
 * How far it has fallen is a pure function of the place and the clock, so the shader, the client and the server all have the same sea without a word between them.
 */
export const TIDE = {
  x: 330, z: -520,
  /** Metres from its middle within which it falls all the way, and beyond which it does not fall at all. */
  full: 100, gone: 215,
  /** Metres it falls. */
  drop: 2.6,
  /** Seconds it stands high, falls, stands low and rises. A voyage begins at high water. */
  high: 115, fall: 40, low: 100, rise: 45,
  /** Seconds before it turns that the bell begins to toll. */
  bell: 20,
} as const;
export const TIDE_ROUND = TIDE.high + TIDE.fall + TIDE.low + TIDE.rise;

/** 0 at high water, 1 at low. */
export function tideAt(t: number): number {
  const u = ((t % TIDE_ROUND) + TIDE_ROUND) % TIDE_ROUND, out = u - TIDE.high, back = out - TIDE.fall - TIDE.low;
  return out <= 0 ? 0 : back <= 0 ? smoothstep(0, TIDE.fall, out) : 1 - smoothstep(0, TIDE.rise, back);
}
/** Seconds until the sea next begins to come back. */
export function tideTurns(t: number): number {
  const u = ((t % TIDE_ROUND) + TIDE_ROUND) % TIDE_ROUND, at = TIDE.high + TIDE.fall + TIDE.low;
  return u <= at ? at - u : at + TIDE_ROUND - u;
}
/** What there is to say of it: 0 the sand is covered, 1 the sea is drawing back, 2 the sand lies bare, 3 the bell has tolled and the sea is coming. */
export function sandAt(t: number): 0 | 1 | 2 | 3 {
  const u = ((t % TIDE_ROUND) + TIDE_ROUND) % TIDE_ROUND, turn = TIDE.high + TIDE.fall + TIDE.low;
  // Not bare until it stands clear of the waves too, a good while after the sea begins to go.
  return u <= TIDE.high ? 0 : u >= turn - TIDE.bell ? 3 : u < turn && tideAt(t) < 0.8 ? 1 : 2;
}
/** Seconds between two strokes of the bell. */
export const TOLL = 2.4;
/** Which stroke of the bell this is, counted from the first warning, or -1 while it hangs still. It tolls until the sea has begun to come. */
export function strokeAt(t: number): number {
  const on = TIDE.bell - tideTurns(t), late = on < 0 ? on + TIDE_ROUND : on;
  return late < TIDE.bell + 5 ? Math.floor(late / TOLL) : -1;
}
/** Metres the sea has fallen at a place. Nothing at all anywhere but round the one island. */
export function ebb(x: number, z: number, t: number): number {
  const dx = x - TIDE.x, dz = z - TIDE.z, dd = dx * dx + dz * dz;
  if (dd >= TIDE.gone ** 2) return 0;
  const k = tideAt(t);
  return k ? TIDE.drop * k * (1 - smoothstep(TIDE.full, TIDE.gone, Math.sqrt(dd))) : 0;
}
/** Is ground at this height dry enough to walk on, now and for some time yet? For whoever cannot hear a bell. */
export const bare = (x: number, z: number, y: number, t: number, still = 30): boolean => y > -1 - ebb(x, z, t) && y > -1 - ebb(x, z, t + still);
/** The same for the sea's shader. Input: px, pz and uTide, the metres it has fallen at the island. Output: ebb. */
export const ebbGLSL = (): string => `float ebb = 0.0;
if (uTide > 0.0) { float tx = px - (${TIDE.x.toFixed(1)}); float tz = pz - (${TIDE.z.toFixed(1)}); float tk = min(1.0, max(0.0, (sqrt(tx * tx + tz * tz) - ${TIDE.full.toFixed(1)}) / ${(TIDE.gone - TIDE.full).toFixed(1)})); ebb = uTide * (1.0 - tk * tk * (3.0 - 2.0 * tk)); }
`;
