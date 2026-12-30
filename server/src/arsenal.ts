import {
  EYE, FRAME, ITEM, SWORD, aimAt, flyBall, gunOf, shipToWorld, worldY,
  type PlayerInput, type PlayerState, type Pose, type Sea, type ShipDef, type Struck, type Timber, type Vec3,
} from '@dreadmates/shared';
import type { Targets } from './targets.ts';

/** How far back a shot may be judged, in steps. Half a second covers a slow connection and the picture's own delay. */
export const PAST = 30;
const vec = (): Vec3 => ({ x: 0, y: 0, z: 0 });
export const pose0 = (): Pose => ({ x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0 });

/** The last few moments of something, one entry a step. */
export class Past<T> {
  private ring: T[];
  private head = 0;
  private filled = 0;
  constructor(make: () => T) { this.ring = Array.from({ length: PAST + 1 }, make); }
  /** The slot to write this step into. */
  next(): T { this.head = (this.head + 1) % this.ring.length; this.filled = Math.min(this.filled + 1, this.ring.length); return this.ring[this.head]; }
  /** As it was `ago` steps before the last one written. */
  at(ago: number): T { const n = Math.min(Math.max(0, ago), Math.max(0, this.filled - 1)); return this.ring[(this.head - n + this.ring.length) % this.ring.length]; }
  clear(): void { this.filled = 0; }
}

/** What everyone is told of a shot. `slot` is the crew slot, or below zero for a raider: -1 is the first of them. */
export interface ShotNews { t: number; slot: number; item: number; a: [number, number, number]; b: [number, number, number]; k: Struck | 'flesh' }
/** What everyone is told of a swing that landed. */
export interface CutNews { t: number; slot: number; at: [number, number, number][] }

/** Turns a blow struck in the shared step into what it hit. The room calls in once for each. */
export class Arsenal {
  private ours = new Past(pose0);
  private theirs = new Past(pose0);
  private foeThere = false;
  private targets: readonly Targets[];
  private send: (type: string, m: unknown) => void;
  private from = vec(); private to = vec(); private dir = vec();
  private wood: Timber[];

  constructor(def: ShipDef, foeDef: ShipDef, targets: readonly Targets[], send: (type: string, m: unknown) => void) {
    this.targets = targets; this.send = send;
    this.wood = [{ def, pose: pose0() }, { def: foeDef, pose: pose0() }];
  }
  /** Once a step, when both ships have moved. */
  record(ours: Pose, theirs: Pose, foeThere: boolean): void { Object.assign(this.ours.next(), ours); Object.assign(this.theirs.next(), theirs); this.foeThere = foeThere; }

  /** `t` is the room's clock before this step. The shooter saw the world as it was at `seen`. */
  blow(p: PlayerState & { slot: number }, i: PlayerInput, t: number, sea: Sea): void {
    const ago = i.seen === undefined ? 0 : Math.min(PAST, wrap(Math.round(t * 60) - i.seen));
    const pose = this.ours.at(ago), { from, to, dir } = this;
    if (p.frame === FRAME.SHIP) shipToWorld(pose, p.x, p.y, p.z, from); else { from.x = p.x; from.y = p.frame === FRAME.WATER ? worldY(p.y, sea.height(p.x, p.z)) : p.y; from.z = p.z; }
    from.y += EYE;
    aimAt(i.aimYaw ?? 0, i.aimPitch ?? 0, dir);
    const item = p.item ?? ITEM.HANDS, gun = gunOf(item);
    if (item === ITEM.SWORD) return this.cut(p.slot, t, ago);
    if (!gun) return;
    this.wood[0].pose = pose; this.wood[1].pose = this.foeThere ? this.theirs.at(ago) : AWAY;
    let k: ShotNews['k'] = flyBall(from, dir, gun.range, (x, z) => sea.height(x, z), this.wood, to);
    let best: Targets | undefined, id = 0, along = 2;
    for (const g of this.targets) { const h = g.sweep(from, to, gun.ball, ago); if (h && h.along < along) { best = g; id = h.id; along = h.along; } }
    if (best) {
      to.x = from.x + (to.x - from.x) * along; to.y = from.y + (to.y - from.y) * along; to.z = from.z + (to.z - from.z) * along;
      k = 'flesh';
      best.strike(id, gun.damage, dir.x * gun.push, dir.z * gun.push, p.slot, true);
    }
    this.send('shot', { t, slot: p.slot, item, a: [from.x, from.y, from.z], b: [to.x, to.y, to.z], k } satisfies ShotNews);
  }

  /** A swing is three wide passes, left, middle and right. Everything they touch is cut once. */
  private cut(slot: number, t: number, ago: number): void {
    const { from, to, dir } = this, at: CutNews['at'] = [], yaw = Math.atan2(dir.x, dir.z), done = new Map<Targets, Set<number>>();
    // From the chest, so things lower than you are not missed.
    from.y -= 0.35;
    for (const turn of [0, SWORD.sweep, -SWORD.sweep]) {
      const s = Math.sin(yaw + turn), c = Math.cos(yaw + turn);
      to.x = from.x + s * SWORD.reach; to.y = from.y + Math.max(-0.7, Math.min(0.7, dir.y)) * SWORD.reach; to.z = from.z + c * SWORD.reach;
      for (const g of this.targets) {
        const h = g.sweep(from, to, SWORD.wide, ago);
        if (!h) continue;
        let had = done.get(g);
        if (!had) done.set(g, (had = new Set()));
        if (had.has(h.id)) continue;
        had.add(h.id);
        at.push([from.x + (to.x - from.x) * h.along + s * 0.4, from.y + (to.y - from.y) * h.along, from.z + (to.z - from.z) * h.along + c * 0.4]);
        g.strike(h.id, SWORD.damage, s * SWORD.push, c * SWORD.push, slot);
      }
    }
    if (at.length) this.send('cut', { t, slot, at } satisfies CutNews);
  }
}
/** Difference of two sixteen-bit clocks. A client ahead of us reads as now. */
const wrap = (d: number): number => { const v = d & 0xffff; return v > 0x7fff ? 0 : v; };
const AWAY: Pose = { ...pose0(), x: 1e6 };
