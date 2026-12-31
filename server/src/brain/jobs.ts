import { HELM, ORDER } from '@dreadmates/shared';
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
  [ORDER.BAIL]: [JOB.BAIL, JOB.HOME], [ORDER.MEND]: [JOB.MEND, JOB.PLANK, JOB.HOME], [ORDER.GUNS]: [JOB.GUN, JOB.HOME], [ORDER.LOOT]: [JOB.HOOK, JOB.RAISE, JOB.DIG, JOB.LIFT, JOB.STOW, JOB.SELL, JOB.SWIM],
  [ORDER.SAVE]: [JOB.MEND, JOB.PLANK, JOB.BAIL, JOB.HOME],
  [ORDER.FOLLOW]: [JOB.FOLLOW], [ORDER.CARRY]: [JOB.FOLLOW, JOB.PORTER], [ORDER.FIGHT]: [JOB.FIGHT], [ORDER.FETCH]: [JOB.STEER, JOB.WEIGH, JOB.RESCUE], [ORDER.HOLD]: [JOB.HOLD],
};
/** How the display puts it, when it is Bo. */
export const SHOWN: Record<number, number | undefined> = {
  [JOB.MEND]: HELM.PATCHING, [JOB.PLANK]: HELM.PATCHING, [JOB.BAIL]: HELM.BAILING, [JOB.HOOK]: HELM.HANDLING, [JOB.RAISE]: HELM.HANDLING, [JOB.SWIM]: HELM.HANDLING, [JOB.LIFT]: HELM.HANDLING, [JOB.STOW]: HELM.HANDLING, [JOB.SELL]: HELM.HANDLING, [JOB.BRING]: HELM.HANDLING, [JOB.PORTER]: HELM.HANDLING,
  [JOB.DIG]: HELM.DIGGING, [JOB.FIGHT]: HELM.ON_FOOT, [JOB.FOLLOW]: HELM.FOLLOWING, [JOB.HOLD]: HELM.POSTED, [JOB.RESCUE]: HELM.RESCUING, [JOB.REVIVE]: HELM.RESCUING, [JOB.GUN]: HELM.GUNNING,
};
/** Is there a hole to patch, or timber worth making good? */
export const needs = (b: Brains): boolean => b.holes > 0 || (b.world.st.planks > 0 && b.world.st.hull < 0.97);
