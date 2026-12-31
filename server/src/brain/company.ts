import { FRAME, RAIDER, STATION, floorAt, landFloor, onFoe, onShip } from '@dreadmates/shared';
import type { PlayerSchema } from '../schema.ts';
import type { Brains } from './brains.ts';
import { JOB } from './kinds.ts';
import { flat, type Mind } from './mind.ts';
import { deckOf, shoreAt } from './way.ts';

/** Steps of the way somebody has come, how far apart they are kept, and how many. */
const STEP = 0.75, STEPS = 14;
/** The way each person has just walked, newest first: whoever follows does not swing about every time they look round, and can go in file where it is narrow. */
export class Trail {
  readonly x = new Float32Array(STEPS); readonly z = new Float32Array(STEPS);
  n = 0; private frame = -1;
  /** Which way they were last going. */
  dx = 0; dz = 1;
  mark(p: PlayerSchema): void {
    const far = this.n ? Math.hypot(p.x - this.x[0], p.z - this.z[0]) : 0;
    if (p.frame !== this.frame || far > 4) { this.frame = p.frame; this.n = 0; this.dx = Math.sin(p.yaw); this.dz = Math.cos(p.yaw); }
    else if (far < STEP) return;
    else { const k = far > 0 ? 1 / far : 0; this.dx = (p.x - this.x[0]) * k; this.dz = (p.z - this.z[0]) * k; }
    this.x.copyWithin(1, 0, STEPS - 1); this.z.copyWithin(1, 0, STEPS - 1);
    this.x[0] = p.x; this.z[0] = p.z; this.n = Math.min(STEPS, this.n + 1);
  }
}

/** Where each of those who follow somebody walks: metres behind them, and to the side. */
const PLACES = [[1.6, 1.2], [1.9, -1.3], [3.2, 0.1], [3.5, 2.1], [3.6, -2.1]] as const;
export const stand = { x: 0, z: 0 };
/** This mate's own place behind the one he follows. In the open they spread out. On a pier or a gangway they go in file, where that person has walked. */
export function place(b: Brains, m: Mind, p: PlayerSchema): typeof stand {
  let k = 0;
  for (const o of b.minds) if (o !== m && o.job?.id === JOB.FOLLOW && o.at === p.slot && o.p.slot < m.p.slot) k++;
  const t = b.trailOf(p), [back, side] = PLACES[Math.min(k, PLACES.length - 1)];
  stand.x = p.x - t.dx * back + t.dz * side; stand.z = p.z - t.dz * back - t.dx * side;
  const net = onShip(p.frame) ? deckOf(b.world.def) : onFoe(p.frame) ? deckOf(RAIDER) : p.frame === FRAME.LAND ? shoreAt(p.x, p.z) : undefined;
  if (net && net.near(stand.x, p.y, stand.z, 0.5) < 0 && t.n > 1) { const i = Math.min(t.n - 1, 2 + k * 2); stand.x = t.x[i]; stand.z = t.z[i]; }
  return stand;
}

/** Can they be gone to from the ship as she lies? From one at anchor close by, or a few strokes from one lying still. Nobody goes over the side of a ship at sea to swim after somebody. */
export function within(b: Brains, p: { frame: number; x: number; z: number }): boolean {
  if (p.frame !== FRAME.LAND && p.frame !== FRAME.WATER) return true;
  const { sim } = b.world, far = flat(p, sim);
  return sim.anchor > 0.6 ? far < (p.frame === FRAME.LAND ? 130 : 45) : p.frame === FRAME.WATER && sim.speed < 1 && far < 25;
}

/** Metres mates keep between one another. */
const ROOM = 1.2;
/** Nobody walks through a shipmate. The one behind hangs back, two who meet pass on the right, and one with nothing to do makes room. Whoever is at work stays where he is. */
export function apart(b: Brains, m: Mind): void {
  const { p, body } = m, idle = m.job?.id === JOB.FOLLOW || m.job?.id === JOB.IDLE;
  if (p.station !== STATION.NONE || p.frame === FRAME.WATER || m.job?.id === JOB.FIGHT) return;
  const wx = body.wishX, wz = body.wishZ, going = Math.hypot(wx, wz);
  if (going < 0.1 && !idle) return;
  let slow = 1, sx = 0, sz = 0;
  for (const o of b.folk) {
    if (o === p || !o.bot || o.frame !== p.frame || o.station !== STATION.NONE || Math.abs(o.y - p.y) > 1.2) continue;
    const far = flat(o, p);
    if (far >= ROOM) continue;
    // Standing in one another: each knows from his number which way to go.
    const first = p.slot < o.slot, a = p.slot * 2.4, dx = far > 0.05 ? (p.x - o.x) / far : Math.sin(a), dz = far > 0.05 ? (p.z - o.z) / far : Math.cos(a), push = 1 - far / ROOM;
    if (going < 0.1) { sx += dx * push; sz += dz * push; continue; }
    const along = (o.vx * wx + o.vz * wz) / going, ahead = -(dx * wx + dz * wz) / going;
    if (along > 0.8 && (ahead > 0.25 || (ahead > -0.25 && !first))) slow = Math.min(slow, 0.25 + 0.6 * far / ROOM);
    // The way round: to the right of somebody coming or standing there, and to his own side of somebody going along.
    const right = -(dx * wz - dz * wx) / going, to = along < 0.8 && Math.abs(right) < 0.5 ? 1 : Math.sign(right) || 1;
    sx += -wz / going * to * push * 0.9; sz += wx / going * to * push * 0.9;
  }
  // At the loot, or with his arms full, he keeps his line, or things go where they should not.
  if (p.load || (m.job && m.job.id >= JOB.HOOK && m.job.id <= JOB.SWIM)) sx = sz = 0;
  if (slow === 1 && !sx && !sz) return;
  // Not off the edge of anything.
  const n = Math.hypot(sx, sz);
  if (n > 0) {
    const x = p.x + sx / n * 0.7, z = p.z + sz / n * 0.7, y = onShip(p.frame) ? floorAt(b.world.def, x, z, p.y) : onFoe(p.frame) ? floorAt(RAIDER, x, z, p.y) : landFloor(x, z, p.y, p.y);
    if (y < p.y - 0.45) sx = sz = 0;
  }
  body.crowd(slow, sx, sz);
}
