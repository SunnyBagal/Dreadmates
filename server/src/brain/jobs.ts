import { ORDER } from '@dreadmates/shared';
import type { Brains } from './brains.ts';
import { AT_SEA } from './jobs-ship.ts';
import { FINDS } from './jobs-loot.ts';
import { HELP } from './jobs-help.ts';
import { COMPANY } from './jobs-folk.ts';
import type { Job } from './mind.ts';
import { JOB } from './kinds.ts';

export { JOB } from './kinds.ts';
/** Everything a mate knows how to do. Each says what it finds worth doing and how badly it needs doing; the highest wins. */
export const JOBS: readonly Job[] = [...AT_SEA, ...FINDS, ...HELP, ...COMPANY];
/** Which jobs an order speaks for. */
export const ORDERED: Record<number, number[] | undefined> = {
  [ORDER.BAIL]: [JOB.BAIL], [ORDER.MEND]: [JOB.MEND, JOB.PLANK], [ORDER.GUNS]: [JOB.GUN], [ORDER.LOOT]: [JOB.HOOK, JOB.RAISE, JOB.DIG, JOB.LIFT, JOB.STOW, JOB.SELL],
  [ORDER.FOLLOW]: [JOB.FOLLOW], [ORDER.FIGHT]: [JOB.FIGHT, JOB.GUN], [ORDER.FETCH]: [JOB.STEER, JOB.WEIGH, JOB.RESCUE], [ORDER.HOLD]: [JOB.HOLD],
};
/** Is there a hole to patch, or timber worth making good? */
export const needs = (b: Brains): boolean => b.holes > 0;
