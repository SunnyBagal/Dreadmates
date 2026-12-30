/** The pirates a player can be. One of each to a crew. */
export const HERO = { NONE: 0, ROOK: 1, EMBER: 2, NIX: 3, TULLY: 4, GALE: 5, SILK: 6, SAFFRON: 7, JUNO: 8, MARLOW: 9, WICK: 10 } as const;

/** What they do is in `MOVES`. */
export interface Hero { id: number; name: string; trade: string }
/** In the order they stand in the choosing screen. */
export const HEROES: readonly Hero[] = [
  { id: HERO.ROOK, name: 'Rook', trade: 'the Boarder' },
  { id: HERO.EMBER, name: 'Ember', trade: 'the Gunner' },
  { id: HERO.NIX, name: 'Nix', trade: 'the Diver' },
  { id: HERO.TULLY, name: 'Tully', trade: 'the Shipwright' },
  { id: HERO.GALE, name: 'Gale', trade: 'the Navigator' },
  { id: HERO.SILK, name: 'Silk', trade: 'the Trickster' },
  { id: HERO.SAFFRON, name: 'Saffron', trade: 'the Cook' },
  { id: HERO.JUNO, name: 'Juno', trade: 'and Figs' },
  { id: HERO.MARLOW, name: 'Marlow', trade: 'the Harpooner' },
  { id: HERO.WICK, name: 'Wick', trade: 'the Lamplighter' },
];
export const heroOf = (id: number): Hero | undefined => HEROES.find((h) => h.id === id);

/** Seconds a friend who drops off can come back to the same hero and place. */
export const AWAY = 120;
/** Letters in a name over a head. */
export const NAME_LONG = 16;
/** A name fit to hang over a head: one line, no strange marks, not too long. */
export const cleanName = (v: unknown): string =>
  typeof v === 'string' ? [...v.slice(0, 200).normalize('NFC').replace(/[^\p{L}\p{N}\p{P}\p{S}\p{Zs}]/gu, '').replace(/\s+/gu, ' ').trim()].slice(0, NAME_LONG).join('').trim() : '';
