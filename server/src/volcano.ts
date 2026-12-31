import { CINDERHORN, FIRE, FRAME, LOOT, MOUTH, OPAL_AT, falls, inFire, landFloor, scorch, type Thrown } from '@dreadmates/shared';
import type { Haul } from './haul.ts';
import type { LootSchema, PlayerSchema, VoyageState } from './schema.ts';

/** Metres past the shore at which one of the crew, or the ship, is near enough for the mountain to be worth keeping. */
const MINDS = 260, ASHORE = 90;

/** The fire island: when it throws, where the rocks come down, and what becomes of whoever stands under one or holds on to its opal. See `shared/src/volcano.ts`. */
export class Volcano {
  private st: VoyageState;
  private haul: Haul;
  private hurt: (p: PlayerSchema, by: number) => void;
  private send: (type: string, m: unknown) => void;
  private random: () => number;
  /** Rocks thrown and not yet down. Mates keep an eye on these. */
  readonly air: Thrown[] = [];
  /** Until when it rages, by the voyage's clock. */
  rage = 0;
  /** Seconds to the next rumble, and rocks still to come in this throw. */
  private wait: number; private left = 0; private next = 0;
  /** Seconds since anybody was ashore, and until fire and heat next bite: they do it twice a second. */
  private empty = 0; private bite = 0;
  private held = 0; private told = false;
  /** Whose hands it was in last, plus one. */
  private last = 0;
  /** Somebody has had the opal. It is not laid again before another map is bought. */
  private taken = false;

  constructor(st: VoyageState, haul: Haul, hurt: (p: PlayerSchema, by: number) => void, send: (type: string, m: unknown) => void, random: () => number) {
    this.st = st; this.haul = haul; this.hurt = hurt; this.send = send; this.random = random;
    this.wait = FIRE.quiet * 0.4;
  }
  /** Another map, and time for the mountain to make another opal. */
  renew(): void { if (!this.opal()) this.taken = false; }
  /** For tests: it throws in a moment. */
  rouse(): void { this.wait = 0; }
  private opal(): LootSchema | undefined { return this.st.loot.find((a) => a.kind === LOOT.OPAL); }

  step(dt: number): void {
    const { st } = this;
    let near = Infinity, ashore = false;
    if ((this.bite += dt) >= 0.5) this.bite = 0;
    for (const p of st.players.values()) if (p.frame === FRAME.LAND || p.frame === FRAME.WATER) {
      const far = Math.hypot(p.x - CINDERHORN.x, p.z - CINDERHORN.z) - CINDERHORN.r;
      near = Math.min(near, far);
      if (p.frame !== FRAME.LAND || far > 10) continue;
      ashore = true;
      if (inFire(p.x, p.z) && p.y < MOUTH.y + 1 && !this.bite) this.hurt(p, FIRE.burns / 2);
    }
    near = Math.min(near, Math.hypot(st.ship.x - CINDERHORN.x, st.ship.z - CINDERHORN.z) - CINDERHORN.r);
    this.land();
    this.mind(near, dt);
    this.empty = ashore ? 0 : this.empty + dt;
    if (this.empty > 12) this.home();
    if (near > MINDS) return;
    const raging = st.t < this.rage;
    if (raging) { if (st.t >= this.next) { this.next = st.t + FIRE.beat * (0.8 + this.random() * 0.4); this.toss(ashore); } return; }
    if (this.left > 0) { if (st.t >= this.next) { this.next = st.t + FIRE.apart; this.left--; this.toss(ashore); } return; }
    if ((this.wait -= dt) > 0) return;
    this.wait = FIRE.quiet + this.random() * FIRE.more;
    this.left = FIRE.least + Math.floor(this.random() * (FIRE.most - FIRE.least + 1)); this.next = st.t + FIRE.warn;
    this.send('news', 'fire-rumbles');
  }

  /** One more rock. Half of them are meant for somebody, near enough to make them move. It gives up rather than close the last way out. */
  private toss(ashore: boolean): void {
    const { st, random } = this, folk = ashore ? [...st.players.values()].filter((p) => p.frame === FRAME.LAND && st.hp[p.slot] > 0 && falls(p.x, p.z)) : [];
    const who = folk.length && random() < 0.5 ? folk[Math.floor(random() * folk.length)] : undefined;
    for (let n = 0; n < 12; n++) {
      const g = random() * 6.283, far = who ? 1 + random() * 4 : 9 + random() * (CINDERHORN.r - 9), x = (who?.x ?? MOUTH.x) + Math.sin(g) * far, z = (who?.z ?? MOUTH.z) + Math.cos(g) * far;
      if (!falls(x, z) || this.air.some((r) => Math.hypot(r.x - x, r.z - z) < FIRE.clear)) continue;
      const r = { t: st.t, x, z };
      this.air.push(r); this.send('rock', r);
      return;
    }
  }
  private land(): void {
    const { st, air } = this;
    while (air.length && st.t >= air[0].t + FIRE.flight) {
      const r = air.shift()!;
      for (const p of st.players.values()) {
        if (p.frame !== FRAME.LAND || st.hp[p.slot] <= 0) continue;
        const by = scorch(Math.hypot(p.x - r.x, p.z - r.z));
        if (by) this.hurt(p, by);
      }
    }
  }

  /** The opal: laid at the brink when somebody comes near, hot for as long as it is on the island, and waking the mountain when it is lifted. */
  private mind(near: number, dt: number): void {
    const a = this.opal();
    if (!a) {
      this.held = this.last = 0;
      if (!this.taken && near < ASHORE) this.haul.lodge(LOOT.OPAL, OPAL_AT.x, OPAL_AT.z, 0);
      return;
    }
    if (!this.taken) {
      if (!a.by) return;
      this.taken = true; this.rage = this.next = this.st.t; this.rage += FIRE.warn + FIRE.rage; this.next += FIRE.warn; this.left = 0;
      this.send('news', 'fire-wakes');
    }
    // Other hands are cool ones. Whoever picks up again what they set down themselves has only what it has cooled.
    if (a.by && a.by !== this.last) { this.last = a.by; this.held = Math.min(this.held, FIRE.hold - FIRE.fresh); this.told = false; }
    let p: PlayerSchema | undefined;
    if (a.by) for (const q of this.st.players.values()) if (q.slot === a.by - 1) p = q;
    if (!p || p.frame !== FRAME.LAND || Math.hypot(p.x - CINDERHORN.x, p.z - CINDERHORN.z) > CINDERHORN.r * 1.3) {
      this.held = Math.max(0, this.held - dt * FIRE.cools);
      if (!this.held) this.told = false;
      return;
    }
    this.held = Math.min(FIRE.hold + 2, this.held + dt);
    if (this.held < FIRE.hold) return;
    if (!this.told) { this.told = true; this.send('news', 'opal-burns'); }
    if (!this.bite) this.hurt(p, FIRE.blister / 2);
  }
  /** Left lying on the island with nobody by: it rolls back to where it came from. */
  private home(): void {
    const a = this.opal();
    if (!this.taken || !a || a.by || a.frame !== FRAME.LAND || Math.hypot(a.x - CINDERHORN.x, a.z - CINDERHORN.z) > CINDERHORN.r * 1.3) return;
    a.x = OPAL_AT.x; a.z = OPAL_AT.z; a.y = landFloor(a.x, a.z, 99, 99); this.taken = false;
  }
}
