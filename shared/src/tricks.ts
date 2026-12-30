import { hullHalfWidth, type ShipDef } from './ship.ts';
import type { Vec3 } from './sailing.ts';

/** The one thing out of the ordinary that some raider captains can do. Each is seen coming, and can be stopped. */
export const TRICK = { NONE: 0, /** She hides in smoke of her own making. */ SMOKE: 1, /** Balls hot from a brazier. */ HOT: 2, /** A hook over our rail, and she hauls herself in. */ HOOK: 3 } as const;
/** Nothing yet, the warning, and the thing itself. */
export const PLAY = { READY: 0, WARNING: 1, ON: 2 } as const;

/** Seconds of warning, seconds it then lasts, and seconds before she tries it again. */
export const TRICKS = {
  [TRICK.SMOKE]: { warn: 2, lasts: 8, again: 38 },
  [TRICK.HOT]: { warn: 4, lasts: 14, again: 26 },
  [TRICK.HOOK]: { warn: 2, lasts: 25, again: 16 },
} as const;
/** How much wilder aim is through her smoke, ours at her and hers at us. */
export const SMOKE = { wild: 3 } as const;
/** How many balls one brazier heats, how far a hit singes, by how much, and how big a second hole it opens. */
export const HOTSHOT = { balls: 3, reach: 3.6, singe: 12, hole: 0.8 } as const;
/** How far a hook is thrown, how far the line stretches before it parts, metres a second it hauls, how fast we still go with it on us, and what a blade must do to it: two quick cuts, or one heavy one. */
export const GRAPNEL = { reach: 26, parts: 36, haul: 2.4, tow: 4, tough: 55, r: 0.5, high: 0.95, /** along our deck, on either side: aft and forward, clear of the guns */ at: [-4.1, 3.4] } as const;

/** All of it in the one byte everybody is sent: which trick, how far it has got, which of her men is at it, and for a hook which of four places on our rail it holds. */
export const packTrick = (kind: number, play: number, man: number, spot = 0): number => kind | play << 2 | man << 4 | spot << 6;
export const trickOf = (n: number): number => n & 3;
export const playOf = (n: number): number => n >> 2 & 3;
export const trickMan = (n: number): number => n >> 4 & 3;
export const spotOf = (n: number): number => n >> 6 & 3;
/** Which place on our rail is nearest, and where that is, in our ship's space. */
export const nearSpot = (d: ShipDef, x: number, z: number): number => (x < 0 ? 0 : 2) | (Math.abs(z - GRAPNEL.at[1] * d.fit) < Math.abs(z - GRAPNEL.at[0] * d.fit) ? 1 : 0);
export function railSpot(d: ShipDef, spot: number, out: Vec3): Vec3 { const z = GRAPNEL.at[spot & 1] * d.fit; out.x = (spot & 2 ? 1 : -1) * (hullHalfWidth(d, z) - 0.2); out.y = d.deck + GRAPNEL.high; out.z = z; return out; }
