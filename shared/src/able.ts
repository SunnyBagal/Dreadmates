import { BTN, FRAME, GRAVITY, approach, clamp, foeFrame, onDeck, onFoe, onShip } from './constants.ts';
import { groundHeight, ISLANDS } from './islands.ts';
import { HERO } from './heroes.ts';
import { WIND } from './heroes/gale.ts';
import { GAFF } from './heroes/hauls.ts';
import { STEPS } from './heroes/steps.ts';
import { MOVES } from './moves.ts';
import type { Loot } from './loot.ts';
import { collide, floorAt, type PlayerInput, type PlayerState } from './player.ts';
import { TRIM_MAX, shipToWorld, worldToShip, type Pose, type Vec3 } from './sailing.ts';
import { RAIDER, STATION, hullHalfWidth, railTop, type ShipDef } from './ship.ts';

/**
 * The heroes' own abilities, all on one key. Whatever depends only on the player runs in the shared step, so it answers at once.
 * What it lands on is for the server to say. `MOVES` has the words and the waits.
 */
export interface Able {
  hero: number;
  /** Steps until every charge of the ability is back. See `charges`. */
  cool: number;
  /** Steps before the key is listened to again, whatever came of the last press. */
  beat: number;
  /** From here on each hero has their own use for them. Steps left of what it is doing: a burst of swimming, or a hook in flight. */
  knack: number;
  /** Rook: one of HOOK, what it holds in the player's own space, and how much rope is out. */
  hook: number; ax: number; ay: number; az: number; rope: number;
  /** Gale's wind is up behind Rook: one of GUST. The server says so, and the shared step makes use of it. */
  gust: number;
  /** Steps until their head is clear again: something great has struck the deck they stood on. The server lays it on, and the shared step makes them reel. */
  daze: number;
}
export const freshAble = (): Omit<Able, 'hero'> => ({ cool: 0, beat: 0, knack: 0, hook: 0, ax: 0, ay: 0, az: 0, rope: 0, gust: 0, daze: 0 });
/** No wind, a wind to let go into, or thrown by it and not yet down. */
export const GUST = { NONE: 0, UP: 1, FLUNG: 2 } as const;

/** Steps between two presses, the first of which came to nothing. */
export const TAP = 30;
/** How many charges are ready, and how much of the next is still to come, 1 to 0. */
export const charges = (p: { hero?: number; cool?: number }): number => { const q = MOVES[p.hero ?? 0]?.q; return q ? q.charges - Math.ceil((p.cool ?? 0) / q.wait) : 0; };
export const waiting = (p: { hero?: number; cool?: number }): number => { const q = MOVES[p.hero ?? 0]?.q, c = p.cool ?? 0; return q && c > 0 ? (c % q.wait || q.wait) / q.wait : 0; };
/** Struck silly: for how many steps, how much of their pace is left, how hard they are drawn aside as they walk, and how far off the crosshair a shot goes, in radians. */
export const DAZE = { steps: 240, pace: 0.55, reel: 0.38, stray: 0.07 } as const;
/** How much of it there is left, 1 to 0: it passes off gently. */
export const dazed = (p: { daze?: number }): number => Math.min(1, (p.daze ?? 0) / 90);
/** Which way it draws them just now, from -1 to 1, and where their shots go. The same for the page and the server. */
export const reeling = (p: { daze?: number }): number => dazed(p) * Math.sin((p.daze ?? 0) * 0.075);
export const strays = (p: { daze?: number }, out: { yaw: number; pitch: number }): void => { const k = dazed(p) * DAZE.stray, n = p.daze ?? 0; out.yaw = k * Math.sin(n * 0.11); out.pitch = k * 0.6 * Math.sin(n * 0.17 + 1); };
/** Is the key listened to in the step about to be taken, with or without a charge? */
export const hears = (p: PlayerState): boolean => !!p.hero && !!MOVES[p.hero] && p.cool !== undefined && !((p.beat ?? 0) > 1) && !p.daze && p.station !== STATION.ROPE && p.station !== STATION.DOWN;
/** Would a press use a charge in the step about to be taken? */
export const mayAble = (p: PlayerState): boolean => hears(p) && charges({ hero: p.hero, cool: Math.max(0, p.cool! - 1) }) > 0;
/** It came to something: that is one charge gone. The shared step does this for what cannot fail, and the server for the rest. */
export const spend = (p: { hero?: number; cool?: number }): void => { p.cool = (p.cool ?? 0) + (MOVES[p.hero ?? 0]?.q.wait ?? 0); };
/** Rook's: NONE, hanging from something high, hauling up to an edge, or let go and still flying. */
export const HOOK = { NONE: 0, SWING: 1, HAUL: 2, FLUNG: 3 } as const;
/**
 * How far it reaches and how wide of the crosshair it still catches; how fast it flies, with a flight never so short that the server's word
 * would come after it; how fast it hauls; and how hard you can pump a swing, along with it and
 * against it, up to what speed. Letting go gives a little more.
 */
export const GRAPPLE = { reach: 30, cone: 0.24, speed: 62, least: 14, haul: 15, gather: 70, reel: 6, pump: 15, brake: 3, top: 12, fling: 1.2, hands: 1.9, short: 2.3 } as const;
/** A burst: steps, metres a second. Its current: how wide, how fast, seconds it runs, and metres between its links. */
export const STREAM = { steps: 200, speed: 9.8, wide: 2.6, flow: 8.6, lasts: MOVES[HERO.NIX].q.lasts, link: 1.6, links: 48, leap: 7, up: 8 } as const;
/**
 * The second press of a burst: the sea throws them up out of it. How fast up, how fast on the way they look, and for how many steps at least that carries
 * them. It goes on standing there for `lasts` seconds, and whoever swims within `wide` of the middle of it goes the same way.
 */
export const SPOUT = { up: 13, on: 7, air: 130, lasts: 6, wide: 1.7, deep: -4 } as const;
/** What a link of the flows is: not in use, a current, or a spout. */
export const FLOW = { OFF: 0, RUNS: 1, SPOUT: 2 } as const;
/** A ball that skips: what each hop keeps of its way, and how high it leaves the water. */
export const SKIP = { keep: 0.9, bounce: 0.5, low: 3, high: 5.5 } as const;

/** Still going the way they were thrown. Only steering, gently, changes that. */
export const flying = (p: PlayerState): boolean => p.hook === HOOK.FLUNG || !!STEPS[p.hero ?? 0]?.flies?.(p);
export const bursting = (p: PlayerState): boolean => p.hero === HERO.NIX && p.knack! > 0;
/** Nix is on the way up in a spout. The water does the steering until they come down. */
export const rising = (p: PlayerState): boolean => bursting(p) && p.hook === 1 && p.vy > 0;

/** The ability's part of a player's step, before they move. */
export function stepAble(p: PlayerState, i: PlayerInput, pressed: number): void {
  if (!p.hero || p.cool === undefined) return;
  const heard = pressed & BTN.ABILITY && hears(p), may = heard && mayAble(p);
  if (p.cool > 0) p.cool--;
  if (p.beat! > 0) p.beat!--;
  const wet = p.frame === FRAME.WATER;
  if (p.hook === HOOK.FLUNG && (p.grounded || wet)) p.hook = HOOK.NONE;
  if (p.station === STATION.DOWN) { p.knack = 0; p.hook = HOOK.NONE; return; }
  const own = STEPS[p.hero];
  if (p.knack! > 0) { if (own?.during) own.during(p, i); else p.knack!--; }
  if (!heard || p.station === STATION.ROPE) return;
  if (may) { p.beat = TAP; own?.begin?.(p, i); } else if (own?.again?.(p, i)) p.beat = TAP;
}

/** On the end of the rope. `d` is the ship whose space they are in. */
export function stepRope(d: ShipDef, p: PlayerState, i: PlayerInput, pressed: number, dt: number): void {
  p.grounded = false;
  // The hook is still flying, though they already belong to where it will hold.
  if (p.knack! > 0) { p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; return; }
  if (!p.hook || p.hook === HOOK.FLUNG) { p.station = STATION.NONE; return; }
  if (pressed & (BTN.JUMP | BTN.USE)) {
    if (pressed & BTN.JUMP && p.hook === HOOK.SWING) { const far = GRAPPLE.fling * (p.gust === GUST.UP ? WIND.flings : 1); p.vx *= far; p.vz *= far; p.vy += 3.4; if (p.gust) p.gust = GUST.FLUNG; }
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
  /** Enemies on their feet, in the world: a number for each, and the middle of it. */
  men?(fn: (id: number, x: number, y: number, z: number) => void): void;
}
/** What a throw would catch: something to go to (`hook`), or a thing (`item`) or a person (`mate`) to pull in. Where, in `frame` and in the world, and how far. */
export interface Caught { hook: number; frame: number; x: number; y: number; z: number; item: number; mate: number; /** An enemy, by the number `men` gave. */ man: number; at: Vec3; far: number }
export const noCatch = (): Caught => ({ hook: 0, frame: 0, x: 0, y: 0, z: 0, item: -1, mate: -1, man: -1, at: { x: 0, y: 0, z: 0 }, far: 0 });

const w: Vec3 = { x: 0, y: 0, z: 0 }, l: Vec3 = { x: 0, y: 0, z: 0 };
/** How the yard lies when the sail is trimmed. */
export const yardAngle = (trim: number): number => trim * TRIM_MAX;
/**
 * What a hook thrown from `eye` along `dir` (both in the world) would catch: whatever is nearest the crosshair. The server acts on it,
 * and the mark on screen is drawn from it.
 */
export function aimHook(q: Catch, p: PlayerState & { slot: number }, eye: Vec3, dir: Vec3, out: Caught): boolean {
  out.hook = 0; out.item = out.mate = out.man = -1; out.far = 0;
  // Nothing to be done from below deck.
  if (onDeck(p.frame) && p.y < (onFoe(p.frame) ? RAIDER : q.def).deck - 0.6) return false;
  let best = 1;
  const offer = (hook: number, frame: number, x: number, y: number, z: number, wx: number, wy: number, wz: number, item: number, mate: number, cone: number): void => {
    const dx = wx - eye.x, dy = wy - eye.y, dz = wz - eye.z, far = Math.hypot(dx, dy, dz);
    if (far > GRAPPLE.reach || far < 2.5) return;
    const off = Math.acos(clamp((dx * dir.x + dy * dir.y + dz * dir.z) / far, -1, 1)) / cone + far * 0.004;
    if (off >= best || !sees(eye, wx, wy, wz)) return;
    best = off;
    out.hook = hook; out.frame = frame; out.x = x; out.y = y; out.z = z; out.item = item; out.mate = mate; out.man = -1; out.far = far;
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
  // Whoever points at somebody means them, and not the rail they stand behind.
  const rail = best;
  if (out.hook) best = Math.min(1, best * 3);
  q.men?.((id, x, y, z) => { if (Math.hypot(x - eye.x, y - eye.y, z - eye.z) > GAFF.reach) return; const was = best; offer(0, FRAME.LAND, x, y, z, x, y, z, -1, -1, GAFF.cone); if (best < was) out.man = id; });
  if (out.man < 0) best = rail;
  return best < 1;
}
/** No island in the way. */
export function sees(from: Vec3, x: number, y: number, z: number): boolean {
  for (let k = 0.1; k < 0.93; k += 0.09) if (groundHeight(from.x + (x - from.x) * k, from.z + (z - from.z) * k) > from.y + (y - from.y) * k) return false;
  return true;
}
/** Steps a hook takes to get there. */
export const hookFlight = (far: number): number => Math.max(GRAPPLE.least, Math.ceil((far / GRAPPLE.speed) * 60));

/** One link of a current: where it runs, and which way. `on` is one of FLOW. */
export interface Flow extends Vec3 { on: number; dx: number; dy: number; dz: number }
/** Carry a swimmer along a current they are in. Swim against it and it lets you be. True if it has them. */
export function ride(flows: ArrayLike<Flow>, p: PlayerState, dt: number): boolean {
  if (p.frame !== FRAME.WATER || bursting(p) || p.station === STATION.DOWN) return false;
  let best: Flow | undefined, near = STREAM.wide * STREAM.wide;
  for (let i = 0; i < flows.length; i++) {
    const f = flows[i];
    if (!f.on) continue;
    if (f.on === FLOW.SPOUT) {
      // Up, and on the way Nix went. Once clear of the sea they are on their own.
      if (p.y > -0.5 || p.y < SPOUT.deep || (f.x - p.x) ** 2 + (f.z - p.z) ** 2 > SPOUT.wide * SPOUT.wide || p.vx * f.dx + p.vz * f.dz < -1.2) continue;
      p.vx = f.dx * SPOUT.on; p.vy = SPOUT.up; p.vz = f.dz * SPOUT.on;
      return true;
    }
    const far = (f.x - p.x) ** 2 + (f.y - p.y) ** 2 + (f.z - p.z) ** 2; if (far < near) { near = far; best = f; }
  }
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
