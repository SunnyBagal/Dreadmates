/** Figs, and his family. Seconds and metres. */
export const FIGS_DOES = {
  reach: 35, /** How wide of the crosshair he still understands. */ cone: 0.2, /** Metres a second, and the least time any errand takes, so everyone sees him go. */ speed: 15, least: 0.45,
  /** A man without his gun; a guardian with a monkey on its face. */ robs: 10, blinds: 4,
  /** How much sooner a man is rid of him with a mate this near. */ help: 0.5, mate: 2.5,
  /** Hit while he is out: he comes home, and she waits this much longer. In steps. */ sulk: 300,
} as const;
/** What he is about: `n` of his work. */
export const ERRAND = { ROB: 1, BLIND: 2, FETCH: 3, HOME: 4 } as const;
/** Seconds he needs to cover so many metres. */
export const errand = (far: number): number => Math.max(FIGS_DOES.least, far / FIGS_DOES.speed);
/** How high he goes in the middle of a leap of that length. */
export const hop = (far: number, k: number): number => 4 * k * (1 - k) * Math.min(5, 0.6 + far * 0.16);

export const FAMILY = {
  reach: 55, many: 12, lasts: 10,
  /** Seconds each of our own balls into her takes off their stay, and what a second is worth with nobody, one, two or three of hers still up to chase them. */
  fright: 2, chased: [1, 1.15, 1.35, 1.6] as readonly number[],
  /** Things they bring home, at most, and seconds between them. */ steals: 3, every: 1.9, /** Each time a plank of her side goes too: how big a hole it leaves, and the water that comes in at once. */ hole: 1.5, gulp: 0.035,
} as const;
/** How much of their stay is left after a step, with so many men up to drive them out. */
export const chasedOut = (left: number, men: number, dt: number): number => left - dt * (FAMILY.chased[Math.min(men, FAMILY.chased.length - 1)]);
