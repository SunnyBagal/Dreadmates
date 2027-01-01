import * as THREE from 'three';
import { ROCKS, clamp, landFloor, smoothstep, walledAt, type Pose, type ShipDef } from '@dreadmates/shared';

/** How long it takes, in seconds, and how long what is left of it takes once somebody is in a hurry. */
const LASTS = 3.4, HURRIED = 0.35;
/** So near your own eyes the inside of your head would be all there is to see. */
const INSIDE = 0.95;

/**
 * The way from the menu to the deck: in from high off her quarter, over the rail, and down behind your own eyes.
 * It only moves the camera, and always towards where the camera would be without it. So you can walk and look about
 * all the while, whatever the ship does, and it ends without a jump.
 */
export class Descent {
  /** Under way. */
  on = false;
  /** Under way, and still far enough from your eyes that you see yourself. */
  outside = false;
  private s = 0; private rate = 1 / LASTS; private side = 1;
  private from = new THREE.Vector3(); private lead = new THREE.Vector3(); private over = new THREE.Vector3(); private at = new THREE.Vector3(); private back = new THREE.Vector3();
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private up = new THREE.Vector3(0, 1, 0);

  /** Sets out, unless land, a wall or a rock is in the way on both sides. The camera must stand where it is to end. */
  begin(camera: THREE.Camera, def: ShipDef, pose: Pose): boolean {
    this.s = 0; this.rate = 1 / LASTS;
    const side = [1, -1].find((k) => { this.side = k; this.lay(camera, def, pose); return this.clear(camera.position); });
    return this.on = this.outside = side !== undefined;
  }
  /** Somebody pressed a key: get it over with. */
  hurry(): void { this.rate = Math.max(this.rate, (1 - this.s) / HURRIED); }
  stop(): void { this.on = this.outside = false; }

  /** Call when the camera stands where it would be without this. */
  place(camera: THREE.Camera, def: ShipDef, pose: Pose, dt: number): void {
    if (!this.on) return;
    this.s += this.rate * dt;
    if (this.s >= 1) return this.stop();
    this.lay(camera, def, pose);
    // Already moving when it is first seen, and coming gently to rest.
    const k = 1 - (1 - this.s) ** 2 * (1 + 0.6 * this.s);
    this.along(camera.position, k, this.at);
    this.outside = this.at.distanceTo(camera.position) > INSIDE;
    // It looks at the ship at first, and by the time it is over the deck the way you look.
    this.back.set(pose.x, pose.y + def.deck + def.mast.top * 0.3, pose.z);
    this.q.setFromRotationMatrix(this.m.lookAt(this.at, this.back, this.up));
    camera.quaternion.copy(this.q.slerp(camera.quaternion, smoothstep(0.3, 0.92, k)));
    camera.position.copy(this.at);
  }

  /** The bends of the way, from her heading alone: on so long an arm, her rolling would swing you about. */
  private lay(camera: THREE.Camera, def: ShipDef, pose: Pose): void {
    const long = def.bow - def.stern, sin = Math.sin(pose.heading), cos = Math.cos(pose.heading), k = this.side;
    const put = (v: THREE.Vector3, x: number, y: number, z: number): void => { v.set(pose.x + cos * x + sin * z, pose.y + y, pose.z - sin * x + cos * z); };
    put(this.from, k * (long * 0.75 + 6), def.deck + def.mast.top * 0.62, def.stern - long * 0.45);
    put(this.lead, k * long * 0.5, def.deck + def.mast.top * 0.55, def.stern - long * 0.35);
    // The last of it comes from behind you and above, and never from below the rail.
    this.over.set(0, 0, 1).applyQuaternion(camera.quaternion).setY(0).normalize().multiplyScalar(5).add(camera.position);
    this.over.y += 3.2;
  }
  private along(to: THREE.Vector3, k: number, out: THREE.Vector3): void {
    const r = 1 - k;
    out.copy(this.from).multiplyScalar(r * r * r).addScaledVector(this.lead, 3 * r * r * k).addScaledVector(this.over, 3 * r * k * k).addScaledVector(to, k * k * k);
  }
  private clear(to: THREE.Vector3): boolean {
    for (let i = 0; i <= 12; i++) {
      this.along(to, clamp(i / 14, 0, 1), this.at);
      const { x, y, z } = this.at;
      if (landFloor(x, z, y, 9) > y - 2 || walledAt(x, y, z, 1) || ROCKS.some((r) => y < r.h + 3 && Math.hypot(x - r.x, z - r.z) < r.r + 4)) return false;
    }
    return true;
  }
}
