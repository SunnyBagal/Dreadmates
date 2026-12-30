import { FRAME, clamp, smoothstep, wrapAngle } from './constants.ts';
import type { Head } from './heads.ts';
import { LAIR, groundHeight, inland } from './islands.ts';

/**
 * What sleeps on the black island. The server moves them; the client only needs the numbers here to draw the same
 * blow at the same moment. Every blow is one act with a fixed shape in time: wind up, strike, stand open.
 * `touches` says who is in its way. The server hits by it, mates and pretend players step out by it, and the picture is drawn to it.
 */
export const GUARD = { /** A crab the size of a cart, living in a dead giant's skull. */ SKULLBACK: 0, /** A giant of wreck timber with a ship's bell for a head. */ BELLWARDEN: 1 } as const;
export const GUARD_NAMES = ['the Skullback', 'the Bellwarden'] as const;
export const ACT = {
  ASLEEP: 0, /** Half awake: a light in the eyes, and no more. Walk away and it sleeps again. */ STIRRING: 1, /** Getting up, for `wake` seconds. */ WAKING: 2, HUNTING: 3,
  /** Lost you. It stands and looks about, then goes home. */ SEARCHING: 4, HOMING: 5, DEAD: 6,
  /** The Skullback's blows. */ SNAP: 7, POUNCE: 8, /** The Bellwarden's. */ SMASH: 9, THROW: 10,
  /** The Bellwarden: the anchor swung level, all round him. Jump it, or be further off. */ REAP: 11,
  /** Head down and straight at you. */ RUSH: 12,
  /** He lifts the anchor, and thinks better of it. */ FEINT: 13,
  /** Both hands on the shank, stamping after you, swing upon swing. */ RAMPAGE: 14,
  /** Up, and down where you were. */ LEAP: 15,
  /** The chain round your middle, and in you come. */ PULL: 16,
  /** The Maelstrom: he turns with the chain out, and the wind of it draws you in. */ WHIRL: 17, /** Its last blow, which throws whoever is left. */ FLING: 18,
  /** The anchor's head into the ground, and a ring of fire runs out along it. */ RING: 19,
  /** A third of him gone: he throws his head back, and what comes after is worse. */ TURN: 20,
  /** Opened. On his knees, with the fire in his chest showing. */ REELING: 21,
  /** The Skullback: a turn on the spot with both claws out. */ RAKE: 22, /** Up as if to pounce, a hop back, and then it does. */ BALK: 23,
  /** Folded up under shell and timber, healing: whoever is shooting cannot be got at. */ COVER: 24,
} as const;

export interface Blow {
  /** Seconds of warning, of the blow itself, and of standing open after it. It stops turning to follow you `aim` seconds before it lands. */
  wind: number; strike: number; rest: number; aim: number;
  hurt: number;
  /** It is tried from this far off, to this far off. */
  from: number; to: number;
  /** A blow of many: seconds from one swing to the next. */
  beat?: number;
  /** Too much for one arm, or for any blade at all: that one can only be got away from. */
  heavy?: boolean; crush?: boolean;
  /** After it, his weak place shows. */
  open?: boolean;
  /** How hard it throws you, and up. */
  out?: number; up?: number;
}
export const BLOWS: Record<number, Blow> = {
  [ACT.SNAP]: { wind: 0.46, strike: 0.14, rest: 0.42, aim: 0.14, hurt: 22, from: 0, to: 2.8 },
  [ACT.RAKE]: { wind: 0.55, strike: 0.26, rest: 0.6, aim: 0.55, hurt: 22, from: 0, to: 2.9 },
  [ACT.POUNCE]: { wind: 0.6, strike: 0.34, rest: 0.62, aim: 0.16, hurt: 28, from: 3, to: 8.4, heavy: true },
  [ACT.BALK]: { wind: 0.5, strike: 0.22, rest: 0, aim: 0, hurt: 0, from: 2, to: 6 },
  [ACT.SMASH]: { wind: 0.85, strike: 0.14, rest: 0.85, aim: 0.24, hurt: 57, from: 0, to: 4, heavy: true },
  [ACT.REAP]: { wind: 0.62, strike: 0.24, rest: 0.75, aim: 0.3, hurt: 37, from: 0, to: 4.2 },
  [ACT.THROW]: { wind: 0.8, strike: 0.34, rest: 0.95, aim: 0.22, hurt: 44, from: 5, to: 15 },
  [ACT.RUSH]: { wind: 0.6, strike: 0.62, rest: 0.6, aim: 0.18, hurt: 37, from: 4, to: 11, heavy: true },
  [ACT.FEINT]: { wind: 0.52, strike: 0.1, rest: 0, aim: 0, hurt: 0, from: 0, to: 5 },
  [ACT.RAMPAGE]: { wind: 0.95, strike: 2.4, rest: 2.3, aim: 0, hurt: 35, from: 0, to: 10, beat: 0.6, heavy: true, open: true },
  [ACT.LEAP]: { wind: 0.6, strike: 0.86, rest: 0.8, aim: 0.02, hurt: 51, from: 5, to: 15, crush: true, up: 4.5 },
  [ACT.PULL]: { wind: 0.75, strike: 0.3, rest: 0.9, aim: 0.2, hurt: 11, from: 5, to: 17, out: 0, up: 0 },
  [ACT.WHIRL]: { wind: 1.3, strike: 4.2, rest: 0, aim: 0, hurt: 22, from: 0, to: 11, beat: 0.6, heavy: true },
  [ACT.FLING]: { wind: 0.55, strike: 0.14, rest: 3, aim: 0.55, hurt: 46, from: 0, to: 99, crush: true, open: true, out: 5.8, up: 6 },
  [ACT.RING]: { wind: 0.8, strike: 1.3, rest: 0.55, aim: 0.8, hurt: 33, from: 0, to: 12, crush: true, up: 4 },
  [ACT.TURN]: { wind: 1.7, strike: 0.14, rest: 0.7, aim: 1.7, hurt: 15, from: 0, to: 99, crush: true, out: 5.8, up: 5 },
};
/** How far each blow reaches and how wide it is, in metres. */
export const SWEEP = {
  snap: 2.9, snapArc: 1, rake: 2.9, pounce: 7.6, pounceWide: 1.25, balk: 2.2, smashOut: 2.5, smashWide: 2.15, throwFar: 15, throwWide: 0.95,
  reap: 4.5, /** Feet this far off the ground are over it. */ hop: 0.5, rush: 10.5, rushWide: 1.7, rampage: 4, rampageArc: 1.45, /** Seconds of each swing that hurt. */ swing: 0.2,
  leap: 15, land: 3.3, pull: 17, pullWide: 0.8, whirl: 4.6, fling: 6.6, ring: 13.5, ringFrom: 1.3, ringWide: 0.5, ringHop: 0.3, turn: 5.5,
} as const;
/** His parts: below these shares of his health he changes. */
export const PARTS = [2 / 3, 1 / 3] as const;
/** What each part does to his blows: how much of the warning and of the rest is left, and how many swings a rampage has. */
const PACE = [{ wind: 1, rest: 1, swings: 4, whirl: 0 }, { wind: 0.94, rest: 0.88, swings: 5, whirl: 6 }, { wind: 0.88, rest: 0.78, swings: 7, whirl: 8 }] as const;
const PACED: Record<number, Blow>[] = PACE.map((k) => Object.fromEntries(Object.entries(BLOWS).map(([act, b]) => {
  const swings = +act === ACT.RAMPAGE ? k.swings : +act === ACT.WHIRL ? k.whirl || 6 : 0;
  // His great moves leave him open as long as ever: that is the crew's chance.
  return [act, { ...b, wind: Math.max(0.45, b.wind * k.wind), rest: b.open ? b.rest : b.rest * k.rest, strike: swings ? swings * b.beat! : b.strike }];
})));
/** A blow as it is in this part of the fight. `undefined` for an act that is no blow. */
export const blowOf = (act: number, part = 0): Blow | undefined => PACED[part]?.[act];

export interface GuardKind {
  health: number; speed: number; /** Radians a second. */ turn: number;
  /** Its own width, and the upright cylinder a shot or a blade can hit. */
  body: number; r: number; low: number; high: number;
  /** How near you may come before it stirs, and seconds of that before it wakes. */
  notice: number; patience: number; wake: number;
  /** The lowest ground it will stand on, and how high it floats beyond that, if it can swim. */
  wade: number; floats?: number;
  /** How far out from the waterline it can still get at you. */
  reach: number;
  blows: number[];
}
export const GUARDS: GuardKind[] = [
  { health: 260, speed: 6.3, turn: 6, body: 0.85, r: 1.05, low: 0, high: 1.75, notice: 7.5, patience: 2.2, wake: 1.1, wade: -9, floats: -0.62, reach: 17, blows: [ACT.SNAP, ACT.RAKE, ACT.POUNCE, ACT.BALK] },
  { health: 8200, speed: 4.3, turn: 2.8, body: 1.05, r: 1, low: 0, high: 3.5, notice: 9, patience: 2.6, wake: 2.2, wade: -0.95, reach: 14, blows: [ACT.SMASH, ACT.REAP, ACT.THROW, ACT.RUSH, ACT.FEINT, ACT.RAMPAGE, ACT.LEAP, ACT.PULL, ACT.WHIRL, ACT.FLING, ACT.RING, ACT.TURN] },
];
/** How much faster he walks and turns in each part. */
export const HASTE = [1, 1.1, 1.2] as const;

/** Where its feet are: on the ground, or for one that swims, no deeper than it floats. */
export const footing = (kind: number, x: number, z: number): number => Math.max(groundHeight(x, z), GUARDS[kind].floats ?? -99);

/** How far along a pounce it has got, 0 to 1. */
export const leap = (t: number): number => smoothstep(0, 1, t);
/** How far out the anchor is, in metres, `t` seconds after it was let go: out in a blink, then dragged back along the ground. The chain waits a little, for word to come that it has somebody. */
export function anchorOut(t: number, act: number = ACT.THROW, part = 0): number {
  const b = blowOf(act, part)!, far = act === ACT.PULL ? SWEEP.pull : SWEEP.throwFar;
  if (t <= 0) return 0;
  return t < b.strike ? far * Math.sin((t / b.strike) * Math.PI / 2) : far * (1 - smoothstep(b.strike + (act === ACT.PULL ? 0.4 : 0.15), b.strike + b.rest * 0.95, t));
}
/** How far it has carried itself `t` seconds after the warning ended. `out` is how far this leap goes. */
export function carried(act: number, t: number, strike: number, out: number): number {
  const s = clamp(t / strike, 0, 1);
  return act === ACT.POUNCE || act === ACT.LEAP ? leap(s) * out : act === ACT.RUSH ? SWEEP.rush * (s * 0.35 + 0.65 * leap(s)) : act === ACT.BALK ? -SWEEP.balk * leap(s) : 0;
}
export const ringAt = (t: number): number => SWEEP.ringFrom + (SWEEP.ring - SWEEP.ringFrom) * clamp(t / BLOWS[ACT.RING].strike, 0, 1);
/** Seconds into one swing of a blow of many. */
export const swingAt = (b: Blow, t: number): number => (b.beat ? t % b.beat : t);

/**
 * Is somebody in the way of a blow, `t` seconds after its warning ended? They stand `out` ahead of it, `off` to its left and `up` above its feet.
 */
export function touches(act: number, b: Blow, t: number, out: number, off: number, up: number): boolean {
  if (t < 0 || t > b.strike + 1e-6 || up > 2.6 || up < -2.6) return false;
  const far = Math.hypot(out, off);
  switch (act) {
    case ACT.SNAP: return far < SWEEP.snap && Math.abs(Math.atan2(off, out)) < SWEEP.snapArc;
    case ACT.RAKE: return far < SWEEP.rake;
    case ACT.POUNCE: return far < SWEEP.pounceWide;
    case ACT.SMASH: return Math.hypot(out - SWEEP.smashOut, off) < SWEEP.smashWide;
    case ACT.REAP: return far < SWEEP.reap && up < SWEEP.hop;
    case ACT.RUSH: return far < SWEEP.rushWide;
    // Each swing comes round late in its beat, so every one of them can be seen coming.
    case ACT.RAMPAGE: return swingAt(b, t) > b.beat! - SWEEP.swing && far < SWEEP.rampage && Math.abs(Math.atan2(off, out)) < SWEEP.rampageArc;
    case ACT.LEAP: return t > b.strike - 0.05 && far < SWEEP.land;
    case ACT.WHIRL: return swingAt(b, t) > b.beat! - SWEEP.swing && far < SWEEP.whirl;
    case ACT.FLING: return far < SWEEP.fling && up < SWEEP.hop;
    case ACT.RING: return Math.abs(far - ringAt(t)) < SWEEP.ringWide && up < SWEEP.ringHop;
    case ACT.TURN: return far < SWEEP.turn;
    case ACT.THROW: return out > 0 && out < SWEEP.throwFar * Math.sin(t / b.strike * Math.PI / 2) + 0.5 && Math.abs(off) < SWEEP.throwWide;
    case ACT.PULL: return out > 0 && out < SWEEP.pull * Math.sin(t / b.strike * Math.PI / 2) + 0.5 && Math.abs(off) < SWEEP.pullWide;
    default: return false;
  }
}

/** Where its head is: `out` ahead of its middle and `up` from its feet, and how big. It goes down with him when he is opened. */
export function headAt(kind: number, act: number, age: number, part: number, hold: number, at: Head): Head {
  const low = act <= ACT.STIRRING || act === ACT.COVER;
  if (kind === GUARD.SKULLBACK) { at.out = 0.76; at.y = low ? 0.5 : 1.02; at.r = 0.42; at.trunk = 0.8; at.neck = low ? 1.2 : 1.7; return at; }
  const b = blowOf(act, part), down = act === ACT.REELING ? smoothstep(0, 0.35, age) : b?.open ? smoothstep(0.1, 0.5, age - hold - b.wind - b.strike) : 0, smash = act === ACT.SMASH ? smoothstep(0, 0.1, age - hold - b!.wind) * (1 - smoothstep(0.5, 0.8, age - hold - b!.wind)) : 0;
  at.out = low ? 1.18 : 0.58 + 0.45 * Math.max(down, smash); at.y = low ? 1.31 : 2.92 - 1.17 * down - 0.85 * smash; at.r = 0.55; at.trunk = 0.75; at.neck = low ? 1.2 : 2.5 - 1.1 * down - 0.6 * smash;
  return at;
}

/** What a player's step is told of them, as synced. `wind` is 0 for none, or `TUG.whirl`, or whom the chain has: their slot plus one. */
export interface Drawing { x: number; z: number; wind: number }
export const TUG = { whirl: 255, /** From how far the whirl draws, and metres a second near the middle. */ far: 15, pace: 3.2, /** The chain's pace, and how near it brings you. */ chain: 5.4, near: 2.6 } as const;
/** Is there a rock between two points? Behind one there is no wind, and he loses sight of you. */
export function hidden(ax: number, az: number, bx: number, bz: number, wide = 0.05, posts: Iterable<{ x: number; z: number; r: number }> = LAIR.posts): boolean {
  const dx = bx - ax, dz = bz - az, dd = dx * dx + dz * dz || 1;
  for (const o of posts) {
    const t = clamp(((o.x - ax) * dx + (o.z - az) * dz) / dd, 0, 1);
    if (o.r > 0.3 && Math.hypot(ax + dx * t - o.x, az + dz * t - o.z) < o.r - wide) return true;
  }
  return false;
}
/**
 * The wind of the whirl and the pull of the chain on one player, before their own step. Both ends run it, so being dragged is as smooth as walking.
 * Never more than 10 cm a step. In the lee of a rock the wind does not reach.
 */
export function drag(guards: ArrayLike<Drawing> | undefined, p: { slot?: number; frame: number; x: number; y: number; z: number; vx: number; vz: number }, dt: number): boolean {
  if (!guards || (p.frame !== FRAME.LAND && p.frame !== FRAME.WATER)) return false;
  for (let i = 0; i < guards.length; i++) {
    const g = guards[i];
    if (!g.wind) continue;
    const dx = g.x - p.x, dz = g.z - p.z, far = Math.hypot(dx, dz);
    if (g.wind === TUG.whirl) {
      if (far > TUG.far || far < 1.6 || (p.frame === FRAME.WATER && p.y < -2.6) || hidden(g.x, g.z, p.x, p.z)) continue;
      const by = Math.min(far - 1.5, TUG.pace * (1 - 0.5 * smoothstep(5, TUG.far, far)) * dt);
      p.x += dx / far * by; p.z += dz / far * by;
    } else if (g.wind === (p.slot ?? -1) + 1) {
      if (far < TUG.near) continue;
      p.vx *= 0.3; p.vz *= 0.3;
      const by = Math.min(far - TUG.near, TUG.chain * dt);
      p.x += dx / far * by; p.z += dz / far * by;
    } else continue;
    return true;
  }
  return false;
}

/** Can one of this kind get at somebody here? Ashore, wading, or swimming near the beach. Never up on a deck. */
export const within = (kind: number, p: { frame: number; x: number; y: number; z: number }): boolean => {
  if (p.frame !== FRAME.LAND && p.frame !== FRAME.WATER) return false;
  if (Math.hypot(p.x - LAIR.x, p.z - LAIR.z) > LAIR.r * 1.2 + GUARDS[kind].reach) return false;
  if (p.frame === FRAME.WATER && p.y < -3) return false;
  return inland(LAIR, p.x, p.z) > -GUARDS[kind].reach && (p.frame === FRAME.WATER || p.y - groundHeight(p.x, p.z) < 3);
};
/** The angle from the way it faces to a point, and how far. */
export const bearing = (g: { x: number; z: number; yaw: number }, x: number, z: number): number => wrapAngle(Math.atan2(x - g.x, z - g.z) - g.yaw);

export const LAIR_AT = { x: LAIR.x + LAIR.lair!.x, z: LAIR.z + LAIR.lair!.z, r: LAIR.lair!.r } as const;
export const GUARD_POSTS = LAIR.lair!.guards.map((g) => ({ kind: g.kind, x: LAIR.x + g.x, z: LAIR.z + g.z, yaw: g.yaw }));
