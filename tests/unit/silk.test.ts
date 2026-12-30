import { describe, expect, test } from 'vitest';
import { BOON, BTN, CHARGE, FLEET, FRAME, HANDS, HERO, MOVES, RAIDER, ITEM, STRAW, TAP, WORK, charges, falseShip, foeFrame, likeMan, likeOf, strawOut } from '@dreadmates/shared';
import { TestRoom, idle } from './room.ts';

const Q = { a: idle({ buttons: BTN.ABILITY }) };
/** Silk on our deck, with a raider lying off our left side. */
function sea(far = 40) {
  const r = new TestRoom(), p = r.join('a', { hero: HERO.SILK }), st = r.room.state, foe = r.room.battle.foes[0];
  r.cheat('a', { at: [0, 0, 0], anchor: 1, speed: 0, holdFire: true, foe: { far, bearing: Math.PI / 2, heading: 0 } });
  Object.assign(foe, { speed: 0, sail: 0 });
  r.cheat('a', { place: [1, r.room.ship.deck, 0] }); r.run(0.3);
  const told = (k: string) => r.sent.filter((m) => m.type === 'able' && m.m.k === k).map((m) => m.m), works = (kind: number) => st.works.filter((w: any) => w.kind === kind);
  return { r, p, st, foe, told, works, dolls: r.room.battle.ruses.dolls };
}

describe('the doubles', () => {
  const again = { a: idle({ buttons: BTN.ABILITY }) }, gap = (TAP + 2) / 60;
  test('stand where Silk stood, cost a charge each, and Silk goes unseen', () => {
    const { r, p, st, works, dolls } = sea(), { x, z } = p, { wait } = MOVES[HERO.SILK].q;
    expect(charges(p)).toBe(2);
    r.step(Q);
    expect(strawOut(p)).toBe(true); expect(p.cool).toBe(wait); expect(charges(p)).toBe(1);
    expect(works(WORK.STRAW)).toHaveLength(1); expect(dolls).toHaveLength(1);
    expect([dolls[0].x, dolls[0].z]).toEqual([x, z].map((v) => expect.closeTo(v, 2)));
    expect(st.boons[p.slot] & BOON.UNSEEN).toBeTruthy();
    r.run(STRAW.unseen + 0.2);
    expect(st.boons[p.slot] & BOON.UNSEEN).toBe(0);
  });
  test('two stand at once, and with both used a press changes places with the newer, both ways', () => {
    const { r, p, dolls, told, works } = sea(), first = { x: p.x, z: p.z };
    r.step(Q); r.run(gap, { a: idle({ mz: 1 }) }); r.run(0.5);
    const second = { x: p.x, z: p.z }; expect(Math.hypot(second.x - first.x, second.z - first.z)).toBeGreaterThan(1);
    r.step(again); expect(works(WORK.STRAW)).toHaveLength(2); expect(dolls).toHaveLength(2); expect(charges(p)).toBe(0); expect(told('swap')).toHaveLength(0);
    r.run(gap, { a: idle({ mz: -1 }) }); r.run(0.5); const now = { x: p.x, z: p.z };
    r.step(again);
    expect(Math.hypot(p.x - second.x, p.z - second.z)).toBeLessThan(0.05); expect(told('swap')).toHaveLength(1);
    expect(Math.hypot(dolls[1].x - now.x, dolls[1].z - now.z)).toBeLessThan(0.05); expect(Math.hypot(dolls[0].x - first.x, dolls[0].z - first.z)).toBeLessThan(0.05);
    r.run(gap); r.step(again);
    expect(Math.hypot(p.x - now.x, p.z - now.z)).toBeLessThan(0.05);
  });
  test('when the newer is broken, the older is the one to change places with', () => {
    const { r, p, dolls } = sea(), first = { x: p.x, z: p.z };
    r.step(Q); r.run(1, { a: idle({ mz: 1 }) }); r.step(again); r.run(gap);
    dolls[1].hit(); r.step(); expect(dolls).toHaveLength(1); expect(strawOut(p)).toBe(true);
    r.step(again); expect(Math.hypot(p.x - first.x, p.z - first.z)).toBeLessThan(0.05);
    dolls[0].hit(); r.step(); expect(dolls).toHaveLength(0); expect(strawOut(p)).toBe(false);
  });
  test('is what her gunners shoot at, and one ball makes soot of it', () => {
    const { r, p, st, foe, told, dolls } = sea(26);
    r.step(Q);
    const men = foe.crew, seen: any[] = [];
    for (let i = 1; i < 3; i++) seen.push(men.mark(r.room.pose, i));
    expect(seen).toEqual([dolls[0], dolls[0]]);
    const hp = st.hp[p.slot], [d] = dolls, hit = d.hit; let hits = 0; d.hit = () => { hits++; hit(); };
    for (let n = 0; n < 40 && dolls.length; n++) { p.x = -1; men.fire(1, d, r.room.pose, r.room.sea); }
    expect(hits).toBe(1); expect(dolls).toHaveLength(0); expect(told('soot')).toHaveLength(1); expect(strawOut(p)).toBe(false);
    expect(st.hp[p.slot]).toBeGreaterThan(hp - 60);
  });
  test('goes at a blast beside it, and at one that is not beside it does not', () => {
    const { r, dolls, told } = sea(200); r.step(Q);
    const { x, y, z } = dolls[0], thump = (dx: number) => { const { pose } = r.room; r.room.ables.kit.thump({ x: pose.x + x + dx, y: pose.y + y + 0.9, z: pose.z + z }, 3, 0, {}); };
    thump(9); expect(dolls).toHaveLength(1); thump(1); expect(dolls).toHaveLength(0); expect(told('soot')).toHaveLength(1);
  });
  test('looks like whoever Silk points at, friend or raider, with what they hold, and like Silk otherwise', () => {
    const like = (set: (o: ReturnType<typeof sea>, q: any) => { x: number; y: number; z: number } | undefined) => {
      const o = sea(16), q = o.r.join('b', { hero: HERO.ROOK }); o.r.cheat('b', { place: [1, o.r.room.ship.deck, 6] }); o.r.run(0.3);
      const at = set(o, q), { pose } = o.r.room; let aim = {};
      if (at) { const dx = at.x - pose.x - o.p.x, dy = at.y - pose.y - o.p.y - 1.56, dz = at.z - pose.z - o.p.z, yaw = Math.atan2(dx, dz); aim = { yaw, aimYaw: yaw, aimPitch: Math.atan2(dy, Math.hypot(dx, dz)) }; }
      o.r.step({ a: idle({ buttons: BTN.ABILITY, aimYaw: Math.PI / 2, aimPitch: 1.2, ...aim }) });
      return { ...likeOf(o.works(WORK.STRAW)[0].n), o, q };
    };
    const own = like(() => undefined); expect(own.who).toBe(own.o.p.slot);
    const rook = like((o, q) => { q.item = ITEM.SWORD; return { x: o.r.room.pose.x + q.x, y: o.r.room.pose.y + q.y + 0.95, z: o.r.room.pose.z + q.z }; }); expect([rook.who, rook.item]).toEqual([rook.q.slot, ITEM.SWORD]);
    const man = like((o) => { let at: any; o.foe.crew.each((i: number, a: any) => { if (i === 1) at = { ...a }; }); return at; }); expect([man.who, man.item]).toEqual([likeMan(0, 1), ITEM.RIFLE]);
    // It is still one of ours to her, whoever it looks like.
    expect(man.o.dolls).toHaveLength(1);
  });
  test('shows Silk again the moment Silk strikes', () => {
    const { r, p, st } = sea(200);
    r.step(Q); r.run(0.4); p.blows++; r.step();
    expect(st.boons[p.slot] & BOON.UNSEEN).toBe(0);
  });
  test('holds her swordsmen while Silk walks away, and the captain beside it too', () => {
    const { r, p, foe, dolls } = sea(14), f = foe.crew.fencers;
    p.frame = foeFrame(0); Object.assign(p, { x: 0, y: RAIDER.deck, z: 0, vx: 0, vy: 0, vz: 0, grounded: true }); r.run(0.1);
    r.step(Q); r.step();
    expect(dolls).toHaveLength(1);
    expect([1, 2].map((i) => f.men[i].mark)).toEqual([dolls[0], dolls[0]]);
    Object.assign(f.men[0].p, { x: dolls[0].x + 1, y: dolls[0].y, z: dolls[0].z }); r.step();
    expect(f.men[0].mark).toBe(dolls[0]);
    expect(foe.boarded).toBe(true);
  });
  test('cannot be called to from another deck', () => {
    const { r, p, dolls } = sea(200);
    r.step(Q); r.run(gap); r.step(again); r.run(gap);
    p.frame = FRAME.WATER; r.room.ables.moved(p); r.step();
    expect(strawOut(p)).toBe(false);
    const { x, z } = p; r.step(Q); expect(Math.hypot(p.x - x, p.z - z)).toBeLessThan(0.5);
    expect(dolls).toHaveLength(2);
  });
  test('are over in their time and leave nothing behind', () => {
    const { r, p, works, dolls } = sea(200);
    r.step(Q); r.run(gap); r.step(again); r.run(STRAW.steps / 60 + 0.1);
    expect(works(WORK.STRAW)).toHaveLength(0); expect(dolls).toHaveLength(0); expect(strawOut(p)).toBe(false);
  });
});

describe("dead men's fleet", () => {
  /** The false ships are out, and hers is a steady hand. */
  function fleet(far = 60) {
    const o = sea(far);
    o.r.room.ables.ults.charge(o.p.slot, CHARGE.full);
    o.r.step({ a: idle({ hands: HANDS.ULT }) }); o.r.run(MOVES[HERO.SILK].ult.warn + 0.1);
    return o;
  }
  test('draws her guns off us, until one of ours goes off', () => {
    const { r, foe, works } = fleet(), { battle, pose } = r.room;
    expect(works(WORK.FLEET)).toHaveLength(1);
    let fooled = 0; const all = 60;
    // Several gunners are asked, since each thinks again only every three seconds.
    for (let i = 0; i < all; i++) { r.run(0.2); for (let id = 0; id < 8; id++) if (battle.ruses.seeming(Object.assign(Object.create(foe), { id }), pose)) fooled += 1 / 8; }
    expect(fooled / all).toBeGreaterThan(0.45); expect(fooled / all).toBeLessThan(0.9);
    for (const fn of battle.fired) fn(-1);
    for (let i = 0; i < 10; i++) { r.run(0.2); expect(battle.ruses.seeming?.(foe, pose)).toBeUndefined(); }
  });
  test('a gun they did not expect strikes twice as hard, with every gun that goes off beside it', () => {
    const { r } = fleet(), { battle, pose, sim } = r.room, fire = () => { battle.loaded.fill(0); battle.fire(0, 0, 0, pose, sim); return battle.shots.at(-1).sly; };
    expect(fire()).toBe(true); expect(fire()).toBe(true);
    r.run(FLEET.volley + 0.1); expect(fire()).toBe(false);
    r.run(FLEET.shown + 0.1); expect(fire()).toBe(true);
    r.run(FLEET.lasts); expect(fire()).toBeFalsy();
    // And what that comes to in her side.
    const water = (sly: boolean) => { const o = sea(20), b = o.r.room.battle, s = b.shot(0, 0); Object.assign(s, { sly, x: o.foe.x - 8, y: 1.6, z: o.foe.z, vx: 60, vy: 0, vz: 0 }); b.loose(s); o.r.run(0.3); return { flood: o.foe.flood, told: o.r.sent.some((m) => m.type === 'news' && m.m.id === 'surprise') }; };
    const plain = water(false), sly = water(true);
    expect(plain.flood).toBeGreaterThan(0); expect(sly.flood).toBeGreaterThan(plain.flood * 1.7);
    // And the crew are told of it.
    expect(plain.told).toBe(false); expect(sly.told).toBe(true);
  });
  test('all her men stay at the guns while a false ship floats, and nobody mends her', () => {
    const { r, foe, works } = fleet(), men = foe.crew.fencers.men; for (const z of [-3, 0, 3]) foe.hurts.strike(-RAIDER.beam, z, 1);
    r.run(4); expect(men.some((m: any) => m.work)).toBe(false);
    works(WORK.FLEET)[0].n = 0; r.run(4); expect(men.some((m: any) => m.work)).toBe(true);
  });
  test('one ball ends a false ship and goes no further', () => {
    const { r, works, told } = fleet(120), { battle, st } = { battle: r.room.battle, st: r.room.state }, w = works(WORK.FLEET)[0], at = { x: 0, z: 0, heading: 0 };
    r.run(5);
    falseShip({ x: w.x, z: w.z, yaw: w.yaw, speed: w.y }, 0, st.t - w.from, at);
    const s = battle.shot(1, 0); Object.assign(s, { x: at.x, y: 3, z: at.z - 12, vx: 0, vy: 1, vz: 40 }); battle.loose(s);
    r.run(1);
    expect(told('gone')).toHaveLength(1); expect(w.n).toBe(2);
    expect(r.sent.filter((m) => m.type === 'hit').map((m) => m.m.k)).toContain('smoke');
  });
  test('is over in its time', () => {
    const { r, works } = fleet(200);
    r.run(FLEET.lasts + 0.2);
    expect(works(WORK.FLEET)).toHaveLength(0); expect(r.room.battle.ruses.seeming).toBeUndefined();
  });
});
