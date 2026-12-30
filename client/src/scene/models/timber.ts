import type * as THREE from 'three';
import type { V } from '../build.ts';
import { Parts, tube } from './shape.ts';

/** A bundle of repair planks: seven sawn boards of uneven length in three layers, tied twice with rope. 1.25 m along x, standing on y = 0. */
export function planks(): THREE.BufferGeometry {
  const p = new Parts(), thick = 0.052, wide = 0.165, gap = 0.012;
  // Fresh timber is pale, so it stands out from the deck and from the sea. [layer, place across, length, shift, shade]
  const boards: [number, number, number, number, number][] = [[0, -1, 1.2, 0.02, 0.92], [0, 0, 1.25, -0.01, 1.04], [0, 1, 1.14, 0.03, 0.97], [1, -1, 1.22, -0.03, 1.06], [1, 0, 1.1, 0.04, 0.9], [1, 1, 1.24, 0, 1], [2, -0.42, 1.16, -0.02, 1.08], [2, 0.6, 1.02, 0.05, 0.95]];
  boards.forEach(([layer, across, long, off, shade], i) => {
    const y = layer * (thick + gap) + thick / 2, z = across * (wide + 0.014);
    p.wood.color(0xd0a068, shade);
    p.wood.boxAt(long, thick, wide, off, y, z, (i % 3 - 1) * 0.018, 0.009);
    // Sawn ends are paler still.
    p.plain.color(0xe6c492, shade); for (const s of [1, -1]) p.plain.boxAt(0.006, thick - 0.016, wide - 0.018, off + s * (long / 2 + 0.001), y, z, (i % 3 - 1) * 0.018, 0);
  });
  const top = 3 * (thick + gap) + 0.004, mid = 2 * (thick + gap) + 0.004, half = 1.5 * wide + 0.03;
  for (const x of [-0.33, 0.35]) for (const k of [0, 1]) {
    const o = x + k * 0.026, ring: V[] = [[o, -0.004, -half], [o, mid - 0.01, -half], [o, top, -0.17], [o, top, 0.2], [o, mid - 0.01, half], [o, -0.004, half], [o, -0.004, -half]];
    p.plain.color(0xb58f52, 0.95 + k * 0.12); tube(p.plain, ring, 0.0125, 5, false);
  }
  // A knot and two short ends on top.
  for (const x of [-0.317, 0.363]) { p.plain.color(0xc9a86a); p.plain.ball([x, top + 0.012, 0.03], 0.034, 0.024, 0.034, 6, 4); for (const s of [1, -1]) tube(p.plain, [[x, top + 0.014, 0.03], [x + s * 0.06, top + 0.02, 0.07], [x + s * 0.1, top + 0.004, 0.13]], 0.0105, 5); }
  return p.build();
}
