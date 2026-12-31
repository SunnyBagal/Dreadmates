// @ts-ignore The tools stand outside the client, where the types of three do not reach.
import * as THREE from '../../client/node_modules/three/build/three.module.js';
import { ARM, FINGER, JOINTS, PARENT, THUMB } from '../../client/src/scene/models/grasp.ts';
import { readRig, weld, type Rig } from './rig.ts';

/** How much wider, thicker and longer each part is than on a real hand. Ours are a sailor's: broad, short in the finger, square at the tip. */
const STYLE: Record<number, [number, number, number]> = {
  0: [1.1, 1.2, 1], 1: [1.2, 1.2, 0.98], 2: [1.24, 1.24, 0.94], 3: [1.3, 1.28, 0.9], 4: [1.3, 1.28, 1],
  ...Object.fromEntries([5, 10, 15, 20].map((j) => [j, [1.14, 1.2, 0.98]])),
  ...Object.fromEntries([6, 11, 16, 21].map((j) => [j, [1.3, 1.26, 0.9]])), ...Object.fromEntries([7, 12, 17, 22].map((j) => [j, [1.32, 1.27, 0.88]])),
  ...Object.fromEntries([8, 13, 18, 23].map((j) => [j, [1.36, 1.27, 0.94]])), ...Object.fromEntries([9, 14, 19, 24].map((j) => [j, [1.36, 1.27, 1]])),
};

export interface Sculpt { n: number; pos: Float32Array; nor: Float32Array; /** Dense: JOINTS numbers a corner. */ w: Float32Array; index: Uint32Array; /** The paint, as a multiple of the skin's own colour. */ col: Float32Array; /** 1 on a nail. */ nail: Uint8Array; rest: THREE.Matrix4[] }
const v = new THREE.Vector3(), u = new THREE.Vector3();
const bell = (d: number, s: number): number => Math.exp(-(d * d) / (2 * s * s)), step = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Broaden the bones, and bring their joints nearer to one another. */
function style(r: Rig): { pos: Float64Array; rest: THREE.Matrix4[] } {
  const rest: THREE.Matrix4[] = [];
  r.rest.forEach((m, j) => {
    const p = PARENT[j];
    if (p < 0) { rest.push(m.clone()); return; }
    const local = r.rest[p].clone().invert().multiply(m), s = STYLE[p], q = new THREE.Vector3().setFromMatrixPosition(local);
    // The thumb and the four long bones of the palm stand on the wrist, whose own breadth sets them apart.
    q.set(q.x * (p ? 1 : 1.12), q.y * (p ? 1 : 1.05), q.z * s[2]);
    rest.push(rest[p].clone().multiply(local.setPosition(q)));
  });
  const pos = new Float64Array(r.n * 3), by = r.rest.map((m, j) => rest[j].clone().multiply(new THREE.Matrix4().makeScale(...STYLE[j])).multiply(m.clone().invert()));
  for (let i = 0; i < r.n; i++) { u.set(0, 0, 0); let all = 0; for (let k = 0; k < 4; k++) { const w = r.weights[i * 4 + k]; if (!w) continue; all += w; u.addScaledVector(v.fromArray(r.pos, i * 3).applyMatrix4(by[r.joints[i * 4 + k]]), w); } u.divideScalar(all).toArray(pos, i * 3); }
  return { pos, rest };
}

/** One round of Loop's subdivision over `size` numbers a corner. */
function loop(data: Float64Array, size: number, index: number[]): { data: Float64Array; index: number[] } {
  const n = data.length / size, edge = new Map<number, { a: number; b: number; far: number[]; at: number }>(), key = (a: number, b: number): number => (a < b ? a * 1e6 + b : b * 1e6 + a);
  for (let i = 0; i < index.length; i += 3) for (let k = 0; k < 3; k++) { const a = index[i + k], b = index[i + (k + 1) % 3], c = index[i + (k + 2) % 3], e = edge.get(key(a, b)); if (e) e.far.push(c); else edge.set(key(a, b), { a, b, far: [c], at: 0 }); }
  const near: number[][] = Array.from({ length: n }, () => []), rim: number[][] = Array.from({ length: n }, () => []);
  let at = n; for (const e of edge.values()) { e.at = at++; near[e.a].push(e.b); near[e.b].push(e.a); if (e.far.length < 2) { rim[e.a].push(e.b); rim[e.b].push(e.a); } }
  const out = new Float64Array(at * size);
  for (let i = 0; i < n; i++) for (let c = 0; c < size; c++) {
    const o = data[i * size + c];
    if (rim[i].length) { out[i * size + c] = o * 0.75 + (data[rim[i][0] * size + c] + data[rim[i][1] * size + c]) * 0.125; continue; }
    const k = near[i].length, b = k === 3 ? 3 / 16 : 3 / (8 * k); let s = 0; for (const q of near[i]) s += data[q * size + c];
    out[i * size + c] = o * (1 - k * b) + s * b;
  }
  for (const e of edge.values()) for (let c = 0; c < size; c++) { const s = data[e.a * size + c] + data[e.b * size + c]; out[e.at * size + c] = e.far.length < 2 ? s / 2 : s * 0.375 + (data[e.far[0] * size + c] + data[e.far[1] * size + c]) * 0.125; }
  const next: number[] = [];
  for (let i = 0; i < index.length; i += 3) { const [a, b, c] = [index[i], index[i + 1], index[i + 2]], ab = edge.get(key(a, b))!.at, bc = edge.get(key(b, c))!.at, ca = edge.get(key(c, a))!.at; next.push(a, ab, ca, b, bc, ab, c, ca, bc, ab, bc, ca); }
  return { data: out, index: next };
}
export function normals(pos: ArrayLike<number>, index: ArrayLike<number>): Float32Array {
  const out = new Float32Array(pos.length);
  for (let i = 0; i < index.length; i += 3) { const [a, b, c] = [index[i] * 3, index[i + 1] * 3, index[i + 2] * 3], x1 = pos[b] - pos[a], y1 = pos[b + 1] - pos[a + 1], z1 = pos[b + 2] - pos[a + 2], x2 = pos[c] - pos[a], y2 = pos[c + 1] - pos[a + 1], z2 = pos[c + 2] - pos[a + 2], n = [y1 * z2 - z1 * y2, z1 * x2 - x1 * z2, x1 * y2 - y1 * x2]; for (const k of [a, b, c]) for (let q = 0; q < 3; q++) out[k + q] += n[q]; }
  for (let i = 0; i < out.length; i += 3) { const l = Math.hypot(out[i], out[i + 1], out[i + 2]) || 1; for (let q = 0; q < 3; q++) out[i + q] /= l; }
  return out;
}

export function sculpt(): Sculpt {
  const r = weld(readRig()), { pos, rest } = style(r);
  rest.push(rest[0].clone());
  // Position and weights travel together through the subdivision.
  const size = 3 + JOINTS; let data: number[] = [], index: number[] = [];
  // Without the lid the file closes the wrist with.
  for (let i = 0; i < r.index.length; i += 3) { const t = [r.index[i], r.index[i + 1], r.index[i + 2]]; if (t.every((q) => r.pos[q * 3 + 2] > -0.0585)) index.push(...t); }
  for (let i = 0; i < r.n; i++) { const row = new Array(size).fill(0); for (let c = 0; c < 3; c++) row[c] = pos[i * 3 + c]; for (let k = 0; k < 4; k++) row[3 + r.joints[i * 4 + k]] += r.weights[i * 4 + k]; data.push(...row); }
  // The open end behind the wrist, drawn out into a forearm that swells toward the elbow.
  const half = new Map<string, [number, number]>();
  for (let i = 0; i < index.length; i += 3) for (let k = 0; k < 3; k++) { const a = index[i + k], b = index[i + (k + 1) % 3]; if (!half.delete(`${b},${a}`)) half.set(`${a},${b}`, [a, b]); }
  const next = new Map([...half.values()].map(([a, b]) => [a, b])), ring: number[] = []; for (let a = next.keys().next().value!; !ring.includes(a); a = next.get(a)!) ring.push(a);
  if (ring.length !== half.size) throw new Error(`The wrist is open in more than one place: ${ring.length} of ${half.size}`);
  for (const i of ring) data[i * size + 2] = -0.061;
  const mid = [0, 1, 2].map((c) => ring.reduce((s, i) => s + data[i * size + c], 0) / ring.length);
  let last = ring;
  for (const [far, wide, thick] of [[0.02, 1.0, 1.03], [0.045, 1.06, 1.14], [0.08, 1.16, 1.3], [0.12, 1.26, 1.44]]) {
    const row = ring.map((i) => { const at = data.length / size, o = new Array(size).fill(0); o[0] = mid[0] + (data[i * size] - mid[0]) * thick; o[1] = mid[1] + (data[i * size + 1] - mid[1]) * wide; o[2] = mid[2] - far; o[3 + ARM] = 1; data.push(...o); return at; });
    ring.forEach((_, i) => { const j = (i + 1) % ring.length; index.push(last[j], last[i], row[i], last[j], row[i], row[j]); });
    last = row;
  }
  // The corners of the lid belong to no face any more.
  const used = new Map<number, number>(), kept: number[] = []; index = index.map((i) => { let o = used.get(i); if (o === undefined) { o = used.size; used.set(i, o); kept.push(...data.slice(i * size, i * size + size)); } return o; });
  let g: { data: Float64Array; index: number[] } = { data: Float64Array.from(kept), index };
  g = loop(g.data, size, g.index);
  const n = g.data.length / size, P = new Float32Array(n * 3), W = new Float32Array(n * JOINTS);
  const wrist = new THREE.Vector3().setFromMatrixPosition(rest[0]);
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < 3; c++) P[i * 3 + c] = g.data[i * size + c];
    let all = 0; for (let j = 0; j < JOINTS; j++) all += g.data[i * size + 3 + j];
    // The bend of the wrist is shared over five centimetres.
    const arm = 1 - step(wrist.z - 0.03, wrist.z + 0.022, P[i * 3 + 2]);
    for (let j = 0; j < JOINTS; j++) W[i * JOINTS + j] = g.data[i * size + 3 + j] / all * (1 - arm) + (j === ARM ? arm : 0);
  }
  carve(P, W, g.index, rest);
  const s: Sculpt = { n, pos: P, nor: normals(P, g.index), w: W, index: Uint32Array.from(g.index), col: new Float32Array(n * 3).fill(1), nail: new Uint8Array(n), rest };
  paint(s);
  return nails(s);
}

const inv = (rest: THREE.Matrix4[]): THREE.Matrix4[] => rest.map((m) => m.clone().invert());
/** Which finger's joint a corner mostly follows, and where it is from that joint: x across, y toward the back of the hand, z backward along the bone. */
function carve(P: Float32Array, W: Float32Array, index: number[], rest: THREE.Matrix4[]): void {
  const back = inv(rest), n = P.length / 3, N = normals(P, index), put = P.slice(), q = new THREE.Vector3(), d = new THREE.Vector3(), nn = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    q.fromArray(P, i * 3); nn.fromArray(N, i * 3); let out = 0; d.set(0, 0, 0);
    [...FINGER, THUMB].forEach((f, k) => {
      const thumb = k === 4, own = f.reduce((s, j) => s + W[i * JOINTS + j], 0); if (own < 0.02) return;
      f.slice(0, 3).forEach((j, o) => {
        if (thumb && o === 0) return;
        const p = q.clone().applyMatrix4(back[j]), up = nn.clone().transformDirection(back[j]).y;
        const heavy = thumb ? [0, 0.0018, 0.0014][o] : [0.0034, 0.0019, 0.0008][o], long = [0.0095, 0.0062, 0.0045][o];
        // Knuckles stand proud on the back, and the skin folds in on the other side.
        if (up > 0) out += heavy * bell(p.z, long) * bell(p.x, o ? 0.012 : 0.0062) * step(0, 0.6, up) * Math.min(1, own * 1.6);
        else if (thumb || o) out -= 0.0011 * bell(p.z - 0.0005, 0.0028) * step(0, 0.6, -up) * own;
        // Pads between the folds.
        if (up < 0 && !(thumb && o < 1)) out += 0.0011 * bell(p.z + 0.013, 0.007) * step(0.1, 0.8, -up) * own;
      });
      // Square the finger off: the corners of its section go out, the flats stay.
      const seg = f.reduce((b, j) => (W[i * JOINTS + j] > W[i * JOINTS + b] ? j : b), f[0]), m = nn.clone().transformDirection(back[seg]), c = Math.abs(m.x * m.y) * 2;
      if (!thumb || seg !== f[0]) out += 0.0013 * c * own * (1 - m.z * m.z);
    });
    // Tendons run back from the knuckles, and fade before the wrist.
    const dorsal = step(0.35, 0.8, -nn.x);
    if (dorsal > 0) for (const f of FINGER) { const k = v.setFromMatrixPosition(rest[f[0]]), a = k.x, by = k.y, z = k.z; const t = (z - q.z) / 0.075; if (t > 0.05 && t < 1.05) out += 0.0011 * dorsal * bell(q.y - by * (1 - t * 0.55), 0.0032) * Math.sin(Math.min(1, t) * Math.PI) * (a < 9 ? 1 : 0); }
    // The bump of bone on the outside of the wrist.
    { const k = v.setFromMatrixPosition(rest[0]); out += 0.0028 * bell(q.z - k.z + 0.012, 0.009) * bell(q.y - k.y + 0.024, 0.009) * dorsal; }
    q.addScaledVector(nn, out).add(d).toArray(put, i * 3);
  }
  P.set(put);
}

/** Warm at the knuckles and the tips, pale in the palm, dark in the folds. */
function paint(s: Sculpt): void {
  const back = inv(s.rest), p = new THREE.Vector3(), m = new THREE.Vector3();
  for (let i = 0; i < s.n; i++) {
    p.fromArray(s.pos, i * 3); m.fromArray(s.nor, i * 3);
    let red = 0, dark = 0; const palm = step(0.1, 0.8, m.x) * step(-0.1, -0.05, p.z);
    [...FINGER, THUMB].forEach((f, k) => {
      const own = f.reduce((a, j) => a + s.w[i * JOINTS + j], 0); if (own < 0.02) return;
      f.slice(0, 3).forEach((j, o) => {
        if (k === 4 && !o) return;
        const q = p.clone().applyMatrix4(back[j]), up = m.clone().transformDirection(back[j]).y;
        if (up > 0) red += [0.75, 0.8, 0.45][o] * bell(q.z, [0.009, 0.0065, 0.005][o]) * bell(q.x, 0.011) * up * own;
        if (up < 0.2 && (o || k === 4)) dark += 0.3 * bell(q.z - 0.0005, 0.0018) * step(-0.2, 0.5, -up) * own;
        if (up > 0.2 && o) dark += 0.16 * (bell(q.z - 0.003, 0.0011) + bell(q.z + 0.002, 0.0011)) * bell(q.x, 0.006) * own;
      });
      const t = p.clone().applyMatrix4(back[f[3]]); red += 0.55 * step(0.012, -0.006, t.z) * own;
    });
    red = Math.min(1, red); dark = Math.min(0.45, dark);
    const l = (1 - dark) * (1 + palm * 0.12);
    s.col[i * 3] = l * (1 + red * 0.06); s.col[i * 3 + 1] = l * (1 - red * 0.17 + palm * 0.03); s.col[i * 3 + 2] = l * (1 - red * 0.2 + palm * 0.06);
  }
}

/** Nails: small curved plates sunk in the skin, with a rim to them. */
function nails(s: Sculpt): Sculpt {
  const add: { p: number[]; j: number; c: number }[] = [], tris: number[] = [], NX = 6, NZ = 6;
  [...FINGER, THUMB].forEach((f, k) => {
    const j = f[2], tip = s.rest[f[3]].clone().setPosition(new THREE.Vector3().setFromMatrixPosition(s.rest[f[3]])), back = tip.clone().invert();
    const near: THREE.Vector3[][] = []; // Triangles of this fingertip, from its own joint.
    const at = (i: number): THREE.Vector3 => new THREE.Vector3().fromArray(s.pos, i * 3).applyMatrix4(back);
    for (let i = 0; i < s.index.length; i += 3) { const t = [s.index[i], s.index[i + 1], s.index[i + 2]]; if (t.every((q) => s.w[q * JOINTS + j] + s.w[q * JOINTS + f[3]] > 0.2)) near.push(t.map(at)); }
    const tall = (x: number, z: number): number => { let best = -1; for (const [a, b, c] of near) { const d = (b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z); if (Math.abs(d) < 1e-14) continue; const U = ((x - a.x) * (c.z - a.z) - (c.x - a.x) * (z - a.z)) / d, V = ((b.x - a.x) * (z - a.z) - (x - a.x) * (b.z - a.z)) / d; if (U >= -1e-6 && V >= -1e-6 && U + V <= 1 + 1e-6) best = Math.max(best, a.y + (b.y - a.y) * U + (c.y - a.y) * V); } return best; };
    let wide = 0, end = 0; for (const t of near) for (const q of t) { if (Math.abs(q.z) < 0.006) wide = Math.max(wide, Math.abs(q.x)); end = Math.min(end, q.z); }
    const half = wide * (k === 4 ? 0.7 : 0.68), z0 = end + (k === 4 ? 0.0045 : 0.0035), z1 = z0 + half * 2 * (k === 4 ? 1.05 : 1.12), base = s.n + add.length;
    for (let a = 0; a <= NZ; a++) for (let b = 0; b <= NX; b++) {
      const t = a / NZ, x01 = b / NX * 2 - 1, round = Math.sqrt(Math.max(0, 1 - Math.max(0, (t - 0.62) / 0.5) ** 2)) * (1 - 0.1 * (1 - t)), x = x01 * half * round, z = z0 + (z1 - z0) * t + (1 - t) * x01 * x01 * 0.0016;
      const rim = a === 0 || a === NZ || b === 0 || b === NX, y = tall(x, z), sunk = rim ? (a === 0 ? -0.0004 : -0.0009) : 0.00075 - 0.0003 * x01 * x01;
      const q = new THREE.Vector3(x, (y < 0 ? 0.004 : y) + sunk, z).applyMatrix4(tip);
      add.push({ p: q.toArray(), j, c: rim ? 0.72 : t < 0.18 ? 1.12 : t > 0.8 ? 1.06 : 1 });
      if (a && b) { const q3 = base + a * (NX + 1) + b, q2 = q3 - 1, q1 = q3 - NX - 1, q0 = q1 - 1; tris.push(q0, q1, q3, q0, q3, q2); }
    }
  });
  const n = s.n + add.length, pos = new Float32Array(n * 3), w = new Float32Array(n * JOINTS), col = new Float32Array(n * 3), nail = new Uint8Array(n);
  pos.set(s.pos); w.set(s.w); col.set(s.col);
  add.forEach((a, i) => { const o = s.n + i; pos.set(a.p, o * 3); w[o * JOINTS + a.j] = 1; col.fill(a.c, o * 3, o * 3 + 3); nail[o] = 1; });
  // Every nail must face away from the bone.
  const tn = normals(pos, tris), first = s.n + 3 * (NX + 1) + 3, up = v.set(0, 1, 0).transformDirection(s.rest[9]);
  if (tn[first * 3] * up.x + tn[first * 3 + 1] * up.y + tn[first * 3 + 2] * up.z < 0) for (let i = 0; i < tris.length; i += 3) [tris[i + 1], tris[i + 2]] = [tris[i + 2], tris[i + 1]];
  const index = Uint32Array.from([...s.index, ...tris]), nor = normals(pos, index);
  return { n, pos, nor, w, index, col, nail, rest: s.rest };
}

export function posed(s: Sculpt, now: THREE.Matrix4[]): THREE.BufferGeometry {
  const by = now.map((m, j) => m.clone().multiply(s.rest[j].clone().invert())), pos = new Float32Array(s.n * 3), a = new THREE.Vector3();
  for (let i = 0; i < s.n; i++) { u.set(0, 0, 0); a.fromArray(s.pos, i * 3); for (let j = 0; j < JOINTS; j++) { const w = s.w[i * JOINTS + j]; if (w > 0) u.addScaledVector(v.copy(a).applyMatrix4(by[j]), w); } u.toArray(pos, i * 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(normals(pos, s.index), 3)); g.setIndex(new THREE.BufferAttribute(s.index, 1));
  return g;
}
