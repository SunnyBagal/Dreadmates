import { BTN, FRAME, GRAVITY, approach, clamp } from './constants.ts';
import { LADDERS, SHIP, SOLIDS, STATION, STATIONS, deckHeight, hullHalfWidth, railTop, solidTop, stationById } from './ship.ts';
import { ROCKS } from './sailing.ts';

export interface PlayerState {
  frame: number;
  /** Feet. On the ship: ship-local. In the water: world x and z, with y measured from the wave surface. */
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  grounded: boolean;
  /** Station in use, or one of the CLIMB values. */
  station: number;
  /** What the hands are doing at a station: wheel angle, sail amount or anchor. */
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
const WHEEL_RATE = 0.85, SAIL_RATE = 0.42, TRIM_RATE = 0.7, HAUL_RATE = 0.24, DROP_RATE = 0.9;

export const isClimbing = (station: number): boolean => station >= STATION.CLIMB_PORT;

/**
 * One fixed step for one player. Depends only on the player's own state and input: never on where
 * the ship is, so the client can replay it and always reach the server's answer.
 */
export function stepPlayer(p: PlayerState, i: PlayerInput, dt: number): void {
  const pressed = i.buttons & ~p.held;
  p.held = i.buttons;
  p.yaw = i.yaw;
  p.pitch = i.pitch;
  if (p.frame === FRAME.WATER) return stepSwimmer(p, i, pressed, dt);
  if (isClimbing(p.station)) return stepClimb(p, dt);
  if (p.station !== STATION.NONE) {
    if (pressed & (BTN.USE | BTN.JUMP)) p.station = STATION.NONE;
    else return stepStation(p, i, dt);
  }
  stepDeck(p, i, dt);
}

function stepStation(p: PlayerState, i: PlayerInput, dt: number): void {
  const s = stationById(p.station);
  if (!s) { p.station = STATION.NONE; return; }
  p.x = s.x; p.y = s.y; p.z = s.z;
  p.vx = p.vy = p.vz = 0;
  p.grounded = true;
  if (s.id === STATION.HELM) p.ctl = clamp(p.ctl + i.mx * WHEEL_RATE * dt, -1, 1);
  else if (s.id === STATION.SAIL) {
    p.ctl = clamp(p.ctl + i.mz * SAIL_RATE * dt, 0, 1);
    p.ctl2 = clamp(p.ctl2 - i.mx * TRIM_RATE * dt, -1, 1);
  } else if (s.id === STATION.CAPSTAN) {
    p.ctl = clamp(p.ctl - (i.mz > 0 ? HAUL_RATE : i.mz < 0 ? -DROP_RATE : 0) * dt, 0, 1);
  }
}

function stepClimb(p: PlayerState, dt: number): void {
  const l = LADDERS[p.station - STATION.CLIMB_PORT];
  const over = railTop(l.z) + 0.05;
  p.vx = p.vy = p.vz = 0;
  p.grounded = false;
  p.z = approach(p.z, l.z, 3 * dt);
  if (p.y < over) {
    p.x = approach(p.x, l.x, 3 * dt);
    p.y = Math.min(over, p.y + 2.9 * dt);
    return;
  }
  p.x -= l.side * 3.4 * dt;
  if (Math.abs(p.x) <= hullHalfWidth(l.z) - 0.75) p.station = STATION.NONE;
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

function stepDeck(p: PlayerState, i: PlayerInput, dt: number): void {
  const w = hullHalfWidth(p.z);
  const overboard = Math.abs(p.x) > w + 0.2 || p.z < SHIP.stern || p.z > SHIP.bow;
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
  collide(p);

  const floor = floorAt(p.x, p.z, p.y);
  if (p.y <= floor || (p.grounded && p.vy <= 0 && p.y - floor < PLAYER.step)) {
    p.y = floor;
    p.vy = 0;
    p.grounded = true;
  } else p.grounded = false;
}

function collide(p: PlayerState): void {
  const r = PLAYER.radius;
  for (const s of SOLIDS) {
    if (p.x <= s.x0 - r || p.x >= s.x1 + r || p.z <= s.z0 - r || p.z >= s.z1 + r) continue;
    if (p.y >= solidTop(s, p.z) - PLAYER.step) continue;
    const l = p.x - (s.x0 - r), rt = s.x1 + r - p.x, b = p.z - (s.z0 - r), f = s.z1 + r - p.z;
    const min = Math.min(l, rt, b, f);
    if (min === l) { p.x -= l; p.vx = Math.min(0, p.vx); }
    else if (min === rt) { p.x += rt; p.vx = Math.max(0, p.vx); }
    else if (min === b) { p.z -= b; p.vz = Math.min(0, p.vz); }
    else { p.z += f; p.vz = Math.max(0, p.vz); }
  }
  // The rail: below its top, stay on whichever side you are on.
  p.z = p.y < railTop(p.z) - 0.1 && p.z > SHIP.stern - 0.4 ? Math.max(p.z, SHIP.stern + 0.55) : p.z;
  const w = hullHalfWidth(p.z);
  const a = Math.abs(p.x);
  if (p.y >= railTop(p.z) - 0.1 || p.z >= SHIP.bow) return;
  if (a < w) {
    const lim = Math.max(0, w - 0.5);
    if (a > lim) p.x = Math.sign(p.x) * lim;
    // Close to the stem the deck runs out, so stop there instead of squeezing through.
    if (w < 0.75) p.z = Math.min(p.z, 11.6);
  } else if (a < w + r) p.x = Math.sign(p.x) * (w + r);
}

export function floorAt(x: number, z: number, y: number): number {
  if (z < SHIP.stern || z > SHIP.bow) return -Infinity;
  const w = hullHalfWidth(z), a = Math.abs(x);
  if (a > w + 0.12) return -Infinity;
  if (a > w - 0.2 || z < SHIP.stern + 0.3) return railTop(z);
  let floor = deckHeight(z);
  // A floor higher than your knee is a wall, not something you are standing on.
  if (floor > y + PLAYER.step + 0.25) floor = SHIP.deck;
  for (const s of SOLIDS) {
    if (x < s.x0 - 0.12 || x > s.x1 + 0.12 || z < s.z0 - 0.12 || z > s.z1 + 0.12) continue;
    const top = solidTop(s, z);
    if (top > floor && top <= y + PLAYER.step + 0.25) floor = top;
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
export function stationInReach(p: { x: number; y: number; z: number }, yaw: number): (typeof STATIONS)[number] | undefined {
  let best: (typeof STATIONS)[number] | undefined, score = Infinity;
  for (const s of STATIONS) {
    const dx = s.prop.x - p.x, dz = s.prop.z - p.z, d = Math.hypot(dx, dz);
    if (d > PLAYER.reach || Math.abs(p.y - s.y) > 1) continue;
    const facing = d < 0.01 ? 1 : (Math.sin(yaw) * dx + Math.cos(yaw) * dz) / d;
    if (facing < 0.1) continue;
    const sc = d - facing;
    if (sc < score) { score = sc; best = s; }
  }
  return best;
}
/** Nearest ladder to a point in ship space, if close enough to grab. */
export function ladderInReach(x: number, y: number, z: number): (typeof LADDERS)[number] | undefined {
  if (y > 2.5) return undefined;
  return LADDERS.find((l) => Math.hypot(l.x - x, l.z - z) < PLAYER.ladderReach);
}
