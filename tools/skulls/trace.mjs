// Turns the owner's two pictures of skulls into the paths in client/src/skulls.ts:
//   node tools/skulls/trace.mjs <skulls.jpg> <12skulls.jpg>
// The pictures themselves are not kept here: see docs/ASSETS.md. Runs on a Mac only, because `sips`
// opens the pictures. `sheet.mjs` shows the result beside them.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SKULLS } from './list.mjs';

const args = process.argv.slice(2);
if (args.length !== 2) { console.error('Say where the two pictures are: node tools/skulls/trace.mjs <skulls.jpg> <12skulls.jpg>'); process.exit(1); }

/** How many times larger each picture is made before its edges are followed. */
const UP = 3;
/** Shapes smaller than this, in square pixels of the picture, are dust. */
const DUST = 5;
/** How far a curve may stray from the edge it follows, in pixels of the picture. */
const STRAY = 0.3;

/** A picture as rows of brightness, 0 to 255. */
function open(file) {
  const dir = mkdtempSync(join(tmpdir(), 'skulls-')), out = join(dir, 'p.bmp');
  try {
    execFileSync('sips', ['-s', 'format', 'bmp', file, '--out', out], { stdio: 'ignore' });
    const b = readFileSync(out), from = b.readUInt32LE(10), w = b.readInt32LE(18), tall = b.readInt32LE(22), h = Math.abs(tall), step = b.readUInt16LE(28) / 8, row = Math.ceil(w * step / 4) * 4, p = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = from + (tall > 0 ? h - 1 - y : y) * row + x * step; p[y * w + x] = 0.114 * b[i] + 0.587 * b[i + 1] + 0.299 * b[i + 2]; }
    return { w, h, p };
  } finally { rmSync(dir, { recursive: true }); }
}

/** Is a point inside a ring of points? */
function inside(ring, x, y) {
  let odd = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [ax, ay] = ring[i], [bx, by] = ring[j]; if (ay > y !== by > y && x < (bx - ax) * (y - ay) / (by - ay) + ax) odd = !odd; }
  return odd;
}
const area = (r) => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return a / 2; };

/** The part of a picture in a box, `UP` times larger, smooth between the pixels, with a white margin. */
function enlarge(pic, [bx, by, bw, bh], wipe) {
  const w = bw * UP, h = bh * UP, p = new Float32Array(w * h), at = (x, y) => (x < bx || y < by || x >= bx + bw || y >= by + bh || x >= pic.w || y >= pic.h ? 255 : pic.p[y * pic.w + x]);
  const k = (t) => { const a = Math.abs(t); return a < 1 ? 1.5 * a ** 3 - 2.5 * a * a + 1 : a < 2 ? -0.5 * a ** 3 + 2.5 * a * a - 4 * a + 2 : 0; };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const sx = bx + (x + 0.5) / UP - 0.5, sy = by + (y + 0.5) / UP - 0.5, ix = Math.floor(sx), iy = Math.floor(sy);
    let v = 0;
    for (let j = -1; j < 3; j++) for (let i = -1; i < 3; i++) v += at(ix + i, iy + j) * k(sx - ix - i) * k(sy - iy - j);
    p[y * w + x] = x < 2 || y < 2 || x >= w - 2 || y >= h - 2 ? 255 : v;
  }
  for (const ring of wipe) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (inside(ring, bx + (x + 0.5) / UP, by + (y + 0.5) / UP)) p[y * w + x] = 255;
  return { w, h, p };
}

/** The edges between dark and light, as closed rings. */
function edges({ w, h, p }, level = 128) {
  const next = new Map(), dark = (x, y) => p[y * w + x] < level;
  const cut = (x0, y0, x1, y1) => { const a = p[y0 * w + x0], b = p[y1 * w + x1], t = (level - a) / (b - a); return [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t]; };
  // Every edge crosses between two neighbours. A key names the crossing; the dark is always kept on the same hand.
  const H = (x, y) => (y * w + x) * 2, V = (x, y) => (y * w + x) * 2 + 1, spot = new Map();
  for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) {
    const a = dark(x, y), b = dark(x + 1, y), c = dark(x + 1, y + 1), d = dark(x, y + 1), n = a * 8 + b * 4 + c * 2 + d;
    if (n === 0 || n === 15) continue;
    const T = H(x, y), B = H(x, y + 1), L = V(x, y), R = V(x + 1, y);
    if (a !== b) spot.set(T, cut(x, y, x + 1, y)); if (d !== c) spot.set(B, cut(x, y + 1, x + 1, y + 1));
    if (a !== d) spot.set(L, cut(x, y, x, y + 1)); if (b !== c) spot.set(R, cut(x + 1, y, x + 1, y + 1));
    const mid = (p[y * w + x] + p[y * w + x + 1] + p[(y + 1) * w + x] + p[(y + 1) * w + x + 1]) / 4 < level;
    const go = (f, t) => next.set(f, t);
    switch (n) {
      case 1: go(L, B); break; case 2: go(B, R); break; case 3: go(L, R); break; case 4: go(R, T); break;
      case 5: if (mid) { go(L, T); go(R, B); } else { go(L, B); go(R, T); } break;
      case 6: go(B, T); break; case 7: go(L, T); break; case 8: go(T, L); break; case 9: go(T, B); break;
      case 10: if (mid) { go(T, R); go(B, L); } else { go(T, L); go(B, R); } break;
      case 11: go(T, R); break; case 12: go(R, L); break; case 13: go(R, B); break; case 14: go(B, L); break;
    }
  }
  const rings = [];
  while (next.size) {
    const first = next.keys().next().value, ring = [];
    for (let k = first; next.has(k);) { const t = next.get(k); next.delete(k); ring.push(spot.get(k)); k = t; }
    rings.push(ring);
  }
  return rings;
}

// Curves through points, after Philip Schneider, "An Algorithm for Automatically Fitting Digitized Curves", 1990.
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], dot = (a, b) => a[0] * b[0] + a[1] * b[1], len = (a) => Math.hypot(a[0], a[1]), unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l]; };
const on = (c, t) => { const s = 1 - t, a = s ** 3, b = 3 * s * s * t, d = 3 * s * t * t, e = t ** 3; return [a * c[0][0] + b * c[1][0] + d * c[2][0] + e * c[3][0], a * c[0][1] + b * c[1][1] + d * c[2][1] + e * c[3][1]]; };
function fit(pts, a, b, stray, out) {
  const p = pts[0], q = pts.at(-1), far = len(sub(q, p));
  if (pts.length === 2) { out.push([p, [p[0] + a[0] * far / 3, p[1] + a[1] * far / 3], [q[0] + b[0] * far / 3, q[1] + b[1] * far / 3], q]); return; }
  let u = [0]; for (let i = 1; i < pts.length; i++) u.push(u[i - 1] + len(sub(pts[i], pts[i - 1])));
  const total = u.at(-1); u = u.map((x) => x / total);
  let worst = Infinity, split = pts.length >> 1;
  for (let go = 0; go < 6; go++) {
    let c00 = 0, c01 = 0, c11 = 0, x0 = 0, x1 = 0;
    pts.forEach((v, i) => {
      const t = u[i], s = 1 - t, b0 = s ** 3, b1 = 3 * s * s * t, b2 = 3 * s * t * t, b3 = t ** 3, A = [a[0] * b1, a[1] * b1], B = [b[0] * b2, b[1] * b2], r = [v[0] - p[0] * (b0 + b1) - q[0] * (b2 + b3), v[1] - p[1] * (b0 + b1) - q[1] * (b2 + b3)];
      c00 += dot(A, A); c01 += dot(A, B); c11 += dot(B, B); x0 += dot(A, r); x1 += dot(B, r);
    });
    const det = c00 * c11 - c01 * c01;
    let l = det ? (x0 * c11 - x1 * c01) / det : 0, r = det ? (c00 * x1 - c01 * x0) / det : 0;
    if (l < far * 1e-3 || r < far * 1e-3 || l > total || r > total) l = r = far / 3;
    const c = [p, [p[0] + a[0] * l, p[1] + a[1] * l], [q[0] + b[0] * r, q[1] + b[1] * r], q];
    worst = 0;
    pts.forEach((v, i) => { const e = len(sub(on(c, u[i]), v)); if (e > worst) { worst = e; split = i; } });
    if (worst < stray) { out.push(c); return; }
    if (worst > stray * 5) break;
    // Move each point's place along the curve to where the curve is nearest it.
    u = u.map((t, i) => {
      const s = 1 - t, d = sub(on(c, t), pts[i]), e = sub(c[1], c[0]), f = sub(c[2], c[1]), g = sub(c[3], c[2]);
      const one = [0, 1].map((k) => 3 * (s * s * e[k] + 2 * s * t * f[k] + t * t * g[k])), two = [0, 1].map((k) => 6 * (s * (f[k] - e[k]) + t * (g[k] - f[k]))), under = dot(one, one) + dot(d, two);
      return under ? Math.min(1, Math.max(0, t - dot(d, one) / under)) : t;
    });
  }
  split = Math.min(pts.length - 2, Math.max(1, split));
  const m = unit(sub(pts[Math.max(0, split - 3)], pts[Math.min(pts.length - 1, split + 3)]));
  fit(pts.slice(0, split + 1), a, m, stray, out); fit(pts.slice(split), [-m[0], -m[1]], b, stray, out);
}
/** A ring of points as a few curves, sharp where the ring is sharp. */
function curves(ring, stray) {
  const n = ring.length, near = 5, at = (i) => ring[((i % n) + n) % n];
  if (n < near * 3) return [];
  const bend = ring.map((p, i) => { const a = unit(sub(p, at(i - near))), b = unit(sub(at(i + near), p)); return Math.acos(Math.max(-1, Math.min(1, dot(a, b)))); });
  const corners = bend.flatMap((v, i) => { if (v < 0.95) return []; for (let k = -near; k <= near; k++) { const o = bend[((i + k) % n + n) % n]; if (o > v || (o === v && k < 0)) return []; } return [i]; });
  if (corners.length < 2) { const c = corners[0] ?? 0; corners.length = 0; corners.push(c, c + (n >> 1)); }
  const out = [], sharp = (i) => bend[i % n] >= 0.95;
  corners.forEach((from, j) => {
    const to = corners[j + 1] ?? corners[0] + n, pts = [];
    for (let i = from; i <= to; i++) pts.push(at(i));
    const k = Math.min(3, pts.length - 1), a = sharp(from) ? unit(sub(pts[k], pts[0])) : unit(sub(at(from + 3), at(from - 3))), b = sharp(to) ? unit(sub(pts[pts.length - 1 - k], pts.at(-1))) : unit(sub(at(to - 3), at(to + 3)));
    fit(pts, a, b, stray, out);
  });
  return out;
}

const pictures = args.map(open), made = [];
for (const s of SKULLS) {
  const both = (list = []) => (s.middle ? list.flatMap((l) => [l, l.map(([x, y]) => [2 * s.middle - x, y])]) : list), gaps = both([s.gaps ?? []]).flat();
  const big = enlarge(pictures[s.from], s.box, s.wipe ?? []), real = (p) => [s.box[0] + (p[0] + 0.5) / UP, s.box[1] + (p[1] + 0.5) / UP];
  let rings = edges(big).map((r) => ({ r, a: Math.abs(area(r)) / UP ** 2 })).filter((o) => o.a > DUST && !(s.drop ?? []).some((d) => o.r.every((p) => inside(d, ...real(p)))));
  const depth = (o) => rings.reduce((d, q) => d + (q !== o && q.a > o.a && inside(q.r, o.r[0][0], o.r[0][1]) ? 1 : 0), 0);
  for (const o of rings) o.depth = depth(o);
  // White inside the drawing is part of the skull, unless it is one of the `gaps`: there the cloth or the sky shows through.
  const holes = rings.filter((o) => o.depth % 2), isGap = (o) => gaps.some(([x, y]) => { const q = [(x - s.box[0]) * UP - 0.5, (y - s.box[1]) * UP - 0.5]; return inside(o.r, ...q) && !holes.some((i) => i !== o && i.a < o.a && inside(i.r, ...q)); });
  for (const o of rings) o.outline = s.lined && (o.depth === 0 || (o.depth === 1 && isGap(o)));
  const xs = rings.flatMap((o) => o.r.map((p) => p[0])), ys = rings.flatMap((o) => o.r.map((p) => p[1])), min = (v) => v.reduce((a, b) => Math.min(a, b)), max = (v) => v.reduce((a, b) => Math.max(a, b));
  const x0 = min(xs), x1 = max(xs), y0 = min(ys), y1 = max(ys), scale = Math.min(1080 / (x1 - x0), 1000 / (y1 - y0));
  const place = (p) => [Math.round((p[0] - (x0 + x1) / 2) * scale), Math.round((p[1] - (y0 + y1) / 2) * scale)];
  let count = 0;
  const write = (list) => list.map((o) => {
    const c = curves(o.r, STRAY * UP).map((q) => q.map(place)); if (!c.length) return '';
    let [x, y] = c[0][0], d = `M${x} ${y}`, last = '';
    for (const [, a, b, e] of c) {
      if (e[0] === x && e[1] === y) continue;
      const l = Math.hypot(e[0] - x, e[1] - y), off = (q) => Math.abs((e[0] - x) * (q[1] - y) - (e[1] - y) * (q[0] - x)) / l, straight = off(a) < 1.2 && off(b) < 1.2;
      const nums = (straight ? [e[0] - x, e[1] - y] : [a[0] - x, a[1] - y, b[0] - x, b[1] - y, e[0] - x, e[1] - y]), cmd = straight ? 'l' : 'c';
      d += nums.reduce((t, v, i) => t + (i === 0 && cmd !== last ? cmd : v < 0 ? '' : ' ') + v, ''); last = cmd; x = e[0]; y = e[1]; count++;
    }
    return `${d}z`;
  }).join('');
  const outline = write(rings.filter((o) => o.outline)), rest = write(rings.filter((o) => !o.outline));
  const bone = both(s.bone).map((l) => `M${l.map(([x, y]) => place([(x - s.box[0]) * UP - 0.5, (y - s.box[1]) * UP - 0.5]).join(' ')).join('L')}z`).join('');
  made.push({ name: s.name, outline, rest, bone });
  console.log(`${s.name.padEnd(22)} ${String(count).padStart(4)} curves ${String(outline.length + rest.length).padStart(6)} letters`);
}
const text = `// Made by tools/skulls/trace.mjs from two pictures the owner supplied. Do not edit by hand. Where they came from: docs/ASSETS.md.
// In the order of the skulls in FLAG_BADGES, in tenths of a badge's own units. \`rim\` and \`ink\` together are the drawing.
// Skulls drawn in line have a \`rim\`, the outermost edge: whatever is inside it, or inside \`bone\`, and not drawn on is white.
export const SKULL_PATHS: readonly { ink: string; rim?: string; bone?: string }[] = [
${made.map((m) => `  { ink: '${m.rest}'${m.outline && `, rim: '${m.outline}'`}${m.bone && `, bone: '${m.bone}'`} },`).join('\n')}
];
`;
writeFileSync(new URL('../../client/src/skulls.ts', import.meta.url), text);
console.log(`${made.length} skulls, ${(text.length / 1024).toFixed(0)} KB`);
