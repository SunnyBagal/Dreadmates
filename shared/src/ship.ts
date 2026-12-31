import { clamp, lerp } from './constants.ts';

export const STATION = { NONE: 0, HELM: 1, SAIL: 2, CAPSTAN: 3, /** One for each cannon, counting up. */ CANNON: 10, /** Knocked out for a few seconds. */ DOWN: 50, CLIMB_PORT: 100, CLIMB_STARBOARD: 101, CLIMB_MAST: 102, /** Straight up the outside of the hull, wherever you grabbed it. */ CLIMB_HULL: 103, /** On the end of a grapple's rope. */ ROPE: 104 } as const;
/** Where you stand to use something, and where the thing itself is. */
export interface Station { id: number; name: string; x: number; y: number; z: number; prop: { x: number; z: number }; hint: string }
/**
 * A cannon fires where the barrel points. A mortar is told where the ball should land, and turns all the way round.
 * `y` is the deck the gun stands on, and `wall` how far out the ship's side is where its barrel goes through.
 */
export interface CannonSpot { x: number; y: number; z: number; side: 1 | -1; wall: number; kind?: 'cannon' | 'mortar' }
/**
 * Something solid. `top0`/`top1` are heights at z0 and z1, so stairs are just a sloped solid.
 * `bot` is its underside: things standing on deck do not get in the way of someone in the hold below.
 */
export interface Solid { x0: number; x1: number; z0: number; z1: number; top0: number; top1: number; bot: number }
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
  /** Her bowsprit: how far its tip is out before the bow, and how much higher than its foot on the rail. */
  sprit: { out: number; up: number };
  stairs: { z0: number; z1: number; x: [number, number][] };
  /** Railings along the front of the quarterdeck. */
  frontRails: [number, number][];
  /** The space below deck, and the opening whose stairs lead down to it (low end at z0, high end at z1). */
  hold: { z0: number; z1: number; floor: number; open: { x: number; z0: number; z1: number } };
  /** The aft end of the hold, walled off at `z` with a doorway. It has more headroom under the raised quarterdeck. */
  cabin: { z: number; ceiling: number; door: number };
  /** The room under the quarterdeck can be walked into from the main deck. Without it the step up is boarded shut. */
  house?: boolean;
  helmZ: number; /** Where along her right-hand bow the anchor hangs. Its lever is by the wheel: see `anchorLever`. */ anchorZ: number; ladderZ: number;
  /** Size of cannons and other fittings against the brig's. */
  fit: number;
  cannonZ: number[];
  /** Guns on the deck below, which look out through ports in the side of the hold. */
  lowerZ?: number[];
  /** A mortar in the middle of the quarterdeck, behind the wheel. */
  mortarZ?: number;
  spawns: { x: number; z: number }[];
  /** How much more her sides stand than the Cutter's: a ball that would open a hole of size 1 there makes one this much smaller. */
  stout: number;
  /** How much more water she takes than the Cutter before she goes down, and so how much slower she fills and is bailed. */
  roomy: number;
  /** How many holes can be open in her at once. Never more than HOLES. */
  holes: number;
  /** Top speed, how fast it gathers and loses way, braking (m/s²), turning (rad/s) when stopped and under way, and how soon it answers the wheel. */
  handling: { top: number; gather: number; coast: number; brake: number; slow: number; fast: number; answer: number };
  paint: { hull: number; band: number; inside: number; trim: number };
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
/** The lever that drops and raises the anchor: at the helmsman's left elbow, a little behind the wheel. */
export const anchorLever = (d: Plan): { x: number; z: number } => ({ x: 0.95, z: Math.max(d.helmZ - 1.7, d.stern + 0.6) });
/** Top of the rail. */
export function railTop(d: Plan, z: number): number {
  const { z0, z1 } = d.railSlope;
  if (z > z0 && z < z1) return d.quarterdeck + d.rail + (d.deck - d.quarterdeck) * ((z - z0) / (z1 - z0));
  return deckHeight(d, z) + d.rail;
}
/** How much higher the rail is drawn than its plain line: she sweeps up a little to the stern, and more to the stem. Whoever stands on it stands on what is drawn. */
export const railLift = (d: Plan, z: number): number => Math.pow(clamp((d.quarterZ - 1 - z) / (d.quarterZ - 1 - d.stern), 0, 1), 2) * 0.2 + Math.pow(clamp((z - d.bow * 0.56) / (d.bow * 0.44), 0, 1), 2) * 0.55 * d.fit;
/** The bowsprit: a spar from the top of her stem out over the sea. Its middle at `z`, and how thick it is there through half. */
export const spritRoot = (d: Plan): V2 => ({ y: railTop(d, d.bow) + railLift(d, d.bow - 0.1) + 0.02 * d.fit, z: d.bow - 0.05 * d.fit });
export const spritTip = (d: Plan): V2 => ({ y: railTop(d, d.bow) + 0.55 * d.fit + d.sprit.up, z: d.bow + d.sprit.out });
interface V2 { y: number; z: number }
export const spritThick = (d: Plan, z: number): number => lerp(0.2, 0.09, clamp((z - d.bow) / d.sprit.out, 0, 1)) * d.fit;
/** The height your feet are at on it, a little into the round of the wood. Without end either way, so ask `overSprit` first. */
export const spritTop = (d: Plan, z: number): number => { const a = spritRoot(d), b = spritTip(d); return lerp(a.y, b.y, (z - a.z) / (b.z - a.z)) + spritThick(d, z) * 0.94; };
/** Is this over the bowsprit, near enough to its middle to stand on it? */
export const overSprit = (d: Plan, x: number, z: number): boolean => z > d.bow - 0.45 && z < d.bow + d.sprit.out + 0.05 && Math.abs(x) < spritThick(d, z) + 0.3;
/** Is somebody out on the bowsprit, or in the air just over it? */
export const onSprit = (d: Plan, p: { x: number; y: number; z: number }): boolean => overSprit(d, p.x, p.z) && p.y > spritTop(d, p.z) - 0.3;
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

/** The captain's own room: under the quarterdeck of a ship with a house, and otherwise the aft end of the hold. */
export const captainsRoom = (d: Plan): { floor: number; z0: number; z1: number; ceiling: number } => d.house
  ? { floor: d.deck, z0: d.stern + 0.3, z1: d.quarterZ, ceiling: houseCeiling(d) }
  : { floor: d.hold.floor, z0: d.hold.z0, z1: d.cabin.z, ceiling: d.cabin.ceiling };
/** Underside of the quarterdeck, over the heads of those in the house. */
export const houseCeiling = (d: Plan): number => d.quarterdeck - 0.12;
/** Half width of the house's doorway. */
export const HOUSE_DOOR = 0.6;
/** Is this spot under the quarterdeck, in the house? */
export const inHouse = (d: Plan, y: number, z: number): boolean => !!d.house && z < d.quarterZ && y > d.deck - 0.4 && y < d.quarterdeck - 1;
/** Half width of the captain's room at a height. */
export const roomHalfWidth = (d: Plan, z: number, y: number): number => (d.house ? hullHalfWidth(d, z) - 0.2 : holdHalfWidth(d, z, y));
export interface Furniture { kind: 'bunk' | 'table'; x: number; z: number; w: number; l: number; h: number }
export function cabinFurniture(d: Plan): Furniture[] {
  const room = captainsRoom(d), y = room.floor + 0.4, z = room.z0 + (d.house ? 0.75 : 0.5), bz = lerp(room.z0, room.z1, 0.56);
  return [
    { kind: 'table', x: 0, z, w: 1.5, l: 0.72, h: 0.78 },
    { kind: 'bunk', x: roomHalfWidth(d, bz + (d.house ? -0.9 : 0), y) - 0.4, z: bz, w: 0.8, l: 1.8, h: 0.55 },
  ];
}

function design(p: Plan): ShipDef {
  const { deck, quarterdeck, mast, hold, cabin, fit } = p, o = hold.open, up = mastLadder(p), lever = anchorLever(p);
  const stations: Station[] = [
    { id: STATION.HELM, name: 'Take the wheel', x: 0, y: quarterdeck, z: p.helmZ - 1.25, prop: { x: 0, z: p.helmZ }, hint: 'W  speed up     S  brake     A D  steer' },
    { id: STATION.SAIL, name: 'Work the sail', x: 0, y: deck, z: mast.z - mast.r - 1.1, prop: { x: 0, z: mast.z - mast.r - 0.36 }, hint: 'W S  more or less sail     A D  swing it to the wind' },
    // One press lets it go or brings it up. Nobody has to stay at it.
    { id: STATION.CAPSTAN, name: 'Anchor', x: lever.x, y: quarterdeck, z: lever.z + 0.6, prop: lever, hint: '' },
    { id: STATION.CLIMB_MAST, name: "Climb to the crow's nest", x: up.x, y: deck, z: up.z, prop: { x: MAST_LADDER.x * mast.r, z: mast.z + MAST_LADDER.z * mast.r }, hint: 'W S  climb up and down' },
    { id: STATION.CLIMB_MAST, name: 'Climb down', x: up.x, y: p.nest.y, z: up.z, prop: { x: MAST_LADDER.x * mast.r, z: mast.z + MAST_LADDER.z * mast.r }, hint: 'W S  climb up and down' },
  ];
  // Run out: the carriage sits against the ship's side, so the muzzle clears the port.
  const row = (zs: number[], y: number, wallAt: (z: number) => number): CannonSpot[] => zs.flatMap((z) => ([1, -1] as const).map((side): CannonSpot => ({ x: side * (wallAt(z) - 0.24 - 0.62 * fit), y, z, side, wall: wallAt(z) })));
  const cannons = [...row(p.cannonZ, deck, (z) => hullHalfWidth(p, z)), ...row(p.lowerZ ?? [], hold.floor, (z) => holdHalfWidth(p, z, hold.floor + 0.68 * fit) + 0.26)];
  if (p.mortarZ !== undefined) cannons.push({ x: 0, y: quarterdeck, z: p.mortarZ, side: 1, wall: 0, kind: 'mortar' });
  cannons.forEach((c, i) => stations.push(c.kind === 'mortar'
    ? { id: STATION.CANNON + i, name: 'Man the mortar', x: 0, y: c.y, z: c.z + 1.15, prop: { x: 0, z: c.z + 0.4 }, hint: 'Mouse  place the ring     Click  fire' }
    : { id: STATION.CANNON + i, name: 'Man the cannon', x: c.x - c.side * (0.62 * fit + 0.42), y: c.y, z: c.z, prop: { x: c.x - c.side * 0.3, z: c.z }, hint: 'Mouse  point the gun     Click  fire' }));
  const solids: Solid[] = [
    // The step up to the quarterdeck: a wall right across, or one with a doorway in it.
    ...(p.house ? [1, -1].map((s): Solid => ({ x0: s > 0 ? HOUSE_DOOR : -9, x1: s > 0 ? 9 : -HOUSE_DOOR, z0: p.quarterZ - 0.14, z1: p.quarterZ, top0: quarterdeck, top1: quarterdeck, bot: deck }))
      : [{ x0: -9, x1: 9, z0: p.stern - 1, z1: p.quarterZ, top0: quarterdeck, top1: quarterdeck, bot: deck }]),
    ...p.stairs.x.map(([x0, x1]): Solid => ({ x0, x1, z0: p.stairs.z0, z1: p.stairs.z1, top0: quarterdeck, top1: deck, bot: deck })),
    ...p.frontRails.map(([x0, x1]): Solid => ({ x0, x1, z0: p.quarterZ, z1: p.quarterZ + 0.12, top0: quarterdeck + p.rail, top1: quarterdeck + p.rail, bot: p.house ? quarterdeck - 0.1 : deck })),
    // Stairs down to the hold, with a boarded side on each edge.
    { x0: -o.x, x1: o.x, z0: o.z0, z1: o.z1, top0: hold.floor, top1: deck, bot: -9 },
    ...[1, -1].map((s) => box(s * (o.x + 0.04), (o.z0 + o.z1) / 2, 0.08, o.z1 - o.z0, deck - 0.05, -9)),
    // The wheel's stand, and the compass on its post beside it.
    { x0: -1.01, x1: 0.45, z0: p.helmZ - 0.175, z1: p.helmZ + 0.175, top0: quarterdeck + 1.1, top1: quarterdeck + 1.1, bot: quarterdeck },
    box(0, mast.z - mast.r - 0.36, 0.7, 0.36, deck + 1.05, deck), // sail winch
    // Cabin wall either side of its door, then the captain's bunk and chart table against the walls.
    ...(p.house ? [] : [1, -1]).map((s) => { const w = hullHalfWidth(p, cabin.z) - cabin.door; return box(s * (cabin.door + w / 2), cabin.z, w, 0.1, deck - 0.05, -9); }),
    ...cabinFurniture(p).map((f) => box(f.x, f.z, f.w, f.l, captainsRoom(p).floor + f.h, captainsRoom(p).floor)),
    // The mast stops at the deck. Below, the hold is clear.
    box(mast.x, mast.z, mast.r * 2, mast.r * 2, p.nest.y - 0.2, deck),
    box(mast.x, mast.z, 0.26, 0.26, 99, p.nest.y - 0.2),
    ...cannons.map((c) => (c.kind === 'mortar' ? box(c.x, c.z, 1.1, 1.1, c.y + 0.9, c.y) : box(c.x, c.z, 1.24 * fit, 0.8 * fit, c.y + 0.85 * fit, c.y))),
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
export const SLOOP = design({
  name: 'Sloop', level: 4,
  stern: -5.3, bow: 5.8, widest: -0.6, beam: 2.25, sternTaper: 0.18,
  keel: -1.5, deck: 1.5, quarterdeck: 2.1, quarterZ: -2.6, forecastle: 1.5, forecastleZ: 5.8,
  rail: 0.74, railSlope: { z0: -2.6, z1: -1.5 },
  mast: { x: 0, z: 0.35, r: 0.2, top: 10.6 }, sail: { yard: 8, drop: 4.2, half: 2.6 }, nest: { y: 8.7, r: 1, rail: 0.85 },
  sprit: { out: 3.9, up: 1.15 }, stairs: { z0: -2.6, z1: -1.8, x: [[0.85, 1.95], [-1.95, -0.85]] }, frontRails: [[-0.85, 0.85]],
  hold: { z0: -4.8, z1: 3.9, floor: -0.5, open: { x: 0.45, z0: 1.65, z1: 3.3 } },
  cabin: { z: -1.4, ceiling: 1.95, door: 0.46 },
  helmZ: -3.45, anchorZ: 3.1, ladderZ: 0.35, fit: 0.66, stout: 0.8, roomy: 0.8, holes: 6, cannonZ: [-0.95],
  spawns: [{ x: 0, z: -1.4 }, { x: -0.7, z: 0.2 }, { x: 0.7, z: 0.2 }, { x: -0.8, z: 1.1 }],
  handling: { top: 12, gather: 0.6, coast: 0.25, brake: 3.8, slow: 0.2, fast: 0.6, answer: 2.4 },
  paint: { hull: 0x6e5238, band: 0x2b3f36, inside: 0x7a6047, trim: 0xa08348 },
});

export const CUTTER = design({
  name: 'Cutter', level: 1,
  stern: -7, bow: 7.5, widest: -1, beam: 2.45, sternTaper: 0.2,
  keel: -1.6, deck: 1.5, quarterdeck: 2.3, quarterZ: -3.7, forecastle: 1.5, forecastleZ: 7.5,
  rail: 0.78, railSlope: { z0: -3.7, z1: -1.9 },
  mast: { x: 0, z: 0.2, r: 0.24, top: 12.9 }, sail: { yard: 9.7, drop: 5, half: 3.3 }, nest: { y: 10.5, r: 1.1, rail: 0.85 },
  sprit: { out: 4.9, up: 1.4 }, stairs: { z0: -3.7, z1: -2.75, x: [[0.95, 2.12], [-2.12, -0.95]] }, frontRails: [[-0.95, 0.95]],
  hold: { z0: -6.5, z1: 4, floor: -0.45, open: { x: 0.55, z0: 1.5, z1: 3.5 } },
  cabin: { z: -2, ceiling: 2.2, door: 0.48 },
  helmZ: -4.7, anchorZ: 4.6, ladderZ: -0.65, fit: 0.72, stout: 1, roomy: 1, holes: 8, cannonZ: [-1.6, 0.95],
  spawns: [{ x: 0, z: -2.5 }, { x: -0.75, z: -1 }, { x: 0.75, z: -1.9 }, { x: -0.8, z: 0.8 }],
  handling: { top: 11.5, gather: 0.5, coast: 0.22, brake: 3.4, slow: 0.16, fast: 0.52, answer: 2 },
  paint: { hull: 0x553f2d, band: 0x223039, inside: 0x6d543d, trim: 0x9c7d42 },
});

/** Six guns, a room under the quarterdeck, and more timber and more hold than the Cutter. */
export const BRIG = design({
  name: 'Brig', level: 2,
  stern: -12, bow: 12.5, widest: -2, beam: 3.7, sternTaper: 0.24,
  keel: -2.1, deck: 2.2, quarterdeck: 4.5, quarterZ: -5.6, forecastle: 2.6, forecastleZ: 7,
  rail: 0.92, railSlope: { z0: -5.6, z1: -3.2 },
  mast: { x: 0, z: 1.4, r: 0.34, top: 20.6 }, sail: { yard: 16.4, drop: 8.6, half: 5.3 }, nest: { y: 17.3, r: 1.3, rail: 0.9 },
  fore: { z: 10, r: 0.25, top: 25.2, yard: 15.2, drop: 4.8, half: 3.4 }, sprit: { out: 7, up: 2.2 }, stairs: { z0: -5.6, z1: -3.2, x: [[1.25, 3.35], [-3.35, -1.25]] }, frontRails: [[-1.25, 1.25]],
  hold: { z0: -11.4, z1: 6.6, floor: 0, open: { x: 0.65, z0: 3.3, z1: 5.6 } },
  cabin: { z: -4.4, ceiling: 2.1, door: 0.5 }, house: true,
  helmZ: -7.7, anchorZ: 8.2, ladderZ: 0.05, fit: 1, stout: 1.35, roomy: 1.35, holes: 10, cannonZ: [-1.9, 2, 5.9],
  spawns: [{ x: 0.9, z: -1.6 }, { x: -0.9, z: -1.6 }, { x: 1.6, z: 0.7 }, { x: -1.5, z: 0.6 }],
  handling: { top: 11, gather: 0.3, coast: 0.15, brake: 2.3, slow: 0.1, fast: 0.36, answer: 1.4 },
  paint: { hull: 0x463428, band: 0x75592f, inside: 0x5d2f26, trim: 0xb08640 },
});

/** What gold is for: ten guns on two decks, a mortar behind the wheel, two masts and thick oak. She answers late and turns wide, and no one pirate can work her. */
export const GALLEON = design({
  name: 'Galleon', level: 3,
  stern: -15.5, bow: 16.5, widest: -2.5, beam: 4.6, sternTaper: 0.24,
  keel: -2.5, deck: 2.5, quarterdeck: 4.8, quarterZ: -7.6, forecastle: 2.9, forecastleZ: 9.2,
  rail: 0.92, railSlope: { z0: -7.6, z1: -5.1 },
  mast: { x: 0, z: 1, r: 0.4, top: 24.6 }, sail: { yard: 19.8, drop: 10.4, half: 6.6 }, nest: { y: 20.7, r: 1.4, rail: 0.9 },
  fore: { z: 10.4, r: 0.28, top: 19.4, yard: 16.2, drop: 7.6, half: 4.7 },
  sprit: { out: 8.6, up: 2.8 }, stairs: { z0: -7.6, z1: -5.1, x: [[2, 4.2], [-4.2, -2]] }, frontRails: [[-2, 2]],
  hold: { z0: -14.6, z1: 8.6, floor: 0, open: { x: 0.7, z0: 3.4, z1: 6.1 } },
  cabin: { z: -6, ceiling: 2.4, door: 0.52 }, house: true,
  helmZ: -9.9, anchorZ: 12, ladderZ: 7.4, fit: 1.08, stout: 1.8, roomy: 1.8, holes: 12, cannonZ: [-3.6, 0.7, 5], lowerZ: [-1.45, 2.85], mortarZ: -13.2,
  spawns: [{ x: 1, z: -2.2 }, { x: -1, z: -2.2 }, { x: 1.7, z: 0.6 }, { x: -1.6, z: 0.6 }],
  handling: { top: 10.4, gather: 0.24, coast: 0.12, brake: 1.9, slow: 0.08, fast: 0.29, answer: 1.1 },
  paint: { hull: 0x382a22, band: 0x501f20, inside: 0x5c4431, trim: 0xba9044 },
});

/** The enemy: the Cutter's hull in black and blood red. Nobody sails her but the server. */
export const RAIDER = design({
  ...CUTTER, name: 'Raider', level: 9, sprit: { out: 4.2, up: 1.7 },
  handling: { ...CUTTER.handling, top: 10.5, fast: 0.44 },
  paint: { hull: 0x2a2221, band: 0x7a1c18, inside: 0x40332d, trim: 0x3a2d28 },
});
/** Crates lashed down either side of her stairs, in the hold. They are nailed shut: what is worth having lies loose in `GOODS`. */
export const STORES: readonly { x: number; z: number; size: number; high: number }[] = [
  { x: 0.98, z: 1.95, size: 0.56, high: 0.56 }, { x: 0.95, z: 2.6, size: 0.5, high: 0.86 }, { x: -0.98, z: 2, size: 0.56, high: 0.84 }, { x: -0.93, z: 2.65, size: 0.5, high: 0.5 },
];
RAIDER.solids.push(...STORES.map((s) => box(s.x, s.z, s.size, s.size, RAIDER.hold.floor + s.high, RAIDER.hold.floor)));
/** Where her goods lie, along the sides of the hold below. The first is in the captain's own cabin, for the small chest. */
export const GOODS: readonly { x: number; z: number }[] = [
  { x: -0.85, z: -4.1 }, { x: 1.15, z: -1.3 }, { x: -1.15, z: -1.3 }, { x: 1.2, z: -0.5 }, { x: -1.2, z: -0.5 }, { x: 1.2, z: 0.4 }, { x: -1.2, z: 0.4 },
];

/** In the order of their `level`, which is only a number they are known by. */
export const SHIPS: ShipDef[] = [CUTTER, BRIG, GALLEON, SLOOP];
/** From the smallest to the greatest, as a crew is shown them. */
export const LINEUP: ShipDef[] = [SLOOP, CUTTER, BRIG, GALLEON];
/** Every crew may sail these from their first voyage. The others are bought. */
export const FREE: readonly number[] = [SLOOP.level, CUTTER.level, BRIG.level];
/** May a crew sail her? `bought` holds a bit for the level of each ship they have paid for. */
export const maySail = (bought: number, level: unknown): boolean => SHIPS.some((s) => s.level === level && (FREE.includes(s.level) || (bought >> s.level & 1) === 1));
export const shipOfLevel = (level: number): ShipDef => SHIPS.find((s) => s.level === level) ?? CUTTER;
export const stationById = (d: ShipDef, id: number): Station | undefined => d.stations.find((s) => s.id === id);
export const solidTop = (s: Solid, z: number): number =>
  s.top0 + (s.top1 - s.top0) * clamp((z - s.z0) / (s.z1 - s.z0), 0, 1);
