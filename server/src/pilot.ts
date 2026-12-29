import { ISLANDS, ROCKS, TRIM_MAX, WORLD_RADIUS, approach, berthOf, clamp, windDirection, wrapAngle, type Island, type ShipDef } from '@dreadmates/shared';
import type { Sim } from './battle.ts';

/** Seamanship shared by the enemy captain and the crew's own helmsman. */

/**
 * The heading nearest to `want` that passes every rock and island with room to spare, and turns back at the edge of the world.
 * `shy` is how much wider than its shallows an island is passed; `bound` is one she means to reach, and may come close to.
 */
export function safeHeading(d: ShipDef, s: Sim, want: number, shy = 8, bound?: Island): number {
  // A bigger ship answers more slowly, so she looks further ahead and passes wider.
  const room = d.beam * 2.5 + 2.9;
  if (Math.hypot(s.x, s.z) > WORLD_RADIUS - 90) want = Math.atan2(-s.x, -s.z);
  // Never point closer to a rock than the angle its width fills.
  let worst = 25 + (d.bow - d.stern) * 2.4;
  for (let n = 0; n < ROCKS.length + ISLANDS.length; n++) {
    const isle = ISLANDS[n - ROCKS.length], r = isle ?? ROCKS[n], wide = isle ? isle.r * 1.1 + shy : r.r;
    if (isle && isle === bound) continue;
    const rx = r.x - s.x, rz = r.z - s.z, away = Math.hypot(rx, rz), gap = away - wide;
    if (gap > worst) continue;
    const at = Math.atan2(rx, rz), clear = Math.asin(Math.min(1, (wide + room) / away)) + 0.12, off = wrapAngle(want - at);
    if (Math.abs(off) < clear) { want = at + (wrapAngle(s.heading - at) < 0 ? -1 : 1) * clear; worst = gap; }
  }
  return want;
}
export function steer(s: Sim, want: number, dt: number): void {
  const wheel = clamp(-wrapAngle(want - s.heading) * 1.8, -1, 1);
  s.wheel += clamp(wheel - s.wheel, -1.4 * dt, 1.4 * dt);
}
/** Which way to go to lie beside another ship at gun range. `side` is which side of us she is kept on, and is passed back in next time. */
export function alongside(s: Sim, other: Sim, range: number, side: number): { want: number; side: number; far: number } {
  const dx = other.x - s.x, dz = other.z - s.z, far = Math.hypot(dx, dz), to = Math.atan2(dx, dz);
  if (far >= range + 34) return { want: to, side, far };
  if (Math.abs(wrapAngle(to + side * Math.PI / 2 - s.heading)) > 2) side = -side;
  return { want: to + side * (Math.PI / 2 - clamp((far - range) / 30, -1, 1) * 0.9), side, far };
}

export const MATE = { WAITING: 0, SAILING: 1, FIGHTING: 2, STOPPING: 3, MOORING: 4, GUNNING: 5 } as const;

/** Haul a slow ship gently into her berth beside an island. True once she lies there. */
export function warp(d: ShipDef, s: Sim, isle: Island, dt: number): boolean {
  const b = berthOf(isle, d.beam), dx = b.x - s.x, dz = b.z - s.z, far = Math.hypot(dx, dz), step = Math.min(far, Math.min(1.7, 0.3 + far * 0.4) * dt);
  if (far > 1e-4) { s.x += (dx / far) * step; s.z += (dz / far) * step; }
  const off = wrapAngle((Math.abs(wrapAngle(s.heading)) < Math.PI / 2 ? 0 : Math.PI) - s.heading);
  s.heading = wrapAngle(s.heading + clamp(off, -0.2 * dt, 0.2 * dt));
  s.wheel = approach(s.wheel, 0, dt);
  return far < 0.05 && Math.abs(off) < 0.01;
}
/** The island whose berth she is close enough to be hauled into. */
export function berthNear(d: ShipDef, s: Sim, within = 13): Island | undefined {
  return ISLANDS.find((i) => { const b = berthOf(i, d.beam); return Math.abs(b.z - s.z) < within && Math.abs(b.x - s.x) < within * 0.7 && Math.abs(Math.sin(s.heading)) < 0.8; });
}

/** Bo, who takes the wheel whenever nobody else has it. */
export class Helmsman {
  private order: 'keep' | 'sail' | 'stop' | 'go' = 'keep';
  /** The island he is taking her to, and which way he will come alongside: 0 until he is lined up. */
  bound: Island | undefined;
  private lined = 0;
  private course = 0;
  private side = 1;
  /** Told to go somewhere during a raid: go there, and let the raider be. */
  private leave = false;

  go(isle: Island, raid: boolean): void { this.order = 'go'; this.bound = isle; this.lined = 0; this.leave = raid; }
  sail(course: number, raid: boolean): void { this.order = 'sail'; this.bound = undefined; this.course = course; this.leave = raid; }
  stop(): void { this.order = 'stop'; this.bound = undefined; }
  /** Someone else has the wheel. When they let go he carries on the way they were heading. */
  rest(s: Sim): void { this.order = 'keep'; this.bound = undefined; this.course = s.heading; this.leave = false; }

  step(d: ShipDef, s: Sim, foe: Sim | undefined, hands: { sail: boolean; anchor: boolean }, t: number, dt: number): number {
    s.pace = 0;
    if (s.anchor > 0.6 && this.order !== 'sail' && this.order !== 'go') { this.course = s.heading; steer(s, s.heading, dt); return MATE.WAITING; }
    if (!foe) this.leave = false;
    if (this.order === 'stop') {
      steer(s, s.heading, dt);
      if (s.speed < 0.3 && s.sail < 0.02) { this.course = s.heading; return MATE.WAITING; }
      if (s.speed > 0.3) s.pace = -1; else s.sail = Math.max(0, s.sail - dt * 0.8);
      return MATE.STOPPING;
    }
    if (this.order === 'go' && this.docking(d, s, dt)) return this.bound ? MATE.MOORING : MATE.WAITING;
    if (hands.anchor) s.anchor = Math.max(0, s.anchor - dt * 0.22);
    if (hands.sail) s.trim += clamp(clamp(wrapAngle(windDirection(t) - s.heading) / TRIM_MAX, -1, 1) - s.trim, -0.5 * dt, 0.5 * dt);
    if (foe && !this.leave && Math.hypot(foe.x - s.x, foe.z - s.z) < 130) {
      const a = alongside(s, foe, 46, this.side);
      this.side = a.side;
      steer(s, safeHeading(d, s, a.want), dt);
      s.pace = clamp(foe.speed / d.handling.top + (a.far - 46) * 0.02, 0.3, 1);
      return MATE.FIGHTING;
    }
    if (this.order === 'go') return this.approach(d, s, dt);
    // Left with the sail in and no orders: she lies where she is.
    if (this.order === 'keep' && s.sail < 0.05 && Math.abs(s.speed) < 0.5) { this.course = s.heading; steer(s, s.heading, dt); return MATE.WAITING; }
    steer(s, safeHeading(d, s, this.course), dt);
    if (this.order === 'sail') s.pace = 1;
    return MATE.SAILING;
  }

  /** The last few metres: way off, anchor down, and hauled in by hand. */
  private docking(d: ShipDef, s: Sim, dt: number): boolean {
    const isle = this.bound!;
    if (s.speed > 3.4 || berthNear(d, s) !== isle) return false;
    s.pace = s.speed > 0.4 ? -0.6 : 0;
    s.sail = Math.max(0, s.sail - dt * 0.6);
    const there = warp(d, s, isle, dt);
    if (s.speed < 0.9) s.anchor = Math.min(1, s.anchor + dt * 0.6);
    if (there && s.anchor === 1) { this.order = 'keep'; this.bound = undefined; this.course = s.heading; }
    return true;
  }
  /** Make for a point off one end of the berth, turn onto its line, and come up it more and more slowly. */
  private approach(d: ShipDef, s: Sim, dt: number): number {
    const isle = this.bound!, b = berthOf(isle, d.beam), out = isle.side * 5, run = 70;
    let dir = this.lined;
    if (dir) {
      const along = (b.z - s.z) * dir, off = s.x - b.x;
      // Overshot, or badly off the line: go round again.
      if (along < -9 || (along < 16 && Math.abs(off) > 12)) dir = this.lined = 0;
      else {
        const lean = Math.atan(off / 15);
        steer(s, dir > 0 ? -lean : Math.PI + lean, dt);
        s.pace = clamp((clamp(along * 0.17, 1.2, 7) - s.speed) * 0.7, -1, 1);
        return MATE.MOORING;
      }
    }
    dir = s.z < b.z ? 1 : -1;
    const wx = b.x + out, wz = b.z - dir * run, dx = wx - s.x, dz = wz - s.z, far = Math.hypot(dx, dz), along = (b.z - s.z) * dir;
    if (far < 16 || (along > 30 && along < 110 && Math.abs(s.x - b.x) < 9 && Math.abs(wrapAngle(s.heading - (dir > 0 ? 0 : Math.PI))) < 0.9)) { this.lined = dir; return MATE.MOORING; }
    steer(s, safeHeading(d, s, Math.atan2(dx, dz)), dt);
    s.pace = clamp((clamp(4.5 + far * 0.12, 5, 20) - s.speed) * 0.7, -1, 1);
    return MATE.SAILING;
  }
}
