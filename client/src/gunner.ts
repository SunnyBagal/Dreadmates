import { CREST, GUN, RAIDER, ballAt, holdRange, inRock, reachOf, shipPose, sweepShip, Sea, type Laid, type Pose, type ShipDef, type Shot, type Vec3 } from '@dreadmates/shared';

/** The ball must reach her this many metres short of the sea before the ring promises a hit. */
const SURE = 0.5;
const vec = (): Vec3 => ({ x: 0, y: 0, z: 0 });
/** A ship as the timeline has her: where she is, which way she goes, and how fast she turns. */
export interface Course { x: number; z: number; heading: number; speed: number; flood: number; turn: number }

/**
 * The gunner's picture, worked out by the rules the server fires by. Everything is as seen from our own moving deck, because the ball keeps the ship's way:
 * the splash comes up inside the ring if you hold still, and a raider is hit if the ring lies where she will be by then.
 */
export class Gunner {
  /** The shot as it would leave now, without the ship's way. */
  readonly aim: Shot = { id: 0, ship: 0, gun: 0, t: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 };
  /** Where the ring lies and where the muzzle is, in the world, and the distance between them. */
  readonly at = vec(); readonly from = vec(); range = 0;
  /** How far the gun is laid for: where the ball meets the sea if nothing stands in its way. */
  reach = 0;
  /** Would this shot strike her? */
  strikes = false;
  /** Where to put the ring to hit her, and how far that is. */
  readonly leadAt = vec(); leadRange = 0; leads = false;
  /** Seconds between the moment we are looking at and the moment the server fires our click. Learned from our own shots. */
  lag = 0.17;
  private laid: Laid = { lift: 0, due: 0 };
  private then = new Sea(); private her: Pose = { x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0 };
  private p = vec(); private q = vec();

  /** Work out the shot. `foe` is given only when there is one to be seen. */
  solve(d: ShipDef, gun: number, pose: Pose, speed: number, traverse: number, lay: number, sea: Sea, foe: Course | undefined): void {
    const s = this.aim, { from, at, p } = this;
    holdRange(d, pose, gun, traverse, lay, speed, sea.t + this.lag, sea.storm, s, this.laid);
    s.vx -= Math.sin(pose.heading) * speed; s.vz -= Math.cos(pose.heading) * speed;
    from.x = s.x; from.y = s.y; from.z = s.z;
    const flat = Math.hypot(s.vx, s.vz), range = this.reach = reachOf(d, lay);
    let age = range / flat;
    // Rocks and islands stand in the way.
    for (let a = 0.05; a < age; a += 0.05) if (inRock(ballAt(s, a, p))) { age = a; break; }
    this.strikes = false; this.leads = false;
    if (foe) age = this.enemy(foe, pose, speed, sea, age);
    this.range = age * flat;
    ballAt(s, age, at);
    if (!this.strikes) at.y = Math.max(sea.height(at.x, at.z), age * flat < range - 0.1 ? at.y : -9);
  }

  /** Where she will be, as seen from our deck, `after` seconds from now. */
  private ahead(f: Course, pose: Pose, speed: number, after: number, out: Vec3): void {
    // Along the middle of her turn.
    const h = f.heading + f.turn * after / 2, go = f.speed * after, ours = speed * after;
    out.x = f.x + Math.sin(h) * go - Math.sin(pose.heading) * ours; out.z = f.z + Math.cos(h) * go - Math.cos(pose.heading) * ours; out.y = 0;
  }
  /** Is there a wave on the way, thick enough to stop the ball before `until`? The server asks the same of the real one. */
  private swallowed(sea: Sea, pose: Pose, speed: number, until: number): boolean {
    const { p, then } = this, sx = Math.sin(pose.heading) * speed, sz = Math.cos(pose.heading) * speed;
    for (let a = 0.1; a < until; a += 0.1) {
      ballAt(this.aim, a, p);
      const on = this.lag + a;
      if (then.set(sea.t + on, sea.storm).height(p.x + sx * on, p.z + sz * on) - p.y >= CREST) return true;
    }
    return false;
  }
  private enemy(f: Course, pose: Pose, speed: number, sea: Sea, age: number): number {
    const s = this.aim, { p, q, her, from } = this;
    let fly = 0;
    for (let i = 0; i < 4; i++) { this.ahead(f, pose, speed, this.lag + fly, p); fly = Math.hypot(p.x - from.x, p.z - from.z) / GUN.speed; }
    this.leadRange = fly * GUN.speed;
    const { leadAt } = this;
    leadAt.x = p.x; leadAt.z = p.z; leadAt.y = Math.max(0, sea.height(p.x, p.z)) + 0.5;
    this.leads = true;
    // How she will lie by then: on the sea of that moment, not of this one.
    const after = this.lag + fly;
    this.then.set(sea.t + after, sea.storm);
    shipPose(RAIDER, { x: f.x + Math.sin(f.heading) * f.speed * after, z: f.z + Math.cos(f.heading) * f.speed * after, heading: f.heading + f.turn * after, speed: f.speed, flood: f.flood }, f.turn, this.then, her);
    const end = age - SURE / GUN.speed;
    for (let a = Math.max(0, fly - 0.35); a < Math.min(end, fly + 0.35); a += 1 / 60) {
      this.ahead(f, pose, speed, this.lag + a, p);
      her.x = p.x; her.z = p.z;
      const at = sweepShip(RAIDER, her, s, a, Math.min(end, a + 1 / 60), q);
      if (at >= 0) { if (this.swallowed(sea, pose, speed, at)) return age; this.strikes = true; return at; }
    }
    return age;
  }
}
