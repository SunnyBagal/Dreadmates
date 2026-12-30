import { describe, expect, it } from 'vitest';
import { FRAME, HERO, MOVES, ORDER, STATION, charges, rng } from '@dreadmates/shared';
import { TestRoom } from './room.ts';

/** A player, Bo, and one hero the server plays, with a raider on the beam. */
function pair(hero: number, cheat: object = {}) {
  const r = new TestRoom({ seed: 4, mates: 1 }), room = r.room, a = r.join('a', { hero: hero === HERO.TULLY ? HERO.NIX : HERO.TULLY, team: [hero] });
  r.cheat('a', { at: [0, 0, 0], anchor: 1, sail: 0, speed: 0, holdFire: true, foe: { far: 30, bearing: 1.57, heading: 0 }, ...cheat }); r.step();
  const p = [...room.state.players.values()].find((o: any) => o.bot && o.hero === hero) as any;
  const until = (seconds: number, done: () => boolean) => { for (let i = 0; i < seconds * 60; i++) { r.step(); if (done()) return i / 60; } return Infinity; };
  const said = () => r.sent.filter((s) => s.type === 'say').map((s) => s.m.text as string);
  return { r, room, a, p, until, said, slot: p.slot };
}
/** Marlow's and Wick's powers are written next: each joins this list with them. */
const heroes = Object.keys(MOVES).map(Number).filter((h) => h < HERO.MARLOW), seeded = (work: () => void): void => { const real = Math.random; Math.random = rng(9); try { work(); } finally { Math.random = real; } };

describe('the powers of a mate, when somebody calls for them', () => {
  it.each(heroes)('hero %i calls their ultimate when told to, and never before', (hero) => seeded(() => {
    const v = pair(hero); v.room.ables.ults.set(v.slot, 100);
    expect(v.until(4, () => v.room.state.calling.hero !== 0)).toBe(Infinity);
    v.room.brains.order(v.a, ORDER.ULTIMATE, v.slot, 1.57, 0);
    expect(v.until(6, () => v.room.state.calling.hero === hero)).toBeLessThan(6); expect(v.room.state.calling.slot).toBe(v.slot);
    // It takes hold, and it is spent.
    expect(v.until(4, () => v.room.state.ults[v.slot] === 0)).toBeLessThan(4);
  }));
  it.each(heroes.filter((h) => h !== HERO.NIX && h !== HERO.ROOK && h !== HERO.JUNO))('hero %i uses their ability when told to', (hero) => seeded(() => {
    const v = pair(hero, { foe: undefined }), has = charges(v.p);
    v.p.cool = 0; v.room.brains.order(v.a, ORDER.ABILITY, v.slot, 0.4, 0.05);
    expect(has).toBeGreaterThan(0); expect(v.until(9, () => charges(v.p) < MOVES[hero].q.charges)).toBeLessThan(9);
  }));
  it('Rook throws his hook at what you look at, and Juno sends Figs to her gunners', () => seeded(() => {
    const v = pair(HERO.ROOK, { foe: { far: 16, bearing: 1.57, heading: 0 } });
    v.room.brains.order(v.a, ORDER.ABILITY, v.slot, -1.57, 1.2); expect(v.said().at(-1)).toMatch(/Nothing there/);
    v.room.brains.order(v.a, ORDER.ABILITY, v.slot, 1.57, 0);
    expect(v.until(9, () => charges(v.p) < 3)).toBeLessThan(9);
    // Off the rope again and back at work by himself.
    expect(v.until(12, () => v.p.station !== STATION.ROPE && v.p.grounded)).toBeLessThan(12);
    const j = pair(HERO.JUNO); j.room.brains.order(j.a, ORDER.ABILITY, j.slot, 1.57, 0); expect(j.until(9, () => charges(j.p) < 1)).toBeLessThan(9);
  }));
  it('fill it as people do, say how far they are, and Bo owns that he has none', () => {
    const v = pair(HERO.EMBER); v.room.ables.ults.charge(v.slot, 40); expect(v.room.state.ults[v.slot]).toBeGreaterThanOrEqual(40);
    v.room.brains.order(v.a, ORDER.ULTIMATE, v.slot); expect(v.said().at(-1)).toMatch(/Hell's Choir\? Not yet\. 4\d/);
    v.room.brains.order(v.a, ORDER.ABILITY, v.r.player('bo').slot); expect(v.said().at(-1)).toMatch(/Only hands/);
    v.until(3, () => false); expect(v.room.state.calling.hero).toBe(0);
  });
  it('asked of all of them, one whose ultimate is full answers, and says why if it cannot be now', () => {
    const v = pair(HERO.JUNO, { foe: undefined }); v.room.ables.ults.set(v.slot, 100);
    v.room.brains.order(v.a, ORDER.ULTIMATE, -1); expect(v.said().at(-1)).toMatch(/No raider near enough/);
    const w = pair(HERO.TULLY); w.room.ables.ults.set(w.slot, 100); w.room.brains.order(w.a, ORDER.ULTIMATE, -1);
    expect(w.until(4, () => w.room.state.calling.hero === HERO.TULLY)).toBeLessThan(4); expect(w.p.frame).toBe(FRAME.SHIP);
  });
});
