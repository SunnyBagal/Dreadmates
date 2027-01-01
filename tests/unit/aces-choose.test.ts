import { describe, expect, it } from 'vitest';
import { ACE, GRAND, GRANDS, HERO, HP, PLAY, aceAt, aceGrand, aceOf, acePlay, dealAces, rng } from '@dreadmates/shared';
import { MIND } from '../../server/src/aces.ts';
import { MOOD } from '../../server/src/captain.ts';
import { TestRoom } from './room.ts';

/** A raider on our beam with these heroes aboard, whose captain is about what we say. Nobody fires, and she stays where she is put. */
function beside(aces: number[], far = 30, mood: number = MOOD.BEAM) {
  const room = new TestRoom({ seed: 4 }), a = room.join('a'), r = room.room;
  room.cheat('a', { at: [0, 0, 0], anchor: 0, sail: 1, speed: 8, holdFire: true, foe: { far, bearing: 1.57, heading: 0 }, aces });
  const f = r.battle.foes[0], k = f.aces; r.battle.holdFire = false; r.battle.fire = () => false; r.brains.minds.length = 0;
  const o = { far, mood, guns: 9, speed: 8 };
  f.captain.step = () => { f.captain.mood = o.mood; };
  const step = () => { Object.assign(f, { x: r.sim.x + Math.cos(r.sim.heading) * o.far, z: r.sim.z - Math.sin(r.sim.heading) * o.far, heading: r.sim.heading }); f.captain.mood = o.mood; f.guns.fill(o.guns); r.sim.speed = o.speed; r.state.hp[a.slot] = HP.full; room.step(); };
  const until = (done: () => boolean, seconds: number) => { let n = 0; for (; n < seconds * 60 && !done(); n++) step(); return n / 60; };
  const warns = (h: number) => () => { const n = r.state.foes[0].aces; return acePlay(n) === PLAY.WARNING && aceOf(n, aceAt(n)) === h; };
  /** What it is worth to this hero just now, or to call the ultimate. */
  const worth = (h: number, grand = false): number => { step(); k.judge(r.sim, false, o.far); return grand ? k.grandly(h, k.heroes.indexOf(h)) : k.worth(h, k.heroes.indexOf(h)); };
  return { room, r, a, f, k, o, step, until, warns, worth };
}
const holes = (w: ReturnType<typeof beside>, n: number): void => { w.f.alarm = true; for (let i = 0; i < n; i++) w.f.hurts.strike(2, i - 2, 1); };

describe('raiders choose the moment for their powers', () => {
  it('Ember heats no shot while she runs, holds her fire to board, or lies too far off for it to strike, and does as soon as her broadside tells', () => {
    for (const [far, mood] of [[30, MOOD.AWAY], [30, MOOD.BOARD], [MIND.shot + 8, MOOD.BEAM]]) { const w = beside([HERO.EMBER], far, mood); expect(w.until(w.warns(HERO.EMBER), 20)).toBeCloseTo(20, 1); Object.assign(w.o, { far: 30, mood: MOOD.BEAM }); expect(w.until(w.warns(HERO.EMBER), 5)).toBeLessThan(1); }
    const w = beside([HERO.EMBER]); w.r.state.voyage = 2; expect(w.worth(HERO.EMBER)).toBeGreaterThan(0.9); w.f.tricks.hot = 2; expect(w.worth(HERO.EMBER)).toBe(0);
  });
  it('Juno sends Figs for loaded guns only, and soonest when somebody is about to come over', () => {
    const w = beside([HERO.JUNO]), { battle } = w.r; w.step(); const even = w.worth(HERO.JUNO);
    battle.loaded.fill(6); expect(w.worth(HERO.JUNO)).toBe(0); battle.loaded.fill(0);
    w.o.mood = MOOD.BOARD; expect(w.worth(HERO.JUNO)).toBeGreaterThan(even + 0.3);
    const pair = beside([HERO.JUNO, HERO.NIX]); pair.until(() => false, 5); expect(pair.worth(HERO.JUNO)).toBeGreaterThan(even + 0.3);
  });
  it('who comes over does so sooner when our powder is wet or one of us is hurt, and not at all where nobody stands', () => {
    const w = beside([HERO.NIX]), dry = w.worth(HERO.NIX); w.r.battle.loaded.fill(6); expect(w.worth(HERO.NIX)).toBeGreaterThan(dry + 0.2);
    for (const p of w.r.state.players.values()) w.r.state.hp[p.slot] = 0;
    w.k.judge(w.r.sim, false, 30); expect(w.k.worth(HERO.NIX, 0)).toBe(0);
  });
  it('smoke is kept while her own guns are about to go off, or ours cannot, and comes when she runs', () => {
    for (const h of [HERO.SILK, HERO.SMOKE]) {
      /* Her gunners come to our side first. */ const w = beside([h]); w.k.rest.fill(99); w.until(() => false, 3); w.f.gag = 0; w.o.guns = 1; w.r.battle.step = () => {}; expect(w.worth(h)).toBe(0);
      w.o.guns = 9; expect(w.worth(h)).toBeGreaterThan(0.5);
      w.o.mood = MOOD.AWAY; expect(w.worth(h)).toBeGreaterThanOrEqual(1);
      w.r.battle.loaded.fill(6); expect(w.worth(h)).toBe(0);
    }
  });
  it('nobody slows a ship that is slow already, and a slow one is the time for hot shot', () => {
    const w = beside([HERO.GALE, HERO.MARLOW, HERO.EMBER]), quick = w.worth(HERO.EMBER); w.o.speed = 2;
    expect(w.worth(HERO.GALE)).toBe(0); expect(w.worth(HERO.MARLOW)).toBe(0); expect(w.worth(HERO.EMBER)).toBeGreaterThan(quick);
    w.f.tricks.hot = 3; expect(w.worth(HERO.MARLOW)).toBeGreaterThan(0.9);
  });
  it('of two who could, the one with most to gain goes first, whatever their places', () => {
    const w = beside([HERO.GALE, HERO.TULLY]); holes(w, 4); w.k.rest.fill(0); w.until(() => acePlay(w.r.state.foes[0].aces) === PLAY.WARNING, 9); expect(w.warns(HERO.TULLY)()).toBe(true);
  });
  it('Tully and Saffron wait until there is something to mend, or somebody to feed', () => {
    const w = beside([HERO.TULLY, HERO.SAFFRON]); expect(w.worth(HERO.TULLY)).toBe(0); expect(w.worth(HERO.SAFFRON)).toBe(0);
    holes(w, 1); const one = w.worth(HERO.TULLY); holes(w, 3); expect(w.worth(HERO.TULLY)).toBeGreaterThan(one);
    w.f.crew.strike(1, 80, 0, 0, 0, true, false); expect(w.worth(HERO.SAFFRON)).toBeGreaterThan(0.8);
  });
  it('a man with one of our rifles on him would rather not begin', () => {
    const w = beside([HERO.JUNO]), free = w.worth(HERO.JUNO); w.f.crew.aimedAt = () => true; expect(w.worth(HERO.JUNO)).toBeCloseTo(free - MIND.risk, 5);
  });
  it('her gunners are not put off by the way we lose when one of hers has taken it', () => {
    const w = beside([HERO.GALE]); w.k.rest.fill(-9); w.until(() => acePlay(w.r.state.foes[0].aces) === PLAY.ON, 12); expect(w.k.leads).toBe(true); w.until(() => acePlay(w.r.state.foes[0].aces) === PLAY.READY, 6); expect(w.k.leads).toBe(false);
  });
});

describe('and for their ultimate', () => {
  it('her captain has one, while there is anybody left who does, and only the crew\'s own heroes are not among them', () => {
    for (let s = 1; s < 80; s++) { const d = dealAces([HERO.ROOK, HERO.EMBER], [], rng(s)); expect(GRANDS[d[3]]).toBeDefined(); expect(new Set(d).size).toBe(4); }
    expect(dealAces([HERO.ROOK, HERO.EMBER, HERO.TULLY, HERO.GALE], [], rng(3))[3]).toBe(HERO.SAFFRON);
  });
  it('waits for a good moment while the fight is even, and for nothing better once she is losing', () => {
    const call = (losing: boolean): number => { const w = beside([HERO.EMBER], 38); w.k.edge = () => (losing ? -0.5 : 0.1); w.k.rest.fill(99); w.k.due = 0; return w.until(() => aceGrand(w.r.state.foes[0].aces), 40); };
    expect(call(true)).toBeLessThan(0.1); const even = call(false); expect(even).toBeGreaterThan(5); expect(even).toBeLessThan(GRAND.patient);
  });
  it('is never thrown away: no supper for a sound crew, no hammers for a sound hull, and no fire from too far off', () => {
    const w = beside([HERO.SAFFRON, HERO.TULLY, HERO.EMBER], 50); w.k.rest.fill(999); w.k.due = 0; w.k.edge = () => -1;
    expect(w.until(() => aceGrand(w.r.state.foes[0].aces), 60)).toBeCloseTo(60, 1);
    w.f.crew.strike(1, 999, 0, 0, 0, true, false); expect(w.until(() => aceGrand(w.r.state.foes[0].aces), 3)).toBeLessThan(0.1); expect(w.warns(HERO.SAFFRON)()).toBe(true);
  });
  it('is called by whoever has the better moment for it, and one who is nearly done for does not take it with him', () => {
    const w = beside([HERO.EMBER, HERO.TULLY], 38); holes(w, 7); w.k.rest.fill(99); w.k.due = 0; w.until(() => aceGrand(w.r.state.foes[0].aces), 20); expect(w.warns(HERO.TULLY)()).toBe(true);
    const v = beside([HERO.EMBER], 38); v.k.rest.fill(99); v.k.due = 0; v.k.edge = () => 0; v.step(); expect(aceGrand(v.r.state.foes[0].aces)).toBe(false); v.f.crew.strike(ACE.man, 75, 0, 0, 0, true, false); expect(v.until(() => aceGrand(v.r.state.foes[0].aces), 5)).toBeLessThan(1);
  });
  it('can be called by a man with a hammer in his hand, who lays it down for that', () => {
    const w = beside([HERO.TULLY], 38); for (let i = 0; i < 6; i++) w.f.hurts.strike(2, i - 2, 1); w.k.rest.fill(99); w.until(() => w.f.crew.menders.hand === ACE.man, 8);
    w.f.crew.menders.hand = ACE.man; w.f.crew.fencers.men[ACE.man].errand = { x: 0, z: 0, yaw: 0, work: 1 }; w.k.due = 0; w.k.edge = () => -1;
    expect(w.until(() => aceGrand(w.r.state.foes[0].aces), 2)).toBeLessThan(0.2); const mended = w.f.hurts.holes.map((h: any) => h.mend).join(); w.until(() => false, 1); expect(w.f.hurts.holes.map((h: any) => h.mend).join()).toBe(mended);
  });
  it('comes before whatever else the two raiders have in hand, once it is due', () => {
    const room = new TestRoom({ seed: 5 }), r = room.room; room.join('a'); room.cheat('a', { at: [0, 0, 0], sail: 1, speed: 8, foe: { far: 38, bearing: 1.5 }, foe2: { far: 38, bearing: -1.5 }, aces: [HERO.JUNO, HERO.MARLOW], aces2: [HERO.TULLY] });
    const [one, two] = r.battle.foes; for (const f of [one, two]) f.aces.edge = () => -1; two.alarm = true; for (let i = 0; i < 7; i++) two.hurts.strike(2, i - 3, 1); two.aces.due = 0; two.aces.rest.fill(99); one.aces.rest.fill(-9); one.aces.stage.free = r.state.t + 3;
    for (let i = 0; i < 60 * 8 && !r.state.foes.some((f: any) => acePlay(f.aces) === PLAY.WARNING); i++) { one.aces.rest.fill(-9); room.step(); }
    expect(r.state.foes.map((f: any) => aceGrand(f.aces))).toEqual([false, true]);
  });
  it('a captain whose Gale has the wave to call makes room for it, but only for a while', () => {
    const w = beside([HERO.GALE]); w.k.due = 2; expect(w.k.room).toBe(true); w.k.due = -MIND.room - 1; expect(w.k.room).toBe(false); w.k.due = 2; w.f.crew.strike(ACE.man, 999); expect(w.k.room).toBe(false);
  });
});
