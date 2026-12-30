import type { Vec3 } from '@dreadmates/shared';

/** What sort of thing a list of targets holds, as bits, for whoever looks for one sort only. */
export const KIND = { POWDER: 1, /** Raiders on their feet. */ MEN: 2, /** The guardians of the black island. */ GUARDS: 4, SHARKS: 8, /** Whole ships. */ SHIPS: 16, /** The great monsters. */ BEASTS: 32, /** All that is not a friend's own powder. */ foes: 62 } as const;

export interface Hit { id: number; along: number; /** It is the head that was touched. Only a ball asks: a blade does the same wherever it lands. */ head?: boolean }
/**
 * Anything a blade, a ball or a blast can hurt: monsters, raiders on foot, powder kegs. All in world space, with y from the resting sea.
 * The abilities act on it only through the last three, so a new kind of enemy answers to every hero as soon as it has them.
 */
export interface Targets {
  /** Things, not foes: balls and blasts find them, and a blade goes by as if they were not there. */
  things?: boolean;
  /**
   * The nearest thing a ball of this radius touches going from one point to another, and how far along it is, 0 to 1.
   * `ago` is how many steps back the shooter was seeing, 0 to 30. Anything that moves fast should answer for where it was then; slow or still things may ignore it.
   */
  sweep(from: Vec3, to: Vec3, radius: number, ago?: number): Hit | undefined;
  /** Hurt it. `slot` is the crew slot who did it, or -1. The push points away from the blow. `shot` is true for a ball from a gun in the hand, however light: it is hot enough to set off powder. False for a blade, which never does. `head` is true for a ball to the head, whose damage has been multiplied already. */
  strike(id: number, damage: number, pushX: number, pushZ: number, slot: number, shot?: boolean, head?: boolean): void;
  /** Bits of KIND. */
  readonly kind?: number;
  /** Everything here that can be found, one after another: the middle of it, and how big round that. `at` is used again for the next. With `ago`, what moves may stand where it did so many steps back. */
  each?(fn: (id: number, at: Vec3, radius: number) => void, ago?: number): void;
  /**
   * Do something to it besides hurting it. `verb` is one of VERB, `seconds` how long, and `from` where it comes from.
   * PULL and PUSH take metres a second towards or away from there, BURN health a second, HOLD and BLIND 0 to 1 for how completely.
   * Gives how much of that it felt, 0 to 1. Every enemy settles that for itself, and the great ones feel little.
   */
  feel?(id: number, verb: number, force: number, seconds: number, slot: number, from: Vec3): number;
}
