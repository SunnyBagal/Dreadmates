import { ACT, GUARD, LAIR, TUNE, TUNES, darkness, hourAt, inHaven, isShanty, lastsOf, partOf, sightAt, clamp } from '@dreadmates/shared';
import { FOE } from './foe.ts';

/** What the conductor looks at. The room's own state fits. */
export interface Stage {
  t: number; storm: number;
  ship: { x: number; z: number; speed: number; flood: number; anchor: number }; /** The raiders. */ foes: ArrayLike<{ is: number; ship: { x: number; z: number; flood: number } }>;
  hull: number; hp: ArrayLike<number>; guards: ArrayLike<{ act: number; kind?: number; part?: number }>;
  tune: number; tuneAt: number; take: number; danger: number;
}

/** Seconds of nothing but sea: after a raider is sighted, and before the band starts again after a fight, a lost ship, or a tune. */
const HUSH = { sighted: 4, won: 5, away: 9, lost: 25, tune: 28, spare: 18, first: 7 };
/** A raider this far off, or out of sight for so many seconds, is no longer a fight. */
const FAR = 190, GONE = 9;
/** How fierce it is with the Bellwarden himself awake: one more of the band comes in with each part of the fight. */
const MASTER = [0.44, 0.67, 0.92] as const;
/** Seconds between two shanties, so an anchor dropped and raised again does not start another. */
const SUNG = 100;
/** Notice of a change, so that everyone's band has time to turn the page. */
const NOTICE = 0.5;

/**
 * Chooses what the band plays. `tune` begins at `tuneAt` on the shared clock, and whatever came before it stops there.
 * So a change is told a moment ahead and falls on a beat, except a raider coming into sight: that silences the band at once.
 */
export class Conductor {
  private wait = 0;
  private quiet = HUSH.first;
  private unseen = 0; private still = 0; private sungAt = -1e9; private turn = 0; private watch = 0; private anchorWas = 1; private fighting = false; private lost = false; private sailed = false;
  /** Was it a raider we fought, and not the guardians? Then there is something to sing about. */
  private foeHere = false;
  /** What to play once the hush is over, if it matters. */
  private next = 0;
  /** The last time we looked, for a clock that has been moved. */
  private seen = 0;
  /** How often each tune has begun. */
  private played: number[] = TUNES.map(() => 0);

  step(s: Stage, dt: number): void {
    this.wait -= dt;
    if (this.wait > 0) return;
    this.look(s, 0.25 - this.wait);
    this.wait = 0.25;
  }

  private set(s: Stage, tune: number, at: number): void {
    if (s.tune === tune && tune === TUNE.NONE) return;
    s.tune = tune; s.tuneAt = at;
    if (tune !== TUNE.NONE) { s.take = this.played[tune] % 256; this.played[tune]++; }
    if (isShanty(tune)) { this.sungAt = at; this.still = 0; }
  }
  /** Stop on the next beat `every` this many, counted from the start of the tune: a bar, or a whole part. */
  private end(s: Stage, every: number, hush: number): void {
    this.quiet = hush;
    if (s.tune === TUNE.NONE) return;
    const soon = s.t + NOTICE;
    this.set(s, TUNE.NONE, soon <= s.tuneAt ? s.t : s.tuneAt + Math.ceil((soon - s.tuneAt) / every - 1e-6) * every);
    this.quiet += Math.max(0, s.tuneAt - s.t);
  }
  private begin(s: Stage, tune: number): void { this.next = 0; this.set(s, tune, s.t + NOTICE); }

  private look(s: Stage, dt: number): void {
    const { t, ship } = s, bar = TUNES[s.tune].bar * TUNES[s.tune].beat, playing = s.tune !== TUNE.NONE;
    // A test, or a new voyage, has moved the clock.
    if (Math.abs(t - this.seen) > 30 && this.seen) { this.set(s, TUNE.NONE, t); this.quiet = 2; this.sungAt = -1e9; }
    this.seen = t;
    // The nearest raider who is still fighting, if any is.
    let far = 1e9, sailing = false, done = false;
    this.leak = 0;
    for (let i = 0; i < s.foes.length; i++) {
      const f = s.foes[i], off = Math.hypot(f.ship.x - ship.x, f.ship.z - ship.z);
      if (f.is === FOE.SINKING || f.is === FOE.TAKEN) done = true;
      if (f.is === FOE.SAILING) { sailing = true; if (off < far) { far = off; this.leak = f.ship.flood; } }
    }
    const dark = darkness(hourAt(t)), sighted = sailing && far < Math.min(FAR + 60, sightAt(dark, s.storm)) && !inHaven(ship.x, ship.z);
    let woken = 0;
    for (let i = 0; i < s.guards.length; i++) { const a = s.guards[i].act; if (a === ACT.HUNTING || a >= ACT.SNAP) woken++; }
    this.unseen = sighted && far < FAR + 30 ? 0 : this.unseen + dt;
    this.danger(s, far, woken, dt);
    const weighed = this.anchorWas > 0.85 && ship.anchor <= 0.85;
    if (ship.anchor > 0.95 || ship.anchor < 0.5 || weighed) this.anchorWas = ship.anchor;
    const struck = this.sailed && !sailing && done;
    this.sailed = sailing;

    // Our own ship is lost. Nobody sings.
    if (ship.flood >= 1) { if (!this.lost) { this.lost = true; this.fighting = false; this.next = TUNE.HOME; this.end(s, TUNES[s.tune].beat, HUSH.lost); } return; }
    this.lost = false;

    if (struck) {
      // Straight from the fight into the victory, on the bar.
      this.fighting = false; this.next = TUNE.BLOW;
      if (s.tune === TUNE.BATTLE && t > s.tuneAt) this.set(s, TUNE.WON, s.tuneAt + Math.ceil((t + NOTICE - s.tuneAt) / bar) * bar); else this.set(s, TUNE.WON, t + NOTICE);
      return;
    }
    const raid = sighted && this.unseen === 0;
    if (raid) this.foeHere = true;
    if ((raid || woken > 0) && !this.fighting) {
      this.fighting = true; this.foeHere = raid;
      // Dead silence, now. The first drum comes later, out of nothing.
      this.set(s, TUNE.NONE, t);
      this.quiet = raid ? HUSH.sighted : 0.6;
      return;
    }
    if (this.fighting) {
      if (s.tune !== TUNE.BATTLE) { if ((this.quiet -= dt) <= 0) this.begin(s, TUNE.BATTLE); return; }
      if (woken === 0 && (!sailing || this.unseen > GONE)) { this.fighting = false; this.next = this.foeHere ? TUNE.BLOW : 0; this.end(s, bar, HUSH.away); }
      return;
    }
    if (playing && t >= s.tuneAt + lastsOf(s.tune) - NOTICE - 0.25) {
      const won = s.tune === TUNE.WON, at = s.tuneAt + lastsOf(s.tune);
      this.set(s, TUNE.NONE, at);
      this.quiet = won ? HUSH.won : HUSH.tune + (this.turn * 37 % 5) * 4;
      return;
    }

    const lair = Math.hypot(ship.x - LAIR.x, ship.z - LAIR.z) < LAIR.r + 130, night = dark > 0.6, moving = Math.abs(ship.speed) > 1.5;
    this.still = moving ? 0 : this.still + dt;
    // The black island swallows every other tune.
    if (lair !== (s.tune === TUNE.LAIR)) {
      if (lair) { if (playing) this.end(s, bar, 3); else if ((this.quiet = Math.min(this.quiet, 3) - dt) <= 0) this.begin(s, TUNE.LAIR); }
      else if (t > s.tuneAt) this.end(s, partOf(s.tune), HUSH.spare);
      if (lair || playing) return;
    }
    if (lair) return;
    // Up comes the anchor, and with it a song: loud by day, low by night.
    if (weighed && t - this.sungAt > SUNG) { this.next = night ? TUNE.HOME : TUNE.DRUNKEN; if (playing) this.end(s, bar, 0.3); else this.quiet = Math.min(this.quiet, 0.2); return; }
    if (playing) {
      // The sailing theme has no business at a pier.
      if (s.tune === TUNE.SAIL && this.still > 12) this.end(s, partOf(s.tune), HUSH.spare);
      return;
    }
    if ((this.quiet -= dt) > 0) return;
    if (this.next) return this.begin(s, this.next);
    if (night) return this.begin(s, this.watch++ % 3 === 2 ? TUNE.HOME : TUNE.NIGHT);
    // Under way by day: the theme and the shanties take turns. At rest by day there is only the sea.
    if (!moving) return;
    this.begin(s, this.turn++ % 2 === 0 || t - this.sungAt < SUNG ? TUNE.SAIL : [TUNE.BLOW, TUNE.DRUNKEN, TUNE.HOME][((this.turn >> 1) + 2) % 3]);
  }

  /** How fierce it is, 0 to 200, in steps of ten so that it is seldom sent. */
  private danger(s: Stage, far: number, woken: number, dt: number): void {
    let d = 0;
    if (this.fighting) {
      if (far < 1e8) d = 0.12 + 0.5 * clamp((130 - far) / 80, 0, 1);
      if (woken) d = Math.max(d, 0.45 + 0.13 * woken);
      let worst = 100;
      for (let i = 0; i < s.hp.length; i++) if (s.hp[i] > 0) worst = Math.min(worst, s.hp[i]);
      if (d > 0.3) d += Math.min(0.5, s.ship.flood * 0.6) + clamp(1 - s.hull, 0, 1) * 0.2 + (1 - worst / 100) * 0.15 + clamp(this.leak - 0.5, 0, 0.5) * 0.3;
      for (let i = 0; i < s.guards.length; i++) { const g = s.guards[i]; if (g.kind === GUARD.BELLWARDEN && (g.act === ACT.HUNTING || g.act >= ACT.SNAP)) d = Math.max(far < 1e8 ? d : 0, MASTER[g.part ?? 0] + (1 - worst / 100) * 0.06); }
    }
    this.fierce += clamp(clamp(d, 0, 1) - this.fierce, -0.06 * dt, 0.22 * dt);
    if (!this.fighting) this.fierce = 0;
    const to = Math.round(this.fierce * 20) * 10;
    if (Math.abs(to - s.danger) >= 10 && (this.fierce === 0 || Math.abs(this.fierce * 200 - s.danger) > 7)) s.danger = to;
  }
  private fierce = 0;
  /** The water in the nearest raider. */
  private leak = 0;
}
