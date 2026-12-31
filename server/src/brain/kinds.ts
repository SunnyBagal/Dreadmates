/** What a mate can be busy with. */
export const JOB = {
  STEER: 1, WEIGH: 2, MOOR: 3, GUN: 4, MEND: 5, BAIL: 6, PLANK: 7, EAT: 8, HANG: 9,
  HOOK: 10, RAISE: 11, DIG: 12, LIFT: 13, STOW: 14, SELL: 15, SWIM: 16, QUIT: 17,
  FOLLOW: 20, HOME: 21, HOLD: 22, FIGHT: 23, RESCUE: 24, REVIVE: 25, IDLE: 26,
  /** One thing somebody has pointed at, brought aboard. */ BRING: 27, /** What lies near whoever he carries for. */ PORTER: 28,
} as const;
/** A mate at a cannon: how far off he opens fire and goes to stand by, seconds between his shots, and how unsteady his hand is, in radians. Good, not perfect. */
export const GUNNER = { fire: 95, ready: 135, reload: 3, side: 0.16, up: 0.045 } as const;
/** Metres off her at which the guns fall silent when we mean to take her and not to sink her. */
export const PRIZED = 45;
/** How much an order weighs. More than a fight, less than a ship going down. */
export const TOLD = 40;
