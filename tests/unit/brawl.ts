import {
  ACT, BLOWS, BODIES, BTN, CUTTER, DT, EYE, FOOD, FRAME, GUARD, GUARDS, HANDS, HP, ITEM, LAIR, PISTOL, REACH, RIFLE, Sea, bearing, blowOf, footing, freshArms, groundHeight, headAt, hidden, landFloor, rng, stepPlayer, wrapAngle,
  type PlayerInput,
} from '@dreadmates/shared';
import { Arsenal } from '../../server/src/arsenal.ts';
import { dodge, reachOf, type Threat } from '../../server/src/brain/dodge.ts';
import { Guards } from '../../server/src/guards.ts';
import { PlayerSchema, VoyageState } from '../../server/src/schema.ts';

/**
 * A fight on the black island between the real guardians and pretend players who walk by the real rules and hold the real weapons:
 * every shot, swing and reload goes through the shared step and the server's arsenal, as in a voyage.
 * They know every blow by heart and work out the best way past it, keep off, strike while the thing stands open, go for its back when it is
 * busy with a friend and for its head when it is down, load behind a friend's back, and eat when there is room to. They are also human: they need a moment
 * to react, miss some of the signs, more of them behind their back, and not every shot goes home.
 */
export interface Skill { react: number; sees: number; blind: number; aim: number; /** How often a ball aimed at the head finds it. */ head: number; /** How often they meet a blow they have seen with a raised blade instead of stepping out of it, if there is time to draw. */ guards?: number }
/** An evening or two with the game. */
export const CAREFUL: Skill = { react: 0.36, sees: 0.85, blind: 0.4, aim: 0.75, head: 0.25 };
/** Good players. */
export const GOOD: Skill = { react: 0.29, sees: 0.92, blind: 0.5, aim: 0.85, head: 0.45 };
/** The best there are: better than the owner, who beat all of them alone in round 3. */
export const EXCELLENT: Skill = { react: 0.23, sees: 0.98, blind: 0.65, aim: 0.95, head: 0.7 };
/** Excellent, and trusting to the cutlass: half of what they see coming they meet on the blade. */
export const FENCER: Skill = { ...EXCELLENT, guards: 0.5 };
/** First evening with the game. */
export const GREEN: Skill = { react: 0.45, sees: 0.7, blind: 0.25, aim: 0.6, head: 0.1 };
/** Seconds a person takes to settle their aim before a shot, on top of what the weapon needs. */
const SETTLE = { rifle: 0.35, pistol: 0.15 } as const;

export interface Fighter { p: PlayerSchema; busy: number; bite: number; side: number; seen: Map<number, { id: number; at: number; sees: boolean; ward: number }>; out: number; way: { x: number; z: number; jump: boolean } | undefined; think: number; high: boolean }
export interface Result { won: boolean; seconds: number; /** Of those, how many the great one was up. */ his: number; falls: number; left: number; part: number; health: number; blows: number; landed: number; by: Record<number, number> }

export function crewOf(st: VoyageState, slot: number, x: number, z: number): PlayerSchema {
  const p = new PlayerSchema();
  Object.assign(p, { slot, frame: FRAME.LAND, x, y: landFloor(x, z, 9, 9), z, vx: 0, vy: 0, vz: 0, grounded: true, station: 0, ctl: 0, ctl2: 0, held: 0, load: 0, yaw: 0, pitch: 0, ...freshArms() });
  st.players.set(`p${slot}`, p);
  return p;
}
export function island(seed = 1, onHit: () => void = () => {}): { st: VoyageState; guards: Guards; news: unknown[] } {
  const st = new VoyageState(), news: unknown[] = [];
  for (let i = 0; i < BODIES; i++) st.hp.push(HP.full);
  const guards = new Guards(st, (p, by) => { onHit(); st.hp[p.slot] = Math.max(0, st.hp[p.slot] - by); }, (_t, m) => news.push(m), rng(seed));
  return { st, guards, news };
}

/** One fight as the pretend players see it: who they are up against, since when each of them has been at what it does, the fruit left between them, and the keys the last of them to decide wants to press. */
export interface Bout { st: VoyageState; size: number; skill: Skill; r: () => number; fruit: number; started: Float64Array; was: Int32Array; input: PlayerInput }
export const bout = (st: VoyageState, size: number, skill: Skill, r: () => number, fruit: number): Bout => ({ st, size, skill, r, fruit, started: new Float64Array(st.guards.length), was: new Int32Array(st.guards.length).fill(-1), input: { mx: 0, mz: 0, yaw: 0, pitch: 0, buttons: 0, item: ITEM.HANDS, aimYaw: 0, aimPitch: 0 } });
export const fighter = (p: PlayerSchema, r: () => number): Fighter => ({ p, busy: 0, bite: 0, side: r() < 0.5 ? 1 : -1, seen: new Map(), out: 0, way: undefined, think: 0, high: false });
/** Note what each of them has begun since the last step. How many of those were blows. */
export function watchThem(o: Bout, t: number): number {
  const { started, was } = o, gs = o.st.guards;
  let blows = 0;
  for (let i = 0; i < gs.length; i++) { const id = gs[i].nth * 32 + gs[i].act; if (id !== was[i]) { was[i] = id; started[i] = t; if (BLOWS[gs[i].act]) blows++; } }
  return blows;
}
const crown = { y: 0, out: 0, r: 0, trunk: 0, neck: 0 }, threats: Threat[] = [];
/** What one of them does this step, left in `o.input`. False if there is nobody left to fight. */
export function decide(f: Fighter, o: Bout, t: number): boolean {
  const { st, size, skill, r, started, was, input } = o, gs = st.guards, { p } = f, s = p.slot;
  // Whom to fight: the great one while he is down, or else whatever is awake and nearest, or the sleeper nearest the landing.
  let foe = -1, near = Infinity, awake = 0;
  const open = (i: number): boolean => { const g = gs[i], b = blowOf(g.act, g.part); return g.act === ACT.REELING || (!!b?.open && t - started[i] > b.wind + g.hold / 100 + b.strike + 0.12); };
  for (let i = 0; i < gs.length; i++) {
    const g = gs[i]; if (g.act === ACT.DEAD) continue;
    const up = g.act >= ACT.WAKING, far = Math.hypot(g.x - p.x, g.z - p.z) + (up ? 0 : 60 + (g.kind ? 30 : 0)) - (open(i) && t - started[i] > skill.react ? 12 : 0) + (up && g.kind ? 4 : 0);
    if (up) awake++;
    if (far < near) { near = far; foe = i; }
  }
  if (foe < 0) return false;
  const g = gs[foe], dx = g.x - p.x, dz = g.z - p.z, far = Math.hypot(dx, dz), at = Math.atan2(dx, dz), reach = far - GUARDS[g.kind].r, blow = blowOf(g.act, g.part);
  let gx = 0, gz = 0;

  // The blows they have seen coming, and the way out of them all.
  let ward = -1, raise = false;
  threats.length = 0;
  for (let i = 0; i < gs.length; i++) {
    const h = gs[i], b = blowOf(h.act, h.part); if (!b) continue;
    const hx = p.x - h.x, hz = p.z - h.z, off = Math.hypot(hx, hz), id = was[i], wind = b.wind + h.hold / 100;
    let e = f.seen.get(i);
    // One blow that follows from another is expected, and seen a little sooner.
    if (!e || e.id !== id) { const facing = Math.abs(wrapAngle(Math.atan2(-hx, -hz) - p.yaw)) < 0.9; e = { id, at: started[i] + skill.react * (0.8 + r() * 0.6), sees: r() < (facing ? skill.sees : skill.blind), ward: skill.guards && !b.crush && b.hurt && !b.beat && r() < skill.guards ? 0.13 + (r() - 0.5) * 0.16 : 0 }; f.seen.set(i, e); }
    // The long ones nobody misses for long.
    if ((!e.sees && t < started[i] + 1) || t < e.at || t - started[i] > wind + b.strike || off > reachOf(b, h.act)) continue;
    // Met on the blade, raised a moment before it falls, give or take a human hand.
    if (e.ward && off < b.to + 1) { ward = i; raise ||= t - started[i] > wind + b.strike * 0.5 - e.ward; continue; }
    threats.push({ g: h, age: t - started[i] });
  }
  if (!threats.length) f.way = undefined;
  else if (((f.think -= DT) <= 0 && (p.grounded || !f.way?.jump)) || !f.way) { const w = dodge(threats, p); f.way = w && { x: w.x, z: w.z, jump: w.jump }; f.think = 0.066; }
  const dodging = !!f.way;
  if (f.way) { gx = f.way.x; gz = f.way.z; }
  const resting = !!blow && t - started[foe] > blow.wind + g.hold / 100 + blow.strike + 0.12, bare = open(foe), balls = p.rifle + p.pistol, up = g.act >= ACT.WAKING, back = up && size > 1 && Math.abs(bearing(g, p.x, p.z)) > 1.3;
  let swing = false;
  if (!dodging) {
    const go = (k: number) => { gx += Math.sin(at) * k; gz += Math.cos(at) * k; };
    if (!up && awake === 0) {
      // Load everything and heal before starting on the next one.
      if (far > 12.5) go(1); else if (far < 11) go(-1);
    } else if ((resting || g.act === ACT.REELING || (back && st.hp[s] > 45)) && reach < (bare ? 9 : back ? 5 : 3.6) && f.busy < 0.4 && !(bare && p.rifle && reach > 2.5)) { if (reach > 1.2) go(1); swing = reach < 3; }
    else if (far < (balls ? 7.5 : 10)) { go(-1); gx += Math.cos(at) * f.side * 0.6; gz -= Math.sin(at) * f.side * 0.6; }
    else if (balls && (far > 13 || hidden(g.x, g.z, p.x, p.z))) go(0.8);
    // Never back into the sea, or into a corner, if they can help it.
    const n1 = Math.hypot(gx, gz) || 1, ax = p.x + gx / n1 * 2.5, az = p.z + gz / n1 * 2.5;
    if (up && (gx || gz) && !swing && (groundHeight(ax, az) < 0.5 || LAIR.posts.some((o) => Math.hypot(o.x - ax, o.z - az) < o.r + 0.4))) { const c = Math.atan2(LAIR.x - 14 - p.x, LAIR.z - p.z); gx = Math.sin(c + f.side); gz = Math.cos(c + f.side); }
    if (r() < DT * 0.4) f.side = -f.side;
  }

  // Hands: one thing at a time. A gun being loaded stays in hand until it is done, unless there is a chance to strike.
  const calm = far > 7 || (!up && awake === 0) || back, quiet = !up && awake === 0;
  let item = p.item, press = 0, aim = at;
  if (f.bite <= 0) {
    if (st.hp[s] <= 60 && o.fruit > 0 && calm && !dodging && p.charge === 0) { o.fruit--; f.bite = FOOD.bite; }
    else if (swing) { item = ITEM.SWORD; if (p.item === item && reach < REACH) press = BTN.FIRE; }
    else if (p.charge > 0 && p.item !== ITEM.SWORD) { /* still loading */ }
    else if (quiet && (p.rifle < RIFLE.holds || p.pistol < PISTOL.holds)) { item = p.rifle < RIFLE.holds ? ITEM.RIFLE : ITEM.PISTOL; press = BTN.LOAD; }
    else if (quiet && ((st.hp[s] <= 60 && o.fruit > 0) || far > 13)) { /* not yet */ }
    else if (balls && far < 18) {
      item = p.rifle > 0 ? ITEM.RIFLE : ITEM.PISTOL;
      if (p.item !== item || p.wait > 0) { f.busy = item === ITEM.RIFLE ? SETTLE.rifle : SETTLE.pistol; f.high = r() < skill.head; }
      else if (f.busy <= 0) { press = BTN.FIRE; if (r() > skill.aim) aim += 0.35; }
    } else if (!balls && far > 3.5) { if (p.item !== ITEM.RIFLE) item = ITEM.RIFLE; press = BTN.LOAD; }
  }
  if (dodging) ward = -1;
  if (ward >= 0) { item = ITEM.SWORD; press = 0; gx = gz = 0; }
  const len = Math.hypot(gx, gz), face = ward >= 0 ? Math.atan2(gs[ward].x - p.x, gs[ward].z - p.z) : at;
  input.yaw = face; input.item = item; input.hands = ward >= 0 && raise ? HANDS.GUARD : 0;
  // At the head, or the middle of it. Whatever stands in the way is hit instead.
  let ty = groundHeight(g.x, g.z) + 0.9, tx = g.x, tz = g.z;
  if (f.high && item !== ITEM.SWORD) { const h = headAt(g.kind, g.act, t - started[foe], g.part, g.hold / 100, crown); ty = footing(g.kind, g.x, g.z) + h.y; tx += Math.sin(g.yaw) * h.out; tz += Math.cos(g.yaw) * h.out; if (aim === at) aim = Math.atan2(tx - p.x, tz - p.z); }
  input.aimYaw = aim;
  input.aimPitch = Math.atan2(ty - p.y - EYE, Math.max(Math.hypot(tx - p.x, tz - p.z), 1));
  // A trigger has to be let go before it can be pulled again.
  input.buttons = press && !(p.held & press && press !== BTN.FIRE) && !(item !== ITEM.SWORD && p.held & BTN.FIRE) ? press : 0;
  if (f.way?.jump) input.buttons |= BTN.JUMP;
  input.mz = input.mx = 0;
  if (len > 0.1) { const k = wrapAngle(Math.atan2(gx, gz) - face); input.mz = Math.round(Math.cos(k)); input.mx = -Math.round(Math.sin(k)); }
  return true;
}

/** `size` of them land with this much fruit between them. One who falls is back from the ship after a while, but if nobody is left standing the fight is lost. */
export function brawl(size: number, seed: number, skill = GOOD, fruit = 3 + size, limit = 900, watch?: (t: number, st: VoyageState) => void): Result {
  let landed = 0;
  const { st, guards } = island(seed, () => { landed++; }), r = rng(seed * 77 + 5), gs = st.guards, W = gs.findIndex((g) => g.kind === GUARD.BELLWARDEN), by: Record<number, number> = {};
  const all: Fighter[] = Array.from({ length: size }, (_, i) => fighter(crewOf(st, i, LAIR.x - 36, LAIR.z + (i - (size - 1) / 2) * 2), r));
  const o = bout(st, size, skill, r, fruit), arsenal = new Arsenal(CUTTER, [], [guards], () => {}), sea = new Sea().set(0, 0);
  let falls = 0, blows = 0, his = 0;
  const end = (won: boolean, seconds: number): Result => ({ won, seconds, his, falls, left: won ? all.filter((f) => !f.out).length : guards.alive, part: gs[W].part, health: gs[W].hp, blows, landed, by });

  for (let n = 0; n < limit * 60; n++) {
    const t = n * DT;
    if (watch && n % 180 === 0) watch(t, st);
    blows += watchThem(o, t);
    if (gs[W].act >= ACT.HUNTING && gs[W].act !== ACT.DEAD) his += DT;
    if (guards.alive === 0) return end(true, t);
    if (all.every((f) => f.out > 0)) return end(false, t);
    for (const f of all) {
      const { p } = f, s = p.slot;
      if (f.out > 0) { if ((f.out -= DT) <= 0) { st.hp[s] = HP.full; p.x = LAIR.x - 36; p.z = LAIR.z; p.y = landFloor(p.x, p.z, 9, 9); p.frame = FRAME.LAND; p.vx = p.vz = p.vy = 0; Object.assign(p, freshArms()); f.out = 0; f.way = undefined; } continue; }
      // Four seconds on the floor, then over the side and back up the path.
      if (st.hp[s] <= 0) { falls++; const l = (guards as any).last[s]; by[l.act] = (by[l.act] ?? 0) + 1; f.out = HP.down + 14; p.frame = FRAME.SHIP; p.x = p.z = 0; f.bite = 0; continue; }
      f.busy = Math.max(0, f.busy - DT);
      if (f.bite > 0 && (f.bite -= DT) <= 0) st.hp[s] = Math.min(HP.full, st.hp[s] + FOOD.heal);

      if (!decide(f, o, t)) break;
      const blown = p.blows;
      guards.drag(p, DT);
      stepPlayer(CUTTER, p, o.input, DT);
      if (p.blows !== blown) arsenal.blow(p, o.input, n * DT, sea);
      arsenal.swing(p, o.input, n * DT, sea);
      if (p.frame === FRAME.LAND && groundHeight(p.x, p.z) < -1) { p.x -= p.vx * DT; p.z -= p.vz * DT; }
    }
    guards.step(DT);
  }
  return end(false, limit);
}
/** What came of `n` fights of `size` friends, one voyage after another. */
export const many = (size: number, n: number, skill = GOOD): Result[] => Array.from({ length: n }, (_, i) => brawl(size, i + 1, skill));
export const share = (a: Result[]): number => a.filter((r) => r.won).length / a.length;
/** Seconds the great one was up, in the fights that were won. */
export const his = (a: Result[]): number => { const w = a.filter((r) => r.won); return w.reduce((s, r) => s + r.his, 0) / w.length; };
