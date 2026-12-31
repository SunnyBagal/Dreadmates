import { deckHeight, lerp, overSprit, spritRoot, spritTip, spritTop, type ShipDef } from '@dreadmates/shared';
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
/** A yard and the sail under it. `clew` is how high its lower corners hang, and `wide` how far out they are. */
interface Yard { yard: number; half: number; clew: number; wide: number; arch: number }
/** A mast as it is drawn: where, from what height, how thick, how high its head is, and the platform on it if it has one of its own. */
export interface Pole { z: number; y: number; r: number; top: number; stand?: number; yards: Yard[] }
/** A line from low to high with a pointed sail on it, from `lo` to `hi` along it. Without a sail it is a plain stay. */
export interface Stay { from: V; to: V; clew?: V }
/** What a ship carries above her deck. It is only ever looked at: her masts, yard and nest for feet and shot are in `ShipDef`. */
export interface Rig { masts: Pole[]; /** The tip of her bowsprit. */ tip: V; stays: Stay[]; gaff?: { tack: V; clew: V; throat: V; peak: V }; sails: Cut[] }

/** How each is rigged above and beside the one yard that `ShipDef` knows. The main yard and the foot of its sail never move, so the helmsman sees under it what he always saw. */
interface Plan { top: number; upper: Yard[]; fore?: { z: number; r: number; top: number; stand?: number; yards: Yard[] }; /** Along the bowsprit where each headsail starts, how high up the foremost mast it goes, and its free corner. */ heads: [number, number, number, number][]; between?: [number, number, number]; gaff?: { tack: [number, number]; clew: [number, number]; throat: number; peak: [number, number] } }
const PLANS: Record<number, Plan> = {
  // The Sloop: small and quick, with a great sail along the ship behind the mast.
  4: { top: 13.8, upper: [{ yard: 12.9, half: 1.9, clew: 8.1, wide: 2.5, arch: 2.9 }],
    heads: [[0.97, 12.2, 3.1, 5], [0.12, 7.6, 2.5, 4.1]], gaff: { tack: [4.6, -0.25], clew: [4.75, -4.7], throat: 7.5, peak: [9.6, -3.7] } },
  1: { top: 17, upper: [{ yard: 15.8, half: 2.4, clew: 9.85, wide: 3.15, arch: 3.1 }],
    heads: [[0.97, 15.2, 4.6, 5.5], [0.5, 10.3, 4, 4.8], [0.1, 8.4, 3, 4.8]] },
  // The Brig: a foremast on her raised bow, with room to pass it on either side.
  2: { top: 29.2, upper: [{ yard: 23.4, half: 4, clew: 16.6, wide: 5.1, arch: 3.4 }, { yard: 27.8, half: 2.8, clew: 23.7, wide: 3.7, arch: 0.8 }],
    fore: { z: 10, r: 0.25, top: 25.2, stand: 15.9, yards: [{ yard: 15.2, half: 3.4, clew: 10.3, wide: 3.7, arch: 0.8 }, { yard: 20.4, half: 2.6, clew: 15.5, wide: 3.2, arch: 1 }, { yard: 24.1, half: 1.8, clew: 20.7, wide: 2.4, arch: 0.6 }] },
    heads: [[0.98, 23.4, 14.6, 9], [0.6, 18.6, 13.6, 7]], between: [22.4, 11, 0.3], gaff: { tack: [8, 0.7], clew: [8.2, -7.6], throat: 14.6, peak: [17.4, -6] } },
  3: { top: 34.4, upper: [{ yard: 27.6, half: 5, clew: 20.05, wide: 6.3, arch: 3.6 }, { yard: 32.8, half: 3.5, clew: 27.9, wide: 4.7, arch: 1 }],
    fore: { z: 10.4, r: 0.28, top: 28, stand: 17, yards: [{ yard: 16.2, half: 4.5, clew: 8.5, wide: 4.7, arch: 1 }, { yard: 22.4, half: 3.1, clew: 16.4, wide: 4.2, arch: 1.1 }, { yard: 26.7, half: 2.1, clew: 22.7, wide: 2.8, arch: 0.7 }] },
    heads: [[0.98, 26.2, 15.4, 10], [0.62, 21.4, 14, 8], [0.2, 15.6, 12.6, 6.6]], between: [26.4, 11, 0.3], gaff: { tack: [8.4, 0.2], clew: [8.8, -9], throat: 17.4, peak: [20.6, -7] } },
  // The raider: the Cutter's hull under a lower, raggeder rig, with a sail aft that ours has not.
  9: { top: 15.4, upper: [{ yard: 14.3, half: 1.8, clew: 9.85, wide: 2.8, arch: 2.7 }],
    heads: [[0.95, 13.4, 3.6, 4.8]], gaff: { tack: [5.1, -0.5], clew: [5.3, -6.4], throat: 8.8, peak: [11.2, -5.2] } },
};

/** Metres kept clear over the heads of those who walk out on the bowsprit, and on the deck behind it. */
const HEADROOM = 2.2;
/** How far up its stay a headsail must start to leave that room under it. */
function clearOf(d: ShipDef, s: Stay, lo: number): number {
  for (; lo < 0.6; lo += 0.01) { const [, y, z] = on(s, lo); if (y > (overSprit(d, 0, z) ? spritTop(d, z) : deckHeight(d, z)) + HEADROOM) break; }
  return lo;
}

/** A sail hung from a yard. */
function square(d: ShipDef, z: number, r: number, y: Yard, seed: number, reefs: boolean): Cut {
  const f = z + r + 0.1, top = y.yard - 0.1;
  return { foot: [[-y.wide, y.clew, f], [y.wide, y.clew, f]], head: [[-y.half * 0.94, top, f], [y.half * 0.94, top, f]], arch: y.arch, hollow: 0.07, deep: (top - y.clew) * 0.36,
    stow: [[-y.half * 0.94, top, f + 0.06], [y.half * 0.94, top, f + 0.06]], roll: Math.min(0.24, 0.05 * y.half) * d.fit, turn: z, swing: 1, lee: 0, reefs, seed };
}
const on = (s: Stay, t: number): V => [0, lerp(s.from[1], s.to[1], t), lerp(s.from[2], s.to[2], t)];
/** A pointed sail on a stay. */
function headsail(s: Stay, lo: number, hi: number, seed: number): Cut {
  const tack = on(s, lo), head = on(s, hi), far = Math.hypot(tack[1] - s.clew![1], tack[2] - s.clew![2]);
  return { foot: [tack, s.clew!], head: [head, head], arch: 0.1, hollow: 0.2, deep: far * 0.3, stow: [tack, on(s, lo + (hi - lo) * 0.45)], roll: 0.12, turn: 0, swing: 0, lee: 1, reefs: false, seed };
}

export function rigOf(d: ShipDef): Rig {
  const p = PLANS[d.level], M = d.mast, S = d.sail, root = spritRoot(d), end = spritTip(d), tip: V = [0, end.y, end.z];
  const main: Pole = { z: M.z, y: d.deck, r: M.r, top: p.top, yards: [{ yard: S.yard, half: S.half, clew: S.yard - 0.1 - S.drop, wide: S.half, arch: S.drop * 0.13 }, ...p.upper] };
  const masts = [main]; if (p.fore) masts.push({ ...p.fore, y: deckHeight(d, p.fore.z) });
  const first = masts[masts.length - 1], at = (t: number): V => [0, lerp(root.y, end.y, t), lerp(root.z, end.z, t)];
  const stays: Stay[] = p.heads.map(([t, high, z, y]) => ({ from: at(t), to: [0, high, first.z + 0.12], clew: [0, y, z] }));
  if (p.between) stays.push({ from: [0, deckHeight(d, 9) + 3.4 * d.fit, first.z - 0.6], to: [0, p.between[0], M.z + 0.15], clew: undefined });
  const sails: Cut[] = [];
  masts.forEach((m, k) => m.yards.forEach((y, i) => sails.push(square(d, m.z, i ? 0.13 : m.r, y, (0.21 + k * 0.46 + i * 0.29) % 1, i < 2 && y.half > 2))));
  stays.forEach((s, i) => { if (s.clew) sails.push(headsail(s, clearOf(d, s, 0.07), 0.9, (0.43 + i * 0.37) % 1)); });
  if (p.between) { const s = stays[stays.length - 1], hi = on(s, 0.74), lo = on(s, 0.42); sails.push(headsail({ ...s, clew: [0, lo[1] - 0.6, lerp(lo[2], hi[2], 0.95)] }, 0.36, 0.74, 0.88)); }
  let gaff: Rig['gaff'];
  if (p.gaff) {
    const g = p.gaff, v = (q: [number, number]): V => [0, ...q];
    gaff = { tack: v(g.tack), clew: v(g.clew), throat: [0, g.throat, g.tack[1]], peak: v(g.peak) };
    sails.push({ foot: [gaff.tack, gaff.clew], head: [gaff.throat, gaff.peak], arch: 0.25, hollow: 0.05, deep: Math.abs(g.clew[1] - g.tack[1]) * 0.24, stow: [gaff.tack, gaff.throat], roll: 0.17 * d.fit, turn: 0, swing: 0, lee: 1, reefs: true, seed: 0.59 });
  }
  return { masts, tip, stays, gaff, sails };
}
