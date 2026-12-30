import type { Handy } from './loot.ts';
import { LOAD, stationInReach, type PlayerState } from './player.ts';
import { BAIL } from './combat.ts';
import { bucketHook, hullHalfWidth, type ShipDef } from './ship.ts';

/** How things stand for someone bailing: the water below, and whether there is a bucket on the hook. `thrown` is true for a moment after a throw, so a second tap of F does not man the gun beside you. */
export interface Bailing { flood: number; free: boolean; thrown?: boolean }
/** How near the hook must be, and how far a bucketful can be thrown to clear the side. */
const REACH = { hook: 1.8, throw: 3 } as const;
/** Less water than this will not fill a bucket. */
const DREGS = 0.02;

export const isBucket = (load: number): boolean => load === LOAD.BUCKET || load === LOAD.BUCKET_FULL;
/** Two buckets hang on the mast, one behind the other, so two can bail in half the time. */
export const BUCKETS = 2;
export function bucketsHung(crew: Iterable<{ load: number }>): number { let n = BUCKETS; for (const p of crew) if (isBucket(p.load)) n--; return Math.max(0, n); }
/** Is there one to be had? */
export const bucketFree = (crew: Iterable<{ load: number }>): boolean => bucketsHung(crew) > 0;
/** How many bucketfuls would empty her. */
export const throwsLeft = (flood: number, roomy = 1): number => (flood <= 0 ? 0 : Math.ceil(flood * roomy / BAIL.bucket - 1e-6));

/** Would a bucketful thrown this way from here go over the side? */
export function overSide(d: ShipDef, p: { x: number; y: number; z: number }, yaw: number): boolean {
  if (p.y < d.deck - 0.3) return false;
  const x = p.x + Math.sin(yaw) * REACH.throw, z = p.z + Math.cos(yaw) * REACH.throw;
  return z < d.stern || z > d.bow || Math.abs(x) > hullHalfWidth(d, z);
}

/** Facing the hook from the front of the mast. Its other sides have the ladder and the winch. */
function atHook(d: ShipDef, p: { x: number; y: number; z: number }, yaw: number): boolean {
  const h = bucketHook(d), dx = h.x - p.x, dz = h.z - p.z, far = Math.hypot(dx, dz);
  return far < REACH.hook && p.z > h.z && Math.abs(p.y - d.deck) < 0.5 && Math.sin(yaw) * dx + Math.cos(yaw) * dz > 0.5 * far;
}

/** What F does for someone with the bucket, or beside it. False if the bucket has no part in it. For `handy`, and only aboard. */
export function bucketAct(d: ShipDef, p: PlayerState, yaw: number, bail: Bailing, out: Handy): boolean {
  if (p.load === LOAD.BUCKET_FULL) { if (overSide(d, p, yaw)) out.act = 'throw'; return true; }
  if (p.load === LOAD.BUCKET) {
    const water = bail.flood > DREGS && bail.flood < 1;
    if (bail.thrown) return true;
    if (water && p.y < d.deck - 1) out.act = 'fill';
    else if (!water || atHook(d, p, yaw)) out.act = 'hang';
    // Any other work wants both hands. The bucket goes back on its hook by itself.
    else if ((out.station = stationInReach(d, p, yaw))) out.act = 'station';
    return true;
  }
  if (p.load || !bail.free || !p.grounded || !atHook(d, p, yaw)) return false;
  out.act = 'bucket';
  return true;
}
