import { describe, expect, it } from 'vitest';
import { BLOWS_ON, BOON, BTN, FRAME, GUARD, HERO, LOOT, ORDER, PLAYER, STATION, PLIGHT, RAIDER, WORK, groundHeight, rng } from '@dreadmates/shared';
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
  it('Nix comes home over the rail on a spout', () => seeded(() => {
    const { r, m } = crew(HERO.NIX);
    Object.assign(m, { frame: FRAME.WATER, x: 24, z: 0, y: PLAYER.float, station: 0 });
    let climbed = false; for (let i = 0; i < 20 * 60 && !(m.frame === FRAME.SHIP && m.grounded); i++) { r.step(); climbed ||= m.station === STATION.CLIMB_HULL; }
    expect(r.sent.some((s) => s.type === 'able' && s.m.k === 'spout')).toBe(true);
    expect([m.frame, climbed]).toEqual([FRAME.SHIP, false]);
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
  it.each([1, -1])('Gale puts up her wall on the side a raider is about to fire from, %i, and not on a side already behind oak', (to) => seeded(() => {
    const { r, m } = crew(HERO.GALE), { state, battle } = r.room, f = battle.foes[0], wind = () => state.works.find((w: any) => w.kind === WORK.WIND);
    r.cheat('a', { holdFire: true, foe: { far: 45, bearing: to * Math.PI / 2, heading: 0 } });
    const hold = (load: number) => { Object.assign(f, { x: to * 45, z: 0, heading: 0, speed: 0 }); f.guns.fill(load); r.step(); };
    for (let i = 0; i < 120; i++) hold(6);
    expect(wind()).toBeUndefined();
    Object.assign(state.works[0], { kind: WORK.BULWARK, frame: FRAME.SHIP, yaw: to, slot: 0, n: 7, from: state.t, until: state.t + 2 });
    for (let i = 0; i < 60; i++) hold(1.5);
    expect(wind()).toBeUndefined();
    for (let i = 0; i < 180 && !wind(); i++) hold(1.5);
    expect([wind()?.n, wind()?.yaw, wind()?.slot]).toEqual([BLOWS_ON.WALL, to, m.slot]);
  }));
  it('Tully shuts the side that leaks most when she is going down', () => seeded(() => {
    const { r } = crew(HERO.TULLY), { state, battle, sim } = r.room, oak = () => state.works.find((w: any) => w.kind === WORK.BULWARK);
    battle.breach(1, -2); r.run(0.2); expect(oak()).toBeUndefined();
    battle.breach(-1, -1); battle.breach(-1, 1.5); sim.flood = 0.7; r.run(0.5); expect(oak()?.yaw).toBe(-1);
  }));
  it('Silk leaves a double when hurt below half, not before, and does not strike while unseen', () => seeded(() => {
    const { r, m } = crew(HERO.SILK), { state, brains, ship } = r.room, straw = () => state.works.some((w: any) => w.kind === WORK.STRAW);
    r.cheat('a', { holdFire: true, foe: { far: 30, bearing: Math.PI / 2, heading: 0 } }); brains.order(r.player('a'), ORDER.FIGHT, m.slot);
    Object.assign(m, { x: 1, z: 0, y: ship.deck, station: 0, frame: FRAME.SHIP });
    state.hp[m.slot] = 70; r.run(1); expect(straw()).toBe(false);
    let shots = 0, hidden = 0; const hands = brains.hands.bind(brains);
    brains.hands = (p: any, dt: number) => { const out = hands(p, dt); if (p === m && state.boons[m.slot] & BOON.UNSEEN) { hidden++; if (out[0].buttons & BTN.FIRE) shots++; } return out; };
    for (let i = 0; i < 8 * 60; i++) { if (i === 5) state.hp[m.slot] = 40; r.step(); if (i === 60) expect(straw()).toBe(true); }
    expect(hidden).toBeGreaterThan(200); expect(shots).toBe(0);
  }));
  it('Saffron sets her pot down by a friend who is hurt, who heals, and leaves it be for a scratch', () => seeded(() => {
    const { r, a, m } = crew(HERO.SAFFRON), { state, ship } = r.room, put = () => { Object.assign(a, { x: 0.4, z: 3, y: ship.deck, station: 0, frame: FRAME.SHIP }); }, pot = () => state.works.find((w: any) => w.kind === WORK.POT);
    Object.assign(m, { x: -0.6, z: 1, y: ship.deck, station: 0, frame: FRAME.SHIP }); put(); state.hp[a.slot] = 80; r.run(0.5); expect(pot()).toBeUndefined();
    Object.assign(m, { x: -0.6, z: 1, y: ship.deck, station: 0, frame: FRAME.SHIP }); state.hp[a.slot] = 40; r.run(1); expect(pot()?.slot).toBe(m.slot);
    put(); r.run(6); expect(state.hp[a.slot]).toBeGreaterThan(50);
  }));
  it('Juno throws her heart at a raider in reach who has a mate beside him, and hits, lying still or under way', () => seeded(() => {
    for (const speed of [0, 5]) {
      const { r, m } = crew(HERO.JUNO), { battle, ship } = r.room, f = battle.foes[0], s = r.room.sim, threw = () => r.sent.filter((o) => o.type === 'able' && o.m.k === 'heart').length;
      r.cheat('a', { holdFire: true, foe: { far: 60, bearing: Math.PI / 2, heading: 0 } });
      Object.assign(m, { x: 1, z: 0, y: ship.deck, station: 0, frame: FRAME.SHIP }); let off = -4;
      const hold = (x: number, seconds: number, until = () => false) => { for (let i = 0; i < seconds * 60 && !until(); i++) { off += speed / 60; Object.assign(f, { x: s.x + x, z: s.z + off, heading: 0, speed }); r.step(); } };
      hold(60, 1.5); expect(threw()).toBe(0);
      off = -6; hold(24, 4, () => r.sent.some((o) => o.type === 'able' && o.m.k === 'kiss'));
      expect(r.sent.find((o) => o.type === 'able' && o.m.k === 'kiss')?.m).toMatchObject({ slot: m.slot, on: 'flesh' });
    }
  }));
  it('Juno keeps it while there is only one man of hers left: he has nobody to turn on', () => seeded(() => {
    const { r, m } = crew(HERO.JUNO), f = r.room.battle.foes[0];
    r.cheat('a', { holdFire: true, foe: { far: 24, bearing: Math.PI / 2, heading: 0 } }); for (const i of [0, 1, 2]) f.crew.strike(i, 1e4);
    Object.assign(m, { x: 1, z: 0, y: r.room.ship.deck, station: 0, frame: FRAME.SHIP });
    for (let i = 0; i < 180; i++) { Object.assign(f, { x: 24, z: 0, heading: 0, speed: 0 }); r.step(); }
    expect(r.sent.some((o) => o.type === 'able' && o.m.k === 'heart')).toBe(false);
  }));
  it('Juno throws it at a guardian that is on a friend, and leaves a sleeping one alone', () => seeded(() => {
    const { r, a, m } = crew(HERO.JUNO), { state, guards } = r.room, two = [...state.guards].filter((o: any) => o.kind === GUARD.SKULLBACK) as any[], g = two[0], fallen = () => two.some((o) => o.plight & PLIGHT.CHARMED), threw = () => r.sent.some((o) => o.type === 'able' && o.m.k === 'heart');
    const put = (p: any, off: number) => Object.assign(p, { frame: FRAME.LAND, x: g.x + off, z: g.z, y: groundHeight(g.x + off, g.z), station: 0, grounded: true, vx: 0, vy: 0, vz: 0 });
    for (let i = 0; i < 30; i++) { put(a, 3); put(m, 9); guards.revive(); r.step(); }
    expect(threw()).toBe(false);
    guards.rouse();
    for (let i = 0; i < 5 * 60 && !fallen(); i++) { put(a, 3); put(m, 9); state.hp[a.slot] = state.hp[m.slot] = 100; r.step(); }
    expect([threw(), fallen()]).toEqual([true, true]);
  }));
  describe('Ember lobs a keg on to a raider', () => {
    const fight = (more: (v: ReturnType<typeof crew>) => void = () => {}) => {
      const v = crew(HERO.EMBER), { r } = v, { state, battle } = r.room, f = battle.foes[0], stuck: number[] = [];
      Object.assign(v.m, { x: 1, z: 0, y: r.room.ship.deck, station: 0, frame: FRAME.SHIP });
      r.cheat('a', { holdFire: true, foe: { far: 32, bearing: Math.PI / 2, heading: 0 } });
      const hold = () => Object.assign(f, { x: 32, z: 0, heading: 0, speed: 0, flood: 0 });
      hold(); more(v);
      return { ...v, f, stuck, play(seconds: number, each: () => void = () => {}) { for (let i = 0; i < seconds * 60; i++) { hold(); each(); r.step(); const w = state.works.find((o: any) => o.kind === WORK.KEG); if (w && !stuck.includes(w.frame)) stuck.push(w.frame); } } };
    };
    const threw = (r: TestRoom) => r.sent.filter((s) => s.type === 'able' && s.m.k === 'lob').length;
    it('and it lands on her deck and hurts none of ours', () => seeded(() => {
      const v = fight(); v.play(12);
      expect(threw(v.r)).toBe(1); expect(v.stuck[0]).toBe(v.f.frame);
      expect(v.r.sent.some((s) => s.type === 'blast')).toBe(true);
      for (const p of v.r.room.state.players.values()) expect(v.r.room.state.hp[(p as any).slot]).toBe(100);
    }));
    it('but not with a friend on her deck, nor with one in the water beside her', () => seeded(() => {
      const v = fight(); v.play(4, () => Object.assign(v.a, { frame: v.f.frame, x: 0, z: 0, y: RAIDER.deck, station: 0 })); expect(threw(v.r)).toBe(0);
      const w = fight(); w.play(4, () => Object.assign(w.a, { frame: FRAME.WATER, x: 25, z: 1, y: PLAYER.float, station: 0 })); expect(threw(w.r)).toBe(0);
    }));
  });
  it('Smoke throws his bomb on to the deck of a raider near by, under way or not, and at none too far off', () => seeded(() => {
    for (const [us, her, far] of [[0, 0, 20], [6, 8, 20], [0, 0, 60]]) {
      const { r, m } = crew(HERO.SMOKE), f = r.room.battle.foes[0], s = r.room.sim;
      r.cheat('a', { anchor: 0, sail: 1, speed: us, holdFire: true, foe: { far, bearing: Math.PI / 2, heading: 0 } });
      Object.assign(m, { x: 1, z: 0, y: r.room.ship.deck, station: 0, frame: FRAME.SHIP });
      const burst = () => r.sent.some((o) => o.type === 'able' && o.m.k === 'burst'); let off = -4;
      for (let i = 0; i < 6 * 60 && !burst(); i++) { off += (her - us) / 60; Object.assign(f, { x: s.x + far, z: s.z + off, heading: 0, speed: her }); Object.assign(s, { heading: 0, speed: us }); r.step(); }
      expect(burst()).toBe(far < 27);
      if (far < 27) expect(r.room.state.works.find((w: any) => w.kind === WORK.BOMB)?.frame).toBe(f.frame);
    }
  }));
  it.each([HERO.ROOK, HERO.TULLY, HERO.EMBER, HERO.GALE, HERO.SILK, HERO.SAFFRON, HERO.JUNO, HERO.NIX, HERO.MARLOW, HERO.SMOKE])('hero %i does not press it in a quiet hour with nothing to use it on', (hero) => seeded(() => {
    const { r, m } = crew(hero); r.run(20); expect(m.cool).toBe(0); expect(r.sent.some((s) => s.type === 'hook')).toBe(false);
  }));
});
