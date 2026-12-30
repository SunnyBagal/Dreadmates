import {
  CHARGE, EYE, FRAME, HOOK, LOAD, STATION, aimAt, aimHook, hookFlight, noCatch, worldToShip,
  type Catch, type PlayerInput, type Vec3,
} from '@dreadmates/shared';
import { carry } from '../decks.ts';
import type { LootSchema, PlayerSchema } from '../schema.ts';
import type { HeroPart, Kit } from './kit.ts';

/** Rook's hook: what it catches, and what it brings in. */
export class Rook implements HeroPart {
  private kit: Kit;
  private eye: Vec3 = { x: 0, y: 0, z: 0 }; private dir: Vec3 = { x: 0, y: 0, z: 0 }; private w: Vec3 = { x: 0, y: 0, z: 0 };
  private caught = noCatch();
  private seen: Catch;
  /** Things and people on their way in along a rope, and how long until the hook has them. */
  private tows: { by: number; item: number; mate: number; left: number; loot?: LootSchema }[] = [];

  constructor(kit: Kit) {
    this.kit = kit;
    const { st, def, pose, sea } = kit;
    this.seen = { def, pose, foes: [], trim: 0, afloat: true, loot: st.loot, swimmers: { [Symbol.iterator]: () => st.players.values() as IterableIterator<PlayerSchema> }, level: (x, z) => sea.height(x, z) };
  }

  press(p: PlayerSchema, i: PlayerInput): boolean {
    const { st, sim } = this.kit, { eye, dir, seen, caught } = this;
    this.kit.where(p, eye);
    eye.y += EYE;
    aimAt(i.aimYaw ?? 0, i.aimPitch ?? 0, dir);
    seen.trim = sim.trim; seen.afloat = sim.flood < 1; this.kit.battle.foes.forEach((f, i) => { const o = (seen.foes[i] ??= { trim: 0 }); o.pose = f.boardable ? f.pose : undefined; o.trim = f.trim; });
    const got = aimHook(seen, p, eye, dir, caught), flight = hookFlight(caught.far);
    this.kit.tell('hook', got
      ? { t: st.t, slot: p.slot, n: flight, frame: caught.frame, x: caught.x, y: caught.y - (caught.hook === HOOK.HAUL ? 0.3 : 0), z: caught.z, item: caught.item, mate: caught.mate, hook: caught.hook }
      : { t: st.t, slot: p.slot, n: 18, frame: -1, x: eye.x + dir.x * 19, y: eye.y + dir.y * 19, z: eye.z + dir.z * 19, item: -1, mate: -1, hook: 0 });
    if (!got) return false;
    if (!caught.hook) { this.tows.push({ by: p.slot, item: caught.item, mate: caught.mate, left: flight / 60, loot: st.loot[caught.item] }); return true; }
    // The step takes them there when the flight is over. Someone going to another space belongs to it from now on, so their own screen knows in time.
    p.knack = flight; p.hook = caught.hook;
    if (p.frame !== caught.frame) this.cross(p, caught.frame);
    p.ax = caught.x; p.ay = caught.y; p.az = caught.z;
    return true;
  }
  /** They fell or stepped into another space while the hook was in the air: it has nothing to pull on. */
  moved(p: PlayerSchema): void { if (p.hook && p.hook !== HOOK.FLUNG) { p.hook = HOOK.NONE; p.knack = 0; } }
  /** Into another space, on the rope already, and still where they were in the world, with the way they had. */
  private cross(p: PlayerSchema, frame: number): void {
    const w = this.w, to = this.kit.hull(frame);
    this.kit.where(p, w);
    carry(p, this.kit.hull(p.frame), to);
    if (to) worldToShip(to.pose, w.x, w.y, w.z, w);
    p.frame = frame; p.x = w.x; p.y = w.y; p.z = w.z; p.vy = 0;
    p.station = STATION.ROPE; p.grounded = false;
  }

  ult(_p: PlayerSchema): void {}

  step(dt: number): void { for (let k = this.tows.length - 1; k >= 0; k--) if (!this.tow(this.tows[k], dt)) this.tows.splice(k, 1); }

  /** Bring something in. False when there is no more to be done. */
  private tow(a: (typeof this.tows)[number], dt: number): boolean {
    if ((a.left -= dt) > 0) return true;
    const { st, haul } = this.kit, p = this.kit.who(a.by);
    if (!p || p.station === STATION.DOWN || a.left < -5) return false;
    if (a.mate >= 0) { const o = this.kit.who(a.mate); if (o) { this.kit.line(o, 5); this.kit.charge(a.by, CHARGE.rescue); } return false; }
    const l = a.loot!;
    if (!l.kind || l.by || l.deep || l.frame !== FRAME.WATER) return false;
    const w = this.w;
    this.kit.where(p, w);
    const dx = w.x - l.x, dz = w.z - l.z, far = Math.hypot(dx, dz) || 1e-6, by = 14 * dt;
    // With their hands full it is left floating beside them.
    if (far < (p.load ? 3.2 : 1.6)) { if (!p.load || p.load === LOAD.BUCKET) { p.load = 0; haul.take(p, a.item); } return false; }
    l.x += (dx / far) * by; l.z += (dz / far) * by;
    st.loot[a.item].yaw += dt;
    return true;
  }
}
