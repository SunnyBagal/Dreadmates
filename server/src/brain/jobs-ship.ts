import { BAIL, BO, BTN, FRAME, GUN, HELM, HERO, HP, HULL, LEAK, leakage, LOAD, ORDER, STATION, bucketFree, bucketHook, canPlank, clamp, holdHalfWidth, holeInReach, hullHalfWidth, isBucket, onShip, wrapAngle } from '@dreadmates/shared';
import { solve, type Lay } from '../mate.ts';
import type { Brains } from './brains.ts';
import { JOB } from './kinds.ts';
import { DONE, FAIL, GOING, flat, type Job, type Mind } from './mind.ts';
import { go, hang, take } from './travel.ts';

/** A mate at a cannon: how far off he opens fire and goes to stand by, seconds between his shots, and how unsteady his hand is, in radians. Good, not perfect. */
const GUNNER = { fire: 95, ready: 135, reload: 3, side: 0.19, up: 0.058 } as const;
/** With the wheel to mind as well he is slower and wilder: a raid is a crew's work. Ember has the steadiest hand aboard. */
const HURRIED = { reload: 1.6, aim: 1.4 } as const, EMBER = 0.7;
/** Metres off her at which the guns fall silent when we mean to take her and not to sink her. */
const PRIZED = 45;
/** Steps he keeps the wheel at the least before he leaves it for a gun. */
const SETTLED = 150;
const lay: Lay = { traverse: 0, lift: 0, range: 0, lay: 0 };
const shake = (b: Brains): number => b.random() + b.random() + b.random() - 1.5;

/** Lay gun `g` on the raider. */
function sight(b: Brains, g: number): Lay {
  const { def, pose, sim, battle } = b.world, f = b.foe!, at = battle.foePose;
  return solve(def, pose, g, sim.speed, at.x, at.z, at.y + 1.1, Math.sin(f.heading) * f.speed, Math.cos(f.heading) * f.speed, lay);
}
const helmsman = (b: Brains, but?: Mind): boolean => b.spoken(STATION.HELM) || b.minds.some((m) => m !== but && m.job?.id === JOB.STEER && !m.down);
/** Is Bo to lay us alongside her, as things stand now? */
const boarding = (b: Brains): boolean => b.world.helm.war.board && b.world.helm.fighting !== HELM.EASING && b.world.helm.fighting !== HELM.RUNNING;
/** Seconds until she goes down if nobody does anything. */
const doom = (b: Brains): number => (b.holes ? (1 - b.world.sim.flood) / (leakage(b.world.st.holes, b.world.st.hull) * LEAK.rate) : 999);

const STEER: Job = {
  id: JOB.STEER, name: 'steer', old: true, station: () => STATION.HELM,
  seek(b, m, offer) {
    const { sim, helm, st, def } = b.world;
    if (sim.flood >= 1 || b.spoken(STATION.HELM)) return;
    if (helm.frozen) return;
    const down = sim.anchor > 0.6, at = m.p.station === STATION.HELM;
    // The wheel is Bo's, unless he is busy.
    if (m.p.slot !== BO && b.minds.some((o) => o.p.slot === BO && !o.down && onShip(o.p.frame) && o.job?.id !== JOB.GUN && o.job?.id !== JOB.MEND && o.job?.id !== JOB.BAIL)) return;
    if (!onShip(m.p.frame)) { if (!down) offer(0, 30); return; }
    // Rocks do not wait.
    if (!down && sim.speed > 2 && !b.clearAhead(at ? 9 : 7)) return offer(0, 97);
    // Lying beside what she came for, the wheel has nothing more to do.
    if (helm.errand) return offer(0, flat(helm.errand, sim) < def.beam + 9 && sim.speed < 1.2 ? 20 : helm.errand.doing === HELM.FETCHING ? 74 : 40);
    // Told to board her, he keeps the wheel for anything less than a ship going down.
    if (helm.fights(sim, b.prey)) return offer(0, boarding(b) ? 84 : 58);
    if (helm.bent) return offer(0, down ? 34 : 56);
    if (down) return offer(0, b.free ? 4.5 : 10);
    offer(0, st.foe ? 44 : sim.speed > 1 || helm.told === 'stop' ? 38 : 12);
  },
  act(b, m, dt) {
    const { sim, helm, def, st } = b.world;
    // Making way for a person is no failure: he will want it again the moment it is free.
    if (b.spoken(STATION.HELM) || helm.frozen) return DONE;
    if (!take(b, m, STATION.HELM, dt)) return GOING;
    m.step++;
    const trimmed = b.folk.some((p) => p.station === STATION.SAIL);
    if (b.world.battle.boarded && !helm.errand && !helm.war.board) {
      // Some of ours are aboard her, and he was not told to lie alongside. He heaves to within a swim of them, and keeps out of her way.
      const f = b.world.battle.foe, far = flat(f, sim), off = wrapAngle(Math.atan2(f.x - sim.x, f.z - sim.z) - sim.heading);
      m.body.work(far > 32 ? clamp(-off * 1.5, -1, 1) : 0, far > 32 ? 0.45 : sim.speed > 0.4 ? -1 : 0);
      return GOING;
    }
    const was = helm.fighting;
    b.doing = helm.step(def, sim, b.prey, { sail: !trimmed, anchor: false }, st.t, dt);
    if (was === HELM.BOARDING && (b.doing === HELM.EASING || b.doing === HELM.RUNNING)) b.say(m, 'sheer', 2);
    m.body.work(clamp(sim.wheel, -1, 1), clamp(sim.pace, -1, 1));
    m.body.face(clamp(-sim.wheel * 0.35, -0.4, 0.4));
    return GOING;
  },
};

const WEIGH: Job = {
  id: JOB.WEIGH, name: 'weigh anchor', old: true, station: () => STATION.CAPSTAN,
  seek(b, m, offer) {
    const { sim, helm } = b.world;
    if (sim.anchor < 0.02 || sim.flood >= 1 || !onShip(m.p.frame) || b.spoken(STATION.CAPSTAN)) return;
    if (!helm.bent && !helm.errand && !helm.fights(sim, b.foe)) return;
    if (helm.arriving(b.world.def, sim)) return;
    // Nobody is left behind: she waits for any mate still on his way back.
    if (helm.told === 'go' && b.minds.some((o) => o !== m && !onShip(o.p.frame) && flat(o.p, sim) < 90)) return;
    offer(0, helm.errand?.doing === HELM.FETCHING ? 76 : 62);
  },
  act(b, m, dt) {
    if (b.world.sim.anchor < 0.02) return DONE;
    if (!take(b, m, STATION.CAPSTAN, dt)) return GOING;
    b.doing = HELM.CASTING;
    m.body.work(0, 1); m.body.face(0, -0.1);
    return GOING;
  },
};
const MOOR: Job = {
  id: JOB.MOOR, name: 'drop anchor', old: true, station: () => STATION.CAPSTAN,
  seek(b, m, offer) { if (onShip(m.p.frame) && b.world.helm.landing(b.world.def, b.world.sim) && !b.spoken(STATION.CAPSTAN)) offer(0, 115); },
  act(b, m, dt) {
    if (b.world.sim.anchor >= 1) return DONE;
    if (!take(b, m, STATION.CAPSTAN, dt)) return GOING;
    m.body.work(0, -1); m.body.face(0, -0.1);
    return GOING;
  },
};

const CANNON: Job = {
  id: JOB.GUN, name: 'man a gun', old: true, station: (g) => STATION.CANNON + g,
  seek(b, m, offer) {
    const { sim, def, helm } = b.world, f = b.foe, p = m.p, told = m.order === ORDER.GUNS;
    if (!onShip(p.frame) || sim.flood >= 0.98) return;
    const free = (i: number): boolean => def.cannons[i].kind !== 'mortar' && !b.spoken(STATION.CANNON + i);
    const nearness = (i: number): number => { const s = def.cannons[i]; return Math.hypot(s.x - p.x, s.z - p.z) * 0.25; };
    // Nobody sinks a ship we are about to board. Those told to man the guns still do.
    if (f && helm.war.board && !told && flat(f, sim) < PRIZED) return;
    // Nobody fires into her while friends are aboard.
    if (!f || b.world.battle.boarded || flat(f, sim) > GUNNER.ready) {
      // Told to stand by the guns: he goes to the nearest and waits.
      if (told) def.cannons.forEach((_, i) => { if (free(i)) offer(i, 20 - nearness(i)); });
      return;
    }
    const to = Math.atan2(f.x - sim.x, f.z - sim.z) - sim.heading, alone = !helmsman(b, m), far = flat(f, sim);
    // With nobody else to steer he only leaves the wheel once she lies steady on the beam and the sea ahead is clear.
    // Nor while a person has a gun: one steers for the other.
    // And not the moment he has taken hold of it.
    const steady = !(m.job === STEER && m.step < SETTLED) && !b.manned && helm.duelling && helm.steady(sim) && Math.abs(sim.turn) < 0.12 && far < 76 && b.clearAhead(m.p.station >= STATION.CANNON ? 7 : 11);
    def.cannons.forEach((c, i) => {
      if (!free(i)) return;
      const off = Math.abs(wrapAngle(to - c.side * Math.PI / 2));
      if (off > GUN.traverse + (m.at === i && m.job === CANNON ? 0.3 : 0.12)) return;
      const score = alone ? (steady && off < 0.72 ? 73 : m.p.station === STATION.CANNON + i ? 48 : 40) : 57;
      offer(i, score - off * 5 - nearness(i) + (p.hero === HERO.EMBER ? 5 : 0));
    });
  },
  act(b, m, dt) {
    const g = m.at, { def, sim, battle } = b.world, c = def.cannons[g], f = b.foe;
    if (!take(b, m, STATION.CANNON + g, dt)) return b.spoken(STATION.CANNON + g) ? DONE : GOING;
    if (!f) { m.body.face(c.side * Math.PI / 2 + Math.sin(b.now * 0.3 + g) * 0.3, GUN.rest); return m.order === ORDER.GUNS ? GOING : DONE; }
    const alone = !helmsman(b, m), wild = (alone ? HURRIED.aim : 1) * (m.p.hero === HERO.EMBER ? EMBER : 1);
    if (m.step === 0) { m.step = 1; m.wait = Math.max(m.wait, 0.5); m.shakeX = shake(b) * GUNNER.side * wild; m.shakeY = shake(b) * GUNNER.up * wild; }
    const l = sight(b, g), bears = Math.abs(l.traverse) < GUN.traverse && l.range < GUNNER.fire;
    m.body.face(c.side * Math.PI / 2 + clamp(l.traverse + m.shakeX, -GUN.traverse, GUN.traverse), clamp(l.lay + m.shakeY, GUN.low, GUN.high));
    const settled = Math.abs(m.p.ctl - clamp(l.traverse + m.shakeX, -GUN.traverse, GUN.traverse)) < 0.05 && Math.abs(m.p.ctl2 - clamp(l.lay + m.shakeY, GUN.low, GUN.high)) < 0.03;
    if (bears && settled && m.wait <= 0 && sim.flood < 1 && battle.ready(g)) {
      m.body.press(BTN.FIRE);
      m.wait = GUNNER.reload * (alone ? HURRIED.reload : 1) * (0.85 + b.random() * 0.3);
      // A new small error for each shot, taken up while he loads.
      m.shakeX = shake(b) * GUNNER.side * wild; m.shakeY = shake(b) * GUNNER.up * wild;
    }
    return GOING;
  },
};

const MEND: Job = {
  id: JOB.MEND, name: 'patch', laden: true,
  seek(b, m, offer) {
    const { st, sim } = b.world;
    if (!b.holes || sim.flood >= 1 || !onShip(m.p.frame)) return;
    const worst = (b.foe ? 53 : 61) + clamp((150 - doom(b)) / 120, 0, 1) * 38 + (m.p.hero === HERO.TULLY ? 5 : 0);
    for (let i = 0; i < st.holes.length; i++) {
      const h = st.holes[i];
      if (!h.open) continue;
      // Somebody is at it already.
      if (b.folk.some((p) => !p.bot && onShip(p.frame) && p.held & BTN.MEND && holeInReach(st.holes, p) === h)) continue;
      offer(i, worst - Math.hypot(h.x - m.p.x, h.z - m.p.z) * 0.4 - Math.abs(h.y - m.p.y) * 0.8);
    }
  },
  act(b, m, dt) {
    const { st, def } = b.world, h = st.holes[m.at], { p, body } = m;
    if (!h.open) return DONE;
    const far = Math.hypot(h.x - p.x, h.z - p.z), side = h.x < 0 ? -1 : 1;
    if (far < LEAK.reach - 0.15 && p.y < h.y + 0.2) {
      body.face(body.toward(h.x, h.z), clamp((h.y - p.y - 1.4) * 0.6, -0.9, 0));
      if (p.station === STATION.NONE && holeInReach(st.holes, p) && body.facing(body.toward(h.x, h.z), 0.6)) { body.hold(BTN.MEND); if (m.step++ === 40) b.say(m, 'hole', 25); }
      if (far < 1.3) return GOING;
    }
    go(b, m, FRAME.SHIP, h.x - side * 0.95, def.hold.floor, h.z, 0.25, dt, far < LEAK.reach ? 0.5 : 1);
    return GOING;
  },
};

/** A new plank on worn timbers, once the holes are shut: down below, up against her side. */
const PLANK: Job = {
  id: JOB.PLANK, name: 'plank her',
  seek(b, m, offer) {
    const { st, sim } = b.world;
    if (b.holes || !st.planks || st.hull > 0.97 || sim.flood >= 0.6 || !onShip(m.p.frame)) return;
    // In a fight only when she is in a bad way. A person at it is not crowded.
    if (b.foe && st.hull > HULL.low) return;
    if (b.folk.some((p) => !p.bot && p.held & BTN.MEND && canPlank(b.world.def, p, st.hull, st.planks))) return;
    offer(0, (b.foe ? 52 : 31) + (1 - st.hull) * 14 + (m.p.hero === HERO.TULLY ? 5 : 0));
  },
  act(b, m, dt) {
    const { st, def: d } = b.world, { p, body } = m;
    if (b.holes || !st.planks || st.hull >= 0.999) return DONE;
    const side = (m.step ||= p.x < 0 ? -1 : 1), z = d.hold.open.z0 - 0.8, x = side * (holdHalfWidth(d, z, d.hold.floor + 0.25) - 0.7);
    if (!go(b, m, FRAME.SHIP, x, d.hold.floor, z, 0.4, dt)) return GOING;
    body.face(side * Math.PI / 2, -0.25);
    if (canPlank(d, p, st.hull, st.planks)) { body.hold(BTN.MEND); m.timer = 0; } else if ((m.timer += dt) > 3) return FAIL;
    return GOING;
  },
};

/** Where the bucket is filled: the foot of the stairs. */
const BAILER: Job = {
  id: JOB.BAIL, name: 'bail', laden: false,
  seek(b, m, offer) {
    const { sim } = b.world, mine = isBucket(m.p.load), told = m.order === ORDER.BAIL;
    if (!onShip(m.p.frame) || sim.flood >= 1 || (!mine && !bucketFree(b.folk))) return;
    // The pumps see to a little water in a tight ship, but not while she leaks.
    const floor = mine ? 0.06 : told ? 0.02 : b.holes ? 0.2 : BAIL.tide;
    if (sim.flood < floor) return;
    // There are two buckets, so two may be at it.
    const score = 44 + sim.flood * 46 + (mine ? 4 : 0) + (m.p.hero === HERO.NIX ? 2 : 0);
    offer(0, score); offer(1, score - 1);
  },
  act(b, m, dt) {
    const { p, body } = m, { def: d, sim } = b.world, h = m.handy(b), hook = bucketHook(d);
    if (sim.flood >= 1) return FAIL;
    if (!isBucket(p.load)) {
      if (!bucketFree(b.folk)) return FAIL;
      if (go(b, m, FRAME.SHIP, hook.x, d.deck, hook.z + 0.62, 0.3, dt) || (h.act === 'bucket' && Math.hypot(p.vx, p.vz) < 3)) {
        body.face(body.toward(hook.x, hook.z), 0);
        if (h.act === 'bucket') { body.press(BTN.USE); b.say(m, 'bail', 30); }
        else if ((m.timer += dt) > 3) return FAIL;
      }
      return GOING;
    }
    if (p.load === LOAD.BUCKET) {
      if (h.act === 'fill') { body.face(body.input.yaw, -0.7); body.press(BTN.USE); m.timer = 0; return GOING; }
      go(b, m, FRAME.SHIP, 0, d.hold.floor, d.hold.open.z0 - 0.5, 0.3, dt);
      return GOING;
    }
    // Up the stairs, and over whichever side is nearer.
    const side = (m.step ||= p.x < 0 ? -1 : 1), z = d.hold.open.z1 + 0.45, out = side * Math.max(0, hullHalfWidth(d, z) - 2.4);
    const up = go(b, m, FRAME.SHIP, out, d.deck, z, 0.3, dt);
    if (up || (p.y > d.deck - 0.25 && Math.abs(p.x) > hullHalfWidth(d, p.z) - 2.7)) {
      body.face(side * Math.PI / 2, 0.1);
      if (h.act === 'throw') { body.press(BTN.USE); m.step = 0; }
    }
    return GOING;
  },
};
/** Water all gone: the bucket goes home. */
const HANG: Job = {
  id: JOB.HANG, name: 'hang the bucket', shared: true,
  seek(b, m, offer) { if (isBucket(m.p.load)) offer(0, !b.foe && b.world.sim.flood < 0.06 && b.world.sim.anchor < 0.6 ? 60 : 30); },
  act(b, m, dt) { return hang(b, m, dt) ? GOING : DONE; },
};

const EAT: Job = {
  id: JOB.EAT, name: 'eat', shared: true,
  seek(b, m, offer) {
    const { st } = b.world, hp = st.hp[m.p.slot];
    // The last one is for somebody else.
    if (st.food < 2 || hp >= HP.full || m.hurt < 2.5) return;
    if (hp < 40) offer(0, 59); else if (hp < 65 && st.food > 3 && !b.foe) offer(0, 24);
  },
  act(b, m, dt) {
    if (m.p.load) return FAIL;
    m.timer += dt;
    if (b.world.st.busy[m.p.slot] === 3) { m.step = 2; return GOING; }
    if (m.step === 2) return DONE;
    if (m.timer > 1) return FAIL;
    m.body.press(BTN.EAT);
    return GOING;
  },
};
export const AT_SEA: readonly Job[] = [STEER, WEIGH, MOOR, CANNON, MEND, PLANK, BAILER, HANG, EAT];
