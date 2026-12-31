import { describe, expect, test } from 'vitest';
import { BTN, CHARGE, DAZE, DT, FRAME, HANDS, HERO, IRON, MOVES, PLIGHT, WHALE, WORK, hears, stepPlayer, strays, tossed } from '@dreadmates/shared';
import { TestRoom, idle } from './room.ts';

const V = () => ({ x: 0, y: 0, z: 0 }), Q = { buttons: BTN.ABILITY };
/** Marlow on our deck, with a raider lying off our left side. */
function sea(far = 18, speed = 0) {
  const r = new TestRoom(), p = r.join('a', { hero: HERO.MARLOW }), st = r.room.state, foe = r.room.battle.foes[0];
  r.cheat('a', { at: [0, 0, 0], anchor: 1, speed: 0, holdFire: true, foe: { far, bearing: Math.PI / 2, heading: 0 } });
  Object.assign(foe, { speed, sail: speed ? 1 : 0 });
  r.cheat('a', { place: [1, r.room.ship.deck, 0] }); r.run(0.2);
  /** Look at a point in the world, a little above it for the drop. */
  const at = (q: { x: number; y: number; z: number }, more = {}) => { const e = r.room.ables.kit.where(p, V()); e.y += 1.54; const dx = q.x - e.x, dy = q.y - e.y, dz = q.z - e.z, flat = Math.hypot(dx, dz), aimYaw = Math.atan2(dx, dz); return { a: idle({ yaw: aimYaw, aimYaw, aimPitch: Math.atan2(dy, flat) + IRON.gravity * flat / (2 * IRON.speed ** 2) - IRON.up, ...more }) }; };
  const works = (kind: number) => st.works.filter((w: any) => w.kind === kind), bit = () => r.sent.filter((m) => m.type === 'able' && m.m.k === 'bit').map((m) => m.m.on);
  const man = (i: number) => { const o = V(); foe.crew.stands(i, o); o.y += 1.1; return o; };
  const held = (i: number) => st.foes[0].fencers[i].plight & PLIGHT.HELD;
  return { r, p, st, foe, at, works, bit, man, held };
}

describe('the harpoon', () => {
  test('nails a man, until a friend has it out of him or it works loose', () => {
    const w = sea(20);
    w.r.step(w.at(w.man(1), Q)); w.r.run(0.8);
    expect(w.bit()).toEqual(['flesh']); expect(w.p.cool).toBeGreaterThan(MOVES[HERO.MARLOW].q.wait - 60);
    expect(w.held(1)).toBeTruthy(); expect(w.works(WORK.IRON)[0].n).toBe(2);
    // The other gunner comes to him, so it is over before its time.
    let n = 0; while (w.held(1) && n < 600) { w.r.step(); n++; }
    expect(n / 60).toBeLessThan(IRON.holds); expect(w.works(WORK.IRON)).toHaveLength(0); expect(w.foe.crew.fencers.chores).toHaveLength(0);
  });
  test('with nobody to help him it holds for as long as it says', () => {
    const w = sea(20); for (const i of [0, 2, 3]) w.foe.crew.strike(i, 1e4);
    w.r.step(w.at(w.man(1), Q)); let n = 0, t = 0; while (t++ < 600) { w.r.step(); if (w.held(1)) n++; }
    expect(n / 60).toBeGreaterThan(IRON.holds - 0.3); expect(n / 60).toBeLessThan(IRON.holds + 0.3);
  });
  test('in her side it tows a cask: she slows, can hardly turn, and her men chop the line', () => {
    const w = sea(22, 8), side = { ...w.foe.pose, y: 1.2 };
    w.r.step(w.at({ x: side.x, y: side.y, z: side.z + 4 }, Q)); w.r.run(1);
    expect(w.bit()).toEqual(['hull']); expect(w.works(WORK.IRON)[0]).toMatchObject({ n: 0, frame: w.foe.frame });
    const was = w.foe.speed; w.r.run(1.5); expect(w.foe.speed).toBeLessThan(was * 0.75); expect(Math.abs(w.foe.wheel)).toBeLessThan(IRON.helm + 0.05);
    let n = 0; while (w.works(WORK.IRON).length && n < 1200) { w.r.step(); n++; }
    expect(n / 60).toBeLessThan(IRON.tows - 2.5); expect(w.r.sent.some((m) => m.m?.k === 'cut')).toBe(true);
  });
  test('finds the man the thrower saw, however long the word was on its way', () => {
    const thrown = (late: number, says: number) => {
      const w = sea(20, 8), m = w.man(1); w.r.run(late / 60);
      const far = Math.hypot(m.x - 1, m.z) / IRON.speed; m.z += w.foe.speed * far;
      w.r.step(w.at(m, { ...Q, seen: (Math.round(w.st.t * 60) - says) & 0xffff })); w.r.run(1); return w.bit()[0];
    };
    expect(thrown(0, 0)).toBe('flesh'); expect(thrown(18, 18)).toBe('flesh');
    // The same throw by somebody who sees her where she is now goes by him.
    expect(thrown(18, 0)).not.toBe('flesh');
  });
  test('thrown at nothing it is lost in the sea', () => { const w = sea(150); w.r.step({ a: idle({ ...Q, aimPitch: 0 }) }); w.r.run(3.2); expect(w.bit()).toEqual(['sea']); expect(w.works(WORK.IRON)).toHaveLength(0); });
});

describe('the whale', () => {
  const call = (w: ReturnType<typeof sea>) => { w.r.room.ables.ults.charge(w.p.slot, CHARGE.full); w.r.step(w.at(w.foe.pose, { hands: HANDS.ULT })); };
  test('comes up under her: she is flung out of the sea, floods, and her guns are silent', () => {
    const w = sea(45); call(w); w.r.run(MOVES[HERO.MARLOW].ult.warn + 0.2);
    expect(w.works(WORK.WHALE)).toHaveLength(1); expect(w.foe.flood).toBeLessThan(0.05);
    const low = w.foe.pose.y; w.r.run(WHALE.rises + 0.4);
    expect(w.foe.pose.y - low).toBeGreaterThan(2); expect(w.foe.flood).toBeGreaterThan(WHALE.flood * 0.8); expect(w.foe.gag).toBeGreaterThan(WHALE.gag - 2); expect(w.held(1)).toBeTruthy();
    const f = w.foe.flood; w.r.run(3); expect(w.foe.flood).toBeGreaterThan(f + WHALE.tail * 0.7); w.r.run(1); expect(w.works(WORK.WHALE)).toHaveLength(0); expect(Math.abs(w.foe.pose.y - low)).toBeLessThan(0.8);
  });
  test('misses whoever is no longer there, and wets us if we are', () => {
    const w = sea(45); call(w); w.r.run(MOVES[HERO.MARLOW].ult.warn + 0.2);
    w.foe.x += 25; w.r.run(WHALE.rises + 0.3); expect(w.foe.flood).toBeLessThan(0.05); expect(w.st.hp[w.p.slot]).toBe(100);
    const o = sea(20); call(o); o.r.run(MOVES[HERO.MARLOW].ult.warn - 0.2); Object.assign(o.foe, { x: 10, z: 0, speed: 0 }); o.r.run(WHALE.rises + 0.6); expect(o.st.hp[o.p.slot]).toBeLessThan(100); expect(o.r.room.battle.ready(0)).toBe(false);
  });
  test('will not come ashore, or for nobody, and what it throws up comes down again', () => {
    const w = sea(150); call(w); expect(w.st.calling.hero).toBe(0);
    w.p.frame = FRAME.LAND; expect(w.r.room.ables.parts[HERO.MARLOW].may(w.p)).toBe('Only at sea');
    expect(tossed(0.5)).toBe(0); expect(tossed(WHALE.rises + 0.55)).toBeCloseTo(1, 1); expect(tossed(WHALE.rises + 2.3)).toBe(0);
  });
  /** Struck in full, a moment ago. */
  const struck = (before = (_w: ReturnType<typeof sea>) => {}) => { const w = sea(45); call(w); w.r.run(MOVES[HERO.MARLOW].ult.warn + 0.2); before(w); w.r.run(WHALE.rises + 0.2); return w; };
  test('holes her, and leaves her men reeling for a while: slow, wild and with no trick up their sleeves', () => {
    const w = struck(); expect(w.foe.hurts.open).toBe(WHALE.holes);
    const dazed = (i: number) => w.st.foes[0].fencers[i].plight & PLIGHT.DAZED;
    for (let i = 0; i < 4; i++) expect(dazed(i)).toBeTruthy();
    w.r.run(WHALE.flat + 1.6); expect(dazed(1)).toBeTruthy(); w.r.run(WHALE.dazes); expect(dazed(1)).toBeFalsy();
  });
  test('one of us aboard her reels as well, and hears no Q until it is over; ashore of it nobody does', () => {
    const w = struck((o) => { Object.assign(o.p, { frame: o.foe.frame, x: 0, y: 1.6, z: 0, station: 0, grounded: true }); });
    expect(w.p.daze).toBeGreaterThan(DAZE.steps * 0.8); expect(hears(w.p)).toBe(false);
    w.r.run(DAZE.steps / 60 + 0.1); expect(w.p.daze).toBe(0); expect(hears(w.p)).toBe(true);
    expect(struck().p.daze).toBe(0);
  });
  test('whoever reels is slow and drawn aside, shoots wide, and may look where they like', () => {
    const w = sea(150), walk = (daze: number) => { const p = { ...w.p.toJSON?.() ?? w.p, frame: FRAME.SHIP, x: 0, y: w.r.room.ship.deck, z: -2, vx: 0, vy: 0, vz: 0, station: 0, grounded: true, daze } as any; for (let i = 0; i < 40; i++) stepPlayer(w.r.room.ship, p, idle({ mz: 1 }), DT); return p; };
    const well = walk(0), ill = walk(DAZE.steps), aim = { yaw: 0, pitch: 0 }; let wide = 0;
    expect(ill.z + 2).toBeLessThan((well.z + 2) * 0.75); expect(Math.abs(ill.x - well.x)).toBeGreaterThan(0.15); expect(ill.yaw).toBe(well.yaw); expect(ill.daze).toBe(DAZE.steps - 40);
    for (let n = DAZE.steps; n > 0; n--) { strays({ daze: n }, aim); wide = Math.max(wide, Math.hypot(aim.yaw, aim.pitch)); }
    expect(wide).toBeGreaterThan(0.05); expect(wide).toBeLessThan(0.1); strays({ daze: 0 }, aim); expect(Math.abs(aim.yaw) + Math.abs(aim.pitch)).toBe(0);
  });
});
