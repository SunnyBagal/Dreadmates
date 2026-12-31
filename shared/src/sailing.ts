import { WORLD_RADIUS, approach, clamp, lerp, wrapAngle } from './constants.ts';
import { groundHeight, keepAfloat, shelter } from './islands.ts';
import type { ShipDef } from './ship.ts';
import { ebb } from './tides.ts';
import { LIFT, heldUp } from './tornado.ts';
import type { Sea } from './waves.ts';
import { SQUALL, gustAt } from './weather.ts';

export interface ShipState {
  x: number; z: number; heading: number; speed: number; flood: number;
  wheel: number; sail: number; trim: number; anchor: number;
  /** What the helm is asking for: 1 all she has, 0 let her run, -1 stop, then go astern. */
  pace: number;
}
export interface Pose { x: number; y: number; z: number; heading: number; pitch: number; roll: number }
export interface Vec3 { x: number; y: number; z: number }

/** Furthest the yard swings either way, in radians. */
export const TRIM_MAX = 0.95;

/** The wind wanders slowly and freshens in a storm. Direction is where it blows TO. */
export const windDirection = (t: number): number => 0.5 + Math.sin(t * 0.011) * 0.55 + Math.sin(t * 0.0047 + 1) * 0.5;
export const windStrength = (storm: number): number => lerp(0.85, 1.25, storm);

/** What the crew is told, gusts and all. */
export const windKnots = (t: number, storm: number): number => lerp(12, 34, storm) + (Math.sin(t * 0.31) + Math.sin(t * 0.113 + 2)) * lerp(0.8, 2.5, storm) + gustAt(t, storm) * SQUALL.knots;
export const KNOTS = 1.944;
/** Shares of top speed: with the sail furled, left to run with the sail out, and going astern. */
const BARE = 0.3, CRUISE = 0.42, ASTERN = 0.24;
/** How fast the helm's own orders let the sail out and take it in, per second. */
export const HELM_SAIL = { out: 0.45, in: 0.8 } as const;

/** 0..1, how well the sail is set. Never zero: a badly set sail is slow, not stuck. */
export function sailEfficiency(heading: number, trim: number, t: number): number {
  const across = Math.cos(windDirection(t) - (heading + trim * TRIM_MAX));
  return clamp(0.32 + 0.68 * Math.max(0, across) * Math.cos(trim * TRIM_MAX * 0.6), 0, 1);
}

export interface Rock { x: number; z: number; r: number; h: number }
/** Sea stacks: something to steer by, and round. */
export const ROCKS: Rock[] = [
  { x: 95, z: 190, r: 13, h: 26 }, { x: 122, z: 214, r: 8, h: 14 }, { x: -170, z: 260, r: 17, h: 34 },
  { x: -148, z: 232, r: 7, h: 10 }, { x: 250, z: 20, r: 15, h: 22 }, { x: -230, z: -60, r: 12, h: 30 },
  { x: -252, z: -44, r: 7, h: 12 }, { x: 60, z: -240, r: 16, h: 24 }, { x: 20, z: 430, r: 20, h: 42 },
  { x: 46, z: 408, r: 9, h: 16 }, { x: -380, z: 330, r: 18, h: 30 }, { x: 390, z: 300, r: 16, h: 36 },
];

/** What the water in her leaves of her speed: a little is no matter, a lot makes her half as fast. */
export const wallow = (flood: number): number => 1 - 0.52 * clamp((flood - 0.08) / 0.72, 0, 1);

/** What a ship can still do with her keel on the bottom, in metres a second, and how hard it takes the way off her. */
const DRAG = { creep: 1.1, brake: 5 } as const;
/** Is her keel on the bottom? Only where the tide falls: everywhere else she is kept in water deep enough. */
export function aground(d: ShipDef, s: { x: number; z: number }, t: number): boolean {
  const low = ebb(s.x, s.z, t);
  return low > 0 && groundHeight(s.x, s.z) - d.keel > 0.05 - low;
}

/** Advance the ship one step. `turn` (rad/s) is the server's private memory of how fast it swings. */
export function stepShip(def: ShipDef, s: ShipState & { turn: number }, t: number, storm: number, dt: number): void {
  const down = s.anchor > 0.6, hd = def.handling;
  // The wind helps or hinders, but never leaves you stuck: a well set sail is worth about a third more.
  const pull = s.sail * (0.72 + 0.36 * sailEfficiency(s.heading, s.trim, t) * windStrength(storm));
  const share = s.pace >= 0 ? lerp(CRUISE * s.sail, Math.max(BARE, pull), s.pace) : -ASTERN * -s.pace;
  const target = down ? 0 : hd.top * share * wallow(s.flood);
  if (!down && s.pace < 0 && s.speed > 0) s.speed = Math.max(0, s.speed + s.pace * hd.brake * dt);
  else s.speed += (target - s.speed) * (1 - Math.exp(-(down ? 1.1 : Math.abs(target) > Math.abs(s.speed) ? hd.gather : hd.coast) * dt));

  // Over a flat the sea has left she drags her keel, and only creeps.
  if (aground(def, s, t)) s.speed = approach(s.speed, clamp(s.speed, -DRAG.creep, DRAG.creep), DRAG.brake * dt);

  // Tightest at half speed, wider flat out. Going astern the rudder works the other way, as in a car.
  const v = Math.abs(s.speed) / hd.top;
  const bite = down ? 0.03 : lerp(hd.slow, hd.fast, clamp(v / 0.4, 0, 1)) * lerp(1, 0.78, clamp((v - 0.5) * 2, 0, 1));
  const way = s.speed < 0 ? lerp(1, -1, clamp(-s.speed / 0.8, 0, 1)) : 1;
  s.turn += (-s.wheel * bite * way - s.turn) * (1 - Math.exp(-hd.answer * dt));
  s.heading = wrapAngle(s.heading + s.turn * dt);
  s.x += Math.sin(s.heading) * s.speed * dt;
  s.z += Math.cos(s.heading) * s.speed * dt;

  // A gust shoves her sideways and turns her head with it, out where nothing breaks the wind.
  const gust = down ? 0 : gustAt(t, storm);
  if (gust > 0) {
    const w = windDirection(t), open = gust * clamp((shelter(s.x, s.z) - 0.4) / 0.6, 0, 1) / Math.sqrt(def.stout);
    s.x += Math.sin(w) * SQUALL.push * open * dt; s.z += Math.cos(w) * SQUALL.push * open * dt;
    s.heading = wrapAngle(s.heading + Math.sin(w - s.heading) * SQUALL.yaw * open * dt);
  }

  for (const r of ROCKS) pushOut(s, r.x, r.z, r.r + def.beam + 1.3);
  if (keepAfloat(def, s)) s.speed = approach(s.speed, 0, 0.12);
  const d = Math.hypot(s.x, s.z);
  if (d > WORLD_RADIUS) {
    s.x *= WORLD_RADIUS / d;
    s.z *= WORLD_RADIUS / d;
    s.speed *= 1 - dt;
  }
}
function pushOut(s: ShipState, x: number, z: number, r: number): void {
  const dx = s.x - x, dz = s.z - z, d = Math.hypot(dx, dz);
  if (d >= r || d < 1e-6) return;
  s.x = x + (dx / d) * r;
  s.z = z + (dz / d) * r;
  s.speed = approach(s.speed, 0, 0.12);
}

const PX = [-0.8, 0, 0.8], PZ = [-0.9, -0.45, 0, 0.45, 0.9];
/**
 * Height and tilt from the waves: average the surface over the hull and fit a plane.
 * A pure function of its inputs, so every machine works out the same ship.
 */
export function shipPose(d: ShipDef, s: { x: number; z: number; heading: number; speed: number; flood: number }, turn: number, sea: Sea, out: Pose): Pose {
  const sin = Math.sin(s.heading), cos = Math.cos(s.heading);
  const hl = (d.bow - d.stern) / 2, mid = (d.bow + d.stern) / 2;
  let sum = 0, mz = 0, mx = 0, zz = 0, xx = 0;
  for (const pz of PZ) for (const px of PX) {
    const lx = px * d.beam, lz = pz * hl;
    const h = sea.height(s.x + cos * lx + sin * (lz + mid), s.z - sin * lx + cos * (lz + mid));
    sum += h; mz += h * lz; mx += h * lx; zz += lz * lz; xx += lx * lx;
  }
  out.x = s.x;
  out.z = s.z;
  out.heading = s.heading;
  // She settles as the hold fills. Past that she is going down, bow first.
  const sink = Math.max(0, s.flood - 1);
  out.y = sum / 15 - Math.min(1, s.flood) * (d.deck - 0.3) - sink * sink * 18;
  // In the shallows she comes to rest on the bottom.
  if (sink > 0) out.y = Math.max(out.y, Math.min(sum / 15 - d.deck + 0.3, groundHeight(s.x, s.z) - d.keel));
  // So she does where the tide has left her: upright on her keel, and higher and higher out of the water.
  const low = ebb(s.x, s.z, sea.t);
  if (low > 0) out.y = Math.max(out.y, groundHeight(s.x, s.z) - d.keel);
  // Bow lifts a touch with speed; the ship leans out of a turn.
  out.pitch = -Math.atan(mz / zz) * 0.85 - clamp(s.speed / d.handling.top, 0, 1) * 0.012 + sink * 0.6;
  out.roll = Math.atan(mx / xx) * 0.55 + turn * s.speed * 0.02 + sink * 0.3;
  // In a tornado's hold she is out of the water altogether, and heels as she goes round.
  const up = heldUp(sea.tornado, sea.t, s.x, s.z);
  if (up > 0) { const age = sea.t - sea.tornado!.since, k = Math.min(1, up * 4); out.y += LIFT.high * up; out.pitch += (LIFT.pitch * Math.sin(age * 1.7) - out.pitch * 0.7) * k; out.roll += (LIFT.roll * Math.sin(age * 1.1) - out.roll * 0.7) * k; }
  return out;
}

/** Rotation is heading, then pitch, then roll (Three.js order 'YXZ'). */
function basis(p: Pose): void {
  const a = Math.cos(p.pitch), b = Math.sin(p.pitch), c = Math.cos(p.heading), d = Math.sin(p.heading), e = Math.cos(p.roll), f = Math.sin(p.roll);
  m[0] = c * e + d * b * f; m[1] = d * b * e - c * f; m[2] = a * d;
  m[3] = a * f; m[4] = a * e; m[5] = -b;
  m[6] = c * b * f - d * e; m[7] = d * f + c * b * e; m[8] = a * c;
}
const m = new Float64Array(9);
export function shipToWorld(p: Pose, x: number, y: number, z: number, out: Vec3): Vec3 {
  basis(p);
  out.x = p.x + m[0] * x + m[1] * y + m[2] * z;
  out.y = p.y + m[3] * x + m[4] * y + m[5] * z;
  out.z = p.z + m[6] * x + m[7] * y + m[8] * z;
  return out;
}
export function worldToShip(p: Pose, wx: number, wy: number, wz: number, out: Vec3): Vec3 {
  basis(p);
  const x = wx - p.x, y = wy - p.y, z = wz - p.z;
  out.x = m[0] * x + m[3] * y + m[6] * z;
  out.y = m[1] * x + m[4] * y + m[7] * z;
  out.z = m[2] * x + m[5] * y + m[8] * z;
  return out;
}
