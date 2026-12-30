import { FRAME, onDeck } from './constants.ts';

/** Losing the ship: the numbers. Who wakes on the next one is decided in `server/src/castaway.ts`. */
export const LOST = {
  /** Seconds F must be held to give up and wake aboard. */
  give: 2,
  /** Seconds without a key after which a swimmer is taken to have nothing in hand, and wakes aboard. */
  idle: 4,
  /** How far off the next ship comes, and the most when somebody is left waiting for her. */
  near: 150, far: 350, waiting: 230,
} as const;

/** Metres from the ship at which a swimmer counts as left behind. Ashore it takes five times that. */
const BEHIND = 26;
/** Has someone here been left behind, so that F held down would take them to the ship? With no ship above water, everyone off her has. */
export const leftBehind = (frame: number, fromShip: number, flood: number): boolean =>
  !onDeck(frame) && (flood >= 1 || fromShip > (frame === FRAME.LAND ? BEHIND * 5 : BEHIND));
