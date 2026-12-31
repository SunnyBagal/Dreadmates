// How a long raid ends, and boarders who know when they have had enough.
import { describe, expect, it } from 'vitest';
import { FRAME, HP, LOOT, MEN, STATION, foeFrame, hullHalfWidth, onFoe, shipToWorld, worldToShip, RAIDER } from '@dreadmates/shared';
import { robbed } from '../../client/src/goods.ts';
import { RAID } from '../../server/src/battle.ts';
import { BOARD } from '../../server/src/boarders.ts';
import { TestRoom } from './room.ts';

function late(fought: number, options: object = {}) {
  const room = new TestRoom({ seed: 6, ...options }), a = room.join('a'), r = room.room; r.state.voyage = 2; r.battle.fire = () => false;
  room.cheat('a', { at: [0, 0, 0], anchor: 1, sail: 0, speed: 0, place: [0, r.ship.deck, 1], foe: { far: 34, bearing: Math.PI / 2, heading: 0 }, holdFire: true }); room.step();
  const f = r.battle.foes[0], men = f.crew.fencers.men, told = (id: string): string[] => room.sent.filter((m) => m.type === 'news').map((m) => String(m.m?.id ?? m.m)).filter((n) => n.startsWith(id));
  f.fought = fought;
  const run = (seconds: number, done = () => false) => { let n = 0; for (; n < seconds * 60 && !done(); n++) { r.state.hp[a.slot] = HP.full; room.step(); } return n / 60; };
  /** On our deck, as if he had come over. */
  const over = (i: number) => { f.crew.fencers.launch(i, true, { x: 4, y: 3, z: 0 }, 1, r.ship.deck, 0); run(3, () => !men[i].leap); };
  return { room, r, a, f, men, told, run, over };
}

describe('when a raid has gone on for long enough', () => {
  it('she who is worse off runs, and she who is better off comes in to finish it, then takes her share', () => {
    const w = late(RAID.weary - 1); w.r.state.hull = 1; w.f.flood = 0.6; w.run(2); expect(w.f.fled).toBe(true); expect(w.f.last).toBe(false); expect(w.told('foe-flees')).toHaveLength(1); expect(w.told('foe-last')).toHaveLength(0); /* The word for a sunk one's cargo would cover it, and she is not going down. */ expect(w.told('cargo')).toHaveLength(0);
    const b = late(RAID.weary - 1); b.r.state.hull = 0.3; b.run(2); expect(b.f.fled).toBe(false); expect(b.f.last).toBe(true); expect(b.told('foe-last')).toHaveLength(1);
    // Nobody settles it with steel, so time does.
    b.f.crew.fencers.launch = () => {}; b.r.state.hull = 0.3; const took = b.run(RAID.ends + 15, () => b.f.fled); expect(took).toBeLessThan(RAID.over - RAID.weary + 1); expect(b.told('foe-robs')).toHaveLength(1);
  });
  it('she takes half of the common goods at most, no treasure and nothing out of anybody\'s hands, and says what', () => {
    const w = late(0), { haul, state } = w.r, aboard = (k: number) => state.loot.filter((l: any) => l.kind === k && l.frame === FRAME.SHIP).length, keep = [LOOT.CHEST, LOOT.COFFER, LOOT.HOARD, LOOT.OPAL, LOOT.SILVER, LOOT.PEARLS, LOOT.RELIC];
    for (const l of state.loot) l.kind = LOOT.NONE;
    [...keep, LOOT.BARREL, LOOT.BARREL, LOOT.BARREL, LOOT.RUM, LOOT.SPICE].forEach((kind, i) => Object.assign(state.loot[i], { kind, frame: FRAME.SHIP, by: 0 })); Object.assign(state.loot[20], { kind: LOOT.RUM, frame: FRAME.SHIP, by: 1 });
    const took = haul.robbed(); expect(took).toHaveLength(2); for (const k of keep) expect(aboard(k)).toBe(1);
    expect(state.loot[20].kind).toBe(LOOT.RUM); expect(state.loot.filter((l: any) => l.kind).length).toBe(keep.length + 4);
    expect(robbed([LOOT.BARREL, LOOT.BARREL, LOOT.RUM])).toBe('We are beaten. She takes 2 barrels and a cask of rum, and lets us go.'); expect(robbed([])).toContain('no goods worth taking');
  });
  it('whoever of ours is aboard her then is in the water beside her, alive and clear of her side, and stays in the world when she is gone', () => {
    const w = late(RAID.over - 1); w.r.state.hull = 0.2; w.r.sim.flood = 0.3; Object.assign(w.a, { frame: foeFrame(0), x: 0.3, y: RAIDER.deck, z: 0.2, station: STATION.NONE, grounded: true });
    w.run(0.2); expect(onFoe(w.a.frame)).toBe(true); w.f.fought = RAID.over; w.run(0.1);
    expect(w.told('foe-robs')).toHaveLength(1); expect(w.a.frame).toBe(FRAME.WATER);
    const l = worldToShip(w.f.pose, w.a.x, 0, w.a.z, { x: 0, y: 0, z: 0 }); expect(Math.abs(l.x)).toBeGreaterThan(hullHalfWidth(RAIDER, l.z)); expect(Math.abs(l.x)).toBeLessThan(RAIDER.beam + 3);
    w.run(100, () => !w.f.is); expect(w.f.is).toBe(0); expect(onFoe(w.a.frame)).toBe(false); expect(w.r.state.hp[w.a.slot]).toBeGreaterThan(0); expect(w.a.y).toBeGreaterThan(-3); expect(Math.hypot(w.a.x, w.a.z)).toBeLessThan(120);
  });
  it('if she is the worse off with us aboard her, she strikes, and we stand where we stood', () => {
    // Whether we came aboard before it was settled, or while she already ran.
    for (const running of [false, true]) {
      const w = late(running ? RAID.weary : 0); w.r.state.hull = 1; w.f.flood = 0.7; if (running) { w.run(0.2); expect(w.f.fled).toBe(true); }
      for (const i of [1, 2, 3]) w.f.crew.strike(i, 9999); Object.assign(w.a, { frame: foeFrame(0), x: 0.3, y: RAIDER.deck, z: 0.2, station: STATION.NONE, grounded: true });
      w.run(0.2); expect(w.f.boarded).toBe(true); w.f.fought = RAID.over; w.run(0.2); expect(w.told('foe-taken')).toHaveLength(1); expect(w.a.frame).toBe(foeFrame(0));
    }
  });
  it('whoever of hers is on our deck then goes over the side', () => {
    for (const hull of [0.2, 1]) {
      const w = late(RAID.over - 9); if (hull === 1) w.f.flood = 0.7; w.over(1); expect(w.men[1].over).toBe(true); w.r.state.hull = hull; w.f.fought = RAID.over; w.run(0.3);
      expect(w.f.fled).toBe(true); expect(w.r.state.foes[0].men >> 1 & 1).toBe(0); expect(w.r.state.foes[0].men & MEN.all).toBeGreaterThan(0);
    }
  });
});

describe('a boarder who has had enough', () => {
  it('stands open first and can be finished there, then swims home, does not mend, and does not come again', () => {
    const w = late(0); w.over(1); w.f.crew.strike(1, 60, 0, 0, 0, true, false); expect(w.f.crew.health(1)).toBeLessThan(BOARD.enough);
    const open = w.run(5, () => w.men[1].leap > 0); expect(open).toBeGreaterThan(BOARD.clear - 0.1); expect(w.men[1].dives).toBe(true);
    w.run(6, () => !w.men[1].leap); expect(w.men[1].over).toBe(false); const left = w.f.crew.health(1); w.run(10); expect(w.f.crew.health(1)).toBeLessThanOrEqual(left); expect(w.f.crew.game(1)).toBe(false);
    w.f.crew.feed(200); expect(w.f.crew.health(1)).toBe(1); expect(w.f.crew.game(1)).toBe(false);
    const v = late(0); v.over(1); v.f.crew.strike(1, 60, 0, 0, 0, true, false); v.run(BOARD.clear / 2); v.f.crew.strike(1, 60, 0, 0, 0, true, false); expect(v.f.crew.up(1)).toBe(false);
  });
  it('one gunner stays at his place aboard her, however near we are, until she throws everything in', () => {
    const w = late(0); const at = shipToWorld(w.r.pose, 0, 0, 0, { x: 0, y: 0, z: 0 }); Object.assign(w.f, { x: at.x + w.r.ship.beam + RAIDER.beam + 1, z: at.z, heading: 0 }); w.run(1);
    expect(w.f.crew.fencers.keeper).toBeGreaterThan(0); expect(w.f.crew.fencers.posted(w.f.crew.fencers.keeper)).toBe(true); w.f.last = true; w.run(0.1); expect(w.f.crew.fencers.keeper).toBe(-1);
  });
});
