import { CHAIN, CUT, WARD, strokeOf } from './blade.ts';
import { BTN, FRAME, HANDS, ITEM, clamp } from './constants.ts';
import { inHull, inRock } from './combat.ts';
import { isUnder } from './deep.ts';
import { ISLANDS } from './islands.ts';
import type { PlayerInput, PlayerState } from './player.ts';
import { worldToShip, type Pose, type Vec3 } from './sailing.ts';
import { STATION, type ShipDef } from './ship.ts';

/** Times are in steps of a sixtieth, whole numbers, so both ends always agree on which step a gun was ready. */
export interface Gun {
  holds: number; again: number; load: number; range: number; push: number;
  /** What a ball does to anybody on foot. */
  damage: number;
  /** What it does to guardians and sharks, at any distance. */
  beast: number;
  /** How much more it does close by, and less far off, in shares of `damage`: `most` up to `near` metres, `least` from `far` on. */
  bite?: { near: number; most: number; far: number; least: number };
  /** How near a ball need pass. */
  ball: number;
}
/** For close quarters: within 8 m it fells a man sooner than the rifle does, and beyond 25 it hardly stings. */
export const PISTOL: Gun = { holds: 2, again: 16, load: 75, range: 45, damage: 15, beast: 15, bite: { near: 8, most: 1.6, far: 25, least: 0.8 }, push: 2.5, ball: 0.16 };
/** Four balls to the body or two to the head fell anybody of 91 to 120 health, at any distance. */
export const RIFLE: Gun = { holds: 1, again: 24, load: 120, range: 120, damage: 30, beast: 82, push: 4, ball: 0.12 };
/** What a ball does to a body so many metres off. */
export function ballHarm(gun: Gun, far: number, beast = false): number {
  if (beast) return gun.beast;
  const b = gun.bite;
  return b ? gun.damage * (b.most + (b.least - b.most) * clamp((far - b.near) / (b.far - b.near), 0, 1)) : gun.damage;
}
/** Steps to bring another weapon up. */
export const DRAW = 10;
/** Height of the eyes, where every shot begins. */
export const EYE = 1.54;

/** What a player's weapons are doing. Part of their predicted state, so your own hand answers at once and always agrees with the server. */
export interface Arms {
  /** One of ITEM. */
  item: number;
  /** Balls loaded in each gun. */
  pistol: number; rifle: number;
  /** Steps before the hand is free again. */
  wait: number;
  /** Steps into loading the next ball, or 0. With a blade out, steps into the stroke, and a little on while the next may still follow from it. */
  charge: number;
  /** Counts every shot and swing, round and round from 0 to 255. A change is a blow struck. */
  blows: number;
  /** Steps since the blade was raised to guard, stopping at a small number, or 0 when it is down. */
  guard: number;
  /** Which stroke the last blow was, one of CUT. */
  cut: number;
}
export const freshArms = (): Arms => ({ item: ITEM.HANDS, pistol: PISTOL.holds, rifle: RIFLE.holds, wait: 0, charge: 0, blows: 0, guard: 0, cut: 0 });
export const gunOf = (item: number): Gun | undefined => (item === ITEM.PISTOL ? PISTOL : item === ITEM.RIFLE ? RIFLE : undefined);
export const loaded = (a: Partial<Arms>, item: number): number => (item === ITEM.PISTOL ? a.pistol : item === ITEM.RIFLE ? a.rifle : 0) ?? 0;

/** What is really in their hand. Full arms, a station or a climb leave it empty, and powder is no use once your head is under. A swimmer has no hand free for the spyglass. */
export const wields = (p: PlayerState): number =>
  p.station === STATION.NONE && !p.load && (p.item === ITEM.SWORD || !isUnder(p)) && !(p.item === ITEM.GLASS && p.frame === FRAME.WATER) ? p.item ?? ITEM.HANDS : ITEM.HANDS;

/** One step of whatever is in hand. `pressed` holds the buttons that went down this step. */
export function stepArms(p: PlayerState, i: PlayerInput, pressed: number): void {
  if (p.item === undefined) return;
  const a = p as PlayerState & Arms, want = clamp(i.item ?? ITEM.HANDS, ITEM.HANDS, ITEM.GLASS);
  if (want !== a.item) { a.item = want; a.charge = 0; a.wait = Math.max(a.wait, DRAW); }
  if (a.wait > 0) a.wait--;
  const item = wields(p), gun = gunOf(item);
  if (item === ITEM.SWORD) return stepBlade(a, i, p.frame === FRAME.WATER);
  a.guard = 0;
  if (!gun) { a.charge = 0; return; }
  const full = item === ITEM.PISTOL ? 'pistol' : 'rifle';
  if (pressed & BTN.FIRE && a.wait === 0 && a[full] > 0) {
    // A pistol with one ball in it still fires while you are loading the other.
    a[full]--; a.charge = 0; a.wait = gun.again; a.blows = (a.blows + 1) & 255;
    return;
  }
  if (a.charge > 0) {
    // Asked for while the gun was still kicking, or being drawn: it starts as soon as the hand is free.
    if (a.wait === 0 && ++a.charge > gun.load) { a[full]++; a.charge = a[full] < gun.holds ? 1 : 0; }
  } else if ((pressed & BTN.LOAD && a[full] < gun.holds) || (pressed & BTN.FIRE && a[full] === 0)) a.charge = 1;
}

/**
 * One step with a blade in hand. Hold the button, or press it again as each cut ends, and the three cuts follow one another.
 * Leave it too long and the next is the first again. A blow struck from behind a raised guard is the lunge.
 */
function stepBlade(a: Arms, i: PlayerInput, wet: boolean): void {
  if (a.charge > 0 && ++a.charge > strokeOf(a.cut, wet).next + CHAIN) a.charge = 0;
  const up = !wet && ((i.hands ?? 0) & HANDS.GUARD) !== 0 && a.wait === 0;
  // Once lowered it stays down a moment, or tapping the key would always be just in time.
  if (!up && a.guard > 0 && !(i.buttons & BTN.FIRE)) a.wait = Math.max(a.wait, WARD.again);
  a.guard = up ? Math.min(WARD.most, a.guard + 1) : 0;
  if (!(i.buttons & BTN.FIRE) || a.wait > 0) return;
  a.cut = up ? CUT.LUNGE : a.charge > 0 && a.cut < CUT.CLEAVE ? a.cut + 1 : CUT.FALL;
  a.charge = 1; a.guard = 0;
  a.wait = strokeOf(a.cut, wet).next;
  a.blows = (a.blows + 1) & 255;
}

/** The way someone aims, from the two angles sent with their input. */
export function aimAt(yaw: number, pitch: number, out: Vec3): Vec3 {
  const c = Math.cos(pitch);
  out.x = Math.sin(yaw) * c; out.y = Math.sin(pitch); out.z = Math.cos(yaw) * c;
  return out;
}

export type Struck = 'none' | 'sea' | 'ground' | 'wood';
/** Something of timber a ball can bury itself in. */
export interface Timber { def: ShipDef; pose: Pose }
const at: Vec3 = { x: 0, y: 0, z: 0 }, l: Vec3 = { x: 0, y: 0, z: 0 };
/** How far along a line the first wall or roof ashore is, or Infinity. They are thinner than a ball's step, so this is worked out exactly. */
function wallAhead(from: Vec3, dir: Vec3, range: number): number {
  let near = Infinity;
  for (const isle of ISLANDS) {
    if (Math.hypot(isle.x - from.x, isle.z - from.z) > isle.r + range) continue;
    for (const set of [isle.walls, isle.roofs]) for (const b of set) {
      let s0 = 0, s1 = range;
      for (const [o, v, lo, hi] of [[from.x, dir.x, b.x0, b.x1], [from.y, dir.y, b.bot, b.top], [from.z, dir.z, b.z0, b.z1]]) {
        if (Math.abs(v) < 1e-9) { if (o <= lo || o >= hi) s1 = -1; continue; }
        const p = (lo - o) / v, q = (hi - o) / v;
        s0 = Math.max(s0, Math.min(p, q)); s1 = Math.min(s1, Math.max(p, q));
      }
      if (s0 <= s1) near = Math.min(near, s0);
    }
  }
  return near;
}

/**
 * Follow a ball in a straight line until it meets the sea, land or a ship, or runs out of range. `end` is where it stopped.
 * A ship you begin inside, as in the hold, stops it at once.
 */
export function flyBall(from: Vec3, dir: Vec3, range: number, sea: (x: number, z: number) => number, ships: readonly Timber[], end: Vec3): Struck {
  const wall = wallAhead(from, dir, range), reach = Math.min(range, wall);
  let k: Struck = 'none', far = 0;
  const hit = (d: number): Struck => {
    at.x = from.x + dir.x * d; at.y = from.y + dir.y * d; at.z = from.z + dir.z * d;
    for (const s of ships) {
      if (Math.abs(at.x - s.pose.x) > 20 || Math.abs(at.z - s.pose.z) > 20) continue;
      worldToShip(s.pose, at.x, at.y, at.z, l);
      if (inHull(s.def, l.x, l.y, l.z)) return 'wood';
    }
    if (inRock(at)) return 'ground';
    return at.y < sea(at.x, at.z) ? 'sea' : 'none';
  };
  for (; far < reach && k === 'none'; ) { far = Math.min(reach, far + 0.4); k = hit(far); }
  // Close in on the surface, so splinters and splashes sit where they should.
  if (k !== 'none') for (let lo = Math.max(0, far - 0.4), n = 0; n < 5; n++) { const mid = (lo + far) / 2, m = hit(mid); if (m === 'none') lo = mid; else { far = mid; k = m; } }
  if (k === 'none' && wall < range) k = 'wood';
  end.x = from.x + dir.x * far; end.y = from.y + dir.y * far; end.z = from.z + dir.z * far;
  return k;
}

/** Does the line from `a` to `b` pass within `r` of an upright post at (x, z) from `y0` to `y1`? How far along, 0 to 1, or -1. */
export function passes(a: Vec3, b: Vec3, x: number, z: number, y0: number, y1: number, r: number): number {
  const dx = b.x - a.x, dz = b.z - a.z, fx = a.x - x, fz = a.z - z, A = dx * dx + dz * dz, B = fx * dx + fz * dz, C = fx * fx + fz * fz - r * r;
  // The stretch of the line that is inside the post's circle.
  let s0 = 0, s1 = 1;
  if (A < 1e-9) { if (C > 0) return -1; }
  else {
    const D = B * B - A * C;
    if (D < 0) return -1;
    const q = Math.sqrt(D);
    s0 = Math.max(0, (-B - q) / A); s1 = Math.min(1, (-B + q) / A);
    if (s0 > s1) return -1;
  }
  // And of that, the stretch between its foot and its head.
  const dy = b.y - a.y, lo = y0 - r, hi = y1 + r;
  if (Math.abs(dy) < 1e-9) return a.y >= lo && a.y <= hi ? s0 : -1;
  const t0 = (lo - a.y) / dy, t1 = (hi - a.y) / dy;
  s0 = Math.max(s0, Math.min(t0, t1)); s1 = Math.min(s1, Math.max(t0, t1));
  return s0 <= s1 ? s0 : -1;
}

/** Raiders on foot: how tough, how often each musket speaks (seconds, and how much that varies), how long he takes aim, how far he will try, how badly he shoots, and what it costs you. `flinch` is how long a wound keeps him from taking aim again. */
export const RAIDERS = { /** Four rifle balls to the body or two to the head fell any of them, the captain too, though he is a harder man. A little more than any of us has. */ health: 110, captain: 120, /** a blow that is the end of anybody, a cannonball for one */ felled: 100, /** how much more steel, boots and powder do to them than a ball of the same weight */ blow: 1.9, flinch: 1.2, /** seconds her cannon shoot worse after a gunner has been hit */ sore: 3, every: 5.5, vary: 4, aim: 1, range: 48, spread: 0.045, damage: 8, walk: 2.4, girth: 0.42, tall: 1.6, /** seconds a rifle must be on him before he sees it, how often he then ducks, for how long, how much shorter that makes him, and how long before he looks again */ sees: 0.45, wary: 0.5, low: 1.5, crouch: 0.85, bold: 3.5, /** seconds a fallen captain's wheel is left to itself before another man goes to it */ relief: 5 } as const;
/** Where they stand on her deck: the captain at his wheel, and three who cross to whichever side you are on. */
export const RAIDER_POSTS = (d: ShipDef): { x: number; y: number; z: number; crosses: boolean }[] => {
  const helm = d.stations[0];
  return [{ x: helm.x, y: helm.y, z: helm.z, crosses: false }, { x: 1.35, y: d.deck, z: -2.35, crosses: true }, { x: 1.05, y: d.deck, z: 4.25, crosses: true }, { x: 0.7, y: d.deck, z: 5.4, crosses: true }];
};
/** How far fore and aft of his place each may step, and how long he stays at one spot. */
const STEPS = [[0, 0], [-0.3, 0.35], [-0.5, 0.2], [-0.3, 0.9]] as const, STAYS = 3.4;
/** Nobody stands still to be shot at: where one of them has stepped to by now, in metres from his place. The same for whoever asks, so it need not be sent. */
export function sidestep(foe: number, man: number, t: number): number {
  const s = STEPS[man]; if (!s || !man) return 0;
  const k = Math.floor(t / STAYS + man * 0.37 + foe * 0.53), v = Math.sin(k * 12.9898 + man * 78.233 + foe * 37.7) * 437.585;
  return s[0] + (s[1] - s[0]) * (v - Math.floor(v));
}
/**
 * How they fight with cutlasses. `near`: metres at which they put up their muskets for steel. `pace`: how they close, as a share of a run. `at`: from how
 * far they strike, and `reach` how far that carries. `ring`: where those wait whose turn it is not, with no more than `most` at you at once.
 * `reel`: steps one stands open after a blow turned clean, and `flinch` after being cut. `firm`: steps before another cut can stop him in mid stroke.
 * `guards`: how often he has his blade up when one of yours is coming, for `up` steps, and `gives`: how much of a cut goes home while he is on his feet and moving.
 */
export const FENCE = { near: 6, pace: 0.72, at: 1.75, reach: 2.15, arc: 0.8, ring: 3.2, most: 2, reel: 62, flinch: 16, firm: 110, guards: 0.5, up: 26, gives: 0.4 } as const;
/** What is synced about them, in sixteen bits: a bit for each still standing, one for which side they are on, one each while they take aim, and one each with their heads down. */
export const MEN = { all: 15, port: 16, aim: 32, duck: 256 } as const;
