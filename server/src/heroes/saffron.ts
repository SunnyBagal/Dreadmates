import {
  BOON, EYE, FRAME, HERO, HOOK, HP, POT, SPILL, STATION, SUPPER, VERB, WORK, aimAt, bitten, floorAt, hullHalfWidth, inBreath, inSpill, onFoe, shipToWorld, worldToShip,
  type Vec3,
} from '@dreadmates/shared';
import { doll, type Doll } from '../ruses.ts';
import type { PlayerSchema, WorkSchema } from '../schema.ts';
import { KIND, type Targets } from '../targets.ts';
import type { HeroPart, Kit } from './kit.ts';

const vec = (): Vec3 => ({ x: 0, y: 0, z: 0 });
/** She can kick it from this near. Seconds between two scaldings of the same man. */
const KICK = 3.2, SCALD = 0.5;

/** Saffron: the pot, and the supper that makes everyone breathe fire. */
export class Saffron implements HeroPart {
  private kit: Kit;
  private pot: { work: WorkSchema; doll: Doll; spilt: boolean } | undefined;
  private a = vec(); private eye = vec(); private dir = vec(); private scald = 0;
  /** Whether Rook was in the air, by slot. */
  private aloft = new Set<number>();

  constructor(kit: Kit) {
    this.kit = kit;
    kit.hot.push((slot, list, id) => this.sear(slot, list, id));
    kit.battle.homes.push((slot, f) => { if (kit.has(slot, BOON.HOT)) f.plights.lay(0, VERB.BURN, 24, 5, this.a); });
  }

  press(p: PlayerSchema): boolean {
    if (!p.grounded || p.station !== STATION.NONE || p.frame === FRAME.WATER) return false;
    this.away();
    const { kit } = this, h = kit.hull(p.frame), at = { x: p.x + Math.sin(p.yaw) * POT.out, y: p.y, z: p.z + Math.cos(p.yaw) * POT.out };
    // On the deck in front of her, or at her feet where there is no room for it.
    if (h && (Math.abs(at.x) > hullHalfWidth(h.def, at.z) - 0.35 || Math.abs(floorAt(h.def, at.x, at.z, p.y + 0.3) - p.y) > 0.35)) { at.x = p.x; at.z = p.z; }
    const work = kit.put({ kind: WORK.POT, slot: p.slot, frame: p.frame, ...at, yaw: p.yaw, n: 0, seconds: POT.lasts });
    if (!work) return false;
    const d = doll({ frame: p.frame, ...at, girth: POT.girth, tall: POT.tall, draws: 0.8, hit: () => this.tip(this.pot?.work.yaw ?? 0, false) });
    this.pot = { work, doll: d, spilt: false };
    kit.battle.ruses.dolls.push(d);
    return true;
  }
  /** Over it goes, the way she looks. */
  again(p: PlayerSchema): boolean {
    const o = this.pot;
    if (!o || o.spilt || o.work.slot !== p.slot || o.work.frame !== p.frame || Math.hypot(p.x - o.work.x, p.z - o.work.z) > KICK) return false;
    this.tip(p.yaw, true);
    return true;
  }
  /** `ours` is false when an enemy has knocked it over: then it is only spilt, and scalds nobody. */
  private tip(yaw: number, ours: boolean): void {
    const o = this.pot;
    if (!o || o.spilt) return;
    const { kit } = this, w = o.work;
    kit.battle.ruses.drop(o.doll);
    kit.tell('able', { t: kit.st.t, hero: HERO.SAFFRON, k: ours ? 'kick' : 'tip', slot: w.slot, frame: w.frame, x: w.x, y: w.y, z: w.z, yaw });
    if (!ours) { this.away(); return; }
    o.spilt = true; w.n = 1; w.yaw = yaw; w.from = kit.st.t; w.until = kit.st.t + SPILL.lasts;
  }
  private away(): void {
    const o = this.pot;
    if (!o) return;
    this.kit.battle.ruses.drop(o.doll); if (o.work.kind === WORK.POT) this.kit.clear(o.work);
    this.pot = undefined;
  }

  /** A hot blade or a hot ball has gone home. */
  private sear(slot: number, list: Targets, id: number): void { if (this.kit.has(slot, BOON.HOT)) list.feel?.(id, VERB.BURN, POT.burn, POT.burns, slot, this.a); }

  ult(p: PlayerSchema): void {
    const { kit, a, eye } = this;
    kit.where(p, a);
    for (const o of kit.st.players.values()) {
      if (kit.st.hp[o.slot] <= 0 || o.station === STATION.DOWN) continue;
      kit.where(o, eye);
      if (Math.hypot(eye.x - a.x, eye.y - a.y, eye.z - a.z) > SUPPER.near) continue;
      kit.st.hp[o.slot] = bitten(kit.st.hp[o.slot]);
      kit.boon(o.slot, BOON.FIRE, SUPPER.lasts);
    }
  }
  over(): void { for (const o of this.kit.st.players.values()) this.kit.boon(o.slot, BOON.FIRE, 0); }

  step(dt: number): void {
    this.scald -= dt;
    this.simmer(dt);
    this.breathe();
    this.landing();
    if (this.scald <= 0) this.scald = SCALD;
  }
  private simmer(dt: number): void {
    const o = this.pot, { kit } = this, { st } = kit;
    if (!o) return;
    const w = o.work, h = kit.hull(w.frame);
    if (w.kind !== WORK.POT || st.t >= w.until || (onFoe(w.frame) && !(h && kit.afloat(h)))) return this.away();
    if (o.spilt) {
      if (this.scald > 0) return;
      const mid = this.place(w.frame, w.x, w.y, w.z);
      const from = { ...mid }, age = st.t - w.from;
      kit.near(from, SPILL.far + 1, (f) => {
        const at = h ? worldToShip(h.pose, f.at.x, f.at.y, f.at.z, this.eye) : f.at;
        // Their middle is what is found: the stew is about their feet.
        const r = f.list.kind === KIND.MEN ? 0.9 : 0;
        if (!inSpill(w, age, { x: at.x, y: at.y - r, z: at.z })) return;
        f.list.feel?.(f.id, VERB.HOLD, SPILL.slip, SPILL.falls, w.slot, from); f.list.feel?.(f.id, VERB.BURN, SPILL.burn, 1.5, w.slot, from);
      }, KIND.MEN | KIND.GUARDS);
      return;
    }
    for (const p of st.players.values()) {
      if (p.frame !== w.frame || st.hp[p.slot] <= 0 || Math.abs(p.y - w.y) > 1.6 || Math.hypot(p.x - w.x, p.z - w.z) > POT.reach) continue;
      if (st.hp[p.slot] < HP.full) st.hp[p.slot] = Math.min(HP.full, st.hp[p.slot] + POT.heals * dt);
      // Laid on afresh now and then, not sixty times a second.
      if (this.scald <= 0) kit.boon(p.slot, BOON.HOT, POT.hot);
    }
  }
  /** Whoever has had a bite breathes the way they look. */
  private breathe(): void {
    const { kit, eye, dir } = this;
    if (kit.st.calling.hero !== HERO.SAFFRON) return;
    if (this.scald > 0) return;
    for (const p of kit.st.players.values()) {
      if (!kit.has(p.slot, BOON.FIRE) || p.station === STATION.DOWN || (p.frame === FRAME.WATER && p.y < 0)) continue;
      kit.where(p, eye); eye.y += EYE;
      const h = kit.hull(p.frame);
      aimAt(p.yaw + (h ? h.pose.heading : 0), p.pitch, dir);
      kit.near(eye, SUPPER.far + 3, (f) => {
        const round = f.list.kind === KIND.SHIPS ? SUPPER.side : f.list.kind === KIND.MEN ? 0.6 : 1.2;
        if (inBreath(eye, dir, f.at, round)) f.list.feel?.(f.id, VERB.BURN, f.list.kind === KIND.SHIPS ? SUPPER.hull : SUPPER.burn, SUPPER.burns, p.slot, eye);
      });
    }
  }
  /** Fed at the pot, Rook comes down on her deck in a ring of fire. */
  private landing(): void {
    const { kit } = this;
    for (const p of kit.st.players.values()) {
      if (p.hero !== HERO.ROOK) continue;
      const up = p.hook === HOOK.FLUNG || p.station === STATION.ROPE;
      if (up) { this.aloft.add(p.slot); continue; }
      if (!this.aloft.has(p.slot) || !p.grounded) continue;
      this.aloft.delete(p.slot);
      if (!onFoe(p.frame) || !kit.has(p.slot, BOON.HOT)) continue;
      const at = { ...kit.where(p, this.a) };
      kit.near(at, 3.4, (f) => { f.list.feel?.(f.id, VERB.BURN, 14, 3, p.slot, at); }, KIND.MEN);
      for (const o of kit.st.players.values()) if (o.hero === HERO.SAFFRON) kit.pair('landing', o.slot, p.slot, at);
      kit.tell('able', { t: kit.st.t, hero: HERO.SAFFRON, k: 'ring', slot: p.slot, x: at.x, y: at.y, z: at.z });
    }
  }
  private place(frame: number, x: number, y: number, z: number): Vec3 {
    const h = this.kit.hull(frame), a = this.a;
    if (h) return shipToWorld(h.pose, x, y, z, a);
    a.x = x; a.y = y; a.z = z; return a;
  }
}
