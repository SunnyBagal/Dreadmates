import { describe, expect, it } from 'vitest';
import { CUT, FENCE, FOE_MEN, FRAME, HAND, HANDS, HP, ITEM, LOOT, MEN, RAIDER, RAIDERS, RAIDER_POSTS, STATION, STROKES, hullHalfWidth, strokeOf } from '@dreadmates/shared';
import { board, type Skill } from './boarders.ts';
import { TestRoom, idle } from './room.ts';

const POSTS = RAIDER_POSTS(RAIDER);
/** Out at sea with the raider thirty metres off and one of us set down on her deck. */
function aboard(z = 0.2) {
  const room = new TestRoom({ seed: 3 }), a = room.join('a'), r = room.room;
  room.cheat('a', { at: [0, 0, 0], anchor: 1, sail: 0, speed: 0, holdFire: true, foe: { far: 30, bearing: 1.57, heading: 0 } });
  room.step();
  Object.assign(a, { frame: FRAME.FOE, x: 0.3, y: RAIDER.deck, z, station: STATION.NONE, grounded: true });
  return { room, r, a, men: r.battle.foes[0].crew.fencers.men as any[], hits: () => HP.full - r.state.hp[a.slot] };
}
const wins = (crew: Skill[], n: number) => { let won = 0; for (let i = 0; i < n; i++) if (board(i + 1, crew).won) won++; return won / n; };

describe("the raider's crew with steel in hand", () => {
  it('a boarder who fences well usually takes her alone, one who only hacks away has a fight of it, and two together are safe', () => {
    // Four of them now, where there were three.
    expect(wins(['careful'], 30)).toBeGreaterThan(0.7);
    const alone = wins(['newcomer'], 30); expect(alone).toBeGreaterThan(0.5); expect(alone).toBeLessThan(0.97);
    expect(wins(['newcomer', 'newcomer'], 12)).toBeGreaterThan(0.9);
  });
  it('somebody who does nothing at all is cut down, by no more than two at a time, and sees every blow coming', () => {
    const w = aboard();
    let hp = HP.full, last = 0, begun = 0, n = 0;
    for (; n < 60 * 40 && w.r.state.hp[w.a.slot] > 0; n++) {
      w.room.step({ a: idle({ seen: Math.round(w.r.state.t * 60) & 0xffff }) });
      expect(w.men.filter((m) => m.act > 0).length).toBeLessThanOrEqual(FENCE.most);
      if (w.men.some((m) => m.act === 1)) begun = n;
      const now = w.r.state.hp[w.a.slot];
      if (now < hp) { last = n; hp = now; }
      for (const m of w.men) { expect(Math.abs(m.p.x)).toBeLessThan(hullHalfWidth(RAIDER, m.p.z)); expect(m.p.y).toBeGreaterThan(RAIDER.hold.floor - 0.1); }
    }
    expect(w.r.state.hp[w.a.slot]).toBe(0); expect(last).toBeGreaterThan(0); expect(begun).toBeGreaterThan(0);
    // Not in a blink either: there is time to do something about it.
    expect(n / 60).toBeGreaterThan(3);
    for (const cut of [CUT.FALL, CUT.BACK, CUT.CLEAVE]) expect(strokeOf(cut, HAND.RAIDER).wind).toBeGreaterThan(STROKES[cut].wind + 15);
  });
  it('a guard raised in time turns the whole of a blow and leaves him open', () => {
    const w = aboard();
    let clean = 0;
    for (let n = 0; n < 60 * 30 && !clean; n++) {
      const m = w.men.filter((o) => o.act > 0).sort((p, q) => q.act - p.act)[0], k = m && strokeOf(m.cut, HAND.RAIDER), near = [...w.men].sort((p, q) => Math.hypot(p.p.x - w.a.x, p.p.z - w.a.z) - Math.hypot(q.p.x - w.a.x, q.p.z - w.a.z))[0], to = (m ?? near).p;
      w.r.state.hp[w.a.slot] = HP.full;
      w.room.step({ a: idle({ item: ITEM.SWORD, yaw: Math.atan2(to.x - w.a.x, to.z - w.a.z), hands: m && m.act > k!.wind - 2 && m.act < k!.wind + 8 ? HANDS.GUARD : 0, seen: Math.round(w.r.state.t * 60) & 0xffff }) });
      if (w.men.some((o) => o.reel > FENCE.flinch * 2)) clean++;
    }
    expect(clean).toBe(1);
    expect(w.room.sent.some((m) => m.type === 'met')).toBe(true);
  });
  it('goes back to wheel and muskets once she is rid of us', () => {
    const w = aboard();
    w.room.run(1.5, { a: idle() });
    expect(w.men.every((m) => m.loose)).toBe(true); expect(w.r.battle.foes[0].boarded).toBe(true);
    w.room.cheat('a', { place: [0, w.r.ship.deck, 0.6] });
    // Soon, and before Bo has fired twice: two holes send one of them off again to mend her.
    w.room.run(10, { a: idle() });
    expect(w.men.map((m) => m.loose)).toEqual([false, false, false, false]); expect(w.r.battle.foes[0].boarded).toBe(false);
    w.men.forEach((m, i) => { expect(Math.abs(m.p.x)).toBeCloseTo(Math.abs(POSTS[i].x), 1); expect(m.p.z).toBeCloseTo(POSTS[i].z, 1); });
  });
  it('draws steel when one of us comes close, aboard or not', () => {
    const w = aboard();
    w.room.cheat('a', { place: [0, w.r.ship.deck, 0.6] }); w.room.run(6);
    expect(w.r.state.foes[0].fencers.some((m: any) => m.armed)).toBe(false);
    const f = w.r.battle.foes[0].pose; Object.assign(w.a, { frame: FRAME.WATER, x: f.x - 6, y: -1.2, z: f.z });
    w.room.step(); w.room.step();
    expect(w.r.state.foes[0].fencers.every((m: any) => m.armed)).toBe(true);
  });
});

describe('taking her', () => {
  const take = (near = true) => {
    const w = aboard();
    if (!near) Object.assign(w.r.battle.foes[0], { x: 300, z: 300 });
    w.room.step();
    for (let i = 0; i < FOE_MEN; i++) w.r.battle.foes[0].crew.strike(i, RAIDERS.health);
    expect(w.r.state.foes[0].men & MEN.all).toBe(0);
    w.room.step();
    return w;
  };
  const goods = (w: ReturnType<typeof aboard>, frame: number) => w.r.state.loot.filter((l: any) => l.kind && !l.deep && l.frame === frame && l.kind !== LOOT.CHEST);
  it('strikes her colours when the last of them is down with one of us aboard, and all her cargo is on our deck', () => {
    const w = take();
    expect(w.r.state.foes[0].is).toBe(3);
    expect(w.room.sent.filter((m) => m.m?.id === 'foe-taken')).toHaveLength(1);
    const got = goods(w, FRAME.SHIP);
    expect(got.length).toBeGreaterThanOrEqual(1);
    for (const l of got) { expect(l.y).toBeCloseTo(w.r.ship.deck, 2); expect(Math.abs(l.x)).toBeLessThan(hullHalfWidth(w.r.ship, l.z)); }
    got.forEach((l: any, i: number) => got.slice(i + 1).forEach((o: any) => expect(Math.hypot(l.x - o.x, l.z - o.z)).toBeGreaterThan(0.5)));
    // She does not shoot, does not sail on, and goes down in her own time without a second helping.
    const before = goods(w, FRAME.WATER).length;
    w.room.cheat('a', { place: [0, w.r.ship.deck, 0.6], holdFire: false });
    w.room.run(130);
    expect(w.r.state.foes[0].is).toBe(0); expect(goods(w, FRAME.WATER).length).toBe(before);
    expect(w.room.sent.filter((m) => m.type === 'fire')).toHaveLength(0);
    expect(w.room.sent.filter((m) => m.m?.id === 'foe-sunk')).toHaveLength(0);
  });
  it('floats her cargo beside her if our own ship is too far off', () => {
    const w = take(false);
    expect(w.r.state.foes[0].is).toBe(3); expect(goods(w, FRAME.SHIP)).toHaveLength(0);
    expect(goods(w, FRAME.WATER).length).toBeGreaterThanOrEqual(1);
  });
  it('is not done with muskets alone: with nobody of ours aboard she fights on', () => {
    const w = aboard();
    w.room.cheat('a', { place: [0, w.r.ship.deck, 0.6] }); w.room.step();
    for (let i = 0; i < FOE_MEN; i++) w.r.battle.foes[0].crew.strike(i, RAIDERS.health);
    w.room.run(2);
    expect(w.r.state.foes[0].is).toBe(1);
  });
});
