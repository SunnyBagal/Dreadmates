import { afterEach, describe, expect, it } from 'vitest';
import { DRAWN, FRAME, GUARD_POSTS, ITEM, LAIR, LOOT, RAIDER_SIZE, SPY, sightNow } from '@dreadmates/shared';
import { idle, Wire } from './wire.ts';

const open: Wire[] = [];
const sail = (options: object): Wire => { const w = new Wire(options); open.push(w); w.join('a'); w.cheat('a', { at: [0, 0, 0], holdFire: true }); return w; };
afterEach(() => { for (const w of open.splice(0)) { w.room.clock.stop(); w.room.setFixedTimestep(() => {}, 1); } });
const foeFar = (w: Wire): number => Math.hypot(w.room.battle.foes[0].x - w.room.sim.x, w.room.battle.foes[0].z - w.room.sim.z);
/** Put her somewhere and keep her there. */
const holdFoe = (w: Wire, far: number): void => { Object.assign(w.room.battle.foes[0], { x: w.room.sim.x, z: w.room.sim.z + far, speed: 0, sail: 0, pace: 0 }); };

describe('what each player is sent', () => {
  it('says nothing of a raider the dark hides, and shows her well before she could be seen', () => {
    const w = sail({ hour: 0 }), sight = sightNow(w.room.state.t, 0) + RAIDER_SIZE, camera = (w.room.ship.bow - w.room.ship.stern) * 1.15;
    w.cheat('a', { foe: { far: 330 } });
    for (let far = 330, shown = 0; far > 40; far -= 0.35) { // About twenty metres a second, which is as fast as two ships can close.
      holdFoe(w, far); w.step();
      const seen = w.ears.get('a')!.foe;
      if (far > sight + camera + 40) expect(seen, `at ${far.toFixed(0)} m`).toBeUndefined();
      // Half a second before the furthest camera could make her out.
      if (far < sight + camera + 10) expect(seen, `at ${far.toFixed(0)} m`).toBeDefined();
      if (seen && !shown) shown = far;
    }
    w.room.broadcastPatch();
    const seen = w.ears.get('a')!.foe, true_ = w.room.state.foes[0].ship;
    for (const k of ['x', 'z', 'heading', 'speed', 'flood', 'sail', 'wheel']) expect(seen[k], k).toBeCloseTo(true_[k], 5);
  });

  it('forgets her when she draws off, does not flicker at the edge, and has her right when she is back', () => {
    const w = sail({ hour: 0 });
    w.cheat('a', { foe: { far: 100 } });
    const ear = w.ears.get('a')!; let was = false, changes = 0;
    const at = (far: number, steps = 4) => { for (let i = 0; i < steps; i++) { holdFoe(w, far + Math.sin(i) * 6); w.step(); const on = !!ear.foe; if (on !== was) { was = on; changes++; } } };
    at(100); expect(was).toBe(true);
    at(300); expect(was).toBe(false);
    for (let far = 260; far > 130; far -= 5) at(far, 20);
    expect(was).toBe(true); expect(changes).toBe(3);
    w.room.battle.foes[0].flood = 0.4; at(120);
    expect(ear.foe.flood).toBeCloseTo(w.room.state.foes[0].ship.flood, 2);
  });

  it('shows her to everyone for a while when her guns flash in the dark', () => {
    const w = sail({ hour: 0 });
    w.cheat('a', { foe: { far: 330 } }); holdFoe(w, 330); w.run(0.2);
    expect(w.ears.get('a')!.foe).toBeUndefined();
    w.room.tell('fire', { ship: 1 });
    for (let i = 0; i < 6 * 60; i++) { holdFoe(w, 330); w.step(); if (i > 1) expect(w.ears.get('a')!.foe).toBeDefined(); }
    for (let i = 0; i < 2 * 60; i++) { holdFoe(w, 330); w.step(); }
    expect(w.ears.get('a')!.foe).toBeUndefined();
  });

  it('by day she is seen from the start, and the news says which way to look either way', () => {
    for (const hour of [0, 12]) {
      const w = sail({ hour });
      w.cheat('a', { foe: { far: 210, bearing: Math.PI / 2 } }); w.run(0.1);
      if (hour) expect(w.ears.get('a')!.foe).toBeDefined();
      expect(w.sent.find((s) => (s.m as any).id === 'foe-sighted')!.m.to).toBe(2);
    }
  });

  it('decides for each player by where they stand', () => {
    const w = sail({ hour: 12 }); w.join('b');
    w.cheat('b', { land: [GUARD_POSTS[0].x + 30, GUARD_POSTS[0].z] }); w.run(0.2);
    expect(w.ears.get('a')!.state.guards?.length ?? 0).toBe(0);
    expect(w.ears.get('b')!.state.guards).toHaveLength(GUARD_POSTS.length);
    w.cheat('b', { guards: 'wake' }); w.run(2);
    const near = w.ears.get('b')!.state.guards;
    w.room.state.guards.forEach((g: any, i: number) => { expect(near[i].act).toBe(g.act); expect(near[i].x).toBe(g.x); });
    // The other sails over: everything as it now is, not as it was.
    w.cheat('a', { at: [LAIR.x + LAIR.r + 60, LAIR.z, 0] }); w.run(0.2);
    w.room.state.guards.forEach((g: any, i: number) => { expect(w.ears.get('a')!.state.guards[i].act).toBe(g.act); });
  });

  it('keeps loot adrift to itself until it is near, and never hides what the crew know of', () => {
    const w = sail({ hour: 12 });
    w.room.haul.float(LOOT.BARREL, 900, 0); w.run(0.2);
    const i = w.room.state.loot.findIndex((a: any) => a.frame === FRAME.WATER && a.x === 900), mine = () => w.ears.get('a')!.state.loot[i];
    expect(i).toBeGreaterThan(0);
    expect(mine().kind).toBeFalsy(); expect(mine().x).toBeUndefined();
    expect(w.ears.get('a')!.state.loot[0].kind).toBe(LOOT.CHEST);
    w.cheat('a', { at: [900 - DRAWN.afloat - 10, 0, 0] }); w.run(0.2);
    expect(mine().kind).toBe(LOOT.BARREL); expect(mine().x).toBe(900);
    w.cheat('a', { at: [0, 0, 0] }); w.run(0.2);
    expect(mine().kind).toBeFalsy();
  });

  it('gives someone who comes back on a new connection the same picture, and nothing more', () => {
    const w = sail({ hour: 0 });
    w.cheat('a', { foe: { far: 60 } }); holdFoe(w, 60); w.run(0.2);
    w.comeBack('a'); w.run(0.1);
    expect(w.ears.get('a')!.foe).toBeDefined();
    expect(foeFar(w)).toBeLessThan(80);
    holdFoe(w, 600);
    const again = w.comeBack('a'); holdFoe(w, 600); w.run(0.1);
    expect(again.foe).toBeUndefined();
    expect(w.room.veil.eyes.size).toBe(1);
  });

  it('tells everyone where the raider is for as long as one of the crew stands on her deck', () => {
    const w = sail({ hour: 0 }); w.join('b'); w.comeBack('b');
    w.cheat('a', { foe: { far: 600 } }); holdFoe(w, 600); w.run(0.1);
    expect(w.ears.get('b')!.foe).toBeUndefined(); expect(w.ears.get('b')!.state.foes[0].fencers).toBeUndefined();
    const p = w.player('a'); p.frame = FRAME.FOE; p.x = p.z = 0; p.y = 1.5; w.room.veil.look(w.room.clients, 0);
    w.room.broadcastPatch();
    expect(w.ears.get('b')!.foe).toBeDefined();
  });

  it('shows things afloat further off through the spyglass, and what is marked to the whole crew for as long as the mark lasts', () => {
    const w = sail({ hour: 12 }); w.join('b'); w.comeBack('b');
    w.room.haul.float(LOOT.BARREL, 400, 0); w.run(0.2);
    const i = w.room.state.loot.findIndex((a: any) => a.frame === FRAME.WATER && a.x === 400), kind = (id: string) => w.ears.get(id)!.state.loot[i].kind;
    const spy = (id: string, m: object) => w.say(id, 'spy', m);
    expect(kind('a')).toBeFalsy();
    const glass = { a: idle({ item: ITEM.GLASS }) };
    for (let n = 0; n < 60; n++) w.step(glass);
    expect(kind('a')).toBe(LOOT.BARREL); expect(kind('b')).toBeFalsy();
    spy('a', { what: SPY.LOOT, id: i });
    for (let n = 0; n < 6; n++) w.step(glass);
    expect(kind('b')).toBe(LOOT.BARREL); expect(w.ears.get('b')!.state.loot[i].x).toBe(400);
    for (let n = 0; n < 22 * 60; n++) w.step(glass);
    expect(kind('b')).toBeFalsy();
  });

  it('nobody can mark, and so learn of, a raider the dark hides from them', () => {
    const w = sail({ hour: 0 }), glass = { a: idle({ item: ITEM.GLASS }) };
    w.cheat('a', { foe: { far: 330 } }); for (let n = 0; n < 60; n++) { holdFoe(w, 330); w.step(glass); }
    w.say('a', 'spy', { what: SPY.RAIDER, id: 0 }); for (let n = 0; n < 6; n++) { holdFoe(w, 330); w.step(glass); }
    expect(w.sent.some((s) => s.type === 'spied')).toBe(false);
    expect(w.ears.get('a')!.foe).toBeUndefined();
    for (let n = 0; n < 60; n++) { holdFoe(w, 80); w.step(glass); }
    w.say('a', 'spy', { what: SPY.RAIDER, id: 0 });
    for (let n = 0; n < 60; n++) { holdFoe(w, 330); w.step(glass); }
    expect(w.sent.some((s) => s.type === 'spied')).toBe(true);
    expect(w.ears.get('a')!.foe).toBeDefined();
  });
});
