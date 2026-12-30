import type * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import * as models from '../../client/src/scene/models/index.ts';

/** Sizes other parts of the game rely on: [smallest corner, largest corner], within 3 cm. */
const SIZES: [string, () => THREE.BufferGeometry, [number, number, number], [number, number, number]][] = [
  ['cutlass', models.cutlass, [-0.06, -0.08, -0.08], [0.06, 0.07, 0.775]],
  ['pistol', models.pistol, [-0.04, -0.1, -0.08], [0.04, 0.09, 0.32]],
  ['rifle', models.rifle, [-0.04, -0.12, -0.4], [0.03, 0.1, 0.95]],
  ['spyglass', models.spyglass, [-0.04, -0.04, -0.2], [0.04, 0.04, 0.38]],
  ['forearm', () => models.forearm(0xff0000), [-0.08, -0.07, -0.55], [0.08, 0.07, 0.06]],
  ['barrel', models.barrel, [-0.31, 0, -0.31], [0.31, 0.8, 0.31]],
  ['powder keg, with its fuse', models.powderKeg, [-0.31, 0, -0.31], [0.31, 0.92, 0.31]],
  ['planks', models.planks, [-0.63, 0, -0.28], [0.63, 0.23, 0.28]],
  ['bucket', models.bucket, [-0.17, -0.58, -0.17], [0.17, 0, 0.17]],
  ['bucket water', models.bucketWater, [-0.14, -0.32, -0.14], [0.14, -0.32, 0.14]],
  ['compass', models.helmCompass, [-0.21, 0, -0.11], [0.21, 0.42, 0.11]],
  ['compass card', models.compassCard, [-0.17, -0.17, 0], [0.17, 0.17, 0]],
];

describe('models', () => {
  it.each(SIZES)('%s keeps its size, place and triangle limit', (_, make, low, high) => {
    const g = make();
    g.computeBoundingBox();
    const box = g.boundingBox!;
    box.min.toArray().forEach((v, i) => expect(Math.abs(v - low[i])).toBeLessThan(0.03));
    box.max.toArray().forEach((v, i) => expect(Math.abs(v - high[i])).toBeLessThan(0.03));
    expect((g.index?.count ?? g.getAttribute('position').count) / 3).toBeLessThan(1500);
    expect(Array.from(g.getAttribute('normal').array).every(Number.isFinite)).toBe(true);
  });
});
