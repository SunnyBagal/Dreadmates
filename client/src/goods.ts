import { LOOT } from '@dreadmates/shared';

/** What each kind of loot is called, and how you take hold of it. */
const GOODS: Record<number, { the: string; lift: string; afloat: string; some: string }> = {
  [LOOT.CHEST]: { the: 'the chest', lift: 'Lift the chest', afloat: 'chest', some: 'The treasure chest' },
  [LOOT.COFFER]: { the: 'the small chest', lift: 'Lift the small chest', afloat: 'small chest', some: 'A small chest' },
  [LOOT.BARREL]: { the: 'the barrel', lift: 'Pick up the barrel', afloat: 'barrel', some: 'A barrel of goods' },
  [LOOT.POWDER]: { the: 'the powder keg', lift: 'Pick up the powder keg, gently', afloat: 'powder keg', some: 'A keg of gunpowder' },
  [LOOT.FRUIT]: { the: 'the fruit', lift: 'Take the fruit', afloat: 'fruit', some: 'Fruit' },
};
const NOTHING = { the: 'it', lift: 'Pick it up', afloat: 'loot', some: 'Something' };
export const goods = (kind: number): (typeof NOTHING) => GOODS[kind] ?? NOTHING;
