import { BTN, FRAME, GRAVITY, approach, clamp, foeFrame, onDeck, onFoe, onShip } from './constants.ts';
import { groundHeight, ISLANDS } from './islands.ts';
import { HERO } from './heroes.ts';
import type { Loot } from './loot.ts';
import { collide, floorAt, type PlayerInput, type PlayerState } from './player.ts';
import { TRIM_MAX, shipToWorld, worldToShip, type Pose, type Vec3 } from './sailing.ts';
import { RAIDER, STATION, hullHalfWidth, railTop, type ShipDef } from './ship.ts';

/**
 * The four abilities, all on one key. Whatever depends only on the player runs in the shared step, so it answers at once.
 * What it lands on is for the server to say: it does so while the hook or the patch is still in the air.
 */
export interface Able {
  hero: number;
  /** Steps until the ability is ready again. */
  cool: number;
  /** Steps left of what it is doing: a burst of swimming, a ball made ready, or a hook in flight. */
  knack: number;
  /** One of HOOK, what it holds in the player's own space, and how much rope is out. */
  hook: number; ax: number; ay: number; az: number; rope: number;
}
export const freshAble = (): Omit<Able, 'hero'> => ({ cool: 0, knack: 0, hook: 0, ax: 0, ay: 0, az: 0, rope: 0 });

/** Steps, sixty to the second. `tap` is the wait after a press that came to nothing. */
export const COOL = { tap: 40, grapple: 210, skip: 480, stream: 480, patch: 540 } as const;
export const coolOf = (hero: number): number => (hero === HERO.ROOK ? COOL.grapple : hero === HERO.EMBER ? COOL.skip : hero === HERO.NIX ? COOL.stream : COOL.patch);

/** NONE, hanging from something high, hauling up to an edge, or let go and still flying. */
export const HOOK = { NONE: 0, SWING: 1, HAUL: 2, FLUNG: 3 } as const;
/**
 * How far it reaches and how wide of the crosshair it still catches; how fast it flies, with a flight never so short that the server's word
 * would come after it; how fast it hauls; and how hard you can pump a swing, along with it and
 * against it, up to what speed. Letting go gives a little more.
 */
export const GRAPPLE = { reach: 30, cone: 0.24, speed: 62, least: 14, haul: 15, gather: 70, reel: 6, pump: 15, brake: 3, top: 12, fling: 1.2, hands: 1.9, short: 2.3 } as const;
/** A burst: steps, metres a second. Its current: how wide, how fast, seconds it runs, and metres between its links. */
export const STREAM = { steps: 170, speed: 9.2, wide: 2.3, flow: 8.6, lasts: 10, link: 1.6, links: 40, leap: 7, up: 8 } as const;
/** Steps a ball stays made ready. Then how often it hops, what each hop keeps of its way, and how high it leaves the water. */
export const SKIP = { ready: 1500, hops: 7, keep: 0.9, bounce: 0.5, low: 3, high: 5.5 } as const;
/** How far a patch can be thrown, and seconds in the air. */
export const SLAP = { reach: 16, flight: 0.38 } as const;

/** Still going the way they were thrown. Only steering, gently, changes that. */
export const flying = (p: PlayerState): boolean => p.hook === HOOK.FLUNG || (p.hero === HERO.NIX && p.knack! > 0);
export const bursting = (p: PlayerState): boolean => p.hero === HERO.NIX && p.knack! > 0;
/** The next ball skips. */
export const primed = (p: { hero?: number; knack?: number }): boolean => p.hero === HERO.EMBER && (p.knack ?? 0) > 0;

/** The ability's part of a player's step, before they move. */
export function stepAble(p: PlayerState, pressed: number): void {
  if (!p.hero || p.cool === undefined) return;
  if (p.cool > 0) p.cool--;
  const wet = p.frame === FRAME.WATER;
  if (p.hook === HOOK.FLUNG && (p.grounded || wet)) p.hook = HOOK.NONE;
  if (p.station === STATION.DOWN) { p.knack = 0; p.hook = HOOK.NONE; return; }
  if (p.knack! > 0) {
    if (p.hero !== HERO.NIX || wet) p.knack!--;
    // The leap never reached the water.
    else if (p.grounded) { p.knack = 0; p.cool = Math.min(p.cool, COOL.tap); }
    if (p.knack === 0 && p.hero === HERO.ROOK && p.hook && p.hook !== HOOK.FLUNG && !wet) p.station = STATION.ROPE;
    if (p.knack === 0 && p.station === STATION.ROPE) p.rope = Math.hypot(p.x - p.ax!, p.y + GRAPPLE.hands - p.ay!, p.z - p.az!);
  }
  if (!(pressed & BTN.ABILITY)) return;
  if (p.hero === HERO.EMBER && p.knack! > 0) { p.knack = 0; return; }
  if (p.cool > 0 || p.station === STATION.ROPE) return;
  if (p.hero === HERO.EMBER) p.knack = SKIP.ready;
  else if (p.hero === HERO.NIX) {
    const free = p.station === STATION.NONE;
    if (!wet && (!free || !p.grounded)) return;
    p.knack = STREAM.steps; p.cool = COOL.stream;
    if (!wet) { p.vx = Math.sin(p.yaw) * STREAM.leap; p.vz = Math.cos(p.yaw) * STREAM.leap; p.vy = STREAM.up; p.grounded = false; }
  } else p.cool = COOL.tap;
}

/** On the end of the rope. `d` is the ship whose space they are in. */
export function stepRope(d: ShipDef, p: PlayerState, i: PlayerInput, pressed: number, dt: number): void {
  p.grounded = false;
  // The hook is still flying, though they already belong to where it will hold.
  if (p.knack! > 0) { p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; return; }
  if (!p.hook || p.hook === HOOK.FLUNG) { p.station = STATION.NONE; return; }
  if (pressed & (BTN.JUMP | BTN.USE)) {
    if (pressed & BTN.JUMP && p.hook === HOOK.SWING) { p.vx *= GRAPPLE.fling; p.vz *= GRAPPLE.fling; p.vy += 3.4; }
    return letGo(p);
  }
  if (p.hook === HOOK.HAUL) {
    const dx = p.ax! - p.x, dy = p.ay! - p.y, dz = p.az! - p.z, far = Math.hypot(dx, dy, dz) || 1e-6;
    const v = approach(Math.min(GRAPPLE.haul, Math.hypot(p.vx, p.vy, p.vz)), GRAPPLE.haul, GRAPPLE.gather * dt), by = Math.min(far, v * dt);
    p.vx = (dx / far) * v; p.vy = (dy / far) * v; p.vz = (dz / far) * v;
    p.x += (dx / far) * by; p.y += (dy / far) * by; p.z += (dz / far) * by;
    if (far - by > 0.02) return;
    // Over the edge, and down on the near side of it.
    let nx = p.vx, nz = p.vz, out = 1, up = 2.4;
    if (p.frame !== FRAME.LAND) {
      out = 3;
      if (p.ay! > d.nest.y) { nx = d.mast.x - p.x; nz = d.mast.z - p.z; out = 2; up = 1.2; } else { nx = -p.x; nz = 0; }
    }
    const n = Math.hypot(nx, nz) || 1;
    p.vx = (nx / n) * out; p.vz = (nz / n) * out; p.vy = up;
    return letGo(p);
  }
  swing(d, p, i, dt);
}
function letGo(p: PlayerState): void { p.station = STATION.NONE; p.hook = HOOK.FLUNG; }

function swing(d: ShipDef, p: PlayerState, i: PlayerInput, dt: number): void {
  const { x, z } = p, h = GRAPPLE.hands, land = p.frame === FRAME.LAND;
  // Gathered in by itself until the feet clear the rail, and further for as long as the key is held.
  const clear = Math.max(GRAPPLE.short, p.ay! - (land ? 0 : d.deck + d.rail) - h - 0.3);
  p.rope = p.rope! > clear ? Math.max(clear, p.rope! - GRAPPLE.reel * 1.6 * dt) : i.buttons & BTN.ABILITY ? Math.max(GRAPPLE.short, p.rope! - GRAPPLE.reel * dt) : p.rope!;
  const n = Math.max(1, Math.hypot(i.mx, i.mz)), f = i.mz / n, r = i.mx / n, s = Math.sin(i.yaw), c = Math.cos(i.yaw), drag = Math.exp(-0.1 * dt);
  // Pushing with the swing builds it, and against it barely slows it: so just holding one key swings higher and higher.
  const px = s * f - c * r, pz = c * f + s * r, along = px * p.vx + pz * p.vz, v = Math.hypot(p.vx, p.vy, p.vz), push = (along < 0 && v > 1 ? GRAPPLE.brake : v < GRAPPLE.top ? GRAPPLE.pump : 0) * dt;
  p.vx = p.vx * drag + px * push;
  p.vz = p.vz * drag + pz * push;
  p.vy -= GRAVITY * dt;
  p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
  const dx = p.x - p.ax!, dy = p.y + h - p.ay!, dz = p.z - p.az!, far = Math.hypot(dx, dy, dz);
  if (far > p.rope! && far > 1e-6) {
    const nx = dx / far, ny = dy / far, nz = dz / far, out = p.vx * nx + p.vy * ny + p.vz * nz, by = Math.min(far - p.rope!, 0.2);
    p.x -= nx * by; p.y -= ny * by; p.z -= nz * by;
    if (out > 0) { p.vx -= nx * out; p.vy -= ny * out; p.vz -= nz * out; }
  }
  if (land) { const g = groundHeight(p.x, p.z); if (p.y < g) { p.y = g; p.vy = Math.max(0, p.vy); } return; }
  collide(d, p, x, z);
  const floor = floorAt(d, p.x, p.z, p.y);
  if (p.y < floor) { p.y = Math.min(floor, p.y + 0.1); p.vy = Math.max(0, p.vy); }
}

/** Everything a hook might catch. `level` gives the height of the sea. */
export interface Catch {
  def: ShipDef; pose: Pose; trim: number; afloat: boolean;
  /** The raiders, by number. One that cannot be boarded has no pose. */
  foes: { pose?: Pose; trim: number }[];
  loot: ArrayLike<Loot>;
  /** People in the water who could be fished out. */
  swimmers: Iterable<{ slot: number; frame: number; x: number; y: number; z: number }>;
  level(x: number, z: number): number;
}
/** What a throw would catch: something to go to (`hook`), or a thing (`item`) or a person (`mate`) to pull in. Where, in `frame` and in the world, and how far. */
export interface Caught { hook: number; frame: number; x: number; y: number; z: number; item: number; mate: number; at: Vec3; far: number }
export const noCatch = (): Caught => ({ hook: 0, frame: 0, x: 0, y: 0, z: 0, item: -1, mate: -1, at: { x: 0, y: 0, z: 0 }, far: 0 });

const w: Vec3 = { x: 0, y: 0, z: 0 }, l: Vec3 = { x: 0, y: 0, z: 0 };
/** How the yard lies when the sail is trimmed. */
export const yardAngle = (trim: number): number => trim * TRIM_MAX;
/**
 * What a hook thrown from `eye` along `dir` (both in the world) would catch: whatever is nearest the crosshair. The server acts on it,
 * and the mark on screen is drawn from it.
 */
export function aimHook(q: Catch, p: PlayerState & { slot: number }, eye: Vec3, dir: Vec3, out: Caught): boolean {
  out.hook = 0; out.item = out.mate = -1; out.far = 0;
  // Nothing to be done from below deck.
  if (onDeck(p.frame) && p.y < (onFoe(p.frame) ? RAIDER : q.def).deck - 0.6) return false;
  let best = 1;
  const offer = (hook: number, frame: number, x: number, y: number, z: number, wx: number, wy: number, wz: number, item: number, mate: number, cone: number): void => {
    const dx = wx - eye.x, dy = wy - eye.y, dz = wz - eye.z, far = Math.hypot(dx, dy, dz);
    if (far > GRAPPLE.reach || far < 2.5) return;
    const off = Math.acos(clamp((dx * dir.x + dy * dir.y + dz * dir.z) / far, -1, 1)) / cone + far * 0.004;
    if (off >= best || !sees(eye, wx, wy, wz)) return;
    best = off;
    out.hook = hook; out.frame = frame; out.x = x; out.y = y; out.z = z; out.item = item; out.mate = mate; out.far = far;
    out.at.x = wx; out.at.y = wy; out.at.z = wz;
  };
  const ship = (d: ShipDef, pose: Pose, frame: number, trim: number): void => {
    const here = p.frame === frame, at = (hook: number, x: number, y: number, z: number, up: number, cone: number = GRAPPLE.cone): void => {
      shipToWorld(pose, x, y, z, w); offer(hook, frame, x, y + up, z, w.x, w.y, w.z, -1, -1, cone);
    };
    if (Math.hypot(pose.x - eye.x, pose.z - eye.z) > GRAPPLE.reach + 14) return;
    worldToShip(pose, eye.x, eye.y, eye.z, l);
    const side = l.x < 0 ? -1 : 1, turn = yardAngle(trim), long = d.sail.half * 0.94, { x: ex, y: ey, z: ez } = l;
    for (const s of [1, -1]) at(HOOK.SWING, d.mast.x + s * long * Math.cos(turn), d.sail.yard, d.mast.z - s * long * Math.sin(turn), 0);
    // The nest's rim, on the side they stand.
    const nx = ex - d.mast.x, nz = ez - d.mast.z, n = Math.hypot(nx, nz) || 1;
    if (ey < d.nest.y - 1) at(HOOK.HAUL, d.mast.x + (nx / n) * d.nest.r, d.nest.y + d.nest.rail, d.mast.z + (nz / n) * d.nest.r, 0.15);
    if (!here) for (let z = d.stern + 1; z < d.bow - 1.5; z += 1.2) at(HOOK.HAUL, side * hullHalfWidth(d, z), railTop(d, z), z, 0.3, GRAPPLE.cone * 1.3);
  };
  if (q.afloat) ship(q.def, q.pose, FRAME.SHIP, q.trim);
  for (let i = 0; i < q.foes.length; i++) { const f = q.foes[i]; if (f.pose) ship(RAIDER, f.pose, foeFrame(i), f.trim); }
  for (const i of ISLANDS) if (Math.hypot(i.x - eye.x, i.z - eye.z) < i.r + 60) for (const b of i.boxes) for (let t = 5; t < GRAPPLE.reach; t += 3) {
    const x = clamp(eye.x + dir.x * t, b.x0 + 0.5, b.x1 - 0.5), z = clamp(eye.z + dir.z * t, b.z0 + 0.5, b.z1 - 0.5);
    if (Math.hypot(x - eye.x, z - eye.z) > (p.frame === FRAME.LAND ? 7 : 2.5)) offer(HOOK.HAUL, FRAME.LAND, x, b.top + 0.35, z, x, b.top, z, -1, -1, GRAPPLE.cone * 0.7);
  }
  for (let i = 0; i < q.loot.length; i++) { const a = q.loot[i]; if (a.kind && !a.by && !a.deep && a.frame === FRAME.WATER) offer(0, FRAME.WATER, a.x, 0, a.z, a.x, q.level(a.x, a.z) + 0.2, a.z, i, -1, GRAPPLE.cone * 1.3); }
  if (onShip(p.frame) && q.afloat) for (const o of q.swimmers) if (o.slot !== p.slot && o.frame === FRAME.WATER && o.y > -4) offer(0, FRAME.WATER, o.x, o.y, o.z, o.x, q.level(o.x, o.z) + o.y + 1.2, o.z, -1, o.slot, GRAPPLE.cone);
  return best < 1;
}
/** No island in the way. */
function sees(from: Vec3, x: number, y: number, z: number): boolean {
  for (let k = 0.1; k < 0.93; k += 0.09) if (groundHeight(from.x + (x - from.x) * k, from.z + (z - from.z) * k) > from.y + (y - from.y) * k) return false;
  return true;
}
/** Steps a hook takes to get there. */
export const hookFlight = (far: number): number => Math.max(GRAPPLE.least, Math.ceil((far / GRAPPLE.speed) * 60));

/** One link of a current: where it runs, and which way. `on` is 0 for a link not in use. */
export interface Flow extends Vec3 { on: number; dx: number; dy: number; dz: number }
/** Carry a swimmer along a current they are in. Swim against it and it lets you be. True if it has them. */
export function ride(flows: ArrayLike<Flow>, p: PlayerState, dt: number): boolean {
  if (p.frame !== FRAME.WATER || bursting(p) || p.station === STATION.DOWN) return false;
  let best: Flow | undefined, near = STREAM.wide * STREAM.wide;
  for (let i = 0; i < flows.length; i++) { const f = flows[i]; if (!f.on) continue; const far = (f.x - p.x) ** 2 + (f.y - p.y) ** 2 + (f.z - p.z) ** 2; if (far < near) { near = far; best = f; } }
  if (!best) return false;
  const along = p.vx * best.dx + p.vy * best.dy + p.vz * best.dz;
  if (along < -1.2) return false;
  const k = (STREAM.flow - along) * (1 - Math.exp(-7 * dt));
  if (k <= 0) return true;
  // And gently in towards the middle of it, so a bend does not throw them out.
  const ox = best.x - p.x, oy = best.y - p.y, oz = best.z - p.z, on = ox * best.dx + oy * best.dy + oz * best.dz, pull = 3.4 * dt;
  p.vx += best.dx * k + (ox - best.dx * on) * pull; p.vy += best.dy * k + (oy - best.dy * on) * pull; p.vz += best.dz * k + (oz - best.dz * on) * pull;
  return true;
}

/** The hole a patch thrown from here would go for: the nearest, and rather the one they look at. Those `spoken` for are left. `p` is in the ship's own space. -1 for none. */
export function aimPatch(holes: ArrayLike<Vec3 & { open: boolean }>, p: Vec3, yaw: number, spoken?: (hole: number) => boolean): number {
  let best = -1, least = Infinity;
  for (let i = 0; i < holes.length; i++) {
    const h = holes[i];
    if (!h.open || spoken?.(i)) continue;
    const dx = h.x - p.x, dz = h.z - p.z, flat = Math.hypot(dx, dz) || 1e-6, far = Math.hypot(flat, h.y - p.y - 1);
    if (far > SLAP.reach) continue;
    const score = far - 3 * (Math.sin(yaw) * dx + Math.cos(yaw) * dz) / flat;
    if (score < least) { least = score; best = i; }
  }
  return best;
}
