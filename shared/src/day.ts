import { clamp, lerp, smoothstep } from './constants.ts';

/** One day and night, in seconds of the shared clock. Half a minute is an hour. */
export const DAY = 720;
/** The hour at the start of the clock: just after sunrise. */
const DAWN = 6;

/** Hour of the day, 0 to 24, for a moment on the shared clock. Everyone who has the clock has the same hour. */
export const hourAt = (t: number): number => (((t / DAY) * 24 + DAWN) % 24 + 24) % 24;
/** The next moment at or after `t` when it is this hour. The clock only ever runs forward. */
export const whenHour = (hour: number, t = 0): number => t + (((hour - hourAt(t)) % 24 + 24) % 24) * (DAY / 24);

/** How dark it is, 0 to 1. Full night from ten in the evening to four in the morning: three minutes. */
export const darkness = (hour: number): number => (hour > 12 ? smoothstep(19.6, 22, hour) : 1 - smoothstep(4, 6, clamp(hour, 0, 12)));

/** How thick the haze is. It thickens evenly to the eye, so nothing far away seems to vanish all at once. */
export const hazeAt = (dark: number, storm: number): number => { const gale = smoothstep(0.05, 0.85, storm); return Math.exp(lerp(Math.log(0.0011 + gale * 0.0032), Math.log(0.0142 + gale * 0.0026), dark ** 1.4)); };
/** How far off the haze or the dark hides everything, in metres. */
export const sightAt = (dark: number, storm: number): number => 2.05 / hazeAt(dark, storm);
