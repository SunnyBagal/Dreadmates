import { HERO, HEROES } from './heroes.ts';

/**
 * Heroes who sail with the raiders: every man of hers plays one, never one of our own crew while there are others. The powers of those listed here they have too. What each does there is seen coming, and whoever hurts him while he is at it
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
export const ACE = { man: 2, /** who plays the first, the second, the third and the fourth of them: the captain last, for he has a wheel to mind */ men: [2, 3, 1, 0], /** how many of the four are to have a power */ able: 3, hot: 2, slow: 3.5, soup: 45, shut: 2, first: 7, apart: 4 } as const;

/** In twenty bits: who the four are, how far it has got, and which of them is at it. */
export const packAces = (heroes: readonly number[], play: number, which: number): number => heroes.reduce((n, h, k) => n | h << k * 4, 0) | play << 16 | which << 18;
export const aceOf = (n: number, which: number): number => n >> which * 4 & 15;
export const acePlay = (n: number): number => n >> 16 & 3;
export const aceAt = (n: number): number => n >> 18 & 3;
/** Four for a raider, those with a power first: `random` picks from those whom none of our crew plays, and whom `taken` does not name while there are others. */
export function dealAces(ours: Iterable<number>, taken: readonly number[], random: () => number): number[] {
  const mine = new Set(ours), free = HEROES.map((h) => h.id).filter((h) => !mine.has(h)), out: number[] = [];
  while (out.length < ACE.men.length) {
    const left = free.filter((h) => !out.includes(h)), able = out.length < ACE.able ? left.filter((h) => ACES[h]) : left, all = able.length ? able : left, fresh = all.filter((h) => !taken.includes(h)), from = fresh.length ? fresh : all;
    if (!from.length) break;
    out.push(from[Math.floor(random() * from.length)]);
  }
  return out;
}
