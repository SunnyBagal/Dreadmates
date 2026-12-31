import { floorAt } from '../player.ts';
import type { Vec3 } from '../sailing.ts';
import { hullHalfWidth, type ShipDef } from '../ship.ts';

/** The pot, what comes out of it, and the supper. Seconds, metres and health. */
export const POT = {
  lasts: 12, reach: 3.5, /** 27 in all for somebody who never leaves it: it steadies a crew, and does not undo a fight. */ heals: 2.25, /** How long a blade, a pistol or a gun stays hot. */ hot: 8, /** What a hot hit burns, health a second, and for how long. */ burn: 10, burns: 3,
  /** The nearest gun within this takes the heat as well. */ gun: 3.2, girth: 0.55, tall: 0.95, /** She sets it down this far in front of her, and can kick it from this near. */ out: 1.1, kick: 3.2,
} as const;
/** Where she would set it down: on the deck in front of her, or at her feet where there is no room for it. `d` is the ship she stands on, if any. */
export function potSpot(d: ShipDef | undefined, p: Vec3 & { yaw: number }): Vec3 {
  const at = { x: p.x + Math.sin(p.yaw) * POT.out, y: p.y, z: p.z + Math.cos(p.yaw) * POT.out };
  if (d && (Math.abs(at.x) > hullHalfWidth(d, at.z) - 0.35 || Math.abs(floorAt(d, at.x, at.z, p.y + 0.3) - p.y) > 0.35)) { at.x = p.x; at.z = p.z; }
  return at;
}
/** Is she near enough to kick it, both in the same frame? */
export const mayKick = (pot: { x: number; z: number }, p: { x: number; z: number }): boolean => Math.hypot(p.x - pot.x, p.z - pot.z) <= POT.kick;
/** Kicked over: a tongue of boiling stew runs out this far and this wide each way, in so many seconds, and lies there. It holds feet and scalds. Our own crew know to step over it. */
export const SPILL = { far: 9.5, wide: 1.7, runs: 0.7, lasts: 6, slip: 0.9, falls: 1.6, burn: 9 } as const;
/** How far it has run `age` seconds after the kick. */
export const spillOut = (age: number): number => { const k = Math.min(1, Math.max(0, age / SPILL.runs)); return SPILL.far * k * (2 - k); };
/** Is this spot in it? All in the pot's own space. It widens as it goes. */
export function inSpill(pot: { x: number; y: number; z: number; yaw: number }, age: number, p: Vec3): boolean {
  if (Math.abs(p.y - pot.y) > 0.8) return false;
  const dx = p.x - pot.x, dz = p.z - pot.z, s = Math.sin(pot.yaw), c = Math.cos(pot.yaw), on = dx * s + dz * c, off = Math.abs(dx * c - dz * s);
  return on > -0.6 && on < spillOut(age) && off < 0.5 + (SPILL.wide - 0.5) * Math.min(1, Math.max(0, on) / 4);
}

export const SUPPER = {
  lasts: 9, /** Whoever is this near her gets a bite. */ near: 12, /** What the bite costs, and the health it never takes. */ bite: 15, least: 10,
  /** The flame: how far, how wide a cone, what it burns a second, and seconds things burn on after it. */
  far: 7, cone: 0.5, burn: 22, burns: 2.5, /** Seconds a man who gets it in the face can neither aim nor strike. */ daze: 0.7,
  /** A raider's side this near a flame takes light. */ side: 6, hull: 20,
} as const;
/** What a bite leaves someone with. It never fells anybody. */
export const bitten = (hp: number): number => (hp <= SUPPER.least ? hp : Math.max(SUPPER.least, hp - SUPPER.bite));
/** Does breath from here, going this way, reach something so big round? */
export function inBreath(eye: Vec3, dir: Vec3, at: Vec3, round: number): boolean {
  const dx = at.x - eye.x, dy = at.y - eye.y, dz = at.z - eye.z, on = dx * dir.x + dy * dir.y + dz * dir.z;
  if (on < 0 || on > SUPPER.far + round) return false;
  return Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - on * on)) < round + on * Math.tan(SUPPER.cone / 2) + 0.3;
}
