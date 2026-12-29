import { ROCKS, TRIM_MAX, WORLD_RADIUS, clamp, windDirection, wrapAngle, type ShipDef } from '@dreadmates/shared';
import type { Sim } from './battle.ts';

/** Seamanship shared by the enemy captain and the crew's own helmsman. */

/** The heading nearest to `want` that passes every rock with room to spare, and turns back at the edge of the world. */
export function safeHeading(d: ShipDef, s: Sim, want: number): number {
  // A bigger ship answers more slowly, so she looks further ahead and passes wider.
  const room = d.beam * 2.5 + 2.9;
  if (Math.hypot(s.x, s.z) > WORLD_RADIUS - 90) want = Math.atan2(-s.x, -s.z);
  // Never point closer to a rock than the angle its width fills.
  let worst = 25 + (d.bow - d.stern) * 2.4;
  for (const r of ROCKS) {
    const rx = r.x - s.x, rz = r.z - s.z, away = Math.hypot(rx, rz), gap = away - r.r;
    if (gap > worst) continue;
    const at = Math.atan2(rx, rz), clear = Math.asin(Math.min(1, (r.r + room) / away)) + 0.12, off = wrapAngle(want - at);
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

export const MATE = { WAITING: 0, SAILING: 1, FIGHTING: 2, STOPPING: 3 } as const;

/** Bo, who takes the wheel whenever nobody else has it. */
export class Helmsman {
  private order: 'keep' | 'sail' | 'stop' = 'keep';
  private course = 0;
  private side = 1;
  /** Told to go somewhere during a raid: go there, and let the raider be. */
  private leave = false;

  sail(course: number, raid: boolean): void { this.order = 'sail'; this.course = course; this.leave = raid; }
  stop(): void { this.order = 'stop'; }
  /** Someone else has the wheel. When they let go he carries on the way they were heading. */
  rest(s: Sim): void { this.order = 'keep'; this.course = s.heading; this.leave = false; }

  step(d: ShipDef, s: Sim, foe: Sim | undefined, hands: { sail: boolean; anchor: boolean }, t: number, dt: number): number {
    s.pace = 0;
    if (s.anchor > 0.6 && this.order !== 'sail') { this.course = s.heading; steer(s, s.heading, dt); return MATE.WAITING; }
    if (!foe) this.leave = false;
    if (this.order === 'stop') {
      steer(s, s.heading, dt);
      if (s.speed < 0.3 && s.sail < 0.02) { this.course = s.heading; return MATE.WAITING; }
      if (s.speed > 0.3) s.pace = -1; else s.sail = Math.max(0, s.sail - dt * 0.8);
      return MATE.STOPPING;
    }
    if (hands.anchor) s.anchor = Math.max(0, s.anchor - dt * 0.22);
    if (hands.sail) s.trim += clamp(clamp(wrapAngle(windDirection(t) - s.heading) / TRIM_MAX, -1, 1) - s.trim, -0.5 * dt, 0.5 * dt);
    if (foe && !this.leave && Math.hypot(foe.x - s.x, foe.z - s.z) < 130) {
      const a = alongside(s, foe, 46, this.side);
      this.side = a.side;
      steer(s, safeHeading(d, s, a.want), dt);
      s.pace = clamp(foe.speed / d.handling.top + (a.far - 46) * 0.02, 0.3, 1);
      return MATE.FIGHTING;
    }
    // Left with the sail in and no orders: she lies where she is.
    if (this.order === 'keep' && s.sail < 0.05 && Math.abs(s.speed) < 0.5) { this.course = s.heading; steer(s, s.heading, dt); return MATE.WAITING; }
    steer(s, safeHeading(d, s, this.course), dt);
    if (this.order === 'sail') s.pace = 1;
    return MATE.SAILING;
  }
}
