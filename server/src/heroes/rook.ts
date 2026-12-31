import {
  BOOTS, CHARGE, FOE_MEN, FRAME, GAFF, HERO, HOOK, LINES, LOAD, OAK, RAIDER, STATION, VERB, WORK, aimAt, aimHook, foeOf, hookFlight, hullHalfWidth, noCatch, onFoe, onShip, worldToShip, wrapAngle,
  type Catch, type PlayerInput, type Vec3,
} from '@dreadmates/shared';
import { chore, type Chore } from '../chores.ts';
import { carry } from '../decks.ts';
import type { Foe } from '../foe.ts';
import type { LootSchema, PlayerSchema, WorkSchema } from '../schema.ts';
import { KIND } from '../targets.ts';
import type { HeroPart, Kit } from './kit.ts';
import { nailed } from './marlow.ts';

/** Rook's hook: what it catches and what it brings in, and the three lines that bring in a whole ship. */
export class Rook implements HeroPart {
  private kit: Kit;
  private eye: Vec3 = { x: 0, y: 0, z: 0 }; private dir: Vec3 = { x: 0, y: 0, z: 0 }; private w: Vec3 = { x: 0, y: 0, z: 0 };
  private caught = noCatch();
  private seen: Catch;
  /** How many steps ago it was that they saw what they threw at. */
  private ago = 0;
  /** Things, people and enemies on their way in along a rope, and how long until the hook has them. */
  private tows: { by: number; item: number; mate: number; man: number; left: number; loot?: LootSchema }[] = [];
  /** Who is being hauled up to an edge, and how long a man has been at their line. */
  private hauled = new Map<number, number>();
  /** Her lines: which raider, the way she will lie, whether she has come alongside, and what her men have to cut. */
  private lines: { f: Foe; w: WorkSchema; side: number; tied: boolean; chores: Chore[] } | undefined;

  constructor(kit: Kit) {
    this.kit = kit;
    const { st, def, pose, sea } = kit;
    this.seen = {
      def, pose, foes: [], trim: 0, afloat: true, loot: st.loot, swimmers: { [Symbol.iterator]: () => st.players.values() as IterableIterator<PlayerSchema> }, level: (x, z) => sea.height(x, z),
      men: (fn) => { for (const f of kit.battle.foes) f.crew?.each((i, at) => fn(f.id * FOE_MEN + i, at.x, at.y, at.z), this.ago); kit.guards.each((i, at) => fn(100 + i, at.x, at.y, at.z), this.ago); },
    };
    kit.battle.tug = (f, dt) => { if (this.lines?.f === f) this.haul(this.lines, dt); };
  }

  press(p: PlayerSchema, i: PlayerInput): boolean {
    const { st, sim } = this.kit, { eye, dir, seen, caught } = this;
    const saw = this.kit.glimpse(p, i);
    Object.assign(eye, saw.eye); this.ago = saw.ago; seen.pose = saw.ours;
    aimAt(i.aimYaw ?? 0, i.aimPitch ?? 0, dir);
    seen.trim = sim.trim; seen.afloat = sim.flood < 1; this.kit.battle.foes.forEach((f, k) => { const o = (seen.foes[k] ??= { trim: 0 }); o.pose = f.boardable ? saw.theirs[k] : undefined; o.trim = f.trim; });
    const got = aimHook(seen, p, eye, dir, caught), flight = hookFlight(caught.far);
    this.kit.tell('hook', got
      ? { t: st.t, slot: p.slot, n: flight, frame: caught.frame, x: caught.x, y: caught.y - (caught.hook === HOOK.HAUL ? 0.3 : 0), z: caught.z, item: caught.item, mate: caught.mate, man: caught.man, hook: caught.hook }
      : { t: st.t, slot: p.slot, n: 18, frame: -1, x: eye.x + dir.x * 19, y: eye.y + dir.y * 19, z: eye.z + dir.z * 19, item: -1, mate: -1, man: -1, hook: 0 });
    if (!got) return false;
    if (!caught.hook) { this.tows.push({ by: p.slot, item: caught.item, mate: caught.mate, man: caught.man, left: flight / 60, loot: st.loot[caught.item] }); return true; }
    // The step takes them there when the flight is over. Someone going to another space belongs to it from now on, so their own screen knows in time.
    p.knack = flight; p.hook = caught.hook;
    if (p.frame !== caught.frame) this.cross(p, caught.frame);
    p.ax = caught.x; p.ay = caught.y; p.az = caught.z;
    return true;
  }
  /** They fell or stepped into another space while the hook was in the air: it has nothing to pull on. */
  moved(p: PlayerSchema): void { if (p.hook && p.hook !== HOOK.FLUNG) { p.hook = HOOK.NONE; p.knack = 0; } this.hauled.delete(p.slot); }
  /** Into another space, on the rope already, and still where they were in the world, with the way they had. */
  private cross(p: PlayerSchema, frame: number): void {
    const w = this.w, to = this.kit.hull(frame);
    this.kit.where(p, w);
    carry(p, this.kit.hull(p.frame), to);
    if (to) worldToShip(to.pose, w.x, w.y, w.z, w);
    p.frame = frame; p.x = w.x; p.y = w.y; p.z = w.z; p.vy = 0;
    p.station = STATION.ROPE; p.grounded = false;
  }

  step(dt: number): void {
    for (let k = this.tows.length - 1; k >= 0; k--) if (!this.tow(this.tows[k], dt)) this.tows.splice(k, 1);
    for (const p of this.kit.st.players.values()) if (p.hero === HERO.ROOK) this.boots(p, dt);
  }

  // On the way over.

  /** Nix's whirlpool, if it has this ship. Her men have all they can do to keep their feet. */
  private spun(frame: number): WorkSchema | undefined { const w = this.kit.work(WORK.MAW); return w && onFoe(frame) && w.n >> foeOf(frame) & 1 ? w : undefined; }
  /** Someone hauling up to an edge: a man who stands there may cut the line, and whoever is in the way when the boots come down is sorry. */
  private boots(p: PlayerSchema, dt: number): void {
    const was = this.hauled.get(p.slot);
    if (p.station === STATION.ROPE) {
      if (p.hook !== HOOK.HAUL || p.knack > 0 || onShip(p.frame)) return;
      const f = this.kit.battle.foes[foeOf(p.frame)], man = this.spun(p.frame) ? -1 : f?.crew?.fencers.beside(p.ax, p.az, BOOTS.cutter, (i) => f.crew!.up(i)) ?? -1, at = man < 0 ? 0 : (was ?? 0) + dt;
      this.hauled.set(p.slot, at);
      if (at < BOOTS.cut) return;
      f!.crew!.fencers.hew(man);
      p.station = STATION.NONE; p.hook = HOOK.NONE; p.vx *= 0.3; p.vz *= 0.3; p.vy = 0;
      this.hauled.delete(p.slot);
      this.kit.tell('able', { t: this.kit.st.t, hero: HERO.ROOK, k: 'cut', slot: p.slot });
      return;
    }
    if (was === undefined) return;
    if (p.station !== STATION.NONE || p.hook === HOOK.NONE && !p.grounded) { this.hauled.delete(p.slot); return; }
    if (!p.grounded) return;
    this.hauled.delete(p.slot);
    this.land(p);
  }
  private land(p: PlayerSchema): void {
    const at = this.kit.where(p, { x: 0, y: 0, z: 0 }), sunk = this.spun(p.frame);
    let n = 0;
    at.y += 0.9;
    this.kit.near(at, BOOTS.reach, (f) => {
      n++;
      const d = Math.hypot(f.at.x - at.x, f.at.z - at.z) || 1;
      f.list.feel?.(f.id, VERB.PUSH, BOOTS.shove, 0.35, p.slot, at);
      if (sunk && f.list.kind === KIND.MEN) { this.overboard(p, f.list as unknown as { strike(i: number, by: number): void }, f.id, f.at, (f.at.x - at.x) / d, (f.at.z - at.z) / d); return; }
      const iron = nailed(this.kit, f.list, f.id);
      if (iron) { this.kit.pair('nailed', iron.slot, p.slot, at); f.list.strike(f.id, 1e3, 0, 0, p.slot, true); return; }
      f.list.strike(f.id, BOOTS.harm, (f.at.x - at.x) / d * 3, (f.at.z - at.z) / d * 3, p.slot, true);
      this.kit.harm(p.slot, BOOTS.harm);
    }, KIND.MEN | KIND.GUARDS | KIND.BEASTS);
    if (n && sunk) this.kit.pair('sinker', p.slot, sunk.slot, at);
    this.kit.tell('able', { t: this.kit.st.t, hero: HERO.ROOK, k: 'boots', slot: p.slot, x: at.x, y: at.y - 0.9, z: at.z, n });
  }
  /** Off his own deck and into the sea. */
  private overboard(p: PlayerSchema, list: { strike(i: number, by: number): void }, id: number, at: Vec3, dx: number, dz: number): void {
    this.kit.tell('able', { t: this.kit.st.t, hero: HERO.ROOK, k: 'overboard', slot: p.slot, foe: this.kit.battle.foes.findIndex((f) => f.crew as unknown === list), man: id, x: at.x, y: at.y, z: at.z, dx, dz });
    list.strike(id, 1e3);
    this.kit.harm(p.slot, 60);
  }

  /** Bring something in. False when there is no more to be done. */
  private tow(a: (typeof this.tows)[number], dt: number): boolean {
    if ((a.left -= dt) > 0) return true;
    const { st, haul } = this.kit, p = this.kit.who(a.by);
    if (!p || p.station === STATION.DOWN || a.left < -5) return false;
    if (a.man >= 0) { this.gaff(p, a.man); return false; }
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
  /** The hook has a man by the belt. Off his feet he comes, and one who was already badly hurt comes right over the rail. */
  private gaff(p: PlayerSchema, man: number): void {
    const from = this.kit.where(p, { x: 0, y: 0, z: 0 }), guard = man >= 100, f = this.kit.battle.foes[Math.floor(man / FOE_MEN)], id = guard ? man - 100 : man % FOE_MEN, list = guard ? this.kit.guards : f?.crew;
    let at: Vec3 | undefined;
    list?.each((i, o) => { if (i === id) at = { ...o }; });
    if (!list || !at) return;
    const dx = from.x - at.x, dz = from.z - at.z, far = Math.hypot(dx, dz) || 1;
    if (!guard && p.frame !== f.frame && f.crew!.health(id) <= GAFF.spent) return this.overboard(p, f.crew!, id, at, dx / far, dz / far);
    list.strike(id, GAFF.harm, 0, 0, p.slot);
    list.feel(id, VERB.PULL, GAFF.drag, GAFF.seconds, p.slot, from);
    list.feel(id, VERB.HOLD, 1, GAFF.seconds + 0.9, p.slot, from);
    this.kit.harm(p.slot, GAFF.harm);
  }

  // All aboard.

  private quarry(p: PlayerSchema): Foe | undefined { return this.kit.battle.nearest(this.kit.where(p, this.w), (f) => f.boardable && Math.hypot(f.x - this.w.x, f.z - this.w.z) < LINES.reach); }
  may(p: PlayerSchema): string | undefined {
    if (p.frame === FRAME.LAND) return this.beast(p) ? undefined : 'No raider within reach';
    if (this.kit.sim.flood >= 1) return 'We have no ship to tie her to';
    return this.quarry(p) ? undefined : 'No raider within reach';
  }
  /** Ashore the lines go round the nearest thing that bites. */
  private beast(p: PlayerSchema): { id: number; at: Vec3 } | undefined {
    let best: { id: number; at: Vec3 } | undefined, near = 25;
    const at = this.kit.where(p, { x: 0, y: 0, z: 0 });
    this.kit.near(at, 25, (f) => { if (f.list === this.kit.guards && f.far < near) { near = f.far; best = { id: f.id, at: { ...f.at } }; } }, KIND.GUARDS);
    return best;
  }
  ult(p: PlayerSchema): void {
    const { calling, t } = this.kit.st, seconds = calling.until - t;
    if (p.frame === FRAME.LAND) {
      const b = this.beast(p);
      if (!b) return this.kit.end(p.slot);
      this.kit.guards.feel(b.id, VERB.HOLD, 1, seconds, p.slot, this.kit.where(p, this.w));
      this.kit.put({ kind: WORK.LINES, slot: p.slot, frame: FRAME.LAND, x: b.at.x, y: b.at.y, z: b.at.z, n: 7, seconds });
      return;
    }
    const f = this.quarry(p);
    if (!f || this.kit.sim.flood >= 1) return this.kit.end(p.slot);
    const l = worldToShip(this.kit.pose, f.x, 0, f.z, this.w), side = l.x < 0 ? -1 : 1, w = this.kit.put({ kind: WORK.LINES, slot: p.slot, frame: f.frame, x: 0, y: RAIDER.deck, z: 0, yaw: side, n: 7, seconds });
    if (!w) return this.kit.end(p.slot);
    this.lines = { f, w, side, tied: false, chores: [] };
  }
  over(): void {
    const l = this.lines, w = this.kit.work(WORK.LINES);
    if (w) this.kit.clear(w);
    this.lines = undefined;
    if (!l) return;
    const all = l.f.crew?.fencers.chores;
    if (all) for (const c of l.chores) { const i = all.indexOf(c); if (i >= 0) all.splice(i, 1); }
  }
  /** One step of hauling: she swings round to lie along our side, and comes in until the two touch. */
  private haul(l: NonNullable<Rook['lines']>, dt: number): void {
    const { f, w, side } = l, { sim, def } = this.kit;
    if (!f.boardable || sim.flood >= 1) return this.kit.end(w.slot);
    const strength = ((w.n & 1) + (w.n >> 1 & 1) + (w.n >> 2 & 1)) / 3, sin = Math.sin(sim.heading), cos = Math.cos(sim.heading), off = side * (def.beam + RAIDER.beam + LINES.gap);
    const dx = sim.x + cos * off - f.x, dz = sim.z - sin * off - f.z, far = Math.hypot(dx, dz), by = Math.min(far, Math.min(LINES.haul, 1.5 + far * 1.4) * (0.4 + 0.6 * strength) * dt);
    if (far > 1e-3) { f.x += dx / far * by; f.z += dz / far * by; }
    // The lines hold her to a ship under way too: she is carried along with us, or she would never come the last metre.
    f.x += sin * sim.speed * dt; f.z += cos * sim.speed * dt;
    // Whichever way round she lies already.
    const turn = wrapAngle(sim.heading - f.heading), to = Math.abs(turn) < Math.PI / 2 ? turn : wrapAngle(turn + Math.PI);
    f.heading = wrapAngle(f.heading + to * (1 - Math.exp(-1.6 * dt))); f.turn = 0;
    f.speed *= Math.exp(-3 * dt); f.pace = 0;
    if (sim.speed > LINES.tow) sim.speed += (LINES.tow - sim.speed) * (1 - Math.exp(-1.5 * dt));
    if (!l.tied && far < 1.2) this.tie(l);
    const wall = this.kit.work(WORK.BULWARK);
    if (l.tied && wall && onShip(wall.frame) && wall.yaw === side) this.gangway(l, wall);
  }
  /** The two come together with a crunch, and nobody aboard her keeps his feet. */
  private tie(l: NonNullable<Rook['lines']>): void {
    const { f, w } = l, hers = worldToShip(f.pose, this.kit.sim.x, 0, this.kit.sim.z, this.w).x < 0 ? -1 : 1;
    l.tied = true;
    f.crew?.each((i) => f.crew!.feel(i, VERB.HOLD, 1, LINES.stagger, w.slot, f.pose));
    const chop = (i: number): void => {
      const c = chore(hers * (hullHalfWidth(RAIDER, LINES.at[i]) - 0.6), RAIDER.deck, LINES.at[i], LINES.cut, () => {
        w.n &= ~(1 << i);
        this.kit.tell('able', { t: this.kit.st.t, hero: HERO.ROOK, k: 'chopped', slot: w.slot, i });
        if (!w.n) this.kit.end(w.slot); else if (this.lines === l) chop(i + 1);
      });
      l.chores.push(c); f.crew?.fencers.chores.push(c);
    };
    // One man at a time takes the axe to them, and the rest stay at their guns.
    chop(0);
    this.kit.tell('able', { t: this.kit.st.t, hero: HERO.ROOK, k: 'crunch', slot: w.slot, side: l.side });
  }
  /** Tully's wall falls across, and flattens whoever stands under it. */
  private gangway(l: NonNullable<Rook['lines']>, wall: WorkSchema): void {
    const { f, w } = l;
    this.kit.pair('gangway', w.slot, wall.slot, f.pose);
    this.kit.tell('able', { t: this.kit.st.t, hero: HERO.TULLY, k: 'gangway', slot: wall.slot, side: wall.yaw });
    this.kit.clear(wall);
    f.crew?.each((i) => { f.crew!.strike(i, OAK.fall, 0, 0, wall.slot, true); f.crew!.feel(i, VERB.HOLD, 1, OAK.flat, wall.slot, f.pose); });
  }
}
