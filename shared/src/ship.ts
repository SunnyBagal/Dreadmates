import { clamp, lerp } from './constants.ts';

export const STATION = { NONE: 0, HELM: 1, SAIL: 2, CAPSTAN: 3, /** One for each cannon, counting up. */ CANNON: 10, /** Knocked out for a few seconds. */ DOWN: 50, CLIMB_PORT: 100, CLIMB_STARBOARD: 101, CLIMB_MAST: 102, /** Straight up the outside of the hull, wherever you grabbed it. */ CLIMB_HULL: 103, /** On the end of a grapple's rope. */ ROPE: 104 } as const;
/** Where you stand to use something, and where the thing itself is. */
export interface Station { id: number; name: string; x: number; y: number; z: number; prop: { x: number; z: number }; hint: string }
/** A cannon fires where the barrel points. A mortar is told where the ball should land: it is kept for bigger ships. */
export interface CannonSpot { x: number; z: number; side: 1 | -1; kind?: 'cannon' | 'mortar' }
/**
 * Something solid. `top0`/`top1` are heights at z0 and z1, so stairs are just a sloped solid.
 * `bot` is its underside: things standing on deck do not get in the way of someone in the hold below.
 */
export interface Solid { x0: number; x1: number; z0: number; z1: number; top0: number; top1: number; bot: number }
/** Barrels on the open deck. Only for show: you walk straight through them. Below deck is kept clear for what the crew bring aboard. */
export interface Clutter { kind: 'barrel'; x: number; z: number; size: number; deck: number }
export interface Ladder { id: number; side: 1 | -1; x: number; z: number }

/** What a ship designer chooses. Everything else is worked out from it. */
interface Plan {
  name: string; level: number;
  stern: number; bow: number;
  /** Where the hull is widest, and how wide (half). */
  widest: number; beam: number; sternTaper: number;
  keel: number; deck: number; quarterdeck: number;
  /** Front edge of the raised quarterdeck. */
  quarterZ: number;
  forecastle: number; forecastleZ: number;
  rail: number;
  /** The rail climbs between these, so you cannot stroll overboard from the upper steps. */
  railSlope: { z0: number; z1: number };
  mast: { x: number; z: number; r: number; top: number };
  /** Height of the yard, how far the sail drops, and half the yard's length. */
  sail: { yard: number; drop: number; half: number };
  nest: { y: number; r: number; rail: number };
  /** A second mast before the first, on a ship with a raised bow. Its sail is set and swung with the great one, and nobody climbs it. */
  fore?: { z: number; r: number; top: number; yard: number; drop: number; half: number };
  stairs: { z0: number; z1: number; x: [number, number][] };
  /** Railings along the front of the quarterdeck. */
  frontRails: [number, number][];
  /** The space below deck, and the opening whose stairs lead down to it (low end at z0, high end at z1). */
  hold: { z0: number; z1: number; floor: number; open: { x: number; z0: number; z1: number } };
  /** The aft end of the hold, walled off at `z` with a doorway. It has more headroom under the raised quarterdeck. */
  cabin: { z: number; ceiling: number; door: number };
  helmZ: number; capstanZ: number; ladderZ: number;
  /** Size of cannons and other fittings against the brig's. */
  fit: number;
  cannonZ: number[];
  clutter: Clutter[];
  spawns: { x: number; z: number }[];
  /** How much more her sides stand than the brig's: a ball that would open a hole of size 1 there makes one this much smaller. */
  stout?: number;
  /** Top speed, how fast it gathers and loses way, braking (m/s²), turning (rad/s) when stopped and under way, and how soon it answers the wheel. */
  handling: { top: number; gather: number; coast: number; brake: number; slow: number; fast: number; answer: number };
  paint: { hull: number; band: number; inside: number; trim: number; cloth?: number };
}
export interface ShipDef extends Plan { stations: Station[]; cannons: CannonSpot[]; solids: Solid[]; ladders: Ladder[] }

/** Half width of the hull at deck level. */
export function hullHalfWidth(d: Plan, z: number): number {
  if (z <= d.stern || z >= d.bow) return 0;
  if (z > d.widest) {
    const t = (z - d.widest) / (d.bow - d.widest);
    return d.beam * Math.pow(1 - Math.pow(t, 2.5), 0.82);
  }
  const t = (d.widest - z) / (d.widest - d.stern);
  return d.beam * (1 - d.sternTaper * t * t);
}
export const deckHeight = (d: Plan, z: number): number =>
  z < d.quarterZ ? d.quarterdeck : z > d.forecastleZ ? d.forecastle : d.deck;
/** Top of the rail. */
export function railTop(d: Plan, z: number): number {
  const { z0, z1 } = d.railSlope;
  if (z > z0 && z < z1) return d.quarterdeck + d.rail + (d.deck - d.quarterdeck) * ((z - z0) / (z1 - z0));
  return deckHeight(d, z) + d.rail;
}
/** Bottom edge of the hull. It sweeps up into the stem at the bow. */
export const keelLine = (d: Plan, z: number): number =>
  d.keel + (d.deck + d.rail - d.keel) * Math.pow(clamp((z - d.widest) / (d.bow - d.widest), 0, 1), 6);
/** Fraction of full width at height fraction v (0 keel, 1 rail). */
export const hullProfile = (v: number): number => Math.pow(clamp(v, 0, 1), 0.28);
/** Which side of the mast its ladder is on: the right as you face the bow, a little aft so the sail never swings into it. */
export const MAST_LADDER = { x: -0.866, z: -0.5 } as const;
/** Where a climber's body is, on the mast ladder. */
export const mastLadder = (d: Plan): { x: number; z: number } => ({ x: d.mast.x + MAST_LADDER.x * (d.mast.r + 0.36), z: d.mast.z + MAST_LADDER.z * (d.mast.r + 0.36) });
/** Where the bailing bucket hangs: on the front of the mast, facing the hatch. This is the peg, and the top of its handle. */
export const bucketHook = (d: Plan): { x: number; y: number; z: number } => ({ x: d.mast.x + 0.05, y: d.deck + 1.35, z: d.mast.z + d.mast.r + 0.2 });
/** Underside of whatever is overhead below deck. */
export const holdCeiling = (d: Plan, z: number): number => (z < d.quarterZ ? d.cabin.ceiling : d.deck - 0.1);
/** Half width of the inside of the hold at a height. */
export const holdHalfWidth = (d: Plan, z: number, y: number): number => {
  const k = keelLine(d, z);
  return Math.max(0, hullHalfWidth(d, z) * hullProfile((y - k) / (railTop(d, z) - k)) - 0.14);
};
/** True over the opening in the deck. */
export const overOpening = (d: Plan, x: number, z: number, pad = 0): boolean =>
  Math.abs(x) < d.hold.open.x + pad && z > d.hold.open.z0 - pad && z < d.hold.open.z1 + pad;

/** Half width of the hull at any height, for cutting the sea out of the inside of the ship. */
export const hullSectionGLSL = (d: Plan): string => /* glsl */ `
float hullHalfWidth(float z) {
  if (z <= ${d.stern.toFixed(2)} || z >= ${d.bow.toFixed(2)}) return 0.0;
  if (z > ${d.widest.toFixed(2)}) {
    float t = (z - (${d.widest.toFixed(2)})) / ${(d.bow - d.widest).toFixed(2)};
    return ${d.beam.toFixed(3)} * pow(max(0.0, 1.0 - pow(t, 2.5)), 0.82);
  }
  float t = (${d.widest.toFixed(2)} - z) / ${(d.widest - d.stern).toFixed(2)};
  return ${d.beam.toFixed(3)} * (1.0 - ${d.sternTaper.toFixed(3)} * t * t);
}
float hullSection(float z, float y) {
  float t = clamp((z - (${d.widest.toFixed(2)})) / ${(d.bow - d.widest).toFixed(2)}, 0.0, 1.0);
  float k = ${d.keel.toFixed(2)} + ${(d.deck + d.rail - d.keel).toFixed(2)} * pow(t, 6.0);
  float top = mix(${(d.quarterdeck + d.rail).toFixed(2)}, ${(d.deck + d.rail).toFixed(2)}, clamp((z - (${d.railSlope.z0.toFixed(2)})) / ${(d.railSlope.z1 - d.railSlope.z0).toFixed(2)}, 0.0, 1.0));
  float v = clamp((y - k) / (top - k), 0.0, 1.0);
  return hullHalfWidth(z) * pow(v, 0.28);
}`;

const box = (x: number, z: number, w: number, l: number, top: number, bot: number): Solid =>
  ({ x0: x - w / 2, x1: x + w / 2, z0: z - l / 2, z1: z + l / 2, top0: top, top1: top, bot });

export interface Furniture { kind: 'bunk' | 'table'; x: number; z: number; w: number; l: number; h: number }
export function cabinFurniture(d: Plan): Furniture[] {
  const y = d.hold.floor + 0.4, z = d.hold.z0 + 0.5, bz = lerp(d.hold.z0, d.cabin.z, 0.56);
  return [
    { kind: 'table', x: 0, z, w: 1.5, l: 0.72, h: 0.78 },
    { kind: 'bunk', x: holdHalfWidth(d, bz, y) - 0.4, z: bz, w: 0.8, l: 1.8, h: 0.55 },
  ];
}

function design(p: Plan): ShipDef {
  const { deck, quarterdeck, mast, hold, cabin, fit } = p, o = hold.open, foreY = deckHeight(p, p.capstanZ), up = mastLadder(p);
  const stations: Station[] = [
    { id: STATION.HELM, name: 'Take the wheel', x: 0, y: quarterdeck, z: p.helmZ - 1.25, prop: { x: 0, z: p.helmZ }, hint: 'W  speed up     S  brake     A D  steer' },
    { id: STATION.SAIL, name: 'Work the sail', x: 0, y: deck, z: mast.z - mast.r - 1.1, prop: { x: 0, z: mast.z - mast.r - 0.36 }, hint: 'W S  more or less sail     A D  swing it to the wind' },
    { id: STATION.CAPSTAN, name: 'Work the anchor', x: 0, y: foreY, z: p.capstanZ - 1, prop: { x: 0, z: p.capstanZ }, hint: 'W  haul it up     S  let it go' },
    { id: STATION.CLIMB_MAST, name: "Climb to the crow's nest", x: up.x, y: deck, z: up.z, prop: { x: MAST_LADDER.x * mast.r, z: mast.z + MAST_LADDER.z * mast.r }, hint: 'W S  climb up and down' },
    { id: STATION.CLIMB_MAST, name: 'Climb down', x: up.x, y: p.nest.y, z: up.z, prop: { x: MAST_LADDER.x * mast.r, z: mast.z + MAST_LADDER.z * mast.r }, hint: 'W S  climb up and down' },
  ];
  // Run out: the carriage sits against the ship's side, so the muzzle clears the port.
  const cannons = p.cannonZ.flatMap((z) => ([1, -1] as const).map((side): CannonSpot => ({ x: side * (hullHalfWidth(p, z) - 0.24 - 0.62 * fit), z, side })));
  cannons.forEach((c, i) => stations.push({
    id: STATION.CANNON + i, name: 'Man the cannon', x: c.x - c.side * (0.62 * fit + 0.42), y: deck, z: c.z, prop: { x: c.x - c.side * 0.3, z: c.z },
    hint: c.kind === 'mortar' ? 'Mouse  place the ring     Click  fire' : 'Mouse  point the gun     Click  fire',
  }));
  const solids: Solid[] = [
    { x0: -9, x1: 9, z0: p.stern - 1, z1: p.quarterZ, top0: quarterdeck, top1: quarterdeck, bot: quarterdeck },
    ...p.stairs.x.map(([x0, x1]): Solid => ({ x0, x1, z0: p.stairs.z0, z1: p.stairs.z1, top0: quarterdeck, top1: deck, bot: deck })),
    ...p.frontRails.map(([x0, x1]): Solid => ({ x0, x1, z0: p.quarterZ, z1: p.quarterZ + 0.12, top0: quarterdeck + p.rail, top1: quarterdeck + p.rail, bot: deck })),
    // Stairs down to the hold, with a boarded side on each edge.
    { x0: -o.x, x1: o.x, z0: o.z0, z1: o.z1, top0: hold.floor, top1: deck, bot: -9 },
    ...[1, -1].map((s) => box(s * (o.x + 0.04), (o.z0 + o.z1) / 2, 0.08, o.z1 - o.z0, deck - 0.05, -9)),
    // The wheel's stand, and the compass on its post beside it.
    { x0: -1.01, x1: 0.45, z0: p.helmZ - 0.175, z1: p.helmZ + 0.175, top0: quarterdeck + 1.1, top1: quarterdeck + 1.1, bot: quarterdeck },
    box(0, mast.z - mast.r - 0.36, 0.7, 0.36, deck + 1.05, deck), // sail winch
    // Cabin wall either side of its door, then the captain's bunk and chart table against the walls.
    ...[1, -1].map((s) => { const w = hullHalfWidth(p, cabin.z) - cabin.door; return box(s * (cabin.door + w / 2), cabin.z, w, 0.1, deck - 0.05, -9); }),
    ...cabinFurniture(p).map((f) => box(f.x, f.z, f.w, f.l, hold.floor + f.h, hold.floor)),
    box(0, p.capstanZ, 0.9 * fit, 0.9 * fit, foreY + 1.1, deck),
    box(mast.x, mast.z, mast.r * 2, mast.r * 2, p.nest.y - 0.2, -9),
    box(mast.x, mast.z, 0.26, 0.26, 99, p.nest.y - 0.2),
    ...cannons.map((c) => box(c.x, c.z, 1.24 * fit, 0.8 * fit, deck + 0.85 * fit, deck)),
  ];
  if (p.fore) solids.push(box(0, p.fore.z, p.fore.r * 2, p.fore.r * 2, 99, deck));
  if (p.forecastleZ < p.bow) solids.push({ x0: -9, x1: 9, z0: p.forecastleZ, z1: p.bow + 1, top0: p.forecastle, top1: p.forecastle, bot: deck });
  const lx = hullHalfWidth(p, p.ladderZ) + 0.35;
  return {
    ...p, stations, cannons, solids,
    ladders: [{ id: STATION.CLIMB_PORT, side: 1, x: lx, z: p.ladderZ }, { id: STATION.CLIMB_STARBOARD, side: -1, x: -lx, z: p.ladderZ }],
  };
}

/**
 * The ships, each defined once. Local space: +z is the bow, +x is port, y = 0 is the resting waterline.
 * Hull mesh, decks, stations, colliders and the sea's hull cut-out are all generated from these.
 */
export const CUTTER = design({
  name: 'Cutter', level: 1,
  stern: -7, bow: 7.5, widest: -1, beam: 2.45, sternTaper: 0.2,
  keel: -1.6, deck: 1.5, quarterdeck: 2.3, quarterZ: -3.7, forecastle: 1.5, forecastleZ: 7.5,
  rail: 0.78, railSlope: { z0: -3.7, z1: -1.9 },
  mast: { x: 0, z: 0.2, r: 0.24, top: 12.9 }, sail: { yard: 9.7, drop: 5, half: 3.3 }, nest: { y: 10.5, r: 1.1, rail: 0.85 },
  stairs: { z0: -3.7, z1: -2.75, x: [[0.95, 1.95], [-1.95, -0.95]] }, frontRails: [[-0.95, 0.95]],
  hold: { z0: -6.5, z1: 4, floor: -0.45, open: { x: 0.55, z0: 1.5, z1: 3.5 } },
  cabin: { z: -2, ceiling: 2.2, door: 0.48 },
  helmZ: -4.7, capstanZ: 5.3, ladderZ: -0.65, fit: 0.72, cannonZ: [-1.6, 0.95],
  clutter: [
    { kind: 'barrel', x: -1.45, z: -6.1, size: 0.28, deck: 2.3 },
  ],
  spawns: [{ x: 0, z: -2.5 }, { x: -0.75, z: -1 }, { x: 0.75, z: -1.9 }, { x: -0.8, z: 0.8 }],
  handling: { top: 11.5, gather: 0.5, coast: 0.22, brake: 3.4, slow: 0.16, fast: 0.52, answer: 2 },
  paint: { hull: 0xb87843, band: 0x24566e, inside: 0xc49a68, trim: 0xe9d3a4 },
});

/** The first ship built, and the bigger of the two a crew may choose from the start. */
export const BRIG = design({
  name: 'Brig', level: 2,
  stern: -12, bow: 12.5, widest: -2, beam: 3.7, sternTaper: 0.24,
  keel: -2.1, deck: 2.2, quarterdeck: 4.2, quarterZ: -5.6, forecastle: 2.6, forecastleZ: 7,
  rail: 0.92, railSlope: { z0: -5.6, z1: -3.2 },
  mast: { x: 0, z: 1.4, r: 0.34, top: 20.6 }, sail: { yard: 16.4, drop: 8.6, half: 5.3 }, nest: { y: 17.3, r: 1.3, rail: 0.9 },
  stairs: { z0: -5.6, z1: -3.2, x: [[1.25, 2.45], [-2.45, -1.25]] }, frontRails: [[-1.25, 1.25]],
  hold: { z0: -11.4, z1: 6.6, floor: 0, open: { x: 0.65, z0: 3.3, z1: 5.6 } },
  cabin: { z: -4.4, ceiling: 2.6, door: 0.5 },
  helmZ: -7.7, capstanZ: 8.7, ladderZ: 0.4, fit: 1, cannonZ: [-1.9, 2.5],
  clutter: [
    { kind: 'barrel', x: 0.55, z: -5.05, size: 0.4, deck: 2.2 }, { kind: 'barrel', x: -0.42, z: -5.1, size: 0.4, deck: 2.2 },
    { kind: 'barrel', x: -1.8, z: 6.25, size: 0.42, deck: 2.2 },
  ],
  spawns: [{ x: 0.9, z: -1.6 }, { x: -0.9, z: -1.6 }, { x: 1.6, z: 0.7 }, { x: -1.5, z: 0.6 }],
  handling: { top: 11, gather: 0.3, coast: 0.15, brake: 2.3, slow: 0.1, fast: 0.36, answer: 1.4 },
  paint: { hull: 0xa9693a, band: 0x1f6f73, inside: 0x9a3a2c, trim: 0xe0a43a },
});

/** What gold is for: eight guns, two masts and thick oak. She answers late and turns wide, and no one pirate can work her. */
export const GALLEON = design({
  name: 'Galleon', level: 3,
  stern: -15.5, bow: 16.5, widest: -2.5, beam: 4.6, sternTaper: 0.24,
  keel: -2.5, deck: 2.5, quarterdeck: 4.3, quarterZ: -7.6, forecastle: 2.9, forecastleZ: 9.2,
  rail: 0.92, railSlope: { z0: -7.6, z1: -5.1 },
  mast: { x: 0, z: 1, r: 0.4, top: 24.6 }, sail: { yard: 19.8, drop: 10.4, half: 6.6 }, nest: { y: 20.7, r: 1.4, rail: 0.9 },
  fore: { z: 10.4, r: 0.28, top: 19.4, yard: 16.2, drop: 7.6, half: 4.7 },
  stairs: { z0: -7.6, z1: -5.1, x: [[2, 3.3], [-3.3, -2]] }, frontRails: [[-2, 2]],
  hold: { z0: -14.6, z1: 8.6, floor: 0, open: { x: 0.7, z0: 3.4, z1: 6.1 } },
  cabin: { z: -6, ceiling: 2.8, door: 0.52 },
  helmZ: -9.9, capstanZ: 12.8, ladderZ: 1.2, fit: 1.08, stout: 1.6, cannonZ: [-3.6, -0.4, 2.8, 6.2],
  clutter: [
    { kind: 'barrel', x: 0.6, z: -6.9, size: 0.42, deck: 2.5 }, { kind: 'barrel', x: -0.45, z: -6.95, size: 0.42, deck: 2.5 }, { kind: 'barrel', x: 0.1, z: -6.2, size: 0.36, deck: 2.5 },
    { kind: 'barrel', x: -2.2, z: 8.5, size: 0.44, deck: 2.5 },
  ],
  spawns: [{ x: 1, z: -2.2 }, { x: -1, z: -2.2 }, { x: 1.7, z: 0.6 }, { x: -1.6, z: 0.6 }],
  handling: { top: 10.4, gather: 0.24, coast: 0.12, brake: 1.9, slow: 0.08, fast: 0.29, answer: 1.1 },
  paint: { hull: 0x7c4428, band: 0x7d2230, inside: 0x8a5a34, trim: 0xe7b550 },
});

/** The enemy: the Cutter's hull in black and blood red. Nobody sails her but the server. */
export const RAIDER = design({
  ...CUTTER, name: 'Raider', level: 9,
  handling: { ...CUTTER.handling, top: 10.5, fast: 0.44 },
  paint: { hull: 0x3d3230, band: 0x8f1f1c, inside: 0x4a3a34, trim: 0x2a2220, cloth: 0x6d2a2c },
});

export const SHIPS: ShipDef[] = [CUTTER, BRIG, GALLEON];
/** Every crew may sail these from their first voyage. The others are bought. */
export const FREE = 2;
/** May a crew sail her? `bought` holds a bit for the level of each ship they have paid for. */
export const maySail = (bought: number, level: unknown): boolean => SHIPS.some((s) => s.level === level && (s.level <= FREE || (bought >> s.level & 1) === 1));
export const shipOfLevel = (level: number): ShipDef => SHIPS.find((s) => s.level === level) ?? CUTTER;
export const stationById = (d: ShipDef, id: number): Station | undefined => d.stations.find((s) => s.id === id);
export const solidTop = (s: Solid, z: number): number =>
  s.top0 + (s.top1 - s.top0) * clamp((z - s.z0) / (s.z1 - s.z0), 0, 1);
