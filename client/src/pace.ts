/**
 * Keeps the game smooth on a machine that cannot keep up. It watches how long frames take and gives up what is missed
 * least: first sharpness, then how often shadows are drawn afresh. It gives them back when there is time to spare,
 * and grows wary of a step that did not last, so the picture never flickers between two levels.
 */
export class Pace {
  /** Share of full sharpness, along each side of the picture. */
  sharp = 1;
  /** Draw shadows afresh every this many frames. In between they ride along with the ship. */
  shadows = 1;
  private pixels = 0; private work = 0;
  private n = 0; private slow = 0; private late = 0; private busy = 0; private span = 0; private count = 0;
  private calm = 0; private patience = 12; private risen = Infinity; private last: 'pixels' | 'work' = 'pixels';

  /** Begins where this machine ended last time, as `kept` wrote it, so a weak one is smooth from the first minute. */
  constructor(kept = '') {
    const m = /^([0-4])([0-2])$/.exec(kept);
    if (m) { this.pixels = Number(m[1]); this.work = Number(m[2]); this.set(); }
  }
  /** What to remember for next time. */
  get kept(): string { return `${this.pixels}${this.work}`; }

  /** `raw` is the time since the last frame and `script` what our own code took of it, in milliseconds. True when something has changed. */
  frame(raw: number, script: number): boolean {
    // A hidden tab or a one-off stall says nothing about the machine.
    if (raw > 250) { this.clear(); return false; }
    this.n++; this.span += raw; this.busy += script; this.risen += raw / 1000;
    if (raw > SLOW) this.slow++;
    if (raw > LATE) this.late++;
    if (this.span < 1500) return false;
    const slow = this.slow / this.n, late = this.late / this.n, script_ = this.busy / this.n, mean = this.span / this.n, secs = this.span / 1000;
    this.clear();
    const struggling = slow > 0.2 || late > 0.08;
    this.count = struggling ? this.count + 1 : 0;
    // Two bad spells running, so a passing hitch changes nothing.
    if (struggling) {
      this.calm = 0;
      if (this.count < 2) return false;
      this.count = 0;
      if (this.risen < 20) this.patience = Math.min(240, this.patience * 2);
      this.risen = Infinity;
      // Our own code is the brake: fewer pixels would not help it.
      const code = script_ > Math.min(11, mean * 0.55);
      if (code && this.work < WORK.length - 1) { this.work++; this.last = 'work'; }
      else if (this.pixels < PIXELS.length - 1) { this.pixels = this.enough(mean); this.last = 'pixels'; }
      else if (this.work < WORK.length - 1) { this.work++; this.last = 'work'; }
      else return false;
      return this.set();
    }
    if (slow > 0.04) { this.calm = 0; return false; }
    this.calm += secs;
    if (this.calm < this.patience || this.pixels + this.work === 0) return false;
    this.calm = 0; this.risen = 0;
    if (this.last === 'work' ? this.work : !this.pixels) this.work--; else this.pixels--;
    return this.set();
  }
  /** The next step down, or, for a machine that is far off, as many at once as it is sure to need. Going one by one took it a quarter of a minute. */
  private enough(mean: number): number {
    let to = this.pixels + 1;
    if (mean > LATE) { const share = PIXELS[this.pixels] ** 2 * 16.7 / mean; while (to < PIXELS.length - 1 && PIXELS[to + 1] ** 2 >= share) to++; }
    return to;
  }
  private clear(): void { this.n = this.span = this.busy = this.slow = this.late = 0; }
  private set(): boolean { this.sharp = PIXELS[this.pixels]; this.shadows = WORK[this.work]; return true; }
}
/** More than one missed beat of a 60 Hz screen, and more than two. */
const SLOW = 20, LATE = 36;
const PIXELS = [1, 0.85, 0.72, 0.6, 0.5], WORK = [1, 2, 4];
