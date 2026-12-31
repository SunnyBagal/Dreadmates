/**
 * Who may speak when. Kept apart from the sound itself, so that it can be tried without any.
 * Nobody says two things at once, no take is heard twice running, and small talk leaves room to breathe.
 */

/** What there is to say. The ultimates end in `foe` when an enemy cries them. `docs/VOICES.md` has the words. */
export type Line = 'ult' | 'q' | 'pick' | 'hurt' | 'felled' | 'thanks' | 'chest' | 'sunk'
  | 'left' | 'right' | 'ahead' | 'behind' | 'two' | 'monster' | 'storm' | 'tornado' | 'land' | 'treasure';

/** A greater one cuts a lesser one short in the same mouth. Between equals, whoever is speaking finishes. */
const WEIGHT: Readonly<Partial<Record<Line, number>>> = { ult: 4, felled: 3, left: 2, right: 2, ahead: 2, behind: 2, two: 2, monster: 2, tornado: 2, pick: 2 };
export const weigh = (line: Line): number => WEIGHT[line] ?? 1;

/** Seconds of rest after one line of a kind before the same mouth says it again. */
const AGAIN: Readonly<Partial<Record<Line, number>>> = { ult: 0, pick: 0, q: 1.5, hurt: 5, felled: 4, thanks: 12, chest: 8, sunk: 6 };
const again = (line: Line): number => AGAIN[line] ?? 2;
/** Seconds between any two small lines, over the whole crew, so that a fight does not become a market. */
const HUSH = 1.2;

interface Mouth { until: number; weight: number; said: Map<Line, { at: number; take: number }> }

export class Mouths {
  private all = new Map<string, Mouth>();
  private small = -99;
  private random: () => number;
  constructor(random: () => number = Math.random) { this.random = random; }

  /**
   * May this mouth say this now? Gives the take to play, from 0, or -1 for no. `long` is how many seconds each take runs, and `cut` is told when
   * something it was saying must stop. A `yes` is remembered: from then on the mouth is busy.
   */
  open(mouth: string, line: Line, now: number, long: readonly number[], cut?: () => void): number {
    if (!long.length) return -1;
    let m = this.all.get(mouth);
    if (!m) this.all.set(mouth, (m = { until: -99, weight: 0, said: new Map() }));
    const weight = weigh(line), before = m.said.get(line);
    if (now < m.until && weight <= m.weight) return -1;
    if (before && now - before.at < again(line)) return -1;
    if (weight === 1) { if (now - this.small < HUSH) return -1; this.small = now; }
    if (now < m.until) cut?.();
    let take = Math.min(long.length - 1, Math.floor(this.random() * long.length));
    if (before && long.length > 1 && take === before.take) take = (take + 1) % long.length;
    m.until = now + long[take]; m.weight = weight; m.said.set(line, { at: now, take });
    return take;
  }
  /** Is it still speaking? */
  busy(mouth: string, now: number): boolean { return (this.all.get(mouth)?.until ?? -99) > now; }
}
