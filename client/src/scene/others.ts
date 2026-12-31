import { B, type Look } from './bones.ts';
import type { V } from './build.ts';
import { mix, ring, step, type Clay } from './clay.ts';
import { arc, arm, boot, edge, face, hands, leg, mouth, skirt } from './five.ts';

/** Gale, Silk, Saffron, Juno and Marlow, sculpted whole like the first five. */

/** Cloth round the body with a gap of `gap` radians either side of the front, `n` strips wide. */
const open = (n: number, y: number, rx: number, rz: number, gap: number, lift: (i: number) => number = () => 0): V[] => arc(n, (t) => { const g = Math.PI / 2 + gap + (Math.PI * 2 - gap * 2) * t; return [Math.cos(g) * rx, y + lift(Math.round(t * n)), Math.sin(g) * rz]; });
/** A band with thickness, round the body or a limb: a belt, a cuff, a ring of iron. */
const band = (c: Clay, o: V, rx: number, rz: number, high: number, n = 14, thick = 0.018): void => c.loft([ring([o[0], o[1] + high / 2, o[2]], rx - thick, rz - thick, n), ring([o[0], o[1] + high / 2 - 0.004, o[2]], rx, rz, n), ring([o[0], o[1] - high / 2 + 0.004, o[2]], rx, rz, n), ring([o[0], o[1] - high / 2, o[2]], rx - thick, rz - thick, n)]);
const buckle = (c: Clay, y: number, z: number, hex: number, dark: number, w = 0.11): void => { c.color(hex); c.shine = 1; c.box([0, y, z], w, w * 0.86, 0.026); c.shine = 0; c.color(dark); c.box([0, y, z + 0.009], w * 0.52, w * 0.42, 0.02); };
const strands = (_: number, i: number): number => (i % 2 ? 1.14 : 0.84);

/**
 * Gale, the Navigator. Lightning struck her on the masthead, and she kept it. Tall as a mast and never still: white hair and a storm cloak
 * blown out to one side by a wind nobody else feels, and the star of a great brass compass standing behind her head.
 */
function gale(c: Clay, K: Look): void {
  const navy = K.coat, brass = 0xe0a63c, dark = 0x121a2c, bolt = 0x8fe4ff, N = 16;
  c.both((s) => { c.color(K.legs); leg(c, s, [0.115, 0.095, 0.085]); boot(c, s, 0x1d1a20, 0.42, { r: 0.096, toe: 0.012 }); c.on = s > 0 ? B.footL : B.footR; c.color(brass); c.shine = 0.8; c.loft([ring([s * 0.13, 0.43, 0], 0.112, 0.112, 10), ring([s * 0.13, 0.425, 0], 0.125, 0.125, 10), ring([s * 0.13, 0.35, 0.0], 0.121, 0.121, 10, { lift: (g) => Math.max(0, Math.sin(g)) * -0.09 }), ring([s * 0.13, 0.345, 0], 0.108, 0.108, 10, { lift: (g) => Math.max(0, Math.sin(g)) * -0.09 })]); c.shine = 0; });
  // A long coat buttoned to one side, square in the shoulder and narrow in the waist.
  c.on = B.torso; c.color(navy); c.loft([ring([0, 1.23, -0.005], 0.15, 0.13, N), ring([0, 1.19, 0], 0.26, 0.17, N), ring([0, 1.1, 0.004], 0.28, 0.212, N), ring([0, 1.0, 0.008], 0.262, 0.218, N), ring([0, 0.86, 0.002], 0.208, 0.176, N), ring([0, 0.75, 0], 0.224, 0.19, N)], { shade: (r) => (r === 4 ? 0.85 : 1) });
  const breast = (x: number, y: number): V => [x, y, 0.004 + step(0.8, 1.02, y) * 0.022 + 0.194 * Math.sqrt(Math.max(0.05, 1 - (x / 0.262) ** 2))];
  c.color(navy, 1.5); c.loft([[breast(-0.12, 1.17), breast(-0.02, 1.185), breast(0.13, 1.17)], [breast(-0.15, 1.06), breast(-0.01, 1.06), breast(0.15, 1.06)], [breast(-0.09, 0.9), breast(0, 0.9), breast(0.09, 0.9)], [breast(-0.07, 0.8), breast(0, 0.8), breast(0.07, 0.8)]].map((r) => r.map(([x, y, z]): V => [x, y, z + 0.012])), { open: true, lining: dark });
  edge(c, [breast(-0.12, 1.17), breast(-0.15, 1.06), breast(-0.09, 0.9), breast(-0.07, 0.8)].map(([x, y, z]): V => [x, y, z + 0.014]), brass); edge(c, [breast(0.13, 1.17), breast(0.15, 1.06), breast(0.09, 0.9), breast(0.07, 0.8)].map(([x, y, z]): V => [x, y, z + 0.014]), brass);
  c.color(brass); c.shine = 1; for (const [y, x] of [[1.12, 0.1], [1.03, 0.1], [0.94, 0.075], [0.86, 0.055]]) c.both((s) => { const [a, b, z] = breast(s * x, y); c.ball([a, b, z + 0.016], 0.018, 0.018, 0.012, 6, 3); }); c.shine = 0;
  c.color(dark); band(c, [0, 0.785, 0], 0.236, 0.202, 0.07); buckle(c, 0.785, 0.204, brass, dark, 0.09);
  // Its skirts, parted before, with a line of light along the hem where the storm has not quite left it.
  c.on = skirt(0.35); c.sway = (p) => step(0.6, 0.2, p[1]) * 0.025; const S = 14, jag = (i: number): number => [0, 0.05, 0.015, 0.075, 0.02, 0.04, 0][i % 7], tail = [open(S, 0.77, 0.225, 0.192, 0.35), open(S, 0.55, 0.285, 0.27, 0.45), open(S, 0.33, 0.35, 0.36, 0.6, jag), open(S, 0.24, 0.372, 0.395, 0.68, jag)];
  c.color(navy, 0.9); c.loft(tail, { open: true, lining: 0x5f8fb8, shade: (_, i) => (i % 2 ? 1.18 : 0.82) }); c.sway = 0;
  // The collar, high as the ears, and shoulders plated like the scales of a fish.
  c.on = B.torso; c.color(navy, 1.2); { const C = 10, rows = [open(C, 1.18, 0.165, 0.145, 0.7), open(C, 1.27, 0.205, 0.175, 0.85), open(C, 1.375, 0.272, 0.232, 1.05, (i) => Math.abs(i - 5) * -0.012 + 0.03)]; c.loft(rows, { open: true, lining: 0x5f8fb8 }); edge(c, rows[2], brass, 0.01); }
  c.both((s) => { c.on = (p) => [[B.torso, 0.35], [s > 0 ? B.armL : B.armR, 0.65 + p[1] * 0]]; for (let k = 0; k < 3; k++) { c.color(brass, 1 - k * 0.12); c.shine = 1; c.ball([s * (0.29 + k * 0.038), 1.185 - k * 0.05, 0], 0.125 - k * 0.004, 0.075, 0.14 - k * 0.006, 10, 3, { to: 0.5, caps: [false, true] }); } c.shine = 0; });
  // Sleeves with deep cuffs, and a coil of copper round the forearm that the lightning runs down.
  c.both((s) => { c.color(navy, 0.95); arm(c, s, [0.108, 0.088, 0.08, 0.066]); c.on = s > 0 ? B.handL : B.handR; c.color(dark); band(c, [s * 0.372, 0.75, 0], 0.1, 0.1, 0.12, 10); c.shine = 1; for (let k = 0; k < 3; k++) { c.color(k === 1 ? bolt : 0xc77b3e); c.glow = k === 1 ? 0.8 : 0; band(c, [s * 0.372, 0.79 - k * 0.04, 0], 0.107, 0.107, 0.016, 10, 0.01); } c.glow = 0; c.shine = 0; });
  hands(c, 0x20222e);
  // The cloak: from both shoulders, and away to her left on the wind.
  { const n = 12, row = (y: number, x0: number, x1: number, deep: number, i0 = 0): V[] => arc(n, (t) => [mix(x0, x1, t), y + i0 * [0, 0.07, 0.02, 0.1, 0.03, 0.06, 0.0][Math.round(t * n) % 7] + step(0.6, 1, t) * (1.2 - y) * 0.42, -0.17 - deep * Math.sin(Math.PI * mix(0.12, 0.8, t)) - (Math.round(t * n) % 2) * deep * 0.1]), rows = [row(1.18, -0.25, 0.27, 0.05), row(0.95, -0.3, 0.42, 0.16), row(0.65, -0.36, 0.68, 0.27), row(0.36, -0.42, 0.93, 0.35, 0.5), row(0.18, -0.46, 1.06, 0.39, 1)];
    c.on = (p) => { const k = step(1.0, 0.5, p[1]) * 0.6; return [[B.torso, 1 - k], [B.hips, k]]; }; c.sway = (p) => step(1.0, 0.3, p[1]) * 0.05 + step(0.4, 1.0, p[0]) * 0.05; c.color(navy, 0.8); c.loft(rows, { open: true, lining: 0x4f86b5, shade: (_, i) => (i % 2 ? 1.25 : 0.75) });
    c.color(bolt); c.glow = 0.9; for (const [col, from] of [[10, 1], [6, 2]] as const) c.tube(rows.slice(from).map((r, k): V => { const [x, y, z] = r[col + (k % 2 ? 1 : 0)]; return [x, y, z - 0.012]; }), rows.slice(from).map((_, k) => (k ? 0.009 : 0.002)), 4); c.tube(rows[4].map(([x, y, z]): V => [x, y + 0.004, z]), rows[4].map(() => 0.0075), 4); c.glow = 0; c.sway = 0; }
  // The star of the compass: a ring, eight points, and a needle of light that has found its north.
  c.on = B.torso; const at: V = [0, 1.44, -0.33]; c.shine = 1; c.color(brass); { const o: V[] = arc(20, (t) => [at[0] + Math.cos(t * 6.283) * 0.4, at[1] + Math.sin(t * 6.283) * 0.4, at[2]]); c.tube(o, o.map(() => [0.034, 0.02]), 5, { caps: [false, false], up: [0, 0, 1] }); }
  for (let i = 0; i < 8; i++) { const g = i * Math.PI / 4 + Math.PI / 2, u = Math.cos(g), v = Math.sin(g), long = i % 2 ? 0.52 : i === 4 ? 0.44 : 0.64, w = i % 2 ? 0.032 : 0.052, p = (r: number, k: number, z: number): V => [at[0] + u * r - v * k, at[1] + v * r + u * k, at[2] + z]; for (const [e, tone] of [[1, 1.12], [-1, 0.7]] as const) { c.color(i % 2 ? 0xc98a3a : brass, tone); c.loft([[p(0.33, 0, 0.022), p(0.36, e * w, 0), p(0.33, 0, -0.022)], [p(long, 0, 0.002), p(long, e * 0.001, 0), p(long, 0, -0.002)]]); } }
  c.color(0x7f8ea0); c.tube([[at[0], at[1] - 0.42, at[2]], [0, 0.95, -0.24]], [0.028, 0.034], 6); c.shine = 0;
  // A long hard face, burnt brown and pale of eye, and the mark the lightning left from brow to jaw.
  const on = face(c, { skin: K.skin, jaw: 0.9, long: 1.06, iris: 0x8fe4ff, lid: 0.62, slant: 0.4, eye: 0.049, brow: [1.484, 1.536], browHex: 0xe9eef2, browThick: 0.017, nose: [0.024, 0.014], paint: (p) => 1 - 0.14 * step(0.1, 0.16, Math.abs(p[0])) * step(1.41, 1.36, p[1]) * step(1.26, 1.32, p[1]) });
  mouth(c, on, -0.066, 0.066, (t) => 1.286 + (t - 0.5) * 0.012, (t) => 1.279 + (t - 0.5) * 0.012, 0, 0x743730); c.color(0x743730); c.tube([on(-0.062, 1.281, 0.002), on(-0.02, 1.293, 0.006), on(0.02, 1.294, 0.006), on(0.062, 1.292, 0.002)], [0.001, 0.006, 0.006, 0.001], 5);
  c.color(0xc8f3ff); c.glow = 1; for (const path of [[[0.13, 1.58], [0.118, 1.53], [0.142, 1.5], [0.15, 1.4], [0.12, 1.36], [0.135, 1.31], [0.1, 1.26]], [[0.12, 1.36], [0.075, 1.345], [0.065, 1.325]], [[0.15, 1.4], [0.185, 1.385], [0.19, 1.35]]]) c.tube(path.map(([x, y]) => on(x, y, 0.002)), path.map((_, i) => (i === path.length - 1 ? 0.001 : 0.005)), 4); c.glow = 0;
  // Hair as white as spray, torn up and away over her left shoulder.
  c.color(K.hair); c.loft([ring([0, 1.7, -0.03], 0.02, 0.02, 14), ring([0, 1.675, -0.03], 0.14, 0.14, 14), ring([0, 1.6, -0.03], 0.215, 0.215, 14), ring([0, 1.5, -0.05], 0.248, 0.222, 14, { lift: (g) => Math.max(0, Math.sin(g)) * 0.09 }), ring([0, 1.36, -0.065], 0.24, 0.2, 14, { lift: (g) => Math.max(0, Math.sin(g)) * 0.24 })], { shade: strands });
  const lock = (a: V, to: V, w: number, curl: number): void => { const p = arc(5, (t): V => [mix(a[0], to[0], t), mix(a[1], to[1], t) + Math.sin(t * Math.PI) * curl, mix(a[2], to[2], t)]); c.sway = (q) => step(a[0], to[0], q[0]) * 0.06; c.tube(p, p.map((_, i) => { const k = w * [0.8, 1.1, 1, 0.75, 0.42, 0.02][i]; return [k, k * 0.62]; }), 6, { shade: strands, up: [0, 0, 1] }); c.sway = 0; };
  c.color(K.hair); for (const [a, b, w, k] of [[[-0.1, 1.62, 0.06], [0.52, 1.92, -0.12], 0.085, 0.1], [[0.05, 1.63, -0.06], [0.74, 1.76, -0.22], 0.1, 0.09], [[0.14, 1.54, -0.06], [0.82, 1.55, -0.2], 0.095, 0.07], [[0.15, 1.44, -0.1], [0.72, 1.33, -0.24], 0.09, 0.07], [[0.1, 1.34, -0.15], [0.56, 1.13, -0.3], 0.08, 0.05], [[0.12, 1.62, 0.12], [0.44, 1.74, 0.1], 0.05, 0.05]] as [V, V, number, number][]) lock(a, b, w, k);
  c.color(bolt); c.glow = 0.55; lock([0.1, 1.61, 0.03], [0.68, 1.86, -0.1], 0.03, 0.12); c.glow = 0;
  c.color(brass); c.shine = 1; c.tube(arc(12, (t) => [Math.cos(t * Math.PI) * 0.232, 1.585 - Math.sin(t * Math.PI) * 0.012, Math.sin(t * Math.PI) * 0.205 - 0.012]), Array(13).fill([0.014, 0.008]), 4, { up: [0, 1, 0] }); c.color(bolt); c.glow = 0.9; c.loft([[[0, 1.62, 0.2], [0, 1.62, 0.2], [0, 1.62, 0.2]], [[-0.02, 1.58, 0.2], [0, 1.58, 0.222], [0.02, 1.58, 0.2]], [[0, 1.535, 0.212], [0, 1.535, 0.212], [0, 1.535, 0.212]]], { open: true }); c.glow = 0; c.shine = 0;
}




export const OTHERS: Record<number, (c: Clay, K: Look) => void> = { 8: gale };
