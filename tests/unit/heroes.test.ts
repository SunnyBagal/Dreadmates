import { describe, expect, test } from 'vitest';
import { BOON, BTN, CHARGE, FOE_MEN, HANDS, HERO, HEROES, HOOK, MOVES, PAIRS, TAP, WORK, WORKS, charges, shipToWorld, waiting } from '@dreadmates/shared';
import { KIND } from '../../server/src/targets.ts';
import { TestRoom, idle } from './room.ts';

const X = { hands: HANDS.ULT }, Q = { buttons: BTN.ABILITY };
/** Out at sea with a raider lying off our left side, holding her fire. `up` is what that hero's ultimate does here. */
function sea(hero: number = HERO.ROOK, far = 40) {
  const r = new TestRoom(), p = r.join('a', { hero }), a = r.room.ables, part = a.parts[hero] ?? (a.parts[hero] = { ult() {} }), log: string[] = [];
  const real = part.ult.bind(part);
  part.ult = (q: unknown) => { log.push('ult'); real(q); };
  part.may = undefined;
  r.cheat('a', { at: [0, 0, 0], anchor: 1, speed: 0, holdFire: true, foe: { far, bearing: Math.PI / 2, heading: 0 } });
  Object.assign(r.room.battle.foes[0], { speed: 0, sail: 0 });
  r.step();
  return { r, p, a, log, st: r.room.state, ults: () => r.sent.filter((m) => m.type === 'ult').map((m) => m.m.k) };
}

describe('the table', () => {
  test('gives every hero both moves, with words, an answer and a cost', () => {
    for (const h of HEROES) {
      const m = MOVES[h.id];
      for (const s of [m.q.name, m.q.line, m.q.cost, m.q.answer, m.ult.name, m.ult.line, m.ult.cost, m.ult.answer, m.ult.shout]) expect(s.length).toBeGreaterThan(3);
      // Rare enough to matter, and an ultimate gives time to see it coming.
      expect(m.q.wait / 60).toBeGreaterThanOrEqual(m.q.charges > 1 ? 6 : 20);
      expect(m.q.wait / 60).toBeLessThanOrEqual(40);
      expect(m.ult.warn).toBeGreaterThan(0.4);
    }
  });
  test('has a word for every pair, and no pair twice', () => { expect(new Set(PAIRS.map((p) => p.id)).size).toBe(PAIRS.length); for (const p of PAIRS) expect(p.heroes[0]).not.toBe(p.heroes[1]); });
});

describe('charges', () => {
  test('three throws, and they come back one by one', () => {
    const p = { hero: HERO.ROOK as number, cool: 0 }, { wait } = MOVES[HERO.ROOK].q;
    expect([charges(p), waiting(p)]).toEqual([3, 0]);
    p.cool = wait * 2 - 10; expect(charges(p)).toBe(1);
    p.cool = wait * 3; expect(charges(p)).toBe(0);
    p.cool = wait * 2; expect([charges(p), waiting(p)]).toEqual([1, 1]);
    p.cool = wait / 2; expect([charges(p), waiting(p)]).toEqual([2, 0.5]);
  });
  test('Rook throws again while the first is still coming back, but no fourth time', () => {
    const { r, p } = sea(HERO.ROOK, 200), d = r.room.ship, throws = () => r.sent.filter((m) => m.type === 'hook' && m.m.hook).length;
    for (let n = 0; n < 5; n++) {
      r.cheat('a', { place: [0, d.deck, -1.6] }); Object.assign(p, { hook: HOOK.NONE, knack: 0 });
      r.run((TAP + 4) / 60);
      const y = shipToWorld(r.room.pose, d.sail.half * 0.94, d.sail.yard, d.mast.z, { x: 0, y: 0, z: 0 }), me = shipToWorld(r.room.pose, p.x, p.y + 1.54, p.z, { x: 0, y: 0, z: 0 });
      const yaw = Math.atan2(y.x - me.x, y.z - me.z);
      r.step({ a: idle({ ...Q, yaw, aimYaw: yaw, aimPitch: Math.atan2(y.y - me.y, Math.hypot(y.x - me.x, y.z - me.z)) }) });
    }
    expect(throws()).toBe(3);
  });
});

describe('an ultimate', () => {
  test('fills slowly by itself, faster by helping, and never past full', () => {
    const { r, p, a, st } = sea();
    r.run(30);
    expect(st.ults[p.slot]).toBe(Math.floor(30 * CHARGE.trickle));
    a.ults.charge(p.slot, 50); expect(st.ults[p.slot]).toBeGreaterThanOrEqual(53);
    a.ults.charge(p.slot, 500); expect(st.ults[p.slot]).toBe(100);
  });
  test('is paid once for treasure set down aboard, and not for picking it up and dropping it again', () => {
    const { r, p, st } = sea(HERO.ROOK, 200), { haul } = r.room, set = () => { r.cheat('a', { hands: 1 }); haul.drop(p); };
    set(); expect(st.ults[p.slot]).toBe(CHARGE.treasure);
    set(); set(); expect(st.ults[p.slot]).toBe(CHARGE.treasure);
  });
  test('is shouted first, then takes hold, then is over, and needs filling again', () => {
    const { r, p, log, st, ults } = sea(), u = MOVES[HERO.ROOK].ult;
    r.step({ a: idle(X) });
    expect(ults()).toEqual([]);
    r.step(); r.cheat('a', { ult: 100 });
    r.step({ a: idle(X) });
    expect([st.calling.hero, st.calling.slot, ...ults()]).toEqual([HERO.ROOK, p.slot, 'call']);
    r.run(u.warn - 0.1); expect(log).toEqual([]);
    r.run(0.2); expect(log).toEqual(['ult']);
    expect(st.ults[p.slot]).toBe(0);
    r.run(u.lasts);
    expect([st.calling.hero, ...ults()]).toEqual([0, 'call', 'on', 'over']);
    // Not at once again, however hard they work.
    r.room.ables.ults.charge(p.slot, 99); expect(st.ults[p.slot]).toBe(0);
    r.run(CHARGE.rest); r.room.ables.ults.charge(p.slot, 99); expect(st.ults[p.slot]).toBe(99);
  });
  test('comes to nothing if the caller is felled during the shout, and half of it is kept', () => {
    const { r, p, log, st, ults } = sea();
    r.cheat('a', { ult: 100 }); r.step({ a: idle(X) });
    r.cheat('a', { hurt: 100 }); r.run(3);
    expect(log).toEqual([]);
    expect(ults()).toEqual(['call', 'lost']);
    expect(st.ults[p.slot]).toBe(50);
  });
  test('is one at a time for the whole crew', () => {
    const { r, log, st, ults } = sea(); r.join('b', { hero: HERO.NIX }); r.room.ables.parts[HERO.NIX].may = undefined;
    r.cheat('a', { ult: 100 }); r.cheat('b', { ult: 100 });
    r.step({ a: idle(X), b: idle(X) }); r.run(2);
    expect(ults().filter((k: string) => k === 'call')).toHaveLength(1);
    expect(log).toHaveLength(1);
    expect(st.ults[r.player('b').slot]).toBe(100);
  });
  test('holding X down calls it once, and another hero starts empty', () => {
    const { r, p, st, ults } = sea();
    r.run(1, { a: idle(X) }); r.cheat('a', { ult: 100 }); r.run(1, { a: idle(X) });
    expect(ults()).toEqual([]);
    r.room.crew.pick('a', HERO.TULLY);
    expect(st.ults[p.slot]).toBe(0);
  });
  test('fills from a ball that goes home and a hole that is patched, and for a mate as for anybody', () => {
    const { r, p, st } = sea(HERO.ROOK, 30);
    r.room.battle.home(p.slot); expect(st.ults[p.slot]).toBe(CHARGE.ball);
    const m = new TestRoom(), q = m.join('a', { hero: HERO.ROOK, team: [HERO.NIX] }), mate = [...m.room.state.players.values()].find((o: any) => o.bot && o.hero === HERO.NIX) as any;
    expect(mate).toBeDefined();
    m.room.battle.home(mate.slot); m.run(30);
    expect([m.room.state.ults[mate.slot], m.room.state.ults[q.slot] > 0]).toEqual([CHARGE.ball + 4, true]);
  });
});

describe('the kit', () => {
  test('finds what someone looks at, and what stands near', () => {
    const { r, p, a } = sea(HERO.ROOK, 40), k = a.kit, eye = { x: 0, y: 0, z: 0 }, f = r.room.battle.foes[0];
    r.cheat('a', { place: [1.5, r.room.ship.deck, 0.4] }); r.run(0.2);
    k.where(p, eye);
    const yaw = Math.atan2(f.x - eye.x, f.z - eye.z);
    expect(k.aim(p, idle({ aimYaw: yaw }), 0.2, 90, KIND.SHIPS)?.list.kind).toBe(KIND.SHIPS);
    expect(k.aim(p, idle({ aimYaw: yaw + 2 }), 0.2, 90, KIND.SHIPS)).toBeUndefined();
    expect(k.aim(p, idle({ aimYaw: yaw }), 0.2, 20, KIND.SHIPS)).toBeUndefined();
    let men = 0; k.near({ x: f.x, y: 2, z: f.z }, 9, () => men++, KIND.MEN); expect(men).toBe(FOE_MEN);
  });
  test('works come and go by themselves, boons as well, and there is only so much room', () => {
    const { r, p, a, st } = sea(), k = a.kit, w = { kind: WORK.KEG, slot: 0, frame: 0, x: 1, y: 2, z: 3, seconds: 1 };
    for (let n = 0; n < WORKS; n++) expect(k.put(w)).toBeDefined();
    expect(k.put(w)).toBeUndefined();
    k.boon(p.slot, BOON.HOT, 0.5); expect(k.has(p.slot, BOON.HOT)).toBe(true);
    r.run(1.1);
    expect(st.works.every((o: any) => !o.kind)).toBe(true); expect(st.boons[p.slot]).toBe(0);
  });
  test('a pair is told once in a while, and fills both', () => {
    const { r, p, a, st } = sea(), q = r.join('b', { hero: HERO.EMBER });
    a.kit.pair('room', p.slot, q.slot); a.kit.pair('room', p.slot, q.slot);
    expect(r.sent.filter((m) => m.type === 'pair')).toHaveLength(1);
    expect([st.ults[p.slot], st.ults[q.slot]]).toEqual([CHARGE.pair, CHARGE.pair]);
  });
});
