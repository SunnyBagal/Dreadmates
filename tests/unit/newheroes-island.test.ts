import { describe, expect, test } from 'vitest';
import { ACT, GUARD, GUARD_POSTS, HANDS, HERO, VERB } from '@dreadmates/shared';
import { Q, look } from './play.ts';
import { TestRoom, idle } from './room.ts';

const post = (kind: number) => GUARD_POSTS.findIndex((g) => g.kind === kind);
/** On the black island in a real voyage, `far` metres in front of one guardian who has just seen us, with the others dead. */
function isle(hero: number, kind: number, far: number) {
  const i = post(kind), at = GUARD_POSTS[i], r = new TestRoom(), p = r.join('a', { hero }), st = r.room.state, g = st.guards[i], guards = r.room.guards as any;
  r.cheat('a', { land: [at.x + Math.sin(at.yaw) * far, at.z + Math.cos(at.yaw) * far] });
  st.guards.forEach((o: any, k: number) => { if (k !== i) o.act = ACT.DEAD; });
  guards.begin(i, ACT.HUNTING); r.step();
  const aim = () => look({ r }, p, g.x, p.y + 1.2, g.z);
  /** Nobody is felled meanwhile, so that only the move is looked at. */
  const run = (seconds: number, each = () => {}) => { for (let n = 0; n < seconds * 60; n++) { st.hp[p.slot] = 100; r.step({ a: idle(aim()) }); each(); } };
  return { r, p, st, g, mind: guards.minds[i], on: (verb: number) => guards.plights.on(i, verb) as number, run, gap: () => Math.hypot(g.x - p.x, g.z - p.z), press: () => r.step({ a: idle({ buttons: Q, ...aim() }) }), ult: () => { r.cheat('a', { ult: 100 }); r.step({ a: idle({ hands: HANDS.ULT, ...aim() }) }); } };
}

describe.each([['a Skullback', GUARD.SKULLBACK], ['the Bellwarden', GUARD.BELLWARDEN]] as const)('the newer four against %s', (_, kind) => {
  const big = kind === GUARD.BELLWARDEN;
  test("Gale's gust drives it back, the great one hardly", () => {
    const w = isle(HERO.GALE, kind, 5), was = w.gap(); w.press(); w.run(0.5);
    const by = w.gap() - was; expect(by).toBeGreaterThan(big ? 0.2 : 2); if (big) expect(by).toBeLessThan(1.2);
  });
  test("Silk's straw man is gone for in Silk's place, by the great one once", () => {
    const w = isle(HERO.SILK, kind, 6); let times = 0, was = false; w.press();
    w.run(8.5, () => { const now = !!w.mind.doll && w.g.act !== ACT.HUNTING; if (now && !was) times++; was = now; });
    if (big) { expect(times).toBe(1); expect(w.mind.duped).toBe(1); } else expect(times).toBeGreaterThan(0);
  });
  test("Saffron's stew trips and burns it", () => {
    const w = isle(HERO.SAFFRON, kind, 5), was = w.mind.hp; w.press(); w.run(0.6); w.press(); let held = false;
    w.run(5, () => { held ||= w.on(VERB.HOLD) > 0; }); expect(held).toBe(true); expect(w.mind.hp).toBeLessThan(was);
  });
  test("breath from the Devil's Supper burns it", () => {
    const w = isle(HERO.SAFFRON, kind, 4), was = w.mind.hp; w.ult(); w.run(8); expect(w.mind.hp).toBeLessThan(was - 30);
  });
  test("Juno's heart stops it dead with none of its own about, the great one for a moment", () => {
    const w = isle(HERO.JUNO, kind, 6); let lost = 0, blows = 0; w.press(); w.run(0.4);
    w.run(8, () => { if (w.on(VERB.CHARM) || w.on(VERB.HOLD)) { lost += 1 / 60; if (w.g.act !== ACT.HUNTING) blows++; } });
    expect(blows).toBe(0); expect(lost).toBeGreaterThan(big ? 0.3 : 3); expect(lost).toBeLessThan(big ? 1.1 : 5.5);
  });
});
test("the Bellwarden pays Saffron's pot no heed, and still falls for the straw man after it", () => {
  const w = isle(HERO.SAFFRON, GUARD.BELLWARDEN, 7), silk = w.r.join('b', { hero: HERO.SILK }); let pot = 0, straw = 0;
  Object.assign(silk, { frame: w.p.frame, x: w.p.x + 1, y: w.p.y, z: w.p.z, station: w.p.station, grounded: true }); w.press();
  const { dolls } = w.r.room.battle.ruses; expect(dolls).toHaveLength(1);
  const look = () => { w.st.hp[silk.slot] = 100; if (w.mind.doll?.thing) pot++; else if (w.mind.doll) straw++; };
  w.run(5, look); expect(pot).toBe(0); expect(w.mind.duped).toBe(0);
  w.r.step({ b: idle({ buttons: Q }) }); expect(dolls.some((d: any) => !d.thing)).toBe(true);
  w.run(8, look); expect(pot).toBe(0); expect(straw).toBeGreaterThan(0); expect(w.mind.duped).toBe(1);
});
test('what only works at sea says so ashore, and keeps its charge', () => {
  for (const hero of [HERO.GALE, HERO.SILK]) { const w = isle(hero, GUARD.SKULLBACK, 6); w.ult(); expect(w.st.calling.hero).toBe(0); expect(w.st.ults[w.p.slot]).toBe(100); }
});
