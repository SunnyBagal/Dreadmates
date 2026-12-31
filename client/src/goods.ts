import { LOOT } from '@dreadmates/shared';

/** What each kind of loot is called, and how you take hold of it. */
const GOODS: Record<number, { the: string; lift: string; afloat: string; some: string }> = {
  [LOOT.CHEST]: { the: 'the chest', lift: 'Lift the chest', afloat: 'chest', some: 'The treasure chest' },
  [LOOT.COFFER]: { the: 'the small chest', lift: 'Lift the small chest', afloat: 'small chest', some: 'A small chest' },
  [LOOT.HOARD]: { the: 'the hoard', lift: 'Lift the hoard', afloat: 'hoard', some: 'The hoard of Widowmaw' },
  [LOOT.BARREL]: { the: 'the barrel', lift: 'Pick up the barrel', afloat: 'barrel', some: 'A barrel of goods' },
  [LOOT.POWDER]: { the: 'the powder keg', lift: 'Pick up the powder keg, gently', afloat: 'powder keg', some: 'A keg of gunpowder' },
  [LOOT.PLANKS]: { the: 'the planks', lift: 'Pick up the repair planks', afloat: 'planks', some: 'Repair planks' },
  [LOOT.RUM]: { the: 'the rum', lift: 'Pick up the cask of rum', afloat: 'cask of rum', some: 'A cask of rum' },
  [LOOT.SPICE]: { the: 'the spice', lift: 'Pick up the spice. Keep it out of the sea', afloat: 'sack of spice', some: 'A sack of spice' },
  [LOOT.SILVER]: { the: 'the silver', lift: 'Lift the silver. It is heavy', afloat: 'silver', some: 'Silver bars' },
  [LOOT.PEARLS]: { the: 'the pearls', lift: 'Take the shell of pearls', afloat: 'pearls', some: 'A shell full of pearls' },
  [LOOT.RELIC]: { the: 'the idol', lift: 'Lift the idol. It breaks if you fall', afloat: 'idol', some: 'An old idol' },
  [LOOT.OPAL]: { the: 'the fire opal', lift: 'Lift the fire opal. The mountain will wake', afloat: 'fire opal', some: 'The fire opal of Cinderhorn' },
  [LOOT.FRUIT]: { the: 'the fruit', lift: 'Take the fruit', afloat: 'fruit', some: 'Fruit' },
};
/** Things that go straight to the bottom. */
export const sinks = (kind: number): boolean => kind === LOOT.CHEST || kind === LOOT.COFFER || kind === LOOT.HOARD || kind === LOOT.SILVER || kind === LOOT.PEARLS || kind === LOOT.RELIC || kind === LOOT.OPAL;
/** What to say when the crew find out what an island holds. */
export function foundOut(isle: string, which: number, left: number): string {
  const how = ['It floats, so throw it over the side if you must.', 'The sea spoils it, so do not swim far with it.', 'It is heavy, and it sinks.', 'It lies on the sea bed off the beach. Look for bubbles, and dive.', 'Carry it gently: it breaks if you fall.'][which];
  const what = ['casks of rum', 'sacks of spice', 'loads of silver', 'shells of pearls', 'old idols'][which], one = ['a cask of rum', 'a sack of spice', 'a load of silver', 'a shell of pearls', 'an old idol'][which];
  return `${isle} hides ${left === 1 ? one : `${left} ${what}`}. ${how}`;
}
const NOTHING = { the: 'it', lift: 'Pick it up', afloat: 'loot', some: 'Something' };
/** What to shout when a find comes up. `left` is how many still lie below it. */
export function dugUp(kind: number, left: number): string {
  if (kind === LOOT.CHEST) return left ? 'Treasure! And the spade has struck something deeper. Dig on.' : 'Treasure! Lift it with F.';
  return `${goods(kind).some}!${left ? ' There is more below it.' : ' That is the last of it. Lift it with F.'}`;
}
export const goods = (kind: number): (typeof NOTHING) => GOODS[kind] ?? NOTHING;
/** What to say when raiders have beaten us and helped themselves: what they took, one number a piece. */
export function robbed(kinds: readonly number[]): string {
  const each = new Map<number, number>(); for (const k of kinds) each.set(k, (each.get(k) ?? 0) + 1);
  const list = [...each].map(([k, n]) => (k === LOOT.PLANKS || k === LOOT.FRUIT ? goods(k).afloat : n > 1 ? MANY[k]?.(n) ?? `${n} finds` : `a ${goods(k).afloat}`)), last = list.pop();
  return last === undefined ? 'We are beaten. She finds no goods worth taking, and lets us go.' : `We are beaten. She takes ${list.length ? `${list.join(', ')} and ` : ''}${last}, and lets us go.`;
}
const MANY: Record<number, (n: number) => string> = { [LOOT.BARREL]: (n) => `${n} barrels`, [LOOT.POWDER]: (n) => `${n} powder kegs`, [LOOT.RUM]: (n) => `${n} casks of rum`, [LOOT.SPICE]: (n) => `${n} sacks of spice` };
