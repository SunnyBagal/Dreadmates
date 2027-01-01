import * as THREE from 'three';

/** The joints of a hand: wrist, four for the thumb, five for each finger, and the forearm. Each hangs from the one given here. */
export const PARENT = [-1, 0, 1, 2, 3, 0, 5, 6, 7, 8, 0, 10, 11, 12, 13, 0, 15, 16, 17, 18, 0, 20, 21, 22, 23, 0] as const;
export const ARM = 25, JOINTS = 26;
/** Behind the hand's own joints, for the sleeve: the elbow, which turns half as far as the arm bends, and the upper arm. Both bones are as long as a man's. */
export const ELBOW = 26, HIGH = 27, FORE = 0.27, UPPER = 0.31;
/** A finger's joints from the knuckle on: index, middle, ring, little. */
export const FINGER = [[6, 7, 8, 9], [11, 12, 13, 14], [16, 17, 18, 19], [21, 22, 23, 24]] as const, THUMB = [1, 2, 3, 4] as const;
export type Hold = 'hilt' | 'pistol' | 'rifle' | 'stock' | 'rod' | 'open' | 'bucket' | 'wheel' | 'rim' | 'loot' | 'fruit';
/**
 * How a right hand lies on a thing, in that thing's own space, where it points along +z with +y up and right is -x. `at` is the wrist and
 * `turn` how the hand is turned. Fingers: spread, then the bend at the knuckle, the middle joint and the last, in radians. Thumb: the
 * bend and swing of its root, its two bends, and the twist of the root.
 */
export interface Pose { at: [number, number, number]; turn: [number, number, number]; fingers: [number, number, number, number][]; thumb: [number, number, number, number, number] }
/** A pose worked out for the joints: where the wrist goes, and how each joint is turned from the one before it. */
export interface Lay { at: THREE.Vector3; turn: THREE.Quaternion; joints: THREE.Quaternion[] }

const e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3(), m = new THREE.Matrix4();
/** Each joint's place in the one before it, with the hand at rest. */
export function hang(rest: readonly THREE.Matrix4[]): { at: THREE.Vector3; turn: THREE.Quaternion }[] {
  return rest.map((r, j) => { const at = new THREE.Vector3(), turn = new THREE.Quaternion(); (PARENT[j] < 0 ? m.copy(r).setPosition(0, 0, 0) : m.copy(rest[PARENT[j]]).invert().multiply(r)).decompose(at, turn, s); return { at, turn }; });
}
export function lay(rest: readonly THREE.Matrix4[], pose: Pose): Lay {
  const by = hang(rest), q = new THREE.Quaternion(), at = new THREE.Vector3(...pose.at), turn = new THREE.Quaternion().setFromEuler(e.set(...pose.turn, 'YXZ')).multiply(by[0].turn);
  const joints = by.map((b, j) => {
    e.set(0, 0, 0, 'YXZ');
    FINGER.forEach((f, k) => { const o = (f as readonly number[]).indexOf(j); if (o >= 0 && o < 3) e.set(-pose.fingers[k][o + 1], o ? 0 : pose.fingers[k][0], 0, 'YXZ'); });
    const t = pose.thumb; if (j === 1) e.set(-t[0], t[1], t[4], 'YXZ'); if (j === 2) e.set(-t[2], 0, 0, 'YXZ'); if (j === 3) e.set(-t[3], 0, 0, 'YXZ');
    return b.turn.clone().multiply(q.setFromEuler(e));
  });
  return { at, turn, joints };
}
/** Every joint's place in the thing's space. */
export function bend(rest: readonly THREE.Matrix4[], pose: Pose): THREE.Matrix4[] {
  const l = lay(rest, pose), by = hang(rest), out: THREE.Matrix4[] = [];
  for (let j = 0; j < rest.length; j++) out.push(j ? out[PARENT[j]].clone().multiply(new THREE.Matrix4().compose(by[j].at, l.joints[j], v.set(1, 1, 1))) : new THREE.Matrix4().compose(l.at, l.turn, v.set(1, 1, 1)));
  return out;
}

/** The hand as `tools/hands/bake.ts` leaves it: its shape at rest, its paint as a multiple of the skin's colour, four joints a corner, every hold, and how much light reaches each corner in each hold. */
export interface Hand { n: number; /** Corners from here on are nails. */ nails: number; index: Uint16Array; pos: Float32Array; nor: Float32Array; col: Float32Array; joint: Uint8Array; weight: Uint8Array; rest: THREE.Matrix4[]; holds: Record<Hold, { pose: Pose; light: Uint8Array }> }
interface Head { n: number; tris: number; nails: number; scale: number; rest: number[][]; holds: [Hold, Pose][] }
const PAINT = 1.4;

/** One file: the length of a line of words, that line, and then the numbers. */
export function pack(h: Hand): Uint8Array {
  let most = 0; for (const p of h.pos) most = Math.max(most, Math.abs(p));
  const head: Head = { n: h.n, tris: h.index.length, nails: h.nails, scale: most / 32767, rest: h.rest.map((r) => r.elements.map((q) => Number(q.toFixed(6)))), holds: (Object.keys(h.holds) as Hold[]).map((k) => [k, h.holds[k].pose]) };
  let words = JSON.stringify(head); while ((words.length + 4) % 4) words += ' ';
  const parts = [new TextEncoder().encode(words), new Uint8Array(Uint16Array.from(h.index).buffer), new Uint8Array(Int16Array.from(h.pos, (p) => Math.round(p / head.scale)).buffer), new Uint8Array(Int8Array.from(h.nor, (q) => Math.round(q * 127)).buffer), Uint8Array.from(h.col, (c) => Math.min(255, Math.round(c / PAINT * 255))), h.joint, h.weight, ...head.holds.map(([k]) => h.holds[k].light)];
  const out = new Uint8Array(4 + parts.reduce((a, p) => a + p.length, 0)); new DataView(out.buffer).setUint32(0, words.length, true);
  let at = 4; for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}
export function unpack(file: ArrayBuffer): Hand {
  const long = new DataView(file).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, long))) as Head, n = h.n; let at = 4 + long;
  const take = <T>(kind: new (b: ArrayBuffer) => T, bytes: number): T => { const o = new kind(file.slice(at, at + bytes)); at += bytes; return o; };
  const index = take(Uint16Array, h.tris * 2), pos = Float32Array.from(take(Int16Array, n * 6), (p) => p * h.scale), nor = Float32Array.from(take(Int8Array, n * 3), (q) => q / 127), col = Float32Array.from(take(Uint8Array, n * 3), (c) => c / 255 * PAINT);
  return { n, nails: h.nails, index, pos, nor, col, joint: take(Uint8Array, n * 4), weight: take(Uint8Array, n * 4), rest: h.rest.map((r) => new THREE.Matrix4().fromArray(r)), holds: Object.fromEntries(h.holds.map(([k, pose]) => [k, { pose, light: take(Uint8Array, n) }])) as Hand['holds'] };
}
