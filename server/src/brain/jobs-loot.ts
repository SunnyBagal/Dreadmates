import { bare, groundHeight, standAt, BO, ACT, BTN, COUNTER_AT, FRAME, HERO, LOOT, LOOT_SLOTS, MEN, ORDER, PIT, PRIZE, RAIDER, TRADER, atTrader, digSite, inWreck, PLAYER, SHARK, worth, isBucket, floatsFor, foeOf, goesWith, landFloor, onFoe, onShip } from '@dreadmates/shared';
import { FOE, type Foe } from '../foe.ts';
import { isBig as BIG } from '../stowage.ts';
import type { Brains } from './brains.ts';
import { JOB } from './kinds.ts';
import { DONE, FAIL, GOING, flat, vec, type Job, type Mind } from './mind.ts';
import { haulIn, throws } from './quick.ts';
import { go, railBy } from './travel.ts';

const w = vec(), l = vec();
/** Is a person close enough to this to be about to take it themselves? */
const theirs = (b: Brains, x: number, z: number, frame: number): boolean => b.folk.some((p) => !p.bot && p.frame === frame && !p.load && !b.limp(p) && Math.hypot(p.x - x, p.z - z) < 1.7);
/** Somebody to go ashore with, or told to go looting. */
const errand = (b: Brains, m: Mind, x: number, z: number, near: number): boolean => m.order === ORDER.LOOT || b.folk.some((p) => !p.bot && p.frame === FRAME.LAND && Math.hypot(p.x - x, p.z - z) < near);

/** What a mate takes to the counter. */
const forSale = (a: { kind: number; kept?: boolean }): boolean => !a.kept && a.kind !== LOOT.PLANKS && worth(a.kind, 0) > 0;

/** Steps he leans out with the hook before he has it. */
const CAST = 24;
/** Could the hook have it from the rail, as she lies? */
function hooks(b: Brains, a: { x: number; z: number }): boolean { b.toShip(a.x, 0, a.z, l); const r = railBy(b.world.def, l.x, l.z); return Math.hypot(r.x - l.x, r.z - l.z) < 6.8; }
/** She is at anchor, or as good as: what is out of reach now will stay so. */
const still = (b: Brains): boolean => { const { sim, helm } = b.world; return sim.anchor > 0.6 || (sim.speed < 0.3 && sim.pace < 0.1 && !helm.bent && !b.foe); };
/** With a boathook from the rail. */
const HOOK: Job = {
  id: JOB.HOOK, name: 'hook loot', fills: true,
  seek(b, m, offer) {
    const { st, sim } = b.world;
    if (!onShip(m.p.frame) || m.p.load || sim.flood >= 1) return;
    for (let i = 0; i < st.loot.length; i++) {
      const a = st.loot[i];
      if (!a.kind || a.by || a.deep || a.frame !== FRAME.WATER || (a.kind === LOOT.FRUIT && b.full)) continue;
      const far = flat(a, sim);
      // Lying still she comes no nearer to it.
      if (still(b) && !hooks(b, a) && !throws(b, m, a)) continue;
      if (far < 24 || throws(b, m, a)) offer(i, far < 11 ? 47 - far * 0.2 : 37 - far * 0.2);
    }
  },
  act(b, m, dt) {
    const { st, def, sim } = b.world, a = st.loot[m.at], { p, body } = m;
    if (p.load) return DONE;
    if (!a.kind || a.by || a.frame !== FRAME.WATER) return DONE;
    if (flat(a, sim) > 32) return FAIL;
    if (haulIn(b, m, a, m.at, -1)) return GOING;
    // Out of reach, and she will come no nearer: somebody must swim for it.
    if (still(b) && !hooks(b, a) && !throws(b, m, a)) return FAIL;
    b.toShip(a.x, 0, a.z, l);
    const r = railBy(def, l.x, l.z), there = go(b, m, FRAME.SHIP, r.x, r.y, r.z, 0.5, dt), yaw = body.toward(l.x, l.z);
    if (there) body.face(yaw, -0.35);
    // Anything on the hook is welcome, whatever he had his eye on.
    if ((there || Math.hypot(l.x - p.x, l.z - p.z) < 7) && body.facing(yaw, 0.7) && m.handy(b).act === 'hook' && ++m.step > CAST) { body.press(BTN.USE); m.step = 0; }
    if (there && Math.hypot(l.x - p.x, l.z - p.z) < 7) { if ((m.timer += dt) > 4) return FAIL; }
    return GOING;
  },
};
/** Over the side of a ship at anchor for what lies beyond the hook, and back with it in his arms. */
const SWIM: Job = {
  id: JOB.SWIM, name: 'swim for loot', fills: true,
  seek(b, m, offer) {
    const { st, sim } = b.world, { p } = m;
    // Bo minds the ship. He goes in after a barrel only if he was sent for loot.
    if (p.slot === BO && m.order !== ORDER.LOOT) return;
    if (p.load || b.foe || !still(b) || sim.flood > 0.3 || st.hp[p.slot] < 50 || !(onShip(p.frame) || (p.frame === FRAME.WATER && m.job === SWIM))) return;
    if (st.sharks.some((s) => s.act !== SHARK.GONE && s.act !== SHARK.DEAD)) return;
    for (let i = 0; i < st.loot.length; i++) {
      const a = st.loot[i];
      if (!a.kind || a.by || a.deep || a.frame !== FRAME.WATER || (a.kind === LOOT.FRUIT && b.full) || theirs(b, a.x, a.z, FRAME.WATER)) continue;
      const far = flat(a, sim);
      if (far < 32 && !hooks(b, a) && !throws(b, m, a)) offer(i, 38 - far * 0.2);
    }
  },
  act(b, m, dt) {
    const a = b.world.st.loot[m.at], { p, body } = m;
    if (!a.kind || a.by || a.deep || a.frame !== FRAME.WATER) return DONE;
    if ((m.timer += dt) > 40) return FAIL;
    if (p.frame !== FRAME.WATER) { go(b, m, FRAME.WATER, a.x, PLAYER.float, a.z, 1, dt); return GOING; }
    const h = m.handy(b);
    body.face(body.toward(a.x, a.z));
    if (h.act === 'lift' && h.item === m.at) body.press(BTN.USE); else if (Math.hypot(a.x - p.x, a.z - p.z) > 0.8) body.drift(a.x - p.x, a.z - p.z);
    return GOING;
  },
};
/** Haul a sunk chest up on a line. */
const RAISE: Job = {
  id: JOB.RAISE, name: 'haul up', shared: true, fills: true,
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
    if (m.p.load || !(m.p.frame === FRAME.LAND || onShip(m.p.frame)) || !b.leave(m)) return;
    let left = false;
    for (let i = 0; i < PIT; i++) { const a = st.loot[i]; if (a.kind && a.deep && a.frame === FRAME.LAND) left = true; }
    // Not under water, nor where the sea will be back before he is done.
    if (!left || !bare(s.x, s.z, groundHeight(s.x, s.z), st.t) || sim.speed > 1 || Math.hypot(sim.x - s.isle.x, sim.z - s.isle.z) > s.isle.r + 40) return;
    // He lends a hand once somebody is at the spot, or goes by himself if told to.
    if (errand(b, m, s.x, s.z, 7)) offer(0, 48);
  },
  act(b, m, dt) {
    const { st } = b.world, s = digSite(st.site), { p, body } = m;
    let left = false;
    for (let i = 0; i < PIT; i++) { const a = st.loot[i]; if (a.kind && a.deep && a.frame === FRAME.LAND) left = true; }
    if (!left || !bare(s.x, s.z, groundHeight(s.x, s.z), st.t, 5)) return DONE;
    // Each to his own side of the pit.
    const g = p.slot * 1.9 + 0.7, x = s.x + Math.sin(g) * 1.35, z = s.z + Math.cos(g) * 1.35;
    const there = p.frame === FRAME.LAND && Math.hypot(p.x - s.x, p.z - s.z) < 1.9 && Math.hypot(p.vx, p.vz) < 2.5;
    if (!there) { go(b, m, FRAME.LAND, x, standAt(x, z), z, 0.35, dt); return GOING; }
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

/** Metres from a raider at which a mate will swim across to her. */
const ACROSS = 40;
/** Seconds it takes to go down into a raider's hold and be off her again from close by, for each metre further, and only to get off her. Metres at which nobody need think of sharks. */
const BELOW = { trip: 26, metre: 0.7, out: 14, near: 16 } as const;
/** Seconds until a beaten raider goes down. */
const left = (f: Foe): number => f.kept ? Infinity : floatsFor(f.flood) - (f.is === FOE.TAKEN ? Math.min(PRIZE.rest, f.held) : 0);
/** Are her crew all down, and is she still afloat? */
const beaten = (f: Foe): boolean => f.boardable && !(f.men & MEN.all);
/** A beaten raider worth lying beside, for the mates who were told to loot and have heard nothing newer from the helm. */
export function prize(b: Brains): Foe | undefined {
  const { battle, st, sim } = b.world;
  if (!b.minds.some((m) => m.order === ORDER.LOOT && !m.down && m.told >= b.sailedAt)) return undefined;
  return battle.foes.find((f) => beaten(f) && flat(f, sim) < 150 && left(f) > BELOW.trip + 6 && (f.sailing || st.loot.some((a) => a.kind && !a.by && a.frame === f.frame)));
}
/** Metres from one that has struck within which Bo brings us to her, and how much further off than she has been a person at the wheel takes us before he sees that they mean to leave her. */
const BY = { sees: 230, left: 60 } as const;
/** One that has struck: beside her Bo lies until she sinks, told to loot or not, so that her goods are not lost to us. Not once somebody has given the ship another order, nor when those told to loot have emptied her. */
export function struck(b: Brains, was: Foe | undefined, least: number, steered: boolean): Foe | undefined {
  const { battle, st, sim } = b.world, looting = b.minds.some((m) => m.order === ORDER.LOOT && !m.down);
  let best: Foe | undefined, near: number = BY.sees;
  for (const f of battle.foes) {
    if (f.is !== FOE.TAKEN || !f.boardable || b.sailedAt > st.t - f.held || (looting && !st.loot.some((a) => a.kind && !a.by && a.frame === f.frame))) continue;
    const far = flat(f, sim);
    // Somebody sailed us away from her.
    if (steered && f === was && far > least + BY.left) { b.passed.add(f.id); continue; }
    if (b.passed.has(f.id)) continue;
    if (far < near) { near = far; best = f; }
  }
  return best;
}
/** May he go over to her, or stay aboard her for one thing more? Only if he was told to loot, and while there is time. */
function crosses(b: Brains, m: Mind, f: Foe): boolean {
  const { sim, st } = b.world, { p } = m;
  if (!(m.order === ORDER.LOOT || m.bring.item >= 0 || (m.order === ORDER.CARRY && b.person(m.by)?.frame === f.frame)) || !beaten(f) || sim.flood >= 1) return false;
  // Told since then to sail somewhere: he comes off her.
  if (b.asked && m.told < b.sailedAt && m.bring.item < 0) return false;
  if (p.frame === f.frame) return left(f) > (p.y < RAIDER.deck - 1 ? BELOW.out + 2 : BELOW.out + 8);
  // Bo stays by our ship unless it was he who was told, and so does whoever minds her.
  if ((p.slot === BO && !m.named && m.bring.item < 0) || m === b.keeper || st.hp[p.slot] < 50) return false;
  const far = flat(b.at(p, w), f);
  if (left(f) < BELOW.trip + Math.max(0, far - BELOW.near) * BELOW.metre) return false;
  if (p.frame === FRAME.WATER) return far < ACROSS;
  // Not from a ship under way, nor to one.
  return sim.speed < 1.5 && f.speed < 1.5 && far < ACROSS && (far < BELOW.near || !st.sharks.some((s) => s.act !== SHARK.GONE && s.act !== SHARK.DEAD));
}

/** Off a raider who is about to go down, whatever else he was told. Only with whom he was told to follow does he stay a little longer. */
const QUIT: Job = {
  id: JOB.QUIT, name: 'leave her', shared: true, laden: true,
  seek(b, m, offer) {
    const f = b.world.battle.foes[foeOf(m.p.frame)], chief = goesWith(m.order) ? b.person(m.by) : undefined;
    if (f && beaten(f) && left(f) < BELOW.out && chief?.frame !== m.p.frame && b.world.sim.flood < 1) offer(0, 130);
  },
  act(b, m, dt) { if (!onFoe(m.p.frame)) return DONE; go(b, m, FRAME.SHIP, 0, 0, 0, 1, dt); return GOING; },
};
/** Pick something up off the ground, out of a beaten raider's hold, or off our own deck when it is to be sold. */
const LIFT: Job = {
  id: JOB.LIFT, name: 'fetch', fills: true,
  seek(b, m, offer) {
    const { st, sim, pose } = b.world, selling = b.world.helm.docked(b.world.def, sim) === TRADER && m.order === ORDER.LOOT;
    if (m.p.load) return;
    // Bo leaves the wheel for it when it was he who was told.
    const keen = m.p.slot === BO && onShip(m.p.frame) ? 12 : 0;
    for (const f of b.world.battle.foes) {
      if (!crosses(b, m, f)) continue;
      // Nobody has set foot on her yet: she is ours as soon as somebody does.
      if (f.sailing) { if (m.p.frame !== f.frame) offer(LOOT_SLOTS + f.id, 45 + keen); continue; }
      for (let i = 0; i < st.loot.length; i++) {
        const a = st.loot[i];
        if (!a.kind || a.by || a.deep || a.frame !== f.frame || (a.kind === LOOT.FRUIT && b.full) || theirs(b, a.x, a.z, a.frame)) continue;
        offer(i, (BIG(a.kind) || a.kind === LOOT.COFFER ? 49 : 45) - (m.p.frame === f.frame ? flat(a, m.p) * 0.1 : 1) + keen);
      }
    }
    if (m.p.frame === FRAME.WATER || (sim.speed > 1.5 && onShip(m.p.frame))) return;
    for (let i = 0; i < st.loot.length; i++) {
      const a = st.loot[i];
      if (!a.kind || a.by || a.deep) continue;
      if (a.frame === FRAME.SHIP) { if (selling && forSale(a) && !theirs(b, a.x, a.z, FRAME.SHIP)) offer(i, (BIG(a.kind) ? 50 : 47) - (Math.hypot(a.x - m.p.x, a.z - m.p.z) + Math.abs(a.y - m.p.y)) * 0.1); continue; }
      // Nobody goes over the side of a ship that is not lying still.
      if (a.frame !== FRAME.LAND || !b.leave(m) || (onShip(m.p.frame) && sim.anchor < 0.6) || b.spent(m) || theirs(b, a.x, a.z, FRAME.LAND) || !bare(a.x, a.z, a.y, st.t)) continue;
      const far = flat(a, sim);
      if (far > 110 || !errand(b, m, a.x, a.z, 30)) continue;
      if (a.kind === LOOT.FRUIT) { if (!b.full && !b.foe) offer(i, 30 - Math.hypot(m.p.x - a.x, m.p.z - a.z) * 0.1); continue; }
      // Laying hands on the hoard wakes the island. That is for a person to decide, or for when nothing there is left alive.
      if (a.kind === LOOT.HOARD && st.guards.some((g) => g.act !== ACT.DEAD)) continue;
      // The fire opal is too hot for a mate, and lifting it wakes a mountain.
      if (a.kind === LOOT.OPAL) continue;
      // Digging comes before carrying, while there are others to carry.
      offer(i, (BIG(a.kind) ? 49 : 45) - Math.hypot(b.at(m.p, w).x - a.x, b.at(m.p, w).z - a.z) * 0.05);
    }
    void pose;
  },
  act(b, m, dt) {
    const a = b.world.st.loot[m.at], { p, body } = m;
    if (p.load && !isBucket(p.load)) return DONE;
    if (m.at >= LOOT_SLOTS) {
      const f = b.world.battle.foes[m.at - LOOT_SLOTS];
      if (p.frame === f.frame || !crosses(b, m, f)) return DONE;
      go(b, m, f.frame, 0, RAIDER.deck, 0, 1, dt);
      return GOING;
    }
    if (!a.kind || a.by || a.deep || (a.frame === FRAME.LAND && !bare(a.x, a.z, a.y, b.world.st.t, 5))) return DONE;
    if (onFoe(a.frame) && !crosses(b, m, b.world.battle.foes[foeOf(a.frame)])) return DONE;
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

/** Does he carry for somebody who is not aboard our ship? Then he keeps hold of it and goes behind them. */
function tows(b: Brains, m: Mind): boolean { const p = m.order === ORDER.CARRY ? b.person(m.by) : undefined; return !!p && !onShip(p.frame) && b.world.st.hp[p.slot] > 0; }
/** The thing somebody pointed at: into his arms by whatever way it takes. Stowing it is a job of its own. */
const BRING: Job = {
  id: JOB.BRING, name: 'bring it', fills: true,
  seek(_b, m, offer) { if (m.bring.item >= 0 && !m.bring.held && !m.p.load) offer(m.bring.item, 92); },
  act(b, m, dt) {
    const a = b.world.st.loot[m.at];
    if (m.bring.item !== m.at || !a.kind || a.by || (a.deep && a.frame !== FRAME.WATER)) return DONE;
    if (a.frame !== FRAME.WATER) return LIFT.act(b, m, dt);
    return a.deep ? RAISE.act(b, m, dt) : onShip(m.p.frame) && (hooks(b, a) || throws(b, m, a) || !still(b)) ? HOOK.act(b, m, dt) : SWIM.act(b, m, dt);
  },
};
/** How far round whoever he carries for he picks things up, and how near he must be to think of it. */
const ABOUT = 9;
/** With somebody ashore or aboard a beaten raider: whatever lies about them, into his arms, and on behind them. */
const PORTER: Job = {
  id: JOB.PORTER, name: 'carry for them', fills: true,
  seek(b, m, offer) {
    const p = b.person(m.by), { st } = b.world;
    if (!p || m.p.load || !tows(b, m) || (p.frame !== FRAME.LAND && !onFoe(p.frame)) || m.p.frame !== p.frame || b.spent(m) || b.hunted(m.p)) return;
    for (let i = 0; i < st.loot.length; i++) {
      const a = st.loot[i], far = Math.hypot(a.x - p.x, a.z - p.z);
      if (!a.kind || a.by || a.deep || a.frame !== p.frame || a.kind === LOOT.FRUIT || far > ABOUT) continue;
      // The hoard is for a person to lift, while there is anything left alive to mind.
      if (a.kind === LOOT.HOARD && st.guards.some((g) => g.act !== ACT.DEAD)) continue;
      offer(i, (BIG(a.kind) ? 49 : 45) - flat(a, m.p) * 0.2);
    }
  },
  act(b, m, dt) { const a = b.world.st.loot[m.at], p = b.person(m.by); if (!p || Math.hypot(a.x - p.x, a.z - p.z) > ABOUT * 1.6) return DONE; return LIFT.act(b, m, dt); },
};
const STOW: Job = {
  id: JOB.STOW, name: 'stow', shared: true, laden: true,
  seek(b, m, offer) {
    const a = b.carried(m.p);
    if (!a) return;
    if (tows(b, m) && !m.bring.held) return;
    const trader = !m.bring.held && m.p.frame === FRAME.LAND && Math.hypot(m.p.x - TRADER.x, m.p.z - TRADER.z) < TRADER.r + 20;
    if ((trader && forSale(a)) || (!m.bring.held && m.order === ORDER.LOOT && forSale(a) && b.world.helm.docked(b.world.def, b.world.sim) === TRADER)) return;
    // Off a raider with it, whatever he has been told since: set down there it would go to the bottom with her.
    const out = (onFoe(m.p.frame) || m.p.frame === FRAME.WATER) && m.order !== ORDER.HOLD && !tows(b, m) || m.bring.held;
    offer(0, onShip(m.p.frame) ? 53 : out ? 91 : 51);
  },
  act(b, m, dt) {
    const a = b.carried(m.p), { p, body } = m;
    if (!a) return DONE;
    if (!onShip(p.frame)) { go(b, m, FRAME.SHIP, 0, 0, 0, 0.5, dt); return GOING; }
    const h = m.handy(b);
    // Looking for room takes in the whole ship, so he looks again four times a second and not at every step.
    if (m.step-- <= 0) { m.step = 15; const at = b.world.haul.berth(a.kind, BIG(a.kind) || !!b.foe, p.slot); m.berth.any = !!at; if (at) { m.berth.x = at.x; m.berth.y = at.y; m.berth.z = at.z; } }
    const s = m.berth.any ? m.berth : undefined;
    if (!s && h.act === 'stow') { body.press(BTN.USE); return GOING; }
    if (!s) return b.putDown(m) ? GOING : FAIL;
    // Set down a step in front, so he stops a step short.
    const { x, y, z } = s, far = Math.hypot(x - p.x, z - p.z);
    if (far < 1.3 && Math.abs(p.y - y) < 0.4) {
      const yaw = body.toward(x, z);
      body.face(yaw, -0.5);
      if (far < 0.6) body.drift(p.x - x, p.z - z, 0.4);
      if (body.facing(yaw, 0.4) && (h.act === 'drop' || h.act === 'stow')) { body.press(BTN.USE); if (b.random() < 0.3) b.say(m, 'haul', 30); }
      else if ((m.timer += dt) > 3) return b.putDown(m) ? GOING : FAIL;
      return GOING;
    }
    // On the stairs beside it he is near, and yet not on the same floor.
    go(b, m, FRAME.SHIP, x, y, z, Math.abs(p.y - y) < 0.4 ? 1.1 : 0.3, dt);
    return GOING;
  },
};

/** Over the counter, one thing at a time: what he has in his arms, one sale, and back for the next. */
const SELL: Job = {
  id: JOB.SELL, name: 'sell', laden: true, shared: true,
  seek(b, m, offer) {
    const { sim, def, helm } = b.world, a = b.carried(m.p), near = helm.docked(def, sim) === TRADER;
    if (!a || m.bring.held || tows(b, m) || !forSale(a) || (!near && !(m.p.frame === FRAME.LAND && Math.hypot(m.p.x - TRADER.x, m.p.z - TRADER.z) < TRADER.r + 20))) return;
    if (m.order === ORDER.LOOT || m.p.frame === FRAME.LAND) offer(0, 55);
  },
  act(b, m, dt) {
    const { p, body } = m, a = b.carried(p);
    if (!a || !forSale(a)) return DONE;
    const x = COUNTER_AT.x + 0.3, z = COUNTER_AT.z + (p.slot - 2) * 0.45;
    if (p.frame === FRAME.LAND && atTrader(p.x, p.z) && Math.hypot(p.x - x, p.z - z) < 1.2) {
      const yaw = body.toward(TRADER.x + (TRADER.trader?.x ?? 0), COUNTER_AT.z);
      body.face(yaw);
      const act = m.handy(b).act;
      if (body.facing(yaw, 0.5) && act === 'sell') body.press(BTN.USE);
      else if ((m.timer += dt) > 4) return FAIL;
      return GOING;
    }
    go(b, m, FRAME.LAND, x, landFloor(x, z, 9, 9), z, 0.8, dt);
    return GOING;
  },
};
export const FINDS: readonly Job[] = [BRING, PORTER, HOOK, SWIM, RAISE, DIG, LIFT, STOW, SELL, QUIT];
