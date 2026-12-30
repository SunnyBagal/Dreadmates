import {
  FRAME, ITEM, MEN, RAIDER, RAIDERS, RAIDER_POSTS, approach, flyBall, gunOf, passes, shipToWorld, wields, worldToShip, worldY,
  type Pose, type Sea, type ShipDef, type Timber, type Vec3,
} from '@dreadmates/shared';
import { Past, type ShotNews } from './arsenal.ts';
import type { PlayerSchema, VoyageState } from './schema.ts';
import type { Targets } from './targets.ts';

const POSTS = RAIDER_POSTS(RAIDER);
const vec = (): Vec3 => ({ x: 0, y: 0, z: 0 });
interface Moment { on: boolean; pose: Pose; x: number[] }

/** The raider's crew: a captain at the wheel and two with muskets, who cross to our side of her, take aim, and fire now and then. */
export class Raiders implements Targets {
  private hp = POSTS.map(() => 0);
  /** Where each stands across her deck. */
  private x = POSTS.map((p) => p.x);
  private wait = POSTS.map(() => 9);
  private past = new Past<Moment>(() => ({ on: false, pose: { x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0 }, x: POSTS.map(() => 0) }));
  private sea?: Sea;
  /** Her own, as given last step. */
  private pose: Pose = { x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0 };
  private st: VoyageState;
  private wood: Timber[];
  private send: (type: string, m: unknown) => void;
  private hurt: (p: PlayerSchema, by: number) => void;
  private random: () => number;
  private a = vec(); private b = vec(); private c = vec(); private d = vec();

  constructor(st: VoyageState, def: ShipDef, send: (type: string, m: unknown) => void, hurt: (p: PlayerSchema, by: number) => void, random: () => number = Math.random) {
    this.st = st; this.send = send; this.hurt = hurt; this.random = random;
    this.wood = [{ def, pose: { x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0 } }];
  }
  /** A new raider, with a full crew. */
  muster(): void {
    this.hp.fill(RAIDERS.health);
    this.wait = POSTS.map((_, i) => 3 + i * 1.7 + this.random() * 2);
    this.past.clear();
    this.st.men = MEN.all;
  }
  private bit(b: number, on: boolean): void { const m = on ? this.st.men | b : this.st.men & ~b; if (m !== this.st.men) this.st.men = m; }

  /** Once a step. `there` is false when no raider is about, and `quiet` holds their fire. */
  step(there: boolean, quiet: boolean, foe: Pose, ours: Pose, sea: Sea, dt: number): void {
    const st = this.st;
    this.sea = sea; this.pose = foe;
    if (there) {
      worldToShip(foe, ours.x, ours.y, ours.z, this.a);
      // Only change sides when we are clearly round there, so they do not dither while she crosses our bow.
      if (Math.abs(this.a.x) > 4) this.bit(MEN.port, this.a.x > 0);
      const side = st.men & MEN.port ? 1 : -1;
      POSTS.forEach((post, i) => {
        if (!post.crosses || this.hp[i] <= 0) return;
        const to = post.x * side;
        this.x[i] = approach(this.x[i], to, RAIDERS.walk * dt);
        const mark = quiet || this.x[i] !== to ? undefined : this.mark(foe, ours, i);
        // Nobody to shoot at: he waits with his musket down, ready to take aim.
        this.wait[i] = mark ? this.wait[i] - dt : Math.max(this.wait[i], RAIDERS.aim + 0.5);
        this.bit(MEN.aim << (i - 1), mark !== undefined && this.wait[i] < RAIDERS.aim);
        if (!mark || this.wait[i] > 0) return;
        this.wait[i] = RAIDERS.every + this.random() * RAIDERS.vary;
        this.fire(i, mark, foe, ours, sea);
      });
    }
    const m = this.past.next();
    m.on = there; Object.assign(m.pose, foe);
    for (let i = 0; i < m.x.length; i++) m.x[i] = this.x[i];
  }

  private feet(p: PlayerSchema, ours: Pose, out: Vec3): Vec3 {
    if (p.frame === FRAME.FOE) return shipToWorld(this.pose, p.x, p.y, p.z, out);
    if (p.frame === FRAME.SHIP) return shipToWorld(ours, p.x, p.y, p.z, out);
    out.x = p.x; out.z = p.z; out.y = p.frame === FRAME.WATER && this.sea ? worldY(p.y, this.sea.height(p.x, p.z)) : p.y;
    return out;
  }
  /** Out of a musket's care: swimmers, unless they are up with a gun of their own. */
  private harmless(p: PlayerSchema): boolean { return p.frame === FRAME.WATER && gunOf(wields(p)) === undefined; }
  /** The nearest of the crew he can see and reach. Nobody shoots at someone below or knocked out, nor at a swimmer who offers no harm. */
  private mark(foe: Pose, ours: Pose, i: number): PlayerSchema | undefined {
    let best: PlayerSchema | undefined, near: number = RAIDERS.range;
    shipToWorld(foe, this.x[i], POSTS[i].y, POSTS[i].z, this.b);
    for (const p of this.st.players.values()) {
      if (this.harmless(p) || (p.frame === FRAME.SHIP && p.y < this.wood[0].def.deck - 0.5) || this.st.hp[p.slot] <= 0) continue;
      const at = this.feet(p, ours, this.c), far = Math.hypot(at.x - this.b.x, at.z - this.b.z);
      if (far < near) { near = far; best = p; }
    }
    return best;
  }
  private fire(i: number, mark: PlayerSchema, foe: Pose, ours: Pose, sea: Sea): void {
    const { a, b, c, d } = this, bell = () => (this.random() + this.random() + this.random() - 1.5) * 2 * RAIDERS.spread;
    shipToWorld(foe, this.x[i], POSTS[i].y + 1.35, POSTS[i].z, a);
    this.feet(mark, ours, c);
    d.x = c.x - a.x; d.y = c.y + 1.1 - a.y; d.z = c.z - a.z;
    const far = Math.hypot(d.x, d.y, d.z), wide = bell() * far, high = bell() * far * 0.6, flat = Math.hypot(d.x, d.z) || 1;
    const dx = d.x + (d.z / flat) * wide, dy = d.y + high, dz = d.z - (d.x / flat) * wide, n = Math.hypot(dx, dy, dz);
    d.x = dx / n; d.y = dy / n; d.z = dz / n;
    this.wood[0].pose = ours;
    let k: ShotNews['k'] = flyBall(a, d, RAIDERS.range + 25, (x, z) => sea.height(x, z), this.wood, b), along = 2, struck: PlayerSchema | undefined;
    for (const p of this.st.players.values()) {
      if (this.st.hp[p.slot] <= 0) continue;
      const at = this.feet(p, ours, c), s = this.harmless(p) ? -1 : passes(a, b, at.x, at.z, at.y, at.y + 1.7, 0.32);
      if (s >= 0 && s < along) { along = s; struck = p; }
    }
    if (struck) { b.x = a.x + (b.x - a.x) * along; b.y = a.y + (b.y - a.y) * along; b.z = a.z + (b.z - a.z) * along; k = 'flesh'; }
    this.send('shot', { t: this.st.t, slot: -1 - i, item: ITEM.RIFLE, a: [a.x, a.y, a.z], b: [b.x, b.y, b.z], k } satisfies ShotNews);
    if (struck) this.hurt(struck, RAIDERS.damage);
  }

  /** Where one of them stands in the world, if he still does. */
  stands(i: number, foe: Pose, out: Vec3): boolean { if (!(this.hp[i] > 0)) return false; shipToWorld(foe, this.x[i], POSTS[i].y, POSTS[i].z, out); return true; }
  sweep(from: Vec3, to: Vec3, radius: number, ago = 0): { id: number; along: number } | undefined {
    const m = this.past.at(ago);
    if (!m.on) return undefined;
    let id = -1, along = 2;
    for (let i = 0; i < POSTS.length; i++) {
      if (this.hp[i] <= 0) continue;
      const at = shipToWorld(m.pose, m.x[i], POSTS[i].y, POSTS[i].z, this.c), s = passes(from, to, at.x, at.z, at.y + 0.1, at.y + RAIDERS.tall, RAIDERS.girth + radius);
      if (s >= 0 && s < along) { along = s; id = i; }
    }
    return id < 0 ? undefined : { id, along };
  }
  strike(id: number, damage: number): void {
    if (this.hp[id] <= 0) return;
    this.hp[id] -= damage;
    if (this.hp[id] > 0) {
      // Any wound spoils his aim, and he must begin it again.
      this.wait[id] = Math.max(this.wait[id], RAIDERS.aim + RAIDERS.flinch);
      if (id > 0) this.bit(MEN.aim << (id - 1), false);
      return;
    }
    this.bit(1 << id, false);
    if (id > 0) this.bit(MEN.aim << (id - 1), false);
  }
}
