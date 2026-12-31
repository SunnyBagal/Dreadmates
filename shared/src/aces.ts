import { HERO } from './heroes.ts';

/**
 * Heroes who sail with the raiders: two aboard each, never one of our own crew. What each does there is seen coming, and whoever hurts him while he is at it
 * puts a stop to it. They have less in hand than ours, and it comes back sooner. Nix and Juno stay ashore: to be dragged under or robbed by a monkey is only a nuisance.
 * Seconds of warning, seconds it then lasts, seconds before he does it again, and how near we must be.
 */
export const ACES: Readonly<Record<number, { warn: number; lasts: number; again: number; near: number }>> = {
  /** Swings over to our deck alone, from as far off as she likes to lie. */
  [HERO.ROOK]: { warn: 1.8, lasts: 0, again: 14, near: 42 },
  /** Her next two balls are red hot. */
  [HERO.EMBER]: { warn: 2.6, lasts: 9, again: 13, near: 75 },
  /** Her two worst holes shut at once. */
  [HERO.TULLY]: { warn: 3, lasts: 0, again: 16, near: 110 },
  /** Takes the wind out of our sails. */
  [HERO.GALE]: { warn: 2, lasts: 4, again: 14, near: 80 },
  /** Nobody can aim at her. */
  [HERO.SILK]: { warn: 1.8, lasts: 5, again: 15, near: 80 },
  /** Hot soup for everybody who is hurt. */
  [HERO.SAFFRON]: { warn: 2.6, lasts: 0, again: 15, near: 110 },
};
/** The first of them stands here among her men, and the second behind him. `hot`: balls. `slow`: the most way we keep in Gale's lull, metres a second. `soup`: what each man gets back. `shut`: holes. `first`: seconds before the first does anything, and `apart`, between one and the other. */
export const ACE = { man: 2, hot: 2, slow: 3.5, soup: 45, shut: 2, first: 7, apart: 4 } as const;

/** In sixteen bits: who the two are, how far it has got, and which of them is at it. */
export const packAces = (a: number, b: number, play: number, which: number): number => a | b << 4 | play << 8 | which << 10;
export const aceOf = (n: number, which: number): number => n >> which * 4 & 15;
export const acePlay = (n: number): number => n >> 8 & 3;
export const aceAt = (n: number): number => n >> 10 & 1;
/** Two for a raider: `random` picks from those whom none of our crew plays, and whom `taken` does not name while there are others. */
export function dealAces(ours: Iterable<number>, taken: readonly number[], random: () => number): number[] {
  const mine = new Set(ours), free = Object.keys(ACES).map(Number).filter((h) => !mine.has(h)), out: number[] = [];
  while (out.length < 2) {
    const left = free.filter((h) => !out.includes(h)), fresh = left.filter((h) => !taken.includes(h)), from = fresh.length ? fresh : left;
    if (!from.length) break;
    out.push(from[Math.floor(random() * from.length)]);
  }
  return out;
}
