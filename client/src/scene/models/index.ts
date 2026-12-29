import type * as THREE from 'three';
import { Builder } from '../build.ts';
export { barrel, bucket, bucketWater, powderKeg } from './cooper.ts';
export { forearm } from './hand.ts';
export { cutlass, pistol, rifle } from './arms.ts';
export { itemMaterial } from './shape.ts';

/**
 * Things to hold, carry and put on shelves. Each gives one geometry with colours in its corners, in metres.
 * These are plain boxes of the right size for now. The names, sizes and origins are settled: only the insides change.
 * Held things point along +z with +y up, and their origin is where the hand grips.
 */
const box = (w: number, h: number, l: number, y: number, z: number, hex: number): THREE.BufferGeometry => { const b = new Builder(); b.color(hex); b.boxAt(w, h, l, 0, y, z); return b.build(); };

/** Brass-ringed compass to stand beside the wheel, 0.42 across, facing -z (toward the helmsman) and leaning back a little. No card: that turns, so it is separate. */
export const helmCompass = (): THREE.BufferGeometry => box(0.42, 0.42, 0.08, 0.21, 0, 0xc08a3a);
/** A flat round card for it, 0.34 across, facing -z, with uv 0..1 across its face. */
export const compassCard = (): THREE.BufferGeometry => box(0.34, 0.34, 0.01, 0, 0, 0xe8e0cc);
