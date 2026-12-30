import { BOON, BODIES, FRAME, HERO, OAK, SPARE, STATION, WORK, hullHalfWidth, onShip, railTop, worldToShip, type PlayerInput, type Shot, type Vec3 } from '@dreadmates/shared';
import type { PlayerSchema, WorkSchema } from '../schema.ts';
import type { HeroPart, Kit } from './kit.ts';

const vec = (): Vec3 => ({ x: 0, y: 0, z: 0 });
/** Tully: a wall where there was none, and a ship that will not go down. */
export class Tully implements HeroPart {
  private kit: Kit;
  private spared = false;
  private a = vec(); private b = vec();
  constructor(kit: Kit) {
    this.kit = kit;
    kit.battle.shield = (s, at) => this.stops(s, at);
    for (const f of kit.battle.foes) if (f.crew) f.crew.cover = (a, b) => this.cover(a, b);
    kit.guards.onWall = () => this.struck();
  }

  // The bulwark.

  press(p: PlayerSchema, i: PlayerInput): boolean {
    const { kit } = this;
    if (kit.work(WORK.BULWARK) || p.station === STATION.CLIMB_HULL) return false;
    if (onShip(p.frame)) {
      if (kit.sim.flood >= 1) return false;
      // The side they look over, or the one they stand by when they look along her.
      const across = Math.sin((i.aimYaw ?? 0) - kit.pose.heading), side = Math.abs(across) > 0.3 ? Math.sign(across) : p.x < 0 ? -1 : 1;
      if (!kit.put({ kind: WORK.BULWARK, slot: p.slot, frame: FRAME.SHIP, x: 0, y: kit.def.deck, z: 0, yaw: side, n: OAK.balls, seconds: 10 })) return false;
      kit.battle.timbers.shut = side;
    } else if (p.frame === FRAME.LAND && p.grounded) {
      const yaw = i.aimYaw ?? 0, x = p.x + Math.sin(yaw) * OAK.ahead, z = p.z + Math.cos(yaw) * OAK.ahead;
      if (!kit.put({ kind: WORK.BULWARK, slot: p.slot, frame: FRAME.LAND, x, y: p.y, z, yaw, n: OAK.blows, seconds: 10 })) return false;
      for (let k = -2; k <= 2; k++) { const off = k / 2 * OAK.half; kit.guards.wall.push({ x: x + Math.cos(yaw) * off, z: z - Math.sin(yaw) * off, r: 0.5 }); }
    } else return false;
    kit.tell('able', { t: kit.st.t, hero: HERO.TULLY, k: 'up', slot: p.slot });
    return true;
  }
  private get wall(): WorkSchema | undefined { const w = this.kit.work(WORK.BULWARK); return w && onShip(w.frame) ? w : undefined; }
  /** One ball, or one blow, the less that it can take. */
  private struck(): void {
    const w = this.kit.work(WORK.BULWARK);
    if (!w) return;
    w.n = Math.max(0, w.n - 1);
    this.kit.charge(w.slot, 2);
    this.kit.tell('able', { t: this.kit.st.t, hero: HERO.TULLY, k: w.n ? 'thud' : 'split', slot: w.slot });
    if (!w.n) this.kit.clear(w);
  }
  /** Did this ball come at us from the side it stands on? */
  private stops(s: Shot, at: Vec3): boolean {
    const w = this.wall, h = this.kit.pose.heading;
    if (!w) return false;
    const across = Math.cos(h) * s.vx - Math.sin(h) * s.vz, along = Math.sin(h) * s.vx + Math.cos(h) * s.vz, side = Math.abs(across) > Math.abs(along) * 0.25 ? -Math.sign(across) : Math.sign(at.x);
    if (side !== w.yaw) return false;
    this.struck();
    return true;
  }
  /** How far along the way from `a` to `b` a musket ball meets it, or 2. */
  private cover(a: Vec3, b: Vec3): number {
    const w = this.wall, { def, pose } = this.kit;
    if (!w) return 2;
    const p = worldToShip(pose, a.x, a.y, a.z, this.a), q = worldToShip(pose, b.x, b.y, b.z, this.b), at = def.beam;
    if (p.x * w.yaw <= at || q.x * w.yaw >= at) return 2;
    const k = (p.x * w.yaw - at) / (p.x * w.yaw - q.x * w.yaw), y = p.y + (q.y - p.y) * k, z = p.z + (q.z - p.z) * k;
    return z > def.stern && z < def.bow && hullHalfWidth(def, z) > 0.5 && y < railTop(def, z) - def.rail + OAK.high ? k : 2;
  }

  step(dt: number): void {
    const w = this.kit.work(WORK.BULWARK), { timbers } = this.kit.battle;
    timbers.shut = w && onShip(w.frame) ? w.yaw : 0;
    if ((!w || onShip(w.frame)) && this.kit.guards.wall.length) this.kit.guards.wall.length = 0;
    const { sim } = this.kit;
    // Up she comes, and the sea pours off her.
    if (this.spared) sim.flood = Math.max(Math.min(sim.flood, SPARE.dry), sim.flood - SPARE.drain * (sim.flood > 1 ? 2.5 : 1) * dt);
  }

  // Not today.

  may(p: PlayerSchema): string | undefined {
    const at = this.kit.where(p, this.a), { pose, sim } = this.kit;
    return Math.hypot(at.x - pose.x, at.z - pose.z) > 40 ? 'Too far from the ship' : sim.flood > 1.7 ? 'Too late, she is gone' : undefined;
  }
  ult(p: PlayerSchema): void {
    const { st, def, battle } = this.kit, seconds = st.calling.until - st.t;
    this.spared = battle.timbers.held = true;
    this.kit.put({ kind: WORK.SPARED, slot: p.slot, frame: FRAME.SHIP, x: 0, y: def.deck, z: 0, seconds });
    for (const o of st.players.values()) { if (st.hp[o.slot] <= 0) this.kit.raise(o); this.kit.boon(o.slot, BOON.SPARED, seconds); }
  }
  over(): void {
    const { timbers } = this.kit.battle, w = this.kit.work(WORK.SPARED), due = Math.round(timbers.owed * SPARE.due);
    if (w) this.kit.clear(w);
    this.spared = timbers.held = false; timbers.owed = 0;
    for (let s = 0; s < BODIES; s++) this.kit.boon(s, BOON.SPARED, 0);
    for (let i = 0; i < due; i++) this.kit.battle.breach(i % 2 ? -1 : 1, -3 + i * 1.7);
    this.kit.tell('able', { t: this.kit.st.t, hero: HERO.TULLY, k: 'due', slot: 0, n: due });
  }
  /** While she holds, nobody can be felled. */
  soften(p: PlayerSchema, by: number): number { return this.spared ? Math.min(by, this.kit.st.hp[p.slot] - 1) : by; }
}
