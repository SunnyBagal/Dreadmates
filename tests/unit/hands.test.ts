// @ts-expect-error The tests stand outside the client, where the types of three do not reach.
import * as THREE from '../../client/node_modules/three/build/three.module.js';
import { readFileSync, statSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { CUT, HERO, HEROES, ITEM, STROKES, strokeOf } from '@dreadmates/shared';
import { ArmsView } from '../../client/src/scene/arms.ts';
import { HandRig, lendHand, theHand } from '../../client/src/scene/hands.ts';
import { ARM, ELBOW, FORE, HIGH, UPPER, bend, type Hand, type Hold } from '../../client/src/scene/models/grasp.ts';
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

  /** Our own right arm through a list of blows, a frame at a time: where its joints are, from the eyes, and the weapon. */
  function fight(cuts: number[], each: (a: { wrist: THREE.Vector3; elbow: THREE.Vector3; shoulder: THREE.Vector3; long: number; blade: THREE.Vector3; arms: ArmsView }) => void, wet = false, guard = false): void {
    const arms = new ArmsView(new THREE.PerspectiveCamera(74, 16 / 9, 0.05, 100) as never, 0), { right, weapon } = arms as unknown as { right: HandRig; weapon: THREE.Mesh };
    const frame = (cut: number, since: number, up: number, drawn = true): void => {
      arms.update(true, ITEM.SWORD, since, 0, cut, up, wet, 0, DT); const at = (j: number): THREE.Vector3 => right.mesh.skeleton.bones[j].position.clone() as never, high = right.mesh.skeleton.bones[HIGH];
      if (drawn) each({ wrist: at(0), elbow: at(HIGH), shoulder: new THREE.Vector3(0, 0, -UPPER * high.scale.z).applyQuaternion(high.quaternion as never).add(at(HIGH)), long: right.long, blade: new THREE.Vector3().setFromMatrixColumn(weapon.matrix, 2), arms });
    };
    for (let n = 0; n < 40; n++) frame(cuts[0], 9, 0, false);
    for (const c of cuts) for (let n = 0; n < strokeOf(c, wet).next; n++) frame(c, n * DT, 0);
    for (let n = 0; n < 50; n++) frame(cuts.at(-1)!, strokeOf(cuts.at(-1)!, wet).next * DT + n * DT, guard ? Math.min(12, n + 1) : 0);
  }
  const FIGHTS: [string, number[], boolean?, boolean?][] = [['the fall', [CUT.FALL]], ['all three, and round again', [CUT.FALL, CUT.BACK, CUT.CLEAVE, CUT.FALL, CUT.BACK]], ...[0, 1, 2, 3].flatMap((a) => [0, 1, 2, 3].map((b): [string, number[]] => [`blow ${a}, then blow ${b}`, [a, b]])), ['a cut, then the guard', [CUT.BACK], false, true], ['all three in the water', [CUT.FALL, CUT.BACK, CUT.CLEAVE], true]];
  it.each(FIGHTS)('cuts with a whole arm that bends at the elbow and never leaves the shoulder: %s', (_, cuts, wet, guard) => {
    let was: THREE.Vector3 | undefined, most = 0;
    fight(cuts, ({ wrist, elbow, shoulder, long }) => {
      expect(long).toBeLessThan(1.12); expect(wrist.distanceTo(elbow)).toBeCloseTo(FORE * long, 4);
      // Both bones are as long as they should be, but for the little the wrist may take from the upper one.
      expect(Math.abs(elbow.distanceTo(shoulder) - UPPER * long)).toBeLessThan(0.09);
      const open = wrist.clone().sub(elbow).angleTo(shoulder.clone().sub(elbow)); expect(open).toBeGreaterThan(0.6); expect(open).toBeLessThan(3.1);
      // It hangs below the fist, and the shoulder is below the picture, 54 degrees high.
      expect(elbow.y).toBeLessThan(wrist.y - 0.04); expect(-shoulder.y / shoulder.z).toBeGreaterThan(Math.tan(27 * Math.PI / 180) * 1.2);
      if (was) most = Math.max(most, elbow.distanceTo(was)); was = elbow;
    }, wet, guard);
    // In one frame. The fist itself goes 19 cm in the quickest, so an elbow that keeps up with it has not jumped. The far end of the old sleeve was thrown 97.
    expect(most).toBeLessThan(0.23);
  });
  it('draws the steel along the very line that the server cuts with', () => {
    expect(STROKES).toHaveLength(4);
    fight([CUT.FALL, CUT.BACK, CUT.CLEAVE, CUT.LUNGE], ({ blade, arms }) => { const { dir } = arms.fencer.now; expect(Math.hypot(blade.x + dir[0], blade.y - dir[1], blade.z - dir[2])).toBeLessThan(1e-4); });
  });
  it('turns the joint of the elbow half as far as the arm bends', () => {
    const r = rig(); r.to('hilt', new THREE.Matrix4().setPosition(-0.25, -0.15, 0.6) as never, new THREE.Vector3(-0.6, -0.9, 0.3) as never, 1);
    const [fore, mid, high] = [ARM, ELBOW, HIGH].map((j) => { r.mesh.updateMatrixWorld(true); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(r.mesh.skeleton.bones[j].matrixWorld as never).multiply(new THREE.Matrix4().extractRotation(j === ARM ? hand.rest[ARM] as never : new THREE.Matrix4()).invert())); });
    expect(mid.angleTo(fore)).toBeCloseTo(mid.angleTo(high), 2); expect(mid.angleTo(fore)).toBeGreaterThan(0.1);
  });
});
