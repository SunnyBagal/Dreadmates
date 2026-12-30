import { GUN, hullHalfWidth, liftFor, shipToWorld, wrapAngle, type Pose, type ShipDef, type Vec3 } from '@dreadmates/shared';

export interface Lay { traverse: number; lift: number; range: number }
/**
 * How to lay a cannon to hit something `rise` metres above the sea at x, z that moves at vx, vz.
 * The ball keeps our own way, so only the difference between the two ships has to be led.
 */
export function solve(d: ShipDef, pose: Pose, gun: number, speed: number, x: number, z: number, rise: number, vx: number, vz: number, out: Lay): Lay {
  const c = d.cannons[gun], p = shipToWorld(pose, c.side * hullHalfWidth(d, c.z), d.deck + 0.7 * d.fit, c.z, port);
  vx -= Math.sin(pose.heading) * speed; vz -= Math.cos(pose.heading) * speed;
  let dx = x - p.x, dz = z - p.z;
  for (let i = 0; i < 3; i++) { const time = Math.hypot(dx, dz) / GUN.speed; dx = x + vx * time - p.x; dz = z + vz * time - p.z; }
  out.range = Math.hypot(dx, dz);
  out.traverse = wrapAngle(Math.atan2(dx, dz) - pose.heading - c.side * Math.PI / 2);
  out.lift = liftFor(out.range, rise - p.y);
  return out;
}
const port: Vec3 = { x: 0, y: 0, z: 0 };
