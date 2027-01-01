import { FRAME, onFoe } from './constants.ts';
import { leftBehind } from './castaway.ts';
import { bucketAct, type Bailing } from './bail.ts';
import { ISLANDS, LAIR, TRADER, TREASURE, islandAt, landFloor, type Island } from './islands.ts';
import { RAIDER } from './ship.ts';
import { LOAD, isClimbing, ladderInReach, stationInReach, type PlayerState } from './player.ts';
import { shipToWorld, worldToShip, type Pose, type Vec3 } from './sailing.ts';
import { inWreck, worldY } from './deep.ts';
import { SHOP } from './shop.ts';
import { worth } from './trade.ts';
import { hullHalfWidth, type Ladder, type ShipDef, type Station } from './ship.ts';

/** Kinds of loot. All but fruit match LOAD, because they are carried in the arms. */
export const LOOT = { NONE: 0, CHEST: LOAD.CHEST, FRUIT: LOAD.FRUIT, BARREL: LOAD.BARREL, POWDER: LOAD.POWDER, COFFER: LOAD.COFFER, HOARD: LOAD.HOARD, PLANKS: LOAD.PLANKS, RUM: LOAD.RUM, SPICE: LOAD.SPICE, SILVER: LOAD.SILVER, PEARLS: LOAD.PEARLS, RELIC: LOAD.RELIC, OPAL: LOAD.OPAL } as const;
/** Room for a voyage's finds, a raider's cargo and whatever is already aboard. */
export const LOOT_SLOTS = 40;
export interface Loot extends Vec3 {
  kind: number;
  /** The space x, y and z are measured in, as for players. Afloat, y is measured from the wave surface. */
  frame: number;
  yaw: number;
  /** Who carries it: crew slot + 1, or 0. */
  by: number;
  /**
   * Buried, or on the sea bed: it takes work to get at. `work` is how far along that is, 0 to 1.
   * Below 0 it has only just been uncovered: everyone catches their breath and looks at the last find while it climbs to 0.
   * In a raider's hold it means her crew still stand between you and it.
   */
  deep: boolean;
  work: number;
  /** Bought from the trader. His lads leave it aboard, and he does not buy it back. */
  kept?: boolean;
}

/** Seconds of digging to reach the chest and each find below it, of rest between them, and of hauling to raise a sunk one. More hands share the work, but not the rest. */
export const TOIL = { dig: 5, deeper: 3.4, rest: 1.1, haul: 5 } as const;
/** What lies in one pit: the chest in the first slot, and the finds below it in the next two. */
export const PIT = 3;
export const toilOf = (slot: number): number => (slot === 0 ? TOIL.dig : TOIL.deeper);
/** From the deck, turned this squarely towards something afloat, you mean to hook it and not to use what stands between. */
const AT_IT = 0.75;
/** A gun or a barrel at hand must be looked at this much more squarely than the thing afloat to come before it: about 11 degrees. */
const SURER = 0.02;
/** How near things must be: at your feet, at the end of a boathook, over a sunk chest, and the trader's counter. */
const REACH = { lift: 2.2, swim: 2.6, hook: 7.5, haul: 8, dig: 2.2, trader: 3.4 } as const;

/**
 * A keg of gunpowder. How big a mark it is, on deck or ashore and afloat; how near a fire lights it, and how long you then have to run;
 * how far the blast is felt, what it does at its heart, how hard it throws; and how close beside a hull it opens `holes`.
 * A blow lighter than `tough` does not set it off, so a stray cutlass is no disaster.
 */
export const KEG = { r: 0.45, afloat: 0.75, fire: 1, fuse: 1.8, reach: 6, harm: 95, throw: 5, breach: 3.2, holes: 3, tough: 40 } as const;

/**
 * What the trader will send his lads to fetch when you ask: goods lying aboard a ship at his pier, or about his island.
 * The great chest and the hoard are the exceptions. He wants to see those on the counter. He leaves you your planks, and what you bought from him.
 */
export function fetchable(a: Loot, pose: Pose): boolean {
  if (a.by || a.deep || a.kept || a.kind === LOOT.PLANKS || a.kind === LOOT.CHEST || a.kind === LOOT.HOARD || !worth(a.kind, 0)) return false;
  if (a.frame === FRAME.SHIP) return atPier(pose);
  return a.frame === FRAME.LAND && Math.hypot(a.x - TRADER.x, a.z - TRADER.z) < TRADER.r * 1.3;
}
/** How near his quay a ship must lie. */
const MOORED = 16;
/** Does the ship lie at the trader's pier? */
export const atPier = (pose: Pose): boolean => Math.hypot(pose.x - TRADER.quay.x, pose.z - TRADER.quay.z) < MOORED;
/** Everything he would fetch, how many and for how much. */
export function haulage(loot: ArrayLike<Loot>, pose: Pose, voyage: number, out: { n: number; gold: number }): { n: number; gold: number } {
  out.n = out.gold = 0;
  for (let i = 0; i < loot.length; i++) if (fetchable(loot[i], pose)) { out.n++; out.gold += worth(loot[i].kind, voyage); }
  return out;
}

/** Is what they carry something the trader sold them? */
function boughtBy(p: PlayerState, loot: ArrayLike<Loot>): boolean { for (let i = 0; i < loot.length; i++) if (loot[i].by && loot[i].by - 1 === p.slot) return !!loot[i].kept; return false; }

export type Act = '' | 'climb' | 'rescue' | 'drop' | 'sell' | 'sellall' | 'lift' | 'ashore' | 'station' | 'hook' | 'dig' | 'haul' | 'bucket' | 'fill' | 'throw' | 'hang' | 'stow' | 'trade' | /** Hers, while any of her men stands. Nothing happens. */ 'guarded';
export interface Handy { act: Act; item: number; station?: Station; ladder?: Ladder }

/** Feet deeper than this and a swimmer is down among things, not floating above them. */
const DIVING = -3;
const w: Vec3 = { x: 0, y: 0, z: 0 }, l: Vec3 = { x: 0, y: 0, z: 0 }, o: Vec3 = { x: 0, y: 0, z: 0 };

/** Somewhere dry to step to, straight out over the side, if you are at the rail facing it. Gives the ladder on that side. */
export function ashoreFrom(d: ShipDef, pose: Pose, p: Vec3, yaw: number): Ladder | undefined {
  for (const a of d.ladders) {
    if (a.side * p.x < hullHalfWidth(d, p.z) - 1.5 || Math.sin(yaw) * a.side < 0.6 || p.y < d.deck - 0.3) continue;
    // Room to land on either side of the spot too, so nobody misses the end of a pier.
    let dry = true;
    for (const z of [p.z - 0.8, p.z + 0.8]) { shipToWorld(pose, a.side * (hullHalfWidth(d, p.z) + 2), 0, z, w); if (landFloor(w.x, w.z, 9, 9) <= 0.8) dry = false; }
    if (dry) return a;
  }
  return undefined;
}

const HOP = { out: 4.4, up: 6.2 } as const;
/** Over the rail and onto the pier in one bound. */
export function hopAshore(pose: Pose, p: PlayerState, side: number): void {
  shipToWorld(pose, p.x, p.y, p.z, w);
  p.frame = FRAME.LAND;
  p.x = w.x; p.y = w.y; p.z = w.z;
  p.vx = Math.cos(pose.heading) * side * HOP.out; p.vz = -Math.sin(pose.heading) * side * HOP.out; p.vy = HOP.up;
  p.grounded = false;
}

/**
 * What F would do for someone standing here, looking that way. The server acts on it and the prompt is written from it,
 * so the two always agree. `level` is the height of the sea at the player. `bail` is how things stand with the bucket and the water below.
 * On deck, what floats by comes before a gun, a lever or a barrel at your feet as long as you look at it no less squarely, since it is soon gone. Look at the other thing and F is for that.
 * `room` is whether the ship's store has room for another bundle of planks.
 * `digging` is true while they are still holding on from the last find, so that what they just dug up does not take their hands off the spade.
 */
export function handy(d: ShipDef, pose: Pose, level: number, p: PlayerState, yaw: number, loot: ArrayLike<Loot>, out: Handy, bail?: Bailing, digging = false, room = false, /** they are aboard a raider that has struck to us */ prize = false): Handy {
  out.act = ''; out.item = -1; out.station = undefined; out.ladder = undefined;
  if (p.station !== 0) return out;
  // Aboard a raider there are only her goods, down in the hold, and the way off her. And once she has struck, her wheel and her guns.
  if (onFoe(p.frame)) {
    if (p.load) { out.act = 'drop'; return out; }
    let best = 99;
    for (let i = 0; i < loot.length; i++) {
      const a = loot[i];
      if (!a.kind || a.by || a.frame !== p.frame || Math.abs(a.y - p.y) > 1.2) continue;
      const dx = a.x - p.x, dz = a.z - p.z, far = Math.hypot(dx, dz), facing = far < 0.6 ? 0.7 : (Math.sin(yaw) * dx + Math.cos(yaw) * dz) / far, off = far + (1 - facing) * 6;
      if (far < REACH.lift && facing > 0.2 && off < best) { best = off; out.item = i; }
    }
    if (out.item >= 0) out.act = loot[out.item].deep ? 'guarded' : 'lift';
    // Beaten, she can be sailed like our own.
    else if (prize && p.grounded && (out.station = stationInReach(RAIDER, p, yaw))) out.act = 'station';
    return out;
  }
  const aboard = p.frame === FRAME.SHIP, full = p.load > 0, gone = (bail?.flood ?? 0) >= 1;
  if (bail && aboard && bucketAct(d, p, yaw, bail, out)) return out;
  // Where they are, in the world and beside the ship.
  if (aboard) { shipToWorld(pose, p.x, p.y, p.z, w); l.x = p.x; l.y = p.y; l.z = p.z; }
  else { w.x = p.x; w.z = p.z; w.y = p.frame === FRAME.WATER ? worldY(p.y, level) : p.y; worldToShip(pose, w.x, w.y, w.z, l); }
  const wx = w.x, wy = w.y, wz = w.z, fromShip = Math.hypot(wx - pose.x, wz - pose.z);

  if (full) {
    if (p.frame === FRAME.LAND && atTrader(wx, wz) && worth(p.load, 0) && !boughtBy(p, loot)) { out.act = 'sell'; return out; }
    if (!aboard && !gone && (out.ladder = ladderInReach(d, l.x, l.y, l.z))) { out.act = 'climb'; return out; }
    if (aboard && room && p.load === LOOT.PLANKS) { out.act = 'stow'; return out; }
    if (aboard && (out.ladder = ashoreFrom(d, pose, p, yaw))) { out.act = 'ashore'; return out; }
    out.act = 'drop';
    return out;
  }

  // Loot within arm's reach, then loot that needs a hook or a rope.
  let near = 99, dig = -1, hole = 0, straight = 0, hook = -1, hookOff = 99, atHook = 0, haul = -1;
  const reach = p.frame === FRAME.WATER ? REACH.swim : REACH.lift, swims = p.frame === FRAME.WATER, dives = swims && p.y < DIVING;
  for (let i = 0; i < loot.length; i++) {
    const a = loot[i];
    // What lies in a raider is only for those who are aboard her.
    if (!a.kind || a.by || onFoe(a.frame)) continue;
    if (a.frame === FRAME.SHIP) { shipToWorld(pose, a.x, a.y, a.z, o); if (aboard && Math.abs(a.y - p.y) > 1.2) continue; } else { o.x = a.x; o.y = a.y; o.z = a.z; }
    const far = Math.hypot(o.x - wx, o.z - wz);
    if (a.deep) {
      // One at a time, from the top.
      if (dig < 0 && a.frame === FRAME.LAND && p.frame === FRAME.LAND && far < REACH.dig) { dig = i; hole = far < 0.6 ? 0.8 : (Math.sin(yaw) * (o.x - wx) + Math.cos(yaw) * (o.z - wz)) / far; }
      // Down beside it you simply pick it up, looking or not. From above it takes a rope, and nothing comes out of a wreck that way.
      if (a.frame === FRAME.WATER && dives) { if (Math.hypot(far, a.y - wy - 0.6) < REACH.swim && far < near) { near = far; out.item = i; } }
      // Where the sea has fallen it lies at your feet.
      else if (a.frame === FRAME.WATER && p.frame === FRAME.LAND) { if (far < REACH.lift && Math.abs(a.y - wy) < 1.2 && far < near) { near = far; out.item = i; } }
      else if (a.frame === FRAME.WATER && p.frame !== FRAME.LAND && !inWreck(a.x, a.z) && far < (aboard ? REACH.haul : REACH.haul / 2)) haul = i;
      continue;
    }
    if (a.frame === FRAME.WATER && aboard) {
      // The one you look at, before the nearest.
      worldToShip(pose, o.x, 0, o.z, o);
      const square = far < 0.01 ? 1 : (Math.sin(yaw) * (o.x - p.x) + Math.cos(yaw) * (o.z - p.z)) / Math.max(0.01, Math.hypot(o.x - p.x, o.z - p.z)), off = far + (1 - square) * 6;
      if (far < REACH.hook && off < hookOff) { hookOff = off; hook = i; atHook = square; }
      continue;
    }
    if (far >= reach || (a.frame === FRAME.WATER && p.y < -REACH.swim) || (a.frame !== FRAME.WATER && Math.abs(o.y - wy) > 1.6)) continue;
    // What you are standing on is yours, unless you look at something else.
    const facing = far < 0.6 ? 0.7 : (Math.sin(yaw) * (aboard ? a.x - p.x : o.x - wx) + Math.cos(yaw) * (aboard ? a.z - p.z : o.z - wz)) / far;
    // On deck a lever or a gun may be what you are looking at. Ashore nothing else is, so whatever you just dug up is yours.
    // Where several lie together, the one you look at counts for more than the one you stand nearest.
    const off = far + (1 - facing) * 6;
    if ((!aboard || facing > 0.2) && off < near) { near = off; out.item = i; straight = facing; }
  }
  // With more still buried, you dig, unless you turn to face something that is already out.
  if (dig >= 0 && (digging || out.item < 0 || straight < Math.max(0.8, hole))) { out.act = 'dig'; out.item = dig; return out; }
  // Empty-handed at the counter: everything else he can have fetched. A chest at your feet still comes first.
  if (p.frame === FRAME.LAND && atTrader(wx, wz) && !(out.item >= 0 && (loot[out.item].kind === LOOT.CHEST || loot[out.item].kind === LOOT.HOARD))) for (let i = 0; i < loot.length; i++) if (fetchable(loot[i], pose)) { out.act = 'sellall'; out.item = -1; return out; }
  if (hook >= 0 && atHook > AT_IT && p.grounded && !(out.item >= 0 && straight > atHook + SURER)) {
    const s = out.item < 0 ? stationInReach(d, p, yaw) : undefined, sx = s ? s.prop.x - p.x : 0, sz = s ? s.prop.z - p.z : 0;
    if (!s || (Math.sin(yaw) * sx + Math.cos(yaw) * sz) / Math.max(0.01, Math.hypot(sx, sz)) <= atHook + SURER) { out.act = 'hook'; out.item = hook; return out; }
  }
  if (out.item >= 0) { out.act = 'lift'; return out; }
  // Nothing to sell: see what he has.
  if (p.frame === FRAME.LAND && atTrader(wx, wz)) { out.act = 'trade'; return out; }
  if (aboard) {
    if (!p.grounded) return out;
    if ((out.ladder = ashoreFrom(d, pose, p, yaw))) { out.act = 'ashore'; return out; }
    if ((out.station = stationInReach(d, p, yaw))) { out.act = 'station'; return out; }
    if (hook >= 0) { out.act = 'hook'; out.item = hook; return out; }
    if (haul >= 0) { out.act = 'haul'; out.item = haul; }
    return out;
  }
  if (haul >= 0) { out.act = 'haul'; out.item = haul; return out; }
  if (!gone && (out.ladder = ladderInReach(d, l.x, l.y, l.z))) { out.act = 'climb'; return out; }
  if (leftBehind(p.frame, fromShip, bail?.flood ?? 0)) out.act = 'rescue';
  return out;
}

const T = TRADER.trader!;
export const TRADER_AT = { x: TRADER.x + T.x, z: TRADER.z + T.z, yaw: T.yaw } as const;
/** Where a customer stands, facing him across the counter. */
export const COUNTER_AT = { x: TRADER.x + SHOP.stand, z: TRADER_AT.z } as const;
/** In front of the stall, or up against the counter between its walls. */
export const atTrader = (x: number, z: number): boolean => x > TRADER.x + (Math.abs(z - TRADER.z) < SHOP.z1 ? SHOP.counter.x1 : SHOP.x1) && Math.hypot(x - TRADER_AT.x, z - TRADER_AT.z) < REACH.trader;
/** Everywhere the great chest may lie, and on which island. Those on Gullbone Isle come first: rooms that are not drawn afresh keep to them. */
const SITES = [TREASURE, ...ISLANDS.filter((i) => i !== TREASURE)].flatMap((isle) => isle.sites.map((s) => ({ x: isle.x + s.x, z: isle.z + s.z, clue: s.clue, isle })));
export const digSite = (n: number): (typeof SITES)[number] => SITES[n % SITES.length];
/** The island the voyage's chest sends the crew to: where it is buried or lies, or the trader's once it is in somebody's arms or aboard. */
export function goalIsle(loot: ArrayLike<Loot>, site: number): Island | undefined {
  const c = loot[0];
  if (c?.kind !== LOOT.CHEST) return undefined;
  if (c.by || c.frame === FRAME.SHIP) return TRADER;
  return c.frame !== FRAME.LAND ? undefined : c.deep ? digSite(site).isle : islandAt(c.x, c.z);
}
export const siteCount = SITES.length, gullbone = TREASURE.sites.length;
/** Open fires, in the world. */
export const FIRES = ISLANDS.flatMap((i) => i.props.filter((o) => o.kind === 'fire').map((o) => ({ x: i.x + o.x, z: i.z + o.z })));
/** Baskets of fruit: where they stand, in the world. */
export const BASKETS = ISLANDS.flatMap((i) => i.fruit.map((f) => ({ x: i.x + f.x, z: i.z + f.z })));
/** Beside each old wreck ashore the sea leaves a bundle of planks. */
export const TIMBER = [{ x: TREASURE.x + 3.9, z: TREASURE.z + 41.9 }, { x: LAIR.x - 24, z: LAIR.z + 25.2 }];

/** Can someone in this state keep hold of what they carry? */
export const canHold = (p: PlayerState): boolean => p.station === 0 || isClimbing(p.station);
export const nearIsland = (x: number, z: number): number => islandAt(x, z)?.id ?? -1;
