import { FRAME, clamp, smoothstep } from './constants.ts';
import { STATION } from './ship.ts';
import type { Pit } from './funnel.ts';

/**
 * A tornado: one at a time, only in a storm. It wanders over open water, draws in whatever sails too near, and lifts out of the sea any ship it gets hold of, ours or a raider.
 * The server says where it goes, one straight leg after another, so that everybody knows where it is at any moment without being told again.
 */
export interface Tornado {
  /** When it came down out of the cloud, 0 for none, and when it is due to let go of the sea. */
  from: number; until: number;
  /** The leg it is on: where and when that began, and its way in metres a second. */
  x: number; z: number; at: number; vx: number; vz: number;
  /** What it has hold of: 0 nothing, 1 our ship, 2 and on the raiders by number. Since when, and how far out and at what bearing from its middle she was then. */
  held: number; since: number; out: number; turn: number;
}
export const noTornado = (): Tornado => ({ from: 0, until: 0, x: 0, z: 0, at: 0, vx: 0, vz: 0, held: 0, since: 0, out: 0, turn: 0 });

export const TORNADO = {
  /** Seconds it takes to come down and to thin away, and how long it is on the water: at least, and up to so many more. */
  falls: 9, fades: 9, least: 75, more: 45,
  /** How many storms bring one, and how far off it comes down. */
  share: 0.55, near: 300, far: 380,
  /** Metres a second it wanders. */
  drift: 3,
  /** It draws ships from this far, takes them at this distance, and pulls this hard there. Full sail beats it down to about 50 m. */
  reach: 80, takes: 25, pull: 11, round: 5,
  /** Metres of water it keeps between itself and any land, beyond the haven. */
  shy: 55,
  /** What it leaves of whoever was aboard: it takes this much, and always leaves something. */
  harm: 35, leaves: 12,
  /** The ring her cargo comes down in. */
  ring: { from: 40, to: 90 },
  /** Its foot in the sea. */
  wide: 24, deep: 3.2,
  /** Metres to the cloud it hangs from, and how far its head leans over, the way of the wind. */
  tall: 170, lean: 46,
} as const;

/** What it does with a ship: draws her in, lifts her and turns her, and breaks her. Seconds from when it took her. */
export const LIFT = { draws: 2.6, high: 24, breaks: 7, orbit: 7.5, spin: 0.85, yaw: 0.8, roll: 0.17, pitch: 0.1 } as const;

/** How strong it is, 0 to 1. */
export const tornadoForce = (w: Tornado | undefined, t: number): number => (!w || !(w.from > 0) || t <= w.from || t >= w.until ? 0 : smoothstep(0, TORNADO.falls, t - w.from) * (1 - smoothstep(0, TORNADO.fades, t - w.until + TORNADO.fades)));
export function tornadoAt(w: Tornado, t: number, out: { x: number; z: number }): { x: number; z: number } { const age = t - w.at; out.x = w.x + w.vx * age; out.z = w.z + w.vz * age; return out; }
/** Its foot, for the sea's second hole. */
export function footAt(w: Tornado | undefined, t: number, out: Pit): Pit {
  out.deep = TORNADO.deep * tornadoForce(w, t);
  if (w && out.deep > 0) { tornadoAt(w, t, out); out.wide = TORNADO.wide; }
  return out;
}
/** How fast it draws a ship in, in metres a second, so many metres from its middle. */
export const drawn = (r: number): number => (r >= TORNADO.reach ? 0 : TORNADO.pull * clamp((TORNADO.reach - r) / (TORNADO.reach - TORNADO.takes), 0, 1) ** 1.9);
/** The way it carries a ship at a spot, `force` strong: in, and a little round. False beyond its reach. */
export function draught(mx: number, mz: number, force: number, x: number, z: number, out: { x: number; z: number }): boolean {
  const dx = x - mx, dz = z - mz, r = Math.hypot(dx, dz);
  out.x = out.z = 0;
  if (force <= 0 || r >= TORNADO.reach || r < 0.5) return false;
  const v = drawn(r) * force, g = TORNADO.round * force * (1 - r / TORNADO.reach);
  out.x = -dx / r * v + dz / r * g; out.z = -dz / r * v - dx / r * g;
  return true;
}

/** Where a ship it holds is, `age` seconds after it took her: in a tightening ring, round and round, and up. `yaw` is how far she has turned since. */
export function holdAt(w: Tornado, t: number, out: { x: number; z: number; up: number; yaw: number }): { x: number; z: number; up: number; yaw: number } {
  const age = Math.max(0, t - w.since), k = smoothstep(0, LIFT.draws, age), r = w.out + (LIFT.orbit - w.out) * k, began = Math.min(age, LIFT.draws), run = began * began / (2 * LIFT.draws) + (age - began), g = w.turn - LIFT.spin * run;
  tornadoAt(w, t, out);
  out.x += Math.sin(g) * r; out.z += Math.cos(g) * r;
  out.up = LIFT.high * smoothstep(LIFT.draws * 0.6, LIFT.breaks, age); out.yaw = -LIFT.yaw * run;
  return out;
}
/** How far it has lifted the ship lying at this spot, 0 to 1, and with that how far it has her heeled. There is only ever room for one so near its middle, so her place says which she is. */
export function heldUp(w: Tornado | undefined, t: number, x: number, z: number): number {
  if (!w?.held || t < w.since || t > w.since + LIFT.breaks + 0.5) return 0;
  const h = holdAt(w, t, spot);
  return Math.hypot(h.x - x, h.z - z) < 5 ? h.up / LIFT.high : 0;
}
const spot = { x: 0, z: 0, up: 0, yaw: 0 };

/** Carry a swimmer round it, for one step of theirs: round and gently out, for it wants ships, not people. The same on their own page and on the server. */
export function eddy(w: Tornado | undefined, p: { frame: number; station: number; x: number; y: number; z: number; vx: number; vy: number; vz: number }, t: number, dt: number): void {
  if (!w || !(w.from > 0) || p.frame !== FRAME.WATER || p.station !== STATION.NONE) return;
  const force = tornadoForce(w, t);
  if (force <= 0) return;
  tornadoAt(w, t, mid);
  // Whoever it has thrown it bears up as they fall, or they would go down so deep that it takes half a minute to come up again.
  if (p.y > 1.5) { if (p.vy < -BORNE && Math.hypot(p.x - mid.x, p.z - mid.z) < TORNADO.reach) p.vy = -BORNE; return; }
  const dx = p.x - mid.x, dz = p.z - mid.z, r = Math.hypot(dx, dz), near = 1 - r / 30;
  if (near <= 0 || r < 0.01) return;
  const k = (1 - Math.exp(-3 * dt)) * Math.min(1, near * 2) * force, round = 7 * near, away = 2.5 * near;
  p.vx += (dz / r * round + dx / r * away - p.vx) * k; p.vz += (-dx / r * round + dz / r * away - p.vz) * k;
}
const mid = { x: 0, z: 0 };
/** The fastest anybody falls beside it, in metres a second. */
const BORNE = 9;
