import { describe, expect, test } from 'vitest';
import { BOON, FRAME, HERO, IRON, PLIGHT, VERB, WORK, shipToWorld } from '@dreadmates/shared';
import { Q, board, look, sea } from './play.ts';
import { idle } from './room.ts';

const V = () => ({ x: 0, y: 0, z: 0 });
/** Every pair of Marlow's and Smoke's comes off by playing, and says its word. */
describe("Marlow's and Smoke's pairs", () => {
  test('Nailed it: boots on a man with an iron in him fell him', () => {
    const w = sea([HERO.MARLOW, HERO.ROOK], 12), man = w.crew.fencers.men[1].p, part = w.r.room.ables.parts[HERO.ROOK];
    w.crew.feel(1, VERB.HOLD, 1, 4, 0, V()); w.r.room.ables.kit.put({ kind: WORK.IRON, slot: 0, frame: FRAME.FOE, x: man.x, y: man.y, z: man.z, n: 2, seconds: 4 });
    board(w, w.ps[1], man.x, man.z); expect(w.crew.up(1)).toBe(true); part.land(w.ps[1]);
    expect(w.pairs()).toEqual(['nailed']); expect(w.crew.up(1)).toBe(false);
  });
  test('Strike while it is hot: a fed hand throws a burning iron', () => {
    const w = sea([HERO.MARLOW, HERO.SAFFRON], 12); w.r.room.ables.kit.boon(0, BOON.HOT, 9);
    const o = V(); w.crew.stands(1, o); const l = look(w, w.p, o.x, o.y + 1.1, o.z), part = w.r.room.ables.parts[HERO.MARLOW], far = Math.hypot(o.x, o.z);
    part.press(w.p, idle({ ...l, aimPitch: l.aimPitch + IRON.gravity * far / (2 * IRON.speed ** 2) - IRON.up })); w.r.run(0.7);
    expect(w.told('bit').map((m: any) => m.on)).toEqual(['flesh']); expect(w.pairs()).toEqual(['hotiron']); expect(w.st.foes[0].fencers[1].plight & PLIGHT.BURNING).toBeTruthy();
  });
  test('Short fuse: a smoke bomb by a keg sets it off', () => {
    const w = sea([HERO.SMOKE, HERO.EMBER], 16), at = shipToWorld(w.f.pose, 0, 2.6, 0, V());
    w.r.step({ b: idle({ buttons: Q, ...look(w, w.ps[1], at.x, at.y + 1, at.z) }) }); w.r.run(1); expect(w.work(WORK.KEG)).toBeDefined();
    w.r.room.ables.parts[HERO.SMOKE].burst(0, at); w.r.run(0.5);
    expect(w.pairs()).toEqual(['fuse']); expect(w.work(WORK.KEG)).toBeUndefined(); expect(w.f.flood).toBeGreaterThan(0.05);
  });
  test('Flash powder: soot in the smoke goes up', () => {
    const w = sea([HERO.SMOKE, HERO.SILK], 16), at = shipToWorld(w.f.pose, w.crew.fencers.men[1].p.x, 3, w.crew.fencers.men[1].p.z, V()), was = w.crew.health(1);
    w.r.room.ables.parts[HERO.SMOKE].burst(0, { ...at, y: at.y + 3 }); w.r.room.ables.parts[HERO.SILK].burst({ ...at, slot: 1, frame: FRAME.FOE, until: 99 }, false);
    expect(w.pairs()).toEqual(['flash']); expect(w.crew.health(1)).toBeLessThan(was - 0.2);
  });
});
