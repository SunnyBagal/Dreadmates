import * as THREE from 'three';

type V = readonly [number, number, number];
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
// `Math.hypot` guards against numbers we never have, at ten times the price. Half a million of these are made before play.
const len = (a: V): number => Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]);
const dist = (a: V, b: V): number => { const x = a[0] - b[0], y = a[1] - b[1], z = a[2] - b[2]; return Math.sqrt(x * x + y * y + z * z); };
const norm = (a: V): V => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export type { V };

/** Metres of surface covered by one repeat of the wood texture. */
const TILE = 2.2;
const ONE: V = [1, 1, 1];
/** How many corners a new one has room for. */
const ROOM = 512;

/** Collects many small painted pieces into one mesh, so a whole ship is a handful of draw calls. */
export class Builder {
  /** Corner after corner, in lists that double when they are full. */
  private pos = new Float64Array(3 * ROOM); private nor = new Float64Array(3 * ROOM); private uv = new Float64Array(2 * ROOM); private col = new Float64Array(3 * ROOM); private bone = new Uint16Array(ROOM);
  private n = 0;
  private c = new THREE.Color();
  private shift = 0;
  /** Bone index written to new vertices (crew only). */
  currentBone = 0;
  /** Optional light baked into the paint, as a multiplier for red, green and blue at a point. */
  light: ((x: number, y: number, z: number) => V) | undefined;

  private vert(p: V, n: V, u: number, v: number, shade: number): void {
    if (this.n === this.bone.length) this.grow();
    const i = this.n++, k = i * 3, c = this.c, pos = this.pos, nor = this.nor, col = this.col, l = this.light ? this.light(p[0], p[1], p[2]) : ONE;
    pos[k] = p[0]; pos[k + 1] = p[1]; pos[k + 2] = p[2];
    nor[k] = n[0]; nor[k + 1] = n[1]; nor[k + 2] = n[2];
    this.uv[i * 2] = u; this.uv[i * 2 + 1] = v;
    col[k] = c.r * shade * l[0]; col[k + 1] = c.g * shade * l[1]; col[k + 2] = c.b * shade * l[2];
    this.bone[i] = this.currentBone;
  }
  private grow(): void {
    const twice = (a: Float64Array): Float64Array<ArrayBuffer> => { const b = new Float64Array(a.length * 2); b.set(a); return b; }, bone = new Uint16Array(this.bone.length * 2);
    this.pos = twice(this.pos); this.nor = twice(this.nor); this.uv = twice(this.uv); this.col = twice(this.col);
    bone.set(this.bone); this.bone = bone;
  }
  color(hex: number, shade = 1): this { this.c.setHex(hex).multiplyScalar(shade); return this; }

  /** How many corners have been laid down so far. */
  get corners(): number { return this.n; }

  /** Four corners in order. `out` is any vector pointing away from the solid, so winding is always right. */
  quad(a: V, b: V, c: V, d: V, out: V, normals?: [V, V, V, V], shades: [number, number, number, number] = [1, 1, 1, 1]): void {
    const x1 = c[0] - a[0], y1 = c[1] - a[1], z1 = c[2] - a[2], x2 = d[0] - b[0], y2 = d[1] - b[1], z2 = d[2] - b[2];
    let nx = y1 * z2 - z1 * y2, ny = z1 * x2 - x1 * z2, nz = x1 * y2 - y1 * x2;
    const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1, back = nx * out[0] + ny * out[1] + nz * out[2] < 0, far = back ? -l : l;
    nx /= far; ny /= far; nz /= far;
    // Turned round, the second and the last corner change places.
    const p1 = back ? d : b, p3 = back ? b : d, i1 = back ? 3 : 1, i3 = back ? 1 : 3, flat: V = [nx, ny, nz];
    const n0 = normals ? normals[0] : flat, n1 = normals ? normals[i1] : flat, n2 = normals ? normals[2] : flat, n3 = normals ? normals[i3] : flat;
    // Grain runs along the longer edge.
    const e1 = dist(p1, a), e2 = dist(p3, a), o = (this.shift = (this.shift + 0.377) % 1), u1 = o + e1 / TILE, u2 = o + e2 / TILE, along = e1 >= e2 - 1e-9;
    this.vert(a, n0, o, o, shades[0]);
    this.vert(p1, n1, along ? u1 : o, along ? o : u1, shades[i1]);
    this.vert(c, n2, along ? u1 : u2, along ? u2 : u1, shades[2]);
    this.vert(a, n0, o, o, shades[0]);
    this.vert(c, n2, along ? u1 : u2, along ? u2 : u1, shades[2]);
    this.vert(p3, n3, along ? o : u2, along ? u2 : o, shades[i3]);
  }

  /** Box with worn, lighter edges. `m` places it. */
  box(w: number, h: number, l: number, m: THREE.Matrix4, bevel = 0.025, wear = 1.35): void {
    const x = w / 2, y = h / 2, z = l / 2, b = Math.min(bevel, x * 0.45, y * 0.45, z * 0.45);
    const t = (px: number, py: number, pz: number): V => { tv.set(px, py, pz).applyMatrix4(m); return [tv.x, tv.y, tv.z]; };
    const o = t(0, 0, 0);
    const dir = (px: number, py: number, pz: number): V => sub(t(px, py, pz), o);
    const xi = x - b, yi = y - b, zi = z - b;
    for (const s of [1, -1]) {
      this.quad(t(s * x, -yi, -zi), t(s * x, yi, -zi), t(s * x, yi, zi), t(s * x, -yi, zi), dir(s, 0, 0));
      this.quad(t(-xi, s * y, -zi), t(xi, s * y, -zi), t(xi, s * y, zi), t(-xi, s * y, zi), dir(0, s, 0));
      this.quad(t(-xi, -yi, s * z), t(xi, -yi, s * z), t(xi, yi, s * z), t(-xi, yi, s * z), dir(0, 0, s));
    }
    if (b <= 0.001) return;
    const e: [number, number, number, number] = [wear, wear, wear, wear];
    for (const s of [1, -1]) for (const q of [1, -1]) {
      this.quad(t(s * x, q * yi, -zi), t(s * x, q * yi, zi), t(s * xi, q * y, zi), t(s * xi, q * y, -zi), dir(s, q, 0), undefined, e);
      this.quad(t(s * x, -yi, q * zi), t(s * x, yi, q * zi), t(s * xi, yi, q * z), t(s * xi, -yi, q * z), dir(s, 0, q), undefined, e);
      this.quad(t(-xi, s * y, q * zi), t(xi, s * y, q * zi), t(xi, s * yi, q * z), t(-xi, s * yi, q * z), dir(0, s, q), undefined, e);
    }
  }
  boxAt(w: number, h: number, l: number, x: number, y: number, z: number, ry = 0, bevel?: number): void {
    this.box(w, h, l, tm.makeRotationY(ry).setPosition(x, y, z), bevel);
  }

  /** Tapered round bar between two points. */
  bar(a: V, b: V, r0: number, r1: number, seg = 8, caps = true): void {
    const d = norm(sub(b, a));
    const up: V = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    const s = norm(cross(d, up)), t = cross(s, d);
    const ring = (o: V, r: number, i: number): [V, V] => {
      const g = (i / seg) * Math.PI * 2, c = Math.cos(g), q = Math.sin(g);
      const n: V = [s[0] * c + t[0] * q, s[1] * c + t[1] * q, s[2] * c + t[2] * q];
      return [[o[0] + n[0] * r, o[1] + n[1] * r, o[2] + n[2] * r], n];
    };
    for (let i = 0; i < seg; i++) {
      const [a0, n0] = ring(a, r0, i), [a1, n1] = ring(a, r0, i + 1), [b0] = ring(b, r1, i), [b1] = ring(b, r1, i + 1);
      const mid: V = [n0[0] + n1[0], n0[1] + n1[1], n0[2] + n1[2]];
      this.quad(a0, a1, b1, b0, mid, seg > 4 ? [n0, n1, n1, n0] : undefined);
      if (caps && r0 > 0.01) this.quad(a, a0, a1, a, [-d[0], -d[1], -d[2]]);
      if (caps && r1 > 0.01) this.quad(b, b0, b1, b, d);
    }
  }
  /** Rope or rail through several points. */
  path(points: V[], r: number, seg = 4): void {
    for (let i = 0; i + 1 < points.length; i++) {
      // Run each piece slightly long, so bends have no gaps.
      const a = points[i], b = points[i + 1], d = norm(sub(b, a)), k = r * 0.3;
      this.bar([a[0] - d[0] * k, a[1] - d[1] * k, a[2] - d[2] * k], [b[0] + d[0] * k, b[1] + d[1] * k, b[2] + d[2] * k], r, r, seg, false);
    }
  }
  /** Shape spun around an axis: pairs of (distance along, radius). */
  spin(origin: V, axis: V, profile: [number, number][], seg = 14, shades?: number[]): void {
    const d = norm(axis);
    for (let i = 0; i + 1 < profile.length; i++) {
      const [h0, r0] = profile[i], [h1, r1] = profile[i + 1];
      const p = (h: number): V => [origin[0] + d[0] * h, origin[1] + d[1] * h, origin[2] + d[2] * h];
      const keep = this.c.clone();
      if (shades) this.c.multiplyScalar(shades[i]);
      if (Math.abs(h1 - h0) < 1e-4) this.disc(p(h0), i === 0 ? [-d[0], -d[1], -d[2]] : d, r0, r1, seg);
      else this.bar(p(h0), p(h1), r0, r1, seg, false);
      this.c.copy(keep);
    }
  }
  disc(o: V, n: V, r0: number, r1: number, seg: number): void {
    const up: V = Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    const s = norm(cross(n, up)), t = cross(s, n);
    const at = (r: number, i: number): V => {
      const g = (i / seg) * Math.PI * 2, c = Math.cos(g) * r, q = Math.sin(g) * r;
      return [o[0] + s[0] * c + t[0] * q, o[1] + s[1] * c + t[1] * q, o[2] + s[2] * c + t[2] * q];
    };
    for (let i = 0; i < seg; i++) this.quad(at(r0, i), at(r1, i), at(r1, i + 1), at(r0, i + 1), n);
  }
  /** Squashed ball. */
  ball(o: V, rx: number, ry: number, rz: number, seg = 10, rings = 7, from = 0, to = 1): void {
    const at = (i: number, j: number): [V, V] => {
      const th = (from + (to - from) * (j / rings)) * Math.PI, ph = (i / seg) * Math.PI * 2;
      const x = Math.sin(th) * Math.cos(ph), y = Math.cos(th), z = Math.sin(th) * Math.sin(ph);
      return [[o[0] + x * rx, o[1] + y * ry, o[2] + z * rz], norm([x / rx, y / ry, z / rz])];
    };
    for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) {
      const [a, na] = at(i, j), [b, nb] = at(i + 1, j), [c, nc] = at(i + 1, j + 1), [d, nd] = at(i, j + 1);
      this.quad(a, b, c, d, [na[0] + nc[0], na[1] + nc[1], na[2] + nc[2]], [na, nb, nc, nd]);
    }
  }

  build(skinned = false): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    // Drop the empty halves of triangles made from quads with a repeated corner.
    const { pos: p, n } = this, keep = new Uint32Array(n);
    let kept = 0;
    for (let i = 0; i < n; i += 3) {
      const k = i * 3, x0 = p[k], y0 = p[k + 1], z0 = p[k + 2], x1 = p[k + 3] - x0, y1 = p[k + 4] - y0, z1 = p[k + 5] - z0, x2 = p[k + 6] - x0, y2 = p[k + 7] - y0, z2 = p[k + 8] - z0;
      const x = y1 * z2 - z1 * y2, y = z1 * x2 - x1 * z2, z = x1 * y2 - y1 * x2;
      if (x * x + y * y + z * z > 1e-16) { keep[kept++] = i; keep[kept++] = i + 1; keep[kept++] = i + 2; }
    }
    const pick = (src: Float64Array, size: number): THREE.BufferAttribute => {
      const out = new Float32Array(kept * size);
      for (let i = 0, o = 0; i < kept; i++) for (let k = 0, v = keep[i] * size; k < size; k++) out[o++] = src[v++];
      return new THREE.BufferAttribute(out, size);
    };
    g.setAttribute('position', pick(this.pos, 3));
    g.setAttribute('normal', pick(this.nor, 3));
    g.setAttribute('uv', pick(this.uv, 2));
    g.setAttribute('color', pick(this.col, 3));
    if (skinned) {
      const idx = new Uint16Array(kept * 4), w = new Float32Array(kept * 4);
      for (let i = 0; i < kept; i++) { idx[i * 4] = this.bone[keep[i]]; w[i * 4] = 1; }
      g.setAttribute('skinIndex', new THREE.BufferAttribute(idx, 4));
      g.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4));
    }
    return g;
  }
}
const tv = new THREE.Vector3();
const tm = new THREE.Matrix4();
