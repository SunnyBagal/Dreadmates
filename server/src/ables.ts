import {
  COOL, EYE, FRAME, HERO, HOOK, LOAD, SLAP, STATION, STREAM, aimAt, aimHook, aimPatch, hookFlight, noCatch, onFoe, onShip, ride, shipToWorld, worldToShip, worldY,
  type Catch, type PlayerInput, type Pose, type Sea, type ShipDef, type Vec3,
} from '@dreadmates/shared';
import type { Battle, Sim } from './battle.ts';
import { carry, type Hull } from './decks.ts';
import type { Haul } from './haul.ts';
import { FlowSchema, type HoleSchema, type LootSchema, type PlayerSchema, type VoyageState } from './schema.ts';

export interface AbleWorld {
  st: VoyageState; def: ShipDef; sim: Sim; pose: Pose; sea: Sea; battle: Battle; haul: Haul;
  tell(type: string, m: unknown): void;
  /** Close a hole for good. */
  seal(hole: HoleSchema): void;
  /** Haul a swimmer in on a line for so many seconds. */
  line(p: PlayerSchema, seconds: number): void;
  /** The ship this space belongs to, ours or hers. */
  hull(frame: number): Hull | undefined;
  /** Is she there, and not going down? */
  afloat(h: Hull): boolean;
}

/** The server's side of the four abilities: what a hook, a patch or a current really does. The room calls in for every fresh press, and once a step. */
export class Ables {
  private world: AbleWorld;
  private eye: Vec3 = { x: 0, y: 0, z: 0 }; private dir: Vec3 = { x: 0, y: 0, z: 0 }; private w: Vec3 = { x: 0, y: 0, z: 0 };
  private caught = noCatch();
  private seen: Catch;
  private patches: { hole: number; left: number }[] = [];
  /** Things and people on their way in along a rope, and how long until the hook has them. */
  private tows: { by: number; item: number; mate: number; left: number; loot?: LootSchema }[] = [];
  /** Seconds each link of a current has left. */
  private life = new Float32Array(STREAM.links);
  private next = 0;
  private trail = new Map<number, Vec3>();

  constructor(world: AbleWorld) {
    this.world = world;
    const { st, def, pose, sea } = world;
    for (let i = 0; i < STREAM.links; i++) { const f = new FlowSchema(); f.on = f.x = f.y = f.z = f.dx = f.dy = f.dz = 0; st.flows.push(f); }
    this.seen = { def, pose, foes: [], trim: 0, afloat: true, loot: st.loot, swimmers: { [Symbol.iterator]: () => st.players.values() as IterableIterator<PlayerSchema> }, level: (x, z) => sea.height(x, z) };
  }

  /** Someone pressed the key, and it was ready. The shared step has already done its part. */
  press(p: PlayerSchema, i: PlayerInput): void {
    if (p.hero === HERO.ROOK) this.grapple(p, i);
    else if (p.hero === HERO.TULLY) this.patch(p, i);
  }

  private grapple(p: PlayerSchema, i: PlayerInput): void {
    const { st, sim } = this.world, { eye, dir, seen, caught } = this;
    this.where(p, eye);
    eye.y += EYE;
    aimAt(i.aimYaw ?? 0, i.aimPitch ?? 0, dir);
    seen.trim = sim.trim; seen.afloat = sim.flood < 1; this.world.battle.foes.forEach((f, i) => { const o = (seen.foes[i] ??= { trim: 0 }); o.pose = f.boardable ? f.pose : undefined; o.trim = f.trim; });
    const got = aimHook(seen, p, eye, dir, caught), flight = hookFlight(caught.far);
    this.world.tell('hook', got
      ? { t: st.t, slot: p.slot, n: flight, frame: caught.frame, x: caught.x, y: caught.y - (caught.hook === HOOK.HAUL ? 0.3 : 0), z: caught.z, item: caught.item, mate: caught.mate, hook: caught.hook }
      : { t: st.t, slot: p.slot, n: 18, frame: -1, x: eye.x + dir.x * 19, y: eye.y + dir.y * 19, z: eye.z + dir.z * 19, item: -1, mate: -1, hook: 0 });
    if (!got) return;
    p.cool = COOL.grapple;
    if (!caught.hook) { this.tows.push({ by: p.slot, item: caught.item, mate: caught.mate, left: flight / 60, loot: st.loot[caught.item] }); return; }
    // The step takes them there when the flight is over. Someone going to another space belongs to it from now on, so their own screen knows in time.
    p.knack = flight; p.hook = caught.hook;
    if (p.frame !== caught.frame) this.over(p, caught.frame);
    p.ax = caught.x; p.ay = caught.y; p.az = caught.z;
  }
  /** They fell or stepped into another space while the hook was in the air: it has nothing to pull on. */
  moved(p: PlayerSchema): void { if (p.hero === HERO.ROOK && p.hook && p.hook !== HOOK.FLUNG) { p.hook = HOOK.NONE; p.knack = 0; } }
  /** Someone's feet, in the world. */
  private where(p: PlayerSchema, out: Vec3): void {
    const on = this.world.hull(p.frame);
    if (on) { shipToWorld(on.pose, p.x, p.y, p.z, out); return; }
    out.x = p.x; out.z = p.z; out.y = p.frame === FRAME.WATER ? worldY(p.y, this.world.sea.height(p.x, p.z)) : p.y;
  }
  /** Into another space, on the rope already, and still where they were in the world, with the way they had. */
  private over(p: PlayerSchema, frame: number): void {
    const w = this.w, to = this.world.hull(frame);
    this.where(p, w);
    carry(p, this.world.hull(p.frame), to);
    if (to) worldToShip(to.pose, w.x, w.y, w.z, w);
    p.frame = frame; p.x = w.x; p.y = w.y; p.z = w.z; p.vy = 0;
    p.station = STATION.ROPE; p.grounded = false;
  }

  private patch(p: PlayerSchema, i: PlayerInput): void {
    const { st, pose, sea } = this.world, w = this.w;
    if (p.frame === FRAME.LAND || onFoe(p.frame)) return;
    if (onShip(p.frame)) { w.x = p.x; w.y = p.y; w.z = p.z; } else worldToShip(pose, p.x, worldY(p.y, sea.height(p.x, p.z)), p.z, w);
    const hole = aimPatch(st.holes, w, onShip(p.frame) ? i.yaw : i.yaw - pose.heading, (h) => this.patches.some((a) => a.hole === h));
    if (hole < 0) return;
    p.cool = COOL.patch;
    this.patches.push({ hole, left: SLAP.flight });
    const h = st.holes[hole];
    this.world.tell('patch', { t: st.t, slot: p.slot, hole, x: h.x, y: h.y, z: h.z });
  }

  /** Once a step, after everybody has moved. */
  step(dt: number): void {
    const { st } = this.world;
    for (let k = this.patches.length - 1; k >= 0; k--) {
      const a = this.patches[k];
      if ((a.left -= dt) > 0) continue;
      this.patches.splice(k, 1);
      const h = st.holes[a.hole];
      if (h.open) this.world.seal(h);
    }
    for (let k = this.tows.length - 1; k >= 0; k--) if (!this.tow(this.tows[k], dt)) this.tows.splice(k, 1);
    this.current(dt);
  }
  private who(slot: number): PlayerSchema | undefined { for (const p of this.world.st.players.values()) if (p.slot === slot) return p; return undefined; }

  /** Bring something in. False when there is no more to be done. */
  private tow(a: (typeof this.tows)[number], dt: number): boolean {
    if ((a.left -= dt) > 0) return true;
    const { st, haul } = this.world, p = this.who(a.by);
    if (!p || p.station === STATION.DOWN || a.left < -5) return false;
    if (a.mate >= 0) { const o = this.who(a.mate); if (o) this.world.line(o, 5); return false; }
    const l = a.loot!;
    if (!l.kind || l.by || l.deep || l.frame !== FRAME.WATER) return false;
    const w = this.w;
    this.where(p, w);
    const dx = w.x - l.x, dz = w.z - l.z, far = Math.hypot(dx, dz) || 1e-6, by = 14 * dt;
    // With their hands full it is left floating beside them.
    if (far < (p.load ? 3.2 : 1.6)) { if (!p.load || p.load === LOAD.BUCKET) { p.load = 0; haul.take(p, a.item); } return false; }
    l.x += (dx / far) * by; l.z += (dz / far) * by;
    st.loot[a.item].yaw += dt;
    return true;
  }

  /** The water Nix leaves behind, and what it carries off. */
  private current(dt: number): void {
    const { st } = this.world, f = st.flows;
    let any = false;
    for (let i = 0; i < f.length; i++) if (f[i].on) { if ((this.life[i] -= dt) <= 0) f[i].on = 0; else any = true; }
    for (const p of st.players.values()) {
      if (p.hero !== HERO.NIX) continue;
      if (!(p.knack > 0) || p.frame !== FRAME.WATER) { this.trail.delete(p.slot); continue; }
      const last = this.trail.get(p.slot);
      if (!last) { this.trail.set(p.slot, { x: p.x, y: p.y, z: p.z }); continue; }
      const dx = p.x - last.x, dy = p.y - last.y, dz = p.z - last.z, far = Math.hypot(dx, dy, dz);
      if (far < STREAM.link) continue;
      const n = this.next++ % f.length, a = f[n];
      a.x = last.x; a.y = last.y; a.z = last.z; a.dx = dx / far; a.dy = dy / far; a.dz = dz / far; a.on = 1; this.life[n] = STREAM.lasts;
      last.x = p.x; last.y = p.y; last.z = p.z;
    }
    if (!any) return;
    for (const p of st.players.values()) ride(f, p, dt);
    for (const a of st.loot) {
      if (!a.kind || a.by || a.deep || a.frame !== FRAME.WATER) continue;
      for (let i = 0; i < f.length; i++) { const o = f[i]; if (o.on && o.y > -3.5 && (o.x - a.x) ** 2 + (o.z - a.z) ** 2 < STREAM.wide * STREAM.wide) { a.x += o.dx * STREAM.flow * 0.8 * dt; a.z += o.dz * STREAM.flow * 0.8 * dt; break; } }
    }
  }
}
