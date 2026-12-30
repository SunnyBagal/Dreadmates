import * as THREE from 'three';
import { GUN, MORTAR, clamp, hullHalfWidth, pitchFor, rangeOf, reachOf, shipToWorld, traverseOf, type CannonSpot, type Pose, type ShipDef, type Vec3 } from '@dreadmates/shared';
import type { Controls } from './controls.ts';

const a: Vec3 = { x: 0, y: 0, z: 0 };
const at = new THREE.Vector3(), to = new THREE.Vector3(), q = new THREE.Quaternion(), m = new THREE.Matrix4(), e = new THREE.Euler(0, 0, 0, 'YXZ'), up = new THREE.Vector3(0, 1, 0);

/** The view of someone at a gun. Behind a cannon you look along the barrel. A mortar lifts you over the side, to look down on the ring. */
export class GunView {
  /** 0 standing on deck, 1 settled at the gun. */
  private in = 0;
  get settled(): number { return this.in; }

  /** Stop at the ends of the gun's swing, so the aim answers at once when you turn back. */
  hold(c: CannonSpot, controls: Controls): void {
    controls.yaw = c.side * Math.PI / 2 + traverseOf(c, controls.yaw);
    controls.pitch = c.kind === 'mortar' ? clamp(controls.pitch, pitchFor(MORTAR.near), pitchFor(MORTAR.far)) : clamp(controls.pitch, GUN.low, GUN.high);
  }

  /** Move the camera from where it would be on deck. `jolt` is how hard the view shakes. */
  update(c: CannonSpot | undefined, def: ShipDef, pose: Pose, controls: Controls, camera: THREE.Camera, jolt: number, dt: number): void {
    this.in = clamp(this.in + (c ? dt : -dt) * 4.5, 0, 1);
    if (c) {
      this.hold(c, controls);
      const yaw = pose.heading + controls.yaw, sin = Math.sin(yaw), cos = Math.cos(yaw);
      if (c.kind === 'mortar') {
        const range = rangeOf(controls.pitch), back = 1.2 + range * 0.02;
        shipToWorld(pose, c.side * hullHalfWidth(def, c.z), 0, c.z, a);
        at.set(a.x - sin * back, def.deck + 6.5 + range * 0.13, a.z - cos * back);
        to.set(a.x + sin * range * 0.86, 0, a.z + cos * range * 0.86);
        q.setFromRotationMatrix(m.lookAt(at, to, up));
      } else {
        // The gun swings about its port, so the eye does too. The view stays level: the ship rolls under you, not the horizon.
        shipToWorld(pose, c.side * hullHalfWidth(def, c.z), def.deck + 0.68 * def.fit, c.z, a);
        const back = 1.55 + 0.5 * def.fit;
        at.set(a.x - sin * back, a.y + EYE, a.z - cos * back);
        // Along the barrel, but lowered part of the way to where the ball comes down, so a long shot does not leave the mark at the foot of the picture.
        const down = Math.atan2(def.deck + 0.68 * def.fit + EYE, reachOf(def, controls.pitch));
        q.setFromEuler(e.set(controls.pitch - 0.45 * (controls.pitch + down), yaw + Math.PI, 0));
      }
    }
    if (this.in === 0) return;
    const k = this.in * this.in * (3 - 2 * this.in), beat = performance.now() * 0.001;
    camera.position.lerp(at, k);
    camera.quaternion.slerp(q, k);
    if (jolt > 1e-4) camera.quaternion.multiply(q.setFromEuler(e.set(jolt * Math.sin(beat * 70), jolt * Math.sin(beat * 53), 0)));
  }
}
/** How far the eye is above the barrel. */
const EYE = 0.92;
