import { describe, expect, it } from 'vitest';
import { FRAME, HELM, ORDER, RING, STATION, TRADER, berthOf, orderName, wise, type Plight } from '@dreadmates/shared';
import { TestRoom } from './room.ts';

/** At sea with nothing about, a player who does nothing, and Bo told what to do. */
function sea(cheat: object = {}) {
  const r = new TestRoom({ seed: 3, mates: 1 }), room = r.room;
  r.join('a');
  r.cheat('a', { at: [0, 0, 1], anchor: 0, sail: 0, speed: 0, ...cheat });
  r.step();
  const tell = (order: number, who = -1) => room.brains.order(r.player('a'), order, who);
  const until = (seconds: number, done: () => boolean) => { for (let i = 0; i < seconds * 60; i++) { r.step(); if (done()) return i / 60; } return Infinity; };
  const said = () => r.sent.filter((s) => s.type === 'say').map((s) => s.m.text as string);
  return { r, room, bo: r.player('bo'), a: r.player('a'), tell, until, said };
}
describe('Orders to the mates', () => {
  it('bails when told to, and says so', () => {
    const v = sea({ flood: 0.6 });
    v.tell(ORDER.BAIL);
    expect(v.until(60, () => v.room.sim.flood < 0.03)).toBeLessThan(40);
    expect(v.r.sent.some((s) => s.type === 'bail')).toBe(true);
    expect(v.said().some((t) => /ail|Bucket/.test(t))).toBe(true);
    // Dry: the bucket goes back, and so does he.
    expect(v.until(25, () => v.bo.load === 0)).toBeLessThan(25);
  });
  it('patches every hole', () => {
    const v = sea({ breach: 3 });
    v.tell(ORDER.MEND);
    expect(v.until(60, () => v.room.battle.openHoles === 0)).toBeLessThan(35);
  });
  it('stands to a gun with nobody in sight', () => {
    const v = sea();
    v.tell(ORDER.GUNS);
    expect(v.until(15, () => v.bo.station >= STATION.CANNON && v.bo.station < STATION.CLIMB_PORT)).toBeLessThan(15);
  });
  it('follows nobody about the deck, told or not, and holds where told', () => {
    const v = sea();
    Object.assign(v.a, { x: 0, y: v.room.ship.deck, z: 3.4, station: 0 });
    v.tell(ORDER.FOLLOW);
    v.until(12, () => false);
    expect(Math.hypot(v.bo.x - v.a.x, v.bo.z - v.a.z)).toBeGreaterThan(5);
    v.tell(ORDER.HOLD);
    const { x, z } = v.bo;
    Object.assign(v.a, { x: 0, z: -2.6 });
    v.until(12, () => false);
    expect(Math.hypot(v.bo.x - x, v.bo.z - z)).toBeLessThan(1.5);
  });
  it('brings the ship to someone in the water and gets them aboard, though they do nothing', () => {
    const v = sea({ sail: 1, speed: 6 });
    v.r.cheat('a', { swim: 1 });
    expect(v.a.frame).toBe(FRAME.WATER);
    v.tell(ORDER.FETCH);
    expect(v.until(100, () => v.a.frame === FRAME.SHIP)).toBeLessThan(90);
  });
  it('saves the ship: patches and bails until she is dry and tight, with one word', () => {
    const v = sea({ breach: 3, flood: 0.5 });
    v.tell(ORDER.SAVE); v.r.step();
    expect(v.room.state.told[v.bo.slot]).toBe(ORDER.SAVE);
    expect(v.until(120, () => v.room.battle.openHoles === 0 && v.room.sim.flood < 0.03)).toBeLessThan(110);
    // All the while it stood as that one order, and then it was done with.
    expect(v.until(60, () => v.room.state.told[v.bo.slot] === ORDER.NONE)).toBeLessThan(60);
    const n = v.said().length; v.tell(ORDER.SAVE); v.until(1, () => false); expect(v.said().slice(n).join()).toMatch(/already/);
  });
  it('tells everyone what each mate is about', () => {
    const v = sea({ flood: 0.6 }); v.tell(ORDER.BAIL);
    expect(v.until(20, () => v.room.state.doing[v.bo.slot] === HELM.BAILING)).toBeLessThan(20);
  });
  it('takes orders for one mate only, and nonsense from nobody', () => {
    const v = sea();
    v.tell(ORDER.HOLD, 2);
    expect(v.room.brains.minds[0].order).toBe(ORDER.NONE);
    v.tell(77); v.tell(-1);
    expect(v.room.brains.minds[0].order).toBe(ORDER.NONE);
  });
});

/** Bo and three heroes, and a player who does as he is put. */
function crew(cheat: object = {}, seed = 3) {
  const r = new TestRoom({ seed, mates: 1 }), room = r.room, a = r.join('a', { hero: 3, team: [1, 2, 4] });
  r.cheat('a', { at: [0, 0, 1], anchor: 0, sail: 1, speed: 6, ...cheat }); r.step();
  const bots = () => [...room.state.players.values()].filter((p: any) => p.bot) as any[], job = (p: any): string => room.brains.mindOf(p.slot).job?.name ?? '';
  const tell = (order: number, who = -1) => room.brains.order(a, order, who);
  const until = (seconds: number, done: () => boolean, each: () => void = () => {}) => { for (let i = 0; i < seconds * 60; i++) { r.step(); each(); if (done()) return i / 60; } return Infinity; };
  const steers = (): any => bots().find((p) => p.station === STATION.HELM);
  return { r, room, a, bots, job, tell, until, steers, bo: r.player('bo'), said: () => r.sent.filter((s) => s.type === 'say').map((s) => s.m.text as string) };
}
describe('A crew with some sense', () => {
  it('told to follow somebody who is ashore while she is out at sea, bring her in and anchor her, and only then go to them', () => {
    const b = berthOf(TRADER, 3), v = crew({ at: [b.x - 40, b.z - 260, 0.6], speed: 7, land: [TRADER.x, TRADER.z] });
    v.tell(ORDER.FOLLOW);
    let swam = 0, alone = 0;
    const took = v.until(150, () => v.bots().every((p) => p.frame === FRAME.LAND), () => { if (v.room.sim.anchor < 0.6) { for (const p of v.bots()) if (p.frame === FRAME.WATER) swam++; if (!v.bots().some((p) => p.frame === FRAME.SHIP)) alone++; } });
    expect(took).toBeLessThan(150); expect(swam).toBe(0); expect(alone).toBe(0);
    expect(v.room.sim.anchor).toBe(1); expect(v.said().some((s) => /ringing her round|Coming in/.test(s))).toBe(true);
  });
  it('told to follow on deck, go about their work, with Bo at the wheel, though he is told by name', () => {
    const v = crew(); Object.assign(v.a, { x: 0, y: v.room.ship.deck, z: 3.4, station: 0 });
    v.tell(ORDER.FOLLOW); let along = 0; const look = () => { if (v.bots().some((p) => v.job(p) === 'go along')) along++; };
    v.until(12, () => false, look); expect(v.steers()?.slot).toBe(v.bo.slot);
    v.tell(ORDER.FOLLOW, v.bo.slot); v.until(8, () => false, look);
    expect(along).toBe(0); expect(v.bo.station).toBe(STATION.HELM);
    v.room.order(v.a, 0.5);
    expect(v.until(12, () => v.bo.station === STATION.HELM)).toBeLessThan(12); expect(v.room.bo.told).toBe('sail');
  });
  it('with only Bo aboard, follow me leaves him at the wheel, and T is obeyed', () => {
    const v = sea({ sail: 1, speed: 6 }); Object.assign(v.a, { x: 0, y: v.room.ship.deck, z: 3.4, station: 0 });
    v.tell(ORDER.FOLLOW); v.until(8, () => false); expect(v.bo.station).toBe(STATION.HELM);
    v.room.order(v.a, 1); expect(v.until(10, () => v.bo.station === STATION.HELM)).toBeLessThan(10);
  });
  it('told to follow on deck, still man the guns and patch when a raider comes', () => {
    const v = crew({ breach: 3, holdFire: true, foe: { far: 70, bearing: 1.5, heading: 0 } }); Object.assign(v.a, { x: 0, y: v.room.ship.deck, z: 3.4, station: 0 });
    v.tell(ORDER.FOLLOW); let guns = 0, patch = 0, wheel = 0;
    v.until(20, () => false, () => { guns = Math.max(guns, v.bots().filter((p) => p.station >= STATION.CANNON).length); patch = Math.max(patch, v.bots().filter((p) => v.job(p) === 'patch').length); if (v.steers()) wheel++; });
    expect(guns).toBeGreaterThan(0); expect(patch).toBe(1); expect(wheel / 60).toBeGreaterThan(12);
  });
  it('told to mend, send two in peace and one in a fight, while the others see to the guns', () => {
    const most = (cheat: object) => {
      const v = crew({ breach: 5, ...cheat }); v.tell(ORDER.MEND); let n = 0, guns = 0;
      v.until(14, () => false, () => { n = Math.max(n, v.bots().filter((p) => v.job(p) === 'patch').length); guns = Math.max(guns, v.bots().filter((p) => v.job(p) === 'man a gun').length); });
      return { n, guns, left: v.room.battle.openHoles };
    };
    const peace = most({}), fight = most({ holdFire: true, foe: { far: 60, bearing: 1.5, heading: 0 } });
    expect(peace.n).toBe(2); expect(fight.n).toBe(1); expect(fight.guns).toBeGreaterThan(0); expect(peace.left).toBeLessThan(5);
  });
  it('told to save her, one patches while another bails', () => {
    const v = crew({ breach: 3, flood: 0.5 }); v.tell(ORDER.SAVE); let both = 0;
    v.until(20, () => false, () => { const jobs = v.bots().map((p) => v.job(p)); if (jobs.includes('patch') && jobs.includes('bail')) both++; });
    expect(both / 60).toBeGreaterThan(5);
  });
  it('told to mend before a raider came, spare the second for the guns when she does', () => {
    const v = crew({ breach: 4 }); v.tell(ORDER.MEND); const at = () => v.bots().filter((p) => v.job(p) === 'patch').length;
    expect(v.until(4, () => at() === 2)).toBeLessThan(4);
    v.r.cheat('a', { holdFire: true, foe: { far: 60, bearing: 1.5, heading: 0 } }); v.until(1, () => false); let most = 0;
    v.until(6, () => false, () => { if (v.room.brains.doom > 30) most = Math.max(most, at()); }); expect(most).toBe(1);
  });
  it('nobody told anything, do not all go below for a few holes either', () => {
    const v = crew({ breach: 5 }); let n = 0;
    expect(v.until(60, () => v.room.battle.openHoles === 0, () => { n = Math.max(n, v.bots().filter((p) => v.job(p) === 'patch').length); })).toBeLessThan(60); expect(n).toBe(2);
  });
});

describe('the one order a tap gives', () => {
  const calm: Plight = { overboard: false, ashore: false, boarding: false, foe: Infinity, weak: false, holes: 0, flood: 0, loot: false, told: ORDER.NONE };
  it.each([
    ['nothing about', {}, ORDER.NONE], ['nothing about, with an order standing', { told: ORDER.FOLLOW }, ORDER.FREE],
    ['a raider', { foe: 120 }, ORDER.GUNS], ['a raider and a hole or two', { foe: 60, holes: 2, flood: 0.2 }, ORDER.GUNS], ['a raider while we go down', { foe: 60, holes: 4, flood: 0.6 }, ORDER.SAVE],
    ['a beaten raider close by', { foe: 25, weak: true }, ORDER.FIGHT], ['a beaten raider far off', { foe: 140, weak: true }, ORDER.GUNS], ['one far out of range', { foe: 400 }, ORDER.NONE],
    ['us on her deck', { foe: 5, boarding: true }, ORDER.FIGHT], ['holes in peace', { holes: 1 }, ORDER.SAVE], ['water in the hold', { flood: 0.2, loot: true }, ORDER.SAVE], ['barrels afloat', { loot: true }, ORDER.LOOT],
    ['us in the water', { overboard: true, foe: 50, flood: 0.7 }, ORDER.FETCH], ['us ashore', { ashore: true }, ORDER.FOLLOW], ['us ashore with them', { ashore: true, told: ORDER.FOLLOW }, ORDER.HOLD],
  ] as [string, Partial<Plight>, number][])('with %s', (_n, p, order) => { expect(wise({ ...calm, ...p })).toBe(order); if (order) expect(orderName(order)).not.toBe(''); });
  it('has seven orders and both powers on the ring', () => { expect(RING).toHaveLength(9); expect(RING.map((o) => o.id)).toEqual(expect.arrayContaining([ORDER.ABILITY, ORDER.ULTIMATE, ORDER.CARRY])); });
});
