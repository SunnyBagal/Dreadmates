import * as THREE from 'three';
import { foeOf, onFoe, onShip, shipToWorld, type Vec3 } from '@dreadmates/shared';
import type { View } from './part.ts';

const e = new THREE.Euler(0, 0, 0, 'YXZ'), turn = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), a: Vec3 = { x: 0, y: 0, z: 0 };

/** A point of some frame's own space, in the world. */
export function inWorld(v: View, frame: number, x: number, y: number, z: number, out: THREE.Vector3): THREE.Vector3 {
  const deck = onShip(frame) ? v.pose : onFoe(frame) ? v.fight.foes[foeOf(frame)]?.pose : undefined;
  if (!deck) return out.set(x, y, z);
  shipToWorld(deck, x, y, z, a);
  return out.set(a.x, a.y, a.z);
}
/** Stand something in a frame's own space: on a deck it rolls with it. */
export function stand(v: View, o: THREE.Object3D, frame: number, x: number, y: number, z: number, yaw: number): void {
  inWorld(v, frame, x, y, z, o.position);
  if (onShip(frame)) o.quaternion.setFromEuler(e.set(v.pose.pitch, v.pose.heading, v.pose.roll));
  else if (onFoe(frame)) o.quaternion.copy(v.fight.foes[foeOf(frame)].tilt);
  else o.quaternion.identity();
  o.quaternion.multiply(turn.setFromAxisAngle(up, yaw));
}
/** The first standing work of a kind. */
export function workOf(v: View, kind: number): View['net']['voyage']['works'][number] | undefined {
  const w = v.net.voyage.works;
  if (w) for (let i = 0; i < w.length; i++) if (w[i].kind === kind) return w[i];
  return undefined;
}
