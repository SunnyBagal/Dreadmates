import { describe, expect, it } from 'vitest';
import { ACE, ACES, GRAND, GRANDS, FRAME, HERO, HP, PLAY, RAIDERS, STATION, aceAt, aceGrand, aceOf, acePlay, dealAces, rng } from '@dreadmates/shared';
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
      // Only four powers are left for two ships, so some are met twice. Whoever the other ship has not comes first.
      expect(two.filter((h) => !one.includes(h)).length).toBeGreaterThanOrEqual(1);
      expect(dealAces([HERO.ROOK, HERO.EMBER, HERO.TULLY, HERO.GALE], one, rng(s)).slice(0, 2).sort()).toEqual([HERO.SILK, HERO.SAFFRON].sort());
    }
  });
  it('come with every raid, and everybody is told who they are', () => {
    const w = meet([]); w.r.battle.gone(w.f, 0); w.r.battle.raid(w.r.sim); w.room.step();
    const n = w.r.state.foes[0].aces; const four = [0, 1, 2, 3].map((k) => aceOf(n, k)); for (const h of four.slice(0, 3)) expect(ACES[h]).toBeDefined(); expect(new Set(four).size).toBe(4); expect(four[3]).toBeGreaterThan(0);
  });
  it.each([HERO.ROOK, HERO.EMBER, HERO.TULLY, HERO.GALE, HERO.SILK, HERO.SAFFRON])('hero %i warns first, and one hit in that time stops it', (h) => {
    const w = meet([h]), hurt = () => { if (h === HERO.TULLY && !w.f.hurts.open) w.f.hurts.strike(2, 0, 1); if (h === HERO.SAFFRON) w.f.crew.strike(1, 40, 0, 0, 0, true, false); };
    hurt(); w.until(() => w.play() === PLAY.WARNING);
    expect(w.play()).toBe(PLAY.WARNING); expect(aceAt(w.r.state.foes[0].aces)).toBe(0); expect(w.news()).toContain(`ace-${h}`);
    w.f.crew.strike(ACE.man, 5, 0, 0, 0, true, false); w.step();
    expect(w.play()).toBe(PLAY.READY); expect(w.news()).toContain('trick-spoilt'); expect(w.men[ACE.man].over).toBe(false); expect(w.f.tricks.hot).toBe(0);
    let early = false; w.until(() => (early ||= w.play() !== PLAY.READY), ACES[h].again - 1); expect(early).toBe(false);
  });
  it('do what they are known for once the warning is over', () => {
    const go = (h: number, before?: (w: ReturnType<typeof meet>) => void, far = 20) => { const w = meet([h], far); before?.(w); w.until(() => w.play() === PLAY.WARNING); w.until(() => w.play() !== PLAY.WARNING, 5); return w; };
    // From where she likes to lie, and not only from close by.
    const rook = go(HERO.ROOK, undefined, 38); rook.until(() => !rook.men[ACE.man].leap, 3); rook.until(() => false, 2); expect(rook.men[ACE.man].over).toBe(true); expect(rook.men.filter((m) => m.over)).toHaveLength(1);
    expect(go(HERO.EMBER).f.tricks.hot).toBe(ACE.hot);
    const silk = go(HERO.SILK); expect(veiled(silk.f)).toBeGreaterThan(1); silk.until(() => silk.play() === PLAY.READY, 8); expect(veiled(silk.f)).toBe(1);
    const gale = go(HERO.GALE); for (let n = 0; n < 200; n++) gale.step(); expect(gale.r.sim.speed).toBeLessThan(5);
    const holes = (w: ReturnType<typeof meet>) => { for (const z of [-1, 1, 3]) w.f.hurts.strike(2, z, 1); w.f.alarm = true; };
    const tully = go(HERO.TULLY, holes); expect(tully.f.hurts.open).toBe(1);
    const soup = go(HERO.SAFFRON, (w) => w.f.crew.strike(1, 60, 0, 0, 0, true, false)); expect(soup.f.crew.health(1)).toBeGreaterThan(1 - 60 / RAIDERS.health + 0.3);
  });
  it('do nothing while we are aboard her, nor once they are down', () => {
    const w = meet([HERO.SILK, HERO.GALE]); Object.assign(w.a, { frame: FRAME.FOE, x: 0.3, y: 1.5, z: 0.2, station: STATION.NONE, grounded: true });
    let any = false; w.until(() => (any ||= w.play() !== PLAY.READY), 12); expect(any).toBe(false);
    const v = meet([HERO.SILK, HERO.GALE]); v.f.crew.strike(2, 999); v.f.crew.strike(3, 999); v.until(() => (any ||= v.play() !== PLAY.READY), 14); expect(any).toBe(false);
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
    const w = meet([HERO.EMBER, HERO.GALE, HERO.SILK, HERO.ROOK]), begun: number[] = []; let was: number = PLAY.READY;
    for (let n = 0; n < 60 * 90; n++) { w.step(); const p = w.play(); if (p === PLAY.WARNING && was !== PLAY.WARNING) begun.push(w.r.state.t); was = p; }
    expect(begun.length).toBeGreaterThan(4); for (let i = 1; i < begun.length; i++) expect(begun[i] - begun[i - 1]).toBeGreaterThan(2);
  });
});
