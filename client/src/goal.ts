import { HELM, RAIDER_SIZE, LOST, clamp, leftBehind, FRAME, ISLANDS, LAIR, LOOT, PIT, TRADER, COUNTER_AT, digSite, haulage, islandAt, type Loot, type Pose, type Vec3 } from '@dreadmates/shared';

/** What the crew should do next, in words, and where the gold mark on the compass points. */
export interface Goal { title: string; text: string; x: number; z: number; place: string }

const bill = { n: 0, gold: 0 };
/** `moored` is whether she lies at anchor: nobody is told to jump before that. `me` is where we stand in the world, and `ship` where she lies. */
export function nextGoal(loot: ArrayLike<Loot>, site: number, bound: number, slot: number, frame: number, me: Vec3, ship: Pose, out: Goal, captain = false, moored = true): Goal {
  const c = loot[0], s = digSite(site), isle = s.isle, here = islandAt(me.x, me.z, 20), sail = (name: string, id: number) => (bound === id + 1 ? `Bo is taking her to ${name}.` : captain ? `Press M and click ${name} on the map. Bo will sail there.` : `Turn to the gold mark on the compass until you see ${name}, then press T. Bo will sail there.`);
  const point = (x: number, z: number, place: string) => { out.x = x; out.z = z; out.place = place; };
  out.title = out.text = '';
  if (!c || c.kind !== LOOT.CHEST) return out;
  if (c.by && c.by !== slot + 1) { out.title = 'A mate has the chest'; out.text = 'Keep them safe.'; point(COUNTER_AT.x, COUNTER_AT.z, TRADER.name); return out; }
  const held = c.by === slot + 1;
  // What else came out of the pit: still buried, or lying beside it.
  let below = 0, left = 0;
  for (let i = 1; i < PIT; i++) { const a = loot[i]; if (a.kind && !a.by && a.frame === FRAME.LAND && islandAt(a.x, a.z, 0) === isle) { if (a.deep) below++; else left++; } }
  const many = (n: number) => (n === 1 ? 'one more find' : `${n} more finds`);
  if (c.deep && c.frame === FRAME.LAND) {
    // The rest of the cargo, before setting off again.
    if (here === TRADER && frame === FRAME.LAND && !c.by && haulage(loot, ship, 0, bill).n) { out.title = 'Sell the rest'; out.text = 'Ask the trader. His lads will fetch it from the ship.'; point(COUNTER_AT.x, COUNTER_AT.z, 'the counter'); return out; }
    out.title = 'Find the treasure';
    if (here !== isle) { out.text = sail(isle.name, isle.id); point(isle.x, isle.z, isle.name); return out; }
    out.text = frame === FRAME.LAND ? `The map marks an X ${s.clue}. Stand on it and hold F to dig.` : `The map marks an X ${s.clue}. ${frame === FRAME.SHIP && !moored ? 'Wait until she lies at anchor.' : 'Jump over the side and wade ashore.'}`;
    point(s.x, s.z, 'the X');
  } else if (below && !held && here === isle) {
    out.title = 'Keep digging'; out.text = `There ${below === 1 ? 'is one more find' : `are ${below} more finds`} below. Stand by the hole and hold F.`;
    point(s.x, s.z, 'the hole');
  } else if (left && c.frame === FRAME.SHIP && !c.by && here === isle) {
    out.title = 'Bring the rest aboard'; out.text = `The chest is safe aboard. There ${left === 1 ? 'is' : 'are'} ${many(left)} by the hole.`;
    point(s.x, s.z, 'the hole');
  } else if (held || c.frame === FRAME.SHIP) {
    const there = here === TRADER || islandAt(ship.x, ship.z, 20) === TRADER;
    point(COUNTER_AT.x, COUNTER_AT.z, TRADER.name);
    if (there) { out.title = 'Sell the chest'; out.text = frame === FRAME.SHIP ? (held ? 'Face the pier at the rail and press F to step ashore.' : 'Pick the chest up and carry it ashore.') : held ? 'Carry it up the pier to the trader at his stall.' : 'It is still aboard the ship.'; }
    else if (held && frame !== FRAME.SHIP) { out.title = 'Bring the chest aboard'; out.text = frame === FRAME.LAND ? 'Carry it to the ship. In deep water, do not let go: it sinks.' : 'Swim to a ladder, and do not let go: it sinks.'; point(ship.x, ship.z, 'the ship'); }
    else { out.title = 'Sell the chest'; out.text = `${held ? 'Press F to put it down. ' : ''}${sail(TRADER.name, TRADER.id)}`; }
  } else if (c.frame === FRAME.WATER) { out.title = 'The chest went down'; out.text = 'Look for the gulls and the bubbles. Hold F above them to haul it up, or press C and dive for it.'; point(c.x, c.z, 'the chest'); }
  else { out.title = 'Bring the chest aboard'; out.text = 'It is waiting where it was left.'; point(c.x, c.z, 'the chest'); }
  return out;
}
/** How far off floating cargo is still pointed out. */
const CARGO_SEEN = 90, FIRST = 1e4;
/** The nearest few things afloat, nearest first, as places in `loot`. -1 where there are no more. `prizes` are the chests of a ship the tornado has broken: those come before all else, further off and on the bottom too. */
export function nearestAfloat(loot: ArrayLike<Loot>, me: { x: number; z: number }, out: Int8Array, prizes: readonly number[] = []): Int8Array {
  out.fill(-1);
  const rank = (i: number): number => Math.hypot(loot[i].x - me.x, loot[i].z - me.z) - (prizes.includes(i) ? FIRST : 0);
  for (let i = 0; i < loot.length; i++) {
    const a = loot[i];
    const prize = prizes.includes(i);
    if (!a.kind || a.by || (a.deep && !prize) || a.frame !== FRAME.WATER) continue;
    if (rank(i) > (prize ? CARGO_SEEN * 3 - FIRST : CARGO_SEEN)) continue;
    let at = i;
    for (let k = 0; k < out.length && at >= 0; k++) { if (out[k] < 0 || rank(at) < rank(out[k])) { const was = out[k]; out[k] = at; at = was; } }
  }
  return out;
}
export const islandName = (id: number): string => ISLANDS[id]?.name ?? '';
/** What the crew call an island. The black one has no name until they have been close to it. */
export const islandLabel = (id: number, found: boolean): string => (id === LAIR.id && !found ? 'the black island' : islandName(id));

/** Left behind by the ship, or waiting for the next one: she comes first, before any treasure. False if we are not. */
export function astray(frame: number, me: Vec3, ship: Pose, flood: number, out: Goal, /** She is not the one we were on: that is gone. */ next = false): boolean {
  const far = Math.hypot(ship.x - me.x, ship.z - me.z);
  if (flood >= 1 || !leftBehind(frame, far, flood) || (frame !== FRAME.LAND && far < 60)) return false;
  out.title = next ? 'The next ship is here' : 'The ship is a long way off'; out.x = ship.x; out.z = ship.z; out.place = 'the ship';
  out.text = `${frame === FRAME.LAND ? 'Press T and Bo will bring her to you.' : next ? 'Bo is aboard her, and sails her to you.' : 'Bo is bringing her to you.'} Or hold F for ${LOST.give} seconds to wake aboard.`;
  return true;
}

/** How plainly the raider can be made out, from 0 to 1, `far` metres off when the haze or the dark hides everything beyond `sight`. Her own guns give her away for six seconds. */
export function glimpse(far: number, sight: number, flashed: number): number {
  return Math.max(clamp((sight + RAIDER_SIZE - far) / 10, 0, 1), clamp((6 - flashed) * 2, 0, 1));
}
export { RAIDER_SIZE };

/** Does she lie there with her anchor up and nobody to sail her? Not while Bo is about something at the wheel, such as easing up to what floats. */
export const idles = (anchor: number, sail: number, speed: number, bo: number): boolean => anchor < 0.6 && sail < 0.05 && speed < 0.5 && bo === HELM.WAITING;
