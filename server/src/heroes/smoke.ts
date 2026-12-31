import { BEACON, FLARE, FRAME, HERO, RAIDER, VERB, WORK, beaconAt, deckHeight, flareAt, flareAway, flyBall, groundHeight, hullHalfWidth, worldToShip, wrapAngle, type PlayerInput, type Pose, type Timber, type Vec3 } from '@dreadmates/shared';
import type { Foe } from '../foe.ts';
import type { Seeming } from '../ruses.ts';
import type { PlayerSchema, WorkSchema } from '../schema.ts';
import { KIND, type Targets } from '../targets.ts';
import type { HeroPart, Kit } from './kit.ts';

const vec = (): Vec3 => ({ x: 0, y: 0, z: 0 });
const NOWHERE = { x: 1e6, y: 0, z: 0, heading: 0, pitch: 0, roll: 0 };

/** Smoke: the flare, and the light that is not there. */
export class Smoke implements HeroPart {
  private kit: Kit;
  private flight: { slot: number; from: Vec3; v: Vec3; age: number; /** How many steps behind the room its thrower saw. */ ago: number } | undefined;
  private lit: WorkSchema | undefined;
  /** Whom this one has caught already. */
  private dazed = new Map<Targets, Set<number>>();
  private wood: Timber[];
  private place = { x: 0, z: 0 }; private shown = 0; private wrecked = 0;
  private a = vec(); private b = vec(); private d = vec(); private l = vec();

  constructor(kit: Kit) {
    this.kit = kit; this.wood = [{ def: kit.def, pose: kit.pose }, ...kit.battle.foes.map((f) => ({ def: RAIDER, pose: f.pose }))];
    kit.battle.fired.push(() => { this.shown = kit.st.t + BEACON.shown; });
    kit.battle.wards.push((_s, a, b) => this.douse(a, b));
  }

  // The flare.

  press(p: PlayerSchema, i: PlayerInput): boolean {
    if (this.flight) return false;
    const { kit } = this, from = vec(), v = vec(), { ago } = kit.glimpse(p, i);
    kit.sight(p, i, from, this.d); flareAway(this.d, v);
    this.flight = { slot: p.slot, from, v, age: 0, ago };
    kit.tell('able', { t: kit.st.t, hero: HERO.SMOKE, k: 'throw', slot: p.slot, x: from.x, y: from.y, z: from.z, vx: v.x, vy: v.y, vz: v.z });
    return true;
  }
  private fly(dt: number): void {
    const s = this.flight;
    if (!s) return;
    const { a, b, d, kit } = this;
    flareAt(s.from, s.v, s.age, a); flareAt(s.from, s.v, (s.age += dt), b);
    let due = s.age >= FLARE.fuse;
    kit.near(b, FLARE.near, () => { due = true; }, KIND.MEN | KIND.GUARDS | KIND.BEASTS, s.ago);
    if (!due) {
      d.x = b.x - a.x; d.y = b.y - a.y; d.z = b.z - a.z;
      const n = Math.hypot(d.x, d.y, d.z) || 1e-6; d.x /= n; d.y /= n; d.z /= n;
      for (const f of kit.battle.foes) this.wood[f.id + 1].pose = f.boardable ? kit.lain(f.id, s.ago) : NOWHERE;
      if (flyBall(a, d, n, (x, z) => kit.sea.height(x, z), this.wood, b) === 'none') return;
    }
    this.burst(s.slot, b, s.ago);
  }
  /** Near a ship it settles over her deck and goes along with her. Otherwise it stays where it is, over land or sea. */
  private burst(slot: number, at: Vec3, ago = 0): void {
    const { kit, l } = this; this.flight = undefined; this.dazed.clear();
    let frame: number = FRAME.WATER, { x, z } = at, y = Math.max(at.y, Math.max(0, groundHeight(x, z)) + FLARE.high);
    for (const h of [kit.hull(FRAME.SHIP), ...kit.battle.foes.map((f) => (f.boardable ? kit.hull(f.frame) : undefined))]) {
      if (!h) continue;
      const foe = kit.battle.foes.find((f) => kit.hull(f.frame) === h);
      worldToShip(foe ? kit.lain(foe.id, ago) : h.pose, at.x, at.y, at.z, l);
      if (l.z < h.def.stern - 6 || l.z > h.def.bow + 6 || Math.abs(l.x) > hullHalfWidth(h.def, Math.max(h.def.stern, Math.min(h.def.bow, l.z))) + 6) continue;
      frame = foe ? foe.frame : FRAME.SHIP;
      z = Math.max(h.def.stern + 1.5, Math.min(h.def.bow - 2, l.z)); x = Math.max(-1.2, Math.min(1.2, l.x)); y = deckHeight(h.def, z) + FLARE.high + 0.6;
      break;
    }
    if (this.lit?.kind === WORK.FLARE) kit.clear(this.lit);
    this.lit = kit.put({ kind: WORK.FLARE, slot, frame, x, y, z, seconds: 7 });
    if (!this.lit) return;
    const o = this.where(this.lit);
    kit.near(o, FLARE.reach, (f) => { f.list.feel?.(f.id, VERB.BLIND, 1, FLARE.gunners, slot, o); kit.harm(slot, 25); }, KIND.SHIPS);
    this.touchOff(slot, { x: o.x, y: o.y, z: o.z });
    kit.tell('able', { t: kit.st.t, hero: HERO.SMOKE, k: 'burst', slot, x: o.x, y: o.y, z: o.z });
  }
  /** Its sparks fall on any keg of Ember's that lies under it. */
  private touchOff(slot: number, at: Vec3): void {
    const { kit, l } = this;
    for (const w of kit.st.works) {
      if (w.kind !== WORK.KEG) continue;
      const o = this.where(w); l.x = o.x; l.y = o.y; l.z = o.z;
      if (Math.hypot(l.x - at.x, l.y - at.y, l.z - at.z) > FLARE.reach) continue;
      kit.pair('fuse', slot, w.slot, l);
      kit.near(l, 0.6, (f) => { f.list.feel?.(f.id, VERB.BURN, 1, 1, slot, at); }, KIND.POWDER);
    }
  }
  private where(w: WorkSchema): Vec3 {
    const h = w.frame === FRAME.WATER ? undefined : this.kit.hull(w.frame), a = this.a;
    a.x = w.x; a.y = w.y; a.z = w.z;
    if (!h) return a;
    const c = Math.cos(h.pose.heading), s = Math.sin(h.pose.heading); a.x = h.pose.x + c * w.x + s * w.z; a.z = h.pose.z - s * w.x + c * w.z; a.y = h.pose.y + w.y;
    return a;
  }
  /** Whoever turns his face to it while it burns is caught, but only once. */
  private dazzle(): void {
    const { kit } = this, w = this.lit;
    if (!w) return;
    if (w.kind !== WORK.FLARE || kit.st.t >= w.until) { this.lit = undefined; return; }
    const at = this.where(w);
    kit.near(at, FLARE.reach, (f) => {
      let had = this.dazed.get(f.list); if (!had) this.dazed.set(f.list, had = new Set());
      if (had.has(f.id) || !this.faces(f.list, f.id, f.at, at)) return;
      had.add(f.id);
      if (f.list.feel?.(f.id, VERB.BLIND, 1, FLARE.blind, w.slot, at)) kit.harm(w.slot, 20);
    }, KIND.MEN | KIND.GUARDS | KIND.BEASTS | KIND.SHARKS);
  }
  /** Is he looking its way? Right under it, everybody is. */
  private faces(list: Targets, id: number, him: Vec3, at: Vec3): boolean {
    const { kit } = this, dx = at.x - him.x, dz = at.z - him.z, foe = kit.battle.foes.find((f) => f.crew === list), man = foe?.crew!.fencers.men[id];
    if (Math.hypot(dx, dz) < 2) return true;
    const yaw = man ? man.p.yaw + (man.over ? kit.pose.heading : foe!.heading) : (list as unknown) === kit.guards ? kit.st.guards[id]?.yaw : undefined;
    return yaw === undefined || Math.abs(wrapAngle(Math.atan2(dx, dz) - yaw)) < 1.4;
  }

  // The false beacon.

  may(p: PlayerSchema): string | undefined { return p.frame === FRAME.LAND ? 'Only at sea' : undefined; }
  call(p: PlayerSchema, i: PlayerInput): void {
    const { kit, place, a, d } = this; kit.sight(p, i, a, d); beaconAt(a, d, place);
    // Not on top of us.
    const dx = place.x - kit.sim.x, dz = place.z - kit.sim.z, far = Math.hypot(dx, dz) || 1;
    if (far < BEACON.clear) { place.x = kit.sim.x + dx / far * BEACON.clear; place.z = kit.sim.z + dz / far * BEACON.clear; }
  }
  ult(p: PlayerSchema): void {
    const { kit, place } = this, { ruses } = kit.battle;
    kit.put({ kind: WORK.BEACON, slot: p.slot, frame: FRAME.WATER, x: place.x, y: 0, z: place.z, n: BEACON.balls, seconds: 13 });
    this.shown = 0; this.wrecked = 0;
    ruses.lure = (f) => this.draws(f);
    ruses.seeming = (f): Seeming | undefined => { const w = this.draws(f); return w && { x: w.x, z: w.z, heading: 0, speed: 0 }; };
  }
  over(): void { const { ruses } = this.kit.battle, w = this.kit.work(WORK.BEACON); ruses.lure = ruses.seeming = undefined; if (w) this.kit.clear(w); }
  /** Does she believe in it? Not while our guns are talking, and not once she has met its rocks. */
  private draws(f: Foe): WorkSchema | undefined {
    const w = this.kit.work(WORK.BEACON);
    return w && this.kit.st.t >= this.shown && !(this.wrecked >> f.id & 1) && Math.hypot(f.x - w.x, f.z - w.z) < BEACON.reach ? w : undefined;
  }
  private rocks(): void {
    const { kit } = this, w = kit.work(WORK.BEACON);
    if (!w) return;
    for (const f of kit.battle.foes) {
      if (!f.boardable || this.wrecked >> f.id & 1 || this.gap(f.pose, w) > BEACON.rocks + RAIDER.beam) continue;
      this.wrecked |= 1 << f.id;
      // The faster she comes on, the harder she strikes.
      const much = Math.min(1, 0.5 + Math.max(0, f.speed) / (BEACON.fast * 2)), side = worldToShip(f.pose, w.x, 0, w.z, this.l);
      kit.battle.flooding(f, BEACON.flood * much / f.hard);
      for (let k = 0; k < BEACON.holes; k++) f.hurts.strike(Math.sign(side.x) * RAIDER.beam * 0.8, Math.max(-5, Math.min(5, side.z)) + k * 1.5, 1.4 * much);
      f.speed *= 0.1; f.plights.lay(0, VERB.HOLD, 1, 2.5, this.a);
      f.crew?.each((i) => { f.crew!.feel(i, VERB.HOLD, 1, 1.6, w.slot, f.pose); });
      kit.harm(w.slot, 60);
      kit.tell('able', { t: kit.st.t, hero: HERO.SMOKE, k: 'wreck', slot: w.slot, foe: f.id, x: (f.x + w.x) / 2, y: 0, z: (f.z + w.z) / 2 });
    }
  }
  private gap(s: Pose, at: { x: number; z: number }): number {
    const dx = at.x - s.x, dz = at.z - s.z, sin = Math.sin(s.heading), cos = Math.cos(s.heading), along = Math.max(-6, Math.min(6, dx * sin + dz * cos));
    return Math.hypot(dx - sin * along, dz - cos * along);
  }
  /** A ball through the lamp. Three of those, whoever fired them, and it is out. */
  private douse(a: Vec3, b: Vec3): 'spent' | undefined {
    const w = this.kit.work(WORK.BEACON);
    if (!w || b.y > BEACON.high) return undefined;
    const dx = b.x - a.x, dz = b.z - a.z, k = Math.max(0, Math.min(1, ((w.x - a.x) * dx + (w.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
    if (Math.hypot(a.x + dx * k - w.x, a.z + dz * k - w.z) > BEACON.girth) return undefined;
    w.n--;
    this.kit.tell('able', { t: this.kit.st.t, hero: HERO.SMOKE, k: 'hit', slot: w.slot, x: w.x, y: b.y, z: w.z, n: w.n });
    if (w.n <= 0) this.kit.end(w.slot);
    return 'spent';
  }
  step(dt: number): void { this.fly(dt); this.dazzle(); this.rocks(); }
}
