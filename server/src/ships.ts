import type { Vec3 } from '@dreadmates/shared';
import type { Battle } from './battle.ts';
import { KIND, type Targets } from './targets.ts';

/** How big round a ship is, for whoever aims at the whole of her. */
const ROUND = 7;
/** Health a whole ship has, where an ability hurts her in points: that much fills her. */
export const SHIP_HEALTH = 1000;

/** The raiders' ships, for abilities that act on a whole ship. Their ids are the raiders' numbers. Balls and blades strike what is aboard her, or her side, by their own rules, so `sweep` finds nothing. */
export class Ships implements Targets {
  readonly kind = KIND.SHIPS;
  private battle: Battle; private level: (x: number, z: number) => number;
  private at: Vec3 = { x: 0, y: 0, z: 0 };
  constructor(battle: Battle, level: (x: number, z: number) => number) { this.battle = battle; this.level = level; }
  sweep(): undefined { return undefined; }
  strike(id: number, damage: number): void { this.battle.flooding(this.battle.foes[id], damage / SHIP_HEALTH); }
  each(fn: (id: number, at: Vec3, radius: number) => void): void {
    const { at } = this;
    for (const f of this.battle.foes) if (f.boardable) { at.x = f.x; at.z = f.z; at.y = this.level(f.x, f.z) + 2; fn(f.id, at, ROUND); }
  }
  feel(id: number, verb: number, force: number, seconds: number, _slot: number, from: Vec3): number {
    const f = this.battle.foes[id];
    if (!f?.boardable) return 0;
    f.plights.lay(0, verb, force, seconds, from);
    return 1;
  }
}
