import { describe, expect, it } from 'vitest';
import {
  ACT, BLOWS, BTN, CUTTER, DT, FRAME, GUARD, GUARDS, GUARD_POSTS, HOARD_AT, HOARD_WORTH, HP, LAIR, LOOT, PARTS, STATION, Sea, COUNTER_AT, berthOf, blowOf, chestValue, groundHeight, hidden, inland, landFloor, rng, shipPose, stepPlayer, worth,
  type PlayerInput,
} from '@dreadmates/shared';
import { freshShip } from '../../server/src/battle.ts';
import { Haul } from '../../server/src/haul.ts';
import { dodge } from '../../server/src/brain/dodge.ts';
import { crewOf, island } from './brawl.ts';

const still: PlayerInput = { mx: 0, mz: 0, yaw: 0, pitch: 0, buttons: 0 };
const WARDEN = GUARD_POSTS.findIndex((g) => g.kind === GUARD.BELLWARDEN), CRAB = GUARD_POSTS.findIndex((g) => g.kind === GUARD.SKULLBACK);
const beside = (i: number, far: number, turn = 0) => { const g = GUARD_POSTS[i], a = g.yaw + turn; return [g.x + Math.sin(a) * far, g.z + Math.cos(a) * far] as const; };
const run = (w: ReturnType<typeof island>, seconds: number, each?: () => boolean | void) => { for (let i = 0; i < seconds * 60; i++) { for (const p of w.st.players.values()) if (p.frame === FRAME.LAND) stepPlayer(CUTTER, p, still, DT); w.guards.step(DT); if (each?.()) return i * DT; } return -1; };

describe('the guardians asleep', () => {
  it('sleep while the crew land, and take a while to notice someone close', () => {
    const w = island(), p = crewOf(w.st, 0, LAIR.x - 36, LAIR.z);
    run(w, 20);
    expect(w.guards.awake).toBe(0);
    [p.x, p.z] = beside(CRAB, 4); p.y = landFloor(p.x, p.z, 9, 9);
    const stirred = run(w, 5, () => w.st.guards[CRAB].act === ACT.STIRRING), woke = run(w, 5, () => w.st.guards[CRAB].act === ACT.WAKING);
    expect(stirred).toBeGreaterThan(0.3);
    expect(woke).toBeGreaterThan(0.8);
  });
  it('sleep again if you back away once their eyes light', () => {
    const w = island(), p = crewOf(w.st, 0, ...beside(CRAB, 4));
    run(w, 5, () => w.st.guards[CRAB].act === ACT.STIRRING);
    p.x = LAIR.x - 36; p.z = LAIR.z;
    run(w, 6);
    expect(w.st.guards.every((g) => g.act === ACT.ASLEEP)).toBe(true);
  });
  it('all wake when the hoard is touched', () => {
    const w = island();
    crewOf(w.st, 0, HOARD_AT.x, HOARD_AT.z);
    w.guards.step(DT, true); w.guards.step(DT, false);
    expect(w.guards.awake).toBe(GUARD_POSTS.length);
  });
});

describe('the guardians awake', () => {
  it('always give the full warning before a blow, and never hurt anyone before it', () => {
    const w = island(4), r = rng(8), log: number[] = [];
    const p = crewOf(w.st, 0, ...beside(CRAB, 5));
    w.guards.rouse(); w.st.t = 0;
    let hp: number = HP.full, act: number[] = [], began: number[] = [];
    run(w, 60, () => {
      w.st.guards.forEach((g, i) => { if (g.nth * 32 + g.act !== act[i]) { act[i] = g.nth * 32 + g.act; began[i] = w.st.t; } });
      if (w.st.hp[0] < hp) {
        // Someone in the middle of a blow, past its warning, must have done it.
        const guilty = w.st.guards.some((g, i) => { const b = blowOf(g.act, g.part); return b && w.st.t - began[i] >= b.wind + g.hold / 100 - 2 * DT; });
        log.push(guilty ? 1 : 0);
        w.st.hp[0] = HP.full;
        [p.x, p.z] = beside(CRAB, 3 + r() * 4, r() * 6);
      }
      hp = w.st.hp[0]; w.st.t += DT;
    });
    expect(log.length).toBeGreaterThan(10);
    expect(log.every((v) => v === 1)).toBe(true);
    for (let part = 0; part < 3; part++) for (const act in BLOWS) expect(blowOf(+act, part)!.wind).toBeGreaterThanOrEqual(0.45);
  });
  it('find you wherever you stand, even with your back to a rock', () => {
    const r = rng(12);
    for (const o of LAIR.posts.filter((q) => Math.hypot(q.x - LAIR.x, q.z - LAIR.z) < LAIR.r - 8)) {
      const g = r() * 6.28, x = o.x + Math.sin(g) * (o.r + 0.32), z = o.z + Math.cos(g) * (o.r + 0.32);
      if (LAIR.posts.some((q) => Math.hypot(q.x - x, q.z - z) < q.r + 0.3)) continue;
      const w = island(5);
      crewOf(w.st, 0, x, z);
      w.guards.rouse();
      expect(run(w, 40, () => w.st.hp[0] < HP.full), `${(x - LAIR.x).toFixed(1)}, ${(z - LAIR.z).toFixed(1)}`).toBeGreaterThan(0);
    }
  });
  it('leave room to see them, however long you stand there', () => {
    let close = 0, steps = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const w = island(seed), p = crewOf(w.st, 0, LAIR.x + LAIR.lair!.x, LAIR.z + LAIR.lair!.z);
      w.guards.rouse();
      // Nearer than this, the brow of a skull is all there is to see: it stands a metre out from its middle. A pounce, a leap or a rush does land on you.
      run(w, 25, () => { w.st.hp[0] = HP.full; steps++; if (w.st.guards.some((g) => ![ACT.POUNCE, ACT.LEAP, ACT.RUSH].includes(g.act as never) && Math.hypot(g.x - p.x, g.z - p.z) < 1.9)) close++; });
    }
    expect(close / steps).toBeLessThan(0.06);
  });
  it('can be got away from, every blow of them in every part, by somebody prompt who knows it', () => {
    for (const [kind, k] of GUARDS.entries()) for (const act of k.blows) for (let part = 0; part < (kind ? 3 : 1); part++) {
      const b = blowOf(act, part)!, i = kind ? WARDEN : CRAB;
      if (!b.hurt || act === ACT.TURN || part < ({ [ACT.WHIRL]: 1, [ACT.FLING]: 1, [ACT.RING]: 2 }[act] ?? 0)) continue;
      let clean = 0; const tries = 12;
      for (let n = 0; n < tries; n++) {
        const w = island(n + 1), g = w.st.guards[i], far = act === ACT.FLING ? 4.5 : Math.min(Math.max(b.from, 2.5) + (n % 4) * 0.7, b.to), a = n / tries * 6.28;
        Object.assign(g, { x: LAIR.x - 14, z: LAIR.z - 2, yaw: a, part });
        w.st.guards.forEach((o, j) => { if (j !== i) o.act = ACT.DEAD; });
        const x = g.x + Math.sin(a) * far, z = g.z + Math.cos(a) * far;
        if (groundHeight(x, z) < 0.5 || LAIR.posts.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + 1.5)) { clean++; continue; }
        const p = crewOf(w.st, 0, x, z), into = w.guards as any;
        w.guards.step(DT); into.minds[i].prey = 0; into.launch(i, act, p, 0); into.minds[i].chain = 0;
        const nth = g.nth;
        for (let t = 0, out: ReturnType<typeof dodge>, look = 0; t < b.wind + b.strike + 0.1 && g.nth === nth; t += DT) {
          // A third of a second to see what it is, and after that a fresh look now and then.
          if (t > 0.33 && (look -= DT) <= 0 && (p.grounded || !out?.jump)) { out = dodge([{ g, age: t }], p); if (out) out = { ...out }; look = 0.066; }
          const yaw = out && (out.x || out.z) ? Math.atan2(out.x, out.z) : 0;
          w.guards.drag(p, DT);
          stepPlayer(CUTTER, p, { ...still, yaw, mz: out && (out.x || out.z) ? 1 : 0, buttons: out?.jump ? BTN.JUMP : 0 }, DT);
          w.guards.step(DT);
        }
        // Nobody outruns the whole of the Maelstrom in the open, without a rock: one brush with the end of it is allowed.
        if (w.st.hp[0] >= HP.full - (act === ACT.WHIRL ? b.hurt : 0)) clean++;
      }
      expect(clean / tries, `act ${act} in part ${part}`).toBeGreaterThanOrEqual(0.75);
    }
  });
  it('give up on someone who swims far out or boards the ship, go home, heal and sleep', () => {
    for (const how of ['sea', 'ship']) {
      const w = island(), p = crewOf(w.st, 0, ...beside(CRAB, 6));
      w.guards.rouse();
      run(w, 2);
      p.frame = FRAME.WATER; p.x = LAIR.x - LAIR.r * 1.2 - 40; p.z = LAIR.z; p.y = -0.8;
      if (how === 'ship') { p.frame = FRAME.SHIP; p.x = p.z = 0; }
      const hp = w.st.hp[0];
      w.guards.strike(CRAB, 60, 0, 0, -1);
      const slept = run(w, 60, () => w.st.guards.every((g) => g.act === ACT.ASLEEP));
      expect(slept, how).toBeGreaterThan(2);
      expect(slept, how).toBeLessThan(45);
      expect(w.st.hp[0]).toBe(hp);
      GUARD_POSTS.forEach((o, i) => { expect(Math.hypot(w.st.guards[i].x - o.x, w.st.guards[i].z - o.z)).toBeLessThan(0.5); expect(w.guards.health(i)).toBe(GUARDS[o.kind].health); });
    }
  });
  it('cannot be shot to death from the ship', () => {
    const w = island(), p = crewOf(w.st, 0, 0, 0);
    p.frame = FRAME.SHIP;
    for (let i = 0; i < 100; i++) { w.guards.strike(WARDEN, 70, 0, 0, 0); run(w, 3); }
    expect(w.guards.alive).toBe(GUARD_POSTS.length);
  });
  it('cannot be finished off with the ship\'s guns by a crew that stays aboard', () => {
    const w = island();
    for (let n = 0; n < 40; n++) { for (let i = 0; i < GUARD_POSTS.length; i++) w.guards.strike(i, 100, 0, 0, -1); run(w, 4); }
    expect(w.guards.alive).toBe(GUARD_POSTS.length);
  });
  it('come into the water after you, and stay within their depth', () => {
    for (const deep of [-0.5, -0.9, -1.6]) {
      const w = island(6), p = crewOf(w.st, 0, LAIR.x, LAIR.z);
      // Out from the beach until the ground is so deep.
      let far = 20; while (groundHeight(LAIR.x + 2, LAIR.z + far) > deep) far += 0.1;
      p.x = LAIR.x + 2; p.z = LAIR.z + far;
      const wet = deep < -1.2, stay = () => { p.x = LAIR.x + 2; p.z = LAIR.z + far; p.y = wet ? -0.8 : groundHeight(p.x, p.z); p.frame = wet ? FRAME.WATER : FRAME.LAND; p.vx = p.vy = p.vz = 0; };
      stay(); w.guards.rouse();
      let hurt = 0;
      run(w, 40, () => { stay(); hurt += HP.full - w.st.hp[0]; w.st.hp[0] = HP.full; });
      expect(hurt, `ground at ${deep}`).toBeGreaterThan(150);
    }
  });
  it('never go out of their depth, stand in a rock or jump further than a leap goes, and throw nobody faster than the rules allow', () => {
    const w = island(3), r = rng(5), p = crewOf(w.st, 0, LAIR.x, LAIR.z);
    w.guards.rouse();
    const was = w.st.guards.map((g) => ({ x: g.x, z: g.z }));
    let jump = 0, deep = 0, fast = 0, dragged = 0;
    const low = [9, 9];
    run(w, 120, () => {
      if (r() < DT / 3) { const g = r() * 6.28, far = LAIR.r * Math.sqrt(r()); p.x = LAIR.x + Math.sin(g) * far; p.z = LAIR.z + Math.cos(g) * far; }
      w.st.hp[0] = HP.full;
      if (r() < DT / 6) w.guards.strike(WARDEN, 900, 0, 0, 0);
      fast = Math.max(fast, Math.hypot(p.vx, p.vz));
      const x = p.x, z = p.z; w.guards.drag(p, DT); dragged = Math.max(dragged, Math.hypot(p.x - x, p.z - z));
      w.st.guards.forEach((g, i) => {
        jump = Math.max(jump, Math.hypot(g.x - was[i].x, g.z - was[i].z)); was[i].x = g.x; was[i].z = g.z;
        low[g.kind] = Math.min(low[g.kind], groundHeight(g.x, g.z));
        if (g.act !== ACT.LEAP && g.act !== ACT.POUNCE) for (const o of LAIR.posts) deep = Math.max(deep, o.r + GUARDS[g.kind].body - Math.hypot(o.x - g.x, o.z - g.z));
      });
    });
    expect(jump).toBeLessThan(0.85);
    for (const k of [0, 1]) expect(low[k]).toBeGreaterThan(GUARDS[k].wade - 0.05);
    expect(deep).toBeLessThan(0.75);
    expect(fast * DT).toBeLessThan(0.1);
    expect(dragged).toBeGreaterThan(0.02); expect(dragged).toBeLessThan(0.1);
  });
  it('are hit by whatever touches them, nearest first', () => {
    const w = island(), g = GUARD_POSTS[CRAB], y = groundHeight(g.x, g.z) + 0.8, at = (far: number, up = 0) => ({ x: g.x - Math.sin(g.yaw) * far, y: y + up, z: g.z - Math.cos(g.yaw) * far });
    const h = w.guards.sweep(at(6), at(-6), 0.05)!;
    expect(h.id).toBe(CRAB);
    expect(h.along * 12).toBeCloseTo(6 - GUARDS[0].r - 0.05, 2);
    expect(w.guards.sweep(at(6, 4), at(-2, 4), 0.05)).toBeUndefined();
    expect(w.guards.sweep(at(6), at(2), 0.05)).toBeUndefined();
    expect(w.guards.sweep(at(0), at(0), 0.05)!.along).toBe(0);
    w.guards.strike(CRAB, 9999, 0, 0, -1);
    expect(w.guards.sweep(at(6), at(1.5), 0.6)).toBeUndefined();
  });
  it('answer for where they stood when the shooter saw them', () => {
    const w = island(), p = crewOf(w.st, 0, ...beside(CRAB, 7)), high = { x: 0, y: 0, z: 0 };
    w.guards.rouse();
    const seen: { x: number; z: number }[] = [];
    run(w, 6, () => { const g = w.st.guards[CRAB]; seen.push({ x: g.x, z: g.z }); return seen.length > 30 && Math.hypot(g.x - seen[seen.length - 26].x, g.z - seen[seen.length - 26].z) > 2; });
    expect(p.frame).toBe(FRAME.LAND);
    const g = w.st.guards[CRAB], then = seen[seen.length - 26], up = groundHeight(then.x, then.z);
    expect(Math.hypot(g.x - then.x, g.z - then.z)).toBeGreaterThan(2);
    const from = { ...high, x: then.x, y: up + 6, z: then.z }, to = { ...from, y: up };
    expect(w.guards.sweep(from, to, 0.05, 25)?.id).toBe(CRAB);
    expect(w.guards.sweep(from, to, 0.05)?.id).not.toBe(CRAB);
  });
  it('get up again once nobody has been ashore for a while', () => {
    const w = island(), p = crewOf(w.st, 0, LAIR.x - 30, LAIR.z);
    w.guards.step(DT);
    for (let i = 0; i < GUARD_POSTS.length; i++) { w.guards.strike(i, 9999, 0, 0, 0); while (w.st.guards[i].act === ACT.TURN) { run(w, 3); w.guards.strike(i, 9999, 0, 0, -1, false); } }
    // The quiet is only news once.
    expect(w.news.filter((n) => n === 'lair-quiet')).toHaveLength(1);
    run(w, 90); expect(w.guards.alive).toBe(0);
    p.x = LAIR.x + 500; p.frame = FRAME.SHIP;
    run(w, 90); expect(w.guards.alive).toBe(GUARD_POSTS.length);
  });
});

/** Alone with the great one, awake, with nobody else about. */
function duel(seed = 1, far = 4) {
  const w = island(seed), p = crewOf(w.st, 0, ...beside(WARDEN, far));
  w.st.guards.forEach((o, i) => { if (i !== WARDEN) o.act = ACT.DEAD; });
  w.guards.rouse(); run(w, 3);
  return { ...w, p, g: w.st.guards[WARDEN] };
}
describe('the Bellwarden', () => {
  it('changes at two thirds and at one third, one part at a time, however hard he is hit', () => {
    const { guards, g, ...w } = duel();
    guards.strike(WARDEN, 99999, 0, 0, -1, false);
    expect(g.act).toBe(ACT.TURN); expect(g.part).toBe(1); expect(g.hp).toBeCloseTo(PARTS[0], 1);
    run({ ...w, guards }, 4, () => g.act !== ACT.TURN);
    guards.strike(WARDEN, 99999, 0, 0, -1, false);
    expect(g.part).toBe(2); expect(g.hp).toBeCloseTo(PARTS[1], 1);
    run({ ...w, guards }, 4, () => g.act !== ACT.TURN);
    guards.strike(WARDEN, 99999, 0, 0, -1, false);
    expect(g.act).toBe(ACT.DEAD);
  });
  it('has moves in the second part and the third that he did not have before', () => {
    const seen = [0, 1, 2].map((part) => {
      const { guards, g, p, ...w } = duel(7, 6), acts = new Set<number>(), r = rng(3);
      g.part = part; (guards as any).minds[WARDEN].hp = GUARDS[g.kind].health * [0.99, 0.6, 0.3][part];
      run({ ...w, guards }, 150, () => { w.st.hp[0] = HP.full; acts.add(g.act); if (r() < DT / 4) { const a = r() * 6.28, d = 3 + r() * 9; p.x = g.x + Math.sin(a) * d; p.z = g.z + Math.cos(a) * d; if (inland(LAIR, p.x, p.z) < 6) { p.x = LAIR.x; p.z = LAIR.z; } p.y = landFloor(p.x, p.z, 9, 9); } });
      return acts;
    });
    for (const a of [ACT.SMASH, ACT.REAP, ACT.RAMPAGE, ACT.FEINT, ACT.PULL]) expect(seen[0]).toContain(a);
    // A leap in the first part is only for getting at somebody behind a rock.
    expect(seen[1]).toContain(ACT.LEAP);
    for (const a of [ACT.WHIRL, ACT.FLING]) { expect(seen[0]).not.toContain(a); expect(seen[1]).toContain(a); }
    expect(seen[1]).not.toContain(ACT.RING); expect(seen[2]).toContain(ACT.RING);
  });
  /** `slots` take turns at hitting him from behind. */
  const beaten = (slots: number[], seconds: number) => {
    const { guards, g, ...w } = duel(2), downs: number[] = [];
    crewOf(w.st, 1, ...beside(WARDEN, 4, 3)); let was: number = g.act, n = 0;
    for (let i = 0; i < seconds * 60; i++) {
      w.st.hp[0] = w.st.hp[1] = HP.full; (guards as any).minds[WARDEN].hp = 7000; g.part = 0;
      if (i % 30 === 0) guards.strike(WARDEN, 34, 0, 0, slots[n++ % slots.length]);
      guards.step(DT);
      if (g.act === ACT.REELING && was !== ACT.REELING) downs.push(i / 60);
      was = g.act;
    }
    return downs;
  };
  it('is brought to his knees by two of us together, but never twice in quick succession, and hardly by one alone', () => {
    const two = beaten([0, 1], 90), one = beaten([0], 90);
    expect(two.length).toBeGreaterThanOrEqual(3);
    expect(one.length).toBeLessThan(two.length / 2);
    for (let i = 1; i < two.length; i++) expect(two[i] - two[i - 1]).toBeGreaterThan(12);
  });
  it('shows his weak place only when he is down or after his great moves, and a ball in the head then counts for most', () => {
    const cost = (act: number, head: boolean): number => {
      const { guards, g } = duel(3), m = (guards as any).minds[WARDEN];
      (guards as any).begin(WARDEN, act); m.prey = 1; m.age = act === ACT.REELING ? 0.5 : blowOf(act)!.wind + blowOf(act)!.strike + 0.3;
      const was = guards.health(WARDEN); guards.strike(WARDEN, 50, 0, 0, 0, true, head); void g;
      return was - guards.health(WARDEN);
    };
    const plain = cost(ACT.SMASH, false);
    expect(cost(ACT.SMASH, true)).toBeCloseTo(plain);
    for (const a of [ACT.REELING, ACT.RAMPAGE]) { expect(cost(a, false)).toBeGreaterThan(plain * 1.5); expect(cost(a, true)).toBeGreaterThan(plain * 2.5); }
  });
  it('draws people in with the whirl, but not from behind a rock', () => {
    const { guards, g, p, ...w } = duel(4, 8), rock = LAIR.posts.find((o) => o.r > 1 && Math.hypot(o.x - LAIR.x, o.z - LAIR.z) < LAIR.r - 12)!;
    void w; g.wind = 255; p.x = g.x + 7; p.z = g.z; (guards as any).remember(); guards.drag(p, DT);
    expect(p.x).toBeLessThan(g.x + 7);
    g.x = rock.x - rock.r - 2; g.z = rock.z; p.x = rock.x + rock.r + 1; p.z = rock.z;
    expect(hidden(g.x, g.z, p.x, p.z)).toBe(true);
    const x = p.x; (guards as any).remember(); guards.drag(p, DT); expect(p.x).toBe(x);
  });
  it('says what felled you', () => {
    const w = duel(5, 3);
    run(w, 60, () => w.st.hp[0] <= 0);
    w.guards.step(DT);
    const m = w.news.find((n: any) => n?.act) as any;
    expect(m.slot).toBe(0); expect(BLOWS[m.act].hurt).toBeGreaterThan(0); expect(m.kind).toBe(GUARD.BELLWARDEN);
  });
});

describe('tricks that must not win', () => {
  const FAST = 0.75;
  /** Someone who never misses, a ball for `RIFLE.damage` every `FAST` seconds, and never eats. */
  const shoot = (seconds: number, stand: (p: ReturnType<typeof crewOf>, t: number, w: ReturnType<typeof island>) => void) => {
    const w = island(9), p = crewOf(w.st, 0, LAIR.x - 30, LAIR.z);
    let wait = 2; w.guards.rouse();
    const t = run(w, seconds, () => { stand(p, w.st.t, w); w.st.t += DT; if ((wait -= DT) <= 0) { wait = FAST; w.guards.strike(WARDEN, 34, 0, 0, 0, true); } return w.st.hp[0] <= 0 || w.guards.alive === 0; });
    return { felled: w.st.hp[0] <= 0, t, dead: w.st.guards[WARDEN].act === ACT.DEAD, hp: w.st.guards[WARDEN].hp };
  };
  const edge = (deep: number) => { let far = 20; while (groundHeight(LAIR.x + 2, LAIR.z + far) > deep) far += 0.1; return far; };
  it.each([['up to the waist', -0.9], ['swimming off the beach', -2.4]])('shooting him %s', (_n, deep) => {
    const far = edge(deep), wet = deep < -1.2;
    const a = shoot(240, (p) => { p.x = LAIR.x + 2; p.z = LAIR.z + far; p.y = wet ? -0.8 : groundHeight(p.x, p.z); p.frame = wet ? FRAME.WATER : FRAME.LAND; });
    expect(a.dead).toBe(false); expect(a.felled).toBe(true);
  });
  it('shooting him from the ship, or from out at sea', () => {
    for (const frame of [FRAME.SHIP, FRAME.WATER]) {
      const a = shoot(300, (p) => { p.frame = frame; p.x = frame === FRAME.SHIP ? 0 : LAIR.x - LAIR.r * 1.2 - 30; p.z = frame === FRAME.SHIP ? 0 : LAIR.z; p.y = -0.8; });
      expect(a.dead).toBe(false); expect(a.hp).toBeGreaterThan(0.8);
    }
  });
  it('stepping ashore to hurt him and out again to rest', () => {
    const a = shoot(400, (p, t) => { const out = t % 20 < 9; p.frame = out ? FRAME.LAND : FRAME.SHIP; p.x = out ? LAIR.x - 30 : 0; p.z = out ? LAIR.z : 0; p.y = out ? landFloor(p.x, p.z, 9, 9) : 0; });
    expect(a.dead).toBe(false);
  });
  it('one runs about ashore while another shoots from the ship', () => {
    const w = duel(6, 6), q = crewOf(w.st, 1, 0, 0); q.frame = FRAME.SHIP;
    let n = 0;
    run(w, 240, () => { w.st.hp[0] = HP.full; if (n++ % 45 === 0) w.guards.strike(WARDEN, 34, 0, 0, 1, true); });
    // Four minutes of it, with a runner who cannot be felled, and he is not even in his third part.
    expect(w.g.part).toBeLessThan(2);
  });
  it('killing the pair, going off to rest, and coming back for their master', () => {
    const w = island(), p = crewOf(w.st, 0, LAIR.x - 30, LAIR.z);
    w.st.guards.forEach((g, i) => { if (g.kind === GUARD.SKULLBACK) w.guards.strike(i, 9999, 0, 0, 0); });
    p.frame = FRAME.SHIP; p.x = p.z = 0;
    run(w, 40);
    expect(w.guards.alive).toBe(GUARD_POSTS.length);
  });
});

describe('the hoard', () => {
  function world() {
    const w = island(), news: unknown[] = [], haul = new Haul(w.st, CUTTER, (_t, m) => news.push(m), rng(2)), sea = new Sea().set(10, 0), ship = { ...freshShip(), ...berthOf(LAIR, CUTTER.beam) };
    const pose = shipPose(CUTTER, ship, 0, sea, { x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0 }), slot = haul.lodge(LOOT.HOARD, HOARD_AT.x, HOARD_AT.z, HOARD_AT.yaw);
    return { ...w, haul, sea, ship, pose, news, slot, item: w.st.loot[slot] };
  }
  it('is worth several ordinary chests', () => {
    for (const v of [0, 3]) expect(worth(LOOT.HOARD, v)).toBe(chestValue(v) * HOARD_WORTH);
    expect(HOARD_WORTH).toBeGreaterThanOrEqual(3);
  });
  it('lies within reach of the Bellwarden', () => {
    const g = GUARD_POSTS[WARDEN];
    expect(Math.hypot(HOARD_AT.x - g.x, HOARD_AT.z - g.z)).toBeLessThan(GUARDS[g.kind].notice / 2);
  });
  it('is lifted, stays where you fall, and sells without moving the map on', () => {
    const w = world(), p = crewOf(w.st, 0, HOARD_AT.x - 1, HOARD_AT.z);
    p.yaw = Math.PI / 2;
    w.haul.use(p, w.haul.handyFor(p, w.pose, w.sea), w.pose);
    expect(p.load).toBe(LOOT.HOARD);
    p.x -= 12; p.y = landFloor(p.x, p.z, 9, 9);
    p.station = STATION.DOWN;
    w.haul.step(w.ship, w.pose, DT);
    expect(p.load).toBe(0);
    expect(w.item.kind).toBe(LOOT.HOARD);
    expect(w.item.frame).toBe(FRAME.LAND);
    expect(Math.hypot(w.item.x - p.x, w.item.z - p.z)).toBeLessThan(1.2);
    p.station = STATION.NONE;
    w.haul.use(p, w.haul.handyFor(p, w.pose, w.sea), w.pose);
    p.x = COUNTER_AT.x; p.z = COUNTER_AT.z; p.y = landFloor(p.x, p.z, 9, 9);
    w.haul.use(p, w.haul.handyFor(p, w.pose, w.sea), w.pose);
    expect(w.st.gold).toBe(chestValue(0) * HOARD_WORTH);
    expect(w.st.voyage).toBe(0);
    expect(w.item.kind).toBe(LOOT.NONE);
  });
  it('sinks in deep water and can be hauled up, like any full chest', () => {
    const w = world(), p = crewOf(w.st, 0, HOARD_AT.x - 1, HOARD_AT.z);
    p.yaw = Math.PI / 2;
    w.haul.use(p, w.haul.handyFor(p, w.pose, w.sea), w.pose);
    p.frame = FRAME.WATER; p.x = w.pose.x - 12; p.z = w.pose.z; p.y = -1.2;
    w.haul.drop(p);
    expect(w.item.deep).toBe(true);
    expect(w.haul.handyFor(p, w.pose, w.sea).act).toBe('haul');
  });
  it('comes back long after it was taken, with everything asleep round it, but never while someone is there', () => {
    const w = island(), p = crewOf(w.st, 0, LAIR.x - 30, LAIR.z);
    let laid = 0;
    const lay = () => { laid++; return true; };
    for (let i = 0; i < 700 * 60; i++) w.guards.step(DT, false, false, lay);
    expect(laid).toBe(0);
    p.x += 600; p.frame = FRAME.SHIP;
    w.guards.step(DT, false, false, lay);
    expect(laid).toBe(1);
    expect(w.guards.awake).toBe(0);
  });
});
