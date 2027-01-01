import { describe, expect, it } from 'vitest';
import { BTN, LINEUP, PLAYER, STATION, floorAt, stationById, stationInReach } from '@dreadmates/shared';
import { TestRoom, idle } from './room.ts';

const press = (r: TestRoom, buttons: number, over = {}): void => { r.step({ a: idle({ buttons, ...over }) }); r.step({ a: idle(over) }); };

describe('the anchor', () => {
  it('has its lever aft of the wheel, within a step of the helmsman, on every ship', () => {
    for (const d of LINEUP) {
      const helm = stationById(d, STATION.HELM)!, lever = stationById(d, STATION.CAPSTAN)!;
      expect(lever.prop.z, d.name).toBeLessThan(helm.prop.z - 0.8);
      expect(Math.hypot(lever.prop.x - helm.x, lever.prop.z - helm.z), d.name).toBeLessThan(1.1);
      // From where he stands he need only turn to it, and there is deck to stand on beside it.
      expect(stationInReach(d, helm, Math.atan2(lever.prop.x - helm.x, lever.prop.z - helm.z))?.id, d.name).toBe(STATION.CAPSTAN);
      expect(stationInReach(d, helm, 0)?.id, d.name).toBe(STATION.HELM);
      expect(Math.abs(floorAt(d, lever.x, lever.z, lever.y) - d.quarterdeck), d.name).toBeLessThan(PLAYER.step);
    }
  });

  it('answers C at the wheel, up and down, without the wheel being let go', () => {
    const r = new TestRoom({ seed: 2 }), a = r.join('a'), { sim } = r.room;
    r.cheat('a', { at: [0, 0, 0], anchor: 0, speed: 0, sail: 0, station: STATION.HELM });
    press(r, BTN.DIVE); r.run(1); expect(sim.anchor).toBe(1); expect(a.station).toBe(STATION.HELM);
    press(r, BTN.DIVE); r.run(1); expect(sim.anchor).toBe(0); expect(a.station).toBe(STATION.HELM);
    // Dropped at full speed with W still down it holds, until W is pressed afresh.
    r.run(3, { a: idle({ mz: 1 }) }); press(r, BTN.DIVE, { mz: 1 }); r.run(2, { a: idle({ mz: 1 }) }); expect(sim.anchor).toBe(1);
    r.run(0.5); r.run(1, { a: idle({ mz: 1 }) }); expect(sim.anchor).toBe(0);
  });

  it('is not let go again by Bo when his press crosses ours, nor when we raise it as he ties up', () => {
    const r = new TestRoom({ seed: 2, mates: 1 }), a = r.join('a'), { room } = r, bo = r.player('bo'), lever = stationById(room.ship, STATION.CAPSTAN)!;
    r.cheat('a', { at: [0, 0, 0], anchor: 1, speed: 0 }); room.bo.sail(0, false);
    room.weigh(0);
    Object.assign(bo, { x: lever.x, y: lever.y, z: lever.z, yaw: Math.PI, station: 0, load: 0 });
    room.use(bo); expect(room.haulTo).toBe(0);
    const harbour = new TestRoom({ seed: 2, mates: 1 }), hers = harbour.join('a');
    const isle = harbour.room.bo; harbour.run(1); harbour.cheat('a', { anchor: 0.9 });
    isle.go((harbour.room.bo.docked(harbour.room.ship, harbour.room.sim))!, false); harbour.room.sim.anchor = 0.9;
    harbour.room.haulAnchor(hers); harbour.run(30); expect(harbour.room.sim.anchor).toBe(0);
    expect(a.slot).toBe(0);
  });

  it('stays up by itself from leaving harbour, through stopping at sea and a raid, until she sinks and after', () => {
    for (const level of [4, 1, 2]) {
      const r = new TestRoom({ seed: 4 + level, mates: 1, level, storm: 0.4 }), { room } = r; r.join('a', { hero: 3, team: [1, 2] });
      const s = room.sim; let down = 0;
      const sail = (seconds: number) => { for (let i = 0; i < seconds * 60; i++) { r.step(); if (s.anchor > 0.01 || room.haulTo === 1) down++; } };
      r.run(2); expect(s.anchor).toBe(1);
      room.bo.sail(1.2, false); room.brains.sailed('sail'); r.run(20); expect(s.anchor, `${level} never weighed`).toBe(0);
      sail(25);
      room.bo.stop(false); room.brains.sailed('stop'); sail(40); expect(s.speed).toBeLessThan(0.6);
      r.cheat('a', { foe: { far: 90, bearing: 1.2, heading: 1 }, holdFire: true }); sail(40);
      r.cheat('a', { holed: 5 }); room.battle.foes[0].flood = 0.97; sail(40); expect(room.battle.foes[0].sailing).toBe(false);
      sail(60);
      expect(down, `ship ${level}`).toBe(0);
    }
  });
});
