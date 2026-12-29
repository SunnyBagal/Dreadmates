import type { Vec3 } from '@dreadmates/shared';

/** Anything a blade, a ball or a blast can hurt: monsters, raiders on foot, powder kegs. All in world space, with y from the resting sea. */
export interface Targets {
  /** The nearest thing a ball of this radius touches going from one point to another, and how far along it is, 0 to 1. */
  sweep(from: Vec3, to: Vec3, radius: number): { id: number; along: number } | undefined;
  /** Hurt it. `slot` is the crew slot who did it, or -1. The push points away from the blow. */
  strike(id: number, damage: number, pushX: number, pushZ: number, slot: number): void;
}
