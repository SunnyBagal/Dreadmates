import { FRAME, HAVEN, MAW, MEN, RAIDER, SWELL, TRICK, aheadOf, clamp, crestAt, tornadoAt, tornadoForce, noCrest, shipToWorld, wrapAngle, type ShipDef, type Vec3 } from '@dreadmates/shared';
import { FOE, Foe, type Sim } from './foe.ts';
import { alongside, safeHeading, steer } from './pilot.ts';
import type { VoyageState } from './schema.ts';

/** What a raider's captain is about. */
export const MOOD = { /** Broadside to broadside. */ BEAM: 0, /** Across our stern, where few guns bear. */ RAKE: 1, /** Off to mend. */ AWAY: 2, /** In close, for the kill. */ CLOSE: 3, /** Rail to rail, to come aboard. */ BOARD: 4 } as const;

/** How he sails: metres off he likes to lie, and closes to on a ship in trouble; when he thinks us in trouble; and when he has had enough himself. */
export const CAPTAIN = {
  /** What a captain with new hands does otherwise: see below for what each is. */
  raw: { weak: 0.4, wet: 0.45, worn: 0.6, awash: 0.42, runs: 1, bored: 26 },
  range: 38, close: 23, weak: 0.5, wet: 0.35,
  /** How sharply he turns in or out to keep his distance: under way beside us, and going round us within `near` metres. Gently, so his guns stay on us. */
  swing: 0.45, turn: 0.4, near: 60,
  /** Hull and water at which he turns away to mend, how often he will, for how long at most, and how far he runs. */
  worn: 0.8, awash: 0.3, runs: 3, away: 34, off: 102,
  /** Seconds broadside to broadside before he tries our stern, how long he gives it, and how far behind us he crosses. */
  bored: 16, rake: 30, astern: 27,
  /** Metres behind which a chaser has kept up: no use running from him. */
  chased: 48,
  /** Chests sold before they board anybody, seconds we lie still before they think of it, how often they try, for how long, and how fast they haul the two ships together. */
  bold: 1, still: 7, /** and how long one with a hook waits, whoever he has before him */ eager: 14, tries: 2, /** seconds into a fight after which she comes in to board whoever we are, to have it over, once more than she otherwise would */ settle: 190, board: 48, haul: 0.9,
  /** Hull to hull there is no slipping away: how near that is, how long she lies there and fights it out, and how far off she must get before it can happen again. */
  locked: 15, holds: 30, free: 32,
  /** One that hangs back: how far off she keeps, just beyond her guns, and for how many seconds of the other's fight at most. */
  shy: 95, waits: 90,
  /** And one whose Gale is about to call the great wave. Stay by her side and it cannot be called. */
  wave: 66,
  /** So much nearer than usual a rock must be before he will not turn across it. */
  nigh: -18,
  /** A ship that lies broadside to broadside with him this near, for so many seconds, has found her match: he neither edges out nor tries her stern, but gives it back gun for gun, and never slower than this share of his speed. */
  match: 36, matched: 2.5, stands: 0.45,
} as const;

/** Does she still leave us to the other? */
export const hangs = (f: Foe, other: Foe | undefined): boolean => f.shy && other !== undefined && other.sailing && !other.fled && other.fought < CAPTAIN.waits;
/** How far out from our keel she is: more than nothing on the side of our own +x. */
const abreast = (f: Sim, ours: Sim): number => (f.x - ours.x) * Math.cos(ours.heading) - (f.z - ours.z) * Math.sin(ours.heading);

/** One raider's captain. He says where she goes and how fast; the battle fires her guns. */
export class Captain {
  mood: number = MOOD.BEAM;
  private since = 0; private runs = 0; private tries = 0; private still = 0; private across = 1; private way = 1; private lock = 0; private match = 0;
  /** The course she holds beside a ship that has matched her. */
  private course: number | undefined;
  private eye = { x: 0, z: 0 };
  private crest = noCrest(); private p: Vec3 = { x: 0, y: 0, z: 0 };
  private st: VoyageState;
  constructor(st: VoyageState) { this.st = st; }
  reset(): void { this.mood = MOOD.BEAM; this.since = this.runs = this.tries = this.still = this.lock = this.match = 0; this.course = undefined; }
  private turn(mood: number): void { this.mood = mood; this.since = 0; }

  /** How many of us stand on our own deck. */
  private hands(): number { let n = 0; for (const p of this.st.players.values()) if (p.frame === FRAME.SHIP && this.st.hp[p.slot] > 0) n++; return n; }

  /** One step at her wheel. `other` is the raider she hunts with, if there is one. */
  step(f: Foe, ours: Sim, def: ShipDef, other: Foe | undefined, dt: number): void {
    const { st } = this, how = f.raw ? CAPTAIN.raw : CAPTAIN, dx = ours.x - f.x, dz = ours.z - f.z, far = Math.hypot(dx, dz), to = Math.atan2(dx, dz);
    this.since += dt;
    // Which side of us she lies on, and how far along.
    const side = Math.sign(abreast(f, ours)) || 1, pair = other && other.is === FOE.SAILING && !other.boarded && Math.hypot(other.x - ours.x, other.z - ours.z) < 110 ? other : undefined;
    const prize = ours instanceof Foe, weak = prize ? ours.flood > how.wet : st.hull < how.weak || ours.flood > how.wet || (st.players.size > 0 && this.hands() <= 1);
    this.still = ours.speed < 1.5 ? this.still + dt : 0;
    // One we took from them they only mean to sink.
    const crew = f.crew, settle = f.last || f.fought > CAPTAIN.settle, fit = !prize && (f.last && crew !== undefined && [1, 2, 3].some(crew.up) || crew !== undefined && crew.hands > 1 && f.flood < 0.5 && (settle ? this.tries <= CAPTAIN.tries : this.tries < CAPTAIN.tries && (st.voyage ?? 0) >= CAPTAIN.bold));
    const hurt = !f.last && f.crew !== undefined && f.crew.hands > 0 && this.runs < how.runs && f.hurts.open > 1 && (f.hurts.hull < how.worn - this.runs * 0.25 || f.flood > how.awash + this.runs * 0.2);
    if (far < CAPTAIN.locked) this.lock += dt; else if (far > CAPTAIN.free) this.lock = 0;
    const held = far < CAPTAIN.locked && this.lock < CAPTAIN.holds && this.mood !== MOOD.BOARD;
    this.match = far < CAPTAIN.match && Math.cos(f.heading - ours.heading) > 0.8 && ours.speed > 2 ? Math.min(CAPTAIN.matched + 2, this.match + dt) : Math.max(0, this.match - dt);
    const waits = hangs(f, other), matched = !waits && !f.aces.room && this.match > CAPTAIN.matched && (this.mood === MOOD.BEAM || this.mood === MOOD.CLOSE);
    if (held && this.mood !== MOOD.BEAM && this.mood !== MOOD.CLOSE) this.turn(MOOD.BEAM);
    if (waits) this.mood = MOOD.BEAM; else switch (this.mood) {
      case MOOD.AWAY:
        // Tight again, or out of time, or there is no shaking us off.
        if ((!f.hurts.open && f.flood < 0.12) || this.since > CAPTAIN.away || (this.since > 14 && far < CAPTAIN.chased)) this.turn(MOOD.BEAM);
        break;
      case MOOD.RAKE:
        // And whoever has come up beside her has seen through it.
        if (this.match > CAPTAIN.matched || this.since > CAPTAIN.rake || abreast(f, ours) * this.across > 20 || far > 110) this.turn(MOOD.BEAM);
        break;
      case MOOD.BOARD:
        // Beaten off, or it came to nothing. She does not sail away from men of hers who are still with us.
        if (crew?.aboard) this.since = Math.min(this.since, CAPTAIN.board - 4);
        if (this.since > CAPTAIN.board || far > 70 || !(f.men & MEN.all & ~1)) this.turn(MOOD.BEAM);
        break;
      default: {
        if (fit && far < (f.last ? 200 : 60) && (weak && ours.speed < 7 || this.still > CAPTAIN.still || settle || f.tricks.kind === TRICK.HOOK && this.since > CAPTAIN.eager) && !(pair && pair.captain.mood === MOOD.BOARD)) { this.tries++; this.turn(MOOD.BOARD); break; }
        if (held || matched && !(hurt && far < 100)) break;
        if (hurt && far < 100) { this.runs++; this.turn(MOOD.AWAY); break; }
        // Two of them never lie on the same side for long: whoever is further off goes round.
        const crowded = pair !== undefined && pair.captain.mood !== MOOD.RAKE && far > Math.hypot(pair.x - ours.x, pair.z - ours.z) && Math.sign(abreast(pair, ours)) === side;
        if (far < 70 && !this.match && this.since > (crowded ? 5 : how.bored) && (crowded || !pair)) { this.across = -side; this.turn(MOOD.RAKE); break; }
        const mood = weak ? MOOD.CLOSE : MOOD.BEAM;
        if (mood !== this.mood) this.mood = mood;
      }
    }
    const ahead = (f.x - ours.x) * Math.sin(ours.heading) + (f.z - ours.z) * Math.cos(ours.heading);
    if (this.mood !== MOOD.BOARD) f.sail = Math.min(1, f.sail + dt * 0.3);
    let want: number;
    f.pace = 1;
    if (held) {
      const way = Math.cos(f.heading - ours.heading) < 0 ? Math.PI : 0;
      want = ours.heading + way; f.pace = way ? -0.5 : clamp(ours.speed / 10.5 - ahead * 0.03, -0.5, 0.6);
    } else if (this.mood === MOOD.AWAY && far < CAPTAIN.off - 24) want = to + Math.PI;
    else if (this.mood === MOOD.RAKE) {
      // To a spot behind our rudder, and on past it to the other side.
      const back = def.stern - CAPTAIN.astern, on = abreast(f, ours) * this.across > -16 ? 45 : 6;
      shipToWorld({ x: ours.x, y: 0, z: ours.z, heading: ours.heading, pitch: 0, roll: 0 }, this.across * on, 0, back, this.p);
      want = Math.atan2(this.p.x - f.x, this.p.z - f.z);
      // Still beside us: she backs her sail and drops astern first, instead of cutting through us.
      if (ahead > def.stern - 12 && abreast(f, ours) * this.across < 0 && ours.speed > 2) { want = ours.heading + side * 0.2; f.pace = -0.5; }
    } else if (this.mood === MOOD.BOARD) want = this.lay(f, ours, def, side, ahead, dt);
    else {
      // Mending, she keeps us company from just out of reach.
      const range = waits ? CAPTAIN.shy : this.mood === MOOD.AWAY ? CAPTAIN.off : f.aces.room ? CAPTAIN.wave : this.mood === MOOD.CLOSE ? CAPTAIN.close : CAPTAIN.range;
      ({ want, side: f.side } = alongside(f, ours, range, f.side));
      if (far < Math.min(CAPTAIN.near, range + 34)) want = to + f.side * (Math.PI / 2 - clamp((far - range) / 30, -1, 1) * CAPTAIN.turn);
      // Match our speed, so she stays with us instead of shooting past.
      if (far < range + 34) f.pace = clamp(ours.speed / 9 + (far - range) * 0.02, 0, 1);
      if (ours.speed > 3 && far < range + 34 && Math.abs(ahead) < 45) {
        // We have way on, so she keeps her station on our beam: our course, a little in or out, a little faster or slower. Round and round is for a ship that lies still.
        want = ours.heading - side * clamp((Math.abs(abreast(f, ours)) - range) / 22, -1, 1) * CAPTAIN.swing;
        f.pace = clamp(ours.speed / 10.5 - (ahead + 2) * 0.03, 0.05, 1);
      }
    }
    if (matched && !held && (this.mood === MOOD.BEAM || this.mood === MOOD.CLOSE)) {
      // She holds her course, level with us, and it is for us to come nearer or draw off. Nearer than her guns like she still gives us room, or two hulls grind on each other.
      if (this.course === undefined || Math.abs(wrapAngle(this.course - ours.heading)) > 0.5) this.course = f.heading;
      want = this.course + side * clamp((CAPTAIN.close - 5 - Math.abs(abreast(f, ours))) / 40, 0, 0.12);
      f.pace = clamp(ours.speed / 10.5 - ahead * 0.03, CAPTAIN.stands, 1);
    } else this.course = undefined;
    // She has lost sight of us.
    const lure = f.ruses.lure?.(f);
    if (lure) { want = Math.atan2(lure.x - f.x, lure.z - f.z); f.pace = 1; f.sail = Math.min(1, f.sail + dt * 0.3); }
    // The great wave: bow into it, whatever else there was to do, once he sees how high it stands. That may be soon enough, and may not.
    const c = crestAt(st.swell, st.t, this.crest);
    if (c.high > 1) { const a = aheadOf(c, f.x, f.z); if (a > -SWELL.back * 0.4 && a < 45 + 55 * ((st.swell.from * 7.31) % 1)) { want = Math.atan2(-c.dx, -c.dz); f.pace = 0.7; } }
    // The sea opens beside her: away from it with all she has, as soon as he has grasped what it is. Some take two seconds over that, some more than three. Once it holds her that is no use.
    const m = st.maw, out = m?.from ? Math.hypot(f.x - m.x, f.z - m.z) : Infinity;
    if (out < MAW.wide + 14 && st.t - m.from > 2 + 1.4 * ((m.from * 7.31) % 1)) { want = Math.atan2(f.x - m.x, f.z - m.z); f.pace = 1; f.sail = Math.min(1, f.sail + dt * 0.5); }
    // A tornado he sees too late, or he would never be lured into one: only when it already has the wind out of his sails.
    if (st.tornado?.from && tornadoForce(st.tornado, st.t) > 0.3) { const o = tornadoAt(st.tornado, st.t, this.eye); if (Math.hypot(f.x - o.x, f.z - o.z) < 48) { want = Math.atan2(f.x - o.x, f.z - o.z); f.pace = 1; f.sail = Math.min(1, f.sail + dt * 0.5); } }
    let safe = safeHeading(RAIDER, f, want, HAVEN);
    // The way she wants may be clear, and a rock lie close by between that and where she heads now. She does not swing her bow across it, but goes by on this side of it first.
    const turn = wrapAngle(safe - f.heading), clear = (h: number): boolean => safeHeading(RAIDER, f, h, HAVEN, undefined, CAPTAIN.nigh) === h;
    if (Math.abs(turn) > 0.3 && clear(f.heading)) for (let a = 0.15; a < Math.abs(turn); a += 0.15) { const h = f.heading + Math.sign(turn) * a; if (!clear(h)) { safe = f.heading + Math.sign(turn) * (a - 0.15); break; } }
    // Round a rock she goes on from there on the course that took her past it.
    if (this.course !== undefined && Math.abs(wrapAngle(safe - want)) > 0.05) this.course = safe;
    // No room to go round there.
    if (this.mood === MOOD.RAKE && Math.abs(wrapAngle(safe - want)) > 0.25) this.turn(MOOD.BEAM);
    steer(f, safe, dt);
  }

  /** Away from us with everything she can carry. */
  flee(f: Foe, ours: Sim, dt: number): void { f.pace = 1; f.sail = Math.min(1, f.sail + dt * 0.3); steer(f, safeHeading(RAIDER, f, Math.atan2(f.x - ours.x, f.z - ours.z), HAVEN), dt); }

  /** Rail to rail: onto a line along our side, bow to bow or bow to stern as she happens to come, slowing as she draws level; then hooks across, and they haul the two ships together. Gives the heading to steer. */
  private lay(f: Foe, ours: Sim, def: ShipDef, side: number, ahead: number, dt: number): number {
    const off = abreast(f, ours) * side, near = def.beam + RAIDER.beam + 0.7, sin = Math.sin(ours.heading), cos = Math.cos(ours.heading), level = Math.abs(ahead) < 9 && off < near + 11;
    // Under way there is only one way to lie. Lying still, whichever way brings her on; once level, whichever she already has.
    if (ours.speed > 2.5) this.way = 1;
    else if (level) this.way = Math.sign(Math.cos(f.heading - ours.heading)) || 1;
    else if (Math.abs(ahead) > 16) this.way = -Math.sign(ahead);
    // How far she still has to come along that line, and how far she is outside it. Not lined up yet, she keeps out where she can turn.
    const left = -ahead * this.way, line = level ? near : near + clamp(Math.abs(left) * 0.3 - 1, 1, 12), wide = off - line;
    const want = ours.heading + (this.way > 0 ? 0 : Math.PI) - side * this.way * Math.atan(wide / 9) * (level ? 0.35 : 1);
    const pace = Math.max(0, ours.speed * this.way + (level ? clamp(left * 0.25, 0, 2) : clamp(Math.abs(left) * 0.32, 2.6, 8)));
    f.sail = clamp(f.sail + clamp(clamp(pace / 6, 0, 1) - f.sail, -0.5 * dt, 0.4 * dt), 0, 1);
    f.pace = f.speed > pace + 0.4 ? -1 : clamp(pace / 10, 0, 1);
    if (level) {
      const by = CAPTAIN.haul * dt, out = clamp(near - off, -1, 1) * side, on = clamp(-ahead, -1, 1);
      f.x += (cos * out + sin * on) * by; f.z += (cos * on - sin * out) * by;
      // The hooks swing her in line too.
      f.heading += clamp(wrapAngle(ours.heading + (this.way > 0 ? 0 : Math.PI) - f.heading), -1, 1) * 0.25 * dt;
    }
    return want;
  }
}
