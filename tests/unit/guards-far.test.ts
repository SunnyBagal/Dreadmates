import { describe, expect, it } from 'vitest';
import { ACT, BTN, CUTTER, FRAME, GUARD, GUARD_POSTS, HP, LAIR, berthOf, blowOf, drag, landFloor, stepPlayer, type PlayerInput } from '@dreadmates/shared';
import { Pull } from '../../client/src/pull.ts';
import { TestRoom, idle } from './room.ts';

/** The fight as somebody far off has it: what they do reaches the server 75 ms late, and what they see is 75 ms old on the way and a tenth of a second held back. */
const UP = 5, DOWN = 5, HELD = 6, DT = 1 / 60;
const WARDEN = GUARD_POSTS.findIndex((g) => g.kind === GUARD.BELLWARDEN);

/**
 * One player so far off, `far` metres in front of the great one, who begins `act`. `hands` are theirs, by how long it is until it strikes on their own screen.
 * Gives what it cost them, how long before the strike they saw it did, and how far their own page and the server ever were apart before they were thrown.
 */
function duel(act: number, far: number, hands: (left: number) => Partial<PlayerInput>, part = 0, seconds = 5) {
  const r = new TestRoom({ seed: 5, mates: 0 }), { state, guards } = r.room, me = r.join('a'), g = state.guards[WARDEN], post = GUARD_POSTS[WARDEN], b = blowOf(act, part)!;
  const x = post.x + Math.sin(post.yaw) * far, z = post.z + Math.cos(post.yaw) * far, q = berthOf(LAIR, r.room.ship.beam);
  r.cheat('a', { at: [q.x, q.z, 0], anchor: 1, sail: 0, speed: 0, land: [x, z] });
  for (let i = 0; i < 40; i++) r.step({ a: idle({ seen: Math.round(state.t * 60) & 0xffff }) });
  state.guards.forEach((o: any, i: number) => { if (i !== WARDEN) o.act = ACT.DEAD; });
  g.part = part; g.x = post.x; g.z = post.z; g.yaw = post.yaw; const mind = guards.minds[WARDEN]; mind.prey = me.slot; mind.cool.fill(99); mind.chain = 0;
  Object.assign(me, { frame: FRAME.LAND, x, z, y: landFloor(x, z, 9, 9), vx: 0, vy: 0, vz: 0, grounded: true });
  // Their own page: it runs the same steps on what it has heard, and never waits.
  const own: any = {}; const same = () => { for (const k of ['frame', 'x', 'y', 'z', 'vx', 'vy', 'vz', 'grounded', 'station', 'ctl', 'ctl2', 'held', 'load', 'yaw', 'pitch', 'slot', 'guard', 'item', 'wait', 'charge', 'blows', 'cut', 'pistol', 'rifle']) own[k] = me[k]; };
  same();
  const pull = new Pull(), sent: PlayerInput[] = [], post2: { t: number; guards: any[] }[] = [], where: { x: number; z: number }[] = [];
  let apart = 0, when = NaN, dragged = 0, t0 = 0, hp: number = HP.full, blows = 0;
  for (let n = 0; n < seconds * 60; n++) {
    if (n === UP + DOWN + HELD) { guards.launch(WARDEN, act, me, 0); mind.chain = 0; t0 = Math.round(state.t * 60); }
    const now = Math.round(state.t * 60), seen = now - DOWN - HELD;
    // What has got to them by now.
    while (post2.length && Math.round(post2[0].t * 60) <= now - DOWN) { const m = post2.shift()!; pull.record(m.t, m.guards); }
    const left = t0 ? (t0 - seen) * DT + b.wind : 9, i = idle({ seen: seen & 0xffff, ...hands(left) });
    const px = own.x, pz = own.z;
    if (state.hp[me.slot] > 0 && pull.at(i.seen!)) { drag(pull.at(i.seen!), own, DT); dragged = Math.max(dragged, Math.hypot(own.x - px, own.z - pz)); }
    stepPlayer(CUTTER, own, i, DT);
    where.push({ x: own.x, z: own.z }); sent.push(i);
    const late = sent[n - UP];
    r.step({ a: late ?? idle({ seen: seen & 0xffff }) });
    if (n % 2 === 0) post2.push({ t: state.t, guards: state.guards.map((o: any) => ({ x: o.x, z: o.z, wind: o.wind })) });
    // The hook throws nobody. Any other blow does, and that nobody can know beforehand.
    if (n >= UP && blows <= (act === ACT.PULL ? 1 : 0)) apart = Math.max(apart, Math.hypot(me.x - where[n - UP].x, me.z - where[n - UP].z));
    if (state.hp[me.slot] < hp) { if (!blows++) when = left; hp = state.hp[me.slot]; }
  }
  return { hurt: HP.full - hp, when, apart, dragged };
}

describe('from 150 ms away', () => {
  it('the wind of the Maelstrom takes hold with no jump: both ends drag by the same moment', () => {
    const w = duel(ACT.WHIRL, 11, () => ({}), 1, 4);
    expect(w.dragged).toBeGreaterThan(0.02); expect(w.dragged).toBeLessThan(0.1); expect(w.apart).toBeLessThan(0.03);
  });
  it('so does the chain', () => {
    const w = duel(ACT.PULL, 11, () => ({}), 0, 3); expect(w.hurt).toBeGreaterThan(0);
    expect(w.dragged).toBeGreaterThan(0.05); expect(w.dragged).toBeLessThan(0.1); expect(w.apart).toBeLessThan(0.03);
  });
  it('a dodge that looked good counts: over the low sweep a moment before it comes, on their own screen', () => {
    const jump = (left: number) => ({ buttons: left < 0.2 && left > 0 ? BTN.JUMP : 0 });
    expect(duel(ACT.REAP, 3, jump, 0, 1.6).hurt).toBe(0);
  });
  it('and so does a step aside from the anchor', () => {
    const post = GUARD_POSTS[WARDEN], yaw = (post.yaw + Math.PI / 2) % (Math.PI * 2);
    expect(duel(ACT.SMASH, 2.6, (left) => (left < 0.62 ? { mz: 1, yaw } : {}), 0, 1.7).hurt).toBe(0);
  });
  it('a blow that goes through them on their own screen hurts, just as it does, and not before', () => {
    for (const act of [ACT.SMASH, ACT.REAP]) { const w = duel(act, 2.6, () => ({}), 0, 2); expect(w.hurt).toBeGreaterThan(0); expect(w.when).toBeLessThan(0.02); expect(w.when).toBeGreaterThan(-0.2); }
  });
  it('walking into one as it falls hurts too, though the server had them out of its reach at that moment', () => {
    const post = GUARD_POSTS[WARDEN], yaw = (post.yaw + Math.PI) % (Math.PI * 2);
    expect(duel(ACT.SMASH, 5.6, (left) => (left < 0.2 ? { mz: 1, yaw } : {}), 0, 2).hurt).toBeGreaterThan(0);
  });
});
