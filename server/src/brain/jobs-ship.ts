import { BAIL, BO, BTN, FRAME, GUN, HELM, HERO, HP, HULL, LEAK, LOAD, ORDER, STATION, bucketFree, bucketHook, canPlank, clamp, holdHalfWidth, holeInReach, hullHalfWidth, isBucket, onShip, wrapAngle } from '@dreadmates/shared';
import { solve, type Lay } from '../mate.ts';
import type { Brains } from './brains.ts';
import type { Foe } from '../foe.ts';
import { GUNNER, JOB } from './kinds.ts';
import { DONE, FAIL, GOING, flat, type Job, type Mind } from './mind.ts';
import { go, hang, take } from './travel.ts';
import { veiled } from '../tricks.ts';

/** With the wheel to mind as well he is slower and wilder: a raid is a crew's work. Ember has the steadiest hand aboard. */
const HURRIED = { reload: 1.6, aim: 1.4 } as const, EMBER = 0.7;
/** Steps he keeps the wheel at the least before he leaves it for a gun. */
const SETTLED = 150;
const lay: Lay = { traverse: 0, lift: 0, range: 0 };
const shake = (b: Brains): number => b.random() + b.random() + b.random() - 1.5;

/** Lay gun `g` on a raider. */
function sight(b: Brains, g: number, f: Foe): Lay {
  const { def, pose, sim } = b.world, at = f.pose;
  return solve(def, pose, g, sim.speed, at.x, at.z, at.y + 1.1, Math.sin(f.heading) * f.speed, Math.cos(f.heading) * f.speed, lay);
}
/** How far an enemy lies from straight out of gun `g`, in radians. */
function off(b: Brains, g: number, e: Foe): number {
  const { sim, def } = b.world;
  return Math.abs(wrapAngle(Math.atan2(e.x - sim.x, e.z - sim.z) - sim.heading - def.cannons[g].side * Math.PI / 2));
}
/** Whom gun `g` can go for: the one we are after if it bears on her, or any other it bears on. `slack` is how far outside its arc still counts. */
function quarry(b: Brains, g: number, told: boolean, slack: number): Foe | undefined {
  const can = (e: Foe): boolean => b.fair(e, told) && flat(e, b.world.sim) <= GUNNER.ready + 25 && off(b, g, e) <= GUN.traverse + slack;
  if (b.target && can(b.target)) return b.target;
  for (const e of b.foes) if (can(e)) return e;
  return undefined;
}
const helmsman = (b: Brains, but?: Mind): boolean => b.spoken(STATION.HELM) || b.minds.some((m) => m !== but && m.job?.id === JOB.STEER && !m.down);
/** Is Bo to lay us alongside her, as things stand now? */
const boarding = (b: Brains): boolean => b.world.helm.war.board && b.world.helm.fighting !== HELM.EASING && b.world.helm.fighting !== HELM.RUNNING;
const STEER: Job = {
  id: JOB.STEER, name: 'steer', old: true, station: () => STATION.HELM,
  seek(b, m, offer) {
    const { sim, helm, def } = b.world;
    if (sim.flood >= 1 || b.theirs(m, STATION.HELM)) return;
    if (helm.frozen) return;
    const down = sim.anchor > 0.6, at = m.p.station === STATION.HELM;
    // The wheel is Bo's, unless he is busy.
    if (m.p.slot !== BO && m !== b.keeper && b.minds.some((o) => o.p.slot === BO && !o.down && onShip(o.p.frame) && o.job?.id !== JOB.GUN && o.job?.id !== JOB.MEND && o.job?.id !== JOB.BAIL)) return;
    if (!onShip(m.p.frame)) { if (!down) offer(0, 30); return; }
    // Rocks do not wait.
    if (!down && sim.speed > 2 && !b.clearAhead(at ? 9 : 7)) return offer(0, 97);
    // Nor does Gale's great wave: side on, it rolls her.
    if (!down && helm.wave(def, sim, b.world.st.t, b.prey) !== undefined) return offer(0, 96);
    // Lying beside what she came for, the wheel has nothing more to do.
    if (helm.errand) return offer(0, flat(helm.errand, sim) < def.beam + 9 && sim.speed < 1.2 ? 20 : helm.errand.doing === HELM.FETCHING ? 74 : 40);
    // After her: nothing else will bring her within reach. Only a hole that would soon sink us comes first, and not even that when he was told twice.
    if (b.chasing && !down) return offer(0, helm.reck ? 98 : 78);
    // A person has a gun and she leaks: he lashes the wheel while there is sea room, and goes below.
    if (b.foe && b.manned && b.holes && !boarding(b) && m.order === ORDER.NONE && b.count(JOB.MEND, m) === 0 && b.clearAhead(9)) return offer(0, 38);
    // Told to board her, he keeps the wheel for anything less than a ship going down.
    if (helm.fights(sim, b.prey)) return offer(0, boarding(b) ? 84 : 58);
    // Asked for with T, it comes before the work others can do.
    if (helm.bent) return offer(0, down ? 34 : b.asked ? 78 : 56);
    if (down) return offer(0, b.free ? 4.5 : 10);
    offer(0, b.world.battle.any ? 44 : sim.speed > 1 || helm.told === 'stop' ? 38 : 12);
  },
  act(b, m, dt) {
    const { sim, helm, def, st } = b.world;
    // Making way for a person is no failure: he will want it again the moment it is free.
    if (b.theirs(m, STATION.HELM) || helm.frozen) return DONE;
    if (!take(b, m, STATION.HELM, dt)) return GOING;
    m.step++;
    const trimmed = b.folk.some((p) => p.station === STATION.SAIL);
    const f = b.prey;
    if (f?.boarded && !helm.errand && !helm.war.board) {
      // Some of ours are aboard her, and he was not told to lie alongside. He heaves to within a swim of them, and keeps out of her way.
      const far = flat(f, sim), off = wrapAngle(Math.atan2(f.x - sim.x, f.z - sim.z) - sim.heading);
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
    if (sim.anchor < 0.02 || sim.flood >= 1 || !onShip(m.p.frame) || b.theirs(m, STATION.CAPSTAN)) return;
    if (!helm.bent && !helm.errand && !helm.fights(sim, b.foe)) return;
    if (helm.arriving(b.world.def, sim)) return;
    // Nobody is left behind: she waits for any mate still on his way back.
    if (helm.told === 'go' && b.minds.some((o) => o !== m && !onShip(o.p.frame) && flat(o.p, sim) < 90 && !b.staying(o))) return;
    offer(0, helm.reck ? 98 : helm.errand?.doing === HELM.FETCHING ? 76 : b.asked || helm.hunt ? 78 : 62);
  },
  act(b, m, dt) {
    if (b.world.sim.anchor < 0.02) return DONE;
    if (take(b, m, STATION.CAPSTAN, dt)) b.doing = HELM.CASTING;
    return GOING;
  },
};
const MOOR: Job = {
  id: JOB.MOOR, name: 'drop anchor', old: true, station: () => STATION.CAPSTAN,
  seek(b, m, offer) { if (onShip(m.p.frame) && b.world.helm.landing(b.world.def, b.world.sim) && !b.theirs(m, STATION.CAPSTAN)) offer(0, 115); },
  act(b, m, dt) {
    if (b.world.sim.anchor >= 1) return DONE;
    take(b, m, STATION.CAPSTAN, dt);
    return GOING;
  },
};

const CANNON: Job = {
  id: JOB.GUN, name: 'man a gun', old: true, station: (g) => STATION.CANNON + g,
  seek(b, m, offer) {
    const { sim, def } = b.world, p = m.p, told = m.order === ORDER.GUNS, duty = m === b.gunner;
    if (!onShip(p.frame) || sim.flood >= 0.98) return;
    const free = (i: number): boolean => def.cannons[i].kind !== 'mortar' && !b.theirs(m, STATION.CANNON + i);
    const nearness = (i: number): number => { const s = def.cannons[i]; return Math.hypot(s.x - p.x, s.z - p.z) * 0.25; };
    if (!b.foes.some((e) => b.fair(e, told) && flat(e, sim) <= GUNNER.ready + (duty ? 25 : 0))) {
      // Told to stand by the guns: he goes to the nearest and waits.
      if (told) def.cannons.forEach((_, i) => { if (free(i)) offer(i, 20 - nearness(i)); });
      return;
    }
    // A person has a gun and she leaks: somebody sees to that before a second gun is manned.
    if (!told && b.manned && b.holes && b.count(JOB.MEND, m) === 0) return;
    const alone = !helmsman(b, m), who = b.person(m.bumped);
    // Bo serves a gun while somebody else steers. With nobody else at the wheel, that is his place.
    if (alone && !told && p.slot === BO) return;
    // He has just given his gun to a person who is still at theirs: the next one that bears comes before the wheel, while there is sea room.
    const bumped = !!who && (!!def.cannons[who.station - STATION.CANNON] || b.now - m.bumpedAt < 2) && b.clearAhead(7);
    // With nobody else to steer he only leaves the wheel once she lies steady on the beam and the sea ahead is clear.
    // Nor while a person has a gun: one steers for the other.
    // And not the moment he has taken hold of it.
    const steady = !(m.job === STEER && m.step < SETTLED) && !b.manned && b.world.helm.duelling && b.world.helm.steady(sim) && Math.abs(sim.turn) < 0.12 && flat(b.foe!, sim) < 76 && b.clearAhead(m.p.station >= STATION.CANNON ? 7 : 11);
    def.cannons.forEach((_, i) => {
      if (!free(i)) return;
      const e = quarry(b, i, told, m.at === i && m.job === CANNON ? 0.3 : 0.12), skill = p.hero === HERO.EMBER ? 5 : 0;
      // The mate who has the guns goes to the one that will bear soonest, and waits for her there.
      if (!e) { if (duty) offer(i, 40 - off(b, i, b.target!) * 5 - nearness(i)); return; }
      const wide = off(b, i, e), score = !alone ? 57 : bumped ? 64 : steady && wide < 0.72 ? 73 : p.station === STATION.CANNON + i ? 48 : 40;
      offer(i, score + (e === b.target ? 0 : -12) - wide * 5 - nearness(i) + skill);
    });
  },
  act(b, m, dt) {
    const g = m.at, { def, battle, sim } = b.world, c = def.cannons[g];
    if (!take(b, m, STATION.CANNON + g, dt)) return b.spoken(STATION.CANNON + g) ? DONE : GOING;
    const told = m.order === ORDER.GUNS, e = quarry(b, g, told, 0.3) ?? (b.target && b.fair(b.target, told) ? b.target : undefined);
    if (!e) { m.body.face(c.side * Math.PI / 2 + Math.sin(b.now * 0.3 + g) * 0.3, GUN.rest); return told ? GOING : DONE; }
    const alone = !helmsman(b, m), wild = (alone ? HURRIED.aim : 1) * (m.p.hero === HERO.EMBER ? EMBER : 1) * veiled(e);
    if (m.step === 0) { m.step = 1; m.wait = Math.max(m.wait, 0.5); m.shakeX = shake(b) * GUNNER.side * wild; m.shakeY = shake(b) * GUNNER.up * wild; }
    const l = sight(b, g, e), bears = Math.abs(l.traverse) < GUN.traverse && l.range < GUNNER.fire;
    m.body.face(c.side * Math.PI / 2 + clamp(l.traverse + m.shakeX, -GUN.traverse, GUN.traverse), clamp(l.lift + m.shakeY, GUN.low, GUN.high));
    const settled = Math.abs(m.p.ctl - clamp(l.traverse + m.shakeX, -GUN.traverse, GUN.traverse)) < 0.05 && Math.abs(m.p.ctl2 - clamp(l.lift + m.shakeY, GUN.low, GUN.high)) < 0.03;
    if (bears && settled && m.wait <= 0 && sim.flood < 1 && battle.ready(g)) {
      m.body.press(BTN.FIRE);
      m.wait = GUNNER.reload * (alone ? HURRIED.reload : 1) * (0.85 + b.random() * 0.3);
      // A new small error for each shot, taken up while he loads.
      m.shakeX = shake(b) * GUNNER.side * wild; m.shakeY = shake(b) * GUNNER.up * wild;
    }
    return GOING;
  },
};

/** Seconds from sinking, and water in the hold, at which a second pair of hands is spared in a fight. */
const DIRE = 30, DEEP = 0.45;
/** All were told, two went, and then a raider came: one stays at it, and this one can be spared for the guns. */
const spare = (b: Brains, m: Mind, job: number): boolean => {
  if (!b.foe || m.named) return false;
  for (const o of b.minds) { if (o === m) { if (m.job?.id === job) return false; } else if (o.order === m.order && !o.down && o.job?.id === job) return true; }
  return false;
};
const MEND: Job = {
  id: JOB.MEND, name: 'patch', laden: true,
  seek(b, m, offer) {
    const { st, sim } = b.world;
    if (!b.holes || sim.flood >= 1 || !onShip(m.p.frame)) return;
    // Two at it are enough, and one in a fight, unless she is about to go down.
    if (m.order === ORDER.MEND && b.doom > DIRE && spare(b, m, JOB.MEND)) return;
    if (m.order !== ORDER.MEND && b.working(JOB.MEND, ORDER.MEND, m) >= (b.foe && b.doom > DIRE ? 1 : 2)) return;
    const worst = (b.foe ? 53 : 61) + clamp((150 - b.doom) / 120, 0, 1) * 38 + (m.p.hero === HERO.TULLY ? 5 : 0);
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
    if (told && !mine && sim.flood < DEEP && spare(b, m, JOB.BAIL)) return;
    if (!mine && !told && b.foe && sim.flood < DEEP && b.working(JOB.BAIL, ORDER.BAIL, m) > 0) return;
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
