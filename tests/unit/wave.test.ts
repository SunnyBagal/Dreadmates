import { describe, expect, it } from 'vitest';
import { HELM, HELM_SAYS, HERO, MAW, STATION, wrapAngle } from '@dreadmates/shared';
import { TestRoom, idle } from './room.ts';
import { reefs, wave } from './wave.ts';

const SIDE = Math.PI / 2;
describe('whoever steers for us, and the great wave', () => {
  it('is not rolled by it in a raid, whichever way Gale looks, and goes back to the raider', () => {
    let back = 0;
    for (const [i, look] of [undefined, SIDE, undefined, SIDE, 0, Math.PI].entries()) {
      const w = wave(i + 2, { raid: true, look });
      expect(w.called).toBe(true); expect(w.rolled).toBe(false); expect(w.harm).toBe(0); if (w.back >= 0) back++;
    }
    expect(back).toBeGreaterThanOrEqual(5);
  });
  it('does not run her onto a rock or an island for it', () => {
    for (const [i, at] of reefs().entries()) if (i % 3 === 0) expect(wave(i + 1, { look: 0, at }).aground).toBeLessThan(0.1);
  });
  /** A calm sea, Bo sailing, and Gale's shout for a wave that will take her on the side. */
  const shout = () => {
    const r = new TestRoom({ seed: 3, mates: 1 }), { room } = r, p = r.join('g', { hero: HERO.GALE }), a = r.join('a', { hero: HERO.NIX }), s = room.sim;
    // Nothing afloat: he rightly goes out of his way for a barrel, and that is not what is asked here.
    room.haul.float = () => {};
    r.cheat('g', { at: [0, 0, 0], anchor: 0, sail: 1, speed: 6, ult: 100 });
    return { r, room, s, a, call: () => room.ables.ults.press(p, idle({ aimYaw: s.heading + SIDE })), rolled: () => r.sent.some((m) => m.type === 'able' && m.m.k === 'rolled' && m.m.ship === 0) };
  };
  it('begins to turn at the shout, and afterwards takes up the old course again', () => {
    const v = shout(); v.room.bo.sail(0, false); v.r.run(4); v.call(); v.r.run(1.4);
    expect(v.room.state.swell.from).toBe(0); expect(v.room.state.mate).toBe(HELM.WAVE); expect(v.s.heading).toBeGreaterThan(0.05);
    v.r.run(45);
    expect(v.rolled()).toBe(false); expect(v.room.state.mate).not.toBe(HELM.WAVE); expect(Math.abs(wrapAngle(v.s.heading))).toBeLessThan(0.1);
  });
  it('says which it is that Bo steers for: the wave, the whirlpool or the tornado', () => {
    const said = (then: (v: ReturnType<typeof shout>) => void, seconds: number): Set<string> => {
      const v = shout(), words = new Set<string>(); v.room.bo.sail(0, false); v.r.run(2); then(v);
      for (let i = 0; i < seconds * 60; i++) { v.r.step(); if (v.room.state.mate !== HELM.SAILING) words.add(HELM_SAYS[v.room.state.mate]); }
      return words;
    };
    expect([...said((v) => v.call(), 6)]).toEqual(['meeting the great wave']);
    expect([...said((v) => v.r.cheat('g', { tornado: 120 }), 6)]).toEqual(['keeping clear of the tornado']);
    expect([...said((v) => { Object.assign(v.room.state.maw, { from: v.room.state.t, x: v.s.x + MAW.wide, z: v.s.z + 6 }); }, 3)]).toEqual(['keeping clear of the whirlpool']);
  });
  it('leaves a person at the wheel alone', () => {
    const v = shout(); v.a.station = STATION.HELM; v.r.run(2); v.call(); const was = v.s.heading;
    let took = 0;
    for (let i = 0; i < 5 * 60; i++) { v.r.step(); if (v.room.state.mate === HELM.WAVE) took++; }
    expect(took).toBe(0); expect(v.a.station).toBe(STATION.HELM); expect(Math.abs(wrapAngle(v.s.heading - was))).toBeLessThan(0.02);
    v.r.run(5); expect(v.rolled()).toBe(true);
  });
  it('does nothing about a shout that was stopped', () => {
    const v = shout(); v.room.bo.sail(0, false); v.r.run(2); v.call(); v.r.run(0.5);
    v.room.hurt(v.r.player('g'), 200); v.r.run(6);
    expect(v.room.state.swell.from).toBe(0); expect(v.room.bo.due.from).toBe(0); expect(v.room.state.mate).not.toBe(HELM.WAVE);
  });
});
