import { describe, expect, test } from 'vitest';
import { BRIG, CUTTER, FRAME, HERO, HOOK, LOAD, MAX_CREW, NAME_LONG, STATION, cleanName, holdHalfWidth } from '@dreadmates/shared';
import { mateKey } from '../../server/src/crew.ts';
import { TestRoom, idle } from './room.ts';

const { ROOK, EMBER, NIX, TULLY, GALE, SILK, SAFFRON, JUNO } = HERO;
/** Everybody but Bo, who comes with the ship. */
const crew = (r: TestRoom): any[] => [...r.room.state.players.values()].filter((p: any) => p.slot < MAX_CREW);
const aboard = (r: TestRoom) => crew(r).map((p: any) => [p.hero, p.bot]).sort((a, b) => a[0] - b[0]);
const slots = (r: TestRoom) => crew(r).map((p: any) => p.slot).sort();

describe('heroes', () => {
  test('one of each: you get whom you ask for, or somebody still free', () => {
    const r = new TestRoom();
    expect(r.join('a', { hero: NIX, name: 'Sunny' })).toMatchObject({ hero: NIX, name: 'Sunny', bot: false, slot: 0 });
    expect(r.join('b', { hero: NIX }).hero).toBe(ROOK);
    expect(r.player('b').name).toBe('Rook');
    r.room.crew.pick('b', NIX);
    expect(r.player('b').hero).toBe(ROOK);
    r.room.crew.pick('b', TULLY);
    // Nameless, they go by their hero.
    expect(r.player('b')).toMatchObject({ hero: TULLY, name: 'Tully' });
    r.room.crew.pick('a', EMBER);
    expect(r.player('a')).toMatchObject({ hero: EMBER, name: 'Sunny' });
  });
  test('nonsense changes nothing', () => {
    const r = new TestRoom(), p = r.join('a', { hero: { a: 1 }, name: 7, team: 'all' });
    for (const v of [0, 11, -1, NaN, null, undefined, 'x', {}, [], Infinity]) { r.room.crew.pick('a', v); r.room.crew.hire('a', [v]); r.room.crew.handOver('a', v); }
    expect(p).toMatchObject({ hero: ROOK, name: 'Rook', bot: false });
    expect(aboard(r)).toEqual([[ROOK, false]]);
  });
  test('a name is one short line', () => {
    expect(cleanName('  Big\n\tBad   Bob\u0000\u202e ')).toBe('BigBad Bob');
    expect([...cleanName('x'.repeat(5000))]).toHaveLength(NAME_LONG);
    expect(cleanName('<b>Åsa 船長</b>')).toBe('<b>Åsa 船長</b>');
    expect(cleanName('👻'.repeat(30))).toBe('👻'.repeat(NAME_LONG));
  });
});

describe('mates', () => {
  test('fill the places the captain gives them, and make way for a friend', () => {
    const r = new TestRoom();
    r.join('a', { hero: ROOK, team: [EMBER, NIX, TULLY] });
    expect(aboard(r)).toEqual([[ROOK, false], [EMBER, true], [NIX, true], [TULLY, true]]);
    expect(slots(r)).toEqual([0, 1, 2, 3]);
    expect(r.player(mateKey(NIX)).name).toBe('Nix');
    r.join('b', { hero: NIX });
    expect(aboard(r)).toEqual([[ROOK, false], [EMBER, true], [NIX, false], [TULLY, true]]);
    expect(slots(r)).toEqual([0, 1, 2, 3]);
    // They change their mind, and the mate they were standing in for comes back.
    r.room.crew.pick('b', TULLY);
    expect(aboard(r)).toEqual([[ROOK, false], [EMBER, true], [NIX, true], [TULLY, false]]);
    r.leave('b');
    expect(aboard(r)).toEqual([[ROOK, false], [EMBER, true], [NIX, true], [TULLY, true]]);
  });
  test('any of the ten can be hired, but never more than there are places, and the first asked for come first', () => {
    const r = new TestRoom();
    r.join('a', { hero: SILK, team: [JUNO, SAFFRON, ROOK, GALE] });
    expect(aboard(r)).toEqual([[ROOK, true], [SILK, false], [SAFFRON, true], [JUNO, true]]);
    // One goes, and whoever was waiting comes.
    r.room.crew.hire('a', [JUNO, ROOK, GALE]);
    expect(aboard(r)).toEqual([[ROOK, true], [GALE, true], [SILK, false], [JUNO, true]]);
    expect(slots(r)).toEqual([0, 1, 2, 3]);
  });
  test('a friend who comes aboard a full ship as somebody else sends the last mate home, who is back when they go', () => {
    const r = new TestRoom();
    r.join('a', { hero: ROOK, team: [EMBER, SAFFRON, GALE] });
    r.join('b', { hero: JUNO });
    expect(aboard(r)).toEqual([[ROOK, false], [EMBER, true], [SAFFRON, true], [JUNO, false]]);
    r.join('c', { hero: NIX }); r.join('d', { hero: TULLY });
    expect(aboard(r)).toEqual([[ROOK, false], [NIX, false], [TULLY, false], [JUNO, false]]);
    expect(slots(r)).toEqual([0, 1, 2, 3]);
    r.leave('b');
    expect(aboard(r)).toEqual([[ROOK, false], [EMBER, true], [NIX, false], [TULLY, false]]);
    expect(slots(r)).toEqual([0, 1, 2, 3]);
  });
  test('a friend may change to any hero with the ship full, and nobody is put off for it who need not be', () => {
    const r = new TestRoom();
    r.join('a', { hero: ROOK, team: [EMBER, SAFFRON, GALE] });
    r.room.crew.pick('a', SILK);
    expect(aboard(r)).toEqual([[EMBER, true], [GALE, true], [SILK, false], [SAFFRON, true]]);
    r.room.crew.pick('a', GALE);
    expect(aboard(r)).toEqual([[EMBER, true], [GALE, false], [SAFFRON, true]]);
  });
  test('only the captain hires them, and what a mate carried stays behind when they go', () => {
    const r = new TestRoom();
    r.join('a', { hero: ROOK, team: [NIX] }); r.join('b', { hero: EMBER });
    r.room.crew.hire('b', [NIX, TULLY]);
    expect(aboard(r)).toHaveLength(3);
    const nix = r.player(mateKey(NIX));
    r.room.haul.give(nix, LOAD.BARREL);
    r.room.crew.hire('a', []);
    expect(aboard(r)).toEqual([[ROOK, false], [EMBER, false]]);
    expect(r.room.state.loot.some((l: any) => l.kind === LOAD.BARREL && l.by === 0)).toBe(true);
  });
  test('go through the ordinary rules, with whatever hands they are given', () => {
    const r = new TestRoom();
    r.join('a', { team: [NIX] });
    const nix = r.player(mateKey(NIX)), z = nix.z;
    r.room.brains.hands = () => [idle({ mz: 1 })];
    r.run(0.5);
    expect(nix.z).toBeGreaterThan(z + 1);
  });
});

describe('the captain', () => {
  test('is first aboard, hands over to a friend and never to a mate, and is replaced on leaving', () => {
    const r = new TestRoom(), st = r.room.state;
    r.join('a', { hero: ROOK, team: [TULLY] }); r.join('b'); r.join('c');
    expect(st.captain).toBe(1);
    r.room.crew.handOver('b', r.player('b').slot);
    r.room.crew.handOver('a', r.player(mateKey(TULLY)).slot);
    expect(st.captain).toBe(1);
    r.room.crew.handOver('a', r.player('c').slot);
    expect(st.captain).toBe(r.player('c').slot + 1);
    r.leave('c');
    expect(st.captain).toBe(1);
    r.leave('a');
    expect(st.captain).toBe(r.player('b').slot + 1);
  });
  test('changes the ship where she lies tied up, and everybody and everything goes along', () => {
    const r = new TestRoom(), p = r.join('a', { team: [NIX] }), st = r.room.state;
    r.cheat('a', { stow: [LOAD.BARREL, LOAD.COFFER] });
    r.room.refit(2);
    r.run(1);
    expect(st.level).toBe(2);
    expect(p).toMatchObject({ frame: FRAME.SHIP, grounded: true });
    expect(p.y).toBeCloseTo(BRIG.deck, 2);
    // Stowed as the mates would: each on the floor of the new ship's hold, or on her deck, and in a place of its own.
    const cargo = st.loot.filter((l: any) => l.kind && l.frame === FRAME.SHIP);
    expect(cargo).toHaveLength(2);
    for (const l of cargo) expect(Math.min(Math.abs(l.y - BRIG.deck), Math.abs(l.y - BRIG.hold.floor))).toBeLessThan(0.005);
    expect(Math.hypot(cargo[0].x - cargo[1].x, cargo[0].z - cargo[1].z)).toBeGreaterThan(0.6);
    // Another room still has its own.
    expect(new TestRoom().room.state.level).toBe(1);
  });
  test('is no way to have her mended for nothing: her hurts and her water come along, there and back', () => {
    const r = new TestRoom(), st = r.room.state; r.join('a');
    r.cheat('a', { breach: 3 }); r.cheat('a', { hull: 0.4, flood: 0.3 });
    const open = () => st.holes.filter((h: any) => h.open), planks = st.planks;
    for (const def of [BRIG, CUTTER]) {
      r.room.refit(def.level);
      expect(st.level).toBe(def.level);
      expect(st.hull).toBeCloseTo(0.4, 5); expect(st.ship.flood).toBeCloseTo(0.3, 2); expect(open().length).toBe(3); expect(st.planks).toBe(planks);
      // Each hole is in this ship's own side, where somebody in her hold can reach it.
      for (const h of open()) {
        expect(h.z).toBeGreaterThan(def.hold.z0); expect(h.z).toBeLessThan(def.hold.z1);
        expect(Math.abs(h.x)).toBeCloseTo(holdHalfWidth(def, h.z, h.y) - 0.02, 3);
      }
    }
    // Only one fresh from the builder's is sound.
    r.room.refit(2, true);
    expect(st.hull).toBe(1); expect(open().length).toBe(0); expect(st.ship.flood).toBe(0);
  });
});

describe('dropping off', () => {
  test('a mate minds your body, nobody takes your hero, and you come back to it as captain', () => {
    const r = new TestRoom(), st = r.room.state, a = r.join('a', { hero: NIX, name: 'Sunny' });
    r.join('b', { hero: ROOK });
    r.cheat('a', { land: [r.room.sim.x, r.room.sim.z], hurt: 30 });
    r.drop('a');
    expect(a.bot).toBe(true);
    expect(st.captain).toBe(2);
    expect(r.join('c', { hero: NIX }).hero).not.toBe(NIX);
    r.room.crew.pick('b', NIX);
    expect(r.player('b').hero).toBe(ROOK);
    r.run(5);
    r.back('a');
    expect(r.player('a')).toBe(a);
    expect(a).toMatchObject({ hero: NIX, name: 'Sunny', bot: false, slot: 0 });
    expect(st.hp[0]).toBe(70);
    expect(st.captain).toBe(1);
  });
  test('the time runs out: the place is free again', () => {
    const r = new TestRoom();
    r.join('a', { hero: NIX }); r.join('b');
    r.drop('a'); r.leave('a');
    expect(r.join('c', { hero: NIX })).toMatchObject({ hero: NIX, slot: 0 });
    expect(r.room.state.captain).toBe(r.player('b').slot + 1);
  });
  test('with nobody left the voyage waits, just as it was', () => {
    const r = new TestRoom();
    r.join('a', { team: [TULLY] });
    r.run(1);
    r.drop('a');
    const t = r.room.state.t;
    r.run(3);
    expect(r.room.state.t).toBe(t);
    r.back('a');
    r.run(1);
    expect(r.room.state.t).toBeCloseTo(t + 1, 5);
    expect(r.room.state.captain).toBe(1);
    r.leave('a');
    expect(crew(r)).toEqual([]);
  });
});

test('when she sinks, everybody wakes on the next ship as who they were', () => {
  const r = new TestRoom(), st = r.room.state;
  r.join('a', { hero: ROOK, name: 'Anne', team: [TULLY] }); r.join('b', { hero: NIX }); r.join('c', { hero: EMBER });
  r.drop('b');
  // Rook goes down swinging from the yard.
  const a = r.player('a'), d = r.room.ship;
  Object.assign(a, { station: STATION.ROPE, hook: HOOK.SWING, ax: 4, ay: d.sail.yard, az: d.mast.z, rope: 4 });
  const who = () => [...st.players].map(([id, p]: [string, any]) => [id, p.slot, p.hero, p.name, p.bot, p.frame]), was = who(), captain = st.captain;
  r.cheat('a', { flood: 1.9 });
  for (let i = 0; i < 60 * 60 && !r.sent.some((m) => m.m?.id === 'new-ship'); i++) r.step();
  expect(st.ship.flood).toBeLessThan(0.1);
  expect(who()).toEqual(was);
  expect(st.captain).toBe(captain);
  expect(a.station).toBe(STATION.NONE);
  r.back('b');
  expect(r.player('b')).toMatchObject({ hero: NIX, slot: was.find((w) => w[0] === 'b')![1], bot: false });
  // And nothing of the old rope is left to pull on.
  r.run(2);
  expect(a.station).toBe(STATION.NONE);
  expect(a.grounded).toBe(true);
});
