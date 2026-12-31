/** A ship's code: what a friend types to come aboard. No vowels, so no words by accident, and none of the letters that are taken for one another on a screen or over a call. */
export const CODE = { letters: 'BCDFGHJKMPRSTWXZ', long: 5 } as const;
/** How a ship stands that somebody has the code of: `none` for a code never given out. */
export type Afloat = 'here' | 'full' | 'gone' | 'none';

/** The code in whatever a friend typed or pasted: small letters, spaces and dashes, a whole link, or a line with one in it. Undefined when there is none. */
export function readCode(text: string): string | undefined {
  const whole = (s: string): string | undefined => { const c = s.toUpperCase().replace(/[\s\-_.,:]/g, ''); return c.length === CODE.long && [...c].every((l) => CODE.letters.includes(l)) ? c : undefined; };
  const link = /[?&]room=([^&#\s]*)/i.exec(text);
  if (link) return whole(link[1]);
  // In a line of words, only what is written as a code is one.
  return whole(text) ?? text.split(/\s+/).map((w) => w.replace(/[^A-Za-z]/g, '')).filter((w) => w === w.toUpperCase()).map(whole).find(Boolean);
}
