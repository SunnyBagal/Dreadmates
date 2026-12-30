// The bars: a forged tray with a window in it, and what fills the window.
import { clamp, fbm, mix, noise, over, sheet, step } from './grain.mjs';
import { MATERIAL, S, ball, box, forge, rivets } from './metal.mjs';
const { BRONZE } = MATERIAL;

/** Room round each piece for its shadow and its ends, in page dots. The page needs the same numbers: see look.css. */
export const ROOM = { left: 21, right: 17, top: 11, bottom: 12 };

/** A frame round windows `[y, height]`, each `long` across. Everything is measured from the first window's top left corner. */
export function frame(long, windows, { seed, rust = 0.5, bands = [], lip = 5, collar = 7 }) {
  const w = long + ROOM.left + ROOM.right, last = windows.at(-1), deep = last[0] + last[1], h = deep + ROOM.top + ROOM.bottom, ox = ROOM.left, oy = ROOM.top, mid = deep / 2;
  const at = (f) => (x, y) => f(x - ox, y - oy), parts = [];
  // The tray: iron, with a forged eye at the near end and a point at the far one.
  parts.push({ at: at((x, y) => Math.min(box(x, y, -4, -lip, long + 4, deep + lip, 2), Math.max(ball(x, y, -11, mid, 6.8), -ball(x, y, -12.2, mid, 2.6)), Math.max((Math.abs(y - mid) * 1.15 + (x - long - 14.5) * 0.62) / 1.3, long - x))), high: 2.2, edge: 1.7 });
  parts.push({ at: at((x, y) => Math.max(box(x, y, -2.2, -2.1, long + 2.2, deep + 2.1, 1), -box(x, y, -0.6, -0.6, long + 0.6, deep + 0.6))), high: 0.9, edge: 0.7, base: 1.9 });
  windows.forEach(([y0, tall]) => parts.push({ at: at((x, y) => box(x, y, 0, y0, long, y0 + tall, 1.2)), cut: true, high: 0, edge: 1.1 }));
  // Bronze collars hold it shut at both ends, and thin iron bands cross it between.
  for (const b of bands) parts.push({ at: at((x, y) => box(x, y, b * long - 1.5, -lip - 0.6, b * long + 1.5, deep + lip + 0.6, 0.6)), high: 1.3, edge: 1, base: 1.8 });
  for (const x0 of [-collar + 1, long - 1]) parts.push({ at: at((x, y) => box(x, y, x0, -lip - 1.9 + Math.abs(x - x0 - collar / 2) * 0.22, x0 + collar, deep + lip + 1.9 - Math.abs(x - x0 - collar / 2) * 0.22, 1)), high: 2.2, edge: 1.7, base: 2, of: BRONZE });
  const out = forge(w, h, [...parts, ...[-collar / 2 + 1, long - 1 + collar / 2].flatMap((x) => rivets((deep > 24 ? [0.1, 0.5, 0.9] : deep > 9 ? [0.14, 0.86] : [0.5]).map((t) => [ox + x, oy + deep * t]), 1.75, 0, 1.6, 4))], { seed, rust });
  // Old glass over the windows: dark at the rim, dirt in the corners, a worn shine along the top.
  for (let j = 0; j < out.h; j++) for (let i = 0; i < out.w; i++) {
    const x = (i + 0.5) / S - ox, y = (j + 0.5) / S - oy;
    for (const [y0, tall] of windows) {
      const d = -box(x, y, 0, y0, long, y0 + tall, 1.2); if (d <= -1.5) continue;
      const v = (y - y0) / tall, k = (j * out.w + i) * 4, own = out.d[k + 3], grime = fbm(x * 0.2, y * 0.35, seed + 7), rim = step(3.4, 0, d) * 0.7 + step(8 + grime * 9, 0, Math.min(x, long - x) + Math.min(v, 1 - v) * 9) * grime * 0.8;
      const gleam = step(0.12, 0.22, v) * step(0.42, 0.3, v) * (0.1 + 0.24 * step(0.35, 0.75, noise(x * 0.06, 3, seed))) * step(0, 6, d + 3);
      const px = { a: clamp(rim), g: gleam };
      const keep = [out.d[k], out.d[k + 1], out.d[k + 2], own];
      out.d[k + 3] = 0; over(out.d, k, 0.05, 0.03, 0.02, px.a); over(out.d, k, 1, 0.95, 0.82, px.g); if (keep[3] > 0.01 && d < 1.5) over(out.d, k, keep[0], keep[1], keep[2], keep[3] * (d > 0.6 ? 0.6 : 1));
    }
  }
  return out;
}

const PAINTS = {
  // dark, body, light, what shows where it has worn through
  oak: [[0.23, 0.115, 0.04], [0.62, 0.36, 0.125], [0.88, 0.62, 0.28], [0.13, 0.065, 0.03]],
  // Bilge boards with nothing on them but old salt.
  dry: [[0.1, 0.07, 0.05], [0.27, 0.205, 0.15], [0.5, 0.43, 0.34], [0.06, 0.04, 0.03]],
  blood: [[0.26, 0.02, 0.025], [0.62, 0.07, 0.055], [0.93, 0.26, 0.15], [0.14, 0.015, 0.02]],
  weed: [[0.05, 0.17, 0.12], [0.17, 0.43, 0.27], [0.42, 0.7, 0.42], [0.035, 0.1, 0.075]],
  sea: [[0.03, 0.17, 0.26], [0.1, 0.44, 0.56], [0.5, 0.82, 0.84], [0.02, 0.1, 0.17]],
  brass: [[0.31, 0.16, 0.035], [0.76, 0.48, 0.12], [1, 0.8, 0.36], [0.17, 0.085, 0.03]],
};
/** What fills a window, `long` by `tall`. Timber is planked, the rest is thick old paint, or rum with the light in it. */
export function fill(long, tall, paint, seed, wet = false) {
  const W = Math.round(long * S), H = Math.round(tall * S), out = sheet(W, H), [deep, body, pale, worn] = PAINTS[paint];
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = i / S, y = j / S, v = y / tall, k = (j * W + i) * 4;
    let t, chip = 0, line = 0;
    if (paint === 'oak' || paint === 'dry') {
      const rows = paint === 'dry' ? 1 : 2, row = Math.floor(v * rows), seam = Math.abs((v * rows) % 1) * tall / rows, off = row * 37 + 12, joint = Math.abs(((x + off) % 74) - 37);
      const grain = fbm(x * 0.035 + row * 9, y * 1.5 + noise(x * 0.05, y * 0.2, seed) * 3, seed, 5), streak = noise(x * 0.12, y * 3.2, seed + 3);
      t = 0.24 + grain * 0.62 + (streak - 0.5) * 0.34 + (noise(Math.floor((x + off + 37) / 74) * 7, row * 5, seed + 1) - 0.5) * 0.26;
      line = Math.max(step(0.75, 0.1, seam), step(0.8, 0.15, joint)) * (v > 0.08 ? 1 : 0); chip = step(0.66, 0.8, fbm(x * 0.13, y * 0.32, seed + 5));
      for (const nx of [-3.4, 3.4]) if (Math.hypot(((x + off) % 74) - 37 - nx, ((v * rows) % 1) * tall / rows - tall / rows / 2) < 0.75) line = 1;
    } else {
      const swirl = fbm(x * 0.05 + fbm(x * 0.03, y * 0.1, seed) * 3, y * 0.16 + fbm(x * 0.06, y * 0.12, seed + 2) * 2, seed + 3, 5);
      t = 0.42 + (swirl - 0.5) * 1.5 + (noise(x * 1.7, y * 1.7, seed + 6) - 0.5) * 0.24;
      if (!wet) { chip = step(0.7, 0.78, fbm(x * 0.17, y * 0.24, seed + 5)) * 0.8; const c = Math.abs(fbm(x * 0.12, y * 0.2, seed + 8, 3) - 0.5); line = step(0.012, 0.002, c) * 0.55; }
      else { const c = Math.abs(fbm(x * 0.09, y * 0.3, seed + 8, 3) - 0.5); t += step(0.03, 0, c) * 0.4; }
    }
    // Round, like something in a glass: lit above, dark below, and speckled all over.
    const round = 0.62 + 0.62 * step(1.05, 0.2, v) - 0.25 * step(0.14, 0, v), speck = 1 + (noise(i * 0.75, j * 0.75, seed + 9) - 0.5) * 0.3 + (noise(x * 1.15, y * 1.15, seed + 19) - 0.5) * 0.42;
    t = clamp(t);
    for (let q = 0; q < 3; q++) { let c = t < 0.5 ? mix(deep[q], body[q], t * 2) : mix(body[q], pale[q], (t - 0.5) * 1.5); c = mix(c, worn[q], Math.max(chip * 0.75, line * 0.85)); out.d[k + q] = clamp(c * round * speck); }
    out.d[k + 3] = 1;
  }
  return out;
}
/** The living end of the fill: a ragged lip that catches the light. It lies just past the end of the paint. */
export function lip(tall, paint, seed) {
  const wide = 8, W = wide * S, H = Math.round(tall * S), out = sheet(W, H), [, body, pale] = PAINTS[paint];
  for (let j = 0; j < H; j++) { const y = j / S, reach = 2.6 + (noise(y * 0.45, 1, seed) - 0.5) * 4 + (noise(y * 1.6, 2, seed) - 0.5) * 2.2; for (let i = 0; i < W; i++) {
    const x = i / S - 3, a = clamp((reach - x) * S * 0.8); if (a <= 0) continue;
    const g = step(-3, reach - 1.2, x), dark = step(reach - 1, reach, x) * 0.35;
    over(out.d, (j * W + i) * 4, ...[0, 1, 2].map((q) => clamp(mix(body[q], Math.min(1, pale[q] * 1.12 + 0.06), g) * (1 - dark))), a * step(-3, -0.5, x));
  } }
  return out;
}
