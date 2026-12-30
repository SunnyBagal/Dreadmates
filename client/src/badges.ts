import { FLAG_SKULLS } from '@dreadmates/shared';

/**
 * The badges a crew can fly. The first ones are our own drawings, cut like a sailmaker's patch: one colour, with the cloth showing
 * through where it is cut away. Drawn in a box from -50 to 50. The same drawings lie faintly behind the constellations.
 */
interface Mark {
  d: string;
  /** Cut away instead of laid on. */
  cut?: boolean;
  /** Drawn as a line this wide instead of filled. */
  line?: number;
  /** Drawn a second time as in a mirror. */
  twice?: boolean;
  /** Too small to matter below this many pixels. */
  fine?: number;
  /** Turned, in degrees. */
  turn?: number;
}
type Point = readonly [number, number];
const DEG = Math.PI / 180, n = (v: number) => v.toFixed(2);

/** A limb that tapers along a smooth line through these points: a tentacle, a hook, a crab's leg. */
function limb(points: readonly Point[], from: number, to: number): string {
  const line: Point[] = [], last = points.length - 1, at = (i: number) => points[Math.max(0, Math.min(last, i))];
  for (let i = 0; i < last; i++) for (let k = 0; k < 8; k++) {
    const t = k / 8, [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const f = (j: 0 | 1) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3);
    line.push([f(0), f(1)]);
  }
  line.push(points[last]);
  const left: string[] = [], right: string[] = [];
  line.forEach(([x, y], i) => {
    const p = line[Math.max(0, i - 1)], q = line[Math.min(line.length - 1, i + 1)], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, w = (from + (to - from) * (i / (line.length - 1))) / 2;
    const ox = -(q[1] - p[1]) / l * w, oy = (q[0] - p[0]) / l * w;
    left.push(`${n(x + ox)} ${n(y + oy)}`); right.unshift(`${n(x - ox)} ${n(y - oy)}`);
  });
  const r = n(to / 2);
  return `M${left.join('L')}A${r} ${r} 0 0 0 ${right.join('L')}Z`;
}
const dot = (x: number, y: number, r: number, ry = r): string => `M${n(x - r)} ${y}A${r} ${ry} 0 1 0 ${n(x + r)} ${y}A${r} ${ry} 0 1 0 ${n(x - r)} ${y}Z`;
const star = (x: number, y: number, r: number, inner = 0.42, arms = 5): string => `M${Array.from({ length: arms * 2 }, (_, i) => { const a = i * Math.PI / arms, k = i % 2 ? r * inner : r; return `${n(x + Math.sin(a) * k)} ${n(y - Math.cos(a) * k)}`; }).join('L')}Z`;

const BLADE = 'M-5 26C-7 0 -7 -32 6 -65C11.500 -43 11 -8 6 26Z';
const SWORD = `${BLADE}M-14 25C-14 22.500 13 22.500 15 25C24 32 24 50 8 57L5.500 52.500C15 48 17 39 12 32.500H-14ZM-4.500 31H5.500L5 54H-4Z${dot(0.5, 57, 6)}`;
const ARMS: Point[][] = [
  [[9, 6], [22, 13], [36, 5], [44, -12], [38, -26], [28, -24], [28, -15], [34, -15]],
  [[8, 8], [18, 23], [34, 27], [46, 18], [46, 7], [38, 5], [36, 12]],
  [[5, 9], [11, 28], [24, 42], [39, 43], [44, 34], [36, 30], [32, 36]],
  [[2, 9], [4, 26], [3, 38], [8, 48], [15, 47], [15, 41]],
];
const CLAW = 'M37 -14C26 -17 24 -31 33 -41C32 -34 34 -30 38 -28C39 -33 42 -38 48 -39C51 -28 48 -16 37 -14Z';

/** In the order of FLAG_BADGES. */
const DRAWINGS: readonly (readonly Mark[])[] = [
  [],
  [ // Skull
    { d: 'M0 -47C27 -47 43 -29 42 -7C42 4 37 9 35 15C33 22 29 25 21 26C21 34 20 41 15 46C8 49 -8 49 -15 46C-20 41 -21 34 -21 26C-29 25 -33 22 -35 15C-37 9 -42 4 -42 -7C-43 -29 -27 -47 0 -47Z' },
    { cut: true, twice: true, d: 'M7 2C8 -9 20 -14 31 -8C35 1 32 12 23 15C14 17 7 11 7 2Z' },
    { cut: true, d: 'M0 11C4 15 7 20 5.500 24C3 26 1 23 0 21.500C-1 23 -3 26 -5.500 24C-7 20 -4 15 0 11Z' },
    { cut: true, line: 2.4, d: 'M-10 31V47M-3.500 32V48.500M3.500 32V48.500M10 31V47' },
    { cut: true, d: 'M3.500 38H10V50H3.500Z' },
    { cut: true, line: 1.8, fine: 40, d: 'M-15 -45L-10 -35L-16 -27L-11 -19L-14 -14' },
    { cut: true, line: 1.1, fine: 90, d: 'M31 -31Q36 -23 37 -13M27 -35Q33 -27 34 -17M23 -39Q29 -32 31 -22M-31 19L-24 21M-33 14L-27 17M20 21L30 18' },
  ],
  [ // Crossed blades
    { d: SWORD, turn: 44 },
    { d: SWORD, turn: -44, cut: true, line: 8 },
    { d: SWORD, turn: -44 },
    { cut: true, line: 1.2, fine: 90, turn: 44, d: 'M1.500 20C0.500 -4 1 -24 6 -47' },
    { cut: true, line: 1.2, fine: 90, turn: -44, d: 'M1.500 20C0.500 -4 1 -24 6 -47M-4 37H5M-4 42H5M-4 47H5' },
  ],
  [ // Kraken
    { twice: true, d: ARMS.map((a, i) => limb(a, 10 - i, 2)).join('') },
    { d: 'M0 -49C15 -44 25 -27 22 -9C21 -2 16 4 16 13C8 18 -8 18 -16 13C-16 4 -21 -2 -22 -9C-25 -27 -15 -44 0 -49Z' },
    { cut: true, twice: true, d: 'M4 0C8 -8 15 -9 18 -7C17 1 11 5 4 0Z' },
    { cut: true, line: 1.5, fine: 60, d: 'M-9 -26Q0 -31 9 -26M-7 -33Q0 -37 7 -33M-9 -19Q0 -24 9 -19' },
    { cut: true, twice: true, fine: 70, d: [[17, 13], [24, 13], [31, 9.5], [37, 3], [41, -5], [16, 21], [23, 25.500], [31, 26.5], [38.5, 23.5], [11, 29], [16, 35.5], [23, 40.5], [31, 42.5]].map(([x, y], i) => dot(x, y, i < 5 ? 1.7 : 1.4)).join('') },
  ],
  [ // Hourglass
    { d: 'M-30 -48H30V-38H-30ZM-30 38H30V48H-30ZM-28 -40H-23.500V40H-28ZM23.500 -40H28V40H23.500Z' },
    { d: 'M-19 -39H19C20 -17 6 -9 4 0C6 9 20 17 19 39H-19C-20 17 -6 9 -4 0C-6 -9 -20 -17 -19 -39Z' },
    { cut: true, d: 'M-14.500 -38H14.500C14.500 -30 13 -25 10.500 -21C3 -24 -4 -18 -11 -21.500C-13 -25 -14.500 -30 -14.500 -38Z' },
    { cut: true, d: 'M-2 5H-1.200V20C-6 22 -11 28 -14.700 35C-15 22 -7 14 -2 5ZM2 5H1.200V20C6 22 11 28 14.700 35C15 22 7 14 2 5Z' },
    { cut: true, line: 1.4, fine: 60, d: 'M-27 -43H27M-27 43H27' },
  ],
  [ // Anchor
    { line: 5.5, d: dot(0, -38, 8.5) },
    { d: 'M-24 -27.500C-24 -30 -20 -30.500 -18 -28.500H18C20 -30.500 24 -30 24 -27.500V-22C24 -19.500 20 -19 18 -21H-18C-20 -19 -24 -19.500 -24 -22Z' },
    { d: 'M-3.600 -30H3.600L5 34H-5Z' },
    { d: 'M0 49C-7 42 -34 40 -36 15L-44 17L-33 -4L-21 13L-28 14C-26 27 -14 33 0 34C14 33 26 27 28 14L21 13L33 -4L44 17L36 15C34 40 7 42 0 49Z' },
    { cut: true, line: 6.5, fine: 44, d: 'M9 -36C22 -30 12 -14 0 -9C-14 -3 -16 7 0 12C12 16 16 22 14 29' },
    { line: 3, fine: 44, d: 'M9 -36C22 -30 12 -14 0 -9C-14 -3 -16 7 0 12C12 16 16 22 14 29' },
  ],
  [ // Ship
    { d: 'M-45 8L-30 6L-28 14H20L33 9L50 1L34 17C32 27 27 33 22 36H-32C-40 30 -43 20 -45 8Z' },
    { line: 2.6, d: 'M-9 14V-47M18 14V-32M-30 8V-20' },
    { d: 'M-20 -40H4C11 -33 11 -26 7 -20H-18C-14 -26 -14 -33 -20 -40ZM-23 -17H7C14 -8 14 2 9 9H-21C-16 1 -16 -9 -23 -17ZM14 -26H29C35 -18 35 -4 30 6H14C18 -4 18 -17 14 -26ZM-37 -14H-26C-22 -8 -22 -1 -25 4H-37C-34 -2 -34 -8 -37 -14Z' },
    { d: 'M-9 -50L6 -46L-9 -42Z' },
    { cut: true, line: 1.8, fine: 40, d: 'M-40 20.500H31' },
    { cut: true, fine: 60, d: 'M-26 24.500H-21.500V28.500H-26ZM-14 24.500H-9.500V28.500H-14ZM-2 24.500H2.500V28.500H-2ZM10 24.500H14.500V28.500H10Z' },
    { d: 'M-50 41C-44 35 -40 35 -34 40C-28 35 -22 35 -16 40C-10 35 -4 35 2 40C8 35 14 35 20 40C26 35 32 35 38 40C42 37 46 36 50 38V43C46 42 42 43 38 47C32 42 26 42 20 47C14 42 8 42 2 47C-4 42 -10 42 -16 47C-22 42 -28 42 -34 47C-40 42 -44 42 -50 46Z' },
  ],
  [ // Hook
    { d: limb([[0, 14], [1, 2], [13, -8], [23, -22], [18, -40], [0, -46], [-17, -38], [-21, -24], [-14, -14]], 10, 1.5) },
    { d: 'M-15 13C-13 5 13 5 15 13L21 33H-21ZM-25 35H25V48H-25Z' },
    { cut: true, line: 2, d: 'M-17.500 21.500H17.500' },
    { cut: true, fine: 50, d: `${dot(-16, 41.5, 2.4)}${dot(0, 41.5, 2.4)}${dot(16, 41.5, 2.4)}${dot(-9, 27.5, 1.8)}${dot(9, 27.5, 1.8)}` },
    { cut: true, line: 1.2, fine: 90, d: 'M3 1C5 -4 14 -9 18 -18C21 -27 17 -36 8 -40' },
  ],
  [ // Wheel
    { line: 7.5, d: dot(0, 0, 27) },
    { d: Array.from({ length: 8 }, (_, i) => { const a = i * 45 * DEG, s = Math.sin(a), c = Math.cos(a), p = (r: number, w: number) => `${n(s * r + c * w)} ${n(-c * r + s * w)}`; return `M${p(5, 2.2)}L${p(33, 2.2)}L${p(37, 3.8)}L${p(43, 4)}L${p(48.5, 2.6)}L${p(48.5, -2.6)}L${p(43, -4)}L${p(37, -3.8)}L${p(33, -2.2)}L${p(5, -2.2)}Z`; }).join('') },
    { d: dot(0, 0, 10) },
    { cut: true, d: dot(0, 0, 3.6) },
    { cut: true, line: 1.3, fine: 60, d: dot(0, 0, 27) },
    { cut: true, line: 1.1, fine: 80, d: dot(0, 0, 7) },
  ],
  [ // Crown, with one point snapped off
    { d: 'M-37 20L-45 -21L-24 0L-18 -16L-12.500 -10L-9 -19L-1 -3L18 -36L25 0L45 -22L37 20Z' },
    { d: 'M-38 24H38V39C20 44 -20 44 -38 39Z' },
    { d: `${dot(-45, -25, 5)}${dot(18.5, -40, 6)}${dot(45, -26, 5)}` },
    { cut: true, d: 'M0 26L7 32L0 38L-7 32Z' },
    { cut: true, fine: 34, d: `${dot(-23, 31.5, 3.6)}${dot(23, 31.5, 3.6)}` },
    { cut: true, line: 1.2, fine: 90, d: 'M-32 15Q0 20 32 15M33 9L38 -8M28 12L31 0' },
  ],
  [ // Crab
    { twice: true, d: `${limb([[20, 4], [34, 2], [37, -14]], 7, 6)}${limb([[20, 12], [36, 9], [48, 17]], 6, 2)}${limb([[18, 18], [34, 20], [44, 32]], 6, 2)}${limb([[14, 22], [26, 31], [31, 44]], 6, 2)}` },
    { twice: true, d: CLAW },
    { d: 'M0 -11C18 -12 29 -5 29 6C28 20 14 31 0 31C-14 31 -28 20 -29 6C-29 -5 -18 -12 0 -11Z' },
    { twice: true, line: 3.2, d: 'M7 -8L9 -20' },
    { twice: true, d: dot(9.5, -22, 4.6) },
    { cut: true, twice: true, d: 'M21 -1C15 -5 9 -2 5 5C5 12 9 14 11 9C13 5 17 2 21 -1Z' },
    { cut: true, line: 1.6, fine: 34, d: 'M-13 21Q0 14 13 21M-8 26Q0 21.500 8 26' },
    { cut: true, twice: true, fine: 70, d: `${dot(9.8, -22.5, 1.7)}${dot(20, 11, 1.4)}${dot(16, 16, 1.4)}${dot(5, -5.500, 1.2)}` },
  ],
  [ // Whale
    { d: 'M-47 12C-49 -10 -34 -20 -14 -20C8 -20 16 -2 28 -3C35 -4 36 -12 34 -20C25 -21 18 -28 17 -38C28 -39 35 -34 38 -28C40 -35 45 -40 50 -41C52 -31 48 -23 42 -19C45 2 34 25 8 30C-18 35 -44 32 -47 12Z' },
    { d: 'M-6 28C2 32 6 40 4 47C-6 45 -14 38 -16 30Z' },
    { cut: true, line: 2.4, d: 'M-48 13C-38 12 -28 14 -18 21' },
    { cut: true, d: dot(-13, 11, 2.3) },
    { line: 3, d: 'M-27 -23C-27 -32 -29 -38 -37 -40M-26 -23C-26 -33 -22 -39 -14 -40' },
    { d: `${dot(-42, -36, 2.4)}${dot(-9, -36, 2.4)}${dot(-26, -44, 2.8)}` },
    { cut: true, line: 1.3, fine: 70, d: 'M-38 -6L-31 -12M-36 0L-27 -8M-26 -11L-22 -14M10 17C6 21 1 23 -4 24M14 9C11 14 7 17 2 19M41 -22L38 -28M24 -31Q31 -28 36 -22' },
  ],
  [ // Pierced heart
    { d: 'M0 -17C-7 -39 -40 -38 -39 -11C-38 12 -14 24 0 44C14 24 38 12 39 -11C40 -38 7 -39 0 -17Z' },
    { cut: true, line: 4, d: 'M14 -23L31 -40L36 -35L19 -18ZM-15 5L-20 0L-46 32L-10 10Z' },
    { d: 'M15 -20L34 -39L38 -35L19 -16Z' },
    { d: 'M-19 1.500L-47 33L-13 8Z' },
    { line: 4.4, d: 'M26 -45L44 -27' },
    { line: 5, d: 'M36 -37L45 -46' },
    { d: 'M-40 35C-36 41 -35 43 -36 46C-38 50 -43 50 -45 46C-45 43 -43 40 -40 35Z' },
    { cut: true, line: 1.4, fine: 60, d: 'M-31 -16C-31 -24 -25 -29 -17 -28M20 8C26 4 30 0 32 -6M14 14L18 11' },
  ],
  [ // Key
    { turn: 38, line: 7, d: `${dot(-9.5, -27, 9)}${dot(9.5, -27, 9)}${dot(0, -40, 8.5)}` },
    { turn: 38, d: 'M-4 -18H4L3.600 47H-3.600ZM-8 -17H8V-10H-8ZM-6.500 -7H6.500V-3H-6.500Z' },
    { turn: 38, d: 'M3 22H20V30H14V34H20V44H3V38H8V34H3Z' },
    { turn: 38, cut: true, line: 1.2, fine: 80, d: 'M0 -1V44M-6 -13.500H6' },
  ],
  [ // Lantern
    { line: 4, d: 'M-14 -30C-14 -52 14 -52 14 -30' },
    { d: 'M-6 -38H6L20 -25H-20ZM-22 -24H22V-18H-22ZM-19 -18H19L23 28H-23ZM-26 29H26V37H-26ZM-20 38H20L17 47H-17Z' },
    { cut: true, d: 'M-13.500 -13H-2.500V-9C-8 0 -11 6 -10 14C-9 19 -6 22 -2.500 23.500H-17ZM13.500 -13H2.500V-9C8 0 11 6 10 14C9 19 6 22 2.500 23.500H17Z' },
    { cut: true, d: 'M0 8C3 12 4 15 3 18C2 21 -2 21 -3 18C-4 15 -2 12 0 8Z' },
    { cut: true, line: 1.3, fine: 70, d: 'M-20 33H20M-15 42.500H15M-11 -29H11' },
  ],
  [ // Moon and star
    { d: 'M10 -47C-20 -48 -44 -26 -44 2C-44 30 -20 49 6 47C22 46 34 38 41 26C30 32 14 32 3 24C-16 11 -18 -27 10 -47Z' },
    { d: star(21, -8, 21) },
    { cut: true, line: 1.3, fine: 70, d: 'M-37 -2C-37 -16 -30 -28 -20 -35M-32 4C-32 -8 -28 -17 -22 -24M-34 14C-30 26 -22 35 -10 40' },
    { cut: true, fine: 70, d: `${dot(-22, 16, 3)}${dot(-12, 30, 2.2)}${dot(-29, -4, 1.8)}` },
  ],
  [ // Bottle
    { turn: 24, d: 'M-6 -50H6V-42H-6ZM-8 -41H8V-36H-8ZM-6.500 -36H6.500C6 -22 19 -18 19 -4V43C19 48 15 49 12 49H-12C-15 49 -19 48 -19 43V-4C-19 -18 -6 -22 -6.500 -36Z' },
    { turn: 24, cut: true, d: 'M-15 3H15V32H-15Z' },
    { turn: 24, line: 5, d: 'M-8 10L8 25M8 10L-8 25' },
    { turn: 24, cut: true, line: 1.6, fine: 60, d: 'M-14 -6C-13 -11 -8 -14 -6 -19M-13 38H13M-6 -38.500H6' },
  ],
];

const paths = new Map<string, Path2D>();
const path = (d: string): Path2D => { let p = paths.get(d); if (!p) paths.set(d, (p = new Path2D(d))); return p; };

/** Scratch space where a badge is cut out before it is laid on. */
let scratch: CanvasRenderingContext2D | undefined;

type Skull = typeof import('./skulls.ts').SKULL_PATHS[number];
let skulls: readonly Skull[] | undefined, coming: Promise<void> | undefined;
/** The owner's skulls are big, so they are only fetched once somebody flies one or opens the flag maker. */
export const badgeReady = (id: number): boolean => id < FLAG_SKULLS || skulls !== undefined;
export function fetchSkulls(): Promise<void> {
  return coming ??= import('./skulls.ts').then((m) => { skulls = m.SKULL_PATHS; }, (e) => { coming = undefined; throw e; });
}

/** Lays a skull on the scratch space. `body` is all of it filled in, grown by so much all round; otherwise only what is drawn. */
function laySkull(k: CanvasRenderingContext2D, s: Skull, real: number, body: boolean, grow: number): void {
  k.scale(0.1, 0.1);
  const all = path(`${s.rim ?? ''}${s.ink}`), whole = body && s.rim ? path(s.rim) : all;
  if (body && s.bone) k.fill(path(s.bone));
  k.fill(whole, 'evenodd');
  // As with the other badges, a very small one is drawn a little bolder.
  const line = grow > 0 ? grow : real < 30 ? 1.5 : 0;
  if (line) { k.lineWidth = line * 10; k.stroke(whole); }
}

/**
 * Draws a badge `size` pixels across, its middle at x, y. `edge` is a thin line round it, for cloth it would be lost on,
 * and `width` that line's width as a share of the badge.
 * `pale` says the ink is lighter than what it lies on. A skull drawn in line is then turned about, so its bone is still the light part.
 */
export function drawBadge(g: CanvasRenderingContext2D, id: number, x: number, y: number, size: number, ink: string, edge?: string, width = 0.05, pale = false): void {
  const marks = DRAWINGS[id] ?? [], skull = id < FLAG_SKULLS ? undefined : skulls?.[id - FLAG_SKULLS];
  if (!marks.length && !skull) return;
  // Badges are only ever drawn upright, so the drawing's own scale is all that matters for how sharp to be.
  const m = g.getTransform(), scale = Math.hypot(m.a, m.b), real = size * scale, s = Math.ceil(real * 1.25) + 2;
  scratch ??= document.createElement('canvas').getContext('2d', { willReadFrequently: false })!;
  const c = scratch.canvas;
  if (c.width < s || c.height < s) c.width = c.height = s;
  const lay = (color: string, grow: number): void => {
    const k = scratch!;
    k.setTransform(1, 0, 0, 1, 0, 0); k.clearRect(0, 0, c.width, c.height);
    k.lineJoin = k.lineCap = 'round';
    for (const mark of marks) {
      if (real < (mark.fine ?? 0) || (grow > 0 && mark.cut)) continue;
      k.globalCompositeOperation = mark.cut ? 'destination-out' : 'source-over';
      k.fillStyle = k.strokeStyle = color;
      for (const way of mark.twice ? [1, -1] : [1]) {
        k.setTransform(real / 100, 0, 0, real / 100, s / 2, s / 2);
        k.scale(way, 1);
        if (mark.turn) k.rotate(mark.turn * DEG);
        const p = path(mark.d);
        if (mark.line) { k.lineWidth = mark.line + grow; k.stroke(p); }
        else { k.fill(p); if (grow > 0) { k.lineWidth = grow; k.stroke(p); } else if (mark.line === undefined && !mark.cut && real < 30) { k.lineWidth = 1.5; k.stroke(p); } }
      }
    }
    g.drawImage(c, 0, 0, s, s, x - s / 2 / scale, y - s / 2 / scale, s / scale, s / scale);
  };
  if (skull) {
    const line = skull.rim !== undefined, rim = Math.max(2.2, 100 / real), k = scratch;
    const put = (color: string, body: boolean, grow: number, cut: boolean): void => {
      k.setTransform(1, 0, 0, 1, 0, 0); k.globalCompositeOperation = 'source-over'; k.clearRect(0, 0, c.width, c.height);
      k.lineJoin = k.lineCap = 'round'; k.fillStyle = k.strokeStyle = color;
      const at = () => k.setTransform(real / 100, 0, 0, real / 100, s / 2, s / 2);
      at(); laySkull(k, skull, real, body, grow);
      if (cut) { k.globalCompositeOperation = 'destination-out'; at(); laySkull(k, skull, 100, false, 0); }
      g.drawImage(c, 0, 0, s, s, x - s / 2 / scale, y - s / 2 / scale, s / scale, s / scale);
    };
    if (edge) put(edge, true, width * 200 + (line && pale ? rim * 2 : 0), false);
    put(ink, line && pale, line && pale ? rim * 2 : 0, line && pale);
    return;
  }
  if (edge) lay(edge, width * 200);
  lay(ink, 0);
}
