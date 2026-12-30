import { describe, expect, it } from 'vitest';
import { BLOWS_ON, FRAME, HERO, WORK, deckHeight } from '@dreadmates/shared';
import { LEFT, Q, sea } from './play.ts';
import { idle } from './room.ts';

/** Gale amidships with a raider lying alongside, and one of her men on our deck, so far across and along it. He stands still unless he is moved. */
function boarded(x: number, z: number, mate = 0) {
  const w = sea(mate ? [HERO.GALE, mate] : [HERO.GALE], 24), { men } = w.crew.fencers, d = w.r.room.ship, y = deckHeight(d, z);
  w.r.cheat('a', { place: [0, d.deck, 0] });
  const put = (nx: number, nz: number) => Object.assign(men[1], { over: true, loose: true, leap: 0, rest: 99, reel: 0 }) && Object.assign(men[1].p, { x: nx, y: deckHeight(d, nz), z: nz, vx: 0, vy: 0, vz: 0, grounded: true });
  put(x, z); w.r.step(); put(x, z);
  const q = (yaw: number, over = {}) => w.r.step({ a: idle({ buttons: Q, yaw, aimYaw: yaw + w.sim.heading, seen: Math.round(w.st.t * 60) & 0xffff, ...over }) });
  return { ...w, man: men[1], d, y, put, q };
}

describe('a raider on our own deck, before Gale', () => {
  it('is blown back, away from her, and she has neither filled the sail nor put up the wall', () => {
    const w = boarded(0, 3); w.q(0);
    expect(w.work(WORK.WIND)).toMatchObject({ n: BLOWS_ON.GUST, frame: FRAME.SHIP }); expect(w.p.cool).toBeGreaterThan(0);
    w.r.run(0.4); expect(w.man.p.z).toBeGreaterThan(4); expect(w.crew.health(1)).toBe(1);
  });
  it('goes over the rail when it is close behind him, on either side and whichever way we are heading', () => {
    for (const heading of [0, 2]) for (const side of [1, -1]) {
      const w = boarded(0, 0); w.sim.heading = heading; w.r.step(); w.put(side * (w.d.beam - 0.8), 0); w.r.step(); w.put(side * (w.d.beam - 0.8), 0);
      w.q(side * LEFT); w.r.step();
      expect(w.crew.health(1)).toBe(0); expect(w.st.foes[0].men & 2).toBe(0);
      const [m] = w.told('overboard'); expect(m).toMatchObject({ foe: 0, man: 1, slot: w.p.slot });
      // Out over the side he was standing at.
      expect(m.dx * Math.cos(heading) - m.dz * Math.sin(heading)).toBeCloseTo(side, 1);
    }
  });
  it('stays aboard with the rail beside him and not behind, or in the middle of her', () => {
    for (const [x, z, yaw] of [[1.2, -3, Math.PI - 0.38], [0.6, 0, LEFT]]) { const w = boarded(x, z); w.q(yaw); w.r.run(0.3); expect(w.work(WORK.WIND).n).toBe(BLOWS_ON.GUST); expect(w.told('overboard')).toHaveLength(0); expect(w.crew.health(1)).toBe(1); }
  });
  it('in the middle of his leap across, falls short', () => {
    const w = boarded(0, 0); Object.assign(w.man, { leap: 0.5 }); Object.assign(w.man.from, { x: 7, y: w.y, z: 0 }); Object.assign(w.man.to, { x: 1, y: w.y, z: 0 }); w.r.step();
    expect(w.man.p.x).toBeGreaterThan(w.d.beam); w.q(LEFT); expect(w.told('overboard')).toHaveLength(1); expect(w.crew.health(1)).toBe(0);
  });
  it('behind her, or on another level, is no reason: the sail and the wall are as they were', () => {
    for (const [yaw, on] of [[0, BLOWS_ON.SAIL], [LEFT, BLOWS_ON.WALL]]) { const w = boarded(0, -3); w.q(yaw); expect(w.work(WORK.WIND).n).toBe(on); }
    const w = boarded(0, 3); w.man.p.y -= 3; w.q(0); expect(w.work(WORK.WIND).n).toBe(BLOWS_ON.SAIL);
  });
  it('does not stand there once he has fallen', () => {
    const w = boarded(0, 3); w.crew.strike(1, 1e4); w.r.step(); w.q(0); expect(w.work(WORK.WIND).n).toBe(BLOWS_ON.SAIL);
  });
  it('is where she saw him when she pressed, on a slow line', () => {
    const w = boarded(0, 3), seen = Math.round(w.st.t * 60) & 0xffff;
    // Since then he has got behind her, but the word is only now arriving.
    for (let i = 0; i < 12; i++) { w.put(0, -3); w.r.step(); }
    w.put(0, -3); w.q(0, { seen }); expect(w.work(WORK.WIND).n).toBe(BLOWS_ON.GUST);
  });
  it('is blown past our own people, who do not feel it', () => {
    const stood = (blows: boolean) => {
      const w = boarded(0, 4, HERO.ROOK), mate = w.ps[1]; w.r.cheat('b', { place: [0.4, w.d.deck, 2] }); w.r.step(); w.put(0, 4);
      if (blows) { w.q(0); expect(w.work(WORK.WIND).n).toBe(BLOWS_ON.GUST); } else w.r.step();
      w.r.run(0.5); return { x: mate.x, y: mate.y, z: mate.z, hp: w.st.hp[mate.slot], his: w.man.p.z };
    };
    const { his, ...blown } = stood(true), { his: calm, ...still } = stood(false);
    expect(his).toBeGreaterThan(calm + 0.8); expect(blown).toEqual(still);
  });
});
