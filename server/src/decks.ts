import { STATION, deckHeight, grabsHull, hullHalfWidth, onSprit, worldToShip, type Pose, type ShipDef, type ShipState, type Vec3 } from '@dreadmates/shared';
import type { PlayerSchema } from './schema.ts';

/** A ship somebody can stand on, ours or hers. */
export interface Hull { frame: number; def: ShipDef; pose: Pose; sim: ShipState }

/** Hand someone's own speed over from one place to another. Leave a hull out for the world itself. */
export function carry(p: PlayerSchema, from: Hull | undefined, to: Hull | undefined): void {
  if (from) turn(p, from.sim, 1);
  if (to) turn(p, to.sim, -1);
}
function turn(p: PlayerSchema, sim: ShipState, way: 1 | -1): void {
  const sin = Math.sin(sim.heading), cos = Math.cos(sim.heading), v = sim.speed;
  if (way < 0) { p.vx -= sin * v; p.vz -= cos * v; }
  const { vx, vz } = p;
  p.vx = cos * vx + way * sin * vz; p.vz = -way * sin * vx + cos * vz;
  if (way > 0) { p.vx += sin * v; p.vz += cos * v; }
}
/** Past the rail, or let go of her side down where she is narrow. Out on her bowsprit is still aboard. */
export const overside = (d: ShipDef, p: { x: number; y: number; z: number }): boolean =>
  (Math.abs(p.x) > hullHalfWidth(d, p.z) + 0.15 || p.z < d.stern || p.z > d.bow || p.y < d.hold.floor - 0.4) && !onSprit(d, p);

const at: Vec3 = { x: 0, y: 0, z: 0 }, way = { vx: 0, vz: 0 };
/**
 * Someone in the air off one ship, at `w` in the world, comes down on the other: on her deck if they cleared the rail,
 * and hanging from her side if they only reached that. Nothing moves them: they go on from where they are.
 */
export function leap(p: PlayerSchema, from: Hull, to: Hull, w: Vec3): boolean {
  worldToShip(to.pose, w.x, w.y, w.z, at);
  const d = to.def, inside = at.z > d.stern + 0.2 && at.z < d.bow - 0.5 && Math.abs(at.x) < hullHalfWidth(d, at.z) - 0.05;
  if (inside && at.y >= deckHeight(d, at.z) - 0.6) {
    carry(p, from, to);
    settle(p, to);
    return true;
  }
  way.vx = p.vx; way.vz = p.vz;
  carry(p, from, to);
  if (p.vy <= 0 && grabsHull(d, at, p.vx, p.vz, false)) { settle(p, to); hang(p); return true; }
  p.vx = way.vx; p.vz = way.vz;
  return false;
}
/** Someone in the air over the water, at `l` in her space, comes down on her deck if they are over it and high enough. */
export function alight(p: PlayerSchema, to: Hull, l: Vec3): boolean {
  const d = to.def;
  if (l.z <= d.stern + 0.2 || l.z >= d.bow - 0.5 || Math.abs(l.x) >= hullHalfWidth(d, l.z) - 0.05 || l.y < deckHeight(d, l.z) - 0.6) return false;
  at.x = l.x; at.y = l.y; at.z = l.z;
  carry(p, undefined, to);
  settle(p, to);
  return true;
}
/** A swimmer, or someone wading, at `l` beside her, who is making for (`dx`, `dz`) in the world. */
export function takeHold(p: PlayerSchema, hull: Hull, l: Vec3, dx: number, dz: number, up: boolean): boolean {
  const sin = Math.sin(hull.sim.heading), cos = Math.cos(hull.sim.heading);
  if (!grabsHull(hull.def, l, cos * dx - sin * dz, sin * dx + cos * dz, up)) return false;
  at.x = l.x; at.y = l.y; at.z = l.z;
  settle(p, hull); hang(p);
  return true;
}
function settle(p: PlayerSchema, hull: Hull): void { p.frame = hull.frame; p.x = at.x; p.y = at.y; p.z = at.z; p.station = STATION.NONE; p.grounded = false; }
function hang(p: PlayerSchema): void { p.vx = p.vy = p.vz = 0; p.station = STATION.CLIMB_HULL; }
