import { LAIR, hidden, landFloor, walledAt, type Vec3 } from '@dreadmates/shared';

/** Something big standing about, as an upright post: its middle, its feet, how wide and how tall. */
export interface Hulk { x: number; y: number; z: number; r: number; tall: number }
/** How far off and how high the view stands from whoever lies there, best first, and how many ways round it looks. */
const STANDS = [[4.6, 2.5], [3.4, 3.2], [2.2, 4]] as const, WAYS = 16;
/** The least room between the eye and any hulk, in metres: the claws reach well past the body. */
export const CLEAR = 1.3;

/** How badly a hulk, or a rock, spoils the view between two points: 5 when it stands between, a little when it only covers the body itself. */
function blocked(ax: number, ay: number, az: number, b: Vec3, hulks: readonly Hulk[], cover: number): number {
  if (hidden(ax, az, b.x, b.z, -0.2)) return 5;
  let over = 0;
  for (let k = 0; k <= 8; k++) {
    const q = k / 8, x = ax + (b.x - ax) * q, y = ay + (b.y - ay) * q, z = az + (b.z - az) * q;
    // Near the body a claw over it is no great matter: that is what it looks like to be felled by one. But the open side is better, when we may choose.
    if (q < 1) for (const h of hulks) if (Math.hypot(x - h.x, z - h.z) < h.r + 0.2 && y > h.y - 0.3 && y < h.y + h.tall) { if (q < 0.75) return 5; over = cover; }
    if (walledAt(x, y, z, 0.25)) return 5;
  }
  return over;
}

/**
 * Where to look from while we lie knocked out ashore: from outside, over whatever stands on us, with the body and what felled it in the picture.
 * It keeps to the way round it has (`turn`) while that will do, so the view does not hop about. The `first` time it is free to choose the open side. Gives the new way round.
 */
export function lookOn(body: Vec3, hulks: readonly Hulk[], turn: number, out: Vec3, first = false): number {
  let best = -Infinity, way = turn; out.x = body.x; out.y = body.y + 4.5; out.z = body.z;
  for (let s = 0; s < STANDS.length; s++) for (let i = 0; i < WAYS; i++) {
    const [far, high] = STANDS[s], a = turn + i / WAYS * Math.PI * 2, x = body.x + Math.sin(a) * far, z = body.z + Math.cos(a) * far, y = Math.max(body.y + high, landFloor(x, z, body.y + 9, 9) + 0.8);
    if (y > body.y + 5.5 || walledAt(x, y, z, 0.35)) continue;
    let room = 6;
    for (const o of LAIR.posts) if (Math.hypot(x - o.x, z - o.z) < o.r + 0.6) room = -1;
    for (const h of hulks) room = Math.min(room, Math.hypot(x - h.x, z - h.z) - h.r);
    if (room < CLEAR) continue;
    const score = Math.min(room, 3) - s * 1.5 - (i ? 0.7 + Math.min(i, WAYS - i) * 0.05 : 0) - blocked(x, y, z, body, hulks, first ? 1.5 : 0);
    if (score > best) { best = score; way = a; out.x = x; out.y = y; out.z = z; }
  }
  return way;
}

/** The last word: never inside one of them, wherever the view was on its way to. */
export function outOf(eye: Vec3, hulks: readonly Hulk[], room = 0.55): void {
  for (const h of hulks) {
    if (eye.y > h.y + h.tall + 0.5 || eye.y < h.y - 0.5) continue;
    const dx = eye.x - h.x, dz = eye.z - h.z, far = Math.hypot(dx, dz), least = h.r + room;
    if (far >= least) continue;
    if (far < 1e-4) { eye.x += least; continue; }
    eye.x = h.x + dx / far * least; eye.z = h.z + dz / far * least;
  }
}
