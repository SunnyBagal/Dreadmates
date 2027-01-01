import { describe, expect, test } from 'vitest';
import { BLOWS_ON, BOON, BTN, FRAME, HEART, HERO, HOOK, STATION, WORK, shipToWorld } from '@dreadmates/shared';
import { LEFT, Q, board, look, sea } from './play.ts';
import { idle } from './room.ts';

const V = () => ({ x: 0, y: 0, z: 0 });
/** Every pair must come off by playing, and say its word. Those of Rook, Ember, Nix and Tully that need an ultimate are in moves.test.ts, and two of Gale's and Saffron's with their own. */
describe('pairs', () => {
  test("Room service: Ember's keg goes over on Rook's back", () => {
    const w = sea([HERO.EMBER, HERO.ROOK], 14), [e, rook] = w.ps;
    Object.assign(e, { x: 0, y: 1.5, z: 3 }); Object.assign(rook, { x: 0, y: 1.5, z: 5.2 }); w.r.step();
    w.r.step({ a: idle({ buttons: Q, ...look(w, e, ...Object.values(shipToWorld(w.r.room.pose, 0, 2.2, 5.2, V())) as [number, number, number]) }) });
    w.r.run(0.4); expect(w.work(WORK.KEG).frame).toBe(FRAME.SHIP);
    board(w, rook, 0.5, 1); w.r.run(0.1);
    expect(w.pairs()).toEqual(['room']); expect(w.work(WORK.KEG).frame).toBe(FRAME.FOE);
    const was = w.f.flood; board(w, rook, 0, -5); w.r.run(3);
    expect(w.f.flood).toBeGreaterThan(was + 0.1);
  });
  test("Surf's up: oak on the current, and into whatever is in the way", () => {
    const w = sea([HERO.NIX, HERO.TULLY], 60), { flows } = w.st, part = w.r.room.ables.parts[HERO.NIX];
    Object.assign(w.sim, { anchor: 0, sail: 1, speed: 8, heading: 0, x: 0, z: 0 }); Object.assign(w.f, { x: 4.6, z: 26, heading: 0 });
    for (let i = 0; i < 40; i++) { Object.assign(flows[i], { on: 1, x: 0, y: -1, z: i * 1.6, dx: 0, dy: 0, dz: 1 }); part.life[i] = 14; }
    w.r.cheat('a', { pace: 1 }); w.r.step({ b: idle({ buttons: Q, yaw: LEFT, aimYaw: LEFT }) }); w.r.run(3);
    expect(w.pairs()).toContain('surf'); expect(w.told('ram').length).toBeGreaterThan(0); expect(w.f.flood).toBeGreaterThan(0.1);
  });
  test('Battering ram: oak, with the wind behind us', () => {
    const w = sea([HERO.GALE, HERO.TULLY], 60);
    Object.assign(w.sim, { anchor: 0, sail: 1, speed: 9, heading: 0, x: 0, z: 0 }); Object.assign(w.f, { x: 4.6, z: 34, heading: 0 });
    w.r.cheat('a', { pace: 1 }); w.r.step({ a: idle({ buttons: Q, yaw: 0, aimYaw: 0 }), b: idle({ buttons: Q, yaw: LEFT, aimYaw: LEFT }) });
    expect(w.work(WORK.WIND).n).toBe(BLOWS_ON.SAIL);
    w.r.run(4); expect(w.pairs()).toContain('ram'); expect(w.f.flood).toBeGreaterThan(0.1);
  });
  test('Flung: Rook lets go with the wind behind him', () => {
    const w = sea([HERO.GALE, HERO.ROOK], 0);
    w.r.step({ a: idle({ buttons: Q, yaw: LEFT, aimYaw: LEFT }) }); expect(w.work(WORK.WIND)).toBeDefined();
    Object.assign(w.ps[1], { x: 0.8, y: 5, z: 0, vx: 0, vy: 1, vz: 5, station: STATION.ROPE, hook: HOOK.SWING, ax: 0.8, ay: 11, az: 0, rope: 5, knack: 0, grounded: false });
    w.r.step(); expect(w.pairs()).toEqual([]);
    w.r.step({ b: idle({ buttons: BTN.JUMP }) }); w.r.step();
    expect(w.pairs()).toEqual(['flung']);
  });
  test('Smoked out: soot on the wind blinds her gunners', () => {
    const w = sea([HERO.SILK, HERO.GALE], 24);
    w.r.step({ a: idle({ buttons: Q }), b: idle({ buttons: Q, yaw: LEFT, aimYaw: LEFT }) }); w.r.run(0.2);
    const [doll] = w.r.room.battle.ruses.dolls; doll.hit(); w.r.step();
    expect(w.pairs()).toEqual(['smoked']);
  });
  test('Smoked out: a wind that gets up while the soot still hangs is in time, once, and later is too late', () => {
    for (const [wait, said] of [[2, ['smoked']], [5, []]] as const) {
      const w = sea([HERO.SILK, HERO.GALE], 24); w.r.step({ a: idle({ buttons: Q }) }); w.r.run(0.2);
      const [doll] = w.r.room.battle.ruses.dolls; doll.hit(); w.r.run(wait); expect(w.pairs()).toEqual([]);
      w.r.step({ b: idle({ buttons: Q, yaw: LEFT, aimYaw: LEFT }) }); w.r.run(1); expect(w.pairs()).toEqual(said);
    }
  });
  test('Smoked out comes off in a real fight: her own guns burst the double, and Gale blows as soon as the soot is seen', () => {
    let ok = 0; const all = 12;
    for (let k = 0; k < all; k++) {
      const w = sea([HERO.SILK, HERO.GALE], [14, 20, 28][k % 3]); let seed = 1000 + k * 7919; w.crew.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
      w.r.cheat('a', { place: [1.6, w.r.room.ship.deck, 0], holdFire: false }); w.r.cheat('b', { place: [1, w.r.room.ship.deck, 3] }); w.r.run(1 + k * 0.4);
      w.r.step({ a: idle({ buttons: Q, aimPitch: 1.2 }) });
      for (let t = 0, soot = 0; t < 15 && !w.pairs().length; t += 1 / 60) {
        w.st.hp[0] = w.st.hp[1] = 100; if (w.told('soot').length) soot++;
        w.r.step({ a: idle({ aimPitch: 1.2, mz: t < 0.8 ? -1 : 0 }), b: idle({ yaw: LEFT, aimYaw: LEFT, buttons: soot === 48 ? Q : 0 }) });
      }
      if (w.pairs().includes('smoked')) ok++;
    }
    expect(ok).toBeGreaterThanOrEqual(all / 2);
  });
  test("Double date: while they gape at Silk's double one heart turns two heads", () => {
    const w = sea([HERO.JUNO, HERO.SILK], 20), at = V(); w.r.cheat('a', { place: [1, 1.5, 0] }); w.r.step({ b: idle({ buttons: Q }) });
    w.crew.stands(1, at); w.r.step({ a: idle({ buttons: Q, ...look(w, w.p, at.x, at.y + 1.1, at.z) }) }); w.r.run(2);
    expect(w.pairs()).toEqual(['picked']); expect([0, 1, 2, 3].filter((i) => w.crew.charms.on(i))).toHaveLength(2);
  });
  test("Head over heels: on a ship in Nix's whirlpool a heart holds half as long again", () => {
    const holds = (spun: boolean) => {
      const w = sea([HERO.JUNO, HERO.NIX], 20), at = V(); w.r.cheat('a', { place: [1, 1.5, 0] }); w.r.step();
      w.crew.stands(1, at); w.r.step({ a: idle({ buttons: Q, ...look(w, w.p, at.x, at.y + 1.1, at.z) }) });
      let n = 0; for (let i = 0; i < 14 * 60; i++) { w.f.spun = spun; w.r.step(); if (w.crew.charms.on(1)) n++; }
      return { n: n / 60, pairs: w.pairs() };
    };
    const calm = holds(false), dizzy = holds(true);
    expect(calm.pairs).toEqual([]); expect(dizzy.pairs).toEqual(['delivery']); expect(dizzy.n).toBeCloseTo(calm.n * HEART.spun, 1);
  });
  test('Well done: a hand hot from the pot makes twice the blaze', () => {
    const blaze = (hot: boolean) => {
      const w = sea([HERO.EMBER, HERO.SAFFRON], 14); w.r.cheat('a', { place: [2, 3, 0] });
      if (hot) w.r.room.ables.kit.boon(w.p.slot, BOON.HOT, 20);
      w.r.step({ a: idle({ buttons: Q, ...look(w, w.p, w.f.x - 2, 0.9, w.f.z) }) });
      const was = w.f.flood; w.r.run(7.5); return { by: w.f.flood - was, pairs: w.pairs() };
    };
    const cold = blaze(false), hot = blaze(true);
    expect([cold.pairs, hot.pairs]).toEqual([[], ['done']]); expect(hot.by).toBeGreaterThan(cold.by * 1.3);
  });
});
