import * as THREE from 'three';
import { CUT, HAND, clamp, grip, gripAt, strokeOf, type Grip } from '@dreadmates/shared';

/** Seconds the draw and putting away take to watch. The hand is free sooner. */
export const OUT = 0.38, AWAY = 0.24;
/** Held still this long when steel meets something, light cut and heavy. */
export const HOLD = { light: 0.05, heavy: 0.1 } as const;

type P3 = readonly [number, number, number];
interface Key { at: number; hand: P3; dir: P3 }
/** Point up and across at the right hip, ready. */
const REST: Key = { at: 1, hand: [0.29, -0.215, 0.56], dir: [-0.34, 0.74, 0.58] };
/** Across the body, edge outward, the point high on the left. */
const WARD: Key = { at: 1, hand: [0.25, -0.19, 0.56], dir: [-0.86, 0.44, 0.24] };
/** From the scabbard on the left hip: drawn along its own length, then the point thrown over. */
const DRAWN: Key[] = [
  { at: 0, hand: [-0.3, -0.58, 0.2], dir: [-0.36, -0.68, -0.64] },
  { at: 0.34, hand: [-0.04, -0.2, 0.5], dir: [-0.5, -0.62, -0.6] },
  { at: 0.55, hand: [0.2, -0.08, 0.56], dir: [-0.96, -0.14, 0.1] },
  { at: 0.76, hand: [0.32, -0.17, 0.52], dir: [-0.62, 0.66, 0.42] },
  { ...REST },
];
const ease = (u: number): number => { const t = clamp(u, 0, 1); return t * t * (3 - 2 * t); };
/** Along a list of keys, with an easy start and stop between each. */
function along(keys: Key[], u: number, out: Grip): void {
  let i = 0;
  while (i < keys.length - 2 && keys[i + 1].at < u) i++;
  const a = keys[i], b = keys[i + 1], t = clamp((u - a.at) / (b.at - a.at), 0, 1), p = keys[Math.max(0, i - 1)], n = keys[Math.min(keys.length - 1, i + 2)];
  for (const f of ['hand', 'dir'] as const) for (let k = 0; k < 3; k++) {
    const m1 = (b[f][k] - p[f][k]) * 0.5, m2 = (n[f][k] - a[f][k]) * 0.5, t2 = t * t, t3 = t2 * t;
    out[f][k] = (2 * t3 - 3 * t2 + 1) * a[f][k] + (t3 - 2 * t2 + t) * m1 + (3 * t2 - 2 * t3) * b[f][k] + (t3 - t2) * m2;
  }
  unit(out.dir);
}
function unit(v: number[]): void { const l = Math.hypot(v[0], v[1], v[2]) || 1; v[0] /= l; v[1] /= l; v[2] /= l; }

/**
 * Where one fighter's cutlass is, moment by moment: drawn, ready, on guard, drawing back, cutting and recovering, with nothing ever
 * jumping between them. Measured from their eyes as [right, up, forward]. The first person and the body both take it from here.
 */
export class Fencer {
  readonly now = grip();
  /** The way the edge faces. */
  readonly edge: [number, number, number] = [0, -1, 0];
  /** How far through the present stroke, in steps, or -1 when there is none. */
  step = -1;
  cut = 0;
  /** 0 in the scabbard, 1 out. */
  out = 0;
  /** How much of a stroke shows: 1 while cutting, fading as it recovers. */
  live = 0;
  private from = grip();
  private to = grip();
  private was = grip();
  private last = 9;
  private lag = 0;
  private still = 0;
  private shock = 0;
  /** One of HAND: in the water strokes are slower, and raiders draw back for longer. */
  hand: number = HAND.DRY;
  private wield = false;

  /** Steel has met something: hold for a moment, then catch up. */
  meet(seconds: number): void { this.still = Math.max(this.still, seconds); }
  /** A blow has landed on our raised blade. */
  jar(): void { this.shock = 1; }

  /** `since` is seconds since the last blow began, `hand` whose blade it is, one of HAND. */
  update(armed: boolean, cut: number, since: number, guard: number, hand: number, dt: number): void {
    const g = this.now, w = this.was;
    for (let k = 0; k < 3; k++) { w.hand[k] = g.hand[k]; w.dir[k] = g.dir[k]; }
    if (armed && !this.wield && this.out <= 0) { along(DRAWN, 0, g); this.step = -1; }
    this.wield = armed;
    this.out = clamp(this.out + (armed ? dt / OUT : -dt / AWAY), 0, 1);
    this.shock *= Math.exp(-dt * 11);
    if (this.still > 0) { this.still -= dt; this.lag += dt; } else this.lag = Math.max(0, this.lag - dt * 0.8);

    if (armed && since < this.last - 1e-4 && since < 0.3) {
      // A new blow: draw back from wherever the blade happens to be.
      this.cut = cut; this.step = 0; this.lag = 0; this.out = 1; this.hand = hand;
      for (let k = 0; k < 3; k++) { this.from.hand[k] = g.hand[k]; this.from.dir[k] = g.dir[k]; }
    }
    this.last = since;
    const s = strokeOf(this.cut, this.hand);
    if (this.step >= 0) {
      this.step = Math.max(0, since - this.lag) * 60;
      if (this.step > s.next + 2 || !armed) this.step = -1;
    }
    if (this.step >= 0) {
      this.live = 1;
      if (this.step < s.wind) {
        gripAt(this.cut, 0, this.to);
        // Drawing back is slow to start and slow to stop, and it loads the wrist last.
        this.blend(this.from, this.to, ease(this.step / s.wind), ease((this.step / s.wind) ** 1.25));
      } else {
        const u = (this.step - s.wind) / s.sweep;
        // Past the end of the cut the weight runs on and dies away.
        gripAt(this.cut, u <= 1 ? u : 1 + (1 - Math.exp(-(u - 1) * 1.6)) * 0.62, g);
      }
      // The arm begins to come home before the next blow is allowed, so a lone cut does not freeze.
      const home = clamp((this.step - s.wind - s.sweep * 1.9) / Math.max(1, s.next + 2 - s.wind - s.sweep * 1.9), 0, 1);
      if (home > 0) { this.live = 1 - home; this.toward(REST, ease(home) * 0.55); }
    } else {
      this.live = 0;
      if (this.out < 1) along(DRAWN, armed ? this.out : ease(this.out), g);
      else this.toward(guard > 0 ? WARD : REST, 1 - Math.exp(-dt * (guard > 0 ? 26 : 13)));
    }
    if (this.shock > 0.01) { g.hand[2] -= this.shock * 0.035; g.hand[1] -= this.shock * 0.02; g.dir[2] -= this.shock * 0.12; unit(g.dir); }
    this.face(dt, guard);
  }
  private blend(a: Grip, b: Grip, k: number, turn: number): void {
    for (let i = 0; i < 3; i++) this.now.hand[i] = a.hand[i] + (b.hand[i] - a.hand[i]) * k;
    swing(a.dir, b.dir, turn, this.now.dir);
  }
  private toward(k: Key, by: number): void {
    const g = this.now;
    for (let i = 0; i < 3; i++) g.hand[i] += (k.hand[i] - g.hand[i]) * by;
    swing(g.dir, k.dir, by, g.dir);
  }
  /** The edge goes first through a cut. At rest it looks forward and down. */
  private face(dt: number, guard: number): void {
    const { hand, dir } = this.now, w = this.was, e = this.edge;
    let x = 0, y = 0, z = 0, quick = 0;
    if (dt > 0) {
      x = (hand[0] - w.hand[0] + (dir[0] - w.dir[0]) * 0.6) / dt; y = (hand[1] - w.hand[1] + (dir[1] - w.dir[1]) * 0.6) / dt; z = (hand[2] - w.hand[2] + (dir[2] - w.dir[2]) * 0.6) / dt;
      const d = x * dir[0] + y * dir[1] + z * dir[2]; x -= d * dir[0]; y -= d * dir[1]; z -= d * dir[2];
      quick = Math.hypot(x, y, z);
    }
    const s = strokeOf(this.cut, this.hand), cutting = this.step >= s.wind * 0.8 && this.step < s.wind + s.sweep * 1.3 && this.cut !== CUT.LUNGE;
    if (cutting && quick > 1.5) { x /= quick; y /= quick; z /= quick; } else { x = guard > 0 ? 0.1 : -0.35; y = guard > 0 ? 0.5 : -0.5; z = 0.8; }
    const k = 1 - Math.exp(-dt * (cutting ? 45 : 14));
    e[0] += (x - e[0]) * k; e[1] += (y - e[1]) * k; e[2] += (z - e[2]) * k;
    const d = e[0] * dir[0] + e[1] * dir[1] + e[2] * dir[2];
    e[0] -= d * dir[0]; e[1] -= d * dir[1]; e[2] -= d * dir[2];
    unit(e);
  }
}
const qa = new THREE.Quaternion(), va = new THREE.Vector3(), vb = new THREE.Vector3();
/** Turn one direction toward another along the shortest arc. */
function swing(a: readonly number[], b: readonly number[], k: number, out: number[]): void {
  va.set(a[0], a[1], a[2]).normalize(); vb.set(b[0], b[1], b[2]).normalize();
  const far = va.angleTo(vb);
  if (far < 1e-4) { out[0] = vb.x; out[1] = vb.y; out[2] = vb.z; return; }
  qa.setFromUnitVectors(va, vb); vb.copy(va);
  // Part of that turn.
  const half = Math.acos(clamp(qa.w, -1, 1)), t = half * k, n = Math.sin(half) || 1;
  qa.set(qa.x / n * Math.sin(t), qa.y / n * Math.sin(t), qa.z / n * Math.sin(t), Math.cos(t));
  vb.applyQuaternion(qa); out[0] = vb.x; out[1] = vb.y; out[2] = vb.z;
}

const vx = new THREE.Vector3(), vy = new THREE.Vector3(), vz = new THREE.Vector3(), basis = new THREE.Matrix4();
/** The turn that lays a cutlass along `dir` with its edge toward `edge`, both already in the space it hangs in. */
export function layBlade(dir: THREE.Vector3, edge: THREE.Vector3, out: THREE.Quaternion): void {
  vz.copy(dir).normalize(); vy.copy(edge).negate().addScaledVector(vz, edge.dot(vz)).normalize(); vx.crossVectors(vy, vz);
  out.setFromRotationMatrix(basis.makeBasis(vx, vy, vz));
}

/**
 * Two bones reaching from a shoulder to a hand: gives the elbow, bent toward `pole`. The hand is pulled in if it is out of reach.
 */
export function reachTo(shoulder: THREE.Vector3, hand: THREE.Vector3, upper: number, lower: number, pole: THREE.Vector3, elbow: THREE.Vector3): void {
  va.subVectors(hand, shoulder);
  let far = va.length();
  const most = (upper + lower) * 0.995;
  if (far > most) { hand.copy(shoulder).addScaledVector(va, most / far); far = most; }
  va.normalize();
  const a = clamp((upper * upper - lower * lower + far * far) / (2 * far || 1), -upper, upper), h = Math.sqrt(Math.max(0, upper * upper - a * a));
  vb.copy(pole).addScaledVector(va, -pole.dot(va)).normalize();
  elbow.copy(shoulder).addScaledVector(va, a).addScaledVector(vb, h);
}

const RIBBONS = 9, LONG = 11;
/** The thin line a point leaves in the air. Every fighter's is in one mesh, one draw. */
export class Trails {
  readonly mesh: THREE.Mesh;
  private pos = new Float32Array(RIBBONS * LONG * 2 * 3);
  private col = new Float32Array(RIBBONS * LONG * 2 * 4);
  private used = 0; private drawn = 0;
  private g = grip();
  constructor() {
    const geo = new THREE.BufferGeometry(), index: number[] = [];
    for (let r = 0; r < RIBBONS; r++) for (let i = 0; i + 1 < LONG; i++) { const a = (r * LONG + i) * 2; index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute('color', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage)); geo.setIndex(index);
    this.mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    this.mesh.frustumCulled = false; this.mesh.visible = false;
  }
  begin(): void { this.used = 0; }
  /** `place` turns a hand and a direction measured from the eyes into the two world ends of the bright part of the blade. */
  add(f: Fencer, place: (g: Grip, near: THREE.Vector3, tip: THREE.Vector3) => void): void {
    const s = strokeOf(f.cut, f.hand), u = (f.step - s.wind) / s.sweep;
    if (f.step < 0 || u <= 0.05 || u > 1.75 || this.used >= RIBBONS) return;
    const r = this.used++, fade = clamp((1.75 - u) / 0.75, 0, 1) * (f.cut === CUT.LUNGE ? 0.5 : 1);
    for (let i = 0; i < LONG; i++) {
      const at = (r * LONG + i) * 2, old = i / (LONG - 1);
      gripAt(f.cut, Math.max(0, Math.min(1.1, u) - old * 0.52), this.g);
      place(this.g, va, vb);
      // Thin at the old end, and never wider than a hand.
      va.lerp(vb, old * 0.85);
      this.pos.set([va.x, va.y, va.z, vb.x, vb.y, vb.z], at * 3);
      const a = (1 - old) ** 1.6 * fade;
      this.col.set([0.93, 0.96, 1, a * 0.08, 1, 0.98, 0.93, a * 0.72], at * 4);
    }
  }
  end(): void {
    if (!this.used && !this.drawn) return;
    this.mesh.visible = this.used > 0; this.drawn = this.used;
    const g = this.mesh.geometry;
    g.setDrawRange(0, this.used * (LONG - 1) * 6);
    if (this.used) { g.getAttribute('position').needsUpdate = true; g.getAttribute('color').needsUpdate = true; }
  }
}
