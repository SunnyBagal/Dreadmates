import * as THREE from 'three';
import { Builder, type V } from './build.ts';

/** Figs, who belongs to nobody and rides with Juno. */

const J = { hips: 0, chest: 1, head: 2, armL: 3, armR: 4, legL: 5, legR: 6, tail0: 7, tail1: 8, tail2: 9, tail3: 10, handL: 11, handR: 12 } as const;
/** Where each joint is as he stands on all fours' length, feet at 0, and its parent. Metres. */
const JOINTS: [number, number, number, number][] = [
  [0, 0.17, 0, -1], [0, 0.24, 0, 0], [0, 0.37, 0.01, 1], [0.075, 0.33, 0, 1], [-0.075, 0.33, 0, 1], [0.05, 0.15, 0, 0], [-0.05, 0.15, 0, 0],
  [0, 0.16, -0.06, 0], [0, 0.17, -0.17, 7], [0, 0.23, -0.26, 8], [0, 0.33, -0.29, 9], [0.1, 0.22, 0.01, 3], [-0.1, 0.22, 0.01, 4],
];
const FUR = 0x6b4326, PALE = 0xe2b98a, WAISTCOAT = 0xc7362e, FEZ = 0xe8b93a;

function body(): THREE.BufferGeometry {
  const b = new Builder();
  b.currentBone = J.hips; b.color(FUR); b.ball([0, 0.17, 0], 0.075, 0.075, 0.07, 8, 5);
  b.currentBone = J.chest; b.color(WAISTCOAT); b.ball([0, 0.27, 0], 0.085, 0.095, 0.075, 8, 6); b.color(PALE); b.ball([0, 0.26, 0.045], 0.045, 0.075, 0.04, 6, 4); b.color(FEZ); for (const y of [0.24, 0.29]) b.ball([0.052, y, 0.062], 0.011, 0.011, 0.011, 4, 3);
  b.currentBone = J.head;
  b.color(FUR); b.ball([0, 0.44, 0], 0.092, 0.088, 0.085, 9, 6);
  b.color(PALE); b.ball([0, 0.415, 0.062], 0.056, 0.042, 0.045, 7, 5); for (const s of [1, -1]) { b.ball([s * 0.032, 0.457, 0.062], 0.034, 0.036, 0.03, 6, 4); b.ball([s * 0.1, 0.445, 0], 0.036, 0.042, 0.018, 7, 4); }
  b.color(0x120c0a); for (const s of [1, -1]) b.ball([s * 0.031, 0.457, 0.09], 0.013, 0.016, 0.009, 5, 3); b.bar([-0.03, 0.398, 0.1], [0.03, 0.398, 0.1], 0.005, 0.005, 4);
  b.color(FEZ); b.bar([0.015, 0.51, -0.005], [0.03, 0.58, -0.01], 0.05, 0.037, 8); b.color(WAISTCOAT); b.bar([0.03, 0.582, -0.01], [0.085, 0.55, -0.01], 0.006, 0.012, 4);
  for (const s of [1, -1]) {
    b.currentBone = s > 0 ? J.armL : J.armR; b.color(FUR); b.bar([s * 0.075, 0.33, 0], [s * 0.1, 0.22, 0.01], 0.027, 0.022, 6);
    b.currentBone = s > 0 ? J.handL : J.handR; b.bar([s * 0.1, 0.225, 0.01], [s * 0.105, 0.115, 0.02], 0.022, 0.018, 6); b.color(PALE); b.ball([s * 0.105, 0.1, 0.022], 0.024, 0.028, 0.02, 6, 4);
    b.currentBone = s > 0 ? J.legL : J.legR; b.color(FUR); b.bar([s * 0.05, 0.16, 0], [s * 0.06, 0.03, 0.01], 0.034, 0.022, 6); b.color(PALE); b.ball([s * 0.06, 0.018, 0.035], 0.024, 0.018, 0.045, 6, 4);
  }
  b.color(FUR);
  const t: V[] = [[0, 0.16, -0.06], [0, 0.17, -0.17], [0, 0.23, -0.26], [0, 0.33, -0.29], [0, 0.42, -0.25]], r = [0.022, 0.02, 0.018, 0.017, 0.02];
  for (let i = 0; i < 4; i++) { b.currentBone = J.tail0 + i; b.bar(t[i], t[i + 1], r[i], r[i + 1], 6, i === 3); }
  return b.build(true);
}

/** What he is at: riding on a shoulder, running, clinging to something that does not want him, or sitting where he was put. */
export const FIGS = { RIDE: 0, RUN: 1, CLING: 2, SIT: 3, LEAP: 4 } as const;
/** What he does when nobody has asked anything of him. Each for a couple of seconds, in an order that never settles. */
const IDLE = { LOOK: 0, SCRATCH: 1, EAT: 2, HAT: 3, POINT: 4, DOZE: 5 } as const;

/** Juno's left shoulder, from her feet. */
export const PERCH = new THREE.Vector3(0.3, 1.03, -0.02);

let shape: THREE.BufferGeometry | undefined;

export class FigsMesh {
  readonly group = new THREE.Group();
  readonly mesh: THREE.SkinnedMesh;
  /** Whatever he has taken is held here, between both hands. */
  readonly hold = new THREE.Group();
  private bones: THREE.Bone[];
  private now = new Float32Array(JOINTS.length * 3);
  private want = new Float32Array(JOINTS.length * 3);
  private doing: number = IDLE.LOOK; private left = 1; private seed = 7;
  private stride = 0; private crouch = 0;

  constructor(mat: THREE.Material) {
    this.bones = JOINTS.map(() => new THREE.Bone());
    JOINTS.forEach(([x, y, z, parent], i) => {
      const p = parent < 0 ? [0, 0, 0] : JOINTS[parent];
      this.bones[i].position.set(x - p[0], y - p[1], z - p[2]);
      if (parent >= 0) this.bones[parent].add(this.bones[i]);
    });
    this.mesh = new THREE.SkinnedMesh((shape ??= body()), mat);
    this.mesh.add(this.bones[0]);
    this.mesh.bind(new THREE.Skeleton(this.bones));
    this.mesh.castShadow = true;
    this.mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.28, 0), 0.6);
    this.hold.position.set(0, 0.1, 0.12); this.bones[J.chest].add(this.hold);
    this.group.add(this.mesh);
  }
  private next(): number { return (this.seed = (this.seed * 16807) % 2147483647) / 2147483647; }

  /** `speed` is how fast he goes, in metres a second; `look` which way to turn his head, from the way he faces; `load` whether he has something in his arms. */
  animate(act: number, t: number, speed: number, look: number, load: boolean, dt: number): void {
    const w = this.want.fill(0), set = (bone: number, x: number, y = 0, z = 0): void => { w[bone * 3] = x; w[bone * 3 + 1] = y; w[bone * 3 + 2] = z; };
    // The tail is never quite still.
    const wag = Math.sin(t * 2.3) * 0.2, curl = Math.sin(t * 1.1) * 0.15;
    set(J.tail0, 0.2, wag * 0.6); set(J.tail1, 0.25 + curl, wag); set(J.tail2, 0.35 + curl, wag); set(J.tail3, 0.5 + curl, wag * 1.3);
    let low = 0;
    if (act === FIGS.RUN || act === FIGS.LEAP) {
      this.stride += dt * (6 + speed * 1.9);
      // Both arms, then both legs, as they bound along.
      const s = Math.sin(this.stride), up = act === FIGS.LEAP ? 1 : 0;
      set(J.hips, 0.95 - up * 0.5 + s * 0.12); set(J.chest, 0.15 - s * 0.2); set(J.head, -0.95 + up * 0.3);
      if (load) { set(J.armL, -1.35, 0, -0.35); set(J.armR, -1.35, 0, 0.35); set(J.handL, -0.5); set(J.handR, -0.5); w[J.hips * 3] = 0.3; w[J.head * 3] = -0.3; }
      else { set(J.armL, -1.05 + s * 0.85 * (1 - up) - up * 1.5, 0, 0.12); set(J.armR, -1.05 + s * 0.7 * (1 - up) - up * 1.5, 0, -0.12); }
      set(J.legL, -0.75 - s * 0.85 + up * 1.2); set(J.legR, -0.75 - s * 0.7 + up * 1.2);
      set(J.tail0, 1.1 + s * 0.25); set(J.tail1, 0.1); set(J.tail2, -0.2 + curl); set(J.tail3, 0.3);
      low = load ? 0.02 : 0.045 - Math.max(0, s) * 0.05;
    } else if (act === FIGS.CLING) {
      // All four limbs round a face, being shaken, with a hand free now and then to drum on it.
      const shake = Math.sin(t * 17) * 0.16, drum = Math.max(0, Math.sin(t * 9));
      set(J.hips, 0.15, shake, shake * 0.8); set(J.head, 0.1, -shake * 1.5, Math.sin(t * 5) * 0.2);
      set(J.armL, -1.5 - drum * 0.9, 0, 0.5); set(J.armR, -1.5 - (1 - drum) * 0.7, 0, -0.5); set(J.handL, -0.7); set(J.handR, -0.7);
      set(J.legL, -1.45, 0, 0.75); set(J.legR, -1.45, 0, -0.75); set(J.tail0, 0.6, shake * 3); set(J.tail1, 0.4, shake * 3);
      low = 0.05;
    } else {
      if ((this.left -= dt) < 0) { this.doing = Math.floor(this.next() * 6); this.left = 1.4 + this.next() * 2.6; }
      const d = this.doing, k = Math.sin(t * 13);
      // Haunches down, hands on knees.
      set(J.hips, -0.12); set(J.chest, 0.2 + Math.sin(t * 2.6) * 0.03); set(J.legL, -1.35, 0, 0.5); set(J.legR, -1.35, 0, -0.5);
      set(J.armL, -0.65, 0, 0.1); set(J.armR, -0.65, 0, -0.1); set(J.handL, -0.35); set(J.handR, -0.35);
      set(J.head, 0, Math.sin(t * 0.9) * 0.5 + look, Math.sin(t * 1.7) * 0.08);
      if (load) { set(J.armL, -1.2, 0, -0.3); set(J.armR, -1.2, 0, 0.3); }
      else if (d === IDLE.SCRATCH) { set(J.armR, -2.5, 0, 0.5); set(J.handR, -0.9 + k * 0.45); w[J.head * 3 + 2] = -0.35; }
      else if (d === IDLE.EAT) { set(J.armL, -1.35, 0, -0.35); set(J.armR, -1.35, 0, 0.35); set(J.handL, -1.15 + k * 0.1); set(J.handR, -1.15 + k * 0.1); set(J.head, 0.2 + k * 0.05); }
      else if (d === IDLE.HAT) { const u = Math.max(0, Math.sin(this.left * 2.4)); set(J.armR, -1.2 - u * 1.8, 0, 0.35); set(J.handR, -0.6); w[J.head * 3] = u * 0.3; }
      else if (d === IDLE.POINT) { set(J.armL, -1.6, 0, 0.7); set(J.handL, -0.05); set(J.head, -0.05, 0.6); set(J.chest, 0.05, 0.25); low = -0.05; }
      else if (d === IDLE.DOZE && act === FIGS.RIDE) { set(J.head, 0.55 + Math.sin(t * 1.5) * 0.08, 0.3, 0.25); set(J.chest, 0.45); }
      low += 0.105;
    }
    const k = 1 - Math.exp(-dt * (act === FIGS.RIDE || act === FIGS.SIT ? 9 : 22));
    for (let i = 0; i < w.length; i++) this.now[i] += (w[i] - this.now[i]) * k;
    for (let i = 0; i < this.bones.length; i++) this.bones[i].rotation.set(this.now[i * 3], this.now[i * 3 + 1], this.now[i * 3 + 2]);
    this.crouch += (low - this.crouch) * k;
    this.bones[0].position.y = JOINTS[0][1] - this.crouch;
  }
}

/** One of the family, caught in the middle of a bound, for drawing a dozen at once with a single call. */
export function cousin(): THREE.BufferGeometry {
  const m = new FigsMesh(new THREE.MeshStandardMaterial());
  for (let i = 0; i < 40; i++) m.animate(FIGS.LEAP, i / 60, 4, 0, false, 1 / 60);
  m.group.updateMatrixWorld(true); m.mesh.skeleton.update();
  const g = new THREE.BufferGeometry(), from = m.mesh.geometry, at = from.getAttribute('position'), out = new Float32Array(at.count * 3), v = new THREE.Vector3();
  for (let i = 0; i < at.count; i++) { m.mesh.applyBoneTransform(i, v.fromBufferAttribute(at as THREE.BufferAttribute, i)); v.toArray(out, i * 3); }
  g.setAttribute('position', new THREE.BufferAttribute(out, 3)); g.setAttribute('color', from.getAttribute('color'));
  g.computeVertexNormals();
  return g;
}
