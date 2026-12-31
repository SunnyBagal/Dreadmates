import type { Builder, V } from '../build.ts';
import { depthOf, flesh, type Limb } from './flesh.ts';

/** Each finger from the first to the little one: height of the knuckle, how far forward it stands, thickness, and how far round the tip gets. */
const FINGERS = [
  { y: 0.0345, z: 0.013, r: 0.0117, round: 0 }, { y: 0.0118, z: 0.016, r: 0.0122, round: -0.14 },
  { y: -0.0112, z: 0.012, r: 0.0116, round: -0.1 }, { y: -0.0325, z: 0.004, r: 0.0101, round: 0.12 },
] as const;

/** The bones of a hand closed on a rod of 8 mm: the palm first and the thumb last. */
function bones(): Limb[] {
  const R = 0.008, palm: Limb = { bones: [], melt: 0.013, join: 0.001 }, limbs: Limb[] = [palm], thumb: V[] = [[0.017, 0.034, -0.038], [0.033, 0.036, -0.01], [0.034, 0.022, 0.011]];
  // The wrist is wider than it is thick, and goes on into the cuff.
  for (const y of [0.0095, -0.0095]) palm.bones.push({ a: [-0.012, y, -0.168], b: [-0.013, y * 1.15, -0.1], r0: 0.0235, r1: 0.021 });
  const knuckles = FINGERS.map((f): V => [-R - f.r * 1.22, f.y, f.z + (R - 0.0165) * 0.4]);
  FINGERS.forEach((f, i) => palm.bones.push({ a: [-0.014, f.y * 0.62, -0.096], b: knuckles[i], r0: 0.0135, r1: f.r * 1.1 }));
  // The heel of the hand under the little finger, the ball of the thumb, and the web between thumb and first finger, which the grip sits down into.
  palm.bones.push({ a: [-0.004, -0.017, -0.088], b: [-0.004, -0.028, -R - 0.016], r0: 0.0135, r1: 0.0125 }, { a: [-0.004, 0.012, -0.09], b: thumb[0], r0: 0.0155, r1: 0.0142 }, { a: [-R - 0.006, 0.031, -0.02], b: [0.012, 0.03, -R - 0.022], r0: 0.0115, r1: 0.012 });
  FINGERS.forEach((f, i) => {
    const k = knuckles[i], out = R + f.r * 0.86, turn = (g: number, far: number, drop: number): V => [Math.cos(g) * far, k[1] - drop, Math.sin(g) * far];
    const path: V[] = [turn(1.2, out * 1.13, 0.001), turn(0.12, out * 1.07, 0.002), turn(-0.72 + f.round, out * 0.98, 0.002)];
    // A finger is thickest at its joints and tapers to the tip.
    limbs.push({ bones: [{ a: k, b: path[0], r0: f.r * 1.04, r1: f.r }, { a: path[0], b: path[1], r0: f.r * 1.02, r1: f.r * 0.92 }, { a: path[1], b: path[2], r0: f.r * 0.94, r1: f.r * 0.82 }], melt: 0.004, join: i ? 0.0052 : 0.007 });
  });
  limbs.push({ bones: [{ a: thumb[0], b: thumb[1], r0: 0.0142, r1: 0.0126 }, { a: thumb[1], b: thumb[2], r0: 0.0132, r1: 0.0108 }], melt: 0.004, join: 0.006 });
  return limbs;
}

type Quad = Parameters<Builder['quad']>;
const mitts = new Map<number, Quad[]>();
/**
 * A hand for a body seen from outside: larger than life, in few faces, and hanging. The arm comes down from above, the thumb is to
 * the front, and the palm faces the leg. `side` is 1 for the left, `at` is the middle of the grip, and a larger `cell` makes fewer faces.
 */
export function mitt(b: Builder, side: 1 | -1, at: V, size = 1.3, cell = 0.0098): void {
  const key = side * (size + cell * 100); let q = mitts.get(key);
  if (!q) {
    const put = ([x, y, z]: V): V => [at[0] - side * x * size, at[1] - z * size, at[2] + y * size];
    const limbs = bones().map((l): Limb => ({ bones: l.bones.map((c) => ({ a: put([c.a[0], c.a[1], Math.max(c.a[2], -0.1)]), b: put(c.b), r0: c.r0 * size, r1: c.r1 * size })), melt: l.melt * size, join: l.join * size }));
    const laid: Quad[] = [];
    flesh({ quad: (...a) => { laid.push(a); } }, limbs, depthOf(limbs), cell);
    mitts.set(key, (q = laid));
  }
  for (const a of q) b.quad(...a);
}
