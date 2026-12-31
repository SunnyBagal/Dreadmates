import * as THREE from 'three';
import type { Builder, V } from '../build.ts';
import { depthOf, flesh, nail, type Limb } from './flesh.ts';
import { Parts, lathe } from './shape.ts';

/**
 * Hands for first person: right ones, so flip x for the left. The palm closes round the y axis with the thumb on top, the middle of
 * the grip is the origin, the back of the hand faces -x, and the arm runs back along -z to -0.55. `cuff` is the sleeve colour.
 */
export type Hold = 'hilt' | 'pistol' | 'rifle' | 'stock' | 'rod' | 'open';
export const SKIN = 0xd99a6c;
const made = new Map<Hold, { g: THREE.BufferGeometry; skin: number }>(), NAIL = new THREE.Color(0xffe3d2), tone = new THREE.Color();
/** A hand's shape in white, and how many of its corners are skin. It takes long to work out, so a worker makes them before they are wanted and lends them here. */
export function shapeOf(hold: Hold): { g: THREE.BufferGeometry; skin: number } {
  let m = made.get(hold);
  if (!m) { const p = new Parts(), skin = hand(p, hold); made.set(hold, (m = { g: p.build(), skin })); }
  return m;
}
export function lend(hold: Hold, g: THREE.BufferGeometry, skin: number): void { if (!made.has(hold)) made.set(hold, { g, skin }); }
/** The hand alone. Its shape is worked out once for each hold, and each skin only paints it again. */
export function fist(hold: Hold = 'hilt', skin = SKIN): THREE.BufferGeometry {
  const m = shapeOf(hold), g = new THREE.BufferGeometry(), light = m.g.getAttribute('color').array, c = new Float32Array(light.length);
  for (const k of ['position', 'normal', 'uv', 'shine']) g.setAttribute(k, m.g.getAttribute(k));
  tone.setHex(skin);
  for (let i = 0; i < c.length; i += 3) { if (i === m.skin * 3) tone.lerp(NAIL, 0.42); c[i] = light[i] * tone.r; c[i + 1] = light[i + 1] * tone.g; c[i + 2] = light[i + 2] * tone.b; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.boundingSphere = m.g.boundingSphere;
  return g;
}
export const sleeve = (cuff: number, long = 0.55): THREE.BufferGeometry => { const p = new Parts(); arm(p, cuff, long); return p.build(); };
/** Where hand and sleeve meet when they are apart, inside the cuff. */
export const WRIST = { x: -0.012, z: -0.17 } as const;

/** Every way a hand may close. */
export const holds = (): Hold[] => Object.keys(HOLDS) as Hold[];
/** How thick the thing in the hand is, as a radius, and how each finger lies when it is not simply wrapped round it. */
const HOLDS: Record<Hold, { r: number; /** How far forward the thing slants through the fist, metres for each metre up. */ lean?: number; /** How far round the fingers get, in radians, and how much they give up of it. */ short?: number; index?: V[]; thumb: V[] }> = {
  // Closed tight, the thumb locked down over the first two fingers.
  hilt: { r: 0.0165, lean: 0.5, thumb: [[0.018, 0.036, -0.032], [0.036, 0.043, -0.002], [0.042, 0.029, 0.022]] },
  // The first finger reaches forward to the trigger, and the thumb lies along the stock.
  pistol: { r: 0.0175, index: [[-0.034, 0.045, 0.046], [-0.028, 0.0535, 0.067], [-0.0135, 0.0575, 0.075]], thumb: [[0.018, 0.042, -0.04], [0.0325, 0.049, -0.008], [0.0315, 0.047, 0.02]] },
  rifle: { r: 0.021, lean: 0.62, index: [[-0.041, 0.045, 0.053], [-0.034, 0.053, 0.067], [-0.022, 0.0575, 0.069]], thumb: [[0.018, 0.038, -0.028], [0.033, 0.052, 0.003], [0.035, 0.055, 0.03]] },
  // Under a gun's fore-end: the palm carries it, the fingers come up the far side, and the thumb lies along the near one.
  stock: { r: 0.021, short: 0.95, thumb: [[0.004, 0.038, -0.044], [0.014, 0.06, -0.037], [0.019, 0.083, -0.03]] },
  // Closed right down on something thin.
  rod: { r: 0.008, thumb: [[0.017, 0.034, -0.038], [0.033, 0.036, -0.01], [0.034, 0.022, 0.011]] },
  // Flat, for pushing water.
  open: { r: 0.02, thumb: [[0.012, 0.052, -0.045], [0.018, 0.071, -0.018], [0.018, 0.08, 0.008]] },
};
/** Each finger from the first to the little one: height of the knuckle, how far forward it stands, thickness, and how far round the tip gets. */
const FINGERS = [
  { y: 0.0345, z: 0.013, r: 0.0117, round: 0 }, { y: 0.0118, z: 0.016, r: 0.0122, round: -0.14 },
  { y: -0.0112, z: 0.012, r: 0.0116, round: -0.1 }, { y: -0.0325, z: 0.004, r: 0.0101, round: 0.12 },
] as const;

/** The bones of a hand closed on something. The thumb is the last of them, and the palm the first. */
function bones(hold: Hold): Limb[] {
  const h = HOLDS[hold], palm: Limb = { bones: [], melt: 0.013, join: 0.001 }, limbs: Limb[] = [palm], flat = hold === 'open', lean = h.lean ?? 0, short = h.short ?? 0;
  // The wrist is wider than it is thick, and goes on into the cuff.
  for (const y of [0.0095, -0.0095]) palm.bones.push({ a: [-0.012, y, -0.168], b: [-0.013, y * 1.15, -0.1], r0: 0.0235, r1: 0.021 });
  const knuckles = FINGERS.map((f): V => [flat ? -0.024 : -h.r - f.r * 1.22, f.y, f.z + (flat ? 0 : (h.r - 0.0165) * 0.4 + lean * f.y)]);
  FINGERS.forEach((f, i) => palm.bones.push({ a: [-0.014, f.y * 0.62, -0.096], b: knuckles[i], r0: 0.0135, r1: f.r * 1.1 }));
  // The heel of the hand under the little finger, and the ball of the thumb.
  palm.bones.push({ a: [-0.004, -0.017, -0.088], b: [flat ? -0.012 : -0.004, -0.028, -h.r - 0.016 - lean * 0.02], r0: 0.0135, r1: 0.0125 });
  palm.bones.push({ a: [-0.004, 0.012, -0.09], b: h.thumb[0], r0: 0.0155, r1: 0.0142 });
  // The web between thumb and first finger, which the grip sits down into.
  if (!flat) palm.bones.push({ a: [-h.r - 0.006, 0.031, -0.02 + lean * 0.02], b: [0.012, 0.03, -h.r - 0.022 + lean * 0.02], r0: 0.0115, r1: 0.012 });
  // Where the grip slants away forward, the web follows it up, or there is a hole behind it that a finger would go through.
  if (lean) for (const y of [0.022, 0.033]) palm.bones.push({ a: [-h.r - 0.004, y, lean * y - 0.012], b: [0.012, y, lean * y - h.r - 0.0105], r0: 0.0115, r1: 0.012 });
  FINGERS.forEach((f, i) => {
    const k = knuckles[i], out = h.r + f.r * 0.86, turn = (g: number, far: number, drop: number): V => [Math.cos(g) * far, k[1] - drop, Math.sin(g) * far * (1 + lean * 0.3) + lean * f.y];
    const path: V[] = i === 0 && h.index ? h.index
      : flat ? [[-0.0225, f.y * 1.08, k[2] + 0.041], [-0.0155, f.y * 1.1, k[2] + 0.066], [-0.0055, f.y * 1.08, k[2] + 0.083]].map(([x, y, z]): V => [x, y, i === 3 ? z - 0.012 : z])
      : [turn(1.2 + short * 0.2, out * 1.13, 0.001), turn(0.12 + short * 0.8, out * 1.07, 0.002), turn(-0.72 + f.round + short, out * 0.98, 0.002)];
    // A finger is thickest at its joints and tapers to the tip.
    limbs.push({ bones: [{ a: k, b: path[0], r0: f.r * 1.04, r1: f.r }, { a: path[0], b: path[1], r0: f.r * 1.02, r1: f.r * 0.92 }, { a: path[1], b: path[2], r0: f.r * 0.94, r1: f.r * 0.82 }], melt: 0.004, join: i ? 0.0052 : 0.007 });
  });
  limbs.push({ bones: [{ a: h.thumb[0], b: h.thumb[1], r0: 0.0142, r1: 0.0126 }, { a: h.thumb[1], b: h.thumb[2], r0: 0.0132, r1: 0.0108 }], melt: 0.004, join: 0.006 });
  return limbs;
}

/** Paints in white, to be coloured later, and gives how many corners are skin. The rest are nails. */
function hand(p: Parts, hold: Hold): number {
  const limbs = bones(hold), flat = hold === 'open';
  const skinAt = depthOf(limbs);
  p.plain.color(0xffffff); flesh(p.plain, limbs, skinAt, 0.005);
  // Nails: on the outside of the bend of a finger, and on the thumb away from what it presses on.
  const count = p.plain.corners;
  for (const l of limbs.slice(1)) {
    const thumb = l === limbs[5], [was, last] = l.bones.slice(-2), way = (c: { a: V; b: V }): V => [c.b[0] - c.a[0], c.b[1] - c.a[1], c.b[2] - c.a[2]];
    nail(p.plain, skinAt, last.b, way(last), thumb ? (flat ? [-1, 0.5, 0] : [1, 0.5, 0.1]) : way(was), last.r1);
  }
  return count;
}
type Quad = Parameters<Builder['quad']>;
const mitts = new Map<number, Quad[]>();
/**
 * The same hand for a body seen from outside: larger, in fewer faces, and hanging. The arm comes down from above, the thumb is to
 * the front, and the palm faces the leg. `side` is 1 for the left, `at` is the middle of the grip.
 */
export function mitt(b: Builder, side: 1 | -1, at: V, size = 1.3): void {
  let q = mitts.get(side);
  if (!q) {
    const put = ([x, y, z]: V): V => [at[0] - side * x * size, at[1] - z * size, at[2] + y * size];
    const limbs = bones('rod').map((l): Limb => ({ bones: l.bones.map((c) => ({ a: put([c.a[0], c.a[1], Math.max(c.a[2], -0.1)]), b: put(c.b), r0: c.r0 * size, r1: c.r1 * size })), melt: l.melt * size, join: l.join * size }));
    const laid: Quad[] = [];
    flesh({ quad: (...a) => { laid.push(a); } }, limbs, depthOf(limbs), 0.0098);
    mitts.set(side, (q = laid));
  }
  for (const a of q) b.quad(...a);
}

function arm(p: Parts, cuff: number, long: number): void {
  const b = p.plain;
  // Turned-back cuff, its hollow end in shadow, and a sleeve with a few folds.
  const at: V = [-0.012, 0, 0], arm: V = [0, 0, -1];
  b.color(0x20160f); lathe(b, at, arm, [[0.158, 0.05], [0.19, 0.001]].reverse() as [number, number][], 11);
  b.color(cuff, 1.22); lathe(b, at, arm, [[0.158, 0.05], [0.152, 0.057], [0.165, 0.061], [0.225, 0.064], [0.238, 0.0615], [0.236, 0.053]], 11, [0.9, 1.3, 1, 1, 0.6]);
  b.color(cuff); lathe(b, at, arm, [[0.23, 0.052], [0.27, 0.058], [0.295, 0.053], [0.345, 0.061], [0.375, 0.056], [0.45, 0.066], [long, 0.07], [long, 0]], 11, [0.95, 0.8, 1.05, 0.8, 1.02, 0.96, 0.4], 0.5);
  // Two brass buttons on the outside of the cuff.
  p.metal.color(0xd9a441);
  for (const y of [0.018, -0.018]) p.metal.ball([-0.0735, y, -0.195], 0.005, 0.0095, 0.0095, 7, 4);
}
