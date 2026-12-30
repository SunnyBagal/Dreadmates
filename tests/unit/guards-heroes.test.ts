import { describe, expect, it } from 'vitest';
import { ACT, DT, FRAME, GUARD, GUARD_POSTS, VERB, hidden, oakPosts } from '@dreadmates/shared';
import { Ruses, doll } from '../../server/src/ruses.ts';
import { crewOf, island } from './brawl.ts';

/** How the guardians of the black island answer what the heroes can do. */
const WARDEN = GUARD_POSTS.findIndex((g) => g.kind === GUARD.BELLWARDEN), CRAB = GUARD_POSTS.findIndex((g) => g.kind === GUARD.SKULLBACK), at = { x: 0, y: 0, z: 0 };
const ahead = (i: number, far: number): [number, number] => { const g = GUARD_POSTS[i]; return [g.x + Math.sin(g.yaw) * far, g.z + Math.cos(g.yaw) * far]; };
/** Only the great one, in the middle of this act and `age` seconds into it, facing somebody `far` off. */
function facing(act: number, far: number, seed = 1) {
  const w = island(seed), p = crewOf(w.st, 0, ...ahead(WARDEN, far)), g = w.st.guards[WARDEN], home = [p.x, p.y, p.z];
  w.st.guards.forEach((o, i) => { if (i !== WARDEN) o.act = ACT.DEAD; });
  (w.guards as any).minds[WARDEN].prey = 0;
  (w.guards as any).begin(WARDEN, act);
  const run = (seconds: number, stop: () => boolean = () => false): number => { for (let n = 0; n < seconds * 60; n++) { [p.x, p.y, p.z] = home; w.guards.step(DT); if (stop()) return n * DT; } return -1; };
  return { ...w, p, g, run };
}

describe('the Bellwarden taken hold of', () => {
  it('is held a second at the most, says how much of it he felt, and not again for a good while', () => {
    const w = facing(ACT.HUNTING, 7), share = w.guards.feel(WARDEN, VERB.HOLD, 1, 6, 0, at);
    expect(share).toBeCloseTo(1 / 6, 5);
    const { x, z } = w.g; w.run(0.9); expect(Math.hypot(w.g.x - x, w.g.z - z)).toBeLessThan(0.01); expect(w.g.act).toBe(ACT.HUNTING);
    expect(w.guards.feel(WARDEN, VERB.HOLD, 1, 6, 0, at)).toBe(0);
  });
  it('breaks off a common blow, but nothing stops a great one', () => {
    const w = facing(ACT.SMASH, 3); w.run(0.4); expect(w.guards.feel(WARDEN, VERB.HOLD, 1, 2, 0, at)).toBeGreaterThan(0); expect(w.g.act).toBe(ACT.HUNTING);
    for (const act of [ACT.RAMPAGE, ACT.WHIRL, ACT.FLING, ACT.LEAP, ACT.RING, ACT.TURN]) { const v = facing(act, 3); v.run(0.2); expect(v.guards.feel(WARDEN, VERB.HOLD, 1, 2, 0, at)).toBe(0); expect(v.g.act).toBe(act); }
  });
  it('holds a Skullback for most of the time it is meant for', () => { const w = island(); w.guards.rouse(); expect(w.guards.feel(CRAB, VERB.HOLD, 1, 2, 0, at)).toBeCloseTo(0.7, 5); });
});

describe('a wall between him and us', () => {
  const blocked = (act: number, far: number) => {
    const w = facing(act, far); let felt = 0; w.guards.onWall = () => { felt++; };
    const [x, z] = ahead(WARDEN, 1.3); w.guards.wall.push({ x, z, r: 0.4 });
    const was = w.st.guards[WARDEN].nth; w.run(4, () => w.g.nth !== was);
    return { hurt: w.st.hp[0] < 100, felt };
  };
  it('stops the anchor, and the wood feels it', () => { expect(blocked(ACT.SMASH, 2.6)).toEqual({ hurt: false, felt: 1 }); });
  it("is made of the same posts on the page as on the server, all the way across, and hides nobody who steps round it", () => {
    const w = facing(ACT.SMASH, 2.6), [x, z] = ahead(WARDEN, 1.3), posts = oakPosts(x, z, w.g.yaw), side = (off: number) => hidden(w.g.x, w.g.z, w.p.x + Math.cos(w.g.yaw) * off, w.p.z - Math.sin(w.g.yaw) * off, 0.05, posts);
    expect([-3, -1.5, 0, 1.5, 3].map(side)).toEqual([true, true, true, true, true]); expect([-8, 8].map(side)).toEqual([false, false]);
  });
  it('does not stop what comes along the ground or from above', () => { expect(blocked(ACT.RING, 4).hurt).toBe(true); });
});

it('a straw man fools the great one once in each part of the fight, and the pair as long as it stands', () => {
  const w = facing(ACT.HUNTING, 9), ruses = new Ruses(w.st), [x, z] = ahead(WARDEN, 3); let hits = 0;
  w.guards.ruses = ruses; ruses.dolls.push(doll({ frame: FRAME.LAND, x, y: w.p.y, z, girth: 0.4, tall: 1.7, draws: 0.5, hit: () => { hits++; } }));
  const mind = (w.guards as any).minds[WARDEN];
  w.run(0.5); expect(mind.doll).toBeDefined();
  expect(w.run(8, () => mind.duped === 1)).toBeGreaterThanOrEqual(0);
  w.run(6, () => w.g.act === ACT.HUNTING); w.run(0.2); expect(mind.doll).toBeUndefined(); expect(mind.prey).toBe(0);
  w.g.part = 1; let again = false; w.run(6, () => (again ||= mind.doll !== undefined)); expect(again).toBe(true);
  const c = island(3), q = new Ruses(c.st), [cx, cz] = ahead(CRAB, 3), crab = (c.guards as any).minds[CRAB]; crewOf(c.st, 0, ...ahead(CRAB, 7)); c.guards.ruses = q;
  q.dolls.push(doll({ frame: FRAME.LAND, x: cx, y: 0, z: cz, girth: 0.4, tall: 1.7, draws: 0.5, hit: () => {} })); c.guards.rouse();
  for (let n = 0; n < 60 * 12; n++) c.guards.step(DT);
  expect(crab.doll).toBeDefined();
});
