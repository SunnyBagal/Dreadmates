import { CINDERHORN, groundHeight, inland } from './islands.ts';

/**
 * The fire island. Its mountain sleeps badly: every minute or so it rumbles and throws glowing rock. Lifting what lies at the brink of its crater wakes it properly.
 * Where a rock comes down is settled the moment it is thrown, and marked on the ground at once, so whoever looks at their feet has `flight` seconds to be somewhere else.
 */
export const FIRE = {
  /** Seconds a rock is in the air, and the pull on it. */
  flight: 3.4, pull: 13,
  /** Metres from where it lands that hurt most, and that hurt at all; and how much. */
  core: 1.7, reach: 3.6, harm: 34, singe: 12,
  /** Seconds between rumbles when nothing has disturbed it: from, and up to so many more. */
  quiet: 40, more: 30, /** Seconds from a rumble to the first rock. */ warn: 4,
  /** Rocks in one throw, and seconds between them. */
  least: 4, most: 6, apart: 0.45,
  /** Once woken: seconds it rages, and seconds between rocks. */
  rage: 65, beat: 0.85,
  /** No two rocks in the air come down nearer to one another than this, so there is always a way out between them. */
  clear: 6.5,
  /** The fire itself: how far it reaches from the middle of the crater, and what it takes from whoever stands in it, each second. */
  pool: 2.7, burns: 30,
  /** Seconds the opal can be held on the island before it burns, what it then takes each second, and how fast it cools when it is set down. Whoever takes it over from somebody else has `fresh` seconds at the least, however hot it is. */
  hold: 11, blister: 7, cools: 2.5, fresh: 7,
} as const;
const HILL = CINDERHORN.fire!;
/** The middle of the crater, and where the fire opal lies. */
export const MOUTH = { x: CINDERHORN.x + HILL.x, z: CINDERHORN.z + HILL.z, y: groundHeight(CINDERHORN.x + HILL.x, CINDERHORN.z + HILL.z) } as const;
export const OPAL_AT = { x: CINDERHORN.x + HILL.prize.x, z: CINDERHORN.z + HILL.prize.z } as const;

/** One rock: thrown at `t`, to land at x, z. */
export interface Thrown { t: number; x: number; z: number }
/** Where it is `age` seconds after it was thrown. */
export function rockAt(r: Thrown, age: number, out: { x: number; y: number; z: number }): { x: number; y: number; z: number } {
  const k = age / FIRE.flight, y1 = groundHeight(r.x, r.z);
  out.x = MOUTH.x + (r.x - MOUTH.x) * k; out.z = MOUTH.z + (r.z - MOUTH.z) * k;
  out.y = MOUTH.y + (y1 - MOUTH.y) * k + FIRE.pull / 2 * age * (FIRE.flight - age);
  return out;
}
/** What a rock landing `far` metres away takes from somebody. */
export const scorch = (far: number): number => (far < FIRE.core ? FIRE.harm : far < FIRE.reach ? FIRE.singe : 0);
/** Somewhere a rock may come down: on the island, clear of the landing where the ship lies. */
export const falls = (x: number, z: number): boolean => inland(CINDERHORN, x, z) > 1 && !(Math.abs(z - CINDERHORN.z) < 14 && inland(CINDERHORN, x, z) < 9 && (x - CINDERHORN.x) * CINDERHORN.side > 0);
export const inFire = (x: number, z: number): boolean => Math.hypot(x - MOUTH.x, z - MOUTH.z) < FIRE.pool;
