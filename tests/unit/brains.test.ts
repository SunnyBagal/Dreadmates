import { describe, expect, it } from 'vitest';
import { ACT, BTN, COUNTER_AT, FRAME, HOARD_AT, HP, HELM, ITEM, LAIR, LOOT, ORDER, SHARK, STATION, TRADER, berthOf, landFloor, rng } from '@dreadmates/shared';
import { GOOD, many } from './brawl.ts';
import { lair } from './lair.ts';
import { TestRoom, idle } from './room.ts';

const seeded = (seed: number, work: () => void): void => { const real = Math.random; Math.random = rng(seed); try { work(); } finally { Math.random = real; } };
const at = (r: TestRoom, isle: Parameters<typeof berthOf>[0], more = {}): void => { const b = berthOf(isle, r.room.ship.beam); r.cheat('a', { at: [b.x, b.z, 0], anchor: 1, sail: 0, speed: 0, ...more }); };

describe('mates in trouble', () => {
  it('step out of a shark\'s way more often than not, and cut it', () => {
    let bites = 0, rushes = 0;
    for (let seed = 1; seed <= 8; seed++) seeded(seed, () => {
      const r = new TestRoom({ seed, mates: 1 }), { state, sharks, brains } = r.room; r.join('a'); r.step();
      const bo = state.players.get('bo');
      // Far from any ship, treading water.
      r.cheat('a', { at: [-500, 500, 0], anchor: 1, sail: 0, speed: 0 });
      Object.assign(bo, { frame: FRAME.WATER, x: 500, y: -0.8, z: 500, station: STATION.NONE });
      sharks.calm = true; sharks.come(bo, 30);
      let was = -1, hp = HP.full;
      for (let i = 0; i < 60 * 45; i++) {
        // Nobody hauls him out meanwhile.
        brains.minds[0].timer = 0; r.step(); const s = state.sharks[0];
        if (s.act === SHARK.RUSH && was !== SHARK.RUSH) rushes++;
        if (state.hp[4] < hp) bites++;
        hp = state.hp[4]; was = s.act;
      }
    });
    expect(rushes).toBeGreaterThan(6); expect(bites / rushes).toBeLessThan(0.5);
  });

  it('fight on the black island when told to, but cannot win it for a friend who only stands there, and leave nobody behind', () => {
    let harm = 0, won = 0;
    for (const seed of [1, 2, 3]) seeded(seed, () => {
      const r = new TestRoom({ seed, mates: 1 }), { state, brains } = r.room, a = r.join('a', { hero: 3, team: [1, 4] });
      at(r, LAIR, { land: [HOARD_AT.x - 12, HOARD_AT.z] }); r.step(); brains.order(a, ORDER.FIGHT, -1);
      let least = 9;
      for (let i = 0; i < 60 * 120; i++) { r.step(); let left = 0; for (const g of state.guards) left += g.act === ACT.DEAD ? 0 : g.hp; least = Math.min(least, left); }
      if (state.guards.every((g: any) => g.act === ACT.DEAD)) won++;
      harm += state.guards.length - least;
      // Called home, everyone who can comes.
      r.cheat('a', { place: [0, 2.2, 1] }); brains.order(a, ORDER.FOLLOW, -1); r.run(60);
      for (const p of state.players.values()) if (p.bot) expect(p.frame).toBe(FRAME.SHIP);
    });
    expect(harm / 3).toBeGreaterThan(0.5); expect(won).toBe(0);
  });

  it('beaten on the black island, fight on beside a friend who fights, and go back to the ship from one who only stands there', () => {
    const beaten = (fights: boolean): string[] => {
      const did = new Set<string>();
      seeded(3, () => {
        const r = new TestRoom({ seed: 3, mates: 1 }), { state, brains, guards } = r.room, a = r.join('a', { hero: 3, team: [1, 4] });
        at(r, LAIR, { land: [LAIR.x - 14, LAIR.z] }); r.step(); guards.rouse();
        const p = [...state.players.values()].find((o: any) => o.bot) as any;
        Object.assign(p, { frame: FRAME.LAND, station: 0, x: LAIR.x - 16, z: LAIR.z + 3 }); p.y = landFloor(p.x, p.z, 9, 9);
        for (let i = 0; i < 60 * 8; i++) {
          // Nobody dies of it, and the mate is never better.
          state.hp[a.slot] = HP.full; state.hp[p.slot] = 20;
          r.step({ a: idle({ item: ITEM.PISTOL, buttons: fights && i % 60 === 30 ? BTN.FIRE : 0 }) });
          if (i > 60) did.add(brains.mindOf(p.slot).job?.name ?? '');
        }
      });
      return [...did];
    };
    expect(beaten(true)).toContain('fight'); expect(beaten(true)).not.toContain('come aboard');
    expect(beaten(false)).toContain('come aboard'); expect(beaten(false)).not.toContain('fight');
  });

  it('take a good player clearly further on the black island than they get alone, and seldom win it', () => {
    const with3 = Array.from({ length: 20 }, (_, i) => lair(i + 1, 3, GOOD)), alone = many(1, 10);
    const mean = (a: number[]): number => a.reduce((x, y) => x + y, 0) / a.length, wins = with3.filter((o) => o.won).length;
    expect(alone.some((o) => o.won)).toBe(false);
    // Over 60 fights a crew brings the guardian 0.42 further down. Twenty with and ten without wander by 0.08 of that, so
    // this allows two such steps. It was 0.35 while the slower rifle left somebody alone with next to nothing done.
    expect(mean(with3.map((o) => o.least))).toBeLessThan(mean(alone.map((o) => o.health)) - 0.25);
    // About one in four, over many more fights than these. One fight says little, and ten not much more.
    expect(wins).toBeLessThan(9);
  });

  it('knocked down on the black island, get their breath back aboard before they go over again, whatever lies ashore', () => seeded(3, () => {
    const r = new TestRoom({ seed: 3, mates: 1 }), { state, guards } = r.room, a = r.join('a', { hero: 3 });
    at(r, LAIR, { land: [LAIR.x - 14, LAIR.z] }); r.step(); guards.rouse();
    const p = [...state.players.values()].find((o: any) => o.bot) as any;
    Object.assign(p, { frame: FRAME.LAND, station: 0, x: LAIR.x - 16, z: LAIR.z + 3 }); p.y = landFloor(p.x, p.z, 9, 9);
    r.room.brains.order(a, ORDER.FOLLOW, -1);
    r.room.hurt(p, HP.full); r.run(HP.down + 1); expect(p.frame).toBe(FRAME.SHIP);
    let left = -1;
    for (let i = 0; i < 60 * 40 && left < 0; i++) { state.hp[a.slot] = HP.full; r.step({ a: idle({ item: ITEM.PISTOL, buttons: i % 60 === 30 ? BTN.FIRE : 0 }) }); if (p.frame !== FRAME.SHIP) left = i / 60; }
    expect(left).toBeGreaterThan(4); expect(left).toBeLessThan(14);
  }));

  it('mind the body of a friend who has dropped off without spending or wandering', () => seeded(5, () => {
    const r = new TestRoom({ seed: 5, mates: 1 }), { state, brains, crew } = r.room, a = r.join('a'); r.join('b'); r.step();
    const b = r.player('b'); crew.drop('b'); brains.order(a, ORDER.LOOT, -1);
    r.run(60, { a: idle() });
    expect(b.bot).toBe(true); expect(b.frame).toBe(FRAME.SHIP); expect(state.hp[b.slot]).toBe(HP.full);
    crew.back('b'); r.step();
    expect(b.bot).toBe(false); expect(brains.minds.some((m: any) => m.p === b)).toBe(false);
  }));
});

it('Bo goes the whole round when told to loot: digs, carries, sails, sells, and never stands stuck', () => seeded(40, () => {
  const r = new TestRoom({ seed: 3, mates: 1 }), { state, brains } = r.room, a = r.join('a'); r.step(); brains.order(a, ORDER.LOOT, -1);
  let i = 0; for (; i < 60 * 480 && state.gold < 200; i++) r.step();
  expect(state.gold).toBeGreaterThan(200); expect(brains.minds[0].body.lost).toBeLessThan(4);
}));

it('Bo takes the wheel back from somebody who lets go of it and stays standing there, raider or no raider', () => seeded(5, () => {
  // As the browser tests run it, with his wits off, and as it is played.
  for (const mates of [0, 1]) {
    const r = new TestRoom({ seed: 5, mates }), { state } = r.room; r.join('a');
    r.cheat('a', { at: [0, 0, 0], anchor: 0, sail: 1, speed: 5, trim: 0.25, holdFire: true, foe: { far: 40, bearing: 1.5, heading: 0 } });
    // He has begun to fight her before the wheel is taken from him.
    r.run(1); r.cheat('a', { station: STATION.HELM }); r.run(5);
    const bo = state.players.get('bo'); expect(bo.station).toBeGreaterThanOrEqual(STATION.CANNON);
    r.cheat('a', { foe: { far: 40, bearing: -1.5, heading: 0 } }); r.run(4); expect(bo.station).toBeGreaterThanOrEqual(STATION.CANNON);
    r.step({ a: idle({ buttons: BTN.USE }) }); expect(r.player('a').station).toBe(STATION.NONE);
    // And keeps it long enough for anyone to see that he has.
    let held = 0, most = 0; for (let i = 0; i < 9 * 60; i++) { r.step(); held = bo.station === STATION.HELM ? held + 1 : 0; most = Math.max(most, held); }
    expect(most).toBeGreaterThan(120);
  }
}));

it('Bo never says he waits for orders while he has some, all the way into a berth', () => seeded(5, () => {
  const r = new TestRoom({ seed: 5 }), { state, bo, ship } = r.room, q = berthOf(TRADER, ship.beam); r.join('a'); r.run(1);
  r.cheat('a', { at: [q.x + 4, q.z + 42, Math.PI], speed: 5 }); r.run(0.4); bo.go(TRADER, false);
  let i = 0; for (; i < 45 * 60 && bo.told === 'go'; i++) { r.step(); if (bo.told === 'go') expect(state.mate).not.toBe(HELM.WAITING); }
  r.run(1); expect(i).toBeLessThan(40 * 60); expect(state.mate).toBe(HELM.WAITING);
}));

it('a mate does not boast of guardians he has only run away from, nor say he waits for orders in a raid', () => seeded(3, () => {
  const r = new TestRoom({ seed: 3, mates: 1 }), { state, brains } = r.room, a = r.join('a');
  at(r, LAIR, { land: [HOARD_AT.x - 12, HOARD_AT.z] }); r.step(); brains.order(a, ORDER.FIGHT, -1);
  for (let i = 0; i < 60 * 60; i++) { r.step(); const boast = r.sent.some((o) => o.type === 'say' && /them done/.test(o.m.text)); if (boast) { expect(state.guards.every((g: any) => g.act === ACT.DEAD)).toBe(true); break; } }
  const q = new TestRoom({ seed: 3, mates: 1 }); q.join('a'); q.cheat('a', { at: [0, 0, 0], anchor: 0, sail: 1, speed: 6, foe: { far: 60, bearing: 1.4, heading: 0 } }); q.run(1);
  for (let i = 0; i < 60 * 30 && q.room.state.foes[0].is === 1; i++) { q.step(); expect(q.room.state.mate).not.toBe(HELM.WAITING); }
}));

it('what the trader sold them a mate carries aboard, and does not stand at the counter trying to sell it back', () => seeded(3, () => {
  const r = new TestRoom({ seed: 3, mates: 1 }), { state, haul, brains } = r.room, a = r.join('a'), bo = state.players.get('bo');
  at(r, TRADER); r.step(); brains.order(a, ORDER.LOOT, -1);
  Object.assign(bo, { frame: FRAME.LAND, x: COUNTER_AT.x + 0.5, z: COUNTER_AT.z, y: landFloor(COUNTER_AT.x + 0.5, COUNTER_AT.z, 9, 9), station: STATION.NONE });
  expect(haul.hand(bo, LOOT.POWDER)).toBe(true);
  for (let i = 0; i < 60 * 40 && !(bo.load === 0); i++) r.step();
  const keg = state.loot.find((l: any) => l.kept);
  expect(keg.frame).toBe(FRAME.SHIP); expect(keg.by).toBe(0); expect(state.gold).toBe(0);
}));
