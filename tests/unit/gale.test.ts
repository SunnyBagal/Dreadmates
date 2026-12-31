import { describe, expect, test } from 'vitest';
import { BLOWS_ON, BTN, CHARGE, FRAME, GUST, HANDS, HERO, HOOK, MOVES, PLIGHT, RAIDER, RIDE, STATION, SHIPS, SWELL, VERB, WASH, WORK, foeFrame, hullHalfWidth, railGap } from '@dreadmates/shared';
import { TestRoom, idle } from './room.ts';

/** Gale on our deck with a raider lying off our left side. `more` is what else the room is told. */
function sea(far = 40, more = {}, others: number[] = []) {
  const r = new TestRoom(), p = r.join('a', { hero: HERO.GALE }), mates = others.map((hero, i) => r.join(`m${i}`, { hero })), st = r.room.state, { sim, battle } = r.room, foe = battle.foes[0];
  r.cheat('a', { at: [0, 0, 0], anchor: 1, speed: 0, holdFire: true, foe: { far, bearing: Math.PI / 2, heading: 0 }, ...more });
  Object.assign(foe, { speed: 0, sail: 0 });
  r.cheat('a', { place: [0, r.room.ship.deck, 0] }); r.run(0.2);
  const works = (kind: number) => st.works.filter((w: any) => w.kind === kind), told = (k: string) => r.sent.filter((m) => m.type === 'able' && m.m.k === k);
  /** The moment her screen shows as she presses. */
  const now = () => ({ seen: Math.round(st.t * 60) & 0xffff });
  const q = (off: number) => r.step({ a: idle({ buttons: BTN.ABILITY, yaw: off, aimYaw: off + sim.heading, ...now() }) });
  return { r, p, mates, st, sim, battle, foe, works, told, q, now };
}

describe('the wind', () => {
  test('towards the bow fills the sail, and she makes more than her best', () => {
    const { r, sim, q, works } = sea(200, { anchor: 0, sail: 1, speed: 5 }), top = r.room.ship.handling.top;
    q(0.1); expect(works(WORK.WIND)[0].n).toBe(BLOWS_ON.SAIL);
    r.run(4); expect(sim.speed).toBeGreaterThan(top * 1.25); expect(sim.speed).toBeLessThan(top * 1.7);
    r.run(6); expect(works(WORK.WIND)).toHaveLength(0); expect(sim.speed).toBeLessThan(top * 1.15);
  });
  /** Balls fired straight at us from one side. Gives how many of them struck. */
  const volley = (side: number, up: boolean) => {
    const { r, battle, q } = sea(200, { bearing: 1 }), from = r.sent.length;
    if (up) q(Math.PI / 2);
    for (let i = 0; i < 6; i++) { const s = battle.shot(1, 0); Object.assign(s, { x: side * 45, y: 2.5, z: -3 + i, vx: -side * 60, vy: 7, vz: 0 }); battle.loose(s); }
    r.run(5);
    return r.sent.slice(from).filter((m) => m.type === 'hit' && m.m.ship === 0).length;
  };
  test('over the side throws their balls over us, and leaves the other side open', () => {
    const open = volley(1, false);
    expect(open).toBeGreaterThan(3);
    expect(volley(1, true)).toBe(0);
    expect(volley(-1, true)).toBeGreaterThan(open - 2);
  });
  test('says that it has bent a ball, so everyone sees it go', () => {
    const { r, battle, q } = sea(200); q(Math.PI / 2);
    const s = battle.shot(1, 0); Object.assign(s, { x: 45, y: 2.5, z: 0, vx: -60, vy: 7, vz: 0 }); battle.loose(s); r.run(1);
    const m = r.sent.find((o) => o.type === 'skip')!; expect(m.m.bent).toBe(true); expect(m.m.id).toBe(s.id); expect(m.m.vy).toBeGreaterThan(20);
  });
  test('on her deck blows men back and off their feet, but only those she looks at', () => {
    const { r, p, foe, now } = sea(14), men = foe.crew.fencers.men;
    p.frame = foeFrame(0); Object.assign(p, { x: 0, y: RAIDER.deck, z: -1, grounded: true });
    Object.assign(men[1].p, { x: 0, y: RAIDER.deck, z: 2 }); Object.assign(men[2].p, { x: 0, y: RAIDER.deck, z: -4 }); r.step();
    const a = men[1].p.z, b = men[2].p.z;
    r.step({ a: idle({ buttons: BTN.ABILITY, ...now() }) }); r.run(0.4);
    expect(men[1].p.z).toBeGreaterThan(a + 0.8); expect(men[2].p.z).toBeLessThan(b + 2.6);
    expect(p.cool).toBeGreaterThan(MOVES[HERO.GALE].q.wait - 60);
  });
  test('is nothing in the water, and costs nothing', () => {
    const { p, q } = sea(200); p.frame = FRAME.WATER; q(0); expect(p.cool).toBe(0);
  });
  test('spreads fire from one burning man to the next, with Ember aboard', () => {
    const { r, p, foe, st, now } = sea(14, {}, [HERO.EMBER]), men = foe.crew.fencers.men;
    p.frame = foeFrame(0); Object.assign(p, { x: 0, y: RAIDER.deck, z: -1, grounded: true });
    Object.assign(men[1].p, { x: 0, y: RAIDER.deck, z: 1.5 }); Object.assign(men[2].p, { x: 0.8, y: RAIDER.deck, z: 2.4 });
    foe.crew.feel(1, VERB.BURN, 1, 5, 0, { x: 0, y: 0, z: 0 }); r.step();
    r.step({ a: idle({ buttons: BTN.ABILITY, ...now() }) }); r.step();
    expect(st.foes[0].fencers[2].plight & PLIGHT.BURNING).toBeTruthy();
    expect(r.sent.some((m) => m.type === 'pair' && m.m.id === 'fanned')).toBe(true);
  });
});

describe('the great wave', () => {
  const call = (o: ReturnType<typeof sea>, off = 0) => {
    o.r.room.ables.ults.charge(o.p.slot, CHARGE.full);
    o.r.step({ a: idle({ hands: HANDS.ULT, yaw: off, aimYaw: off }) }); o.r.run(MOVES[HERO.GALE].ult.warn + 0.05);
  };
  test('comes from behind, and carries us at twice our speed when we keep our stern to it', () => {
    const o = sea(200, { anchor: 0, sail: 1, speed: 8 }), top = o.r.room.ship.handling.top;
    call(o); let best = 0;
    for (let i = 0; i < SWELL.lasts * 60; i++) { o.r.step(); best = Math.max(best, o.sim.speed); }
    expect(best).toBeGreaterThan(top * 1.6);
    expect(o.told('rolled').filter((m) => m.m.ship === 0)).toHaveLength(0);
    expect(o.st.swell.from).toBe(0);
  });
  test('rolls a raider caught side-on: water in her, her guns wet, her men down', () => {
    const o = sea(60, { foe: { far: 60, bearing: 0.5, heading: Math.PI / 2 } }); Object.assign(o.foe, { speed: 0, sail: 0, anchor: 1 });
    o.foe.adrift = true;
    call(o); let gag = 0, down = false; const flood = o.foe.flood;
    for (let i = 0; i < SWELL.lasts * 60; i++) { o.r.step(); gag = Math.max(gag, o.foe.gag); down ||= [0, 1, 2, 3].every((i) => !o.foe.crew.up(i) || o.st.foes[0].fencers[i].plight & PLIGHT.HELD); }
    expect(o.told('rolled').filter((m) => m.m.ship === 1)).toHaveLength(1);
    expect(o.foe.flood).toBeGreaterThanOrEqual(flood + RIDE.water - 0.01); expect(gag).toBeGreaterThan(RIDE.guns - 0.5); expect(down).toBe(true);
  });
  test('no raider rides it: with her stern to it she is rolled and stopped, and only her bow saves her', () => {
    for (const [heading, times] of [[0, 1], [Math.PI, 0]]) {
      const o = sea(60, { foe: { far: 60, bearing: 0.5, heading } }); Object.assign(o.foe, { speed: 0, sail: 0, anchor: 1 }); o.foe.adrift = true;
      const { x, z } = o.foe; call(o); o.r.run(SWELL.lasts);
      expect(o.told('rolled').filter((m) => m.m.ship === 1)).toHaveLength(times); expect(Math.hypot(o.foe.x - x, o.foe.z - z)).toBeLessThan(12);
    }
  });
  /** The wave goes over us once, with everybody put where `where` says. Who went over the side? */
  const over = (where: [number, number, number][], more: (o: ReturnType<typeof sea>) => void = () => {}) => {
    const o = sea(200, {}, where.slice(1).map((_, i) => [HERO.ROOK, HERO.EMBER, HERO.NIX][i])), all = [o.p, ...o.mates];
    all.forEach((p, i) => o.r.cheat(i ? `m${i - 1}` : 'a', { place: where[i] })); more(o);
    // Bo is out of its reach, below.
    for (const b of o.st.players.values()) if (b.bot) Object.assign(b, { x: 0, y: SHIPS[0].hold.floor, z: (SHIPS[0].hold.z0 + SHIPS[0].hold.z1) / 2, station: 0 });
    (o.r.room.ables.parts[HERO.GALE] as any).rollUs(); let step = 0; const was = all.map((p) => ({ x: p.x, y: p.y, z: p.z }));
    const wet = all.map(() => false);
    for (let n = 0; n < 150; n++) { o.r.step(); all.forEach((p, i) => { if (p.frame === FRAME.SHIP && !wet[i]) { step = Math.max(step, Math.hypot(p.x - was[i].x, p.z - was[i].z)); was[i] = { x: p.x, y: p.y, z: p.z }; } if (p.frame === FRAME.WATER) wet[i] = true; }); }
    return { wet, step, o };
  };
  test('everybody by our rail goes over the side with it, off the wheel and the guns too, and those amidships stay', () => {
    const d = SHIPS[0], z = 2, by = hullHalfWidth(d, z) - 0.7;
    expect(over([[by, d.deck, z], [-by, d.deck, z], [0, d.deck, -1.6]]).wet).toEqual([true, true, false]);
    const gun = over([[by, d.deck, z], [0, d.deck, -1.6]], (o) => o.r.cheat('a', { station: STATION.CANNON })); expect(gun.wet).toEqual([true, false]);
  });
  test('with nobody by it the nearest goes, the captain at his wheel among them, and nobody at all if all are below', () => {
    const d = SHIPS[0], a = over([[0.4, d.deck, -1.6], [0, d.deck, -1.6]]); expect(a.wet).toEqual([true, false]); expect(a.step).toBeLessThan(0.3);
    const helm = over([[0, d.deck, 0]], (w) => w.r.cheat('a', { station: STATION.HELM })); expect(helm.wet).toEqual([true]);
    expect(over([[0, d.hold.floor, (d.hold.z0 + d.hold.z1) / 2]]).wet).toEqual([false]);
  });
  test('takes a raider\'s men from her rail: they are out of it for a while, and climb back no worse than they were', () => {
    const o = sea(60), men = o.foe.crew.fencers.men, by = (i: number) => railGap(RAIDER, men[i].p.x, men[i].p.y, men[i].p.z, { x: 0, z: 0 }) < WASH.rail, near = [0, 1, 2, 3].filter(by);
    o.foe.crew.strike(1, 20, 0, 0, 0, true, false); const left = o.foe.crew.health(1);
    (o.r.room.ables.parts[HERO.GALE] as any).rollHer(o.foe); const gone = [0, 1, 2, 3].filter((i) => !o.foe.crew.up(i));
    expect(gone.length).toBeGreaterThan(0); if (near.length) expect(gone).toEqual(near); expect(o.told('overboard')).toHaveLength(gone.length);
    o.r.run(WASH.swims - 1); expect(gone.some((i) => o.foe.crew.up(i))).toBe(false);
    o.r.run(1.2); expect(gone.every((i) => o.foe.crew.up(i))).toBe(true); expect(o.foe.crew.health(1)).toBeCloseTo(left, 5);
  });
  test('catches a raider whose captain is at his wheel often enough to be worth the shout, and not every time', () => {
    let hit = 0; const n = 16;
    for (let k = 0; k < n; k++) {
      const o = sea(30 + (k % 3) * 15); Object.assign(o.foe, { anchor: 0, sail: 0.8, speed: 6, pace: 0.7, heading: k * 1.1 }); o.r.run(1 + k * 0.13);
      call(o, Math.atan2(o.foe.x - o.sim.x, o.foe.z - o.sim.z)); o.r.run(SWELL.lasts); hit += o.told('rolled').filter((m) => m.m.ship === 1).length;
    }
    expect(hit).toBeGreaterThan(3); expect(hit).toBeLessThan(14);
  });
  test('reaches nobody below deck, in the cabin or up the mast', () => {
    const out = { x: 0, z: 0 }; for (const d of SHIPS) { const w = hullHalfWidth(d, 0); expect(railGap(d, w - 0.5, d.deck, 0, out)).toBeCloseTo(0.5, 5); expect(out.x).toBe(1); expect(railGap(d, w - 0.5, d.hold.floor, 0, out)).toBe(Infinity); expect(railGap(d, 0, d.nest.y, d.mast.z, out)).toBe(Infinity); if (d.house) expect(railGap(d, 0, d.deck, d.quarterZ - 1.5, out)).toBe(Infinity); }
  });
  test('wets our own guns when it takes us side-on, and never sinks us', () => {
    const o = sea(200); call(o, Math.PI / 2); let ready = true;
    for (let i = 0; i < SWELL.lasts * 60; i++) { o.r.step(); ready &&= o.battle.ready(0); }
    expect(o.told('rolled').filter((m) => m.m.ship === 0)).toHaveLength(1);
    expect(ready).toBe(false); expect(o.sim.flood).toBe(0); expect(o.st.hp[o.p.slot]).toBeGreaterThan(80);
  });
});

describe('Flung!', () => {
  /** Rook lets go of a fast swing towards the bow. Gives how far along he comes down, and the words shown. */
  const let_go = (wind: boolean) => {
    const { r, mates: [rook], q } = sea(200, { bearing: 1 }, [HERO.ROOK]), d = r.room.ship;
    if (wind) q(0.1);
    r.run(0.1);
    const z = d.stern + 4;
    Object.assign(rook, { x: 0.8, y: d.deck + 3, z, vx: 0, vy: 1, vz: 5, station: STATION.ROPE, hook: HOOK.SWING, ax: 0.8, ay: d.deck + 9, az: z, rope: 5, knack: 0, grounded: false });
    r.step({ m0: idle({ buttons: BTN.JUMP, yaw: 0 }) });
    const from = rook.z; let steps = 0;
    while (rook.hook === HOOK.FLUNG && steps++ < 200) r.run(1 / 60);
    r.run(0.1);
    return { far: rook.z - from, steps, gust: rook.gust, said: r.sent.filter((m) => m.type === 'pair' && m.m.id === 'flung').length };
  };
  test('with her wind up he flies half as far again, once, and everyone is told', () => {
    const plain = let_go(false), blown = let_go(true);
    expect(plain.said).toBe(0); expect(blown.said).toBe(1);
    expect(blown.far / plain.far).toBeGreaterThan(1.35); expect(blown.far / plain.far).toBeLessThan(1.65);
    // Down again, he is ready to be thrown again as long as it blows.
    expect(blown.gust).toBe(GUST.UP); expect(plain.gust).toBe(GUST.NONE);
  });
});
