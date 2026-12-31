import { describe, expect, it } from 'vitest';
import { BTN, FOE_MEN, FRAME, LOOT, PLAYER, RAIDER, STATION, VERB, deckHeight, hullHalfWidth, isClimbing, shipToWorld, floatsFor, stepPlayer, worldY } from '@dreadmates/shared';
import { DT, TestRoom, idle } from './room.ts';

/** Out at sea with the raider lying alongside, `gap` metres of water between the two hulls, and nobody shooting. */
function alongside(gap = 1.5, speed = 0) {
  const room = new TestRoom(), a = room.join('a'), r = room.room;
  room.cheat('a', { at: [0, 0, 0], anchor: speed ? 0 : 1, sail: speed ? 1 : 0, speed, pace: speed ? 1 : 0, holdFire: true, foe: { far: 60, bearing: 1.57, heading: 0 } });
  const f = r.battle.foes[0], off = r.ship.beam + RAIDER.beam + gap;
  // Held beside us: what is tried here is the crossing, not her captain.
  const hold = () => { Object.assign(f, { x: r.sim.x + Math.cos(r.sim.heading) * off, z: r.sim.z - Math.sin(r.sim.heading) * off, heading: r.sim.heading, speed: r.sim.speed, turn: r.sim.turn, sail: r.sim.sail, wheel: 0 }); };
  hold(); room.step();
  const at = (p: any) => {
    if (p.frame === FRAME.SHIP) return { ...shipToWorld(r.pose, p.x, p.y, p.z, { x: 0, y: 0, z: 0 }) };
    if (p.frame === FRAME.FOE) return { ...shipToWorld(r.battle.foes[0].pose, p.x, p.y, p.z, { x: 0, y: 0, z: 0 }) };
    return { x: p.x, y: p.frame === FRAME.WATER ? worldY(p.y, r.sea.height(p.x, p.z)) : p.y, z: p.z };
  };
  return { room, r, a, f, hold, at };
}
const LEFT = Math.PI / 2;
/** Steps with one input until something is true. Checks that nothing ever moves them faster than their own legs, the climb and the ships can. */
function until(w: ReturnType<typeof alongside>, i: Parameters<typeof idle>[0], done: () => boolean, most = 600): number {
  let n = 0, was = w.at(w.a), frame = w.a.frame;
  for (; n < most && !done(); n++) {
    w.hold(); w.room.step({ a: idle(i) });
    const now = w.at(w.a), far = Math.hypot(now.x - was.x, now.y - was.y, now.z - was.z);
    const own = Math.hypot(w.a.vx, w.a.vy, w.a.vz) * DT + w.r.sim.speed * DT;
    expect(far, `step ${n}, frame ${frame} to ${w.a.frame}`).toBeLessThan(own + 0.25);
    was = now; frame = w.a.frame;
  }
  return n;
}

describe('boarding the raider', () => {
  it('is done by swimming to her side, and getting home again the same way', () => {
    const w = alongside(6);
    // Between the two, nearer to her.
    const side = shipToWorld(w.r.battle.foes[0].pose, -(RAIDER.beam + 1.4), 0, RAIDER.widest, { x: 0, y: 0, z: 0 });
    Object.assign(w.a, { frame: FRAME.WATER, x: side.x, y: PLAYER.float, z: side.z, station: STATION.NONE });
    until(w, { mz: 1, yaw: LEFT }, () => w.a.frame === FRAME.FOE);
    expect(w.a.station).toBe(STATION.CLIMB_HULL);
    until(w, {}, () => w.a.grounded);
    expect(w.a.y).toBeGreaterThan(RAIDER.deck - 0.01); expect(Math.abs(w.a.x)).toBeLessThan(hullHalfWidth(RAIDER, w.a.z));
    // Back over her rail, and the water between.
    until(w, { mz: 1, yaw: -LEFT, buttons: BTN.JUMP }, () => w.a.frame === FRAME.WATER);
    until(w, { mz: 1, yaw: -LEFT }, () => w.a.frame === FRAME.SHIP);
    until(w, {}, () => w.a.grounded);
    expect(w.a.frame).toBe(FRAME.SHIP);
  });
  it.each([[0.6, 0], [1.6, 0], [1.6, 7]])('is done by jumping across %s metres of water at %s m/s, with a run at the rail', (gap, speed) => {
    const w = alongside(gap, speed);
    Object.assign(w.a, { x: 0, y: w.r.ship.deck, z: 0.6, station: STATION.NONE, grounded: true });
    let n = 0;
    until(w, { mz: 1, yaw: LEFT }, () => ++n > 25 || w.a.x > w.r.ship.beam - 1.1);
    until(w, { mz: 1, yaw: LEFT, buttons: BTN.JUMP }, () => w.a.frame !== FRAME.SHIP, 240);
    expect(w.a.frame).toBe(FRAME.FOE);
    until(w, { mz: 1, yaw: LEFT }, () => w.a.grounded && !isClimbing(w.a.station), 200);
    expect(w.a.frame).toBe(FRAME.FOE); expect(w.a.y).toBeGreaterThan(deckHeight(RAIDER, w.a.z) - 0.05);
  });
  it('steps you on her deck exactly as your own machine does, from any input', () => {
    const w = alongside(4);
    Object.assign(w.a, { frame: FRAME.FOE, x: 0, y: RAIDER.deck, z: 0.6, station: STATION.NONE, grounded: true });
    const q = { ...w.a.toJSON() }, held = { x: 0, y: 0, z: 0 };
    for (let i = 0; i < 400; i++) {
      const input = idle({ mz: 1, mx: i % 50 < 20 ? 1 : 0, yaw: (i * 0.031) % 6.28, buttons: i % 70 === 0 ? BTN.JUMP : 0 });
      // Her men are held where they stand: a blow that shoves you is not something your own machine can know of.
      for (let n = 0; n < FOE_MEN; n++) w.f.crew.feel(n, VERB.HOLD, 1, 1, 0, held);
      w.hold(); w.room.step({ a: input }); stepPlayer(w.r.ship, q, input, DT);
      if (w.a.frame !== FRAME.FOE) break;
      for (const k of ['x', 'y', 'z'] as const) expect(w.a[k]).toBeCloseTo(q[k], 3);
    }
  });
  it('lets you off gently when she goes down under you, or sails out of the world', () => {
    for (const end of ['sinks', 'gone']) {
      const w = alongside(4);
      Object.assign(w.a, { frame: FRAME.FOE, x: 0.5, y: RAIDER.deck, z: 0.6, station: STATION.NONE, grounded: true });
      until(w, {}, () => w.a.grounded, 10);
      if (end === 'sinks') { w.f.flood = 0.99; w.hold(); w.room.step(); w.f.flood = 1; } else w.r.battle.gone(w.r.battle.foes[0], 99);
      until(w, {}, () => w.a.frame === FRAME.WATER, 3600);
      expect(w.a.frame, end).toBe(FRAME.WATER);
      if (end === 'sinks') expect(w.a.y).toBeLessThan(-0.8);
    }
  });
  // A friend, a mate the machine plays, one who is down, one whose line has dropped, one on her side: she must keep none of them.
  it.each(['stands', 'down', 'gone from the line', 'climbs her side', 'a mate', 'a mate who is down'])('keeps nobody when she goes: one who %s', (who) => {
    for (const end of ['sinks', 'taken', 'gone']) {
      const w = alongside(4), r = w.r as any;
      const mate = who.startsWith('a mate'), p = mate ? [...r.state.players.values()].find((q: any) => q.bot) as any : w.a;
      expect(p, 'nobody to put aboard').toBeTruthy();
      Object.assign(p, { frame: FRAME.FOE, x: 0.5, y: deckHeight(RAIDER, 0.6), z: 0.6, station: STATION.NONE, grounded: true });
      if (who.includes('down')) { r.state.hp[p.slot] = 0; p.station = STATION.DOWN; }
      if (who === 'climbs her side') Object.assign(p, { station: STATION.CLIMB_HULL, x: hullHalfWidth(RAIDER, 0.6), y: 0.6, grounded: false });
      if (who === 'gone from the line') w.room.join('b'), r.onDrop({ sessionId: 'a' });
      w.hold(); w.room.step();
      if (end === 'taken') r.battle.strike(r.battle.foes[0]); else if (end === 'gone') r.battle.gone(r.battle.foes[0], 99); else { w.f.flood = 0.99; w.room.step(); w.f.flood = 1; }
      let n = 0, deep = 0;
      // As long as a dry prize floats, and time to go down.
      const most = (floatsFor(0) + 30) / DT;
      for (; n < most && (p.frame === FRAME.FOE || r.state.foes[0].is); n++) {
        w.room.step();
        if (p.frame === FRAME.FOE) deep = Math.min(deep, w.at(p).y - r.sea.height(w.at(p).x, w.at(p).z));
      }
      expect(r.state.foes[0].is, `${end}: she never went`).toBe(0);
      expect(p.frame, end).not.toBe(FRAME.FOE);
      expect(deep, `${end}: dragged under`).toBeGreaterThan(-1.6);
      // And they are somewhere real, near the top of the water, not left hanging in the air or on their way to the bottom.
      if (p.frame === FRAME.WATER && !mate) expect(p.y, end).toBeGreaterThan(-3);
    }
  });
  it('sets what you carry down on her deck, and leaves it on the sea beside her when she goes, not in the middle of nowhere', () => {
    const w = alongside(4);
    Object.assign(w.a, { frame: FRAME.FOE, x: 0.5, y: RAIDER.deck, z: 0.6, station: STATION.NONE, grounded: true });
    w.r.haul.give(w.a, LOOT.BARREL);
    const slot = w.r.state.loot.findIndex((l: any) => l.by === w.a.slot + 1), a = w.r.state.loot[slot];
    w.room.step({ a: idle({ buttons: BTN.USE }) });
    expect(w.a.load).toBe(0); expect(a.by).toBe(0); expect(a.frame).toBe(FRAME.FOE);
    expect(Math.hypot(a.x - 0.5, a.z - 0.6)).toBeLessThan(2); expect(Math.abs(a.y - deckHeight(RAIDER, a.z))).toBeLessThan(0.1);
    w.f.flood = 0.99; w.room.step(); w.f.flood = 1;
    for (let n = 0; n < 6000 && a.frame === FRAME.FOE; n++) w.room.step();
    expect(a.kind).toBe(LOOT.BARREL); expect(a.frame).toBe(FRAME.WATER);
    expect(Math.hypot(a.x - w.f.pose.x, a.z - w.f.pose.z)).toBeLessThan(RAIDER.beam + 2);
  });
});
