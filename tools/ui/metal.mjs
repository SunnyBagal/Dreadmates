// Forged iron, bronze, timber and glass: shapes given as heights, then lit, rusted, scratched and chipped.
import { blur, clamp, dice, fbm, mix, noise, over, sheet, step } from './grain.mjs';

/** Dots baked for each one on the page. */
export const S = 3;
/** Distance to a box with rounded corners: below zero inside. */
export const box = (x, y, x0, y0, x1, y1, r = 0) => { const a = Math.abs(x - (x0 + x1) / 2) - (x1 - x0) / 2 + r, b = Math.abs(y - (y0 + y1) / 2) - (y1 - y0) / 2 + r; return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - r; };
export const ball = (x, y, cx, cy, r) => Math.hypot(x - cx, y - cy) - r;

const IRON = 0, BRONZE = 1;
export const MATERIAL = { IRON, BRONZE };
/**
 * Works a piece of metal `w` by `h` page dots. `parts` lie one over the other: `at(x, y)` is the distance to the edge,
 * `high` its height, `edge` how wide the bevel is, `of` its metal, `cut` a hole right through. `rust` runs from 0 to 1.
 */
export function forge(w, h, parts, { seed = 1, rust = 0.5, chip = 0.9, shade = 0.75 } = {}) {
  const W = Math.round(w * S), H = Math.round(h * S), n = W * H, out = sheet(W, H), high = new Float32Array(n), cover = new Float32Array(n), of = new Uint8Array(n), r = dice(seed * 977 + 3);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = (i + 0.5) / S, y = (j + 0.5) / S, k = j * W + i;
    // The edges wander a little, and here and there a bite is missing.
    const wander = (noise(x * 0.32, y * 0.32, seed) - 0.5) * chip + (noise(x * 1.3, y * 1.3, seed + 5) - 0.5) * 0.55 * chip, bite = step(0.7, 0.86, noise(x * 0.24, y * 0.24, seed + 9)) * 1.3 * chip;
    for (const p of parts) {
      const d = p.at(x, y) + (p.true ? 0 : p.cut ? -wander * 0.8 - bite * 0.5 : wander + bite);
      if (p.cut) { cover[k] = Math.min(cover[k], clamp(d * S + 0.5)); if (d < (p.edge ?? 1)) high[k] = Math.min(high[k], p.high * step(-0.2, p.edge ?? 1, d)); continue; }
      const c = clamp(0.5 - d * S); if (c <= 0) continue;
      const t = clamp(-d / (p.edge ?? 1.5)), up = p.dome ? Math.sqrt(1 - (1 - t) * (1 - t)) : t * (2 - t);
      high[k] = mix(high[k], (p.base ?? 0) + p.high * up, c); cover[k] = Math.max(cover[k], c); if (c > 0.5) of[k] = p.of ?? IRON;
    }
  }
  const smooth = blur(high, W, H, 2.2 * S), rough = new Float32Array(n), rot = new Float32Array(n);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = i / S, y = j / S, k = j * W + i, low = clamp((smooth[k] - high[k]) * 0.9);
    // Rust gathers in the corners and runs down from them.
    let v = fbm(x * 0.075, y * 0.11, seed + 31, 5) * 0.72 + fbm(x * 0.5, y * 0.16, seed + 41, 3) * 0.28 + low * 0.35;
    v = step(0.7 - rust * 0.42, 0.9 - rust * 0.42, v); rot[k] = of[k] === BRONZE ? v * 0.8 : v;
    const dent = fbm(x * 0.2, y * 0.2, seed + 51, 3) * 1.1, pit = noise(x * 1.1, y * 1.1, seed + 61) * 0.16 + noise(x * 2.9, y * 2.9, seed + 63) * 0.06;
    rough[k] = high[k] + dent * (of[k] === BRONZE ? 0.3 : 1) + pit * (of[k] === BRONZE ? 0.25 + rot[k] * 0.8 : 0.8 + rot[k] * 3.2);
  }
  // Scratches: short, mostly along the piece.
  for (let q = 0; q < (w * h) / 95; q++) {
    let x = r() * W, y = r() * H; const a = (r() - 0.5) * 0.9 + (r() < 0.25 ? 1.2 : 0), len = (3 + r() * 13) * S, deep = 0.08 + r() * 0.24;
    for (let s = 0; s < len; s++) { const i = Math.round(x), j = Math.round(y); if (i > 0 && j > 0 && i < W && j < H) rough[j * W + i] -= deep * Math.sin((s / len) * Math.PI); x += Math.cos(a); y += Math.sin(a); }
  }
  // What it throws on whatever lies behind it, so that it stands clear of a bright sky.
  const under = blur(cover, W, H, 1.1 * S);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const k = j * W + i, o = k * 4, s = under[Math.max(0, j - Math.round(1.3 * S)) * W + i]; over(out.d, o, 0.04, 0.025, 0.015, clamp(s * 1.25) * shade);
    if (cover[k] <= 0) continue;
    const a = rough[k - (i > 0 ? 1 : 0)], b = rough[k + (i < W - 1 ? 1 : 0)], c = rough[k - (j > 0 ? W : 0)], e = rough[k + (j < H - 1 ? W : 0)];
    const nx = (a - b) * S * 0.5, ny = (c - e) * S * 0.5, l = 1 / Math.hypot(nx, ny, 1), X = nx * l, Y = ny * l, Z = l;
    const lit = Math.max(0, X * -0.42 + Y * -0.68 + Z * 0.6), up = clamp(0.5 - Y * 0.7), hx = -0.23, hy = -0.38, hz = 0.895, spec = Math.max(0, X * hx + Y * hy + Z * hz);
    const x = i / S, y = j / S, edge = clamp((high[k] - smooth[k]) * 0.75 - 0.12), low = clamp((smooth[k] - high[k]) * 0.8), fine = noise(x * 2.2, y * 2.2, seed + 71), big = fbm(x * 0.12, y * 0.12, seed + 81, 3), v = rot[k], brass = of[k] === BRONZE;
    const g = brass ? 0.88 + fine * 0.22 : 0.72 + fine * 0.5;
    let R, G, B;
    if (brass) { // The compass's bronze, with green in the corners.
      R = mix(0.44, 0.62, big) * g; G = mix(0.275, 0.4, big) * g; B = mix(0.15, 0.215, big) * g;
      const old = clamp(v * 0.9); R = mix(R, 0.24 + fine * 0.1, old * 0.75); G = mix(G, 0.21 + fine * 0.13, old * 0.75); B = mix(B, 0.135 + fine * 0.1, old * 0.75);
      const green = clamp(low * 1.5) * step(0.42, 0.68, big); R = mix(R, 0.24, green * 0.6); G = mix(G, 0.42, green * 0.6); B = mix(B, 0.33, green * 0.6);
    } else {
      R = mix(0.27, 0.4, big) * g; G = mix(0.24, 0.35, big) * g; B = mix(0.215, 0.31, big) * g;
      const f = fbm(x * 0.7, y * 0.7, seed + 91, 3), hot = step(0.35, 0.72, f);
      R = mix(R, mix(0.32, 0.68, hot) * g, v); G = mix(G, mix(0.145, 0.315, hot) * g, v); B = mix(B, mix(0.075, 0.115, hot) * g, v);
    }
    const shine = (brass ? 0.72 : 0.3) * (1 - v * (brass ? 0.6 : 0.88)), hue = brass ? [1, 0.82, 0.5] : [0.95, 0.97, 1], bare = edge * (1 - v * 0.75);
    R = mix(R, brass ? 0.82 : 0.5, bare * 0.5); G = mix(G, brass ? 0.58 : 0.46, bare * 0.5); B = mix(B, brass ? 0.32 : 0.41, bare * 0.5);
    const light = 0.28 + up * 0.3 + lit * (brass ? 1 : 1.05), p = (spec ** 26) * shine * 0.8 + (spec ** 7) * shine * 0.16, dark = 1 - low * 0.55;
    R = (R * light + p * hue[0]) * dark; G = (G * light + p * hue[1]) * dark; B = (B * light + p * hue[2]) * dark;
    // A dark line where the piece ends, as on the compass.
    const rim = step(0.35, 1, blurAt(cover, W, H, i, j)); R *= mix(0.3, 1, rim); G *= mix(0.27, 1, rim); B *= mix(0.25, 1, rim);
    over(out.d, o, clamp(R), clamp(G), clamp(B), cover[k]);
  }
  return out;
}
function blurAt(c, W, H, i, j) { let s = 0; const q = S; for (const [a, b] of [[-q, 0], [q, 0], [0, -q], [0, q], [0, 0]]) { const x = i + a, y = j + b; s += x < 0 || y < 0 || x >= W || y >= H ? 0 : c[y * W + x]; } return s / 5; }
/** Rivets along a line. */
export const rivets = (spots, r = 1.9, of = IRON, high = 1.7, base = 2.4) => spots.map(([x, y]) => ({ at: (a, b) => ball(a, b, x, y, r), high, edge: r, dome: true, base, of, true: true }));
