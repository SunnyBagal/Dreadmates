import {
  FRAME, ITEM, MEN, VERB, RAIDER, manSlot, foeOf, RAIDERS, RAIDER_POSTS, MAN_HEAD, approach, flyBall, gunOf, hitsHead, passes, shipToWorld, wields, worldToShip, worldY,
  type Pose, type Sea, type ShipDef, type Timber, type Vec3,
} from '@dreadmates/shared';
import { Past, type ShotNews } from './arsenal.ts';
import type { Blow } from './blows.ts';
import type { Foe } from './foe.ts';
import { Fencers } from './fencers.ts';
import { Plights } from './plights.ts';
import type { Doll, Mark } from './ruses.ts';
import type { PlayerSchema, VoyageState } from './schema.ts';
import { KIND, type Hit, type Targets } from './targets.ts';

const POSTS = RAIDER_POSTS(RAIDER);
const vec = (): Vec3 => ({ x: 0, y: 0, z: 0 });
/** How much of what the heroes do to them each feels: her captain stands firmer than his men. */
const FEELS = [0.6, 1, 1];
interface Moment { on: boolean; pose: Pose; at: Vec3[] }

/** One raider's crew: a captain at the wheel and two with muskets, who cross to our side of her, take aim, and fire now and then. */
export class Raiders implements Targets {
  readonly kind = KIND.MEN;
  /** What the heroes are doing to each of them. */
  readonly plights = new Plights(POSTS.length);
  private hp = POSTS.map(() => 0);
  /** Where each of them is, and what he does once there is steel to be used. */
  readonly fencers: Fencers;
  private wait = POSTS.map(() => 9);
  private past = new Past<Moment>(() => ({ on: false, pose: { x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0 }, at: POSTS.map(vec) }));
  private sea?: Sea;
  /** Their ship, and all there are. */
  readonly foe: Foe; private foes: readonly Foe[];
  private st: VoyageState;
  private wood: Timber[];
  private send: (type: string, m: unknown) => void;
  private hurt: (p: PlayerSchema, by: number) => void;
  private random: () => number;
  private a = vec(); private b = vec(); private c = vec(); private d = vec();

  constructor(st: VoyageState, def: ShipDef, foe: Foe, foes: readonly Foe[], send: (type: string, m: unknown) => void, hurt: (p: PlayerSchema, by: number) => void, random: () => number = Math.random, cut: (p: PlayerSchema, b: Blow) => void = () => {}) {
    this.st = st; this.foe = foe; this.foes = foes; this.send = send; this.hurt = hurt; this.random = random;
    this.wood = [{ def, pose: { x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0 } }];
    this.fencers = new Fencers({ st, foe, send, random, plights: this.plights, hit: cut, feet: (p, out) => this.feet(p, this.wood[0].pose, out) });
  }
  /** A new raider, with a full crew. */
  muster(): void {
    this.hp.fill(RAIDERS.health);
    this.wait = POSTS.map((_, i) => 3 + i * 1.7 + this.random() * 2);
    this.past.clear(); this.plights.clear();
    this.fencers.muster();
    this.foe.men = MEN.all;
  }
  /** Something stands between their muskets and us: how far along the way a ball meets it, or 2. */
  cover: (a: Vec3, b: Vec3) => number = () => 2;
  /** Does this one still stand, and how much of him is left, 0 to 1? */
  up(i: number): boolean { return this.hp[i] > 0; }
  health(i: number): number { return Math.max(0, this.hp[i]) / RAIDERS.health; }
  private bit(b: number, on: boolean): void { const { foe } = this, m = on ? foe.men | b : foe.men & ~b; if (m !== foe.men) foe.men = m; }

  /** Once a step. `there` is false when she is not about, and `quiet` holds their fire. */
  step(there: boolean, quiet: boolean, ours: Pose, sea: Sea, dt: number): void {
    const foe = this.foe.pose;
    this.sea = sea; this.wood[0].pose = ours;
    if (there) {
      worldToShip(foe, ours.x, ours.y, ours.z, this.a);
      // Only change sides when we are clearly round there, so they do not dither while she crosses our bow.
      if (Math.abs(this.a.x) > 4) this.bit(MEN.port, this.a.x > 0);
      const side = this.foe.men & MEN.port ? 1 : -1;
      this.plights.step(dt);
      for (let i = 0; i < POSTS.length; i++) { const burn = this.plights.on(i, VERB.BURN); if (burn && this.hp[i] > 0) this.wound(i, burn * dt); }
      this.fencers.step((i) => this.hp[i] > 0, side);
      POSTS.forEach((post, i) => {
        if (!post.crosses || this.hp[i] <= 0) return;
        const to = post.x * side, p = this.fencers.men[i].p, here = this.fencers.posted(i);
        if (here) p.x = approach(p.x, to, RAIDERS.walk * dt);
        const mark = quiet || this.foe.adrift || !here || p.x !== to || this.plights.on(i, VERB.BLIND) ? undefined : this.mark(ours, i);
        // Nobody to shoot at: he waits with his musket down, ready to take aim.
        this.wait[i] = mark ? this.wait[i] - dt : Math.max(this.wait[i], RAIDERS.aim + 0.5);
        this.bit(MEN.aim << (i - 1), mark !== undefined && this.wait[i] < RAIDERS.aim);
        if (!mark || this.wait[i] > 0) return;
        this.wait[i] = RAIDERS.every + this.random() * RAIDERS.vary;
        this.fire(i, mark, ours, sea);
      });
    }
    const m = this.past.next();
    m.on = there; Object.assign(m.pose, foe);
    m.at.forEach((at, i) => { const { x, y, z } = this.fencers.men[i].p; at.x = x; at.y = y; at.z = z; });
  }

  private feet(p: Mark, ours: Pose, out: Vec3): Vec3 {
    const hers = this.foes[foeOf(p.frame)];
    if (hers) return shipToWorld(hers.pose, p.x, p.y, p.z, out);
    if (p.frame === FRAME.SHIP) return shipToWorld(ours, p.x, p.y, p.z, out);
    out.x = p.x; out.z = p.z; out.y = p.frame === FRAME.WATER && this.sea ? worldY(p.y, this.sea.height(p.x, p.z)) : p.y;
    return out;
  }
  /** Out of a musket's care: swimmers, unless they are up with a gun of their own. */
  private harmless(p: PlayerSchema): boolean { return p.frame === FRAME.WATER && gunOf(wields(p)) === undefined; }
  /** The nearest of the crew he can see and reach. Nobody shoots at someone below or knocked out, nor at a swimmer who offers no harm. */
  private mark(ours: Pose, i: number): Mark | undefined {
    let best: Mark | undefined, near: number = RAIDERS.range;
    this.where(i, this.b);
    for (const p of this.st.players.values()) {
      if (this.harmless(p) || (p.frame === FRAME.SHIP && p.y < this.wood[0].def.deck - 0.5) || this.st.hp[p.slot] <= 0 || this.foe.ruses.unseen(p.slot)) continue;
      const at = this.feet(p, ours, this.c), far = Math.hypot(at.x - this.b.x, at.z - this.b.z);
      if (far < near) { near = far; best = p; }
    }
    // And whoever he takes for one of us.
    for (const d of this.foe.ruses.dolls) {
      if (d.frame === FRAME.SHIP && d.y < this.wood[0].def.deck - 0.5) continue;
      const at = this.feet(d, ours, this.c), far = Math.hypot(at.x - this.b.x, at.z - this.b.z) * d.draws;
      if (far < near) { near = far; best = d; }
    }
    return best;
  }
  private fire(i: number, mark: Mark, ours: Pose, sea: Sea): void {
    const { a, b, c, d } = this, bell = () => (this.random() + this.random() + this.random() - 1.5) * 2 * RAIDERS.spread;
    this.where(i, a, 1.35);
    this.feet(mark, ours, c);
    d.x = c.x - a.x; d.y = c.y + 1.1 - a.y; d.z = c.z - a.z;
    const far = Math.hypot(d.x, d.y, d.z), wide = bell() * far, high = bell() * far * 0.6, flat = Math.hypot(d.x, d.z) || 1;
    const dx = d.x + (d.z / flat) * wide, dy = d.y + high, dz = d.z - (d.x / flat) * wide, n = Math.hypot(dx, dy, dz);
    d.x = dx / n; d.y = dy / n; d.z = dz / n;
    let k: ShotNews['k'] = flyBall(a, d, RAIDERS.range + 25, (x, z) => sea.height(x, z), this.wood, b), along = 2, struck: PlayerSchema | undefined, felt: Doll | undefined;
    for (const p of this.st.players.values()) {
      if (this.st.hp[p.slot] <= 0) continue;
      const at = this.feet(p, ours, c), s = this.harmless(p) ? -1 : passes(a, b, at.x, at.z, at.y, at.y + 1.7, 0.32);
      if (s >= 0 && s < along) { along = s; struck = p; }
    }
    for (const p of this.foe.ruses.dolls) { const at = this.feet(p, ours, c), s = passes(a, b, at.x, at.z, at.y, at.y + p.tall, p.girth); if (s >= 0 && s < along) { along = s; struck = undefined; felt = p; } }
    const wall = this.cover(a, b);
    if (wall < Math.min(1, along)) { struck = felt = undefined; b.x = a.x + (b.x - a.x) * wall; b.y = a.y + (b.y - a.y) * wall; b.z = a.z + (b.z - a.z) * wall; k = 'wood'; }
    if (struck || felt) { b.x = a.x + (b.x - a.x) * along; b.y = a.y + (b.y - a.y) * along; b.z = a.z + (b.z - a.z) * along; k = felt ? 'wood' : 'flesh'; }
    this.send('shot', { t: this.st.t, slot: manSlot(this.foe.id, i), item: ITEM.RIFLE, a: [a.x, a.y, a.z], b: [b.x, b.y, b.z], k } satisfies ShotNews);
    if (struck) this.hurt(struck, RAIDERS.damage); else felt?.hit();
  }

  /** Where one of them stands in the world, if he still does. */
  stands(i: number, out: Vec3): boolean { if (!(this.hp[i] > 0)) return false; this.where(i, out); return true; }
  private where(i: number, out: Vec3, up = 0): Vec3 { const { p } = this.fencers.men[i]; return shipToWorld(this.foe.pose, p.x, p.y + up, p.z, out); }
  sweep(from: Vec3, to: Vec3, radius: number, ago = 0): Hit | undefined {
    const m = this.past.at(ago);
    if (!m.on) return undefined;
    let id = -1, along = 2, head = false;
    for (let i = 0; i < POSTS.length; i++) {
      if (this.hp[i] <= 0) continue;
      const at = shipToWorld(m.pose, m.at[i].x, m.at[i].y, m.at[i].z, this.c), s = passes(from, to, at.x, at.z, at.y + 0.1, at.y + RAIDERS.tall, RAIDERS.girth + radius), h = hitsHead(from, to, at.x, at.y, at.z, 0, MAN_HEAD, radius * 0.25), first = s < 0 ? h : s;
      if (first >= 0 && first < along) { along = first; id = i; head = h >= 0; }
    }
    return id < 0 ? undefined : { id, along, head };
  }
  strike(id: number, damage: number, x = 0, z = 0, _slot = -1, shot = true): void {
    if (this.hp[id] <= 0) return;
    if (this.wound(id, damage * this.fencers.struck(id, x, z, shot, damage))) {
      // Any wound spoils his aim, and he must begin it again.
      this.wait[id] = Math.max(this.wait[id], RAIDERS.aim + RAIDERS.flinch);
      if (id > 0) this.bit(MEN.aim << (id - 1), false);
    }
  }
  /** So much less of him. False once that has felled him. */
  private wound(id: number, by: number): boolean {
    if ((this.hp[id] -= by) > 0) return true;
    this.bit(1 << id, false);
    if (id > 0) this.bit(MEN.aim << (id - 1), false);
    this.plights.clear(id);
    return false;
  }

  each(fn: (id: number, at: Vec3, radius: number) => void, ago = 0): void {
    const m = ago > 0 ? this.past.at(ago) : undefined;
    if (this.sea && this.foe.boardable) for (let i = 0; i < POSTS.length; i++) if (this.hp[i] > 0) fn(i, m?.on ? shipToWorld(m.pose, m.at[i].x, m.at[i].y + 0.9, m.at[i].z, this.d) : this.where(i, this.d, 0.9), 0.6);
  }
  feel(id: number, verb: number, force: number, seconds: number, _slot: number, from: Vec3): number {
    if (!(this.hp[id] > 0)) return 0;
    const share = FEELS[id] ?? 1, moves = verb === VERB.PULL || verb === VERB.PUSH;
    this.plights.lay(id, verb, moves ? force * share : force, moves ? seconds : seconds * share, from);
    if (verb !== VERB.BURN) { this.wait[id] = Math.max(this.wait[id], RAIDERS.aim + seconds * share); if (id > 0) this.bit(MEN.aim << (id - 1), false); }
    if (verb !== VERB.BURN) this.fencers.shaken(id, verb, force * share);
    return share;
  }
}
