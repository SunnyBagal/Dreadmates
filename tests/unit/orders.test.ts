import { describe, expect, it } from 'vitest';
import { FRAME, ORDER, STATION } from '@dreadmates/shared';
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
