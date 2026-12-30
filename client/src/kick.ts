import { smoothstep } from '@dreadmates/shared';

/** How far back a gun is, 0 to 1: thrown back in a blink, then hauled slowly forward as it is loaded. */
export const kick = (age: number, reload: number): number => (age < 0.07 ? age / 0.07 : 1 - smoothstep(reload * 0.2, reload * 0.9, age));
