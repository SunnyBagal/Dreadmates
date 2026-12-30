/**
 * What things are worth and how many there are. Every price, stock and store in the game is in this file.
 * After changing one, run `node tools/voyages.mjs`, which sails ten voyages with a good crew and with a poor one.
 */

/** Fruit. A bite takes the edge off a wound; it does not undo a fight. A basket is one place where fruit grows, and fills again slowly. */
export const FOOD = { start: 2, most: 5, heal: 15, bite: 1.3, basket: 1, again: 240 } as const;
