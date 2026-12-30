import { describe, expect, it } from 'vitest';
import { BOON, BTN, HERO, ITEM, PLIGHT, RAIDER, VERB, WORK, shipToWorld } from '@dreadmates/shared';
import { Q, board, look, sea } from './play.ts';
import { idle } from './room.ts';

const V = () => ({ x: 0, y: 0, z: 0 }), pistol = { item: ITEM.PISTOL };

/** Ember lobs a keg on to her deck beside two of her men, and shoots it. Gale stands well aft over there. Nothing is laid on anyone but by their own keys. */
function blast(hot = false) {
  const w = sea([HERO.GALE, HERO.EMBER], 14), [gale, ember] = w.ps, { men } = w.crew.fencers;
  Object.assign(men[1].p, { x: 0, y: RAIDER.deck, z: 2 }); Object.assign(men[2].p, { x: 0, y: RAIDER.deck, z: 4 });
  w.r.cheat('b', { place: [2, 1.5, 2] }); board(w, gale, 0, -5); w.r.step();
  if (hot) w.r.room.ables.kit.boon(ember.slot, BOON.HOT, 20);
  const at = (i: number) => { const o = V(); expect(w.crew.stands(i, o)).toBe(true); return [o.x, o.y + 1, o.z] as const; };
  w.r.step({ b: idle({ buttons: Q, ...look(w, ember, ...at(1)) }) });
  for (let i = 0; i < 90 && !w.work(WORK.KEG); i++) w.r.step({ b: idle(pistol) });
  w.r.run(0.4, { b: idle(pistol) });
  // Hot, it fells any of his men it reaches. Only the captain can live through it, at the edge.
  if (hot) Object.assign(men[0].p, { x: -2, z: 7.2 });
  const k = w.work(WORK.KEG), p = shipToWorld(w.r.room.ables.kit.hull(k.frame)!.pose, k.x, k.y, k.z, V());
  w.r.step({ b: idle({ ...pistol, buttons: BTN.FIRE, ...look(w, ember, p.x, p.y, p.z) }) }); w.r.run(0.1, { b: idle(pistol) });
  expect(w.work(WORK.KEG)).toBeUndefined();
  return { w, gale, at, lit: [0, 1, 2].filter((i) => w.st.foes[0].fencers[i].plight & PLIGHT.BURNING) };
}

describe("Ember's keg", () => {
  it('leaves whoever it did not fell alight, for three seconds', () => {
    const { w, lit } = blast(); expect(lit).toHaveLength(1);
    const was = w.crew.health(lit[0]); expect(w.crew.plights.on(lit[0], VERB.BURN)).toBe(5);
    w.r.run(1); expect(w.crew.health(lit[0])).toBeLessThan(was);
    w.r.run(2); expect(w.crew.plights.on(lit[0], VERB.BURN)).toBe(0);
  });
  it('burns them harder when she is hot from the pot', () => {
    const { w } = blast(true); expect(w.crew.plights.on(0, VERB.BURN)).toBe(10);
  });
});

describe('Fanned!', () => {
  it('comes off with nothing but the keg of one and the wind of the other', () => {
    const { w, gale, at, lit } = blast(); expect(w.pairs()).toEqual([]);
    w.r.step({ a: idle({ buttons: Q, ...look(w, gale, ...at(lit[0])) }) });
    expect(w.pairs()).toEqual(['fanned']);
  });
});
