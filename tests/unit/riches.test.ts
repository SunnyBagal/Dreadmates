import { describe, expect, it } from 'vitest';
import { BTN, COUNTER_AT, FRAME, ISLANDS, LAIR, LOAD, LOOT, PLACES_OFF, PLACES_ON, RICHES, ROCKS, SHIPS, SPOILS, TRADER, digSite, groundHeight, richLeft, richOf, startsFor, worth } from '@dreadmates/shared';
import { TestRoom, idle } from './room.ts';

const drawn = (seed: number, more: object = {}): TestRoom => new TestRoom({ seed, drawn: 1, ...more });
const troves = (t: TestRoom): any[] => t.room.riches.troves;
/** What is dealt, as text. */
const hand = (t: TestRoom): string => ISLANDS.map((i) => { const o = troves(t)[i.id]; return o ? `${o.which}x${o.pieces.length}` : '-'; }).join(' ');
const ashore = (t: TestRoom, id: string, x: number, z: number): void => { t.cheat(id, { land: [x, z] }); };

describe('a voyage drawn afresh', () => {
  it('gives twenty voyages that differ, each within bounds, and the same seed the same voyage', () => {
    const seen = new Set<string>(), starts = new Set<string>(), isles = new Set<number>();
    for (let seed = 1; seed <= 20; seed++) {
      const t = drawn(seed), s = t.room.state;
      seen.add(`${hand(t)} ${s.site} ${Math.round(t.room.sim.x)}`); starts.add(`${Math.round(t.room.sim.x)}`); isles.add(digSite(s.site).isle.id);
      expect(hand(t)).toBe(hand(drawn(seed)));
      expect(troves(t)[LAIR.id]).toBeUndefined();
      const kinds = troves(t).filter(Boolean).map((o) => o.which);
      expect(new Set(kinds).size).toBe(Math.min(kinds.length, RICHES.length));
      // The tide island holds two more than others, for the trouble.
      for (const [n, o] of troves(t).entries()) if (o) { const r = RICHES[o.which], more = ISLANDS[n].bounty ?? 0; expect(o.pieces.length).toBeGreaterThanOrEqual(r.least + more); expect(o.pieces.length).toBeLessThanOrEqual(r.most + more); }
      // The map never leads to where we already are.
      const start = startsFor(t.room.ship.beam).find((o) => Math.hypot(o.x - t.room.sim.x, o.z - t.room.sim.z) < 1)!;
      expect(digSite(s.site).isle.id).not.toBe(start.isle);
    }
    expect(seen.size).toBeGreaterThanOrEqual(19); expect(starts.size).toBe(startsFor(2).length); expect(isles.size).toBeGreaterThan(1);
  });
  it('is only for real voyages: rooms for tests of other things begin where they always did, on Gullbone Isle\'s map', () => {
    for (let i = 0; i < 12; i++) { const t = new TestRoom({ seed: i }); expect(t.room.riches).toBeUndefined(); expect(digSite(t.room.state.site).isle.id).toBe(1); expect(t.room.sim.z).toBe(ISLANDS[0].quay.z); }
  });
  it.each(SHIPS)('starts the $name somewhere safe: afloat, clear of rocks, and no nearer the black island than Lantern Cove', (d) => {
    for (const s of startsFor(d.beam)) {
      expect(Math.hypot(s.x - LAIR.x, s.z - LAIR.z)).toBeGreaterThan(450);
      for (const k of [d.stern, 0, d.bow]) expect(groundHeight(s.x + Math.sin(s.heading) * k, s.z + Math.cos(s.heading) * k)).toBeLessThan(d.keel);
      for (const r of ROCKS) expect(Math.hypot(s.x - r.x, s.z - r.z)).toBeGreaterThan(r.r + d.bow + 15);
    }
  });
  it('keeps room for it all on every island, dry on land and deep enough to dive for in the sea', () => {
    const most = Math.max(...RICHES.map((r) => r.most));
    for (const i of ISLANDS) if (i !== LAIR) {
      expect(PLACES_ON[i.id].length).toBeGreaterThanOrEqual(most); expect(PLACES_OFF[i.id].length).toBeGreaterThanOrEqual(most);
      for (const p of PLACES_ON[i.id]) expect(groundHeight(p.x, p.z)).toBeGreaterThan(i.shoals ? -1.8 : 0.4);
      for (const p of PLACES_OFF[i.id]) { const y = groundHeight(p.x, p.z); expect(y).toBeLessThan(-6); expect(y).toBeGreaterThan(-13); }
    }
  });
});

describe('finding it', () => {
  it('tells nobody what an island holds before one of the crew is there, and then everyone', () => {
    const t = drawn(3, { start: 2 }); t.join('a'); t.run(1);
    const st = t.room.state, isle = ISLANDS[1], o = troves(t)[1], kind = RICHES[o.which].kind;
    expect([...st.riches]).toEqual(ISLANDS.map(() => 0));
    expect(st.loot.some((a: any) => a.kind >= LOOT.RUM)).toBe(false);
    ashore(t, 'a', isle.quay.x - 9, isle.quay.z); t.run(1);
    expect(richOf(st.riches[1])!.kind).toBe(kind); expect(richLeft(st.riches[1])).toBe(o.pieces.length);
    expect(t.sent.some((s) => s.type === 'news' && s.m.id.startsWith('riches:1:'))).toBe(true);
    for (const i of [0, 2, 3]) expect(st.riches[i]).toBe(0);
    // Up to each of them in turn, and it is there.
    for (const p of o.pieces) { ashore(t, 'a', p.x + (RICHES[o.which].sunk ? 0 : 1), p.z); t.run(0.5); expect(st.loot.some((a: any) => a.kind === kind && Math.hypot(a.x - p.x, a.z - p.z) < 0.1)).toBe(true); }
    // Left alone it goes back into hiding, and the slots are free again. What is known stays known.
    t.cheat('a', { at: [0, 0, 0] }); t.cheat('a', { place: [0, 1.5, 0] }); t.run(1);
    expect(st.loot.some((a: any) => a.kind === kind)).toBe(false); expect(richLeft(st.riches[1])).toBe(o.pieces.length);
  });
  it('counts down as it is taken, pays as the trader pays, and deals again with the next map', () => {
    let t!: TestRoom, seed = 0; do t = drawn(++seed, { start: 2 }); while (RICHES[troves(t)[1].which].sunk);
    const a = t.join('a'), st = t.room.state, o = troves(t)[1], p = o.pieces[0], n = o.pieces.length, kind = RICHES[o.which].kind, was = hand(t);
    ashore(t, 'a', p.x + 1, p.z); t.run(0.6);
    t.step({ a: idle({ yaw: -Math.PI / 2, buttons: BTN.USE }) }); t.run(0.6);
    expect(a.load).toBe(kind); expect(richLeft(st.riches[1])).toBe(n - 1);
    const gold = st.gold; a.x = COUNTER_AT.x; a.z = COUNTER_AT.z; a.y = groundHeight(a.x, a.z); t.step();
    t.step({ a: idle({ yaw: Math.PI / 2, buttons: BTN.USE }) });
    expect(st.gold - gold).toBe(worth(kind, 0));
    // The great chest sold: everything is dealt again but on the island they stand on.
    const site = digSite(st.site).isle.id, here = troves(t)[TRADER.id];
    t.step(); t.cheat('a', { hands: 1 }); t.step({ a: idle({ yaw: Math.PI / 2, buttons: BTN.USE }) });
    expect(st.voyage).toBe(1); expect(digSite(st.site).isle.id).not.toBe(site); expect(hand(t)).not.toBe(was); expect(troves(t)[TRADER.id]).toBe(here); expect(st.riches[1]).toBe(0);
    expect(t.sent.filter((s) => s.type === 'sold').at(-1)!.m.to).toBe(digSite(st.site).isle.id);
  });
});

describe('carrying it', () => {
  const holding = (kind: number): { t: TestRoom; a: any } => { const t = new TestRoom(), a = t.join('a'); t.run(0.5); t.cheat('a', { hands: kind }); t.step(); return { t, a }; };
  const lost = (t: TestRoom, id: string): boolean => t.sent.some((s) => s.type === 'news' && s.m.id === id);
  it('is each its own burden: silver slowest, pearls none at all', () => {
    const far = (kind: number): number => { const { t, a } = holding(kind), i = ISLANDS[1]; ashore(t, 'a', i.x + 15, i.z - 26); t.cheat('a', { hands: kind }); t.run(0.3); const x = a.x, z = a.z; t.run(1.5, { a: idle({ mz: 1, yaw: 0.6 }) }); return Math.hypot(a.x - x, a.z - z); };
    const [silver, relic, rum, spice, pearls] = [LOAD.SILVER, LOAD.RELIC, LOAD.RUM, LOAD.SPICE, LOAD.PEARLS].map(far);
    expect(silver).toBeLessThan(relic); expect(relic).toBeLessThan(rum); expect(rum).toBeLessThan(spice); expect(spice).toBeLessThan(pearls);
  });
  it('spoils spice after a while in the sea, and no sooner', () => {
    const { t, a } = holding(LOAD.SPICE); t.cheat('a', { swim: true }); t.cheat('a', { hands: LOAD.SPICE });
    t.run(SPOILS - 1); expect(a.load).toBe(LOAD.SPICE); expect(lost(t, 'spice-wet')).toBe(true);
    t.run(1.5); expect(a.load).toBe(0); expect(lost(t, 'spice-gone')).toBe(true); expect(t.room.state.loot.some((l: any) => l.kind === LOAD.SPICE)).toBe(false);
  });
  it('breaks an idol when its bearer is struck down or falls from a height, and not at a jump', () => {
    const jump = holding(LOAD.RELIC); jump.t.run(1, { a: idle({ buttons: BTN.JUMP }) }); expect(jump.a.load).toBe(LOAD.RELIC);
    const down = holding(LOAD.RELIC); down.t.cheat('a', { hurt: 100 }); down.t.run(0.2); expect(lost(down.t, 'relic-broken')).toBe(true); expect(down.t.room.state.loot.some((l: any) => l.kind === LOAD.RELIC)).toBe(false);
    const fall = holding(LOAD.RELIC), s = digSite(0); ashore(fall.t, 'a', s.x, s.z); fall.t.cheat('a', { hands: LOAD.RELIC }); fall.t.run(0.2); expect(fall.a.load).toBe(LOAD.RELIC);
    fall.a.y += 4; fall.a.grounded = false; fall.t.run(1.2); expect(fall.a.load).toBe(0); expect(lost(fall.t, 'relic-broken')).toBe(true);
  });
  it('lets rum float and silver sink', () => {
    for (const [kind, deep] of [[LOAD.RUM, false], [LOAD.SILVER, true], [LOAD.PEARLS, true]] as const) {
      const { t, a } = holding(kind); t.cheat('a', { swim: true }); t.cheat('a', { hands: kind }); t.step({ a: idle({ buttons: BTN.USE }) });
      expect(a.load).toBe(0); expect(t.room.state.loot.find((l: any) => l.kind === kind)).toMatchObject({ frame: FRAME.WATER, deep });
    }
  });
});
