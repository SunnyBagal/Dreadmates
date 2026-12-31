import { FRAME, clamp, smoothstep } from './constants.ts';
import { groundHeight } from './islands.ts';
import { ROCKS, worldToShip, type Pose, type Rock, type Vec3 } from './sailing.ts';
import { hullHalfWidth, hullProfile, keelLine, railTop, type ShipDef } from './ship.ts';

/**
 * The world under the water: how deep it is, what stands on the bottom, and how a body moves against it.
 * None of it needs the waves or the ship's place, so a swimmer's step replays exactly. The two exceptions,
 * `worldY` and `shove`, are kept apart for whoever does know those.
 */

/** The floor of the open sea. */
export const DEEP = -40;

// --- Waves and depth ---

/** The surface carries you up and down with it. Between these depths that dies away, and below them the water is still. */
const STILL = { from: -2, to: -10 } as const;
/** How much of the waves is felt at a swimmer's own depth, 1 at the surface to 0. */
export const swell = (y: number): number => 1 - smoothstep(-STILL.from, -STILL.to, -y);
/** A swimmer's height in the world, where the surface above them stands at `level`. */
export const worldY = (y: number, level: number): number => y + level * swell(y);
/** The other way about: the swimmer's own y for a height in the world. The fade is gentle enough that there is only ever one. */
export function waterY(wy: number, level: number): number {
  let lo = wy - Math.abs(level), hi = wy + Math.abs(level);
  for (let n = 0; n < 24; n++) { const m = (lo + hi) / 2; if (worldY(m, level) < wy) lo = m; else hi = m; }
  return (lo + hi) / 2;
}

/** Feet below this and the face is under. Somebody floating keeps it well clear. */
export const FACE = -1.56;
export const isUnder = (p: { frame: number; y: number }): boolean => p.frame === FRAME.WATER && p.y < FACE;
/** Seconds one breath lasts and takes to get back, and what every second without one costs. Twenty seconds more, and never all at once. */
export const BREATH = { full: 40, back: 3, harm: 5, /** Share left at which the warning begins. */ low: 0.3 } as const;

// --- The bottom ---

/** Rubble and sand round the foot of a sea stack, measured from its middle. */
export function reefHeight(r: Rock, x: number, z: number): number {
  const dx = x - r.x, dz = z - r.z, far = Math.hypot(dx, dz) / r.r;
  if (far > 3.4) return DEEP;
  const g = Math.atan2(dx, dz), t = (far / (1 + 0.1 * Math.sin(3 * g + r.x) + 0.05 * Math.sin(7 * g + r.z)) - 0.7) / 2;
  if (t <= 0) return -2.9;
  return Math.max(DEEP, -2.9 - t * t * 38 + Math.sin(x * 0.5 + r.z) * Math.sin(z * 0.43 + r.x) * 0.9 * Math.max(0, 1 - t));
}

/** A hill of sand that stops well short of the surface, level on top. */
export interface Bank { x: number; z: number; top: number; r: number; skirt: number }
export const BANKS: Bank[] = [
  { x: -345, z: -95, top: -15, r: 13, skirt: 44 },
  { x: -470, z: -588, top: -19, r: 13, skirt: 40 },
];
export function bankHeight(b: Bank, x: number, z: number): number {
  const far = Math.hypot(x - b.x, z - b.z);
  if (far > b.r + b.skirt) return DEEP;
  const h = b.top + (DEEP - b.top) * smoothstep(0, 1, (far - b.r) / b.skirt);
  return h + Math.sin(x * 0.31) * Math.sin(z * 0.27) * 0.7 * smoothstep(b.r - 1, b.r + 8, far) * (1 - smoothstep(b.r + b.skirt - 12, b.r + b.skirt, far));
}

/** How high the bottom stands at a point, islands and all: what a swimmer's feet touch, and what is drawn. */
export function seaBed(x: number, z: number): number {
  let h = groundHeight(x, z);
  if (h > -2.9) return h;
  for (const r of ROCKS) if (Math.abs(x - r.x) < r.r * 3.4 && Math.abs(z - r.z) < r.r * 3.4) h = Math.max(h, reefHeight(r, x, z));
  for (const b of BANKS) if (Math.abs(x - b.x) < b.r + b.skirt && Math.abs(z - b.z) < b.r + b.skirt) h = Math.max(h, bankHeight(b, x, z));
  return h;
}

// --- Wrecks ---

/** Timbers you cannot swim through, in the wreck's own space: +z is her bow and y is measured from the sand. */
export interface Timbers { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number }
export interface Wreck { x: number; z: number; y: number; yaw: number; /** What she went down with lies here, in her own space. */ find: { x: number; z: number } }
/**
 * She broke in two. The after half still has her deck and makes a dark room, open where she snapped and through a hole in
 * the deck. Every wreck is built alike, so there is one shape to draw.
 */
export const WRECK = {
  half: 2.3, stern: -7.4, snap: 0.4, deck: 2.7, hatch: { x: 0.95, z0: -3.6, z1: -1.7 },
  timbers: [
    { x0: 2.2, x1: 2.6, y0: -1, y1: 3.3, z0: -7.4, z1: 0.2 }, { x0: -2.6, x1: -2.2, y0: -1, y1: 3.3, z0: -7.4, z1: 0.2 },
    { x0: -2.6, x1: 2.6, y0: -1, y1: 4, z0: -7.7, z1: -7.3 },
    // The deck, with a hole in it.
    { x0: -2.4, x1: 2.4, y0: 2.6, y1: 2.85, z0: -7.4, z1: -3.6 }, { x0: 0.95, x1: 2.4, y0: 2.6, y1: 2.85, z0: -3.6, z1: -1.7 }, { x0: -2.4, x1: -0.95, y0: 2.6, y1: 2.85, z0: -3.6, z1: -1.7 }, { x0: -2.4, x1: 2.4, y0: 2.6, y1: 2.85, z0: -1.7, z1: -0.7 },
    // Her bow, a few metres off and over on its side: only the solid stem of it.
    { x0: -0.6, x1: 1.4, y0: -1, y1: 2.5, z0: 9.2, z1: 10.4 },
  ] as Timbers[],
} as const;
export const WRECKS: Wreck[] = BANKS.map((b, i) => ({ x: b.x, z: b.z, y: b.top, yaw: i ? 2.2 : 0.7, find: { x: i ? -0.7 : 0.6, z: -6.1 } }));
/** A point in a wreck's own space, in the world. */
export function wreckToWorld(w: Wreck, x: number, z: number, out: { x: number; z: number }): { x: number; z: number } {
  const s = Math.sin(w.yaw), c = Math.cos(w.yaw);
  out.x = w.x + c * x + s * z; out.z = w.z - s * x + c * z;
  return out;
}
/** Is this inside a wreck's timbers? What lies there cannot be hauled up from above: somebody has to go in. */
export function inWreck(x: number, z: number): boolean {
  for (const w of WRECKS) {
    const dx = x - w.x, dz = z - w.z, s = Math.sin(w.yaw), c = Math.cos(w.yaw), lx = c * dx - s * dz, lz = s * dx + c * dz;
    if (Math.abs(lx) < WRECK.half && lz > WRECK.stern && lz < WRECK.snap) return true;
  }
  return false;
}

/** A swimmer's body: lying along the water, it takes up less height than standing. From their feet. */
export const BODY = { low: 0.5, high: 1.7, r: 0.3 } as const;
type Mover = { x: number; y: number; z: number; vx: number; vy: number; vz: number };
/** Keep a swimmer out of the timbers of any wreck close by, moving them `most` metres at the very most. */
export function offWrecks(p: Mover, most: number): void {
  for (const w of WRECKS) {
    if (p.y > w.y + 6 || Math.abs(p.x - w.x) > 14 || Math.abs(p.z - w.z) > 14) continue;
    const s = Math.sin(w.yaw), c = Math.cos(w.yaw), { low, high, r } = BODY;
    let lx = c * (p.x - w.x) - s * (p.z - w.z), lz = s * (p.x - w.x) + c * (p.z - w.z), ly = p.y - w.y;
    let vx = c * p.vx - s * p.vz, vz = s * p.vx + c * p.vz, spare = most;
    for (const b of WRECK.timbers) {
      const l = lx - (b.x0 - r), rt = b.x1 + r - lx, k = lz - (b.z0 - r), f = b.z1 + r - lz, under = ly + high - b.y0, over = b.y1 - (ly + low);
      const min = Math.min(l, rt, k, f, under, over);
      if (min <= 0) continue;
      const by = Math.min(min, spare);
      spare -= by;
      if (min === under) { ly -= by; p.vy = Math.min(0, p.vy); }
      else if (min === over) { ly += by; p.vy = Math.max(0, p.vy); }
      else if (min === l) { lx -= by; vx = Math.min(0, vx); }
      else if (min === rt) { lx += by; vx = Math.max(0, vx); }
      else if (min === k) { lz -= by; vz = Math.min(0, vz); }
      else { lz += by; vz = Math.max(0, vz); }
    }
    if (spare === most) continue;
    p.x = w.x + c * lx + s * lz; p.z = w.z - s * lx + c * lz; p.y = w.y + ly;
    p.vx = c * vx + s * vz; p.vz = -s * vx + c * vz;
  }
}

// --- Under a hull ---

/** Seconds ahead a hull is felt coming, metres a second the water she pushes will carry you, and metres a step you are eased out of her. */
const SHOVE = { ahead: 0.35, flow: 4, ease: 0.06, gap: 0.1 } as const;
const l: Vec3 = { x: 0, y: 0, z: 0 };
/** How far into her someone at this point of her own space is: sideways in `side`, or downwards in `down`, whichever is the shorter way out. */
function into(d: ShipDef, x: number, y: number, z: number, out: { side: number; down: number }): boolean {
  out.side = out.down = 0;
  if (z <= d.stern || z >= d.bow || y > 2.5) return false;
  const keel = keelLine(d, z), head = y + BODY.high;
  if (head <= keel) return false;
  const w = hullHalfWidth(d, z) * hullProfile((Math.min(head, railTop(d, z)) - keel) / (railTop(d, z) - keel)) + BODY.r + SHOVE.gap - Math.abs(x);
  if (w <= 0) return false;
  if (w < head - keel) out.side = w; else out.down = head - keel;
  return true;
}
const now = { side: 0, down: 0 }, soon = { side: 0, down: 0 };
/**
 * A ship does not pass through a swimmer. The water she pushes carries them aside, or down under her keel, whichever is nearer.
 * The server's word is final; the client asks too, with the ship where it reckons she is, so that swimming along a hull does not jerk.
 * `level` is the height of the surface at the swimmer.
 */
export function shove(d: ShipDef, pose: Pose, speed: number, p: Mover, level: number): boolean {
  const reach = d.bow - d.stern + Math.abs(speed);
  if (Math.abs(p.x - pose.x) > reach || Math.abs(p.z - pose.z) > reach) return false;
  worldToShip(pose, p.x, worldY(p.y, level), p.z, l);
  const hit = into(d, l.x, l.y, l.z, now), sin = Math.sin(pose.heading), cos = Math.cos(pose.heading), side = l.x < 0 ? -1 : 1;
  if (hit) {
    const by = Math.min(now.side || now.down, SHOVE.ease);
    if (now.side) { p.x += cos * side * by; p.z -= sin * side * by; }
    else p.y -= by;
  }
  // Going straight on, this is where they would be against her a moment from now.
  if (into(d, l.x, l.y, l.z - speed * SHOVE.ahead, soon) || hit) {
    const go = Math.min(SHOVE.flow, Math.max(soon.side, soon.down) / SHOVE.ahead);
    if (hit ? now.side : soon.side) {
      const out = (cos * p.vx - sin * p.vz) * side, more = Math.max(0, go - out);
      p.vx += cos * side * more; p.vz -= sin * side * more;
    } else p.vy = Math.min(p.vy, -go);
    return true;
  }
  return hit;
}

/** Is the ship we still see, a moment late, yet there by the last word of the server? One that has broken in the air is gone from about her crew before their picture of her is, and must not push them any more. */
export const stillThere = (seen: { x: number; z: number }, last: { x: number; z: number; flood: number } | undefined): boolean => !last || (last.flood < 1 && Math.hypot(last.x - seen.x, last.z - seen.z) < 25);

/** How wide a sea stack stands for a swimmer at this depth: it spreads towards its foot. */
export const stackWidth = (r: Rock, y: number): number => r.r + 1 + r.r * 0.28 * clamp((-1.5 - y) / 6, 0, 1);
