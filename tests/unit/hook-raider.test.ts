import { describe, expect, test } from 'vitest';
import { BTN, FRAME, HERO, HOOK, LOAD, LOOT, RAIDER, STATION, deckHeight, hullHalfWidth, onDeck, railTop, shipToWorld, stepPlayer, worldY, yardAngle, type PlayerInput } from '@dreadmates/shared';
import { DT, TestRoom, idle } from './room.ts';

const Q = BTN.ABILITY, SAILING = 1, SINKING = 2, TAKEN = 3;
const vec = () => ({ x: 0, y: 0, z: 0 });

/** Rook out at sea, the raider lying `gap` metres off his ship's right side. `turn` swings both ships round, `yaw` is how much further round she points. */
function beside(gap = 5, speed = 0, wheel = 0, yaw = 0, options: object = {}) {
  const room = new TestRoom(options), a = room.join('a', { hero: HERO.ROOK }), r = room.room, f = r.battle.foes[0];
  room.cheat('a', { at: [0, 0, 0], anchor: speed ? 0 : 1, sail: speed ? 1 : 0, speed, pace: speed ? 1 : 0, wheel, holdFire: true, mates: false, foe: { far: 60, bearing: 1.57, heading: 0 } });
  const off = r.ship.beam + RAIDER.beam + gap;
  /** Laid beside us, then left to sail as she will. */
  const lay = () => { Object.assign(f, { x: r.sim.x + Math.cos(r.sim.heading) * off, z: r.sim.z - Math.sin(r.sim.heading) * off, heading: r.sim.heading + yaw, speed: r.sim.speed, sail: r.sim.sail, wheel: r.sim.wheel, turn: r.sim.turn }); };
  const step = (i: Partial<PlayerInput> = {}, held = true) => { if (held) lay(); room.step({ a: idle(i) }); };
  const at = (p: any) => {
    const h = r.hullOf(p.frame);
    return h ? shipToWorld(h.pose, p.x, p.y, p.z, vec()) : { x: p.x, y: p.frame === FRAME.WATER ? worldY(p.y, r.sea.height(p.x, p.z)) : p.y, z: p.z };
  };
  /** The crosshair on a point of the raider's, and the key. */
  const aim = (x: number, y: number, z: number, over: Partial<PlayerInput> = {}) => {
    const to = shipToWorld(r.battle.foes[0].pose, x, y, z, vec()), me = at(a), dx = to.x - me.x, dy = to.y - me.y - 1.54, dz = to.z - me.z, yaw = Math.atan2(dx, dz);
    return { aimYaw: yaw, aimPitch: Math.atan2(dy, Math.hypot(dx, dz)), yaw: yaw - (r.hullOf(a.frame)?.pose.heading ?? 0), buttons: Q, ...over };
  };
  const rail = () => aim(-hullHalfWidth(RAIDER, 0), railTop(RAIDER, 0), 0), yard = () => {
    const long = RAIDER.sail.half * 0.94, turn = yardAngle(f.trim);
    return aim(RAIDER.mast.x - long * Math.cos(turn), RAIDER.sail.yard, RAIDER.mast.z + long * Math.sin(turn));
  };
  /** She fills, and goes. */
  const founder = () => { f.flood = 0.999; for (let n = 0; n < 200 && r.state.foes[0].is !== SINKING; n++) { f.flood = Math.max(f.flood, 0.999) + 0.0005; step(); } };
  const stand = () => { room.cheat('a', { place: [r.ship.beam - 0.9, r.ship.deck, 0.4] }); for (let n = 0; n < 20; n++) step(); };
  lay(); room.step(); stand();
  return { room, r, a, f, lay, step, at, aim, rail, yard, founder };
}
type World = ReturnType<typeof beside>;
/** Steps until something is so, and checks they are never moved by anything but their own way, the ship's and the rope. */
function until(w: World, done: () => boolean, i: Partial<PlayerInput> = {}, held = true, most = 400): number {
  let n = 0, was = w.at(w.a);
  for (; n < most && !done(); n++) {
    w.step(i, held);
    const now = w.at(w.a), far = Math.hypot(now.x - was.x, now.y - was.y, now.z - was.z);
    expect(far, `step ${n}, frame ${w.a.frame}, station ${w.a.station}`).toBeLessThan((Math.hypot(w.a.vx, w.a.vy, w.a.vz) + w.r.sim.speed + w.f.speed) * DT + 0.25);
    was = now;
  }
  expect(n, 'it never came to that').toBeLessThan(most);
  return n;
}
const landed = (w: World) => () => w.a.frame === FRAME.FOE && w.a.station === STATION.NONE && w.a.grounded;

describe('the hook and the raider', () => {
  test.each([
    ['lying still', 5, 0, 0, 0], ['a long throw', 14, 0, 0, 0], ['both under way', 5, 7, 0, 0], ['both turning', 6, 7, 0.8, 0], ['bows on to us', 9, 0, 0, -1.2],
  ])('takes Rook over her rail and onto her deck: %s', (_, gap, speed, wheel, yaw) => {
    const w = beside(gap, speed, wheel, yaw), was = w.at(w.a);
    w.step(w.rail());
    expect([w.a.frame, w.a.station, w.a.hook]).toEqual([FRAME.FOE, STATION.ROPE, HOOK.HAUL]);
    // Handed over where he stood.
    const now = w.at(w.a);
    expect(Math.hypot(now.x - was.x, now.y - was.y, now.z - was.z)).toBeLessThan((w.r.sim.speed + 1) * DT + 0.15);
    until(w, landed(w));
    expect(Math.abs(w.a.x)).toBeLessThan(hullHalfWidth(RAIDER, w.a.z));
    expect(w.a.y).toBeGreaterThan(deckHeight(RAIDER, w.a.z) - 0.05);
  });
  // Many seas, and not one: at the longest throw her men have only just too little time to reach the line and cut it.
  test.each([10, 12, 14])('brings him over from %i metres of water, whatever the sea', (gap) => {
    const short: number[] = [];
    for (let seed = 1; seed <= 20; seed++) {
      const w = beside(gap, 0, 0, 0, { seed }), done = landed(w);
      w.step(w.rail());
      let n = 0; for (; n < 400 && !done(); n++) w.step();
      if (n >= 400) short.push(seed);
    }
    expect(short).toEqual([]);
  });
  test('holds while she turns away on her own, from the throw to the landing', () => {
    const w = beside(5, 7);
    w.step(w.rail());
    Object.assign(w.f, { wheel: 1 });
    const from = w.f.heading;
    until(w, landed(w), {}, false);
    expect(Math.abs(w.f.heading - from)).toBeGreaterThan(0.02);
  });
  test('swings from her yard, wherever it is trimmed, and lets go with the way he had', () => {
    const w = beside(3);
    w.f.trim = 0.9; w.step();
    w.step(w.yard());
    expect(w.a.hook).toBe(HOOK.SWING);
    // It holds where the end of the yard really is.
    expect(Math.abs(w.a.az - RAIDER.mast.z)).toBeCloseTo(RAIDER.sail.half * 0.94 * Math.sin(yardAngle(0.9)), 3);
    until(w, () => w.a.knack === 0);
    until(w, () => Math.hypot(w.a.vx, w.a.vz) > 4, { mz: 1, yaw: Math.PI / 2 });
    w.step({ buttons: BTN.JUMP });
    expect([w.a.station, w.a.hook]).toEqual([STATION.NONE, HOOK.FLUNG]);
    until(w, () => w.a.hook !== HOOK.FLUNG);
  });
  test('brings him home from her deck, over our own rail', () => {
    const w = beside(5);
    w.room.cheat('a', { aboard: [-RAIDER.beam + 0.9, 0.4] }); w.step();
    const d = w.r.ship, to = shipToWorld(w.r.pose, d.beam, railTop(d, w.a.z), w.a.z, vec()), me = w.at(w.a), dx = to.x - me.x, dz = to.z - me.z;
    w.step({ aimYaw: Math.atan2(dx, dz), aimPitch: Math.atan2(to.y - me.y - 1.54, Math.hypot(dx, dz)), buttons: Q });
    expect([w.a.frame, w.a.station]).toEqual([FRAME.SHIP, STATION.ROPE]);
    until(w, () => w.a.grounded && w.a.station === STATION.NONE);
    expect(w.a.frame).toBe(FRAME.SHIP);
  });
  test('she strikes when he stands on her deck, not while the hook is in the air', () => {
    const w = beside(12);
    w.room.cheat('a', { fell: 63 });
    w.step(w.rail());
    until(w, () => { if (w.a.station === STATION.ROPE) expect(w.r.state.foes[0].is).toBe(SAILING); return w.r.state.foes[0].is !== SAILING; });
    expect(w.r.state.foes[0].is).toBe(TAKEN);
  });
  test('a ship that has struck can be hooked, and striking leaves him on the rope', () => {
    const w = beside(5);
    w.step(w.rail()); w.r.battle.strike(w.r.battle.foes[0]); w.step();
    expect([w.a.frame, w.a.station]).toEqual([FRAME.FOE, STATION.ROPE]);
    until(w, landed(w));
    const v = beside(5);
    v.r.battle.strike(w.r.battle.foes[0]); v.step(); v.step(v.rail());
    until(v, landed(v));
  });
  test('one that is going down cannot be hooked', () => {
    const w = beside(5);
    w.f.flood = 1; w.step(); w.step();
    expect(w.r.state.foes[0].is).toBe(SINKING);
    w.step(w.rail());
    expect(w.a.frame).toBe(FRAME.SHIP);
  });
  test.each(['in the air', 'hauling', 'swinging'])('when she goes down with the hook %s he is let off, and not dragged under', (when) => {
    const w = beside(8);
    w.step(when === 'swinging' ? w.yard() : w.rail());
    if (when !== 'in the air') until(w, () => w.a.knack === 0);
    if (when === 'hauling') for (let n = 0; n < 8; n++) w.step();
    w.founder();
    until(w, () => w.r.state.foes[0].is === 0, {}, true, 6000);
    w.step();
    expect(w.a.frame).not.toBe(FRAME.FOE);
    expect([w.a.station === STATION.ROPE, w.a.hook === HOOK.SWING || w.a.hook === HOOK.HAUL]).toEqual([false, false]);
  });
  test('when she goes down he lets go of her yard once he is chest deep', () => {
    const w = beside(8);
    w.step(w.yard()); until(w, () => w.a.knack === 0);
    w.founder();
    let least = 9;
    until(w, () => { if (w.a.frame === FRAME.FOE) { const p = w.at(w.a); least = Math.min(least, p.y - w.r.sea.height(p.x, p.z)); } return w.a.frame !== FRAME.FOE; }, {}, true, 6000);
    expect(least).toBeGreaterThan(-1.3);
    expect([w.a.station, w.a.hook]).toEqual([STATION.NONE, HOOK.NONE]);
  });
  test('she does not sail out of the world with him on the rope', () => {
    const w = beside(8);
    w.step(w.yard()); until(w, () => w.a.knack === 0);
    w.r.battle.done = true; w.r.battle.away = 1e4;
    for (let n = 0; n < 30; n++) w.step();
    expect([w.r.state.foes[0].is, w.a.station]).toEqual([SAILING, STATION.ROPE]);
  });
  test('brings loot in from the sea to her deck', () => {
    const w = beside(12);
    w.room.cheat('a', { aboard: [-RAIDER.beam + 0.9, 0.4] }); w.step();
    const side = shipToWorld(w.r.battle.foes[0].pose, -RAIDER.beam - 7, 0, 0.4, vec());
    w.room.cheat('a', { afloat: [LOOT.BARREL, side.x, side.z] });
    w.step(w.aim(-RAIDER.beam - 7, 0.2, 0.4));
    until(w, () => w.a.load === LOAD.BARREL, {}, true, 200);
    expect(onDeck(w.a.frame)).toBe(true);
  });
  test('his own screen and the server agree from the word on, 150 ms behind', () => {
    const w = beside(6, 7, 0.5), d = w.r.ship;
    w.room.cheat('a', { fell: 63 }); // Nobody there to shove him about.
    const press = idle(w.rail()), wait = idle({ yaw: press.yaw }), mine = { ...w.a.toJSON() } as any;
    w.lay(); w.room.step({ a: press }); stepPlayer(d, mine, press, DT);
    const word = { ...w.a.toJSON() } as any;
    expect(word.frame).toBe(FRAME.FOE);
    // His screen has him on his own deck till the word is there, and the hook is still in the air when it is.
    for (let n = 0; n < 9; n++) { w.step(wait); stepPlayer(d, mine, wait, DT); stepPlayer(d, word, wait, DT); }
    expect(word.knack).toBeGreaterThan(0);
    const from = shipToWorld(w.r.pose, mine.x, mine.y, mine.z, vec()), to = shipToWorld(w.r.battle.foes[0].pose, word.x, word.y, word.z, vec());
    expect(Math.hypot(from.x - to.x, from.y - to.y, from.z - to.z)).toBeLessThan(0.5);
    for (let n = 0; n < 150; n++) {
      const walk = idle({ yaw: n * 0.01, mz: n > 100 ? 1 : 0 });
      w.step(walk); stepPlayer(d, word, walk, DT);
      expect(Math.hypot(word.x - w.a.x, word.y - w.a.y, word.z - w.a.z), `step ${n}`).toBeLessThan(1e-4);
    }
    expect(w.a.grounded).toBe(true);
  });
});
