// @ts-expect-error The tests stand outside the client, where the types of three do not reach.
import * as THREE from '../../client/node_modules/three/build/three.module.js';
import { describe, expect, it } from 'vitest';
import * as models from '../../client/src/scene/models/index.ts';

/** Sizes other parts of the game rely on: [smallest corner, largest corner], within 3 cm. */
const SIZES: [string, () => import('three').BufferGeometry, [number, number, number], [number, number, number]][] = [
  ['cutlass', models.cutlass, [-0.06, -0.08, -0.08], [0.06, 0.07, 0.775]],
  ['pistol', models.pistol, [-0.04, -0.1, -0.08], [0.04, 0.09, 0.32]],
  ['rifle', models.rifle, [-0.04, -0.12, -0.4], [0.03, 0.1, 0.95]],
  ['spyglass', models.spyglass, [-0.04, -0.04, -0.2], [0.04, 0.04, 0.38]],
  ['sleeve', () => models.sleeve(0xff0000), [-0.08, -0.07, -0.55], [0.08, 0.07, -0.15]],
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
  // One skin from wrist to fingertip, so it takes more triangles than a thing made of flat faces. One or two are drawn at a time.
  it.each(['hilt', 'pistol', 'rifle', 'stock', 'rod', 'open'] as const)('a hand on the %s is a hand: its size, its skin, and nothing left hollow in the grip', (hold) => {
    const g = models.fist(hold), p = g.getAttribute('position').array;
    g.computeBoundingBox();
    const { min, max } = g.boundingBox!;
    expect(p.length / 9).toBeGreaterThan(4000); expect(p.length / 9).toBeLessThan(10_000);
    expect(max.y - min.y).toBeGreaterThan(0.085); expect(max.y - min.y).toBeLessThan(0.15);
    expect(max.x - min.x).toBeLessThan(0.115); expect(min.z).toBeGreaterThan(-0.2);
    for (const k of ['position', 'normal', 'color']) expect(Array.from(g.getAttribute(k).array).every(Number.isFinite), k).toBe(true);
    if (hold === 'open' || hold === 'stock') return;
    // The middle finger, at its own height, comes in to touch what it holds, before it and on the palm's side.
    let front = 9, side = 9;
    for (let i = 0; i < p.length; i += 3) if (Math.abs(p[i + 1] - 0.0118) < 0.008) { if (p[i + 2] > 0 && Math.abs(p[i]) < 0.01) front = Math.min(front, p[i + 2]); if (p[i] > 0 && Math.abs(p[i + 2]) < 0.012) side = Math.min(side, p[i]); }
    expect(front).toBeLessThan(0.03); expect(side).toBeLessThan(0.028);
  });
  it('paints the same hand again for another skin', () => {
    const a = models.fist('hilt', 0xd99a6c), b = models.fist('hilt', 0x8d5534);
    expect(b.getAttribute('position')).toBe(a.getAttribute('position'));
    expect(b.getAttribute('color').array[0]).toBeLessThan(a.getAttribute('color').array[0]);
  });
  // A face turned inside out is not drawn, and the sky shows through the steel: whatever is met first must face the one who looks.
  it('the blade has no holes to see through, from any side', () => {
    const mesh = new THREE.Mesh(models.cutlass(), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), ray = new THREE.Raycaster(), from = new THREE.Vector3(), way = new THREE.Vector3(), n = new THREE.Vector3();
    let met = 0, wrong = 0;
    for (let i = 0; i < 4000; i++) {
      const g = i * 2.399963, u = 1 - 2 * ((i % 97) + 0.5) / 97, at = [0, 0.02 + ((i % 13) - 6) * 0.006, 0.12 + ((i * 7) % 60) * 0.01];
      way.set(Math.sqrt(1 - u * u) * Math.cos(g), Math.sqrt(1 - u * u) * Math.sin(g), u * 0.4).normalize();
      ray.set(from.set(at[0], at[1], at[2]).addScaledVector(way, -2), way);
      const hit = ray.intersectObject(mesh)[0];
      if (!hit || hit.point.z < 0.09) continue; // The blade. Within the bowl its parts run into one another.
      met++; if (n.copy(hit.face!.normal).dot(way) > 1e-3) wrong++;
    }
    expect(met).toBeGreaterThan(1000);
    expect(wrong).toBe(0);
  });
});
