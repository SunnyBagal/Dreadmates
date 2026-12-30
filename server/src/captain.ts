import { FRAME, HAVEN, RAIDER, SWELL, aheadOf, clamp, crestAt, noCrest, shipToWorld, wrapAngle, type ShipDef, type Vec3 } from '@dreadmates/shared';
import { FOE, type Foe, type Sim } from './foe.ts';
import { alongside, safeHeading, steer } from './pilot.ts';
import type { VoyageState } from './schema.ts';

/** What a raider's captain is about. */
export const MOOD = { /** Broadside to broadside. */ BEAM: 0, /** Across our stern, where few guns bear. */ RAKE: 1, /** Off to mend. */ AWAY: 2, /** In close, for the kill. */ CLOSE: 3 } as const;

/** How he sails: metres off he likes to lie, and closes to on a ship in trouble; when he thinks us in trouble; and when he has had enough himself. */
export const CAPTAIN = {
  range: 38, close: 23, weak: 0.4, wet: 0.45,
  /** Hull and water at which he turns away to mend, how often he will, for how long at most, and how far he runs. */
  worn: 0.6, awash: 0.42, runs: 2, away: 34, off: 102,
  /** Seconds broadside to broadside before he tries our stern, how long he gives it, and how far behind us he crosses. */
  bored: 26, rake: 30, astern: 27,
  /** Metres behind which a chaser has kept up: no use running from him. */
  chased: 48,
} as const;

/** How far out from our keel she is: more than nothing on the side of our own +x. */
const abreast = (f: Sim, ours: Sim): number => (f.x - ours.x) * Math.cos(ours.heading) - (f.z - ours.z) * Math.sin(ours.heading);

/** One raider's captain. He says where she goes and how fast; the battle fires her guns. */
export class Captain {
  mood: number = MOOD.BEAM;
  private since = 0; private runs = 0; private across = 1;
  private crest = noCrest(); private p: Vec3 = { x: 0, y: 0, z: 0 };
  private st: VoyageState;
  constructor(st: VoyageState) { this.st = st; }
  reset(): void { this.mood = MOOD.BEAM; this.since = this.runs = 0; }
  private turn(mood: number): void { this.mood = mood; this.since = 0; }

  /** How many of us stand on our own deck. */
  private hands(): number { let n = 0; for (const p of this.st.players.values()) if (p.frame === FRAME.SHIP && this.st.hp[p.slot] > 0) n++; return n; }

  /** One step at her wheel. `other` is the raider she hunts with, if there is one. */
  step(f: Foe, ours: Sim, def: ShipDef, other: Foe | undefined, dt: number): void {
    const { st } = this, dx = ours.x - f.x, dz = ours.z - f.z, far = Math.hypot(dx, dz), to = Math.atan2(dx, dz);
    this.since += dt;
    // Which side of us she lies on, and how far along.
    const side = Math.sign(abreast(f, ours)) || 1, pair = other && other.is === FOE.SAILING && !other.boarded && Math.hypot(other.x - ours.x, other.z - ours.z) < 110 ? other : undefined;
    const weak = st.hull < CAPTAIN.weak || ours.flood > CAPTAIN.wet || (st.players.size > 0 && this.hands() <= 1);
    const hurt = f.crew !== undefined && f.crew.hands > 0 && this.runs < CAPTAIN.runs && f.hurts.open > 1 && (f.hurts.hull < CAPTAIN.worn - this.runs * 0.25 || f.flood > CAPTAIN.awash + this.runs * 0.2);
    switch (this.mood) {
      case MOOD.AWAY:
        // Tight again, or out of time, or there is no shaking us off.
        if ((!f.hurts.open && f.flood < 0.12) || this.since > CAPTAIN.away || (this.since > 14 && far < CAPTAIN.chased)) this.turn(MOOD.BEAM);
        break;
      case MOOD.RAKE:
        if (this.since > CAPTAIN.rake || abreast(f, ours) * this.across > 20 || far > 110) this.turn(MOOD.BEAM);
        break;
      default: {
        if (hurt && far < 100) { this.runs++; this.turn(MOOD.AWAY); break; }
        // Two of them never lie on the same side for long: whoever is further off goes round.
        const crowded = pair !== undefined && pair.captain.mood !== MOOD.RAKE && far > Math.hypot(pair.x - ours.x, pair.z - ours.z) && Math.sign(abreast(pair, ours)) === side;
        if (far < 70 && this.since > (crowded ? 5 : CAPTAIN.bored) && (crowded || !pair)) { this.across = -side; this.turn(MOOD.RAKE); break; }
        const mood = weak ? MOOD.CLOSE : MOOD.BEAM;
        if (mood !== this.mood) this.mood = mood;
      }
    }
    const ahead = (f.x - ours.x) * Math.sin(ours.heading) + (f.z - ours.z) * Math.cos(ours.heading);
    let want: number;
    f.pace = 1;
    if (this.mood === MOOD.AWAY && far < CAPTAIN.off - 24) want = to + Math.PI;
    else if (this.mood === MOOD.RAKE) {
      // To a spot behind our rudder, and on past it to the other side.
      const back = def.stern - CAPTAIN.astern, on = abreast(f, ours) * this.across > -16 ? 45 : 6;
      shipToWorld({ x: ours.x, y: 0, z: ours.z, heading: ours.heading, pitch: 0, roll: 0 }, this.across * on, 0, back, this.p);
      want = Math.atan2(this.p.x - f.x, this.p.z - f.z);
      // Still beside us: she backs her sail and drops astern first, instead of cutting through us.
      if (ahead > def.stern - 12 && abreast(f, ours) * this.across < 0 && ours.speed > 2) { want = ours.heading + side * 0.2; f.pace = -0.5; }
    } else {
      // Mending, she keeps us company from just out of reach.
      const range = this.mood === MOOD.AWAY ? CAPTAIN.off : this.mood === MOOD.CLOSE ? CAPTAIN.close : CAPTAIN.range;
      ({ want, side: f.side } = alongside(f, ours, range, f.side));
      // Match our speed, so she stays with us instead of shooting past.
      if (far < range + 34) f.pace = clamp(ours.speed / 9 + (far - range) * 0.02, 0, 1);
      if (ours.speed > 3 && far < range + 34 && Math.abs(ahead) < 45) {
        // We have way on, so she keeps her station on our beam: our course, a little in or out, a little faster or slower. Round and round is for a ship that lies still.
        want = ours.heading - side * clamp((Math.abs(abreast(f, ours)) - range) / 22, -1, 1);
        f.pace = clamp(ours.speed / 10.5 - (ahead + 2) * 0.03, 0.05, 1);
      }
    }
    // The great wave: bow into it, whatever else there was to do.
    const c = crestAt(st.swell, st.t, this.crest);
    if (c.high > 1) { const a = aheadOf(c, f.x, f.z); if (a > -SWELL.back * 0.4 && a < 95) { want = Math.atan2(-c.dx, -c.dz); f.pace = 0.7; } }
    const safe = safeHeading(RAIDER, f, want, HAVEN);
    // No room to go round there.
    if (this.mood === MOOD.RAKE && Math.abs(wrapAngle(safe - want)) > 0.25) this.turn(MOOD.BEAM);
    steer(f, safe, dt);
  }
}
