/** What a mate can be told to do, by one or all of us. BAIL, MEND and FETCH are not on the ring: SAVE is the first two as needed, and T calls the ship. */
export const ORDER = { NONE: 0, BAIL: 1, MEND: 2, GUNS: 3, LOOT: 4, FOLLOW: 5, FIGHT: 6, FETCH: 7, HOLD: 8, FREE: 9, /** Not a job but a thing to do now: their own Q, or their ultimate. */ ABILITY: 10, ULTIMATE: 11, /** Mend and bail, whichever is worse. */ SAVE: 12, /** Go with us, and carry whatever lies near our feet. */ CARRY: 13 } as const;
/** Told to go with somebody, with their hands free or full? */
export const goesWith = (order: number): boolean => order === ORDER.FOLLOW || order === ORDER.CARRY;
/** The ring under E, clockwise from the top. `FOLLOW` turns into `HOLD` for whoever goes with us already. */
export const RING: readonly { id: number; name: string; hint: string }[] = [
  { id: ORDER.GUNS, name: 'Guns', hint: 'stand to the cannons' },
  { id: ORDER.FIGHT, name: 'Board her', hint: 'lay us alongside and cross over' },
  { id: ORDER.ABILITY, name: 'Ability', hint: 'use it where I look' },
  { id: ORDER.ULTIMATE, name: 'Ultimate', hint: 'call it now' },
  { id: ORDER.SAVE, name: 'Save the ship', hint: 'mend and bail, whatever is worst' },
  { id: ORDER.LOOT, name: 'Loot', hint: 'gather, dig and sell' },
  { id: ORDER.FOLLOW, name: 'With me', hint: 'stay at my side' },
  { id: ORDER.CARRY, name: 'Carry and follow', hint: 'pick up what lies near me and bring it along' },
  { id: ORDER.FREE, name: 'As you see fit', hint: 'use your own heads' },
];
export const STAY = { id: ORDER.HOLD, name: 'Stay here', hint: 'wait where you are' } as const;
/** An order in a word or two. */
export const orderName = (id: number): string => (id === ORDER.HOLD ? STAY.name : id === ORDER.FETCH ? 'Fetch me' : RING.find((o) => o.id === id)?.name ?? '');

/** How things stand for whoever presses E, as they can see it themselves. */
export interface Plight {
  /** In the water, away from the ship. */ overboard: boolean; ashore: boolean; /** On a raider's deck. */ boarding: boolean;
  /** Metres to the nearest raider in sight, or Infinity, and whether she is ready to be boarded: badly hurt or short of men. */ foe: number; weak: boolean;
  holes: number; /** 0 dry, 1 lost. */ flood: number;
  /** Something afloat close by, or a full hold at the trader's pier. */ loot: boolean;
  /** What every mate has been told already, or NONE. */ told: number;
}
const NEAR = { foe: 180, board: 45 }, WET = { bad: 0.5, some: 0.08 };
/** The one order that makes most sense now, or NONE: what a tap on E gives. The worst danger comes first, and nothing is asked for twice when there is something else to say. */
export function wise(p: Plight): number {
  if (p.overboard) return ORDER.FETCH;
  if (p.boarding) return ORDER.FIGHT;
  if (p.flood > WET.bad) return ORDER.SAVE;
  if (p.ashore) return goesWith(p.told) ? ORDER.HOLD : ORDER.FOLLOW;
  if (p.foe < NEAR.foe) return p.weak && p.foe < NEAR.board ? ORDER.FIGHT : ORDER.GUNS;
  if (p.holes > 0 || p.flood > WET.some) return ORDER.SAVE;
  if (p.loot) return ORDER.LOOT;
  // Nothing to be done: no order at all. "With me", tapped here by the way, would take them off the ship at the next island.
  return p.told === ORDER.NONE ? ORDER.NONE : ORDER.FREE;
}
/** How near T has asked Bo to bring us to the raider it marked: once, twice, three times. A fourth press is the first again. */
export const NIGH = { NONE: 0, GUNS: 1, BESIDE: 2, RAIL: 3 } as const;
/** What stands beside the mark over her. */
export const NIGH_SAYS: readonly string[] = ['', 'Gun range', 'Side by side', 'Rail to rail'];
/** What the helm is about. The first six are older than the rest and keep their numbers. */
export const HELM = {
  WAITING: 0, SAILING: 1, FIGHTING: 2, STOPPING: 3, MOORING: 4, GUNNING: 5,
  CLOSING: 6, BROADSIDE: 7, STERN: 8, EASING: 9, RUNNING: 10, FINISHING: 11, FETCHING: 12, SALVAGE: 13, CASTING: 14,
  /** What Bo is about when he is not at the wheel. */
  PATCHING: 15, BAILING: 16, HANDLING: 17, DIGGING: 18, ON_FOOT: 19, FOLLOWING: 20, POSTED: 21, RESCUING: 22,
  /** At the wheel again: lying against a raider's side, for those who mean to cross. */
  BOARDING: 23,
  /** Keeping her stern to Gale's great wave. */
  WAVE: 24,
  /** Side by side with a raider, near enough for every power to reach her. */
  BESIDE: 25,
  /** Away from a hole in the sea, and from a tornado. */
  WHIRLPOOL: 26, TORNADO: 27,
} as const;
/** How the display says it. */
export const HELM_SAYS: Record<number, string> = {
  [HELM.WAITING]: 'waiting for orders', [HELM.FIGHTING]: 'bringing the guns to bear', [HELM.STOPPING]: 'stopping the ship', [HELM.MOORING]: 'coming alongside',
  [HELM.CLOSING]: 'closing on her', [HELM.BROADSIDE]: 'holding her broadside on', [HELM.STERN]: 'crossing her stern', [HELM.EASING]: 'easing off to bail and patch',
  [HELM.RUNNING]: 'running from her', [HELM.FINISHING]: 'turning in to finish her', [HELM.FETCHING]: 'going back for a swimmer', [HELM.SALVAGE]: 'making for the loot', [HELM.CASTING]: 'casting off', [HELM.GUNNING]: 'at the guns',
  [HELM.BOARDING]: 'laying her alongside', [HELM.WAVE]: 'meeting the great wave', [HELM.WHIRLPOOL]: 'keeping clear of the whirlpool', [HELM.TORNADO]: 'keeping clear of the tornado', [HELM.BESIDE]: 'keeping her side by side',
  [HELM.PATCHING]: 'patching below', [HELM.BAILING]: 'bailing', [HELM.HANDLING]: 'seeing to the loot', [HELM.DIGGING]: 'digging', [HELM.ON_FOOT]: 'fighting', [HELM.FOLLOWING]: 'going with you', [HELM.POSTED]: 'staying where he was told', [HELM.RESCUING]: 'fetching a swimmer',
};
