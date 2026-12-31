import { describe, expect, test } from 'vitest';
import { BEACON, BTN, CHARGE, FLARE, FRAME, HANDS, HERO, MOVES, PLIGHT, WORK } from '@dreadmates/shared';
import { TestRoom, idle } from './room.ts';

const Q = { buttons: BTN.ABILITY };
/** Smoke on our deck, with a raider lying off our left side. */
function sea(far = 14) {
  const r = new TestRoom(), p = r.join('a', { hero: HERO.SMOKE }), st = r.room.state, foe = r.room.battle.foes[0];
  r.cheat('a', { at: [0, 0, 0], anchor: 1, speed: 0, holdFire: true, foe: { far, bearing: Math.PI / 2, heading: 0 } });
  Object.assign(foe, { speed: 0, sail: 0 }); r.cheat('a', { place: [1, r.room.ship.deck, 0] }); r.run(0.2);
  const works = (kind: number) => st.works.filter((w: any) => w.kind === kind), blind = (i: number) => (st.foes[0].fencers[i].plight & PLIGHT.BLIND) !== 0;
  const look = (yaw: number, pitch: number, more = {}) => ({ a: idle({ yaw, aimYaw: yaw, aimPitch: pitch, ...more }) }), told = (k: string) => r.sent.filter((m) => m.type === 'able' && m.m.k === k);
  return { r, p, st, foe, works, blind, look, told };
}

describe('the flare', () => {
  test('bursts over her deck, sails along with her, and blinds whoever looks at it, once', () => {
    const w = sea(); w.r.step(w.look(Math.PI / 2, 0.02, Q)); w.r.run(0.8);
    expect(w.told('burst')).toHaveLength(1); expect(w.works(WORK.FLARE)[0]).toMatchObject({ frame: w.foe.frame });
    expect(w.p.cool).toBeGreaterThan(MOVES[HERO.SMOKE].q.wait - 60);
    expect([0, 1, 2].some(w.blind)).toBe(true); expect(w.st.foes[0].ship.plight & PLIGHT.BLIND).toBeTruthy();
    // Nobody is blind for as long as it burns.
    w.r.run(FLARE.gunners + 0.6); expect([1, 2].filter(w.blind).length).toBeLessThan(2); w.r.run(3); expect(w.works(WORK.FLARE)).toHaveLength(0);
  });
  test('whoever has his back to it sees as well as ever', () => {
    const w = sea(), part = w.r.room.ables.parts[HERO.SMOKE] as any, men = w.foe.crew.fencers.men, him = { x: 0, y: 2, z: 0 }, light = { x: 6, y: 5, z: 0 };
    men[1].p.yaw = Math.PI / 2 - w.foe.heading; expect(part.faces(w.foe.crew, 1, him, light)).toBe(true);
    men[1].p.yaw = -Math.PI / 2 - w.foe.heading; expect(part.faces(w.foe.crew, 1, him, light)).toBe(false);
    expect(part.faces(w.foe.crew, 1, him, { x: 0.5, y: 5, z: 0 })).toBe(true);
  });
  test('thrown at nobody it hangs where its fuse ran out', () => { const w = sea(150); w.r.step(w.look(0, 0.3, Q)); w.r.run(FLARE.fuse + 0.2); expect(w.works(WORK.FLARE)[0].frame).toBe(FRAME.WATER); expect(w.works(WORK.FLARE)[0].y).toBeGreaterThan(3); });
});

describe('the false beacon', () => {
  const call = (w: ReturnType<typeof sea>, yaw = -Math.PI / 2, pitch = -0.08) => { w.r.room.ables.ults.charge(w.p.slot, CHARGE.full); w.r.step(w.look(yaw, pitch, { hands: HANDS.ULT })); w.r.run(MOVES[HERO.SMOKE].ult.warn + 0.2); };
  test('she leaves us for it, aims at it, and strikes its rocks', () => {
    const w = sea(60); call(w, 0.9, -0.05);
    const b = w.works(WORK.BEACON)[0], far = () => Math.hypot(w.foe.x - b.x, w.foe.z - b.z); expect(b.n).toBe(BEACON.balls);
    Object.assign(w.foe, { x: b.x, z: b.z - 45, heading: 0, speed: 6, sail: 1 }); const was = far();
    expect(w.r.room.battle.ruses.seeming(w.foe, w.r.room.pose)).toMatchObject({ x: b.x, z: b.z });
    w.r.run(3); expect(far()).toBeLessThan(was - 10); expect(w.told('wreck')).toHaveLength(0);
    w.r.run(6); expect(w.told('wreck')).toHaveLength(1); expect(w.foe.flood).toBeGreaterThan(0.1);
    // Once bitten.
    expect(w.r.room.battle.ruses.lure(w.foe)).toBeUndefined();
  });
  test('each gun of ours breaks the spell for a moment, and when it is over so is the spell', () => {
    const w = sea(60); call(w); const { battle } = w.r.room;
    expect(battle.ruses.lure(w.foe)).toBeDefined(); for (const fn of battle.fired) fn(0); expect(battle.ruses.lure(w.foe)).toBeUndefined();
    w.r.run(BEACON.shown + 0.1); expect(battle.ruses.lure(w.foe)).toBeDefined();
    w.r.run(12); expect(w.works(WORK.BEACON)).toHaveLength(0); expect(battle.ruses.lure).toBeUndefined(); expect(battle.ruses.seeming).toBeUndefined();
  });
  test('three balls put it out', () => {
    const w = sea(60); call(w); const part = w.r.room.ables.parts[HERO.SMOKE] as any, b = w.works(WORK.BEACON)[0], ball = (y: number, off = 0) => part.douse({ x: b.x - 5, y, z: b.z + off }, { x: b.x + 5, y, z: b.z + off });
    expect(ball(20)).toBeUndefined(); expect(ball(5, 6)).toBeUndefined(); for (let i = 0; i < BEACON.balls; i++) expect(ball(5)).toBe('spent');
    w.r.step(); expect(w.works(WORK.BEACON)).toHaveLength(0); expect(w.r.room.battle.ruses.lure).toBeUndefined();
  });
  test('is lit clear of our own ship', () => { const w = sea(60); call(w, 0, -1.4); const b = w.works(WORK.BEACON)[0]; expect(Math.hypot(b.x, b.z)).toBeGreaterThan(BEACON.clear - 1); });
});
