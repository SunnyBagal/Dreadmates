/** The joints every pirate hangs on, by number. */
export const B = { hips: 0, torso: 1, head: 2, armL: 3, handL: 4, armR: 5, handR: 6, legL: 7, footL: 8, legR: 9, footR: 10 } as const;
export interface Look { skin: number; coat: number; trim: number; legs: number; hair: number; belly: number }
