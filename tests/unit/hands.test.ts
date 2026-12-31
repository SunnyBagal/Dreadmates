// @ts-expect-error The tests stand outside the client, where the types of three do not reach.
import * as THREE from '../../client/node_modules/three/build/three.module.js';
import { readFileSync, statSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { HERO, HEROES } from '@dreadmates/shared';
import { HandRig, lendHand, theHand } from '../../client/src/scene/hands.ts';
import { ARM, bend, type Hand, type Hold } from '../../client/src/scene/models/grasp.ts';
import { outfit } from '../../client/src/scene/models/wear.ts';
import { wearerOf, lookOf } from '../../client/src/scene/newcomers.ts';
import { HOLDS, type Spec } from '../../tools/hands/holds.ts';

const file = readFileSync(new URL('../../client/public/hands.bin', import.meta.url)), all = Object.keys(HOLDS) as Hold[], DT = 1 / 60;
let hand: Hand;
beforeAll(() => { lendHand(file.buffer.slice(file.byteOffset, file.byteOffset + file.length)); hand = theHand()!; });
const wear = (hero: number, left = false) => outfit(hand, hero, 0xd99a6c, 0xa52e2b, 0xe8b04a, left).build();
/** Every corner of the bare hand as it lies on a thing. */
function laid(hold: Hold): THREE.Vector3[] {
  const now = bend(hand.rest, hand.holds[hold].pose).map((m, j) => m.clone().multiply(hand.rest[j].clone().invert())), at = new THREE.Vector3(), out: THREE.Vector3[] = [];
  for (let i = 0; i < hand.nails; i++) { const sum = new THREE.Vector3(); for (let k = 0; k < 4; k++) { const w = hand.weight[i * 4 + k] / 255; if (w) sum.addScaledVector(at.fromArray(hand.pos, i * 3).applyMatrix4(now[hand.joint[i * 4 + k]]), w); } out.push(sum); }
  return out;
}

describe('hands', () => {
  it('has every hold there is a recipe for, in a small file', () => { expect(Object.keys(hand.holds).sort()).toEqual([...all].sort()); expect(statSync(new URL('../../client/public/hands.bin', import.meta.url)).size).toBeLessThan(260_000); });
  it('is the size of a hand, a little broad', () => {
    const b = new THREE.Box3(); for (let i = 0; i < hand.nails; i++) if (hand.pos[i * 3 + 2] > hand.rest[0].elements[14]) b.expandByPoint(new THREE.Vector3().fromArray(hand.pos, i * 3));
    const s = b.getSize(new THREE.Vector3()); expect(s.z).toBeGreaterThan(0.15); expect(s.z).toBeLessThan(0.22);
  });
  it.each(['hilt', 'pistol', 'rifle', 'rod', 'bucket', 'wheel', 'rim', 'fruit'] as const)('closes on the %s: skin all round it, touching, and only the soft of the palm pressed in', (hold) => {
    const feel = (HOLDS[hold] as Spec).feel!, far = laid(hold).map((p) => feel(p));
    // Flesh gives: the ball of the thumb and the pads flatten on what they hold. That is under the hand, where no eye gets.
    expect(Math.min(...far)).toBeGreaterThan(-0.0125); expect(far.filter((d) => d < -0.0045).length / far.length).toBeLessThan(0.05);
    expect(far.filter((d) => Math.abs(d) < 0.003).length).toBeGreaterThan(60);
  });
  it('dresses every hero in something of their own, on both hands, within its triangles', () => {
    const seen = new Set<string>();
    for (const h of HEROES) for (const left of [false, true]) {
      const { geometry: g, paint, from } = wear(h.id, left), n = g.getAttribute('position').count;
      expect(paint.length).toBe(n * 3); expect(from.length).toBe(n); expect(g.index!.count / 3).toBeLessThan(24_000);
      for (const k of ['position', 'normal']) expect((g.getAttribute(k).array as Float32Array).every(Number.isFinite), `${h.id} ${k}`).toBe(true);
      if (!left) seen.add(`${n} ${paint.slice(0, 3000).join()}`);
    }
    expect(seen.size).toBe(HEROES.length);
  });
  it('knows which hero wears a look', () => { for (const h of HEROES) expect(wearerOf(lookOf(h.id))).toBe(h.id); expect(wearerOf(5)).toBe(0); });

  const rig = (left = false): HandRig => { const r = new HandRig(hand, left); r.wear(wear(HERO.ROOK, left)); return r; };
  const joint = (r: HandRig, j: number): THREE.Vector3 => { r.mesh.updateMatrixWorld(true); return new THREE.Vector3().setFromMatrixPosition(r.mesh.skeleton.bones[j].matrixWorld as never); };
  it('goes from one hold to the next without a jump', () => {
    const r = rig(), thing = new THREE.Matrix4().setPosition(-0.2, -0.2, 0.6) as never, elbow = new THREE.Vector3(-0.35, -0.6, 0.2) as never; let was: THREE.Vector3 | undefined, most = 0;
    for (const h of all) for (let i = 0; i < 20; i++) { r.to(h, thing, elbow, DT); const tip = joint(r, 14); if (was && h !== all[0]) most = Math.max(most, tip.distanceTo(was)); was = tip; }
    expect(most).toBeLessThan(0.075);
  });
  it('never bends the wrist further than a wrist goes, wherever the elbow is', () => {
    const r = rig(), thing = new THREE.Matrix4() as never;
    for (const h of all) for (let i = 0; i < 24; i++) {
      const g = i * 2.4; r.to(h, thing, new THREE.Vector3(Math.cos(g), Math.sin(i), Math.sin(g)).multiplyScalar(2) as never, 1); r.mesh.updateMatrixWorld(true);
      const root = new THREE.Matrix4().extractRotation(r.mesh.skeleton.bones[0].matrixWorld as never).multiply(new THREE.Matrix4().extractRotation(hand.rest[0] as never).invert()), arm = new THREE.Matrix4().extractRotation(r.mesh.skeleton.bones[ARM].matrixWorld as never).multiply(new THREE.Matrix4().extractRotation(hand.rest[ARM] as never).invert());
      expect(new THREE.Vector3(0, 0, -1).applyMatrix4(root).angleTo(new THREE.Vector3(0, 0, -1).applyMatrix4(arm))).toBeLessThan(0.96);
    }
  });
  it('holds the same thing with the left hand as with the right, in a mirror', () => {
    const a = rig(), b = rig(true), at = new THREE.Matrix4().makeRotationY(0.4).setPosition(-0.2, 0.1, 0.5), S = new THREE.Matrix4().makeScale(-1, 1, 1), mirror = S.clone().multiply(at).multiply(S);
    a.to('wheel', at as never, new THREE.Vector3(-0.3, -0.5, 0) as never, 1); b.to('wheel', mirror as never, new THREE.Vector3(0.3, -0.5, 0) as never, 1);
    for (const j of [0, 4, 9, 14, ARM]) { const p = joint(a, j), q = joint(b, j); expect(Math.hypot(p.x + q.x, p.y - q.y, p.z - q.z)).toBeLessThan(0.004); }
  });
  it('lets go downward, and is gone', () => {
    const r = rig(); r.to('wheel', new THREE.Matrix4() as never, new THREE.Vector3(-0.3, -0.5, 0) as never, 1);
    const y = joint(r, 0).y; r.drop(DT * 4); expect(joint(r, 0).y).toBeLessThan(y); for (let i = 0; i < 20; i++) r.drop(DT); expect(r.mesh.visible).toBe(false);
  });
});
