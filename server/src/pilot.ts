import { PLACE, HELM, NIGH, ISLANDS, MAW, RIDE, ROCKS, SHOALS, SWELL, TRIM_MAX, WORLD_RADIUS, approach, berthOf, clamp, windDirection, wrapAngle, tornadoAt, type Tornado, type Island, type Maw, type ShipDef, type Swell } from '@dreadmates/shared';
import type { Sim } from './foe.ts';
import { Duel, type War } from './brain/duel.ts';

/** Seamanship shared by the enemy captain and the crew's own helmsman. */

/**
 * The heading nearest to `want` that passes every rock and island with room to spare, and turns back at the edge of the world.
 * `shy` is how much wider than its shallows an island is passed; `bound` is one she means to reach, and may come close to.
 * `more` is how many metres further than usual to look ahead, and `like` the heading a way round should be nearest to: how she heads now, if not said.
 */
export function safeHeading(d: ShipDef, s: Sim, want: number, shy = 8, bound?: Island, more = 0, like = s.heading): number {
  if (Math.hypot(s.x, s.z) > WORLD_RADIUS - 90) want = Math.atan2(-s.x, -s.z);
  // Never point closer to a rock than the angle its width fills. Of the ways past them that are clear of every one, the nearest to how she heads now, or to `like`.
  const n = arcs(d, s, shy, bound, more);
  if (!inArc(n, want)) return want;
  let best = NaN, least = Infinity, near = 0;
  for (let i = 0; i < n; i++) {
    if (gaps[i] < gaps[near]) near = i;
    for (let side = -1; side <= 1; side += 2) {
      const h = ats[i] + side * (clears[i] + 1e-6), off = Math.abs(wrapAngle(h - like));
      if (off < least && !inArc(n, h)) { least = off; best = h; }
    }
  }
  // Hemmed in: away from the nearest.
  return best === best ? best : ats[near] + (wrapAngle(s.heading - ats[near]) < 0 ? -1 : 1) * clears[near];
}
/** The rocks and islands near enough to matter: which way each lies, how wide a berth it needs to either side of that, and how far off it is. Used again at every call. */
const ats: number[] = [], clears: number[] = [], gaps: number[] = [];
/** Everything round to keep off: the rocks, and the sand bars that lie wide of an island. */
const STANDS = [...ROCKS, ...SHOALS];
function arcs(d: ShipDef, s: Sim, shy: number, bound: Island | undefined, more: number): number {
  // A bigger ship answers more slowly, so she looks further ahead and passes wider. So does one that wind or wave drives faster than she sails.
  const room = d.beam * 2.5 + 2.9, look = 25 + (d.bow - d.stern) * 2.4 + more + Math.max(0, s.speed - d.handling.top) * 8;
  let count = 0;
  for (let n = 0; n < STANDS.length + ISLANDS.length; n++) {
    const isle = ISLANDS[n - STANDS.length], r = isle ?? STANDS[n], wide = isle ? isle.r * 1.1 + shy : r.r;
    if (isle && isle === bound) continue;
    const rx = r.x - s.x, rz = r.z - s.z, away = Math.hypot(rx, rz), gap = away - wide;
    if (gap > look) continue;
    ats[count] = Math.atan2(rx, rz); clears[count] = Math.asin(Math.min(1, (wide + room) / away)) + 0.12; gaps[count++] = gap;
  }
  return count;
}
const inArc = (n: number, h: number): boolean => { for (let i = 0; i < n; i++) if (Math.abs(wrapAngle(h - ats[i])) < clears[i]) return true; return false; };
export function steer(s: Sim, want: number, dt: number): void {
  // Going astern the rudder works the other way: see `stepShip`.
  const wheel = clamp(-wrapAngle(want - s.heading) * 1.8, -1, 1) * (s.speed < 0 ? 1 - 2 * clamp(-s.speed / 0.8, 0, 1) : 1);
  s.wheel += clamp(wheel - s.wheel, -1.4 * dt, 1.4 * dt);
}
/** Which way to go to lie beside another ship at gun range. `side` is which side of us she is kept on, and is passed back in next time. */
export function alongside(s: Sim, other: Sim, range: number, side: number): { want: number; side: number; far: number } {
  const dx = other.x - s.x, dz = other.z - s.z, far = Math.hypot(dx, dz), to = Math.atan2(dx, dz);
  if (far >= range + 34) return { want: to, side, far };
  if (Math.abs(wrapAngle(to + side * Math.PI / 2 - s.heading)) > 2) side = -side;
  return { want: to + side * (Math.PI / 2 - clamp((far - range) / 30, -1, 1) * 0.9), side, far };
}

export const MATE = HELM;
/** Meeting the great wave: metres further than usual he looks for rocks, how far off its way she can be held while it carries her, and seconds before he is at the wheel and she begins to answer it. */
/** Metres from the tornado inside which he runs straight from it, at which he begins to go round it, and at which he thinks no more of it; and how far round from straight away he then steers. */
const SHY = { near: 115, from: 165, till: 190, round: 1.4 } as const;
const WAVE = { look: 150, lean: 0.5, answer: 2.2 } as const;

/** Haul a slow ship gently into her berth beside an island. True once she lies there. */
export function warp(d: ShipDef, s: Sim, isle: Island, dt: number): boolean {
  const b = berthOf(isle, d.beam), dx = b.x - s.x, dz = b.z - s.z, far = Math.hypot(dx, dz), step = Math.min(far, Math.min(1.7, 0.3 + far * 0.4) * dt);
  if (far > 1e-4) { s.x += (dx / far) * step; s.z += (dz / far) * step; }
  const off = wrapAngle((Math.abs(wrapAngle(s.heading)) < Math.PI / 2 ? 0 : Math.PI) - s.heading);
  s.heading = wrapAngle(s.heading + clamp(off, -0.2 * dt, 0.2 * dt));
  s.wheel = approach(s.wheel, 0, dt);
  return far < 0.05 && Math.abs(off) < 0.01;
}
/** The island whose berth she is close enough to be hauled into. */
export function berthNear(d: ShipDef, s: Sim, within = 13): Island | undefined {
  return ISLANDS.find((i) => { const b = berthOf(i, d.beam); return Math.abs(b.z - s.z) < within && Math.abs(b.x - s.x) < within * 0.7 && Math.abs(Math.sin(s.heading)) < 0.8; });
}

/** Metres out to which he goes after one he was fighting. */
export const PRESS = 450;

/** Bo, who takes the wheel whenever nobody else has it. */
export class Helmsman {
  private order: 'keep' | 'sail' | 'stop' | 'go' = 'keep';
  /** The island he is taking her to, and which way he will come alongside: 0 until he is lined up. */
  bound: Island | undefined;
  private lined = 0;
  private course = 0;
  /** A place on the open sea somebody has shown him on the chart. He stops there. */
  place: { x: number; z: number } | undefined;
  private readonly duel = new Duel();
  private readonly plan = { want: 0, pace: 0 };
  /** How we stand, for a fight. The crew's brain keeps it up to date. */
  readonly war: War = { holes: 0, hull: 1, guns: true, side: 0, board: false, beside: false, aboard: false, won: false, sent: 0 };
  /** Somewhere to go before anything else: a swimmer to pick up, or loot to lie beside. He stops there. */
  errand: { x: number; z: number; doing: number } | undefined;
  /** How fast she was going before the errand, and whether this one has been begun. */
  private way = 0; private turned = false;
  /** Gale's great wave, the state's own. The room hands it over. */
  swell: Swell | undefined;
  /** Nix's whirlpool, the state's own. */
  maw: Maw | undefined;
  /** The tornado, the state's own, and where it is now. */
  tornado: Tornado | undefined; private eye = { x: 0, z: 0 };
  /** And the great wave she is still shouting for. */
  readonly due: Swell = { from: 0, x: 0, z: 0, dir: 0 };
  /** The wave he last made up his mind about, by when it was called, and whether he takes it on the bow. */
  private shy = false; private met = 0; private bows = false;
  /** Which of the three `wave` last steered for: the great wave, the whirlpool or the tornado. */
  private dread: number = MATE.WAVE;
  /** It carried us off from a raider he was fighting: he goes back to her. Or she lay still with her sail in, and is to lie still again. */
  private chase = false; private lay = false;
  /** T on a raider: after her, however far off she is and wherever he was bound. The crew's brain says when that is over. */
  hunt = false;
  /** Told a second time, after he had warned that she would sink of it: in he goes, whatever comes. */
  reck = false;
  /** How near he is to bring us to the one he is after, by how often T has been pressed on her: one of NIGH. */
  nigh: number = NIGH.NONE;
  /** Up against her side, and there he stays. */
  get close(): boolean { return this.nigh === NIGH.RAIL; }
  /** One we have beaten draws off: he keeps after her, though nobody pointed at her. The crew's brain says when. */
  press = false;
  /** Seconds she has been trying to go ahead and has not moved, and seconds he still backs her off for that. */
  private stuck = 0; private off = 0;
  /** He stopped of himself, at the place on the chart he was sent to. */
  private there = false;
  /** Has the captain left it to him where she goes? Not under a course, nor when told to stop. */
  get loose(): boolean { return !this.leave && (this.order === 'keep' || (this.order === 'stop' && this.there)); }
  /** Told to go somewhere during a raid: go there, and let the raider be. */
  private leave = false;

  go(isle: Island, raid: boolean): void { this.order = 'go'; this.place = undefined; this.bound = isle; this.lined = 0; this.leave = raid; this.chase = this.lay = false; }
  /** To a place on the chart: a course that is set afresh all the way. */
  make(x: number, z: number, raid: boolean): void { this.sail(this.course, raid); this.place = { x, z }; }
  sail(course: number, raid: boolean): void { this.order = 'sail'; this.place = undefined; this.bound = undefined; this.course = course; this.leave = raid; this.chase = this.lay = false; }
  /** After a raider somebody has marked. Once that is over he sails on from there, and not back to a course nobody means any more. A harbour he was bound for he still makes. */
  after(): void { this.hunt = true; this.nigh = NIGH.GUNS; this.leave = false; if (this.order !== 'go') { this.order = 'keep'; this.place = undefined; } }
  /** No longer after her. */
  quit(): void { this.hunt = this.reck = false; this.nigh = NIGH.NONE; }
  /** Would she truly sink if he took her in now? */
  unfit(s: Sim): boolean { return this.duel.worn(s, this.war); }
  /** Lie still. Told so with a raider about, he lets her be. One that turns up later he fights, and lies still again after. */
  stop(raid = false): void { this.order = 'stop'; this.there = false; this.leave = raid; this.way = 0; this.bound = this.place = undefined; this.chase = this.lay = false; }
  /** Someone else has the wheel. When they let go he carries on the way they were heading. */
  rest(s: Sim): void { this.order = 'keep'; this.bound = this.place = undefined; this.course = s.heading; this.leave = this.chase = this.lay = false; this.way = 0; this.duel.reset(); }

  step(d: ShipDef, s: Sim, foe: Sim | undefined, hands: { sail: boolean; anchor: boolean }, t: number, dt: number): number {
    s.pace = 0;
    if (s.anchor > 0.6 && !this.hunt && this.order !== 'sail' && this.order !== 'go') { this.course = s.heading; steer(s, s.heading, dt); return MATE.WAITING; }
    if (!foe) { this.leave = this.chase = false; this.duel.reset(); }
    const wave = this.wave(d, s, t, foe);
    if (wave !== undefined && !(this.order === 'go' && s.speed < 3.4 && berthNear(d, s) === this.bound)) {
      // On its face she goes twice as fast as she ever does, and it is slow work to turn her there: he looks for rocks all the way it could carry her.
      // Something far off that he cannot pass and still ride must not send her into what is near.
      const far = safeHeading(d, s, wave, 8, undefined, WAVE.look, wave);
      steer(s, Math.abs(wrapAngle(far - wave)) < WAVE.lean ? far : safeHeading(d, s, wave, 8, undefined, WAVE.look / 3, wave), dt);
      // She turns tightest at half her speed, so he takes the way off her until she is round.
      const round = Math.abs(wrapAngle(wave - s.heading)) < (this.bows ? RIDE.bow : RIDE.stern) - 0.1;
      s.pace = round ? this.bows ? 0.7 : 1 : clamp((d.handling.top * 0.5 - s.speed) * 0.7, -1, 1);
      return this.dread;
    }
    if (this.chase && Math.hypot(foe!.x - s.x, foe!.z - s.z) < 100) this.chase = false;
    if (this.errand) { if (!this.turned) { this.turned = true; this.way = Math.max(this.way, s.speed); } return this.visit(d, s, this.errand, dt); }
    this.turned = false;
    if (this.order === 'stop' && !this.hunt && !this.fights(s, foe)) {
      steer(s, s.heading, dt);
      if (s.speed < 0.3 && s.sail < 0.02) { this.course = s.heading; return MATE.WAITING; }
      if (s.speed > 0.3) s.pace = -1; else s.sail = Math.max(0, s.sail - dt * 0.8);
      return MATE.STOPPING;
    }
    if (this.order === 'go' && !this.hunt && this.docking(d, s, dt, hands.anchor)) return this.bound ? MATE.MOORING : MATE.WAITING;
    if (hands.anchor) s.anchor = Math.max(0, s.anchor - dt * 0.22);
    if (hands.sail) s.trim += clamp(clamp(wrapAngle(windDirection(t) - s.heading) / TRIM_MAX, -1, 1) - s.trim, -0.5 * dt, 0.5 * dt);
    this.war.sent = this.reck ? 2 : this.hunt ? 1 : 0;
    if (this.fights(s, foe)) {
      if (this.hunt && this.order === 'keep') this.course = s.heading;
      const doing = this.duel.step(d, s, foe!, this.war, dt, this.plan);
      steer(s, safeHeading(d, s, this.plan.want), dt);
      s.pace = this.plan.pace;
      // Run up against a rock, she has no way on and does not answer the wheel: he backs her off it.
      if (this.off > 0) { this.off -= dt; s.pace = -1; } else if (s.pace > 0.4 && Math.abs(s.speed) < 0.3) { if ((this.stuck += dt) > 1.2) { this.stuck = 0; this.off = 5; } } else this.stuck = 0;
      return doing;
    }
    if (this.order === 'go') return this.approach(d, s, dt);
    if (this.place) this.toPlace(s, this.place);
    // Left with the sail in and no orders: she lies where she is.
    if (this.order === 'keep' && this.way > 1.5 && s.speed < this.way * 0.8) {
      // Back to sailing, after stopping for something.
      steer(s, safeHeading(d, s, this.course), dt); s.pace = 1;
      return MATE.SAILING;
    }
    this.way = 0;
    if (this.lay && this.order === 'keep') {
      steer(s, s.heading, dt);
      if (s.speed > 0.3) { s.pace = -1; return MATE.STOPPING; }
      this.lay = false; s.sail = 0;
    }
    if (this.order === 'keep' && s.sail < 0.05 && Math.abs(s.speed) < 0.5) { this.course = s.heading; steer(s, s.heading, dt); return MATE.WAITING; }
    steer(s, safeHeading(d, s, this.course), dt);
    if (this.order === 'sail') s.pace = 1;
    return MATE.SAILING;
  }

  /**
   * Away from the whirlpool or the tornado, whichever is by us, and otherwise the heading on which to meet the great wave, while it is near enough to matter: stern to it, and she rides. Lying nearly bow to it with no time to
   * come round, he keeps her bow to it, for half way round is where it would roll her.
   */
  wave(d: ShipDef, s: Sim, t: number, foe?: Sim): number | undefined {
    // A hole in the sea beside us: away from it, whoever called it.
    const m = this.maw;
    if (m?.from && t - m.from < MAW.lasts - 1 && s.anchor <= 0.6 && s.flood < 1 && !this.war.aboard && Math.hypot(s.x - m.x, s.z - m.z) < MAW.wide + 12) { this.bows = false; this.dread = MATE.WHIRLPOOL; return Math.atan2(s.x - m.x, s.z - m.z); }
    // The tornado: he gives it as wide a berth as there is, and runs from it with everything set.
    const o = this.tornado;
    if (o?.from && !o.held && s.anchor <= 0.6 && s.flood < 1 && !this.war.aboard) {
      const { x, z } = tornadoAt(o, t + 6, this.eye), far = Math.hypot(s.x - x, s.z - z);
      if (far < (this.shy ? SHY.till : SHY.from)) {
        this.shy = true; this.bows = false; this.dread = MATE.TORNADO;
        const away = Math.atan2(s.x - x, s.z - z), to = this.bound ?? this.place, goal = to ? Math.atan2(to.x - s.x, to.z - s.z) : this.course;
        // Near, straight away from it. Further off he goes round it, by whichever side lies nearer to where he was bound.
        const off = wrapAngle(goal - away);
        return far < SHY.near || Math.abs(off) < SHY.round ? (far < SHY.near ? away : goal) : wrapAngle(away + Math.sign(off) * SHY.round);
      }
    }
    this.shy = false;
    const w = this.due.from ? this.due : this.swell;
    if (!w?.from || s.anchor > 0.6 || s.flood >= 1 || this.war.aboard) return undefined;
    const { dir } = w, sin = Math.sin(dir), cos = Math.cos(dir), age = t - w.from, ahead = (s.x - w.x) * sin + (s.z - w.z) * cos - SWELL.speed * age + SWELL.off, left = SWELL.lasts - SWELL.sink / 2 - age;
    // Gone by, going down, never to reach us, or passing wide of us.
    if (ahead < -SWELL.back * 0.75 || left <= 0 || ahead > SWELL.face + left * SWELL.speed || Math.abs((s.x - w.x) * cos - (s.z - w.z) * sin) > SWELL.wide + SWELL.soft) return undefined;
    // The shout and the wave that comes of it are one.
    if (Math.abs(this.met - w.from) > 1) {
      this.met = w.from;
      this.chase = this.fights(s, foe) && this.duel.doing !== HELM.RUNNING;
      this.lay = this.order === 'keep' && !this.chase && s.sail < 0.05 && s.speed < 0.5;
      if (this.order === 'keep' && !this.lay) this.way = Math.max(this.way, s.speed);
      const off = Math.abs(wrapAngle(s.heading - dir)), time = Math.max(0, (ahead - SWELL.face * 0.7) / Math.max(5, SWELL.speed - s.speed * Math.cos(off)) - WAVE.answer), turn = time * d.handling.fast * 0.85;
      const stern = off - RIDE.stern + 0.1, bow = Math.PI - RIDE.bow + 0.1 - off;
      this.bows = stern > turn && bow < stern;
    }
    this.dread = MATE.WAVE;
    return this.bows ? wrapAngle(dir + Math.PI) : dir;
  }

  /** Tests keep the wheel where it is, and him off it. */
  frozen = false;
  /** How he means to fight her, as he last decided. */
  get fighting(): number { return this.duel.doing; }
  /** Is he holding a course for the guns, and is she on it? */
  get duelling(): boolean { return this.duel.held !== undefined; }
  steady(s: Sim): boolean { const c = this.duel.held; return c !== undefined && Math.abs(wrapAngle(c - s.heading)) < 0.12; }
  /** Is there a raider near enough to fight, and have we not been told to leave her be? */
  fights(s: Sim, foe: Sim | undefined): boolean {
    if (!foe) return false;
    const far = Math.hypot(foe.x - s.x, foe.z - s.z);
    // After her at any distance, but once clear of her a ship in no state to fight is put to rights first.
    return this.hunt ? this.reck || far < 150 || !this.duel.worn(s, this.war) : !this.leave && far < (this.chase || this.press || this.war.aboard || this.war.won ? PRESS : 150);
  }
  get told(): 'keep' | 'sail' | 'stop' | 'go' { return this.order; }
  /** The island she lies at, anchored or nearly there. */
  docked(d: ShipDef, s: Sim): Island | undefined { return s.anchor > 0.6 ? berthNear(d, s, 4) : undefined; }
  /** Slow enough beside her berth for the anchor to go down. */
  landing(d: ShipDef, s: Sim): boolean { return this.order === 'go' && s.speed < 0.9 && s.anchor < 1 && berthNear(d, s) === this.bound; }
  /** In her berth, or being hauled the last of the way into it. */
  arriving(d: ShipDef, s: Sim): boolean { return this.order === 'go' && s.speed < 0.9 && berthNear(d, s) === this.bound; }
  /** Has he somewhere to take her, for which the anchor must come up? */
  get bent(): boolean { return this.order === 'sail' || this.order === 'go'; }

  /** Point her at the place on the chart, and stop once she is there, or has slipped by it closer than she can turn. */
  private toPlace(s: Sim, to: { x: number; z: number }): void {
    const dx = to.x - s.x, dz = to.z - s.z, far = Math.hypot(dx, dz);
    this.course = Math.atan2(dx, dz);
    if (far < PLACE.near || (far < PLACE.near * 3 && Math.abs(wrapAngle(this.course - s.heading)) > 1.4)) { this.stop(); this.there = true; }
  }
  /** Run up beside something in the water and stop there, with it a boathook's length off the side. */
  private visit(d: ShipDef, s: Sim, to: { x: number; z: number; doing: number }, dt: number): number {
    const dx = to.x - s.x, dz = to.z - s.z, far = Math.hypot(dx, dz), at = Math.atan2(dx, dz), off = wrapAngle(at - s.heading), side = off < 0 ? -1 : 1, beam = d.beam + 2.2;
    // Aim to pass a little to one side of it.
    const want = far > beam * 1.5 ? at - side * Math.asin(Math.min(0.9, beam / far)) : s.heading + clamp(off, -0.4, 0.4) * 0.5;
    steer(s, safeHeading(d, s, want, 3), dt);
    const along = Math.cos(off) * far, near = far < beam + 4;
    const fast = near ? 0 : Math.abs(off) > 1.2 ? 2.6 : clamp(along * 0.22, 1.4, d.handling.top);
    s.pace = clamp((fast - s.speed) * 0.7, -1, 1);
    if (near && Math.abs(s.speed) < 0.4) s.pace = 0;
    return to.doing;
  }

  /** The last few metres: way off, anchor down, and hauled in by hand. */
  docking(d: ShipDef, s: Sim, dt: number, drop: boolean): boolean {
    const isle = this.bound;
    if (!isle || s.speed > 3.4 || berthNear(d, s) !== isle) return false;
    s.pace = s.speed > 0.4 ? -0.6 : 0;
    s.sail = Math.max(0, s.sail - dt * 0.6);
    const there = warp(d, s, isle, dt);
    if (drop && s.speed < 0.9) s.anchor = Math.min(1, s.anchor + dt * 0.6);
    if (there && s.anchor === 1) { this.order = 'keep'; this.bound = undefined; this.course = s.heading; }
    return true;
  }
  /** Make for a point off one end of the berth, turn onto its line, and come up it more and more slowly. */
  private approach(d: ShipDef, s: Sim, dt: number): number {
    // A ship that turns wider than the brig needs that much more room for all of it, or she circles the point for ever.
    const isle = this.bound!, b = berthOf(isle, d.beam), out = isle.side * 5, wide = Math.max(1, 0.36 / d.handling.fast), run = 70 * wide;
    let dir = this.lined;
    if (dir) {
      const along = (b.z - s.z) * dir, off = s.x - b.x;
      // Overshot, or badly off the line: go round again.
      if (along < -9 || (along < 16 && Math.abs(off) > 12)) dir = this.lined = 0;
      else {
        const lean = Math.atan(off / 15);
        steer(s, dir > 0 ? -lean : Math.PI + lean, dt);
        s.pace = clamp((clamp(along * 0.17, 1.2, 7) - s.speed) * 0.7, -1, 1);
        return MATE.MOORING;
      }
    }
    dir = s.z < b.z ? 1 : -1;
    const wx = b.x + out, wz = b.z - dir * run, dx = wx - s.x, dz = wz - s.z, far = Math.hypot(dx, dz), along = (b.z - s.z) * dir;
    if (far < 16 * wide || (along > 30 && along < 110 * wide && Math.abs(s.x - b.x) < 9 && Math.abs(wrapAngle(s.heading - (dir > 0 ? 0 : Math.PI))) < 0.9)) { this.lined = dir; return MATE.MOORING; }
    steer(s, safeHeading(d, s, Math.atan2(dx, dz)), dt);
    s.pace = clamp((clamp(4.5 + far * 0.12, 5, 20) - s.speed) * 0.7, -1, 1);
    return MATE.SAILING;
  }
}
