import { describe, expect, it } from 'vitest';
import { CUTTER, HOME, STORM, bankAt, berthOf, stormAt, stormOver, gustAt, stepShip, windDirection } from '@dreadmates/shared';
import { freshShip } from '../../server/src/battle.ts';
import { DT, TestRoom } from './room.ts';

const bolts = (t: TestRoom): any[] => t.sent.filter((s) => s.type === 'bolt').map((s) => s.m);
const news = (t: TestRoom): string[] => t.sent.filter((s) => s.type === 'news').map((s) => s.m.id);
/** A ship lying in open water, with somebody aboard. */
const out = (seed = 3, more: object = {}): TestRoom => { const t = new TestRoom({ seed, ...more }); t.join('a'); t.cheat('a', { at: [0, 0, 0], anchor: 1 }); t.step(); return t; };

describe('a storm', () => {
  it('is seen for two minutes, builds, holds and passes, never by a jump', () => {
    const holds = 120, end = STORM.build + holds + STORM.passes;
    expect(stormAt(-5, holds)).toBe(0); expect(stormAt(STORM.build + 1, holds)).toBe(1); expect(stormAt(end + 1, holds)).toBe(0); expect(stormOver(end + 31, holds)).toBe(true);
    expect(bankAt(-STORM.seen, holds)).toBe(0); expect(bankAt(-30, holds)).toBeGreaterThan(0.4); expect(bankAt(end - 32, holds)).toBeLessThan(-0.5); expect(Math.abs(bankAt(end + 31, holds))).toBeLessThan(0.01);
    for (let a = -130; a < end + 40; a++) { expect(Math.abs(stormAt(a + 1, holds) - stormAt(a, holds))).toBeLessThan(0.03); expect(Math.abs(bankAt(a + 1, holds) - bankAt(a, holds)), `${a}`).toBeLessThan(0.08); }
  });
  it('comes by itself on a real voyage, never in a test that did not ask, and the next one keeps its distance', () => {
    const quiet = out(); quiet.run(20); expect(quiet.room.state.front.from).toBe(0); expect(quiet.room.weather.next).toBe(Infinity);
    const t = out(3, { tempest: 1 }), first = t.room.weather.next - t.room.state.t;
    expect(first).toBeGreaterThanOrEqual(STORM.first - 1); expect(first).toBeLessThan(STORM.first + STORM.spread + 1);
    t.cheat('a', { front: 125 }); t.run(6); expect(news(t)).toContain('storm-seen'); expect(t.room.state.front.from).toBeGreaterThan(t.room.state.t + 100); expect(t.room.state.storm).toBeLessThan(0.02);
    t.run(120 + STORM.build + 40); expect(t.room.state.storm).toBeGreaterThan(0.9);
    t.room.state.t = t.room.state.front.from + STORM.build + t.room.state.front.holds + STORM.passes + 29; t.run(3);
    expect(news(t)).toContain('storm-gone'); expect(t.room.state.front.from).toBe(0); expect(t.room.weather.next - t.room.state.t).toBeGreaterThan(STORM.calm - 10);
    t.run(80); expect(t.room.state.storm).toBeLessThan(0.05);
  });
  it('is not brought by any player outside a test', () => {
    const was = process.env.DM_TEST; delete process.env.DM_TEST;
    try { const heard: string[] = [], t = new TestRoom({ seed: 1 }), R = t.room.constructor, r = new R(); r.broadcast = () => {}; r.setFixedTimestep = () => {}; const on = r.onMessage.bind(r); r.onMessage = (k: string, f: any) => { heard.push(k); return on(k, f); }; r.onCreate({ seed: 1, foe: 0, mates: 0 }); expect(heard).toContain('sail'); expect(heard).not.toContain('weather'); } finally { if (was !== undefined) process.env.DM_TEST = was; }
  });
});

describe('lightning', () => {
  it('falls all round, never near the ship, and never so often that the sky flickers', () => {
    const t = out(4, { storm: 1 }); t.run(240);
    const all = bolts(t), { ship } = t.room.state;
    expect(all.length).toBeGreaterThan(14);
    for (const [i, b] of all.entries()) { expect(Math.hypot(b.x - ship.x, b.z - ship.z)).toBeGreaterThan(STORM.near - 5); expect(b.mast).toBe(0); if (i) expect(b.t - all[i - 1].t).toBeGreaterThanOrEqual(STORM.apart - 0.02); }
  });
  it('may strike the mast: her masthead hums first, whoever has stepped away is safe, and she is little the worse', () => {
    const t = out(5, { storm: 1 }), st = t.room.state, m = t.room.ship.mast; t.join('b');
    t.cheat('a', { place: [0.9, t.room.ship.deck, m.z] }); t.cheat('b', { place: [0, t.room.ship.deck, m.z + 4] });
    t.cheat('a', { bolt: 1 }); t.run(1); expect(news(t)).toContain('mast-hums'); expect(st.hp[0]).toBe(100);
    t.run(STORM.hums); const b = bolts(t).filter((o) => o.mast);
    expect(b.length).toBe(1); expect(Math.hypot(b[0].x - t.room.sim.x, b[0].z - t.room.sim.z)).toBeLessThan(3);
    expect(st.hp[0]).toBe(100 - STORM.harm); expect(st.hp[1]).toBe(100); expect(st.hull).toBeGreaterThan(0.9); expect(st.hull).toBeLessThan(1); expect(news(t)).toContain('mast-struck');
  });
  it('leaves a ship in harbour alone', () => {
    const t = new TestRoom({ seed: 5, storm: 1 }); t.join('a'); t.cheat('a', { bolt: 1 }); t.run(8);
    expect(news(t)).not.toContain('mast-hums'); expect(bolts(t).some((b) => b.mast)).toBe(false);
  });
});

describe('gusts', () => {
  it('come and go in a storm and not in fair weather', () => {
    let most = 0, still = 0;
    for (let s = 0; s < 600; s += 0.1) { const g = gustAt(s, 1); most = Math.max(most, g); if (!g) still++; expect(gustAt(s, 0.3)).toBe(0); expect(Math.abs(gustAt(s + 0.05, 1) - g)).toBeLessThan(0.08); }
    expect(most).toBeGreaterThan(0.7); expect(still / 6000).toBeGreaterThan(0.5);
  });
  it('shove a ship downwind in open water, by a few metres at most, and never one at anchor or in a berth', () => {
    const run = (x: number, z: number, anchor: number, storm: number): { x: number; z: number } => { const s = { ...freshShip(), x, z, anchor }; for (let i = 0; i < 60 * 60; i++) stepShip(CUTTER, s, 100 + i * DT, storm, DT); return { x: s.x - x, z: s.z - z }; };
    const a = run(0, 0, 0, 1), w = windDirection(130), down = a.x * Math.sin(w) + a.z * Math.cos(w);
    expect(down).toBeGreaterThan(4); expect(down).toBeLessThan(25);
    expect(Math.hypot(...Object.values(run(0, 0, 1, 1)))).toBeLessThan(0.01);
    const b = berthOf(HOME, CUTTER.beam), h = run(b.x, b.z, 0, 1); expect(Math.hypot(h.x, h.z)).toBeLessThan(0.05);
  });
});
