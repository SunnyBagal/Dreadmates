import type { Builder, V } from '../build.ts';
import { norm } from './shape.ts';

/** A tapering limb between two points. */
export interface Bone { a: V; b: V; r0: number; r1: number }
/** Bones that belong together: they run into one another over `melt` metres, and into the groups before them over `join`. */
export interface Limb { bones: Bone[]; melt: number; join: number }
type Depth = (x: number, y: number, z: number) => number;

/** How far any point is from the skin over some limbs: below 0 inside. Asked many thousands of times, so the bones are laid out flat. */
export function depthOf(limbs: Limb[]): Depth {
  const n = limbs.reduce((s, l) => s + l.bones.length, 0), f = new Float64Array(n * 9), last = limbs.map((l) => l.bones.length), melt = limbs.map((l) => l.melt), join = limbs.map((l) => l.join), m = limbs.length;
  limbs.flatMap((l) => l.bones).forEach((c, i) => {
    const u = [c.b[0] - c.a[0], c.b[1] - c.a[1], c.b[2] - c.a[2]];
    f.set([...c.a, ...u, 1 / (u[0] ** 2 + u[1] ** 2 + u[2] ** 2 || 1), c.r0, c.r1 - c.r0], i * 9);
  });
  return (x, y, z) => {
    let all = 9, o = 0;
    for (let l = 0; l < m; l++) {
      let d = 9;
      const k = melt[l];
      for (let i = 0; i < last[l]; i++, o += 9) {
        const px = x - f[o], py = y - f[o + 1], pz = z - f[o + 2], ux = f[o + 3], uy = f[o + 4], uz = f[o + 5];
        let t = (px * ux + py * uy + pz * uz) * f[o + 6];
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const qx = px - ux * t, qy = py - uy * t, qz = pz - uz * t, e = Math.sqrt(qx * qx + qy * qy + qz * qz) - f[o + 7] - f[o + 8] * t, h = k - Math.abs(d - e);
        d = (d < e ? d : e) - (h > 0 ? h * h / k * 0.25 : 0);
      }
      const j = join[l], h = j - Math.abs(all - d);
      all = (all < d ? all : d) - (h > 0 ? h * h / j * 0.25 : 0);
    }
    return all;
  };
}

const E = 0.0007;
/** Which way the skin faces near a point, from four samples round it. */
function normal(f: Depth, x: number, y: number, z: number): V {
  const a = f(x + E, y - E, z - E), b = f(x - E, y - E, z + E), c = f(x - E, y + E, z - E), d = f(x + E, y + E, z + E);
  return norm([a - b - c + d, c + d - a - b, b + d - a - c]);
}
/** The point on the skin nearest to one close by, or `lift` above it. */
function onto(f: Depth, [x, y, z]: V, lift: number): V {
  const n = normal(f, x, y, z), d = f(x, y, z) - lift;
  return [x - n[0] * d, y - n[1] * d, z - n[2] * d];
}
/** A nail: a small plate laid on the skin at the end of a finger that points along `way`, on the side that faces `up`. */
export function nail(b: Builder, f: Depth, tip: V, way: V, up: V, r: number): void {
  const d = norm(way), k = up[0] * d[0] + up[1] * d[1] + up[2] * d[2], u = norm([up[0] - d[0] * k, up[1] - d[1] * k, up[2] - d[2] * k]), s: V = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]];
  // Narrow and round where it leaves the finger, square across at the end.
  const rows = [[-0.62, 0.3], [-0.5, 0.52], [-0.05, 0.6], [0.4, 0.55], [0.58, 0.34]].map(([along, wide]) => [-1, -0.4, 0.4, 1].map((q): V => {
    const at = (c: 0 | 1 | 2): number => tip[c] + d[c] * r * along + s[c] * r * wide * q + u[c] * r * 0.85;
    return onto(f, onto(f, [at(0), at(1), at(2)], 0.0006), 0.0006);
  }));
  for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j < 3; j++) { const q = [rows[i][j], rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j]] as const, k = i === 3 ? 1.22 : 1; b.quad(...q, u, q.map((v) => normal(f, v[0], v[1], v[2])) as [V, V, V, V], [k, k, k, k]); }
}

/**
 * One unbroken skin over bones, as a hand has, where tubes would only stand side by side. The space is cut into cells of `cell`
 * metres, each cell the skin passes through gives a corner, and every corner is then moved toward the skin itself, so coarse cells
 * still give a round finger. Creases are darkened by how near other flesh is.
 */
export function flesh(b: Pick<Builder, 'quad'>, limbs: Limb[], d: Depth, cell: number): void {
  const low = [9, 9, 9], high = [-9, -9, -9];
  for (const l of limbs) for (const c of l.bones) for (const [p, r] of [[c.a, c.r0], [c.b, c.r1]] as const) for (let k = 0; k < 3; k++) { low[k] = Math.min(low[k], p[k] - r - cell * 1.5); high[k] = Math.max(high[k], p[k] + r + cell * 1.5); }
  const [nx, ny, nz] = high.map((v, k) => Math.ceil((v - low[k]) / cell) + 1), step = [1, nx, nx * ny], [X, Y, Z] = low;
  // Most of the space is nowhere near the skin. One look at the middle of a block of cells settles that for all of them.
  const f = new Float32Array(nx * ny * nz), B = 4, far = cell * (B - 1) * 0.87 + cell * 1.5;
  for (let K = 0; K < nz; K += B) for (let J = 0; J < ny; J += B) for (let I = 0; I < nx; I += B) {
    const h = (B - 1) / 2, mid = d(X + (I + h) * cell, Y + (J + h) * cell, Z + (K + h) * cell), skip = Math.abs(mid) > far;
    for (let k = K; k < Math.min(nz, K + B); k++) for (let j = J; j < Math.min(ny, J + B); j++) for (let i = I; i < Math.min(nx, I + B); i++) f[i + nx * (j + ny * k)] = skip ? mid : d(X + i * cell, Y + j * cell, Z + k * cell);
  }
  // Corners: the middle of where the skin cuts the twelve edges of a cell, four along each axis.
  const EDGES = Array.from({ length: 12 }, (_, e) => { const axis = e >> 2, o = [0, 0, 0]; o[(axis + 1) % 3] = e & 1; o[(axis + 2) % 3] = (e >> 1) & 1; return { axis, o, at: o[0] + nx * (o[1] + ny * o[2]) }; });
  const corners = new Map<number, { p: V; n: V; shade: number }>();
  for (let k = 0; k + 1 < nz; k++) for (let j = 0; j + 1 < ny; j++) for (let i = 0; i + 1 < nx; i++) {
    const here = i + nx * (j + ny * k), s = [0, 0, 0];
    let n = 0;
    for (const e of EDGES) {
      const p = f[here + e.at], q = f[here + e.at + step[e.axis]];
      if (p < 0 === q < 0) continue;
      n++;
      for (let c = 0; c < 3; c++) s[c] += e.o[c] + (c === e.axis ? p / (p - q) : 0);
    }
    if (!n) continue;
    let x = X + (i + s[0] / n) * cell, y = Y + (j + s[1] / n) * cell, z = Z + (k + s[2] / n) * cell, g = normal(d, x, y, z);
    // No further than a part of a cell: in a deep crease the nearest skin may be the finger next door.
    const off = Math.max(-0.3 * cell, Math.min(0.3 * cell, d(x, y, z)));
    x -= g[0] * off; y -= g[1] * off; z -= g[2] * off; g = normal(d, x, y, z);
    let open = 0;
    for (const r of [0.004, 0.009]) open += Math.min(1, Math.max(0, d(x + g[0] * r, y + g[1] * r, z + g[2] * r) / r)) / 2;
    corners.set(here, { p: [x, y, z], n: g, shade: 0.5 + 0.54 * open });
  }
  // Every edge the skin crosses is the middle of a face between the four cells round it.
  for (let k = 0; k + 1 < nz; k++) for (let j = 0; j + 1 < ny; j++) for (let i = 0; i + 1 < nx; i++) for (let axis = 0; axis < 3; axis++) {
    const here = i + nx * (j + ny * k);
    if (f[here] < 0 === f[here + step[axis]] < 0) continue;
    const u = step[(axis + 1) % 3], w = step[(axis + 2) % 3], c0 = corners.get(here), c1 = corners.get(here - u), c2 = corners.get(here - u - w), c3 = corners.get(here - w);
    if (!c0 || !c1 || !c2 || !c3) continue;
    const out: V = [c0.n[0] + c1.n[0] + c2.n[0] + c3.n[0], c0.n[1] + c1.n[1] + c2.n[1] + c3.n[1], c0.n[2] + c1.n[2] + c2.n[2] + c3.n[2]];
    b.quad(c0.p, c1.p, c2.p, c3.p, out, [c0.n, c1.n, c2.n, c3.n], [c0.shade, c1.shade, c2.shade, c3.shade]);
  }
}
