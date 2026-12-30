import { lerp, smoothstep } from './constants.ts';
import { darkness, hourAt } from './day.ts';

/** How thick the haze is. `dark` is 0 by day and 1 in full night. It thickens evenly to the eye, so nothing far away seems to vanish all at once. */
export function hazeOf(dark: number, storm: number): number {
  const gale = smoothstep(0.05, 0.85, storm);
  return Math.exp(lerp(Math.log(0.0011 + gale * 0.0032), Math.log(0.0142 + gale * 0.0026), dark ** 1.4));
}
/** How far off that haze hides everything, in metres. */
export const sightIn = (haze: number): number => 2.05 / haze;
/** How far anyone can see at a moment on the shared clock. The client draws nothing beyond this, and the server need not send it. */
export const sightAt = (t: number, storm: number): number => sightIn(hazeOf(darkness(hourAt(t)), storm));

/**
 * However clear the air, these are not drawn beyond so many metres of the camera: the guardians (measured from the middle of their island),
 * things afloat, and the gulls over something sunk. Raise one here and the server sends that much further too.
 */
export const DRAWN = { guards: 170, afloat: 220, gulls: 420 } as const;
/** Half the raider's length: she still shows this far past the end of sight. */
export const RAIDER_SIZE = 12;
