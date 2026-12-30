import { BODIES, FOES, FOE_MEN, clamp, wrapAngle } from '@dreadmates/shared';

/** Fields per snapshot. The ship and all crew are kept in one flat array, reused forever. */
export const S = { t: 0, storm: 1, x: 2, z: 3, heading: 4, speed: 5, flood: 6, wheel: 7, sail: 8, trim: 9, anchor: 10, pace: 11,
  foe: 12, fx: 13, fz: 14, fheading: 15, fspeed: 16, fflood: 17, fwheel: 18, fsail: 19, ftrim: 20,
  /** Everybody by slot: the crew's four places, and then Bo. The second raider comes in between, laid out like the first. */
  crew: 12 + FOES * 9 } as const;
/** From one raider's fields to the next: raider `i` has hers at `S.foe + i * RAID`, `S.fx + i * RAID`, and so on. */
export const RAID = 9;
/** Is raider `i` there, and how: 1 sailing, 2 going down, 3 struck. And is there any at all? */
export const foeIs = (T: ArrayLike<number>, i: number): number => T[S.foe + i * RAID];
export const anyFoe = (T: ArrayLike<number>): boolean => T[S.foe] > 0 || T[S.foe + RAID] > 0;
export const C = { on: 0, frame: 1, x: 2, y: 3, z: 4, yaw: 5, pitch: 6, station: 7, ctl: 8, ctl2: 9, grounded: 10, vx: 11, vz: 12, load: 13, size: 14 } as const;
/** The raiders' crews, ship by ship, once they leave their posts: after everybody else. */
export const M = { loose: 0, x: 1, y: 2, z: 3, yaw: 4, armed: 5, blows: 6, cut: 7, guard: 8, work: 9, over: 10, size: 11, count: FOES * FOE_MEN, at: S.crew + BODIES * C.size } as const;
export const SNAPSHOT_SIZE = M.at + M.count * M.size;
const RING = 32;
/** What says where the ship is and how she fares. */
const SHIP = [S.flood, S.x, S.z, S.heading, S.speed] as const;
/** When nothing newer has come, the world goes on as it was going for this many seconds, and then waits. */
const GUESS = 0.5;
/** How quickly a wrong guess is put right, as a share a second, and how far out it may be before we simply cut. */
const MEND = 8, CUT = 25;
/**
 * How far behind the promptest news before it even the promptest of the last quarter of a second must be, before we believe that the server
 * itself has stood still, in seconds. Well above what an uneven line does. Less than this is made up unseen. Beyond `LOST` we cut.
 */
const HELD = 0.1, WATCH = 0.25, LOST = 1.5;
/** A frame longer than this means the page was busy or hidden, in seconds. */
const HITCH = 0.15;
/** Crew fields copied from the newer side instead of blended. */
const STEPPED = new Set<number>([C.on, C.frame, C.station, C.grounded, C.load]);

/**
 * Plays server snapshots back slightly in the past, on one smooth clock. Ship, sea and other
 * players are all read at `time`, so a ship can never be drawn against a different moment's waves.
 */
export class Timeline {
  readonly now = new Float64Array(SNAPSHOT_SIZE);
  /** The moment drawn, in simulated seconds. */
  time = 0;
  /** The moment it would be if news never failed. It runs on through a gap, so there is nothing to catch up afterwards. */
  private due = 0;
  /** How far behind the newest snapshot we aim to be, in seconds. Grows on uneven connections. */
  delay = 0.1;
  jitter = 0;
  /** Frames drawn with no newer snapshot to blend toward. */
  starved = 0;
  private ring = Array.from({ length: RING }, () => new Float64Array(SNAPSHOT_SIZE));
  private count = 0;
  private offset = 0;
  private lastArrival = 0;
  private relock = false;
  /** How prompt news can be, and the promptest since `since`: how much came, and when the last did. While `slowing`, we wait for the server's clock to come level. */
  private high = -Infinity; private best = -Infinity; private since = 0; private heard = 0; private slowing = false;
  /** What was drawn, less what we have since heard was true. It fades, so putting a guess right never shows as a jump. */
  private slip = new Float64Array(SNAPSHOT_SIZE);
  private guessing = false;
  /** Which two snapshots the guess goes by, counted from the first ever. */
  private last = 0; private first = 0;
  private slipping = 0;
  /** When we last drew, or -1, and until when to put lateness down to the page having been busy. */
  private drawn = -1;
  private busy = 0;

  /** As `offset`, but by the promptest news alone. A packet can be late and never early, so this is steady where `offset` leans with the traffic. */
  private prompt = -Infinity;
  /** The server's own time at this moment of ours, in seconds: not held back, as `time` is. */
  clock(localNow: number): number { return localNow + this.prompt; }

  /** The slot to fill with the next snapshot. Call `commit` when done. */
  get next(): Float64Array { return this.ring[this.count % RING]; }

  commit(localNow: number): void {
    const t = this.next[S.t];
    if (this.count > 0 && t <= this.ring[(this.count - 1) % RING][S.t]) return;
    const sample = t - localNow;
    if (this.drawn >= 0 && localNow - this.drawn > HITCH) this.busy = localNow + HITCH;
    // It gives way by a hundredth of a second each second, in case the server itself has fallen behind.
    this.prompt = Math.abs(sample - this.prompt) > 1 ? sample : Math.max(sample, this.prompt - 0.0003);
    if (this.heard === 0 || localNow - this.lastArrival > HITCH) { this.since = localNow; this.best = -Infinity; this.heard = 0; }
    this.best = Math.max(this.best, sample); this.heard++;
    this.high = Math.max(sample, this.high - 0.0003);
    if (this.count === 0 || this.relock || sample - this.offset > 1) {
      this.relock = this.slowing = false; this.high = this.best = sample;
      this.delay = 0.1;
      this.offset = sample;
      this.time = this.due = t - this.delay;
      this.jitter = 0;
    } else if (this.offset - sample > LOST || (localNow < this.busy && sample < this.offset)) {
      // What waited while the page was busy, or for a line that hung, only looks late. It says nothing about the connection, and the clock runs on without it.
    } else {
      const late = Math.abs(sample - this.offset);
      // Remember a bad moment for a while; forget it slowly.
      this.jitter = late > this.jitter ? this.jitter + (late - this.jitter) * 0.3 : this.jitter * 0.985;
      this.offset += (sample - this.offset) * 0.04;
    }
    this.lastArrival = localNow;
    this.count++;
  }

  /**
   * Has the server stood still? News that waited for the line or for us comes in a burst, and the last of it is as prompt as ever. But if for a while
   * even the promptest is late, that time is lost for good, and all would be guesswork until we had made it up: so go at half speed until we are level.
   */
  private judge(localNow: number, dt: number): void {
    if (this.heard < 6 || localNow - this.since < WATCH) return;
    const held = this.high - this.best;
    this.heard = 0;
    if (held <= HELD) return;
    this.high = this.offset = this.best;
    const ahead = this.due + dt - (localNow + this.offset - this.delay);
    // The clock may have made up for it already, or never have been far off.
    if (ahead > LOST) this.due -= ahead;
    else if (ahead > HELD) { this.slowing = true; this.due = Math.min(this.due, this.time); }
  }

  /** Advance the clock and blend the two snapshots around it into `now`. */
  update(localNow: number): void {
    if (this.count === 0) return;
    // All the time that has passed, however long the frame: the ship sailed on through it.
    const dt = this.drawn < 0 ? 0 : Math.max(0, localNow - this.drawn);
    if (dt > HITCH) this.busy = localNow + HITCH;
    this.drawn = localNow;
    this.delay += (clamp(0.062 + this.jitter * 2, 0.07, 0.3) - this.delay) * (1 - Math.exp(-dt * 1.5));
    this.judge(localNow, dt);
    const want = localNow + this.offset - this.delay;
    // Against where this frame would take us, not where the last one left us: on a slow page those are far apart.
    const error = want - this.due - dt;
    // Never jump: run up to 8% fast or slow until we are back in step.
    if (error > -0.03) this.slowing = false;
    if (this.slowing) this.due += dt * 0.5;
    else if (Math.abs(error) > 0.6) this.due = want;
    else this.due += dt * (1 + clamp(error * 1.5, -0.08, 0.08));

    const newest = this.count - 1, oldest = Math.max(0, this.count - RING + 1);
    // Nor run on for ever with nothing to go on.
    this.time = Math.min(this.due, this.ring[newest % RING][S.t] + GUESS);
    let i = newest;
    while (i > oldest && this.ring[i % RING][S.t] > this.time) i--;
    const a = this.ring[i % RING], b = this.ring[Math.min(i + 1, newest) % RING];
    const span = b[S.t] - a[S.t];
    if (i === newest && this.time > a[S.t]) {
      this.starved++;
      this.last = i; this.first = Math.max(oldest, i - 3);
      this.guess(a, this.ring[this.first % RING]);
    } else {
      // Set the guess for this very moment against the news, or everything would stand still for one frame.
      if (this.guessing) { if (this.first >= oldest) this.guess(this.ring[this.last % RING], this.ring[this.first % RING]); this.was.set(this.now); }
      this.blend(a, b, span > 0 ? clamp((this.time - a[S.t]) / span, 0, 1) : 0);
      if (this.guessing) this.settle(this.was);
      this.guessing = false;
    }
    this.ease(dt);
    // Keep the sea moving through a gap in the data.
    this.now[S.t] = this.time;
  }

  private was = new Float64Array(SNAPSHOT_SIZE);
  /** Carry on from the newest snapshot the way things were moving since an earlier one. */
  private guess(a: Float64Array, before: Float64Array): void {
    this.blend(a, a, 0);
    this.guessing = true;
    const o = this.now, span = a[S.t] - before[S.t], on = Math.min(GUESS, this.time - a[S.t]);
    if (span <= 0 || span > 0.5) return;
    const k = on / span;
    if (Math.hypot(a[S.x] - before[S.x], a[S.z] - before[S.z]) < CUT) { this.go(o, a, before, S.x, k); this.go(o, a, before, S.z, k); this.turn(o, a, before, S.heading, k); }
    for (let n = 0; n < FOES * RAID; n += RAID) {
      const x = S.fx + n, z = S.fz + n;
      if (a[S.foe + n] && before[S.foe + n] && Math.hypot(a[x] - before[x], a[z] - before[z]) < CUT) { this.go(o, a, before, x, k); this.go(o, a, before, z, k); this.turn(o, a, before, S.fheading + n, k); }
    }
    // People change their minds sooner than ships do, and nobody is guessed through a rail or off a ladder: a short way, and only on foot or swimming.
    const step = Math.min(on, 0.1) / span;
    for (let p = 0; p < BODIES; p++) {
      const at = S.crew + p * C.size;
      if (!a[at + C.on] || !before[at + C.on] || a[at + C.frame] !== before[at + C.frame] || a[at + C.station] || before[at + C.station]) continue;
      this.go(o, a, before, at + C.x, step); this.go(o, a, before, at + C.z, step);
    }
  }
  private go(o: Float64Array, a: Float64Array, b: Float64Array, i: number, k: number): void { o[i] = a[i] + (a[i] - b[i]) * k; }
  private turn(o: Float64Array, a: Float64Array, b: Float64Array, i: number, k: number): void { o[i] = a[i] + wrapAngle(a[i] - b[i]) * k; }
  /** Word has come: note how far out we were drawing things. */
  private settle(was: Float64Array): void {
    const o = this.now, s = this.slip;
    s.fill(0);
    this.slipping = 1;
    const pair = (x: number, z: number): void => { const dx = was[x] - o[x], dz = was[z] - o[z]; if (Math.hypot(dx, dz) < CUT) { s[x] = dx; s[z] = dz; } };
    pair(S.x, S.z); s[S.heading] = wrapAngle(was[S.heading] - o[S.heading]);
    for (let n = 0; n < FOES * RAID; n += RAID) if (was[S.foe + n] && o[S.foe + n]) { pair(S.fx + n, S.fz + n); s[S.fheading + n] = wrapAngle(was[S.fheading + n] - o[S.fheading + n]); }
    for (let p = 0; p < BODIES; p++) { const at = S.crew + p * C.size; if (was[at + C.on] && o[at + C.on] && was[at + C.frame] === o[at + C.frame]) pair(at + C.x, at + C.z); }
  }
  private ease(dt: number): void {
    if (this.guessing || this.slipping < 1e-3) return;
    const o = this.now, s = this.slip, k = this.slipping;
    for (let i = 0; i < s.length; i++) if (s[i]) o[i] += s[i] * k;
    this.slipping *= Math.exp(-dt * MEND);
  }

  private blend(a: Float64Array, b: Float64Array, k: number): void {
    const o = this.now;
    for (let i = 0; i < S.crew; i++) o[i] = a[i] + (b[i] - a[i]) * k;
    o[S.heading] = a[S.heading] + wrapAngle(b[S.heading] - a[S.heading]) * k;
    for (let n = 0; n < FOES * RAID; n += RAID) {
      const on = S.foe + n, x = S.fx + n, z = S.fz + n, h = S.fheading + n;
      // How she fares is one thing or another, never between.
      o[on] = k < 0.5 ? a[on] : b[on];
      // Raiders come and go: never blend across that.
      if ((a[on] > 0) !== (b[on] > 0) || Math.hypot(b[x] - a[x], b[z] - a[z]) > 20) for (let i = on; i < on + RAID; i++) o[i] = b[i];
      else o[h] = a[h] + wrapAngle(b[h] - a[h]) * k;
    }
    // Nor from a sunk ship to a new one.
    if (b[S.flood] < a[S.flood] - 0.5) for (const i of SHIP) o[i] = b[i];
    for (let p = 0; p < BODIES; p++) {
      const at = S.crew + p * C.size;
      const same = a[at + C.on] === b[at + C.on] && a[at + C.frame] === b[at + C.frame];
      const from = same || k < 0.5 ? a : b, to = same || k >= 0.5 ? b : a;
      for (let f = 0; f < C.size; f++) {
        const i = at + f;
        o[i] = STEPPED.has(f) ? (k < 0.5 ? a[i] : b[i]) : from[i] + (to[i] - from[i]) * k;
      }
      o[at + C.yaw] = from[at + C.yaw] + wrapAngle(to[at + C.yaw] - from[at + C.yaw]) * k;
    }
    for (let n = 0; n < M.count; n++) {
      const at = M.at + n * M.size, near = k < 0.5 ? a : b;
      for (let f = 0; f < M.size; f++) o[at + f] = near[at + f];
      if (!a[at] || !b[at] || a[at + M.over] !== b[at + M.over]) continue;
      for (let f: number = M.x; f <= M.z; f++) o[at + f] = a[at + f] + (b[at + f] - a[at + f]) * k;
      o[at + M.yaw] = a[at + M.yaw] + wrapAngle(b[at + M.yaw] - a[at + M.yaw]) * k;
    }
  }
  /** Forget all timing, and lock on again from the next snapshot. This may leap, so it is for a new or mended connection only: a busy page needs no help. */
  resync(): void { this.relock = true; this.drawn = -1; }
  /** Seconds since anything arrived. */
  silence(localNow: number): number { return localNow - this.lastArrival; }
}
