import { describe, expect, it } from 'vitest';
import { BO, FOE_MEN, FRAME, LOOT, ORDER, RAIDER, RAIDERS, STATION, onFoe } from '@dreadmates/shared';
import { TestRoom } from './room.ts';

/** Bo, three mates and a player who stands on our deck, with a raider close by. `beaten`: her crew are down and she has struck. */
function beside(o: { beaten?: boolean; far?: number; anchor?: number; seed?: number; level?: number; team?: number[]; heading?: number; landed?: boolean } = {}) {
  const r = new TestRoom({ seed: o.seed ?? 3, mates: 1, level: o.level ?? 1 }), { room } = r, a = r.join('a', { hero: 3, team: o.team ?? [1, 2, 4] });
  r.cheat('a', { at: [0, 0, 0], anchor: o.anchor ?? 1, sail: 0, speed: 0, holdFire: true, foe: { far: o.far ?? 14, bearing: 1.57, heading: o.heading ?? 0 } });
  const f = room.battle.foes[0]; f.speed = 0;
  Object.assign(a, { x: 0, y: room.ship.deck, z: 0.6, station: STATION.NONE });
  r.step();
  if (o.beaten !== false) { for (let i = 0; i < FOE_MEN; i++) f.crew.strike(i, RAIDERS.health); if (o.landed !== false) { room.haul.lade(0); room.battle.strike(f); room.haul.yield(0); } r.step(); }
  const mates = () => [...room.state.players.values()].filter((p: any) => p.bot) as any[], loot = room.state.loot as any[];
  const hers = () => loot.filter((l) => l.kind && l.frame === FRAME.FOE && !l.by), ours = () => loot.filter((l) => l.kind && l.frame === FRAME.SHIP && !l.by), n = hers().length;
  const over = () => mates().filter((p) => onFoe(p.frame));
  const until = (seconds: number, done: () => boolean, each: () => void = () => {}) => { for (let i = 0; i < seconds * 60; i++) { r.step(); each(); if (done()) return i / 60; } return Infinity; };
  return { r, room, a, f, mates, hers, ours, over, until, n, tell: (order: number, who = -1) => room.brains.order(a, order, who) };
}

describe('Told to loot, the mates and a beaten raider', () => {
  it('go below for her goods, bring them home, and are off her before she sinks', () => {
    for (const seed of [3, 4, 7]) {
      const v = beside({ seed }), planks = v.room.state.planks, food = v.room.state.food; expect(v.n).toBeGreaterThan(0);
      v.tell(ORDER.LOOT); let below = false, last = 0;
      v.until(130, () => v.f.flood >= 1, () => { below ||= v.over().some((p) => p.y < RAIDER.deck - 1); last = v.over().length; });
      const home = v.ours().length + (v.room.state.planks - planks) / 2 + (v.room.state.food > food ? 1 : 0);
      expect(below, `seed ${seed}`).toBe(true); expect(v.hers(), `seed ${seed}`).toHaveLength(0); expect(home, `seed ${seed}`).toBeGreaterThanOrEqual(v.n);
      expect(last).toBe(0);
    }
  });
  it('lie beside her when she and we are adrift, with Bo at our wheel', () => {
    const v = beside({ anchor: 0, far: 45 }); v.tell(ORDER.LOOT); let gone = 0, off = 0, home = 0;
    v.until(130, () => v.f.flood >= 1, () => { if (v.f.flood < 0.99) home = v.ours().length; if (onFoe(v.r.player('bo').frame)) gone++; off = v.over().length; });
    expect(home).toBeGreaterThan(0); expect(gone).toBe(0); expect(off).toBe(0);
  });
  it.each([[1, 11], [1, 12], [2, 14], [3, 16], [3, 17], [4, 18]])('are brought to her by Bo however she lies, on ship %i (seed %i)', (level, seed) => {
    const v = beside({ level, seed, anchor: 0, far: 60, heading: seed }); v.tell(ORDER.LOOT); let hers = v.n, below = false, off = 0;
    v.until(130, () => v.f.flood >= 1, () => { if (v.f.flood < 0.99) hers = v.hers().length; below ||= v.over().some((p) => p.y < RAIDER.deck - 1); off = v.over().length; });
    expect(below).toBe(true); expect(hers).toBeLessThanOrEqual(Math.max(0, v.n - 3)); expect(off).toBe(0);
  });
  it('sail on when we say so with T, and not before they are off her', () => {
    const v = beside({ anchor: 0 }); v.tell(ORDER.LOOT); expect(v.until(60, () => v.over().length > 0)).toBeLessThan(60);
    v.r.step(); v.room.order(v.a, 0); let left = 0;
    v.until(90, () => v.room.sim.speed > 5, () => { if (Math.hypot(v.f.x - v.room.sim.x, v.f.z - v.room.sim.z) > 60 && v.over().length) left++; });
    expect(left).toBe(0); expect(v.over()).toHaveLength(0); expect(v.room.sim.speed).toBeGreaterThan(5); expect(v.mates().every((p) => p.frame === FRAME.SHIP)).toBe(true);
  });
  it('do not go unless they are told', () => {
    const v = beside(); let went = 0;
    v.until(60, () => false, () => { went += v.over().length; }); expect(went).toBe(0); expect(v.hers()).toHaveLength(v.n);
  });
  it('do not go while any of her men stands', () => {
    const v = beside({ beaten: false }); v.tell(ORDER.LOOT); let went = 0;
    v.until(15, () => false, () => { went += v.over().length; }); expect(went).toBe(0);
  });
  it('do not go to one that is about to sink, and leave her with what they have when she is', () => {
    const late = beside(); late.f.held = 99; late.f.flood = 0.7; late.tell(ORDER.LOOT); let went = 0;
    late.until(11, () => false, () => { went += late.over().length; }); expect(went).toBe(0);
    const v = beside(); v.tell(ORDER.LOOT); expect(v.until(60, () => v.over().some((p) => p.y < RAIDER.deck - 1))).toBeLessThan(60);
    v.f.held = 99; v.f.flood = 0.55; let left = 1; v.until(30, () => v.f.flood >= 1, () => { left = v.over().length; }); expect(left).toBe(0);
  });
  it('board one whose crew are all down though nobody has set foot on her yet', () => {
    const v = beside({ landed: false }); v.tell(ORDER.LOOT);
    let went = false;
    expect(v.until(120, () => v.ours().some((l) => l.kind === LOOT.BARREL), () => { went ||= v.over().length > 0; })).toBeLessThan(120);
    expect(went).toBe(true); expect(v.f.boardable).toBe(true);
  });
  it('send Bo too, when he is the one who is told', () => {
    const v = beside(); v.tell(ORDER.LOOT, BO);
    expect(v.until(60, () => onFoe(v.r.player('bo').frame))).toBeLessThan(60);
    expect(v.until(80, () => v.ours().length > 0)).toBeLessThan(80);
  });
  it('are washed out of her if she goes down with them below, swim home, and lose nothing they held', () => {
    const v = beside(), own = v.ours().length; v.tell(ORDER.LOOT);
    expect(v.until(60, () => v.over().some((p) => p.y < RAIDER.deck - 1 && p.load))).toBeLessThan(60);
    const held = v.mates().filter((p) => p.load).length; v.f.flood = 1;
    expect(v.until(60, () => v.mates().every((p) => p.frame === FRAME.SHIP && !p.load))).toBeLessThan(60);
    for (const p of v.mates()) expect(v.room.state.hp[p.slot]).toBeGreaterThan(0);
    expect(v.ours().length - own + (v.room.state.planks > 2 ? 1 : 0) + (v.room.state.food > 2 ? 1 : 0)).toBeGreaterThanOrEqual(held);
  });
  it('never go two for one thing, and look for another when somebody else has it', () => {
    const v = beside(); let twice = 0, lone = false;
    // One thing left in her.
    v.hers().slice(1).forEach((l) => { l.kind = 0; }); const last = v.hers()[0]; v.tell(ORDER.LOOT);
    const after = () => v.room.brains.minds.filter((m: any) => m.job?.name === 'fetch' && m.at === v.room.state.loot.indexOf(last));
    v.until(12, () => v.over().length > 0 && v.over().every((p) => p.y < RAIDER.deck - 1), () => { twice = Math.max(twice, after().length); lone ||= after().length === 1; });
    expect(twice).toBe(1); expect(lone).toBe(true);
    // The captain has it out from under his nose.
    v.room.haul.take(v.a, v.room.state.loot.indexOf(last)); expect(last.by).toBe(v.a.slot + 1);
    v.until(1, () => false); expect(after()).toHaveLength(0);
    expect(v.until(40, () => v.over().length === 0 && v.mates().every((p) => p.frame === FRAME.SHIP))).toBeLessThan(40); expect(last.by).toBe(v.a.slot + 1);
  });
  it.each([['mend', ORDER.MEND], ['bail', ORDER.BAIL], ['man the guns', ORDER.GUNS], ['fetch somebody', ORDER.FETCH], ['fight', ORDER.FIGHT], ['do as they like', ORDER.FREE]] as const)('told to %s with goods in their arms, carry them home first and then do it', (_name, order) => {
    const v = beside(); v.r.cheat('a', { breach: 2, flood: 0.2 }); v.tell(ORDER.LOOT);
    expect(v.until(60, () => v.over().some((p) => p.load))).toBeLessThan(60);
    const p = v.over().find((o) => o.load), l = v.room.haul.carried(p), { kind } = l; v.tell(order, p.slot);
    expect(v.until(45, () => !p.load, () => { if (!p.load) return; expect(l.by).toBe(p.slot + 1); })).toBeLessThan(45);
    expect(p.frame).toBe(FRAME.SHIP); if (kind !== LOOT.PLANKS && kind !== LOOT.FRUIT) expect(l.frame).toBe(FRAME.SHIP);
    v.until(3, () => false); expect(v.room.brains.mindOf(p.slot).job?.name).not.toBe('fetch');
  });
  it('told to stay there, stay, but not until she sinks under them', () => {
    const v = beside(); v.tell(ORDER.LOOT); expect(v.until(60, () => v.over().length > 0 && v.over().every((p) => p.y < RAIDER.deck - 1))).toBeLessThan(60);
    v.tell(ORDER.HOLD); v.until(5, () => false); expect(v.over().length).toBeGreaterThan(0);
    let last = 1; v.until(120, () => v.f.flood >= 1, () => { last = v.over().length; }); expect(last).toBe(0);
  });
});
