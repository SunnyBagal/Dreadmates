import { HERO, HEROES } from './heroes.ts';

/**
 * Heroes who sail with the raiders: every man of hers plays one, never one of our own crew while there are others. The powers of those listed here they have too. What each does there is seen coming, and whoever hurts him while he is at it
 * puts a stop to it. They have less in hand than ours, and it comes back sooner. None of it takes anybody's legs or eyes away: that is no fun to be given.
 * Seconds of warning, seconds it then lasts, seconds before he does it again, and how near we must be.
 */
export const ACES: Readonly<Record<number, { warn: number; lasts: number; again: number; near: number }>> = {
  /** Swings over to our deck alone, from as far off as she likes to lie. */
  [HERO.ROOK]: { warn: 1.8, lasts: 0, again: 10, near: 42 },
  /** Her next three balls are red hot, and stay so until they are fired. The others need not wait for that. */
  [HERO.EMBER]: { warn: 2.6, lasts: 3, again: 9, near: 75 },
  /** Dives in, and bubbles show where he swims: up he comes over our rail. He too from as far off as she likes to lie. */
  [HERO.NIX]: { warn: 1.8, lasts: 0, again: 11, near: 42 },
  /** Whistles, and Figs is off to wet our powder. */
  [HERO.JUNO]: { warn: 2.4, lasts: 0, again: 13, near: 60 },
  /** Her three worst holes shut at once. */
  [HERO.TULLY]: { warn: 3, lasts: 0, again: 11, near: 110 },
  /** Takes the wind out of our sails. */
  [HERO.GALE]: { warn: 2, lasts: 4, again: 10, near: 80 },
  /** Nobody can aim at her. */
  [HERO.SILK]: { warn: 1.8, lasts: 5, again: 10, near: 80 },
  /** Hot soup for everybody who is hurt. */
  [HERO.SAFFRON]: { warn: 2.6, lasts: 0, again: 10, near: 110 },
  /** An iron into our side, on a line: we drag her along by it, and her broadside comes right after. */
  [HERO.MARLOW]: { warn: 2.2, lasts: 5, again: 13, near: 50 },
  /** A bomb at his own feet, that hides her deck and all who are on it. Never on ours. */
  [HERO.SMOKE]: { warn: 1.6, lasts: 5, again: 12, near: 80 },
};
/**
 * One of her heroes calls an ultimate, once in a fight. It is screamed over the water, and until the warning is over one good hit stops it for good.
 * Seconds of warning, seconds it then lasts, and from how near and how far off it is called.
 */
export const GRANDS: Readonly<Record<number, { /** other words than ours have for it, so that nobody takes the one for the other */ cry: string; warn: number; lasts: number; from: number; near: number }>> = {
  /** Every gunner of hers swings over at once. */
  [HERO.ROOK]: { cry: "Your ship is mine!", warn: 2.4, lasts: 0, from: 0, near: 42 },
  /** Her whole broadside again at once, and red hot. */
  [HERO.EMBER]: { cry: "Burn, burn, burn!", warn: 2.8, lasts: 3, from: 0, near: 75 },
  /** Every hole in her shut. */
  [HERO.TULLY]: { cry: "You'll never sink us!", warn: 3.4, lasts: 0, from: 0, near: 110 },
  /** The great wave, from behind her and on to us. Take it on the stern or the bow. */
  [HERO.GALE]: { cry: "Drown them all!", warn: 2.6, lasts: 14, from: 55, near: 120 },
  /** All of them on their feet again, and fed. */
  [HERO.SAFFRON]: { cry: "Eat fire!", warn: 3.4, lasts: 0, from: 0, near: 110 },
};
/** `first`: seconds into the fight before anybody calls one. `apart`: between any two big things of theirs, whichever ship they come from. `up`: how much of a felled man Saffron's supper gives back. `balls`: Ember's, red hot. `patient`: seconds past that in which whoever waits for the best moment comes down to a fair one. `ahead`: metres past her at which the wave stands up. */
export const GRAND = { first: 15, patient: 16, apart: 2.5, up: 0.5, balls: 4, ahead: 12 } as const;

/** The first of them stands here among her men, and the second behind him. `hot`: balls. `slow`: the most way we keep in Gale's lull, metres a second. `soup`: what each man gets back. `shut`: holes. `first`: seconds before the first does anything, `then` how much later each of the others may, and `apart`, between one and the other. */
export const ACE = { man: 2, /** who plays the first, the second, the third and the fourth of them: the captain last, for he has a wheel to mind */ men: [2, 3, 1, 0], /** how many of the four are to have a power */ able: 3, /** and how many of them use it in the first raid a new crew ever meets */ gentle: 1, hot: 3, slow: 2.5, /** what Harrow's line drags us down towards, metres a second, while the wind pulls the other way, how far it stretches before it parts, and seconds before her guns follow it */ tow: 3.5, parts: 60, follow: 0.6, soup: 70, shut: 3, /** seconds our guns want for dry powder after Figs */ wet: 6, /** seconds under water */ dive: 3.2, /** seconds in which whoever waits for the right moment comes down to doing it at any that has some sense */ patient: 6, first: 4, then: 3, apart: 2 } as const;

/** In twenty-one bits: who the four are, how far it has got, which of them is at it, and whether it is their ultimate. */
export const packAces = (heroes: readonly number[], play: number, which: number, grand = false): number => heroes.reduce((n, h, k) => n | h << k * 4, 0) | play << 16 | which << 18 | (grand ? 1 << 20 : 0);
export const aceOf = (n: number, which: number): number => n >> which * 4 & 15;
export const acePlay = (n: number): number => n >> 16 & 3;
export const aceGrand = (n: number): boolean => (n >> 20 & 1) === 1;
export const aceAt = (n: number): number => n >> 18 & 3;
/** Four for a raider, those with a power first, and for her captain one with an ultimate while there are any: he stands furthest from harm, and is the one to watch. `random` picks from those whom none of our crew plays, and whom `taken` does not name while there are others. */
export function dealAces(ours: Iterable<number>, taken: readonly number[], random: () => number): number[] {
  const mine = new Set(ours), free = HEROES.map((h) => h.id).filter((h) => !mine.has(h)), out: number[] = [], grand = free.filter((h) => GRANDS[h]), first = grand.filter((h) => !taken.includes(h)), lead = first.length ? first : grand, captain = lead[Math.floor(random() * lead.length)];
  while (out.length < ACE.men.length) {
    if (captain && out.length === ACE.men.length - 1) { out.push(captain); break; }
    const left = free.filter((h) => h !== captain && !out.includes(h)), able = out.length < ACE.able ? left.filter((h) => ACES[h]) : left, all = able.length ? able : left, fresh = all.filter((h) => !taken.includes(h)), from = fresh.length ? fresh : all;
    if (!from.length) break;
    out.push(from[Math.floor(random() * from.length)]);
  }
  return out;
}
