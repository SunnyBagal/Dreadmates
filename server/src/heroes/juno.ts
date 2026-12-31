import {
  CARGO, CHARGE, ERRAND, FAMILY, FIGS_DOES, FOE_MEN, FRAME, HERO, LOOT, RAIDER, VERB, WORK, chasedOut, errand, foeFrame, sees,
  type PlayerInput, type Vec3,
} from '@dreadmates/shared';
import type { Foe } from '../foe.ts';
import type { PlayerSchema, WorkSchema } from '../schema.ts';
import { KIND } from '../targets.ts';
import type { Found, HeroPart, Kit } from './kit.ts';

const vec = (): Vec3 => ({ x: 0, y: 0, z: 0 });
/** Seconds a guardian sees nothing after his hands are off its eyes. */
const HOLDS = 0.25;
/** One errand: what for, who sent him, who or what it is about, and how long he still has at this part of it. */
interface Errand { n: number; by: number; mark?: Found; item: number; left: number; there: boolean; work: WorkSchema; shaken: boolean }

/** Juno: Figs and his errands, and the whole family. */
export class Juno implements HeroPart {
  private kit: Kit;
  private out: Errand | undefined;
  private eye = vec(); private dir = vec(); private a = vec();
  private raid: { foe: Foe; left: number; due: number; stolen: number; by: number } | undefined;

  constructor(kit: Kit) { this.kit = kit; kit.battle.homes.push((_slot, f) => { if (this.raid && this.raid.foe === f) this.raid.left -= FAMILY.fright; }); }

  press(p: PlayerSchema, i: PlayerInput): boolean {
    if (this.out || p.frame === FRAME.WATER) return false;
    const { kit } = this, mark = kit.aim(p, i, FIGS_DOES.cone, FIGS_DOES.reach, KIND.MEN | KIND.GUARDS | KIND.BEASTS), item = mark ? -1 : this.loot(p, i);
    if (!mark && item < 0) return false;
    const far = mark ? mark.far : this.farTo(item, p), n = mark ? (mark.list.kind === KIND.MEN ? ERRAND.ROB : ERRAND.BLIND) : ERRAND.FETCH, takes = errand(far);
    const at = mark ? mark.at : this.where(item);
    // While he is on somebody the work says so: `frame` is the world's, and `x y z` where he is making for.
    const work = kit.put({ kind: WORK.FIGS, slot: p.slot, frame: FRAME.LAND, ...at, n, seconds: takes });
    if (!work) return false;
    this.out = { n, by: p.slot, mark, item, left: takes, there: false, work, shaken: false };
    return true;
  }
  /** The nearest thing afloat or ashore she looks at that nobody has hold of. */
  private loot(p: PlayerSchema, i: PlayerInput): number {
    const { kit, eye, dir } = this;
    kit.sight(p, i, eye, dir);
    let best = -1, least = 1;
    kit.st.loot.forEach((l, k) => {
      if (!l.kind || l.by || l.deep || l.kind === LOOT.CHEST || (l.frame !== FRAME.WATER && l.frame !== FRAME.LAND)) return;
      const at = this.where(k), dx = at.x - eye.x, dy = at.y - eye.y, dz = at.z - eye.z, far = Math.hypot(dx, dy, dz) || 1e-6;
      if (far > FIGS_DOES.reach) return;
      const off = Math.acos(Math.max(-1, Math.min(1, (dx * dir.x + dy * dir.y + dz * dir.z) / far))) / FIGS_DOES.cone + (far / FIGS_DOES.reach) * 0.2;
      if (off < least && sees(eye, at.x, at.y, at.z)) { least = off; best = k; }
    });
    return best;
  }
  private where(item: number): Vec3 { const l = this.kit.st.loot[item], a = this.a; a.x = l.x; a.z = l.z; a.y = l.frame === FRAME.WATER ? this.kit.sea.height(l.x, l.z) + 0.2 : l.y; return a; }
  private farTo(item: number, p: PlayerSchema): number { const at = { ...this.where(item) }, me = this.kit.where(p, this.eye); return Math.hypot(at.x - me.x, at.y - me.y, at.z - me.z); }

  /** He is hit, or she is: home he comes, in a sulk. */
  private shoo(): void { const o = this.out, p = o && this.kit.who(o.by); if (!o || o.n === ERRAND.HOME) return; if (p) p.cool += FIGS_DOES.sulk; this.home(o); }
  private home(o: Errand): void {
    const p = this.kit.who(o.by);
    const far = p ? Math.hypot(this.kit.where(p, this.eye).x - o.work.x, this.eye.z - o.work.z) : 0;
    o.n = ERRAND.HOME; o.left = errand(Math.min(far, FIGS_DOES.reach));
    o.work.n = ERRAND.HOME; o.work.from = this.kit.st.t; o.work.until = this.kit.st.t + o.left;
  }

  step(dt: number): void { this.run(dt); this.family(dt); }
  private run(dt: number): void {
    const o = this.out, { kit } = this;
    if (!o) return;
    o.left -= dt;
    const p = kit.who(o.by);
    if (!p || p.hero !== HERO.JUNO) { if (o.work.kind === WORK.FIGS) kit.clear(o.work); this.out = undefined; return; }
    if (o.n === ERRAND.HOME) { if (o.left <= 0) { if (o.work.kind === WORK.FIGS) kit.clear(o.work); this.out = undefined; } return; }
    if (kit.st.hp[o.by] <= 0) return this.shoo();
    if (o.n === ERRAND.FETCH) return this.fetch(o, p, dt);
    // He goes with whoever he is after.
    const at = this.find(o);
    if (!at) return this.home(o);
    o.work.x = at.x; o.work.y = at.y; o.work.z = at.z;
    if (!o.there) { if (o.left <= 0) this.pounce(o, at); return; }
    // Somebody beside the victim pulls him off, and it is over in half the time.
    if (!o.shaken && this.helped(o, at)) { o.shaken = true; o.left *= FIGS_DOES.help; o.work.until = kit.st.t + o.left; }
    // His hands are over its eyes only for as long as he is there.
    o.mark!.list.feel?.(o.mark!.id, VERB.BLIND, 1, HOLDS, o.by, at);
    if (o.left <= 0) this.home(o);
  }
  private find(o: Errand): Vec3 | undefined {
    const m = o.mark!, a = this.a; let got = false;
    m.list.each?.((id, at) => { if (id === m.id) { a.x = at.x; a.y = at.y; a.z = at.z; got = true; } });
    return got ? a : undefined;
  }
  private helped(o: Errand, at: Vec3): boolean {
    let near = false;
    o.mark!.list.each?.((id, q) => { if (id !== o.mark!.id && Math.hypot(q.x - at.x, q.z - at.z) < FIGS_DOES.mate) near = true; });
    return near;
  }
  private pounce(o: Errand, at: Vec3): void {
    const { kit } = this, m = o.mark!, rob = o.n === ERRAND.ROB, seconds = rob ? FIGS_DOES.robs * (this.helped(o, at) ? FIGS_DOES.help : 1) : FIGS_DOES.blinds;
    const felt = m.list.feel?.(m.id, VERB.BLIND, 1, rob ? seconds : HOLDS, o.by, at) ?? 0;
    kit.tell('able', { t: kit.st.t, hero: HERO.JUNO, k: rob ? 'rob' : 'blind', slot: o.by, x: at.x, y: at.y, z: at.z, felt });
    if (rob) {
      // Everyone is watching Silk's double, so he has time for a second pocket.
      const silk = kit.work(WORK.STRAW);
      if (silk) { let twice = false; m.list.each?.((id) => { if (!twice && id !== m.id) { twice = true; m.list.feel?.(id, VERB.BLIND, 1, seconds, o.by, at); } }); if (twice) kit.pair('picked', silk.slot, o.by, at); }
      return this.home(o);
    }
    o.there = true; o.left = seconds * felt; o.work.from = kit.st.t; o.work.until = kit.st.t + o.left;
    if (felt < 0.1) this.home(o);
  }
  /** Out to it, and back with it in his arms. */
  private fetch(o: Errand, p: PlayerSchema, dt: number): void {
    const { kit } = this, l = kit.st.loot[o.item];
    if (!l.kind || l.by || l.deep) return this.home(o);
    const at = this.where(o.item);
    o.work.x = at.x; o.work.y = at.y; o.work.z = at.z;
    if (o.left > 0) return;
    if (!o.there) { o.there = true; o.work.from = kit.st.t; o.work.until = kit.st.t + 12; o.left = 0; }
    const me = kit.where(p, this.eye), dx = me.x - l.x, dz = me.z - l.z, far = Math.hypot(dx, dz);
    // Nix's current carries it, and everything near it, home by itself.
    const flow = kit.st.flows.find((f) => !!f.on && Math.hypot(f.x - l.x, f.z - l.z) < 6);
    if (flow) for (const n of kit.st.players.values()) if (n.hero === HERO.NIX) kit.pair('delivery', o.by, n.slot, at);
    const by = FIGS_DOES.speed * (flow ? 1.7 : 0.8) * dt;
    if (far < 2.2 || kit.st.t >= o.work.until - 0.05) {
      if (!p.load && far < 4) { kit.haul.take(p, o.item); kit.charge(o.by, CHARGE.treasure / 2); }
      return this.home(o);
    }
    l.x += (dx / far) * by; l.z += (dz / far) * by;
    if (flow) kit.st.loot.forEach((q, k) => { if (k !== o.item && q.kind && !q.by && !q.deep && q.frame === FRAME.WATER && Math.hypot(q.x - l.x, q.z - l.z) < 7) { q.x += (dx / far) * by; q.z += (dz / far) * by; } });
  }

  may(p: PlayerSchema): string | undefined { return this.prey(p) ? undefined : 'No raider near enough'; }
  private prey(p: PlayerSchema): Foe | undefined {
    const at = this.kit.where(p, this.eye);
    return this.kit.battle.nearest(at, (f) => f.sailing && f.flood < 1 && Math.hypot(f.x - at.x, f.z - at.z) < FAMILY.reach);
  }
  ult(p: PlayerSchema): void {
    const { kit } = this, foe = this.prey(p);
    if (!foe) return kit.end(p.slot);
    this.raid = { foe, left: FAMILY.lasts, due: FAMILY.every, stolen: 0, by: p.slot };
    kit.put({ kind: WORK.FAMILY, slot: p.slot, frame: foeFrame(foe.id), x: 0, y: 0, z: 0, n: FAMILY.many, seconds: FAMILY.lasts });
  }
  over(): void {
    const w = this.kit.work(WORK.FAMILY); if (w) this.kit.clear(w);
    if (this.raid) this.raid.foe.adrift = false;
    this.raid = undefined;
  }
  private family(dt: number): void {
    const r = this.raid, { kit } = this;
    if (!r) return;
    const { foe } = r;
    let men = 0; for (let i = 0; i < FOE_MEN; i++) if (foe.crew?.stands(i, this.a)) men++;
    r.left = chasedOut(r.left, men, dt);
    if (r.left <= 0 || !foe.sailing || foe.flood >= 1) return kit.end(r.by);
    // No gun fires, the sail comes down, and nobody has the wheel but a monkey.
    foe.gag = Math.max(foe.gag, 0.3); foe.adrift = true;
    foe.sail = Math.max(0, foe.sail - dt * 0.7); foe.wheel = Math.sin(kit.st.t * 1.9);
    if ((r.due -= dt) > 0 || r.stolen >= FAMILY.steals) return;
    r.due = FAMILY.every; r.stolen++;
    // What they pull at is not always goods. Some of it was holding the sea out.
    foe.hurts.strike((r.stolen % 2 ? 1 : -1) * RAIDER.beam * 0.9, (r.stolen - 2) * 2.4, FAMILY.hole); kit.battle.flooding(foe, FAMILY.gulp / foe.hard);
    const { sim } = kit, dx = sim.x - foe.x, dz = sim.z - foe.z, far = Math.hypot(dx, dz) || 1, kind = CARGO[Math.floor(Math.abs(Math.sin(kit.st.t * 7.3)) * CARGO.length) % CARGO.length][0];
    kit.haul.float(kind, sim.x - (dx / far) * 7, sim.z - (dz / far) * 7);
    kit.charge(r.by, CHARGE.treasure / 2);
  }
}
