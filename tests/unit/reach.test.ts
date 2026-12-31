import { describe, expect, it } from 'vitest';
import { BTN, SHIPS, STATION, stationInReach } from '@dreadmates/shared';
import { TestRoom, idle } from './room.ts';

describe('the gun beside you', () => {
  it('is yours at the rail on every ship, though you look out to sea over it', () => {
    for (const d of SHIPS) for (const [i, c] of d.cannons.entries()) {
      if (c.kind === 'mortar') continue;
      const s = d.stations.find((o) => o.id === STATION.CANNON + i)!, out = c.side * Math.PI / 2;
      expect(stationInReach(d, { x: s.prop.x + c.side * 0.2, y: s.y, z: s.prop.z }, out)?.id, `${d.name} ${i}`).toBe(s.id);
      // A long step away he must turn to it, as before.
      expect(stationInReach(d, { x: s.prop.x + c.side * 1.2, y: s.y, z: s.prop.z }, out)?.id).not.toBe(s.id);
    }
  });

  it('does not hand you the wheel or the anchor behind your back', () => {
    for (const d of SHIPS) for (const id of [STATION.HELM, STATION.CAPSTAN]) {
      const s = d.stations.find((o) => o.id === id)!;
      expect(stationInReach(d, { x: s.prop.x, y: s.y, z: s.prop.z - 0.8 }, Math.PI)?.id, d.name).not.toBe(id);
    }
  });

  it('is manned with F in a real room, and the lever you look at still comes first', () => {
    const r = new TestRoom({ seed: 1, mates: 0 }), a = r.join('a'), d = r.room.ship, s = d.stations.find((o: { id: number }) => o.id === STATION.CANNON)!;
    // They walk to the rail, a little before or behind the gun, and stop there watching the sea.
    for (const z of [-0.75, 0.75]) {
      r.cheat('a', { at: [0, 0, 0], anchor: 1, sail: 0, speed: 0, place: [0.3, d.deck, s.prop.z + z] }); a.station = 0;
      for (let i = 0; i < 90; i++) r.step({ a: idle({ yaw: Math.PI / 2, mz: i < 80 ? 1 : 0 }) });
      expect(a.x).toBeGreaterThan(s.prop.x);
      r.step({ a: idle({ yaw: Math.PI / 2, buttons: BTN.USE }) });
      expect(a.station).toBe(STATION.CANNON);
    }
    for (const o of d.stations) if (o.y === d.deck && o.id < STATION.CANNON) { const yaw = 0.4; expect(stationInReach(d, { x: o.prop.x - Math.sin(yaw), y: o.y, z: o.prop.z - Math.cos(yaw) }, yaw)?.id).toBe(o.id); }
  });
});
