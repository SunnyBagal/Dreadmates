// @ts-ignore The tools stand outside the client, where the types of three do not reach.
import * as THREE from '../../client/node_modules/three/build/three.module.js';
import { Builder } from '../../client/src/scene/build.ts';
import { rng } from '../../shared/src/index.ts';
import * as models from '../../client/src/scene/models/index.ts';
import { FINGER, JOINTS, THUMB, bend, type Hold, type Pose } from '../../client/src/scene/models/grasp.ts';
import type { Sculpt } from './sculpt.ts';

type V = [number, number, number];
/**
 * How a right hand takes hold of something, in that thing's own space, where it points along +z with +y up and right is -x.
 * A left hand is the same, mirrored. The fingers close by themselves until they touch.
 */
export interface Spec {
  held: () => THREE.BufferGeometry; /** The part of it the fingers close on, without guards and triggers. */ feel?: (p: THREE.Vector3) => number;
  /** Where the middle of the grip is, the way the thumb end of the fist faces along it, and the way the fingers leave the wrist. */
  grip: V; axis: V; ahead: V;
  /** Where the grip crosses the hand: how far out from the bones of the palm, how far up toward the thumb, and how far before the wrist. */
  cross: V;
  /** How far each joint may bend before anything is met. */ most?: [number, number, number]; /** Fingers spread, first to last. */ spread?: [number, number, number, number];
  /** Fingers laid by hand instead: spread, knuckle, middle, last. */ laid?: Partial<Record<0 | 1 | 2 | 3, [number, number, number, number]>>;
  /** Where the end of the thumb lies from the middle of the grip: out of the palm, toward the thumb end, and ahead; and the way its nail faces. */ thumb: V; nail: V;
  /** The thumb laid by hand instead. */ lies?: [number, number, number, number, number]; /** Where the end of the first finger goes, for a trigger, in the thing's own space. */ trigger?: V;
  /** Not laid against anything. */ loose?: boolean;
}
const rod = (r: number, a: V, b: V) => (): THREE.BufferGeometry => { const q = new Builder(); q.color(0x8a5c30); q.bar(a, b, r, r, 14); return q.build(); };
const slab = (w: number, h: number, l: number, x: number, y: number, z: number) => (): THREE.BufferGeometry => { const q = new Builder(); q.color(0x8a5c30); q.boxAt(w, h, l, x, y, z, 0, 0.008); return q.build(); };
/** A round bar between two points, by its formula: there is no doubt which side of it one is on. */
const round = (r: number, a: V, b: V) => { const A = new THREE.Vector3(...a), D = new THREE.Vector3(...b).sub(A), l = D.lengthSq(), t = new THREE.Vector3(); return (p: THREE.Vector3): number => { const k = Math.min(1, Math.max(0, t.subVectors(p, A).dot(D) / l)); return t.addScaledVector(D, -k).length() - r; }; };
export const HOLDS = {
  // A cutlass sits slantwise, from the root of the first finger to the heel.
  hilt: { held: models.cutlass, feel: round(0.0178, [0, 0, -0.09], [0, 0, 0.09]), grip: [0, 0, -0.012], axis: [0, 0, 1], ahead: [0.3, -1, 0.3], cross: [0.031, 0, 0.066], thumb: [0.036, 0.01, 0.008], nail: [1, 0.35, 0.2] },
  pistol: { held: models.pistol, feel: round(0.0185, [0, -0.105, -0.0645], [0, 0.02, 0.003]), grip: [0, -0.024, -0.024], axis: [0, 0.88, 0.47], ahead: [0.5, -0.12, 0.86], cross: [0.031, 0.004, 0.064], trigger: [0.004, 0.001, 0.068], thumb: [0.027, 0.036, 0.022], nail: [1, 0.35, 0] },
  rifle: { held: models.rifle, feel: round(0.0235, [0, -0.034, -0.14], [0, 0.006, 0.03]), grip: [0, -0.008, -0.03], axis: [0, 0.5, 0.86], ahead: [0.5, -0.36, 0.79], cross: [0.036, 0.002, 0.066], trigger: [0.004, -0.006, 0.094], thumb: [0.03, 0.03, 0.022], nail: [1, 0.4, 0] },
  stock: { held: models.rifle, grip: [0, 0.052, 0.44], axis: [-0.25, 0, 0.97], ahead: [0.94, 0.1, 0.33], cross: [0.036, 0.0, 0.07], thumb: [0.006, 0.05, -0.026], nail: [0.1, 0.3, -1], lies: [-0.3, 0.05, 0.12, 0.16, 0] },
  rod: { held: models.ramrod, feel: round(0.0065, [0, 0, -0.2], [0, 0, 0.2]), grip: [0, 0, 0], axis: [0, 0, -1], ahead: [0.8, 0.2, 0.35], cross: [0.022, 0.0, 0.074], thumb: [0.028, 0.012, 0.012], nail: [1, 0.35, 0.2] },
  open: { held: rod(0.001, [9, 9, 9], [9, 9, 9.1]), grip: [0, 0, 0], axis: [0, 1, 0], ahead: [0, 0, 1], cross: [0, 0, 0.07], laid: { 0: [-0.03, 0.18, 0.24, 0.14], 1: [0, 0.22, 0.28, 0.16], 2: [0.02, 0.26, 0.3, 0.18], 3: [0.05, 0.3, 0.32, 0.2] }, thumb: [0.012, 0.062, 0.012], nail: [-0.2, 1, -0.2], loose: true, lies: [0.1, 0, 0.12, 0.15, 0] },
  bucket: { held: models.bucket, feel: round(0.0165, [-0.2, -0.0155, 0], [0.2, -0.0155, 0]), grip: [0, -0.0155, 0], axis: [1, 0, 0], ahead: [0.05, -0.1, 0.99], cross: [0.031, 0.0, 0.07], thumb: [0.036, 0.01, 0.008], nail: [1, 0.35, 0.2] },
  // The rim of a ship's wheel, as good as straight for the width of a hand.
  rim: { held: rod(0.035, [0, -0.16, 0], [0, 0.16, 0]), feel: round(0.0345, [0, -0.3, 0], [0, 0.3, 0]), grip: [0, 0, 0], axis: [0, 1, 0], ahead: [0.42, 0.22, 0.9], cross: [0.046, 0.0, 0.07], thumb: [0.05, 0.03, 0.0], nail: [1, 0.35, 0.2] },
  // A handle, a rail, a rope: anything round and as thick as a broomstick.
  wheel: { held: rod(0.022, [0, -0.16, 0], [0, 0.16, 0]), feel: round(0.022, [0, -0.3, 0], [0, 0.3, 0]), grip: [0, 0, 0], axis: [0, 1, 0], ahead: [0.35, 0.18, 0.93], cross: [0.033, 0.0, 0.07], thumb: [0.036, 0.012, 0.008], nail: [1, 0.35, 0.2] },
  // Flat against the side of a chest, fingers spread along it.
  loot: { held: slab(0.3, 0.4, 0.5, 0.15, 0.2, 0), feel: (p: THREE.Vector3) => -p.x, grip: [0, 0.08, 0], axis: [0, 0.95, 0.35], ahead: [0.06, -0.35, 0.93], cross: [0.021, 0.0, 0.07], laid: { 0: [-0.12, -0.04, 0.1, 0.06], 1: [-0.02, -0.02, 0.12, 0.06], 2: [0.08, 0, 0.12, 0.08], 3: [0.2, 0.04, 0.1, 0.1] }, thumb: [-0.011, 0.075, -0.005], nail: [-1, 0.3, 0], lies: [-0.12, 0.05, 0.05, 0.08, 0] },
  // An orange on its way to the mouth.
  fruit: { held: () => { const q = new Builder(); q.color(0xffa62b); q.ball([0, 0, 0], 0.075, 0.07, 0.075, 16, 12); return q.build(); }, feel: (p: THREE.Vector3) => p.length() - 0.0725, grip: [0, 0, 0], axis: [0.25, 0.85, 0.3], ahead: [0.35, -0.15, 0.9], cross: [0.09, 0.004, 0.092], spread: [-0.16, -0.02, 0.1, 0.24], thumb: [0.055, 0.07, -0.02], nail: [0.5, 0.8, 0] },
} satisfies Record<Hold, Spec>;

/** Distance from points to a thing, below 0 inside it. */
export function solid(g: THREE.BufferGeometry): (p: THREE.Vector3, near: number) => number {
  const pos = g.getAttribute('position'), ix = g.index, n = ix ? ix.count : pos.count, T: THREE.Triangle[] = [], box: THREE.Box3[] = [];
  for (let i = 0; i < n; i += 3) { const at = (k: number): THREE.Vector3 => new THREE.Vector3().fromBufferAttribute(pos, ix ? ix.getX(i + k) : i + k), t = new THREE.Triangle(at(0), at(1), at(2)); T.push(t); box.push(new THREE.Box3().setFromPoints([t.a, t.b, t.c])); }
  const nor = T.map((t) => t.getNormal(new THREE.Vector3())), c = new THREE.Vector3(), d = new THREE.Vector3();
  return (p, near) => {
    let best = near, sign = 1, face = -1;
    for (let i = 0; i < T.length; i++) { if (box[i].distanceToPoint(p) > best + 1e-7) continue; T[i].closestPointToPoint(p, c); const l = c.distanceTo(p); if (l < best - 1e-7) { best = l; face = d.subVectors(p, c).dot(nor[i]) / (l || 1); sign = face < 0 ? -1 : 1; } else if (Math.abs(l - best) < 1e-6) { const f = d.subVectors(p, c).dot(nor[i]) / (l || 1); if (Math.abs(f) > Math.abs(face)) { face = f; sign = f < 0 ? -1 : 1; } } }
    return best * sign;
  };
}
/** The lowest cost to be found near a first guess. The same every time. */
function search(cost: (t: number[]) => number, from: number[]): number[] {
  let best = [...from], low = cost(best); const dice = rng(7);
  for (let k = 0; k < 6000; k++) { const wide = 0.7 * (1 - k / 6000) ** 2 + 0.004, t = best.map((q) => (dice() < 0.5 ? q + (dice() - 0.5) * wide : q)), c = cost(t); if (c < low) { low = c; best = t; } }
  return best;
}
const v = new THREE.Vector3(), u = new THREE.Vector3(), a = new THREE.Vector3();
export function solve(s: Sculpt, h: Spec): Pose {
  // The hand's own frame at rest: +z ahead, +y to the thumb, +x out of the palm.
  const z = new THREE.Vector3(...h.ahead).normalize(), y = new THREE.Vector3(...h.axis).normalize(); y.addScaledVector(z, -y.dot(z)).normalize();
  const x = new THREE.Vector3().crossVectors(y, z), R = new THREE.Matrix4().makeBasis(x, y, z), e = new THREE.Euler().setFromRotationMatrix(R, 'YXZ'), at = new THREE.Vector3(...h.cross).applyMatrix4(R).negate().add(new THREE.Vector3(...h.grip));
  const most = h.most ?? [1.55, 1.85, 1.2], pose: Pose = { at: at.toArray() as V, turn: [e.x, e.y, e.z], fingers: [0, 1, 2, 3].map((k) => [h.spread?.[k] ?? [-0.02, 0, 0.03, 0.07][k], 0, 0, 0]), thumb: [0, 0, 0.2, 0.2, 0] };
  const thing = h.feel ?? solid(h.held()), back = s.rest.map((m) => m.clone().invert());
  /** How deep some bones' skin is in the thing. */
  const depth = (js: readonly number[]): number => {
    const now = bend(s.rest, pose), by = now.map((m, j) => m.clone().multiply(back[j])); let low = 9;
    for (let i = 0; i < s.n; i += 2) { let own = 0; for (const j of js) own += s.w[i * JOINTS + j]; if (own < 0.55) continue; u.set(0, 0, 0); a.fromArray(s.pos, i * 3); for (let j = 0; j < JOINTS; j++) { const w = s.w[i * JOINTS + j]; if (w > 0) u.addScaledVector(v.copy(a).applyMatrix4(by[j]), w); } low = Math.min(low, thing(u, 0.012)); }
    return low;
  };
  const close = (js: readonly number[], set: (n: number) => void, top: number, from = 0): void => { let lo = from, d = 0; set(from); const deep = Math.min(-0.0008, depth(js) - 0.0009); for (let n = from; n <= top + 1e-6; n += 0.07) { set(n); d = depth(js); if (d < deep) { let hi = n; for (let k = 0; k < 5; k++) { const m = (lo + hi) / 2; set(m); if (depth(js) < deep) hi = m; else lo = m; } set(lo); return; } lo = n; } set(top); };
  // First the palm is laid against it, neither off it nor in it.
  if (!h.loose) { const out = x.clone(), from = at.clone(), set = (n: number): void => { pose.at = from.clone().addScaledVector(out, -n).toArray() as V; }; let lo = -0.012, hi = 0.05; for (let k = 0; k < 9; k++) { const m = (lo + hi) / 2; set(m); if (depth([5, 10, 15, 20]) < -0.002) lo = m; else hi = m; } set(hi); }
  FINGER.forEach((f, k) => {
    const own = h.laid?.[k as 0]; if (own) { pose.fingers[k] = [...own]; return; }
    const q = pose.fingers[k]; q[2] = 0.35; q[3] = 0.2;
    close([f[0]], (n) => { q[1] = n; }, most[0], -0.35); q[2] = 0;
    close([f[1]], (n) => { q[2] = n; q[3] = n * 0.35; }, most[1]);
    close([f[2], f[3]], (n) => { q[3] = n; }, most[2]);
  });
  if (h.trigger) {
    const goal = new THREE.Vector3(...h.trigger), spot = new THREE.Vector3(), f = FINGER[0];
    pose.fingers[0] = search((t) => {
      pose.fingers[0] = t as Pose['fingers'][0]; const now = bend(s.rest, pose); let c = spot.setFromMatrixPosition(now[f[3]]).distanceToSquared(goal) * 2e4 + (t[2] - 0.7) ** 2 * 0.02 + (t[3] - t[2] * 0.6) ** 2 * 0.05;
      c += Math.max(0, Math.abs(t[0]) - 0.3) * 9 + Math.max(0, -0.1 - t[1], t[1] - 1.5) * 9 + Math.max(0, 0.05 - t[2], t[2] - 1.8) * 9 + Math.max(0, 0.02 - t[3], t[3] - 1.1) * 9;
      for (let o = 0; o < 3; o++) for (let k = 1; k < 4; k++) { u.setFromMatrixPosition(now[f[o]]).lerp(spot.setFromMatrixPosition(now[f[o + 1]]), k / 4); c += Math.max(0, 0.0105 - thing(u, 0.03)) * 500; }
      return c;
    }, [0.1, 0.5, 0.7, 0.4]) as Pose['fingers'][0];
  }
  // The thumb reaches for its place, and neither the grip nor the fingers let it through.
  const goal = new THREE.Vector3(...h.thumb).applyMatrix4(R).add(new THREE.Vector3(...h.grip)), nail = new THREE.Vector3(...h.nail).applyMatrix4(R).normalize(), at2 = (m: THREE.Matrix4): THREE.Vector3 => new THREE.Vector3().setFromMatrixPosition(m);
  const still = bend(s.rest, pose), bones = FINGER.flatMap((f, k) => [0, 1, 2].map((o) => [at2(still[f[o]]), at2(still[f[o + 1]]), [0.0118, 0.0122, 0.0115, 0.0102][k]] as const)), lineTo = new THREE.Line3(), near = new THREE.Vector3();
  const LOW = [-0.9, -0.7, -0.25, -0.35, -0.7], HIGH = [0.9, 1.1, 1.0, 1.2, 0.7], REST = [0.1, 0.25, 0.25, 0.3, 0];
  const cost = (t: number[]): number => {
    pose.thumb = t as Pose['thumb']; const now = bend(s.rest, pose), P = THUMB.map((j) => at2(now[j])); let c = P[3].distanceToSquared(goal) * 9e3 + (1 - v.set(0, 1, 0).transformDirection(now[3]).dot(nail)) * 0.12;
    t.forEach((q, i) => { c += (q - REST[i]) ** 2 * 0.03 + Math.max(0, LOW[i] - q, q - HIGH[i]) * 20; });
    for (let o = 0; o < 3; o++) for (let k = o ? 0 : 3; k <= 4; k++) { u.lerpVectors(P[o], P[o + 1], k / 4); const r = [0.0135, 0.0125, 0.0115][o]; if (!h.loose) c += Math.max(0, r - 0.001 - thing(u, 0.03)) * 900; for (const [p, q, w] of bones) { lineTo.set(p, q).closestPointToPoint(u, true, near); c += Math.max(0, r + w - 0.0025 - near.distanceTo(u)) * 700; } }
    return c;
  };
  if (h.lies) pose.thumb = [...h.lies]; else pose.thumb = search(cost, REST) as Pose['thumb'];
  return pose;
}
