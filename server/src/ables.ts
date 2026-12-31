import {
  BODIES, CHARGE, EYE, FRAME, HERO, PAIRS, STATION, TAP, WORKS, aimAt, sees, shipToWorld, spend, worldToShip, worldY,
  type PlayerInput, type Vec3,
} from '@dreadmates/shared';
import { Gale } from './heroes/gale.ts';
import { Saffron } from './heroes/saffron.ts';
import { Ember } from './heroes/ember.ts';
import type { AbleWorld, Found, HeroPart, Kit } from './heroes/kit.ts';
import { Marlow } from './heroes/marlow.ts';
import { Juno } from './heroes/juno.ts';
import { Nix } from './heroes/nix.ts';
import { Rook } from './heroes/rook.ts';
import { Silk } from './heroes/silk.ts';
import { Tully } from './heroes/tully.ts';
import { Smoke } from './heroes/smoke.ts';
import { WorkSchema, type PlayerSchema } from './schema.ts';
import { KIND, type Targets } from './targets.ts';
import { Ultimates } from './ultimates.ts';

/** Seconds before the word for the same pair is shown again. */
const AGAIN = 9;
const BITS = 8;
const vec = (): Vec3 => ({ x: 0, y: 0, z: 0 });

/** The server's side of the abilities: whose turn it is, what stands in the world by them, and what is laid on whom. What each does lies in `heroes`, one file to a hero. */
export class Ables {
  readonly parts: Readonly<Partial<Record<number, HeroPart>>>;
  readonly ults: Ultimates;
  readonly kit: Kit;
  private world: AbleWorld;
  /** Seconds each boon has left, by slot and bit. */
  private boons = new Float32Array(BODIES * BITS);
  private said = new Map<string, number>();
  private feet = vec(); private eye = vec(); private dir = vec();
  private found: Found = { list: undefined!, id: 0, at: vec(), far: 0 };
  /** Whether X was down in each slot's last input. */
  private held = new Uint8Array(BODIES);

  /** `refuse` tells one player why their ultimate did not go off. */
  constructor(world: AbleWorld, refuse: (p: PlayerSchema, why: string) => void = () => {}) {
    this.world = world;
    const { st } = world;
    for (let i = 0; i < WORKS; i++) { const w = new WorkSchema(); w.kind = w.slot = w.frame = w.x = w.y = w.z = w.yaw = w.n = w.from = w.until = 0; st.works.push(w); }
    for (let i = 0; i < BODIES; i++) st.boons.push(0);
    this.ults = new Ultimates({ st, part: (h) => this.parts[h], tell: world.tell, who: this.who, where: this.where, refuse });
    this.kit = {
      ...world, put: this.put, clear: this.clear, work: this.work, boon: this.boon, has: (s, bit) => (st.boons[s] & bit) !== 0, who: this.who, where: this.where, sight: this.sight,
      aim: this.aim, near: this.near, pair: this.pair, charge: (s, n) => this.ults.charge(s, n), harm: (s, n) => this.ults.charge(s, n / CHARGE.harm), thump: this.thump, end: (s, kept) => this.ults.end(s, kept),
    };
    this.tully = new Tully(this.kit); this.nix = new Nix(this.kit); this.marlow = new Marlow(this.kit);
    world.battle.toss = (f) => this.marlow.lift(f);
    this.parts = { [HERO.ROOK]: new Rook(this.kit), [HERO.EMBER]: new Ember(this.kit), [HERO.NIX]: this.nix, [HERO.TULLY]: this.tully, [HERO.SILK]: new Silk(this.kit), [HERO.JUNO]: new Juno(this.kit), [HERO.GALE]: new Gale(this.kit), [HERO.SAFFRON]: new Saffron(this.kit), [HERO.MARLOW]: this.marlow, [HERO.SMOKE]: new Smoke(this.kit) };
  }

  private tully: Tully; private nix: Nix; private marlow: Marlow;
  /** Has a spout thrown them, and are they still in the air? */
  flung(slot: number): boolean { return this.nix.flung(slot); }
  /** What of a blow is left for them to bear. */
  soften(p: PlayerSchema, by: number): number { return this.tully.soften(p, by); }

  /** Someone pressed the key, and `mayAble` said it was ready before their step. The shared step has already done its part. */
  press(p: PlayerSchema, i: PlayerInput): void { p.beat = Math.max(p.beat, TAP); if (this.parts[p.hero]?.press?.(p, i)) spend(p); }
  /** The same key, with nothing left to spend. */
  again(p: PlayerSchema, i: PlayerInput): void { if (this.parts[p.hero]?.again?.(p, i)) p.beat = Math.max(p.beat, TAP); }
  /** Whether X is down, with each input, and where they look. */
  hear(p: PlayerSchema, i: PlayerInput, down: boolean): void { if (down && !this.held[p.slot]) this.ults.press(p, i); this.held[p.slot] = +down; this.parts[p.hero]?.hear?.(p, i); }
  /** They fell or stepped into another space, or were put somewhere. */
  moved(p: PlayerSchema): void { this.parts[p.hero]?.moved?.(p); }
  /** Somebody new in this place, or another hero. */
  fresh(slot: number): void { this.ults.fresh(slot); this.held[slot] = 0; for (let b = 0; b < BITS; b++) this.boon(slot, 1 << b, 0); }

  /** Once a step, after everybody has moved. */
  step(dt: number): void {
    const { st } = this.world;
    this.ults.step(dt);
    for (const k in this.parts) this.parts[k]!.step?.(dt);
    for (const w of st.works) if (w.kind && st.t >= w.until) w.kind = 0;
    for (let k = 0; k < this.boons.length; k++) if (this.boons[k] > 0 && (this.boons[k] -= dt) <= 0) this.boon(Math.floor(k / BITS), 1 << k % BITS, 0);
  }

  private put: Kit['put'] = ({ kind, slot, frame, x, y, z, seconds, yaw = 0, n = 0 }) => {
    const { st } = this.world, w = st.works.find((o) => !o.kind);
    if (!w) return undefined;
    w.slot = slot; w.frame = frame; w.x = x; w.y = y; w.z = z; w.yaw = yaw; w.n = n; w.from = st.t; w.until = st.t + seconds; w.kind = kind;
    return w;
  };
  private clear = (w: WorkSchema): void => { w.kind = 0; };
  private work: Kit['work'] = (kind, slot) => this.world.st.works.find((w) => w.kind === kind && (slot === undefined || w.slot === slot));
  private boon = (slot: number, bit: number, seconds: number): void => {
    const b = this.world.st.boons, now = seconds > 0 ? b[slot] | bit : b[slot] & ~bit;
    this.boons[slot * BITS + 31 - Math.clz32(bit)] = Math.max(0, seconds);
    if (b[slot] !== now) b[slot] = now;
  };
  private who = (slot: number): PlayerSchema | undefined => { for (const p of this.world.st.players.values()) if (p.slot === slot) return p; return undefined; };
  private where = (p: PlayerSchema, out: Vec3): Vec3 => {
    const on = this.world.hull(p.frame);
    if (on) return shipToWorld(on.pose, p.x, p.y, p.z, out);
    out.x = p.x; out.z = p.z; out.y = p.frame === FRAME.WATER ? worldY(p.y, this.world.sea.height(p.x, p.z)) : p.y;
    return out;
  };
  private sight: Kit['sight'] = (p, i, eye, dir) => { this.where(p, eye); eye.y += EYE; aimAt(i.aimYaw ?? 0, i.aimPitch ?? 0, dir); };

  private aim: Kit['aim'] = (p, i, cone, far, kinds = KIND.foes) => {
    const { eye, dir } = this;
    let best = 1, got: Found | undefined;
    this.sight(p, i, eye, dir);
    for (const list of this.world.targets) if ((list.kind ?? 0) & kinds) list.each?.((id, at, radius) => {
      const dx = at.x - eye.x, dy = at.y - eye.y, dz = at.z - eye.z, d = Math.hypot(dx, dy, dz) || 1e-6;
      if (d > far + radius) return;
      // Something big is under the crosshair long before its middle is.
      const off = Math.max(0, Math.acos(Math.max(-1, Math.min(1, (dx * dir.x + dy * dir.y + dz * dir.z) / d))) - Math.atan2(radius, d)) / cone + (d / far) * 0.2;
      if (off < best && sees(eye, at.x, at.y, at.z)) { best = off; got = { list, id, at: { ...at }, far: d }; }
    });
    return got;
  };
  private near: Kit['near'] = (at, r, fn, kinds = KIND.foes, ago = 0) => {
    for (const list of this.world.targets) if ((list.kind ?? 0) & kinds) this.reach(list, at, r, fn, ago);
  };
  private reach(list: Targets, at: Vec3, r: number, fn: (f: Found) => void, ago = 0): void {
    const f = this.found;
    list.each?.((id, o, radius) => {
      const d = Math.max(0, Math.hypot(o.x - at.x, o.y - at.y, o.z - at.z) - radius);
      if (d > r) return;
      f.list = list; f.id = id; f.far = d; f.at.x = o.x; f.at.y = o.y; f.at.z = o.z;
      fn(f);
    }, ago);
  }

  private thump: Kit['thump'] = (at, reach, harm, out) => {
    const { battle } = this.world;
    for (const frame of new Set(battle.ruses.dolls.map((d) => d.frame))) { const h = this.world.hull(frame); battle.ruses.jolt(frame, h ? worldToShip(h.pose, at.x, at.y, at.z, this.feet) : at, reach); }
    for (const p of this.world.st.players.values()) {
      const o = this.where(p, this.feet), dx = o.x - at.x, dz = o.z - at.z, d = Math.hypot(dx, o.y + 0.9 - at.y, dz);
      if (d > reach || this.world.st.hp[p.slot] <= 0) continue;
      if (p.station === STATION.NONE) {
        const k = out / Math.max(0.4, Math.hypot(dx, dz)), h = this.world.hull(p.frame)?.pose.heading ?? 0, c = Math.cos(h), s = Math.sin(h);
        p.vx += (c * dx - s * dz) * k; p.vz += (s * dx + c * dz) * k; p.vy = 4; p.grounded = false;
      }
      this.world.hurt(p, Math.round(harm * (1 - 0.8 * d / reach)));
    }
  };
  private pair: Kit['pair'] = (id, a, b, at) => {
    const { st } = this.world, last = this.said.get(id) ?? -99;
    if (a === b || st.t - last < AGAIN || !PAIRS.some((o) => o.id === id)) return;
    this.said.set(id, st.t);
    this.ults.charge(a, CHARGE.pair); this.ults.charge(b, CHARGE.pair);
    const p = this.who(a), o = at ?? (p ? this.where(p, this.feet) : this.feet);
    this.world.tell('pair', { t: st.t, id, a, b, x: o.x, y: o.y, z: o.z });
  };
}
