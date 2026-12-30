// Black cloth, signal cloth, gilt plates and key caps: what words are written on.
import { blur, clamp, fbm, mix, noise, over, sheet, step } from './grain.mjs';
import { MATERIAL, S, ball, box, forge, rivets } from './metal.mjs';
const { BRONZE } = MATERIAL;

/** A torn scrap, `w` by `h`, with 8 dots of room round it. It is black sacking with a scorched edge, or with `cloth` a red signal flag. */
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
      const weave = Math.max(0, Math.sin(x * 2.6 + noise(x * 0.2, y * 0.2, seed))) * Math.max(0, Math.sin(y * 2.6)), l = 0.7 + (soft - 0.5) * 0.9 + weave * 0.55 + grain * 0.25;
      c = [0.082 * l, 0.066 * l, 0.056 * l];
    }
    c = c.map((v, q) => mix(mix(v, (cloth ? [0.22, 0.03, 0.025] : [0.15, 0.065, 0.025])[q], burn * 0.72), (cloth ? [0.1, 0.015, 0.01] : [0.03, 0.015, 0.01])[q], char));
    over(out.d, o, ...c.map((v) => clamp(v)), cover[k] * (cloth ? 1 : 0.93));
    // Here and there the edge still burns.
    if (!cloth) { const live = step(2, 0.4, Math.abs(d - 0.7)) * step(0.5, 0.72, fbm(x * 0.045, y * 0.07, seed + 12)) * (0.4 + noise(x * 0.9, y * 0.9, seed + 13)); over(out.d, o, 1, 0.42 + 0.35 * live, 0.1 + 0.2 * live, clamp(live) * cover[k]); }
  }
  return out;
}
/** Gold leaf rubbed on by hand: how much of it is left at a spot, and its colour there. */
const leaf = (x, y, seed) => ({ left: step(0.3, 0.52, fbm(x * 0.09, y * 0.09, seed) * 0.7 + noise(x * 0.8, y * 0.8, seed + 1) * 0.3), hue: [0.93, 0.68, 0.3].map((v, q) => v * (0.62 + 0.62 * fbm(x * 0.16, y * 0.4, seed + 2 )) + [0.06, 0.05, 0.03][q] * noise(x * 2, y * 2, seed + 3)) });
/** The hem of a hanging, in nine pieces with ends of 30 dots: loose threads, scorched cloth and a worn line of gold. The middle is open. */
export function hem(n = 150, seed = 21) {
  const N = n * S, out = sheet(N, N), a = 9;
  // The sides repeat, so what frays along them comes round again.
  const rag = (q, t, k) => { const w = n - 60, u = ((q - 30) % w + w) % w, f = (v) => noise(v * 0.5, t * 0.35, seed + k) * 0.6 + noise(v * 2.1, t * 0.8, seed + k + 1) * 0.4, m = step(0.8, 1, u / w); return q < 30 || q > n - 30 ? f(q + 200) : mix(f(u), f(u - w), m); };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = (i + 0.5) / S, y = (j + 0.5) / S, d = box(x, y, a, a, n - a, n - a, 2), side = Math.abs(x - n / 2) > Math.abs(y - n / 2), along = side ? y : x, k = (j * N + i) * 4, meet = step(0, 6, Math.abs(Math.abs(x - n / 2) - Math.abs(y - n / 2))), fray = mix(0.5, rag(along, d, side ? 3 : 7), meet) * 7 - 2.4;
    if (d > -11) over(out.d, k, 0.012, 0.007, 0.005, clamp(1 - (d + 11) / 11) * 0 + step(-22, -2, d) * 0.62 * step(3, -1, d));
    const on = clamp((fray - d) * 1.4); if (d > -4) over(out.d, k, 0.045, 0.036, 0.03, on * (0.75 + 0.25 * noise(x * 2, y * 2, seed)));
    const g = leaf(x + (side ? 90 : 0), y, seed + 4), line = step(0.85, 0.35, Math.abs(d + 7)) * (0.3 + 0.7 * g.left), thin = step(0.55, 0.2, Math.abs(d + 9.6)) * 0.45 * g.left;
    over(out.d, k, ...g.hue.map((v) => clamp(v)), Math.max(line, thin));
  }
  return out;
}
/** Something to press, in nine pieces with ends of 16 dots. Rubbed gold for the one that matters, black cloth inside a worn gold line for the rest. */
export function plate(w, h, seed, gold) {
  const W = w * S, H = h * S, out = sheet(W, H), cover = new Float32Array(W * H);
  const torn = (x, y) => { const ends = step(18, 4, Math.min(x, w - x)); return box(x, y, 5, 4, w - 5, h - 7, 1.5) + (noise(x * 0.25, y * 0.9, seed) - 0.5) * (gold ? 1.6 + ends * 5 : 1.4) + (noise(x * 1.2, y * 2.4, seed + 1) - 0.5) * 1.3 + (gold ? ends * 0.8 : 0); };
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) cover[j * W + i] = clamp(0.5 - torn((i + 0.5) / S, (j + 0.5) / S) * S * 0.7);
  const under = blur(cover, W, H, 1.6 * S);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = (i + 0.5) / S, y = (j + 0.5) / S, k = j * W + i, o = k * 4, v = (y - 4) / (h - 11), d = torn(x, y);
    over(out.d, o, 0.02, 0.01, 0.006, clamp(under[Math.max(0, j - S) * W + i] * 0.95));
    if (cover[k] <= 0) continue;
    if (gold) {
      const brush = fbm(x * 0.035, y * 1.5, seed + 2, 5), fine = noise(x * 0.3, y * 4, seed + 3), l = 0.62 + brush * 0.62 + (fine - 0.5) * 0.16, shine = Math.exp(-(((v - 0.26) / 0.2) ** 2)) * 0.2, grime = step(0.62, 0.8, fbm(x * 0.1, y * 0.35, seed + 4)) * 0.4, rim = step(-2.4, 0, d) * 0.5;
      over(out.d, o, ...[mix(1.02, 0.8, v), mix(0.77, 0.5, v), mix(0.38, 0.17, v)].map((c, q) => clamp((c * l + shine * [1, 0.9, 0.6][q]) * (1 - grime * 0.6) * (1 - rim))), cover[k]);
    } else {
      const weave = Math.max(0, Math.sin(x * 2.4)) * Math.max(0, Math.sin(y * 2.4)), l = 0.75 + weave * 0.5 + (fbm(x * 0.06, y * 0.12, seed + 5) - 0.5) * 0.8, g = leaf(x, y, seed + 6), line = step(0.8, 0.3, Math.abs(box(x, y, 8, 7, w - 8, h - 10, 1))) * (0.35 + 0.65 * g.left);
      over(out.d, o, 0.085 * l, 0.066 * l, 0.055 * l, cover[k] * 0.93); over(out.d, o, ...g.hue.map((c) => clamp(c * 0.92)), line);
    }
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
