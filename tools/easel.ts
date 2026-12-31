// Draws models without a browser, a graphics card or a turn in the queue, to judge a shape while it is being made.
// One sun with a soft shadow, light from the sky and the ground, and the same film curve as the game. It is close to the game, not equal to it.
import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';
import * as THREE from '../client/node_modules/three/build/three.module.js';

export interface Piece { g: THREE.BufferGeometry; m?: THREE.Matrix4; /** One colour for the whole piece, over its own. */ hex?: number; /** Colour at a corner's uv, instead of the corner colours. */ paint?: (u: number, v: number, out: THREE.Color) => void }
export interface Light { sun: [number, number, number]; sunHex: number; sunPower: number; sky: number; ground: number; fill: number; back: number; exposure?: number }
export const DAY: Light = { sun: [-0.5, 0.75, 0.55], sunHex: 0xffeccf, sunPower: 3.1, sky: 0xbcd6f0, ground: 0x8a6d4c, fill: 1.5, back: 0x86a9b4 };
export const DUSK: Light = { sun: [-0.75, 0.3, 0.5], sunHex: 0xffa863, sunPower: 2.8, sky: 0x8f8fc0, ground: 0x6a4a3a, fill: 1.2, back: 0x9a7a72 };
export const NIGHT: Light = { sun: [0.4, 0.8, 0.4], sunHex: 0x9fc0ff, sunPower: 0.8, sky: 0x3c5080, ground: 0x20202c, fill: 0.9, back: 0x131a2c };

export interface View { x: number; y: number; w: number; h: number; camera: THREE.PerspectiveCamera; pieces: Piece[]; light?: Light; /** Black shapes on white. */ outline?: boolean; /** Flat backdrop. */ back?: number }

export class Easel {
  readonly w: number; readonly h: number; private s = 2; private px: Float32Array; private z: Float32Array;
  constructor(w: number, h: number) { this.w = w; this.h = h; const n = w * h * this.s * this.s; this.px = new Float32Array(n * 3); this.z = new Float32Array(n).fill(1e9); }

  draw(v: View): void {
    const s = this.s, W = this.w * s, X0 = v.x * s, Y0 = v.y * s, VW = v.w * s, VH = v.h * s, L = v.light ?? DAY, cam = v.camera;
    cam.aspect = v.w / v.h; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
    const back = new THREE.Color(v.outline ? 0xffffff : v.back ?? L.back), dark = L.exposure ?? 0.92;
    for (let y = 0; y < VH; y++) for (let x = 0; x < VW; x++) { const i = (Y0 + y) * W + X0 + x; this.z[i] = 1e9; const k = 1.06 - 0.16 * y / VH; this.px[i * 3] = back.r * k; this.px[i * 3 + 1] = back.g * k; this.px[i * 3 + 2] = back.b * k; }
    const vp = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse), sun = new THREE.Vector3(...L.sun).normalize(), sunC = new THREE.Color(L.sunHex).multiplyScalar(L.sunPower / Math.PI), sky = new THREE.Color(L.sky).multiplyScalar(L.fill / Math.PI * 1.6), ground = new THREE.Color(L.ground).multiplyScalar(L.fill / Math.PI * 1.6);
    // World space corners.
    const laid = v.pieces.map((p) => {
      const pos = p.g.getAttribute('position'), nor = p.g.getAttribute('normal'), col = p.g.getAttribute('color'), uv = p.g.getAttribute('uv'), shine = p.g.getAttribute('shine'), live = p.g.getAttribute('live'), ix = p.g.index, n = pos.count, m = p.m ?? new THREE.Matrix4(), nm = new THREE.Matrix3().getNormalMatrix(m), P = new Float32Array(n * 3), N = new Float32Array(n * 3), t = new THREE.Vector3();
      for (let i = 0; i < n; i++) { t.fromBufferAttribute(pos, i).applyMatrix4(m).toArray(P, i * 3); t.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize().toArray(N, i * 3); }
      return { p, P, N, col, uv, shine, live, self: p.g.getAttribute('self') ?? pos, count: ix ? ix.count : n, at: (i: number) => (ix ? ix.getX(i) : i), flip: m.determinant() < 0 };
    });
    // Shadow: depth along the sun.
    const box = new THREE.Box3(), t = new THREE.Vector3(); for (const l of laid) for (let i = 0; i < l.P.length; i += 3) box.expandByPoint(t.fromArray(l.P, i));
    const ball = box.getBoundingSphere(new THREE.Sphere()), R = Math.max(ball.radius, 1e-3), S = 1024, shade = new Float32Array(S * S).fill(-1e9), a = new THREE.Vector3().crossVectors(sun, new THREE.Vector3(0.01, 1, 0.02)).normalize(), b = new THREE.Vector3().crossVectors(sun, a);
    const toSun = (x: number, y: number, z: number): [number, number, number] => { const dx = x - ball.center.x, dy = y - ball.center.y, dz = z - ball.center.z; return [((dx * a.x + dy * a.y + dz * a.z) / R * 0.5 + 0.5) * S, ((dx * b.x + dy * b.y + dz * b.z) / R * 0.5 + 0.5) * S, dx * sun.x + dy * sun.y + dz * sun.z]; };
    if (!v.outline) for (const l of laid) for (let i = 0; i < l.count; i += 3) {
      const q = [0, 1, 2].map((k) => { const j = l.at(i + k) * 3; return toSun(l.P[j], l.P[j + 1], l.P[j + 2]); });
      tri(q[0], q[1], q[2], S, 0, 0, S, S, (o, u, w) => { const d = q[0][2] * (1 - u - w) + q[1][2] * u + q[2][2] * w; if (d > shade[o]) shade[o] = d; });
    }
    const lit = (x: number, y: number, z: number): number => { const [u, w, d] = toSun(x, y, z); let k = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const o = Math.round(w + j * 1.4) * S + Math.round(u + i * 1.4); if ((shade[o] ?? -1e9) < d + R * 0.012) k++; } return k / 9; };
    const c = new THREE.Color(), eye = cam.position.clone().setFromMatrixPosition(cam.matrixWorld);
    for (const l of laid) for (let i = 0; i < l.count; i += 3) {
      const id = [l.at(i), l.at(i + 1), l.at(i + 2)], clip = id.map((j) => new THREE.Vector4(l.P[j * 3], l.P[j * 3 + 1], l.P[j * 3 + 2], 1).applyMatrix4(vp));
      if (clip.some((q) => q.w < 0.02)) continue;
      const q = clip.map((e): [number, number, number] => [X0 + (e.x / e.w * 0.5 + 0.5) * VW, Y0 + (0.5 - e.y / e.w * 0.5) * VH, 1 / e.w]);
      const area = (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[2][0] - q[0][0]) * (q[1][1] - q[0][1]);
      if ((area >= 0) !== l.flip) continue; // Seen from behind.
      tri(q[0], q[1], q[2], W, X0, Y0, X0 + VW, Y0 + VH, (o, u, w) => {
        const k0 = (1 - u - w) * q[0][2], k1 = u * q[1][2], k2 = w * q[2][2], iw = k0 + k1 + k2, z = 1 / iw;
        if (z >= this.z[o]) return;
        // Smoke, eaten away by the same holes as in the game.
        const at = (A: ArrayLike<number>, size: number, k: number): number => (A[id[0] * size + k] * k0 + A[id[1] * size + k] * k1 + A[id[2] * size + k] * k2) / iw, gone = l.live ? -at(l.live.array, 2, 1) : 0;
        if (gone > 0.01) { const A = l.self.array, sx = at(A, 3, 0), sy = at(A, 3, 1), sz = at(A, 3, 2); if (0.5 + 0.5 * Math.sin(sx * 34 + 2.2 * Math.sin(sy * 17)) * Math.sin(sy * 25 + 2 * Math.sin(sz * 27 + sx * 9)) < gone) return; }
        this.z[o] = z;
        if (v.outline) { this.px[o * 3] = this.px[o * 3 + 1] = this.px[o * 3 + 2] = 0; return; }
        const a0 = k0 / iw, a1 = k1 / iw, a2 = k2 / iw, mix = (A: ArrayLike<number>, size: number, k: number): number => A[id[0] * size + k] * a0 + A[id[1] * size + k] * a1 + A[id[2] * size + k] * a2;
        if (l.p.hex !== undefined) c.setHex(l.p.hex); else if (l.p.paint && l.uv) l.p.paint(mix(l.uv.array, 2, 0), mix(l.uv.array, 2, 1), c); else c.setRGB(1, 1, 1);
        if (l.col && l.p.hex === undefined) { c.r *= mix(l.col.array, 3, 0); c.g *= mix(l.col.array, 3, 1); c.b *= mix(l.col.array, 3, 2); }
        const x = mix(l.P, 3, 0), y = mix(l.P, 3, 1), zz = mix(l.P, 3, 2); let nx = mix(l.N, 3, 0), ny = mix(l.N, 3, 1), nz = mix(l.N, 3, 2); const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
        const nd = Math.max(0, nx * sun.x + ny * sun.y + nz * sun.z), sh = nd > 0 ? lit(x + nx * R * 0.006, y + ny * R * 0.006, zz + nz * R * 0.006) : 0, up = ny * 0.5 + 0.5, metal = l.shine ? mix(l.shine.array, 1, 0) : 0;
        let ex = eye.x - x, ey = eye.y - y, ez = eye.z - zz; const el = Math.hypot(ex, ey, ez); ex = ex / el + sun.x; ey = ey / el + sun.y; ez = ez / el + sun.z; const hl = Math.hypot(ex, ey, ez), spec = Math.max(0, (nx * ex + ny * ey + nz * ez) / hl) ** (metal ? 40 : 14) * (metal ? 0.6 : 0.06) * sh;
        const own = l.live ? Math.max(0, mix(l.live.array, 2, 1)) * 1.6 : 0;
        this.px[o * 3] = c.r * own + c.r * (sunC.r * nd * sh + ground.r * (1 - up) + sky.r * up) + spec * sunC.r; this.px[o * 3 + 1] = c.g * own + c.g * (sunC.g * nd * sh + ground.g * (1 - up) + sky.g * up) + spec * sunC.g; this.px[o * 3 + 2] = c.b * own + c.b * (sunC.b * nd * sh + ground.b * (1 - up) + sky.b * up) + spec * sunC.b;
      });
    }
    // The film curve of the game, for this view alone.
    if (!v.outline) for (let y = 0; y < VH; y++) for (let x = 0; x < VW; x++) { const i = ((Y0 + y) * W + X0 + x) * 3; aces(this.px, i, dark); }
  }
  save(path: string): void {
    const { w, h, s } = this, raw = Buffer.alloc((w * 3 + 1) * h), W = w * s, g = (v: number): number => Math.round(255 * Math.min(1, v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055));
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let k = 0; k < 3; k++) { let t = 0; for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) t += this.px[((y * s + j) * W + x * s + i) * 3 + k]; raw[y * (w * 3 + 1) + 1 + x * 3 + k] = g(Math.max(0, t / s / s)); }
    const crc = (b: Buffer): number => { let c = -1; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = c >>> 1 ^ (c & 1 ? 0xedb88320 : 0); } return ~c >>> 0; };
    const chunk = (name: string, d: Buffer): Buffer => { const n = Buffer.from(name), o = Buffer.alloc(12 + d.length); o.writeUInt32BE(d.length); n.copy(o, 4); d.copy(o, 8); o.writeUInt32BE(crc(Buffer.concat([n, d])), 8 + d.length); return o; };
    const head = Buffer.alloc(13); head.writeUInt32BE(w); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 2;
    writeFileSync(path, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw, { level: 6 })), chunk('IEND', Buffer.alloc(0))]));
  }
}
function tri(a: number[], b: number[], c: number[], W: number, x0: number, y0: number, x1: number, y1: number, put: (o: number, u: number, w: number) => void): void {
  const area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
  if (Math.abs(area) < 1e-9) return;
  const lx = Math.max(x0, Math.floor(Math.min(a[0], b[0], c[0]))), hx = Math.min(x1 - 1, Math.ceil(Math.max(a[0], b[0], c[0]))), ly = Math.max(y0, Math.floor(Math.min(a[1], b[1], c[1]))), hy = Math.min(y1 - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
  for (let y = ly; y <= hy; y++) for (let x = lx; x <= hx; x++) {
    const px = x + 0.5, py = y + 0.5, u = ((px - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (py - a[1])) / area, w = ((b[0] - a[0]) * (py - a[1]) - (px - a[0]) * (b[1] - a[1])) / area;
    if (u >= 0 && w >= 0 && u + w <= 1) put(y * W + x, u, w);
  }
}
/** The curve three.js calls ACESFilmic. */
function aces(p: Float32Array, i: number, exposure: number): void {
  const e = exposure / 0.6, r = p[i] * e, g = p[i + 1] * e, b = p[i + 2] * e, f = (v: number): number => (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.432951) + 0.238081);
  const R = f(0.59719 * r + 0.35458 * g + 0.04823 * b), G = f(0.076 * r + 0.90834 * g + 0.01566 * b), B = f(0.0284 * r + 0.13383 * g + 0.83777 * b);
  p[i] = Math.max(0, 1.60475 * R - 0.53108 * G - 0.07367 * B); p[i + 1] = Math.max(0, -0.10208 * R + 1.10813 * G - 0.00605 * B); p[i + 2] = Math.max(0, -0.00327 * R - 0.07276 * G + 1.07602 * B);
}
