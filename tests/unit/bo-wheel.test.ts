import { describe, expect, it } from 'vitest';
import { BTN, FRAME, ORDER, STATION, stationById } from '@dreadmates/shared';
import { TestRoom, idle } from './room.ts';

const gun = (p: any): boolean => p.station >= STATION.CANNON && p.station < STATION.CANNON + 4;
/** Under way with Bo at the wheel. */
function sail(cheat: object = {}, team?: number[]) {
  const r = new TestRoom({ seed: 5, mates: 1 }), room = r.room, a = r.join('a', { hero: 3, team }), bo = r.player('bo');
  r.cheat('a', { at: [0, 0, 1], anchor: 0, sail: 1, speed: 6, ...cheat });
  r.run(4); expect(bo.station).toBe(STATION.HELM);
  /** Seconds of the next few in which he is off it. */
  const off = (seconds: number, hands = () => idle()) => { let n = 0; for (let i = 0; i < seconds * 60; i++) { r.step({ a: hands() }); if (bo.station !== STATION.HELM) n++; } return n / 60; };
  /** Somebody a step short of the wheel, and which way they must look. */
  const by = (short = 0) => { const s = stationById(room.ship, STATION.HELM)!, yaw = Math.atan2(s.prop.x - s.x, s.prop.z - s.z); Object.assign(a, { frame: FRAME.SHIP, station: 0, x: s.x - Math.sin(yaw) * short, y: s.y, z: s.z - Math.cos(yaw) * short, vx: 0, vz: 0, load: 0, held: 0 }); return yaw; };
  return { r, room, a, bo, off, by };
}
const abeam = { holdFire: true, foe: { far: 45, bearing: 1.5, heading: 1 } };

describe('Bo and the wheel', () => {
  it('is his however near somebody comes, whether they walk up, stand there or look at it, until they press F', () => {
    const v = sail(), yaw = v.by(1.6);
    expect(v.off(1.5, () => idle({ yaw, mz: 1 }))).toBe(0);
    v.by(); expect(v.off(6, () => idle({ yaw }))).toBe(0);
    v.by(); v.r.step({ a: idle({ yaw, buttons: BTN.USE }) });
    expect(v.a.station).toBe(STATION.HELM); expect(v.bo.station).not.toBe(STATION.HELM);
  });
  it('he does not leave for a gun, nor for a hole that can wait, with a raider beside us', () => {
    const v = sail(abeam); expect(v.off(25)).toBe(0);
    v.r.cheat('a', { breach: 1 }); expect(v.off(8)).toBe(0);
  });
  it('he leaves it to save a ship that is about to go down, and when he is told to', () => {
    const v = sail(abeam); v.r.cheat('a', { breach: 5, flood: 0.5 }); expect(v.off(15)).toBeGreaterThan(5);
    const w = sail(abeam); w.room.brains.order(w.a, ORDER.GUNS, w.bo.slot); w.r.run(8); expect(gun(w.bo)).toBe(true);
  });
  it('he mans a gun when somebody else steers and a raider comes near, and takes the wheel again after them', () => {
    const v = sail(), yaw = v.by(); v.r.step({ a: idle({ yaw, buttons: BTN.USE }) }); v.r.run(6); expect(gun(v.bo)).toBe(false);
    v.r.cheat('a', abeam); let at = false; for (let i = 0; i < 9 * 60 && !at; i++) { v.r.step(); at = gun(v.bo); } expect(at).toBe(true);
    v.r.step({ a: idle({ buttons: BTN.USE }) }); expect(v.a.station).toBe(STATION.NONE);
    v.r.run(7); expect(v.bo.station).toBe(STATION.HELM);
  });
});
