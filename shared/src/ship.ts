import { clamp } from './constants.ts';

/**
 * The ship, defined once. Local space: +z is the bow, +x is port, y = 0 is the resting waterline.
 * The hull mesh, deck, stations, colliders and the sea's hull cut-out are all generated from this.
 */
export const SHIP = {
  stern: -12,
  bow: 12.5,
  /** Where the hull is widest, and how wide (half). */
  widest: -2,
  beam: 3.7,
  sternTaper: 0.24,
  keel: -2.1,
  deck: 2.2,
  quarterdeck: 4.2,
  /** Front edge of the raised quarterdeck. */
  quarterZ: -5.6,
  forecastle: 2.6,
  forecastleZ: 7,
  rail: 0.92,
  mast: { x: 0, z: 1.4, r: 0.34, top: 19 },
  stairs: { x0: 1.25, x1: 2.45, z0: -5.6, z1: -3.2 },
  hatch: { x: 0, z: 4.6, w: 2.1, l: 2.3, h: 0.22 },
  ladderZ: 0.4,
} as const;

/** Half width of the hull at deck level. */
export function hullHalfWidth(z: number): number {
  const s = SHIP;
  if (z <= s.stern || z >= s.bow) return 0;
  if (z > s.widest) {
    const t = (z - s.widest) / (s.bow - s.widest);
    return s.beam * Math.pow(1 - Math.pow(t, 2.5), 0.82);
  }
  const t = (s.widest - z) / (s.widest - s.stern);
  return s.beam * (1 - s.sternTaper * t * t);
}
export const hullHalfWidthGLSL = /* glsl */ `
float hullHalfWidth(float z) {
  if (z <= ${SHIP.stern.toFixed(1)} || z >= ${SHIP.bow.toFixed(1)}) return 0.0;
  if (z > ${SHIP.widest.toFixed(1)}) {
    float t = (z - (${SHIP.widest.toFixed(1)})) / ${(SHIP.bow - SHIP.widest).toFixed(2)};
    return ${SHIP.beam.toFixed(3)} * pow(max(0.0, 1.0 - pow(t, 2.5)), 0.82);
  }
  float t = (${SHIP.widest.toFixed(1)} - z) / ${(SHIP.widest - SHIP.stern).toFixed(2)};
  return ${SHIP.beam.toFixed(3)} * (1.0 - ${SHIP.sternTaper.toFixed(3)} * t * t);
}`;

export const deckHeight = (z: number): number =>
  z < SHIP.quarterZ ? SHIP.quarterdeck : z > SHIP.forecastleZ ? SHIP.forecastle : SHIP.deck;
/** Top of the rail. It climbs beside the stairs, so you cannot stroll overboard from the upper steps. */
export function railTop(z: number): number {
  const { z0, z1 } = SHIP.stairs;
  if (z > z0 && z < z1) return SHIP.quarterdeck + SHIP.rail + (SHIP.deck - SHIP.quarterdeck) * ((z - z0) / (z1 - z0));
  return deckHeight(z) + SHIP.rail;
}

/** Bottom edge of the hull. It sweeps up into the stem at the bow. */
export const keelLine = (z: number): number => {
  const t = clamp((z - SHIP.widest) / (SHIP.bow - SHIP.widest), 0, 1);
  return SHIP.keel + (SHIP.deck + 0.9 - SHIP.keel) * Math.pow(t, 6);
};
/** Fraction of full width at height fraction v (0 keel, 1 rail). */
export const hullProfile = (v: number): number => Math.pow(clamp(v, 0, 1), 0.28);
/** Half width of the hull at any height, for cutting the sea out of the inside of the ship. */
export const hullSectionGLSL = /* glsl */ `
float hullSection(float z, float y) {
  float t = clamp((z - (${SHIP.widest.toFixed(1)})) / ${(SHIP.bow - SHIP.widest).toFixed(2)}, 0.0, 1.0);
  float k = ${SHIP.keel.toFixed(2)} + ${(SHIP.deck + 0.9 - SHIP.keel).toFixed(2)} * pow(t, 6.0);
  float v = clamp((y - k) / (${(SHIP.deck + SHIP.rail).toFixed(2)} - k), 0.0, 1.0);
  return hullHalfWidth(z) * pow(v, 0.28);
}`;

export const STATION = { NONE: 0, HELM: 1, SAIL: 2, CAPSTAN: 3, CLIMB_PORT: 100, CLIMB_STARBOARD: 101 } as const;
export interface Station { id: number; name: string; x: number; y: number; z: number; prop: { x: number; z: number }; hint: string }
/** Where you stand to use something, and where the thing itself is. */
export const STATIONS: Station[] = [
  { id: STATION.HELM, name: 'Take the wheel', x: 0, y: SHIP.quarterdeck, z: -8.95, prop: { x: 0, z: -7.7 }, hint: 'A D  turn the wheel' },
  { id: STATION.SAIL, name: 'Work the sail', x: 0, y: SHIP.deck, z: 0, prop: { x: 0, z: 0.75 }, hint: 'W S  more or less sail     A D  swing it to the wind' },
  { id: STATION.CAPSTAN, name: 'Work the anchor', x: 0, y: SHIP.forecastle, z: 7.7, prop: { x: 0, z: 8.7 }, hint: 'W  haul it up     S  let it go' },
];
export const stationById = (id: number): Station | undefined => STATIONS.find((s) => s.id === id);

export interface CannonSpot { x: number; z: number; side: 1 | -1 }
export const CANNONS: CannonSpot[] = [
  { x: 2.35, z: 2.6, side: 1 }, { x: -2.35, z: 2.6, side: -1 },
  { x: 2.45, z: -1.9, side: 1 }, { x: -2.45, z: -1.9, side: -1 },
];

/** Solid things on deck. `top0`/`top1` are heights at z0 and z1, so stairs are just a sloped solid. */
export interface Solid { x0: number; x1: number; z0: number; z1: number; top0: number; top1: number }
const box = (x: number, z: number, w: number, l: number, top: number): Solid =>
  ({ x0: x - w / 2, x1: x + w / 2, z0: z - l / 2, z1: z + l / 2, top0: top, top1: top });

export interface Clutter { kind: 'barrel' | 'crate'; x: number; z: number; size: number; deck: number }
export const CLUTTER: Clutter[] = [
  { kind: 'barrel', x: 0.55, z: -5.05, size: 0.4, deck: SHIP.deck },
  { kind: 'barrel', x: -0.42, z: -5.1, size: 0.4, deck: SHIP.deck },
  { kind: 'crate', x: 1.75, z: 6.2, size: 0.8, deck: SHIP.deck },
  { kind: 'barrel', x: -1.8, z: 6.25, size: 0.42, deck: SHIP.deck },
  { kind: 'crate', x: 1.9, z: -10.9, size: 0.7, deck: SHIP.quarterdeck },
];

const st = SHIP.stairs;
export const SOLIDS: Solid[] = [
  { x0: -9, x1: 9, z0: SHIP.stern - 1, z1: SHIP.quarterZ, top0: SHIP.quarterdeck, top1: SHIP.quarterdeck },
  { x0: -9, x1: 9, z0: SHIP.forecastleZ, z1: SHIP.bow + 1, top0: SHIP.forecastle, top1: SHIP.forecastle },
  { x0: st.x0, x1: st.x1, z0: st.z0, z1: st.z1, top0: SHIP.quarterdeck, top1: SHIP.deck },
  { x0: -st.x1, x1: -st.x0, z0: st.z0, z1: st.z1, top0: SHIP.quarterdeck, top1: SHIP.deck },
  // Railing along the front of the quarterdeck, between the stairs.
  { x0: -st.x0, x1: st.x0, z0: SHIP.quarterZ, z1: SHIP.quarterZ + 0.12, top0: SHIP.quarterdeck + SHIP.rail, top1: SHIP.quarterdeck + SHIP.rail },
  box(SHIP.hatch.x, SHIP.hatch.z, SHIP.hatch.w, SHIP.hatch.l, SHIP.deck + SHIP.hatch.h),
  box(0, -7.7, 0.9, 0.35, SHIP.quarterdeck + 1.1), // wheel
  box(0, 8.7, 0.9, 0.9, SHIP.forecastle + 1.1), // capstan
  box(SHIP.mast.x, SHIP.mast.z, SHIP.mast.r * 2, SHIP.mast.r * 2, 99),
  ...CANNONS.map((c) => box(c.x, c.z, 1.5, 0.8, SHIP.deck + 0.85)),
  ...CLUTTER.map((c) => box(c.x, c.z, c.size * (c.kind === 'crate' ? 1 : 1.7), c.size * (c.kind === 'crate' ? 1 : 1.7), c.deck + c.size * (c.kind === 'crate' ? 1 : 2.4))),
];
export const solidTop = (s: Solid, z: number): number =>
  s.top0 + (s.top1 - s.top0) * clamp((z - s.z0) / (s.z1 - s.z0), 0, 1);

/** Ladders on both sides. Stand point is in the water beside the hull. */
export const LADDERS = [
  { id: STATION.CLIMB_PORT, side: 1, x: hullHalfWidth(SHIP.ladderZ) + 0.35, z: SHIP.ladderZ },
  { id: STATION.CLIMB_STARBOARD, side: -1, x: -hullHalfWidth(SHIP.ladderZ) - 0.35, z: SHIP.ladderZ },
];

/** Where the crew appear, by join order. */
export const SPAWNS = [
  { x: 0.9, z: -1.6 }, { x: -0.9, z: -1.6 }, { x: 1.5, z: 0.6 }, { x: -1.5, z: 0.6 },
];
