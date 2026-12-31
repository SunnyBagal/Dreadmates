import { BOON, DAZE, FRAME, HERO, IRON, POT, RAIDER, VERB, WHALE, WORK, clamp, flyBall, heave, hullHalfWidth, inHull, ironAt, ironAway, onShip, worldToShip, type PlayerInput, type Timber, type Vec3 } from '@dreadmates/shared';
import { chore, type Chore } from '../chores.ts';
import type { Foe } from '../foe.ts';
import type { PlayerSchema, WorkSchema } from '../schema.ts';
import { KIND, type Targets } from '../targets.ts';
import type { HeroPart, Kit } from './kit.ts';

const vec = (): Vec3 => ({ x: 0, y: 0, z: 0 });
/** One that is not there cannot be hit. */
const NOWHERE = { x: 1e6, y: 0, z: 0, heading: 0, pitch: 0, roll: 0 };
/** An iron that has bitten: into one of her men, or into her side, where it tows a cask. And whoever is to have it out. */
interface Bite { work: WorkSchema; foe: Foe; man: number; job: Chore }

/** The iron that has this man, if one has. */
export function nailed(kit: Kit, list: Targets, man: number): WorkSchema | undefined {
  const f = kit.battle.foes.find((o) => o.crew === list), over = f?.crew!.fencers.men[man].over;
  return f && kit.st.works.find((w) => w.kind === WORK.IRON && w.n === man + 1 && w.frame === (over ? FRAME.SHIP : f.frame));
}

/** Marlow: the harpoon, and the whale. */
export class Marlow implements HeroPart {
  private kit: Kit;
  /** `ago` is how many steps behind the room its thrower saw: it meets the raider where they saw her, not where she had got to. */
  private flight: { slot: number; from: Vec3; v: Vec3; age: number; ago: number } | undefined;
  private bites: Bite[] = [];
  private wood: Timber[];
  private prey: Foe | undefined; private struck = false; private slapped = false;
  private a = vec(); private b = vec(); private d = vec(); private l = vec();

  constructor(kit: Kit) { this.kit = kit; this.wood = [{ def: kit.def, pose: kit.pose }, ...kit.battle.foes.map((f) => ({ def: RAIDER, pose: f.pose }))]; }

  // The harpoon.

  press(p: PlayerSchema, i: PlayerInput): boolean {
    if (this.flight) return false;
    const { kit } = this, from = vec(), v = vec(), { ago } = kit.glimpse(p, i);
    kit.sight(p, i, from, this.d); from.y -= 0.1; ironAway(this.d, v);
    this.flight = { slot: p.slot, from, v, age: 0, ago };
    kit.tell('able', { t: kit.st.t, hero: HERO.MARLOW, k: 'throw', slot: p.slot, x: from.x, y: from.y, z: from.z, vx: v.x, vy: v.y, vz: v.z });
    return true;
  }
  private fly(dt: number): void {
    const s = this.flight;
    if (!s) return;
    const { a, b, d, kit } = this;
    ironAt(s.from, s.v, s.age, a); ironAt(s.from, s.v, (s.age += dt), b);
    if (s.age > IRON.life) return this.land(s.slot, 'gone', b);
    // Flesh is found before the wood behind it.
    for (const list of kit.targets) if ((list.kind ?? 0) & (KIND.MEN | KIND.GUARDS | KIND.SHARKS | KIND.BEASTS)) {
      const h = list.sweep(a, b, IRON.near, s.ago);
      if (!h) continue;
      const n = Math.hypot(s.v.x, s.v.z) || 1;
      list.strike(h.id, IRON.harm, s.v.x / n * 2, s.v.z / n * 2, s.slot, true);
      const felt = list.feel?.(h.id, VERB.HOLD, 1, IRON.holds, s.slot, s.from) ?? 0;
      kit.harm(s.slot, IRON.harm);
      if (this.hot(s.slot, b)) list.feel?.(h.id, VERB.BURN, POT.burn, POT.burns, s.slot, s.from);
      const foe = kit.battle.foes.find((f) => f.crew === list);
      if (foe && felt) this.nail(foe, h.id, s.slot);
      return this.land(s.slot, 'flesh', b);
    }
    d.x = b.x - a.x; d.y = b.y - a.y; d.z = b.z - a.z;
    const n = Math.hypot(d.x, d.y, d.z) || 1e-6; d.x /= n; d.y /= n; d.z /= n;
    for (const f of kit.battle.foes) this.wood[f.id + 1].pose = f.boardable ? kit.lain(f.id, s.ago) : NOWHERE;
    const hit = flyBall(a, d, n, (x, z) => kit.sea.height(x, z), this.wood, b);
    if (hit === 'none') return;
    if (hit === 'wood') for (const f of kit.battle.foes) if (f.sailing && f.flood < 1) {
      worldToShip(kit.lain(f.id, s.ago), b.x + d.x * 0.3, b.y + d.y * 0.3, b.z + d.z * 0.3, this.l);
      if (inHull(RAIDER, this.l.x, this.l.y, this.l.z)) { this.tow(f, this.l, s.slot); if (this.hot(s.slot, b)) f.plights.lay(0, VERB.BURN, 24, 5, s.from); return this.land(s.slot, 'hull', b); }
    }
    this.land(s.slot, hit === 'sea' ? 'sea' : 'wood', b);
  }
  private land(slot: number, on: string, at: Vec3): void { const { kit } = this; this.flight = undefined; kit.tell('able', { t: kit.st.t, hero: HERO.MARLOW, k: 'bit', slot, on, x: at.x, y: at.y, z: at.z }); }

  /** Is her hand alight from Saffron's pot? */
  private hot(slot: number, at: Vec3): boolean {
    if (!this.kit.has(slot, BOON.HOT)) return false;
    for (const p of this.kit.st.players.values()) if (p.hero === HERO.SAFFRON) this.kit.pair('hotiron', slot, p.slot, at);
    return true;
  }
  /** A man with an iron through his coat goes nowhere. One of his friends comes to pull it out. */
  private nail(foe: Foe, man: number, slot: number): void {
    const { kit } = this, m = foe.crew!.fencers.men[man], { x, y, z } = m.p;
    if (!foe.crew!.up(man)) return;
    this.bite(foe, man, kit.put({ kind: WORK.IRON, slot, frame: m.over ? FRAME.SHIP : foe.frame, x, y: y + 1, z, n: man + 1, seconds: IRON.holds }), chore(x, y, z, IRON.free, () => foe.crew!.plights.lift(man, VERB.HOLD)));
  }
  /** Fast in her side: the line runs out, and the cask on the end of it holds her back. */
  private tow(foe: Foe, at: Vec3, slot: number): void {
    const { kit } = this, z = clamp(at.z, RAIDER.stern + 2, RAIDER.bow - 2.5), side = at.x < 0 ? -1 : 1;
    for (const b of this.bites) if (b.foe === foe && b.man < 0) this.out(b);
    kit.harm(slot, IRON.harm);
    const work = kit.put({ kind: WORK.IRON, slot, frame: foe.frame, x: at.x, y: at.y, z: at.z, seconds: IRON.tows });
    this.bite(foe, -1, work, chore(side * (hullHalfWidth(RAIDER, z) - 0.6), RAIDER.deck, z, IRON.chop, () => { if (work?.kind === WORK.IRON) { kit.clear(work); kit.tell('able', { t: kit.st.t, hero: HERO.MARLOW, k: 'cut', slot, foe: foe.id }); } }));
  }
  private bite(foe: Foe, man: number, work: WorkSchema | undefined, job: Chore): void {
    if (!work) return;
    foe.crew?.fencers.chores.push(job); this.bites.push({ work, foe, man, job });
  }
  private out(b: Bite): void {
    if (b.work.kind === WORK.IRON) this.kit.clear(b.work);
    const all = b.foe.crew?.fencers.chores, i = all?.indexOf(b.job) ?? -1; if (i >= 0) all!.splice(i, 1);
    this.bites.splice(this.bites.indexOf(b), 1);
  }
  private hold(dt: number): void {
    const { st } = this.kit;
    for (const b of [...this.bites]) {
      const { foe, man, work } = b;
      if (work.kind !== WORK.IRON || st.t >= work.until || !foe.boardable || (man >= 0 && !(foe.crew!.up(man) && foe.crew!.plights.on(man, VERB.HOLD)))) { this.out(b); continue; }
      if (man >= 0) continue;
      if (foe.speed > IRON.least) foe.speed = Math.max(IRON.least, foe.speed - foe.speed * IRON.drags * dt);
      foe.wheel = clamp(foe.wheel, -IRON.helm, IRON.helm);
    }
  }

  // The whale.

  may(p: PlayerSchema): string | undefined {
    if (p.frame === FRAME.LAND) return 'Only at sea';
    const { battle, sim } = this.kit;
    return battle.foes.some((f) => f.sailing && Math.hypot(f.x - sim.x, f.z - sim.z) < WHALE.reach) ? undefined : 'No raider near enough';
  }
  /** The raider nearest to where she looks when she shouts. */
  call(p: PlayerSchema, i: PlayerInput): void {
    const { kit, a, d } = this; let best = Infinity;
    kit.sight(p, i, a, d); this.prey = undefined;
    for (const f of kit.battle.foes) {
      const dx = f.x - a.x, dz = f.z - a.z, far = Math.hypot(dx, dz) || 1;
      if (!f.sailing || Math.hypot(f.x - kit.sim.x, f.z - kit.sim.z) > WHALE.reach + 10) continue;
      const off = Math.acos(clamp((dx * d.x + dz * d.z) / (far * (Math.hypot(d.x, d.z) || 1)), -1, 1)) + far * 0.002;
      if (off < best) { best = off; this.prey = f; }
    }
  }
  ult(p: PlayerSchema): void {
    const { kit } = this, f = this.prey?.boardable ? this.prey : kit.battle.foes.find((o) => o.sailing);
    this.struck = this.slapped = false;
    if (!f) return kit.end(p.slot, 0.5);
    // It goes for where she will be, if she holds her course.
    const on = f.speed * WHALE.rises;
    kit.put({ kind: WORK.WHALE, slot: p.slot, frame: FRAME.WATER, x: f.x + Math.sin(f.heading) * on, y: 0, z: f.z + Math.cos(f.heading) * on, yaw: f.heading, seconds: WHALE.lasts });
  }
  private breach(): void {
    const { kit } = this, w = kit.work(WORK.WHALE);
    if (!w) return;
    const age = kit.st.t - w.from;
    if (!this.struck && age >= WHALE.rises) {
      this.struck = true;
      let n = 0;
      for (const f of kit.battle.foes) {
        const gap = f.boardable ? this.gap(f, w) : 99, much = gap < WHALE.full ? 1 : gap < WHALE.near ? 0.5 : 0;
        if (!much) continue;
        n |= 1 << (much === 1 ? f.id : f.id + 4);
        kit.battle.flooding(f, WHALE.flood * much / f.hard); f.gag = Math.max(f.gag, WHALE.gag * much); f.speed *= 1 - 0.7 * much;
        f.crew?.each((i) => { f.crew!.strike(i, WHALE.harm * much, 0, 0, w.slot, true); f.crew!.feel(i, VERB.HOLD, 1, WHALE.flat * much, w.slot, w); f.crew!.feel(i, VERB.DAZE, 1, WHALE.dazes * much, w.slot, w); });
        for (let k = 0; k < Math.ceil(WHALE.holes * much); k++) f.hurts.strike((k ? 1 : -1) * RAIDER.beam * 0.8, k * 4 - 2, WHALE.hole);
        for (const p of kit.st.players.values()) if (p.frame === f.frame) this.daze(p, much);
      }
      if (n) w.n = n;
      this.a.x = w.x; this.a.y = 1; this.a.z = w.z;
      kit.thump(this.a, WHALE.soaks, WHALE.thump, 6);
      // Too near us, and it is our powder that is wet.
      if (this.gap(kit.sim, w) < WHALE.soaks - 5) { kit.battle.drown(WHALE.wet); for (const p of kit.st.players.values()) if (onShip(p.frame)) this.daze(p, 0.6); }
      kit.tell('able', { t: kit.st.t, hero: HERO.MARLOW, k: 'breach', slot: w.slot, x: w.x, y: 0, z: w.z, n });
    }
    if (!this.slapped && age >= WHALE.slap) {
      this.slapped = true;
      for (const f of kit.battle.foes) if (f.boardable && this.gap(f, w) < WHALE.near) {
        kit.battle.flooding(f, WHALE.tail / f.hard);
        f.crew?.each((i) => { f.crew!.strike(i, WHALE.harm * 0.5, 0, 0, w.slot, true); f.crew!.feel(i, VERB.HOLD, 1, 1.2, w.slot, w); });
      }
      kit.tell('able', { t: kit.st.t, hero: HERO.MARLOW, k: 'slap', slot: w.slot, x: w.x, y: 0, z: w.z });
    }
  }
  /** It rings in the heads of ours as well. */
  private daze(p: PlayerSchema, much: number): void { if (this.kit.st.hp[p.slot] > 0) p.daze = Math.max(p.daze, Math.round(DAZE.steps * much)); }
  /** How far a place is from the line of her keel. */
  private gap(s: { x: number; z: number; heading: number }, at: { x: number; z: number }): number {
    const dx = at.x - s.x, dz = at.z - s.z, sin = Math.sin(s.heading), cos = Math.cos(s.heading), along = clamp(dx * sin + dz * cos, -6, 6);
    return Math.hypot(dx - sin * along, dz - cos * along);
  }
  over(): void { const w = this.kit.work(WORK.WHALE); if (w) this.kit.clear(w); this.prey = undefined; }

  /** The sea throws her up: laid on how she lies, after the waves have had their say. */
  lift(f: Foe): void { const w = this.kit.work(WORK.WHALE); if (w?.n) heave(w, f.id, this.kit.st.t, f.pose); }
  step(dt: number): void { this.fly(dt); this.hold(dt); this.breach(); }
}
