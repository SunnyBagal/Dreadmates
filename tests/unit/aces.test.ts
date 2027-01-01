import { describe, expect, it } from 'vitest';
import { ACE, ACES, GRAND, GRANDS, FRAME, HERO, HP, PLAY, RAIDERS, STATION, aceAt, aceGrand, aceOf, acePlay, dealAces, rng, sidestep } from '@dreadmates/shared';
import { veiled } from '../../server/src/tricks.ts';
import { TestRoom } from './room.ts';

/** Out at sea with one of us on deck, and a raider beside us with these heroes aboard. */
function meet(aces: number[], far = 20) {
  const room = new TestRoom({ seed: 4 }), a = room.join('a'), r = room.room;
  room.cheat('a', { at: [0, 0, 0], anchor: 0, sail: 1, speed: 8, holdFire: true, foe: { far, bearing: 1.57, heading: 0 }, aces });
  const f = r.battle.foes[0], off = far, hold = () => Object.assign(f, { x: r.sim.x + Math.cos(r.sim.heading) * off, z: r.sim.z - Math.sin(r.sim.heading) * off, heading: r.sim.heading });
  r.battle.holdFire = false;
  // Nor do ours go off: Bo has shot one of them dead before he ever began.
  r.battle.fire = () => false;
  // Her guns are kept quiet, and her muskets do nobody harm: what is tried here is the heroes.
  const step = () => { hold(); f.gag = 1; r.state.hp[a.slot] = HP.full; room.step(); }, until = (done: () => boolean, seconds = 14) => { let n = 0; for (; n < seconds * 60 && !done(); n++) step(); return n / 60; };
  const play = () => acePlay(r.state.foes[0].aces), news = () => room.sent.filter((m) => m.type === 'news').map((m) => m.m?.id ?? m.m);
  return { room, r, a, f, men: f.crew.fencers.men as any[], step, until, play, news };
}

describe('heroes who sail with the raiders', () => {
  it('are four, never one of ours, three of them with a power, and those not the same in both ships while there are others', () => {
    for (let s = 1; s < 60; s++) {
      const ours = [HERO.ROOK, HERO.EMBER], one = dealAces(ours, [], rng(s)), two = dealAces(ours, one, rng(s + 99));
      for (const d of [one, two]) { expect(new Set(d).size).toBe(4); for (const h of d) expect(ours).not.toContain(h); expect(d.filter((h) => ACES[h]).length).toBeGreaterThanOrEqual(3); }
      // Not enough powers are left for two ships, so some are met twice. Whoever the other ship has not comes first.
      expect(two.filter((h) => !one.includes(h)).length).toBeGreaterThanOrEqual(3);
      for (const h of dealAces([HERO.ROOK, HERO.EMBER, HERO.TULLY, HERO.GALE], one, rng(s)).slice(0, 3)) expect([HERO.SILK, HERO.SAFFRON, HERO.NIX, HERO.JUNO, HERO.MARLOW, HERO.SMOKE]).toContain(h);
    }
  });
  it('all four of two raiders are at it before three quarters of a minute are over, for some wait for their moment, and never two of them warn at once', () => {
    for (const [one, two] of [[[HERO.SILK, HERO.EMBER], [HERO.GALE, HERO.ROOK]], [[HERO.EMBER, HERO.JUNO], [HERO.NIX, HERO.SILK]]]) {
      const room = new TestRoom({ seed: 5 }), r = room.room, seen = new Set<string>(); for (const n of ['a', 'b', 'c', 'd']) room.join(n);
      // As the game has them after the first evening: hands who know their trade, one of whom stays at the guns whatever comes.
      r.state.voyage = 2; const at = { at: [0, 0, 0], sail: 1, anchor: 0, speed: 8, pace: 1, holdFire: false, foe: { far: 38, bearing: 1.5, heading: 0 }, foe2: { far: 38, bearing: -1.5, heading: 0 }, aces: one, aces2: two };
      room.cheat('a', at); for (const f of r.battle.foes) f.season(false);
      // Nobody of ours lifts a hand, so they are kept from being beaten before it is over.
      for (let i = 0; i < 45 * 60; i++) {
        if (i % 12 === 0) room.cheat('a', { whole: true, flood: 0.3, hull: 1 });
        room.step(); let warn = 0;
        r.state.foes.forEach((f: any, id: number) => { if (acePlay(f.aces) === PLAY.WARNING) { warn++; seen.add(`${id}:${aceOf(f.aces, aceAt(f.aces))}`); } });
        expect(warn).toBeLessThan(2);
      }
      expect([...seen].sort()).toEqual([...one.map((h) => `0:${h}`), ...two.map((h) => `1:${h}`)].sort());
    }
  });
  it('come with every raid, and everybody is told who they are', () => {
    const w = meet([]); w.r.battle.gone(w.f, 0); w.r.battle.raid(w.r.sim); w.room.step();
    const n = w.r.state.foes[0].aces; const four = [0, 1, 2, 3].map((k) => aceOf(n, k)); for (const h of four.slice(0, 3)) expect(ACES[h]).toBeDefined(); expect(new Set(four).size).toBe(4); expect(four[3]).toBeGreaterThan(0);
  });
  it('show a new crew their faces first: one power and no ultimate in the very first raid, and all of it from the second on', () => {
    const w = meet([]), /* Of these only Ember has an ultimate, and she calls it from as near as this. */ all = [HERO.EMBER, HERO.JUNO, HERO.SILK, HERO.NIX], used = (gentle: boolean): { powers: Set<number>; grand: boolean } => {
      const powers = new Set<number>(); let grand = false; w.f.aces.deal(all, gentle);
      for (let i = 0; i < 70 * 60; i++) { w.step(); const n = w.r.state.foes[0].aces; if (acePlay(n) === PLAY.WARNING) { if (aceGrand(n)) grand = true; else powers.add(aceAt(n)); } }
      return { powers, grand };
    };
    const first = used(true); expect([...first.powers]).toEqual([0]); expect(first.grand).toBe(false);
    const next = used(false); expect(next.powers.size).toBeGreaterThan(1); expect(next.grand).toBe(true);
    // And that is how the game deals them.
    const { battle } = w.r, gentle: boolean[] = []; battle.foes[0].aces.deal = (_: number[], g = false) => { gentle.push(g); };
    battle.voyage = -1; for (let i = 0; i < 2; i++) { battle.gone(w.f, 0); gentle.length = 0; battle.random = () => 0.99; battle.raid(w.r.sim); expect(gentle.at(-1)).toBe(i === 0); }
  });
  it.each([HERO.ROOK, HERO.EMBER, HERO.NIX, HERO.TULLY, HERO.GALE, HERO.SILK, HERO.SAFFRON, HERO.JUNO, HERO.MARLOW, HERO.SMOKE])('hero %i warns first, and one hit in that time stops it', (h) => {
    const w = meet([h]), hurt = () => { if (h === HERO.TULLY && !w.f.hurts.open) w.f.hurts.strike(2, 0, 1); if (h === HERO.SAFFRON) w.f.crew.strike(1, 40, 0, 0, 0, true, false); };
    hurt(); w.until(() => w.play() === PLAY.WARNING);
    expect(w.play()).toBe(PLAY.WARNING); expect(aceAt(w.r.state.foes[0].aces)).toBe(0); expect(w.news()).toContain(`ace-${h}`);
    w.f.crew.strike(ACE.man, 5, 0, 0, 0, true, false); w.step();
    expect(w.play()).toBe(PLAY.READY); expect(w.news()).toContain('trick-spoilt'); expect(w.men[ACE.man].over).toBe(false); expect(w.f.tricks.hot).toBe(0);
    /* His ultimate has a clock of its own. */ let early = false; w.until(() => (early ||= w.play() !== PLAY.READY && !aceGrand(w.r.state.foes[0].aces)), ACES[h].again - 1); expect(early).toBe(false);
  });
  it('do what they are known for once the warning is over', () => {
    const go = (h: number, before?: (w: ReturnType<typeof meet>) => void, far = 20) => { const w = meet([h], far); before?.(w); w.until(() => w.play() === PLAY.WARNING); w.until(() => w.play() !== PLAY.WARNING, 5); return w; };
    // From where she likes to lie, and not only from close by.
    const rook = go(HERO.ROOK, undefined, 38); rook.until(() => !rook.men[ACE.man].leap, 3); rook.until(() => false, 2); expect(rook.men[ACE.man].over).toBe(true); expect(rook.men.filter((m) => m.over)).toHaveLength(1);
    expect(go(HERO.EMBER).f.tricks.hot).toBe(ACE.hot);
    const silk = go(HERO.SILK); expect(veiled(silk.f)).toBeGreaterThan(1); silk.until(() => silk.play() === PLAY.READY, 8); expect(veiled(silk.f)).toBe(1);
    const gale = go(HERO.GALE); for (let n = 0; n < 200; n++) gale.step(); expect(gale.r.sim.speed).toBeLessThan(5);
    const holes = (w: ReturnType<typeof meet>) => { for (let i = 0; i <= ACE.shut; i++) w.f.hurts.strike(2, i * 1.5 - 2, 1); w.f.alarm = true; };
    const tully = go(HERO.TULLY, holes); expect(tully.f.hurts.open).toBe(1);
    const soup = go(HERO.SAFFRON, (w) => w.f.crew.strike(1, 60, 0, 0, 0, true, false)); expect(soup.f.crew.health(1)).toBeGreaterThan(1 - 60 / RAIDERS.health + 0.3);
  });
  it('Nix swims it, under the bubbles, and Figs wets our powder for a while', () => {
    const w = meet([HERO.NIX], 30); let low = 9; w.until(() => w.men[ACE.man].leap > 0, 16); w.until(() => { low = Math.min(low, w.men[ACE.man].p.y); return !w.men[ACE.man].leap; }, 6);
    expect(low).toBeLessThan(-1); w.until(() => false, 1); expect(w.men[ACE.man].over).toBe(true); expect(w.men[ACE.man].p.y).toBeGreaterThan(0.5);
    const j = meet([HERO.JUNO]); j.until(() => j.news().includes('figs'), 16); expect(j.news()).toContain('figs');
    expect(j.r.battle.ready(0)).toBe(false); j.until(() => false, ACE.wet + 0.5); expect(j.r.battle.ready(0)).toBe(true);
  });
  it('Harrow slows us on a line and her guns follow, and Smoke hides her deck and blinds nobody of ours', () => {
    const w = meet([HERO.MARLOW], 38); w.until(() => w.play() === PLAY.WARNING); expect(w.r.sim.speed).toBeGreaterThan(5); w.f.guns.fill(9);
    w.until(() => w.play() === PLAY.ON, 4); expect(Math.max(...w.f.guns)).toBeLessThanOrEqual(ACE.follow); w.until(() => false, 3); expect(w.r.sim.speed).toBeLessThan(5);
    w.until(() => w.play() === PLAY.READY, 4); w.until(() => false, 6); expect(w.r.sim.speed).toBeGreaterThan(5.5);
    const s = meet([HERO.SMOKE]); s.until(() => s.play() === PLAY.ON); expect(veiled(s.f)).toBeGreaterThan(1); expect(s.r.battle.ruses.smoked.size).toBe(0); s.until(() => s.play() === PLAY.READY, 8); expect(veiled(s.f)).toBe(1);
  });
  it('Silk keeps her smoke for when they come in to board, if that is soon', () => {
    const w = meet([HERO.SILK]); let at = 0; w.until(() => { at += 1 / 60; if (at > ACE.first + 1) w.f.captain.mood = 4; return w.play() === PLAY.WARNING; }, 14); expect(at).toBeGreaterThan(ACE.first + 0.9); expect(at).toBeLessThan(ACE.first + 1.3);
  });
  it('do nothing while we are aboard her, nor once they are down', () => {
    const w = meet([HERO.SILK, HERO.GALE]); Object.assign(w.a, { frame: FRAME.FOE, x: 0.3, y: 1.5, z: 0.2, station: STATION.NONE, grounded: true });
    let any = false; w.until(() => (any ||= w.play() !== PLAY.READY), 12); expect(any).toBe(false);
    const v = meet([HERO.SILK, HERO.GALE]); v.f.crew.strike(2, 999); v.f.crew.strike(3, 999); v.until(() => (any ||= v.play() !== PLAY.READY), 14); expect(any).toBe(false);
  });
});

describe('her gunners', () => {
  it('step about at their places, a little way and never on to one another', () => {
    for (let t = 0; t < 400; t++) { const [a, b, c] = [1, 2, 3].map((i) => sidestep(0, i, t)); expect(Math.abs(a)).toBeLessThan(0.4); expect(5.4 + c - 4.25 - b).toBeGreaterThan(0.6); }
    const w = meet([]), z = new Set<string>(); w.until(() => { z.add(w.men[3].p.z.toFixed(1)); return false; }, 20); expect(z.size).toBeGreaterThan(4);
  });
});

describe('the one ultimate each raider has', () => {
  const ALL = [HERO.ROOK, HERO.EMBER, HERO.TULLY, HERO.GALE, HERO.SAFFRON];
  /** Something for each of them to be called over. */
  const cause = (w: ReturnType<typeof meet>, h: number) => { if (h === HERO.TULLY) { w.f.alarm = true; for (const z of [-2, 0, 2, 4]) w.f.hurts.strike(2, z, 1); } if (h === HERO.SAFFRON) { w.f.crew.strike(1, 999, 0, 0, 0, true, false); w.f.crew.strike(3, 60, 0, 0, 0, true, false); } };
  const big = (w: ReturnType<typeof meet>) => aceGrand(w.r.state.foes[0].aces), cries = (w: ReturnType<typeof meet>) => w.room.sent.filter((m) => m.type === 'ult' && m.m.foe !== undefined).map((m) => m.m.k);
  const call = (h: number, far = h === HERO.GALE ? 80 : 20) => { const w = meet([h], far); cause(w, h); w.f.aces.hasten(); w.until(() => big(w), 40); return w; };
  it.each(ALL)('hero %i screams it with a warning, and one hit in that time stops it for good', (h) => {
    const w = call(h);
    expect(big(w)).toBe(true); expect(cries(w)).toEqual(['call']); expect(GRANDS[h].warn).toBeGreaterThanOrEqual(2);
    w.f.crew.strike(ACE.man, 5, 0, 0, 0, true, false); w.step();
    expect(big(w)).toBe(false); expect(cries(w)).toEqual(['call', 'lost']);
    let again = false; w.until(() => (again ||= big(w)), 40); expect(again).toBe(false);
  });
  it('does what the hero is known for, once', () => {
    const done = (h: number) => { const w = call(h); w.until(() => cries(w).includes('on'), 6); return w; };
    const rook = done(HERO.ROOK); rook.until(() => false, 2); expect(rook.men.filter((m) => m.over)).toHaveLength(3); expect(rook.men[0].over).toBe(false);
    expect(done(HERO.EMBER).f.tricks.hot).toBe(GRAND.balls);
    expect(done(HERO.TULLY).f.hurts.open).toBe(0);
    const supper = done(HERO.SAFFRON); expect(supper.f.crew.up(1)).toBe(true); expect(supper.f.crew.health(1)).toBeCloseTo(GRAND.up, 1); expect(supper.f.crew.health(3)).toBe(1);
    const gale = done(HERO.GALE); let high = 0; const s = gale.r.state; expect(s.swell.from).toBeGreaterThan(0);
    const { x, z, dir } = s.swell; expect(Math.sin(dir) * (gale.r.sim.x - x) + Math.cos(dir) * (gale.r.sim.z - z)).toBeLessThan(0); gale.until(() => { high = Math.max(high, gale.r.pose.y); return false; }, 6); expect(high).toBeGreaterThan(2);
  });
  it('never comes together with another of theirs, and leaves two seconds between', () => {
    /* Not Rook: once he has taken them all over to us, nobody is left aboard her to do anything. */ const w = meet([HERO.EMBER, HERO.GALE, HERO.SILK, HERO.JUNO]), begun: number[] = []; let was: number = PLAY.READY;
    for (let n = 0; n < 60 * 90; n++) { w.step(); const p = w.play(); if (p === PLAY.WARNING && was !== PLAY.WARNING) begun.push(w.r.state.t); was = p; }
    expect(begun.length).toBeGreaterThan(4); for (let i = 1; i < begun.length; i++) expect(begun[i] - begun[i - 1]).toBeGreaterThan(2);
  });
});
