import { clamp, rng, smoothstep, wrapAngle } from './constants.ts';
import { SHOP, shopWalls } from './shop.ts';
import { TIDE } from './tides.ts';

/**
 * The islands, each defined once. The ground you walk on, what you bump into, where ships may go, where the sea
 * lies calm and what is drawn all come from here. Heights are measured from the resting sea.
 */
export interface Box { x0: number; x1: number; z0: number; z1: number; top: number; bot: number }
/** Something round and upright: a trunk, a rock, a post. */
export interface Post { x: number; z: number; r: number; top: number }
export interface Prop { kind: string; x: number; z: number; yaw: number; size: number }
/** Somewhere a chest may be buried, and what the map says about it. */
export interface Site { x: number; z: number; clue: string }
/** Somewhere guarded: where its hoard lies, and who sleeps beside it (a kind from GUARD). All measured from the island's middle. */
export interface Lair { x: number; z: number; r: number; hoard: { x: number; z: number; yaw: number }; guards: { kind: number; x: number; z: number; yaw: number }[] }
export interface Pier { boxes: Box[]; posts: { x: number; z: number }[] }

/** What an island designer chooses, measured from its middle. */
interface Plan {
  id: number; name: string; x: number; z: number;
  /** Average distance from the middle to the waterline, and how that varies round the island: [bumps, depth, turn]. */
  r: number; wobble: [number, number, number][];
  hills: { x: number; z: number; r: number; h: number }[];
  /** Levelled ground for huts and digging. */
  flats: { x: number; z: number; r: number; h: number }[];
  /** Which side ships come to (+1 is west, -1 is east), and whether there is a pier. */
  side: 1 | -1; pier: boolean;
  props: Prop[]; sites: Site[];
  /** He keeps shop here. The building itself is in `shop.ts`. */
  trader?: { x: number; z: number; yaw: number };
  /** Where fruit can be picked up. */
  fruit: { x: number; z: number }[];
  palms: number; seed: number;
  /** Black rock and ash instead of sand and grass. */
  bleak?: boolean;
  lair?: Lair;
  /** A crater with fire in it, and what lies at its brink. See `volcano.ts`. */
  fire?: { x: number; z: number; prize: { x: number; z: number } };
  /** Sand that lies under water, and bare when the sea falls: a bar from one point to another, so wide and so high. Only on the tide island, which stands on a shelf. */
  shoals?: Shoal[];
  /** A cave in the rock: its walls, and last its roof. */
  cave?: Box[];
  /** Where its treasure may lie, if not just anywhere, and how much more of it there is than elsewhere. */
  stash?: { x: number; z: number }[]; bounty?: number;
}
export interface Shoal { x0: number; z0: number; x1: number; z1: number; r: number; top: number }
export interface Island extends Plan {
  /** Ships lie with their side to this line. `x` is where the quay, or the shallows, begin. */
  quay: { x: number; z: number; gap: number };
  piers: Pier; boxes: Box[]; posts: Post[];
  /** Buildings: their walls, and roofs to keep a camera under. `solids` is all that stops your feet. */
  walls: Box[]; roofs: Box[]; solids: Box[];
}

export const PIER = { top: 1.3, thick: 0.3, reach: 12, half: 1.4, head: 8 } as const;
const SEABED = -40;

/** How far from its middle the waterline is, that way. */
export const edgeAt = (i: Plan, dx: number, dz: number): number => {
  const g = Math.atan2(dx, dz);
  let e = 1;
  for (const [n, a, t] of i.wobble) e += a * Math.sin(n * g + t);
  return i.r * e;
};
/** How far inland a point is, in metres. Below zero is out at sea. */
export const inland = (i: Plan, x: number, z: number): number => edgeAt(i, x - i.x, z - i.z) - Math.hypot(x - i.x, z - i.z);

/** How the bottom drops away below a waterline. */
const fall = (s: number): number => (s > -4 ? s * 0.3 : s > -10 ? -1.2 + (s + 4) * 0.8 : Math.max(SEABED, -6 + (s + 10) * 0.55));
/** The same where the sea falls: a broad flat, just deep enough for any ship at high water. She lies on it at low. */
const SHELF = { deep: -3.4, from: -10, to: -17, slope: (3.4 - 1.2) / 6 } as const;
const shelf = (s: number): number => (s > -4 ? s * 0.3 : s > SHELF.from ? -1.2 + (s + 4) * SHELF.slope : s > SHELF.to ? SHELF.deep : Math.max(SEABED, SHELF.deep + (s - SHELF.to) * 0.64));
/** Metres from the middle of a sand bar to a point, both measured from the island's middle. */
export function offShoal(b: Shoal, x: number, z: number): number {
  const dx = b.x1 - b.x0, dz = b.z1 - b.z0, n = dx * dx + dz * dz, k = n ? clamp(((x - b.x0) * dx + (z - b.z0) * dz) / n, 0, 1) : 0;
  return Math.hypot(x - b.x0 - dx * k, z - b.z0 - dz * k);
}
/** They lie further out than the shore does, so past the shallows they drop away faster, to be down on the sea bed in time. */
function shoalsAt(all: Shoal[], x: number, z: number): number {
  let h = SEABED;
  for (const b of all) { const out = offShoal(b, x, z) - b.r; h = Math.max(h, b.top + (out > 10 ? -6 - (out - 10) * 1.05 : out > 0 ? fall(-out) : 0)); }
  return h > -6 ? h + Math.sin(x * 0.5) * Math.sin(z * 0.43) * 0.07 : h;
}

function heightOn(i: Plan, x: number, z: number): number {
  const s = inland(i, x, z), lx = x - i.x, lz = z - i.z;
  // Wade for four metres, then it drops away fast enough for a ship to lie close.
  if (i.shoals) { if (s < 0) return Math.max(shelf(s), shoalsAt(i.shoals, lx, lz)); }
  else if (s < 0) return fall(s);
  let h = Math.min(s, 8) * 0.14 + smoothstep(8, 20, s) * 1.5;
  h += Math.sin(lx * 0.23 + i.seed) * Math.sin(lz * 0.19 + i.seed * 2) * 0.28 * smoothstep(3, 12, s);
  for (const b of i.hills) {
    const t = Math.hypot(lx - b.x, lz - b.z) / b.r;
    if (t < 1) h += b.h * (1 - t * t) ** 2 * smoothstep(3, 15, s);
  }
  for (const f of i.flats) h += (f.h - h) * (1 - smoothstep(f.r, f.r + 7, Math.hypot(lx - f.x, lz - f.z)));
  return h;
}

const at = (kind: string, x: number, z: number, yaw = 0, size = 1): Prop => ({ kind, x, z, yaw, size });

/** What each kind of prop is to walk into: round posts, as [x, z, radius, height], before it is turned and sized. */
const CORNERS = (o: number, r: number, h: number): [number, number, number, number][] => [[o, o, r, h], [o, -o, r, h], [-o, o, r, h], [-o, -o, r, h]];
const SHAPES: Record<string, [number, number, number, number][]> = {
  'palm-detailed-bend': [[0, 0, 0.2, 3]], 'palm-detailed-straight': [[0, 0, 0.2, 3]],
  'rocks-sand-a': [[0.9, 0, 1.35, 2.6], [-1, 0, 1.45, 2.6]], 'rocks-sand-b': [[0, 0, 1.9, 3.4]], 'rocks-sand-c': [[0.2, 0, 1.5, 2.2]],
  'structure-roof': CORNERS(1.05, 0.2, 3), structure: CORNERS(1.05, 0.2, 2.2), 'structure-fence': [[0, 0, 1.4, 2.2]],
  'tower-watch': CORNERS(1.1, 0.25, 2.7), 'boat-row-small': [[0, 0, 0.95, 0.7]], 'boat-row-large': [[0, 0.5, 0.95, 0.7], [0, -0.5, 0.95, 0.7]],
  barrel: [[0, 0, 0.6, 1.2]], crate: [[0, 0, 0.58, 0.77]], 'crate-bottles': [[0, 0, 0.58, 0.8]], 'flag-high-pennant': [[0, 0, 0.15, 3.6]], 'flag-pirate-high': [[0, 0, 0.15, 3.6]],
  // Drawn in code for the black island, not from the kit.
  spire: [[0, 0, 1.2, 8]], 'dead-tree': [[0, 0, 0.28, 4]], stake: [[0, 0, 0.14, 2.4]], ribs: [[3.1, -2.6, 0.3, 4], [-3.1, -2.6, 0.3, 4], [3.3, 0, 0.32, 4], [-3.3, 0, 0.32, 4], [3.1, 2.6, 0.3, 4], [-3.1, 2.6, 0.3, 4]],
  belltower: [[0, 0, 2.3, 9]],
  'ship-wreck': [[0, 3, 1.5, 3], [0, 1, 2, 3], [0, -1.3, 2, 3], [0, -3.5, 1.9, 4]], fire: [[0, 0, 0.55, 0.5]],
};

function design(p: Plan): Island {
  // Find the waterline straight out from the middle, on the side ships come to.
  let e = 0;
  while (e < p.r * 2 && inland(p, p.x + p.side * e, p.z) > 0) e += 0.05;
  const { side } = p, edge = p.x + side * e, quayX = edge + side * (p.pier ? PIER.reach : 5.2);
  const piers: Pier = { boxes: [], posts: [] };
  if (p.pier) {
    const box = (xa: number, xb: number, z0: number, z1: number): Box => ({ x0: Math.min(xa, xb), x1: Math.max(xa, xb), z0: p.z + z0, z1: p.z + z1, top: PIER.top, bot: PIER.top - PIER.thick });
    piers.boxes.push(box(edge - side * 9.5, quayX - side * 3.2, -PIER.half, PIER.half), box(quayX - side * 3.4, quayX, -PIER.head, PIER.head));
    for (let k = -4; k < PIER.reach - 4; k += 3.4) for (const s of [1, -1]) piers.posts.push({ x: edge + side * k, z: p.z + s * (PIER.half - 0.05) });
    for (const z of [-7.8, -2.6, 2.6, 7.8]) for (const o of [0.15, 3.2]) piers.posts.push({ x: quayX - side * o, z: p.z + z });
  }
  const props = [...p.props], r = rng(p.seed);
  // Palms keep off the levelled ground, the dig sites and the way up from the landing.
  for (let n = 0, tries = 0; n < p.palms && tries < 900; tries++) {
    const g = r() * 6.283, far = p.r * (0.3 + r() * 0.66), x = Math.sin(g) * far, z = Math.cos(g) * far, s = inland(p, p.x + x, p.z + z);
    const near = (o: { x: number; z: number }, d: number) => Math.hypot(o.x - x, o.z - z) < d;
    if (s < 4.5 || (Math.abs(z) < 5 && x * p.side > 0) || p.flats.some((f) => near(f, f.r + 0.5)) || p.sites.some((f) => near(f, 4)) || p.fruit.some((f) => near(f, 1.5))) continue;
    if (props.some((o) => near(o, o.kind.startsWith('palm') ? 3 + r() * 2 : 5))) continue;
    props.push(at(r() < 0.55 ? 'palm-detailed-bend' : 'palm-detailed-straight', x, z, r() * 6.283, 1.6 + r() * 0.8));
    n++;
  }
  const posts: Post[] = [];
  for (const o of props) {
    const c = Math.cos(o.yaw), s = Math.sin(o.yaw), y = heightOn(p, p.x + o.x, p.z + o.z);
    for (const [px, pz, pr, h] of SHAPES[o.kind] ?? []) posts.push({ x: p.x + o.x + (px * c + pz * s) * o.size, z: p.z + o.z + (pz * c - px * s) * o.size, r: pr * o.size, top: y + h * o.size });
  }
  if (p.trader) posts.push({ x: p.x + p.trader.x, z: p.z + p.trader.z, r: 0.4, top: 6 });
  const shop = p.trader ? shopWalls(p.x, p.z, heightOn(p, p.x + (SHOP.x0 + SHOP.x1) / 2, p.z)) : undefined, rock = p.cave?.map((b) => ({ ...b, x0: p.x + b.x0, x1: p.x + b.x1, z0: p.z + b.z0, z1: p.z + b.z1 })) ?? [];
  const walls = shop?.walls ?? rock.slice(0, -1), roofs = shop?.roofs ?? rock.slice(-1);
  return { ...p, props, walls, roofs, solids: [...piers.boxes, ...walls, ...(shop ? [shop.bar] : roofs)], quay: { x: quayX, z: p.z, gap: p.pier ? 0.9 : 0.3 }, piers, boxes: piers.boxes, posts };
}

export const HOME = design({
  id: 0, name: 'Lantern Cove', x: -60, z: -400, r: 42, wobble: [[2, 0.09, 0.6], [3, 0.06, 2], [5, 0.03, 1]],
  hills: [{ x: 14, z: 10, r: 24, h: 8 }], flats: [{ x: -21, z: 0, r: 7, h: 1.9 }, { x: -12, z: -17, r: 5, h: 2.3 }],
  side: -1, pier: true, palms: 17, seed: 3, sites: [{ x: 18.5, z: 13.5, clue: 'behind the watchtower on the hill' }, { x: 21, z: -21.5, clue: 'by the grey rocks on the far beach' }, { x: -4.5, z: 29.5, clue: 'beside the lone rock at the north end' }], fruit: [{ x: -25, z: 4.5 }],
  props: [
    at('structure-roof', -12, -17, 0.3, 1.5), at('crate-bottles', -14.2, -13.6, 0.7), at('barrel', -10, -13.4, 0, 0.8), at('structure', -17, 8, -0.2, 1.4), at('crate', -20, 9.4, 0.4),
    at('boat-row-large', -31, 14, 0.9, 1.5), at('flag-high-pennant', -27.5, -3.6, 1.2, 1.5), at('tower-watch', 14, 10, 0.4, 1.7), at('barrel', -28, -7, 0, 0.75), at('barrel', -29, -8, 0, 0.7), at('fire', -20, -7.5, 0, 1),
    at('rocks-sand-a', 24, -26, 0.8, 1.3), at('rocks-sand-c', -8, 33, 0.3, 1.2),
  ],
});
export const TREASURE = design({
  id: 1, name: 'Gullbone Isle', x: -440, z: -160, r: 47, wobble: [[2, 0.07, 2.2], [3, 0.1, 0.4], [4, 0.05, 3]],
  hills: [{ x: -11, z: -6, r: 26, h: 11 }, { x: 14, z: 20, r: 13, h: 2.5 }], flats: [{ x: -11, z: -6, r: 3, h: 12.6 }, { x: 15, z: -26, r: 4, h: 2 }, { x: -22, z: 25, r: 3.5, h: 2.2 }],
  side: 1, pier: false, palms: 24, seed: 11, fruit: [{ x: 27, z: 9 }, { x: -30, z: -17 }],
  sites: [
    { x: 9.5, z: 33, clue: 'beside the old wreck' }, { x: -11, z: -6, clue: 'at the top of the hill' }, { x: -22, z: 25, clue: 'between the two tall rocks' },
    { x: 15, z: -26, clue: 'by the cold campfire' }, { x: -36, z: -1, clue: 'under the black flag on the far beach' },
  ],
  props: [
    at('ship-wreck', 0, 38, 1.9, 1.35), at('rocks-sand-b', -27.5, 26.5, 0.4, 1.4), at('rocks-sand-b', -18, 30.5, 2.2, 1.25), at('fire', 18, -28, 0, 1), at('structure', 11, -31, 0.5, 1.3), at('barrel', 20.5, -25, 0, 0.8), at('crate', 14, -30, 0.5),
    at('flag-pirate-high', -38.5, 1.2, 0.4, 1.5), at('rocks-sand-a', 34, -20, 1.2, 1.2), at('rocks-sand-c', 30, 22, 0.2, 1.4), at('rocks-sand-a', -30, -26, 2, 1.5), at('rocks-sand-c', -4.5, -15, 0.5, 1.1), at('boat-row-small', 36, 8, 2.2, 1.4),
  ],
});
export const TRADER = design({
  id: 2, name: 'Penny Cay', x: -560, z: -680, r: 38, wobble: [[2, 0.08, 1.4], [3, 0.05, 1], [5, 0.04, 2]],
  hills: [{ x: -14, z: 6, r: 20, h: 5.5 }], flats: [{ x: 13.5, z: 0, r: 9.5, h: 1.9 }, { x: 6, z: 15, r: 4.5, h: 2.2 }, { x: 5, z: -16, r: 4.5, h: 2.2 }],
  side: 1, pier: true, palms: 15, seed: 21, sites: [], fruit: [],
  trader: SHOP.trader,
  props: [
    at('crate-bottles', 11.3, -3.1, 0.15, 1), at('barrel', 10.5, 3, 0, 0.8), at('barrel', 11.45, 2.85, 1, 0.65), at('crate', 9.9, -3.6, 0.2, 1.1), at('structure', 6, 15, 0.2, 1.5), at('crate', 9.6, 13.4, 0.3), at('barrel', 9.4, 16, 0, 0.8),
    at('structure-fence', 5, -16, 1.2, 1.4), at('flag-high-pennant', 24, 3.4, 2, 1.7), at('boat-row-small', 27, 15, 0.7, 1.4), at('fire', 21, 6.8, 0, 1), at('rocks-sand-a', -25, -16, 0.3, 1.3), at('rocks-sand-c', 4, -30, 1.4, 1.2),
  ],
});
/** A crown of leaning rock round the hollow where the hoard lies, open only toward the landing. Tallest at the back, to be seen from the sea. */
const crown = (x: number, z: number, r: number, n: number): Prop[] => Array.from({ length: n }, (_, k) => {
  const g = -Math.PI / 2 + 0.42 + (k / (n - 1)) * (2 * Math.PI - 0.84), out = r + Math.sin(k * 2.4) * 0.9, back = (1 + Math.sin(g)) / 2;
  return at('spire', x + Math.sin(g) * out, z + Math.cos(g) * out, g + Math.PI + Math.sin(k * 1.7) * 0.35, 1.05 + back * 1 + (k % 3 === 1 ? 0.55 : 0) + Math.sin(k * 3.1) * 0.15);
});
/** Black, bare and off every route: nobody passes it by accident. What sleeps on it is in `guards.ts`. */
export const LAIR = design({
  id: 3, name: 'Widowmaw', x: -120, z: -860, r: 45, wobble: [[2, 0.05, 4.4], [3, 0.08, 0.25], [5, 0.04, 2.8], [7, 0.02, 0.6]],
  hills: [{ x: 32, z: 4, r: 20, h: 6 }, { x: 14, z: -29, r: 18, h: 4 }, { x: 10, z: 29, r: 18, h: 4.5 }], flats: [{ x: 10, z: 0, r: 13.5, h: 2.6 }],
  side: -1, pier: false, palms: 0, seed: 37, sites: [], fruit: [], bleak: true,
  lair: { x: 10, z: 0, r: 15, hoard: { x: 20.5, z: 0.5, yaw: -Math.PI / 2 }, guards: [
    { kind: 1, x: 16.5, z: -1.2, yaw: -1.4 }, { kind: 0, x: 1.5, z: 6.5, yaw: -1.9 }, { kind: 0, x: 3.5, z: -7.5, yaw: -1.1 },
  ] },
  props: [
    ...crown(10, 0, 16.6, 15),
    at('ribs', -16, 0.2, Math.PI / 2, 1.05), at('ribs', -24.5, -0.5, Math.PI / 2 + 0.12, 0.85), at('ship-wreck', -20, 29, 2.3, 1.3),
    at('stake', -33, 3.6, -1.3, 1.1), at('stake', -33.5, -3.8, -1.8, 1), at('stake', -9.5, 4.6, -1.5, 1.15), at('stake', -9.8, -4.4, -1.7, 1.05), at('stake', -30.5, 4.8, -1.1, 0.85),
    at('dead-tree', -20, -13, 0.5, 1.5), at('dead-tree', -13, 15, 2.2, 1.8), at('dead-tree', -27, 11, 4, 1.2), at('dead-tree', -3, -28, 1.1, 1.7), at('dead-tree', 4, 33, 5, 1.4), at('dead-tree', -29, -17, 3, 1.35), at('dead-tree', 24, -27, 2, 1.5),
    at('spire', -36, -13, 1.2, 0.8), at('spire', -31, 21, 2.4, 0.9), at('spire', -6, -38, 0.3, 1.1), at('spire', 37, 17, 4.2, 1.5), at('spire', 36, -15, 5.1, 1.7), at('spire', 40, 3, 4.7, 1.3), at('spire', 18, 38, 3.5, 1),
  ],
});
/** Low and green, with an old bell tower to be seen from the sea. When the water falls a bar of sand leads out to a wreck, and another to a cave. */
const CAVE = { x0: 48, x1: 56, z0: 1.2, z1: 6.8, thick: 2.2, bot: -3.4, top: 4.2, roof: 1.7 } as const;
export const TIDEWATER = design({
  id: 4, name: 'Tollwater', x: TIDE.x, z: TIDE.z, r: 36, wobble: [[2, 0.07, 4.5], [3, 0.06, 0.2], [5, 0.03, 2.9]],
  hills: [{ x: 7, z: -8, r: 25, h: 6.5 }], flats: [{ x: 7, z: -8, r: 4.5, h: 7.6 }, { x: -13, z: 11, r: 5, h: 2.1 }],
  side: -1, pier: false, palms: 10, seed: 53, fruit: [{ x: -18, z: -12 }], bounty: 2,
  sites: [{ x: 11.5, z: -5.5, clue: 'at the foot of the bell tower' }, { x: 1.5, z: 61, clue: 'by the drowned wreck, when the sea is out' }],
  shoals: [
    { x0: 4, z0: 32, x1: 7, z1: 60, r: 2.8, top: -1.7 }, { x0: 7, z0: 66, x1: 7, z1: 66, r: 11, top: -1.7 },
    { x0: 32, z0: 4, x1: 52, z1: 4, r: 3.2, top: -1.7 }, { x0: 51, z0: 4, x1: 53, z1: 4, r: 5, top: -1.7 },
  ],
  cave: [
    { x0: CAVE.x0, x1: CAVE.x1 + CAVE.thick, z0: CAVE.z0 - CAVE.thick, z1: CAVE.z0, bot: CAVE.bot, top: CAVE.top },
    { x0: CAVE.x0, x1: CAVE.x1 + CAVE.thick, z0: CAVE.z1, z1: CAVE.z1 + CAVE.thick, bot: CAVE.bot, top: CAVE.top },
    { x0: CAVE.x1, x1: CAVE.x1 + CAVE.thick, z0: CAVE.z0 - CAVE.thick, z1: CAVE.z1 + CAVE.thick, bot: CAVE.bot, top: CAVE.top },
    { x0: CAVE.x0, x1: CAVE.x1 + CAVE.thick, z0: CAVE.z0 - CAVE.thick, z1: CAVE.z1 + CAVE.thick, bot: CAVE.roof, top: CAVE.top },
  ],
  stash: [{ x: 0.5, z: 70 }, { x: 13.5, z: 60 }, { x: 15, z: 70 }, { x: 5.5, z: 46 }, { x: 54.3, z: 2.6 }, { x: 53.8, z: 5.5 }, { x: 42, z: 4 }, { x: -9, z: -21 }, { x: 22, z: 10 }, { x: 16, z: -20 }],
  props: [
    at('belltower', 7, -8, -Math.PI / 2, 1), at('ship-wreck', 7.5, 67.5, 1.1, 1.35), at('structure', -14, 13, 0.4, 1.4), at('barrel', -10.5, 14, 0, 0.8), at('crate', -11, 8.2, 0.5), at('fire', -16, 8, 0, 1),
    at('boat-row-large', -27, 13, 2.2, 1.5), at('rocks-sand-a', 27, -17, 0.9, 1.2), at('rocks-sand-c', -4, 29, 0.3, 1.1), at('rocks-sand-b', 24, 22, 1.7, 0.9),
  ],
});
/** A burning mountain, black at the foot and red at the top. Its treasure lies up the slopes, and the best of it at the very brink. */
export const CINDERHORN = design({
  id: 5, name: 'Cinderhorn', x: 430, z: -110, r: 48, wobble: [[2, 0.05, 4.1], [3, 0.07, 0.1], [5, 0.045, 2.9], [7, 0.02, 1.9]],
  hills: [{ x: 2, z: 0, r: 41, h: 14 }, { x: -20, z: 24, r: 14, h: 3 }], flats: [{ x: 2, z: 0, r: 5.5, h: 11.4 }],
  side: -1, pier: false, palms: 0, seed: 71, fruit: [], bleak: true, bounty: 1,
  fire: { x: 2, z: 0, prize: { x: 6.4, z: 0.6 } },
  sites: [{ x: -14.5, z: -25, clue: 'among the black rocks under the smoking hill' }, { x: 22, z: 31, clue: 'behind the smoking hill, by the ribs' }],
  stash: [{ x: -9, z: -8 }, { x: -7, z: 10 }, { x: 4, z: 17 }, { x: 17, z: 15 }, { x: 24, z: -5 }, { x: 14, z: -16 }, { x: -2, z: -18 }, { x: 30, z: 11 }, { x: -20, z: 9 }, { x: 25, z: -21 }],
  props: [
    at('spire', -24, -24, 0.9, 1), at('spire', -8, -35, 0.3, 1.25), at('spire', 24, -34, 5.6, 1.1), at('spire', 41, -12, 4.7, 1.35), at('spire', 38, 19, 4.2, 0.95), at('spire', 6, 39, 3.2, 1.2), at('spire', -26, 27, 2.3, 0.85),
    at('ribs', 27, 34, 2.5, 0.8), at('dead-tree', -30, 10, 0.4, 1.5), at('dead-tree', -22, -14, 2.6, 1.3), at('dead-tree', -17, 32, 4.4, 1.6), at('dead-tree', 32, -26, 1.7, 1.4),
    at('rocks-sand-a', -36, 14, 0.8, 1.1), at('rocks-sand-c', 16, 41, 1.1, 1.2), at('boat-row-small', -38, -13, 2.1, 1.3), at('fire', -34, -8, 0, 1),
  ],
});
export const ISLANDS: Island[] = [HOME, TREASURE, TRADER, LAIR, TIDEWATER, CINDERHORN];
/** The outer ends of the sand bars, for whoever steers by circles. */
export const SHOALS = ISLANDS.flatMap((i) => (i.shoals ?? []).map((b) => ({ x: i.x + b.x1, z: i.z + b.z1, r: b.r + 5 })));
export const HOARD_AT = { x: LAIR.x + LAIR.lair!.hoard.x, z: LAIR.z + LAIR.lair!.hoard.z, yaw: LAIR.lair!.hoard.yaw } as const;

/** The island a point is on or close to, if any. */
export function islandAt(x: number, z: number, pad = 45): Island | undefined {
  for (const i of ISLANDS) if (Math.abs(x - i.x) < i.r * 1.2 + pad && Math.abs(z - i.z) < i.r * 1.2 + pad) return i;
  return undefined;
}
/** Far enough out for an island's slope to have reached the floor of the open sea, so that it never ends in a cliff. */
const SLOPE = 76;
export function groundHeight(x: number, z: number): number { const i = islandAt(x, z, SLOPE); return i ? heightOn(i, x, z) : SEABED; }
/** The highest thing you could be standing on at a point, starting from height `y`. */
export function landFloor(x: number, z: number, y: number, reach = 0.7): number {
  const i = islandAt(x, z);
  if (!i) return SEABED;
  let f = heightOn(i, x, z);
  for (const b of i.solids) if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && b.top <= y + reach && b.top > f) f = b.top;
  return f;
}
/** What somebody walking would stand on at a point: the planks of a pier if there are any, and in a cave its floor, not its roof. */
export function standAt(x: number, z: number): number {
  const i = islandAt(x, z), covered = i?.cave && i.roofs.some((b) => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1);
  return covered ? groundHeight(x, z) : landFloor(x, z, 9, 9);
}
/** Is a point inside a wall, a shelf or a roof? For cameras, and for shots that should not pass through a building. */
export function walledAt(x: number, y: number, z: number, pad = 0): boolean {
  const i = islandAt(x, z);
  if (!i) return false;
  for (const set of [i.walls, i.roofs]) for (const b of set) if (x > b.x0 - pad && x < b.x1 + pad && z > b.z0 - pad && z < b.z1 + pad && y < b.top + pad && y > b.bot - pad) return true;
  return false;
}

/** Raiders keep out of these waters, and nobody meets them there. */
export const HAVEN = 40;
export const inHaven = (x: number, z: number): boolean => ISLANDS.some((i) => Math.hypot(x - i.x, z - i.z) < i.r + HAVEN);

/** Where a ship of this width lies beside an island. She may point either way along it. */
export const berthOf = (i: Island, beam: number): { x: number; z: number } => ({ x: i.quay.x + i.side * (beam + i.quay.gap), z: i.quay.z });

/** How nearly somebody must look at the island the task is on for it to be the one that is meant. */
const MEANT = 0.05;
/**
 * The island someone at a point is looking at, if any. `goal` is where the gold mark points: looked at straight, it is meant at any distance and past any
 * other. `at` is the island she is moored at, which hides none that lies behind it.
 */
export function islandInSight(x: number, z: number, yaw: number, goal?: Island, at?: Island): Island | undefined {
  const off = (i: Island): number => Math.abs(wrapAngle(Math.atan2(i.x - x, i.z - z) - yaw));
  if (goal && goal !== at && off(goal) < MEANT) return goal;
  let best: Island | undefined, near = 900;
  for (const i of ISLANDS) {
    const far = Math.hypot(i.x - x, i.z - z);
    if ((far < near || best === at) && far < 900 && !(i === at && best) && off(i) < Math.atan(i.r / Math.max(far, 1)) + 0.05) { near = far; best = i; }
  }
  return best;
}

/** The sea lies down in the lee of an island. 1 is open water. */
const LEE = { calm: 0.1, from: 30, to: 150 } as const;
export function shelter(x: number, z: number): number {
  let lee = 1;
  for (const i of ISLANDS) {
    const dx = x - i.x, dz = z - i.z, dd = dx * dx + dz * dz;
    if (dd >= (i.r + LEE.to) ** 2) continue;
    const d = Math.sqrt(dd);
    const k = clamp((d - i.r - LEE.from) / (LEE.to - LEE.from), 0, 1);
    lee = Math.min(lee, LEE.calm + (1 - LEE.calm) * k * k * (3 - 2 * k));
  }
  return lee;
}
/** The same shelter for the sea's shader. Input: px, pz. Output: lee. */
export const shelterGLSL = (): string => 'float lee = 1.0;\n' + ISLANDS.map((i) => `{ float ix = px - (${i.x.toFixed(1)}); float iz = pz - (${i.z.toFixed(1)}); float ik = min(1.0, max(0.0, (sqrt(ix * ix + iz * iz) - ${(i.r + LEE.from).toFixed(1)}) / ${(LEE.to - LEE.from).toFixed(1)})); lee = min(lee, ${LEE.calm.toFixed(2)} + ${(1 - LEE.calm).toFixed(2)} * ik * ik * (3.0 - 2.0 * ik)); }`).join('\n') + '\n';
/** Metres out from the nearest waterline, for foam on the beaches. Input: px, pz, uTide. Output: surf. */
export const surfGLSL = (): string => 'float surf = 99.0;\n' + ISLANDS.map((i) => `{ vec2 s = vec2(px - (${i.x.toFixed(1)}), pz - (${i.z.toFixed(1)})); float g = atan(s.x, s.y); float e = 1.0${i.wobble.map(([n, a, t]) => ` + ${a.toFixed(3)} * sin(${n.toFixed(1)} * g + ${t.toFixed(2)})`).join('')}; float o = length(s) - ${i.r.toFixed(1)} * e; ${i.shoals ? `o -= min(uTide, 1.2) / 0.3 + max(0.0, uTide - 1.2) / ${SHELF.slope.toFixed(4)}; ` : ''}if (abs(o) < abs(surf)) surf = o;${i.shoals ? shoalSurf(i.shoals) : ''} }`).join('\n');
/** Where the sand bars stand out of the water, foam runs round them too. */
const shoalSurf = (all: Shoal[]): string => ` if (length(s) < ${(TIDE.full + 10).toFixed(1)}) { ${all.map((b, n) => { const dx = b.x1 - b.x0, dz = b.z1 - b.z0, len = dx * dx + dz * dz; return `vec2 q${n} = s - vec2(${b.x0.toFixed(1)}, ${b.z0.toFixed(1)}); ${len ? `q${n} -= vec2(${dx.toFixed(1)}, ${dz.toFixed(1)}) * clamp(dot(q${n}, vec2(${dx.toFixed(1)}, ${dz.toFixed(1)})) / ${len.toFixed(1)}, 0.0, 1.0); ` : ''}surf = min(surf, length(q${n}) - ${b.r.toFixed(1)} + (${(-b.top).toFixed(2)} - uTide) / 0.3);`; }).join(' ')} }`;

/** Keep a ship out of the shallows and off the piers. She is three circles along her keel. Returns true if she touched. */
export function keepAfloat(d: { beam: number; bow: number; stern: number }, s: { x: number; z: number; heading: number }): boolean {
  // Seen from far enough out that her bow is never on a sand bar before she knows of it.
  const i = islandAt(s.x, s.z, 80);
  if (!i) return false;
  let touched = false;
  const sin = Math.sin(s.heading), cos = Math.cos(s.heading), half = (d.bow - d.stern) / 2;
  for (const k of [-0.65, 0, 0.65]) {
    const x = s.x + sin * half * k, z = s.z + cos * half * k, over = inland(i, x, z) + 5 + d.beam;
    if (over > 0) {
      const dx = x - i.x, dz = z - i.z, far = Math.hypot(dx, dz) || 1;
      s.x += (dx / far) * over; s.z += (dz / far) * over;
      touched = true;
    }
    // Sand bars are wide of the island, and she keeps off them whether the sea is in or out.
    for (const b of i.shoals ?? []) {
      const lx = x - i.x, lz = z - i.z, far = offShoal(b, lx, lz), by = b.r + 5 + d.beam - far;
      if (by <= 0 || far < 1e-6) continue;
      const e = 0.01, gx = (offShoal(b, lx + e, lz) - offShoal(b, lx - e, lz)) / (2 * e), gz = (offShoal(b, lx, lz + e) - offShoal(b, lx, lz - e)) / (2 * e);
      s.x += gx * by; s.z += gz * by;
      touched = true;
    }
    for (const b of i.boxes) {
      const px = x - clamp(x, b.x0, b.x1), pz = z - clamp(z, b.z0, b.z1), far = Math.hypot(px, pz), lim = d.beam + 0.3;
      if (far >= lim || far < 1e-6) continue;
      s.x += (px / far) * (lim - far); s.z += (pz / far) * (lim - far);
      touched = true;
    }
  }
  return touched;
}
