import type * as THREE from 'three';
import type { V } from '../build.ts';
import { Parts, lathe, loft, section, tube } from './shape.ts';

/**
 * A chunky forearm and closed hand, for first person: a right one, so flip x for the left. The fist closes round the y axis with the
 * thumb on top, the grip is the origin, and the arm runs back along -z to -0.55. `cuff` is the sleeve colour.
 */
export function forearm(cuff: number, skin = 0xd99a6c): THREE.BufferGeometry { const p = new Parts(); hand(p, skin); arm(p, cuff); return p.build(); }
/** The same in two pieces, for a wrist that bends: they meet at WRIST, inside the cuff. */
export const fist = (skin = 0xd99a6c): THREE.BufferGeometry => { const p = new Parts(); hand(p, skin); return p.build(); };
export const sleeve = (cuff: number): THREE.BufferGeometry => { const p = new Parts(); arm(p, cuff); return p.build(); };
export const WRIST = { x: -0.012, z: -0.15 } as const;

function hand(p: Parts, skin: number): void {
  const b = p.plain;
  // Back of the hand and palm, from the wrist to the knuckles. Right is -x.
  b.color(skin);
  const slab = (z: number, x: number, w: number, y: number, h: number): V[] => section(y, z, 0, w, h, 10, 0.8, x);
  loft(b, [slab(-0.175, -0.012, 0.06, 0, 0.066), slab(-0.13, -0.014, 0.058, 0, 0.068), slab(-0.095, -0.017, 0.066, 0, 0.086), slab(-0.062, -0.02, 0.076, 0.001, 0.106), slab(-0.034, -0.03, 0.06, 0.002, 0.113), slab(-0.006, -0.043, 0.036, 0.003, 0.112), slab(0.012, -0.044, 0.024, 0.003, 0.1)], { crease: 0.3 });
  // Four fingers round the grip, each a little shorter than the one above, with a crease of shadow between them.
  const R = 0.042;
  for (let i = 0; i < 4; i++) {
    const y = 0.045 - i * 0.0285, r = [0.0162, 0.0168, 0.0162, 0.0145][i], reach = [-0.75, -0.95, -0.9, -0.7][i];
    const angles = [3.35, 2.75, 2.1, 1.45, 0.8, 0.2, reach];
    b.color(skin, [1.02, 0.97, 1.01, 0.96][i]);
    tube(b, angles.map((g, k): V => [Math.cos(g) * (k === 1 ? R + 0.005 : R), y - k * 0.0008, Math.sin(g) * (k === 1 || k === 4 ? R + 0.004 : R)]), angles.map((_, k) => r * [0.95, 1.12, 1, 1, 1.06, 1, 0.82][k]), 7);
  }
  // Thumb, laid across the fingers.
  b.color(skin, 1.04);
  tube(b, [[-0.012, 0.018, -0.1], [0.01, 0.03, -0.072], [0.033, 0.041, -0.044], [0.053, 0.045, -0.014], [0.0595, 0.038, 0.014], [0.054, 0.029, 0.037], [0.049, 0.026, 0.046]], [0.022, 0.0265, 0.0225, 0.019, 0.0185, 0.0155, 0.007], 7);
}
function arm(p: Parts, cuff: number): void {
  const b = p.plain;
  // Turned-back cuff, its hollow end in shadow, and a sleeve with a few folds.
  const at: V = [-0.012, 0, 0], arm: V = [0, 0, -1];
  b.color(0x20160f); lathe(b, at, arm, [[0.158, 0.053], [0.172, 0.028]].reverse() as [number, number][], 11);
  b.color(cuff, 1.22); lathe(b, at, arm, [[0.158, 0.05], [0.152, 0.057], [0.165, 0.061], [0.225, 0.064], [0.238, 0.0615], [0.236, 0.053]], 11, [0.9, 1.3, 1, 1, 0.6]);
  b.color(cuff); lathe(b, at, arm, [[0.23, 0.052], [0.27, 0.058], [0.295, 0.053], [0.345, 0.061], [0.375, 0.056], [0.45, 0.066], [0.55, 0.07], [0.55, 0]], 11, [0.95, 0.8, 1.05, 0.8, 1.02, 0.96, 0.4], 0.5);
  // Two brass buttons on the outside of the cuff.
  p.metal.color(0xd9a441);
  for (const y of [0.018, -0.018]) p.metal.ball([-0.0735, y, -0.195], 0.005, 0.0095, 0.0095, 7, 4);
}
