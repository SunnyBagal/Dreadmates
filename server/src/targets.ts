import type { Vec3 } from '@dreadmates/shared';

export interface Hit { id: number; along: number; /** It is the head that was touched. Only a ball asks: a blade does the same wherever it lands. */ head?: boolean }
/** Anything a blade, a ball or a blast can hurt: monsters, raiders on foot, powder kegs. All in world space, with y from the resting sea. */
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
}
