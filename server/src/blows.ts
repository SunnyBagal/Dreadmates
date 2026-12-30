import { WARD, MET, meets } from '@dreadmates/shared';
import { PAST } from './arsenal.ts';
import type { PlayerSchema } from './schema.ts';

/** A blow on its way to one of the crew. */
export interface Blow {
  by: number;
  /** Points from the one struck to whoever strikes, in the world and level. */
  dx: number; dz: number;
  /** How hard it throws them back, and up. */
  out: number; up: number;
  /** Too much for one arm: a raised blade turns less of it. */
  heavy?: boolean;
  /** Too much for any blade, however well timed: it goes through as if there were none. */
  crush?: boolean;
  /** Called when a blade met it: MET.TURNED or MET.CLEAN. */
  met?: (how: number) => void;
  /** Asked as it lands: is it still any danger to them? */
  still?: () => boolean;
}
type Hurt = (p: PlayerSchema, by: number) => void;

/** The blow lands, now. `heading` is that of the deck they stand on, or 0. Gives how it was met. */
export function land(p: PlayerSchema, b: Blow, heading: number, hurt: Hurt): number {
  const s = Math.sin(heading), c = Math.cos(heading), far = Math.hypot(b.dx, b.dz) || 1, wx = b.dx / far, wz = b.dz / far;
  // Into the space they stand in.
  const x = wx * c - wz * s, z = wx * s + wz * c, how = b.crush ? MET.NOT : meets(p, x, z);
  if (how === MET.CLEAN) { b.met?.(how); return how; }
  const share = how === MET.NOT ? 1 : b.heavy ? WARD.heavy : WARD.through, out = b.out * (how === MET.NOT ? 1 : 0.45);
  if (out > 0) {
    p.vx -= x * out; p.vz -= z * out;
    const v = Math.hypot(p.vx, p.vz); if (v > out) { p.vx *= out / v; p.vz *= out / v; }
  }
  if (how === MET.NOT && b.up > 0) { p.vy = b.up; p.grounded = false; }
  if (how !== MET.NOT) b.met?.(how);
  hurt(p, Math.max(1, Math.round(b.by * share)));
  return how;
}

/**
 * Blows wait here until the one struck has seen them. What they see is a little old, so a guard raised just in time on their screen
 * reaches us late; a blow is only judged once their own clock has come to the moment it was struck, or after half a second.
 */
export class Blows {
  private waiting: { p: PlayerSchema; b: Blow; step: number }[] = [];
  private seen = new Map<PlayerSchema, number>();
  private hurt: Hurt;
  private heading: (p: PlayerSchema) => number;
  private told: (p: PlayerSchema, b: Blow, how: number) => void;
  constructor(hurt: Hurt, heading: (p: PlayerSchema) => number, told: (p: PlayerSchema, b: Blow, how: number) => void) { this.hurt = hurt; this.heading = heading; this.told = told; }

  /** The moment one of them was looking at, with each of their inputs. */
  saw(p: PlayerSchema, seen: number | undefined): void { if (seen !== undefined) this.seen.set(p, seen); }
  forget(p: PlayerSchema): void { this.seen.delete(p); this.waiting = this.waiting.filter((w) => w.p !== p); }
  /** Struck at clock `t`, in seconds. */
  add(p: PlayerSchema, b: Blow, t: number): void { this.waiting.push({ p, b, step: Math.round(t * 60) }); }
  /** Once a step. `alive` says whether they are still on their feet. */
  step(t: number, alive: (p: PlayerSchema) => boolean): void {
    if (!this.waiting.length) return;
    const now = Math.round(t * 60);
    this.waiting = this.waiting.filter((w) => {
      const seen = this.seen.get(w.p);
      if (seen !== undefined && now - w.step < PAST && ((seen - w.step) & 0xffff) > 0x7fff) return true;
      if (alive(w.p) && w.b.still?.() !== false) this.told(w.p, w.b, land(w.p, w.b, this.heading(w.p), this.hurt));
      return false;
    });
  }
}
