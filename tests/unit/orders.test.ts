import { describe, expect, it } from 'vitest';
import { FRAME, ORDER, STATION, TRADER, berthOf } from '@dreadmates/shared';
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
  it('follows, and holds where told', () => {
    const v = sea();
    Object.assign(v.a, { x: 0, y: v.room.ship.deck, z: 3.4, station: 0 });
    v.tell(ORDER.FOLLOW);
    v.until(12, () => false);
    expect(Math.hypot(v.bo.x - v.a.x, v.bo.z - v.a.z)).toBeLessThan(5);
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
  it('told to follow on deck, leave one at the wheel, and T calls Bo off it at once', () => {
    const v = crew(); Object.assign(v.a, { x: 0, y: v.room.ship.deck, z: 3.4, station: 0 });
    v.tell(ORDER.FOLLOW); v.until(12, () => false);
    expect(v.steers()?.slot).toBe(v.bo.slot); expect(v.bots().filter((p) => v.job(p) === 'go along')).toHaveLength(3);
    // Bo by name: somebody else has the wheel then.
    v.tell(ORDER.FOLLOW, v.bo.slot);
    expect(v.until(15, () => v.job(v.bo) === 'go along' && !!v.steers() && v.steers() !== v.bo)).toBeLessThan(15);
    // And the newest word counts.
    v.room.order(v.a, 0.5);
    expect(v.until(12, () => v.bo.station === STATION.HELM)).toBeLessThan(12); expect(v.room.bo.told).toBe('sail');
  });
  it('with only Bo aboard, T after follow me sends him to the wheel', () => {
    const v = sea({ sail: 1, speed: 6 }); Object.assign(v.a, { x: 0, y: v.room.ship.deck, z: 3.4, station: 0 });
    v.tell(ORDER.FOLLOW); v.until(8, () => false); expect(v.bo.station).not.toBe(STATION.HELM);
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
