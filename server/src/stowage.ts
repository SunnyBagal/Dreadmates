import { LOOT, floorAt, holdHalfWidth, hullHalfWidth, onDeck, solidTop, type Loot, type ShipDef, type Vec3 } from '@dreadmates/shared';
import { deckOf } from './brain/way.ts';

/** How much floor each thing takes, in metres across. No two lie nearer to one another than half of both. */
const GIRTH: Record<number, number> = { [LOOT.CHEST]: 0.96, [LOOT.COFFER]: 0.68, [LOOT.HOARD]: 1.3, [LOOT.PLANKS]: 0.9, [LOOT.FRUIT]: 0.7, [LOOT.SILVER]: 0.7, [LOOT.PEARLS]: 0.84 };
export const girth = (kind: number): number => GIRTH[kind] ?? 0.64;
export const between = (a: number, b: number): number => (girth(a) + girth(b)) / 2;

/** Is there nothing else lying where this would lie? What is buried or sunk is only in the way of what is buried or sunk too, except in a raider's hold. */
export function clear(loot: ArrayLike<Loot>, frame: number, kind: number, x: number, y: number, z: number, but?: Loot, deep = false): boolean {
  for (let i = 0; i < loot.length; i++) {
    const o = loot[i];
    if (!o.kind || o.by || o === but || o.frame !== frame || (onDeck(frame) ? Math.abs(o.y - y) > 0.8 : o.deep !== deep)) continue;
    if (Math.hypot(o.x - x, o.z - z) < between(kind, o.kind)) return false;
  }
  return true;
}
const spot = { x: 0, z: 0 };
/** The nearest place to a point that will do, or undefined if there is none within `reach` metres. */
export function nearest(x: number, z: number, reach: number, fits: (x: number, z: number) => boolean): { x: number; z: number } | undefined {
  for (let r = 0; r <= reach; r += 0.15) {
    const n = Math.max(1, Math.ceil(r * 14));
    for (let k = 0; k < n; k++) { const g = k / n * 6.2832; spot.x = x + Math.sin(g) * r; spot.z = z + Math.cos(g) * r; if (fits(spot.x, spot.z)) return spot; }
  }
  return undefined;
}

/** A place in one of the neat rows. */
export interface Berth extends Readonly<Vec3> { readonly below: boolean }
/** Metres between two in a row, half the width of the passage kept open down the middle of the hold, and room round one. */
const ROW = 0.7, AISLE = 0.74, ROOM = 0.32;
interface Rows { /** Along both sides of the hold, from the foot of the stairs outward. */ hold: Berth[]; /** On the main deck, from the mast outward. */ deck: Berth[]; /** Wherever else there is room, when the rows are full. */ spare: Berth[] }
const known = new Map<number, Rows>();
/** Where things are stowed on a ship, the best places first: never on the stairs, before a gun or a lever, or at a ladder. */
export function rowsOf(d: ShipDef): Rows {
  const had = known.get(d.level);
  if (had) return had;
  const net = deckOf(d), h = d.hold, foot = h.open.z0, free = (x: number, y: number, z: number, tight = false): boolean => {
    const R = ROOM;
    if ([[0, 0], [R, R], [R, -R], [-R, R], [-R, -R]].some(([i, j]) => Math.abs(floorAt(d, x + i, z + j, y) - y) > 0.02)) return false;
    if (d.solids.some((s) => x + R > s.x0 && x - R < s.x1 && z + R > s.z0 && z - R < s.z1 && solidTop(s, z) > y + 0.05 && s.bot < y + 1)) return false;
    // Whoever works something stands behind it, and nothing lies between a gun and the middle of the ship.
    if (d.stations.some((s) => Math.abs(s.y - y) < 0.8 && (Math.hypot(s.x - x, s.z - z) < (tight ? 0.6 : 1) || Math.hypot(s.prop.x - x, s.prop.z - z) < (tight ? 0.6 : 0.9)))) return false;
    if (d.cannons.some((c) => c.kind !== 'mortar' && Math.abs(c.y - y) < 0.8 && Math.abs(c.z - z) < 0.8 && x * c.side > 0.3)) return false;
    if (y === d.deck && d.ladders.some((l) => Math.hypot(l.side * hullHalfWidth(d, z) - x, l.z - z) < 1.2)) return false;
    // Somebody must be able to stand beside it, on the same floor.
    const by = net.near(x, y, z, 0.6);
    return by >= 0 && Math.abs(net.y[by] - y) < 0.2;
  };
  // Clear of the first and the last step of the stairs.
  const steps = (x: number, z: number): boolean => Math.abs(x) < h.open.x + 0.4 && z > foot - 1.2 && z < h.open.z1 + 1.2;
  const hold: (Berth & { far: number })[] = [], spare: typeof hold = [], deck: typeof hold = [];
  for (const way of [-1, 1]) for (let z = foot + (way < 0 ? -0.45 : 0.29); z > h.z0 + ROOM && z < h.z1 - ROOM; z += way * ROW) {
    const wide = Math.min(holdHalfWidth(d, z - ROOM, h.floor + 0.1), holdHalfWidth(d, z + ROOM, h.floor + 0.1)) - ROOM - 0.06;
    for (let col = 0, x = wide; x >= AISLE; col++, x -= ROW) for (const s of [1, -1]) if (free(s * x, h.floor, z)) hold.push({ x: s * x, y: h.floor, z, below: true, far: Math.abs(z - foot) + col * 1.5 + (!d.house && z < d.cabin.z ? 3 : 0) });
  }
  // On deck, where levers, guns and ladders leave no straight rows, as near to the mast as there is room. The same again with less elbow room, and in the passage below, for a ship that is full.
  const lies = (list: typeof hold, b: Vec3): boolean => list.some((o) => Math.abs(o.y - b.y) < 0.8 && Math.hypot(o.x - b.x, o.z - b.z) < ROW);
  const fill = (into: typeof hold, below: boolean, tight: boolean, mid: number, x1: number): void => {
    const y = below ? h.floor : d.deck, all: typeof hold = [];
    for (let z = below ? h.z0 + 0.4 : d.quarterZ + 0.4; z < (below ? h.z1 - 0.4 : Math.min(d.forecastleZ, d.bow - 1.2)); z += 0.1) for (let x = 0; x < x1; x += 0.2) for (const s of x ? [1, -1] : [1]) {
      const wide = below ? holdHalfWidth(d, z, y + 0.1) - ROOM : hullHalfWidth(d, z) - 0.7;
      if (x < wide && !steps(x, z) && free(s * x, y, z, tight)) all.push({ x: s * x, y, z, below, far: Math.abs(z - mid) + x * 0.3 });
    }
    all.sort((a, b) => a.far - b.far || b.x - a.x);
    for (const b of all) if (!lies(hold, b) && !lies(deck, b) && !lies(spare, b)) into.push(b);
  };
  fill(deck, false, false, d.mast.z, d.beam);
  fill(spare, true, false, foot, d.beam); fill(spare, false, true, d.mast.z, d.beam); fill(spare, true, true, foot, d.beam);
  const tidy = (list: typeof hold): Berth[] => list.sort((a, b) => a.far - b.far || b.x - a.x);
  const rows = { hold: tidy(hold), deck, spare };
  known.set(d.level, rows);
  return rows;
}
/** Every place there is, in the order they are filled. What is large, or brought up in a hurry, stays on deck where it can be seen. */
export function* berths(d: ShipDef, above: boolean): Generator<Berth> { const r = rowsOf(d); if (above) { yield* r.deck; yield* r.hold; } else { yield* r.hold; yield* r.deck; } yield* r.spare; }
export const isBig = (kind: number): boolean => kind === LOOT.CHEST || kind === LOOT.HOARD;
