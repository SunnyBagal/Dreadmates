import { describe, expect, test } from 'vitest';
import { BTN, CHARGE, ERRAND, FAMILY, FRAME, HANDS, HERO, LOOT, MOVES, PLIGHT, WORK, errand } from '@dreadmates/shared';
import { TestRoom, idle } from './room.ts';

const V = () => ({ x: 0, y: 0, z: 0 });
/** Juno on our deck, with a raider lying off our left side. */
function sea(far = 24, hero: number = HERO.JUNO) {
  const r = new TestRoom(), p = r.join('a', { hero }), st = r.room.state, foe = r.room.battle.foes[0];
  r.cheat('a', { at: [0, 0, 0], anchor: 1, speed: 0, holdFire: true, foe: { far, bearing: Math.PI / 2, heading: 0 } });
  Object.assign(foe, { speed: 0, sail: 0 });
  r.cheat('a', { place: [1, r.room.ship.deck, 0] }); r.run(0.3);
  /** Look at a point in the world, and press. */
  const at = (q: { x: number; y: number; z: number }, more = {}) => { const e = r.room.ables.kit.where(p, V()); e.y += 1.54; const dx = q.x - e.x, dy = q.y - e.y, dz = q.z - e.z, aimYaw = Math.atan2(dx, dz); return { a: idle({ yaw: aimYaw, aimYaw, aimPitch: Math.atan2(dy, Math.hypot(dx, dz)), ...more }) }; };
  const works = (kind: number) => st.works.filter((w: any) => w.kind === kind), told = (k: string) => r.sent.filter((m) => m.type === 'able' && m.m.k === k);
  const man = (i: number) => { const o = V(); foe.crew.stands(i, o); o.y += 0.9; return o; };
  return { r, p, st, foe, at, works, told, man };
}
const Q = { buttons: BTN.ABILITY };

describe('Figs', () => {
  test('robs a gunner of his musket, takes as long as the way is, and comes home', () => {
    const { r, p, st, foe, at, works, told, man } = sea();
    r.step(at(man(1), Q));
    expect(p.cool).toBe(MOVES[HERO.JUNO].q.wait);
    expect(works(WORK.FIGS)[0].n).toBe(ERRAND.ROB);
    const e = r.room.ables.kit.where(p, V()), far = Math.hypot(man(1).x - e.x, man(1).z - e.z);
    r.run(errand(far) * 0.7); expect(told('rob')).toHaveLength(0);
    r.run(errand(far) * 0.5); expect(told('rob')).toHaveLength(1);
    expect(st.foes[0].fencers[1].plight & PLIGHT.BLIND).toBeTruthy();
    expect(works(WORK.FIGS)[0].n).toBe(ERRAND.HOME);
    r.run(errand(far) + 0.2); expect(works(WORK.FIGS)).toHaveLength(0);
    expect(foe.crew.plights.on(1, 1)).toBeGreaterThan(0);
  });
  test('is sent for nothing at no cost, when she looks at nothing', () => {
    const { r, p, works } = sea(200);
    r.step({ a: idle({ ...Q, aimPitch: 1.2 }) });
    expect(works(WORK.FIGS)).toHaveLength(0); expect(p.cool).toBe(0);
  });
  test('brings back what floats by', () => {
    const { r, p, st, at, works } = sea(200);
    r.cheat('a', { afloat: [LOOT.BARREL, 16, 0] }); r.step();
    const l = st.loot.find((o: any) => o.kind === LOOT.BARREL && o.frame === FRAME.WATER && Math.hypot(o.x - 16, o.z) < 3);
    r.step(at({ x: l.x, y: 0.2, z: l.z }, Q));
    expect(works(WORK.FIGS)[0].n).toBe(ERRAND.FETCH);
    r.run(6);
    expect(p.load).toBe(LOOT.BARREL); expect(l.by).toBe(p.slot + 1);
  });
  test('runs home when she falls', () => {
    const { r, p, st, at, works, man } = sea();
    r.step(at(man(1), Q)); r.step(); st.hp[p.slot] = 0; r.step();
    expect(works(WORK.FIGS)[0]?.n ?? ERRAND.HOME).toBe(ERRAND.HOME);
  });
});

describe('the whole family', () => {
  function call(far = 30) {
    const o = sea(far);
    o.r.room.ables.ults.charge(o.p.slot, CHARGE.full);
    o.r.step({ a: idle({ hands: HANDS.ULT }) }); o.r.run(MOVES[HERO.JUNO].ult.warn + 0.1);
    return o;
  }
  test('stops her guns, lets her wheel go, and sends her goods over', () => {
    const { r, st, foe, works } = call();
    r.cheat('a', { holdFire: false });
    expect(works(WORK.FAMILY)).toHaveLength(1);
    const before = r.sent.filter((m) => m.type === 'fire').length, loot = st.loot.filter((l: any) => l.kind).length;
    r.run(5.5);
    expect(foe.adrift).toBe(true); expect(r.sent.filter((m) => m.type === 'fire').length).toBe(before);
    expect(st.loot.filter((l: any) => l.kind).length).toBeGreaterThan(loot);
  });
  test('is driven out sooner by three men than by none, and sooner still by our own balls', () => {
    const stay = (fell: boolean, balls = 0) => {
      const { r, foe, works } = call();
      if (fell) for (let i = 0; i < 3; i++) foe.crew.strike(i, 1e3);
      for (let i = 0; i < balls; i++) r.room.battle.home(0, foe);
      let n = 0; while (works(WORK.FAMILY).length && n < 900) { r.step(); n++; }
      expect(foe.adrift).toBe(false);
      return n / 60;
    };
    const none = stay(true), three = stay(false), shot = stay(false, 1);
    expect(none).toBeLessThanOrEqual(FAMILY.lasts); expect(three).toBeLessThan(none - 2); expect(shot).toBeLessThan(three - 1);
  });
  test('pulls planks out of her as well, so she leaks', () => {
    const { r, foe } = call(), was = foe.hurts.open; r.run(5.6);
    expect(foe.hurts.open).toBeGreaterThan(was); expect(foe.flood).toBeGreaterThan(0.03);
  });
  test('will not be called with no raider near', () => {
    const { r, p, st } = sea(90);
    r.room.ables.ults.charge(p.slot, CHARGE.full);
    r.step({ a: idle({ hands: HANDS.ULT }) });
    expect(st.calling.hero).toBe(0); expect(st.ults[p.slot]).toBe(CHARGE.full);
  });
});
