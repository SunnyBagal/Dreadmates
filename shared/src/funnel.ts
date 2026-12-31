import { FRAME, clamp } from './constants.ts';
import { STATION } from './ship.ts';

/**
 * A hole in the sea: a funnel the water runs down into, round and round. There may be two at once: Nix's whirlpool, and the foot of a tornado.
 * Everything here works on a `Pit`, a hole as it is at one moment, so whatever makes one says only where it is, how wide and how deep.
 * `Sea` and the sea's shader sink by the same formula, so ships, swimmers and the picture agree.
 */
export interface Pit { x: number; z: number; /** Metres from the middle to the rim, and from the rim's height down to the eye. No hole while `deep` is 0. */ wide: number; deep: number }
export const PITS = 2;
export const noPit = (): Pit => ({ x: 0, z: 0, wide: 1, deep: 0 });

/** How much of its depth it has at a spot, 0 at the rim and beyond to 1 in the eye: gentle at the rim, and steeper all the way in. */
export function pitShape(p: Pit, x: number, z: number): number {
  const k = 1 - Math.hypot(x - p.x, z - p.z) / p.wide;
  return p.deep > 0 && k > 0 ? k * k : 0;
}
/** Metres the sea lies lower at a spot, before any shelter, for all of them. */
export function sunkBy(pits: readonly Pit[], x: number, z: number): number { let n = 0; for (let i = 0; i < pits.length; i++) if (pits[i].deep > 0) n += pits[i].deep * pitShape(pits[i], x, z); return n; }

/**
 * The same for the sea's shader, in scalar maths that also runs as JavaScript. Inputs: px, pz, and uPit0 and uPit1 (x, z, wide, deep).
 * Outputs: pit, metres down before any shelter, and pix and piz, how that slopes. While there is none it is one comparison each.
 */
export const pitGLSL = (): string => `float pit = 0.0; float pix = 0.0; float piz = 0.0;\n${[0, 1].map((i) => `if (uPit${i}.w > 0.0) {
  float qx = px - uPit${i}.x; float qz = pz - uPit${i}.y; float qr = max(0.001, sqrt(qx * qx + qz * qz)); float qk = max(0.0, 1.0 - qr / uPit${i}.z);
  float qs = -2.0 * qk * uPit${i}.w / (uPit${i}.z * qr); pit += uPit${i}.w * qk * qk; pix += qs * qx; piz += qs * qz;
}`).join('\n')}\n`;

/** Nix's whirlpool, as the state says it: when it was called and where. `from` is 0 when there is none. */
export interface Maw { from: number; x: number; z: number }
export const MAW = {
  wide: 34, deep: 14,
  /** Seconds it takes to open, how long it is there in all, and how much of that it takes to close. */
  rise: 2, lasts: 12, sink: 2.5,
  /** Metres a second the water runs round, at its fastest, and in towards the eye. */
  round: 13, inward: 5.5,
  /** How near the eye a ship is carried, and a swimmer. */
  hull: 10.5, body: 2.5,
} as const;
const ease = (k: number): number => { const u = clamp(k, 0, 1); return u * u * (3 - 2 * u); };
/** How strong it is, 0 to 1, so many seconds after it was called. */
export const mawForce = (age: number): number => (age <= 0 || age >= MAW.lasts ? 0 : ease(age / MAW.rise) * (1 - ease((age - MAW.lasts + MAW.sink) / MAW.sink)));
export function mawAt(m: Maw | undefined, t: number, out: Pit): Pit {
  out.deep = m && m.from > 0 ? MAW.deep * mawForce(t - m.from) : 0;
  if (m && out.deep > 0) { out.x = m.x; out.z = m.z; out.wide = MAW.wide; }
  return out;
}
/** The way the water runs at a spot, in metres a second: round, and in until `eye` metres from the middle, where it only goes round. */
export function mawFlow(m: Maw, force: number, x: number, z: number, eye: number, out: { x: number; z: number }): number {
  const dx = x - m.x, dz = z - m.z, r = Math.hypot(dx, dz), u = r / MAW.wide;
  out.x = out.z = 0;
  if (force <= 0 || u >= 1 || r < 0.01) return 0;
  const round = MAW.round * force * (1 - u) * Math.min(1, u / 0.2), inward = MAW.inward * force * Math.min(1, (1 - u) * 2.5) * clamp((r - eye) / 5, -1, 1);
  out.x = dz / r * round - dx / r * inward; out.z = -dx / r * round - dz / r * inward;
  return force * (1 - u);
}
/**
 * Carry a swimmer round, for one step of theirs. `t` is the moment they saw as they pressed, the same on their own page and on the server, so both agree on how strong it was.
 * Deep below it lets go: diving under is a way out. True if it has them.
 */
export function whirl(m: Maw | undefined, p: { frame: number; station: number; x: number; y: number; z: number; vx: number; vz: number }, t: number, dt: number): boolean {
  if (!m || !(m.from > 0) || p.frame !== FRAME.WATER || p.station !== STATION.NONE) return false;
  const lets = clamp(1 + (p.y + 3) / 5, 0, 1), has = mawFlow(m, mawForce(t - m.from) * lets, p.x, p.z, MAW.body, flow);
  if (has <= 0) return false;
  const k = (1 - Math.exp(-6 * dt)) * Math.min(1, has * 4);
  p.vx += (flow.x - p.vx) * k; p.vz += (flow.z - p.vz) * k;
  return true;
}
const flow = { x: 0, z: 0 };
/** The moment an input was meant for, in seconds, from its `seen` and the room's clock. */
export const momentOf = (seen: number | undefined, now: number, most = 30): number => { const n = Math.round(now * 60); return (seen === undefined ? n : n - Math.min(most, (n - seen) & 0xffff)) / 60; };
