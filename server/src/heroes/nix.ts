import {
  DEVIL, FLOW, FRAME, HERO, MAW, RACE, RAIDER, SPLASH, SPOUT, STREAM, VERB, WORK, clamp, mawFlow, mawForce, onFoe, onShip, ride, shelter, worldToShip, wrapAngle,
  type Vec3,
} from '@dreadmates/shared';
import type { Foe, Sim } from '../foe.ts';
import { FlowSchema, type PlayerSchema, type WorkSchema } from '../schema.ts';
import { KIND } from '../targets.ts';
import type { HeroPart, Kit } from './kit.ts';

/** The water Nix leaves behind, what it carries off, and the whirlpool. */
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
  /** The whirlpool that is open: whose it is, and which ships it has had, 0 for ours. */
  private whirl: { slot: number; had: Set<number>; work: WorkSchema | undefined } | undefined; private flow = { x: 0, z: 0 };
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
    this.maw(dt);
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

  // The whirlpool.

  /** The raider she means it for. */
  private quarry(p: PlayerSchema): Foe | undefined { const at = this.kit.where(p, this.w); return this.kit.battle.nearest(at, (f) => f.boardable && Math.hypot(f.x - at.x, f.z - at.z) < DEVIL.reach); }
  /** Off her own beam, on the side away from us, and a little ahead of where she is going: whichever way she heads, a quick helm can still get her clear of it, and nobody simply leaves it astern. */
  private spot(f: Foe): { x: number; z: number } {
    const { sim } = this.kit, on = f.speed * DEVIL.lead, ax = Math.cos(f.heading), az = -Math.sin(f.heading), way = (f.x - sim.x) * ax + (f.z - sim.z) * az < 0 ? -1 : 1, side = way * (DEVIL.off + way * DEVIL.skew);
    return { x: Math.fround(f.x + ax * side + Math.sin(f.heading) * on), z: Math.fround(f.z + az * side + Math.cos(f.heading) * on) };
  }
  may(p: PlayerSchema): string | undefined {
    const f = this.quarry(p);
    if (!f) return 'No raider within 90 metres';
    const o = this.spot(f); return shelter(o.x, o.z) < 0.6 ? 'Too near land' : undefined;
  }
  ult(p: PlayerSchema): void {
    const { st } = this.kit, f = this.quarry(p);
    if (!f) return this.kit.end(p.slot);
    const o = this.spot(f);
    Object.assign(st.maw, { from: st.t, ...o });
    this.whirl = { slot: p.slot, had: new Set(), work: this.kit.put({ kind: WORK.MAW, slot: p.slot, frame: FRAME.WATER, ...o, y: 0, n: 0, seconds: MAW.lasts }) };
  }
  /** One step of it. It makes no difference between friend and foe: whatever floats goes round. */
  private maw(dt: number): void {
    const { st, sim, battle } = this.kit, { maw } = st, age = st.t - maw.from, o = this.whirl;
    if (!maw.from) return;
    if (age >= MAW.lasts) { maw.from = 0; this.whirl = undefined; for (const f of battle.foes) f.spun = false; return; }
    const force = mawForce(age), out = age > MAW.lasts - MAW.sink * 0.7;
    for (const s of [sim, ...battle.foes]) {
      const f = s === sim ? undefined : s as Foe, id = f ? f.id + 1 : 0;
      if (f ? !f.boardable : sim.flood >= 1) { if (f) f.spun = false; continue; }
      // Our anchor holds us, more or less. A raider's cable parts.
      const holds = !f && s.anchor > 0.6 ? 0.3 : 1, eases = 1 - this.fights(s) * (o?.had.has(id) ? 0 : DEVIL.fights); mawFlow(maw, force, s.x, s.z, MAW.hull, this.flow);
      s.x += this.flow.x * holds * eases * dt; s.z += this.flow.z * holds * eases * dt;
      const r = Math.hypot(s.x - maw.x, s.z - maw.z), in_ = !out && age > DEVIL.slack && r < DEVIL.grip && holds === 1;
      if (in_) {
        if (!o?.had.has(id)) { o?.had.add(id); if (f && o?.work) o.work.n |= 1 << f.id; if (f && o) this.kit.harm(o.slot, 40); }
        // The wheel is no use to anybody. She goes the way the water goes.
        s.speed *= Math.exp(-2.4 * dt);
        s.heading = wrapAngle(s.heading + clamp(wrapAngle(Math.atan2(this.flow.x, this.flow.z) - s.heading), -1, 1) * (1 - Math.exp(-1.6 * dt)));
        if (f) { battle.flooding(f, DEVIL.water * dt); f.gag = Math.max(f.gag, 0.3); }
        else { sim.flood = Math.min(DEVIL.most, Math.max(sim.flood, sim.flood + DEVIL.ours * dt)); battle.swamped = true; battle.drown(0.3); }
      }
      if (f) f.spun = in_;
      if (out && o?.had.delete(id)) this.spit(s, f, o.slot);
    }
    for (const a of st.loot) if (a.kind && !a.by && !a.deep && a.frame === FRAME.WATER && mawFlow(maw, force, a.x, a.z, MAW.body, this.flow)) { a.x += this.flow.x * dt; a.z += this.flow.z * dt; }
  }
  /** How well she fights the water, 0 to 1: with way on her, and her helm hard over away from the eye or her stern already to it. */
  private fights(s: Sim): number {
    const { maw } = this.kit.st, off = wrapAngle(Math.atan2(s.x - maw.x, s.z - maw.z) - s.heading);
    return clamp((s.speed - 2) / 3, 0, 1) * (Math.abs(off) < 0.6 ? 1 : clamp(-s.wheel * Math.sign(off) * 1.5, 0, 1));
  }
  /** The sea closes and throws out what it had. */
  private spit(s: Sim, f: Foe | undefined, slot: number): void {
    const { st, battle } = this.kit, { maw } = st, at = { x: maw.x, y: 0, z: maw.z };
    if (f) {
      f.plights.lay(0, VERB.PUSH, DEVIL.spit, 1.1, at); battle.flooding(f, DEVIL.hurt / f.hard);
      for (const z of [-3, 2]) f.hurts.strike((z < 0 ? -1 : 1) * RAIDER.beam * 0.8, z, 1);
      this.kit.harm(slot, 40);
    } else { s.speed = Math.max(s.speed, 7); battle.breach(this.kit.def.beam * 0.8, 1); }
    this.kit.tell('able', { t: st.t, hero: HERO.NIX, k: 'spat', slot, ship: f ? f.id + 1 : 0, x: s.x, z: s.z });
  }
}
