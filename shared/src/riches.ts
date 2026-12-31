import { rng } from './constants.ts';
import { HOME, ISLANDS, LAIR, TREASURE, berthOf, edgeAt, groundHeight, inland, landFloor, type Island } from './islands.ts';
import { LOAD } from './player.ts';

/**
 * What lies about the islands besides the chest on the map. Every voyage deals it out afresh: which island has what, how much of it, and where.
 * The server deals (see `server/src/riches.ts`) and tells nobody before one of the crew has set foot there. This file holds what may be dealt, and the places it may lie.
 */
export interface Rich { kind: number; /** What it is called when there is more than one of it. */ name: string; /** The fewest and the most of it on one island. */ least: number; most: number; /** It lies on the sea bed off the beach, not on the land. */ sunk?: boolean }
export const RICHES: readonly Rich[] = [
  { kind: LOAD.RUM, name: 'Rum', least: 3, most: 5 },
  { kind: LOAD.SPICE, name: 'Spice', least: 2, most: 4 },
  { kind: LOAD.SILVER, name: 'Silver', least: 2, most: 3 },
  { kind: LOAD.PEARLS, name: 'Pearls', least: 2, most: 3, sunk: true },
  { kind: LOAD.RELIC, name: 'Relics', least: 1, most: 2 },
];
/** Seconds in the sea before spice is spoiled: enough to wade out and climb a ladder, not to swim round the island with it. */
export const SPOILS = 12;

/** How an island's riches are written down for the crew: which of `RICHES`, plus one, and how many of it are left there. 0 while nobody has been to look. */
export const richly = (which: number, left: number): number => (which + 1) << 3 | left;
export const richOf = (v: number): Rich | undefined => RICHES[(v >> 3) - 1];
export const richLeft = (v: number): number => v & 7;
/** Every island but the black one, which has its hoard. */
export const rich = (i: Island): boolean => i !== LAIR;

/** How many places are kept ready on each island, on land and off its beach, and how far apart. */
const PLACES = 10, APART = 9;
function clear(i: Island, x: number, z: number): boolean {
  const s = inland(i, x, z), y = groundHeight(x, z);
  if (s < 5 || Math.abs(landFloor(x, z, 99, 99) - y) > 0.01) return false;
  // Level enough to lie on and to walk up to.
  for (const [a, b] of [[1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2]]) if (Math.abs(groundHeight(x + a, z + b) - y) > 0.75) return false;
  return i.posts.every((p) => Math.hypot(p.x - x, p.z - z) > p.r + 1.1) && i.sites.every((p) => Math.hypot(i.x + p.x - x, i.z + p.z - z) > 5)
    && i.walls.every((b) => x < b.x0 - 1.2 || x > b.x1 + 1.2 || z < b.z0 - 1.2 || z > b.z1 + 1.2) && i.fruit.every((p) => Math.hypot(i.x + p.x - x, i.z + p.z - z) > 3)
    // Not on the way up from the landing, where it would be found without looking.
    && !(Math.abs(z - i.z) < 5 && (x - i.x) * i.side > i.r * 0.35);
}
function strew(i: Island, sunk: boolean): { x: number; z: number }[] {
  if (i.stash && !sunk) return i.stash.map((o) => ({ x: i.x + o.x, z: i.z + o.z }));
  const out: { x: number; z: number }[] = [], r = rng(i.seed * 7 + (sunk ? 3 : 1)), far = (x: number, z: number): boolean => out.every((o) => Math.hypot(o.x - x, o.z - z) > APART);
  for (let n = 0; out.length < PLACES && n < 4000; n++) {
    const g = r() * Math.PI * 2, dx = Math.sin(g), dz = Math.cos(g), e = edgeAt(i, dx, dz), d = sunk ? e + (i.shoals ? 22 : 13) + r() * 5 : r() * e, x = i.x + dx * d, z = i.z + dz * d;
    // Under water it keeps off the side the ships lie at, or her keel would come down on it.
    if (!far(x, z) || (sunk ? dx * i.side > 0.55 || groundHeight(x, z) > -6 : !clear(i, x, z))) continue;
    out.push({ x, z });
  }
  return out;
}
/** Where things may lie, for each island in turn: on the land, and on the sea bed. */
export const PLACES_ON = ISLANDS.map((i) => (rich(i) ? strew(i, false) : [])), PLACES_OFF = ISLANDS.map((i) => (rich(i) ? strew(i, true) : []));

/** Where a voyage may begin: tied up somewhere friendly, or at anchor by the sea stacks. Never nearer the black island than Lantern Cove is. */
export interface Start { /** The island's number, or -1 on the open sea. */ isle: number; x: number; z: number; heading: number }
export const startsFor = (beam: number): Start[] => [
  ...[HOME, TREASURE].map((i) => ({ isle: i.id, ...berthOf(i, beam), heading: 0 })),
  { isle: -1, x: -118, z: 300, heading: 2.4 }, { isle: -1, x: 84, z: 372, heading: -2.6 },
];
