import { FRAME, HEART, HERO, RAIDER, SWOON, VERB, WORK, flyBall, heartAt, sees, type PlayerInput, type Timber, type Vec3 } from '@dreadmates/shared';
import type { PlayerSchema } from '../schema.ts';
import { KIND, type Targets } from '../targets.ts';
import type { HeroPart, Kit } from './kit.ts';

const vec = (): Vec3 => ({ x: 0, y: 0, z: 0 });
/** One that is not there cannot be hit. */
const NOWHERE = { x: 1e6, y: 0, z: 0, heading: 0, pitch: 0, roll: 0 };
const ALL = KIND.MEN | KIND.GUARDS | KIND.BEASTS;

/** Juno: the heart, and every head turned at once. What a charmed man does then lies in `charm.ts`, and for the guardians with them. */
export class Juno implements HeroPart {
  private kit: Kit;
  /** `ago` is how many steps behind the room she saw the world when she threw. The heart flies through that world: it meets a man where she saw him. */
  private flight: { slot: number; from: Vec3; dir: Vec3; age: number; ago: number } | undefined;
  private wood: Timber[];
  private a = vec(); private b = vec(); private d = vec();

  constructor(kit: Kit) { this.kit = kit; this.wood = [{ def: kit.def, pose: kit.pose }, ...kit.battle.foes.map((f) => ({ def: RAIDER, pose: f.pose }))]; kit.guards.harmed = kit.harm; }

  press(p: PlayerSchema, i: PlayerInput): boolean {
    if (this.flight) return false;
    const { kit } = this, from = vec(), dir = vec(), { ago } = kit.glimpse(p, i);
    kit.sight(p, i, from, dir);
    this.flight = { slot: p.slot, from, dir, age: 0, ago };
    kit.tell('able', { t: kit.st.t, hero: HERO.JUNO, k: 'heart', slot: p.slot, x: from.x, y: from.y, z: from.z, vx: dir.x, vy: dir.y, vz: dir.z });
    return true;
  }
  private fly(dt: number): void {
    const s = this.flight;
    if (!s) return;
    const { a, b, d, kit } = this;
    heartAt(s.from, s.dir, s.age, a); heartAt(s.from, s.dir, (s.age += dt), b);
    const far = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
    if (far < 1e-6) return this.land(s.slot, 'gone', b);
    // What stands in the way first, so that nobody is charmed through a rail or a rock.
    for (const f of kit.battle.foes) this.wood[f.id + 1].pose = f.boardable ? kit.lain(f.id, s.ago) : NOWHERE;
    d.x = s.dir.x; d.y = s.dir.y; d.z = s.dir.z;
    const hit = flyBall(a, d, far, (x, z) => kit.sea.height(x, z), this.wood, b);
    let list: Targets | undefined, id = 0, along = 2;
    for (const l of kit.targets) if ((l.kind ?? 0) & ALL) { const h = l.sweep(a, b, HEART.near, s.ago); if (h && h.along < along) { along = h.along; list = l; id = h.id; } }
    if (!list) { if (hit !== 'none') this.land(s.slot, hit === 'sea' ? 'sea' : 'wood', b); return; }
    b.x = a.x + (b.x - a.x) * along; b.y = a.y + (b.y - a.y) * along; b.z = a.z + (b.z - a.z) * along;
    const felt = this.charm(list, id, HEART.charms, s.slot, b);
    // Everyone is gaping at Silk's double, and a second one never sees it coming.
    const silk = kit.work(WORK.STRAW);
    if (silk) {
      let second = -1, near: number = HEART.twice;
      list.each?.((k, at) => { const off = Math.hypot(at.x - b.x, at.z - b.z); if (k !== id && off < near) { near = off; second = k; } });
      if (second >= 0) { this.charm(list, second, HEART.charms, s.slot, b); kit.pair('picked', silk.slot, s.slot, b); }
    }
    this.land(s.slot, 'flesh', b, felt);
  }
  private land(slot: number, on: string, at: Vec3, felt = 0): void { const { kit } = this; this.flight = undefined; kit.tell('able', { t: kit.st.t, hero: HERO.JUNO, k: 'kiss', slot, on, felt, x: at.x, y: at.y, z: at.z }); }
  /** One of them falls for her. Gives how much of it he felt. */
  private charm(list: Targets, id: number, seconds: number, slot: number, from: Vec3): number {
    const { kit } = this, foe = kit.battle.foes.find((f) => f.crew === list);
    if (foe) foe.crew!.charms.harmed = kit.harm;
    // Dizzy from going round in Nix's whirlpool as it is, they are longer in coming to.
    if (foe?.spun) for (const n of kit.st.players.values()) if (n.hero === HERO.NIX) kit.pair('delivery', slot, n.slot, from);
    return list.feel?.(id, VERB.CHARM, 1, seconds * (foe?.spun ? HEART.spun : 1), slot, from) ?? 0;
  }

  /** Every raider near enough, or ashore every guardian that is awake. */
  private all(p: PlayerSchema, fn: (list: Targets, id: number, at: Vec3) => void): number {
    const { kit } = this, me = { ...kit.where(p, this.a) };
    let n = 0;
    for (const f of kit.battle.foes) if (f.crew && f.sailing && f.flood < 1 && Math.hypot(f.x - me.x, f.z - me.z) < SWOON.reach) f.crew.each((id, at) => { n++; fn(f.crew!, id, at); });
    if (p.frame === FRAME.LAND) kit.near(me, SWOON.isle, (q) => { if (kit.guards.hunting(q.id) && sees({ ...me, y: me.y + 1.5 }, q.at.x, q.at.y, q.at.z)) { n++; fn(q.list, q.id, q.at); } }, KIND.GUARDS);
    return n;
  }
  may(p: PlayerSchema): string | undefined { return this.all(p, () => {}) ? undefined : 'No raider near enough'; }
  ult(p: PlayerSchema): void {
    // First who, and then the thing itself: whatever it does to one must not change who is reached.
    const found: { list: Targets; id: number; at: Vec3 }[] = [];
    this.all(p, (list, id, at) => { found.push({ list, id, at: { ...at } }); });
    if (!found.length) return this.kit.end(p.slot, 0.5);
    for (const o of found) this.charm(o.list, o.id, SWOON.charms, p.slot, o.at);
  }

  step(dt: number): void {
    this.fly(dt);
    // Nobody is left at the guns of a ship whose every man is at his mate's throat.
    for (const f of this.kit.battle.foes) if (f.crew && f.sailing && f.crew.besotted) f.gag = Math.max(f.gag, 0.3);
  }
}
