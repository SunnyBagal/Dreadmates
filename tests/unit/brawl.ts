import {
  ACT, BLOWS, BTN, CUTTER, DT, EYE, FOOD, FRAME, GUARDS, HANDS, HP, ITEM, LAIR, PISTOL, RAIDER, REACH, RIFLE, SWEEP, Sea, freshArms, groundHeight, landFloor, rng, stepPlayer, wrapAngle,
  type PlayerInput,
} from '@dreadmates/shared';
import { Arsenal } from '../../server/src/arsenal.ts';
import { Guards } from '../../server/src/guards.ts';
import { PlayerSchema, VoyageState } from '../../server/src/schema.ts';

/**
 * A fight on the black island between the real guardians and pretend players who walk by the real rules and hold the real weapons:
 * every shot, swing and reload goes through the shared step and the server's arsenal, as in a voyage.
 * They play carefully: they open with the rifle, wake as few as they can, keep their distance, step out of a blow when they
 * see it coming, strike while the thing stands open, and eat when there is room to. They are also human: it takes them about
 * a third of a second to react, they miss some of the signs, more of them behind their back, and not every shot goes home.
 */
export interface Skill { react: number; sees: number; blind: number; aim: number; /** How often they meet a blow they have seen with a raised blade instead of stepping out of it, if there is time to draw. */ guards?: number }
export const CAREFUL: Skill = { react: 0.36, sees: 0.85, blind: 0.4, aim: 0.75 };
/** As careful, and trusting to the cutlass: half of what they see coming they meet on the blade. */
export const FENCER: Skill = { ...CAREFUL, guards: 0.5 };
/** Someone who has done this many times. */
export const SHARP: Skill = { react: 0.28, sees: 0.95, blind: 0.5, aim: 0.88 };
/** First evening with the game. */
export const GREEN: Skill = { react: 0.45, sees: 0.7, blind: 0.25, aim: 0.6 };
/** Seconds a person takes to settle their aim before a shot, on top of what the weapon needs. */
const SETTLE = { rifle: 0.35, pistol: 0.15 } as const;

interface Fighter { p: PlayerSchema; busy: number; bite: number; side: number; seen: Map<number, { id: number; at: number; sees: boolean; ward: number }>; out: number }
export interface Result { won: boolean; seconds: number; falls: number; left: number; blows: number; landed: number }

export function crewOf(st: VoyageState, slot: number, x: number, z: number): PlayerSchema {
  const p = new PlayerSchema();
  Object.assign(p, { slot, frame: FRAME.LAND, x, y: landFloor(x, z, 9, 9), z, vx: 0, vy: 0, vz: 0, grounded: true, station: 0, ctl: 0, ctl2: 0, held: 0, load: 0, yaw: 0, pitch: 0, ...freshArms() });
  st.players.set(`p${slot}`, p);
  return p;
}
export function island(seed = 1, onHit: () => void = () => {}): { st: VoyageState; guards: Guards; news: unknown[] } {
  const st = new VoyageState(), news: unknown[] = [];
  for (let i = 0; i < 4; i++) st.hp.push(HP.full);
  const guards = new Guards(st, (p, by) => { onHit(); st.hp[p.slot] = Math.max(0, st.hp[p.slot] - by); }, (_t, m) => news.push(m), rng(seed));
  return { st, guards, news };
}

/** `size` of them land with this much fruit between them. One who falls is back from the ship after a while, but if nobody is left standing the fight is lost. */
export function brawl(size: number, seed: number, skill = CAREFUL, fruit = 3 + size, limit = 420): Result {
  let landed = 0;
  const { st, guards } = island(seed, () => { landed++; }), r = rng(seed * 77 + 5), gs = st.guards;
  const all: Fighter[] = Array.from({ length: size }, (_, i) => ({ p: crewOf(st, i, LAIR.x - 36, LAIR.z + (i - (size - 1) / 2) * 2), busy: 0, bite: 0, side: r() < 0.5 ? 1 : -1, seen: new Map(), out: 0 }));
  const started = new Float64Array(gs.length), was = new Uint8Array(gs.length), arsenal = new Arsenal(CUTTER, RAIDER, [guards], () => {}), sea = new Sea().set(0, 0);
  let falls = 0, blows = 0;
  const input: PlayerInput = { mx: 0, mz: 0, yaw: 0, pitch: 0, buttons: 0, item: ITEM.HANDS, aimYaw: 0, aimPitch: 0 };

  for (let n = 0; n < limit * 60; n++) {
    const t = n * DT;
    for (let i = 0; i < gs.length; i++) if (gs[i].act !== was[i]) { was[i] = gs[i].act; started[i] = t; if (BLOWS[gs[i].act]) blows++; }
    if (guards.alive === 0) return { won: true, seconds: t, falls, left: all.filter((f) => !f.out).length, blows, landed };
    if (all.every((f) => f.out > 0)) return { won: false, seconds: t, falls, left: guards.alive, blows, landed };
    for (const f of all) {
      const { p } = f, s = p.slot;
      if (f.out > 0) { if ((f.out -= DT) <= 0) { st.hp[s] = HP.full; p.x = LAIR.x - 36; p.z = LAIR.z; p.y = landFloor(p.x, p.z, 9, 9); p.frame = FRAME.LAND; Object.assign(p, freshArms()); f.out = 0; } continue; }
      // Four seconds on the floor, then over the side and back up the path.
      if (st.hp[s] <= 0) { falls++; f.out = HP.down + 14; p.frame = FRAME.SHIP; p.x = p.z = 0; f.bite = 0; continue; }
      f.busy = Math.max(0, f.busy - DT);
      if (f.bite > 0 && (f.bite -= DT) <= 0) st.hp[s] = Math.min(HP.full, st.hp[s] + FOOD.heal);

      // Whom to fight: whatever is awake and nearest, or else the sleeper nearest the landing.
      let foe = -1, near = Infinity, awake = 0;
      for (let i = 0; i < gs.length; i++) {
        const g = gs[i]; if (g.act === ACT.DEAD) continue;
        const up = g.act >= ACT.WAKING, far = Math.hypot(g.x - p.x, g.z - p.z) + (up ? 0 : 60 + (g.kind ? 30 : 0));
        if (up) awake++;
        if (far < near) { near = far; foe = i; }
      }
      if (foe < 0) break;
      const g = gs[foe], dx = g.x - p.x, dz = g.z - p.z, far = Math.hypot(dx, dz), at = Math.atan2(dx, dz), reach = far - GUARDS[g.kind].r;
      let gx = 0, gz = 0;

      // The blow they have seen coming, and the way out of it.
      let dodge = false, ward = -1, raise = false;
      for (let i = 0; i < gs.length; i++) {
        const h = gs[i], b = BLOWS[h.act]; if (!b) continue;
        const hx = p.x - h.x, hz = p.z - h.z, off = Math.hypot(hx, hz), id = Math.round(started[i] * 60);
        let e = f.seen.get(i);
        if (!e || e.id !== id) { const facing = Math.abs(wrapAngle(Math.atan2(-hx, -hz) - p.yaw)) < 0.9; e = { id, at: started[i] + skill.react * (0.8 + r() * 0.7), sees: r() < (facing ? skill.sees : skill.blind), ward: skill.guards && r() < skill.guards ? 0.13 + (r() - 0.5) * 0.16 : 0 }; f.seen.set(i, e); }
        if (!e.sees || t < e.at || t - started[i] > b.wind + b.strike || off > b.to + 3) continue;
        const sin = Math.sin(h.yaw), cos = Math.cos(h.yaw), out = hx * sin + hz * cos, across = hx * cos - hz * sin;
        const danger = h.act === ACT.SNAP ? off < SWEEP.snap + 0.6 : h.act === ACT.SMASH ? Math.hypot(out - SWEEP.smashOut, across) < SWEEP.smashWide + 0.6 : out > -1 && Math.abs(across) < 2.1;
        if (!danger) continue;
        // Met on the blade, raised a moment before it falls, give or take a human hand.
        if (e.ward) { const falls = b.wind + b.strike * 0.5; ward = i; raise ||= t - started[i] > falls - e.ward; continue; }
        dodge = true;
        if (h.act === ACT.SNAP) { gx += hx / off; gz += hz / off; }
        else {
          // Wait for it to commit, then step aside.
          const way = across === 0 ? f.side : Math.sign(across);
          gx += cos * way + (h.act === ACT.SMASH ? hx / off * 0.6 : 0); gz += -sin * way + (h.act === ACT.SMASH ? hz / off * 0.6 : 0);
        }
      }
      const resting = BLOWS[g.act] && t - started[foe] > BLOWS[g.act].wind + BLOWS[g.act].strike + 0.12, balls = p.rifle + p.pistol, up = g.act >= ACT.WAKING;
      let swing = false;
      if (!dodge) {
        const go = (k: number) => { gx += Math.sin(at) * k; gz += Math.cos(at) * k; };
        if (!up && awake === 0) {
          // Load everything and heal before starting on the next one.
          if (far > 12.5) go(1); else if (far < 11) go(-1);
        } else if (resting && reach < 3.6 && f.busy < 0.4) { if (reach > 1.2) go(1); swing = true; }
        else if (far < (balls ? 7.5 : 10)) { go(-1); gx += Math.cos(at) * f.side * 0.5; gz -= Math.sin(at) * f.side * 0.5; }
        else if (balls && far > 13) go(0.8);
        // Never back into the sea, or into a corner, if they can help it.
        const ahead = groundHeight(p.x + gx * 2.5, p.z + gz * 2.5);
        if (up && ahead < 0.5) { const c = Math.atan2(LAIR.x - 14 - p.x, LAIR.z - p.z); gx = Math.sin(c + f.side); gz = Math.cos(c + f.side); }
        if (r() < DT * 0.4) f.side = -f.side;
      }

      // Hands: one thing at a time. A gun being loaded stays in hand until it is done, unless there is a chance to strike.
      const calm = far > 7.5 || (!up && awake === 0), quiet = !up && awake === 0;
      let item = p.item, press = 0, aim = at;
      if (f.bite <= 0) {
        if (st.hp[s] <= 60 && fruit > 0 && calm && !dodge && p.charge === 0) { fruit--; f.bite = FOOD.bite; }
        else if (swing) { item = ITEM.SWORD; if (p.item === item && reach < REACH) press = BTN.FIRE; }
        else if (p.charge > 0) { /* still loading */ }
        else if (quiet && (p.rifle < RIFLE.holds || p.pistol < PISTOL.holds)) { item = p.rifle < RIFLE.holds ? ITEM.RIFLE : ITEM.PISTOL; press = BTN.LOAD; }
        else if (quiet && ((st.hp[s] <= 60 && fruit > 0) || far > 13)) { /* not yet */ }
        else if (balls && far < 16) {
          item = p.rifle > 0 ? ITEM.RIFLE : ITEM.PISTOL;
          if (p.item !== item || p.wait > 0) f.busy = item === ITEM.RIFLE ? SETTLE.rifle : SETTLE.pistol;
          else if (f.busy <= 0) { press = BTN.FIRE; if (r() > skill.aim) aim += 0.35; }
        } else if (!balls && far > 4) { if (p.item !== ITEM.PISTOL && p.item !== ITEM.RIFLE) item = awake > 1 || r() < 0.5 ? ITEM.PISTOL : ITEM.RIFLE; press = BTN.LOAD; }
      }
      if (dodge) ward = -1;
      if (ward >= 0) { item = ITEM.SWORD; press = 0; gx = gz = 0; }
      const len = Math.hypot(gx, gz), face = ward >= 0 ? Math.atan2(gs[ward].x - p.x, gs[ward].z - p.z) : at;
      input.yaw = face; input.item = item; input.aimYaw = aim; input.hands = ward >= 0 && raise ? HANDS.GUARD : 0;
      // Aim at the middle of it. Whatever stands in the way is hit instead.
      input.aimPitch = Math.atan2(groundHeight(g.x, g.z) + 0.9 - p.y - EYE, Math.max(far, 1));
      // A trigger has to be let go before it can be pulled again.
      input.buttons = press && !(p.held & press && press !== BTN.FIRE) && !(item !== ITEM.SWORD && p.held & BTN.FIRE) ? press : 0;
      input.mz = input.mx = 0;
      if (len > 0.1) { const k = wrapAngle(Math.atan2(gx, gz) - at); input.mz = Math.round(Math.cos(k)); input.mx = -Math.round(Math.sin(k)); }
      const blown = p.blows;
      stepPlayer(CUTTER, p, input, DT);
      if (p.blows !== blown) arsenal.blow(p, input, n * DT, sea);
      arsenal.swing(p, input, n * DT, sea);
      if (p.frame === FRAME.LAND && groundHeight(p.x, p.z) < -1) { p.x -= p.vx * DT; p.z -= p.vz * DT; }
    }
    guards.step(DT);
  }
  return { won: false, seconds: limit, falls, left: guards.alive, blows, landed };
}
