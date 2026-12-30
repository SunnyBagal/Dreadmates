import { describe, expect, it } from 'vitest';
import { CUTTER, DT, FRAME, HERO, SWELL, STATION, crestAt, noCrest, rng, stepShip, type PlayerInput } from '@dreadmates/shared';
import * as G from '../../shared/src/heroes/gale.ts';
import * as S from '../../shared/src/heroes/silk.ts';
import * as F from '../../shared/src/heroes/saffron.ts';
import * as J from '../../shared/src/heroes/juno.ts';

const ship = (o = {}) => ({ x: 0, z: 0, heading: 0, speed: 0, flood: 0, wheel: 0, sail: 1, trim: 0, anchor: 0, pace: 1, turn: 0, ...o });
const i0 = {} as PlayerInput;
const p0 = (o = {}): any => ({ frame: FRAME.SHIP, x: 1, y: 1.5, z: 2, vx: 0, vy: 0, vz: 0, grounded: true, station: 0, ctl: 0, ctl2: 0, held: 0, load: 0, yaw: 0, pitch: 0, hook: 0, knack: 0, ax: 0, ay: 0, az: 0, cool: 0, hero: HERO.SILK, ...o });

describe('Gale', () => {
  it('fills the sail towards the bow, stands a wall over the side, and blows people about anywhere else', () => {
    expect(G.windOn(true, false, 0.3)).toBe(G.BLOWS_ON.SAIL); expect(G.windOn(true, false, Math.PI * 2 - 0.3)).toBe(G.BLOWS_ON.SAIL);
    expect(G.windOn(true, false, 1.5)).toBe(G.BLOWS_ON.WALL); expect(G.windOn(false, true, 0)).toBe(G.BLOWS_ON.GUST); expect(G.windOn(false, false, 0)).toBe(G.BLOWS_ON.NOTHING);
    expect(G.windSide(1.5)).toBe(1); expect(G.windSide(-1.5)).toBe(-1);
  });
  it('blows on men on our own deck as well, whichever way they stand from her', () => {
    for (const off of [0, 1.5, 3]) expect(G.windOn(true, true, off)).toBe(G.BLOWS_ON.GUST);
  });
  it('finds those before her, within reach and on her own level', () => {
    const { reach, looks, level } = G.WIND;
    expect(G.inWind(0, 0, 5, 0, looks)).toBe(true); expect(G.inWind(5, 0, 0, Math.PI / 2, looks)).toBe(true); expect(G.inWind(0, 0, -5, Math.PI * 3, looks)).toBe(true);
    expect(G.inWind(0, 0, reach + 0.1, 0, looks)).toBe(false); expect(G.inWind(0, level + 0.1, 5, 0, looks)).toBe(false);
    expect(G.inWind(Math.sin(looks + 0.05) * 5, 0, Math.cos(looks + 0.05) * 5, 0, looks)).toBe(false);
  });
  it('throws a man over the rail only when it is close behind him', () => {
    const { beam, bow, stern } = CUTTER, z = CUTTER.widest;
    expect(G.overRail(CUTTER, beam - 1, z, 5, 0)).toBe(true); expect(G.overRail(CUTTER, 1 - beam, z, -0.1, 0)).toBe(true); expect(G.overRail(CUTTER, 0, stern + 1, 0, -1)).toBe(true); expect(G.overRail(CUTTER, 0, bow - 1, 0, 1)).toBe(true);
    expect(G.overRail(CUTTER, beam - 1, z, -1, 0)).toBe(false); expect(G.overRail(CUTTER, beam - 1, z, 0, 1)).toBe(false); expect(G.overRail(CUTTER, 0, z, 1, 0)).toBe(false);
  });
  it('turns balls that come in, not those that go out, nor on the other side, nor over the top', () => {
    const at = CUTTER.beam + G.WIND.off, v = (x: number, y = 2, z = 0) => ({ x, y, z });
    expect(G.meetsWall(CUTTER, 1, v(at + 1), v(at - 1))).toBe(true); expect(G.meetsWall(CUTTER, 1, v(at - 1), v(at + 1))).toBe(false);
    expect(G.meetsWall(CUTTER, 1, v(-at - 1), v(-at + 1))).toBe(false); expect(G.meetsWall(CUTTER, -1, v(-at - 1), v(-at + 1))).toBe(true);
    expect(G.meetsWall(CUTTER, 1, v(at + 1, 20), v(at - 1, 20))).toBe(false); expect(G.meetsWall(CUTTER, 1, v(at + 1, 2, 40), v(at - 1, 2, 40))).toBe(false);
  });
  it('throws a ball clear over the mast, whichever way we lie', () => {
    for (let h = 0; h < 6.3; h += 0.4) for (const side of [1, -1]) {
      const ax = Math.cos(h) * side, az = -Math.sin(h) * side, at = CUTTER.beam + G.WIND.off, b = { vx: -ax * 73, vy: -3, vz: -az * 73 };
      G.flungAside(b, h, side);
      const v = Math.hypot(b.vx, b.vz); let over = 99;
      for (let t = 0; t < 4; t += 0.02) { const x = at - v * t; if (Math.abs(x) < CUTTER.beam) over = Math.min(over, 2 + b.vy * t - 10 * t * t); }
      expect(over).toBeGreaterThan(4);
    }
  });
  it('makes her half as fast again, and leaves an anchored ship where she is', () => {
    const run = (windy: boolean, o = {}) => { const s = ship(o); for (let t = 0; t < 8; t += DT) { stepShip(CUTTER, s, t, 0, DT); if (windy) G.windFill(CUTTER, s, DT); } return s; };
    expect(run(true).speed / run(false).speed).toBeGreaterThan(1.35);
    expect(run(true, { anchor: 1 }).speed).toBeLessThan(0.1);
  });
  it('carries a ship that has it astern at twice her speed for as long as it runs, and never throws her ahead of it', () => {
    const w = { from: 1, x: 0, z: 0, dir: 0.4 }, c = noCrest(), s = ship({ heading: 0.9, speed: 6 }); let rode = 0, best = 0;
    for (let t = 1; t < 1 + SWELL.lasts; t += DT) { crestAt(w, t, c); stepShip(CUTTER, s, t, 0, DT); if (G.meetsWave(c, s) === G.MEETS.RIDES) { G.rideWave(s, c, DT); rode += DT; best = Math.max(best, s.speed); } }
    expect(rode).toBeGreaterThan(6); expect(best).toBeGreaterThan(CUTTER.handling.top * 1.9); expect(best).toBeLessThan(32);
    expect(Math.abs(s.heading - 0.4)).toBeLessThan(0.2);
  });
  it('rolls a ship that lies across it and spares one that turned her bow to it', () => {
    const c = crestAt({ from: 1, x: 0, z: 0, dir: 0 }, 1 + SWELL.off / SWELL.speed, noCrest());
    expect(G.meetsWave(c, ship({ heading: Math.PI / 2 }))).toBe(G.MEETS.ROLLED); expect(G.meetsWave(c, ship({ heading: Math.PI - 0.4 }))).toBe(G.MEETS.BOW);
    expect(G.meetsWave(c, ship({ heading: 0.4 }))).toBe(G.MEETS.RIDES); expect(G.meetsWave(c, ship({ z: 80 }))).toBe(G.MEETS.NOT);
  });
});

describe('Silk', () => {
  it('changes places with the double, and back, always to where they themselves have stood', () => {
    const p = p0(); S.silk.begin!(p, i0); expect(S.strawOut(p)).toBe(true);
    p.x = -1; p.z = -3;
    expect(S.silk.again!(p, i0)).toBe(true); expect([p.x, p.z, p.ax, p.az]).toEqual([1, 2, -1, -3]);
    expect(S.silk.again!(p, i0)).toBe(true); expect([p.x, p.z]).toEqual([-1, -3]);
  });
  it('does nothing swimming, in the air, at work or with arms full, and costs nothing then', () => {
    for (const o of [{ frame: FRAME.WATER }, { grounded: false }, { station: STATION.HELM }, { load: 1 }]) { const p = p0(o); S.silk.begin!(p, i0); expect(p.cool).toBe(0); expect(S.strawOut(p)).toBe(false); }
  });
  it('is gone when its time is up', () => { const p = p0(); S.silk.begin!(p, i0); for (let i = 0; i < S.STRAW.steps; i++) S.silk.during!(p, i0); expect(S.strawOut(p)).toBe(false); expect(S.silk.again!(p, i0)).toBe(false); });
  it('takes the likeness of whoever is under the crosshair, and packs it into one byte', () => {
    const eye = { x: 0, y: 1.56, z: 0 }, on = { x: 0, y: 0, z: 1 };
    expect(S.lookedAt(eye, on, 0, 1.5, 10)).toBeLessThan(S.lookedAt(eye, on, 0.8, 1.5, 10));
    expect(S.lookedAt(eye, on, 3, 1.5, 10)).toBe(Infinity); expect(S.lookedAt(eye, on, 0, 1.5, -10)).toBe(Infinity); expect(S.lookedAt(eye, on, 0, 1.5, S.LIKE.far + 1)).toBe(Infinity);
    for (const who of [0, 4, S.likeMan(0, 0), S.likeMan(1, 2)]) for (const item of [0, 3, 7]) { const n = S.packLike(who, item); expect(n).toBeLessThan(256); expect(S.likeOf(n)).toEqual({ who, item }); }
  });
  it('sends the false ships out to either side, never through us or one another, without a jump', () => {
    const from = { x: 10, z: 5, yaw: 1.1, speed: 7 }, a = { x: 0, z: 0, heading: 0 }, b = { ...a }, was = { ...a };
    for (let t = 0; t < S.FLEET.lasts; t += DT) {
      S.falseShip(from, 0, t, a); S.falseShip(from, 1, t, b);
      if (t) expect(Math.hypot(a.x - was.x, a.z - was.z) / DT).toBeLessThan(18);
      Object.assign(was, a);
      if (t > 3) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(30);
    }
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeCloseTo(S.FLEET.wide * 2, 1);
  });
  it('fools two gunners in three, until we fire or she is close', () => {
    const r = rng(3); let fooled = 0; for (let i = 0; i < 3000; i++) if (S.fooledBy(3, false, 60, r()) >= 0) fooled++;
    expect(fooled / 3000).toBeCloseTo(2 / 3, 1);
    expect(S.fooledBy(3, true, 60, 0.9)).toBe(-1); expect(S.fooledBy(3, false, 10, 0.9)).toBe(-1); expect(S.fooledBy(0, false, 60, 0.9)).toBe(-1); expect(S.fooledBy(2, false, 60, 0.9)).toBe(1);
  });
});

describe('Saffron', () => {
  it('spills the way she kicks it, further each moment, and not behind or on another deck', () => {
    const pot = { x: 0, y: 1.5, z: 0, yaw: 0 };
    expect(F.inSpill(pot, 2, { x: 0.8, y: 1.5, z: 8 })).toBe(true); expect(F.inSpill(pot, 0.1, { x: 0, y: 1.5, z: 8 })).toBe(false);
    expect(F.inSpill(pot, 2, { x: 0, y: 1.5, z: -2 })).toBe(false); expect(F.inSpill(pot, 2, { x: 3, y: 1.5, z: 5 })).toBe(false); expect(F.inSpill(pot, 2, { x: 0, y: -0.4, z: 5 })).toBe(false);
  });
  it('never lets a bite fell anybody', () => { for (let hp = 1; hp <= 100; hp++) { expect(F.bitten(hp)).toBeGreaterThanOrEqual(Math.min(hp, F.SUPPER.least)); expect(F.bitten(hp)).toBeLessThanOrEqual(hp); } expect(F.bitten(100)).toBe(85); });
  it('breathes ahead and not behind, and no further than it says', () => {
    const o = { x: 0, y: 1.5, z: 0 }, d = { x: 0, y: 0, z: 1 };
    expect(F.inBreath(o, d, { x: 0.5, y: 1, z: 5 }, 0.4)).toBe(true); expect(F.inBreath(o, d, { x: 0, y: 1, z: -2 }, 0.4)).toBe(false); expect(F.inBreath(o, d, { x: 0, y: 1, z: 9 }, 0.4)).toBe(false); expect(F.inBreath(o, d, { x: 5, y: 1, z: 5 }, 0.4)).toBe(false);
  });
});

describe('Juno', () => {
  it('lets everyone see Figs go, and lands him where he meant to', () => { expect(J.errand(2)).toBe(J.FIGS_DOES.least); expect(J.errand(30)).toBeCloseTo(2); expect(J.hop(20, 0)).toBe(0); expect(J.hop(20, 1)).toBe(0); expect(J.hop(20, 0.5)).toBeGreaterThan(2); });
  it('drives the family out sooner the more men are left to do it', () => {
    const stay = (men: number) => { let left: number = J.FAMILY.lasts, t = 0; while (left > 0) { left = J.chasedOut(left, men, DT); t += DT; } return t; };
    expect(stay(0)).toBeCloseTo(10, 0); expect(stay(3)).toBeLessThan(7); expect(stay(2)).toBeLessThan(stay(1)); expect(stay(9)).toBeCloseTo(stay(3), 1);
  });
});
