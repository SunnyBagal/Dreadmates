import { BREATH, FRAME, LOOT, MAX_CREW, WRECKS, isUnder, wreckToWorld } from '@dreadmates/shared';
import type { Haul } from './haul.ts';
import type { PlayerSchema, VoyageState } from './schema.ts';

/** Seconds after a wreck is cleared before the sea gives her something else, and how far off everybody must be by then. */
const AGAIN = 420, UNSEEN = 90;
/** What a wreck may hold. Heavy things only: wood would have floated away. */
const FINDS: number[] = [LOOT.COFFER];

/** Everything the server minds about people under water: their breath, and what lies in the wrecks. */
export class Diving {
  private st: VoyageState;
  private haul: Haul;
  private hurt: (p: PlayerSchema, by: number) => void;
  private random: () => number;
  /** Seconds of breath each crew slot has left. */
  private air = new Float32Array(MAX_CREW).fill(BREATH.full);
  /** Seconds since each last paid for having none. */
  private ache = new Float32Array(MAX_CREW);
  /** Loot slot of each wreck's find, or -1, and seconds until the next. */
  private find = WRECKS.map(() => -1);
  private wait = WRECKS.map(() => 0);
  private at = { x: 0, z: 0 };

  constructor(st: VoyageState, haul: Haul, hurt: (p: PlayerSchema, by: number) => void, random: () => number = Math.random) {
    this.st = st; this.haul = haul; this.hurt = hurt; this.random = random;
    for (let i = 0; i < MAX_CREW; i++) st.breath.push(100);
    WRECKS.forEach((_, i) => this.stock(i));
  }

  /** A fresh pair of lungs, for someone who has just come aboard. */
  fresh(slot: number): void { this.air[slot] = BREATH.full; this.st.breath[slot] = 100; }

  /** Once a step, after everyone has moved. */
  step(dt: number): void {
    const st = this.st;
    for (const p of st.players.values()) {
      const s = p.slot, under = isUnder(p);
      this.air[s] = Math.min(BREATH.full, Math.max(0, this.air[s] + (under ? -dt : (dt * BREATH.full) / BREATH.back)));
      // It costs a little every second, so there is always time to turn for the surface.
      if (!under || this.air[s] > 0 || st.hp[s] <= 0) this.ache[s] = 0;
      else if ((this.ache[s] += dt) >= 1) { this.ache[s] -= 1; this.hurt(p, BREATH.harm); }
      const left = Math.ceil((this.air[s] / BREATH.full) * 100);
      if (st.breath[s] !== left) st.breath[s] = left;
    }
    for (let i = 0; i < WRECKS.length; i++) this.tend(i, dt);
  }

  private stock(i: number): void {
    const w = WRECKS[i];
    wreckToWorld(w, w.find.x, w.find.z, this.at);
    this.find[i] = this.haul.sink(FINDS[Math.floor(this.random() * FINDS.length)], this.at.x, this.at.z, w.yaw + 0.3);
    this.wait[i] = AGAIN;
  }
  private tend(i: number, dt: number): void {
    const w = WRECKS[i], a = this.st.loot[this.find[i]];
    wreckToWorld(w, w.find.x, w.find.z, this.at);
    if (a && a.kind && a.deep && a.frame === FRAME.WATER && Math.hypot(a.x - this.at.x, a.z - this.at.z) < 0.5) return;
    this.find[i] = -1;
    if ((this.wait[i] -= dt) > 0) return;
    for (const p of this.st.players.values()) if (p.frame !== FRAME.SHIP && Math.hypot(p.x - w.x, p.z - w.z) < UNSEEN) return;
    if (Math.hypot(this.st.ship.x - w.x, this.st.ship.z - w.z) > UNSEEN) this.stock(i);
  }
}
