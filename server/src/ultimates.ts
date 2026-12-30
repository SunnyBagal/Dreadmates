import { BODIES, CHARGE, MOVES, PLAYER, STATION, type PlayerInput, type Vec3 } from '@dreadmates/shared';
import type { HeroPart } from './heroes/kit.ts';
import { CallingSchema, type PlayerSchema, type VoyageState } from './schema.ts';

/** What everyone is told of an ultimate: the shout, the moment it takes hold, its end, or that the caller was stopped before it did. */
export interface UltNews { t: number; k: 'call' | 'on' | 'over' | 'lost'; slot: number; hero: number; x: number; y: number; z: number }
interface Outside { st: VoyageState; part(hero: number): HeroPart | undefined; tell(type: string, m: unknown): void; who(slot: number): PlayerSchema | undefined; where(p: PlayerSchema, out: Vec3): Vec3; refuse(p: PlayerSchema, why: string): void }

/** Share of the charge that is left to somebody stopped in the middle of the shout. */
const LEFT = 0.5;

/** How full everyone's ultimate is, and the one that is being called or runs. There is never more than one to a crew. */
export class Ultimates {
  private full = new Float32Array(BODIES);
  private rest = new Float32Array(BODIES);
  private on = false;
  private at: Vec3 = { x: 0, y: 0, z: 0 };
  private o: Outside;
  constructor(o: Outside) {
    this.o = o;
    const c = o.st.calling = new CallingSchema();
    c.hero = c.slot = c.at = c.until = 0;
    for (let i = 0; i < BODIES; i++) o.st.ults.push(0);
  }
  /** So much nearer to it. Mates fill theirs too, and call it when they are told to. Nobody fills while their own is being used or for a while after. */
  charge(slot: number, points: number): void {
    const p = this.o.who(slot);
    if (!p || !MOVES[p.hero] || this.rest[slot] > 0 || (this.o.st.calling.hero && this.o.st.calling.slot === slot)) return;
    this.set(slot, this.full[slot] + points);
  }
  /** Somebody new, or another hero. */
  fresh(slot: number): void { this.set(slot, 0); this.rest[slot] = 0; if (this.o.st.calling.hero && this.o.st.calling.slot === slot) this.end(slot); }
  /** For tests, and for whoever comes back to their place. */
  set(slot: number, points: number): void {
    const v = this.full[slot] = Math.min(CHARGE.full, Math.max(0, points)), shown = Math.floor(v);
    if (this.o.st.ults[slot] !== shown) this.o.st.ults[slot] = shown;
  }

  /** Why it cannot be called here and now, if it cannot. */
  why(p: PlayerSchema, i: PlayerInput): string | undefined { return this.o.st.calling.hero ? 'One at a time' : this.o.part(p.hero)?.may?.(p, i); }
  press(p: PlayerSchema, i: PlayerInput): void {
    const { st } = this.o, part = this.o.part(p.hero), u = MOVES[p.hero]?.ult, c = st.calling;
    if (!u || !part || this.full[p.slot] < CHARGE.full || st.hp[p.slot] <= 0 || p.station === STATION.DOWN) return;
    const no = this.why(p, i);
    if (no) return this.o.refuse(p, no);
    c.hero = p.hero; c.slot = p.slot; c.at = st.t + u.warn; c.until = c.at + u.lasts;
    this.on = false;
    part.call?.(p, i);
    this.news('call', p);
  }
  /** Once a step. */
  step(dt: number): void {
    const { st } = this.o, c = st.calling;
    for (const p of st.players.values()) {
      if (this.rest[p.slot] > 0) this.rest[p.slot] -= dt;
      this.charge(p.slot, CHARGE.trickle * dt);
    }
    if (!c.hero) return;
    const p = this.o.who(c.slot);
    if (!this.on) {
      // Felled, gone, or somebody else by now: it comes to nothing, and half of it is lost.
      if (!p || p.hero !== c.hero || st.hp[c.slot] <= 0) { const { slot } = c; this.news('lost', p); c.hero = 0; this.set(slot, this.full[slot] * LEFT); return; }
      if (st.t < c.at) return;
      this.on = true;
      this.set(c.slot, 0);
      this.news('on', p);
      this.o.part(c.hero)?.ult(p);
      return;
    }
    if (st.t >= c.until) this.end(c.slot);
  }
  /** `kept` is how much of it is left them, 0 to 1: it came to nothing by no fault of theirs. */
  end(slot: number, kept = 0): void {
    const c = this.o.st.calling;
    if (!c.hero || c.slot !== slot) return;
    const { hero } = c, on = this.on;
    this.on = false; c.hero = 0;
    if (!on) return;
    this.rest[slot] = CHARGE.rest;
    if (kept) this.set(slot, 100 * kept);
    this.o.part(hero)?.over?.(slot);
    this.news('over', this.o.who(slot), hero, slot);
  }
  /** Does this one's ultimate have hold now? */
  running(hero: number): boolean { return this.on && this.o.st.calling.hero === hero; }
  private news(k: UltNews['k'], p: PlayerSchema | undefined, hero = this.o.st.calling.hero, slot = this.o.st.calling.slot): void {
    const a = this.at; if (p) this.o.where(p, a);
    this.o.tell('ult', { t: this.o.st.t, k, slot, hero, x: a.x, y: a.y + PLAYER.height, z: a.z } satisfies UltNews);
  }
}
