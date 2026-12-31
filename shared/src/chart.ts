import { WORLD_RADIUS, clamp } from './constants.ts';
import { ISLANDS, edgeAt, type Island } from './islands.ts';
import { ROCKS } from './sailing.ts';

/** The water on the sea chart: its middle, and metres from there to its edges. All islands and rocks lie well inside it. */
export const CHART = { x: -90, z: -285, wide: 990, tall: 770 } as const;
/** How close to a place on the open sea the helmsman takes her before he stops, and how far from a rock such a place is moved. */
export const PLACE = { near: 30, rock: 45, shore: 40, edge: 110 } as const;

/** The island a place on the chart belongs to: on it, or in the shallows round it. */
export const isleOn = (x: number, z: number, pad = 22): Island | undefined => ISLANDS.find((i) => Math.hypot(x - i.x, z - i.z) < edgeAt(i, x - i.x, z - i.z) + pad);

/** The nearest water to a place where a ship may lie: inside the world, and clear of rocks and shores. */
export function openWater(x: number, z: number, out: { x: number; z: number }): { x: number; z: number } {
  out.x = x; out.z = z;
  const clear = (o: { x: number; z: number }, r: number): void => {
    const dx = out.x - o.x, dz = out.z - o.z, far = Math.hypot(dx, dz);
    if (far >= r) return;
    const k = far > 0.01 ? r / far : 0;
    out.x = k ? o.x + dx * k : o.x + r; out.z = o.z + dz * k;
  };
  // Two rocks close together can push it back and forth, so more than once.
  for (let n = 0; n < 4; n++) {
    const k = Math.min(1, (WORLD_RADIUS - PLACE.edge) / Math.max(1, Math.hypot(out.x, out.z)));
    out.x *= k; out.z *= k;
    for (const r of ROCKS) clear(r, r.r + PLACE.rock);
    for (const i of ISLANDS) clear(i, i.r * 1.1 + PLACE.shore);
  }
  return out;
}

/** What a click on the chart says, or undefined if it is not a place at all. */
export function placeOf(m: unknown): { x: number; z: number } | undefined {
  const { x, z } = (m ?? {}) as { x?: unknown; z?: unknown };
  if (typeof x !== 'number' || typeof z !== 'number' || !Number.isFinite(x) || !Number.isFinite(z)) return undefined;
  return { x: clamp(x, -WORLD_RADIUS, WORLD_RADIUS), z: clamp(z, -WORLD_RADIUS, WORLD_RADIUS) };
}
