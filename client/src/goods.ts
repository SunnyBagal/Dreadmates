import { LOOT } from '@dreadmates/shared';

/** What each kind of loot is called, and how you take hold of it. */
const GOODS: Record<number, { the: string; lift: string; afloat: string; some: string }> = {
  [LOOT.CHEST]: { the: 'the chest', lift: 'Lift the chest', afloat: 'chest', some: 'The treasure chest' },
  [LOOT.COFFER]: { the: 'the small chest', lift: 'Lift the small chest', afloat: 'small chest', some: 'A small chest' },
  [LOOT.HOARD]: { the: 'the hoard', lift: 'Lift the hoard', afloat: 'hoard', some: 'The hoard of Widowmaw' },
  [LOOT.BARREL]: { the: 'the barrel', lift: 'Pick up the barrel', afloat: 'barrel', some: 'A barrel of goods' },
  [LOOT.POWDER]: { the: 'the powder keg', lift: 'Pick up the powder keg, gently', afloat: 'powder keg', some: 'A keg of gunpowder' },
  [LOOT.PLANKS]: { the: 'the planks', lift: 'Pick up the repair planks', afloat: 'planks', some: 'Repair planks' },
  [LOOT.FRUIT]: { the: 'the fruit', lift: 'Take the fruit', afloat: 'fruit', some: 'Fruit' },
};
const NOTHING = { the: 'it', lift: 'Pick it up', afloat: 'loot', some: 'Something' };
/** What to shout when a find comes up. `left` is how many still lie below it. */
export function dugUp(kind: number, left: number): string {
  if (kind === LOOT.CHEST) return left ? 'Treasure! And the spade has struck something deeper. Dig on.' : 'Treasure! Lift it with F.';
  return `${goods(kind).some}!${left ? ' There is more below it.' : ' That is the last of it. Lift it with F.'}`;
}
export const goods = (kind: number): (typeof NOTHING) => GOODS[kind] ?? NOTHING;
