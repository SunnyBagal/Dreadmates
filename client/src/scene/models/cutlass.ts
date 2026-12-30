import type * as THREE from 'three';
import type { V } from '../build.ts';
import { Parts, lathe, loft, section, tube } from './shape.ts';

const BRASS = 0xb98232, STEEL = 0xb9cbd9, IRON = 0x3d444d, LEATHER = 0x4a2a1c, CORD = 0xa3291f;
const deg = Math.PI / 180;

/**
 * Cutlass, 0.93 m from beak to point, and heavy toward the end. The edge is below. An iron bowl covers the knuckles, two brass arms
 * like the arms of something from the deep run back from it to the beak of the pommel, and a third curls away over the thumb.
 */
export function cutlass(): THREE.BufferGeometry {
  const p = new Parts(), { metal, plain } = p;
  // Blade: thick flat back, a dark groove under it, and a ground edge that has seen use. The back is scooped away before the point.
  const N = 16, z0 = 0.06, z1 = 0.78, nick: Record<number, number> = { 5: 0.0035, 8: 0.002, 10: 0.0045 };
  metal.color(STEEL);
  loft(metal, Array.from({ length: N }, (_, i): V[] => {
    // More rings toward the point, where the outline turns.
    const t = 1 - (1 - i / (N - 1)) ** 1.35, z = z0 + (z1 - z0) * t, clip = Math.max(0, (t - 0.74) / 0.26), belly = Math.max(0, (t - 0.86) / 0.14);
    const wide = 0.049 + 0.024 * Math.min(1, t / 0.8) ** 1.6, line = 0.058 * t * t, back = line + wide * (0.42 - 0.56 * clip ** 1.15), edge = line - wide * (0.58 - 0.42 * belly ** 2) + (nick[i] ?? 0), h = Math.max(0.0008, back - edge), k = 0.0046 * (1 - t * 0.5) * (1 - clip * 0.6);
    const at = (x: number, down: number): V => [x, back - h * down, z];
    return [at(-k, 0), at(k, 0), at(k * 0.95, 0.14), at(k * 0.45, 0.24), at(k * 0.45, 0.4), at(k * 0.95, 0.5), at(k * 0.8, 0.78), at(0, 1), at(-k * 0.8, 0.78), at(-k * 0.95, 0.5), at(-k * 0.45, 0.4), at(-k * 0.45, 0.24), at(-k * 0.95, 0.14)];
  }), { crease: 0.995, shade: (r, i) => [1.05, 0.95, 0.42, 0.4, 0.62, 0.86, 1.7, 1.7, 0.86, 0.62, 0.4, 0.42, 0.95][i] * [1, 0.94, 1.03, 0.97, 0.92, 1.02][r % 6] * (r < 2 ? 0.8 : 1) });
  // Bowl: hammered iron with a rolled brass lip, set low so that it covers the fingers.
  const bowl: [number, number][] = [[0, 0.01], [-0.003, 0.028], [-0.012, 0.05], [-0.027, 0.066], [-0.04, 0.072], [-0.04, 0.068], [-0.025, 0.061], [-0.008, 0.044], [0.0, 0.008]];
  metal.color(IRON);
  lathe(metal, [0, -0.02, 0.066], [0, 0, 1], bowl, 13, [1.5, 1.15, 1.3, 0.95, 1, 0.55, 0.5, 0.45], 0.8);
  metal.color(BRASS); lathe(metal, [0, -0.02, 0.066], [0, 0, 1], [[-0.036, 0.0715], [-0.034, 0.0755], [-0.041, 0.0775], [-0.0455, 0.0735], [-0.0425, 0.068]], 13, [1.2, 1.35, 1, 0.8]);
  // The collar where steel meets iron.
  loft(metal, [0.052, 0.058, 0.074, 0.079].map((z, i) => section(-0.002, z, 0, [0.02, 0.026, 0.024, 0.014][i], [0.05, 0.058, 0.054, 0.046][i], 8)), { shade: (r) => [1, 1.35, 0.9][r] });
  // Two arms from the lip to the pommel, either side of the knuckles, and a curl over the thumb.
  for (const s of [1, -1]) tube(metal, [[s * 0.034, -0.082, 0.026], [s * 0.029, -0.09, 0.004], [s * 0.021, -0.087, -0.022], [s * 0.012, -0.071, -0.046], [s * 0.005, -0.045, -0.064], [0, -0.016, -0.072]], [0.0056, 0.0064, 0.006, 0.0054, 0.0046, 0.004], 6, true, (r) => (r % 2 ? 1.2 : 0.92));
  tube(metal, [[0, 0.05, 0.03], [0, 0.064, 0.036], [0, 0.077, 0.03], [0, 0.079, 0.015], [0, 0.069, 0.008], [0, 0.063, 0.016]], [0.0072, 0.0066, 0.0058, 0.005, 0.004, 0.0046], 6);
  // Pommel: a cap drawn down into a beak.
  loft(metal, ([[0.0, -0.058, 0.03, 0.036, 0], [0.002, -0.068, 0.036, 0.044, 6], [0.001, -0.08, 0.034, 0.04, 14], [-0.006, -0.092, 0.024, 0.026, 40], [-0.017, -0.097, 0.011, 0.012, 70]] as const).map(([y, z, w, h, a]) => section(y, z, a * deg, w, h, 9, 0.9)), { shade: (r) => [1.35, 1.05, 0.9, 1.2][r] });
  metal.color(IRON, 1.5); metal.ball([0, 0.021, -0.081], 0.006, 0.004, 0.006, 6, 3);
  // Grip: leather over cord, swelling in the palm, with a red binding at the throat.
  plain.color(LEATHER);
  const turns = 9, ridge: [number, number][] = [], shades: number[] = [];
  for (let i = 0; i < turns; i++) { const r = 0.015 + Math.sin((i + 0.6) / turns * Math.PI) * 0.0042; ridge.push([i * 0.0118, r - 0.0022], [i * 0.0118 + 0.0055, r + 0.0014]); shades.push(0.75, 1.35); }
  ridge.push([turns * 0.0118, 0.0135]);
  lathe(plain, [0, 0, -0.06], [0, 0, 1], ridge, 8, shades);
  plain.color(CORD); lathe(plain, [0, 0, 0.034], [0, 0, 1], [[0, 0.0155], [0.002, 0.0185], [0.006, 0.0165], [0.009, 0.0188], [0.0135, 0.0165], [0.0165, 0.0182], [0.02, 0.0145]], 7, [1, 0.8, 1.1, 0.8, 1.1, 0.9]);
  return p.build();
}
