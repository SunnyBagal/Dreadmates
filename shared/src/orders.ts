/** What a mate can be told to do, in the order they stand round the wheel under G. */
export const ORDER = { NONE: 0, BAIL: 1, MEND: 2, GUNS: 3, LOOT: 4, FOLLOW: 5, FIGHT: 6, FETCH: 7, HOLD: 8, FREE: 9, /** Not a job but a thing to do now: their own Q, or their ultimate. */ ABILITY: 10, ULTIMATE: 11 } as const;
export const ORDERS: readonly { id: number; name: string; hint: string }[] = [
  { id: ORDER.BAIL, name: 'Bail', hint: 'empty the hold' },
  { id: ORDER.MEND, name: 'Mend', hint: 'patch every hole' },
  { id: ORDER.GUNS, name: 'Guns', hint: 'stand to the cannons' },
  { id: ORDER.LOOT, name: 'Loot', hint: 'gather, dig and sell' },
  { id: ORDER.FOLLOW, name: 'Follow me', hint: 'stay at my side' },
  { id: ORDER.FIGHT, name: 'Fight', hint: 'lay her alongside and board' },
  { id: ORDER.FETCH, name: 'Fetch me', hint: 'bring the ship to me' },
  { id: ORDER.HOLD, name: 'Hold here', hint: 'stay where you are' },
  { id: ORDER.FREE, name: 'As you see fit', hint: 'use your own heads' },
  { id: ORDER.ABILITY, name: 'Ability', hint: 'use yours where I look' },
  { id: ORDER.ULTIMATE, name: 'Ultimate', hint: 'call yours now' },
];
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
} as const;
/** How the display says it. */
export const HELM_SAYS: Record<number, string> = {
  [HELM.WAITING]: 'waiting for orders', [HELM.FIGHTING]: 'bringing the guns to bear', [HELM.STOPPING]: 'stopping the ship', [HELM.MOORING]: 'coming alongside',
  [HELM.CLOSING]: 'closing on her', [HELM.BROADSIDE]: 'holding her broadside on', [HELM.STERN]: 'crossing her stern', [HELM.EASING]: 'easing off to bail and patch',
  [HELM.RUNNING]: 'running from her', [HELM.FINISHING]: 'turning in to finish her', [HELM.FETCHING]: 'going back for a swimmer', [HELM.SALVAGE]: 'making for the loot', [HELM.CASTING]: 'casting off', [HELM.GUNNING]: 'at the guns',
  [HELM.BOARDING]: 'laying her alongside', [HELM.WAVE]: 'meeting the great wave',
  [HELM.PATCHING]: 'patching below', [HELM.BAILING]: 'bailing', [HELM.HANDLING]: 'seeing to the loot', [HELM.DIGGING]: 'digging', [HELM.ON_FOOT]: 'fighting', [HELM.FOLLOWING]: 'going with you', [HELM.POSTED]: 'staying where he was told', [HELM.RESCUING]: 'fetching a swimmer',
};
