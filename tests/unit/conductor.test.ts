import { describe, expect, it } from 'vitest';
import { ACT, GUARD, HOME, LAIR, TUNE, TUNES, lastsOf, partOf, whenHour } from '@dreadmates/shared';
import { Conductor, type Stage } from '../../server/src/conductor.ts';
import { TestRoom } from './room.ts';

/** A voyage the conductor watches, and a note of every change he makes. */
class Voyage {
  readonly s: Stage = { t: whenHour(10), storm: 0, ship: { x: 0, z: 0, speed: 0, flood: 0, anchor: 1 }, foes: [{ is: 0, ship: { x: 0, z: 0, flood: 0 } }, { is: 0, ship: { x: 0, z: 0, flood: 0 } }], hull: 1, hp: [100, 100, 100, 100], guards: [], tune: 0, tuneAt: 0, take: 0, danger: 0 };
  readonly log: { said: number; tune: number; at: number }[] = [];
  private c = new Conductor();
  run(seconds: number, each: (s: Stage) => void = () => {}): this {
    for (let i = 0; i < seconds * 60; i++) { const { tune, tuneAt } = this.s; this.s.t += 1 / 60; each(this.s); this.c.step(this.s, 1 / 60); if (tune !== this.s.tune || tuneAt !== this.s.tuneAt) this.log.push({ said: this.s.t, tune: this.s.tune, at: this.s.tuneAt }); }
    return this;
  }
  get tunes(): number[] { return this.log.map((l) => l.tune).filter((t) => t !== TUNE.NONE); }
}
const sail = (v: Voyage) => { v.s.ship.anchor = 0; v.s.ship.speed = 7; return v; };
const raider = (v: Voyage, far: number) => { v.s.foes[0].is = 1; v.s.foes[0].ship.x = v.s.ship.x + far; v.s.foes[0].ship.z = v.s.ship.z; v.s.foes[0].ship.flood = 0; };

describe('the conductor', () => {
  it('takes the singings of a shanty in turn', () => {
    // From early morning, and quickly, so that it stays day: by night they sing another.
    const v = new Voyage(), takes: number[] = [], up = () => { sail(v); let was = 0; v.run(12, (s) => { if (s.tune === TUNE.DRUNKEN && was !== s.tune) takes.push(s.take); was = s.tune; }); };
    v.s.t = whenHour(6.5);
    for (let i = 0; i < 3; i++) { v.s.ship.anchor = 1; v.s.ship.speed = 0; v.run(110); up(); }
    expect(takes).toEqual([0, 1, 2]);
  });
  it('starts a shanty as the anchor comes up, and the sailing theme later', () => {
    const v = new Voyage().run(10);
    expect(v.tunes).toEqual([]);
    sail(v).run(3);
    expect(v.tunes).toEqual([TUNE.DRUNKEN]);
    v.run(200);
    expect(v.tunes).toEqual([TUNE.DRUNKEN, TUNE.SAIL]);
    // Between the two there was only the sea.
    const [a, b] = v.log.filter((l) => l.tune !== TUNE.NONE);
    expect(b.at - a.at - lastsOf(TUNE.DRUNKEN)).toBeGreaterThan(20);
  });
  it('stops dead when a raider is sighted, and brings the drums in after a silence', () => {
    const v = sail(new Voyage().run(10)).run(20);
    raider(v, 210); v.run(0.5);
    const cut = v.log.at(-1)!;
    expect(cut.tune).toBe(TUNE.NONE); expect(cut.at).toBeLessThanOrEqual(cut.said);
    v.run(8);
    expect(v.s.tune).toBe(TUNE.BATTLE); expect(v.s.tuneAt - cut.at).toBeGreaterThan(3.5);
  });
  it('does not see a raider the dark hides', () => {
    const v = new Voyage(); v.s.t = whenHour(23); sail(v.run(10)).run(20);
    raider(v, 200); v.run(6); expect(v.s.tune).not.toBe(TUNE.BATTLE); expect(v.log.at(-1)!.tune).not.toBe(TUNE.NONE);
    raider(v, 90); v.run(6); expect(v.s.tune).toBe(TUNE.BATTLE);
  });
  it('rises with the danger', () => {
    const v = sail(new Voyage().run(10)); raider(v, 210); v.run(20); const seen = v.s.danger;
    raider(v, 40); v.run(10); const close = v.s.danger;
    v.s.ship.flood = 0.6; v.s.hull = 0.5; v.run(10); const sinking = v.s.danger;
    expect(seen).toBeLessThan(40); expect(close).toBeGreaterThan(100); expect(sinking).toBeGreaterThan(close + 40);
  });
  it('turns on the bar into a victory, then a shanty', () => {
    const v = sail(new Voyage().run(10)); raider(v, 40); v.run(30); const began = v.s.tuneAt;
    v.s.foes[0].is = 2; v.run(1);
    expect(v.s.tune).toBe(TUNE.WON);
    const bars = (v.s.tuneAt - began) / (TUNES[TUNE.BATTLE].beat * 4);
    expect(bars).toBeCloseTo(Math.round(bars), 6);
    v.s.foes[0].is = 0; v.run(20);
    expect(v.s.tune).toBe(TUNE.BLOW);
  });
  it('ends the fight when she is gone, and says nothing when we sink', () => {
    const v = sail(new Voyage().run(10)); raider(v, 40); v.run(30); v.s.foes[0].is = 0; v.run(8); expect(v.s.tune).toBe(TUNE.NONE); v.run(6); expect(v.s.tune).toBe(TUNE.BLOW);
    raider(v, 40); v.run(30); expect(v.s.tune).toBe(TUNE.BATTLE); v.s.ship.flood = 1.1; v.run(20); expect(v.s.tune).toBe(TUNE.NONE);
  });
  it('changes to the black island\'s own music, and to battle when its guardians wake', () => {
    const v = sail(new Voyage().run(10)).run(30); v.s.ship.x = LAIR.x + LAIR.r + 60; v.s.ship.z = LAIR.z; v.run(15);
    expect(v.s.tune).toBe(TUNE.LAIR);
    v.s.guards = [{ act: ACT.HUNTING }]; v.run(4); expect(v.s.tune).toBe(TUNE.BATTLE);
    v.s.guards = [{ act: ACT.ASLEEP }]; v.run(30); expect(v.s.tune).toBe(TUNE.LAIR);
  });
  it('lets one more of the band in with each part of the fight with the Bellwarden', () => {
    const v = sail(new Voyage().run(10)); v.s.ship.x = LAIR.x + LAIR.r + 60; v.s.ship.z = LAIR.z; v.run(15);
    const fierce = [0, 1, 2].map((part) => { v.s.guards = [{ act: ACT.HUNTING, kind: GUARD.BELLWARDEN, part }]; v.run(10); return v.s.danger / 200; });
    // Where each layer is all the way in, as the player has it.
    expect(fierce[0]).toBeGreaterThan(0.38); expect(fierce[0]).toBeLessThan(0.5);
    expect(fierce[1]).toBeGreaterThan(0.62); expect(fierce[1]).toBeLessThan(0.72);
    expect(fierce[2]).toBeGreaterThan(0.84);
  });
  it('plays by night what suits the night, and is silent now and then all day long', () => {
    const v = sail(new Voyage()); v.run(720);
    let heard = 0; v.log.forEach((l, i) => { if (l.tune) heard += (v.log[i + 1]?.at ?? v.s.t) - l.at; });
    expect(heard / 720).toBeGreaterThan(0.5); expect(heard / 720).toBeLessThan(0.88);
    expect(v.tunes).toContain(TUNE.NIGHT); expect(new Set(v.tunes).size).toBeGreaterThan(3);
    for (let i = 1; i < v.log.length; i++) expect(v.log[i].at).toBeGreaterThanOrEqual(v.log[i - 1].at);
  });
  it('gives notice of every change but the sighting, and ends calm tunes on a beat', () => {
    const v = sail(new Voyage()); v.run(300); v.s.ship.x = LAIR.x; v.s.ship.z = LAIR.z + 100; v.run(60);
    let was = v.log[0];
    for (const l of v.log.slice(1)) { expect(l.at - l.said).toBeGreaterThan(0.2); if (l.tune === TUNE.NONE) { const beats = (l.at - was.at) / TUNES[was.tune].beat; expect(beats).toBeCloseTo(Math.round(beats), 5); } was = l; }
  });
  it('lets the sailing theme finish its phrase when she stops', () => {
    const v = sail(new Voyage().run(10)); v.run(150); expect(v.s.tune).toBe(TUNE.SAIL); const began = v.s.tuneAt;
    v.s.ship.speed = 0; v.run(25); expect(v.s.tune).toBe(TUNE.NONE);
    const parts = (v.s.tuneAt - began) / partOf(TUNE.SAIL); expect(parts).toBeCloseTo(Math.round(parts), 6);
  });
  it('works in the real room', () => {
    const r = new TestRoom({ hour: 10 }); r.join('a'); r.run(1); expect(r.room.state.tune).toBe(TUNE.NONE);
    r.cheat('a', { at: [0, 0, 0], anchor: 0, sail: 1, pace: 1 }); r.run(3); expect(r.room.state.tune).toBe(TUNE.DRUNKEN);
    r.cheat('a', { foe: { far: 60, bearing: 1.5 }, holdFire: true }); r.run(0.6); expect(r.room.state.tune).toBe(TUNE.NONE); r.run(6); expect(r.room.state.tune).toBe(TUNE.BATTLE);
    expect(HOME.r).toBeGreaterThan(0);
  });
});
