import { describe, expect, it } from 'vitest';
import { RAID } from '../../server/src/battle.ts';
import { WARMS } from '../../server/src/foe.ts';
import { TestRoom } from './room.ts';

const at = (voyage: number, options: object = {}) => {
  const room = new TestRoom({ seed: 3, ...options }), a = room.join('a'), r = room.room; r.state.voyage = voyage;
  const meet = () => { r.battle.gone(r.battle.foes[0], 99); room.cheat('a', { at: [0, 0, 0], sail: 0, speed: 0, anchor: 1, holdFire: true, foe: { far: 60, bearing: 1.5, heading: 0 } }); room.step(); return r.battle.foes[0].hard; };
  return { room, r, a, meet };
};

describe('how hard the raiders are', () => {
  it('the first of each voyage is gentler, and they grow with every chest up to a point', () => {
    const w = at(0), first = w.meet(), next = w.meet();
    expect(first).toBeLessThan(next); expect(w.meet()).toBe(next);
    w.r.state.voyage = 1; const again = w.meet();
    expect(again).toBeGreaterThan(first); expect(w.meet()).toBeGreaterThan(again);
    const late = at(9), later = at(30); expect(late.meet()).toBe(later.meet()); expect(late.meet()).toBe(RAID.hardest);
    // Around the second chest she is a fair match.
    const fair = at(2); fair.meet(); expect(fair.meet()).toBeCloseTo(1, 5);
  });
  it('they are harder the more people are aboard, and the mates the machine plays do not count', () => {
    const hard = (n: number, mates = 0) => { const w = at(2, { mates }); for (const id of ['b', 'c', 'd'].slice(0, n - 1)) w.room.join(id); w.meet(); return w.meet(); };
    const [one, two, three, four] = [1, 2, 3, 4].map((n) => hard(n));
    expect(two).toBeGreaterThan(one); expect(three).toBeGreaterThan(two); expect(four).toBeGreaterThan(three); expect(hard(1, 1)).toBe(one);
  });
  it('two together are each less than one alone for a crew. For one person alone the first is no less, and no tougher, and the second is less', () => {
    for (const people of [1, 2]) {
      const w = at(5); if (people > 1) w.room.join('b'); w.meet(); const alone = w.meet(); w.r.battle.gone(w.r.battle.foes[0], 99);
      w.r.battle.random = () => 0; w.r.battle.raid(w.r.sim); const [one, two] = w.r.battle.foes;
      expect([one.sailing, two.sailing]).toEqual([true, true]); expect(two.hard).toBeLessThan(alone);
      if (people > 1) expect(one.hard).toBeLessThan(alone); else expect(one.hard).toBe(alone);
    }
  });
  it('a raider after a new crew\'s very first one is a little harder than she would be by the chests alone, and the very first is not', () => {
    const { battle } = at(0).r; expect(battle.hardness(0, false)).toBeCloseTo(RAID.green + RAID.next, 5); expect(battle.hardness(0, true)).toBeCloseTo(RAID.green - RAID.first, 5); expect(battle.hardness(1, false)).toBeGreaterThan(battle.hardness(0, false));
  });
  it('her gunners and powers are poor when a fight begins and grow better with it, for a crew most of all. Only the very first raider stays as she is', () => {
    const met = (n: number, voyage = 2) => { const w = at(voyage); for (const id of ['b', 'c', 'd'].slice(0, n - 1)) w.room.join(id); w.meet(); if (voyage) w.meet(); const f = w.r.battle.foes[0]; return [0, 40, WARMS, WARMS * 2].map((t) => { f.fought = t; return f.wit; }); };
    expect(met(1, 0)).toEqual([1, 1, 1, 1]);
    for (const n of [1, 2, 3, 4]) { const [start, soon, warm, late] = met(n); expect(start).toBeLessThan(0.5); expect(soon).toBeLessThan(1); expect(warm).toBeGreaterThan(n > 1 ? 2 : 1); expect(late).toBe(warm); }
  });
  it('a ship with nobody left alive in her is ours, goods and all, though none of us has set foot there', () => {
    const w = at(2); w.meet(); const f = w.r.battle.foes[0]; for (const i of [0, 1, 2, 3]) f.crew.strike(i, 9999);
    w.room.run(RAID.empty - 2); expect(f.sailing).toBe(true); w.room.run(3); expect(f.sailing).toBe(false); expect(f.is).toBeGreaterThan(1);
    expect(w.room.sent.filter((m) => m.m?.id === 'foe-empty')).toHaveLength(1); expect(w.r.state.loot.some((l: any) => l.kind && l.frame === f.frame)).toBe(true);
  });
  it('and not while one of them is swimming back to her', () => {
    const w = at(2); w.meet(); const f = w.r.battle.foes[0]; for (const i of [0, 1, 2]) f.crew.strike(i, 9999);
    f.crew.overboard(3, RAID.empty + 5); w.room.run(RAID.empty + 3); expect(f.sailing).toBe(true);
    w.room.run(4); expect(f.crew.up(3)).toBe(true); w.room.run(RAID.empty + 3); expect(f.sailing).toBe(true);
  });
  it('nobody fights for ever: she has had enough, runs, throws her cargo over once, and is gone', () => {
    const w = at(2); w.meet(); const { battle } = w.r, f = battle.foes[0], told = (id: string) => w.room.sent.filter((m) => m.m?.id === id).length, afloat = () => w.r.state.loot.filter((l: any) => l.kind).length;
    battle.holdFire = true; const before = afloat(); f.fought = RAID.weary - 1; Object.assign(f, { x: w.r.sim.x + 60, z: w.r.sim.z }); w.room.run(0.5); expect(f.fled).toBe(false);
    w.room.run(1.5); expect(f.fled).toBe(true); expect(told('foe-flees')).toBe(1); const thrown = afloat(); expect(thrown).toBeGreaterThan(before);
    battle.holdFire = false; const shots = w.room.sent.filter((m) => m.type === 'fire' && m.m.ship).length;
    for (let i = 0; i < 100 && f.is; i++) w.room.run(1); expect(f.is).toBe(0);
    expect(told('foe-flees')).toBe(1); expect(w.room.sent.filter((m) => m.type === 'fire' && m.m.ship).length).toBe(shots);
  });
  it('not even two cripples who have drifted out of reach of each other, and then her cargo goes with her', () => {
    const w = at(2); w.meet(); const { battle } = w.r, f = battle.foes[0], afloat = () => w.r.state.loot.filter((l: any) => l.kind).length, before = afloat();
    battle.holdFire = true; f.fought = RAID.weary - 30; let n = 0;
    // Too far for a fight, and too near for her to give us up.
    for (; n < 60 && f.is; n++) { Object.assign(f, { x: w.r.sim.x + RAID.lost + 50, z: w.r.sim.z }); w.room.run(1); }
    expect(f.is).toBe(0); expect(n).toBeGreaterThan(25); expect(n).toBeLessThan(35);
    expect(w.room.sent.filter((m) => m.m?.id === 'foe-slips')).toHaveLength(1); expect(w.room.sent.filter((m) => m.m?.id === 'foe-flees')).toHaveLength(0); expect(afloat()).toBe(before);
  });
  it('a crew who have never sold a chest are let go when they are all but done for, and nobody else is', () => {
    for (const [voyage, spared] of [[0, true], [1, false]] as const) {
      const w = at(voyage); w.meet(); expect(w.r.battle.spared).toBe(false);
      // A battered hull alone is no reason: fights are won from there.
      w.r.state.hull = RAID.mercy - 0.05; w.room.run(0.2); expect(w.r.battle.spared).toBe(false);
      w.r.sim.flood = RAID.awash + 0.1; w.room.run(0.2);
      expect(w.r.battle.spared).toBe(spared);
      expect(w.room.sent.filter((m) => m.m?.id === 'foe-spares')).toHaveLength(spared ? 1 : 0);
    }
  });
});
