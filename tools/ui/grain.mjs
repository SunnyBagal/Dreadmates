// Noise, blur and picture writing for the baked interface pieces. Plain arithmetic, so every bake gives the same picture.
import { deflateSync } from 'node:zlib';

export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const mix = (a, b, t) => a + (b - a) * t;
export const step = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const hash = (x, y, s) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
/** Smooth noise from 0 to 1. */
export function noise(x, y, s = 1) {
  const i = Math.floor(x), j = Math.floor(y); let f = x - i, g = y - j;
  f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g);
  return mix(mix(hash(i, j, s), hash(i + 1, j, s), f), mix(hash(i, j + 1, s), hash(i + 1, j + 1, s), f), g);
}
/** Several layers of it, coarse to fine. */
export function fbm(x, y, s = 1, n = 4) { let v = 0, a = 0.5, t = 0; for (let k = 0; k < n; k++) { v += a * noise(x, y, s + k * 17); t += a; x = x * 2.03 + 5.3; y = y * 2.03 + 1.7; a *= 0.5; } return v / t; }
/** The same every time: a small source of dice. */
export const dice = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

/** A soft blur, three passes of a box each way. */
export function blur(src, w, h, r) {
  let a = src, b = new Float32Array(src.length); r = Math.max(1, Math.round(r)); const n = 2 * r + 1;
  for (let pass = 0; pass < 6; pass++) {
    const across = pass % 2 === 0, lines = across ? h : w, len = across ? w : h, go = across ? 1 : w, skip = across ? w : 1;
    const out = pass === 0 ? b : new Float32Array(src.length);
    for (let l = 0; l < lines; l++) {
      const o = l * skip; let sum = 0;
      for (let k = -r; k <= r; k++) sum += a[o + clamp(k, 0, len - 1) * go];
      for (let i = 0; i < len; i++) { out[o + i * go] = sum / n; sum += a[o + Math.min(len - 1, i + r + 1) * go] - a[o + Math.max(0, i - r) * go]; }
    }
    a = out;
  }
  return a;
}

/** A picture: four numbers a dot, 0 to 1, colour not multiplied by its cover. */
export const sheet = (w, h) => ({ w, h, d: new Float32Array(w * h * 4) });
export function paste(to, from, x, y) { for (let j = 0; j < from.h; j++) to.d.set(from.d.subarray(j * from.w * 4, (j + 1) * from.w * 4), ((y + j) * to.w + x) * 4); }
/** Lays colour `c` with cover `a` over the dot at `i`. */
export function over(d, i, r, g, b, a) {
  const was = d[i + 3], now = a + was * (1 - a); if (now <= 0) return;
  d[i] = (r * a + d[i] * was * (1 - a)) / now; d[i + 1] = (g * a + d[i + 1] * was * (1 - a)) / now; d[i + 2] = (b * a + d[i + 2] * was * (1 - a)) / now; d[i + 3] = now;
}
const table = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = (b) => { let c = 0xffffffff; for (const v of b) c = table[(c ^ v) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
export function png({ w, h, d }) {
  const raw = Buffer.alloc(h * (w * 4 + 1));
  for (let y = 0; y < h; y++) for (let i = 0; i < w * 4; i++) raw[y * (w * 4 + 1) + 1 + i] = Math.round(clamp(d[y * w * 4 + i]) * 255);
  const part = (kind, body) => { const b = Buffer.concat([Buffer.from(kind), body]), o = Buffer.alloc(b.length + 8); o.writeUInt32BE(body.length); b.copy(o, 4); o.writeUInt32BE(crc(b), b.length + 4); return o; };
  const head = Buffer.alloc(13); head.writeUInt32BE(w); head.writeUInt32BE(h, 4); head.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part('IHDR', head), part('IDAT', deflateSync(raw)), part('IEND', Buffer.alloc(0))]);
}
