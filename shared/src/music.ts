/** What the band can play. The server picks, everyone hears it from the shared clock. */
export const TUNE = { NONE: 0, SAIL: 1, NIGHT: 2, LAIR: 3, BATTLE: 4, WON: 5, DRUNKEN: 6, BLOW: 7, HOME: 8 } as const;

/** `beat` is seconds, a part is `beats` long, and the tune ends after `parts`, or never when that is 0. `bar` is in beats. Every tune may stop at the end of a part. */
export interface TuneDef { name: string; beat: number; bar: number; beats: number; parts: number; /** Sung with words: `client/public/songs/<sung>-<part>.mp3`, one file to a part. Where there is more than one singing of it, they take turns. Without its files the band plays it alone. */ sung?: readonly string[] }
/** For the tunes in six-eight, a beat is the dotted one: two to a bar. */
export const TUNES: readonly TuneDef[] = [
  { name: 'silence', beat: 1, bar: 1, beats: 1, parts: 0 },
  { name: 'Fair Wind', beat: 60 / 54, bar: 2, beats: 8, parts: 20 },
  { name: 'Dog Watch', beat: 60 / 42, bar: 2, beats: 8, parts: 14 },
  { name: 'Widowmaw', beat: 1.5, bar: 4, beats: 8, parts: 0 },
  { name: 'Stand to the Guns', beat: 60 / 116, bar: 4, beats: 16, parts: 0 },
  { name: 'Struck Her Colours', beat: 60 / 116, bar: 4, beats: 16, parts: 1 },
  { name: 'Drunken Sailor', beat: 60 / 100, bar: 2, beats: 16, parts: 9, sung: ['drunken-sailor-1', 'drunken-sailor-2'] },
  { name: 'Blow the Man Down', beat: 60 / 84, bar: 2, beats: 16, parts: 7, sung: ['blow-the-man-down-1'] },
  { name: 'The Long Haul Home', beat: 60 / 72, bar: 4, beats: 16, parts: 9, sung: ['long-haul-home-1'] },
];
export const partOf = (tune: number): number => TUNES[tune].beats * TUNES[tune].beat;
/** Seconds from its first beat to its last, or Infinity. */
export const lastsOf = (tune: number): number => (TUNES[tune].parts || Infinity) * partOf(tune);
export const isShanty = (tune: number): boolean => tune >= TUNE.DRUNKEN;
