import type { Box } from './islands.ts';

/**
 * The trader's stall, measured from the middle of his island: a counter with a wall close on either side, shelves behind, and an old sail for a canopy.
 * It is open in front, toward +x and the pier, and customers stand outside. Heights are from the levelled ground.
 * What you bump into, where he stands, where you stand and what is drawn all come from here.
 */
export const SHOP = {
  x0: 9.2, x1: 11.95, z0: -2, z1: 2, wall: 0.14, high: 2.7,
  counter: { x0: 11, x1: 11.65, high: 1 },
  /** Shelves behind him: [x0, x1, z0, z1, height]. */
  shelves: [9.34, 9.74, -1.86, 1.86, 2.2],
  /** The canopy reaches a little past the walls: behind, in front, and to each side. */
  eaves: { back: 0.25, front: 0.55, side: 0.28 }, ridge: 3.6,
  /** Height of the boards he stands on. */
  dais: 0.3,
  trader: { x: 10.4, z: 0, yaw: Math.PI / 2 },
  /** Where a customer stands. */
  stand: 12.65,
} as const;

/** Everything solid about it, in the world, the canopy, which only a camera ever reaches, and a bar that only people feel. `g` is the height of the ground. */
export function shopWalls(x: number, z: number, g: number): { walls: Box[]; roofs: Box[]; bar: Box } {
  const s = SHOP, w = s.wall, e = s.eaves, box = (x0: number, x1: number, z0: number, z1: number, top: number, bot = -1): Box => ({ x0: x + x0, x1: x + x1, z0: z + z0, z1: z + z1, top: g + top, bot: g + bot });
  const [a, b, c, d, h] = s.shelves;
  return {
    walls: [
      box(s.x0, s.x0 + w, s.z0, s.z1, s.high), box(s.x0, s.x1, s.z0, s.z0 + w, s.high), box(s.x0, s.x1, s.z1 - w, s.z1, s.high),
      box(s.counter.x0, s.counter.x1, s.z0, s.z1, s.counter.high),
      box(s.x0 + w, s.counter.x0, s.z0, s.z1, s.dais, -0.6),
      box(a, b, c, d, h),
    ],
    // Keeps people from vaulting the counter. Looks and shots pass over it freely.
    bar: box(s.counter.x0, s.counter.x1, s.z0, s.z1, s.high, s.counter.high),
    roofs: [box(s.x0 - e.back, s.x1 + e.front, s.z0 - e.side, s.z1 + e.side, s.ridge, s.high - 0.2)],
  };
}
