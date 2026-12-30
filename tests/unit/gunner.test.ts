import { describe, expect, it } from 'vitest';
import { BTN, FRAME, HERO, ORDER, STATION, meant, rng, stationById } from '@dreadmates/shared';
import { choose } from '../../server/src/brain/foes.ts';
import { TestRoom, idle } from './room.ts';

const gun = (p: any): boolean => p.station >= STATION.CANNON && p.station < STATION.CANNON + 4;
/** A person at the wheel, or wherever they are put, and a raider kept abreast. `side` is 1 for port. She does not sink, nor do we unless asked to. */
function fight(seed: number, options: { team?: number[]; cheat?: object } = {}) {
  const real = Math.random; Math.random = rng(seed);
  const r = new TestRoom({ seed, mates: 1 }), room = r.room, a = r.join('a', { hero: HERO.NIX, team: options.team }), bo = r.player('bo');
  r.cheat('a', { at: [0, 0, 0], anchor: 0, sail: 1, speed: 5, holdFire: true, station: STATION.HELM, foe: { far: 45, bearing: 1.5, heading: 0 }, ...options.cheat });
  const v = {
    r, room, a, bo, side: 1, close: 45, hands: {} as any, sink: false,
    step() {
      const s = room.sim, g = s.heading + v.side * Math.PI / 2;
      if (room.battle.foes[0].sailing) Object.assign(room.battle.foes[0], { x: s.x + Math.sin(g) * v.close, z: s.z + Math.cos(g) * v.close, heading: s.heading, speed: s.speed, flood: 0 });
      if (!v.sink) s.flood = Math.min(s.flood, 0.4);
      r.step({ a: v.hands.mx === undefined ? idle() : v.hands });
    },
    run(seconds: number, until?: () => boolean): number { for (let i = 0; i < seconds * 60; i++) { v.step(); if (until?.()) return i / 60; } return until ? Infinity : seconds; },
    /** Seconds in the next `seconds` with none of the mates at a gun. */
    empty(seconds: number): number { let n = 0; for (let i = 0; i < seconds * 60; i++) { v.step(); if (![...room.state.players.values()].some((p: any) => p.bot && gun(p))) n++; } return n / 60; },
    end() { Math.random = real; },
  };
  return v;
}
const with_ = (seed: number, options: Parameters<typeof fight>[1], work: (v: ReturnType<typeof fight>) => void): void => { const v = fight(seed, options); try { work(v); } finally { v.end(); } };

describe('with a person at the wheel in a fight', () => {
  it('Bo stays on the guns, holed or not, and follows her from side to side', () => with_(1, {}, (v) => {
    expect(v.run(9, () => gun(v.bo))).toBeLessThan(6);
    v.r.cheat('a', { breach: 4 });
    expect(v.empty(30)).toBeLessThan(0.5);
    expect(v.room.battle.openHoles).toBe(4);
    v.side = -1;
    expect(v.run(9, () => gun(v.bo) && v.room.ship.cannons[v.bo.station - STATION.CANNON].side === -1)).toBeLessThan(6);
    expect(v.empty(15)).toBeLessThan(0.5);
  }));
  it('as the only mate he says how long is left, and stays', () => with_(2, {}, (v) => {
    v.run(8); v.sink = true; v.r.cheat('a', { breach: 6, flood: 0.45 });
    let at = 0; const went = v.run(200, () => { if (gun(v.bo)) at++; return v.room.sim.flood >= 0.97; });
    expect(went).toBeLessThan(200);
    expect(at / (went * 60)).toBeGreaterThan(0.97);
    const cries = v.r.sent.filter((s) => s.type === 'say' && /seconds/.test(s.m.text)).map((s) => Number(/\d+/.exec(s.m.text)![0]));
    expect(cries.length).toBeGreaterThan(1); expect(cries.length).toBeLessThan(6);
    for (let i = 1; i < cries.length; i++) expect(cries[i]).toBeLessThan(cries[i - 1]);
  }));
  it('one of two mates keeps the guns while the other mends', () => with_(3, { team: [HERO.TULLY] }, (v) => {
    v.run(8); v.r.cheat('a', { breach: 2 });
    let bare = 0; const shut = v.run(60, () => { if (![...v.room.state.players.values()].some((p: any) => p.bot && gun(p))) bare++; return v.room.battle.openHoles === 0; });
    expect(shut).toBeLessThan(60); expect(bare / 60).toBeLessThan(1);
  }));
  it('an order takes him off them', () => with_(4, {}, (v) => {
    v.run(8); v.r.cheat('a', { breach: 2 }); v.room.brains.order(v.a, ORDER.MEND, -1);
    expect(v.run(60, () => v.room.battle.openHoles === 0)).toBeLessThan(45);
  }));
  it('he mends once a person has the gun', () => with_(5, {}, (v) => {
    v.run(8); v.r.cheat('a', { breach: 2 }); v.run(5); expect(gun(v.bo)).toBe(true);
    v.r.cheat('a', { station: v.bo.station }); v.bo.station = 0;
    expect(v.run(90, () => v.room.battle.openHoles === 0)).toBeLessThan(70);
  }));
});

describe('a person who wants what a mate holds', () => {
  it('has the gun on the very step they press F, each in turn, and Bo finds the next that bears', () => with_(6, {}, (v) => {
    v.r.join('b', { hero: HERO.ROOK }); v.run(8);
    const b = v.r.player('b'), took = new Set<number>();
    for (let k = 0; k < 2; k++) {
      v.run(8, () => gun(v.bo)); const id = v.bo.station, s = stationById(v.room.ship, id)!;
      // They run up from the middle of the ship and press as they get there.
      Object.assign(b, { station: 0, frame: FRAME.SHIP, x: s.x, y: s.y, z: s.z, vx: 0, vy: 0, vz: 0, load: 0, held: 0 });
      const yaw = Math.atan2(s.prop.x - s.x, s.prop.z - s.z);
      v.r.step({ b: idle({ yaw, buttons: BTN.USE }) });
      expect(b.station).toBe(id); expect(v.bo.station).not.toBe(id); took.add(id);
      expect(v.run(8, () => gun(v.bo))).toBeLessThan(6);
      expect(v.bo.station).not.toBe(id);
      expect(v.room.ship.cannons[v.bo.station - STATION.CANNON].side).toBe(1);
    }
    expect(took.size).toBe(2);
  }));
  it('has it free by the time they have walked up to it, without a key', () => with_(7, {}, (v) => {
    v.r.join('b', { hero: HERO.ROOK }); v.run(8, () => gun(v.bo)); v.run(3);
    const b = v.r.player('b'), id = v.bo.station, s = stationById(v.room.ship, id)!, yaw = Math.atan2(s.prop.x - s.x, s.prop.z - s.z);
    Object.assign(b, { station: 0, x: s.x - Math.sin(yaw) * 1.4, y: s.y, z: s.z, vx: 0, vz: 0 });
    for (let i = 0; i < 40; i++) v.r.step({ b: idle({ yaw, mz: 1 }) });
    expect(v.bo.station).not.toBe(id);
  }));
  it('has the wheel, the sail and the anchor in the same way', () => {
    for (const id of [STATION.HELM, STATION.SAIL, STATION.CAPSTAN]) with_(8, {}, (v) => {
      const s = stationById(v.room.ship, id)!, yaw = Math.atan2(s.prop.x - s.x, s.prop.z - s.z);
      Object.assign(v.a, { station: 0, x: s.x, y: s.y, z: s.z, vx: 0, vz: 0, held: 0 }); v.bo.station = id;
      v.r.step({ a: idle({ yaw, buttons: BTN.USE }) });
      expect(v.a.station).toBe(id); expect(v.bo.station).not.toBe(id);
    });
  });
});

describe('the mark', () => {
  const ship = (id: number, x: number, z: number, flood = 0, boarded = false) => ({ id, x, z, flood, boarded });
  it('comes before danger, and without one the nearest that still floats well is the most dangerous', () => {
    const near = ship(0, 40, 0), far = ship(1, 90, 0), us = { x: 0, z: 0 };
    expect(choose([near, far], -1, us, undefined)).toBe(near);
    expect(choose([near, far], 1, us, near)).toBe(far);
    expect(choose([ship(0, 60, 0, 0.9), far], -1, us, undefined)).toBe(far);
    // And one who has mended and pumped herself dry counts as before.
    const hers = ship(0, 60, 0, 0.9); hers.flood = 0.1; expect(choose([hers, far], -1, us, undefined)).toBe(hers);
    // They do not change their minds over a few metres.
    const at = ship(0, 50, 0); expect(choose([at, ship(1, 45, 0)], -1, us, at)).toBe(at);
    expect(choose([], 0, us, undefined)).toBeUndefined();
    // The guns leave alone the one with friends aboard, marked or not.
    expect(choose([ship(0, 40, 0, 0, true), far], 0, us, undefined, true)).toBe(far);
  });
  it('sends every shot at the one marked, of two abeam, until she is gone', () => with_(9, { team: [HERO.EMBER] }, (v) => {
    const brains = v.room.brains, two = v.room.battle.foes[1], step = v.step;
    // The second raider keeps 60 metres off and well ahead of the first.
    v.r.cheat('a', { foe2: { far: 60, bearing: 0.95, heading: 0 } });
    v.step = () => { const s = v.room.sim, g = s.heading + 0.95; if (two.sailing) Object.assign(two, { x: s.x + Math.sin(g) * 60, z: s.z + Math.cos(g) * 60, heading: s.heading, speed: s.speed, flood: 0 }); step(); };
    v.run(9); expect(brains.target.id).toBe(0);
    brains.mark(7); expect(v.room.state.mark).toBe(0);
    brains.mark(1); v.run(3); expect(v.room.state.mark).toBe(2); expect(brains.target.id).toBe(1);
    v.r.sent.length = 0; v.run(15);
    const shots = v.r.sent.filter((s) => s.type === 'fire' && s.m.ship === 0);
    expect(shots.length).toBeGreaterThan(3);
    for (const { m } of shots) {
      // Allowing for the way of the ship, which the ball keeps.
      const s = v.room.sim, way = Math.atan2(m.vx - Math.sin(s.heading) * s.speed, m.vz - Math.cos(s.heading) * s.speed) - s.heading;
      expect(Math.abs(Math.atan2(Math.sin(way - 0.95), Math.cos(way - 0.95)))).toBeLessThan(0.45);
    }
    v.room.battle.gone(two, 50); v.run(0.2); expect(v.room.state.mark).toBe(0); expect(brains.target.id).toBe(0);
  }));
  it('is answered in a word, once', () => with_(10, {}, (v) => {
    v.run(5); v.room.brains.mark(0); v.room.brains.mark(0); v.run(2);
    expect(v.r.sent.filter((s) => s.type === 'say' && /Marked|I see her/.test(s.m.text)).length).toBe(1);
  }));
  it('is meant by looking her way, near enough, and not by looking past her or through a rock', () => {
    const eye = { x: 0, y: 4, z: 0 }, look = (yaw: number, pitch = 0) => ({ x: Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: Math.cos(yaw) * Math.cos(pitch) });
    const ships = [{ x: 0, y: 1.5, z: 60 }, { x: 40, y: 1.5, z: 60 }];
    expect(meant(eye, look(0), ships, 2, 1400)).toBe(0); expect(meant(eye, look(0.6), ships, 2, 1400)).toBe(1);
    expect(meant(eye, look(0.1), [{ x: 0, y: 1.5, z: 200 }], 1, 1400)).toBe(0);
    expect(meant(eye, look(0.25), [{ x: 0, y: 1.5, z: 200 }], 1, 1400)).toBe(-1);
    expect(meant(eye, look(Math.PI), ships, 2, 1400)).toBe(-1); expect(meant(eye, look(0, -1.2), ships, 2, 1400)).toBe(-1);
    // From astern the view looks down over the ship.
    expect(meant({ x: 0, y: 11, z: -18 }, look(0, -0.25), ships, 2, 1400)).toBe(0);
  });
});
