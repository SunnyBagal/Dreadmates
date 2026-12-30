// Paper, signal cloth, planking, plates and key caps: what words are written on.
import { blur, clamp, fbm, mix, noise, over, sheet, step } from './grain.mjs';
import { MATERIAL, S, ball, box, forge, rivets } from './metal.mjs';
const { BRONZE } = MATERIAL;

/** A torn scrap, `w` by `h`, with 8 dots of room round it. `cloth` is a red signal flag, otherwise it is the map the logo is painted on. */
export function scrap(w, h, seed, cloth = false) {
  const W = w * S, H = h * S, out = sheet(W, H), cover = new Float32Array(W * H), deep = new Float32Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = i / S, y = j / S, tear = (noise(x * 0.05, y * 0.05, seed) - 0.5) * 5 + (noise(x * 0.28, y * 0.28, seed + 1) - 0.5) * 3.4 + (noise(x * 1.1, y * 1.1, seed + 2) - 0.5) * 1.3 + step(0.7, 0.85, noise(x * 0.085, y * 0.085, seed + 3)) * 5;
    const d = box(x, y, 9, 8, w - 9, h - 11, 1) + tear + 1.5; deep[j * W + i] = -d; cover[j * W + i] = clamp(0.5 - d * S);
  }
  const under = blur(cover, W, H, 2 * S);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const k = j * W + i, o = k * 4, x = i / S, y = j / S, d = deep[k];
    over(out.d, o, 0.04, 0.02, 0.01, clamp(under[Math.max(0, j - 2 * S) * W + i] * 0.95));
    if (cover[k] <= 0) continue;
    const grain = noise(x * 2.4, y * 2.4, seed + 5) - 0.5, soft = fbm(x * 0.022, y * 0.03, seed + 6), stain = step(0.56, 0.78, fbm(x * 0.03 + 9, y * 0.045, seed + 7)), burn = step(9, 0, d + (fbm(x * 0.12, y * 0.12, seed + 8) - 0.5) * 9), char = step(2.2, 0, d + grain * 1.5);
    let c;
    if (cloth) {
      const weave = 0.5 * Math.sin(x * 4.4 + 1.5 * noise(x * 0.2, y * 0.2, seed)) + 0.5 * Math.sin(y * 4.4), sag = fbm(x * 0.018 + y * 0.012, y * 0.05, seed + 9);
      const l = 0.62 + sag * 0.62 + weave * 0.075 + grain * 0.16; c = [0.56 * l, 0.085 * l, 0.06 * l].map((v, q) => mix(v, [0.21, 0.04, 0.03][q], stain * 0.55));
    } else {
      const fibre = noise(x * 0.35, y * 2.6, seed + 10) - 0.5, fold = Math.exp(-(((x - w * 0.5 + (y - h / 2) * 0.05) * 0.9) ** 2)) + Math.exp(-(((y - h * 0.52) * 0.9) ** 2)), l = 0.92 + (soft - 0.5) * 0.4 + grain * 0.13 + fibre * 0.07 - fold * 0.09;
      c = [0.91 * l, 0.77 * l, 0.52 * l].map((v, q) => mix(v, [0.62, 0.42, 0.2][q] * l, stain * 0.5));
    }
    c = c.map((v, q) => mix(mix(v, (cloth ? [0.22, 0.03, 0.025] : [0.47, 0.26, 0.1])[q], burn * 0.72), (cloth ? [0.1, 0.015, 0.01] : [0.16, 0.075, 0.03])[q], char));
    over(out.d, o, ...c.map((v) => clamp(v)), cover[k]);
  }
  return out;
}
/** Tarred deck planks that repeat without a seam, `n` page dots square. Dark enough for pale words. */
export function planking(n, seed) {
  const N = n * 2, out = sheet(N, N), rows = 4, tall = n / rows, wrap = (f, x) => { const t = x / n; return mix(f(x), f(x - n), step(0.8, 1, t)); };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = i / 2, y = j / 2, row = Math.floor(y / tall), v = y - row * tall, joint = (row * 67 + 23) % n, dx = Math.abs(((x - joint + n * 1.5) % n) - n / 2), hue = noise(row * 7.3, 2, seed);
    const g = wrap((q) => fbm(q * 0.03 + row * 11, v * 0.55 + noise(q * 0.03, v * 0.06, seed + row) * 4, seed + row, 5), x), fine = wrap((q) => noise(q * 0.16, v * 2.6, seed + 20 + row), x), speck = noise(i * 0.7, j * 0.7, seed + 30);
    let l = 0.46 + g * 0.8 + (fine - 0.5) * 0.3 + (speck - 0.5) * 0.26 + (hue - 0.5) * 0.24; l *= 1 - 0.78 * step(1.5, 0.3, Math.min(v, tall - v)) - 0.62 * step(1.2, 0.2, dx); l += 0.22 * step(1.3, 1.9, v) * step(3, 2.2, v);
    const nail = Math.min(...[-5, 5].flatMap((a) => [0.25, 0.75].map((b) => Math.hypot(((x - joint + n * 1.5) % n) - n / 2 - a, v - b * tall))));
    l = mix(l, 0.3 + 0.5 * step(0.3, -1, nail - 1.4), step(1.9, 1.3, nail));
    out.d.set([clamp(0.215 * l), clamp(0.13 * l), clamp(0.08 * l), 1], (j * N + i) * 4);
  }
  return out;
}
/** The iron edge of a board, in nine pieces: corners of 30 dots strapped with bronze, sides that repeat. The middle is open. */
export function edging(n = 150, seed = 21) {
  const a = 8, z = n - 10, t = 10, parts = [{ at: (x, y) => Math.max(box(x, y, a, a, z, z, 3), -box(x, y, a + t, a + t, z - t, z - t, 1)), high: 2.4, edge: 2 }, { at: (x, y) => Math.max(box(x, y, a + t - 2.4, a + t - 2.4, z - t + 2.4, z - t + 2.4, 1.5), -box(x, y, a + t, a + t, z - t, z - t, 1)), high: 0.9, edge: 0.7, base: 1.6 }];
  const spots = [];
  for (const [cx, sx] of [[a, 1], [z, -1]]) for (const [cy, sy] of [[a, 1], [z, -1]]) {
    parts.push({ at: (x, y) => { const p = (x - cx) * sx, q = (y - cy) * sy; return Math.max(Math.min(box(p, q, -2, -2, 24, t + 1.5, 2.5), box(p, q, -2, -2, t + 1.5, 24, 2.5), Math.max((p + q - 27) * 0.707, -p, -q)), -Math.min(p, q) - 2); }, high: 2.4, edge: 1.8, base: 2, of: BRONZE });
    spots.push([cx + 4.6 * sx, cy + 4.6 * sy], [cx + 19 * sx, cy + 4.6 * sy], [cx + 4.6 * sx, cy + 19 * sy]);
  }
  for (const m of [0.36, 0.64]) for (const c of [a + t / 2 - 0.8, z - t / 2 + 0.8]) { spots.push([mix(a, z, m), c], [c, mix(a, z, m)]); }
  return forge(n, n, [...parts, ...rivets(spots, 2.1, 0, 1.8, 3.8)], { seed, rust: 0.6 });
}
/** A plate to press, in nine pieces with ends of 16 dots. Bronze for the one that matters, tarred wood in an iron band for the rest. */
export function plate(w, h, seed, bronze) {
  const x0 = 5, y0 = 4, x1 = w - 5, y1 = h - 7, face = (x, y) => box(x, y, x0, y0, x1, y1, 3.5), nails = rivets([[x0 + 5.5, y0 + 5.5], [x1 - 5.5, y0 + 5.5], [x0 + 5.5, y1 - 5.5], [x1 - 5.5, y1 - 5.5]], 1.7, 0, 1.5, 3);
  if (bronze) { const o = forge(w, h, [{ at: face, high: 2.6, edge: 2.4, of: BRONZE }, { at: (x, y) => box(x, y, x0 + 3.2, y0 + 3.2, x1 - 3.2, y1 - 3.2, 2), cut: false, high: -0.9, edge: 1.4, base: 2.6, of: BRONZE }, ...nails], { seed, rust: 0.3, chip: 0.7 });
    // Rubbed bright by hands, so dark letters stand out on it.
    for (let k = 0; k < o.d.length; k++) if (k % 4 < 3) o.d[k] = clamp(o.d[k] * 1.28 + (k % 4 === 0 ? 0.06 : k % 4 === 1 ? 0.045 : 0.01) * (o.d[k - (k % 4)] > 0.35 ? 1 : 0));
    return o; }
  const out = forge(w, h, [{ at: (x, y) => Math.max(face(x, y), -box(x, y, x0 + 4, y0 + 4, x1 - 4, y1 - 4, 1.5)), high: 2, edge: 1.6 }], { seed, rust: 0.62, chip: 0.7 }), wood = planking(128, seed + 3);
  // The wood lies under the band.
  for (let j = 0; j < out.h; j++) for (let i = 0; i < out.w; i++) {
    const x = i / S, y = j / S, d = box(x, y, x0 + 2, y0 + 2, x1 - 2, y1 - 2, 2), k = (j * out.w + i) * 4; if (d > 0) continue;
    const q = ((8 + Math.floor((y / h) * 48)) * wood.w + (Math.floor(x * 2) % wood.w)) * 4, was = [...out.d.subarray(k, k + 4)], l = 1.25 - 0.5 * step(-6, -1, box(x, y, x0 + 4, y0 + 4, x1 - 4, y1 - 4)), inner = step(0.4, -0.6, box(x, y, x0 + 4, y0 + 4, x1 - 4, y1 - 4, 1.5));
    out.d.set([wood.d[q] * l, wood.d[q + 1] * l, wood.d[q + 2] * l, 0.95], k); over(out.d, k, was[0], was[1], was[2], was[3] * (1 - inner));
  }
  return out;
}
/** A key: worn bone set in iron. Nine pieces, ends of 9 dots. */
export function key(n = 30, seed = 31) {
  const a = 2.5, z = n - 3.5, out = forge(n, n, [{ at: (x, y) => Math.max(box(x, y, a, a - 0.5, z, z, 4.5), -box(x, y, a + 2.8, a + 2.3, z - 2.8, z - 3.4, 3)), high: 1.9, edge: 1.3 }], { seed, rust: 0.55, chip: 0.45 });
  for (let j = 0; j < out.h; j++) for (let i = 0; i < out.w; i++) {
    const x = i / S, y = j / S, d = box(x, y, a + 2.8, a + 2.3, z - 2.8, z - 3.4, 3), k = (j * out.w + i) * 4, inn = step(0.4, -0.4, d); if (inn <= 0) continue;
    const was = [...out.d.subarray(k, k + 4)], l = 0.93 + (fbm(x * 0.2, y * 0.6, seed) - 0.5) * 0.3 + (noise(x * 1.6, y * 1.6, seed) - 0.5) * 0.12 - 0.35 * step(-2.4, 0, d) + 0.05 * step(8, 4, y), crack = step(0.02, 0.004, Math.abs(fbm(x * 0.13, y * 0.16, seed + 4, 3) - 0.47)) * 0.3;
    out.d.set([0.95 * l, 0.87 * l, 0.69 * l, 1].map((v, q) => (q < 3 ? clamp(v * (1 - crack)) : 1)), k); over(out.d, k, was[0], was[1], was[2], was[3] * (1 - inn));
  }
  return out;
}
/** A round port, `n` across, for a picture that fills up again: bronze ring, eight bolts, dark behind. */
export function port(n = 64, seed = 41) {
  const c = n / 2, r = c - 6, out = forge(n, n, [{ at: (x, y) => Math.max(ball(x, y, c, c - 1, r), -ball(x, y, c, c - 1, r - 6.5)), high: 2.8, edge: 2.4, of: BRONZE }, { at: (x, y) => Math.max(ball(x, y, c, c - 1, r - 5.2), -ball(x, y, c, c - 1, r - 6.8)), high: 1, edge: 0.7, base: 1.6 },
    ...rivets(Array.from({ length: 8 }, (_, i) => [c + Math.cos((i + 0.5) * Math.PI / 4) * (r - 2.9), c - 1 + Math.sin((i + 0.5) * Math.PI / 4) * (r - 2.9)]), 1.6, 0, 1.5, 3.4)], { seed, rust: 0.48 });
  for (let j = 0; j < out.h; j++) for (let i = 0; i < out.w; i++) {
    const x = i / S, y = j / S, d = ball(x, y, c, c - 1, r - 6.5), k = (j * out.w + i) * 4; if (d > 0.5) continue;
    const was = [...out.d.subarray(k, k + 4)], l = 0.8 + fbm(x * 0.1, y * 0.1, seed) * 0.9 - 0.4 * step(-6, 0, d), inn = step(0.4, -0.4, d); out.d.set([0.105 * l, 0.085 * l, 0.07 * l, 0.9], k); over(out.d, k, was[0], was[1], was[2], was[3] * (1 - inn));
  }
  return out;
}
/** A turned bronze knob, for sliders and switches. */
export const knob = (n = 24, seed = 51) => forge(n, n, [{ at: (x, y) => ball(x, y, n / 2, n / 2 - 1, n / 2 - 3), high: 3, edge: 3, dome: true, of: BRONZE }, { at: (x, y) => Math.max(ball(x, y, n / 2, n / 2 - 1, n / 2 - 5.5), -ball(x, y, n / 2, n / 2 - 1, n / 2 - 7.2)), high: -0.8, edge: 0.8, base: 3, of: BRONZE }, ...rivets([[n / 2, n / 2 - 1]], 2.6, BRONZE, 1.4, 3)], { seed, rust: 0.25, chip: 0.4 });
/** Wear for the compass: grain, scratches and old green laid thinly over its bronze ring, which is drawn in index.html. */
export function wear(n = 368, seed = 61) {
  const out = sheet(n, n), high = new Float32Array(n * n), k1 = 176 / n; // The compass is drawn 176 across.
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = i * k1, y = j * k1; let c = 0; for (let q = 0; q < 3; q++) c = Math.max(c, step(0.025, 0, Math.abs(noise(x * 0.09 + q * 31, y * 0.16 + q * 7, seed + q) - 0.5)) * step(0.55, 0.7, noise(x * 0.12, y * 0.12, seed + 9 + q))); high[j * n + i] = fbm(x * 0.35, y * 0.35, seed + 3) * 1.2 + noise(x * 1.7, y * 1.7, seed + 4) * 0.22 - c * 0.5; }
  for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) {
    const x = (i + 0.5) * k1 - 88, y = (j + 0.5) * k1 - 88, r = Math.hypot(x, y), ring = step(61, 62.5, r) * step(73, 71, r); if (ring <= 0) continue;
    const k = j * n + i, slope = (high[k + 1] - high[k - 1]) * 0.4 + (high[k + n] - high[k - n]) * 0.7, old = step(0.5, 0.75, fbm(x * 0.06, y * 0.06, seed + 5)), o = k * 4;
    over(out.d, o, 0.2, 0.2, 0.12, old * 0.4 * ring);
    if (slope > 0) over(out.d, o, 1, 0.82, 0.52, clamp(slope * 1.5) * 0.55 * ring); else over(out.d, o, 0.1, 0.045, 0.02, clamp(-slope * 1.9) * 0.7 * ring);
  }
  return out;
}
