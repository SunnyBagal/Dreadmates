import type * as THREE from 'three';
import { Builder } from '../build.ts';

/**
 * Things to hold, carry and put on shelves. Each gives one geometry with colours in its corners, in metres.
 * These are plain boxes of the right size for now. The names, sizes and origins are settled: only the insides change.
 * Held things point along +z with +y up, and their origin is where the hand grips.
 */
const box = (w: number, h: number, l: number, y: number, z: number, hex: number): THREE.BufferGeometry => { const b = new Builder(); b.color(hex); b.boxAt(w, h, l, 0, y, z); return b.build(); };

/** Cutlass, 0.85 m from pommel to tip. */
export const cutlass = (): THREE.BufferGeometry => box(0.04, 0.06, 0.85, 0, 0.35, 0xb9c2c9);
/** Flintlock pistol, 0.4 m. The muzzle is at z = 0.32, y = 0.06. */
export const pistol = (): THREE.BufferGeometry => box(0.05, 0.08, 0.4, 0.04, 0.12, 0x6b4226);
/** Flintlock rifle, 1.35 m. The muzzle is at z = 0.95, y = 0.07. */
export const rifle = (): THREE.BufferGeometry => box(0.06, 0.09, 1.35, 0.04, 0.28, 0x6b4226);
/** A chunky forearm and closed hand, for first person. The grip is the origin and the arm runs back along -z. `cuff` is the sleeve colour. */
export const forearm = (cuff: number): THREE.BufferGeometry => box(0.12, 0.12, 0.6, 0, -0.25, cuff);
/** A barrel of goods, 0.62 across and 0.8 tall, standing on y = 0. */
export const barrel = (): THREE.BufferGeometry => box(0.6, 0.8, 0.6, 0.4, 0, 0x8a5a34);
/** The same size, but nobody should mistake it: red bands, a skull, a fuse. */
export const powderKeg = (): THREE.BufferGeometry => box(0.6, 0.8, 0.6, 0.4, 0, 0xa8322a);
/** Wooden bucket with a rope handle, 0.34 across. The origin is the top of the handle, the bucket hangs below. */
export const bucket = (): THREE.BufferGeometry => box(0.32, 0.32, 0.32, -0.42, 0, 0x9a6b3f);
/** The water in a full bucket: a disc at the right height, to be drawn with it. */
export const bucketWater = (): THREE.BufferGeometry => box(0.28, 0.02, 0.28, -0.32, 0, 0x2f8fa8);
/** Brass-ringed compass to stand beside the wheel, 0.42 across, facing -z (toward the helmsman) and leaning back a little. No card: that turns, so it is separate. */
export const helmCompass = (): THREE.BufferGeometry => box(0.42, 0.42, 0.08, 0.21, 0, 0xc08a3a);
/** A flat round card for it, 0.34 across, facing -z, with uv 0..1 across its face. */
export const compassCard = (): THREE.BufferGeometry => box(0.34, 0.34, 0.01, 0, 0, 0xe8e0cc);
