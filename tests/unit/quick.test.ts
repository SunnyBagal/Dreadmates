import { describe, expect, it } from 'vitest';
import { FRAME, HERO, LOOT, ORDER, PLAYER, WORK, rng } from '@dreadmates/shared';
import { TestRoom } from './room.ts';

const seeded = (work: () => void): void => { const real = Math.random; Math.random = rng(7); try { work(); } finally { Math.random = real; } };
/** A person who stands still, and one hired mate beside Bo. */
const crew = (hero: number) => { const r = new TestRoom({ seed: 3, mates: 1 }), a = r.join('a', { hero: hero === HERO.TULLY ? HERO.NIX : HERO.TULLY, team: [hero] }), m = [...r.room.state.players.values()].find((p: any) => p.bot && p.hero === hero) as any; r.cheat('a', { at: [0, 0, 0], anchor: 1, sail: 0, speed: 0 }); r.step(); return { r, a, m }; };

describe('a mate has a Q of their own', () => {
  it('Rook hooks in a barrel the boathook cannot reach, and stows it', () => seeded(() => {
    const { r, a, m } = crew(HERO.ROOK), { state, haul, brains } = r.room;
    haul.float(LOOT.BARREL, 21, 4); const at = state.loot.findIndex((l: any) => l.kind === LOOT.BARREL && l.frame === FRAME.WATER && !l.deep), l = state.loot[at];
    brains.order(a, ORDER.LOOT, m.slot);
    let wet = false, held = false;
    for (let i = 0; i < 40 * 60 && !(held && !l.by); i++) { r.step(); wet ||= m.frame === FRAME.WATER; held ||= l.by === m.slot + 1; }
    expect(r.sent.some((s) => s.type === 'hook' && s.m.slot === m.slot && s.m.item === at)).toBe(true);
    expect([held, wet, l.frame]).toEqual([true, false, FRAME.SHIP]);
  }));
  it('Rook hauls in somebody who is helpless in the water', () => seeded(() => {
    const { r, a, m } = crew(HERO.ROOK);
    Object.assign(a, { frame: FRAME.WATER, x: 22, z: 3, y: PLAYER.float, station: 0 });
    let i = 0; for (; i < 40 * 60 && a.frame === FRAME.WATER; i++) r.step();
    expect(r.sent.some((s) => s.type === 'hook' && s.m.slot === m.slot && s.m.mate === a.slot)).toBe(true);
    expect(a.frame).toBe(FRAME.SHIP);
  }));
  it('Nix makes a long swim home in a burst', () => seeded(() => {
    const { r, m } = crew(HERO.NIX);
    Object.assign(m, { frame: FRAME.WATER, x: 48, z: 0, y: PLAYER.float, station: 0 });
    let burst = false; for (let i = 0; i < 40 * 60 && m.frame === FRAME.WATER; i++) { r.step(); burst ||= m.knack > 0; }
    expect([burst, m.frame]).toEqual([true, FRAME.SHIP]);
  }));
  it.each([1, -1])('Tully shuts the side her guns bear on, %i, just before she fires, and not when they do not', (to) => seeded(() => {
    const { r, m } = crew(HERO.TULLY), { state, battle } = r.room, f = battle.foes[0], oak = () => state.works.find((w: any) => w.kind === WORK.BULWARK);
    r.cheat('a', { holdFire: true, foe: { far: 45, bearing: to * Math.PI / 2, heading: 0 } });
    const hold = (heading: number, load: number) => { Object.assign(f, { x: to * 45, z: 0, heading, speed: 0 }); f.guns.fill(load); r.step(); };
    // Bows on to us, or with every gun still to load, there is nothing to stop.
    for (let i = 0; i < 180; i++) hold(-to * Math.PI / 2, 0);
    for (let i = 0; i < 180; i++) hold(0, 6);
    expect(oak()).toBeUndefined();
    for (let i = 0; i < 60 && !oak(); i++) hold(0, 1.5);
    expect([oak()?.yaw, oak()?.slot]).toEqual([to, m.slot]);
  }));
  it('Tully shuts the side that leaks most when she is going down', () => seeded(() => {
    const { r } = crew(HERO.TULLY), { state, battle, sim } = r.room, oak = () => state.works.find((w: any) => w.kind === WORK.BULWARK);
    battle.breach(1, -2); r.run(0.2); expect(oak()).toBeUndefined();
    battle.breach(-1, -1); battle.breach(-1, 1.5); sim.flood = 0.7; r.run(0.5); expect(oak()?.yaw).toBe(-1);
  }));
  it.each([HERO.ROOK, HERO.TULLY])('hero %i does not press it in a quiet hour with nothing to use it on', (hero) => seeded(() => {
    const { r, m } = crew(hero); r.run(20); expect(m.cool).toBe(0); expect(r.sent.some((s) => s.type === 'hook')).toBe(false);
  }));
});
