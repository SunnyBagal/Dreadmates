import { describe, expect, it } from 'vitest';
import { BO, FRAME, HELM, ORDER, RAIDER, STATION, rng } from '@dreadmates/shared';
import { alongside, gapOf } from './alongside.ts';
import { TestRoom } from './room.ts';

const seeded = (seed: number, work: () => void): void => { const real = Math.random; Math.random = rng(seed); try { work(); } finally { Math.random = real; } };
/** A raid with nobody but Bo and an owner who stands about, and an order given. */
function raid(seed: number, order: number): { r: TestRoom; far: () => number } {
  const r = new TestRoom({ seed, mates: 1 }), { sim, battle } = r.room, a = r.join('a');
  r.cheat('a', { at: [0, 0, seed], anchor: 0, sail: 1, speed: 6, foe: { far: 190, bearing: 0.5, heading: Math.PI } });
  r.step(); if (order) r.room.brains.order(a, order, -1);
  return { r, far: () => Math.hypot(battle.foes[0].x - sim.x, battle.foes[0].z - sim.z) };
}

describe('told to fight, with a raider about', () => {
  it.each([[1, 0], [1, 1], [2, 0], [2, 1]])('Bo holds ship %d close enough to leap across for 15 s, in most of 12 fights (storm %d)', (ship, storm) => {
    let good = 0, sunk = 0;
    for (let seed = 1; seed <= 12; seed++) { const o = alongside(seed, ship, storm, 90, { enough: 15.1 }); if (o.close >= 15) good++; if (o.sunk) sunk++; }
    expect(good).toBeGreaterThanOrEqual(9); expect(sunk).toBeLessThanOrEqual(3);
  });

  it('a person who runs and jumps gets across', () => {
    let over = 0;
    for (let seed = 1; seed <= 4; seed++) if (alongside(seed, 1, 0, 90, { leap: true }).over) over++;
    expect(over).toBeGreaterThanOrEqual(3);
  });

  it('the mates shoot her musketmen and leave her captain, and a ship still afloat, to the boarders', () => {
    let down = 0;
    for (let seed = 1; seed <= 4; seed++) { const o = alongside(seed, 1, 0, 60, { team: [1, 4] }); down += o.crew; expect(o.crew).toBeLessThan(3); expect(o.lost).toBe(0); expect(o.water).toBeLessThan(0.5); }
    expect(down).toBeGreaterThan(2);
  });

  it('told to man the guns, or told nothing, he keeps the range they like', () => {
    for (const order of [ORDER.NONE, ORDER.GUNS]) seeded(2, () => {
      const { r, far } = raid(2, order);
      let sum = 0;
      for (let i = 0; i < 60 * 60; i++) { r.step(); if (i >= 1800) sum += far(); expect(r.room.state.mate).not.toBe(HELM.BOARDING); }
      expect(sum / 1800).toBeGreaterThan(30);
    });
  });

  it('told to one mate alone, it is still Bo who brings us there, unless he has orders of his own', () => {
    for (const own of [ORDER.NONE, ORDER.GUNS]) seeded(2, () => {
      const r = new TestRoom({ seed: 2, mates: 1 }), { brains, bo } = r.room, a = r.join('a', { hero: 3, team: [1] });
      r.cheat('a', { at: [0, 0, 2], anchor: 0, sail: 1, speed: 6, foe: { far: 90, bearing: 0.5, heading: Math.PI } }); r.step();
      const mate = brains.minds.find((m: { p: { slot: number } }) => m.p.slot !== BO).p.slot;
      if (own) brains.order(a, own, BO);
      brains.order(a, ORDER.FIGHT, mate); r.run(4);
      expect(bo.fighting === HELM.BOARDING).toBe(own === ORDER.NONE);
    });
  });

  it('he gives it up when there is too much water in her, and says so', () => seeded(3, () => {
    const { r } = raid(3, ORDER.FIGHT), { state } = r.room;
    for (let i = 0; i < 60 * 60 && r.room.bo.fighting !== HELM.BOARDING; i++) r.step();
    r.run(4); expect(state.mate).toBe(HELM.BOARDING);
    r.cheat('a', { breach: 3, flood: 0.6 }); r.run(1);
    expect(r.sent.some((o) => o.type === 'say' && /[Ss]heering off/.test(o.m.text))).toBe(true);
    expect(state.mate).not.toBe(HELM.BOARDING);
  }));

  it('he stays beside her while a friend is on her deck, also once she has struck', () => seeded(4, () => {
    const { r, far } = raid(4, ORDER.FIGHT), { state } = r.room, a = r.player('a'), gap = () => gapOf(r.room.ship, r.room.pose, r.room.battle.foes[0].pose).gap;
    for (let i = 0; i < 80 * 60 && gap() > 1.5; i++) r.step();
    expect(gap()).toBeLessThanOrEqual(1.5);
    Object.assign(a, { frame: FRAME.FOE, x: 0.5, y: RAIDER.deck, z: -1.2, station: STATION.NONE, grounded: true });
    for (let i = 0; i < 3; i++) r.room.battle.foes[0].crew.strike(i, 999);
    r.run(2); expect(state.foes[0].is).toBe(3);
    for (let i = 0; i < 20 * 60; i++) { r.step(); if (a.frame === FRAME.FOE) expect(far()).toBeLessThan(14); }
    expect(a.frame).toBe(FRAME.FOE);
  }));
});
