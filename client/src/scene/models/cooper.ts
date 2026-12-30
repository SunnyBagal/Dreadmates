import type * as THREE from 'three';
import type { Builder, V } from '../build.ts';
import { Parts, lathe, tube } from './shape.ts';

const IRON = 0x54565c, ROPE = 0xc9a86a;
/** Staves are counted from +z, as the lathe counts its sides, so hoops and staves turn their corners together. */
const TALL = 0.8, STAVES = 14, FROM = Math.PI / 2;
/** How far out the staves bulge at a height. */
const girth = (y: number): number => 0.306 - 0.052 * ((y - TALL / 2) / (TALL / 2)) ** 2;
const round = (g: number, r: number, y: number): V => [Math.cos(g) * r, y, Math.sin(g) * r];

/** Staves with a dark line between them, each its own shade, as a cask has. */
function staves(b: Builder, n: number, heights: number[], r: (y: number) => number, hex: number, gap: number, seam: number): void {
  for (let i = 0; i < n; i++) {
    const a0 = FROM + (i / n) * Math.PI * 2, a1 = FROM + ((i + 1) / n) * Math.PI * 2, mid = (a0 + a1) / 2, out = round(mid, 1, 0), k = [1, 0.86, 1.08, 0.93, 1.03, 0.82, 0.97][(i * 3) % 7];
    for (let j = 0; j + 1 < heights.length; j++) {
      const y0 = heights[j], y1 = heights[j + 1], w = gap;
      b.color(hex, k); b.quad(round(a0 + w, r(y0), y0), round(a1 - w, r(y0), y0), round(a1 - w, r(y1), y1), round(a0 + w, r(y1), y1), out);
      b.color(seam); b.quad(round(a1 - w, r(y0), y0), round(a1 + w, r(y0), y0), round(a1 + w, r(y1), y1), round(a1 - w, r(y1), y1), round(a1, 1, 0));
    }
  }
}
/** A hoop standing a few millimetres proud, its edges worn bright. */
function hoop(b: Builder, y: number, h: number, r: (y: number) => number, hex: number, n: number, proud = 0.008): void {
  b.color(hex);
  lathe(b, [0, y - h / 2, 0], [0, 1, 0], [[-0.004, r(y - h / 2) - 0.006], [0, r(y - h / 2) + proud], [h, r(y + h / 2) + proud], [h + 0.004, r(y + h / 2) - 0.006]], n, [1.4, 1, 1.4]);
}
/** The end of a cask: the staves' cut tops, a step down, and a head of three boards. */
function head(b: Builder, y: number, up: number, hex: number): void {
  const r = girth(y), rim = r - 0.032, floor = y - up * 0.028, n = STAVES;
  b.color(hex, 1.3); b.disc([0, y, 0], [0, up, 0], rim, r, n);
  b.color(hex, 0.5);
  for (let i = 0; i < n; i++) { const a0 = FROM + (i / n) * Math.PI * 2, a1 = FROM + ((i + 1) / n) * Math.PI * 2, m = round((a0 + a1) / 2, -1, 0); b.quad(round(a0, rim, y), round(a1, rim, y), round(a1, rim, floor - up * 0.004), round(a0, rim, floor - up * 0.004), m); }
  b.color(hex, 0.7); b.disc([0, floor - up * 0.002, 0], [0, up, 0], 0, rim, n);
  const cut = (x: number) => Math.sqrt(Math.max(0, rim * rim - x * x)), edges = [-rim, -rim * 0.72, -rim * 0.34, 0.004, rim * 0.36, rim * 0.72, rim];
  for (let i = 0; i + 1 < edges.length; i++) { const x0 = edges[i], x1 = edges[i + 1]; b.color(hex, [0.78, 0.78, 0.94, 0.84, 0.72, 0.72][i]); b.quad([x0, floor, -cut(x0)], [x1, floor, -cut(x1)], [x1, floor, cut(x1)], [x0, floor, cut(x0)], [0, up, 0]); }
}

/** A barrel of goods, 0.62 across and 0.8 tall, standing on y = 0. */
export function barrel(): THREE.BufferGeometry {
  const p = new Parts(), hex = 0x96623a;
  // The joins in the grain hide under the middle hoops.
  staves(p.wood, STAVES, [0, 0.235, 0.565, TALL], girth, hex, 0.014, 0x2c1a10);
  head(p.wood, TALL, 1, hex); head(p.wood, 0, -1, hex);
  for (const [y, h] of [[0.055, 0.05], [0.235, 0.042], [0.565, 0.042], [0.745, 0.05]]) {
    hoop(p.metal, y, h, girth, IRON, STAVES);
    p.metal.color(IRON, 1.6); const g = y * 7; for (const d of [-0.05, 0.05]) p.metal.ball(round(g + d, girth(y) + 0.007, y), 0.009, 0.009, 0.009, 5, 3);
  }
  // Bung in its side.
  p.wood.color(0xc99a62); const o = round(Math.PI / 2 + 0.22, girth(0.4) - 0.01, 0.4), e = round(Math.PI / 2 + 0.22, girth(0.4) + 0.016, 0.4); p.wood.bar(o, e, 0.03, 0.024, 8);
  return p.build();
}

/** The same size, but nobody should mistake it: tarred black staves, red bands, a skull on both sides, a fuse. */
export function powderKeg(): THREE.BufferGeometry {
  const p = new Parts(), tar = 0x3b2c26, red = 0xc5281c, bone = 0xf3e6c8, dark = 0x1a1210;
  staves(p.wood, STAVES, [0, 0.16, 0.4, 0.64, TALL], girth, tar, 0.014, 0x120c0a);
  head(p.wood, TALL, 1, tar); head(p.wood, 0, -1, tar);
  for (const [y, h] of [[0.055, 0.06], [0.175, 0.05], [0.625, 0.05], [0.745, 0.06]]) hoop(p.plain, y, h, girth, red, STAVES, 0.01);
  const b = p.plain;
  for (const face of [0, Math.PI]) {
    // Paint wraps round the cask: `u` runs along its side and `v` up it.
    const on = (u: number, v: number, lift: number): V => round(face - u / 0.3, girth(v) + lift, v), out = round(face, 1, 0);
    const blob = (u: number, v: number, ru: number, rv: number, lift: number, n: number, turn = 0) => { for (let i = 0; i < n; i++) { const at = (k: number) => { const g = (k / n) * Math.PI * 2 + turn; return on(u + Math.cos(g) * ru, v + Math.sin(g) * rv, lift); }; b.quad(on(u, v, lift), at(i), at(i + 1), on(u, v, lift), out); } };
    const patch = (pts: [number, number][], lift: number) => b.quad(on(...pts[0], lift), on(...pts[1], lift), on(...pts[2], lift), on(...pts[3], lift), out);
    // Bones first, behind. Each is cut in three so it follows the curve.
    b.color(bone, 0.8);
    for (const s of [1, -1]) {
      const line = (t: number): [number, number] => [s * t * 0.165, 0.4 + t * 0.105 - 0.012], w = 0.013;
      for (const [t0, t1] of [[-1, -0.33], [-0.33, 0.33], [0.33, 1]]) { const [a, c] = line(t0), [d, e] = line(t1); patch([[a, c - w], [d, e - w], [d, e + w], [a, c + w]], 0.007 + s * 0.0008); }
      for (const t of [-1, 1]) { const [u, v] = line(t); blob(u + s * t * 0.004, v + 0.014, 0.019, 0.018, 0.008, 6); blob(u + s * t * 0.012, v - 0.012, 0.019, 0.018, 0.0085, 6); }
    }
    // Skull: a broad crown, cheeks, a square jaw, and a crooked grin.
    b.color(bone); blob(0, 0.437, 0.092, 0.083, 0.012, 14); patch([[-0.066, 0.4], [0.066, 0.4], [0.05, 0.352], [-0.05, 0.352]], 0.0122); patch([[-0.05, 0.353], [0.05, 0.353], [0.043, 0.308], [-0.043, 0.308]], 0.0122);
    b.color(dark); blob(-0.037, 0.427, 0.026, 0.029, 0.016, 8, 0.3); blob(0.039, 0.425, 0.028, 0.026, 0.016, 8, 0.1); patch([[0, 0.402], [0.013, 0.376], [0, 0.382], [-0.013, 0.376]], 0.016);
    patch([[-0.044, 0.349], [0.046, 0.355], [0.046, 0.349], [-0.044, 0.343]], 0.0155); for (const u of [-0.024, 0, 0.024]) patch([[u - 0.003, 0.366], [u + 0.003, 0.366], [u + 0.003, 0.318], [u - 0.003, 0.318]], 0.0155);
    b.color(red); for (const u of [-0.036, 0.04]) blob(u, 0.424, 0.008, 0.009, 0.0185, 6);
  }
  // Fuse: a tarred plug in the lid, then cord that curls up and out over the rim, its end singed.
  const top = TALL - 0.028;
  p.wood.color(0x6b4428); lathe(p.wood, [0.06, top, 0], [0, 1, 0], [[0, 0.052], [0.022, 0.046], [0.022, 0]], 9, [1, 1.3]);
  b.color(ROPE, 1.1);
  tube(b, [[0.06, top + 0.015, 0], [0.058, top + 0.07, 0.006], [0.09, top + 0.1, 0.03], [0.135, top + 0.085, 0.025], [0.165, top + 0.085, -0.012], [0.19, top + 0.115, -0.03]], [0.011, 0.01, 0.01, 0.01, 0.01, 0.0095], 6);
  b.color(0x2a1d16); tube(b, [[0.187, top + 0.112, -0.028], [0.202, top + 0.134, -0.036]], [0.0112, 0.0095], 6);
  b.color(0xff8a2a); tube(b, [[0.202, top + 0.134, -0.036], [0.209, top + 0.146, -0.039]], [0.0085, 0.003], 6);
  return p.build();
}

const LIP = -0.26, BASE = -0.58, WATER = -0.32;
const pail = (y: number): number => 0.128 + ((y - BASE) / (LIP - BASE)) * 0.036;
/** Its bare measurements: heights of base and lip below the handle, and how wide it is at each. */
export const PAIL = { base: BASE, lip: LIP, low: pail(BASE), high: pail(LIP) } as const;

/** Wooden bucket with a rope handle, 0.34 across. The origin is the top of the handle, the bucket hangs below. */
export function bucket(): THREE.BufferGeometry {
  const p = new Parts(), n = 12, wood = 0xa8733f, thick = 0.018;
  staves(p.wood, n, [BASE, LIP], pail, wood, 0.02, 0x3a2415);
  const b = p.wood;
  b.color(wood, 1.35); b.disc([0, LIP, 0], [0, 1, 0], pail(LIP) - thick, pail(LIP), n);
  // Inside: damp and darker toward the bottom.
  const damp: [number, number, number, number] = [0.5, 0.5, 1, 1];
  b.color(wood, 0.62);
  for (let i = 0; i < n; i++) { const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2, y = BASE + 0.03, r0 = pail(y) - thick, r1 = pail(LIP) - thick; b.quad(round(a0, r0, y), round(a1, r0, y), round(a1, r1, LIP), round(a0, r1, LIP), round((a0 + a1) / 2, -1, 0), undefined, damp); }
  b.color(wood, 0.36); b.disc([0, BASE + 0.03, 0], [0, 1, 0], 0, pail(BASE + 0.03) - thick, n); b.color(wood, 0.6); b.disc([0, BASE + 0.008, 0], [0, -1, 0], 0, pail(BASE), n);
  hoop(p.metal, BASE + 0.05, 0.026, pail, IRON, n, 0.005); hoop(p.metal, LIP - 0.055, 0.028, pail, IRON, n, 0.005);
  // Two iron ears, and rope knotted through them.
  for (const s of [1, -1]) {
    p.metal.color(IRON, 1.15); p.metal.boxAt(0.009, 0.085, 0.042, s * (pail(LIP) + 0.005), LIP - 0.012, 0, 0, 0.003);
    p.plain.color(ROPE, 0.95); p.plain.ball([s * (pail(LIP) + 0.001), LIP + 0.012, 0], 0.0185, 0.0175, 0.0175, 7, 5);
  }
  const arc = Array.from({ length: 13 }, (_, i): V => { const t = i / 12 * 2 - 1; return [t * pail(LIP), -0.012 - (LIP + 0.012) * -1 * Math.abs(t) ** 2.4, 0]; });
  p.plain.color(ROPE); tube(p.plain, arc, 0.0095, 6, false, (i) => (i % 2 ? 0.82 : 1.1));
  // Turned wooden grip where the hand goes.
  b.color(0xc08a52); lathe(b, [-0.055, -0.0155, 0], [1, 0, 0], [[0, 0], [0, 0.012], [0.004, 0.0165], [0.03, 0.0145], [0.055, 0.0175], [0.08, 0.0145], [0.106, 0.0165], [0.11, 0.012], [0.11, 0]], 8, [0.6, 0.8, 1, 1.05, 1.05, 1, 0.8]);
  return p.build();
}

/** The water in a full bucket: a disc at the right height, to be drawn with it. */
export function bucketWater(): THREE.BufferGeometry {
  const p = new Parts(), b = p.plain, r = pail(WATER) - 0.016;
  b.color(0x1c7d95); b.disc([0, WATER, 0], [0, 1, 0], 0, r * 0.55, 12); b.color(0x2a97a8); b.disc([0, WATER, 0], [0, 1, 0], r * 0.55, r * 0.86, 12);
  // A pale line where it meets the wood.
  b.color(0x8fd3d3); b.spin([0, WATER, 0], [0, 1, 0], [[0, r * 0.86], [0.002, r]], 12);
  return p.build();
}
