import {
  BLADE, EDGE, EYE, FRAME, HEADSHOT, ITEM, RAIDER, REACH, SIGHT, foeOf, onFoe, aimAt, ballHarm, flyBall, grip, gripAt, gunOf, outward, shipToWorld, strokeOf, wields, worldY,
  type PlayerInput, type PlayerState, type Pose, type Sea, type ShipDef, type Struck, type Timber, type Vec3,
} from '@dreadmates/shared';
import { KIND, type Targets } from './targets.ts';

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
export interface ShotNews { t: number; slot: number; item: number; a: [number, number, number]; b: [number, number, number]; k: Struck | 'flesh'; /** It struck somebody's head. */ head?: true }
/** What everyone is told of a stroke that found something. `cut` is which one, of CUT. */
export interface CutNews { t: number; slot: number; cut: number; at: [number, number, number][] }

export interface Glimpse { ago: number; eye: Vec3; ours: Pose; theirs: Pose[] }
/** A raider, as far as a ball cares: whether she is there, and how she lies. */
export interface Raided { is: number; pose: Pose }
/** Turns a blow struck in the shared step into what it hit. The room calls in once for each. */
export class Arsenal {
  private ours = new Past(pose0);
  private theirs: Past<Pose>[];
  private foes: readonly Raided[];
  private targets: readonly Targets[];
  private send: (type: string, m: unknown) => void;
  /** Somebody of ours has hurt something. */
  private hit: (slot: number, damage: number) => void;
  /** And who wants to know what it was. */
  readonly found: ((slot: number, list: Targets, id: number) => void)[] = [];
  private from = vec(); private to = vec(); private dir = vec();
  private wood: Timber[];

  constructor(def: ShipDef, foes: readonly Raided[], targets: readonly Targets[], send: (type: string, m: unknown) => void, hit: (slot: number, damage: number) => void = () => {}) {
    this.targets = targets; this.send = send; this.hit = hit;
    this.foes = foes; this.theirs = foes.map(() => new Past(pose0));
    this.wood = [{ def, pose: pose0() }, ...foes.map(() => ({ def: RAIDER, pose: pose0() }))];
  }
  /** How our ship lay so many steps ago. */
  lay(ago: number): Pose { return this.ours.at(ago); }
  /** How a raider lay so many steps ago. */
  lain(foe: number, ago: number): Pose { return this.theirs[foe].at(ago); }
  /** Once a step, when the ships have moved. */
  record(ours: Pose): void { Object.assign(this.ours.next(), ours); this.foes.forEach((f, i) => Object.assign(this.theirs[i].next(), f.pose)); }

  /** A gun has gone off. `t` is the room's clock before this step. The shooter saw the world as it was at `seen`. */
  blow(p: PlayerState & { slot: number }, i: PlayerInput, t: number, sea: Sea): void {
    const gun = gunOf(p.item ?? ITEM.HANDS);
    if (!gun) return;
    const ago = this.eyes(p, i, t, sea), { from, to, dir } = this, item = p.item!;
    aimAt(i.aimYaw ?? 0, i.aimPitch ?? 0, dir);
    this.wood[0].pose = this.ours.at(ago); this.foes.forEach((f, i) => { this.wood[i + 1].pose = f.is ? this.theirs[i].at(ago) : AWAY; });
    let k: ShotNews['k'] = flyBall(from, dir, gun.range, (x, z) => sea.height(x, z), this.wood, to);
    let best: Targets | undefined, id = 0, along = 2, head = false;
    for (const g of this.targets) { const h = g.sweep(from, to, gun.ball, ago); if (h && h.along < along) { best = g; id = h.id; along = h.along; head = h.head === true; } }
    if (best) {
      to.x = from.x + (to.x - from.x) * along; to.y = from.y + (to.y - from.y) * along; to.z = from.z + (to.z - from.z) * along;
      k = 'flesh';
      const beast = ((best.kind ?? 0) & (KIND.GUARDS | KIND.BEASTS | KIND.SHARKS)) !== 0, harm = ballHarm(gun, Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z), beast) * (head ? HEADSHOT.times : 1);
      best.strike(id, harm, dir.x * gun.push, dir.z * gun.push, p.slot, true, head);
      if (best.kind !== KIND.POWDER) for (const fn of this.found) fn(p.slot, best, id);
      if (best.kind !== KIND.POWDER) this.hit(p.slot, harm);
    }
    this.send('shot', { t, slot: p.slot, item, a: [from.x, from.y, from.z], b: [to.x, to.y, to.z], k, ...(head ? { head } : {}) } satisfies ShotNews);
  }

  /** What each blade has cut since its stroke began, by the count of blows it was. */
  private cuts = new Map<number, { blows: number; had: Map<Targets, Set<number>> }>();
  private hold = grip(); private chest = vec();
  /**
   * Call for every input of everyone, after their step. While a stroke is passing, whatever the steel goes through is cut, once a stroke:
   * a line from the chest along the blade to a little past its point, at four moments of the step, and straight along the sight while it is before their eyes, against the world as the striker saw it.
   */
  swing(p: PlayerState & { slot: number }, i: PlayerInput, t: number, sea: Sea): void {
    if (!p.charge || wields(p) !== ITEM.SWORD) return;
    const wet = p.frame === FRAME.WATER, k = strokeOf(p.cut ?? 0, wet), into = p.charge - k.wind;
    if (into < 1 || into > k.sweep) return;
    let mine = this.cuts.get(p.slot);
    if (!mine) this.cuts.set(p.slot, (mine = { blows: -1, had: new Map() }));
    if (mine.blows !== p.blows) { mine.blows = p.blows ?? 0; mine.had.clear(); }
    const ago = this.eyes(p, i, t, sea), { from, to, chest, hold } = this, yaw = i.aimYaw ?? 0, pitch = i.aimPitch ?? 0, at: CutNews['at'] = [];
    chest.x = from.x; chest.y = from.y - 0.35; chest.z = from.z;
    const u = into / k.sweep, mid = u > SIGHT.from && u < SIGHT.to;
    for (let n = mid ? 0 : 1; n <= 4; n++) {
      if (n) {
        gripAt(p.cut ?? 0, (into - 1 + n / 4) / k.sweep, hold);
        const far = BLADE + EDGE.more, [hx, hy, hz] = hold.hand, [dx, dy, dz] = hold.dir;
        outward(from, yaw, pitch, [hx + dx * far, hy + dy * far, hz + dz * far], to);
      } else outward(from, yaw, pitch, [0, 0, REACH], to);
      for (const g of this.targets) {
        const h = g.things ? undefined : g.sweep(chest, to, EDGE.near, ago);
        if (!h) continue;
        let had = mine.had.get(g);
        if (!had) mine.had.set(g, (had = new Set()));
        if (had.has(h.id)) continue;
        had.add(h.id);
        at.push([chest.x + (to.x - chest.x) * h.along, chest.y + (to.y - chest.y) * h.along, chest.z + (to.z - chest.z) * h.along]);
        // Away from the striker, whichever way the edge was going.
        g.strike(h.id, k.damage, Math.sin(yaw) * k.push, Math.cos(yaw) * k.push, p.slot, false);
        if (g.kind !== KIND.POWDER) for (const fn of this.found) fn(p.slot, g, h.id);
        if (g.kind !== KIND.POWDER) this.hit(p.slot, k.damage);
      }
    }
    if (at.length) this.send('cut', { t, slot: p.slot, cut: p.cut ?? 0, at } satisfies CutNews);
  }
  /** The world as somebody saw it when they pressed: their eyes, how the ships lay, and how many steps ago that was. Used again for the next. */
  glimpse(p: PlayerState, i: PlayerInput, t: number, sea: Sea): Glimpse {
    const g = this.glimpsed;
    g.ago = this.eyes(p, i, t, sea); g.eye = this.from; g.ours = this.ours.at(g.ago);
    this.foes.forEach((_, k) => { g.theirs[k] = this.theirs[k].at(g.ago); });
    return g;
  }
  private glimpsed: Glimpse = { ago: 0, eye: vec(), ours: pose0(), theirs: [] };
  /** Puts the striker's eyes in `from`, as they stood when they saw what they struck at. Gives how many steps ago that was. */
  private eyes(p: PlayerState, i: PlayerInput, t: number, sea: Sea): number {
    const ago = i.seen === undefined ? 0 : Math.min(PAST, wrap(Math.round(t * 60) - i.seen)), { from } = this;
    if (p.frame === FRAME.SHIP) shipToWorld(this.ours.at(ago), p.x, p.y, p.z, from);
    else if (onFoe(p.frame)) shipToWorld(this.theirs[foeOf(p.frame)].at(ago), p.x, p.y, p.z, from);
    else { from.x = p.x; from.y = p.frame === FRAME.WATER ? worldY(p.y, sea.height(p.x, p.z)) : p.y; from.z = p.z; }
    from.y += EYE;
    return ago;
  }
}
/** Difference of two sixteen-bit clocks. A client ahead of us reads as now. */
const wrap = (d: number): number => { const v = d & 0xffff; return v > 0x7fff ? 0 : v; };
const AWAY: Pose = { ...pose0(), x: 1e6 };
