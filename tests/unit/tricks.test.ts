import { describe, expect, it } from 'vitest';
import { GRAPNEL, HOTSHOT, PLAY, SMOKE, TRICK, TRICKS, packTrick, playOf, railSpot, spotOf, trickMan, trickOf } from '@dreadmates/shared';
import { MOOD } from '../../server/src/captain.ts';
import { RAID } from '../../server/src/battle.ts';
import { veiled } from '../../server/src/tricks.ts';
import { DT, TestRoom } from './room.ts';

/** Us lying still or under way, and one raider whose captain has this trick. */
function meet(trick: number, far = 40, more: { mates?: number } = {}) {
  const room = new TestRoom({ seed: 5, mates: 0, ...more }), a = room.join('a'), r = room.room;
  // A crew who have sold nothing are not boarded, so the rest of him can be seen.
  r.state.voyage = trick === TRICK.HOOK ? 4 : 0; r.battle.fire = () => false;
  room.cheat('a', { at: [0, 0, 0], anchor: 1, sail: 0, speed: 0, foe: { far, bearing: Math.PI / 2, heading: 0, trick } });
  const f = r.battle.foes[0], news = () => room.sent.filter((m) => m.type === 'news').map((m) => m.m.id ?? m.m);
  const sail = (seconds: number, each: () => boolean | void = () => {}) => { for (let n = 0; n < seconds * 60; n++) { room.step(); r.state.hp[a.slot] = 100; r.battle.patchAll(); r.sim.flood = 0; if (each()) return n / 60; } return -1; };
  const byte = () => r.state.foes[0].trick, till = (play: number, seconds = 90) => sail(seconds, () => f.tricks.play === play);
  return { room, r, a, f, news, sail, byte, till };
}

describe("a captain's trick", () => {
  it('fits in one byte', () => {
    for (let k = 0; k < 4; k++) for (let p = 0; p < 3; p++) for (let m = 0; m < 3; m++) for (let s = 0; s < 4; s++) { const n = packTrick(k, p, m, s); expect(n).toBeLessThan(256); expect([trickOf(n), playOf(n), trickMan(n), spotOf(n)]).toEqual([k, p, m, s]); }
  });
  it('is for later raiders, not the first of a voyage, and never both of a pair', () => {
    const { r } = meet(TRICK.NONE), kinds = new Set<number>(); let some = 0;
    for (const v of [0, 1, RAID.wily, RAID.wily + 2]) for (let n = 0; n < 60; n++) {
      r.state.voyage = v; if (n === 0) (r.battle as any).met = 0;
      r.battle.arrive(r.sim, 200, 0, 0); r.battle.arrive(r.sim, 200, 1, 1);
      const [f, g] = r.battle.foes; expect(g.tricks.kind).toBe(0);
      if (v < RAID.wily || n === 0) expect(f.tricks.kind).toBe(0); else { kinds.add(f.tricks.kind); some += f.tricks.kind ? 1 : 0; }
    }
    expect(kinds.size).toBe(4); expect(some / 118).toBeGreaterThan(0.45); expect(some / 118).toBeLessThan(0.75);
  });
  it('goes away with her', () => {
    const w = meet(TRICK.HOT); w.till(PLAY.WARNING); expect(playOf(w.byte())).toBe(PLAY.WARNING);
    w.f.flood = 1; w.sail(0.1); expect(playOf(w.byte())).toBe(PLAY.READY); expect(w.f.tricks.hot).toBe(0);
  });
});

describe('smoke', () => {
  const hurt = (w: ReturnType<typeof meet>) => { w.f.hurts.hull = 0.6; w.f.hurts.strike(2, 0, 0.5); };
  it('comes when she is hurt, after a warning, spoils aim both ways, and clears', () => {
    const w = meet(TRICK.SMOKE); w.sail(12); expect(w.f.tricks.play).toBe(PLAY.READY);
    hurt(w); expect(w.till(PLAY.WARNING, 2)).toBeGreaterThanOrEqual(0); expect(w.news()).toContain('trick-smoke'); expect(veiled(w.f)).toBe(1);
    expect(w.till(PLAY.ON, 5)).toBeGreaterThan(TRICKS[TRICK.SMOKE].warn - 0.2); expect(veiled(w.f)).toBe(SMOKE.wild);
    expect(w.till(PLAY.READY, 12)).toBeGreaterThan(TRICKS[TRICK.SMOKE].lasts - 0.2); expect(veiled(w.f)).toBe(1);
  });
  it('is spoilt by a ball in him who lights it, and by nobody else being hit', () => {
    const w = meet(TRICK.SMOKE); w.sail(10); hurt(w); w.till(PLAY.WARNING, 2);
    w.f.crew!.strike(1, 1); expect(w.f.tricks.play).toBe(PLAY.WARNING);
    w.f.crew!.strike(0, 1); expect(w.f.tricks.play).toBe(PLAY.READY); expect(w.news()).toContain('trick-spoilt');
  });
});

describe('red-hot shot', () => {
  it('keeps her guns quiet while it heats, then sends so many glowing balls and no more', () => {
    const w = meet(TRICK.HOT); w.till(PLAY.WARNING); const fires = () => w.room.sent.filter((m) => m.type === 'fire' && m.m.ship === 1), before = fires().length;
    expect(w.till(PLAY.ON, 6)).toBeGreaterThan(TRICKS[TRICK.HOT].warn - 0.2); expect(fires().length).toBe(before);
    w.sail(TRICKS[TRICK.HOT].lasts + 6); const hot = fires().filter((m) => m.m.hot);
    expect(hot.length).toBeGreaterThan(0); expect(hot.length).toBeLessThanOrEqual(HOTSHOT.balls); expect(fires().length).toBeGreaterThan(hot.length);
  });
  it('singes whoever stands by the hole, and leaves the others alone', () => {
    const w = meet(TRICK.NONE), { state, battle, ship } = w.r;
    w.a.x = 1.5; w.a.z = 0; w.a.y = ship.deck; state.hp[w.a.slot] = 100;
    battle.singe({ x: 2.3, y: 1.8, z: 0.5 }); expect(state.hp[w.a.slot]).toBe(100 - HOTSHOT.singe);
    battle.singe({ x: 2.3, y: 1.8, z: 7 }); expect(state.hp[w.a.slot]).toBe(100 - HOTSHOT.singe);
  });
});

describe('the boarding hook', () => {
  const hooked = (more: object = {}) => { const w = meet(TRICK.HOOK, 40, more); w.r.battle.holdFire = true; expect(w.till(PLAY.ON)).toBeGreaterThan(0); return w; };
  it('is thrown from near by, after a warning, and holds a place on our rail that everybody is told of', () => {
    const w = hooked(), at = railSpot(w.r.ship, spotOf(w.byte()), { x: 0, y: 0, z: 0 });
    expect(w.f.captain.mood).toBe(MOOD.BOARD); expect(w.news()).toEqual(expect.arrayContaining(['trick-hook', 'trick-hooked']));
    expect(at).toEqual(w.f.tricks.holds); expect(Math.hypot(w.f.x - w.r.sim.x, w.f.z - w.r.sim.z)).toBeLessThan(GRAPNEL.reach + 1);
  });
  it('hauls the ships together without a jerk', () => {
    const w = hooked(); let { x, z } = w.f, most = 0; const s = w.r.sim, off = () => Math.hypot(w.f.x - s.x, w.f.z - s.z), was = off();
    w.sail(8, () => { most = Math.max(most, Math.hypot(w.f.x - x, w.f.z - z) - Math.abs(w.f.speed) * DT); x = w.f.x; z = w.f.z; });
    expect(off()).toBeLessThan(Math.max(was - 3, 9)); expect(most).toBeLessThan(0.1);
  });
  it('is cut with two strokes of a sword at the rail', () => {
    const w = hooked(), { holds } = w.f.tricks, yaw = Math.sign(holds.x) * Math.PI / 2; let strokes = 0;
    w.a.x = holds.x - Math.sign(holds.x) * 0.9; w.a.z = holds.z; w.a.y = w.r.ship.deck;
    for (let n = 0; n < 240 && w.f.tricks.hooked; n++) { if (w.a.x * holds.x < 0) break; w.room.step({ a: { yaw, pitch: -0.25, aimYaw: yaw + w.r.sim.heading, aimPitch: -0.25, seen: Math.round(w.r.state.t * 60) & 0xffff, item: 1, buttons: n % 2 ? 4 : 0 } as any }); }
    strokes = w.room.sent.filter((m) => m.type === 'cut').length;
    expect(w.f.tricks.hooked).toBe(false); expect(w.news()).toContain('trick-cut'); expect(strokes).toBeLessThan(4);
  });
  it('parts when the ships are too far from one another', () => {
    const w = hooked(); w.f.x = w.r.sim.x + GRAPNEL.parts + 6; w.sail(0.1); expect(w.f.tricks.hooked).toBe(false);
  });
  it('is cut by a mate while we stand and watch', () => {
    const w = hooked({ mates: 1 }); expect(w.till(PLAY.READY, 14)).toBeGreaterThan(0); expect(w.news()).toContain('trick-cut');
  });
});
