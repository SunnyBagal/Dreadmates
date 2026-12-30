import { describe, expect, it } from 'vitest';
import {
  ACT, BLOWS, CUTTER, DT, FRAME, GUARD, GUARDS, GUARD_POSTS, GUARD_SHORE, HOARD_AT, HOARD_WORTH, HP, LAIR, LOOT, STATION, Sea, COUNTER_AT, berthOf, chestValue, groundHeight, landFloor, offer, rng, shipPose, stepPlayer,
  type PlayerInput,
} from '@dreadmates/shared';
import { freshShip } from '../../server/src/battle.ts';
import { Haul } from '../../server/src/haul.ts';
import { CAREFUL, FENCER, GREEN, brawl, crewOf, island, type Result } from './brawl.ts';

const still: PlayerInput = { mx: 0, mz: 0, yaw: 0, pitch: 0, buttons: 0 };
const WARDEN = GUARD_POSTS.findIndex((g) => g.kind === GUARD.BELLWARDEN), CRAB = GUARD_POSTS.findIndex((g) => g.kind === GUARD.SKULLBACK);
const beside = (i: number, far: number, turn = 0) => { const g = GUARD_POSTS[i], a = g.yaw + turn; return [g.x + Math.sin(a) * far, g.z + Math.cos(a) * far] as const; };
const run = (w: ReturnType<typeof island>, seconds: number, each?: () => boolean | void) => { for (let i = 0; i < seconds * 60; i++) { for (const p of w.st.players.values()) if (p.frame === FRAME.LAND) stepPlayer(CUTTER, p, still, DT); w.guards.step(DT); if (each?.()) return i * DT; } return -1; };

describe('the guardians asleep', () => {
  it('sleep while the crew land, and take a while to notice someone close', () => {
    const w = island(), p = crewOf(w.st, 0, LAIR.x - 36, LAIR.z);
    run(w, 20);
    expect(w.guards.awake).toBe(0);
    [p.x, p.z] = beside(CRAB, 4); p.y = landFloor(p.x, p.z, 9, 9);
    const stirred = run(w, 5, () => w.st.guards[CRAB].act === ACT.STIRRING), woke = run(w, 5, () => w.st.guards[CRAB].act === ACT.WAKING);
    expect(stirred).toBeGreaterThan(0.3);
    expect(woke).toBeGreaterThan(0.8);
  });
  it('sleep again if you back away once their eyes light', () => {
    const w = island(), p = crewOf(w.st, 0, ...beside(CRAB, 4));
    run(w, 5, () => w.st.guards[CRAB].act === ACT.STIRRING);
    p.x = LAIR.x - 36; p.z = LAIR.z;
    run(w, 6);
    expect(w.st.guards.every((g) => g.act === ACT.ASLEEP)).toBe(true);
  });
  it('all wake when the hoard is touched', () => {
    const w = island();
    crewOf(w.st, 0, HOARD_AT.x, HOARD_AT.z);
    w.guards.step(DT, true); w.guards.step(DT, false);
    expect(w.guards.awake).toBe(GUARD_POSTS.length);
  });
});

describe('the guardians awake', () => {
  it('always give the full warning before a blow, and never hurt anyone before it', () => {
    const w = island(4), r = rng(8), log: number[] = [];
    const p = crewOf(w.st, 0, ...beside(CRAB, 5));
    w.guards.rouse(); w.st.t = 0;
    let hp: number = HP.full, act: number[] = [], began: number[] = [];
    run(w, 60, () => {
      w.st.guards.forEach((g, i) => { if (g.act !== act[i]) { act[i] = g.act; began[i] = w.st.t; } });
      if (w.st.hp[0] < hp) {
        // Someone in the middle of a blow, past its warning, must have done it.
        const guilty = w.st.guards.some((g, i) => BLOWS[g.act] && w.st.t - began[i] >= BLOWS[g.act].wind - 2 * DT);
        log.push(guilty ? 1 : 0);
        w.st.hp[0] = HP.full;
        [p.x, p.z] = beside(CRAB, 3 + r() * 4, r() * 6);
      }
      hp = w.st.hp[0]; w.st.t += DT;
    });
    expect(log.length).toBeGreaterThan(10);
    expect(log.every((v) => v === 1)).toBe(true);
    for (const b of Object.values(BLOWS)) expect(b.wind).toBeGreaterThanOrEqual(0.5);
  });
  it('find you wherever you stand, even with your back to a rock', () => {
    const r = rng(12);
    for (const o of LAIR.posts.filter((q) => Math.hypot(q.x - LAIR.x, q.z - LAIR.z) < LAIR.r - 8)) {
      const g = r() * 6.28, x = o.x + Math.sin(g) * (o.r + 0.32), z = o.z + Math.cos(g) * (o.r + 0.32);
      if (LAIR.posts.some((q) => Math.hypot(q.x - x, q.z - z) < q.r + 0.3)) continue;
      const w = island(5);
      crewOf(w.st, 0, x, z);
      w.guards.rouse();
      expect(run(w, 40, () => w.st.hp[0] < HP.full), `${(x - LAIR.x).toFixed(1)}, ${(z - LAIR.z).toFixed(1)}`).toBeGreaterThan(0);
    }
  });
  it('leave room to see them, however long you stand there', () => {
    let close = 0, steps = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const w = island(seed), p = crewOf(w.st, 0, LAIR.x + LAIR.lair!.x, LAIR.z + LAIR.lair!.z);
      w.guards.rouse();
      // Nearer than this, the brow of a skull is all there is to see: it stands a metre out from its middle. A pounce does land on you.
      run(w, 25, () => { w.st.hp[0] = HP.full; steps++; if (w.st.guards.some((g) => g.act !== ACT.POUNCE && Math.hypot(g.x - p.x, g.z - p.z) < 1.9)) close++; });
    }
    expect(close / steps).toBeLessThan(0.06);
  });
  it('miss someone who steps aside once the anchor is on its way', () => {
    const w = island(), g = GUARD_POSTS[WARDEN], p = crewOf(w.st, 0, ...beside(WARDEN, 9));
    w.guards.rouse();
    for (const o of w.st.guards) if (o.kind === GUARD.SKULLBACK) o.act = ACT.DEAD;
    let threw = -1, dodged = 0, thrown = 0;
    run(w, 40, () => {
      const o = w.st.guards[WARDEN], now = o.act === ACT.THROW;
      if (now && threw < 0) { threw = 0; thrown++; w.st.hp[0] = HP.full; }
      if (now) { threw += DT; const b = BLOWS[ACT.THROW]; if (threw > b.wind - b.aim && threw < b.wind + b.strike + 0.1) { p.x += Math.cos(o.yaw) * 4.6 * DT; p.z -= Math.sin(o.yaw) * 4.6 * DT; } }
      if (!now && threw >= 0) { threw = -1; if (w.st.hp[0] === HP.full) dodged++; [p.x, p.z] = beside(WARDEN, 9); o.x = g.x; o.z = g.z; }
    });
    expect(thrown).toBeGreaterThan(3);
    expect(dodged / thrown).toBeGreaterThan(0.8);
  });
  it('give up on someone who wades out or boards the ship, go home, heal and sleep', () => {
    for (const how of ['sea', 'ship']) {
      const w = island(), p = crewOf(w.st, 0, ...beside(CRAB, 6));
      w.guards.rouse();
      run(w, 2);
      p.x = LAIR.quay.x + 2.5; p.z = LAIR.z; p.y = landFloor(p.x, p.z, 9, 9);
      if (how === 'ship') { p.frame = FRAME.SHIP; p.x = p.z = 0; }
      const hp = w.st.hp[0];
      w.guards.strike(CRAB, 60, 0, 0, -1);
      const slept = run(w, 60, () => w.st.guards.every((g) => g.act === ACT.ASLEEP));
      expect(slept, how).toBeGreaterThan(2);
      expect(slept, how).toBeLessThan(45);
      expect(w.st.hp[0]).toBe(hp);
      GUARD_POSTS.forEach((o, i) => { expect(Math.hypot(w.st.guards[i].x - o.x, w.st.guards[i].z - o.z)).toBeLessThan(0.5); expect(w.guards.health(i)).toBe(GUARDS[o.kind].health); });
    }
  });
  it('cannot be shot to death from the ship', () => {
    const w = island(), p = crewOf(w.st, 0, 0, 0);
    p.frame = FRAME.SHIP;
    for (let i = 0; i < 100; i++) { w.guards.strike(WARDEN, 70, 0, 0, 0); run(w, 3); }
    expect(w.guards.alive).toBe(GUARD_POSTS.length);
  });
  it('cannot be finished off with the ship\'s guns by a crew that stays aboard', () => {
    const w = island();
    for (let n = 0; n < 40; n++) { for (let i = 0; i < GUARD_POSTS.length; i++) w.guards.strike(i, 100, 0, 0, -1); run(w, 4); }
    expect(w.guards.alive).toBe(GUARD_POSTS.length);
  });
  it('never enter the sea, stand in a rock or jump, and throw nobody faster than the rules allow', () => {
    const w = island(3), r = rng(5), p = crewOf(w.st, 0, LAIR.x, LAIR.z);
    w.guards.rouse();
    const was = w.st.guards.map((g) => ({ x: g.x, z: g.z }));
    let jump = 0, low = 9, deep = 0, fast = 0;
    run(w, 90, () => {
      if (r() < DT / 3) { const g = r() * 6.28, far = LAIR.r * Math.sqrt(r()); p.x = LAIR.x + Math.sin(g) * far; p.z = LAIR.z + Math.cos(g) * far; }
      w.st.hp[0] = HP.full;
      fast = Math.max(fast, Math.hypot(p.vx, p.vz));
      w.st.guards.forEach((g, i) => {
        jump = Math.max(jump, Math.hypot(g.x - was[i].x, g.z - was[i].z)); was[i].x = g.x; was[i].z = g.z;
        low = Math.min(low, groundHeight(g.x, g.z));
        for (const o of LAIR.posts) deep = Math.max(deep, o.r + GUARDS[g.kind].body - Math.hypot(o.x - g.x, o.z - g.z));
      });
    });
    expect(jump).toBeLessThan(0.85);
    expect(low).toBeGreaterThan(GUARD_SHORE);
    expect(deep).toBeLessThan(0.75);
    expect(fast * DT).toBeLessThan(0.1);
  });
  it('are hit by whatever touches them, nearest first', () => {
    const w = island(), g = GUARD_POSTS[CRAB], y = groundHeight(g.x, g.z) + 0.8, at = (far: number, up = 0) => ({ x: g.x + Math.sin(g.yaw) * far, y: y + up, z: g.z + Math.cos(g.yaw) * far });
    const h = w.guards.sweep(at(6), at(-6), 0.05)!;
    expect(h.id).toBe(CRAB);
    expect(h.along * 12).toBeCloseTo(6 - GUARDS[0].r - 0.05, 2);
    expect(w.guards.sweep(at(6, 4), at(-2, 4), 0.05)).toBeUndefined();
    expect(w.guards.sweep(at(6), at(2), 0.05)).toBeUndefined();
    expect(w.guards.sweep(at(0), at(0), 0.05)!.along).toBe(0);
    w.guards.strike(CRAB, 9999, 0, 0, -1);
    expect(w.guards.sweep(at(6), at(1.5), 0.6)).toBeUndefined();
  });
  it('answer for where they stood when the shooter saw them', () => {
    const w = island(), p = crewOf(w.st, 0, ...beside(CRAB, 7)), high = { x: 0, y: 0, z: 0 };
    w.guards.rouse();
    const seen: { x: number; z: number }[] = [];
    run(w, 6, () => { const g = w.st.guards[CRAB]; seen.push({ x: g.x, z: g.z }); return seen.length > 30 && Math.hypot(g.x - seen[seen.length - 26].x, g.z - seen[seen.length - 26].z) > 2; });
    expect(p.frame).toBe(FRAME.LAND);
    const g = w.st.guards[CRAB], then = seen[seen.length - 26], up = groundHeight(then.x, then.z);
    expect(Math.hypot(g.x - then.x, g.z - then.z)).toBeGreaterThan(2);
    const from = { ...high, x: then.x, y: up + 6, z: then.z }, to = { ...from, y: up };
    expect(w.guards.sweep(from, to, 0.05, 25)?.id).toBe(CRAB);
    expect(w.guards.sweep(from, to, 0.05)?.id).not.toBe(CRAB);
  });
  it('get up again once nobody has been ashore for a while', () => {
    const w = island(), p = crewOf(w.st, 0, LAIR.x - 30, LAIR.z);
    for (let i = 0; i < GUARD_POSTS.length; i++) w.guards.strike(i, 9999, 0, 0, 0);
    // The quiet is only news once.
    expect(w.news.filter((n) => n === 'lair-quiet')).toHaveLength(1);
    run(w, 90); expect(w.guards.alive).toBe(0);
    p.x = LAIR.x + 500; p.frame = FRAME.SHIP;
    run(w, 90); expect(w.guards.alive).toBe(GUARD_POSTS.length);
  });
});

describe('how hard it is', () => {
  const many = (size: number, n: number, skill = CAREFUL): Result[] => Array.from({ length: n }, (_, i) => brawl(size, i + 1, skill));
  const share = (a: Result[]) => a.filter((r) => r.won).length / a.length, mean = (a: Result[]) => a.reduce((s, r) => s + r.seconds, 0) / a.length;
  it('is no easier for those who trust to the raised blade: alone they usually lose, and two usually win', () => {
    expect(share(many(1, 30, FENCER))).toBeLessThan(0.3);
    expect(share(many(2, 20, FENCER))).toBeGreaterThan(0.7);
  });
  it('one careful player usually loses', () => {
    const a = many(1, 50);
    console.log(`solo wins ${share(a).toFixed(2)}`);
    expect(share(a)).toBeLessThan(0.3);
    // Very difficult, but not hopeless.
    expect(share(a)).toBeGreaterThan(0.02);
  }, 20_000);
  it('one newcomer hardly ever wins', () => { expect(share(many(1, 25, GREEN))).toBeLessThan(0.15); }, 20_000);
  it('two careful players usually win, and it is a fight', () => {
    const a = many(2, 30);
    console.log(`crew of two wins ${share(a).toFixed(2)} in ${mean(a).toFixed(0)} s`);
    expect(share(a)).toBeGreaterThan(0.8);
    expect(mean(a)).toBeGreaterThan(35);
    expect(mean(a)).toBeLessThan(120);
  }, 20_000);
  it('three win almost always', () => { expect(share(many(3, 20))).toBeGreaterThan(0.9); }, 20_000);
  it('even two newcomers win more often than not', () => { expect(share(many(2, 25, GREEN))).toBeGreaterThan(0.55); }, 20_000);
});

describe('the hoard', () => {
  function world() {
    const w = island(), news: unknown[] = [], haul = new Haul(w.st, CUTTER, (_t, m) => news.push(m), rng(2)), sea = new Sea().set(10, 0), ship = { ...freshShip(), ...berthOf(LAIR, CUTTER.beam) };
    const pose = shipPose(CUTTER, ship, 0, sea, { x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0 }), slot = haul.lodge(LOOT.HOARD, HOARD_AT.x, HOARD_AT.z, HOARD_AT.yaw);
    return { ...w, haul, sea, ship, pose, news, slot, item: w.st.loot[slot] };
  }
  it('is worth several ordinary chests', () => {
    for (const v of [0, 3]) expect(offer(LOOT.HOARD, v, false).gold).toBe(chestValue(v) * HOARD_WORTH);
    expect(HOARD_WORTH).toBeGreaterThanOrEqual(3);
  });
  it('lies within reach of the Bellwarden', () => {
    const g = GUARD_POSTS[WARDEN];
    expect(Math.hypot(HOARD_AT.x - g.x, HOARD_AT.z - g.z)).toBeLessThan(GUARDS[g.kind].notice / 2);
  });
  it('is lifted, stays where you fall, and sells without moving the map on', () => {
    const w = world(), p = crewOf(w.st, 0, HOARD_AT.x - 1, HOARD_AT.z);
    p.yaw = Math.PI / 2;
    w.haul.use(p, w.haul.handyFor(p, w.pose, w.sea), w.pose);
    expect(p.load).toBe(LOOT.HOARD);
    p.x -= 12; p.y = landFloor(p.x, p.z, 9, 9);
    p.station = STATION.DOWN;
    w.haul.step(w.ship, w.pose, DT);
    expect(p.load).toBe(0);
    expect(w.item.kind).toBe(LOOT.HOARD);
    expect(w.item.frame).toBe(FRAME.LAND);
    expect(Math.hypot(w.item.x - p.x, w.item.z - p.z)).toBeLessThan(1.2);
    p.station = STATION.NONE;
    w.haul.use(p, w.haul.handyFor(p, w.pose, w.sea), w.pose);
    p.x = COUNTER_AT.x; p.z = COUNTER_AT.z; p.y = landFloor(p.x, p.z, 9, 9);
    w.haul.use(p, w.haul.handyFor(p, w.pose, w.sea), w.pose);
    expect(w.st.gold).toBe(chestValue(0) * HOARD_WORTH);
    expect(w.st.voyage).toBe(0);
    expect(w.item.kind).toBe(LOOT.NONE);
  });
  it('sinks in deep water and can be hauled up, like any full chest', () => {
    const w = world(), p = crewOf(w.st, 0, HOARD_AT.x - 1, HOARD_AT.z);
    p.yaw = Math.PI / 2;
    w.haul.use(p, w.haul.handyFor(p, w.pose, w.sea), w.pose);
    p.frame = FRAME.WATER; p.x = w.pose.x - 12; p.z = w.pose.z; p.y = -1.2;
    w.haul.drop(p);
    expect(w.item.deep).toBe(true);
    expect(w.haul.handyFor(p, w.pose, w.sea).act).toBe('haul');
  });
  it('comes back long after it was taken, with everything asleep round it, but never while someone is there', () => {
    const w = island(), p = crewOf(w.st, 0, LAIR.x - 30, LAIR.z);
    let laid = 0;
    const lay = () => { laid++; return true; };
    for (let i = 0; i < 700 * 60; i++) w.guards.step(DT, false, false, lay);
    expect(laid).toBe(0);
    p.x += 600; p.frame = FRAME.SHIP;
    w.guards.step(DT, false, false, lay);
    expect(laid).toBe(1);
    expect(w.guards.awake).toBe(0);
  });
});
