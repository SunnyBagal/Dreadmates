import type * as THREE from 'three';
import { FOES, clamp, lerp, whenHour, type Pose, type Sea, type ShipDef } from '@dreadmates/shared';
import { RAID, S } from './timeline.ts';

/** The hour it stays, just after the sun is gone: stars overhead and the sky still red. */
const HOUR = 21.6, WHEN = whenHour(HOUR);
/** Open sea with Cinderhorn burning behind it, and how she heads. She loses way little by little, so however long the title stands she never runs aground. */
const AT = { x: 250, z: -250, heading: 5.2, way: 2.6, room: 150 };
/** The Galleon's length and the height of her mast, from which the view was framed. Smaller ships are seen from as much nearer. */
const FRAMED = { long: 32, tall: 23 };
const HELD = [S.t, S.storm, S.x, S.z, S.heading, S.speed, S.flood, S.wheel, S.sail, S.trim, S.anchor, ...Array.from({ length: FOES }, (_, i) => S.foe + i * RAID)];

/**
 * What the title shows: our own ship under sail in an evening that does not pass, wherever she really lies and whatever the hour.
 * It only changes what this page draws. The numbers a frame is drawn from are swapped after they are read and put back before
 * the next are, so the voyage itself and everything reckoned from it never hears of this.
 */
export class Sunset {
  /** When the sky thinks it is. The waves keep their own time. */
  readonly when = WHEN;
  private age = 0; private real = new Float64Array(HELD.length); private on = false;

  /** Put the evening in place of the voyage. */
  raise(T: Float64Array, dt: number): void {
    HELD.forEach((k, i) => { this.real[i] = T[k]; });
    this.on = true; this.age += dt;
    const left = Math.exp(-this.age * AT.way / AT.room), run = AT.room * (1 - left);
    for (const k of HELD) T[k] = 0;
    T[S.t] = WHEN + this.age; T[S.sail] = 1;
    T[S.heading] = AT.heading; T[S.speed] = AT.way * left;
    T[S.x] = AT.x + Math.sin(AT.heading) * run; T[S.z] = AT.z + Math.cos(AT.heading) * run;
  }
  /** Put the voyage back as it was. */
  strike(T: Float64Array): void {
    if (!this.on) return;
    HELD.forEach((k, i) => { T[k] = this.real[i]; });
    this.on = false;
  }

  /** From low over the water off her quarter. On a wide page she keeps to the right, and leaves the sky to the name. */
  look(camera: THREE.PerspectiveCamera, def: ShipDef, pose: Pose, sea: Sea): void {
    const k = Math.max((def.bow - def.stern) / FRAMED.long, def.mast.top / FRAMED.tall), wide = clamp((camera.aspect - 0.6) / 0.9, 0, 1), far = lerp(1.25, 1, wide) * k, sin = Math.sin(pose.heading), cos = Math.cos(pose.heading);
    const drift = Math.sin(this.age * 0.07) * 1.6 * k;
    const put = (x: number, z: number): [number, number] => [pose.x + cos * x + sin * z, pose.z - sin * x + cos * z];
    const [x, z] = put(-27 * far, (-19 + drift) * far), [tx, tz] = put(lerp(2, 19, wide) * k, lerp(4, -13, wide) * k);
    camera.position.set(x, Math.max(1.3 + 1.1 * k, sea.height(x, z) + 1.3), z);
    camera.up.set(0, 1, 0);
    camera.lookAt(tx, lerp(7, 13, wide) * k, tz);
  }
}
