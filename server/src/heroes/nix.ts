import {
  DEVIL, FLOW, FRAME, HERO, RACE, RAIDER, SPLASH, SPOUT, STREAM, VERB, WORK, onFoe, onShip, ride, worldToShip,
  type Vec3,
} from '@dreadmates/shared';
import { chore, type Chore } from '../chores.ts';
import type { Foe } from '../foe.ts';
import { FlowSchema, type PlayerSchema } from '../schema.ts';
import { KIND, type Targets } from '../targets.ts';
import type { HeroPart, Kit } from './kit.ts';

/** The water Nix leaves behind, what it carries off, and the chain. */
export class Nix implements HeroPart {
  private kit: Kit;
  /** Seconds each link of a current has left, and whose it is. */
  private life = new Float32Array(STREAM.links); private whose = new Int8Array(STREAM.links);
  private next = 0;
  private trail = new Map<number, Vec3>();
  /** Who is in the air over a deck, on the way down. */
  private leaping = new Set<number>();
  /** Who has gone up in a spout, and is not down yet. */
  readonly thrown = new Set<number>();
  private chain: { f?: Foe; beast?: { list: Targets; id: number; at: Vec3; left: number; felt: boolean }; job?: Chore; slot: number } | undefined;
  private rammed = 0;
  private w: Vec3 = { x: 0, y: 0, z: 0 };
  constructor(kit: Kit) {
    this.kit = kit;
    for (let i = 0; i < STREAM.links; i++) { const f = new FlowSchema(); f.on = f.x = f.y = f.z = f.dx = f.dy = f.dz = 0; kit.st.flows.push(f); }
  }

  step(dt: number): void {
    const { st } = this.kit, f = st.flows;
    let any = false;
    for (const p of st.players.values()) if (this.thrown.has(p.slot) && (p.frame === FRAME.WATER ? p.vy <= 0 && p.y < -0.6 : p.grounded && p.hero !== HERO.NIX)) this.thrown.delete(p.slot);
    for (let i = 0; i < f.length; i++) if (f[i].on) { if ((this.life[i] -= dt) <= 0) f[i].on = 0; else any = true; }
    for (const p of st.players.values()) {
      if (p.hero !== HERO.NIX) continue;
      this.splash(p);
      if (!(p.knack > 0) || p.frame !== FRAME.WATER) { this.trail.delete(p.slot); continue; }
      const last = this.trail.get(p.slot);
      if (!last) { this.trail.set(p.slot, { x: p.x, y: p.y, z: p.z }); continue; }
      const dx = p.x - last.x, dy = p.y - last.y, dz = p.z - last.z, far = Math.hypot(dx, dy, dz);
      if (far < STREAM.link) continue;
      const n = this.next++ % f.length, a = f[n];
      a.x = last.x; a.y = last.y; a.z = last.z; a.dx = dx / far; a.dy = dy / far; a.dz = dz / far; a.on = FLOW.RUNS; this.life[n] = STREAM.lasts; this.whose[n] = p.slot;
      last.x = p.x; last.y = p.y; last.z = p.z;
    }
    if (this.chain) this.drag(this.chain, dt);
    this.rammed -= dt;
    if (!any) return;
    this.race(dt);
    // Only a spout sends anybody up so fast.
    for (const p of st.players.values()) if (ride(f, p, dt) && p.vy === SPOUT.up) this.thrown.add(p.slot);
    for (const a of st.loot) {
      if (!a.kind || a.by || a.deep || a.frame !== FRAME.WATER) continue;
      for (let i = 0; i < f.length; i++) { const o = f[i]; if (o.on === FLOW.RUNS && o.y > -3.5 && (o.x - a.x) ** 2 + (o.z - a.z) ** 2 < STREAM.wide * STREAM.wide) { a.x += o.dx * STREAM.flow * 0.8 * dt; a.z += o.dz * STREAM.flow * 0.8 * dt; break; } }
    }
  }

  /** The shared step has thrown them. The spout goes on standing there, for friends. */
  again(p: PlayerSchema): boolean {
    if (p.frame !== FRAME.WATER || p.hook !== 1 || p.vy !== SPOUT.up || this.thrown.has(p.slot)) return false;
    const { st } = this.kit, n = this.next++ % st.flows.length, a = st.flows[n];
    a.x = p.x; a.y = 0; a.z = p.z; a.dx = Math.sin(p.yaw); a.dy = 0; a.dz = Math.cos(p.yaw); a.on = FLOW.SPOUT; this.life[n] = SPOUT.lasts; this.whose[n] = p.slot;
    this.thrown.add(p.slot); this.trail.delete(p.slot);
    this.kit.tell('able', { t: st.t, hero: HERO.NIX, k: 'spout', slot: p.slot, x: p.x, z: p.z });
    return true;
  }
  /** On the way up or down again by a spout: no rail stops them, and whichever deck is under them they land on. */
  flung(slot: number): boolean { return this.thrown.has(slot); }

  /** The current under a ship: the way it runs there, and whose it is, or -1. */
  private under(x: number, z: number): number {
    const f = this.kit.st.flows;
    let best = -1, near = RACE.wide * RACE.wide;
    for (let i = 0; i < f.length; i++) { const o = f[i]; if (o.on !== FLOW.RUNS || o.y < -5) continue; const far = (o.x - x) ** 2 + (o.z - z) ** 2; if (far < near) { near = far; best = i; } }
    return best;
  }
  /** It carries ships as well: ours along her course, and a raider wherever it goes. */
  private race(dt: number): void {
    const { st, sim, def, battle } = this.kit, sin = Math.sin(sim.heading), cos = Math.cos(sim.heading);
    let i = this.under(sim.x + sin * 3, sim.z + cos * 3);
    if (i >= 0 && sim.anchor < 0.6 && sim.flood < 1 && sim.pace >= 0) {
      const o = st.flows[i], along = o.dx * sin + o.dz * cos, wall = this.kit.work(WORK.BULWARK), surf = wall !== undefined && onShip(wall.frame), best = def.handling.top * (surf ? RACE.surf : RACE.best);
      if (along > 0.35) {
        if (sim.speed < best) sim.speed += (best - sim.speed) * (1 - Math.exp(-RACE.gather * dt));
        if (surf) { this.kit.pair('surf', this.whose[i], wall.slot); for (const f of battle.foes) if (f.boardable) this.ram(f, wall.slot, this.whose[i]); }
      }
    }
    for (const f of battle.foes) if (f.boardable && (i = this.under(f.x, f.z)) >= 0) { const o = st.flows[i]; f.x += o.dx * RACE.shove * dt; f.z += o.dz * RACE.shove * dt; }
  }
  /** Oak first into her side at that speed: the harm is all hers. */
  private ram(f: Foe, wall: number, nix: number): void {
    const { sim, def } = this.kit, l = worldToShip(this.kit.pose, f.x, 0, f.z, this.w);
    if (this.rammed > 0 || sim.speed < RACE.ram || l.z < 0 || Math.hypot(f.x - sim.x, f.z - sim.z) > (def.bow - def.stern) / 2 + RAIDER.beam + 3.2 || Math.abs(l.x) > def.beam + RAIDER.beam + 3) return;
    this.rammed = 6;
    const at = this.kit.pose;
    this.kit.battle.batter(f, RACE.holes);
    f.crew?.each((i) => f.crew!.feel(i, VERB.HOLD, 1, 1.6, wall, at));
    f.plights.lay(0, VERB.PUSH, 6, 0.8, at);
    this.kit.charge(nix, 10); this.kit.charge(wall, 10);
    this.kit.tell('able', { t: this.kit.st.t, hero: HERO.NIX, k: 'ram', slot: nix, x: f.x - Math.sin(sim.heading) * RAIDER.beam, z: f.z - Math.cos(sim.heading) * RAIDER.beam });
  }

  /** Out of the sea and down among them. */
  private splash(p: PlayerSchema): void {
    const spout = this.thrown.has(p.slot), dry = p.frame !== FRAME.WATER;
    if (dry && !p.grounded && p.knack > 0 && (spout || onFoe(p.frame))) { this.leaping.add(p.slot); return; }
    if (!this.leaping.has(p.slot) || (dry && !p.grounded)) return;
    this.leaping.delete(p.slot); if (dry) this.thrown.delete(p.slot);
    if (!dry || this.kit.st.hp[p.slot] <= 0) return;
    const at = this.kit.where(p, { x: 0, y: 0, z: 0 });
    let n = 0;
    at.y += 0.9;
    this.kit.near(at, spout ? SPLASH.wider : SPLASH.reach, (f) => {
      const d = Math.hypot(f.at.x - at.x, f.at.z - at.z) || 1;
      n++;
      f.list.feel?.(f.id, VERB.PUSH, SPLASH.shove, 0.4, p.slot, at);
      if (spout) f.list.feel?.(f.id, VERB.HOLD, 1, SPLASH.flat, p.slot, at);
      f.list.strike(f.id, SPLASH.harm, (f.at.x - at.x) / d * 3, (f.at.z - at.z) / d * 3, p.slot, true);
      this.kit.harm(p.slot, SPLASH.harm);
    }, spout ? KIND.MEN | KIND.GUARDS : KIND.MEN);
    this.kit.tell('able', { t: this.kit.st.t, hero: HERO.NIX, k: 'splash', slot: p.slot, x: at.x, y: at.y - 0.9, z: at.z, n, spout });
  }

  // The chain.

  private quarry(p: PlayerSchema): Foe | undefined { const at = this.kit.where(p, this.w); return this.kit.battle.nearest(at, (f) => f.boardable && Math.hypot(f.x - at.x, f.z - at.z) < DEVIL.reach); }
  private beast(p: PlayerSchema): { list: Targets; id: number; at: Vec3 } | undefined {
    let best: { list: Targets; id: number; at: Vec3 } | undefined;
    this.kit.near(this.kit.where(p, { x: 0, y: 0, z: 0 }), DEVIL.reach, (f) => { best ??= { list: f.list, id: f.id, at: { ...f.at } }; }, KIND.BEASTS);
    return best;
  }
  may(p: PlayerSchema): string | undefined { return this.quarry(p) || this.beast(p) ? undefined : 'Nothing within 90 metres to chain'; }
  ult(p: PlayerSchema): void {
    const { st, sim } = this.kit, seconds = st.calling.until - st.t, b = this.beast(p), f = b ? undefined : this.quarry(p);
    if (b) {
      // Taken hold of once. It is for the monster to say how much of that it feels, and then it tears loose.
      const felt = b.list.feel?.(b.id, VERB.HOLD, 1, seconds, p.slot, b.at) ?? 0;
      this.chain = { beast: { ...b, left: seconds * felt, felt: felt > 0 }, slot: p.slot };
      this.kit.put({ kind: WORK.CHAIN, slot: p.slot, frame: FRAME.WATER, x: b.at.x, y: 0, z: b.at.z, seconds });
      return;
    }
    if (!f) return this.kit.end(p.slot);
    // The side she shows us goes under.
    const low = worldToShip(f.pose, sim.x, 0, sim.z, this.w).x < 0 ? -1 : 1;
    this.kit.put({ kind: WORK.CHAIN, slot: p.slot, frame: f.frame, x: low * RAIDER.beam * 0.8, y: 0.2, z: 0, yaw: low, seconds });
    f.heel = -low * DEVIL.list;
    const job = chore(low * (RAIDER.beam - 0.9), RAIDER.deck, 0.4, DEVIL.hack, () => { this.kit.tell('able', { t: this.kit.st.t, hero: HERO.NIX, k: 'hacked', slot: p.slot }); this.kit.end(p.slot); });
    f.crew?.fencers.chores.push(job);
    this.chain = { f, job, slot: p.slot };
  }
  private drag(c: NonNullable<Nix['chain']>, dt: number): void {
    if (c.beast) { if ((c.beast.left -= dt) <= 0) this.torn(c.beast, c.slot); return; }
    const f = c.f!;
    if (!f.boardable) return this.kit.end(c.slot);
    f.plights.lay(0, VERB.HOLD, 1, 0.3, f.pose);
    this.kit.battle.flooding(f, DEVIL.water * dt);
  }
  /** Loose again: it has hurt itself on the iron. One that would not be held at all costs Nix only half. */
  private torn(b: { list: Targets; id: number; at: Vec3; felt: boolean }, slot: number): void {
    this.kit.tell('able', { t: this.kit.st.t, hero: HERO.NIX, k: 'hacked', slot, x: b.at.x, z: b.at.z });
    this.kit.end(slot, b.felt ? 0 : 0.5);
    if (b.felt) { b.list.strike(b.id, DEVIL.tear, 0, 0, slot); this.kit.harm(slot, DEVIL.tear); }
  }
  over(): void {
    const c = this.chain, w = this.kit.work(WORK.CHAIN), all = c?.f?.crew?.fencers.chores, i = c?.job && all ? all.indexOf(c.job) : -1;
    if (w) this.kit.clear(w);
    if (i >= 0) all!.splice(i, 1);
    if (c?.f) c.f.heel = 0;
    this.chain = undefined;
  }
}
