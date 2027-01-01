import { describe, expect, test } from 'vitest';
import { ACT, BTN, CHARGE, CHARM, FRAME, GUARD, GUARD_POSTS, HANDS, HEART, HERO, MEN, MOVES, PLIGHT, RAIDER, SWOON, VERB, manSlot } from '@dreadmates/shared';
import { DT, TestRoom, idle } from './room.ts';

const V = () => ({ x: 0, y: 0, z: 0 });
/** Juno on our deck, with a raider lying off our left side. */
function sea(far = 24, more: number[] = []) {
  const r = new TestRoom(), p = r.join('a', { hero: HERO.JUNO }), others = more.map((hero, k) => r.join('bcd'[k], { hero })), st = r.room.state, foe = r.room.battle.foes[0];
  let seed = 77; for (const f of r.room.battle.foes) f.crew.random = f.crew.fencers.o.random = f.crew.charms.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  r.cheat('a', { at: [0, 0, 0], anchor: 1, speed: 0, holdFire: true, foe: { far, bearing: Math.PI / 2, heading: 0 } });
  r.cheat('a', { place: [1, r.room.ship.deck, 0] });
  const still = () => Object.assign(foe, { speed: 0, sail: 0 });
  still(); r.run(0.3);
  /** Look at a point in the world, and press. */
  const at = (q: { x: number; y: number; z: number }, more = {}) => { const e = r.room.ables.kit.where(p, V()); e.y += 1.54; const dx = q.x - e.x, dy = q.y - e.y, dz = q.z - e.z, aimYaw = Math.atan2(dx, dz); return { a: idle({ yaw: aimYaw, aimYaw, aimPitch: Math.atan2(dy, Math.hypot(dx, dz)), ...more }) }; };
  const told = (k: string) => r.sent.filter((m) => m.type === 'able' && m.m.k === k).map((m) => m.m), hurt = { total: 0 };
  const man = (i: number) => { const o = V(); foe.crew.stands(i, o); o.y += 1.1; return o; };
  const hp = () => [0, 1, 2, 3].map((i) => foe.crew.left(i) as number);
  /** So many seconds with her lying still, and a look at every step. */
  const run = (seconds: number, each = () => {}) => { for (let n = 0; n < seconds * 60; n++) { still(); r.step(); each(); } };
  const charm = (i: number, seconds = 7) => foe.crew.feel(i, VERB.CHARM, 1, seconds, p.slot, V());
  const ult = () => { r.cheat('a', { ult: 100 }); r.step({ a: idle({ hands: HANDS.ULT }) }); };
  return { r, p, others, st, foe, at, told, man, hp, run, charm, ult, hurt, on: (i: number) => foe.crew.charms.on(i) as boolean };
}
const Q = { buttons: BTN.ABILITY };

describe("Juno's heart", () => {
  test('flies straight, takes as long as the way is, and charms the man it meets, for all to see', () => {
    const o = sea(), q = o.man(1), e = o.r.room.ables.kit.where(o.p, V()); e.y += 1.54;
    o.r.step(o.at(q, Q));
    expect(o.p.cool).toBe(MOVES[HERO.JUNO].q.wait);
    const [h] = o.told('heart'), far = Math.hypot(q.x - e.x, q.y - e.y, q.z - e.z);
    expect(Math.hypot(h.vx, h.vy, h.vz)).toBeCloseTo(1, 5);
    expect([h.vx, h.vy, h.vz].map((v, k) => v * far + [e.x, e.y, e.z][k] - [q.x, q.y, q.z][k]).every((d) => Math.abs(d) < 0.2)).toBe(true);
    o.run(far / HEART.speed * 0.8); expect(o.told('kiss')).toHaveLength(0);
    o.run(far / HEART.speed * 0.3);
    expect(o.told('kiss')[0]).toMatchObject({ on: 'flesh', felt: 1 });
    expect(o.st.foes[0].fencers[1].plight & PLIGHT.CHARMED).toBeTruthy();
    expect([0, 2, 3].map(o.on)).toEqual([false, false, false]);
  });
  test('does not bend towards anybody: a metre and a half to one side it goes by, and is spent all the same', () => {
    const o = sea(), q = o.man(1); q.y += 1.6;
    o.r.step(o.at(q, Q)); o.run(HEART.reach / HEART.speed + 0.2);
    expect(o.told('kiss')).toHaveLength(1); expect(o.told('kiss')[0].on).not.toBe('flesh');
    expect([0, 1, 2, 3].some(o.on)).toBe(false); expect(o.p.cool).toBeGreaterThan(0);
  });
  test('ends in the sea, in her side, and in our own deck', () => {
    const o = sea(), side = { x: o.foe.x - RAIDER.beam, y: o.foe.pose.y + 0.6, z: o.foe.z };
    for (const [q, on] of [[{ x: 9, y: 0, z: 0 }, 'sea'], [side, 'wood'], [{ x: 1.4, y: o.r.room.ship.deck - 0.3, z: 0 }, 'wood']] as const) {
      o.p.cool = 0; o.r.sent.length = 0;
      o.r.step(o.at(q, Q)); o.run(1); expect([q, o.told('kiss')[0]?.on]).toEqual([q, on]);
    }
    expect([0, 1, 2, 3].some(o.on)).toBe(false);
  });
  test('finds a man where somebody with a slow line saw him, not where he has got to', () => {
    // She slides by, 9 metres a second, and the word takes a third of a second to come.
    const p = sea(20); p.r.run(0.6);
    const ahead = p.man(1); ahead.z += 9 * Math.hypot(ahead.x - 1, ahead.z) / HEART.speed; const seen = Math.round(p.st.t * 60);
    for (let n = 0; n < 20; n++) { p.foe.z += 9 * DT; p.r.step(); }
    p.r.step(p.at(ahead, { ...Q, seen: seen & 0xffff }));
    for (let n = 0; n < 90; n++) { p.foe.z += 9 * DT; p.r.step(); }
    expect(p.told('kiss')[0].on).toBe('flesh');
  });
});

describe('a charmed man', () => {
  test('goes for the nearest of his own with his blade, hurts him and can kill him', () => {
    const o = sea(), was = o.hp(); o.charm(1); o.run(7);
    const now = o.hp(), lost = was.map((n, i) => n - now[i]);
    expect(lost[1]).toBe(0); expect(Math.max(...lost)).toBeGreaterThan(20); expect(o.told('turned').length).toBeGreaterThan(0);
    o.charm(1, 60); o.run(40); expect(o.hp().filter((n) => n <= 0).length).toBeGreaterThan(0); expect(o.hp()[1]).toBeGreaterThan(0);
  });
  test('fills her ultimate by what he does, as her own blows would', () => {
    const o = sea(); o.r.cheat('a', { ult: 0 }); const was = o.st.ults[o.p.slot]; o.r.step(o.at(o.man(1), Q)); o.run(8);
    expect(o.st.ults[o.p.slot] - was).toBeGreaterThanOrEqual(CHARGE.trickle * 8 + 2);
  });
  test('leaves us alone while it lasts, on her deck and on ours, and comes for us again after', () => {
    for (const over of [false, true]) {
      const o = sea(8), m = o.foe.crew.fencers.men[1], deck = over ? o.r.room.ship.deck : RAIDER.deck;
      for (const i of [0, 2, 3]) o.foe.crew.strike(i, 1e4, 0, 0, -1, true, false);
      const put = () => { Object.assign(m.p, { x: 0, y: deck, z: -1 }); Object.assign(m, { loose: true, over }); Object.assign(o.p, { frame: over ? FRAME.SHIP : o.foe.frame, x: 0.9, y: deck, z: 0, station: 0, grounded: true }); };
      put(); o.charm(1, 5); const was = o.st.hp[o.p.slot];
      o.run(4.8, () => { expect(m.mark).toBeUndefined(); }); expect(o.st.hp[o.p.slot]).toBe(was);
      o.run(8, () => { if (o.st.hp[o.p.slot] < 40) o.st.hp[o.p.slot] = 40; }); expect(o.st.hp[o.p.slot]).toBeLessThan(was);
    }
  });
  test('fires no musket at us either', () => {
    const o = sea(20); o.r.cheat('a', { holdFire: false }); o.foe.gag = 999;
    const mine = () => o.r.sent.filter((m) => m.type === 'shot' && m.m.slot === manSlot(0, 1)).length;
    o.foe.crew.wait[1] = 0.5; o.charm(1, 3); o.run(2.9); expect(mine()).toBe(0);
    // Afterwards he goes back to his post and shoots as before.
    o.run(12, () => { o.st.hp[o.p.slot] = 100; }); expect(mine()).toBeGreaterThan(0);
  });
  test('comes to himself after his time, puts up his blade and goes back to his post; her captain sooner', () => {
    const o = sea(30); o.charm(1, 6); o.charm(0, 6); let man = 0, captain = 0;
    o.run(7, () => { if (o.on(1)) man += DT; if (o.on(0)) captain += DT; });
    expect(man).toBeCloseTo(6, 0); expect(captain).toBeCloseTo(3.6, 0);
    o.run(9); const m = o.foe.crew.fencers.men[1];
    expect([m.loose, m.armed > 0, m.act, m.mark, o.st.foes[0].fencers[1].plight]).toEqual([false, false, 0, undefined, 0]);
  });
  test('with no mate left stands dazed, and nobody has the wheel while it is the captain', () => {
    const o = sea(); for (const i of [1, 2, 3]) o.foe.crew.strike(i, 1e4, 0, 0, -1, true, false);
    o.charm(0, 5); o.run(0.5);
    expect(o.st.foes[0].fencers[0].plight).toBe(PLIGHT.CHARMED | PLIGHT.DAZED); expect(o.foe.crew.steered).toBe(false);
    o.run(4); expect(o.foe.crew.steered).toBe(true);
  });
  test('shoots at a mate on another deck when there is none on his own', () => {
    const o = sea(16), { men } = o.foe.crew.fencers; for (const i of [0, 3]) o.foe.crew.strike(i, 1e4, 0, 0, -1, true, false);
    const put = () => { Object.assign(men[2].p, { x: 2, y: o.r.room.ship.deck, z: 0 }); Object.assign(men[2], { loose: true, over: true }); };
    put(); o.charm(1, 9); const was = o.hp();
    o.run(8, () => { if (o.hp()[2] > 0) { put(); o.foe.captain.mood = 0; } });
    expect(o.r.sent.some((m) => m.type === 'shot' && m.m.slot === manSlot(0, 1))).toBe(true);
    expect(o.hp()[2]).toBeLessThanOrEqual(was[2] - CHARM.ball);
  });
  test('who dies of it dies clean, and the one who goes down last that way leaves her to us', () => {
    const o = sea(8); for (const i of [0, 3]) o.foe.crew.strike(i, 1e4, 0, 0, -1, true, false);
    Object.assign(o.p, { frame: o.foe.frame, x: 0, y: RAIDER.deck, z: -4, station: 0, grounded: true });
    for (let n = 0; n < 60 * 60 && o.hp().filter((v) => v > 0).length > 1; n++) { o.st.hp[o.p.slot] = 100; if (!o.on(1)) o.charm(1, 7); o.r.step(); }
    const left = o.hp().findIndex((v) => v > 0); expect(left).toBe(1);
    // The mate he killed is gone for good, and nothing of the charm hangs on him.
    expect([o.st.foes[0].fencers[2].plight, o.foe.men & MEN.all]).toEqual([0, 1 << left]);
    // His own end at the hands of a mate who came over from elsewhere: struck as a charmed man strikes.
    o.foe.crew.strike(left, 1e4, 0, 0, o.p.slot, false); o.r.run(1);
    expect(o.on(left)).toBe(false); expect(o.foe.is).toBe(3);
  });
});

describe('fight over me', () => {
  test('turns every man of every raider near enough at once, stops her guns, and lets them go again', () => {
    const o = sea(26); o.r.cheat('a', { foe: { which: 1, far: 30, bearing: -Math.PI / 2, heading: 0 } }); o.r.step();
    const ships = o.r.room.battle.foes.filter((f: any) => f.sailing); expect(ships.length).toBeGreaterThan(0);
    o.ult(); expect(o.st.calling.hero).toBe(HERO.JUNO); o.run(MOVES[HERO.JUNO].ult.warn + 0.1);
    for (const f of ships) { for (let i = 0; i < 4; i++) expect(f.crew.charms.on(i)).toBe(true); expect(f.gag).toBeGreaterThan(0); }
    const was = o.hp().reduce((a, b) => a + Math.max(0, b), 0), us = o.st.hp[o.p.slot];
    o.run(SWOON.charms + 1);
    expect(o.hp().reduce((a, b) => a + Math.max(0, b), 0)).toBeLessThan(was - 60); expect(o.st.hp[o.p.slot]).toBe(us);
    for (const f of ships) { expect([0, 1, 2, 3].some((i) => f.crew.charms.on(i))).toBe(false); } expect(o.foe.gag).toBe(0);
  });
  test('will not be called with no raider near', () => {
    const o = sea(SWOON.reach + 30); o.r.room.ables.ults.charge(o.p.slot, CHARGE.full);
    o.r.step({ a: idle({ hands: HANDS.ULT }) });
    expect(o.st.calling.hero).toBe(0); expect(o.st.ults[o.p.slot]).toBe(CHARGE.full);
  });
});

describe('the guardians', () => {
  const pair = GUARD_POSTS.flatMap((g, i) => (g.kind === GUARD.SKULLBACK ? [i] : [])), master = GUARD_POSTS.findIndex((g) => g.kind === GUARD.BELLWARDEN);
  function isle() {
    const r = new TestRoom(), p = r.join('a', { hero: HERO.JUNO }), st = r.room.state, guards = r.room.guards, g = st.guards[pair[0]], at = GUARD_POSTS[pair[0]];
    r.cheat('a', { land: [at.x + Math.sin(at.yaw) * 7, at.z + Math.cos(at.yaw) * 7] }); guards.begin(pair[0], ACT.HUNTING); guards.begin(pair[1], ACT.HUNTING); r.step();
    return { r, p, st, guards, g, run: (s: number, each = () => {}) => { for (let n = 0; n < s * 60; n++) { st.hp[p.slot] = 100; r.step(); each(); } } };
  }
  test('of the pair, one turns on the other, which fights back, and neither touches us', () => {
    const w = isle(); w.guards.feel(pair[0], VERB.CHARM, 1, 10, w.p.slot, V());
    const was = pair.map((i) => w.guards.health(i)); let hurt = 0;
    w.run(6.8, () => { if (w.st.hp[w.p.slot] < 100) hurt++; });
    expect(w.guards.health(pair[1])).toBeLessThan(was[1]); expect(w.guards.health(pair[0])).toBeLessThan(was[0]); expect(hurt).toBe(0);
    w.run(1); expect(w.st.guards[pair[0]].plight & PLIGHT.CHARMED).toBe(0); expect(w.guards.minds[pair[0]].doll).toBeUndefined();
  });
  test('the great one is only held for a moment, and not again straight away', () => {
    const w = isle(); w.guards.begin(master, ACT.HUNTING);
    expect(w.guards.feel(master, VERB.CHARM, 1, 7, w.p.slot, V())).toBeGreaterThan(0);
    expect(w.guards.plights.on(master, VERB.CHARM)).toBe(0); expect(w.guards.plights.on(master, VERB.HOLD)).toBeGreaterThan(0);
    w.run(1.1); expect(w.guards.plights.on(master, VERB.HOLD)).toBe(0); expect(w.guards.feel(master, VERB.CHARM, 1, 7, w.p.slot, V())).toBe(0);
  });
});
