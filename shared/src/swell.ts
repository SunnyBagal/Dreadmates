import { clamp } from './constants.ts';

/**
 * The great wave: one hill of water that crosses the sea on top of all the others. The state says only when it was called, where, and
 * which way it runs. Everybody works out the rest from the shared clock. `from` is 0 when there is none.
 */
export interface Swell { from: number; /** The spot it was called to. */ x: number; z: number; /** The way it runs, as a heading. */ dir: number }

export const SWELL = {
  /** Metres from rest to crest, how far its face reaches ahead of the crest and its back behind it, and how far to each side it stands full and then falls away. */
  high: 7, face: 24, back: 38, wide: 85, soft: 50,
  /** Metres a second, how far behind the spot it rises, and seconds it takes to rise, to run, and to sink again. */
  speed: 21, off: 105, rise: 3, lasts: 17, sink: 4,
} as const;

/** The wave as it is at one moment: how high it stands, 0 for none, where the middle of its crest is, and which way it goes. */
export interface Crest { high: number; x: number; z: number; dx: number; dz: number }
export const noCrest = (): Crest => ({ high: 0, x: 0, z: 0, dx: 0, dz: 1 });

const ease = (k: number): number => { const u = clamp(k, 0, 1); return u * u * (3 - 2 * u); };
export function crestAt(s: Swell | undefined, t: number, out: Crest): Crest {
  out.high = 0;
  const age = s && s.from > 0 ? t - s.from : -1;
  if (!s || age <= 0 || age >= SWELL.lasts) return out;
  out.high = SWELL.high * ease(age / SWELL.rise) * (1 - ease((age - SWELL.lasts + SWELL.sink) / SWELL.sink));
  out.dx = Math.sin(s.dir); out.dz = Math.cos(s.dir);
  const far = SWELL.speed * age - SWELL.off;
  out.x = s.x + out.dx * far; out.z = s.z + out.dz * far;
  return out;
}
/** How far ahead of the crest a spot is: less than nothing once it has passed. */
export const aheadOf = (c: Crest, x: number, z: number): number => (x - c.x) * c.dx + (z - c.z) * c.dz;
/** How much of its height it has at a spot, 0 to 1. */
export function swellShape(c: Crest, x: number, z: number): number {
  const a = aheadOf(c, x, z), k = 1 - (a / (a > 0 ? SWELL.face : SWELL.back)) ** 2;
  if (k <= 0) return 0;
  return k * k * (1 - ease((Math.abs((x - c.x) * c.dz - (z - c.z) * c.dx) - SWELL.wide) / SWELL.soft));
}

/**
 * The same hill for the sea's shader, in scalar maths that also runs as JavaScript. Inputs: px, pz, uSwell (x, z, dx, dz) and uSwellHigh.
 * Outputs: swell, its height in metres before any shelter, and swx and swz, how it slopes. While there is none it is one comparison.
 */
export const swellGLSL = (): string => `float swell = 0.0; float swx = 0.0; float swz = 0.0;
if (uSwellHigh > 0.0) {
  float sa = (px - uSwell.x) * uSwell.z + (pz - uSwell.y) * uSwell.w; float sb = (px - uSwell.x) * uSwell.w - (pz - uSwell.y) * uSwell.z;
  float sl = sa > 0.0 ? ${SWELL.face.toFixed(1)} : ${SWELL.back.toFixed(1)}; float sk = max(0.0, 1.0 - sa * sa / (sl * sl));
  float sc = min(1.0, max(0.0, (abs(sb) - ${SWELL.wide.toFixed(1)}) / ${SWELL.soft.toFixed(1)})); float ss = 1.0 - sc * sc * (3.0 - 2.0 * sc);
  float along = uSwellHigh * ss * 2.0 * sk * (-2.0 * sa / (sl * sl)); float side = uSwellHigh * sk * sk * (sb > 0.0 ? -1.0 : 1.0) * 6.0 * sc * (1.0 - sc) / ${SWELL.soft.toFixed(1)};
  swell = uSwellHigh * sk * sk * ss; swx = along * uSwell.z + side * uSwell.w; swz = along * uSwell.w - side * uSwell.z;
}
`;
