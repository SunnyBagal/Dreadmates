// The art of the title: black sacking, and a skull and two cutlasses torn out of it with a storm at sea behind. All worked out here, dot by dot.
import { blur, clamp, dice, fbm, mix, noise, over, sheet, step } from './grain.mjs';

const hash = (x, y, s) => noise(x * 7.13 + 0.5, y * 9.71 + 0.5, s);
/** Smooth noise that repeats every `p` steps each way. */
const round = (x, y, p, s) => {
  const i = Math.floor(x), j = Math.floor(y), f = step(0, 1, x - i), g = step(0, 1, y - j), at = (a, b) => hash(((a % p) + p) % p, ((b % p) + p) % p, s);
  return mix(mix(at(i, j), at(i + 1, j), f), mix(at(i, j + 1), at(i + 1, j + 1), f), g);
};

/** Coarse black sacking that repeats without a seam: `n` dots square, `threads` each way. */
export function sacking(n = 256, threads = 48, seed = 3) {
  const out = sheet(n, n), k = threads / n;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const u = (i + 0.5) * k + (round(i / 32, j / 16, 16, seed) + round(i / 16, j / 32, 8, seed) - 1) * 0.7 * 0.5, v = (j + 0.5) * k + (round(i / 16, j / 32, 8, seed + 1) - 0.5) * 0.7;
    const a = Math.floor(u), b = Math.floor(v), up = (((a + b) % 2) + 2) % 2 === 0, fx = u - a - 0.5, fy = v - b - 0.5;
    const across = (1 - (2 * fy) ** 2) * (0.55 + 0.45 * Math.cos(fx * Math.PI)), down = (1 - (2 * fx) ** 2) * (0.55 + 0.45 * Math.cos(fy * Math.PI));
    const wear = up ? round(b, 3, threads, seed + 2) : round(a, 9, threads, seed + 3), top = up ? across : down, dirt = round(i / 32, j / 32, 8, seed + 4) * 0.6 + round(i / 8, j / 8, 32, seed + 5) * 0.4;
    const l = 0.028 + Math.max(0, top) * (0.07 + 0.11 * wear) * (0.45 + dirt * 1.1) + (hash(i, j, seed + 6) - 0.5) * 0.018;
    out.d.set([clamp(l * 1.12), clamp(l * 0.95), clamp(l * 0.82), 1], (j * n + i) * 4);
  }
  return out;
}

/** The folds and stains of a whole hanging: darkness of many depths, to be laid over the sacking at any size. */
export function folds(w = 480, h = 300, seed = 11) {
  const out = sheet(w, h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const x = i / w, y = j / h, bend = fbm(x * 2.1, y * 1.7, seed) * 2.6, f = fbm(x * 3.2 + y * 1.4 + bend, y * 0.9 - x * 0.5 + bend * 0.4, seed + 1), ridge = 1 - Math.abs(fbm(x * 2.4 - y * 1.8 + bend * 0.7, y * 1.2 + 4, seed + 2) * 2 - 1);
    const light = step(0.42, 0.7, f) * 0.6 + step(0.72, 0.98, ridge) * 0.55, edge = step(0.35, 0.8, Math.hypot((x - 0.5) * 0.95, y - 0.5));
    out.d.set([0.015, 0.008, 0.006, clamp(0.86 - light * 0.8 + edge * 0.35, 0.08, 0.97)], (j * w + i) * 4);
  }
  return out;
}

const ell = (x, y, a, b) => { const k = Math.hypot(x / a, y / b), q = Math.hypot(x / (a * a), y / (b * b)); return (k * (k - 1)) / Math.max(q, 1e-4); };
const join = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const cut = (a, b, k) => -join(-a, b, k);
const line = (x, y, ax, ay, bx, by) => { const px = x - ax, py = y - ay, dx = bx - ax, dy = by - ay, t = clamp((px * dx + py * dy) / (dx * dx + dy * dy)); return Math.hypot(px - dx * t, py - dy * t); };
const slab = (x, y, a, b, r) => { const p = Math.abs(x) - a + r, q = Math.abs(y) - b + r; return Math.hypot(Math.max(p, 0), Math.max(q, 0)) + Math.min(Math.max(p, q), 0) - r; };

/** How far outside the bone a spot is. The middle of the face is at 0 0, one unit is about the height of the brow over the chin's halfway line, and down is more. */
function skull(X, y) {
  const x = Math.abs(X);
  let d = ell(x, y + 0.5, 0.73, 0.6);
  d = join(d, ell(x, y + 0.2, 0.62, 0.34), 0.16);
  d = join(d, line(x, y, 0.2, 0.2, 0.56, 0.1) - 0.1, 0.1);             // cheekbones
  d = cut(d, ell(x - 0.85, y + 0.07, 0.2, 0.11), 0.12);                 // temples
  d = join(d, slab(x, y - 0.34, 0.285, 0.2, 0.1), 0.1);                 // upper jaw
  // Heavy brows over sockets that lean in.
  const ex = x - 0.3, ey = y + 0.06, a = 0.34, sx = ex * Math.cos(a) - ey * Math.sin(a), sy = ex * Math.sin(a) + ey * Math.cos(a);
  d = cut(d, Math.max(ell(sx, sy, 0.205, 0.185), -(ey + 0.1 + ex * 0.4)), 0.04);
  d = cut(d, line(x, y, 0.022, 0.13, 0.082, 0.27) - 0.037, 0.03);       // nose
  // Upper teeth: long roots, short gaps.
  for (let i = 0; i < 4; i++) d = cut(d, line(x, y, 0.004 + i * 0.08, 0.44 - i * 0.012, 0.004 + i * 0.083, 0.62) - 0.0125, 0.02);
  // The jaw hangs a little open.
  let j = Math.min(line(x, y, 0.545, 0.27, 0.475, 0.63) - 0.058, line(x, y, 0.475, 0.63, 0.22, 0.88) - 0.088);
  j = join(j, ell(x, y - 0.91, 0.27, 0.155), 0.12);
  for (let i = 0; i < 4; i++) j = join(j, slab(x - 0.043 - i * 0.077, y - 0.765 + i * 0.014, 0.029, 0.065, 0.018), 0.012);
  d = Math.min(d, j);
  // A blow it once took, from the crown down to the brow.
  const c = Math.min(line(X, y, 0.3, -1.12, 0.2, -0.86), line(X, y, 0.2, -0.86, 0.33, -0.7), line(X, y, 0.33, -0.7, 0.25, -0.52), line(X, y, 0.33, -0.7, 0.43, -0.6));
  return cut(d, c - 0.02 * step(-0.4, -1.05, y) - 0.002, 0.012);
}
/** One cutlass of two, tip up and hilt down, behind the skull. */
function cutlass(X, y, side) {
  const px = X * side, a = 0.88, c = Math.cos(a), s = Math.sin(a), along = px * s - (y - 0.02) * c, b = px * c + (y - 0.02) * s - 0.085 * along * along + 0.1;
  const wide = 0.066 + 0.04 * step(0.5, 1.5, along) - 0.16 * step(1.5, 2.1, along);
  let d = Math.max(Math.abs(b) - wide, along - 2.04, -along - 1.02);
  d = Math.max(d, -Math.max(Math.abs(b + 0.03) - 0.007, along - 1.5, -along));                        // fuller
  const g = along + 1.07;
  d = Math.min(d, slab(b, g, 0.2, 0.032, 0.025), slab(b, g + 0.2, 0.045, 0.16, 0.03), Math.hypot(b, g + 0.4) - 0.066);
  return Math.min(d, Math.max(Math.abs(Math.hypot(b - 0.02, (g + 0.18) * 0.93) - 0.18) - 0.028, -(b - 0.035)));
}

export const VIEW = { w: 3.5, h: 2.52, y: -0.05 };
/**
 * The opening (`mask`, white where the storm shows) and what lies on its rim (`rim`): scorched cloth, embers eating it, and loose threads.
 * Both `W` dots wide.
 */
export function opening(W = 1240, seed = 5) {
  const H = Math.round((W * VIEW.h) / VIEW.w), px = VIEW.w / W, far = new Float32Array(W * H), hole = new Float32Array(W * H), r = dice(977);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = (i + 0.5) * px - VIEW.w / 2, y = (j + 0.5) * px - VIEW.h / 2 + VIEW.y, k = j * W + i, d = skull(x, y), near = Math.min(cutlass(x, y, 1), cutlass(x, y, -1));
    // The blades stop short of the bone, so a strip of cloth lies between.
    const all = Math.min(d, Math.max(near, 0.075 - Math.min(d, ell(x, y - 0.35, 0.5, 0.66)))), bone = d < near;
    const rag = (noise(x * 9, y * 9, seed) - 0.5) * 0.036 + (noise(x * 30, y * 30, seed + 1) - 0.5) * 0.026 + (noise(x * 95, y * 95, seed + 2) - 0.5) * 0.016;
    // Torn along the weave: bites with straight sides, up and across.
    const bite = step(0.66, 0.9, noise(x * 26, y * 5, seed + 3)) * 0.022 + step(0.66, 0.9, noise(x * 5, y * 26, seed + 4)) * 0.022;
    far[k] = all + rag * (bone ? 0.8 : 0.62) + bite * (bone ? 1 : 0.6); hole[k] = clamp(0.5 - far[k] / px / 1.4);
  }
  // Threads that still hang across the edge. Each starts just inside the cloth and curls over the hole.
  const thread = new Float32Array(W * H), at = (x, y) => far[clamp(Math.round(y), 0, H - 1) * W + clamp(Math.round(x), 0, W - 1)];
  const dab = (x, y, rad, a) => { for (let j = Math.floor(y - 2); j <= y + 3; j++) for (let i = Math.floor(x - 2); i <= x + 3; i++) { if (i < 0 || j < 0 || i >= W || j >= H) continue; const c = clamp(rad + 0.5 - Math.hypot(i - x, j - y)) * a, k = j * W + i; if (c > thread[k]) thread[k] = c; } };
  for (let n = 0, tries = 0; n < 620 && tries < 400000; tries++) {
    let x = r() * W, y = r() * H; const d = at(x, y); if (d < 0.001 || d > 0.02) continue;
    n++;
    const gx = at(x + 3, y) - at(x - 3, y), gy = at(x, y + 3) - at(x, y - 3); let a = Math.atan2(-gy, -gx) + (r() - 0.5) * 1.9, bend = (r() - 0.5) * 0.09; const long = (10 + r() ** 3 * 95) * (W / 1240), rad = 0.3 + r() * 0.6;
    for (let s = 0; s < long; s++) { x += Math.cos(a); y += Math.sin(a); a += bend + (r() - 0.5) * 0.12; bend *= 0.995; dab(x, y, rad * (1 - 0.6 * (s / long)), 0.95); }
  }
  const mask = sheet(W, H), rim = sheet(W, H), glow = blur(hole, W, H, 26 * (W / 1240)), wide = blur(hole, W, H, 70 * (W / 1240));
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const k = j * W + i, o = k * 4, x = i * px, y = j * px, d = far[k], open = hole[k] * (1 - thread[k]);
    // Fades out before the border of the picture, where a blade may reach it.
    mask.d.set([1, 1, 1, open], o);
    const heat = step(0.4, 0.68, fbm(x * 2.4, y * 2.4, seed + 9)), spot = noise(x * 40, y * 40, seed + 10), shut = 1 - hole[k];
    // Light from the storm on the cloth round it, then the scorch, then the line that still burns.
    over(rim.d, o, 0.86, 0.36, 0.08, clamp(wide[k] * 0.34 + glow[k] * 0.3) * (0.35 + 0.65 * heat) * shut);
    over(rim.d, o, 0.02, 0.01, 0.008, step(0.05, 0.004, d) * 0.9 * shut);
    const line = step(0.017, 0.002, Math.abs(d - 0.004)) * heat * (0.35 + spot);
    over(rim.d, o, 1, 0.42 + 0.4 * line, 0.08 + 0.25 * line, clamp(line) * 0.95);
    over(rim.d, o, 0.05 + 0.5 * heat * thread[k] * spot, 0.025 + 0.16 * heat * spot, 0.015, thread[k] * hole[k] * 0.55 + thread[k] * shut * 0.35);
  }
  return { mask, rim };
}

/** Where the sea meets the sky in the storm picture, as a share of its height. The ship in index.html is set on this line. */
export const HORIZON = 0.405;
/** The storm: cloud lit from behind by a low sun, and a running sea under it. */
export function storm(W = 1100, seed = 21) {
  const H = Math.round((W * VIEW.h) / VIEW.w), out = sheet(W, H), sunX = 0.44, sunY = HORIZON - 0.035;
  const cloud = (x, y) => { const s = 1 / (0.42 + Math.max(0, HORIZON - y) * 1.15), u = x * s * 1.7, v = (HORIZON - y) * s * 3.1, wx = fbm(u * 1.9 + 3, v * 1.9, seed, 4), wy = fbm(u * 1.9, v * 1.9 + 8, seed + 1, 4); return fbm(u * 2.1 + wx * 1.1, v * 2.1 + wy * 1.1, seed + 2, 7); };
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = i / W, y = j / H, o = (j * W + i) * 4; let c;
    if (y < HORIZON) {
      const far = Math.hypot((x - sunX) * 1.2, (y - sunY) * 1.25), c0 = cloud(x, y), toSun = cloud(x + (sunX - x) * 0.06, y + (sunY - y) * 0.06), thick = step(0.42, 0.6, c0), lit = clamp(0.42 + (c0 - toSun) * 6), hot = Math.exp(-far * 6), warm = Math.exp(-far * 1.9);
      const sky = [0.35 + warm * 1.05 + hot * 0.6, 0.2 + warm * 0.68 + hot * 0.6, 0.1 + warm * 0.26 + hot * 0.6], dark = [0.13 + warm * 0.42, 0.075 + warm * 0.18, 0.06 + warm * 0.05], edge = [0.72 + warm * 0.85, 0.42 + warm * 0.66, 0.19 + warm * 0.36];
      c = sky.map((v, q) => mix(v, mix(dark[q], edge[q], lit * lit), thick * 0.94));
    } else {
      const deep = (y - HORIZON) / (1 - HORIZON), z = 1 / (deep + 0.06), u = (x - 0.5) * z, sea = (q) => fbm(u * 6 + 3, q * 7 + u * 1.1, seed + 5, 6), slope = clamp(0.42 + (sea(z) - sea(z * (1 + 0.035 * deep + 0.01))) * 5.5), fine = fbm(u * 16, z * 11, seed + 6, 3);
      const path = Math.exp(-(((x - sunX) / (0.08 + deep * 0.36)) ** 2)), foam = step(0.5, 0.95, slope) * step(0.52, 0.64, fine) * step(0.03, 0.3, deep) * 0.8, base = [mix(0.3, 0.05, step(0, 0.5, deep)), mix(0.22, 0.13, step(0, 0.5, deep)), mix(0.14, 0.17, step(0, 0.5, deep))];
      c = base.map((v, q) => v * (0.45 + slope * 1.5) + [1, 0.6, 0.22][q] * path * (0.12 + 0.95 * step(0.45, 0.85, slope * 0.75 + fine * 0.35)) * mix(1, 0.62, deep) + [0.55, 0.52, 0.46][q] * foam * 0.75);
      const haze = Math.exp(-deep * 26); c = c.map((v, q) => mix(v, [0.98, 0.62, 0.25][q] * Math.exp(-Math.abs(x - sunX) * 2.2), haze * 0.75));
    }
    const grain = (noise(i * 0.9, j * 0.9, seed + 7) - 0.5) * 0.045;
    out.d.set([...c.map((v) => { v = Math.max(0, v + grain) * 1.12; return clamp((v * (1 + v * 0.18)) / (1 + v * 0.42)); }), 1], o);
  }
  return out;
}
