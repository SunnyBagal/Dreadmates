import { describe, expect, test, vi } from 'vitest';
import { BTN, FRAME, HERO, RAIDER, STICKY, WORK, deckHeight } from '@dreadmates/shared';
import { TestRoom, idle } from './room.ts';

/** A keg of Ember's burning amidships on a raider with all her men up. `luck`, 0 to 1, is how long they waver. */
function burning(luck: number) {
  const r = new TestRoom(), p = r.join('a', { hero: HERO.EMBER }), st = r.room.state, foe = r.room.battle.foes[0];
  r.cheat('a', { at: [0, 0, 0], anchor: 1, speed: 0, holdFire: true, foe: { far: 30, bearing: Math.PI / 2, heading: 0 } }); r.run(0.2);
  const ember = r.room.ables.parts[HERO.EMBER], dice = vi.spyOn(Math, 'random').mockReturnValue(luck);
  r.step({ a: idle({ buttons: BTN.ABILITY, aimPitch: 0.5 }) });
  const k = ember.kegs[0], deck = deckHeight(RAIDER, 1); ember.stick(k, foe.frame, 0, deck + 0.25, 1); ember.dread(k, 0, deck, 1); dice.mockRestore();
  const heaved = () => r.sent.some((m) => m.type === 'able' && m.m.k === 'heave'), up = () => foe.crew.fencers.men.filter((_: unknown, i: number) => foe.crew.up(i)).length;
  return { r, p, st, foe, k, heaved, up, all: foe.crew.fencers.men.length };
}

describe('a keg among her men', () => {
  test('nobody touches it at first, and they keep away from it', () => {
    const w = burning(0); w.r.run(STICKY.dares - 0.1);
    expect(w.k.chore.man).toBe(-1); expect(w.k.chore.left).toBe(STICKY.heave);
    for (const m of w.foe.crew.fencers.men.slice(1)) expect(m.loose || Math.hypot(m.p.x, m.p.z - 1) >= STICKY.shun).toBe(true);
  });
  test('one who finds the heart in time heaves it over the side', () => {
    const w = burning(0); w.r.run(4.5);
    expect(w.heaved()).toBe(true); expect(w.st.works.find((o: any) => o.kind === WORK.KEG).frame).toBe(FRAME.WATER);
    w.r.run(2); expect(w.up()).toBe(w.all);
  });
  test('if they waver too long it goes off aboard her', () => {
    const w = burning(0.99), was = w.foe.flood; w.r.run(8);
    expect(w.heaved()).toBe(false); expect(w.foe.flood).toBeGreaterThan(was);
  });
  test('a man who is hit while he lifts it must take hold again', () => {
    const w = burning(0); let n = 0; while (w.k.chore.left > STICKY.heave / 2 && n++ < 400) w.r.step();
    const man = w.k.chore.man; expect(man).toBeGreaterThanOrEqual(0);
    w.foe.crew.strike(man, 5, 0, 0, 0, true); w.r.step(); w.r.step(); expect(w.k.chore.left).toBe(STICKY.heave);
  });
});
