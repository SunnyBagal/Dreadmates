import { describe, expect, it } from 'vitest';
import { rng } from '@dreadmates/shared';
import { SLICES, arcOf, fanOf, sliceOf } from '../../client/src/scene/fan.ts';

/** A camera's world matrix, from which way it looks and how it leans. Column by column, as Three.js keeps it. */
function look(yaw: number, pitch: number, roll: number): number[] {
  const [cy, sy, cp, sp, cr, sr] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch), Math.cos(roll), Math.sin(roll)];
  const back = [-sy * cp, -sp, -cy * cp], right0 = [-cy, 0, sy], up0 = [-sy * sp, cp, -cy * sp];
  const x = right0.map((v, i) => v * cr + up0[i] * sr), y = up0.map((v, i) => v * cr - right0[i] * sr);
  return [...x, 0, ...y, 0, ...back, 0, 0, 0, 0, 1];
}

describe('the slices of sea that are drawn', () => {
  it('never leave out anything in the picture, and leave out most of what is not', () => {
    const r = rng(4);
    let drawn = 0, level = 0;
    for (let n = 0; n < 400; n++) {
      const pitch = n % 2 ? (r() - 0.5) * 0.3 : (r() - 0.5) * 3, e = look(r() * 6.283, pitch, (r() - 0.5) * 0.6), fov = 50 + r() * 45, aspect = 1 + r() * 1.4;
      const camera = { matrixWorld: { elements: e }, fov, aspect, zoom: 1 }, cx = (r() - 0.5) * 19.2, cz = (r() - 0.5) * 19.2, high = r() * 20;
      const f = fanOf(arcOf(camera as never, { mid: 0, left: 0, right: 0 }), cx, cz, 28.8, 5, { from: 0, n: 0 });
      if (n % 2) { drawn += f.n; level++; }
      const v = Math.tan((fov * Math.PI) / 360), h = v * aspect;
      for (let i = 0; i < 1500; i++) {
        const g = r() * 6.283, far = 28.8 + r() ** 3 * 1500, x = Math.sin(g) * far, z = Math.cos(g) * far;
        const dx = x + (r() - 0.5) * 6 - cx, dz = z + (r() - 0.5) * 6 - cz, dy = (r() - 0.5) * 8 - high;
        const px = dx * e[0] + dy * e[1] + dz * e[2], py = dx * e[4] + dy * e[5] + dz * e[6], pz = -(dx * e[8] + dy * e[9] + dz * e[10]);
        if (pz <= 0.1 || Math.abs(px) > pz * h || Math.abs(py) > pz * v) continue;
        const k = (sliceOf(x, z) - f.from + SLICES) % SLICES;
        expect(k, `camera ${n}, point ${x.toFixed(1)}, ${z.toFixed(1)}`).toBeLessThan(f.n);
      }
    }
    expect(drawn / level / SLICES).toBeLessThan(0.55);
  });
});
