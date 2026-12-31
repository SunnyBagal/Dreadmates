import { BTN, FRAME, GRAVITY, approach, clamp, onFoe, smoothstep } from './constants.ts';
import { RAIDER, STATION, deckHeight, holdCeiling, houseCeiling, inHouse, holdHalfWidth, hullHalfWidth, mastLadder, onSprit, overOpening, overSprit, railLift, railTop, solidTop, spritTop, stationById, type Ladder, type ShipDef, type Station } from './ship.ts';
import { PIER, islandAt, landFloor, type Island } from './islands.ts';
import { ROCKS } from './sailing.ts';
import { BODY, offWrecks, seaBed, stackWidth, swell } from './deep.ts';
import { layOf, traverseOf } from './combat.ts';
import { DASH, WARD, lunging } from './blade.ts';
import { stepArms, type Arms } from './weapons.ts';
import { DAZE, STREAM, bursting, dazed, reeling, rising, flying, stepAble, stepRope, type Able } from './able.ts';

export interface PlayerState extends Partial<Arms>, Partial<Able> {
  /** Their place in the crew. */
  slot?: number;
  frame: number;
  /** Feet. On the ship: ship-local. In the water: world x and z, with y measured from the wave surface. Ashore: world, with y from the resting sea. */
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  grounded: boolean;
  /** Station in use, or one of the CLIMB values. */
  station: number;
  /** What the hands are doing at a station: wheel angle and throttle, sail amount and trim, anchor, or a gun's aim. */
  ctl: number; ctl2: number;
  /** Buttons held last step, to spot a fresh press. */
  held: number;
  /** What they are carrying, one of LOAD. It slows them down, so prediction has to know. */
  load: number;
  /** Where they are looking, relative to the frame they are in. */
  yaw: number; pitch: number;
}
export interface PlayerInput {
  mx: number; mz: number; yaw: number; pitch: number; buttons: number;
  /** What they want in hand, one of ITEM. */
  item?: number;
  /** Buttons that did not fit in `buttons`. See HANDS. */
  hands?: number;
  /** The way their crosshair points in the world, whatever their view does about the ship's tilt. */
  aimYaw?: number; aimPitch?: number;
  /** The moment they were looking at, in sixtieths of a second, wrapped at 65536. A shot is judged against that moment. */
  seen?: number;
}

export const PLAYER = {
  height: 1.7, radius: 0.3, step: 0.45, walk: 4.6, jump: 6.4, swim: 3.4,
  /** Feet depth when floating with the head out. */
  float: -1.22,
  reach: 1.9, ladderReach: 3.4,
} as const;
const WHEEL_RATE = 1.9, SPRING_RATE = 2.6, SAIL_RATE = 0.42, TRIM_RATE = 0.7, HAUL_RATE = 0.24, DROP_RATE = 0.9, CLIMB_RATE = 3.3, PEDAL_RATE = 4;

/** What can be in someone's arms, and how much of their speed it leaves them. */
export const LOAD = { NONE: 0, CHEST: 1, CRATE: 2, /** Never in the arms: it goes straight to the larder. */ FRUIT: 3, /** Goods to sell. */ BARREL: 4, /** Gunpowder: worth a lot, and it goes up. */ POWDER: 5, /** The bailing bucket, empty and full. Never sold. */ BUCKET: 6, BUCKET_FULL: 7, /** A small chest. */ COFFER: 8, /** The guarded hoard of the black island. */ HOARD: 9, /** A bundle of repair planks. */ PLANKS: 10, /** What the islands hide: see `riches.ts`. A cask that floats, a sack the sea spoils, bars that weigh you down, a shell of pearls, and an idol that breaks if you fall with it. */ RUM: 11, SPICE: 12, SILVER: 13, PEARLS: 14, RELIC: 15, /** The fire opal of Cinderhorn: worth more than a chest, and too hot to hold for long. */ OPAL: 16 } as const;
const PACE: Record<number, number> = { [LOAD.CHEST]: 0.9, [LOAD.CRATE]: 0.9, [LOAD.BARREL]: 0.9, [LOAD.POWDER]: 0.9, [LOAD.COFFER]: 0.95, [LOAD.HOARD]: 0.75, [LOAD.PLANKS]: 0.9, [LOAD.BUCKET_FULL]: 0.95, [LOAD.RUM]: 0.9, [LOAD.SPICE]: 0.97, [LOAD.SILVER]: 0.72, [LOAD.RELIC]: 0.85, [LOAD.OPAL]: 0.92 };
const ease = (p: PlayerState): number => (PACE[p.load] ?? 1) * (p.guard ? WARD.pace : 1);

export const isClimbing = (station: number): boolean => station >= STATION.CLIMB_PORT;

/** The input of somebody whose head is ringing: half as fast, and not where they meant to go. Field by field, as below. */
const GIDDY: PlayerInput = { mx: 0, mz: 0, yaw: 0, pitch: 0, buttons: 0 };
function giddy(p: PlayerState, i: PlayerInput): PlayerInput {
  const pace = 1 - (1 - DAZE.pace) * dazed(p);
  Object.assign(GIDDY, { mx: i.mx * pace + reeling(p) * DAZE.reel, mz: i.mz * pace, yaw: i.yaw, pitch: i.pitch, buttons: i.buttons });
  return GIDDY;
}
/** The input of somebody knocked out. Field by field: the server's inputs are schema objects, and spreading one loses its fields. */
const LIMP: PlayerInput = { mx: 0, mz: 0, yaw: 0, pitch: 0, buttons: 0 };
const limp = (i: PlayerInput): PlayerInput => { LIMP.yaw = i.yaw; LIMP.pitch = i.pitch; return LIMP; };
/**
 * One fixed step for one player. Depends only on the player's own state and input, and the shape of
 * their ship, or the raider's while they are aboard her: never on where the ship is, so the client can replay it and always reach the server's answer.
 * `low` is how far the tide has fallen where they are, in metres: nothing at all anywhere but round one island (see `tides.ts`).
 */
export function stepPlayer(d: ShipDef, p: PlayerState, i: PlayerInput, dt: number, low = 0): void {
  const pressed = i.buttons & ~p.held;
  p.held = i.buttons;
  p.yaw = i.yaw;
  p.pitch = i.pitch;
  stepArms(p, i, pressed);
  stepAble(p, i, pressed);
  if (p.daze) { if (p.station === STATION.NONE) i = giddy(p, i); p.daze--; }
  if (p.station === STATION.ROPE) return stepRope(onFoe(p.frame) ? RAIDER : d, p, i, pressed, dt);
  if (p.frame === FRAME.WATER) return stepSwimmer(p, i, pressed, dt, low);
  if (onFoe(p.frame)) d = RAIDER;
  if (p.frame === FRAME.LAND) return stepLand(p, p.station === STATION.DOWN ? limp(i) : i, dt, low);
  if (p.station === STATION.DOWN) return stepDeck(d, p, limp(i), dt);
  if (p.station === STATION.CLIMB_MAST) {
    if (pressed & (BTN.USE | BTN.JUMP)) p.station = STATION.NONE;
    else return stepMast(d, p, i, dt);
  }
  if (p.station === STATION.CLIMB_HULL) {
    if (i.mz < 0 && !(i.buttons & BTN.JUMP) && p.y < railTop(d, p.z)) p.station = STATION.NONE;
    else return stepHull(d, p, dt);
  }
  if (isClimbing(p.station)) return stepClimb(d, p, dt);
  if (p.station !== STATION.NONE) {
    if (pressed & (BTN.USE | BTN.JUMP)) p.station = STATION.NONE;
    else return stepStation(d, p, i, dt);
  }
  stepDeck(d, p, i, dt);
}

function stepStation(d: ShipDef, p: PlayerState, i: PlayerInput, dt: number): void {
  const s = stationById(d, p.station);
  if (!s) { p.station = STATION.NONE; return; }
  p.x = s.x; p.y = s.y; p.z = s.z;
  p.vx = p.vy = p.vz = 0;
  p.grounded = true;
  if (s.id === STATION.HELM) {
    // Like driving: the wheel turns only while you hold it, and springs back when you let go.
    const turning = clamp(i.mx, -1, 1);
    p.ctl = approach(p.ctl, turning, (turning * p.ctl > 0 ? WHEEL_RATE : SPRING_RATE) * dt);
    p.ctl2 = approach(p.ctl2, clamp(i.mz, -1, 1), PEDAL_RATE * dt);
  }
  else if (s.id === STATION.SAIL) {
    p.ctl = clamp(p.ctl + i.mz * SAIL_RATE * dt, 0, 1);
    p.ctl2 = clamp(p.ctl2 - i.mx * TRIM_RATE * dt, -1, 1);
  } else if (d.cannons[s.id - STATION.CANNON]) {
    p.ctl = traverseOf(d.cannons[s.id - STATION.CANNON], i.yaw);
    p.ctl2 = layOf(d.cannons[s.id - STATION.CANNON], i.pitch);
  } else if (s.id === STATION.CAPSTAN) {
    p.ctl = clamp(p.ctl - (i.mz > 0 ? HAUL_RATE : i.mz < 0 ? -DROP_RATE : 0) * dt, 0, 1);
  }
}

/** Up and down the mast ladder at your own pace. */
function stepMast(d: ShipDef, p: PlayerState, i: PlayerInput, dt: number): void {
  const at = mastLadder(d);
  p.vx = p.vy = p.vz = 0;
  p.grounded = false;
  p.x = approach(p.x, at.x, 3 * dt);
  p.z = approach(p.z, at.z, 3 * dt);
  p.y = clamp(p.y + Math.sign(i.mz) * CLIMB_RATE * dt, d.deck, d.nest.y);
  if ((i.mz > 0 && p.y >= d.nest.y) || (i.mz < 0 && p.y <= d.deck)) {
    p.station = STATION.NONE;
    p.grounded = true;
  }
}

function stepClimb(d: ShipDef, p: PlayerState, dt: number): void {
  const l = d.ladders[p.station - STATION.CLIMB_PORT];
  const over = railTop(d, l.z) + 0.05;
  p.vx = p.vy = p.vz = 0;
  p.grounded = false;
  p.z = approach(p.z, l.z, 3 * dt);
  if (p.y < over) {
    p.x = approach(p.x, l.x, 3 * dt);
    p.y = Math.min(over, p.y + 2.9 * dt);
    return;
  }
  p.x -= l.side * 3.4 * dt;
  if (Math.abs(p.x) <= hullHalfWidth(d, l.z) - 0.75) p.station = STATION.NONE;
}

/** Going up the side: metres a second up, sideways to find a handhold, and in over the rail. Together under 10 cm a step. */
const HULL = { up: 5, along: 3, over: 4.8, off: 0.32, grab: 0.8 } as const;
/** The nearest spot on deck to someone outside, a pace in from the rail. */
export function aboardAt(d: ShipDef, x: number, z: number, out: { x: number; z: number }): { x: number; z: number } {
  out.z = clamp(z, d.stern + 0.7, d.bow - 1);
  const w = Math.max(0, hullHalfWidth(d, out.z) - 0.6);
  out.x = clamp(x, -w, w);
  return out;
}
const spot = { x: 0, z: 0 };
/** Deeper than this beside her and you are diving, not boarding. */
const GRIP = -2.6;
/**
 * Has a swimmer here, in the ship's own space, got hold of the hull? They need only touch it and want to go up:
 * swim at it (`dx`, `dz` is where they are heading), or hold `jump` without swimming away.
 */
export function grabsHull(d: ShipDef, p: { x: number; y: number; z: number }, dx: number, dz: number, jump: boolean): boolean {
  if (p.y < GRIP || p.y > railTop(d, p.z)) return false;
  const z = clamp(p.z, d.stern + 0.01, d.bow - 0.01), far = Math.hypot(Math.max(0, Math.abs(p.x) - hullHalfWidth(d, z)), p.z - z);
  if (far > HULL.grab) return false;
  aboardAt(d, p.x, p.z, spot);
  const to = dx * (spot.x - p.x) + dz * (spot.z - p.z);
  return to > 0.2 * Math.hypot(spot.x - p.x, spot.z - p.z) || (jump && to >= 0);
}
/** Straight up the side from wherever you took hold, over the rail, and down onto the deck. */
function stepHull(d: ShipDef, p: PlayerState, dt: number): void {
  const over = railTop(d, p.z) + 0.05, side = p.x < 0 ? -1 : 1;
  p.vx = p.vy = p.vz = 0;
  p.grounded = false;
  if (p.y < over) {
    if (p.z < d.stern) p.z = approach(p.z, d.stern - HULL.off, HULL.along * dt);
    else if (p.z < d.bow) p.x = approach(p.x, side * (hullHalfWidth(d, p.z) + HULL.off), HULL.along * dt);
    p.y = Math.min(over, p.y + HULL.up * dt);
    return;
  }
  aboardAt(d, p.x, p.z, spot);
  const dx = spot.x - p.x, dz = spot.z - p.z, far = Math.hypot(dx, dz), by = HULL.over * dt;
  if (far > by) { p.x += (dx / far) * by; p.z += (dz / far) * by; return; }
  p.x = spot.x; p.z = spot.z;
  p.station = STATION.NONE;
}

/** Walk direction from the view angle. The view looks along (sin yaw, cos yaw), and +x is to the left. */
function wish(p: PlayerState, i: PlayerInput, speed: number, accel: number, dt: number): void {
  if (p.grounded && lunging(p)) {
    // The step behind the point. Steering waits until it is over.
    const k = 1 - Math.exp(-24 * dt);
    p.vx += (Math.sin(i.yaw) * DASH - p.vx) * k; p.vz += (Math.cos(i.yaw) * DASH - p.vz) * k;
    return;
  }
  let f = i.mz, r = i.mx;
  const n = Math.hypot(f, r);
  if (n > 1) { f /= n; r /= n; }
  const s = Math.sin(i.yaw), c = Math.cos(i.yaw);
  const k = 1 - Math.exp(-accel * dt);
  p.vx += ((s * f - c * r) * speed - p.vx) * k;
  p.vz += ((c * f + s * r) * speed - p.vz) * k;
}

function stepDeck(d: ShipDef, p: PlayerState, i: PlayerInput, dt: number): void {
  const w = hullHalfWidth(d, p.z);
  const overboard = Math.abs(p.x) > w + 0.2 || p.z < d.stern || p.z > d.bow;
  if (overboard && p.y < -0.9) {
    // In the water, but the server has not moved us to the water frame yet. Float and wait.
    p.vx *= 0.9; p.vz *= 0.9; p.vy = 0;
    p.y = approach(p.y, PLAYER.float, 2 * dt);
    p.grounded = false;
    return;
  }
  // Coming down on it from a jump, your feet look for it too.
  const spar = (p.grounded || p.vy < 0) && onSprit(d, p);
  wish(p, i, PLAYER.walk * ease(p) * (spar && p.grounded ? SPAR.pace : 1), p.grounded ? 16 : flying(p) ? 0.4 : 3.5, dt);
  if (spar) balance(p, i, dt);
  // Standing still on deck is quite still. Otherwise the last of it fades for ever, and everyone is told of it thirty times a second.
  if (!i.mx && !i.mz && Math.abs(p.vx) + Math.abs(p.vz) < 0.001) p.vx = p.vz = 0;
  if (p.grounded && i.buttons & BTN.JUMP) { p.vy = PLAYER.jump; p.grounded = false; }
  const x = p.x, y = p.y, z = p.z;
  p.vy -= GRAVITY * dt;
  p.x += p.vx * dt;
  p.z += p.vz * dt;
  p.y += p.vy * dt;
  collide(d, p, x, z);

  settle(p, y, floorAt(d, p.x, p.z, p.y));
}
/** Out on the bowsprit: how much of your speed it leaves you, how squarely you must go for its side to step off, and how quickly your feet find its middle again. */
const SPAR = { pace: 0.6, off: 0.8, home: 5, most: 1 } as const;
/** Walking along the spar, near enough, your feet keep to it. Turn to its side and walk, and off you go. */
function balance(p: PlayerState, i: PlayerInput, dt: number): void {
  const n = Math.hypot(i.mx, i.mz), aside = Math.abs(Math.sin(i.yaw) * i.mz - Math.cos(i.yaw) * i.mx);
  if (!n || lunging(p) || aside > SPAR.off * n) return;
  p.vx += (clamp(-p.x * SPAR.home, -SPAR.most, SPAR.most) - p.vx) * (1 - Math.exp(-24 * dt));
}
/** Come to rest on `floor`, or keep falling. `y` is where this step began. */
function settle(p: PlayerState, y: number, floor: number): void {
  if (p.y <= floor || (p.grounded && p.vy <= 0 && p.y - floor < PLAYER.step)) {
    // Landing stops you dead. Steps up and down are eased, so you never pop from one height to another.
    p.y = y >= floor - 1e-4 ? Math.max(floor, p.grounded ? y - EASE : floor) : Math.min(floor, Math.max(p.y, y + EASE));
    p.vy = 0;
    p.grounded = true;
  } else p.grounded = false;
}

/** The most anything may move you in one step, beyond your own walking. */
const EASE = 0.1;
/** Keep `v` at or below `lim`. Walk into it and you stop; if you were already past it, you are eased back, not thrown. */
const below = (v: number, was: number, lim: number): number =>
  v <= lim ? v : was <= lim + 1e-6 ? lim : Math.max(lim, Math.min(v, was) - EASE);
const above = (v: number, was: number, lim: number): number => -below(-v, -was, -lim);
/** How close to the top of the rail counts as being over it. */
const RAIL = 0.25;
/** The top of the bowsprit's foot is this far within reach of whoever has jumped the rail in her bows. */
const SPRING = 0.85;
/** Outboard of the middle of the rail, all the way round. */
const outboard = (d: ShipDef, x: number, z: number): boolean =>
  Math.abs(x) > hullHalfWidth(d, z) - 0.05 || z < d.stern + 0.12 || z > d.bow - 0.45;

/** `x` and `z` are where this step began. */
export function collide(d: ShipDef, p: PlayerState, x: number, z: number): void {
  const r = PLAYER.radius, out = outboard(d, p.x, p.z);
  if (!out) for (const s of d.solids) {
    if (p.x <= s.x0 - r || p.x >= s.x1 + r || p.z <= s.z0 - r || p.z >= s.z1 + r) continue;
    if (p.y + PLAYER.height <= s.bot || p.y >= solidTop(s, p.z) - PLAYER.step) continue;
    // Corners are round, so you slide off them instead of catching.
    const cx = p.x - clamp(p.x, s.x0, s.x1), cz = p.z - clamp(p.z, s.z0, s.z1);
    if (cx !== 0 && cz !== 0) {
      const far = Math.hypot(cx, cz), nx = cx / far, nz = cz / far, into = p.vx * nx + p.vz * nz, by = Math.min(r - far, EASE);
      if (by <= 0) continue;
      p.x += nx * by; p.z += nz * by;
      if (into < 0) { p.vx -= nx * into; p.vz -= nz * into; }
      continue;
    }
    const l = p.x - (s.x0 - r), rt = s.x1 + r - p.x, b = p.z - (s.z0 - r), f = s.z1 + r - p.z;
    const min = Math.min(l, rt, b, f), by = Math.min(min, EASE);
    if (min === l) { p.x -= by; p.vx = Math.min(0, p.vx); }
    else if (min === rt) { p.x += by; p.vx = Math.max(0, p.vx); }
    else if (min === b) { p.z -= by; p.vz = Math.min(0, p.vz); }
    else { p.z += by; p.vz = Math.max(0, p.vz); }
  }
  // The crow's nest has its own rail. Jump it and you are on your way down.
  const n = d.nest, mx = p.x - d.mast.x, mz = p.z - d.mast.z, far = Math.hypot(mx, mz);
  if (p.y > n.y - 0.3 && p.y < n.y + n.rail - 0.1 && far < n.r && far > n.r - r) {
    const to = below(far, Math.hypot(x - d.mast.x, z - d.mast.z), n.r - r);
    p.x = d.mast.x + (mx / far) * to;
    p.z = d.mast.z + (mz / far) * to;
  }

  const a = Math.abs(p.x), side = Math.sign(p.x) || 1, was = side * x, h = d.hold;
  if (!out && p.y < d.deck - PLAYER.step) {
    // Below deck: the hull's sides, a bulkhead at each end, and the deck overhead.
    p.z = above(below(p.z, z, h.z1 - r), z, h.z0 + r);
    p.x = side * below(a, was, Math.max(0, holdHalfWidth(d, p.z, h.floor + 0.25) - r));
    if (overOpening(d, p.x, p.z)) return;
    let top = holdCeiling(d, p.z) - 0.02 - PLAYER.height;
    // Too tall for where you are heading, as when jumping under the edge of the hatch: that is a wall.
    if (p.y > top + EASE) {
      p.x = x; p.z = z; p.vx = p.vz = 0;
      if (overOpening(d, x, z)) return;
      top = holdCeiling(d, z) - 0.02 - PLAYER.height;
    }
    if (p.y > top) { p.y = Math.max(h.floor, top, p.y - EASE); p.vy = Math.min(0, p.vy); }
    return;
  }
  // In the house, the quarterdeck is overhead.
  if (!out && inHouse(d, p.y, p.z)) {
    const top = houseCeiling(d) - PLAYER.height;
    // Jumping at the doorway, you meet the beam over it.
    if (p.y > top && z >= d.quarterZ) { p.x = x; p.z = z; p.vx = p.vz = 0; return; }
    if (p.y > top) { p.y = Math.max(d.deck, top, p.y - EASE); p.vy = Math.min(0, p.vy); }
  }
  if (p.y >= railTop(d, p.z) - RAIL) return;
  // Below the top of the rail, you belong to whichever side of it you are on.
  if (!out) {
    p.z = above(below(p.z, z, d.bow - 0.9), z, d.stern + 0.55);
    p.x = side * below(a, was, Math.max(0, hullHalfWidth(d, p.z) - 0.5));
    return;
  }
  if (p.z < d.stern - r || p.z > d.bow + 0.1) return;
  const w = hullHalfWidth(d, p.z);
  if (a > w - 0.05) p.x = side * above(a, was, w + r);
  else if (p.z < 0) p.z = below(p.z, z, d.stern - r);
  else p.z = above(p.z, z, d.bow + 0.1);
}

export function floorAt(d: ShipDef, x: number, z: number, y: number): number {
  // Anything up to here is a step you can take. Higher than that is a wall or a ceiling.
  const reach = y + PLAYER.step + 0.25;
  if (d.nest.y <= y + 0.3 && Math.hypot(x - d.mast.x, z - d.mast.z) < d.nest.r) return d.nest.y;
  if (overSprit(d, x, z)) { const top = spritTop(d, z); if (top <= y + SPRING) return top; }
  if (z < d.stern || z > d.bow) return -Infinity;
  const w = hullHalfWidth(d, z), a = Math.abs(x), h = d.hold;
  if (a > w + 0.12) return -Infinity;
  if ((a > w - 0.2 || z < d.stern + 0.3) && railTop(d, z) <= y + RAIL + 0.01) return railTop(d, z) + railLift(d, z);
  if (outboard(d, x, z)) return -Infinity;
  let floor = z > h.z0 && z < h.z1 ? h.floor : d.deck;
  if (d.deck <= reach && !overOpening(d, x, z)) floor = d.deck;
  if (deckHeight(d, z) <= reach && !overOpening(d, x, z)) floor = deckHeight(d, z);
  // Under a low ceiling there is no standing on the furniture.
  const head = inHouse(d, y, z) ? houseCeiling(d) - PLAYER.height : Infinity;
  for (const s of d.solids) {
    if (x < s.x0 - 0.12 || x > s.x1 + 0.12 || z < s.z0 - 0.12 || z > s.z1 + 0.12) continue;
    const top = solidTop(s, z);
    if (top > floor && top <= reach && top <= head) floor = top;
  }
  return floor;
}

/** The surface holds you up to the first depth. Below the second you hang free, and swim whichever way you look. */
const HOLD = { from: -1.55, to: -2.4 } as const;
/** Look this far down while swimming on the surface and you go under, without the dive key. */
const PLUNGE = -0.6;
/** Metres a second up and down under water, and which way you drift when you do nothing. Wood wants the surface and gold wants the bottom. */
interface Heft { up: number; down: number; idle: number }
const FREE: Heft = { up: PLAYER.swim, down: PLAYER.swim, idle: 0.1 }, WOOD: Heft = { up: PLAYER.swim, down: 1.1, idle: 0.9 };
const HEFT: Record<number, Heft> = {
  [LOAD.CHEST]: { up: 1.6, down: PLAYER.swim, idle: -0.8 }, [LOAD.HOARD]: { up: 1.3, down: PLAYER.swim, idle: -1 }, [LOAD.COFFER]: { up: 2.4, down: PLAYER.swim, idle: -0.3 },
  [LOAD.CRATE]: WOOD, [LOAD.BARREL]: WOOD, [LOAD.POWDER]: WOOD, [LOAD.PLANKS]: WOOD, [LOAD.RUM]: WOOD, [LOAD.SPICE]: WOOD,
  [LOAD.SILVER]: { up: 1.2, down: PLAYER.swim, idle: -1.1 }, [LOAD.RELIC]: { up: 2, down: PLAYER.swim, idle: -0.5 },
};
const BUOY = { lift: 0.6, from: 2.4, to: 7 } as const;
/** Someone knocked out floats up. */
const LIFELESS: Heft = { up: 0, down: 0, idle: 0.6 };

/** Swimming, on the surface and under it. Nothing here needs the waves or the ship, so it replays exactly. */
function stepSwimmer(p: PlayerState, i: PlayerInput, pressed: number, dt: number, low: number): void {
  const out = p.station === STATION.DOWN;
  if (out) { i = limp(i); pressed = 0; } else p.station = STATION.NONE;
  p.grounded = false;
  if (p.y > -0.5) {
    wish(p, i, PLAYER.walk * ease(p), 0.8, dt);
    p.vy -= GRAVITY * dt;
  } else if (!out && rising(p)) { /* The spout has them. */ }
  else if (!out && bursting(p)) burst(p, i, dt);
  else {
    const dive = (i.buttons & BTN.DIVE) !== 0, heft = out ? LIFELESS : HEFT[p.load] ?? FREE;
    const free = dive || (i.mz > 0 && i.pitch < PLUNGE) ? 1 : smoothstep(-HOLD.from, -HOLD.to, -p.y);
    // Under water you go the way you look. On the surface only which way you face matters.
    let f = i.mz * (1 - free * (1 - Math.cos(i.pitch))), r = i.mx, up = clamp(i.mz * Math.sin(i.pitch) * free + (i.buttons & BTN.JUMP ? 1 : 0) - (dive ? 1 : 0), -1, 1);
    const n = Math.hypot(f, r, up);
    if (n > 1) { f /= n; r /= n; up /= n; }
    const s = Math.sin(i.yaw), c = Math.cos(i.yaw), k = 1 - Math.exp(-2.6 * dt), pace = PLAYER.swim * ease(p);
    p.vx += ((s * f - c * r) * pace - p.vx) * k;
    p.vz += ((c * f + s * r) * pace - p.vz) * k;
    // Left to yourself near the surface you float back up to it, so nobody who falls in stays under by accident.
    const buoy = heft.idle + (heft === FREE ? BUOY.lift * (1 - smoothstep(BUOY.from, BUOY.to, -p.y)) : 0), rise = Math.abs(up) < 0.03 ? buoy : up * (up > 0 ? heft.up : heft.down);
    p.vy += free * (rise - p.vy) * (p.vy < -PLAYER.swim - 0.5 ? Math.min(1, k * 2) : k) + (1 - free) * ((PLAYER.float - p.y) * 9 - p.vy * 3.6) * dt;
    if (pressed & BTN.JUMP && p.y > PLAYER.float - 0.35) p.vy = 3.6;
  }
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.z += p.vz * dt;
  // A swimmer's height is told from the surface. What stands on the bottom does not go down with the tide, so against that it is told from the resting sea.
  const sag = low && low * swell(p.y);
  p.y -= sag;
  const { x, y, z } = p;
  for (const r of ROCKS) {
    const dx = p.x - r.x, dz = p.z - r.z, lim = stackWidth(r, p.y);
    if (Math.abs(dx) >= lim || Math.abs(dz) >= lim) continue;
    const d = Math.hypot(dx, dz);
    if (d < lim && d > 1e-6) { const by = Math.min(EASE, lim - d); p.x += (dx / d) * by; p.z += (dz / d) * by; }
  }
  const isle = islandAt(p.x, p.z);
  if (isle) alongside(p, isle);
  offWrecks(p, EASE);
  // The bottom comes up to meet your feet, and you slide along it. In the shallows the server then stands you on it.
  const bed = seaBed(p.x, p.z);
  if (p.y < bed) {
    const gx = (seaBed(p.x + 0.3, p.z) - seaBed(p.x - 0.3, p.z)) / 0.6, gz = (seaBed(p.x, p.z + 0.3) - seaBed(p.x, p.z - 0.3)) / 0.6;
    const len = Math.hypot(gx, 1, gz), by = Math.min((bed - p.y) / len, EASE), into = (p.vy - p.vx * gx - p.vz * gz) / len;
    p.x -= (gx / len) * by; p.y += by / len; p.z -= (gz / len) * by;
    if (into < 0) { p.vx += (gx / len) * into; p.vy -= into / len; p.vz += (gz / len) * into; }
  }
  // Pressed from several sides at once, you are still only eased.
  const by = Math.hypot(p.x - x, p.y - y, p.z - z);
  if (by > EASE) { const k = EASE / by; p.x = x + (p.x - x) * k; p.y = y + (p.y - y) * k; p.z = z + (p.z - z) * k; }
  p.y += sag;
}
/** Nix at full speed, straight the way they look. Along the surface the waves hold them; looking up they leap clear of it. */
function burst(p: PlayerState, i: PlayerInput, dt: number): void {
  const k = 1 - Math.exp(-7 * dt), top = p.y > HOLD.from, skim = top && i.pitch > PLUNGE / 2 && i.pitch < 0.3, flat = skim ? 1 : Math.cos(i.pitch);
  p.vx += (Math.sin(i.yaw) * flat * STREAM.speed - p.vx) * k;
  p.vz += (Math.cos(i.yaw) * flat * STREAM.speed - p.vz) * k;
  p.vy += skim ? ((PLAYER.float - p.y) * 9 - p.vy * 3.6) * dt : (Math.sin(i.pitch) * STREAM.speed - p.vy) * k;
}
/** Round a pier's posts and under its planks, and off whatever else stands in the shallows. */
function alongside(p: PlayerState, isle: Island): void {
  const r = PLAYER.radius;
  for (const b of isle.boxes) if (p.x > b.x0 - r && p.x < b.x1 + r && p.z > b.z0 - r && p.z < b.z1 + r && p.y < b.bot && p.y > b.bot - BODY.high) {
    p.y = Math.max(b.bot - BODY.high, p.y - EASE); p.vy = Math.min(0, p.vy);
  }
  let spare = off(p, isle.posts, isle.cave ? offWalls(p, isle.solids, EASE) : EASE);
  if (p.y < PIER.top) for (const o of isle.piers.posts) spare = round(p, o.x, o.z, 0.18 + r, spare);
}
/** Out of anything square, by the shortest way, and no further than `spare`; gives what is left of it. */
function offWalls(p: PlayerState, solids: Island['solids'], spare: number): number {
  const r = PLAYER.radius;
  for (const b of solids) {
    if (p.x <= b.x0 - r || p.x >= b.x1 + r || p.z <= b.z0 - r || p.z >= b.z1 + r) continue;
    if (p.y + PLAYER.height <= b.bot || p.y >= b.top - PLAYER.step) continue;
    const l = p.x - (b.x0 - r), rt = b.x1 + r - p.x, k = p.z - (b.z0 - r), f = b.z1 + r - p.z, min = Math.min(l, rt, k, f), by = Math.min(min, spare);
    spare -= by;
    if (min === l) { p.x -= by; p.vx = Math.min(0, p.vx); }
    else if (min === rt) { p.x += by; p.vx = Math.max(0, p.vx); }
    else if (min === k) { p.z -= by; p.vz = Math.min(0, p.vz); }
    else { p.z += by; p.vz = Math.max(0, p.vz); }
  }
  return spare;
}
/** Off anything round and upright. Together they move you no further than `spare`; gives what is left of it. */
function off(p: PlayerState, posts: Island['posts'], spare: number): number {
  for (const o of posts) if (p.y <= o.top - PLAYER.step) spare = round(p, o.x, o.z, o.r + PLAYER.radius, spare);
  return spare;
}
function round(p: PlayerState, x: number, z: number, lim: number, spare: number): number {
  const dx = p.x - x, dz = p.z - z;
  if (Math.abs(dx) >= lim || Math.abs(dz) >= lim) return spare;
  const far = Math.hypot(dx, dz);
  if (far >= lim || far < 1e-6) return spare;
  const by = Math.min(lim - far, spare), nx = dx / far, nz = dz / far, into = p.vx * nx + p.vz * nz;
  p.x += nx * by; p.z += nz * by;
  if (into < 0) { p.vx -= nx * into; p.vz -= nz * into; }
  return spare - by;
}

/** Depth at which you start to float, and the shallower one where a swimmer can stand again. */
export const WADE = { float: -1.3, stand: -1.1 } as const;

/** Ashore: the ground, the piers, and whatever stands on them. Islands never move, so this replays exactly too. */
function stepLand(p: PlayerState, i: PlayerInput, dt: number, low: number): void {
  if (p.station !== STATION.DOWN) p.station = STATION.NONE;
  if (p.y < -0.9 - low && landFloor(p.x, p.z, p.y) < WADE.float - low) {
    // Out of our depth, but the server has not moved us to the water frame yet. Float and wait.
    p.vx *= 0.9; p.vz *= 0.9; p.vy = 0;
    const float = PLAYER.float - low;
    p.y = p.y < float ? Math.min(float, p.y + EASE) : approach(p.y, float, 2 * dt);
    p.grounded = false;
    return;
  }
  const still = i.mx === 0 && i.mz === 0, wet = clamp((-p.y - low - 0.2) / 0.9, 0, 1);
  // A jump carries: only steering in the air takes your way off.
  wish(p, i, PLAYER.walk * ease(p) * (1 - wet * 0.4), p.grounded ? 16 : still || flying(p) ? 0.3 : 3.5, dt);
  if (p.grounded && i.buttons & BTN.JUMP) { p.vy = PLAYER.jump * (1 - wet * 0.35); p.grounded = false; }
  const { y } = p;
  p.vy -= GRAVITY * dt;
  p.x += p.vx * dt; p.z += p.vz * dt; p.y += p.vy * dt;
  const isle = islandAt(p.x, p.z);
  if (isle) {
    // However many things press on you at once, together they only move you so far.
    // A pier is a wall to anyone lower than its planks and too tall to go under. So is a wall.
    // These come first, so that something loose standing against a wall can never squeeze you through it.
    off(p, isle.posts, offWalls(p, isle.solids, EASE));
  }
  settle(p, y, landFloor(p.x, p.z, p.y));
}

/** Metres from a gun within which you need not face it: as near as the rail beside it. */
const AGAINST = 0.95;
/** The station within reach that you are most nearly facing, or undefined. */
export function stationInReach(d: ShipDef, p: { x: number; y: number; z: number }, yaw: number): Station | undefined {
  let best: Station | undefined, score = Infinity;
  for (const s of d.stations) {
    const dx = s.prop.x - p.x, dz = s.prop.z - p.z, far = Math.hypot(dx, dz);
    if (far > PLAYER.reach || Math.abs(p.y - s.y) > 0.6) continue;
    // A gun you are up against is yours whichever way you look: at the rail beside it, watching a raider, you have your back to it.
    const facing = Math.max(far < AGAINST && s.id >= STATION.CANNON && s.id < STATION.DOWN ? 0.2 : -1, far < 0.01 ? 1 : (Math.sin(yaw) * dx + Math.cos(yaw) * dz) / far);
    // Up in the nest you are looking out to sea, so the way down works whichever way you face.
    if (facing < 0.1 && s.y !== d.nest.y) continue;
    const sc = far - facing;
    if (sc < score) { score = sc; best = s; }
  }
  return best;
}
/** Nearest ladder to a point in ship space, if close enough to grab. */
export function ladderInReach(d: ShipDef, x: number, y: number, z: number): Ladder | undefined {
  if (y > 2.5 || y < -3.5) return undefined;
  return d.ladders.find((l) => Math.hypot(l.x - x, l.z - z) < PLAYER.ladderReach);
}
