import type { ShipDef } from '@dreadmates/shared';
import type { V } from './build.ts';

/** One sail as the sailmaker cuts it, in the ship's own space. */
export interface Cut {
  /** Its lower corners and its upper ones, left and right as you look forward, or fore and aft. A pointed sail has one place twice at its head. */
  foot: [V, V]; head: [V, V];
  /** How much the foot arches up in the middle, how much the edges are hollowed, and how deep it bellies. */
  arch: number; hollow: number; deep: number;
  /** Where it lies when it is taken in, end to end, and how thick a roll it makes. */
  stow: [V, V]; roll: number;
  /** Where along her the yard turns, and how much of its swing this sail takes. */
  turn: number; swing: number;
  /** 1 for a sail along the ship, which the wind fills sideways. */
  lee: number;
  /** Two bands to reef by. */
  reefs: boolean;
  /** A number of its own, so that no two are stained alike. */
  seed: number;
}
/** What a ship carries above her deck. It is only ever looked at: her masts, yard and nest for feet and shot are in `ShipDef`. */
export interface Rig { sails: Cut[] }

/** A sail hung from a yard: `z` is the mast, `yard` and `clew` are heights, `half` and `wide` the half widths there. */
function square(d: ShipDef, z: number, r: number, yard: number, half: number, clew: number, wide: number, arch: number, seed: number, reefs = true): Cut {
  const f = z + r + 0.1, top = yard - 0.1;
  return { foot: [[-wide, clew, f], [wide, clew, f]], head: [[-half, top, f], [half, top, f]], arch, hollow: 0.05, deep: (top - clew) * 0.29,
    stow: [[-half, top, f + 0.06], [half, top, f + 0.06]], roll: 0.24 * d.fit, turn: z, swing: 1, lee: 0, reefs, seed };
}

export function rigOf(d: ShipDef): Rig {
  const M = d.mast, S = d.sail, sails = [square(d, M.z, M.r, S.yard, S.half * 0.94, S.yard - 0.1 - S.drop, S.half, S.drop * 0.13, 0.21)];
  if (d.fore) sails.push(square(d, d.fore.z, d.fore.r, d.fore.yard, d.fore.half * 0.94, d.fore.yard - 0.1 - d.fore.drop, d.fore.half, d.fore.drop * 0.13, 0.67));
  return { sails };
}
