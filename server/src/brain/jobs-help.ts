import { FRAME, ORDER, PLAYER, STATION, hullHalfWidth, onShip } from '@dreadmates/shared';
import type { PlayerSchema } from '../schema.ts';
import type { Brains } from './brains.ts';
import { JOB } from './kinds.ts';
import { DONE, FAIL, GOING, flat, vec, type Job, type Mind } from './mind.ts';
import { dash, haulIn, throws } from './quick.ts';
import { go, railBy } from './travel.ts';

/** How far a thrown line reaches from the rail, how far off the ship a mate will jump in after somebody, and seconds of kneeling to get someone up. */
const LINE = 11, SWIM = 42, UP = 1.3;
const l = vec();
/** Does somebody in the water want fetching? People who dive or swim about by the ship on purpose do not. */
function wants(b: Brains, m: Mind, p: PlayerSchema): boolean {
  if (p === m.p || p.frame !== FRAME.WATER) return false;
  const asked = b.minds.some((o) => o.order === ORDER.FETCH && o.by === p.slot);
  return asked || (b.adrift(p) && (b.limp(p) || b.afloat(p) > 6 || flat(p, b.world.sim) > 30));
}
/** A line from the rail for a swimmer beside the ship, or in after one she cannot reach. */
const RESCUE: Job = {
  id: JOB.RESCUE, name: 'rescue',
  seek(b, m, offer) {
    if (b.world.sim.flood >= 1) return;
    for (const p of b.folk) {
      if (!wants(b, m, p)) continue;
      const far = flat(b.at(m.p, l), p), beside = onShip(m.p.frame) && (flat(p, b.world.sim) < LINE + 6 || throws(b, m, p));
      if (beside) offer(p.slot, 78 - far * 0.1);
      // Someone who cannot help themselves, near by, and somebody left aboard to mind her.
      else if (b.limp(p) && far < SWIM && b.world.sim.speed < 5 && (m.p.frame === FRAME.WATER || b.minds.some((o) => o !== m && onShip(o.p.frame) && !o.down))) offer(p.slot, 71 - far * 0.1);
    }
  },
  act(b, m, dt) {
    const p = b.person(m.at), { body } = m, { def, sim } = b.world;
    if (!p || p.frame !== FRAME.WATER) return DONE;
    if (!m.step) { m.step = 1; b.say(m, 'man', 12); }
    if (haulIn(b, m, p, -1, p.slot)) return GOING;
    if (onShip(m.p.frame) && (throws(b, m, p) || flat(p, sim) < LINE + 6)) {
      b.toShip(p.x, 0, p.z, l);
      const r = railBy(def, l.x, l.z);
      if (!go(b, m, FRAME.SHIP, r.x, r.y, r.z, 0.6, dt)) return GOING;
      const yaw = body.toward(l.x, l.z);
      body.face(yaw, -0.5);
      const off = Math.hypot(Math.max(0, Math.abs(l.x) - hullHalfWidth(def, Math.max(def.stern, Math.min(def.bow, l.z)))), l.z - m.p.z);
      if (body.facing(yaw, 0.6) && off < LINE) b.world.line(p);
      return GOING;
    }
    if (m.p.frame === FRAME.WATER) {
      if (flat(m.p, p) > 1.4) { body.drift(p.x - m.p.x, p.z - m.p.z); dash(m, p.x, p.z); return GOING; }
      // An arm round them, and back toward her.
      body.drift(sim.x - m.p.x, sim.z - m.p.z, 0.7);
      b.world.line(p);
      return GOING;
    }
    if (!b.limp(p)) return FAIL;
    go(b, m, FRAME.WATER, p.x, PLAYER.float, p.z, 1, dt);
    return GOING;
  },
};
/** Get somebody who has been knocked down back on their feet, where they fell. */
const REVIVE: Job = {
  id: JOB.REVIVE, name: 'help up',
  seek(b, m, offer) {
    for (const p of b.folk) if (p !== m.p && p.station === STATION.DOWN && p.frame === m.p.frame && p.frame !== FRAME.WATER) { const far = flat(p, m.p); if (far < 11) offer(p.slot, 79 - far); }
  },
  act(b, m, dt) {
    const p = b.person(m.at), { body } = m;
    if (!p || p.station !== STATION.DOWN || p.frame !== m.p.frame) return DONE;
    if (!go(b, m, p.frame, p.x, p.y, p.z, 1.2, dt)) return GOING;
    body.face(body.toward(p.x, p.z), -0.8);
    if ((m.timer += dt) < UP) return GOING;
    b.world.raise(p); b.say(m, 'up', 3);
    return DONE;
  },
};
export const HELP: readonly Job[] = [RESCUE, REVIVE];
