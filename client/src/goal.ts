import { FRAME, ISLANDS, LAIR, LOOT, TRADER, TRADER_AT, TREASURE, digSite, islandAt, type Loot, type Vec3 } from '@dreadmates/shared';

/** What the crew should do next, in words, and where the compass star points. */
export interface Goal { title: string; text: string; x: number; z: number; place: string }

/** `me` is where we stand in the world, and `ship` where she lies. */
export function nextGoal(loot: ArrayLike<Loot>, site: number, bound: number, slot: number, frame: number, me: Vec3, ship: { x: number; z: number }, out: Goal): Goal {
  const c = loot[0], here = islandAt(me.x, me.z, 20), sail = (name: string, id: number) => (bound === id + 1 ? `Bo is taking her to ${name}.` : `Turn to the star on the compass until you see ${name}, then press T. Bo will sail there.`);
  const point = (x: number, z: number, place: string) => { out.x = x; out.z = z; out.place = place; };
  out.title = out.text = '';
  if (!c || c.kind !== LOOT.CHEST) return out;
  if (c.by && c.by !== slot + 1) { out.title = 'A mate has the chest'; out.text = 'Keep them safe.'; point(TRADER_AT.x, TRADER_AT.z, TRADER.name); return out; }
  const held = c.by === slot + 1;
  if (c.deep && c.frame === FRAME.LAND) {
    const s = digSite(site);
    out.title = 'Find the treasure';
    if (here !== TREASURE) { out.text = sail(TREASURE.name, TREASURE.id); point(TREASURE.x, TREASURE.z, TREASURE.name); return out; }
    out.text = frame === FRAME.LAND ? `The map marks an X ${s.clue}. Stand on it and hold F to dig.` : `The map marks an X ${s.clue}. Jump over the side and wade ashore.`;
    point(s.x, s.z, 'the X');
  } else if (held || c.frame === FRAME.SHIP) {
    const there = here === TRADER || islandAt(ship.x, ship.z, 20) === TRADER;
    point(TRADER_AT.x, TRADER_AT.z, TRADER.name);
    if (there) { out.title = 'Sell the chest'; out.text = frame === FRAME.SHIP ? (held ? 'Face the pier at the rail and press F to step ashore.' : 'Pick the chest up and carry it ashore.') : held ? 'Carry it to the trader under the straw roof.' : 'It is still aboard the ship.'; }
    else if (held && frame !== FRAME.SHIP) { out.title = 'Bring the chest aboard'; out.text = frame === FRAME.LAND ? 'Carry it to the ship. In deep water, do not let go: it sinks.' : 'Swim to a ladder, and do not let go: it sinks.'; point(ship.x, ship.z, 'the ship'); }
    else { out.title = 'Sell the chest'; out.text = `${held ? 'Press F to put it down. ' : ''}${sail(TRADER.name, TRADER.id)}`; }
  } else if (c.frame === FRAME.WATER) { out.title = 'The chest went down'; out.text = 'Look for the gulls and the bubbles. Hold F above them to haul it up.'; point(c.x, c.z, 'the chest'); }
  else { out.title = 'Bring the chest aboard'; out.text = 'It is waiting where it was left.'; point(c.x, c.z, 'the chest'); }
  return out;
}
export const islandName = (id: number): string => ISLANDS[id]?.name ?? '';
/** What the crew call an island. The black one has no name until they have been close to it. */
export const islandLabel = (id: number, found: boolean): string => (id === LAIR.id && !found ? 'the black island' : islandName(id));
