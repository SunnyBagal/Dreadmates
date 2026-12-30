import {
  BLOWS_ON, BOON, CHARGE, FLEET, FRAME, HERO, STRAW, VERB, WORK, falseShip, fooledBy, foeOf, onFoe, onShip, shipToWorld, strawOut,
  type Pose, type Vec3,
} from '@dreadmates/shared';
import type { Foe } from '../foe.ts';
import { doll, type Doll, type Seeming } from '../ruses.ts';
import type { PlayerSchema, WorkSchema } from '../schema.ts';
import { KIND } from '../targets.ts';
import type { HeroPart, Kit } from './kit.ts';

const vec = (): Vec3 => ({ x: 0, y: 0, z: 0 });

/** What he burst into, for as long as it hangs in the air. */
interface Soot extends Vec3 { slot: number; frame: number; until: number }

/** Silk: the straw man, and the false ships. */
export class Silk implements HeroPart {
  private kit: Kit;
  private straw: { doll: Doll; work: WorkSchema; slot: number } | undefined;
  private soot: Soot | undefined;
  /** Strokes and shots each slot had made, to see when Silk makes another. */
  private blows = new Map<number, number>();
  private from = { x: 0, z: 0, yaw: 0, speed: 0 };
  /** Until when one of our guns gives us away. */
  private shown = 0;
  private at = { x: 0, z: 0, heading: 0 }; private a = vec();

  constructor(kit: Kit) { this.kit = kit; kit.battle.wards.push((s, from, to) => this.struck(s, from, to)); kit.battle.fired.push((slot) => { this.shown = kit.st.t + FLEET.shown; if (slot >= 0) kit.boon(slot, BOON.UNSEEN, 0); }); }

  /** The shared step has set him down and spent the charge. */
  press(p: PlayerSchema): boolean {
    if (!strawOut(p) || p.knack !== STRAW.steps) return false;
    this.away();
    const { kit } = this, work = kit.put({ kind: WORK.STRAW, slot: p.slot, frame: p.frame, x: p.ax, y: p.ay, z: p.az, yaw: p.yaw, n: STRAW.hits, seconds: STRAW.steps / 60 });
    if (!work) return false;
    const d = doll({ frame: p.frame, x: p.ax, y: p.ay, z: p.az, girth: STRAW.girth, tall: STRAW.tall, draws: 0.45, hit: () => this.hit() });
    this.straw = { doll: d, work, slot: p.slot };
    kit.battle.ruses.dolls.push(d);
    this.blows.set(p.slot, p.blows);
    kit.boon(p.slot, BOON.UNSEEN, STRAW.unseen);
    return false;
  }
  /** The shared step has put Silk where he stood: now he stands where Silk was. */
  again(p: PlayerSchema): boolean {
    const s = this.straw;
    if (!s || s.slot !== p.slot || !strawOut(p)) return false;
    s.doll.x = s.work.x = p.ax; s.doll.y = s.work.y = p.ay; s.doll.z = s.work.z = p.az; s.work.yaw = p.yaw;
    this.kit.tell('able', { t: this.kit.st.t, hero: HERO.SILK, k: 'swap', slot: p.slot, frame: p.frame, x: p.ax, y: p.ay, z: p.az });
    return true;
  }
  /** Gone where he is not: he stands on, but there is no changing places any more. */
  moved(p: PlayerSchema): void { if (p.hook) { p.hook = 0; p.knack = 0; } }

  private hit(): void {
    const s = this.straw;
    if (!s || --s.work.n > 0) return;
    const { kit } = this, at = this.world(s.work.frame, s.work.x, s.work.y + 1, s.work.z);
    this.soot = { slot: s.slot, frame: s.work.frame, x: at.x, y: at.y, z: at.z, until: kit.st.t + STRAW.blind };
    if (!this.blow(this.soot)) this.burst(this.soot, false);
    kit.charge(s.slot, CHARGE.pair);
    this.away();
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
    const { kit } = this;
    kit.near(at, STRAW.soot * (blown ? 7 : 1), (f) => { f.list.feel?.(f.id, VERB.BLIND, 1, STRAW.blind, at.slot, at); }, KIND.MEN | KIND.GUARDS | KIND.BEASTS | (blown ? KIND.SHIPS : 0));
    kit.tell('able', { t: kit.st.t, hero: HERO.SILK, k: 'soot', slot: at.slot, x: at.x, y: at.y, z: at.z, wide: blown ? 3 : 1 });
  }
  private away(): void {
    const s = this.straw;
    if (!s) return;
    this.kit.battle.ruses.drop(s.doll); if (s.work.kind === WORK.STRAW) this.kit.clear(s.work);
    const p = this.kit.who(s.slot);
    if (p && p.hero === HERO.SILK) { p.hook = 0; p.knack = 0; }
    this.straw = undefined;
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
  private struck(s: { ship: number }, a: Vec3, b: Vec3): 'spent' | undefined {
    const w = s.ship ? this.kit.work(WORK.FLEET) : undefined;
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
    const { kit } = this, s = this.straw;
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
    if (!s) return;
    const h = s.work.frame === FRAME.LAND ? undefined : kit.hull(s.work.frame);
    if (s.work.kind !== WORK.STRAW || kit.st.t >= s.work.until || (!onShip(s.work.frame) && foeOf(s.work.frame) >= 0 && !(h && kit.afloat(h)))) this.away();
  }
}
/** How near a path from `a` to `b` passes to a spot, seen from above. */
function nearest(a: Vec3, b: Vec3, x: number, z: number): number {
  const dx = b.x - a.x, dz = b.z - a.z, k = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(a.x + dx * k - x, a.z + dz * k - z);
}
