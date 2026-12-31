import * as THREE from 'three';
import type { V } from './build.ts';

/** Which joints a corner hangs on, and how much on each. */
export type Hang = readonly (readonly [bone: number, share: number])[];
type Pick<T> = T | ((p: V) => T);
const clamp = (x: number): number => Math.min(1, Math.max(0, x));
export const step = (a: number, b: number, x: number): number => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
export const at3 = (a: V, b: V, t: number): V => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a: V, b: V): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: V): V => { const l = Math.sqrt(dot(a, a)) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const TAU = Math.PI * 2;

/** An upright ring, wider than deep: `flat` below 1 squares it off, and `push` moves each corner out by some metres. */
export function ring(o: V, rx: number, rz: number, seg: number, more: { square?: number; push?: (g: number, i: number) => number; lift?: (g: number, i: number) => number } = {}): V[] {
  return Array.from({ length: seg }, (_, i): V => {
    const g = i / seg * TAU, c = Math.cos(g), s = Math.sin(g), k = more.square ? (Math.abs(c) ** more.square + Math.abs(s) ** more.square) ** (-1 / more.square) : 1, out = more.push?.(g, i) ?? 0;
    return [o[0] + c * (rx * k + out), o[1] + (more.lift?.(g, i) ?? 0), o[2] + s * (rz * k + out)];
  });
}

export interface Loft { /** Close the first and the last ring. */ caps?: [boolean, boolean]; /** Every face by itself, for carved and folded things. */ hard?: boolean; /** Lighter or darker, by ring and by corner. */ shade?: (ring: number, corner: number) => number; /** Another colour than the one in hand. */ hex?: (ring: number, corner: number) => number | undefined; /** Not round but a strip: the last corner of a ring does not meet the first. */ open?: boolean; /** The colour of its other side, if that can be seen. */ lining?: number }

/** Soft shapes for bodies: skins over rings, cloth that hangs on several joints at once, metal, embers and things that move in the wind. */
export class Clay {
  private pos: number[] = []; private nor: number[] = []; private col: number[] = []; private bones: number[] = []; private shares: number[] = []; private metal: number[] = []; private live: number[] = [];
  private c = new THREE.Color();
  /** What new corners hang on. */
  on: Pick<number | Hang> = 0;
  /** 1 for metal. */ shine = 0;
  /** Light of its own, 0 to 1 and more. Below 0 it is smoke, and at -1 there is nothing left of it. */ glow: Pick<number> = 0;
  /** How far it moves by itself, in metres. */ sway: Pick<number> = 0;

  color(hex: number, shade = 1): this { this.c.setHex(hex).multiplyScalar(shade); return this; }
  private put(p: V, n: V, k: number, c = this.c): void {
    this.pos.push(p[0], p[1], p[2]); this.nor.push(n[0], n[1], n[2]); this.col.push(c.r * k, c.g * k, c.b * k); this.metal.push(this.shine);
    this.live.push(typeof this.sway === 'function' ? this.sway(p) : this.sway, typeof this.glow === 'function' ? this.glow(p) : this.glow);
    const h = typeof this.on === 'function' ? this.on(p) : this.on;
    if (typeof h === 'number') { this.bones.push(h, 0, 0, 0); this.shares.push(1, 0, 0, 0); return; }
    let all = 0; for (const q of h) all += q[1]; for (let i = 0; i < 4; i++) { this.bones.push(h[i]?.[0] ?? 0); this.shares.push(h[i] ? h[i][1] / all : 0); }
  }
  /** A skin over rings of corners, all with the same number of them. Which side is out is worked out. */
  loft(rings: V[][], o: Loft = {}): void {
    const n = rings[0].length, R = rings.length, wide = o.open ? n - 1 : n, mid = rings.map((r): V => { let x = 0, y = 0, z = 0; for (const p of r) { x += p[0]; y += p[1]; z += p[2]; } return [x / n, y / n, z / n]; });
    const face: V[][] = [], nor: V[][] = rings.map((r) => r.map((): V => [0, 0, 0])); let out = 0;
    for (let r = 0; r + 1 < R; r++) { face.push([]); for (let i = 0; i < wide; i++) {
      const j = (i + 1) % n, a = rings[r][i], b = rings[r][j], c = rings[r + 1][j], d = rings[r + 1][i], f = cross(sub(c, a), sub(d, b)), m = mid[r], e = mid[r + 1];
      face[r].push(f); out += dot(f, [a[0] + c[0] - m[0] - e[0], a[1] + c[1] - m[1] - e[1], a[2] + c[2] - m[2] - e[2]]);
      for (const q of [nor[r][i], nor[r][j], nor[r + 1][j], nor[r + 1][i]] as [number, number, number][]) { q[0] += f[0]; q[1] += f[1]; q[2] += f[2]; }
    } }
    // Rings drawn in to one point share one normal.
    rings.forEach((r, k) => { if (r.every((p) => Math.abs(p[0] - r[0][0]) + Math.abs(p[1] - r[0][1]) + Math.abs(p[2] - r[0][2]) < 1e-5)) { let s: V = [0, 0, 0]; for (const q of nor[k]) s = [s[0] + q[0], s[1] + q[1], s[2] + q[2]]; nor[k] = r.map(() => s); } });
    const way = out < 0 ? -1 : 1, keep = this.c.clone(), tint = new THREE.Color(), back = o.lining === undefined ? undefined : new THREE.Color(o.lining);
    for (let r = 0; r + 1 < R; r++) for (let i = 0; i < wide; i++) {
      const j = (i + 1) % n, id: [number, number][] = [[r, i], [r, j], [r + 1, j], [r + 1, i]], flat = unit(face[r][i]);
      const corner = ([a, b]: [number, number], side: number): void => { const m = o.hard ? flat : unit(nor[a][b]), hex = o.hex?.(a, b), k = o.shade?.(a, b) ?? 1; this.put(rings[a][b], [m[0] * way * side, m[1] * way * side, m[2] * way * side], side < 0 ? k * 0.8 : k, side < 0 ? back : hex === undefined ? keep : tint.setHex(hex)); };
      for (const [x, y, z] of [[0, 1, 2], [0, 2, 3]]) {
        const p = rings[id[x][0]][id[x][1]], q = rings[id[y][0]][id[y][1]], s = rings[id[z][0]][id[z][1]], f = cross(sub(q, p), sub(s, p)); if (dot(f, f) < 1e-14) continue;
        for (const k of way > 0 ? [x, y, z] : [x, z, y]) corner(id[k], 1);
        if (back) for (const k of way > 0 ? [x, z, y] : [x, y, z]) corner(id[k], -1);
      }
    }
    o.caps?.forEach((on, end) => { if (!on) return; const k = end ? R - 1 : 0, r = rings[k], m = mid[k], to = mid[end ? R - 2 : 1], w = unit(sub(m, to)), s = o.shade?.(k, 0) ?? 1; for (let i = 0; i < n; i++) { const a = r[i], b = r[(i + 1) % n], f = cross(sub(a, m), sub(b, m)), t = dot(f, w) > 0; this.put(m, w, s); this.put(t ? a : b, w, s); this.put(t ? b : a, w, s); } });
  }
  /** Round and tapering, along a line of points. `r` is one radius for each, or two: across and along the line's own up. */
  tube(path: readonly V[], r: readonly (number | [number, number])[], seg = 8, o: Loft & { up?: V } = {}): void {
    let up: V = o.up ?? [0, 0, 1];
    this.loft(path.map((p, i) => {
      const d = unit(sub(path[Math.min(path.length - 1, i + 1)], path[Math.max(0, i - 1)])); let s = cross(d, up); if (dot(s, s) < 1e-3) s = cross(d, Math.abs(d[0]) < 0.7 ? [1, 0, 0] : [0, 1, 0]);
      const a = unit(s), b = cross(a, d), q = r[i], [x, y] = typeof q === 'number' ? [q, q] : q; up = b;
      return Array.from({ length: seg }, (_, k): V => { const g = k / seg * TAU, c = Math.cos(g) * x, e = Math.sin(g) * y; return [p[0] + a[0] * c + b[0] * e, p[1] + a[1] * c + b[1] * e, p[2] + a[2] * c + b[2] * e]; });
    }), { caps: [true, true], ...o });
  }
  /** Turned round an axis through `o`, standing up unless told otherwise: pairs of how far along and how wide. */
  spin(o: V, profile: readonly (readonly [number, number])[], seg = 12, more: Loft & { axis?: V; deep?: number } = {}): void {
    const d = unit(more.axis ?? [0, 1, 0]), a = unit(cross(Math.abs(d[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0], d)), b = cross(d, a), k = more.deep ?? 1;
    this.loft(profile.map(([h, r]) => Array.from({ length: seg }, (_, i): V => { const g = i / seg * TAU, c = Math.cos(g) * r, s = Math.sin(g) * r * k; return [o[0] + d[0] * h + a[0] * c + b[0] * s, o[1] + d[1] * h + a[1] * c + b[1] * s, o[2] + d[2] * h + a[2] * c + b[2] * s]; })), more);
  }
  ball(o: V, rx: number, ry: number, rz: number, seg = 10, rings = 6, more: Loft & { from?: number; to?: number } = {}): void {
    const { from = 0, to = 1 } = more;
    this.loft(Array.from({ length: rings + 1 }, (_, j) => { const t = (from + (to - from) * j / rings) * Math.PI, r = Math.sin(t); return Array.from({ length: seg }, (_, i): V => { const g = i / seg * TAU; return [o[0] + Math.cos(g) * r * rx, o[1] + Math.cos(t) * ry, o[2] + Math.sin(g) * r * rz]; }); }), more);
  }
  /** A box with worn corners, turned by `rx, ry, rz` about its middle. */
  box(o: V, w: number, h: number, l: number, turn: V = [0, 0, 0], bevel = 0.012): void {
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(turn[0], turn[1], turn[2], 'YXZ')).setPosition(o[0], o[1], o[2]), t = new THREE.Vector3(), b = Math.min(bevel, w * 0.3, h * 0.3, l * 0.3);
    const level = (y: number, k: number): V[] => { const x = w / 2 - k, z = l / 2 - k, e = Math.min(b, x * 0.5, z * 0.5); return ([[x, z - e], [x - e, z], [e - x, z], [-x, z - e], [-x, e - z], [e - x, -z], [x - e, -z], [x, e - z]] as const).map(([p, q]): V => { t.set(p, y, q).applyMatrix4(m); return [t.x, t.y, t.z]; }); };
    this.loft([level(-h / 2, b), level(-h / 2 + b, 0), level(h / 2 - b, 0), level(h / 2, b)], { hard: true, caps: [true, true], shade: (_, i) => (i % 2 ? 1 : 1.05) });
  }
  /** Something made elsewhere, laid on as it is, in the colour in hand. */
  lay(g: THREE.BufferGeometry): void { const p = g.getAttribute('position').array, n = g.getAttribute('normal').array, k = g.getAttribute('color')?.array; for (let i = 0; i < p.length; i += 3) this.put([p[i], p[i + 1], p[i + 2]], [n[i], n[i + 1], n[i + 2]], k ? k[i] : 1); }
  /** Both sides of the body alike. `s` is 1 on the left. */
  both(f: (s: 1 | -1) => void): void { f(1); f(-1); }

  /** One shape for a skinned mesh, with soft shadow painted wherever little sky can be seen. */
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(), n = this.pos.length / 3, f = (a: number[], k: number): THREE.BufferAttribute => new THREE.BufferAttribute(Float32Array.from(a), k); shadow(this.pos, this.nor, this.col, this.live);
    g.setAttribute('position', f(this.pos, 3)); g.setAttribute('normal', f(this.nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2)); g.setAttribute('color', f(this.col, 3)); g.setAttribute('shine', f(this.metal, 1)); g.setAttribute('live', f(this.live, 2));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(Uint16Array.from(this.bones), 4)); g.setAttribute('skinWeight', f(this.shares, 4));
    return g;
  }
}

/** The side of one cell, how many cells a ray goes, and the ways it goes. */
const CELL = 0.03, FAR = 8, WAYS: V[] = Array.from({ length: 14 }, (_, i): V => { const u = 1 - (i + 0.5) / 7, r = Math.sqrt(1 - u * u), g = i * 2.39996; return [Math.cos(g) * r, u, Math.sin(g) * r]; });
/** Darkens corners by how much stands close before them. The body is cut into cells of 3 cm, and rays go from cell to cell. */
function shadow(pos: number[], nor: number[], col: number[], live: number[]): void {
  const lo = [9, 9, 9], hi = [-9, -9, -9]; for (let i = 0; i < pos.length; i++) { lo[i % 3] = Math.min(lo[i % 3], pos[i]); hi[i % 3] = Math.max(hi[i % 3], pos[i]); }
  const [X, Y, Z] = lo.map((l, k) => Math.ceil((hi[k] - l) / CELL) + 3), full = new Uint8Array(X * Y * Z), cell = (x: number, y: number, z: number): number => Math.floor((x - lo[0]) / CELL + 1) + X * (Math.floor((y - lo[1]) / CELL + 1) + Y * Math.floor((z - lo[2]) / CELL + 1));
  for (let i = 0; i < pos.length; i += 9) {
    if (live[i / 3 * 2] > 0.01 || live[i / 3 * 2 + 1] < 0) continue;
    let long = 0; for (let a = 0; a < 3; a++) { const b = (a + 1) % 3; long = Math.max(long, Math.abs(pos[i + a * 3] - pos[i + b * 3]), Math.abs(pos[i + a * 3 + 1] - pos[i + b * 3 + 1]), Math.abs(pos[i + a * 3 + 2] - pos[i + b * 3 + 2])); }
    const k = Math.max(1, Math.ceil(long / CELL)); for (let u = 0; u <= k; u++) for (let v = 0; u + v <= k; v++) { const p = u / k, q = v / k, r = 1 - p - q; full[cell(pos[i] * r + pos[i + 3] * p + pos[i + 6] * q, pos[i + 1] * r + pos[i + 4] * p + pos[i + 7] * q, pos[i + 2] * r + pos[i + 5] * p + pos[i + 8] * q)] = 1; }
  }
  const known = new Map<string, number>();
  for (let i = 0; i < pos.length; i += 3) {
    if (live[i / 3 * 2 + 1] !== 0) continue;
    const key = `${Math.round(pos[i] * 250)},${Math.round(pos[i + 1] * 250)},${Math.round(pos[i + 2] * 250)},${Math.round(nor[i] * 3)},${Math.round(nor[i + 1] * 3)},${Math.round(nor[i + 2] * 3)}`; let k = known.get(key);
    if (k === undefined) {
      let sum = 0, seen = 0; const x = pos[i] + nor[i] * CELL * 1.7, y = pos[i + 1] + nor[i + 1] * CELL * 1.7, z = pos[i + 2] + nor[i + 2] * CELL * 1.7;
      for (const w of WAYS) { const d = w[0] * nor[i] + w[1] * nor[i + 1] + w[2] * nor[i + 2]; if (d <= 0.1) continue; sum += d; let free = 1; for (let s = 0; s < FAR; s++) { const px = x + w[0] * CELL * s, py = y + w[1] * CELL * s, pz = z + w[2] * CELL * s; if (px < lo[0] || py < lo[1] || pz < lo[2] || px > hi[0] || py > hi[1] || pz > hi[2]) break; if (full[cell(px, py, pz)]) { free = s / FAR * 0.6; break; } } seen += d * free; }
      known.set(key, (k = 0.5 + 0.5 * (sum ? seen / sum : 1)));
    }
    col[i] *= k; col[i + 1] *= k; col[i + 2] *= k;
  }
}
