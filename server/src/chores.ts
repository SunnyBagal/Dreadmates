/** Something the raiders must see to with their hands: a line to cut, a chain to hack through, a keg to heave over the side. All in her own space. An ability sets it out, and one of her crew goes and does it. */
export interface Chore {
  x: number; y: number; z: number;
  /** Seconds of one man's work it takes, and what is left of it. */
  need: number; left: number;
  /** Everybody else keeps this far from it, in metres. 0 if it does nobody harm. */
  shun: number;
  /** Seconds before any of them dares to go near it. */
  nerve: number;
  /** Which of them is at it, or -1. */
  man: number;
  /** He has done it. */
  done(man: number): void;
}
export const chore = (x: number, y: number, z: number, need: number, done: (man: number) => void, shun = 0, nerve = 0): Chore => ({ x, y, z, need, left: need, shun, nerve, man: -1, done });
