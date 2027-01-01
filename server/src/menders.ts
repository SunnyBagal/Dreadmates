import { DT, FOE_MEN, RAIDER, clamp, hullHalfWidth } from '@dreadmates/shared';
import type { Fencers } from './fencers.ts';
import type { Foe } from './foe.ts';
import { HURTS, type Wound } from './hurts.ts';

/** What a man is seen to be at. `ManSchema.work`. */
export const WORK = { NONE: 0, HAMMER: 1, PUMP: 2 } as const;
/** She sees to her side with this many holes open or this much water in her, and the pump is left once she is this dry. Seconds before another takes up a fallen man's hammer, and before one works where he stands because he cannot get nearer. */
const WHEN = { holes: 2, water: 0.12, dry: 0.04, wits: 1.5, enough: 6, /** and for those new to it */ raw: { holes: 3, water: 0.2, wits: 3 } } as const;
/** By the mast, on our side of it, where we can see him and the water going over. */
const PUMP = { x: 0.95, z: RAIDER.mast.z + 0.9 };

/** One of a raider's gunners at a time leaves his place to patch her at the rail over a hole, and then to pump. Meanwhile he neither shoots nor serves a gun, and stands where he can be shot. */
export class Menders {
  /** Who is at it, or -1. */
  hand = -1;
  private hole: Wound | undefined; private wait = 0; private walked = 0; private at = false;
  private foe: Foe; private men: Fencers;
  constructor(foe: Foe, men: Fencers) { this.foe = foe; this.men = men; }

  reset(): void { this.hand = -1; this.hole = undefined; this.wait = 0; this.at = false; }
  /** Once a step. `up` says who still stands, `side` which side we lie on. */
  step(up: (i: number) => boolean, side: number): void {
    const { foe, men } = this, { hurts } = foe, few = !foe.raw && [0, 1, 2, 3].filter(up).length * 2 <= FOE_MEN ? HURTS.few : 1, when = foe.raw ? WHEN.raw : WHEN;
    this.wait = Math.max(0, this.wait - DT);
    if (this.hand >= 0 && (!up(this.hand) || foe.boarded || !foe.sailing || men.men[this.hand].armed > 0)) { this.wait = when.wits; this.leave(); }
    // Nor can anybody keep his feet below while she goes round in a whirlpool.
    const open = hurts.open, going = this.hand >= 0;
    if (!foe.sailing || foe.boarded || foe.adrift || foe.alarm || foe.spun || !(going ? open > 0 || foe.flood > WHEN.dry : open >= when.holes || foe.flood > when.water)) { if (going) this.leave(); return; }
    if (!going) {
      if (this.wait > 0 || !this.pick(up)) return;
      this.walked = 0;
    }
    if (this.hole && !this.hole.open || !this.hole && open > 0) { this.hole = undefined; this.at = false; this.walked = 0; }
    // He has laid the hammer down for a moment, to use his power.
    if (foe.aces.at(this.hand)) return;
    this.hole ??= hurts.worst();
    const h = this.hole, s = h ? Math.sign(h.x) || 1 : side, z = h ? clamp(h.z, RAIDER.stern + 3.4, RAIDER.bow - 2.6) : PUMP.z, x = h ? s * (hullHalfWidth(RAIDER, z) - 0.75) : s * PUMP.x;
    const m = men.men[this.hand], far = Math.hypot(m.p.x - x, m.p.z - z);
    this.walked += DT;
    if (!this.at) this.at = far < 0.45 || this.walked > WHEN.enough;
    men.send(this.hand, x, z, s * Math.PI / 2, this.at ? (h ? WORK.HAMMER : WORK.PUMP) : WORK.NONE);
    if (!this.at) return;
    if (h) { if (hurts.patch(h, DT * few)) { this.hole = undefined; this.at = false; this.walked = 0; } } else foe.flood = Math.max(0, foe.flood - hurts.trade.pump * DT * few);
  }
  /** The gunner with the shortest way to go. */
  private pick(up: (i: number) => boolean): boolean {
    const h = this.foe.hurts.worst(), { men } = this.men;
    let near = Infinity;
    for (let i = 1; i < men.length; i++) {
      if (!up(i) || men[i].armed > 0) continue;
      const far = h ? Math.hypot(men[i].p.x - h.x, men[i].p.z - h.z) : Math.abs(men[i].p.z - PUMP.z);
      if (far < near) { near = far; this.hand = i; }
    }
    return this.hand >= 0;
  }
  private leave(): void { this.men.recall(this.hand); this.hand = -1; this.hole = undefined; this.at = false; }
}
