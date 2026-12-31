import {
  BLOWS_ON, FRAME, GUST, HERO, HOOK, HP, MEETS, PLIGHT, RAIDER, RIDE, STATION, SWELL, VERB, WIND, WORK, crestAt, flungAside, inWind, meetsWall, meetsWave, noCrest, onFoe, onShip, overRail,
  rideWave, windFill, windOn, windSide, worldToShip, wrapAngle,
  type Crest, type PlayerInput, type Vec3,
} from '@dreadmates/shared';
import type { Flying } from '../battle.ts';
import type { Foe } from '../foe.ts';
import type { PlayerSchema, WorkSchema } from '../schema.ts';
import { KIND, type Targets } from '../targets.ts';
import type { HeroPart, Kit } from './kit.ts';

const vec = (): Vec3 => ({ x: 0, y: 0, z: 0 });
/** Seconds before the same ship can be rammed or rolled again, and how near two ships lie when they touch. */
const AGAIN = 6, TOUCH = 9;
/** How much water a ram behind the bulwark lets into her. */
const RAM = 0.22;

/** Gale: the wind that goes where she looks, and the great wave. */
export class Gale implements HeroPart {
  private kit: Kit;
  private a = vec(); private b = vec(); private eye = vec(); private dir = vec();
  /** Which way she faced as she pressed, in the world, and how many steps ago she saw what she saw. */
  private facing = 0; private ago = 0;
  private crest: Crest = noCrest();
  /** How she looked when she called, and who has been rolled by this wave: us, then each raider. */
  private way = 0; private rolled: boolean[] = []; private last = 0;
  private rammed = -99;

  constructor(kit: Kit) { this.kit = kit; kit.battle.wards.push((s, from, to) => this.wall(s, from, to)); }

  press(p: PlayerSchema, i: PlayerInput): boolean {
    const aboard = p.frame === FRAME.SHIP;
    this.look(p, i);
    const on = windOn(aboard, aboard ? this.boarder() : onFoe(p.frame) || p.frame === FRAME.LAND, p.yaw);
    if (on === BLOWS_ON.NOTHING) return false;
    if (on === BLOWS_ON.GUST) return this.gust(p);
    return !!this.kit.put({ kind: WORK.WIND, slot: p.slot, frame: FRAME.SHIP, x: p.x, y: p.y, z: p.z, yaw: on === BLOWS_ON.WALL ? windSide(p.yaw) : 0, n: on, seconds: WIND.lasts });
  }

  /** Where she stood and looked, and how many steps ago what she saw was so. On a slow line that is what she meant. */
  private look(p: PlayerSchema, i: PlayerInput): void {
    const saw = this.kit.glimpse(p, i);
    Object.assign(this.eye, saw.eye); this.ago = saw.ago; this.facing = i.aimYaw ?? 0;
  }
  /** Is one of theirs on our own deck, and before her? */
  private boarder(): boolean {
    let any = false;
    for (const f of this.kit.battle.foes) if (f.crew?.aboard) f.crew.each((id, at) => { if (f.crew!.fencers.men[id].over && this.before(at, WIND.looks)) any = true; }, this.ago);
    return any;
  }
  private before(at: Vec3, cone: number): boolean { const { eye } = this; return inWind(at.x - eye.x, at.y - eye.y, at.z - eye.z, this.facing, cone); }

  /** On her deck and ashore, where some are huge and the ground climbs. */
  private anywhere(at: Vec3, round: number): boolean {
    const { eye } = this, dx = at.x - eye.x, dz = at.z - eye.z;
    return Math.hypot(dx, at.y - eye.y, dz) < WIND.reach + round && Math.abs(wrapAngle(Math.atan2(dx, dz) - this.facing)) < WIND.cone;
  }

  /** Every enemy in front of her goes back. Our own she never touches. */
  private gust(p: PlayerSchema): boolean {
    const { kit, eye } = this, caught: { list: Targets; id: number; at: Vec3 }[] = [];
    kit.put({ kind: WORK.WIND, slot: p.slot, frame: p.frame, x: p.x, y: p.y, z: p.z, yaw: p.yaw, n: BLOWS_ON.GUST, seconds: WIND.blows * 2 });
    for (const list of kit.targets) if ((list.kind ?? 0) & (KIND.MEN | KIND.GUARDS | KIND.BEASTS)) list.each?.((id, at, round) => { if (p.frame === FRAME.SHIP ? this.before(at, WIND.cone) : this.anywhere(at, round)) caught.push({ list, id, at: { ...at } }); }, this.ago);
    let lit: Vec3 | undefined;
    for (const { list, id, at } of caught) {
      if (this.burning(list, id)) lit = at;
      if (p.frame === FRAME.SHIP && this.flies(p, list, id, at)) continue;
      list.feel?.(id, VERB.PUSH, WIND.push * (1 - 0.5 * Math.hypot(at.x - eye.x, at.z - eye.z) / WIND.reach), WIND.blows, p.slot, eye);
    }
    // Fire and wind: whoever burns sets light to whoever is near.
    if (lit) { kit.near(lit, 5, (f) => { f.list.feel?.(f.id, VERB.BURN, 10, 4, p.slot, eye); }, KIND.MEN | KIND.GUARDS); this.with('fanned', p.slot, HERO.EMBER, lit); }
    return true;
  }
  /** One of theirs aboard us with the rail close behind him goes over it, and he is gone. */
  private flies(p: PlayerSchema, list: Targets, id: number, at: Vec3): boolean {
    const { kit, eye } = this, foe = kit.battle.foes.findIndex((f) => f.crew === list), man = kit.battle.foes[foe]?.crew?.fencers.men[id];
    if (!man?.over) return false;
    const { heading } = kit.pose, s = Math.sin(heading), c = Math.cos(heading), far = Math.hypot(at.x - eye.x, at.z - eye.z) || 1, dx = (at.x - eye.x) / far, dz = (at.z - eye.z) / far;
    if (!overRail(kit.def, man.p.x, man.p.z, c * dx - s * dz, s * dx + c * dz)) return false;
    // Drawn as when Rook's boots do it.
    kit.tell('able', { t: kit.st.t, hero: HERO.ROOK, k: 'overboard', slot: p.slot, foe, man: id, x: at.x, y: at.y, z: at.z, dx, dz });
    list.strike(id, 1e3, 0, 0, p.slot);
    kit.harm(p.slot, 60);
    return true;
  }
  private burning(list: Targets, id: number): boolean {
    const { st, battle, guards } = this.kit, plight = list === guards ? st.guards[id]?.plight : st.foes[battle.foes.findIndex((f) => f.crew === list)]?.fencers[id]?.plight;
    return ((plight ?? 0) & PLIGHT.BURNING) !== 0;
  }
  /** Name a pair that has come off, if the other of them is aboard. */
  private with(id: string, slot: number, hero: number, at?: Vec3): void { if (slot >= 0) for (const o of this.kit.st.players.values()) if (o.hero === hero) this.kit.pair(id, slot, o.slot, at); }

  /** The wind on this side of our ship, if it is up. */
  private get up(): WorkSchema | undefined { const w = this.kit.work(WORK.WIND); return w?.n === BLOWS_ON.WALL ? w : undefined; }
  /** A ball coming in through the wall is thrown up and over. */
  private wall(s: Flying, from: Vec3, to: Vec3): 'bent' | undefined {
    const w = s.ship ? this.up : undefined;
    if (!w) return undefined;
    const { pose, def } = this.kit;
    worldToShip(pose, from.x, from.y, from.z, this.a); worldToShip(pose, to.x, to.y, to.z, this.b);
    if (!meetsWall(def, w.yaw, this.a, this.b)) return undefined;
    this.kit.battle.turned(s, to);
    flungAside(s, pose.heading, w.yaw);
    return 'bent';
  }

  /** The wave comes from behind her, the way she looks as she cries out. */
  may(p: PlayerSchema): string | undefined { return p.frame === FRAME.LAND ? 'Only at sea' : undefined; }
  call(p: PlayerSchema, i: PlayerInput): void { this.kit.sight(p, i, this.eye, this.dir); this.way = Math.atan2(this.dir.x, this.dir.z); const { due, st, sim } = this.kit; due.from = st.calling.at; due.x = sim.x; due.z = sim.z; due.dir = this.way; }
  ult(_p: PlayerSchema): void {
    const { st, sim } = this.kit;
    this.rolled = [];
    Object.assign(st.swell, { x: sim.x, z: sim.z, dir: this.way, from: st.t });
  }

  step(dt: number): void {
    const { kit } = this, { st, sim, def, battle } = kit;
    // Up, or she was stopped in the middle of the shout.
    if (st.t >= kit.due.from || st.calling.hero !== HERO.GALE) kit.due.from = 0;
    const wind = kit.work(WORK.WIND);
    if (wind?.n === BLOWS_ON.SAIL) { windFill(def, sim, dt); if (sim.speed > def.handling.top * 1.15) this.ram(wind.slot); }
    // Any wind about the ship will do for Rook to let go into.
    const up = wind && wind.n !== BLOWS_ON.GUST ? GUST.UP : GUST.NONE;
    for (const p of st.players.values()) {
      if (p.hero !== HERO.ROOK) { if (p.gust) p.gust = GUST.NONE; continue; }
      if (p.gust !== GUST.FLUNG) p.gust = up;
      else { if (wind) kit.pair('flung', wind.slot, p.slot); if (p.hook !== HOOK.FLUNG) p.gust = up; }
    }

    const c = crestAt(st.swell, st.t, this.crest);
    if (!c.high) { if (st.swell.from && st.t - st.swell.from > SWELL.lasts) st.swell.from = 0; return; }
    // A raider's Gale can call one too.
    if (this.last !== st.swell.from) { this.last = st.swell.from; this.rolled = []; }
    if (sim.flood < 1) {
      const how = meetsWave(c, sim);
      if (how === MEETS.RIDES) { rideWave(sim, c, dt); this.ram(st.calling.hero === HERO.GALE ? st.calling.slot : -1); }
      else if (how === MEETS.ROLLED && !this.rolled[0]) { this.rolled[0] = true; this.rollUs(); }
    }
    for (const f of battle.foes) {
      if (!f.sailing || f.flood >= 1) continue;
      // No raider has the nerve to ride it. Only her bow saves her.
      const how = meetsWave(c, f);
      if ((how === MEETS.RIDES || how === MEETS.ROLLED) && !this.rolled[f.id + 1]) { this.rolled[f.id + 1] = true; this.rollHer(f); }
    }
  }
  private rollHer(f: Foe): void {
    const { kit } = this, at = this.a;
    f.speed *= RIDE.stops; f.flood = Math.min(1, f.flood + RIDE.water); f.gag = Math.max(f.gag, RIDE.guns);
    at.x = f.x; at.y = f.pose.y + RAIDER.deck; at.z = f.z;
    kit.near(at, 12, (o) => { o.list.feel?.(o.id, VERB.HOLD, 1, RIDE.down, -1, at); }, KIND.MEN);
    kit.tell('able', { t: kit.st.t, hero: HERO.GALE, k: 'rolled', slot: -1, ship: f.id + 1 });
  }
  /** Side-on ourselves: wet guns, and everybody loses their footing. It never sinks us. */
  private rollUs(): void {
    const { kit } = this;
    kit.battle.drown(RIDE.guns);
    kit.tell('able', { t: kit.st.t, hero: HERO.GALE, k: 'rolled', slot: -1, ship: 0 });
    for (const p of kit.st.players.values()) if (onShip(p.frame) && p.station !== STATION.HELM && p.station < STATION.CLIMB_PORT) kit.hurt(p, Math.min(12, Math.max(0, kit.st.hp[p.slot] - HP.full * 0.1)));
  }
  /** Driven into her by wind or wave with Tully's bulwark up: all the harm is hers. */
  private ram(slot: number): void {
    const { kit } = this, { st, sim, battle } = kit;
    if (st.t - this.rammed < AGAIN || sim.speed < 9 || !kit.work(WORK.BULWARK)) return;
    for (const f of battle.foes) {
      if (!f.boardable || Math.hypot(f.x - sim.x, f.z - sim.z) > TOUCH) continue;
      this.rammed = st.t; f.flood = Math.min(1, f.flood + RAM); f.gag = Math.max(f.gag, 4);
      this.a.x = f.x; this.a.y = 2; this.a.z = f.z;
      this.with('ram', slot, HERO.TULLY, this.a);
      kit.tell('able', { t: st.t, hero: HERO.GALE, k: 'ram', slot, ship: f.id + 1 });
    }
  }
}
