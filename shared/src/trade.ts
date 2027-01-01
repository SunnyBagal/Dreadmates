import { LOAD } from './player.ts';
import { GALLEON, maySail } from './ship.ts';

/**
 * What things are worth and how many there are. Every price, stock and store in the game is in this file.
 * After changing one, run `node tools/voyages.mjs`, which sails ten voyages with a good crew and with a poor one.
 */

/** Fruit. A bite takes the edge off a wound; it does not undo a fight. A basket is one place where fruit grows, and fills again slowly. */
export const FOOD = { start: 2, most: 5, heal: 15, bite: 1.3, basket: 1, again: 240 } as const;
/** Repair planks. They are found, bought and carried by the bundle, and nailed on one at a time. The ship's store holds few. Those by an old wreck are washed up again slowly. */
export const PLANKS = { start: 2, most: 6, bundle: 2, again: 420 } as const;

/** What drifts by on the open sea, and how often out of a hundred times. */
export const DRIFT: readonly [kind: number, share: number][] = [[LOAD.BARREL, 72], [LOAD.PLANKS, 8], [LOAD.FRUIT, 12], [LOAD.POWDER, 8]];
/** What bobs up when a raider goes down: how likely each thing is. */
export const CARGO: readonly [kind: number, chance: number][] = [[LOAD.BARREL, 1], [LOAD.BARREL, 0.3], [LOAD.PLANKS, 0.3], [LOAD.FRUIT, 0.4], [LOAD.COFFER, 0.15], [LOAD.POWDER, 0.04]];
/** A raider who has struck: seconds before she begins to fill, and how fast she then does. Her old leaks no longer count, so everyone knows how long there is to carry things home. Sailed as our own she does not fill at all, and her pumps throw out so much a second: enough for two holes, not for ten. */
export const PRIZE = { rest: 60, fill: 0.025, pump: 0.004 } as const;
/** Seconds until she goes down, from when she strikes with this much water in her. */
export const floatsFor = (flood: number): number => PRIZE.rest + (1 - flood) / PRIZE.fill;
/** How likely each thing still in her hold is to float up when she goes down. */
export const LEFT_BELOW = 0.5;
/** What lies in a raider's hold, for whoever beats her crew and carries it home: about twice as much. */
export const PRIZES: readonly [kind: number, chance: number][] = [[LOAD.BARREL, 1], [LOAD.BARREL, 0.6], [LOAD.BARREL, 0.3], [LOAD.PLANKS, 0.6], [LOAD.FRUIT, 0.6], [LOAD.COFFER, 0.5], [LOAD.POWDER, 0.15]];

/** What the great chest brings. Each map leads to a richer one than the last. */
export const chestValue = (voyage: number): number => 250 + voyage * 50;
/** What lies on the black island is worth this many of them: its master beats most crews, and the walk back to the ship is a long one. */
export const HOARD_WORTH = 8;
/** What the trader gives for something, in gold. 0 for what he does not want. */
export function worth(kind: number, voyage: number): number {
  switch (kind) {
    case LOAD.CHEST: return chestValue(voyage);
    case LOAD.HOARD: return chestValue(voyage) * HOARD_WORTH;
    case LOAD.COFFER: return 130 + voyage * 20;
    case LOAD.POWDER: return 220;
    case LOAD.BARREL: return 70;
    case LOAD.PLANKS: return 25;
    case LOAD.RUM: return 60;
    case LOAD.SPICE: return 90;
    case LOAD.PEARLS: return 130;
    case LOAD.SILVER: return 150;
    case LOAD.RELIC: return 240;
    case LOAD.OPAL: return 450;
    default: return 0;
  }
}

/** What he sells, by its place on the board. The number keys follow the same order. */
export const WARE = { FRUIT: 0, PLANKS: 1, POWDER: 2, SHIP: 3 } as const;
/** `kind` is what you get, `stock` how many he has when he has them all, and `again` the seconds before one more comes in. He never buys for as much as he sells. */
export interface Ware { name: string; kind: number; gold: number; stock: number; again: number }
export const WARES: readonly Ware[] = [
  { name: 'Fruit', kind: LOAD.FRUIT, gold: 30, stock: 3, again: 150 },
  { name: 'Repair planks', kind: LOAD.PLANKS, gold: 60, stock: 3, again: 180 },
  { name: 'Keg of gunpowder', kind: LOAD.POWDER, gold: 300, stock: 2, again: 300 },
  { name: 'The Galleon', kind: LOAD.NONE, gold: 3900, stock: 1, again: 0 },
];
/** The level of the ship on his board. */
export const FOR_SALE = GALLEON.level;
/** Where a thing goes once it is paid for. */
export type Bought = 'larder' | 'store' | 'deck' | 'arms' | 'berth';
/** Why he will not sell. */
export type Refusal = 'far' | 'poor' | 'gone' | 'larder' | 'store' | 'arms' | 'deck' | 'owned';
/** How things stand for someone who wants to buy. */
export interface Buyer { gold: number; food: number; planks: number; stock: ArrayLike<number>; /** The ships they have paid for, as `maySail` reads it. */ fleet: number; /** Is their ship at his pier, and afloat? */ moored: boolean; /** Are their arms full? */ full: boolean }

/**
 * What comes of buying something: where it goes, or why not. The server acts on it and the board is written from it, so the two agree.
 * With the ship at his pier his lads carry it aboard. Otherwise it is put in your arms.
 */
export function deal(ware: number, b: Buyer): { to: Bought } | { no: Refusal } {
  const w = WARES[ware];
  if (ware === WARE.SHIP ? maySail(b.fleet, FOR_SALE) : b.stock[ware] < 1) return { no: ware === WARE.SHIP ? 'owned' : 'gone' };
  if (ware === WARE.FRUIT && b.food >= FOOD.most) return { no: 'larder' };
  if (ware === WARE.PLANKS && b.moored && !roomForPlanks(b.planks)) return { no: 'store' };
  if ((ware === WARE.PLANKS || ware === WARE.POWDER) && !b.moored && b.full) return { no: 'arms' };
  if (b.gold < w.gold) return { no: 'poor' };
  return { to: ware === WARE.SHIP ? 'berth' : ware === WARE.FRUIT ? 'larder' : !b.moored ? 'arms' : ware === WARE.PLANKS ? 'store' : 'deck' };
}
/** Can a whole bundle still go in the ship's store? */
export const roomForPlanks = (planks: number): boolean => planks + PLANKS.bundle <= PLANKS.most;
