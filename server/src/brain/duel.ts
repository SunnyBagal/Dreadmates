import { HELM, ISLANDS, HAVEN, RAIDER, clamp, wrapAngle, type ShipDef } from '@dreadmates/shared';
import type { Sim } from '../battle.ts';

/** How things stand with us, for whoever decides how to fight her. */
export interface War {
  /** Open holes, and how sound the timbers are, 0 to 1. */
  holes: number; hull: number;
  /** Somebody is at a gun, or free to run to one. */
  guns: boolean;
  /** Which side a person has a gun manned on: 1 port, -1 starboard, 0 neither or both. She is shown to that side. */
  side: number;
  /** We mean to board her: lie against her side, and stay there. */
  board: boolean;
  /** She is to lie broadside to broadside with us, near enough for every power we have. */
  beside: boolean;
  /** Some of ours are on her deck. Her guns are silent, and nobody leaves them there. */
  aboard: boolean;
  /** She has struck: there is nothing in her to run from, and only a ship of ours that is going down leaves her. */
  won: boolean;
  /** Somebody has marked her with T: 1, he closes and does not ease off for a little water. 2, told so twice, he does not run either. */
  sent: number;
}
/** Metres: the range the guns like, the edges of what will do, and out of reach of hers. */
const RANGE = { like: 44, near: 27, far: 74, safe: 96 } as const;
/** Metres of water left between the two ships for a leap across. A person clears two and a half without trying. */
const LEAP = 0.3;
/** Metres from our rail to her keel, side by side. Of all the powers thrown at a ship Rook's gaff carries least far, 22 m; the rest reach 35 m and more. */
export const ABREAST = 17;
/** Seconds a plan is kept, so nobody changes their mind at every wave. */
const KEEP = 8;
/** Seconds it takes to bring her beam on. */
const TURNING = 1.5;

/**
 * How to fight a raider. The old way was to steer for a place beside her at every moment; she did the same, and the two ships
 * waltzed round each other. A gunner wants a steady deck. So he picks a course that brings her abeam, lets the wheel be, and
 * only chooses again when she has drawn out of the arc of the guns.
 */
export class Duel {
  doing: number = HELM.CLOSING;
  private course: number | undefined;
  private since = 0;
  private side = 1;
  /** The course he is holding for the gunners, if he is holding one. */
  get held(): number | undefined { return this.course; }
  reset(): void { this.course = undefined; this.since = 0; this.berth = this.end = 0; this.doing = HELM.CLOSING; }

  /** Is she in no state to fight anybody? Then he runs. */
  worn(s: Sim, war: War): boolean { return war.won ? s.flood > 0.82 : war.hull < 0.18 || s.flood > (this.doing === HELM.RUNNING ? 0.5 : 0.82) || (war.holes >= 4 && s.flood > 0.5); }
  /** Gives the course and the pace. */
  step(d: ShipDef, s: Sim, f: Sim, war: War, dt: number, out: { want: number; pace: number }): number {
    const dx = f.x - s.x, dz = f.z - s.z, far = Math.hypot(dx, dz), to = Math.atan2(dx, dz), off = wrapAngle(to - s.heading), top = d.handling.top;
    this.since += dt;
    const was = this.doing, sticky = this.since < KEEP;
    // First, are we fit to fight at all?
    const worn = war.sent < 2 && this.worn(s, war);
    const wet = !war.sent && !war.won && s.flood > (was === HELM.EASING ? 0.22 : 0.45) && war.holes > 0;
    if (war.board && war.aboard) this.turn(HELM.BOARDING);
    else if (worn) this.turn(HELM.RUNNING);
    else if (wet && f.flood < 0.75) this.turn(HELM.EASING);
    else if (was === HELM.RUNNING || was === HELM.EASING) this.turn(HELM.CLOSING);

    if (this.doing === HELM.RUNNING) { out.want = this.away(s, to); out.pace = 1; return this.doing; }
    if (this.doing === HELM.EASING) {
      // Open the range, with her on the quarter where our guns still reach her, and pump.
      const side = off < 0 ? -1 : 1;
      out.want = far < RANGE.safe ? to - side * 2.25 : to - side * 1.7;
      out.pace = 1;
      return this.doing;
    }

    if (war.board) {
      this.turn(HELM.BOARDING);
      // While she is under way he comes in from her side, at her speed. One that lies still, or has some of ours on her, he berths against.
      if (Math.abs(f.speed) > 2.2 && !war.aboard) this.abeam(d, s, f, war, out, d.beam + RAIDER.beam + LEAP); else this.lay(d, s, f, off, war, out);
      return this.doing;
    }
    if (war.beside) { this.turn(HELM.BESIDE); this.abeam(d, s, f, war, out, d.beam + ABREAST); return this.doing; }
    if (this.doing === HELM.BOARDING || this.doing === HELM.BESIDE) this.turn(HELM.CLOSING);

    // Where she will be by the time we have turned.
    const soon = 2.2, fx = f.x + Math.sin(f.heading) * f.speed * soon, fz = f.z + Math.cos(f.heading) * f.speed * soon;
    // Two ships running at each other close fast, and turning takes time: the turn begins on the range as it will be.
    const ahead3 = TURNING, near3 = Math.hypot(dx + (Math.sin(f.heading) * f.speed - Math.sin(s.heading) * s.speed) * ahead3, dz + (Math.cos(f.heading) * f.speed - Math.cos(s.heading) * s.speed) * ahead3);
    if (Math.min(far, this.course === undefined && Math.abs(off) < 1.2 ? near3 : far) > RANGE.far + (this.course === undefined ? 0 : 14)) {
      // Too far. Close with her, but aim to one side, so the last turn is a small one.
      if (this.course !== undefined || (was !== HELM.CLOSING && was !== HELM.FINISHING && !sticky)) { this.course = undefined; }
      this.turn(f.flood > 0.55 ? HELM.FINISHING : HELM.CLOSING);
      const ahead = clamp(far / 22, 1, 8), px = f.x + Math.sin(f.heading) * f.speed * ahead, pz = f.z + Math.cos(f.heading) * f.speed * ahead;
      // Come up on the side that leaves us heading her way.
      const across = wrapAngle(to - f.heading);
      if (war.side) this.side = war.side; else if (far > 95) this.side = Math.sin(across) > 0 ? 1 : -1;
      const beam = f.heading + this.side * -Math.PI / 2, x = px + Math.sin(beam) * RANGE.like, z = pz + Math.cos(beam) * RANGE.like;
      out.want = Math.atan2(x - s.x, z - s.z);
      out.pace = 1;
      return this.doing;
    }

    // Close enough. Pick a steady course with her on the beam, and stay on it while she stays in the arc.
    const lost = Math.abs(Math.abs(off) - Math.PI / 2) > 0.8 || (war.side !== 0 && Math.sign(off) !== war.side), tight = far < RANGE.near, wide = far > RANGE.far;
    if (this.course === undefined || ((lost || tight || wide) && !(sticky && Math.abs(wrapAngle(this.course - s.heading)) > 0.12))) {
      const near = Math.atan2(fx - s.x, fz - s.z), gap = Math.hypot(fx - s.x, fz - s.z), lean = clamp((gap - RANGE.like) / 60, -0.35, 0.35);
      let best = Infinity, pick = s.heading, stern = false;
      for (const side of [1, -1]) {
        const c = wrapAngle(near + side * (Math.PI / 2 - lean));
        // The less turning the better; going her way keeps us in company; and off her quarter her own guns cannot reach us.
        const turn = Math.abs(wrapAngle(c - s.heading)), along = Math.abs(wrapAngle(c - f.heading)), behind = Math.cos(wrapAngle(near + Math.PI - f.heading));
        const cost = turn + along * 1 + (war.side === side ? 7 : 0);
        if (cost < best) { best = cost; pick = c; stern = behind < -0.45 && along > 0.9; }
      }
      this.course = pick;
      this.doing = stern ? HELM.STERN : f.flood > 0.6 ? HELM.FINISHING : HELM.BROADSIDE;
      this.since = 0;
    }
    out.want = this.course;
    // Keep level with her: drop back a little if she is astern of the beam, press on if she draws ahead.
    const lead = Math.cos(off) * far;
    out.pace = clamp(f.speed / top + 0.1 + lead * 0.035, 0.25, 1);
    return this.doing;
  }
  /**
   * Alongside her, and going her way at her speed. She turns away from anyone who comes close, so the place beside her swings with her,
   * and he steers by how that place moves, and not only by where it is.
   */
  private lay(d: ShipDef, s: Sim, f: Sim, off: number, war: War, out: { want: number; pace: number }): void {
    this.berthing(d, s, f, off, war, out);
    // Right about in front of one lying still, he picks a side to turn to and keeps to it. Else a heavy ship swings to and fro, and sails on.
    const turn = wrapAngle(out.want - s.heading);
    if (this.end === 0 || Math.abs(turn) < 1.6) this.about = 0; else if (Math.abs(turn) > 2.2 && !this.about) this.about = Math.sign(turn);
    if (this.about) out.want = s.heading + this.about * 1.6;
  }
  private berthing(d: ShipDef, s: Sim, f: Sim, off: number, war: War, out: { want: number; pace: number }): void {
    // Beside one that lies still he need not go her way: he comes in from whichever end he is at, and lies bow to her stern if that is how he comes.
    const was = this.end < 0, still = Math.abs(f.speed) < (this.end ? 2.2 : 1.5), on = (s.x - f.x) * Math.sin(f.heading) + (s.z - f.z) * Math.cos(f.heading);
    if (!still) this.end = 0; else if (this.end === 0 || Math.abs(on) > 25 || (Math.abs(on) > 12 && Math.hypot(s.x - f.x, s.z - f.z) > 28)) this.end = Math.abs(on) > 12 ? (on > 0 ? -1 : 1) : Math.cos(s.heading - f.heading) < 0 ? -1 : 1;
    // Her port side is her starboard from the other end.
    if (this.end < 0 !== was) this.berth = -this.berth;
    const back = this.end < 0, way = back ? f.heading + Math.PI : f.heading, speed = back ? -f.speed : f.speed;
    const sin = Math.sin(way), cos = Math.cos(way), dx = s.x - f.x, dz = s.z - f.z;
    // Where we are as she sees it, or as she would if she lay the other way about: out from her side, and ahead.
    const x = cos * dx - sin * dz, z = sin * dx + cos * dz, far = Math.hypot(x, z), beam = d.beam + RAIDER.beam + LEAP;
    if (this.berth === 0 || Math.abs(x) > beam) this.berth = x < 0 ? -1 : 1;
    const ex = this.berth * beam - x, ez = -z, swing = f.turn * this.berth * beam;
    // She lies still, or all but, or has some of ours on her: he stops beside her, and backs down again if he has run past.
    const along = Math.cos(s.heading - way), beside = (war.aboard || still) && far < 22 && Math.abs(ex) < 8;
    // Come to a stop with her bow or stern to the other's side, a ship cannot turn: he takes way on again, past her if he must, until she lies along her.
    if (!still || (beside && along > 0.85)) this.crosswise = false; else if (beside && along < 0.6 && Math.abs(s.speed) < 1.2) this.crosswise = true;
    if (this.crosswise) {
      out.want = way + Math.sign(ex) * Math.min(Math.acos(clamp(1 - Math.abs(ex) / 14, 0, 1)), ez > 15 ? Math.atan2(Math.abs(ex), ez - 10) : Math.PI);
      out.pace = clamp((clamp(3.2 + Math.max(0, ez) * 0.1, 3.2, 7) - s.speed) * 0.6, -1, 1);
      return;
    }
    if (beside) {
      if (!still || Math.abs(ex) < 0.6) this.creep = 0; else if (Math.abs(ex) > 1.2 && !this.creep) this.creep = ez < 0 ? -1 : 1;
      // Still a good way out, he makes longer and quicker strokes: a heavy ship comes no nearer by short ones.
      const wide = Math.abs(ex) > 2.5 && !war.aboard;
      if (Math.abs(ez) > (wide ? 10 : 4)) this.creep = this.creep && Math.sign(ez);
      const go = this.creep ? this.creep * (wide ? 2.4 : 1.2) : clamp(speed + (Math.abs(ez) < 1.5 ? 0 : ez * 0.3), -1.5, 3);
      out.want = way + clamp(ex * 0.15, -0.5, 0.5) * (s.speed < 0 ? -1 : 1);
      out.pace = clamp((go - s.speed) * 0.6, -1, 1);
      return;
    }
    // In fast from far off, and gently at the last.
    const vx = clamp(ex * 0.4, -1, 1) * Math.min(3 + far * 0.12, 9), vz = Math.max(0.6, speed - swing + clamp(ez * 0.35, -5, 6)), fast = Math.hypot(vx, vz);
    out.want = way + Math.atan2(vx, vz) + f.turn * 0.8;
    // Bow on to her and close, he comes in slowly: he means to lie beside her, not to ram her.
    const most = Math.abs(off) < 0.6 && far < 30 ? Math.max(3.5, speed + 1.5) : d.handling.top;
    // A ship turns tightest at half speed. Flat out, two of them can chase each other's sterns in a ring for ever.
    const round = Math.abs(wrapAngle(out.want - s.heading)) > 0.9 ? d.handling.top * 0.45 : Infinity, like = Math.min(fast, most, round);
    out.pace = clamp(like / d.handling.top + (like - s.speed) * 0.45, -1, 1);
  }
  /**
   * Side by side with her, broadside to broadside, and there he keeps us however she turns. The place beside her swings with her, so he goes at the speed of that place
   * and leans in or out only gently: a ship that is steered hard at so small a mark swings past it and back for ever.
   */
  private abeam(d: ShipDef, s: Sim, f: Sim, war: War, out: { want: number; pace: number }, /** metres from keel to keel */ R: number): void {
    const top = d.handling.top, dx = s.x - f.x, dz = s.z - f.z, still = Math.abs(f.speed) < (this.end ? 2.2 : 1.5);
    // One that lies still can be lain beside either way about. He comes in whichever way he is heading.
    if (!still) this.end = 0; else if (this.end === 0 || Math.hypot(dx, dz) > 60) this.end = Math.cos(Math.atan2(-dx, -dz) - f.heading) < 0 ? -1 : 1;
    const way = this.end < 0 ? f.heading + Math.PI : f.heading, speed = this.end < 0 ? -f.speed : f.speed, sin = Math.sin(way), cos = Math.cos(way);
    const x = cos * dx - sin * dz, z = sin * dx + cos * dz;
    // A person at a gun has her on that side of us, if there is a choice. Otherwise whichever side of her we are on.
    if (Math.abs(x) > 6 || this.berth === 0) this.berth = x < 0 ? -1 : 1;
    if (war.side && Math.abs(z) > 45) this.berth = -war.side;
    // Rail to rail he draws level a little way out first: coming in on her quarter the two only grind on each other, and he never gets further.
    if (R < d.beam + ABREAST - 1) R += clamp((Math.abs(z) - 6) * 0.6, 0, 6);
    const ex = this.berth * R - x, ez = -z, swing = f.turn * this.berth * R, goes = Math.max(0, speed - swing);
    const far = Math.hypot(ex, ez);
    if (far > 26) {
      // To where that place will be when we get there, and round her rather than through her.
      const t = clamp(far / Math.max(4, s.speed), 0, 9), across = Math.abs(x) < R * 0.7 && Math.sign(z) === Math.sign(ez) ? 0 : ex;
      const px = across + (Math.abs(x) < R * 0.5 ? this.berth * 8 : 0), pz = ez + speed * t;
      out.want = way + Math.atan2(px, pz);
      const round = Math.abs(wrapAngle(out.want - s.heading)) > 0.9 ? top * 0.5 : Infinity, like = Math.min(top, round, Math.max(4, goes + far * 0.18));
      out.pace = clamp(like / top + (like - s.speed) * 0.45, -1, 1);
      return;
    }
    // How fast we draw in or out already, seen from the place we make for.
    // To turn as she turns a heavy ship needs the wheel further over than a light one.
    const lead = 1 / (1.5 * d.handling.fast), vx = Math.sin(s.heading - way) * s.speed, soon = ex - vx * 1.2;
    const lean = Math.atan(soon / (still ? 12 : 16)) * (s.speed < 0 ? -1 : 1);
    out.want = way + clamp(lean, -0.7, 0.7) + clamp(f.turn * lead, -0.6, 0.6);
    let like = goes + clamp(ez * 0.28, -4, 4.5);
    if (still) {
      // A ship with no way on cannot be steered. So beside one that lies still he goes ahead a good length and astern a good length, and is nearer each time, until he lies as he should.
      const askew = Math.abs(wrapAngle(way - s.heading));
      if (Math.abs(ex) < 1.5 && Math.abs(ez) < 6 && askew < 0.2) this.creep = 0;
      else if (!this.creep && (Math.abs(ex) > 3.5 || Math.abs(ez) > 9 || askew > 0.35)) this.creep = ez < 0 ? -1 : 1;
      if (this.creep * ez < -12) this.creep = -this.creep;
      if (this.creep) like = this.creep > 0 ? 3.2 : -2.4;
    } else {
      this.creep = 0;
      // Much too near: out he goes, and with enough way on to steer her out.
      if (Math.abs(x) < R - 6 && R > d.beam + ABREAST - 1) like = Math.max(like, goes + 3);
    }
    out.pace = Math.abs(like) < 0.3 && Math.abs(s.speed) < 0.4 ? 0 : clamp(like / top + (like - s.speed) * 0.5, -1, 1);
  }
  private berth = 0;
  /** Beside one lying still: 1 to lie as she does, -1 the other way about, 0 while she is under way. */
  private end = 0;
  /** The side he has chosen to come about to, or 0. */
  private about = 0;
  /** Creeping ahead or astern to get nearer, for at rest she cannot be steered. */
  private creep = 0;
  /** He came in across her and lost his way: he is working round to lie along her. */
  private crosswise = false;
  private turn(to: number): void { if (this.doing === to) return; this.doing = to; this.since = 0; this.course = undefined; }
  /** Straight away from her, bending toward a harbour if one lies that way: raiders keep out of those. */
  private away(s: Sim, to: number): number {
    let want = to + Math.PI, near = 700;
    for (const i of ISLANDS) {
      const at = Math.atan2(i.x - s.x, i.z - s.z), far = Math.hypot(i.x - s.x, i.z - s.z) - i.r - HAVEN;
      if (far < near && Math.abs(wrapAngle(at - to)) > 1.1) { near = far; want = at; }
    }
    return want;
  }
}
