// Small pictures in the manner of an old engraving coloured by hand. Each is a solid shape; light on it decides how thick
// the engraver's lines run, the lines follow the form, and thin washes of colour lie loosely over them.
import { clamp, blur, fbm, mix, noise, over, sheet, step } from './grain.mjs';

export const CELL = 144;
const INK = [0.13, 0.07, 0.045];
/** Renders `parts` (see icons.mjs) into one cell. Shapes stand in a box from -1.1 to 1.1, y up, z toward us. */
export function engrave(parts, seed) {
  const n = CELL * 2, N = n * n, at = new Float32Array(N).fill(-99), of = new Int16Array(N).fill(-1), ink = new Float32Array(N), tone = new Float32Array(N), nz = new Float32Array(N), who = { i: 0 };
  const map = (x, y, z) => { let d = 99; for (let i = 0; i < parts.length; i++) { const v = parts[i].d(x, y, z); if (v < d) { d = v; who.i = i; } } return d; };
  const L = [-0.52, 0.62, 0.59];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = ((i + 0.5) / n - 0.5) * 2.3, y = (0.5 - (j + 0.5) / n) * 2.3, k = j * n + i; let z = 1.6, d = 0, hit = false;
    for (let s = 0; s < 110; s++) { d = map(x, y, z); if (d < 0.0025) { hit = true; break; } z -= Math.max(d * 0.8, 0.003); if (z < -1.7) break; }
    if (!hit) continue;
    const m = who.i, p = parts[m], e = 0.006, a = map(x + e, y, z) - map(x - e, y, z), b = map(x, y + e, z) - map(x, y - e, z), c = map(x, y, z + e) - map(x, y, z - e), l = 1 / (Math.hypot(a, b, c) || 1), X = a * l, Y = b * l, Z = c * l;
    let sun = 1; for (let t = 0.05; t < 1.3;) { const h = map(x + X * 0.02 + L[0] * t, y + Y * 0.02 + L[1] * t, z + Z * 0.02 + L[2] * t); sun = Math.min(sun, (7 * h) / t); if (sun < 0.02) break; t += clamp(h, 0.03, 0.15); }
    let near = 0; for (const h of [0.06, 0.14, 0.26]) near += (h - map(x + X * h, y + Y * h, z + Z * h)) * (0.9 - h);
    const df = Math.max(0, X * L[0] + Y * L[1] + Z * L[2]) * clamp(sun), v = clamp(0.16 + 0.2 * (Y * 0.5 + 0.5) + df * 0.86 - clamp(near * 1.7) * 0.42);
    at[k] = z; of[k] = m; tone[k] = v; nz[k] = Z;
    // The lines. They swell in the dark and die away in the light. A second set crosses them in the deepest shade.
    const u = p.lines ? p.lines(x, y, z) : (x * 0.35 + y * 1) * 9, shake = (noise(x * 6, y * 6, seed) - 0.5) * 0.24, w = clamp((0.86 - v) * 0.78 + (p.dark ?? 0)), line = Math.abs((((u + shake) % 1) + 1) % 1 - 0.5) * 2;
    let q = w > 0.05 ? step(w + 0.16, w - 0.12, line) : 0;
    if (v < 0.36) { const u2 = (x * 0.8 - y * 0.6) * 9 + shake, l2 = Math.abs(((u2 % 1) + 1) % 1 - 0.5) * 2; q = Math.max(q, step(0.62 - v, 0.36 - v, l2)); }
    if (p.mark) q = Math.max(q, p.mark(x, y, z));
    ink[k] = q * (0.72 + 0.28 * step(0.25, 0.5, noise(x * 22, y * 22, seed + 3)));
  }
  // Outlines: where one thing ends before another, thicker on the side away from the light.
  const edge = new Float32Array(N);
  for (let j = 2; j < n - 2; j++) for (let i = 2; i < n - 2; i++) { const k = j * n + i; let e = 0; for (const [a, b, s] of [[1, 0, 1.3], [-1, 0, 0.75], [0, 1, 1.3], [0, -1, 0.75], [1, 1, 1.2], [-1, -1, 0.7], [1, -1, 0.9], [-1, 1, 0.9]]) { const o = k + (b * n + a) * 2, o1 = k + b * n + a; if (of[k] >= 0 && (of[o] < 0 || at[o] < at[k] - 0.11)) e = Math.max(e, s); else if (of[k] >= 0 && of[o1] !== of[k] && at[o1] <= at[k]) e = Math.max(e, 0.85); } edge[k] = e; }
  const lines = blur(edge, n, n, 1), cover = new Float32Array(N); for (let k = 0; k < N; k++) cover[k] = of[k] >= 0 ? 1 : 0;
  const halo = blur(cover, n, n, 4), out = sheet(CELL, CELL);
  for (let J = 0; J < CELL; J++) for (let I = 0; I < CELL; I++) {
    let r = 0, g = 0, b = 0, a = 0, h = 0;
    for (const [q, s] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const i = I * 2 + q, j = J * 2 + s, k = j * n + i; h += clamp(halo[k] * 1.9 - 0.12) / 4; const pull = clamp(lines[k] * 1.5);
      if (of[k] < 0) { if (pull > 0.1) { a += pull / 4; r += INK[0] * pull / 4; g += INK[1] * pull / 4; b += INK[2] * pull / 4; } continue; }
      const x = i / n, y = j / n, p = parts[of[k]], v = tone[k], wash = fbm(x * 7, y * 7, seed + 11, 4), grain = noise(i * 0.42, j * 0.42, seed + 13);
      // Three strengths of wash; the lightest leaves the paper nearly bare.
      const band = v > 0.8 ? 0.5 : v > 0.42 ? 0.86 : 1.02, much = clamp(band + (wash - 0.5) * 0.75), dim = mix(0.62, 1.06, step(0.05, 0.75, v)) * (0.9 + grain * 0.2), hue = p.tint ? p.tint(((i + 0.5) / n - 0.5) * 2.3, (0.5 - (j + 0.5) / n) * 2.3, at[k]) : p.col;
      const c = [0.97, 0.9, 0.74].map((w, t) => mix(w, hue[t], much) * dim), i1 = clamp(ink[k] * 0.86 + pull);
      a += 0.25; r += mix(c[0], INK[0], i1) / 4; g += mix(c[1], INK[1], i1) / 4; b += mix(c[2], INK[2], i1) / 4;
    }
    const o = (J * CELL + I) * 4; over(out.d, o, 0.05, 0.03, 0.02, h * 0.5); if (a > 0) over(out.d, o, r / a, g / a, b / a, a);
  }
  return out;
}
