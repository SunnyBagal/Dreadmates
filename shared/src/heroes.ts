/** The pirates a player can be. One of each to a crew. */
export const HERO = { NONE: 0, ROOK: 1, EMBER: 2, NIX: 3, TULLY: 4, GALE: 5, SILK: 6, SAFFRON: 7, JUNO: 8 } as const;

export interface Hero { id: number; name: string; trade: string; ability: string; /** The ability in one plain line. */ line: string }
/** In the order they stand in the choosing screen. */
export const HEROES: readonly Hero[] = [
  { id: HERO.ROOK, name: 'Rook', trade: 'the Boarder', ability: 'Grapple',
    line: 'Throws a hook. Swing from the mast, haul yourself to a ship or a pier, or reel in floating loot.' },
  { id: HERO.EMBER, name: 'Ember', trade: 'the Gunner', ability: 'Skipping Shot',
    line: 'The next cannonball skips over the water and bites at the waterline.' },
  { id: HERO.NIX, name: 'Nix', trade: 'the Diver', ability: 'Slipstream',
    line: 'A burst of swimming that leaves a current. Friends can ride it, chest and all.' },
  { id: HERO.TULLY, name: 'Tully', trade: 'the Shipwright', ability: 'Slap Patch',
    line: 'Throws a patch that seals a hole from right across the deck.' },
];
export const heroOf = (id: number): Hero | undefined => HEROES.find((h) => h.id === id);

/** Seconds a friend who drops off can come back to the same hero and place. */
export const AWAY = 120;
/** Letters in a name over a head. */
export const NAME_LONG = 16;
/** A name fit to hang over a head: one line, no strange marks, not too long. */
export const cleanName = (v: unknown): string =>
  typeof v === 'string' ? [...v.slice(0, 200).normalize('NFC').replace(/[^\p{L}\p{N}\p{P}\p{S}\p{Zs}]/gu, '').replace(/\s+/gu, ' ').trim()].slice(0, NAME_LONG).join('').trim() : '';
