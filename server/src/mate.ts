import { GUN, STATION, clamp, floorAt, hullHalfWidth, layFor, liftFor, shipToWorld, solidTop, stationById, wrapAngle, type Pose, type ShipDef, type Vec3 } from '@dreadmates/shared';
import type { Battle, Sim } from './battle.ts';

/** `lift` tips the barrel itself. `lay` is what to ask of a gunner, who holds the range as she heaves: give it to `Battle.fire`. */
export interface Lay { traverse: number; lift: number; range: number; lay: number }
/**
 * How to lay a cannon to hit something `rise` metres above the sea at x, z that moves at vx, vz.
 * The ball keeps our own way, so only the difference between the two ships has to be led.
 */
export function solve(d: ShipDef, pose: Pose, gun: number, speed: number, x: number, z: number, rise: number, vx: number, vz: number, out: Lay): Lay {
  const c = d.cannons[gun], p = shipToWorld(pose, c.side * hullHalfWidth(d, c.z), d.deck + 0.7 * d.fit, c.z, port);
  vx -= Math.sin(pose.heading) * speed; vz -= Math.cos(pose.heading) * speed;
  let dx = x - p.x, dz = z - p.z;
  for (let i = 0; i < 3; i++) { const time = Math.hypot(dx, dz) / GUN.speed; dx = x + vx * time - p.x; dz = z + vz * time - p.z; }
  out.range = Math.hypot(dx, dz);
  out.traverse = wrapAngle(Math.atan2(dx, dz) - pose.heading - c.side * Math.PI / 2);
  out.lift = liftFor(out.range, rise - p.y);
  // On the sea a little past her, so it takes her in the side.
  out.lay = layFor(d, out.range + 3);
  return out;
}
const port: Vec3 = { x: 0, y: 0, z: 0 };

/** Bo at a cannon: how far off he opens fire and goes to stand by, seconds between his shots, and how unsteady his hand is, in radians. */
const BO = { walk: 3.4, fire: 95, ready: 130, reload: 2.2, side: 0.16, up: 0.042 } as const;

/** How far off the middle he keeps, to pass the wheel and the compass. */
const CLEAR = 1.35;

/** Bo on his feet. He has the wheel when nobody else does; when somebody has it and a raider is near he works the gun that bears on her. */
export class Mate implements Vec3 {
  x = 0; y = 0; z = 0; yaw = 0;
  /** What he has his hands on: the wheel, a gun, or nothing while he walks or stands by. */
  station: number = STATION.NONE;
  /** The gun he works or is on his way to, or -1. */
  gun = -1;
  /** Where the gun points, as for a player. */
  ctl = 0; ctl2: number = GUN.rest;
  private d: ShipDef;
  private wait = 0;
  private shakeX = 0; private shakeY = 0;
  private lay: Lay = { traverse: 0, lift: 0, range: 0, lay: 0 };
  private random: () => number;

  constructor(d: ShipDef, random: () => number = Math.random) { this.d = d; this.random = random; this.reset(); }
  /** Back at the wheel at once, as on a new ship. */
  reset(): void {
    const h = stationById(this.d, STATION.HELM)!;
    this.x = h.x; this.y = h.y; this.z = h.z; this.yaw = 0; this.station = STATION.HELM; this.gun = -1;
  }

  /** `helm` is true while somebody else has the wheel, `manned` tells which guns the crew are on. `foe` is only given while there is one to fight. */
  step(helm: boolean, manned: (gun: number) => boolean, ours: Sim, pose: Pose, foe: Sim | undefined, foePose: Pose, battle: Battle, dt: number): void {
    const d = this.d;
    const was = this.gun;
    this.gun = helm && foe && Math.hypot(foe.x - ours.x, foe.z - ours.z) < BO.ready ? this.choose(manned, ours, foe) : -1;
    if (this.gun !== was) this.waver();
    const s = this.gun >= 0 ? stationById(d, STATION.CANNON + this.gun)! : stationById(d, STATION.HELM)!, aside = helm && this.gun < 0;
    const there = aside ? this.walk(1.15, d.helmZ - 0.9, dt) : this.walk(s.x, s.z, dt);
    this.station = there && !aside ? s.id : STATION.NONE;
    if (this.station < STATION.CANNON) { if (there) this.face(aside ? 0.25 : 0, dt); return; }
    this.face(d.cannons[this.gun].side * Math.PI / 2, dt);
    this.serve(ours, pose, foe!, foePose, battle, dt);
  }

  /** The gun that points most nearly at her. He stays where he is unless another is clearly better, so he does not dither as she crosses the bow. */
  private choose(manned: (gun: number) => boolean, ours: Sim, foe: Sim): number {
    const to = Math.atan2(foe.x - ours.x, foe.z - ours.z) - ours.heading;
    let best = -1, score = Infinity;
    this.d.cannons.forEach((c, i) => {
      if (manned(i) || c.kind === 'mortar') return;
      const off = Math.abs(wrapAngle(to - c.side * Math.PI / 2)) + Math.abs(c.z - this.z) * 0.02 - (i === this.gun ? 0.35 : 0);
      if (off < score) { score = off; best = i; }
    });
    return best;
  }

  private serve(ours: Sim, pose: Pose, foe: Sim, foePose: Pose, battle: Battle, dt: number): void {
    const l = solve(this.d, pose, this.gun, ours.speed, foePose.x, foePose.z, foePose.y + 1.1, Math.sin(foe.heading) * foe.speed, Math.cos(foe.heading) * foe.speed, this.lay);
    const bears = Math.abs(l.traverse) < GUN.traverse && l.range < BO.fire;
    this.ctl += (clamp(l.traverse + this.shakeX, -GUN.traverse, GUN.traverse) - this.ctl) * (1 - Math.exp(-dt * 9));
    this.ctl2 += (clamp(l.lay + this.shakeY, GUN.low, GUN.high) - this.ctl2) * (1 - Math.exp(-dt * 9));
    this.wait -= dt;
    if (!bears || this.wait > 0 || !battle.fire(this.gun, this.ctl, this.ctl2, pose, ours)) return;
    this.wait = BO.reload * (0.85 + this.random() * 0.3);
    // A new small error for each shot, taken up while he loads.
    this.waver();
  }
  private waver(): void { this.shakeX = this.shake() * BO.side; this.shakeY = this.shake() * BO.up; }
  private shake(): number { return this.random() + this.random() + this.random() - 1.5; }

  private face(yaw: number, dt: number): void { this.yaw = wrapAngle(this.yaw + wrapAngle(yaw - this.yaw) * (1 - Math.exp(-dt * 9))); }

  /** One step of the way to a place on deck, by the stairs if it is on another level, and round the guns. True once he is there. */
  private walk(gx: number, gz: number, dt: number): boolean {
    const d = this.d, high = this.z < d.stairs.z0, up = gz < d.quarterZ, sign = (high ? gx : this.x) < 0 ? -1 : 1;
    let x = gx, z = gz;
    if (high !== up || (this.z >= d.stairs.z0 - 0.05 && this.z < d.stairs.z1)) {
      const pair = d.stairs.x.find((s) => Math.sign(s[0] + s[1]) === sign)!, sx = (pair[0] + pair[1]) / 2, top = d.stairs.z0 - 0.25, foot = d.stairs.z1 + 0.2;
      const on = Math.abs(this.x - sx) < 0.05;
      if (up) { if (on && this.z < foot + 0.05) { x = sx; z = top; } else { x = this.z > foot + 0.05 ? this.x : sx; z = foot; } }
      else { x = sx; z = on ? foot : top; }
    }
    // Round the wheel and the compass, not through them.
    const abaft = d.helmZ - 0.6;
    if (high && this.z < abaft && z > abaft) { if (Math.abs(this.x - x) > 0.05) z = this.z; }
    else if (high && this.z >= abaft && z < abaft) { if (Math.abs(this.x) < CLEAR) { x = sign * CLEAR; z = this.z; } else x = this.x; }
    const down = this.z >= d.stairs.z1 && !up;
    if (down) {
      // Inside the guns, along the deck, then across.
      const lane = Math.abs(gx);
      if (Math.abs(this.z - gz) > 0.05) { if (Math.abs(this.x) > lane + 0.03) { x = Math.sign(this.x) * lane; z = this.z; } else { x = this.x; z = gz; } }
    }
    const dx = x - this.x, dz = z - this.z, far = Math.hypot(dx, dz), step = Math.min(far, BO.walk * dt);
    if (far > 1e-4) { this.x += (dx / far) * step; this.z += (dz / far) * step; }
    const floor = this.floor();
    this.y += clamp(floor - this.y, -4 * dt, 4 * dt);
    const left = Math.hypot(gx - this.x, gz - this.z);
    if (left > 0.05) this.face(Math.atan2(dx, dz), dt);
    return left <= 0.05;
  }
  private floor(): number {
    const d = this.d;
    if (this.z <= d.quarterZ) return d.quarterdeck;
    for (const s of d.solids) if (s.top0 === d.quarterdeck && s.top1 === d.deck && this.z < s.z1 && this.x > s.x0 && this.x < s.x1) return solidTop(s, this.z);
    return floorAt(d, this.x, this.z, d.deck);
  }
}
