import { LOAD } from './player.ts';

/**
 * What things are worth and how many there are. Every price, stock and store in the game is in this file.
 * After changing one, run `node tools/voyages.mjs`, which sails ten voyages with a good crew and with a poor one.
 */

/** Fruit. A bite takes the edge off a wound; it does not undo a fight. A basket is one place where fruit grows, and fills again slowly. */
export const FOOD = { start: 2, most: 5, heal: 15, bite: 1.3, basket: 1, again: 240 } as const;
/** Repair planks. They are found, bought and carried by the bundle, and nailed on one at a time. The ship's store holds few. Those by an old wreck are washed up again slowly. */
export const PLANKS = { start: 2, most: 6, bundle: 2, again: 420 } as const;

/** What drifts by on the open sea, and how often out of a hundred times. */
export const DRIFT: readonly [kind: number, share: number][] = [[LOAD.BARREL, 50], [LOAD.PLANKS, 25], [LOAD.FRUIT, 17], [LOAD.POWDER, 8]];
/** What bobs up when a raider goes down: how likely each thing is. */
export const CARGO: readonly [kind: number, chance: number][] = [[LOAD.BARREL, 1], [LOAD.BARREL, 1], [LOAD.BARREL, 1], [LOAD.PLANKS, 1], [LOAD.FRUIT, 0.7], [LOAD.BARREL, 0.5], [LOAD.COFFER, 0.45], [LOAD.POWDER, 0.3], [LOAD.PLANKS, 0.3]];
