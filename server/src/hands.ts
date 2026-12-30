import { MAX_CREW, STATION, TICK_RATE, type PlayerInput, type PlayerState } from '@dreadmates/shared';

/** The most inputs applied in one step, so late ones catch up quickly: only when more than LONG are waiting. A shorter wait is made up at twice the pace, or the others would see a swimmer dart at 14 m/s. */
const RUSH = 4, LONG = 24;
/**
 * Everyone earns one input a step, and a hair more so that a clock running slightly fast never falls behind. What a bad moment on the line
 * left unused is kept, up to a second's worth. So a late burst is played out in full, and sending more than one's share gets nobody anywhere.
 */
const SHARE = 1.03, KEPT = TICK_RATE;
/**
 * On an uneven line inputs come in bunches. Up to this many are left waiting and used one a step, so the others see an even walk.
 * More than that is a real delay, and is made up. What was never needed over a second is used up again, one now and then.
 */
const SPARE = 8, LOOK = TICK_RATE;
/** Steps without a word before someone's hands let go. Long enough that an uneven connection never sets it off. */
const SILENT = TICK_RATE * 0.75;
/** And before they leave the wheel or the gun they were at, so that Bo or a mate can take it. */
const AWAY = TICK_RATE * 10;

const FIELDS = ['mx', 'mz', 'yaw', 'pitch', 'buttons', 'item', 'hands', 'aimYaw', 'aimPitch', 'seen'] as const;
/**
 * An input anyone may act on. A mangled message can take a field away altogether, and the framework's own limits let that pass:
 * one missing number at the sail would then spoil the ship for the whole crew, for good.
 */
export function sound(i: PlayerInput): PlayerInput {
  for (const k of FIELDS) if (!Number.isFinite(i[k])) i[k] = 0;
  return i;
}

/** Whose turn it is to move, and for how much: guards against bad connections and against sending too much. */
export class Hands {
  private saved = new Float64Array(MAX_CREW);
  private quiet = new Uint16Array(MAX_CREW);
  private least = new Uint16Array(MAX_CREW).fill(SPARE);
  private seen = new Uint16Array(MAX_CREW);
  private still: PlayerInput = { mx: 0, mz: 0, yaw: 0, pitch: 0, buttons: 0, item: 0 };

  fresh(slot: number): void { this.saved[slot] = RUSH; this.quiet[slot] = 0; this.least[slot] = SPARE; this.seen[slot] = 0; }
  /** The server stood still for so many steps. The players did not: their inputs of that time are owed to them, or all they do would stay late. */
  missed(steps: number): void { for (let i = 0; i < this.saved.length; i++) this.saved[i] = Math.min(KEPT, this.saved[i] + steps); }
  /** How many of the `waiting` inputs this slot may use this step, 0 to 4. Ask once a step. */
  most(slot: number, waiting: number): number {
    const saved = this.saved[slot] = Math.min(KEPT, this.saved[slot] + SHARE);
    let want = waiting > LONG ? RUSH : waiting > SPARE ? 2 : 1;
    this.least[slot] = Math.min(this.least[slot], Math.max(0, waiting - 1));
    if (++this.seen[slot] >= LOOK) { if (this.least[slot] > 0) want = Math.max(want, 2); this.seen[slot] = 0; this.least[slot] = SPARE; }
    return Math.min(want, Math.floor(saved));
  }
  /** `n` were used. If nothing has come for a while, this gives the input of someone who stands there with their hands down. */
  used(p: PlayerState & { slot: number }, n: number): PlayerInput | undefined {
    this.saved[p.slot] -= n;
    if (n) { this.quiet[p.slot] = 0; return undefined; }
    const quiet = this.quiet[p.slot] = Math.min(AWAY, this.quiet[p.slot] + 1);
    if (quiet <= SILENT) return undefined;
    if (quiet === AWAY && p.station > STATION.NONE && p.station < STATION.DOWN) p.station = STATION.NONE;
    const i = this.still;
    i.yaw = p.yaw; i.pitch = p.pitch; i.item = p.item;
    // Halfway up a ladder they hold on.
    return p.station === STATION.CLIMB_MAST ? undefined : i;
  }
}
