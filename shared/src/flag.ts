import { clamp } from './constants.ts';

/**
 * A crew's flag. Everything but the name is a number that picks from the short lists below, so a flag is a few dozen
 * letters of text, and a page can never be made to draw something we did not put there.
 */
export interface Flag {
  pattern: number;
  /** Which of FLAG_COLOURS: the cloth, the pattern on it, and the badge with the name. */
  ground: number; second: number; ink: number;
  badge: number; size: number; place: number;
  /** How the loose end is cut. */
  cut: number;
  name: string;
}

// The order in these lists is part of the format: add at the end, never move or remove.
export const FLAG_PATTERNS = ['Plain', 'Halves', 'Side by side', 'Quarters', 'Slash', 'Saltire', 'Cross', 'Three bands', 'Bars', 'Border', 'Wedge', 'Rays', 'Waves', 'Moon'] as const;
export const FLAG_COLOURS = [
  { name: 'Tar', hex: 0x17161a }, { name: 'Bone', hex: 0xeadfc6 }, { name: 'Oxblood', hex: 0x8c1c20 }, { name: 'Signal red', hex: 0xc93a26 },
  { name: 'Rust', hex: 0xc26a24 }, { name: 'Brass', hex: 0xdca632 }, { name: 'Bottle green', hex: 0x1d4a36 }, { name: 'Shallows', hex: 0x2f9a8c },
  { name: 'Navy', hex: 0x18305a }, { name: 'Clear sky', hex: 0x4f8fc0 }, { name: 'Bruise', hex: 0x52305e }, { name: 'Gunmetal', hex: 0x59636b },
] as const;
export const FLAG_BADGES = ['None', 'Skull', 'Crossed blades', 'Kraken', 'Hourglass', 'Anchor', 'Ship', 'Hook', 'Wheel', 'Crown', 'Crab', 'Whale', 'Pierced heart', 'Key', 'Lantern', 'Moon and star', 'Bottle',
  // From here on, FLAG_SKULLS: the owner's skulls.
  'Skull over crossbones', 'Skull and crossbones', 'Crowned skull', 'Eyepatch skull', 'Neckerchief skull', 'Smoke mask skull', 'Crowned skull over swords', 'Skull and swords',
  'Skull in thorns', 'Captain and swords', 'Grinning captain', 'Bearded captain', 'Moustache and anchor',
  'Captain and anchor', 'Skull in uniform', 'Bandana skull', 'Skull, anchor and ribbon', 'Weathered captain'] as const;
/** The first of the owner's skulls in FLAG_BADGES. Everything after it is one too, until a badge of another kind is added. */
export const FLAG_SKULLS = 17;
/** Kept so that old flags still fly, but no longer offered or drawn by chance: the owner did without them. */
const RETIRED: readonly string[] = ['Crown', 'Key', 'Lantern', 'Moon and star', 'Bottle'];
/** What the flag maker offers, by its place in FLAG_BADGES and in the order it is shown: no badge, the skulls, then the rest. */
export const FLAG_OFFERED: readonly number[] = [0, 1, ...FLAG_BADGES.map((_, i) => i).slice(FLAG_SKULLS), ...FLAG_BADGES.map((_, i) => i).slice(2, FLAG_SKULLS).filter((i) => !RETIRED.includes(FLAG_BADGES[i]))];
export const FLAG_SIZES = ['Small', 'Medium', 'Large'] as const;
export const FLAG_PLACES = ['Middle', 'By the mast', 'Loose end', 'Top corner'] as const;
export const FLAG_CUTS = ['Straight', 'Swallowtail', 'Pointed', 'Battle-torn'] as const;

/** Longest name, in letters. */
export const FLAG_NAME = 20;
/** No flag's text is longer than this. Anything longer is not even looked at. */
export const FLAG_TEXT = 128;

type Choice = Exclude<keyof Flag, 'name'>;
/** Every choice in the order it is written, and how many there are to choose from. */
const CHOICES: readonly (readonly [Choice, number])[] = [
  ['pattern', FLAG_PATTERNS.length], ['ground', FLAG_COLOURS.length], ['second', FLAG_COLOURS.length], ['ink', FLAG_COLOURS.length],
  ['badge', FLAG_BADGES.length], ['size', FLAG_SIZES.length], ['place', FLAG_PLACES.length], ['cut', FLAG_CUTS.length],
];

/** A name fit to paint: letters, figures and a little punctuation, single spaces, not too long. */
export function flagName(s: string): string {
  // Accents are joined to their letters first, so what is left over cannot be piled up.
  const clean = s.slice(0, 200).normalize('NFC').replace(/[’‘`]/g, "'").replace(/[^\p{L}\p{N} '&.!-]/gu, '').replace(/ +/g, ' ').trim();
  return [...clean].slice(0, FLAG_NAME).join('').trim();
}

/** `1-0-1-8-…:The Salted Crows`. The first number is the format, should it ever change. */
export function writeFlag(f: Flag): string {
  return `${[1, ...CHOICES.map(([k, n]) => (Number.isFinite(f[k]) ? clamp(Math.round(f[k]), 0, n - 1) : 0))].join('-')}:${flagName(f.name)}`;
}

/** The flag in some text, or nothing. Strict: only text exactly as `writeFlag` writes it is a flag. */
export function readFlag(text: unknown): Flag | undefined {
  if (typeof text !== 'string' || text.length > FLAG_TEXT) return undefined;
  const colon = text.indexOf(':'), n = text.slice(0, Math.max(0, colon)).split('-').map(Number);
  if (n.length !== CHOICES.length + 1) return undefined;
  const f = { name: text.slice(colon + 1) } as Flag;
  CHOICES.forEach(([k], i) => { f[k] = n[i + 1]; });
  return writeFlag(f) === text ? f : undefined;
}

/** How light a colour is to the eye, 0 to 1. */
function light(hex: number): number {
  const c = (s: number) => { const v = ((hex >> s) & 255) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * c(16) + 0.7152 * c(8) + 0.0722 * c(0);
}
/** How light one of FLAG_COLOURS is to the eye, 0 to 1. */
export const flagLight = (c: number): number => light(FLAG_COLOURS[c].hex);
/** How well one of FLAG_COLOURS shows on another: 1 not at all, 21 black on white. */
export function flagContrast(a: number, b: number): number {
  const p = light(FLAG_COLOURS[a].hex), q = light(FLAG_COLOURS[b].hex);
  return (Math.max(p, q) + 0.05) / (Math.min(p, q) + 0.05);
}

const FIRST = ['Salted', 'Crooked', 'Drowned', 'Merry', 'Bitter', 'Lucky', 'Rotten', 'Gilded', 'Howling', 'Thirsty', 'Black', 'Wayward', 'Barnacled', 'Restless', 'Sunburnt', 'Last'];
const LAST = ['Crows', 'Gulls', 'Widows', 'Lanterns', 'Eels', 'Tide', 'Saints', 'Knaves', 'Herrings', 'Teeth', 'Daughters', 'Bells', 'Wolves', 'Mutineers', 'Magpies', 'Fortune'];

/** A flag by chance, but one somebody might have sewn: colours that show on each other, and nothing on top of anything else. */
export function randomFlag(random: () => number): Flag {
  const pick = (n: number) => Math.min(n - 1, Math.floor(random() * n));
  const colour = (ok: (c: number) => boolean, or: number): number => { for (let i = 0; i < 60; i++) { const c = pick(FLAG_COLOURS.length); if (ok(c)) return c; } return or; };
  const ground = pick(FLAG_COLOURS.length), dark = light(FLAG_COLOURS[ground].hex) < 0.2;
  // The badge must show on both colours under it, so those two are kept on the same side, light or dark.
  const ink = colour((c) => flagContrast(c, ground) > 4.2, dark ? 1 : 0);
  const second = colour((c) => c !== ground && flagContrast(c, ink) > 3.4 && flagContrast(c, ground) > 1.3, ground);
  const pattern = second === ground ? 0 : random() < 0.12 ? 0 : 1 + pick(FLAG_PATTERNS.length - 1);
  // A badge sits where its pattern leaves room for it.
  const kind = FLAG_PATTERNS[pattern], place = kind === 'Side by side' || kind === 'Wedge' ? (random() < 0.5 ? 1 : 0) : kind === 'Quarters' ? (random() < 0.4 ? 3 : 0) : kind === 'Plain' || kind === 'Bars' ? [0, 0, 1, 3][pick(4)] : 0;
  const name = `${random() < 0.75 ? 'The ' : ''}${FIRST[pick(FIRST.length)]} ${LAST[pick(LAST.length)]}`;
  return { pattern, ground, second, ink, badge: FLAG_OFFERED[1 + pick(FLAG_OFFERED.length - 1)], size: place === 3 ? pick(2) : random() < 0.7 ? 2 : 1, place, cut: [0, 0, 0, 1, 2, 3][pick(6)], name: flagName(name) };
}

const at = (list: readonly string[], v: string): number => list.indexOf(v);
const colourAt = (v: string): number => FLAG_COLOURS.findIndex((c) => c.name === v);
const sew = (pattern: string, ground: string, second: string, ink: string, badge: string, size: string, place: string, cut: string, name: string): string => writeFlag({
  pattern: at(FLAG_PATTERNS, pattern), ground: colourAt(ground), second: colourAt(second), ink: colourAt(ink), badge: at(FLAG_BADGES, badge), size: at(FLAG_SIZES, size), place: at(FLAG_PLACES, place), cut: at(FLAG_CUTS, cut), name,
});
/** What a crew flies until its captain sews something better. */
export const DEFAULT_FLAG = sew('Waves', 'Oxblood', 'Tar', 'Bone', 'Skull', 'Large', 'Middle', 'Straight', 'Dreadmates');
/** What the raiders fly. The next one takes over each time the crew sells a chest. */
export const RAIDER_FLAGS: readonly string[] = [
  sew('Plain', 'Tar', 'Tar', 'Signal red', 'Pierced heart', 'Large', 'Middle', 'Battle-torn', ''),
  sew('Slash', 'Tar', 'Oxblood', 'Bone', 'Crossed blades', 'Large', 'Middle', 'Swallowtail', ''),
  sew('Border', 'Tar', 'Rust', 'Brass', 'Hourglass', 'Large', 'Middle', 'Battle-torn', ''),
  sew('Rays', 'Tar', 'Bruise', 'Bone', 'Kraken', 'Large', 'Middle', 'Pointed', ''),
];
