import { darkness, hourAt, sightAt } from './day.ts';

/** How far anyone can see at a moment on the shared clock. The client draws nothing beyond this, and the server need not send it. */
export const sightNow = (t: number, storm: number): number => sightAt(darkness(hourAt(t)), storm);

/**
 * However clear the air, these are not drawn beyond so many metres of the camera: the guardians (measured from the middle of their island),
 * things afloat, and the gulls over something sunk. Raise one here and the server sends that much further too.
 */
export const DRAWN = { guards: 170, afloat: 220, gulls: 420 } as const;
/** Half the raider's length: she still shows this far past the end of sight. */
export const RAIDER_SIZE = 12;
