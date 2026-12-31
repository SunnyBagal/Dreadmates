import * as THREE from 'three';
import { BANKS, DEEP, ISLANDS, ROCKS, WRECKS, clamp, inWreck, inland, lerp, rng, seaBed, smoothstep, wreckToWorld } from '@dreadmates/shared';
import { lattice } from './textures.ts';

/** A piece of sea floor and all that grows on it, in one mesh. The first `main` corners of it are the large shapes, all that can be made out from far off; `all` has the small things too. */
export interface Patch { x: number; z: number; r: number; main: number; all: number; geometry: THREE.BufferGeometry }
type V = [number, number, number];

/** Nothing grows higher than this, so no keel ever ploughs through it. */
const TOP = -3.6;
/** Round an island: how many pieces the ring is cut into. */
const SECTORS = 16;

// Mostly the browns, buffs and dull greens of real reefs, so that the one warm piece in four or five is worth seeing.
const CORAL = [0x9a7f58, 0x7f8a5c, 0xa88e86, 0x8a6f7c, 0xb39a6a, 0x6f8478, 0x94765e, 0x857a90, 0xff7038, 0xf0504a, 0xffa03a], SPONGE = [0xa08a4a, 0x8a7a58, 0x7d6f86, 0x9a8f62, 0xffa02a], ASH = [0xb9b2a6, 0x9d9a96, 0x8a7f86];

/** What makes stones and corals lumpy. */
const BUMPS = lattice(16, 7);

/** Collects leaves, branches and stones. Each corner has its colour and how far the swell moves it. */
class Bed {
  /** Ten numbers to a corner: place, way it faces, colour and sway. Doubled when full. */
  private data = new Float32Array(10 * 4096); private n = 0; private idx: number[] = []; private fine: number[] = [];
  private c = new THREE.Color(); private d = new THREE.Color(); private low = new THREE.Color();
  readonly x: number; readonly z: number; readonly r: number;
  constructor(x: number, z: number, r: number) { this.x = x; this.z = z; this.r = r; }
  get empty(): boolean { return this.idx.length === 0; }
  private corner(p: V, n: V, c: THREE.Color, k: number, s: number): number {
    let i = this.n * 10, a = this.data;
    if (i === a.length) { a = new Float32Array(i * 2); a.set(this.data); this.data = a; }
    a[i++] = p[0]; a[i++] = p[1]; a[i++] = p[2]; a[i++] = n[0]; a[i++] = n[1]; a[i++] = n[2]; a[i++] = c.r * k; a[i++] = c.g * k; a[i++] = c.b * k; a[i] = s;
    return this.n++;
  }

  /** Runs `f`, and leaves what it makes out of the view from far off. */
  private small(f: () => void): void { const { idx } = this; this.idx = this.fine; f(); this.idx = idx; }

  /** One long blade on a kelp stem: narrow where it joins, widest a third of the way, drooping to a point. */
  private blade(x: number, y: number, z: number, g: number, L: number, wide: number, k: number, s: number): void {
    const { c } = this, dx = Math.cos(g), dz = Math.sin(g), n: V = [dx * 0.35, 0.88, dz * 0.35];
    let a = this.corner([x, y, z], n, c, k * 0.7, s), b = a;
    for (const [t, up, w] of [[0.3, 0.12, 1], [0.68, 0.09, 0.8]] as const) {
      const px = x + dx * L * t, pz = z + dz * L * t, e = this.corner([px - dz * wide * w, y + L * up, pz + dx * wide * w], n, c, k, s + t * 0.16), f = this.corner([px + dz * wide * w, y + L * (up - 0.03), pz - dx * wide * w], n, c, k * 0.86, s + t * 0.16);
      this.idx.push(a, e, f); if (a !== b) this.idx.push(a, f, b);
      a = e; b = f;
    }
    this.idx.push(a, this.corner([x + dx * L, y - L * 0.12, z + dz * L], n, c, k * 1.25, s + 0.24), b);
  }
  /** A stem that rises from `o`, leaning, with blades all the way up. */
  kelp(o: V, tall: number, r: () => number): void {
    const { c, d } = this, turn = r() * 6.28, cx = Math.cos(turn), cz = Math.sin(turn), lx = (r() - 0.5) * 0.12, lz = (r() - 0.5) * 0.12, n = Math.max(5, Math.round(tall / 0.62)), tone = 0.85 + r() * 0.4;
    let a = -1, b = -1;
    for (let i = 0; i <= n; i++) {
      const t = i / n, y = t * tall, x = o[0] + lx * y, z = o[2] + lz * y, s = t ** 1.4 * Math.min(1.5, tall * 0.13), w = 0.026 * (1 - t * 0.6), k = tone * lerp(0.5, 1.1, t);
      c.setHex(0x55682a).lerp(d.setHex(0xd0ad3a), t);
      const p = this.corner([x - cx * w, o[1] + y, z - cz * w], [-cz, 0.5, cx], c, k, s), q = this.corner([x + cx * w, o[1] + y, z + cz * w], [-cz, 0.5, cx], c, k, s);
      if (i) this.idx.push(a, b, p, p, b, q);
      a = p; b = q;
      const leaf = (): void => this.blade(x, o[1] + y, z, turn + i * 2.5 + r() * 0.7, (0.7 + r() * 0.55) * (1.1 - 0.4 * t), 0.034 + r() * 0.018, k, s);
      if (i % 2) leaf(); else if (i) this.small(leaf);
    }
    // The crown spreads out under the light.
    for (let i = 0; i < 3; i++) this.blade(o[0] + lx * tall, o[1] + tall, o[2] + lz * tall, turn + i * 2.1, 0.9, 0.04, tone * 1.15, Math.min(1.5, tall * 0.13));
  }
  /** Ribbon grass in a tuft. */
  grass(o: V, tall: number, r: () => number): void { this.small(() => this.tuft(o, tall, r)); }
  private tuft(o: V, tall: number, r: () => number): void {
    const { c, d } = this;
    for (let i = 0; i < 8; i++) {
      const g = r() * 6.28, dx = Math.cos(g), dz = Math.sin(g), out = 0.05 + r() * 0.16, h = tall * (0.6 + r() * 0.6), w = 0.028 + r() * 0.014, x = o[0] + dx * out, z = o[2] + dz * out, k = 0.8 + r() * 0.4;
      c.setHex(0x3e6f35); d.setHex(0x9cc05a);
      const n: V = [dx * 0.4, 0.85, dz * 0.4], a = this.corner([x - dz * w, o[1] - 0.05, z + dx * w], n, c, k * 0.55, 0), b = this.corner([x + dz * w, o[1] - 0.05, z - dx * w], n, c, k * 0.55, 0);
      c.lerp(d, 0.5);
      const e = this.corner([x + dx * h * 0.12 - dz * w, o[1] + h * 0.6, z + dz * h * 0.12 + dx * w], n, c, k, 0.06 * h), f = this.corner([x + dx * h * 0.12 + dz * w, o[1] + h * 0.6, z + dz * h * 0.12 - dx * w], n, c, k, 0.06 * h);
      const t = this.corner([x + dx * h * 0.34, o[1] + h, z + dz * h * 0.34], n, d, k, 0.17 * h);
      this.idx.push(a, b, e, e, b, f, e, f, t);
    }
  }
  /** Round and lumpy: a stone, or a coral shaped like one. */
  lump(o: V, rx: number, ry: number, seg: number, tint: number, top: number, rough: number, seed: number): void {
    const { c, d } = this, rows = Math.max(3, seg >> 1), at = this.n, n = BUMPS, low = this.low.setHex(tint), high = d.setHex(top);
    for (let j = 0; j <= rows; j++) for (let i = 0; i < seg; i++) {
      const th = (j / rows) * 1.9, g = (i / seg) * 6.2832, sx = Math.sin(th) * Math.cos(g), sy = Math.cos(th), sz = Math.sin(th) * Math.sin(g);
      const w = 1 + (n(sx * 1.7 + seed, sz * 1.7 + sy * 1.3 + seed) - 0.5) * rough * 1.6 + (n(sx * 4 + seed * 3, sz * 4 + sy * 4) - 0.5) * rough * 0.6;
      c.copy(low).lerp(high, smoothstep(0.1, 0.9, sy + (w - 1) * 2));
      this.corner([o[0] + sx * rx * w, o[1] + sy * ry * w, o[2] + sz * rx * w], [sx, sy, sz], c, lerp(0.5, 1.05, clamp(sy * 0.6 + 0.45, 0, 1)) * (0.82 + (w - 1) * 1.5 + 0.18), 0);
    }
    for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) { const k = (i + 1) % seg, p = at + j * seg + i, q = at + j * seg + k; this.idx.push(p, q, p + seg, q, q + seg, p + seg); }
  }
  /** Round tapering twig, `seg`-sided. */
  private twig(a: V, b: V, r0: number, r1: number, seg: number, tint: number, k0: number, k1: number, s0: number, s1: number): void {
    const { c } = this, dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L = Math.hypot(dx, dy, dz) || 1, flat = Math.hypot(dx, dz) || 1e-4;
    const ux = dz / flat, uz = -dx / flat, vx = -(dy * uz) / L, vy = (dz * ux - dx * uz) / -L, vz = (dy * ux) / L, at = this.n;
    c.setHex(tint);
    for (let e = 0; e < 2; e++) for (let i = 0; i < seg; i++) {
      const g = (i / seg) * 6.2832, q = Math.cos(g), w = Math.sin(g), n: V = [ux * q + vx * w, vy * w, uz * q + vz * w], o = e ? b : a, r = e ? r1 : r0;
      this.corner([o[0] + n[0] * r, o[1] + n[1] * r, o[2] + n[2] * r], n, c, e ? k1 : k0, e ? s1 : s0);
    }
    for (let i = 0; i < seg; i++) { const k = (i + 1) % seg; this.idx.push(at + i, at + k, at + seg + i, at + k, at + seg + k, at + seg + i); }
  }
  /** Closes the end of the last twig with a round tip. */
  private tip(a: V, b: V, w: number, seg: number, tint: number, k: number): void {
    const at = this.n - seg, L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1, n: V = [(b[0] - a[0]) / L, (b[1] - a[1]) / L, (b[2] - a[2]) / L];
    this.c.setHex(tint);
    const e = this.corner([b[0] + n[0] * w, b[1] + n[1] * w, b[2] + n[2] * w], n, this.c, k, 0);
    for (let i = 0; i < seg; i++) this.idx.push(at + i, at + (i + 1) % seg, e);
  }
  /** Antlers of coral, forking twice, knobbly, and pale at the round tips. */
  antlers(o: V, size: number, tint: number, r: () => number): void {
    const grow = (a: V, g: number, up: number, L: number, w: number, left: number): void => {
      const b: V = [a[0] + Math.cos(g) * Math.cos(up) * L, a[1] + Math.sin(up) * L, a[2] + Math.sin(g) * Math.cos(up) * L];
      const mid: V = [lerp(a[0], b[0], 0.5) + (r() - 0.5) * w * 1.3, lerp(a[1], b[1], 0.5), lerp(a[2], b[2], 0.5) + (r() - 0.5) * w * 1.3], k = lerp(1.3, 0.6, left / 3), draw = (): void => {
        if (left) { this.twig(a, mid, w, w * 0.8, 6, tint, k * 0.9, k, 0, 0); this.twig(mid, b, w * 0.8, w * 0.86, 6, tint, k, k * 1.1, 0, 0); }
        else { this.twig(a, b, w, w * 0.8, 5, tint, k, 1.55, 0, 0); this.tip(a, b, w * 0.8, 5, tint, 1.7); }
      };
      if (left) draw(); else this.small(draw);
      if (left > 0) for (let i = 0; i < 2 + (left === 3 ? 1 : 0); i++) grow(b, g + (i - 0.5) * 1.3 + (r() - 0.5) * 0.9, clamp(up + (r() - 0.35) * 0.7, 0.3, 1.45), L * (0.7 + r() * 0.2), w * 0.72, left - 1);
    };
    for (let i = 0; i < 3; i++) grow([o[0], o[1] - 0.05, o[2]], i * 2.09 + r(), 0.7 + r() * 0.5, size * 0.3, size * 0.05, 2);
  }
  /** A sea fan: a flat net of twigs, spread across the swell. */
  fan(o: V, size: number, tint: number, r: () => number): void {
    const g = r() * 3.14, cx = Math.cos(g), cz = Math.sin(g);
    const grow = (x: number, y: number, a: number, L: number, w: number, left: number): void => {
      const X = x + Math.sin(a) * L, Y = y + Math.cos(a) * L, s = (v: number): number => (v / size) ** 1.5 * 0.16 * size;
      const draw = (): void => this.twig([o[0] + cx * x, o[1] + y, o[2] + cz * x], [o[0] + cx * X, o[1] + Y, o[2] + cz * X], w, w * 0.7, 3, tint, lerp(1.25, 0.6, left / 4), lerp(1.45, 0.7, left / 4), s(y), s(Y));
      if (left) draw(); else this.small(draw);
      if (left > 0) for (const q of [-1, 1]) grow(X, Y, a + q * (0.32 + r() * 0.2), L * 0.8, w * 0.74, left - 1);
    };
    for (const a of [-0.5, 0, 0.5]) grow(0, -0.05, a, size * 0.27, size * 0.028, 3);
  }
  /** A shelf of coral on a short stalk. */
  table(o: V, size: number, tint: number, r: () => number): void {
    const { c } = this, seg = 14, at = this.n, h = size * 0.42;
    this.twig(o, [o[0], o[1] + h, o[2]], size * 0.14, size * 0.2, 7, tint, 0.4, 0.5, 0, 0);
    c.setHex(tint);
    for (const [k, y, shade, up] of [[0, 0.02, 0.95, 1], [0.62, 0.06, 1, 1], [1, 0.1, 1.5, 1], [0.95, 0.04, 0.6, -1], [0, -0.1, 0.35, -1]] as const) for (let i = 0; i < seg; i++) {
      const g = (i / seg) * 6.2832, w = size * k * (0.86 + 0.14 * Math.sin(g * 3 + o[0]) + (r() - 0.5) * 0.07);
      this.corner([o[0] + Math.cos(g) * w, o[1] + h + y * size, o[2] + Math.sin(g) * w], [0, up, 0], c, shade * (0.92 + r() * 0.16), 0);
    }
    for (let j = 0; j < 4; j++) for (let i = 0; i < seg; i++) { const k = (i + 1) % seg, p = at + 28 - 14 + j * seg + i, q = at + 14 + j * seg + k; this.idx.push(p, q, p + seg, q, q + seg, p + seg); }
  }
  /** Open tubes standing together. */
  tubes(o: V, size: number, tint: number, r: () => number): void {
    for (let i = 0; i < 6; i++) {
      const g = i * 2.4 + r(), out = size * (0.06 + 0.26 * Math.sqrt(i / 6)), h = size * (0.5 + r() * 0.6), a: V = [o[0] + Math.cos(g) * out, o[1] - 0.05, o[2] + Math.sin(g) * out], b: V = [a[0] + Math.cos(g) * h * 0.18, a[1] + h, a[2] + Math.sin(g) * h * 0.18], w = size * 0.085 * (0.8 + r() * 0.5);
      this.twig(a, b, w * 0.75, w * 1.1, 8, tint, 0.5, 1.25, 0, 0);
      this.small(() => this.twig(b, [b[0], b[1] - w * 2.4, b[2]], w * 1.1, w * 0.4, 8, tint, 0.34, 0.02, 0, 0));
    }
  }
  star(o: V, size: number, tint: number, r: () => number): void { this.small(() => this.arms(o, size, tint, r)); }
  private arms(o: V, size: number, tint: number, r: () => number): void {
    const { c } = this, turn = r() * 6.28, mid = (c.setHex(tint), this.corner([o[0], o[1] + size * 0.26, o[2]], [0, 1, 0], c, 1.1, 0)), at = mid + 1;
    for (let i = 0; i < 10; i++) { const g = turn + i * 0.62832, w = size * (i % 2 ? 0.36 : 1); this.corner([o[0] + Math.cos(g) * w, o[1] + (i % 2 ? 0.05 : 0.03), o[2] + Math.sin(g) * w], [Math.cos(g) * 0.4, 0.9, Math.sin(g) * 0.4], c, i % 2 ? 0.75 : 1, 0); }
    for (let i = 0; i < 10; i++) this.idx.push(mid, at + (i + 1) % 10, at + i);
  }
  patch(): Patch {
    const g = new THREE.BufferGeometry();
    const pick = (from: number, size: number): THREE.BufferAttribute => { const out = new Float32Array(this.n * size); for (let i = 0; i < this.n; i++) for (let k = 0; k < size; k++) out[i * size + k] = this.data[i * 10 + from + k]; return new THREE.BufferAttribute(out, size); };
    g.setAttribute('position', pick(0, 3)); g.setAttribute('normal', pick(3, 3)); g.setAttribute('color', pick(6, 3)); g.setAttribute('sway', pick(9, 1));
    g.setIndex(this.idx.concat(this.fine)); g.computeBoundingSphere();
    // Room for the swell to lean things past their own corners.
    g.boundingSphere!.radius += 2;
    return { x: this.x, z: this.z, r: this.r, main: this.idx.length, all: this.idx.length + this.fine.length, geometry: g };
  }
}

/** A boulder that reaches down to the ground on its low side too, however steep it is there. */
function boulder(b: Bed, x: number, z: number, rx: number, ry: number, sunk: number, seg: number, tint: number, top: number, rough: number, seed: number): void {
  const y = seaBed(x, z), low = Math.min(seaBed(x + rx, z), seaBed(x - rx, z), seaBed(x, z + rx), seaBed(x, z - rx)), drop = Math.min(rx * 1.5, Math.max(0, y - low)) * 0.8;
  b.lump([x, y - sunk - drop, z], rx, ry + drop, seg, tint, top, rough, seed);
}
/** A coral head: a mound of stone with something of every sort on it, brightest where the light still reaches. */
function reef(b: Bed, x: number, z: number, size: number, r: () => number, bleak: boolean): void {
  const pick = (from: number[]): number => (bleak ? ASH : from)[Math.floor(r() * (bleak ? ASH : from).length)];
  const y = seaBed(x, z), h = size * 0.5;
  boulder(b, x, z, size * 0.85, h, h * 0.25, 18, 0x6a5f52, bleak ? 0x7c787a : 0xa98f86, 0.5, r() * 20);
  for (let i = 0, n = Math.round(8 + size * 7); i < n; i++) {
    const g = r() * 6.28, out = Math.sqrt(r()) * size * 1.35, px = x + Math.cos(g) * out, pz = z + Math.sin(g) * out, on = Math.max(0, 1 - (out / (size * 0.85)) ** 2), py = Math.max(seaBed(px, pz) - 0.12, on ? y - h * 0.25 + Math.sqrt(on) * h * 0.86 : -99), s = 0.4 + r() ** 1.7 * 0.85, k = r();
    if (py + s > TOP) continue;
    const o: V = [px, py, pz];
    if (k < 0.24) b.antlers(o, s * 1.2, pick(CORAL), r);
    else if (k < 0.42) b.fan(o, s * 1.5, pick(CORAL), r);
    else if (k < 0.6) b.lump([px, py - s * 0.1, pz], s * 0.5, s * 0.4, 12, pick(CORAL), pick([0xc9bd94, 0xa9a47c]), 0.28, r() * 20);
    else if (k < 0.76) b.tubes(o, s * 1.1, pick(SPONGE), r);
    else if (k < 0.88) b.table(o, s * 0.85, pick(CORAL), r);
    else b.grass(o, 0.5 + r() * 0.4, r);
  }
}
/** A stand of kelp reaching for the light. */
function grove(b: Bed, x: number, z: number, size: number, n: number, r: () => number): void {
  for (let i = 0; i < n; i++) {
    const g = r() * 6.28, out = Math.sqrt(r()) * size, px = x + Math.cos(g) * out, pz = z + Math.sin(g) * out, y = seaBed(px, pz), tall = Math.min(TOP - y - r() * 2, 5 + r() * 9);
    if (tall < 2 || inWreck(px, pz)) continue;
    for (let k = 0; k < 2; k++) b.kelp([px + (r() - 0.5) * 0.5, y - 0.1, pz + (r() - 0.5) * 0.5], tall * (0.7 + r() * 0.3), r);
  }
}
/** Loose things on open sand. */
function strew(b: Bed, x: number, z: number, r: () => number, bleak: boolean): void {
  const y = seaBed(x, z), k = r();
  if (y > TOP - 0.6 || y < DEEP + 0.4 || inWreck(x, z)) return;
  if (k < 0.62) for (let i = 0; i < 4; i++) { const px = x + (r() - 0.5) * 1.6, pz = z + (r() - 0.5) * 1.6; b.grass([px, seaBed(px, pz), pz], 0.4 + r() * 0.5, r); }
  else if (k < 0.9) { const s = 0.2 + r() ** 3 * 1.5; if (WRECKS.some((w) => Math.hypot(w.x - x, w.z - z) < 11)) return; boulder(b, x, z, s, s * 0.7, s * 0.2, s > 0.6 ? 12 : 8, bleak ? 0x2f2b30 : 0x6b6353, bleak ? 0x4a464c : 0x6f8054, 0.55, r() * 20); }
  else b.star([x, y, z], 0.16 + r() * 0.12, [0xe0602f, 0xc83a4a, 0xe8b04a][Math.floor(r() * 3)], r);
}

export function gardens(): Patch[] {
  const out: Patch[] = [], r = rng(515);
  const keep = (b: Bed): void => { if (!b.empty) out.push(b.patch()); };
  for (const isle of ISLANDS) {
    /** A spot `s` metres out from the waterline. */
    const spot = (g: number, s: number): [number, number] => { const e = inland(isle, isle.x + Math.sin(g), isle.z + Math.cos(g)) + 1 + s; return [isle.x + Math.sin(g) * e, isle.z + Math.cos(g) * e]; };
    for (let k = 0; k < SECTORS; k++) {
      const w = 6.2832 / SECTORS, g0 = k * w, any = (): number => g0 + r() * w, [mx, mz] = spot(g0 + w / 2, 22), b = new Bed(mx, mz, 26), few = isle.bleak ? 0.35 : 1;
      for (let i = 0; i < 3 * few; i++) { const [x, z] = spot(any(), 10 + r() ** 1.3 * 15); reef(b, x, z, 1.3 + r() * 1.7, r, !!isle.bleak); }
      for (let i = 0; i < 1; i++) { const [x, z] = spot(any(), 17 + r() * 16); grove(b, x, z, 4 + r() * 3, Math.round((9 + r() * 6) * few), r); }
      for (let i = 0; i < 40 * few; i++) { const [x, z] = spot(any(), 8 + r() ** 1.4 * 48); strew(b, x, z, r, !!isle.bleak); }
      keep(b);
    }
    // Something to see straight away on the usual way down, from where the ship lies.
    const at = Math.atan2(isle.quay.x - isle.x, isle.quay.z - isle.z), own = rng(77 + isle.id), [bx, bz] = spot(at, 16), b = new Bed(bx, bz, 16);
    for (const [turn, s, size] of [[-0.2, 11, 1.1], [-0.09, 15, 1.5], [0.07, 10.5, 1], [0.12, 17, 1.6], [0.24, 12, 1.2]].slice(0, isle.bleak ? 2 : 5)) reef(b, ...spot(at + turn, s), size, own, !!isle.bleak);
    grove(b, ...spot(at + 0.2, 23), 3, isle.bleak ? 2 : 5, own);
    keep(b);
  }
  for (const k of ROCKS) {
    const b = new Bed(k.x, k.z, k.r * 3);
    for (let i = 0; i < 3; i++) { const g = r() * 6.28, d = k.r * (1.5 + r() * 0.5); reef(b, k.x + Math.cos(g) * d, k.z + Math.sin(g) * d, 1 + r() * 1.2, r, false); }
    { const g = r() * 6.28, d = k.r * (1.7 + r() * 0.3); grove(b, k.x + Math.cos(g) * d, k.z + Math.sin(g) * d, 3, 7, r); }
    for (let i = 0; i < 26; i++) { const g = r() * 6.28, d = k.r * (1.35 + r() * 1.1); strew(b, k.x + Math.cos(g) * d, k.z + Math.sin(g) * d, r, false); }
    keep(b);
  }
  BANKS.forEach((k, n) => {
    const b = new Bed(k.x, k.z, k.r + 22), w = WRECKS[n], p = { x: 0, z: 0 };
    // Coral has made itself at home round her, but leaves the way in clear.
    for (const [x, z, s] of [[-5, -4, 1.7], [5.4, -6.5, 1.5], [4.6, 4.5, 1.9], [-4.4, 7.5, 1.3], [1.5, 13.5, 1.6], [-7.5, 2, 1.1], [-1.5, -11, 1.4], [9, 0, 1.2]]) { wreckToWorld(w, x, z, p); reef(b, p.x, p.z, s, r, false); }
    for (const [x, z] of [[-12, -7], [11, 8], [-8, 14], [16, -15]]) { wreckToWorld(w, x, z, p); grove(b, p.x, p.z, 3.5, 9, r); }
    for (let i = 0; i < 120; i++) { const g = r() * 6.28, d = 4 + Math.sqrt(r()) * (k.r + 14); strew(b, k.x + Math.cos(g) * d, k.z + Math.sin(g) * d, r, false); }
    keep(b);
  });
  return out;
}
