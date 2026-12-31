import { BOMB, FOG, FRAME, HERO, RAIDER, VERB, WORK, bombAt, bombAway, deckHeight, fogAt, flyBall, groundHeight, hullHalfWidth, shipToWorld, worldToShip, type PlayerInput, type Timber, type Vec3 } from '@dreadmates/shared';
import type { Foe } from '../foe.ts';
import type { Seeming } from '../ruses.ts';
import type { PlayerSchema, WorkSchema } from '../schema.ts';
import { KIND, type Targets } from '../targets.ts';
import type { HeroPart, Kit } from './kit.ts';

const vec = (): Vec3 => ({ x: 0, y: 0, z: 0 });
const NOWHERE = { x: 1e6, y: 0, z: 0, heading: 0, pitch: 0, roll: 0 };
/** Seconds between one breath of it and the next. */
const BREATH = 0.5;

/** Smoke: the bomb, and the great fog. */
export class Smoke implements HeroPart {
  private kit: Kit;
  private flight: { slot: number; from: Vec3; v: Vec3; age: number; /** How many steps behind the room its thrower saw. */ ago: number } | undefined;
  private ball: WorkSchema | undefined;
  /** Whom this one has caught already, and when each breathes it again. */
  private caught = new Map<Targets, Map<number, number>>();
  private wood: Timber[];
  /** Where each raider last saw us, and since when she has not. */
  private last: Seeming[]; private since: number[];
  private a = vec(); private b = vec(); private d = vec(); private l = vec();

  constructor(kit: Kit) {
    this.kit = kit; this.wood = [{ def: kit.def, pose: kit.pose }, ...kit.battle.foes.map((f) => ({ def: RAIDER, pose: f.pose }))];
    this.last = kit.battle.foes.map(() => ({ x: 0, z: 0, heading: 0, speed: 0 })); this.since = kit.battle.foes.map(() => 0);
    // Every gun of ours is a glow in the fog, and tells them where we are.
    kit.battle.fired.push(() => {
      const w = kit.work(WORK.FOG);
      if (!w) return;
      for (const f of kit.battle.foes) this.seen(f);
      kit.tell('able', { t: kit.st.t, hero: HERO.SMOKE, k: 'glow', slot: w.slot, x: kit.sim.x, z: kit.sim.z });
    });
  }

  // The smoke bomb.

  press(p: PlayerSchema, i: PlayerInput): boolean {
    if (this.flight) return false;
    const { kit } = this, from = vec(), v = vec(), { ago } = kit.glimpse(p, i);
    kit.sight(p, i, from, this.d); bombAway(this.d, v);
    this.flight = { slot: p.slot, from, v, age: 0, ago };
    kit.tell('able', { t: kit.st.t, hero: HERO.SMOKE, k: 'throw', slot: p.slot, x: from.x, y: from.y, z: from.z, vx: v.x, vy: v.y, vz: v.z });
    return true;
  }
  private fly(dt: number): void {
    const s = this.flight;
    if (!s) return;
    const { a, b, d, kit } = this;
    bombAt(s.from, s.v, s.age, a); bombAt(s.from, s.v, (s.age += dt), b);
    let due = s.age >= BOMB.fuse;
    kit.near(b, BOMB.near, () => { due = true; }, KIND.MEN | KIND.GUARDS | KIND.BEASTS, s.ago);
    if (!due) {
      d.x = b.x - a.x; d.y = b.y - a.y; d.z = b.z - a.z;
      const n = Math.hypot(d.x, d.y, d.z) || 1e-6; d.x /= n; d.y /= n; d.z /= n;
      for (const f of kit.battle.foes) this.wood[f.id + 1].pose = f.boardable ? kit.lain(f.id, s.ago) : NOWHERE;
      if (flyBall(a, d, n, (x, z) => kit.sea.height(x, z), this.wood, b) === 'none') return;
    }
    this.burst(s.slot, b, s.ago);
  }
  /** Over a deck, or against her side, it lies on that deck and goes along with her. Otherwise it stays where it is, on land or sea. */
  private burst(slot: number, at: Vec3, ago = 0): void {
    const { kit, l } = this; this.flight = undefined; this.caught.clear();
    let frame: number = FRAME.WATER, { x, z } = at, y = Math.max(0, groundHeight(x, z)) + BOMB.high;
    for (const h of [kit.hull(FRAME.SHIP), ...kit.battle.foes.map((f) => (f.boardable ? kit.hull(f.frame) : undefined))]) {
      if (!h) continue;
      const foe = kit.battle.foes.find((f) => kit.hull(f.frame) === h);
      worldToShip(foe ? kit.lain(foe.id, ago) : h.pose, at.x, at.y, at.z, l);
      if (l.z < h.def.stern - 1.5 || l.z > h.def.bow + 1.5 || Math.abs(l.x) > hullHalfWidth(h.def, Math.max(h.def.stern, Math.min(h.def.bow, l.z))) + 1.5) continue;
      frame = foe ? foe.frame : FRAME.SHIP;
      z = Math.max(h.def.stern + 1, Math.min(h.def.bow - 1.5, l.z)); const wide = Math.max(0, hullHalfWidth(h.def, z) - 0.8); x = Math.max(-wide, Math.min(wide, l.x)); y = deckHeight(h.def, z) + BOMB.high;
      break;
    }
    if (this.ball?.kind === WORK.BOMB) kit.clear(this.ball);
    this.ball = kit.put({ kind: WORK.BOMB, slot, frame, x, y, z, seconds: BOMB.lasts });
    if (!this.ball) return;
    const { x: ox, y: oy, z: oz } = this.where(this.ball), o = { x: ox, y: oy, z: oz };
    // Whoever serves her guns works in it.
    for (const f of kit.battle.foes) if (f.boardable && f.frame === frame) { f.plights.lay(0, VERB.BLIND, 1, BOMB.gunners, o); kit.harm(slot, 25); }
    this.touchOff(slot, o);
    kit.tell('able', { t: kit.st.t, hero: HERO.SMOKE, k: 'burst', slot, ...o });
  }
  /** It goes off with a spark, and any keg of Ember's in its smoke goes with it. */
  private touchOff(slot: number, at: Vec3): void {
    const { kit, l } = this;
    for (const w of kit.st.works) {
      if (w.kind !== WORK.KEG) continue;
      const o = this.where(w); l.x = o.x; l.y = o.y; l.z = o.z;
      if (Math.hypot(l.x - at.x, l.y - at.y, l.z - at.z) > BOMB.wide + 0.6) continue;
      kit.pair('fuse', slot, w.slot, l);
      kit.near(l, 0.6, (f) => { f.list.feel?.(f.id, VERB.BURN, 1, 1, slot, at); }, KIND.POWDER);
    }
  }
  private where(w: WorkSchema): Vec3 {
    const h = w.frame === FRAME.WATER ? undefined : this.kit.hull(w.frame), a = this.a;
    if (h) return shipToWorld(h.pose, w.x, w.y, w.z, a);
    a.x = w.x; a.y = w.y; a.z = w.z; return a;
  }
  /** Whoever of theirs is in it sees nothing, and whoever of ours is in it is hardly seen. */
  private choke(): void {
    const { kit } = this, w = this.ball, { smoked } = kit.battle.ruses, { t } = kit.st;
    smoked.clear();
    if (!w) return;
    if (w.kind !== WORK.BOMB || t >= w.until) { this.ball = undefined; return; }
    const { x, y, z } = this.where(w), at = { x, y, z };
    kit.near(at, BOMB.wide - 0.5, (f) => {
      let had = this.caught.get(f.list); if (!had) this.caught.set(f.list, had = new Map());
      const next = had.get(f.id), man = f.list.kind === KIND.MEN;
      if (next !== undefined && (!man || t < next)) return;
      had.set(f.id, t + BREATH);
      if (f.list.feel?.(f.id, VERB.BLIND, 1, man ? BOMB.blind : BOMB.beasts, w.slot, at) && next === undefined) kit.harm(w.slot, 20);
    }, KIND.MEN | KIND.GUARDS | KIND.BEASTS | KIND.SHARKS);
    for (const p of kit.st.players.values()) { const o = kit.where(p, this.b); if (Math.hypot(o.x - x, o.y + 0.9 - y, o.z - z) < BOMB.wide - 0.2) smoked.add(p.slot); }
  }

  // The great fog.

  may(p: PlayerSchema): string | undefined { return p.frame === FRAME.LAND ? 'Only at sea' : undefined; }
  ult(p: PlayerSchema): void {
    const { kit } = this, { ruses } = kit.battle;
    kit.put({ kind: WORK.FOG, slot: p.slot, frame: FRAME.SHIP, x: 0, y: 0, z: 0, seconds: FOG.lasts });
    for (const f of kit.battle.foes) this.seen(f);
    ruses.lost = (f) => this.loses(f);
    ruses.seeming = (f): Seeming | undefined => (this.loses(f) ? this.last[f.id] : undefined);
    ruses.lure = (f) => this.gropes(f);
  }
  over(): void { const { ruses } = this.kit.battle, w = this.kit.work(WORK.FOG); ruses.lost = ruses.lure = ruses.seeming = undefined; if (w) this.kit.clear(w); }
  /** She has us in sight, or thinks so: here we are, at this moment. */
  private seen(f: Foe): void { const { sim, st } = this.kit, o = this.last[f.id]; o.x = sim.x; o.z = sim.z; this.since[f.id] = st.t; }
  /** Is there nothing of us to be seen from where she is? */
  private loses(f: Foe): boolean {
    const { st, sim } = this.kit, w = this.kit.work(WORK.FOG);
    return !!w && fogAt(st.t - w.from) > 0.5 && Math.hypot(f.x - sim.x, f.z - sim.z) > FOG.sees;
  }
  /** Her captain holds his course a while, and then comes looking where he last saw us. */
  private gropes(f: Foe): Vec3 | undefined {
    if (!this.loses(f)) return undefined;
    const o = this.last[f.id], { l } = this, on = this.kit.st.t - this.since[f.id] < FOG.gropes || Math.hypot(o.x - f.x, o.z - f.z) < 8;
    l.x = on ? f.x + Math.sin(f.heading) * 60 : o.x; l.y = 0; l.z = on ? f.z + Math.cos(f.heading) * 60 : o.z;
    return l;
  }
  step(dt: number): void {
    this.fly(dt); this.choke();
    if (this.kit.work(WORK.FOG)) for (const f of this.kit.battle.foes) if (!this.loses(f)) this.seen(f);
  }
}
