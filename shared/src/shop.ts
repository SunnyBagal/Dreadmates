import type { Box } from './islands.ts';

/**
 * The trader's shop, measured from the middle of his island. The door faces +x, down the pier. Heights are from the levelled ground.
 * The walls you bump into, where he stands, where you stand and what is drawn all come from here.
 */
export const SHOP = {
  x0: 7, x1: 15, z0: -4.2, z1: 4.2, wall: 0.25, high: 3, floor: 0.14,
  /** Half the width of the doorway, and its height. Wide enough for someone with their arms full. */
  door: { half: 1.1, high: 2.55 },
  /** Where the doorstep ends. */
  step: 16.1,
  counter: { x0: 9.35, x1: 10, high: 1.02 },
  /** Shelves behind him and along both sides: [x0, x1, z0, z1, height]. */
  shelves: [[7.25, 7.7, -3.6, 3.6, 2.3], [11, 13.7, 3.5, 3.95, 1.9], [11, 13.7, -3.95, -3.5, 1.9]],
  /** Height of the step he stands on. */
  dais: 0.24,
  trader: { x: 8.5, z: 0, yaw: Math.PI / 2 },
  /** Where a customer stands. */
  stand: 10.9,
} as const;

/** Everything solid about it, in the world, and the roof and the beam over the door, which only a camera ever reaches. `g` is the height of the ground. */
export function shopWalls(x: number, z: number, g: number): { walls: Box[]; roofs: Box[] } {
  const s = SHOP, w = s.wall, box = (x0: number, x1: number, z0: number, z1: number, top: number, bot = -1): Box => ({ x0: x + x0, x1: x + x1, z0: z + z0, z1: z + z1, top: g + top, bot: g + bot });
  return {
    walls: [
      box(s.x0, s.step, s.z0, s.z1, s.floor, -0.6),
      box(s.x0, s.x0 + w, s.z0, s.z1, s.high), box(s.x0, s.x1, s.z0, s.z0 + w, s.high), box(s.x0, s.x1, s.z1 - w, s.z1, s.high),
      box(s.x1 - w, s.x1, s.z0, -s.door.half, s.high), box(s.x1 - w, s.x1, s.door.half, s.z1, s.high),
      box(s.counter.x0, s.counter.x1, s.z0, s.z1, s.floor + s.counter.high),
      box(s.x0 + w, s.counter.x0, s.z0, s.z1, s.floor + s.dais, -0.6),
      ...s.shelves.map(([x0, x1, z0, z1, h]) => box(x0, x1, z0, z1, s.floor + h)),
    ],
    roofs: [box(s.x0 - 0.5, s.x1 + 0.5, s.z0 - 0.5, s.z1 + 0.5, 5, s.high), box(s.x1 - w, s.x1, s.z0, s.z1, s.high, s.door.high - 0.12)],
  };
}
