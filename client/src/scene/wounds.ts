import * as THREE from 'three';
import { HOLES, clamp, rng, type ShipDef } from '@dreadmates/shared';
import type { Hole } from '../net.ts';
import { Builder } from './build.ts';

/** Places on her sides that can be broken, from the first to go to the last. */
export const SCARS = 22;
const NOWHERE = new THREE.Matrix4().makeScale(0, 0, 0);
const at = new THREE.Vector3(), out = new THREE.Vector3(), up = new THREE.Vector3(), along = new THREE.Vector3(), size = new THREE.Matrix4();

/** What a fight has done to her, seen from outside: planking stove in, and boards nailed over what has been mended. */
export class Wounds {
  readonly group = new THREE.Group();
  private broken: THREE.InstancedMesh; private boards: THREE.InstancedMesh;
  private spots: THREE.Matrix4[] = [];
  /** How many places are broken, and how many have been since she was last sound. */
  private open = 0; private worst = 0;
  private holes = new Int8Array(HOLES);
  /** Half the hull's width at a height, as it is drawn. */
  private skin: (z: number, y: number) => number;

  constructor(def: ShipDef, mat: THREE.Material, skin: (z: number, y: number) => number, top: (z: number) => number) {
    this.skin = skin;
    const many = (b: Builder) => {
      const o = new THREE.InstancedMesh(b.build(), mat, SCARS + HOLES);
      for (let i = 0; i < SCARS + HOLES; i++) o.setMatrixAt(i, NOWHERE);
      o.frustumCulled = false; o.receiveShadow = true; o.visible = false;
      this.group.add(o);
      return o;
    };
    this.broken = many(stove()); this.boards = many(mended());
    // Spread along her, one side and then the other, clear of the guns and of each other.
    const r = rng(41), took: [number, number, number][] = [], fit = def.fit;
    for (let k = 0; this.spots.length < SCARS && k < 4000; k++) {
      const s = this.spots.length % 2 ? -1 : 1, z = def.stern + 1.2 + r() * (def.bow - def.stern - 1.2 - 2.6 * fit), y = 0.3 + r() * (top(z) - 0.75);
      const gap = (k < 2000 ? 1.5 : 0.85) * fit;
      if (def.cannons.some((c) => c.side === s && Math.abs(c.z - z) < 1.15 * fit && y > c.y - 0.55)) continue;
      if (took.some(([a, b, c]) => a === s && Math.hypot(b - z, (c - y) * 1.3) < gap)) continue;
      took.push([s, z, y]);
      this.spots.push(this.lie(new THREE.Matrix4(), s, z, y, (0.8 + r() * 0.5) * Math.min(1.4, fit)));
    }
  }

  /** `sound` is how much of her is left, 0 to 1. Called every frame, and does nothing unless that has changed. */
  update(sound: number, holes?: ArrayLike<Hole>): void {
    const open = Math.round((1 - clamp(sound, 0, 1)) * this.spots.length);
    let fresh = false;
    if (sound >= 0.999) { if (this.worst) { this.worst = this.open = 0; fresh = true; } }
    else if (open !== this.open) { this.open = open; this.worst = Math.max(this.worst, open); fresh = true; }
    if (fresh) for (let i = 0; i < this.spots.length; i++) this.put(i, i < this.open ? 1 : i < this.worst ? 2 : 0, this.spots[i]);
    // The holes the crew are fighting below show here too, mostly under water.
    if (holes) for (let i = 0; i < HOLES; i++) {
      const h = holes[i], now = !h ? 0 : h.open ? 1 : h.x !== 0 ? 2 : 0;
      if (now === this.holes[i]) continue;
      this.holes[i] = now; fresh = true;
      this.put(SCARS + i, now, now ? this.lie(size, h.x < 0 ? -1 : 1, h.z, h.y, 0.85) : NOWHERE);
    }
    if (!fresh) return;
    // No more of them are sent to be drawn than the last one there is.
    const low = this.holes.lastIndexOf(1), nailed = this.holes.lastIndexOf(2);
    this.broken.count = Math.max(1, this.open, low < 0 ? 0 : SCARS + low + 1); this.boards.count = Math.max(1, this.worst, nailed < 0 ? 0 : SCARS + nailed + 1);
    this.broken.instanceMatrix.needsUpdate = this.boards.instanceMatrix.needsUpdate = true;
    this.broken.visible = this.open > 0 || this.holes.includes(1); this.boards.visible = this.worst > this.open || this.holes.includes(2);
  }
  private put(i: number, state: number, m: THREE.Matrix4): void { this.broken.setMatrixAt(i, state === 1 ? m : NOWHERE); this.boards.setMatrixAt(i, state === 2 ? m : NOWHERE); }
  /** Flat against her side there, facing out. */
  private lie(m: THREE.Matrix4, side: number, z: number, y: number, big: number): THREE.Matrix4 {
    const e = 0.3, w = this.skin(z, y);
    at.set(side * (w + 0.05), y, z);
    up.set(side * (this.skin(z, y + e) - this.skin(z, y - e)), 2 * e, 0).normalize();
    along.set(side * (this.skin(z + e, y) - this.skin(z - e, y)), 0, 2 * e).normalize();
    out.crossVectors(up, along).multiplyScalar(side).normalize();
    // Handed the same way on both sides, so nothing is drawn inside out.
    along.crossVectors(out, up);
    return m.makeBasis(out, up, along).scale(at2.setScalar(big)).setPosition(at);
  }
}
const at2 = new THREE.Vector3();

/** Planking stove in, facing +x: the dark inside, with broken ends of plank round it. */
function stove(): Builder {
  const b = new Builder(), r = rng(9), n = 16;
  const rim = Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2, k = 0.8 + r() * 0.4; return [Math.sin(a) * 0.27 * k, Math.cos(a) * 0.5 * k] as const; });
  for (let i = 0; i < n; i++) {
    const [y0, z0] = rim[i], [y1, z1] = rim[(i + 1) % n];
    b.color(0x0b0908); b.quad([0.03, 0, 0], [0.03, y0, z0], [0.03, y1, z1], [0.03, 0, 0], [1, 0, 0]);
    // Raw, pale wood where the outer face has torn away.
    b.color(0xc08a55, 0.75 + r() * 0.4); b.quad([0.035, y0, z0], [0.035, y1, z1], [0, y1 * 1.28, z1 * 1.2], [0, y0 * 1.28, z0 * 1.2], [1, 0, 0]);
  }
  for (let i = 0; i < 11; i++) {
    // Splinters lie along the grain, from the ends inward.
    const e = i % 2 ? 1 : -1, y = -0.22 + (i / 10) * 0.44, z = e * (0.5 - Math.abs(y) * 0.5);
    b.color(i % 3 ? 0xd3a06a : 0x8a5a33);
    b.bar([0.03, y, z * 1.1], [0.07 + r() * 0.16, y + (r() - 0.5) * 0.1, z * (0.25 + r() * 0.4)], 0.045, 0.006, 4);
  }
  return b;
}
/** Boards nailed over the place, not quite straight, facing +x. */
function mended(): Builder {
  const b = new Builder(), nail = 0x2e3238;
  [[0.2, 1.24, 0.05], [0, 1.4, -0.045], [-0.2, 1.18, 0.03]].forEach(([y, l, tilt], i) => {
    b.color([0xe0b272, 0xc9965a, 0xd6a566][i]);
    b.box(0.06, 0.185, l, new THREE.Matrix4().makeRotationX(tilt).setPosition(0.06, y, (i - 1) * 0.05));
    b.color(nail); for (const z of [-0.42, 0.42]) b.ball([0.095, y - z * tilt, z * l], 0.018, 0.022, 0.022, 6, 3);
  });
  return b;
}
