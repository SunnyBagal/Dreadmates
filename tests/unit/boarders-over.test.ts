import { describe, expect, it } from 'vitest';
import { FRAME, HP, ITEM, MEN, RAIDER, RAIDERS, hullHalfWidth, shipToWorld } from '@dreadmates/shared';
import { chore } from '../../server/src/chores.ts';
import { CAPTAIN, MOOD } from '../../server/src/captain.ts';
import { TestRoom, idle } from './room.ts';

/** Lying still with a raider close by, and a chest or two sold. */
function becalmed(voyage = 2, options: object = {}) {
  const room = new TestRoom({ seed: 6, ...options }), a = room.join('a'), r = room.room;
  r.state.voyage = voyage; r.battle.fire = () => false;
  room.cheat('a', { at: [0, 0, 0], anchor: 1, sail: 0, speed: 0, place: [0, r.ship.deck, 1], foe: { far: 34, bearing: Math.PI / 2, heading: 0 }, holdFire: true });
  room.step();
  const f = r.battle.foes[0], men = f.crew.fencers.men, over = () => men.filter((m: any) => m.over).length;
  const until = (done: () => boolean, seconds: number, hands: object = {}) => { let n = 0; for (; n < seconds * 60 && !done(); n++) { r.sim.speed = 0; room.step({ a: idle(hands) }); } return n / 60; };
  return { room, r, a, f, men, over, until };
}

describe('raiders coming aboard us', () => {
  it('lie rail to rail with steel drawn first, are called out, and come over one after the other; never the captain', () => {
    const w = becalmed();
    w.until(() => w.f.captain.mood === MOOD.BOARD, CAPTAIN.still + 5); expect(w.f.captain.mood).toBe(MOOD.BOARD);
    let most = 0, armed = 0, jump = 0, last = w.men.map(() => ({ x: NaN, y: 0, z: 0 }));
    const took = w.until(() => {
      w.r.state.hp[w.a.slot] = HP.full; most = Math.max(most, w.over());
      if (!w.over() && w.men[1].armed > 0) armed++;
      // Seen from the sea, nobody leaps about in the crossing.
      w.men.forEach((m: any, i: number) => { const at = shipToWorld(m.over ? w.r.pose : w.f.pose, m.p.x, m.p.y, m.p.z, { x: 0, y: 0, z: 0 }), l = last[i]; if (l.x === l.x) jump = Math.max(jump, Math.hypot(at.x - l.x, at.z - l.z)); last[i] = at; });
      return most === 2;
    }, 45);
    expect(took).toBeLessThan(40); expect(most).toBe(2); expect(armed).toBeGreaterThan(90); expect(w.men[0].over).toBe(false); expect(jump).toBeLessThan(0.16);
    expect(w.room.sent.filter((m) => m.m === 'boarders' || m.m?.id === 'boarders')).toHaveLength(1);
    w.until(() => false, 2);
    for (const m of w.men.slice(1)) if (m.over) { expect(Math.abs(m.p.x)).toBeLessThan(hullHalfWidth(w.r.ship, m.p.z)); expect(m.p.y).toBeGreaterThan(w.r.ship.hold.floor - 0.1); }
  });
  it('fight whoever is on deck, and can be cut down and shot there', () => {
    const w = becalmed(); w.until(() => w.over() === 2 && !w.men[2].leap && !w.men[1].leap, 60); w.f.crew.strike(3, 9999); expect(w.over()).toBe(2);
    let hurt = 0; w.until(() => { hurt = Math.max(hurt, HP.full - w.r.state.hp[w.a.slot]); return hurt > 0; }, 15); expect(hurt).toBeGreaterThan(0);
    const at = shipToWorld(w.r.pose, w.men[1].p.x, w.men[1].p.y + 1, w.men[1].p.z, { x: 0, y: 0, z: 0 });
    const hit = w.f.crew.sweep({ x: at.x, y: at.y, z: at.z - 3 }, { x: at.x, y: at.y, z: at.z + 3 }, 0.05, 0); expect(hit).toBeTruthy();
    w.f.crew.strike(1, RAIDERS.health * 4); w.f.crew.strike(2, RAIDERS.health * 4); w.room.step();
    expect(w.r.state.foes[0].men & MEN.all).toBe(1); expect(w.f.captain.mood).not.toBe(MOOD.BOARD);
  });
  it('are met by the mates, sword in hand', () => {
    const w = becalmed(2, { mates: 1 }); w.a.item = ITEM.HANDS;
    w.until(() => w.over() > 0, 60); expect(w.over()).toBeGreaterThan(0);
    let bo = false; w.until(() => { w.r.state.hp[w.a.slot] = HP.full; for (const p of w.r.state.players.values()) if (p.bot && p.item === ITEM.SWORD) bo = true; return bo; }, 12); expect(bo).toBe(true);
  });
  it('are lost to her when we get away with them aboard', () => {
    const w = becalmed(); w.until(() => w.over() > 0 && !w.men[1].leap && !w.men[2].leap, 60);
    const n = w.over(); expect(n).toBeGreaterThan(0); Object.assign(w.f, { x: 90, z: 90 }); w.room.step(); w.room.step();
    expect([1, 2].filter((i) => w.men[i].over && w.r.state.foes[0].men >> i & 1)).toHaveLength(0);
  });
  it('leave what is on her own deck to those still there', () => {
    const w = becalmed(); w.until(() => w.over() === 2 && !w.men[1].leap && !w.men[2].leap, 60); expect(w.over()).toBe(2);
    w.f.crew.strike(3, 9999); const { fencers } = w.f.crew, up = (i: number) => i !== 3, p = w.men[1].p, was = { ...p };
    // A line at the same spot, but on her deck and not on ours.
    expect(fencers.beside(p.x, p.z, 1, (i: number) => i > 0)).toBe(-1);
    let cut = -1; fencers.chores.push(chore(was.x, RAIDER.deck, was.z, 1, (i) => { cut = i; }, 6));
    fencers.step(up, 1); expect(fencers.chores[0].man).toBe(0);
    w.until(() => { w.r.state.hp[w.a.slot] = HP.full; return cut >= 0; }, 15); expect(cut).toBe(0);
  });
  it('do not leap while there is a line to cut at home', () => {
    const w = becalmed(); w.until(() => w.f.captain.mood === MOOD.BOARD, 20);
    const { chores } = w.f.crew.fencers; for (const z of [-2, 1, 4]) chores.push(chore(0, RAIDER.deck, z, 999, () => {}));
    let most = 0; w.until(() => { most = Math.max(most, w.over()); return false; }, 40); expect(chores.map((c: any) => c.man > 0)).toEqual([true, true, true]); expect(most).toBe(0);
  });
  it('never try it on a crew who have yet to sell a chest, nor one who is under way and well', () => {
    const w = becalmed(0); let tried = false; w.until(() => (tried ||= w.f.captain.mood === MOOD.BOARD), 40); expect(tried).toBe(false);
    const v = new TestRoom({ seed: 6 }); v.join('a'); v.room.state.voyage = 3; v.room.battle.fire = () => false; v.join('b');
    v.cheat('a', { at: [0, 0, 0], anchor: 0, sail: 1, speed: 7, holdFire: true, foe: { far: 40, bearing: 1.5, heading: 0 } });
    for (let n = 0; n < 60 * 40; n++) { v.room.sim.speed = 7; v.step(); tried ||= v.room.battle.foes[0].captain.mood === MOOD.BOARD; } expect(tried).toBe(false);
  });
});

describe('her crew under a rifle', () => {
  it('get their heads down about half the time, and cannot shoot meanwhile', () => {
    const w = becalmed(0), { a, f } = w; let ducked = 0, spells = 0, was = false, n = 0;
    Object.assign(a, { item: ITEM.RIFLE, rifle: 1, charge: 0 });
    for (; n < 60 * 60; n++) {
      a.item = ITEM.RIFLE; a.rifle = 1; a.charge = 0; w.r.sim.speed = 0; w.r.state.hp[a.slot] = 100; f.hurts.renew();
      const eye = shipToWorld(w.r.pose, a.x, a.y, a.z, { x: 0, y: 0, z: 0 }), to = shipToWorld(f.pose, w.men[1].p.x, w.men[1].p.y + 1.1, w.men[1].p.z, { x: 0, y: 0, z: 0 });
      const dx = to.x - eye.x, dz = to.z - eye.z, yaw = Math.atan2(dx, dz) - w.r.pose.heading, pitch = Math.atan2(to.y - eye.y - 1.54, Math.hypot(dx, dz));
      w.room.step({ a: idle({ item: ITEM.RIFLE, yaw, pitch }) });
      const low = (w.r.state.foes[0].men & MEN.duck) !== 0; if (low) { ducked++; expect(w.r.state.foes[0].men & MEN.aim).toBe(0); } if (low && !was) spells++; was = low;
    }
    expect(spells).toBeGreaterThan(3); expect(ducked / n).toBeGreaterThan(0.08); expect(ducked / n).toBeLessThan(0.4);
  });
  it('when all her gunners are down her captain fetches a musket, and shoots from the wheel', () => {
    const w = becalmed(0); for (const i of [1, 2, 3]) w.f.crew.strike(i, 999);
    let left = false; w.until(() => { left ||= !w.f.crew.steered; return w.r.state.foes[0].fencers[0].work >= 3; }, 15);
    expect(left).toBe(true); expect(w.r.state.foes[0].fencers[0].work).toBeGreaterThanOrEqual(3);
    w.r.battle.holdFire = false; const shots = () => w.room.sent.filter((m) => m.type === 'shot' && m.m.slot === -1).length;
    w.until(() => { w.r.state.hp[w.a.slot] = 100; return shots() > 0; }, 40); expect(shots()).toBeGreaterThan(0);
  });
  it('her captain shot under full sail, a gunner steers her within ten seconds or so, and she has way on again', () => {
    const w = becalmed(0); w.room.cheat('a', { foe: { far: 110, bearing: 1.5, heading: 0 }, holdFire: true }); w.room.run(2);
    w.f.crew.strike(0, 999); let slowest = 99, n = 0;
    for (; n < 10 * 60 && !w.f.crew.steered; n++) { w.room.step(); slowest = Math.min(slowest, w.f.speed); }
    expect(n / 60).toBeGreaterThan(4); expect(w.f.crew.steered).toBe(true);
    w.room.run(12); expect(w.f.sailing).toBe(true); expect(w.f.speed).toBeGreaterThan(Math.max(2, slowest));
  });
  it('drifts with nobody at the wheel, until one of her gunners has gone to it, and then another', () => {
    const w = becalmed(0), { crew } = w.f; crew.strike(0, 999); w.room.run(RAIDERS.relief - 1); expect(crew.steered).toBe(false);
    for (let men = 3; men > 0; men--) {
      w.until(() => crew.steered, 20); expect(crew.steered).toBe(true); expect(crew.helm).toBeGreaterThan(0); expect(crew.hands).toBe(men - 1);
      const p = crew.fencers.men[crew.helm].p, wheel = RAIDER.stations[0]; if (men === 3) expect(Math.hypot(p.x - wheel.x, p.z - wheel.z)).toBeLessThan(1.6);
      crew.strike(crew.helm, 999); expect(crew.steered).toBe(false);
    }
    w.room.run(20); expect(crew.steered).toBe(false); expect(Math.abs(w.f.speed)).toBeLessThan(5); expect(FRAME.FOE).toBe(3000);
  });
});
