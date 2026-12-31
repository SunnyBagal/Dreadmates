import { ballAt, inRock, launch, Sea, type Pose, type ShipDef, type Shot, type Vec3 } from '@dreadmates/shared';

/** Seconds between the points of the path we look at, and after how many we stop looking. */
const STEP = 0.06, LONGEST = 6;

/**
 * The path a shot fired now would take, by the rules the server fires by: straight along the barrel, then falling. It is as seen from our own moving deck,
 * because the ball keeps the ship's way. It knows nothing of any raider: where to point is the gunner's to judge.
 */
export class Gunner {
  /** The shot as it would leave now, without the ship's way. */
  readonly aim: Shot = { id: 0, ship: 0, gun: 0, t: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 };
  /** How far out it meets the sea, waves and all, or a rock. */
  range = 0;
  /** Seconds between the moment we are looking at and the moment the server fires our click. Learned from our own shots. */
  lag = 0.17;
  private then = new Sea(); private p: Vec3 = { x: 0, y: 0, z: 0 };

  solve(d: ShipDef, gun: number, pose: Pose, speed: number, traverse: number, lay: number, sea: Sea): void {
    launch(d, pose, gun, traverse, lay, 0, this.aim);
    this.then.swell = sea.swell; this.then.maw = sea.maw; this.then.tornado = sea.tornado;
    const wx = Math.sin(pose.heading) * speed, wz = Math.cos(pose.heading) * speed;
    let from = 0, to = STEP;
    while (to < LONGEST && this.flies(to, wx, wz, sea)) { from = to; to += STEP; }
    for (let i = 0; i < 5; i++) { const mid = (from + to) / 2; if (this.flies(mid, wx, wz, sea)) from = mid; else to = mid; }
    this.range = to * Math.hypot(this.aim.vx, this.aim.vz);
  }
  /** Is it still in the air `age` seconds after it leaves? By the sea of that moment, not of this one. `wx` and `wz` are the ship's way. */
  private flies(age: number, wx: number, wz: number, sea: Sea): boolean {
    const p = ballAt(this.aim, age, this.p), on = this.lag + age;
    p.x += wx * on; p.z += wz * on;
    return !inRock(p) && p.y > this.then.set(sea.t + on, sea.storm).height(p.x, p.z);
  }
}
