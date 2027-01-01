import * as THREE from 'three';
import { HERO } from '@dreadmates/shared';
import { ARM, ELBOW, FINGER, FORE, HIGH, THUMB, UPPER, type Hand } from './grasp.ts';

/** What each pirate has on their hands and arms, laid over the one hand there is, and painted. All of it hangs on the hand's own joints. */

const v = new THREE.Vector3(), w = new THREE.Vector3(), c = new THREE.Color();
const clamp = (x: number): number => Math.min(1, Math.max(0, x)), step = (a: number, b: number, x: number): number => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
/** Smooth patches, the same every time. */
const blot = (x: number, y: number, z: number): number => (Math.sin(x * 1.7 + Math.sin(y * 1.3 + 2) * 1.6) + Math.sin(y * 1.9 + Math.sin(z * 1.1) * 1.7 + 1) + Math.sin(z * 1.6 + Math.sin(x * 1.5 + 4) * 1.5)) / 3;

interface Corner { p: [number, number, number]; n: [number, number, number]; j: number[]; w: number[]; from: number }
/** How far along a finger a corner is, in metres from the knuckle, and how much it belongs to it. 4 is the thumb. */
interface Along { far: Float32Array; own: Float32Array }

export class Outfit {
  readonly hand: Hand;
  private pos: number[] = []; private nor: number[] = []; private col: number[] = []; private shine: number[] = []; private joint: number[] = []; private weight: number[] = []; private from: number[] = []; private index: number[] = [];
  private lines: Along[] = []; /** Faces of the bare hand that cloth or leather hides. */ private hidden = new Set<number>();
  /** The middle of the wrist, at rest. The arm runs back from it along -z. */
  readonly wrist: THREE.Vector3;

  constructor(hand: Hand, skin: number, mark?: (p: THREE.Vector3, n: THREE.Vector3, along: (finger: number) => number, own: (finger: number) => number, out: THREE.Color) => void) {
    this.hand = hand; this.wrist = new THREE.Vector3().setFromMatrixPosition(hand.rest[0]);
    const tone = new THREE.Color(skin), pale = new THREE.Color(skin).lerp(c.setHex(0xffdccb), 0.34), { pos, nor, col, joint, weight, n, nails } = hand;
    for (const f of [...FINGER, THUMB.slice(1)]) this.lines.push(this.follow(f));
    for (let i = 0; i < n; i++) {
      const t = i < nails ? tone : pale, own = c.setRGB(t.r * col[i * 3], t.g * col[i * 3 + 1], t.b * col[i * 3 + 2]);
      if (mark) mark(v.fromArray(pos, i * 3), w.fromArray(nor, i * 3), (k) => this.lines[k].far[i], (k) => this.lines[k].own[i], own);
      this.pos.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); this.nor.push(nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]); this.col.push(own.r, own.g, own.b); this.shine.push(0); this.from.push(i);
      for (let k = 0; k < 4; k++) { this.joint.push(joint[i * 4 + k]); this.weight.push(weight[i * 4 + k] / 255); }
    }
    for (const i of hand.index) this.index.push(i);
  }
  private follow(f: readonly number[]): Along {
    const { n, pos, joint, weight, rest } = this.hand, far = new Float32Array(n), own = new Float32Array(n), back = rest[f[0]].clone().invert();
    for (let i = 0; i < n; i++) { far[i] = -v.fromArray(pos, i * 3).applyMatrix4(back).z; for (let k = 0; k < 4; k++) if (f.includes(joint[i * 4 + k])) own[i] += weight[i * 4 + k] / 255; }
    return { far, own };
  }

  /** Cloth or leather that follows the hand's own skin, `lift` above it, wherever `where` is above 0. It ends in a clean edge with some thickness. */
  skinTight(where: (i: number, p: THREE.Vector3) => number, lift: number, hex: number, o: { shine?: number; paint?: (p: THREE.Vector3, edge: number, out: THREE.Color) => void } = {}): void {
    const { pos, nor, joint, weight, nails, index, n } = this.hand, f = new Float32Array(n); for (let i = 0; i < nails; i++) f[i] = where(i, v.fromArray(pos, i * 3));
    const corner = (i: number): Corner => ({ p: [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]], n: [nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]], j: [0, 1, 2, 3].map((k) => joint[i * 4 + k]), w: [0, 1, 2, 3].map((k) => weight[i * 4 + k] / 255), from: i });
    const between = (a: number, b: number): Corner => {
      const t = f[a] / (f[a] - f[b]), A = corner(a), B = corner(b), mix = (x: number, y: number): number => x + (y - x) * t, all = new Map<number, number>();
      A.j.forEach((j, k) => all.set(j, (all.get(j) ?? 0) + A.w[k] * (1 - t))); B.j.forEach((j, k) => all.set(j, (all.get(j) ?? 0) + B.w[k] * t));
      const top = [...all].sort((x, y) => y[1] - x[1]).slice(0, 4), s = top.reduce((x, q) => x + q[1], 0); while (top.length < 4) top.push([0, 0]);
      return { p: A.p.map((x, k) => mix(x, B.p[k])) as Corner['p'], n: A.n.map((x, k) => mix(x, B.n[k])) as Corner['n'], j: top.map((q) => q[0]), w: top.map((q) => q[1] / s), from: t < 0.5 ? a : b };
    };
    const made = new Map<string, number>(), put = (key: string, q: () => Corner, up: number, edge: number, side: boolean): number => {
      let at = made.get(key); if (at !== undefined) return at;
      const k = q(); at = this.add(v.set(k.p[0] + k.n[0] * up, k.p[1] + k.n[1] * up, k.p[2] + k.n[2] * up), w.fromArray(k.n), k.j, k.w, k.from, o.shine ?? 0);
      c.setHex(hex).multiplyScalar(side ? 0.62 : edge < 0.0012 ? 1.25 : 1); if (!side) o.paint?.(v, edge, c); this.tint(at); made.set(key, at); return at;
    };
    for (let t = 0; t < index.length; t += 3) {
      const id = [index[t], index[t + 1], index[t + 2]]; if (id.some((i) => i >= nails) || id.every((i) => f[i] <= 0)) continue;
      if (lift >= 0.0011 && id.every((i) => f[i] > 0.0012)) this.hidden.add(t);
      const poly: { key: string; q: () => Corner; edge: number }[] = [], cut: number[] = [];
      for (let k = 0; k < 3; k++) { const a = id[k], b = id[(k + 1) % 3]; if (f[a] > 0) poly.push({ key: `${a}`, q: () => corner(a), edge: f[a] }); if (f[a] > 0 !== f[b] > 0) { cut.push(poly.length); poly.push({ key: a < b ? `${a}-${b}` : `${b}-${a}`, q: () => (f[a] > 0 ? between(a, b) : between(b, a)), edge: 0 }); } }
      const at = poly.map((q) => put(q.key, q.q, lift, q.edge, false)); for (let k = 1; k + 1 < at.length; k++) this.index.push(at[0], at[k], at[k + 1]);
      if (cut.length === 2) { const first = (cut[0] + 1) % poly.length === cut[1] ? cut[0] : cut[1], a = poly[first], b = poly[(first + 1) % poly.length], hi = [put(`${a.key}s`, a.q, lift, 0, true), put(`${b.key}s`, b.q, lift, 0, true)], lo = [put(`${a.key}l`, a.q, -0.0008, 0, true), put(`${b.key}l`, b.q, -0.0008, 0, true)]; this.index.push(hi[1], hi[0], lo[0], hi[1], lo[0], lo[1]); }
    }
  }
  /** A glove without fingertips, or with them if `tips` is long. It runs back to `cuff` metres behind the wrist. */
  glove(hex: number, tips: number, thumb: number, cuff: number, lift = 0.0014, paint?: (p: THREE.Vector3, edge: number, out: THREE.Color) => void): void {
    this.skinTight((i, p) => { const q = p.z - (this.wrist.z - cuff); return Math.min(q, this.short(i, tips, thumb)); }, lift, hex, { paint });
  }
  /** How far short of a glove's end a corner is. Between two fingers it changes softly, so the edge does too. */
  private short(i: number, tips: number, thumb: number): number { let q = 1; this.lines.forEach((l, k) => { if (l.own[i] > 0.01) q = Math.min(q, (k === 4 ? thumb : tips) - l.far[i] + (1 - l.own[i]) * 0.012); }); return q; }
  /** The hem of a glove: a strip `wide` along its edge, a little prouder than the leather. */
  hem(hex: number, tips: number, thumb: number, wide: number, lift: number): void {
    this.skinTight((i) => { const q = this.short(i, tips, thumb); return Math.min(q, wide - q); }, lift, hex);
  }
  /** A narrow ribbon laid on the back of the hand: a scar, a seam, a stitch. Its points are how far up and how far forward of the wrist. It thins to nothing at both ends unless `blunt`. */
  line(points: [number, number][], wide: number, lift: number, hex: number, blunt = false): void {
    const curve = new THREE.CatmullRomCurve3(points.map(([y, z]) => new THREE.Vector3(0, y, z))), many = Math.max(6, Math.ceil(curve.getLength() / 0.003)), first = this.pos.length / 3; let row = 0;
    for (let k = 0; k <= many; k++) {
      const t = k / many, at = curve.getPoint(t), way = curve.getTangent(t), half = wide / 2 * (blunt ? 1 : Math.sqrt(Math.max(0.02, Math.sin(t * Math.PI)))), got = [-1, 0, 1].map((e) => this.back(at.y - way.z * half * e, at.z + way.y * half * e)); if (got.some((q) => !q)) continue;
      got.forEach((q, e) => { const { p, n, i } = q!; this.add(v.copy(p).addScaledVector(n, e === 1 ? lift : 0.0001), w.copy(n), [0, 1, 2, 3].map((x) => this.hand.joint[i * 4 + x]), [0, 1, 2, 3].map((x) => this.hand.weight[i * 4 + x] / 255), i, 0); c.setHex(hex); this.tint(this.pos.length / 3 - 1); });
      if (row++) { const b = first + (row - 2) * 3; for (const e of [0, 1]) { const q = [b + e, b + e + 1, b + e + 4, b + e + 3]; this.index.push(q[0], q[1], q[2], q[0], q[2], q[3]); } }
    }
  }
  /** Where the back of the hand is, above one spot. */
  private back(y: number, z: number): { p: THREE.Vector3; n: THREE.Vector3; i: number } | null {
    const { pos, nor, index, nails } = this.hand; let best: { p: THREE.Vector3; n: THREE.Vector3; i: number } | null = null;
    for (let t = 0; t < index.length; t += 3) {
      const [a, b, d] = [index[t], index[t + 1], index[t + 2]]; if (a >= nails) continue;
      const ay = pos[a * 3 + 1], az = pos[a * 3 + 2], by = pos[b * 3 + 1] - ay, bz = pos[b * 3 + 2] - az, dy = pos[d * 3 + 1] - ay, dz = pos[d * 3 + 2] - az, k = by * dz - bz * dy; if (Math.abs(k) < 1e-12) continue;
      const g = ((y - ay) * dz - (z - az) * dy) / k, h = (by * (z - az) - bz * (y - ay)) / k; if (g < 0 || h < 0 || g + h > 1) continue;
      const at = (m: Float32Array, x: number): number => m[a * 3 + x] * (1 - g - h) + m[b * 3 + x] * g + m[d * 3 + x] * h; if (best && at(pos, 0) >= best.p.x) continue;
      best = { p: new THREE.Vector3(at(pos, 0), at(pos, 1), at(pos, 2)), n: new THREE.Vector3(at(nor, 0), at(nor, 1), at(nor, 2)).normalize(), i: g > 0.5 ? b : h > 0.5 ? d : a };
    }
    return best;
  }
  /** A band round one finger, from `a` to `b` metres beyond the knuckle. */
  band(finger: number, a: number, b: number, lift: number, hex: number, shine = 0, slant = 0): void { const l = this.lines[finger]; this.skinTight((i, p) => (l.own[i] < 0.5 ? -1 : Math.min(l.far[i] + p.x * slant - a, b - l.far[i] - p.x * slant)), lift, hex, { shine }); }
  /** A band round the palm or the arm, slanting: `at` metres before the wrist. */
  wrap(at: number, wide: number, lift: number, hex: number, slant = 0, lean = 0): void {
    this.skinTight((i, p) => { if (this.lines.some((l, k) => l.own[i] > (k === 4 ? 0.35 : 0.5))) return -1; const q = p.z - this.wrist.z - at + (p.y - this.wrist.y) * slant + (p.x - this.wrist.x) * lean; return Math.min(q + wide / 2, wide / 2 - q); }, lift, hex);
  }

  /** Paint on the nails. */
  nails(hex: number): void { for (let i = this.hand.nails; i < this.hand.n; i++) { c.setHex(hex); this.tint(i); } }
  /** Claws in place of nails, `long` metres of them past the end of each finger. */
  claws(hex: number, long: number): void {
    const { rest } = this.hand, seg = 7; for (const f of [...FINGER, THUMB]) {
      const j = f[f.length - 1], line = this.lines[f === THUMB ? 4 : FINGER.indexOf(f as never)], tip = new THREE.Vector3(), way = new THREE.Vector3(), up = new THREE.Vector3(); let far = -1; const { pos, n } = this.hand;
      for (let i = 0; i < n; i++) if (line.own[i] > 0.9 && line.far[i] > far) { far = line.far[i]; tip.fromArray(pos, i * 3); }
      way.set(0, 0, -1).transformDirection(rest[j]); up.set(0, 1, 0).transformDirection(rest[j]); const side = new THREE.Vector3().crossVectors(way, up), first = this.pos.length / 3;
      for (let r = 0; r <= 4; r++) { const t = r / 4, w0 = 0.0062 * (1 - t) ** 0.7 + 0.0002, o = tip.clone().addScaledVector(way, -0.007 + (long + 0.007) * t).addScaledVector(up, 0.0035 - t * t * 0.0075); for (let i = 0; i < seg; i++) { const g = i / seg * Math.PI * 2; v.copy(o).addScaledVector(side, Math.cos(g) * w0).addScaledVector(up, Math.sin(g) * w0 * 0.8); w.copy(side).multiplyScalar(Math.cos(g)).addScaledVector(up, Math.sin(g)); const at = this.add(v, w, [j, 0, 0, 0], [1, 0, 0, 0], -1, 0.4); c.setHex(hex).multiplyScalar(0.72 + t * 0.4); this.tint(at); if (r) { const p = first + (r - 1) * seg + i, q = first + (r - 1) * seg + (i + 1) % seg, e = p + seg, k = q + seg; this.index.push(p, q, k, p, k, e); } } }
    }
  }

  private add(p: THREE.Vector3, n: THREE.Vector3, j: number[], k: number[], from: number, shine: number): number { this.pos.push(p.x, p.y, p.z); this.nor.push(n.x, n.y, n.z); this.col.push(1, 1, 1); this.joint.push(...j); this.weight.push(...k); this.from.push(from); this.shine.push(shine); return this.pos.length / 3 - 1; }
  private tint(i: number): void { this.col[i * 3] = c.r; this.col[i * 3 + 1] = c.g; this.col[i * 3 + 2] = c.b; }

  /**
   * Cloth turned round the arm: rings, each so far behind the wrist, so wide, and of one colour. `fold` is how deep its folds are there.
   * An opening is a ring that turns inward. Everything is one soft surface, so start another for a hard edge.
   */
  sleeve(rings: { at: number; r: number; hex: number; fold?: number; k?: number }[], o: { seg?: number; seed?: number; ragged?: number; shine?: number; flat?: number } = {}): void {
    const seg = o.seg ?? 30, seed = o.seed ?? 0, first = this.pos.length / 3, flat = o.flat ?? 0.88, X = this.wrist.x + 0.004, Y = this.wrist.y - 0.001;
    rings.forEach((r, a) => {
      // Round the elbow the cloth goes over from the forearm to the joint, and from that to the upper arm.
      const past = r.at - FORE, soft = 1 - step(0, 0.075, Math.abs(past)), on = [past < 0 ? ARM : HIGH, ELBOW, 0, 0], much = [1 - soft, soft, 0, 0];
      for (let s = 0; s < seg; s++) {
        const g = s / seg * Math.PI * 2, deep = r.fold ?? 0, z = r.at * 60;
        // Folds run slantwise and never evenly: they crowd at the cuff and at the elbow, and the cloth lies nearly smooth between. Even rings would make a hose of it.
        const x = r.at, crowd = 0.75 + 0.85 * Math.exp(-(((x - 0.1) / 0.05) ** 2)) + 0.8 * Math.exp(-(((x - FORE) / 0.06) ** 2)), slip = Math.sin(z * 0.37 + seed * 2.3) * 1.9;
        const wave = crowd * (Math.sin(g + z * 0.62 + slip + seed) * Math.sin(g * 0.5 + seed * 1.3 + z * 0.11) * 0.9 + Math.sin(g * 2 - z * 0.45 + slip * 0.7 + seed * 1.7) * 0.4 + Math.sin(g * 3 + z * 0.23 + seed) * 0.16), d = deep * (wave > 0 ? wave : wave * 0.7), out = r.r + d;
        const rag = o.ragged && a === 0 ? o.ragged * (Math.sin(s * 2.4 + seed) + Math.sin(s * 4.1 + seed * 2) * 0.7) : 0;
        const i = this.add(v.set(X + Math.cos(g) * out * flat, Y + Math.sin(g) * out, this.wrist.z - r.at + rag), w.set(0, 0, 0), on, much, -1, o.shine ?? 0);
        c.setHex(r.hex).multiplyScalar((r.k ?? 1) * (1 + (deep ? Math.max(-0.38, Math.min(0.16, wave * 0.36)) : 0))); this.tint(i);
        if (a) { const p = first + (a - 1) * seg + s, q = first + (a - 1) * seg + (s + 1) % seg, e = first + a * seg + s, f = first + a * seg + (s + 1) % seg; this.index.push(p, f, q, p, e, f); }
      }
    });
    // Soft all over, from the faces themselves.
    for (let t = this.index.length - (rings.length - 1) * seg * 6; t < this.index.length; t += 3) { const [a, b, d] = [this.index[t], this.index[t + 1], this.index[t + 2]], A = v.fromArray(this.pos, a * 3), e = w.fromArray(this.pos, b * 3).sub(A).clone(), f = w.fromArray(this.pos, d * 3).sub(A), nx = e.y * f.z - e.z * f.y, ny = e.z * f.x - e.x * f.z, nz = e.x * f.y - e.y * f.x; for (const i of [a, b, d]) { this.nor[i * 3] += nx; this.nor[i * 3 + 1] += ny; this.nor[i * 3 + 2] += nz; } }
    for (let i = first; i < this.pos.length / 3; i++) { w.fromArray(this.nor, i * 3).normalize(); this.nor[i * 3] = w.x; this.nor[i * 3 + 1] = w.y; this.nor[i * 3 + 2] = w.z; }
  }
  /** Something small and round fixed to the arm: a button, a stud, a stone. `g` is how far round, 0 at the palm side, and up toward the thumb. */
  stud(at: number, g: number, r: number, size: [number, number, number], hex: number, shine = 1): void {
    const p = new THREE.Vector3(this.wrist.x + 0.004 + Math.cos(g) * r * 0.88, this.wrist.y + Math.sin(g) * r, this.wrist.z - at); this.bead(p, new THREE.Vector3(Math.cos(g), Math.sin(g), 0), size, hex, ARM, shine);
  }
  /** A stone on a finger: `far` beyond the knuckle, on its back. */
  stone(finger: number, far: number, size: [number, number, number], hex: number): void {
    const m = this.hand.rest[(finger < 4 ? FINGER[finger] : THUMB.slice(1))[0]], up = new THREE.Vector3(0, 1, 0).transformDirection(m); let best = -1; const p = new THREE.Vector3();
    const l = this.lines[finger]; for (let i = 0; i < this.hand.nails; i++) if (l.own[i] > 0.6 && Math.abs(l.far[i] - far) < 0.003) { const q = v.fromArray(this.hand.pos, i * 3).dot(up); if (q > best || best === -1) { best = q; p.copy(v); } }
    this.bead(p.addScaledVector(up, size[1] * 0.55), up, size, hex, (finger < 4 ? FINGER[finger] : THUMB.slice(1))[0], 1);
  }
  private bead(p: THREE.Vector3, up: THREE.Vector3, [x, y, z]: [number, number, number], hex: number, joint: number, shine: number): void {
    const t = new THREE.Vector3(0, 0, 1).cross(up).normalize(), s = up.clone().cross(t), first = this.pos.length / 3, R = 4, S = 9;
    for (let a = 0; a <= R; a++) for (let b = 0; b < S; b++) { const th = a / R * Math.PI * 0.62, ph = b / S * Math.PI * 2, q = [Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)], i = this.add(v.copy(p).addScaledVector(t, q[0] * x).addScaledVector(up, q[1] * y).addScaledVector(s, q[2] * z), w.set(0, 0, 0).addScaledVector(t, q[0] / x).addScaledVector(up, q[1] / y).addScaledVector(s, q[2] / z).normalize(), [joint, 0, 0, 0], [1, 0, 0, 0], -1, shine); c.setHex(hex).multiplyScalar(1.1 - 0.12 * a); this.tint(i); if (a) { const o = first + (a - 1) * S + b, u = first + (a - 1) * S + (b + 1) % S, e = first + a * S + b, f = first + a * S + (b + 1) % S; this.index.push(o, f, u, o, e, f); } }
  }

  /** Everything as one shape for a skinned mesh, and which corner of the bare hand lends each corner its light. */
  build(): { geometry: THREE.BufferGeometry; paint: Float32Array; from: Int32Array } {
    const g = new THREE.BufferGeometry(), n = this.pos.length / 3, bare = this.hand.index.length, index: number[] = []; for (let t = 0; t < this.index.length; t += 3) if (t >= bare || !this.hidden.has(t)) index.push(this.index[t], this.index[t + 1], this.index[t + 2]);
    const paint = Float32Array.from(this.col);
    g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(this.pos), 3)); g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(this.nor), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2).fill(0.3), 2));
    g.setAttribute('shine', new THREE.BufferAttribute(Float32Array.from(this.shine), 1)); g.setAttribute('skinIndex', new THREE.BufferAttribute(Uint8Array.from(this.joint), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(Float32Array.from(this.weight), 4)); g.setIndex(new THREE.BufferAttribute(Uint16Array.from(index), 1));
    if (n > 65535 || this.joint.some((j) => j > HIGH)) throw new Error('Too much on one hand.');
    return { geometry: g, paint, from: Int32Array.from(this.from) };
  }
}

type Ring = Parameters<Outfit['sleeve']>[0][number];
/** An arm is not a pipe: it swells below the elbow, draws in at the joint and is thickest above it. */
const swell = (at: number): number => 0.014 * step(0.07, 0.19, at) - 0.008 * Math.exp(-(((at - FORE) / 0.035) ** 2)) + 0.008 * step(FORE, FORE + 0.13, at);
/** Plain sleeve from `at` back past the elbow to the shoulder, its rings closest where it bends. */
const run = (at: number, r: number, hex: number, fold = 0.0035): Ring[] => Array.from({ length: 27 }, (_, k) => { const z = k < 9 ? at + (FORE - 0.08 - at) * k / 9 : k < 20 ? FORE - 0.08 + 0.016 * (k - 9) : FORE + 0.096 + (UPPER - 0.066) * (k - 20) / 6; return { at: z, r: r + swell(z) - swell(at), hex, fold: fold * Math.min(1, 0.25 + k * 0.3) }; });
/** The dark one sees up an open sleeve. */
const hollow = (at: number, r: number, hex: number): Ring[] => [{ at: at + 0.045, r: 0.02, hex, k: 0.12 }, { at: at + 0.03, r: r - 0.006, hex, k: 0.18 }, { at: at + 0.004, r: r - 0.003, hex, k: 0.42 }];
/** A broad cuff turned back over the sleeve, with an edge to it. */
function turned(o: Outfit, at: number, r: number, long: number, hex: number, edge: number, seed = 0): void {
  o.sleeve([...hollow(at, r, hex), { at, r, hex: edge, k: 1.1 }]);
  o.sleeve([{ at, r, hex: edge, k: 1.15 }, { at: at + 0.001, r: r + 0.0035, hex: edge, k: 1.25 }, { at: at + 0.008, r: r + 0.004, hex: edge }, { at: at + 0.0085, r: r + 0.0032, hex, k: 0.7 }, ...Array.from({ length: 7 }, (_, k): Ring => ({ at: at + 0.011 + (long - 0.02) * k / 6, r: r + 0.0035 + 0.007 * k / 6, hex, fold: 0.0011 })), { at: at + long, r: r + 0.0112, hex, k: 1.2 }, { at: at + long + 0.0015, r: r + 0.008, hex, k: 0.8 }, { at: at + long - 0.004, r: r + 0.001, hex, k: 0.3 }], { seed });
}
/** Shoved up in thick rolls, as for work. */
function rolled(o: Outfit, at: number, r: number, hex: number, rolls = 2, seed = 1): void {
  o.sleeve([...hollow(at, r, hex), { at: at - 0.001, r: r + 0.002, hex, k: 0.9 }]);
  for (let k = 0; k < rolls; k++) { const a = at + k * 0.017, R = r + 0.001 + k * 0.0016; o.sleeve(Array.from({ length: 8 }, (_, i): Ring => { const g = -0.35 + i / 7 * (Math.PI + 0.5); return { at: a + 0.0105 - Math.cos(g) * 0.0115, r: R + Math.sin(g) * 0.0085, hex, fold: 0.0013, k: 0.55 + 0.6 * Math.max(0, Math.sin(g)) }; }), { seed: seed + k * 2 }); }
}

/** Metres along a bone to a colour there: burns, tar, scars and the like, painted on the skin itself. */
const stain = (out: THREE.Color, hex: number, k: number): void => { out.lerp(new THREE.Color(hex), clamp(k)); };

/** One entry for each hero. Skin and coat come from their own body, so the two always agree. */
const SETS: Record<number, (h: Hand, skin: number, coat: number, trim: number, left: boolean) => Outfit> = {
  // The boarder: gloves with the fingers cut off, black from rope, and a coil of it bound round the arm for the hook.
  [HERO.ROOK]: (h, skin, coat, trim) => {
    const o = new Outfit(h, skin); o.glove(0x4a2c1c, 0.017, 0.012, 0.012, 0.0016, (p, _, out) => { out.multiplyScalar(0.92 + blot(p.x * 130, p.y * 130, p.z * 130) * 0.14); });
    o.wrap(0.004, 0.012, 0.0032, 0x2c1a12); o.stud(-0.004, Math.PI, 0.034, [0.007, 0.004, 0.006], 0xd0a040);
    for (let k = 0; k < 4; k++) { const a = 0.034 + k * 0.0098; o.sleeve(Array.from({ length: 7 }, (_, i): Ring => { const g = i / 6 * Math.PI; return { at: a - Math.cos(g) * 0.0052, r: 0.0375 + k * 0.0007 + Math.sin(g) * 0.0052, hex: 0xc9a466, k: 0.5 + 0.6 * Math.sin(g) }; }), { seg: 22 }); }
    turned(o, 0.083, 0.0505, 0.058, coat, trim, 2); o.sleeve(run(0.128, 0.053, coat, 0.004), { seed: 1 }); for (const g of [2.4, 3.1, 3.8]) o.stud(0.114, g, 0.0595, [0.0065, 0.0045, 0.0065], 0xe2ae48); return o;
  },
  // The gunner: fire still showing in the cracks over the back of the hand, soot in the fingertips, an iron-bound bracer.
  [HERO.EMBER]: (h, skin, coat, trim) => {
    const o = new Outfit(h, skin, (p, n, along, own, out) => { stain(out, 0xb4604a, step(0.16, 0.36, blot(p.x * 95 + 3, p.y * 95, p.z * 80)) * step(-0.2, 0.4, -n.x) * 0.45); for (let k = 0; k < 5; k++) if (own(k) > 0.4) stain(out, 0x1c1412, step(0.036, 0.062, along(k)) * 0.6 * own(k)); });
    for (const [path, w] of [[[[0.012, 0.012], [0.02, 0.034], [0.008, 0.05], [0.014, 0.076]], 0.0075], [[[0.02, 0.034], [0.034, 0.045]], 0.0055], [[[0.008, 0.05], [-0.012, 0.06], [-0.014, 0.08]], 0.006]] as [[number, number][], number][]) { o.line(path, w * 1.9, 0.0004, 0x4a1a0e); o.line(path, w, 0.0009, 0xff8a24); }
    turned(o, 0.03, 0.0445, 0.1, 0x3a2620, trim, 4); { const at = 0.112; o.sleeve([{ at: at - 0.006, r: 0.05, hex: trim, k: 0.7 }, { at: at - 0.004, r: 0.0565 + at * 0.02, hex: trim, k: 1.2 }, { at: at + 0.004, r: 0.0567 + at * 0.02, hex: trim }, { at: at + 0.006, r: 0.05, hex: trim, k: 0.6 }], { shine: 1 }); }
    o.sleeve(run(0.125, 0.0545, skin, 0.0012), { seed: 3 }); void coat; return o;
  },
  // The diver: a shark's own hide, dark on the back and pale in the palm, webbed and clawed, with sailcloth bound round the wrist.
  [HERO.NIX]: (h, skin, coat, trim) => {
    const o = new Outfit(h, skin, (p, n, along, own, out) => { stain(out, 0xe4e2d2, step(0.3, 0.8, n.x) * 0.9); stain(out, 0x3b5563, step(0.25, 0.9, -n.x) * 0.55 + step(0.3, 0.5, blot(p.x * 70, p.y * 70, p.z * 60)) * step(0, 0.5, -n.x) * 0.3); for (let k = 0; k < 5; k++) if (own(k) > 0.4) stain(out, 0x3b5563, step(0.03, 0.06, along(k)) * 0.5 * own(k)); });
    o.claws(0xf3e9cf, 0.021);
    for (let k = 0; k < 4; k++) o.sleeve(Array.from({ length: 6 }, (_, i): Ring => { const g = i / 5 * Math.PI; return { at: 0.022 + k * 0.015 - Math.cos(g) * 0.0095, r: 0.037 + k * 0.0016 + Math.sin(g) * 0.0042, hex: k % 2 ? 0xb9ac86 : coat, k: 0.6 + 0.5 * Math.sin(g), fold: 0.0009 }; }), { seed: k * 2, seg: 24 }); o.sleeve([{ at: 0.081, r: 0.036, hex: trim, k: 0.6 }, { at: 0.082, r: 0.0465, hex: trim }, { at: 0.092, r: 0.047, hex: trim }, { at: 0.093, r: 0.038, hex: trim, k: 0.6 }]);
    o.sleeve(run(0.088, 0.0435, skin, 0.0008), { seed: 2 }); return o;
  },
  // The shipwright: forearms like posts, tar that never comes off, and a rag round a thumb he has hit once too often.
  [HERO.TULLY]: (h, skin, coat, _trim, left) => {
    const o = new Outfit(h, skin, (p, _, along, own, out) => { let k = step(0.15, 0.5, blot(p.x * 80, p.y * 80 + 2, p.z * 70)) * step(-0.01, 0.04, p.z) * 0.7; for (let f = 0; f < 5; f++) if (own(f) > 0.4) k = Math.max(k, step(0.02, 0.05, along(f)) * 0.68 * own(f)); stain(out, 0x15100e, k); });
    if (left) for (let k = 0; k < 4; k++) o.band(4, 0.004 + k * 0.0072, 0.0135 + k * 0.0072, 0.0016 + (k % 2) * 0.0005, k % 2 ? 0xe6dcc4 : 0xd8ccb0, 0, k % 2 ? 0.25 : -0.2);
    o.sleeve([{ at: 0.028, r: 0.03, hex: 0x6a4327, k: 0.4 }, { at: 0.0275, r: 0.0375, hex: 0x6a4327, k: 1.3 }, { at: 0.03, r: 0.039, hex: 0x6a4327 }, { at: 0.075, r: 0.0425, hex: 0x6a4327 }, { at: 0.078, r: 0.0415, hex: 0x6a4327, k: 1.3 }, { at: 0.078, r: 0.036, hex: 0x6a4327, k: 0.4 }]); for (const a of [0.041, 0.064]) o.stud(a, Math.PI * 0.92, 0.0408, [0.006, 0.004, 0.006], 0xc79a45);
    rolled(o, 0.115, 0.0515, coat, 3, 3); o.sleeve(run(0.155, 0.0565, coat, 0.004), { seed: 5 }); return o;
  },
  // The navigator: black gloves the lightning went out through, a braided cuff, and a small compass strapped to her wrist.
  [HERO.GALE]: (h, skin, coat, trim, left) => {
    const o = new Outfit(h, skin); o.glove(0x1d2029, 1, 1, 0.03, 0.0013, (p, _, out) => { out.multiplyScalar(0.95 + blot(p.x * 120, p.y * 120, p.z * 120) * 0.2); });
    for (const [path, w] of [[[[-0.004, -0.03], [0.006, -0.008], [-0.006, 0.006], [0.01, 0.03], [0.004, 0.05]], 0.0046], [[[-0.006, 0.006], [-0.02, 0.018], [-0.018, 0.036]], 0.0034], [[[0.006, -0.008], [0.024, 0.004], [0.022, 0.022]], 0.0034]] as [[number, number][], number][]) { o.line(path, w * 2, 0.0018, 0x3f8fc4); o.line(path, w, 0.0024, 0xe6fbff); }
    if (left) { o.wrap(0.006, 0.013, 0.0026, 0x5c3a24); o.stud(-0.006, Math.PI, 0.0272, [0.0135, 0.0065, 0.0135], trim); o.stud(-0.006, Math.PI, 0.0312, [0.0105, 0.0045, 0.0105], 0xf4efe0, 0); }
    turned(o, 0.046, 0.0475, 0.072, coat, trim, 1); for (const [a, hex] of [[0.066, 0xc27a45], [0.08, 0xdff6ff], [0.094, 0xc27a45]] as const) o.sleeve(Array.from({ length: 6 }, (_, i): Ring => { const g = i / 5 * Math.PI; return { at: a - Math.cos(g) * 0.0032, r: 0.0535 + (a - 0.066) * 0.1 + Math.sin(g) * 0.0028, hex, k: 0.7 + 0.45 * Math.sin(g) }; }), { shine: 0.6 });
    o.sleeve(run(0.108, 0.053, coat, 0.0036), { seed: 2 }); return o;
  },
  // The trickster: white gloves with three dark seams, a stone too large to be honest, and lace.
  [HERO.SILK]: (h, skin, coat, trim, left) => {
    const o = new Outfit(h, skin); o.glove(0xf1ece2, 1, 1, 0.02, 0.0012);
    for (const y of [-0.023, -0.008, 0.007]) o.line([[y, 0.02], [y * 0.75 - 0.001, -0.004], [y * 0.5 - 0.003, -0.03]], 0.0032, 0.0022, 0xb9b0c4);
    if (!left) o.band(1, 0.012, 0.0175, 0.0032, 0xe2b04a, 1); if (!left) o.stone(1, 0.0148, [0.0068, 0.0062, 0.0068], 0x9dff5a);
    for (let k = 0; k < 3; k++) { const rim = (i: number, inner: number): Ring => ({ at: 0.03 + k * 0.011 + i * 0.006, r: 0.0515 - k * 0.001 - i * 0.0042 - inner, hex: 0xf8f3e8, fold: 0.0036 * (1 - i / 5), k: (inner ? 0.6 : 1.05) - i * 0.12 }); o.sleeve([3, 2, 1, 0].map((i) => rim(i, 0.0016)).concat([0, 1, 2, 3, 4].map((i) => rim(i, 0))), { seed: k * 3, seg: 34 }); }
    turned(o, 0.06, 0.0475, 0.05, 0xa3203f, trim, 3); o.sleeve(run(0.1, 0.051, coat, 0.0032), { seed: 6 }); return o;
  },
  // The cook: laced leather bracers with gold at the edges, two rings, wine-red nails and a little flour.
  [HERO.SAFFRON]: (h, skin, _coat, trim) => {
    const o = new Outfit(h, skin, (p, _n, along, own, out) => { let k = 0; for (let f = 0; f < 5; f++) if (own(f) > 0.4) k = Math.max(k, (0.22 + blot(p.x * 300, p.y * 300, p.z * 300) * 0.2) * step(0.02, 0.06, along(f)) * own(f)); stain(out, 0xf4ead8, k); }); o.nails(0xb52f32);
    o.band(2, 0.013, 0.0185, 0.0022, 0xf0bd3c, 1); o.band(0, 0.014, 0.0185, 0.002, 0xf0bd3c, 1); o.stone(2, 0.0158, [0.005, 0.004, 0.005], 0xd8412c);
    o.sleeve([{ at: 0.016, r: 0.034, hex: 0x43241a, k: 0.6 }, { at: 0.018, r: 0.0395, hex: 0xf0bd3c }, { at: 0.024, r: 0.0405, hex: 0xf0bd3c }, ...Array.from({ length: 6 }, (_, i): Ring => ({ at: 0.026 + i * 0.012, r: 0.0405 + i * 0.0013, hex: 0x6b3a22, fold: 0.0008, k: 0.9 })), { at: 0.088, r: 0.049, hex: 0xf0bd3c }, { at: 0.095, r: 0.049, hex: 0xf0bd3c }, { at: 0.096, r: 0.042, hex: 0x43241a, k: 0.6 }], { seed: 5 });
    for (let k = 0; k < 3; k++) for (const e of [1, -1]) o.stud(0.036 + k * 0.018, Math.PI + e * 0.26, 0.0425 + k * 0.0018, [0.0038, 0.003, 0.0038], 0xf0bd3c);
    o.sleeve(run(0.092, 0.044, skin, 0.0006), { seed: 2 }); void trim; return o;
  },
  // The heartbreaker: a long black glove with no fingers on one arm, a buckled bracer of dark leather on the other, a gold ring and deep red nails.
  [HERO.JUNO]: (h, skin, coat, trim, left) => {
    const o = new Outfit(h, skin); o.nails(coat); o.band(1, 0.01, 0.0145, 0.0021, 0xf4c84a, 1);
    if (left) { o.glove(trim, 0.013, 0.01, 0.03, 0.0014, (p, _, out) => { out.multiplyScalar(0.86 + blot(p.x * 120, p.y * 120, p.z * 120) * 0.1); }); o.sleeve([{ at: 0.02, r: 0.034, hex: trim, k: 0.6 }, ...Array.from({ length: 9 }, (_, i): Ring => ({ at: 0.024 + i * 0.0105, r: 0.0385 + i * 0.0009, hex: trim, fold: 0.0012, k: 0.86 })), { at: 0.113, r: 0.047, hex: 0xf4c84a }, { at: 0.12, r: 0.047, hex: 0xf4c84a }, { at: 0.121, r: 0.04, hex: 0xf4c84a, k: 0.6 }], { seed: 3 }); for (let k = 0; k < 4; k++) o.stud(0.036 + k * 0.02, Math.PI, 0.0405 + k * 0.0016, [0.0045, 0.0035, 0.0045], 0xf4c84a); }
    else { o.sleeve([{ at: 0.016, r: 0.033, hex: 0x1a1014, k: 0.6 }, ...Array.from({ length: 6 }, (_, i): Ring => ({ at: 0.018 + i * 0.0125, r: 0.0385 + i * 0.0013, hex: 0x2f2024, fold: 0.0008, k: 0.9 })), { at: 0.082, r: 0.039, hex: 0x1a1014, k: 0.6 }], { seed: 6 }); for (const a of [0.034, 0.062]) { o.sleeve([{ at: a - 0.006, r: 0.038, hex: 0x1a1014 }, { at: a - 0.005, r: 0.0425 + a * 0.05, hex: 0x1a1014 }, { at: a + 0.005, r: 0.0425 + a * 0.05, hex: 0x1a1014 }, { at: a + 0.006, r: 0.038, hex: 0x1a1014 }], { seg: 20 }); o.stud(a, Math.PI, 0.0445 + a * 0.05, [0.0065, 0.0035, 0.0065], 0xf4c84a); } }
    o.sleeve(run(left ? 0.115 : 0.078, left ? 0.043 : 0.0405, skin, 0.0005), { seed: 4 }); return o;
  },
  // The whaler: rope burns and old white scars, tarred twine on two fingers, whale line wound to the elbow.
  [HERO.MARLOW]: (h, skin, coat, trim, left) => {
    const o = new Outfit(h, skin);
    for (const [q, wide] of [[[[0.008, -0.034], [-0.012, -0.004], [-0.026, 0.022]], 0.0042], [[[0.013, 0.002], [0.002, 0.014], [-0.004, 0.028]], 0.0034], [[[-0.036, -0.03], [-0.026, -0.022], [-0.02, -0.01]], 0.0034]] as [[number, number][], number][]) { o.line(q, wide * 2, 0.0002, 0xb9674b); o.line(q, wide, 0.0009, 0xffdcc6); }
    for (const [y, z] of [[-0.002, -0.021], [-0.012, -0.004], [-0.0195, 0.01]]) o.line([[y - 0.005, z - 0.004], [y + 0.005, z + 0.004]], 0.0018, 0.0011, 0xf0bfa4, true);
    for (let k = 0; k < 4; k++) { o.band(1, 0.008 + k * 0.0042, 0.0118 + k * 0.0042, 0.0017, k % 2 ? 0x4a3524 : 0x5c432c); o.band(3, 0.006 + k * 0.004, 0.0096 + k * 0.004, 0.0015, k % 2 ? 0x4a3524 : 0x5c432c); }
    for (let k = 0; k < 5; k++) { const a = 0.03 + k * 0.0132; o.sleeve(Array.from({ length: 7 }, (_, i): Ring => { const g = i / 6 * Math.PI; return { at: a - Math.cos(g) * 0.0072, r: 0.0395 + k * 0.0011 + Math.sin(g) * 0.0062, hex: k % 2 ? 0xa88a56 : 0xc9aa70, k: 0.5 + 0.6 * Math.sin(g), fold: 0.0006 }; }), { seg: 24, seed: k }); }
    if (left) o.stud(0.056, Math.PI, 0.047, [0.0075, 0.012, 0.0055], trim, 0);
    o.sleeve(run(0.088, 0.0475, skin, 0.0009), { seed: 3 }); void coat; return o;
  },
  // The shadow: bound in black to the second joint, ash on what skin there is, and a sleeve burnt to rags whose edge still glows.
  [HERO.SMOKE]: (h, skin, coat, trim) => {
    const o = new Outfit(h, skin, (p, _n, along, own, out) => { let k = 0.94; for (let f = 0; f < 5; f++) if (own(f) > 0.4) k = Math.min(k, 1 - step(f === 4 ? 0.02 : 0.034, f === 4 ? 0.024 : 0.038, along(f)) * 0.8 * own(f)); stain(out, 0x24212a, k + blot(p.x * 120, p.y * 120, p.z * 120) * 0.1); });
    const dark = [0x26232a, 0x1d1b21, 0x2d2930];
    for (let f = 0; f < 4; f++) for (let k = 0; k < 3; k++) o.band(f, -0.002 + k * 0.0135, 0.0125 + k * 0.0125, 0.0012 + ((k + f) % 2) * 0.0006, dark[(k + f) % 3], 0, (k + f) % 2 ? 0.3 : -0.22);
    for (let k = 0; k < 3; k++) o.band(4, -0.008 + k * 0.0085, 0.003 + k * 0.0085, 0.0013 + (k % 2) * 0.0006, dark[k], 0, k % 2 ? 0.3 : -0.2);
    for (let k = 0; k < 6; k++) o.wrap(-0.028 + k * 0.0185, 0.0215, 0.0014 + (k % 3) * 0.0006, dark[k % 3], k % 2 ? 0.32 : -0.26, k % 2 ? 0.1 : -0.12);
    o.sleeve([...hollow(0.058, 0.052, coat)]);
    o.sleeve([{ at: 0.049, r: 0.0536, hex: trim, k: 1.7 }, { at: 0.0535, r: 0.0538, hex: 0xb23a12, k: 1.2, fold: 0.0008 }, { at: 0.0565, r: 0.0535, hex: 0x3a1610, fold: 0.001 }, { at: 0.063, r: 0.053, hex: coat, k: 0.6, fold: 0.002 }, ...run(0.07, 0.0525, coat, 0.0062)], { ragged: 0.0032, seed: 7, seg: 40 }); return o;
  },
};
/** The hands and sleeves of a hero, or of anybody else, in the colours of their body. */
export function outfit(hand: Hand, hero: number, skin: number, coat: number, trim: number, left = false): Outfit {
  const make = SETS[hero]; if (make) return make(hand, skin, coat, trim, left);
  const o = new Outfit(hand, skin); turned(o, 0.045, 0.047, 0.055, coat, trim); o.sleeve(run(0.09, 0.051, coat)); return o;
}
