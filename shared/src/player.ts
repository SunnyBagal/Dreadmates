import { BTN, FRAME, GRAVITY, approach, clamp } from './constants.ts';
import { STATION, deckHeight, holdCeiling, holdHalfWidth, hullHalfWidth, mastLadder, overOpening, railTop, solidTop, stationById, type Ladder, type ShipDef, type Station } from './ship.ts';
import { ROCKS } from './sailing.ts';

export interface PlayerState {
  frame: number;
  /** Feet. On the ship: ship-local. In the water: world x and z, with y measured from the wave surface. */
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  grounded: boolean;
  /** Station in use, or one of the CLIMB values. */
  station: number;
  /** What the hands are doing at a station: wheel angle and pace, sail amount and trim, or anchor. */
  ctl: number; ctl2: number;
  /** Buttons held last step, to spot a fresh press. */
  held: number;
  /** Where they are looking, relative to the frame they are in. */
  yaw: number; pitch: number;
}
export interface PlayerInput { mx: number; mz: number; yaw: number; pitch: number; buttons: number }

export const PLAYER = {
  height: 1.7, radius: 0.3, step: 0.45, walk: 4.6, jump: 6.4, swim: 3.4,
  /** Feet depth when floating with the head out. */
  float: -1.22,
  reach: 1.9, ladderReach: 3.4,
} as const;
const WHEEL_RATE = 0.85, SAIL_RATE = 0.42, TRIM_RATE = 0.7, HAUL_RATE = 0.24, DROP_RATE = 0.9, CLIMB_RATE = 3.3, FASTER_RATE = 0.6, SLOWER_RATE = 1;

export const isClimbing = (station: number): boolean => station >= STATION.CLIMB_PORT;

/**
 * One fixed step for one player. Depends only on the player's own state and input, and the shape of
 * their ship: never on where the ship is, so the client can replay it and always reach the server's answer.
 */
export function stepPlayer(d: ShipDef, p: PlayerState, i: PlayerInput, dt: number): void {
  const pressed = i.buttons & ~p.held;
  p.held = i.buttons;
  p.yaw = i.yaw;
  p.pitch = i.pitch;
  if (p.frame === FRAME.WATER) return stepSwimmer(p, i, pressed, dt);
  if (p.station === STATION.CLIMB_MAST) {
    if (pressed & (BTN.USE | BTN.JUMP)) p.station = STATION.NONE;
    else return stepMast(d, p, i, dt);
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
    p.ctl = clamp(p.ctl + i.mx * WHEEL_RATE * dt, -1, 1);
    p.ctl2 = clamp(p.ctl2 + (i.mz > 0 ? FASTER_RATE : i.mz < 0 ? -SLOWER_RATE : 0) * dt, 0, 1);
  }
  else if (s.id === STATION.SAIL) {
    p.ctl = clamp(p.ctl + i.mz * SAIL_RATE * dt, 0, 1);
    p.ctl2 = clamp(p.ctl2 - i.mx * TRIM_RATE * dt, -1, 1);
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

/** Walk direction from the view angle. The view looks along (sin yaw, cos yaw), and +x is to the left. */
function wish(p: PlayerState, i: PlayerInput, speed: number, accel: number, dt: number): void {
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
  wish(p, i, PLAYER.walk, p.grounded ? 16 : 3.5, dt);
  if (p.grounded && i.buttons & BTN.JUMP) { p.vy = PLAYER.jump; p.grounded = false; }
  p.vy -= GRAVITY * dt;
  p.x += p.vx * dt;
  p.z += p.vz * dt;
  p.y += p.vy * dt;
  collide(d, p);

  const floor = floorAt(d, p.x, p.z, p.y);
  if (p.y <= floor || (p.grounded && p.vy <= 0 && p.y - floor < PLAYER.step)) {
    p.y = floor;
    p.vy = 0;
    p.grounded = true;
  } else p.grounded = false;
}

function collide(d: ShipDef, p: PlayerState): void {
  const r = PLAYER.radius;
  for (const s of d.solids) {
    if (p.x <= s.x0 - r || p.x >= s.x1 + r || p.z <= s.z0 - r || p.z >= s.z1 + r) continue;
    if (p.y + PLAYER.height <= s.bot || p.y >= solidTop(s, p.z) - PLAYER.step) continue;
    const l = p.x - (s.x0 - r), rt = s.x1 + r - p.x, b = p.z - (s.z0 - r), f = s.z1 + r - p.z;
    const min = Math.min(l, rt, b, f);
    if (min === l) { p.x -= l; p.vx = Math.min(0, p.vx); }
    else if (min === rt) { p.x += rt; p.vx = Math.max(0, p.vx); }
    else if (min === b) { p.z -= b; p.vz = Math.min(0, p.vz); }
    else { p.z += f; p.vz = Math.max(0, p.vz); }
  }
  // The crow's nest has its own rail. Jump it and you are on your way down.
  const n = d.nest, mx = p.x - d.mast.x, mz = p.z - d.mast.z, out = Math.hypot(mx, mz);
  if (p.y > n.y - 0.3 && p.y < n.y + n.rail - 0.1 && out < n.r && out > n.r - r) {
    p.x = d.mast.x + (mx / out) * (n.r - r);
    p.z = d.mast.z + (mz / out) * (n.r - r);
  }

  const w = hullHalfWidth(d, p.z), a = Math.abs(p.x), h = d.hold;
  if (a < w && p.y < d.deck - PLAYER.step) {
    // Below deck: the hull's sides, a bulkhead at each end, and the deck overhead.
    p.z = clamp(p.z, h.z0 + r, h.z1 - r);
    const lim = Math.max(0, holdHalfWidth(d, p.z, h.floor + 0.25) - r);
    if (a > lim) p.x = Math.sign(p.x) * lim;
    const top = holdCeiling(d, p.z) - 0.02 - PLAYER.height;
    if (p.y > top && !overOpening(d, p.x, p.z)) { p.y = Math.max(h.floor, top); p.vy = Math.min(0, p.vy); }
    return;
  }
  // The ship's rail: below its top, stay on whichever side you are on.
  if (p.y < railTop(d, p.z) - 0.1 && p.z > d.stern - 0.4) p.z = Math.max(p.z, d.stern + 0.55);
  if (p.y >= railTop(d, p.z) - 0.1 || p.z >= d.bow) return;
  if (a < w) {
    // Close to the stem the deck runs out. Always stop on the same line, or you step over it and get pulled back.
    if (p.z > d.bow - 0.9) { p.z = d.bow - 0.9; p.vz = Math.min(0, p.vz); }
    const lim = Math.max(0, hullHalfWidth(d, p.z) - 0.5);
    if (a > lim) p.x = Math.sign(p.x) * lim;
  } else if (a < w + r) p.x = Math.sign(p.x) * (w + r);
}

export function floorAt(d: ShipDef, x: number, z: number, y: number): number {
  // Anything up to here is a step you can take. Higher than that is a wall or a ceiling.
  const reach = y + PLAYER.step + 0.25;
  if (d.nest.y <= reach && Math.hypot(x - d.mast.x, z - d.mast.z) < d.nest.r) return d.nest.y;
  if (z < d.stern || z > d.bow) return -Infinity;
  const w = hullHalfWidth(d, z), a = Math.abs(x), h = d.hold;
  if (a > w + 0.12) return -Infinity;
  if (d.deck <= reach && (a > w - 0.2 || z < d.stern + 0.3)) return railTop(d, z);
  let floor = z > h.z0 && z < h.z1 ? h.floor : d.deck;
  if (d.deck <= reach && !overOpening(d, x, z)) floor = d.deck;
  if (deckHeight(d, z) <= reach && !overOpening(d, x, z)) floor = deckHeight(d, z);
  for (const s of d.solids) {
    if (x < s.x0 - 0.12 || x > s.x1 + 0.12 || z < s.z0 - 0.12 || z > s.z1 + 0.12) continue;
    const top = solidTop(s, z);
    if (top > floor && top <= reach) floor = top;
  }
  return floor;
}

function stepSwimmer(p: PlayerState, i: PlayerInput, pressed: number, dt: number): void {
  p.station = STATION.NONE;
  p.grounded = false;
  if (p.y > -0.5) {
    wish(p, i, PLAYER.walk, 0.8, dt);
    p.vy -= GRAVITY * dt;
  } else {
    wish(p, i, PLAYER.swim, 2.6, dt);
    p.vy += ((PLAYER.float - p.y) * 9 - p.vy * 3.6) * dt;
    if (pressed & BTN.JUMP && p.y > PLAYER.float - 0.35) p.vy = 3.6;
  }
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.z += p.vz * dt;
  for (const r of ROCKS) {
    const dx = p.x - r.x, dz = p.z - r.z, d = Math.hypot(dx, dz), lim = r.r + 1;
    if (d < lim && d > 1e-6) { p.x = r.x + (dx / d) * lim; p.z = r.z + (dz / d) * lim; }
  }
}

/** The station within reach that you are most nearly facing, or undefined. */
export function stationInReach(d: ShipDef, p: { x: number; y: number; z: number }, yaw: number): Station | undefined {
  let best: Station | undefined, score = Infinity;
  for (const s of d.stations) {
    const dx = s.prop.x - p.x, dz = s.prop.z - p.z, far = Math.hypot(dx, dz);
    if (far > PLAYER.reach || Math.abs(p.y - s.y) > 0.6) continue;
    const facing = far < 0.01 ? 1 : (Math.sin(yaw) * dx + Math.cos(yaw) * dz) / far;
    // Up in the nest you are looking out to sea, so the way down works whichever way you face.
    if (facing < 0.1 && s.y !== d.nest.y) continue;
    const sc = far - facing;
    if (sc < score) { score = sc; best = s; }
  }
  return best;
}
/** Nearest ladder to a point in ship space, if close enough to grab. */
export function ladderInReach(d: ShipDef, x: number, y: number, z: number): Ladder | undefined {
  if (y > 2.5) return undefined;
  return d.ladders.find((l) => Math.hypot(l.x - x, l.z - z) < PLAYER.ladderReach);
}
