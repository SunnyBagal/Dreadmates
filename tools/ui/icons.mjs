// What each small picture shows, built from simple solids. `lines` says how the engraver's strokes run over a part.
import { clamp, mix, noise, step } from './grain.mjs';

const len = Math.hypot, cos = Math.cos, sin = Math.sin, smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const ell = (x, y, z, a, b, c) => { const k = len(x / a, y / b, z / c), q = len(x / (a * a), y / (b * b), z / (c * c)); return (k * (k - 1)) / Math.max(q, 1e-4); };
const box = (x, y, z, a, b, c, r = 0.03) => { const i = Math.abs(x) - a + r, j = Math.abs(y) - b + r, k = Math.abs(z) - c + r; return len(Math.max(i, 0), Math.max(j, 0), Math.max(k, 0)) + Math.min(Math.max(i, j, k), 0) - r; };
const cap = (x, y, z, [a, b, c], [d, e, f], r, r2 = r) => { const p = x - a, q = y - b, s = z - c, u = d - a, v = e - b, w = f - c, t = clamp((p * u + q * v + s * w) / (u * u + v * v + w * w)); return len(p - u * t, q - v * t, s - w * t) - mix(r, r2, t); };
const drum = (x, y, z, r, h, e = 0.02) => { const a = len(x, z) - r + e, b = Math.abs(y) - h + e; return Math.min(Math.max(a, b), 0) + len(Math.max(a, 0), Math.max(b, 0)) - e; };
const ring = (x, y, z, R, r) => len(len(x, y) - R, z) - r;
/** The same shape moved to (x, y, z), leaned over by `a` across the picture, then tipped toward us by `b`, then spun by `c`. */
const put = (f, x = 0, y = 0, z = 0, a = 0, b = 0, c = 0) => { const A = cos(a), a1 = sin(a), B = cos(b), b1 = sin(b), C = cos(c), c1 = sin(c); return (X, Y, Z) => { X -= x; Y -= y; Z -= z; const p = X * A + Y * a1, q = -X * a1 + Y * A, r = q * B + Z * b1, s = -q * b1 + Z * B; return f(p * C + s * c1, r, -p * c1 + s * C); }; };
/** Moves a whole picture at once. */
const pose = (parts, ...m) => parts.map((p) => ({ ...p, d: put(p.d, ...m), lines: p.lines && put(p.lines, ...m), mark: p.mark && put(p.mark, ...m), tint: p.tint && put(p.tint, ...m) }));

const WOOD = [0.72, 0.44, 0.2], DARK = [0.45, 0.26, 0.13], IRON = [0.42, 0.45, 0.47], STEEL = [0.66, 0.73, 0.76], GOLD = [0.94, 0.66, 0.15], LEAF = [0.32, 0.55, 0.2], RED = [0.75, 0.16, 0.1], ROPE = [0.82, 0.65, 0.36], SEA = [0.2, 0.55, 0.62], BONE = [0.9, 0.82, 0.62];
const up = (n) => (x, y) => y * n, along = (n) => (x, y, z) => (y + z * 0.2) * n;

function cask(paint, hoop, extra = []) {
  const r = (y) => 0.66 - 0.17 * y * y;
  return pose([
    { d: (x, y, z) => { const w = r(y), a = Math.atan2(x, z), g = 0.012 * step(0.9, 1, Math.abs(sin(a * 7))); return Math.max(len(x, z) - w + g, Math.abs(y) - 0.86) * 0.85; }, col: paint, lines: (x, y, z) => Math.atan2(x, z) * 4.4, mark: (x, y, z) => (Math.abs(y) < 0.855 ? step(0.985, 0.998, Math.abs(cos(Math.atan2(x, z) * 7))) * 0.8 : 0) },
    { d: (x, y, z) => Math.max(Math.abs(len(x, z) - r(0.86) + 0.03) - 0.045, Math.abs(y - 0.88) - 0.05) * 0.9, col: paint, lines: up(8) },
    ...[-0.72, -0.34, 0.34, 0.72].map((h) => ({ d: (x, y, z) => Math.max(Math.abs(len(x, z) - r(y) - 0.012) - 0.03, Math.abs(y - h) - 0.07) * 0.85, col: hoop, lines: (x, y) => y * 14, dark: 0.12 })),
    ...extra,
  ], 0, 0, 0, 0.16, 0.42);
}
const coin = (x, y, z) => Math.max(drum(x, y, z, 0.46, 0.055, 0.02), -(drum(x, y - 0.075, z, 0.37, 0.04, 0.01)));
const board = (L, w, t) => (x, y, z) => box(x, y, z, L, w, t, 0.02) + 0.02 * step(0.05, 0, Math.abs(noise(x * 3, 1, 4) - 0.5));
const wood = (n = 13) => (x, y, z) => (y + 0.05 * sin(x * 5) + z * 0.6) * n;
const nail = (x, y, z) => ({ d: (a, b, c) => ell(a - x, b - y, c - z, 0.055, 0.055, 0.04), col: IRON, dark: 0.35 });
/** A cutlass, point up. */
function cutlass() {
  const bend = (y) => 0.1 * y * y;
  return [
    { d: (x, y, z) => { const b = x - bend(y) + 0.08, w = 0.125 + 0.05 * step(0.2, 0.7, y) - 0.2 * step(0.72, 1.12, y); return Math.max(Math.abs(b) - w, Math.abs(z) + 0.3 * Math.max(b, 0) - 0.05, -y - 0.52, y - 1.12) * 0.8; }, col: STEEL, lines: (x, y) => (x - bend(y)) * 15 + 0.2 },
    { d: (x, y, z) => smin(box(x + 0.03, y + 0.54, z, 0.24, 0.045, 0.12, 0.04), Math.max(len(len((x - 0.12) * 1, (y + 0.78) * 0.85) - 0.24, z * 0.6) - 0.05, -x + 0.06), 0.05), col: GOLD, lines: along(14) },
    { d: (x, y, z) => cap(x, y, z, [-0.03, -0.58, 0], [-0.03, -1.0, 0], 0.075 + 0.01 * sin(y * 60)), col: DARK, lines: up(16) },
    { d: (x, y, z) => len(x + 0.03, y + 1.06, z) - 0.095, col: GOLD },
  ];
}
const plankPile = () => [[0, -0.52, 0.08, -0.05, WOOD], [0.03, -0.18, 0.02, 0.07, [0.8, 0.54, 0.27]], [-0.04, 0.17, 0.1, -0.035, [0.66, 0.4, 0.19]]].flatMap(([x, y, z, a, col], i) => pose([
  { d: board(1.02 - i * 0.07, 0.15, 0.34), col, lines: wood(12), mark: (X, Y, Z) => (Math.abs(X) > 1.0 - i * 0.07 ? step(0.5, 0.9, Math.abs(sin(len(Y * 14, Z * 14)))) * 0.7 : 0) },
], x, y, z, a, 0.55, 0.42));
const wheel = () => [
  { d: (x, y, z) => ring(x, y, z, 0.62, 0.1), col: WOOD, lines: (x, y) => len(x, y) * 13 },
  { d: (x, y, z) => { let a = Math.atan2(y, x), s = Math.PI / 4; a = ((a + s / 2) % s + s) % s - s / 2; const r = len(x, y), q = r * cos(a), t = r * sin(a); return Math.max(len(t, z) - (q > 0.7 ? 0.05 + 0.035 * sin(clamp((q - 0.72) / 0.33) * 3.1) : 0.045), q - 1.05) * 0.75; }, col: [0.62, 0.37, 0.17], lines: (x, y) => len(x, y) * 11 },
  { d: (x, y, z) => ell(x, y, z - 0.05, 0.2, 0.2, 0.17), col: GOLD, lines: (x, y) => len(x, y) * 16 },
];

/** Every picture by name, in the order they lie on the sheet. */
/** Smoke or fog: soft rounds melted into one, pale on top and dark below, drawn with few lines. */
const puffs = (list, at, col) => {
  const d = (x, y, z) => list.reduce((n, [a, b, r]) => smin(n, len(x - a, y - b, (z - at) * 0.9) - r, 0.09), 9);
  return { d: (x, y, z) => d(x, y, z) * 0.8, col, tint: (x, y) => { let best = 9, up = 0; for (const [a, b, r] of list) { const q = len(x - a, y - b) / r; if (q < best) { best = q; up = (y - b) / r; } } const g = step(-0.7, 0.6, up); return col.map((c) => mix(c * 0.62, Math.min(1, c * 1.2), g)); }, lines: (x, y) => { let best = 9, n = 0; for (const [a, b, r] of list) { const q = len(x - a, y - b) / r; if (q < best) { best = q; n = q; } } return n * 4; }, dark: -0.22 };
};
export const ICONS = {
  fruit: () => { // A pineapple: no other fruit is known so surely by its outline.
    const body = (x, y, z) => ell(x, y + 0.36, z, 0.53, 0.68, 0.53), cell = (x, y, z) => { const a = Math.atan2(x, z), v = Math.asin(clamp((y + 0.36) / 0.7, -1, 1)); return [(a * 1.25 + v * 1.35) * 1.65, (a * 1.25 - v * 1.35) * 1.65]; };
    const leaf = (a, tilt, L, w, z0) => put((x, y, z) => { const t = clamp(y / L), b = x - 0.32 * t * t * tilt, s = w * Math.sqrt(Math.max(0, 1 - t)) * (0.55 + 1.2 * t * (1 - t)); return Math.max(Math.abs(b) - s, Math.abs(z - 0.16 * t * t) - 0.03, -y, y - L) * 0.7; }, 0, 0.2, z0, a);
    return [
      { d: (x, y, z) => { const [p, q] = cell(x, y, z); return (body(x, y, z) - 0.05 * Math.abs(sin(p * Math.PI) * sin(q * Math.PI))) * 0.8; }, col: [0.95, 0.63, 0.13], tint: (x, y) => { const t = step(-0.5, -0.95, y); return [mix(0.95, 0.74, t), mix(0.62, 0.45, t), 0.13]; }, lines: (x, y) => y * 13, dark: -0.12, mark: (x, y, z) => { const [p, q] = cell(x, y, z), a = Math.abs((((p % 1) + 1) % 1) - 0.5) * 2, b = Math.abs((((q % 1) + 1) % 1) - 0.5) * 2; return Math.max(step(0.82, 0.96, a), step(0.82, 0.96, b), step(0.3, 0.12, len(a, b)) * 0.9); } },
      ...[[-0.95, 1, 0.62, 0.12, 0.02], [0.95, -1, 0.62, 0.12, 0.02], [-0.55, 0.8, 0.8, 0.13, 0.08], [0.55, -0.8, 0.8, 0.13, 0.08], [0, 0.35, 0.92, 0.13, 0], [-0.24, 0.6, 0.7, 0.13, 0.17], [0.27, -0.6, 0.66, 0.13, 0.2]].map(([a, t, L, w, z], i) => ({ d: leaf(-a, t * -1, L, w, z), col: i % 2 ? [0.26, 0.5, 0.2] : LEAF, lines: (x, y) => (x * cos(a) - y * sin(a)) * 13 })),
    ];
  },
  planks: plankPile,
  gold: () => [[-0.3, -0.62, 0.1, 0.02], [-0.27, -0.46, 0.08, -0.03], [-0.33, -0.3, 0.1, 0.04], [0.42, -0.64, 0.35, 0.03], [0.4, -0.49, 0.36, -0.05]].map(([x, y, z, a]) => ({ d: put((p, q, r) => drum(p, q, r, 0.52, 0.075, 0.02), x, y, z, a, 0.5), col: GOLD, lines: (X) => X * 11, dark: 0.02 })).concat(pose([
    { d: (x, y, z) => Math.max(drum(x, z, y, 0.6, 0.07, 0.03), -drum(x, z - 0.1, y, 0.49, 0.06, 0.02)), col: [0.98, 0.72, 0.2], lines: (x, y) => (x * 0.5 + y) * 10, dark: -0.08 },
    { d: (x, y, z) => Math.min(ell(x, y - 0.06, z - 0.05, 0.23, 0.22, 0.09), box(x, y + 0.17, z - 0.05, 0.13, 0.09, 0.07, 0.03)), col: GOLD, lines: (x, y) => (x + y) * 12, mark: (x, y) => Math.max(step(0.075, 0.055, len(Math.abs(x) - 0.09, y - 0.04)), Math.abs(x) < 0.13 && y < -0.13 ? step(0.8, 0.95, Math.abs(cos(x * 45))) : 0) },
  ], 0.12, 0.38, 0.05, -0.2, 0.1, -0.28)),
  powder: () => { const k = cask([0.38, 0.24, 0.17], IRON, [
    { d: (x, y, z) => cap(x, y, z, [0, 0.86, 0], [0.05, 1.06, 0.1], 0.05), col: ROPE, lines: up(20) }]);
    k.push({ d: (x, y, z) => Math.min(cap(x, y, z, [-0.16, 0.85, 0.3], [0.05, 1.0, 0.4], 0.045), cap(x, y, z, [0.05, 1.0, 0.4], [0.35, 0.9, 0.45], 0.045)), col: ROPE, lines: (x) => x * 16 });
    // Warned in red: a flame.
    k.push(...[{ d: (x, y, z) => { const t = clamp((y + 0.42) / 0.88), w = 0.62 * Math.sqrt(t) * (1 - t) + 0.01, b = x - 0.13 * t * t * sin(t * 5); const t2 = clamp((y + 0.4) / 0.5), w2 = 0.42 * Math.sqrt(t2) * (1 - t2); return Math.max(Math.min(Math.abs(b) - w, Math.max(Math.abs(x + 0.2 + 0.12 * t2) - w2, y - 0.1)), z - 0.8, -z + 0.4, -y - 0.42, y - 0.46) * 0.55; }, col: [0.9, 0.25, 0.08], tint: (x, y) => (step(0.24, 0.12, len(x * 1.5, y + 0.2)) > 0.5 ? [1, 0.75, 0.2] : [0.9, 0.25, 0.08]), lines: (x, y) => x * 9, dark: -0.3 }].map((p) => ({ ...p, d: put(p.d, 0.02, -0.02, 0, 0.16) })));
    return k; },
  barrel: () => cask(WOOD, IRON),
  bucket: () => pose([
    { d: (x, y, z) => { const r = 0.52 + 0.17 * (y + 0.3), a = len(x, z) - r; return Math.max(a, Math.abs(y + 0.25) - 0.6, -(Math.max(len(x, z) - r + 0.08, -y - 0.7))) * 0.85; }, col: WOOD, lines: (x, y, z) => Math.atan2(x, z) * 4.4, mark: (x, y, z) => step(0.985, 0.998, Math.abs(cos(Math.atan2(x, z) * 7))) * 0.8 },
    { d: (x, y, z) => drum(x, y - 0.12, z, 0.5, 0.03), col: SEA, lines: (x, y, z) => z * 9 },
    ...[-0.62, 0.08].map((h) => ({ d: (x, y, z) => Math.max(Math.abs(len(x, z) - 0.53 - 0.17 * (y + 0.3)) - 0.03, Math.abs(y - h) - 0.07) * 0.85, col: IRON, lines: up(14), dark: 0.12 })),
    { d: (x, y, z) => Math.max(ring(x, y - 0.32, z, 0.6, 0.04), -y + 0.3), col: ROPE, lines: (x, y) => Math.atan2(x, y) * 9 },
  ], 0, -0.02, 0, 0.12, 0.5),
  mend: () => pose([
    { d: (x, y, z) => cap(x, y, z, [0, -1.0, 0], [0, 0.55, 0], 0.085, 0.065), col: WOOD, lines: (x) => x * 16 },
    { d: (x, y, z) => { const c = Math.abs(x + 0.02), t = x > 0 ? 0.17 : mix(0.17, 0.05, clamp(-x / 0.55)); return box(x + 0.02, y - 0.58 - (x < 0 ? x * x * -0.4 : 0), z, 0.52, t, 0.15, 0.04) * 0.8 + c * 0; }, col: STEEL, lines: along(11), dark: 0.08 },
  ], 0, 0.05, 0, -0.62, 0.15, 0.35),
  guns: () => [
    ...pose([
      { d: (x, y, z) => { const r = 0.25 - 0.09 * (x + 0.8) / 1.7 + 0.045 * step(0.06, 0.02, Math.abs(x - 0.86)) + 0.03 * step(0.05, 0.02, Math.abs(x + 0.3)) + 0.03 * step(0.05, 0.02, Math.abs(x - 0.25)); return Math.max(len(y, z) - r, Math.abs(x) - 0.92, -Math.max(len(y, z) - 0.1, -x + 0.6)) * 0.8; }, col: IRON, lines: (x) => x * 10, dark: 0.12 },
      { d: (x, y, z) => len(x + 1.0, y, z) - 0.1, col: IRON, dark: 0.2 },
    ], 0.05, 0.28, 0, 0.16, 0.1, 0.28),
    { d: (x, y, z) => Math.max(box(x + 0.12, y + 0.28, z, 0.66, 0.2, 0.26), (x * 0.25 + y + 0.1) * 0.95), col: RED, lines: wood(11) },
    ...[[-0.52, 0.26], [0.34, 0.26]].map(([x, R]) => ({ d: (a, b, c) => Math.max(len(a - x, b + 0.6) - R, Math.abs(c - 0.3) - 0.09), col: WOOD, lines: (a, b) => len(a - x, b + 0.6) * 14, mark: (a, b) => step(0.09, 0.06, len(a - x, b + 0.6)) })),
  ],
  loot: () => pose([
    { d: (x, y, z) => box(x, y + 0.36, z, 0.86, 0.36, 0.5), col: WOOD, lines: wood(10) },
    { d: (x, y, z) => Math.max(len(y - 0.0, z) - 0.5, -y + 0.02, Math.abs(x) - 0.86), col: [0.62, 0.35, 0.15], lines: (x, y, z) => Math.atan2(y, z) * 5 },
    ...[-0.66, 0.66].map((h) => ({ d: (x, y, z) => Math.max(Math.abs(x - h) - 0.09, Math.min(Math.max(Math.abs(len(y, z) - 0.52) - 0.03, -y), Math.max(Math.abs(y + 0.36) - 0.4, Math.abs(z) - 0.54))), col: GOLD, lines: up(12) })),
    { d: (x, y, z) => box(x, y - 0.0, z, 0.9, 0.05, 0.54), col: GOLD, lines: (x) => x * 12 },
    { d: (x, y, z) => box(x, y + 0.05, z - 0.55, 0.15, 0.18, 0.06), col: GOLD, lines: up(14), mark: (x, y) => Math.max(step(0.055, 0.035, len(x, y + 0.0)), Math.abs(x) < 0.02 && y < 0 && y > -0.13 ? 1 : 0) },
  ], 0, 0.1, 0, 0, 0.36, -0.5),
  follow: () => pose([ // A sea boot.
    { d: (x, y, z) => smin(cap(x, y, z, [0, 0.62, 0], [0.03, -0.5, 0], 0.34, 0.25), Math.max(cap(x, y, z, [0.0, -0.66, 0], [0.62, -0.72, 0], 0.27, 0.23), -y - 0.86), 0.22), col: [0.42, 0.24, 0.13], lines: along(11) },
    { d: (x, y, z) => Math.max(Math.abs(len(x + 0.02, z) - 0.38) - 0.05, Math.abs(y - 0.68) - 0.2), col: [0.66, 0.4, 0.2], lines: (x) => x * 12 },
    { d: (x, y, z) => Math.min(box(x - 0.42, y + 0.92, z, 0.48, 0.055, 0.28), box(x + 0.12, y + 0.95, z, 0.17, 0.1, 0.26)), col: DARK, dark: 0.25 },
    { d: (x, y, z) => Math.max(Math.abs(len(x - 0.03, z) - 0.3) - 0.03, Math.abs(y + 0.42) - 0.06), col: GOLD },
  ], -0.18, 0.1, 0, 0.08, 0.14, -0.3),
  fight: () => [...pose(cutlass(), 0.02, 0, 0.12, -0.75), ...pose(cutlass(), -0.02, 0, -0.12, 0.75, 0, Math.PI)],
  fetch: () => { // A thrown line: a coil with its end reaching out.
    const lay = (x, y) => Math.atan2(y, x) * 5 + len(x, y) * 7;
    return [...[[0.62, 0.0], [0.6, 0.17], [0.64, -0.16]].map(([R, z], i) => ({ d: put((x, y, q) => ring(x, y, q - z, R, 0.1), i * 0.03, -0.12, 0, 0, 0.5), col: ROPE, lines: lay, dark: 0.04 })),
      { d: (x, y, z) => Math.min(len(Math.max(len(x - 0.34, y - 0.42) - 0.42, 0) - Math.min(len(x - 0.34, y - 0.42) - 0.42, 0), z - 0.3) - 0.09 + Math.max(0, -x + 0.2 - (y > 0.42 ? 0.1 : 9)) * 2 + Math.max(0, 0.1 - y) * 2), col: ROPE, lines: (x, y) => (x + y) * 10 },
      ...[-0.6, 0.6].map((x) => ({ d: (a, b, c) => Math.max(ring(a - x * 0.96, c, b + 0.12, 0.2, 0.07)), col: [0.7, 0.5, 0.25], lines: up(14) }))]; },
  hold: () => pose([
    { d: (x, y, z) => smin(cap(x, y, z, [0, 0.62, 0], [0, -0.78, 0], 0.075, 0.1), Math.max(len(len(x, y - 0.0) - 0.8, z) - (0.05 + 0.07 * step(-0.2, -0.8, y)), y + 0.18), 0.1), col: IRON, lines: along(11), dark: 0.08 },
    ...[-1, 1].map((s) => ({ d: (x, y, z) => { const a = x * s - 0.77, b = y + 0.12; return Math.max(Math.abs(a * 0.8 + b * 0.3) - 0.17 + 0.5 * Math.max(b, -0.1), Math.abs(z) - 0.1, b - 0.26, -b - 0.2) * 0.8; }, col: IRON, lines: along(11), dark: 0.05 })),
    { d: (x, y, z) => cap(x, y, z, [-0.46, 0.46, 0], [0.46, 0.46, 0], 0.085), col: WOOD, lines: (x) => x * 12 },
    { d: (x, y, z) => ring(x, y - 0.82, z, 0.17, 0.055), col: IRON, dark: 0.1 },
  ], 0, 0.02, 0, 0.14, 0, 0.3),
  free: wheel,
  grapple: () => pose([
    { d: (x, y, z) => cap(x, y, z, [0, 0.5, 0], [0, -0.72, 0], 0.075, 0.1), col: IRON, lines: up(12), dark: 0.06 },
    ...[0.5, 2.1, 3.65, 5.2].map((a) => ({ d: put((x, y, z) => { const r = len(x - 0.36, y + 0.55); return Math.max(len(r - 0.36, z) - 0.04 - 0.045 * step(-0.1, -0.6, y), y + 0.5 - 0.35 * step(0.4, 0.65, x)) * 0.85; }, 0, 0, 0, 0, 0, a), col: STEEL, lines: along(12), dark: 0.05 })),
    { d: (x, y, z) => ring(x, y - 0.62, z, 0.14, 0.05), col: IRON, dark: 0.1 },
    { d: (x, y, z) => Math.min(cap(x, y, z, [0, 0.72, 0], [0.22, 0.95, 0], 0.06), cap(x, y, z, [0.22, 0.95, 0], [0.62, 0.92, 0], 0.06), cap(x, y, z, [0.62, 0.92, 0], [0.86, 0.55, 0], 0.06)), col: ROPE, lines: (x, y) => (x - y) * 13 },
  ], -0.08, 0, 0, -0.3, 0.3),
  aboard: () => [ // Two sabres crossed over a boarding line drawn tight.
    ...pose(cutlass(), 0.06, 0.16, 0.12, -0.6).map((p) => ({ ...p, d: (x, y, z) => p.d(x * 1.12, y * 1.12, z * 1.12) * 0.88 })), ...pose(cutlass(), -0.06, 0.16, -0.12, 0.6, 0, Math.PI).map((p) => ({ ...p, d: (x, y, z) => p.d(x * 1.12, y * 1.12, z * 1.12) * 0.88 })),
    { d: (x, y, z) => cap(x, y, z, [-1.02, -0.4, 0.36], [1.02, -0.72, 0.36], 0.12 + 0.018 * sin((x - y) * 26)), col: ROPE, lines: (x, y) => (x - y) * 9, dark: 0.02 },
    { d: (x, y, z) => ell(x + 0.02, y + 0.56, z - 0.4, 0.2, 0.25, 0.18), col: ROPE, lines: (x, y) => (x + y) * 14, dark: 0.12 },
  ],
  keg: () => { // A small keg caught in the gunner's tar, its fuse alight.
    const k = cask([0.7, 0.2, 0.12], IRON).map((p) => ({ ...p, d: (x, y, z) => p.d(x * 1.28 + 0.1, y * 1.28 + 0.22, z * 1.28) * 0.78, lines: p.lines && ((x, y, z) => p.lines(x * 1.28 + 0.1, y * 1.28 + 0.22, z * 1.28)), mark: p.mark && ((x, y, z) => p.mark(x * 1.28 + 0.1, y * 1.28 + 0.22, z * 1.28)) }));
    const spark = (n, a, b) => (x, y, z) => { const X = x - 0.62, Y = y - 0.72, t = Math.atan2(Y, X), r = len(X, Y); return Math.max(r - mix(a, b, Math.pow(Math.abs(cos(t * n)), 5)), Math.abs(z - 0.5) - 0.05) * 0.5; };
    return [...k,
      { d: (x, y, z) => smin(ell(x + 0.1, y + 0.86, z - 0.1, 0.78, 0.14, 0.6), Math.min(cap(x, y, z, [-0.5, -0.8, 0.5], [-0.66, -1.0, 0.5], 0.1, 0.06), cap(x, y, z, [0.36, -0.8, 0.5], [0.44, -1.02, 0.5], 0.11, 0.05)), 0.12), col: [0.16, 0.13, 0.12], lines: along(9), dark: 0.25 },
      { d: (x, y, z) => Math.min(cap(x, y, z, [-0.05, 0.5, 0.2], [0.18, 0.78, 0.35], 0.055), cap(x, y, z, [0.18, 0.78, 0.35], [0.56, 0.7, 0.45], 0.055)), col: ROPE, lines: (x) => x * 16 },
      { d: spark(4, 0.12, 0.4), col: [0.98, 0.6, 0.12], dark: -0.2 }, { d: (x, y, z) => len(x - 0.62, y - 0.72, z - 0.56) - 0.12, col: [1, 0.93, 0.6], dark: -0.3 }]; },
  choir: () => { // Three muzzles in a row, all singing.
    const gun = (x0, y0, s) => [
      { d: (x, y, z) => { const X = (x - x0) / s, Y = (y - y0) / s, Z = z / s; return Math.max(len(X, Y) - 0.42, Math.abs(Z) - 0.3, -(Math.max(len(X, Y) - 0.25, -Z + 0.0))) * s * 0.9; }, col: IRON, lines: (x, y) => len(x - x0, y - y0) * 14, dark: 0.08 },
      { d: (x, y, z) => ell(x - x0, y - y0, z - 0.05, 0.24 * s, 0.24 * s, 0.1), col: [1, 0.55, 0.1], tint: (x, y) => { const g = step(0.2 * s, 0.05, len(x - x0, y - y0)); return [1, mix(0.36, 0.86, g), mix(0.06, 0.4, g)]; }, dark: -0.25 }];
    const note = (x0, y0, s) => ({ d: (x, y, z) => Math.min(ell((x - x0) / s, (y - y0) / s, z - 0.3, 0.2, 0.15, 0.12) * s, cap(x, y, z, [x0 + 0.16 * s, y0, 0.3], [x0 + 0.16 * s, y0 + 0.62 * s, 0.3], 0.045 * s), cap(x, y, z, [x0 + 0.16 * s, y0 + 0.62 * s, 0.3], [x0 + 0.42 * s, y0 + 0.42 * s, 0.3], 0.07 * s, 0.03 * s)), col: GOLD, lines: along(14) });
    return [...gun(-0.6, -0.34, 0.9), ...gun(0.16, -0.5, 1), ...gun(0.8, -0.3, 0.66), note(-0.55, 0.32, 1), note(0.22, 0.26, 1.15), note(0.8, 0.22, 0.8)]; },
  stream: () => [ // A quick fish, and the curl of water it leaves behind.
    ...pose([
      { d: (x, y, z) => ell(x - 0.1, y - 0.16 * x * x, z, 0.72, 0.29 - 0.07 * x * 0.2, 0.2), col: [0.4, 0.68, 0.7], tint: (x, y) => (y < 0.12 * x + 0.02 ? [0.86, 0.84, 0.66] : [0.22, 0.52, 0.6]), lines: (x, y) => (x + 1.4 * y * y) * 10, dark: -0.05, mark: (x, y) => Math.max(step(0.075, 0.05, len(x - 0.52, y - 0.1)), step(0.03, 0.015, Math.abs(len(x - 0.66, y - 0.04) - 0.32)) * (Math.abs(y) < 0.22 && x < 0.5 ? 1 : 0)) },
      { d: (x, y, z) => { const t = -x - 0.5, b = y - 0.13; return Math.max(Math.abs(z) - 0.035, -t, Math.abs(b) - 0.09 - 0.72 * t, t - 0.2 - 0.62 * Math.abs(b)) * 0.7; }, col: [0.24, 0.5, 0.58], lines: (x, y) => (y - 0.13) / (0.25 - Math.min(0, x + 0.5)) * 2.6 },
      { d: (x, y, z) => Math.max(Math.abs(z) - 0.03, y - 0.52 + 0.9 * Math.abs(x + 0.02 + (y - 0.3) * 0.6), -y + 0.14) * 0.6, col: [0.24, 0.5, 0.58], lines: (x, y) => (x + y * 0.5) * 13 },
      { d: (x, y, z) => ell(x - 0.12 - y * 0.6, y + 0.27, z - 0.12, 0.09, 0.2, 0.05), col: [0.24, 0.5, 0.58], lines: (x) => x * 14 },
    ], 0.04, 0.26, 0, 0.3, 0.05, 0.2),
    ...[[0, 0.1], [0.3, -0.05]].map(([q, z], i) => ({ d: (x, y, c) => { const e = Math.max(Math.abs(x + i * 0.12) - 0.92 + q * 0.7, 0), h = -0.46 - q + 0.11 * sin(x * 4.2 + q * 7); return (len(e, y - h, (c - z) * 0.5) - 0.095 * (1 - 0.5 * clamp(Math.abs(x)))) * 0.75; }, col: SEA, lines: (x, y) => (y - 0.11 * sin(x * 4.2 + q * 7)) * 16 })),
  ],
  maw: () => { // The sea going round and down a hole, and a ship on her side at the rim of it.
    const arm = (x, y) => { const q = (y + 0.12) * 1.5, r = len(x, q); return sin(Math.atan2(q, x) * 2 + 7.5 * Math.log(0.12 + r)); };
    return [
      { d: (x, y, z) => (ell(x, y + 0.12, z, 1.02, 0.7, 0.3) + 0.04 * arm(x, y)) * 0.7, col: SEA, tint: (x, y) => { const r = len(x, (y + 0.12) * 1.5), g = step(0.25, 0.75, arm(x, y)), k = step(0.1, 0.34, r); return [mix(0.03, mix(0.2, 0.93, g), k), mix(0.08, mix(0.5, 0.96, g), k), mix(0.12, mix(0.6, 0.93, g), k)]; }, lines: (x, y) => len(x, (y + 0.12) * 1.5) * 17 + Math.atan2((y + 0.12) * 1.5, x) * 2, dark: 0.02 },
      { d: put((x, y, z) => Math.max(ell(x, y - 0.1, z, 0.38, 0.32, 0.18), y - 0.06), -0.5, 0.42, 0.42, 0.45), col: WOOD, lines: up(18) },
      { d: put((x, y, z) => cap(x, y, z, [0, 0, 0], [0, 0.62, 0], 0.035), -0.5, 0.42, 0.42, 0.45), col: DARK },
      { d: put((x, y, z) => box(x - 0.02, y - 0.36, z - 0.05 + x * x * 0.5, 0.25, 0.18, 0.03), -0.5, 0.42, 0.42, 0.45), col: BONE, lines: up(14), dark: -0.1 },
    ]; },
  bulwark: () => pose([ // A wall of oak, edge-bound in iron, with balls stopped in it.
    ...[-0.72, -0.36, 0, 0.36, 0.72].map((x, i) => ({ d: (a, b, c) => box(a - x, b - 0.03 * sin(i * 2.4), c, 0.165, 0.84 + 0.05 * sin(i * 2.4), 0.1, 0.03), col: [WOOD, [0.8, 0.54, 0.27], [0.66, 0.4, 0.19], [0.78, 0.5, 0.24], WOOD][i], lines: (a, b) => (a + 0.03 * sin(b * 5)) * 15 })),
    ...[-0.5, 0.46].map((h) => ({ d: (x, y, z) => box(x, y - h, z - 0.1, 0.95, 0.09, 0.05, 0.02), col: IRON, lines: up(14), dark: 0.08, mark: (x) => step(0.93, 0.99, Math.abs(cos(x * 8.7))) * 0.7 })),
    ...[[-0.3, 0.05, 0.17], [0.42, -0.14, 0.15]].map(([x, y, r]) => ({ d: (a, b, c) => len(a - x, b - y, c - 0.14) - r, col: IRON, lines: (a, b) => (a + b) * 11, dark: 0.22 })),
  ], 0, 0, 0, -0.06, 0.08, 0.38),
  spared: () => [ // A fist round a nail as long as itself, out of the sea.
    ...pose([
      { d: (x, y, z) => smin(box(x, y, z, 0.36, 0.3, 0.26, 0.14), cap(x, y, z, [0, -0.2, 0], [0, -0.95, 0], 0.23, 0.27), 0.12), col: [0.86, 0.58, 0.38], lines: along(10) },
      ...[-0.24, -0.08, 0.08, 0.24].map((h) => ({ d: (x, y, z) => cap(x, y, z, [-0.3, h, 0.2], [0.24, h, 0.27], 0.095), col: [0.9, 0.62, 0.42], lines: (x) => x * 14 })),
      { d: (x, y, z) => cap(x, y, z, [0.34, -0.14, 0.2], [0.02, 0.05, 0.42], 0.1), col: [0.92, 0.64, 0.44], lines: along(14) },
      { d: (x, y, z) => box(x, y + 0.78, z, 0.33, 0.13, 0.33, 0.06), col: [0.24, 0.42, 0.62], lines: up(13) },
    ], -0.02, 0.06, 0, -0.08),
    ...pose([{ d: (x, y, z) => cap(x, y, z, [-0.95, 0, 0], [0.86, 0, 0], 0.03, 0.1), col: STEEL, lines: (x) => x * 12, dark: 0.02 }, { d: (x, y, z) => box(x - 0.92, y, z, 0.06, 0.22, 0.16, 0.03), col: STEEL, dark: 0.05 }], 0, 0.42, 0.12, 0.5),
    { d: (x, y, z) => box(x, y + 0.95 - 0.05 * sin(x * 7 + 1), z - 0.2, 1.05, 0.11, 0.2, 0.06) * 0.8, col: SEA, lines: (x, y) => (y - 0.05 * sin(x * 7 + 1)) * 13 },
  ],
  breath: () => [[-0.22, -0.28, 0.6], [0.5, 0.38, 0.36], [-0.3, 0.72, 0.22], [0.42, -0.72, 0.18]].map(([x, y, r]) => ({ d: (a, b, c) => len(a - x, b - y, c) - r, col: [0.5, 0.8, 0.85], tint: (a, b) => { const g = step(0.34, 0.2, len(a - x + r * 0.4, b - y - r * 0.4) / r); return [mix(0.42, 1, g), mix(0.74, 1, g), mix(0.8, 0.98, g)]; }, lines: (a, b) => (len(a - x + r * 0.3, b - y - r * 0.3) / r) * 4.5, dark: -0.16 })),
  glass: () => pose([
    ...[[-0.95, -0.35, 0.17, GOLD], [-0.38, 0.28, 0.21, DARK], [0.25, 0.95, 0.27, [0.55, 0.2, 0.12]]].map(([a, b, r, col]) => ({ d: (x, y, z) => Math.max(len(y, z) - r, Math.abs(x - (a + b) / 2) - (b - a) / 2), col, lines: (x) => x * 11 })),
    ...[[-0.97, 0.21], [-0.36, 0.25], [0.27, 0.31], [0.97, 0.32]].map(([a, r]) => ({ d: (x, y, z) => Math.max(len(y, z) - r, Math.abs(x - a) - 0.055), col: GOLD, lines: (x, y) => y * 13 })),
  ], 0, 0, 0, 0.6, 0.2, 0.3),
  ship: () => [ // The Brig under full sail, seen from the side.
    ...pose([
      { d: (x, y, z) => { const deck = -0.36 + 0.16 * x * x + (x < -0.5 ? 0.12 : 0), keel = -0.86 + 0.42 * step(0.45, 1.0, x) * x * x; return Math.max(y - deck, keel - y, Math.abs(z) - 0.26, -x - 0.86 + (y + 0.5) * 0.12, x - 0.9 - (y + 0.5) * 0.35) * 0.7; }, col: WOOD, tint: (x, y) => (Math.abs(y + 0.44 - 0.16 * x * x) < 0.06 ? GOLD : WOOD), lines: (x, y) => (y - 0.16 * x * x) * 15 },
      { d: (x, y, z) => Math.min(cap(x, y, z, [-0.4, -0.4, 0], [-0.4, 0.86, 0], 0.045), cap(x, y, z, [0.34, -0.4, 0], [0.34, 0.98, 0], 0.045), cap(x, y, z, [0.8, -0.28, 0], [1.06, -0.04, 0], 0.04)), col: DARK, dark: 0.15 },
      ...[[-0.4, 0.5, 0.3, 0.2], [-0.4, 0.04, 0.35, 0.21], [0.34, 0.6, 0.31, 0.21], [0.34, 0.1, 0.37, 0.24]].map(([a, b, w, h]) => ({ d: (x, y, z) => { const v = (y - b) / h; return Math.max(Math.abs(x - a - 0.07 * (1 - v * v)) - w + 0.05 * v, Math.abs(y - b) - h, Math.abs(z - 0.12 - 0.12 * (1 - v * v)) - 0.05) * 0.8; }, col: [0.93, 0.84, 0.64], lines: (x, y) => (x - a) * 8, dark: -0.12 })),
      { d: (x, y, z) => Math.max(Math.abs(z) - 0.03, Math.abs(y - 1.0) - 0.075, Math.abs(x - 0.2) - 0.14), col: RED, dark: 0.05 },
    ], 0, -0.02, 0, 0.05, 0.1),
    { d: (x, y, z) => box(x, y + 0.9 - 0.05 * sin(x * 7 + 1), z - 0.2, 1.05, 0.11, 0.2, 0.06) * 0.8, col: SEA, lines: (x, y) => (y - 0.05 * sin(x * 7 + 1)) * 13 },
  ],
  gale: () => [ // Three strokes of wind, each curling over at its end.
    ...[[0.42, 0.62, 0.3, 1], [0.02, 1.0, 0.27, -1], [-0.42, 0.4, 0.24, -1]].map(([y, to, r, up], i) => ({
      d: (x, Y, z) => { const cx = to - r * 0.9, cy = y + up * r, a = Math.atan2((Y - cy) * -up, x - cx), run = cap(x, Y, z, [-1.05 + i * 0.16, y, 0], [cx, y, 0], 0.03, 0.115), bow = a > -2.2 && x > cx - r * 0.75 - (a > 0 ? 0 : 0.1) ? len(len(x - cx, Y - cy) - r, z) - 0.115 * clamp((a + 2.6) / 2.6, 0.3, 1) : 9; return Math.min(run, bow) * 0.75; },
      col: [[0.5, 0.78, 0.82], [0.86, 0.9, 0.84], [0.36, 0.64, 0.72]][i], lines: (x, Y) => (Y - x * 0.1) * 15, dark: -0.12 })),
  ],
  straw: () => [[-0.4, 0.12, -0.35], [0.36, -0.14, 0.35]].flatMap(([a, b, c]) => { // One hero, twice over, in the same hat, coat and mask.
    const on = (fn) => (x, y, z) => fn(x - a, y - b, z - c), coat = [0.44, 0.24, 0.48];
    return [
      { d: on((x, y, z) => Math.max(ell(x, y + 0.72, z, 0.48, 0.62, 0.3), -y - 0.8) * 0.8), col: coat, lines: (x, y) => (x + y * 0.2) * 12, mark: on((x, y) => step(0.05, 0.03, Math.abs(y + 0.55 + x * 0.3))) },
      { d: on((x, y, z) => ell(x, y - 0.05, z - 0.02, 0.27, 0.31, 0.25)), col: [0.86, 0.62, 0.44], lines: (x, y) => (x * 0.4 + y) * 13, dark: -0.1, mark: on((x, y) => Math.max(step(0.06, 0.04, len(Math.abs(x) - 0.1, y - 0.1)), Math.abs(x) < 0.12 ? step(0.03, 0.012, Math.abs(y + 0.1 - x * x * 2)) : 0)) },
      { d: on((x, y, z) => Math.min(drum(x, y - 0.27 - 0.12 * x * x, z, 0.5, 0.05), Math.max(ell(x, y - 0.29, z, 0.27, 0.36, 0.27), -y + 0.27)) * 0.85), col: [0.3, 0.2, 0.16], lines: along(13), dark: 0.1 },
    ];
  }),
  pot: () => pose([ // A cauldron on its feet, boiling over.
    { d: (x, y, z) => Math.max(ell(x, y + 0.22, z, 0.74, 0.62, 0.74), y - 0.2, -Math.max(len(x, z) - 0.5, -y + 0.05)), col: IRON, lines: (x, y) => (y + 0.1 * x * x) * 12, dark: 0.16 },
    { d: (x, y, z) => len(len(x, z) - 0.64, y - 0.2) - 0.09, col: [0.5, 0.52, 0.53], lines: (x, y, z) => Math.atan2(x, z) * 8, dark: 0.05 },
    { d: (x, y, z) => drum(x, y - 0.17, z, 0.58, 0.05), col: [0.92, 0.45, 0.12], lines: (x, y, z) => z * 9, dark: -0.15 },
    ...[[-0.22, 0.27, 0.1, 0.13], [0.2, 0.28, 0.2, 0.16], [0.02, 0.27, -0.25, 0.1]].map(([a, b, c, r]) => ({ d: (x, y, z) => len(x - a, y - b, z - c) - r, col: [1, 0.68, 0.24], dark: -0.2, lines: (x) => x * 9 })),
    ...[[-0.5, 0.35], [0.5, 0.35], [0, -0.5]].map(([a, c]) => ({ d: (x, y, z) => cap(x, y, z, [a * 0.8, -0.66, c * 0.8], [a * 1.1, -0.98, c * 1.1], 0.09, 0.06), col: IRON, dark: 0.25 })),
    ...[[-0.28, 0], [0.24, 1.6]].map(([a, p]) => ({ d: (x, y, z) => { const t = clamp((y - 0.45) / 0.6); return Math.max(len(x - a - 0.12 * sin(y * 8 + p), z) - 0.075 * sin(t * 3.1) - 0.004, -y + 0.45, y - 1.05) * 0.7; }, col: BONE, lines: (x, y) => y * 9, dark: -0.15 })),
  ], 0, 0, 0, 0, 0.34),
  figs: () => [ // Figs himself, in his fez.
    ...[-1, 1].map((q) => ({ d: (x, y, z) => ell(x - q * 0.66, y + 0.02, z + 0.1, 0.27, 0.31, 0.1), col: [0.5, 0.31, 0.17], tint: (x, y) => (len((x - q * 0.66) / 0.17, (y + 0.02) / 0.21) < 1 ? [0.92, 0.72, 0.52] : [0.5, 0.31, 0.17]), lines: (x, y) => (x + y) * 10 })),
    { d: (x, y, z) => smin(ell(x, y - 0.06, z, 0.62, 0.57, 0.5), ell(x, y + 0.42, z - 0.12, 0.46, 0.36, 0.42), 0.15), col: [0.5, 0.31, 0.17], tint: (x, y) => (Math.min(len((Math.abs(x) - 0.2) / 0.27, (y - 0.03) / 0.29), len(x / 0.42, (y + 0.45) / 0.29)) < 1 ? [0.94, 0.75, 0.55] : [0.5, 0.31, 0.17]), lines: (x, y) => (y + 0.2 * x * x) * 11,
      mark: (x, y) => Math.max(step(0.105, 0.085, len(Math.abs(x) - 0.2, y - 0.04)) * (len(Math.abs(x) - 0.17, y - 0.08) < 0.035 ? 0 : 1), step(0.035, 0.02, len(Math.abs(x) - 0.07, y + 0.29)), Math.abs(x) < 0.3 ? step(0.035, 0.015, Math.abs(y + 0.55 - x * x * 1.1)) : 0) },
    { d: (x, y, z) => { const X = x - 0.12 - (y - 0.6) * 0.2; return Math.max(len(X, z) - 0.36 + 0.22 * (y - 0.6), Math.abs(y - 0.78) - 0.25) * 0.85; }, col: RED, lines: (x, y) => (x - y * 0.2) * 13 },
    { d: (x, y, z) => Math.min(cap(x, y, z, [0.2, 1.02, 0.1], [0.58, 0.96, 0.2], 0.03), cap(x, y, z, [0.58, 0.96, 0.2], [0.62, 0.66, 0.2], 0.04, 0.085)), col: GOLD, lines: (x) => x * 16 },
  ],
  wave: () => [ // A great wave curling over, and a small ship riding down its face.
    { d: (x, y, z) => { const face = len(x - 0.42, y - 0.12) - 0.62, back = len(x + 0.12, y + 0.42) - 1.02; return Math.max(Math.min(Math.max(back, -face, Math.abs(z) - 0.34), box(x, y + 0.82, z, 1.02, 0.18, 0.34, 0.1)), -y - 1, Math.abs(x) - 1.04) * 0.75; }, col: SEA, lines: (x, y) => len(x - 0.42, y - 0.12) * 14, dark: 0.04 },
    ...[[-0.3, 0.72, 0.19], [-0.02, 0.78, 0.18], [0.24, 0.7, 0.15], [0.42, 0.55, 0.12], [-0.56, 0.52, 0.14]].map(([a, b, r]) => ({ d: (x, y, z) => len(x - a, y - b, z - 0.12) - r, col: [0.95, 0.96, 0.9], lines: (x, y) => (x + y) * 9, dark: -0.18 })),
    { d: put((x, y, z) => Math.max(ell(x, y - 0.1, z, 0.36, 0.3, 0.16), y - 0.06), 0.42, -0.42, 0.3, -0.3), col: WOOD, lines: up(18) },
    { d: put((x, y, z) => cap(x, y, z, [0, 0, 0], [0, 0.62, 0], 0.035), 0.42, -0.42, 0.3, -0.3), col: DARK },
    { d: put((x, y, z) => box(x - 0.02, y - 0.36, z - 0.05 + x * x * 0.5, 0.24, 0.18, 0.03), 0.42, -0.42, 0.3, -0.3), col: BONE, lines: up(14), dark: -0.1 },
  ],
  fleet: () => [ // One ship, and two that are not there.
    ...[[-0.52, 0.2, -0.35, 0.62], [0.54, 0.24, -0.35, 0.62], [0, -0.24, 0.25, 1]].flatMap(([a, b, c, k], i) => {
      const at = (f) => { const g = put(f, 0, 0, 0, 0.04); return (x, y, z) => g((x - a) / k, (y - b) / k, (z - c) / k) * k; }, pale = i < 2;
      return [
        { d: at((x, y, z) => Math.max(ell(x, y + 0.16, z, 0.72, 0.46, 0.3), y + 0.26 - x * x * 0.3)), col: pale ? [0.4, 0.55, 0.58] : WOOD, lines: (x, y) => y * 16, dark: pale ? 0.05 : 0 },
        { d: at((x, y, z) => Math.min(cap(x, y, z, [-0.2, -0.3, 0], [-0.2, 0.86, 0], 0.045), cap(x, y, z, [0.3, -0.3, 0], [0.3, 0.7, 0], 0.045))), col: pale ? [0.4, 0.55, 0.58] : DARK },
        { d: at((x, y, z) => Math.min(box(x + 0.2, y - 0.3, z - 0.08 + (x + 0.2) ** 2 * 0.6, 0.29, 0.34, 0.03), box(x - 0.34, y - 0.24, z - 0.08 + (x - 0.34) ** 2 * 0.6, 0.2, 0.27, 0.03))), col: pale ? [0.72, 0.84, 0.82] : [0.3, 0.2, 0.34], lines: (x, y) => y * 13, dark: pale ? -0.12 : 0.05 },
      ];
    }),
    { d: (x, y, z) => box(x, y + 0.82 - 0.05 * sin(x * 7), z - 0.4, 1.02, 0.12, 0.2, 0.06) * 0.8, col: SEA, lines: (x, y) => (y - 0.05 * sin(x * 7)) * 13 },
  ],
  supper: () => pose([ // A red-hot chilli with a flame for a stalk.
    { d: (x, y, z) => { const t = clamp((x + 0.78) / 1.4), cy = -0.5 + 0.55 * t * t; return len(clamp(x, -0.78, 0.62) - x, y - cy, z) - 0.045 - 0.29 * Math.sin(Math.min(1, t * 1.15) * 1.9) ** 1.3; }, col: RED, lines: (x, y) => (y - x * 0.5) * 12, },
    { d: (x, y, z) => Math.min(ell(x - 0.74, y - 0.08, z, 0.2, 0.25, 0.27), cap(x, y, z, [0.8, 0.12, 0], [1.02, 0.36, 0], 0.07, 0.05)), col: LEAF, lines: (x) => x * 14 },
    ...[[0.1, 0.34, 0.95, 0.3], [-0.32, 0.12, 0.62, 0.22], [0.56, 0.42, 0.55, 0.2]].flatMap(([a, b, h, w]) => [
      { d: (x, y, z) => { const t = clamp((y - b + 0.1) / h), r = w * Math.sqrt(t) * (1 - t) * 2.1 + 0.005; return Math.max(len(x - a - 0.1 * sin(y * 6 + a * 9) * t, (z + 0.05) * 1.6) - r, -y + b - 0.1, y - b - h) * 0.6; }, col: [1, 0.55, 0.12], tint: (x, y) => (Math.abs(x - a - 0.05 * sin(y * 6)) < w * 0.4 * (1 - clamp((y - b) / h)) ? [1, 0.88, 0.4] : [1, 0.52, 0.1]), lines: (x) => x * 10, dark: -0.22 },
    ]),
  ], -0.1, -0.12),
  family: () => [[-0.5, 0.3, -0.3, 0.56], [0.52, 0.34, -0.3, 0.56], [0, -0.34, 0.3, 0.68]].flatMap(([a, b, c, k]) => ICONS.figs().map((p) => { // Figs, and more of the same.
    const at = (f) => f && ((x, y, z) => f((x - a) / k, (y - b) / k, ((z ?? 0) - c) / k));
    return { ...p, d: (x, y, z) => at(p.d)(x, y, z) * k, lines: at(p.lines) && ((x, y, z) => at(p.lines)(x, y, z) * k * 1.4), mark: at(p.mark), tint: at(p.tint) };
  })),
  harpoon: () => [ // A whaling iron with its line made fast to the shaft.
    ...pose([
      { d: (x, y, z) => cap(x, y, z, [-1.05, 0, 0], [0.34, 0, 0], 0.085, 0.075), col: WOOD, lines: (x, y) => (y + 0.03 * sin(x * 6)) * 22 },
      { d: (x, y, z) => cap(x, y, z, [0.26, 0, 0], [0.74, 0, 0], 0.075, 0.05), col: STEEL, lines: along(15), dark: 0.05 },
      { d: (x, y, z) => { const t = clamp((1.12 - x) / 0.52); return Math.max(Math.abs(y) - 0.34 * t, Math.abs(z) - 0.075, x - 1.12, 0.6 + 0.42 * Math.abs(y) - x) * 0.7; }, col: STEEL, lines: (x, y) => (x + Math.abs(y) * 0.7) * 13, dark: -0.05 },
      ...[0.18, 0.28, 0.38].map((a) => ({ d: (x, y, z) => Math.max(len(y, z) - 0.115, Math.abs(x - a) - 0.036), col: ROPE, lines: (x, y) => (x + y) * 18 })),
    ], -0.02, 0.08, 0, 0.72),
    { d: (x, y, z) => { let d = 9; for (let i = 0; i < 7; i++) { const at = (k) => { const t = k / 7; return [0.16 + 0.5 * sin(t * 5.4) + t * 0.25, 0.1 - t * 0.95, 0.24]; }; d = Math.min(d, cap(x, y, z, at(i), at(i + 1), 0.062)); } return d; }, col: ROPE, lines: (x, y) => (x - y) * 15, dark: -0.04 },
  ],
  whale: () => [ // The whale, all the way out of the sea.
    ...pose([
      { d: (x, y, z) => smin(ell(x - 0.3, y, z, 0.62, 0.4, 0.42), cap(x, y, z, [0, -0.02, 0], [-0.86, 0.1, 0], 0.34, 0.09), 0.2), col: [0.3, 0.44, 0.5], tint: (x, y) => (y < -0.1 - 0.12 * (x - 0.2) && x > -0.4 ? [0.86, 0.84, 0.72] : [0.3, 0.44, 0.5]), lines: (x, y) => (y + 0.16 * x * x) * 14, mark: (x, y) => Math.max(step(0.055, 0.035, len(x - 0.36, y - 0.03)), x > 0.1 ? step(0.03, 0.014, Math.abs(y + 0.1 + 0.12 * (x - 0.2))) : 0) },
      { d: (x, y, z) => Math.min(cap(x, y, z, [-0.84, 0.1, 0], [-1.06, 0.42, 0.12], 0.09, 0.05), cap(x, y, z, [-0.84, 0.1, 0], [-1.16, -0.1, 0.12], 0.09, 0.05)), col: [0.26, 0.38, 0.44], lines: (x) => x * 14 },
      { d: (x, y, z) => cap(x, y, z, [0.1, -0.24, 0.3], [-0.14, -0.6, 0.42], 0.12, 0.04), col: [0.26, 0.38, 0.44], lines: along(14) },
    ], -0.06, 0.16, 0, 0.92),
    { d: (x, y, z) => box(x, y + 0.9 - 0.06 * sin(x * 7 + 1), z - 0.2, 1.05, 0.14, 0.24, 0.06) * 0.8, col: SEA, lines: (x, y) => (y - 0.06 * sin(x * 7 + 1)) * 13 },
    ...[[-0.72, -0.52, 0.13], [-0.5, -0.66, 0.17], [0.06, -0.68, 0.17], [0.34, -0.54, 0.13], [-0.86, -0.7, 0.1], [0.56, -0.7, 0.12]].map(([a, b, r]) => ({ d: (x, y, z) => len(x - a, y - b, z - 0.34) - r, col: [0.95, 0.96, 0.9], lines: (x, y) => (x + y) * 9, dark: -0.18 })),
  ],
  bomb: () => [ // A round pot with a short fuse, sinking into its own smoke.
    ...pose([
      { d: (x, y, z) => len(x, y, z) - 0.5, col: [0.2, 0.19, 0.22], lines: (x, y) => len(x + 0.25, y - 0.25) * 12, dark: -0.02 },
      { d: (x, y, z) => drum(x, y - 0.5, z, 0.17, 0.09), col: IRON, lines: up(18) },
      { d: (x, y, z) => cap(x, y, z, [0, 0.56, 0], [0.16, 0.84, 0], 0.045), col: BONE, lines: along(16) },
    ], 0.05, 0.12, 0, -0.35),
    { d: (x, y, z) => { const t = Math.atan2(y - 0.92, x - 0.5), r = len(x - 0.5, y - 0.92); return Math.max(r - 0.12 - 0.1 * Math.pow(Math.abs(cos(t * 3)), 5), Math.abs(z - 0.3) - 0.03) * 0.5; }, col: [1, 0.66, 0.2], dark: -0.3 },
    puffs([[-0.72, -0.5, 0.34], [-0.28, -0.72, 0.34], [0.3, -0.7, 0.36], [0.76, -0.48, 0.3], [-0.9, -0.12, 0.17], [0.9, -0.06, 0.15], [0, -0.6, 0.3]], 0.25, [0.5, 0.48, 0.53]),
  ],
  fog: () => [ // A bank of fog on the sea, and only the tops of two masts to say that there is a ship.
    ...[[-0.1, 0.3], [0.32, 0.36]].flatMap(([x0, h]) => [{ d: (x, y, z) => cap(x, y, z, [x0, -0.4, -0.2], [x0, h + 0.5, -0.2], 0.04), col: DARK }, { d: (x, y, z) => box(x - x0, y - h - 0.1, z + 0.16, 0.22, 0.17, 0.03), col: [0.3, 0.29, 0.33], lines: up(14) }]),
    puffs([[-0.7, -0.24, 0.3], [-0.3, -0.02, 0.36], [0.2, 0.02, 0.34], [0.68, -0.2, 0.32], [-0.5, -0.5, 0.32], [0.04, -0.44, 0.4], [0.52, -0.5, 0.32]], 0.15, [0.8, 0.82, 0.86]),
    { d: (x, y, z) => box(x, y + 0.86 - 0.05 * sin(x * 7 + 1), z - 0.3, 1.05, 0.13, 0.15, 0.05) * 0.8, col: SEA, lines: (x, y) => (y - 0.05 * sin(x * 7 + 1)) * 13 },
  ],
};
