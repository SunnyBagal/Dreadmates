import { describe, expect, it } from 'vitest';
import { BTN, CINDERHORN, FIRE, FRAME, LOOT, MOUTH, OPAL_AT, SHIPS, berthOf, digSite, falls, groundHeight, rockAt, scorch, siteCount, type Thrown } from '@dreadmates/shared';
import { TestRoom, idle } from './room.ts';

const I = CINDERHORN, slope = { x: I.x - 22, z: I.z + 4 };
/** One of the crew ashore, and the ship in her berth. */
function there(seed = 3, more: object = {}, at = slope): { t: TestRoom; p: any } {
  const t = new TestRoom({ seed, ...more }), b = berthOf(I, t.room.ship.beam);
  t.join('a'); t.cheat('a', { at: [b.x, b.z, 0], anchor: 1, land: [at.x, at.z] });
  return { t, p: t.player('a') };
}
const rocks = (t: TestRoom): Thrown[] => t.sent.filter((s) => s.type === 'rock').map((s) => s.m);
const news = (t: TestRoom, id: string): any => t.sent.find((s) => s.type === 'news' && s.m.id === id);
/** What somebody does who minds the marks: straight away from the nearest one they stand in, at their own walking pace, a moment late. */
function mindful(t: TestRoom, p: any): ReturnType<typeof idle> {
  const st = t.room.state, near = rocks(t).filter((r) => st.t - r.t > 0.6 && st.t - r.t < FIRE.flight && Math.hypot(p.x - r.x, p.z - r.z) < FIRE.reach + 0.4).sort((a, b) => a.t - b.t)[0];
  return near ? idle({ mz: 1, yaw: Math.atan2(p.x - near.x || 0.1, p.z - near.z) }) : idle();
}

describe('the fire island', () => {
  it('has a mountain that can be climbed, a crater with a floor, and its opal at the brink of the fire but not in it', () => {
    expect(MOUTH.y).toBeGreaterThan(9);
    const far = Math.hypot(OPAL_AT.x - MOUTH.x, OPAL_AT.z - MOUTH.z);
    expect(far).toBeGreaterThan(FIRE.pool + 1); expect(far).toBeLessThan(FIRE.pool + 3);
    // The best of it lies highest.
    for (const s of I.stash!) expect(Math.hypot(I.x + s.x - MOUTH.x, I.z + s.z - MOUTH.z)).toBeGreaterThan(far);
    expect(Array.from({ length: siteCount }, (_, i) => digSite(i)).filter((s) => s.isle === I).length).toBe(2);
  });
  it('throws rock from the crater to just where it said, in the time it said', () => {
    const o = { x: 0, y: 0, z: 0 }, r = { t: 0, x: I.x - 20, z: I.z + 9 };
    rockAt(r, 0, o); expect(Math.hypot(o.x - MOUTH.x, o.y - MOUTH.y, o.z - MOUTH.z)).toBeLessThan(0.01);
    rockAt(r, FIRE.flight, o); expect(Math.hypot(o.x - r.x, o.y - groundHeight(r.x, r.z), o.z - r.z)).toBeLessThan(0.01);
    rockAt(r, FIRE.flight / 2, o); expect(o.y).toBeGreaterThan(MOUTH.y + 10);
  });
  it('sleeps while nobody is near', () => {
    const t = new TestRoom({ seed: 4 }); t.join('a'); t.run(100);
    expect(rocks(t).length).toBe(0); expect(t.room.state.loot.some((a: any) => a.kind === LOOT.OPAL)).toBe(false);
  });
  it('rumbles seconds before it throws, never on the landing, and always leaves a way between the marks', () => {
    const { t } = there();
    t.cheat('a', { whole: 1 });
    for (let i = 0; i < 200 * 60; i++) { t.step(); t.room.state.hp[0] = 100; }
    const all = rocks(t), said = t.sent.filter((s) => s.type === 'news' && s.m.id === 'fire-rumbles');
    expect(said.length).toBeGreaterThan(1); expect(all.length).toBeGreaterThan(8);
    expect(all[0].t - said[0].m.t).toBeGreaterThanOrEqual(FIRE.warn - 0.05);
    for (const r of all) {
      expect(falls(r.x, r.z)).toBe(true);
      for (const d of SHIPS) { const b = berthOf(I, d.beam); expect(Math.hypot(r.x - b.x, r.z - b.z)).toBeGreaterThan(d.beam + FIRE.reach + 2); }
      for (const q of all) if (q !== r && Math.abs(q.t - r.t) < FIRE.flight) expect(Math.hypot(q.x - r.x, q.z - r.z)).toBeGreaterThanOrEqual(FIRE.clear);
    }
  });
  it('hurts whoever stands under a rock, less a little way off, and not at all beyond its mark', () => {
    expect(scorch(0)).toBe(FIRE.harm); expect(scorch(FIRE.reach - 0.1)).toBe(FIRE.singe); expect(scorch(FIRE.reach + 0.1)).toBe(0);
    let hurt = 0;
    for (let seed = 1; seed <= 6; seed++) { const { t } = there(seed); t.cheat('a', { volcano: 1 }); t.run(12); hurt += +(t.room.state.hp[0] < 100); }
    expect(hurt).toBeGreaterThan(2);
  });
  it('is fair: whoever minds the marks comes through a whole rage with most of their health', () => {
    let left = 0, least = 100;
    for (let seed = 1; seed <= 8; seed++) {
      const { t, p } = there(seed);
      t.room.volcano.rage = t.room.state.t + 60;
      for (let i = 0; i < 60 * 60; i++) t.step({ a: mindful(t, p) });
      const hp = p.frame === FRAME.LAND ? t.room.state.hp[0] : 0;
      left += hp / 8; least = Math.min(least, hp);
      expect(rocks(t).length).toBeGreaterThan(45);
    }
    expect(left).toBeGreaterThan(75); expect(least).toBeGreaterThan(20);
  }, 30_000);
  it('burns whoever wades into the fire', () => {
    const { t } = there(3, {}, MOUTH); t.run(1.1);
    expect(t.room.state.hp[0]).toBeLessThan(75); t.run(4); expect(t.room.state.hp[0] === 0 || t.player('a').frame === FRAME.SHIP).toBe(true);
  });
});

describe('the fire opal', () => {
  const lift = (seed = 3): { t: TestRoom; p: any; opal: any } => {
    const { t, p } = there(seed, {}, { x: OPAL_AT.x + 1.2, z: OPAL_AT.z });
    t.run(0.3); t.step({ a: idle({ yaw: -Math.PI / 2, pitch: -0.7, buttons: BTN.USE }) }); t.step();
    return { t, p, opal: t.room.state.loot.find((a: any) => a.kind === LOOT.OPAL) };
  };
  it('wakes the mountain when it is lifted, with time to start running, and the mountain tires', () => {
    const { t, p, opal } = lift();
    expect(p.load).toBe(LOOT.OPAL); expect(opal.by).toBe(1);
    const woke = news(t, 'fire-wakes'); expect(woke).toBeDefined();
    p.x = I.x - 60; p.z = I.z + 40;
    t.run(FIRE.warn + FIRE.rage + 6);
    const all = rocks(t).filter((r) => r.t > woke.m.t), last = Math.max(...all.map((r) => r.t));
    expect(all[0].t - woke.m.t).toBeGreaterThanOrEqual(FIRE.warn - 0.05); expect(all.length).toBeGreaterThan(50);
    expect(last - woke.m.t).toBeLessThan(FIRE.warn + FIRE.rage + 1);
  });
  it('burns whoever holds it too long on the island, and cools when it is set down', () => {
    const { t, p } = lift();
    t.room.volcano.rage = 0;
    t.run(FIRE.hold - 1); expect(t.room.state.hp[0]).toBe(100); expect(news(t, 'opal-burns')).toBeUndefined();
    t.run(3); expect(news(t, 'opal-burns')).toBeDefined(); expect(t.room.state.hp[0]).toBeLessThan(100); expect(p.load).toBe(LOOT.OPAL);
    t.step({ a: idle({ buttons: BTN.USE }) }); t.step(); expect(p.load).toBe(0);
    const hp = t.room.state.hp[0]; t.run(6); expect(t.room.state.hp[0]).toBeGreaterThanOrEqual(hp); expect(t.room.volcano.held).toBe(0);
  });
  it('gives every new pair of hands seven seconds, and whoever set it down only what it has cooled', () => {
    const { t, p, opal } = lift(), q = t.join('b'), hp = t.room.state.hp; t.cheat('b', { land: [p.x + 1, p.z] });
    t.room.volcano.rage = 0; t.room.volcano.wait = 999;
    /** From one to the other, or back to the same, after lying for so many seconds. Gives the seconds it can then be held. */
    const pass = (to: any, lies: number): number => {
      for (const o of [p, q]) if (o.load) t.room.haul.drop(o);
      t.run(lies); opal.by = to.slot + 1; to.load = LOOT.OPAL; hp[to.slot] = 100;
      let n = 0; while (hp[to.slot] === 100 && n < 60 * 15) { t.step(); n++; } return n / 60;
    };
    t.run(FIRE.hold - 0.5);
    for (const [to, lies] of [[q, 0.1], [p, 0.1], [q, 1.8]] as const) { const s = pass(to, lies); expect(s).toBeGreaterThanOrEqual(FIRE.fresh - 0.05); expect(s).toBeLessThan(FIRE.fresh + 1.5); }
    // To drop it and snatch it up again is no way round it.
    expect(pass(q, 0.2)).toBeLessThan(1.2); const s = pass(q, 1); expect(s).toBeGreaterThan(0.4); expect(s).toBeLessThan(3.2);
    expect(FIRE.rage).toBe(65);
  });
  it('does not burn on our own deck, and goes home if it is left lying', () => {
    const { t, p, opal } = lift();
    t.cheat('a', { place: [0, t.room.ship.deck, 0] }); expect(p.frame).toBe(FRAME.SHIP);
    // Put aboard, she let go of it where she stood: on the island, with nobody by.
    expect(opal.frame).toBe(FRAME.LAND);
    t.run(14); expect(Math.hypot(opal.x - OPAL_AT.x, opal.z - OPAL_AT.z)).toBeLessThan(0.1);
    t.room.haul.give(p, LOOT.OPAL); const kept = t.room.state.hp[0]; t.run(FIRE.hold + 4); expect(t.room.state.hp[0]).toBeGreaterThanOrEqual(kept);
  });
  it('is left alone by mates, who mind the marks as well as anybody', () => {
    const { t } = there(5, { mates: 1 }); t.join('b'); t.cheat('b', { land: [slope.x + 2, slope.z] });
    const st = t.room.state, bo = t.player('bo');
    t.cheat('a', { land: [slope.x, slope.z] });
    bo.station = 0; bo.frame = FRAME.LAND; bo.x = slope.x + 3; bo.z = slope.z + 3; bo.y = groundHeight(bo.x, bo.z);
    let hits = 0, was = st.hp[bo.slot], landed = 0;
    t.room.volcano.rage = st.t + 50;
    for (let i = 0; i < 50 * 60; i++) { t.step(); st.hp[0] = st.hp[1] = 100; if (st.hp[bo.slot] < was) hits++; was = st.hp[bo.slot] = 100; if (bo.frame === FRAME.LAND) landed++; expect(bo.load).not.toBe(LOOT.OPAL); }
    expect(landed).toBeGreaterThan(5 * 60); expect(hits).toBeLessThan(5);
  });
});
