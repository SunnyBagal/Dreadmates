import { describe, expect, test } from 'vitest';
import { ACT, BOMB, BTN, CHARGE, FOG, FRAME, HANDS, HERO, LAIR, MOVES, PLIGHT, WORK, fogAt, shipToWorld, landFloor } from '@dreadmates/shared';
import { board, look } from './play.ts';
import { TestRoom, idle } from './room.ts';

const Q = { buttons: BTN.ABILITY };
/** Smoke on our deck, with a raider lying off our left side. */
function sea(far = 14, fire = false) {
  const r = new TestRoom(), p = r.join('a', { hero: HERO.SMOKE }), st = r.room.state, foe = r.room.battle.foes[0];
  r.cheat('a', { at: [0, 0, 0], anchor: 1, speed: 0, holdFire: !fire, foe: { far, bearing: Math.PI / 2, heading: 0 } });
  Object.assign(foe, { speed: 0, sail: 0 }); r.cheat('a', { place: [1, r.room.ship.deck, 0] }); r.run(0.2);
  const works = (kind: number) => st.works.filter((w: any) => w.kind === kind), blind = (i: number) => (st.foes[0].fencers[i].plight & PLIGHT.BLIND) !== 0;
  const told = (k: string) => r.sent.filter((m) => m.type === 'able' && m.m.k === k);
  /** The bomb goes off at this man's feet. */
  const at = (i: number) => { const m = foe.crew.fencers.men[i].p; r.room.ables.parts[HERO.SMOKE].burst(p.slot, shipToWorld(foe.pose, m.x, m.y + 0.5, m.z, { x: 0, y: 0, z: 0 })); };
  const call = () => { r.room.ables.ults.charge(p.slot, CHARGE.full); r.step({ a: idle({ hands: HANDS.ULT }) }); r.run(MOVES[HERO.SMOKE].ult.warn + FOG.roll); };
  return { r, p, st, foe, works, blind, told, at, call, ruses: r.room.battle.ruses };
}

describe('the smoke bomb', () => {
  test('is thrown on to her deck, goes along with her, and blinds whoever stands in it, but nobody else', () => {
    const w = sea(), man = w.foe.crew.fencers.men[2].p, o = shipToWorld(w.foe.pose, man.x, man.y + 1, man.z, { x: 0, y: 0, z: 0 }), l = look(w, w.p, o.x, o.y, o.z), far = Math.hypot(o.x, o.z);
    w.r.step({ a: idle({ ...l, aimPitch: l.aimPitch + BOMB.gravity * far / (2 * BOMB.speed ** 2) - BOMB.up, ...Q }) }); w.r.run(0.9);
    expect(w.told('throw')).toHaveLength(1); expect(w.told('burst')).toHaveLength(1); expect(w.works(WORK.BOMB)[0]).toMatchObject({ frame: w.foe.frame });
    expect(w.p.cool).toBeGreaterThan(MOVES[HERO.SMOKE].q.wait - 70);
    const b = w.works(WORK.BOMB)[0]; let inside = 0;
    w.foe.crew.fencers.men.forEach((m: any, i: number) => { const off = Math.hypot(m.p.x - b.x, m.p.z - b.z); if (off < BOMB.wide - 0.8) { inside++; expect(w.blind(i)).toBe(true); } if (off > BOMB.wide + 2) expect(w.blind(i)).toBe(false); });
    expect(inside).toBeGreaterThan(0); expect(w.st.foes[0].ship.plight & PLIGHT.BLIND).toBeTruthy();
    w.r.run(BOMB.lasts + BOMB.blind + 0.5); expect(w.works(WORK.BOMB)).toHaveLength(0); expect([0, 1, 2, 3].some(w.blind)).toBe(false);
  });
  test('aimed straight at her deck it lands there, from close by and from as far as we would throw it', () => {
    for (const far of [10, 15, 20, 25, 30]) {
      const w = sea(far); w.r.step({ a: idle({ ...look(w, w.p, w.foe.x, 2.2, w.foe.z), ...Q }) }); w.r.run(1.4);
      expect([far, w.works(WORK.BOMB)[0]?.frame]).toEqual([far, w.foe.frame]);
    }
  });
  test('a blind man gropes about, strikes at nothing, and does us no harm', () => {
    const w = sea(); w.at(1); w.r.run(0.1); expect(w.blind(1)).toBe(true);
    const m = w.foe.crew.fencers.men[1].p, blows = w.st.foes[0].fencers[1].blows, hp = w.st.hp[w.p.slot]; board(w, w.p, m.x, m.z + 0.9);
    for (const i of [0, 2, 3]) w.foe.crew.wound(i, 1e4);
    w.r.run(4); expect(w.st.foes[0].fencers[1].blows).not.toBe(blows); expect(w.st.hp[w.p.slot]).toBe(hp);
  });
  test('whoever of us stands in it is seen only for a moment now and then', () => {
    const w = sea(30); w.r.room.ables.parts[HERO.SMOKE].burst(w.p.slot, { x: 1, y: 2, z: 0 }); let seen = 0, n = 0;
    for (; n < 60 * 4.8; n++) { w.r.step(); if (!w.ruses.unseen(w.p.slot)) seen++; }
    expect(seen).toBeGreaterThan(10); expect(seen / n).toBeLessThan(0.13);
    w.r.cheat('a', { place: [0, w.r.room.ship.deck, 5] }); w.r.step(); expect(w.ruses.unseen(w.p.slot)).toBe(false);
  });
  test('takes a guardian once for each bomb, and for less time', () => {
    const w = sea(0), { guards, ables } = w.r.room; w.r.cheat('a', { land: [LAIR.x - 14, LAIR.z] }); w.r.step(); guards.rouse(); w.r.run(3);
    const i = w.st.guards.findIndex((g: any) => g.act !== ACT.DEAD), g = w.st.guards[i]; let blind = 0, spells = 0, was = false;
    ables.parts[HERO.SMOKE].burst(w.p.slot, { x: g.x, y: landFloor(g.x, g.z, 9, 9) + 1, z: g.z });
    for (let n = 0; n < 60 * BOMB.lasts; n++) { const b = w.works(WORK.BOMB)[0]; if (b) { b.x = g.x; b.z = g.z; b.y = landFloor(g.x, g.z, 9, 9) + 1; } w.r.step(); const now = (g.plight & PLIGHT.BLIND) !== 0; if (now) blind++; if (now && !was) spells++; was = now; }
    expect(spells).toBe(1); expect(blind / 60).toBeLessThanOrEqual(BOMB.beasts + 0.05); expect(blind).toBeGreaterThan(5);
  });
  test('thrown at nobody it falls into the sea and stands there', () => { const w = sea(150); w.r.step({ a: idle({ yaw: 0, aimYaw: 0, aimPitch: 0.3, ...Q }) }); w.r.run(BOMB.fuse + 0.2); expect(w.works(WORK.BOMB)[0]).toMatchObject({ frame: FRAME.WATER }); expect(w.works(WORK.BOMB)[0].y).toBeCloseTo(BOMB.high, 1); });
});

describe('the great fog', () => {
  test('hides us from her: she aims where she last saw us, at none of us on deck, and holds her course before she comes looking', () => {
    const w = sea(60); w.call(); expect(w.works(WORK.FOG)[0]).toMatchObject({ frame: FRAME.SHIP });
    expect(w.ruses.lost(w.foe)).toBe(true); w.r.cheat('a', { at: [0, 30, 0] }); w.r.step();
    const at = w.ruses.seeming(w.foe, w.r.room.pose); expect(at.z).toBeLessThan(5); expect(w.foe.crew.mark(w.r.room.pose, 1)).toBeUndefined();
    const on = w.ruses.lure(w.foe); expect(Math.atan2(on.x - w.foe.x, on.z - w.foe.z)).toBeCloseTo(w.foe.heading, 1);
    w.r.run(FOG.gropes); if (w.ruses.lost(w.foe)) expect(w.ruses.lure(w.foe)).toMatchObject({ x: at.x, z: at.z });
  });
  test('a gun of ours glows, and shows her where we are now', () => {
    const w = sea(60); w.call(); w.r.cheat('a', { at: [0, 20, 0] }); w.r.step();
    for (const fn of w.r.room.battle.fired) fn(0);
    expect(w.told('glow')).toHaveLength(1); expect(w.ruses.seeming(w.foe, w.r.room.pose).z).toBeCloseTo(20, 0); expect(w.ruses.lost(w.foe)).toBe(true);
  });
  test('she finds us if she sails into it, and nobody of hers leaps across', () => {
    const w = sea(60); w.call(); Object.assign(w.foe, { x: 15, z: 0 }); expect(w.ruses.lost(w.foe)).toBe(false); expect(w.ruses.seeming(w.foe, w.r.room.pose)).toBeUndefined();
    expect(w.ruses.lost).toBeDefined();
  });
  test('thins at the end, and leaves nothing behind', () => {
    expect(fogAt(0)).toBe(0); expect(fogAt(6)).toBe(1); expect(fogAt(FOG.lasts - 1)).toBeLessThan(0.5); expect(FOG.wide * 2).toBeGreaterThanOrEqual(60);
    const w = sea(60); w.call(); w.r.run(FOG.lasts); expect(w.works(WORK.FOG)).toHaveLength(0); expect([w.ruses.lost, w.ruses.lure, w.ruses.seeming]).toEqual([undefined, undefined, undefined]);
  });
});
