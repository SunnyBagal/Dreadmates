// Every skull beside the picture it came from, drawn from the finished paths without a browser:
//   node tools/skulls/sheet.mjs <skulls.jpg> <12skulls.jpg> <out folder> [first] [how many]
// From left to right: the picture, dark ink on pale cloth, pale ink on dark cloth, and both as small as in the flag maker.
import { execFileSync } from 'node:child_process';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { SKULL_PATHS } from '../../client/src/skulls.ts';
import { SKULLS } from './list.mjs';

const [one, two, out, first = 0, many = 6] = process.argv.slice(2);
function open(file) {
  const tmp = join(out, `.${process.pid}.bmp`);
  execFileSync('sips', ['-s', 'format', 'bmp', file, '--out', tmp], { stdio: 'ignore' });
  const b = readFileSync(tmp); rmSync(tmp);
  const from = b.readUInt32LE(10), w = b.readInt32LE(18), tall = b.readInt32LE(22), h = Math.abs(tall), step = b.readUInt16LE(28) / 8, row = Math.ceil(w * step / 4) * 4;
  return (x, y) => { x = Math.round(x); y = Math.round(y); return x < 0 || y < 0 || x >= w || y >= h ? 255 : b[from + (tall > 0 ? h - 1 - y : y) * row + x * step + 1]; };
}
/** The rings of a path, as points. It only knows the letters trace.mjs writes. */
function rings(d) {
  const all = []; let r = [], x = 0, y = 0;
  for (const [, c, nums] of d.matchAll(/([MLlcz])([^MLlcz]*)/g)) {
    const n = (nums.match(/-?\d+/g) ?? []).map(Number);
    if (c === 'M') { r = [[x = n[0], y = n[1]]]; all.push(r); }
    if (c === 'L') r.push([x = n[0], y = n[1]]);
    if (c === 'l') for (let i = 0; i < n.length; i += 2) r.push([x += n[i], y += n[i + 1]]);
    if (c === 'c') for (let i = 0; i < n.length; i += 6) { for (let t = 1; t <= 6; t++) { const k = t / 6, s = 1 - k, a = 3 * s * s * k, b = 3 * s * k * k, e = k ** 3; r.push([x + a * n[i] + b * n[i + 2] + e * n[i + 4], y + a * n[i + 1] + b * n[i + 3] + e * n[i + 5]]); } x += n[i + 4]; y += n[i + 5]; }
  }
  return all;
}
/** Which of `s` by `s` spots lie inside a path, by the even-odd rule. */
function fill(d, s, scale) {
  const m = new Uint8Array(s * s), cross = Array.from({ length: s }, () => []);
  for (const r of rings(d)) r.forEach(([ax, ay], i) => {
    const [bx, by] = r[(i + 1) % r.length], [x0, y0, x1, y1] = [ax, ay, bx, by].map((v) => v * scale + s / 2);
    for (let y = Math.max(0, Math.ceil(Math.min(y0, y1) - 0.5)); y < s && y + 0.5 < Math.max(y0, y1); y++) if (y + 0.5 >= Math.min(y0, y1)) cross[y].push(x0 + (x1 - x0) * (y + 0.5 - y0) / (y1 - y0));
  });
  cross.forEach((c, y) => { c.sort((a, b) => a - b); for (let i = 0; i + 1 < c.length; i += 2) for (let x = Math.max(0, Math.ceil(c[i] - 0.5)); x < s && x + 0.5 < c[i + 1]; x++) m[y * s + x] = 1; });
  return m;
}
const grow = (m, s, r) => { const o = new Uint8Array(m); for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) if (m[y * s + x] && !(m[y * s + x - 1] && m[y * s + x + 1] && m[(y - 1) * s + x] && m[(y + 1) * s + x])) for (let j = -Math.ceil(r); j <= r; j++) for (let i = -Math.ceil(r); i <= r; i++) if (i * i + j * j <= r * r && x + i >= 0 && x + i < s && y + j >= 0 && y + j < s) o[(y + j) * s + x + i] = 1; return o; };
/** One skull, `px` across, as greys. */
function draw({ rim = '', ink, bone }, px, pale) {
  const over = px > 100 ? 3 : 6, s = px * over, k = (s / 1250), all = fill(rim + ink, s, k), body = rim ? grow(fill(rim, s, k), s, 22 * k) : undefined, a = new Float32Array(px * px);
  if (body && bone) for (const b of bone.split('z')) fill(b, s, k).forEach((v, i) => { body[i] |= v; });
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) { const i = y * s + x, on = pale && body ? body[i] && !all[i] : all[i]; a[Math.floor(y / over) * px + Math.floor(x / over)] += on / over ** 2; }
  return a.map((v) => (pale ? 28 + v * 200 : 228 - v * 200));
}
const pics = [open(one), open(two)], T = 330, W = T * 3 + 150, list = SKULLS.slice(+first, +first + +many), H = T * list.length, img = new Uint8Array(W * H).fill(150);
const lay = (a, s, x0, y0) => { for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) img[(y0 + y) * W + x0 + x] = a[y * s + x]; };
list.forEach((s, j) => {
  const [x, y, w, h] = s.box, k = Math.max(w, h) / (T - 6), p = SKULL_PATHS[+first + j], y0 = j * T;
  lay(Float32Array.from({ length: (T - 6) ** 2 }, (_, i) => { const u = (i % (T - 6)) * k - (Math.max(w, h) - w) / 2, v = Math.floor(i / (T - 6)) * k - (Math.max(w, h) - h) / 2; return u < 0 || v < 0 || u >= w || v >= h ? 200 : pics[s.from](x + u, y + v); }), T - 6, 0, y0);
  lay(draw(p, T - 6, false), T - 6, T, y0); lay(draw(p, T - 6, true), T - 6, T * 2, y0);
  lay(draw(p, 58, false), 58, T * 3, y0); lay(draw(p, 58, true), 58, T * 3, y0 + 64); lay(draw(p, 116, true), 116, T * 3, y0 + 130);
});
const row = Math.ceil(W * 3 / 4) * 4, bmp = Buffer.alloc(54 + row * H);
bmp.write('BM'); bmp.writeUInt32LE(bmp.length, 2); bmp.writeUInt32LE(54, 10); bmp.writeUInt32LE(40, 14); bmp.writeInt32LE(W, 18); bmp.writeInt32LE(-H, 22); bmp.writeUInt16LE(1, 26); bmp.writeUInt16LE(24, 28);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) bmp.fill(img[y * W + x], 54 + y * row + x * 3, 57 + y * row + x * 3);
const file = join(out, `skulls-${first}.png`);
writeFileSync(`${file}.bmp`, bmp); execFileSync('sips', ['-s', 'format', 'png', `${file}.bmp`, '--out', file], { stdio: 'ignore' }); rmSync(`${file}.bmp`);
console.log(file);
