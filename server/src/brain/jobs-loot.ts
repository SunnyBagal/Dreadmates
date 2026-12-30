import { ACT, BTN, COUNTER_AT, FRAME, HERO, LOOT, ORDER, PIT, TRADER, TREASURE, atTrader, digSite, haulage, inWreck, isBucket, landFloor, onShip, roomForPlanks } from '@dreadmates/shared';
import type { Brains } from './brains.ts';
import { JOB } from './kinds.ts';
import { DONE, FAIL, GOING, flat, vec, type Job, type Mind } from './mind.ts';
import { go, railBy } from './travel.ts';

const w = vec(), l = vec();
const BIG = (kind: number): boolean => kind === LOOT.CHEST || kind === LOOT.HOARD;
/** Is a person close enough to this to be about to take it themselves? */
const theirs = (b: Brains, x: number, z: number, frame: number): boolean => b.folk.some((p) => !p.bot && p.frame === frame && !p.load && !b.limp(p) && Math.hypot(p.x - x, p.z - z) < 1.7);
/** Somebody to go ashore with, or told to go looting. */
const errand = (b: Brains, m: Mind, x: number, z: number, near: number): boolean => m.order === ORDER.LOOT || b.folk.some((p) => !p.bot && p.frame === FRAME.LAND && Math.hypot(p.x - x, p.z - z) < near);

/** What stays with the ship: things bought from the trader, and planks while there is room for them. */
const ours = (b: Brains, a: { kind: number; kept?: boolean }): boolean => !!a.kept || (a.kind === LOOT.PLANKS && roomForPlanks(b.world.st.planks));

/** With a boathook from the rail. */
const HOOK: Job = {
  id: JOB.HOOK, name: 'hook loot', 
  seek(b, m, offer) {
    const { st, sim } = b.world;
    if (!onShip(m.p.frame) || m.p.load || sim.flood >= 1) return;
    for (let i = 0; i < st.loot.length; i++) {
      const a = st.loot[i];
      if (!a.kind || a.by || a.deep || a.frame !== FRAME.WATER || (a.kind === LOOT.FRUIT && b.full)) continue;
      const far = flat(a, sim);
      if (far < 24) offer(i, far < 11 ? 47 - far * 0.2 : 37 - far * 0.2);
    }
  },
  act(b, m, dt) {
    const { st, def, sim } = b.world, a = st.loot[m.at], { p, body } = m;
    if (p.load) return DONE;
    if (!a.kind || a.by || a.frame !== FRAME.WATER) return DONE;
    if (flat(a, sim) > 32) return FAIL;
    b.toShip(a.x, 0, a.z, l);
    const r = railBy(def, l.x, l.z), there = go(b, m, FRAME.SHIP, r.x, r.y, r.z, 0.5, dt), yaw = body.toward(l.x, l.z);
    if (there) body.face(yaw, -0.35);
    // Anything on the hook is welcome, whatever he had his eye on.
    if ((there || Math.hypot(l.x - p.x, l.z - p.z) < 7) && body.facing(yaw, 0.7) && m.handy(b).act === 'hook') body.press(BTN.USE);
    if (there && Math.hypot(l.x - p.x, l.z - p.z) < 7) { if ((m.timer += dt) > 4) return FAIL; }
    return GOING;
  },
};
/** Haul a sunk chest up on a line. */
const RAISE: Job = {
  id: JOB.RAISE, name: 'haul up', shared: true,
  seek(b, m, offer) {
    const { st, sim } = b.world;
    if (!onShip(m.p.frame) || m.p.load || sim.flood >= 1 || sim.speed > 3) return;
    for (let i = 0; i < st.loot.length; i++) { const a = st.loot[i]; if (a.kind && !a.by && a.deep && a.frame === FRAME.WATER && !inWreck(a.x, a.z) && flat(a, sim) < 15) offer(i, 46 + (m.p.hero === HERO.NIX ? 3 : 0)); }
  },
  act(b, m, dt) {
    const { st, def, sim } = b.world, a = st.loot[m.at], { p, body } = m;
    if (p.load) return DONE;
    if (!a.kind || a.by || !a.deep) return DONE;
    if (flat(a, sim) > 20) return FAIL;
    b.toShip(a.x, 0, a.z, l);
    const r = railBy(def, l.x, l.z);
    if (go(b, m, FRAME.SHIP, r.x, r.y, r.z, 0.5, dt)) {
      const yaw = body.toward(l.x, l.z) + (m.timer > 1.5 ? Math.sin(m.timer * 2) * 0.9 : 0);
      body.face(yaw, -0.5);
      if (m.handy(b).act === 'haul') { body.hold(BTN.USE); m.timer = 0; } else m.timer += dt;
      if (m.timer > 8) return FAIL;
    }
    return GOING;
  },
};

const DIG: Job = {
  id: JOB.DIG, name: 'dig', shared: true,
  seek(b, m, offer) {
    const { st, sim } = b.world, s = digSite(st.site);
    if (m.p.load || !(m.p.frame === FRAME.LAND || onShip(m.p.frame))) return;
    let left = false;
    for (let i = 0; i < PIT; i++) { const a = st.loot[i]; if (a.kind && a.deep && a.frame === FRAME.LAND) left = true; }
    if (!left || sim.speed > 1 || Math.hypot(sim.x - TREASURE.x, sim.z - TREASURE.z) > TREASURE.r + 40) return;
    // He lends a hand once somebody is at the spot, or goes by himself if told to.
    if (errand(b, m, s.x, s.z, 7)) offer(0, 48);
  },
  act(b, m, dt) {
    const { st } = b.world, s = digSite(st.site), { p, body } = m;
    let left = false;
    for (let i = 0; i < PIT; i++) { const a = st.loot[i]; if (a.kind && a.deep && a.frame === FRAME.LAND) left = true; }
    if (!left) return DONE;
    // Each to his own side of the pit.
    const g = p.slot * 1.9 + 0.7, x = s.x + Math.sin(g) * 1.35, z = s.z + Math.cos(g) * 1.35;
    const there = p.frame === FRAME.LAND && Math.hypot(p.x - s.x, p.z - s.z) < 1.9 && Math.hypot(p.vx, p.vz) < 2.5;
    if (!there) { go(b, m, FRAME.LAND, x, landFloor(x, z, 9, 9), z, 0.35, dt); return GOING; }
    body.face(body.toward(s.x, s.z), -0.6);
    if (body.facing(body.toward(s.x, s.z), 0.4)) {
      const h = m.handy(b);
      if (h.act === 'dig') { body.hold(BTN.USE); m.timer = 0; if (!m.step) { m.step = 1; b.say(m, 'dig', 20); } }
      else if (h.act === 'lift') {
        // Something already out lies in the way of the spade. He sees to that first, or steps round.
        m.timer += dt; const t = g + m.timer * 0.9; body.drift(s.x + Math.sin(t) * 1.3 - p.x, s.z + Math.cos(t) * 1.3 - p.z, 0.5);
      } else m.timer += dt;
      if (m.timer > 6) return FAIL;
    }
    return GOING;
  },
};

/** Pick something up off the ground, or off our own deck when it is to be sold. */
const LIFT: Job = {
  id: JOB.LIFT, name: 'fetch', 
  seek(b, m, offer) {
    const { st, sim, pose } = b.world, selling = b.world.helm.docked(b.world.def, sim) === TRADER && m.order === ORDER.LOOT;
    if (m.p.load || m.p.frame === FRAME.WATER || (sim.speed > 1.5 && onShip(m.p.frame))) return;
    const trading = Math.hypot(m.p.x - TRADER.x, m.p.z - TRADER.z) < TRADER.r + 20 && m.p.frame === FRAME.LAND;
    for (let i = 0; i < st.loot.length; i++) {
      const a = st.loot[i];
      if (!a.kind || a.by || a.deep) continue;
      if (a.frame === FRAME.SHIP) { if (selling && BIG(a.kind) && !theirs(b, a.x, a.z, FRAME.SHIP)) offer(i, 50); continue; }
      // Nobody goes over the side of a ship that is not lying still.
      if (a.frame !== FRAME.LAND || (onShip(m.p.frame) && sim.anchor < 0.6) || theirs(b, a.x, a.z, FRAME.LAND)) continue;
      const far = flat(a, sim);
      if (far > 110 || !errand(b, m, a.x, a.z, 30)) continue;
      if (a.kind === LOOT.FRUIT) { if (!b.full && !b.foe) offer(i, 30 - Math.hypot(m.p.x - a.x, m.p.z - a.z) * 0.1); continue; }
      // Laying hands on the hoard wakes the island. That is for a person to decide, or for when nothing there is left alive.
      if (a.kind === LOOT.HOARD && st.guards.some((g) => g.act !== ACT.DEAD)) continue;
      if (trading && !BIG(a.kind) && !ours(b, a)) continue;
      // Digging comes before carrying, while there are others to carry.
      offer(i, (BIG(a.kind) ? 49 : 45) - Math.hypot(b.at(m.p, w).x - a.x, b.at(m.p, w).z - a.z) * 0.05);
    }
    void pose;
  },
  act(b, m, dt) {
    const a = b.world.st.loot[m.at], { p, body } = m;
    if (p.load && !isBucket(p.load)) return DONE;
    if (!a.kind || a.by || a.deep) return DONE;
    const far = Math.hypot(a.x - p.x, a.z - p.z);
    if (p.frame === a.frame && far < 1.7 && Math.abs(a.y - p.y) < 1.2) {
      const yaw = body.toward(a.x, a.z);
      body.face(yaw, -0.6);
      if (body.facing(yaw, 0.35)) {
        const h = m.handy(b);
        if (h.act === 'lift' && h.item === m.at) { body.press(BTN.USE); if (BIG(a.kind)) b.say(m, 'heavy', 15); }
        else if ((m.timer += dt) > 1) { if (m.timer > 5) return FAIL; body.drift(a.x - p.x, a.z - p.z, 0.5); }
      }
      return GOING;
    }
    go(b, m, a.frame, a.x, a.y, a.z, 1.2, dt);
    return GOING;
  },
};

/** Where things are stowed: down in the hold along both sides, clear of the stairs and the doorway. */
function berth(b: Brains, kind: number): { x: number; y: number; z: number } | undefined {
  const { def: d, st } = b.world, h = d.hold;
  const free = (x: number, y: number, z: number): boolean => !st.loot.some((a) => a.kind && !a.by && a.frame === FRAME.SHIP && Math.abs(a.y - y) < 0.8 && Math.hypot(a.x - x, a.z - z) < 0.62);
  // Chests stay on deck, where everyone can see them, and whatever is brought up in a hurry stays there too.
  if (!BIG(kind) && !b.foe) for (let z = d.cabin.z + 0.9; z < h.open.z0 - 0.5; z += 0.75) for (const s of [1, -1]) { const x = s * (d.beam > 3 ? 2.1 : 1.35); if (free(x, h.floor, z)) return Object.assign(l, { x, y: h.floor, z }); }
  for (let z = d.stairs.z1 + 1; z < d.mast.z - 1.6; z += 0.75) for (const x of [0, 0.75, -0.75]) if (free(x, d.deck, z)) return Object.assign(l, { x, y: d.deck, z });
  return undefined;
}
const STOW: Job = {
  id: JOB.STOW, name: 'stow', shared: true, laden: true,
  seek(b, m, offer) {
    const a = b.carried(m.p);
    if (!a) return;
    const trader = m.p.frame === FRAME.LAND && Math.hypot(m.p.x - TRADER.x, m.p.z - TRADER.z) < TRADER.r + 20;
    if ((trader && !ours(b, a)) || (m.order === ORDER.LOOT && BIG(a.kind) && b.world.helm.docked(b.world.def, b.world.sim) === TRADER)) return;
    offer(0, onShip(m.p.frame) ? 53 : 51);
  },
  act(b, m, dt) {
    const a = b.carried(m.p), { p, body } = m;
    if (!a) return DONE;
    if (!onShip(p.frame)) { go(b, m, FRAME.SHIP, 0, 0, 0, 0.5, dt); return GOING; }
    const h = m.handy(b);
    if (h.act === 'stow') { body.press(BTN.USE); return GOING; }
    const s = berth(b, a.kind);
    if (!s) return b.putDown(m) ? GOING : FAIL;
    // Set down a step in front, so he stops a step short.
    const { x, y, z } = s, far = Math.hypot(x - p.x, z - p.z);
    if (far < 1.3 && Math.abs(p.y - y) < 0.4) {
      const yaw = body.toward(x, z);
      body.face(yaw, -0.5);
      if (far < 0.6) body.drift(p.x - x, p.z - z, 0.4);
      if (body.facing(yaw, 0.4) && h.act === 'drop') { body.press(BTN.USE); if (b.random() < 0.3) b.say(m, 'haul', 30); }
      else if ((m.timer += dt) > 3) return b.putDown(m) ? GOING : FAIL;
      return GOING;
    }
    go(b, m, FRAME.SHIP, x, y, z, 1.1, dt);
    return GOING;
  },
};

/** Over the counter: the great chest in his arms, then one press for everything the lads can fetch. */
const SELL: Job = {
  id: JOB.SELL, name: 'sell', laden: true,
  seek(b, m, offer) {
    const { st, sim, pose, def, helm } = b.world, a = b.carried(m.p), near = helm.docked(def, sim) === TRADER;
    if (!near && !(m.p.frame === FRAME.LAND && Math.hypot(m.p.x - TRADER.x, m.p.z - TRADER.z) < TRADER.r + 20)) return;
    if (a && ours(b, a)) return;
    if (a && (m.order === ORDER.LOOT || m.p.frame === FRAME.LAND)) return offer(0, 55);
    if (m.order !== ORDER.LOOT) return;
    if (st.loot.some((o) => o.kind && !o.by && o.frame === FRAME.SHIP && BIG(o.kind))) return;
    if (haulage(st.loot, pose, st.voyage, bill).n) offer(0, 46);
  },
  act(b, m, dt) {
    const { p, body } = m, { st, pose } = b.world;
    if (b.carried(p) ? ours(b, b.carried(p)!) : !haulage(st.loot, pose, st.voyage, bill).n) return DONE;
    const x = COUNTER_AT.x + 0.3, z = COUNTER_AT.z + (p.slot - 2) * 0.45;
    if (p.frame === FRAME.LAND && atTrader(p.x, p.z) && Math.hypot(p.x - x, p.z - z) < 1.2) {
      const yaw = body.toward(TRADER.x + (TRADER.trader?.x ?? 0), COUNTER_AT.z);
      body.face(yaw);
      const act = m.handy(b).act;
      if (body.facing(yaw, 0.5) && (act === 'sell' || act === 'sellall')) body.press(BTN.USE);
      else if ((m.timer += dt) > 4) return FAIL;
      return GOING;
    }
    go(b, m, FRAME.LAND, x, landFloor(x, z, 9, 9), z, 0.8, dt);
    return GOING;
  },
};
const bill = { n: 0, gold: 0 };
export const FINDS: readonly Job[] = [HOOK, RAISE, DIG, LIFT, STOW, SELL];
