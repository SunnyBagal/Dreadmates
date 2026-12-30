import { onDeck, onShip, FOE_MEN, FRAME } from '../constants.ts';
import { sees, spend } from '../able.ts';
import type { PlayerState } from '../player.ts';
import { STATION } from '../ship.ts';
import type { Vec3 } from '../sailing.ts';
import type { HeroStep } from './steps.ts';

export const STRAW = {
  /** Steps a double stands, seconds Silk goes unnoticed, and how many can be out together. Any one blow is the end of it. */
  steps: 840, unseen: 5, most: 2,
  /** How big round it is, how tall. */
  girth: 0.4, tall: 1.75,
  /** The soot it bursts into: how far it reaches, and seconds whoever is in it sees nothing. */
  soot: 4.2, blind: 4,
  /** A captain this close is not fooled by a thing that only draws him, such as a pot. A double fools him too. */
  captain: 4,
} as const;

/** Whom a double is the likeness of: how far off they may stand, and how wide of the crosshair, in radians, past the edge of them. */
export const LIKE = { far: 40, cone: 0.06, round: 0.4, high: 0.95 } as const;
/** Everybody who can be copied, by number: a crew slot, or a raider's man. */
export const RAIDER_LIKE = 8;
export const likeMan = (foe: number, man: number): number => RAIDER_LIKE + foe * FOE_MEN + man;
/** Whom it looks like and what is in its hand, for a work's `n`, and back again. */
export const packLike = (who: number, item: number): number => who | item << 5;
export const likeOf = (n: number): { who: number; item: number } => ({ who: n & 31, item: n >> 5 });
/** How squarely somebody, with the middle of them at `x y z`, is looked at from `eye` along `dir`: the less the better, or Infinity if not at all. The server goes by it, and so does the word under the dial. */
export function lookedAt(eye: Vec3, dir: Vec3, x: number, y: number, z: number): number {
  const dx = x - eye.x, dy = y - eye.y, dz = z - eye.z, far = Math.hypot(dx, dy, dz);
  if (far > LIKE.far || far < 0.4) return Infinity;
  const off = Math.max(0, Math.acos(Math.max(-1, Math.min(1, (dx * dir.x + dy * dir.y + dz * dir.z) / far))) - Math.atan2(LIKE.round, far)) / LIKE.cone;
  return off <= 1 && sees(eye, x, y, z) ? off + far / LIKE.far * 0.3 : Infinity;
}

/** A double is out, for the player's `hook`. The feet of the last one set down are at `ax ay az`, in the player's own frame. */
export const strawOut = (p: PlayerState): boolean => p.hook === 1 && p.knack! > 0;
/** Leave a likeness where they stand; with none left, press again and be where the last one was. Nobody is ever put anywhere but where they have themselves stood, so it can never be inside anything. */
export const silk: HeroStep = {
  begin(p) {
    if (!(onDeck(p.frame) || p.frame === FRAME.LAND) || !p.grounded || p.station !== STATION.NONE || p.load) return;
    p.ax = p.x; p.ay = p.y; p.az = p.z; p.hook = 1; p.knack = STRAW.steps; spend(p);
  },
  again(p) {
    if (!strawOut(p) || !p.grounded || (p.station !== STATION.NONE && onShip(p.frame) && p.station >= STATION.CLIMB_PORT)) return false;
    const { x, y, z } = p;
    p.x = p.ax!; p.y = p.ay!; p.z = p.az!; p.vx = p.vy = p.vz = 0; p.station = STATION.NONE;
    p.ax = x; p.ay = y; p.az = z;
    return true;
  },
  during(p) { if (--p.knack! <= 0) p.hook = 0; },
};

export const FLEET = {
  lasts: 16, ships: 2,
  /** How far to each side they draw off, and in how many seconds. */
  wide: 46, spread: 7,
  /** Seconds one of our own guns gives us away for. */
  shown: 2.5, /** Guns that go off within this of the first are part of the same surprise. */ volley: 0.6, /** Closer than this and nobody is fooled. */ near: 24,
  /** How big round a false ship is to a ball. */ girth: 5.5, high: 9,
} as const;
/** Where false ship `i` is, `age` seconds after they came out of the smoke. She keeps our way and speed as they were then, and draws off to one side. */
export function falseShip(from: { x: number; z: number; yaw: number; speed: number }, i: number, age: number, out: { x: number; z: number; heading: number }): void {
  const k = Math.min(1, Math.max(0, age / FLEET.spread)), side = i ? -1 : 1, off = side * FLEET.wide * k * k * (3 - 2 * k), on = Math.max(3.5, from.speed) * age, s = Math.sin(from.yaw), c = Math.cos(from.yaw);
  out.x = from.x + s * on + c * off; out.z = from.z + c * on - s * off;
  // Bow a little outward for as long as she is drawing off.
  out.heading = from.yaw + side * 0.75 * 4 * k * (1 - k);
}
/** Which ship a gunner lays on: -1 for the real one, or one of the false. `n` has a bit for each still afloat, and `roll` is 0 to 1. */
export function fooledBy(n: number, shown: boolean, far: number, roll: number): number {
  if (shown || far < FLEET.near || !n) return -1;
  const list = [-1, ...[0, 1].filter((i) => n & (1 << i))];
  return list[Math.min(list.length - 1, Math.floor(roll * list.length))];
}
