import type { Builder } from './build.ts';

/**
 * The capstan that once worked the anchor. The owner took it off the ships on 31 December 2026 and asked for it to be kept:
 * nothing imports this file, so it is not in the game. The anchor is now a lever at the rail, `anchorPost` in shipmesh.ts.
 */
const OAK = 0xa9693a, PINE = 0xd9b27a, ROPE = 0xc9a86a;
export function capstanParts(b: Builder): void {
  b.color(OAK); b.spin([0, 0, 0], [0, 1, 0], [[0, 0.44], [0.12, 0.42], [0.2, 0.28], [0.62, 0.24], [0.74, 0.36], [1, 0.38], [1.06, 0.3], [1.06, 0]], 12);
  for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; b.color(PINE); b.bar([Math.cos(a) * 0.3, 0.87, Math.sin(a) * 0.3], [Math.cos(a) * 1.0, 0.87, Math.sin(a) * 1.0], 0.045, 0.035, 6); }
  b.color(ROPE); for (let k = 0; k < 5; k++) b.bar([0, 0.24 + k * 0.075, 0], [0, 0.31 + k * 0.075, 0], 0.3, 0.3, 12, false);
}
