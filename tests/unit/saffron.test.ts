import { describe, expect, test } from 'vitest';
import { BOON, BTN, CHARGE, HANDS, HERO, HOOK, ITEM, MOVES, PLIGHT, POT, RAIDER, SPILL, SUPPER, TAP, WORK, foeFrame } from '@dreadmates/shared';
import { TestRoom, idle } from './room.ts';

function sea(far = 40, others: number[] = []) {
  const r = new TestRoom(), p = r.join('a', { hero: HERO.SAFFRON }), mates = others.map((hero, i) => r.join(`m${i}`, { hero })), st = r.room.state, foe = r.room.battle.foes[0];
  r.cheat('a', { at: [0, 0, 0], anchor: 1, speed: 0, holdFire: true, foe: { far, bearing: Math.PI / 2, heading: 0 } });
  Object.assign(foe, { speed: 0, sail: 0 });
  r.cheat('a', { place: [0, r.room.ship.deck, 0] }); r.run(0.2);
  const works = (kind: number) => st.works.filter((w: any) => w.kind === kind), Q = { a: idle({ buttons: BTN.ABILITY }) };
  /** Both of them on her deck. */
  const board = (q: any, x: number, z: number) => { q.frame = foeFrame(0); Object.assign(q, { x, y: RAIDER.deck, z, vx: 0, vy: 0, vz: 0, grounded: true, station: 0 }); };
  return { r, p, mates, st, foe, works, Q, board, dolls: r.room.battle.ruses.dolls };
}

describe('the pot', () => {
  test('heals whoever stands round it, and nobody further off', () => {
    const { r, p, mates, st, Q, works } = sea(200, [HERO.ROOK, HERO.NIX]);
    for (const m of mates) Object.assign(m, { x: 1, y: p.y, z: 1, grounded: true }); mates[1].z = -4.8; mates[1].x = 0;
    r.step(Q); expect(works(WORK.POT)).toHaveLength(1);
    st.hp[p.slot] = st.hp[mates[0].slot] = st.hp[mates[1].slot] = 40; mates[1].y = p.y + 5; mates[1].grounded = false;
    r.run(3);
    expect(st.hp[mates[0].slot]).toBeGreaterThan(40 + POT.heals * 2.5); expect(st.hp[mates[0].slot]).toBeLessThan(40 + POT.heals * 3 + 12);
    expect(st.boons[p.slot] & BOON.HOT).toBeTruthy();
    r.run(POT.lasts); expect(works(WORK.POT)).toHaveLength(0);
    expect(POT.heals * POT.lasts).toBeLessThan(72 / 2 - 5);
  });
  test('sets a man alight when a hot blade finds him, and does not when it is cold', () => {
    for (const hot of [true, false]) {
      const { r, p, st, foe, board } = sea(14), men = foe.crew.fencers.men;
      board(p, 0, -0.6); Object.assign(men[1].p, { x: 0, y: RAIDER.deck, z: 0.9 });
      if (hot) r.room.ables.kit.boon(p.slot, BOON.HOT, 9);
      let lit = false; const buttons = BTN.FIRE;
      for (let i = 0; i < 90 && !lit; i++) { r.step({ a: idle({ item: ITEM.SWORD, buttons: i % 40 === 5 ? buttons : 0 }) }); lit = !!(st.foes[0].fencers.some((m: any) => m.plight & PLIGHT.BURNING)); }
      expect(lit).toBe(hot);
    }
  });
  test('kicked over, holds and scalds men in front of it and none behind', () => {
    const { r, p, st, foe, board, Q, works } = sea(14), men = foe.crew.fencers.men;
    board(p, 0, -3); r.step(Q); r.run((TAP + 2) / 60);
    board(p, 0, -3);
    Object.assign(men[1].p, { x: 0, y: RAIDER.deck, z: 1 }); Object.assign(men[2].p, { x: 0, y: RAIDER.deck, z: -5.4 });
    r.step(Q); expect(works(WORK.POT)[0].n).toBe(1);
    let front = 0, back = 0;
    for (let i = 0; i < SPILL.runs * 60; i++) { r.step(); front |= st.foes[0].fencers[1].plight; back |= st.foes[0].fencers[2].plight; }
    expect(front & PLIGHT.HELD).toBeTruthy(); expect(front & PLIGHT.BURNING).toBeTruthy(); expect(back & PLIGHT.BURNING).toBe(0);
  });
  test('is tipped by a shot, and then does nobody any good', () => {
    const { r, Q, works, dolls } = sea(200); r.step(Q); dolls[0].hit(); expect(works(WORK.POT)).toHaveLength(0); expect(dolls).toHaveLength(0);
  });
  test('sends Rook down on her deck in a ring of fire', () => {
    const { r, mates: [rook], st, foe, board } = sea(14, [HERO.ROOK]);
    r.room.ables.kit.boon(rook.slot, BOON.HOT, 9);
    board(rook, 0, 0); Object.assign(foe.crew.fencers.men[1].p, { x: 0.5, y: RAIDER.deck, z: 1.5 });
    Object.assign(rook, { hook: HOOK.FLUNG, grounded: false, y: RAIDER.deck + 0.5 }); r.run(0.6);
    expect(st.foes[0].fencers.some((m: any) => m.plight & PLIGHT.BURNING)).toBe(true);
    expect(r.sent.some((m) => m.type === 'pair' && m.m.id === 'landing')).toBe(true);
  });
});

describe("the devil's supper", () => {
  const call = (o: ReturnType<typeof sea>) => { o.r.room.ables.ults.charge(o.p.slot, CHARGE.full); o.r.step({ a: idle({ hands: HANDS.ULT }) }); o.r.run(MOVES[HERO.SAFFRON].ult.warn + 0.1); };
  test('costs everyone near her a little health, and fells nobody', () => {
    const o = sea(200, [HERO.ROOK, HERO.NIX]);
    o.st.hp[o.mates[0].slot] = 6; o.st.hp[o.mates[1].slot] = 18; call(o);
    expect(o.st.hp[o.p.slot]).toBeLessThanOrEqual(100 - SUPPER.bite + 2);
    expect(o.st.hp[o.mates[0].slot]).toBeGreaterThanOrEqual(6); expect(o.st.hp[o.mates[1].slot]).toBeGreaterThanOrEqual(SUPPER.least);
    for (const m of [o.p, ...o.mates]) expect(o.st.boons[m.slot] & BOON.FIRE).toBeTruthy();
    o.r.run(SUPPER.lasts); expect(o.st.boons[o.p.slot] & BOON.FIRE).toBe(0);
  });
  test('burns the men a mate looks at, and the ship alongside', () => {
    const o = sea(14); o.board(o.p, 0, -2); Object.assign(o.foe.crew.fencers.men[1].p, { x: 0, y: RAIDER.deck, z: 1.5 }); call(o);
    let man = 0; for (let i = 0; i < 90; i++) { o.r.step(); man |= o.st.foes[0].fencers[1].plight | o.st.foes[0].fencers[2].plight | o.st.foes[0].fencers[0].plight; }
    expect(man & PLIGHT.BURNING).toBeTruthy(); expect(man & PLIGHT.BLIND).toBeTruthy();
  });
});
