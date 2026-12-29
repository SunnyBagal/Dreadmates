import type * as THREE from 'three';

/** A ring of sea is cut into this many slices, like a cake, so only the slices in view are drawn. */
export const SLICES = 64;
const SLICE = (Math.PI * 2) / SLICES;
const wrap = (a: number): number => a - Math.round(a / (Math.PI * 2)) * Math.PI * 2;

/** The slices that can be seen: `n` of them from `from` on, going round. */
export interface Fan { from: number; n: number }
export const sliceOf = (x: number, z: number): number => Math.min(SLICES - 1, Math.floor((Math.atan2(x, z) / (Math.PI * 2) + 1) % 1 * SLICES));

/** The horizontal arc a camera sees, as an angle to its middle and how far it reaches to each side. */
export function arcOf(camera: THREE.PerspectiveCamera, out: { mid: number; left: number; right: number }): typeof out {
  const e = camera.matrixWorld.elements, v = Math.tan((camera.fov * Math.PI) / 360) / camera.zoom, h = v * camera.aspect;
  // Looking so steeply up or down that straight up or down is in the picture: every direction is.
  const ux = e[1], uy = e[5], uz = e[9];
  if (Math.abs(uz) > 1e-6 && Math.abs(ux / uz) < h && Math.abs(uy / uz) < v) { out.mid = 0; out.left = out.right = Math.PI; return out; }
  out.mid = Math.atan2(-e[8], -e[10]);
  out.left = out.right = 0;
  for (const x of [h, -h]) for (const y of [v, -v]) {
    const a = wrap(Math.atan2(e[0] * x + e[4] * y - e[8], e[2] * x + e[6] * y - e[10]) - out.mid);
    out.right = Math.max(out.right, a); out.left = Math.max(out.left, -a);
  }
  return out;
}

/**
 * Which slices of a ring show in an arc. The ring's middle is not under the camera: the camera stands at (x, z) from it.
 * `inner` is how near the ring comes to its middle, and `spare` how far (in metres) its corners may stray.
 */
export function fanOf(arc: { mid: number; left: number; right: number }, x: number, z: number, inner: number, spare: number, out: Fan): Fan {
  out.from = 0; out.n = SLICES;
  if (arc.left >= Math.PI) return out;
  const slack = SLICE * 0.6 + spare / Math.max(1, inner - Math.hypot(x, z));
  const seen = (k: number): boolean => {
    const a = k * SLICE, b = a + SLICE, m = a + SLICE / 2;
    // Seen from the camera, a slice lies between its directions far off and its two near corners.
    const na = wrap(Math.atan2(Math.sin(a) * inner - x, Math.cos(a) * inner - z) - m), nb = wrap(Math.atan2(Math.sin(b) * inner - x, Math.cos(b) * inner - z) - m);
    const lo = Math.min(-SLICE / 2, na, nb) - slack, hi = Math.max(SLICE / 2, na, nb) + slack, c = wrap(m - arc.mid);
    for (const turn of [-Math.PI * 2, 0, Math.PI * 2]) if (c + turn + hi > -arc.left && c + turn + lo < arc.right) return true;
    return false;
  };
  const start = Math.floor(((arc.mid / (Math.PI * 2) + 1) % 1) * SLICES);
  let back = 0, on = 0;
  while (on < SLICES - 1 && seen((start + on + 1) % SLICES)) on++;
  while (back + on < SLICES - 1 && seen((start - back - 1 + SLICES) % SLICES)) back++;
  out.from = (start - back + SLICES) % SLICES;
  out.n = back + on + 1;
  return out;
}
