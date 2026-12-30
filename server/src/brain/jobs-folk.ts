import { FRAME, ISLANDS, ORDER, deckHeight, onShip, wrapAngle } from '@dreadmates/shared';
import type { PlayerSchema } from '../schema.ts';
import type { Brains } from './brains.ts';
import { combat } from './combat.ts';
import { place, within } from './company.ts';
import { JOB } from './kinds.ts';
import { DONE, GOING, flat, vec, type Job, type Mind } from './mind.ts';
import { go } from './travel.ts';

/** How little health sends a mate running from a guardian. */
const BEATEN = 34;
const w = vec(), o = vec();
/** Whom a mate should be with: whoever told him to follow, or somebody who has gone ashore from a ship lying still. */
function leader(b: Brains, m: Mind): PlayerSchema | undefined {
  if (m.order === ORDER.FOLLOW) { const p = b.person(m.by); if (p && b.world.st.hp[p.slot] > 0) return p; }
  if (b.world.sim.speed > 1.5) return undefined;
  let best: PlayerSchema | undefined, near = 130;
  for (const p of b.folk) { if (p.bot || p.frame !== FRAME.LAND || b.world.st.hp[p.slot] <= 0) continue; const far = flat(b.at(m.p, o), p); if (far < near) { near = far; best = p; } }
  return best;
}
const FOLLOW: Job = {
  id: JOB.FOLLOW, name: 'go along', shared: true, laden: true,
  seek(b, m, offer) {
    const p = leader(b, m);
    if (!p || m === b.keeper || (b.spent(m) && !onShip(p.frame)) || (onShip(m.p.frame) && !within(b, p))) return;
    // On our own deck nobody stands behind you while she is shot at or holed: there is work, and you are never far.
    if (m.order === ORDER.FOLLOW) return offer(p.slot, onShip(p.frame) && onShip(m.p.frame) && (b.foe || b.holes) ? -16 : 30);
    // At anchor there is nothing to mind her for, and nobody goes ashore alone.
    if (b.world.sim.anchor > 0.6 && !b.world.helm.bent) offer(p.slot, 33);
  },
  act(b, m, dt) {
    const p = leader(b, m);
    if (!p || p.slot !== m.at || (onShip(m.p.frame) && !within(b, p))) return DONE;
    if (m.p.frame !== p.frame) {
      if (!m.step) { m.step = 1; if (p.frame === FRAME.LAND) b.say(m, 'ashore', 40); }
      if (p.frame === FRAME.WATER && m.p.frame === FRAME.SHIP && m.order !== ORDER.FOLLOW) return GOING;
      b.at(p, w);
      if (onShip(p.frame)) go(b, m, FRAME.SHIP, p.x, p.y, p.z, 2, dt); else go(b, m, p.frame, w.x, p.y, w.z, 2.4, dt);
      return GOING;
    }
    // Each has a place of his own behind them. He starts late and stops early, as people do.
    const s = place(b, m, p), off = flat(s, m.p), far = flat(p, m.p);
    if (m.timer > 0 ? off > 0.8 : off > 2.2 || far > 5.5) { m.timer = 1; go(b, m, p.frame, s.x, p.y, s.z, 0.6, dt, off > 3.5 ? 1 : 0.75); }
    else { m.timer = 0; glance(b, m, dt); }
    return GOING;
  },
};
/** Back to the ship, when there is nothing left to be ashore for. */
const HOME: Job = {
  id: JOB.HOME, name: 'come aboard', shared: true, laden: true,
  seek(b, m, offer) {
    if (onShip(m.p.frame) || b.world.sim.flood >= 1) return;
    // Beaten: away from them and back to her, whatever he was told, and all the way. But while one of us fights on, so does he: nothing aboard would mend him.
    if (m.p.frame === FRAME.LAND && b.world.st.hp[m.p.slot] < BEATEN && (b.hunted(m.p) || b.prowling()) && !b.led) return offer(0, 130);
    offer(0, b.world.helm.bent || (m.p.frame === FRAME.WATER && m.job?.id !== JOB.SWIM) ? 68 : b.foe && b.folk.some((p) => !p.bot && onShip(p.frame)) ? 60 : 26);
  },
  act(b, m, dt) { if (onShip(m.p.frame)) return DONE; go(b, m, FRAME.SHIP, 0, 0, 0, 1, dt); return GOING; },
};
const HOLD: Job = {
  id: JOB.HOLD, name: 'hold', shared: true, laden: true,
  seek(b, m, offer) { if (m.order === ORDER.HOLD && m !== b.keeper) offer(0, 45); },
  act(b, m, dt) {
    const s = m.post;
    if (m.p.frame !== s.frame && !(m.p.frame === FRAME.WATER && s.frame === FRAME.SHIP)) Object.assign(s, { frame: m.p.frame, x: m.p.x, y: m.p.y, z: m.p.z });
    if (go(b, m, s.frame, s.x, s.y, s.z, 0.6, dt)) glance(b, m, dt);
    return GOING;
  },
};
const FIGHT: Job = {
  id: JOB.FIGHT, name: 'fight', shared: true,
  seek(b, m, offer) { const t = combat.pick(b, m); if (t) offer(t.id, t.score); },
  act: (b, m, dt) => combat.act(b, m, dt),
};

/** Look about: at whoever is near, at a raider, at an island, or out to sea. Nobody stares for long, or at a wall. */
function glance(b: Brains, m: Mind, dt: number): void {
  const g = m.gaze, { p, body } = m;
  if ((g.left -= dt) <= 0) {
    g.left = 1.6 + b.random() * 4.5; g.pitch = 0;
    const near = b.nearest(p), me = b.at(p, w), r = b.random();
    let x = 0, z = 0;
    if (b.foe && r < 0.6) { x = b.foe.x; z = b.foe.z; }
    else if (near.who && near.far < 9 && r < 0.45) { const q = b.at(near.who, o); x = q.x; z = q.z; g.pitch = Math.max(-0.5, Math.min(0.5, Math.atan2(q.y - me.y, Math.max(1, near.far)))); }
    else if (r < 0.6 && ISLANDS.some((i) => Math.hypot(i.x - me.x, i.z - me.z) < 420 && Math.hypot(i.x - me.x, i.z - me.z) > i.r)) { const i = ISLANDS.reduce((a, c) => (flat(c, me) < flat(a, me) ? c : a)); x = i.x; z = i.z; }
    else {
      // Out over the nearer rail, or up at the sail.
      const h = b.heading(p), out = onShip(p.frame) ? h + (p.x < 0 ? -1 : 1) * (1.1 + b.random() * 0.9) : body.input.yaw + (b.random() - 0.5) * 2.4;
      x = me.x + Math.sin(out) * 40; z = me.z + Math.cos(out) * 40; g.pitch = b.random() < 0.2 ? 0.45 : (b.random() - 0.5) * 0.2;
    }
    g.x = x; g.z = z;
  }
  const me = b.at(p, w);
  body.face(wrapAngle(Math.atan2(g.x - me.x, g.z - me.z) - b.heading(p)), g.pitch);
}

/** Nothing needs doing. He finds a place to stand, and now and then another. */
const IDLE: Job = {
  id: JOB.IDLE, name: 'stand by', old: true, shared: true,
  seek(_b, _m, offer) { offer(0, 5); },
  act(b, m, dt) {
    const s = m.idle, { def: d, sim } = b.world, { p } = m;
    if (!onShip(p.frame)) { glance(b, m, dt); return GOING; }
    // Somebody has come to stand where he is: he finds another place soon.
    if (s.left > 1.5 && m.p.slot !== 4 && b.nearest(p).far < 1.3) s.left = 1.5;
    if ((s.left -= dt) <= 0 || (Math.hypot(s.x, s.z) < 0.01)) {
      s.left = 18 + b.random() * 30;
      // Bo keeps by the wheel. The others drift between the rails, the guns and the bow.
      const spots: [number, number][] = p.slot === 4 ? (b.free && sim.anchor > 0.6 ? [[1.15, d.helmZ - 0.9], [-1.15, d.helmZ - 0.4], [1.3, d.helmZ + 0.5], [-0.8, d.stairs.z1 + 1]] : [[1.15, d.helmZ - 0.9]])
        : [[d.beam - 1.1, d.stairs.z1 + 0.7], [-(d.beam - 1.1), d.stairs.z1 + 0.7], [d.beam - 1.2, d.mast.z + 2.2], [-(d.beam - 1.2), d.mast.z + 2.2], [0.8, d.capstanZ - 1.2], [-0.8, d.capstanZ - 1.2], [0.9, d.mast.z - 1.2]];
      // Not in anybody's face, nor where another mate means to stand.
      const roomy = spots.filter(([x, z]) => !b.folk.some((q) => q !== p && onShip(q.frame) && Math.hypot(q.x - x, q.z - z) < 1.8) && !b.minds.some((o) => o !== m && Math.hypot(o.idle.x - x, o.idle.z - z) < 1.3));
      const from = roomy.length ? roomy : spots, [x, z] = from[Math.floor(b.random() * from.length)];
      s.x = x; s.z = z; s.y = deckHeight(d, z);
    }
    if (go(b, m, FRAME.SHIP, s.x, s.y, s.z, 0.45, dt, 0.55)) glance(b, m, dt);
    return GOING;
  },
};
export const COMPANY: readonly Job[] = [FOLLOW, HOME, HOLD, FIGHT, IDLE];
