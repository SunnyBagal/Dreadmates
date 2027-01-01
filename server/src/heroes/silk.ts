import {
  BLOWS_ON, BOON, CHARGE, BOMB, FLEET, FOE_MEN, FRAME, HERO, ITEM, STATION, STRAW, VERB, WORK, aimAt, falseShip, fooledBy, foeOf, LIKE, likeMan, lookedAt, onFoe, onShip, packLike, passes,
  shipToWorld, strawOut, type PlayerInput, type Pose, type Vec3,
} from '@dreadmates/shared';
import type { Foe } from '../foe.ts';
import { doll, type Doll, type Seeming } from '../ruses.ts';
import type { PlayerSchema, WorkSchema } from '../schema.ts';
import { KIND, type Hit, type Targets } from '../targets.ts';
import type { HeroPart, Kit } from './kit.ts';

const vec = (): Vec3 => ({ x: 0, y: 0, z: 0 });

/** One of Silk's doubles: what the enemy take for one of us, what everybody sees, and whose it is. */
interface Double { doll: Doll; work: WorkSchema; slot: number }
/** What it burst into, for as long as it hangs in the air. */
interface Soot extends Vec3 { slot: number; frame: number; until: number }

/** Soot that catches fire: how far, and how hard. */
const FLASH = { reach: 6, harm: 55 } as const;

/** Silk: the doubles, and the false ships. */
export class Silk implements HeroPart {
  private kit: Kit;
  /** In the order they were set down. */
  private doubles: Double[] = [];
  private soot: Soot | undefined;
  /** Strokes and shots each slot had made, to see when Silk makes another. */
  private blows = new Map<number, number>();
  private from = { x: 0, z: 0, yaw: 0, speed: 0 };
  /** Until when one of our guns gives us away. */
  private shown = 0;
  private at = { x: 0, z: 0, heading: 0 }; private a = vec();

  constructor(kit: Kit) { this.kit = kit; kit.targets.push(new Doubles(this.doubles, (d) => this.world(d.work.frame, d.work.x, d.work.y, d.work.z), (d) => this.hit(d))); kit.battle.wards.push((s, from, to) => this.struck(s, from, to)); kit.battle.fired.push((slot) => { this.shown = kit.st.t + FLEET.shown; if (slot >= 0) kit.boon(slot, BOON.UNSEEN, 0); }); }

  /** The shared step has set it down and spent the charge. */
  press(p: PlayerSchema, i: PlayerInput): boolean {
    if (!strawOut(p) || p.knack !== STRAW.steps) return false;
    const mine = this.doubles.filter((d) => d.slot === p.slot);
    if (mine.length >= STRAW.most) this.drop(mine[0]);
    const { kit } = this, work = kit.put({ kind: WORK.STRAW, slot: p.slot, frame: p.frame, x: p.ax, y: p.ay, z: p.az, yaw: p.yaw, n: this.like(p, i), seconds: STRAW.steps / 60 });
    if (!work) return false;
    const d: Double = { work, slot: p.slot, doll: doll({ frame: p.frame, x: p.ax, y: p.ay, z: p.az, girth: STRAW.girth, tall: STRAW.tall, draws: 0.45, frail: true, hit: () => { if (this.doubles.includes(d)) kit.charge(d.slot, CHARGE.pair); this.hit(d); } }) };
    this.doubles.push(d);
    kit.battle.ruses.dolls.push(d.doll);
    this.blows.set(p.slot, p.blows);
    kit.boon(p.slot, BOON.UNSEEN, STRAW.unseen);
    return false;
  }
  /** Whoever is under the crosshair, friend or raider, as Silk saw them on pressing. Otherwise Silk. */
  private like(p: PlayerSchema, i: PlayerInput): number {
    const { kit } = this, { st, battle, def } = kit, { eye, ago } = kit.glimpse(p, i), dir = aimAt(i.aimYaw ?? 0, i.aimPitch ?? 0, vec()), below = (q: PlayerSchema): boolean => onShip(q.frame) && q.y < def.deck - 0.5;
    let best = Infinity, n = packLike(p.slot, held(p));
    const offer = (x: number, y: number, z: number, as: () => number): void => { const off = lookedAt(eye, dir, x, y, z); if (off < best) { best = off; n = as(); } };
    for (const q of st.players.values()) if (q !== p && st.hp[q.slot] > 0 && below(q) === below(p)) { const at = kit.where(q, this.a); offer(at.x, at.y + LIKE.high, at.z, () => packLike(q.slot, held(q))); }
    for (const f of battle.foes) f.crew?.each((m, at) => offer(at.x, at.y, at.z, () => packLike(likeMan(f.id, m % FOE_MEN), !m || f.crew!.fencers.men[m].armed ? ITEM.SWORD : ITEM.RIFLE)), ago);
    return n;
  }
  /** The shared step has put Silk where the last double stood: now it stands where Silk was. */
  again(p: PlayerSchema): boolean {
    const s = this.last(p.slot);
    if (!s || !strawOut(p) || s.work.frame !== p.frame) return false;
    s.doll.x = s.work.x = p.ax; s.doll.y = s.work.y = p.ay; s.doll.z = s.work.z = p.az; s.work.yaw = p.yaw;
    this.kit.tell('able', { t: this.kit.st.t, hero: HERO.SILK, k: 'swap', slot: p.slot, frame: p.frame, x: p.ax, y: p.ay, z: p.az });
    return true;
  }
  /** Gone where they are not: they stand on, but there is no changing places any more. */
  moved(p: PlayerSchema): void { if (p.hook) { p.hook = 0; p.knack = 0; } }
  private last(slot: number): Double | undefined { return this.doubles.findLast((d) => d.slot === slot); }

  private hit(s: Double): void {
    if (!this.doubles.includes(s)) return;
    const { kit } = this, at = this.world(s.work.frame, s.work.x, s.work.y + 1, s.work.z);
    this.soot = { slot: s.slot, frame: s.work.frame, x: at.x, y: at.y, z: at.z, until: kit.st.t + STRAW.blind };
    if (!this.blow(this.soot)) this.burst(this.soot, false);
    this.drop(s);
  }
  /** In a wind the soot goes all over her deck, and into the eyes of her gunners. */
  private blow(soot: Soot): boolean {
    const { kit } = this, gale = this.other(HERO.GALE), wind = kit.work(WORK.WIND);
    if (!gale || !wind || (!onFoe(soot.frame) && wind.n !== BLOWS_ON.WALL)) return false;
    this.soot = undefined;
    this.burst(soot, true);
    kit.pair('smoked', gale.slot, soot.slot, soot);
    return true;
  }
  private burst(at: Soot, blown: boolean): void {
    const { kit } = this, smoke = this.under(at);
    if (smoke) {
      kit.pair('flash', smoke.slot, at.slot, at);
      kit.near(at, FLASH.reach, (f) => { f.list.strike(f.id, FLASH.harm, 0, 0, at.slot, true); f.list.feel?.(f.id, VERB.BLIND, 1, STRAW.blind, at.slot, at); kit.harm(at.slot, FLASH.harm); }, KIND.MEN | KIND.GUARDS | KIND.BEASTS);
    }
    kit.near(at, STRAW.soot * (blown ? 7 : 1), (f) => { f.list.feel?.(f.id, VERB.BLIND, 1, STRAW.blind, at.slot, at); }, KIND.MEN | KIND.GUARDS | KIND.BEASTS | (blown ? KIND.SHIPS : 0));
    kit.tell('able', { t: kit.st.t, hero: HERO.SILK, k: 'soot', slot: at.slot, x: at.x, y: at.y, z: at.z, wide: blown ? 3 : 1 });
  }
  /** One of Smoke's bombs, whose smoke lies over this place. */
  private under(at: Vec3): WorkSchema | undefined {
    const w = this.kit.work(WORK.BOMB);
    if (!w) return undefined;
    const x = at.x, y = at.y, z = at.z, o = this.world(w.frame, w.x, w.y, w.z);
    return Math.hypot(o.x - x, o.y - y, o.z - z) < BOMB.wide + 0.6 ? w : undefined;
  }
  /** Gone. If it was the one Silk could change places with, that is now the one before it, if there is one here. */
  private drop(s: Double): void {
    const { kit } = this, was = this.last(s.slot);
    kit.battle.ruses.drop(s.doll); if (s.work.kind === WORK.STRAW) kit.clear(s.work);
    this.doubles.splice(this.doubles.indexOf(s), 1);
    const p = kit.who(s.slot);
    if (was !== s || !p || p.hero !== HERO.SILK || !p.hook) return;
    const next = this.last(s.slot), left = next && next.work.frame === p.frame ? Math.ceil((next.work.until - kit.st.t) * 60) : 0;
    if (!(left > 0)) { p.hook = 0; p.knack = 0; return; }
    p.ax = next!.work.x; p.ay = next!.work.y; p.az = next!.work.z; p.knack = left;
  }
  private other(hero: number): PlayerSchema | undefined { for (const p of this.kit.st.players.values()) if (p.hero === hero) return p; return undefined; }
  private world(frame: number, x: number, y: number, z: number): Vec3 {
    const h = this.kit.hull(frame), a = this.a;
    if (h) return shipToWorld(h.pose, x, y, z, a);
    a.x = x; a.y = y; a.z = z; return a;
  }

  may(p: PlayerSchema): string | undefined { return p.frame === FRAME.LAND ? 'Only at sea' : undefined; }
  ult(_p: PlayerSchema): void {
    const { kit, from } = this, { sim, st } = kit;
    from.x = sim.x; from.z = sim.z; from.yaw = sim.heading; from.speed = sim.speed;
    this.shown = 0;
    // `y` is the speed she keeps.
    kit.put({ kind: WORK.FLEET, slot: st.calling.slot, frame: FRAME.WATER, x: sim.x, y: sim.speed, z: sim.z, yaw: sim.heading, n: (1 << FLEET.ships) - 1, seconds: FLEET.lasts });
    kit.battle.ruses.seeming = (f, ours) => this.seem(f, ours);
    // Guns that go off together all come as a surprise.
    kit.battle.ruses.ambush = () => { const w = kit.work(WORK.FLEET), since = kit.st.t - this.shown; return !!w?.n && (since >= 0 || since < FLEET.volley - FLEET.shown); };
  }
  over(): void { this.kit.battle.ruses.seeming = this.kit.battle.ruses.ambush = undefined; for (const f of this.kit.battle.foes) f.alarm = false; const w = this.kit.work(WORK.FLEET); if (w) this.kit.clear(w); }
  private seem(f: Foe, ours: Pose): Seeming | undefined {
    const w = this.kit.work(WORK.FLEET);
    if (!w) return undefined;
    // Each gunner settles on one of them, and thinks again now and then.
    const t = this.kit.st.t, roll = (Math.sin(Math.floor(t / 3) * 12.9898 + f.id * 78.233) * 43758.5453) % 1, i = fooledBy(w.n, t < this.shown, Math.hypot(f.x - ours.x, f.z - ours.z), Math.abs(roll));
    if (i < 0) return undefined;
    falseShip(this.from, i, t - w.from, this.at);
    return { ...this.at, speed: this.from.speed };
  }
  /** One ball is enough for a ship that is not there. */
  private struck(s: { ship: number; by: number }, a: Vec3, b: Vec3): 'spent' | undefined {
    const w = s.ship && s.by < 0 ? this.kit.work(WORK.FLEET) : undefined;
    if (!w) return undefined;
    for (let i = 0; i < FLEET.ships; i++) {
      if (!(w.n & (1 << i))) continue;
      falseShip(this.from, i, this.kit.st.t - w.from, this.at);
      if (b.y > FLEET.high || nearest(a, b, this.at.x, this.at.z) > FLEET.girth) continue;
      w.n &= ~(1 << i);
      this.kit.tell('able', { t: this.kit.st.t, hero: HERO.SILK, k: 'gone', slot: w.slot, x: this.at.x, y: 3, z: this.at.z });
      return 'spent';
    }
    return undefined;
  }

  step(): void {
    const { kit } = this;
    // A blow struck, or a gun touched off, and everybody sees who it was.
    for (const p of kit.st.players.values()) {
      if (p.hero !== HERO.SILK) continue;
      if (kit.has(p.slot, BOON.UNSEEN) && p.blows !== this.blows.get(p.slot)) kit.boon(p.slot, BOON.UNSEEN, 0);
      this.blows.set(p.slot, p.blows);
    }
    const fleet = kit.work(WORK.FLEET);
    if (fleet) for (const f of kit.battle.foes) f.alarm = f.sailing && fleet.n > 0;
    // A wind that gets up while it still hangs there is in time.
    if (this.soot && (kit.st.t >= this.soot.until || this.blow(this.soot))) this.soot = undefined;
    for (const s of [...this.doubles]) {
      const h = s.work.frame === FRAME.LAND ? undefined : kit.hull(s.work.frame);
      if (s.work.kind !== WORK.STRAW || kit.st.t >= s.work.until || (!onShip(s.work.frame) && foeOf(s.work.frame) >= 0 && !(h && kit.afloat(h)))) this.drop(s);
    }
  }
}
/** What somebody is seen to have in hand. */
const held = (p: PlayerSchema): number => (p.station !== STATION.NONE || p.load ? ITEM.HANDS : p.item);
/**
 * The doubles as a blade, a ball or a blast finds them, anybody's. Of one kind with the powder, because to strike one is no blow at an enemy: it fills
 * no ultimate and sets nothing off. Whoever strikes from inside one, having just set it down, does not touch it.
 */
class Doubles implements Targets {
  readonly kind = KIND.POWDER;
  private all: Double[]; private feet: (d: Double) => Vec3; private hit: (d: Double) => void;
  constructor(all: Double[], feet: (d: Double) => Vec3, hit: (d: Double) => void) { this.all = all; this.feet = feet; this.hit = hit; }
  sweep(from: Vec3, to: Vec3, radius: number): Hit | undefined {
    let id = -1, along = 2;
    this.all.forEach((d, i) => { const at = this.feet(d), k = passes(from, to, at.x, at.z, at.y, at.y + STRAW.tall, STRAW.girth + radius); if (k > 0 && k < along || k === 0 && Math.hypot(from.x - at.x, from.z - at.z) > STRAW.girth) { along = k; id = i; } });
    return id < 0 ? undefined : { id, along };
  }
  strike(id: number): void { const d = this.all[id]; if (d) this.hit(d); }
}
/** How near a path from `a` to `b` passes to a spot, seen from above. */
function nearest(a: Vec3, b: Vec3, x: number, z: number): number {
  const dx = b.x - a.x, dz = b.z - a.z, k = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(a.x + dx * k - x, a.z + dz * k - z);
}
