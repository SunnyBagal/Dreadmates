/** The pirates a player can be. One of each to a crew. */
export const HERO = { NONE: 0, ROOK: 1, EMBER: 2, NIX: 3, TULLY: 4 } as const;

export interface Hero { id: number; name: string; trade: string; ability: string }
/** In the order they stand in the choosing screen. */
export const HEROES: readonly Hero[] = [
  { id: HERO.ROOK, name: 'Rook', trade: 'the Boarder', ability: 'Grapple' },
  { id: HERO.EMBER, name: 'Ember', trade: 'the Gunner', ability: 'Skipping Shot' },
  { id: HERO.NIX, name: 'Nix', trade: 'the Diver', ability: 'Slipstream' },
  { id: HERO.TULLY, name: 'Tully', trade: 'the Shipwright', ability: 'Slap Patch' },
];
export const heroOf = (id: number): Hero | undefined => HEROES.find((h) => h.id === id);
