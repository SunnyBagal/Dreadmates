// @ts-expect-error The tests stand outside the client, where the types of three do not reach.
import * as THREE from '../../client/node_modules/three/build/three.module.js';
import type { PerspectiveCamera, Vector3 } from 'three';
import { expect, test } from 'vitest';
import { ROCKS, SLOOP, type Pose } from '@dreadmates/shared';
import { Descent } from '../../client/src/descent.ts';

const at = (x: number, z: number): Pose => ({ x, y: 0, z, heading: 0, pitch: 0, roll: 0 });
/** The eyes of somebody on her deck, looking at the bow. */
const eyes = (pose: Pose): PerspectiveCamera => { const c = new THREE.PerspectiveCamera(); c.position.set(pose.x, SLOOP.deck + 1.6, pose.z - 2); c.quaternion.setFromEuler(new THREE.Euler(0, Math.PI, 0)); return c; };
/** Flies it to the end, and tells how long that took and the longest step between two frames. */
function fly(d: Descent, pose: Pose, each: (c: PerspectiveCamera, n: number) => void = () => {}): { n: number; step: number } {
  let n = 0, step = 0, last: Vector3 | undefined;
  while (d.on && n < 1000) { const c = eyes(pose); d.place(c, SLOOP, pose, 1 / 60); if (last) step = Math.max(step, last.distanceTo(c.position)); last = c.position; each(c, n++); }
  return { n, step };
}

test('the camera comes down to your eyes without a jump, and never below the rail', () => {
  const pose = at(0, 0), d = new Descent(), start = eyes(pose);
  expect(d.begin(start, SLOOP, pose)).toBe(true);
  let was = Infinity, end = eyes(pose);
  const { n, step } = fly(d, pose, (c) => { const far = c.position.distanceTo(start.position); expect(far).toBeLessThanOrEqual(was + 1e-9); was = far; expect(c.position.y).toBeGreaterThanOrEqual(start.position.y - 1e-9); end = c; });
  expect(n / 60).toBeCloseTo(3.4, 1); expect(step).toBeLessThan(0.7);
  expect(end.position.distanceTo(start.position)).toBeLessThan(0.05); expect(end.quaternion.angleTo(start.quaternion)).toBeLessThan(0.01);
  expect(d.outside).toBe(false);
});

test('a key gets it over with', () => {
  const pose = at(0, 0), d = new Descent(); d.begin(eyes(pose), SLOOP, pose);
  const { n } = fly(d, pose, (_, k) => { if (k >= 30) d.hurry(); });
  expect(n).toBeGreaterThan(40); expect(n).toBeLessThan(60);
});

test('it goes round the other side of a rock, and stays away when there is no way in', () => {
  const r = ROCKS[2], way = (x: number, z: number): number => { const d = new Descent(), pose = at(x, z); if (!d.begin(eyes(pose), SLOOP, pose)) return 0; let x0 = 0; fly(d, pose, (c, n) => { if (!n) x0 = c.position.x - x; }); return Math.sign(x0); };
  expect(way(0, 0)).toBe(1);
  expect(way(r.x - 24, r.z + 18)).toBe(-1);
  expect(way(r.x, r.z)).toBe(0);
});
