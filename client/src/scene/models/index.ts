/**
 * Things to hold, carry and put on shelves. Each gives one geometry with colours in its corners, in metres.
 * Held things point along +z with +y up, and their origin is where the hand grips.
 * `itemMaterial()` is what they are painted for: it knows wood from metal. Any material with `vertexColors` works too.
 */
export { pistol, ramrod, rifle } from './arms.ts';
export { cutlass } from './cutlass.ts';
export { spyglass } from './spyglass.ts';
export { planks } from './timber.ts';
export { WRIST, fist, mitt, sleeve, type Hold } from './hand.ts';
export { PAIL, barrel, bucket, bucketWater, powderKeg } from './cooper.ts';
export { CARD, cardTexture, compassCard, helmCompass } from './compass.ts';
export { itemMaterial } from './shape.ts';
