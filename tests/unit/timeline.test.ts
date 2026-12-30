import { describe, expect, it } from 'vitest';
import { rng } from '@dreadmates/shared';
import { C, S, Timeline } from '../../client/src/timeline.ts';

/** A ship under way in a gentle turn, and a mate walking her deck, heard of thirty times a second except while the line is down. */
function voyage(down: [number, number][], seconds = 6) {
  const tl = new Timeline(), drawn: { t: number; x: number; z: number; heading: number; me: number; time: number }[] = [], late: number[] = [];
  const truth = (t: number) => ({ x: Math.sin(t * 0.1) * 90, z: t * 9, heading: 3.0 + t * 0.1, me: Math.sin(t) * 3 });
  let sent = 0;
  for (let i = 0; i < seconds * 60; i++) {
    const now = 100 + i / 60;
    late.push(i / 60);
    while (sent < late.length) {
      const t = late[sent], shut = down.find(([a, b]) => t >= a && t < b);
      if (shut && i / 60 < shut[1]) break;
      if (sent++ % 2) continue;
      const o = tl.next, v = truth(t); o.fill(0);
      o[S.t] = 50 + t; o[S.x] = v.x; o[S.z] = v.z; o[S.heading] = Math.atan2(Math.sin(v.heading), Math.cos(v.heading)); o[S.crew + C.on] = 1; o[S.crew + C.x] = v.me;
      tl.commit(now);
    }
    tl.update(now);
    const n = tl.now; drawn.push({ t: i / 60, x: n[S.x], z: n[S.z], heading: n[S.heading], me: n[S.crew + C.x], time: tl.time - 50 });
  }
  let ship = 0, back = 0, mate = 0;
  for (let i = 60; i < drawn.length; i++) { const a = drawn[i - 1], b = drawn[i]; ship = Math.max(ship, Math.hypot(b.x - a.x, b.z - a.z)); mate = Math.max(mate, Math.abs(b.me - a.me)); if (b.time < a.time) back++; }
  return { tl, drawn, ship, mate, back, truth };
}

describe('the picture on a bad line', () => {
  it('is the truth, a moment late, on a good one', () => {
    const v = voyage([]);
    for (const d of v.drawn.slice(60)) { const w = v.truth(d.time); expect(Math.hypot(d.x - w.x, d.z - w.z)).toBeLessThan(0.02); }
    expect(v.tl.starved).toBe(0);
  });
  it('sails on through a stall instead of stopping and leaping, and time never runs backward', () => {
    const even = voyage([]), v = voyage([[3, 3.3]]);
    expect(v.ship).toBeLessThan(even.ship * 1.35);
    expect(v.mate).toBeLessThan(0.12);
    expect(v.back).toBe(0);
    const end = v.drawn.at(-1)!, w = v.truth(end.time);
    expect(Math.hypot(end.x - w.x, end.z - w.z)).toBeLessThan(0.02);
  });
  it('waits after half a second with no word, and is right again soon after a long gap', () => {
    const v = voyage([[3, 5]], 8), at = (t: number) => v.drawn[Math.round(t * 60)];
    expect(at(4.9).time - at(4).time).toBeLessThan(0.01);
    expect(v.back).toBe(0);
    const d = at(6.5), w = v.truth(d.time);
    expect(Math.hypot(d.x - w.x, d.z - w.z)).toBeLessThan(0.05);
  });
});

/** Plays a ship on a steady course through snapshots that arrive as told, and gives her fastest drawn speed, in metres a second, once under way. */
function sail(speed: number, late: (n: number) => number): number {
  const line = new Timeline(), post: { at: number; t: number }[] = [], turn = 0.05;
  let was: number[] | undefined, worst = 0, free = 0;
  // One line of post: a late snapshot holds up all those behind it.
  for (let n = 0; n < 400; n++) { free = Math.max(free, n / 30 + 0.075 + late(n)); post.push({ at: free, t: n / 30 }); }
  for (let now = 0.1; now < 12; now += 1 / 60) {
    while (post.length && post[0].at <= now) {
      const { t } = post.shift()!, o = line.next, h = turn * t;
      o.fill(0); o[S.t] = t; o[S.heading] = h; o[S.speed] = speed;
      // A slow circle.
      o[S.x] = (speed / turn) * (1 - Math.cos(h)); o[S.z] = (speed / turn) * Math.sin(h);
      line.commit(now);
    }
    line.update(now);
    const at = [line.now[S.x], line.now[S.z]];
    if (was && now > 3) worst = Math.max(worst, Math.hypot(at[0] - was[0], at[1] - was[1]) * 60);
    was = at;
  }
  return worst;
}

describe('the ship as drawn', () => {
  it('keeps her speed when snapshots come evenly', () => { expect(sail(2.1, () => 0)).toBeLessThan(2.1 * 1.1); });
  it('sails on through a gap in the snapshots, and does not leap when they come again', () => {
    for (const gap of [0.1, 0.17, 0.25, 0.35]) for (const speed of [2.1, 9]) {
      const worst = sail(speed, (n) => (n === 200 ? gap : 0));
      expect(worst, `${gap} s late at ${speed} m/s`).toBeLessThan(speed * 1.25);
    }
  });
  it('is never seen crossing the sea from where she sank to where the next one lies', () => {
    const line = new Timeline();
    for (let n = 0, now = 0; now < 3; n++, now += 1 / 120) {
      if (n % 4 === 0) { const o = line.next, fresh = now > 2; o.fill(0); o[S.t] = now; o[S.flood] = fresh ? 0 : 1.99; o[S.x] = fresh ? 300 : 10; line.commit(now); }
      line.update(now);
      if (now > 0.5) expect([10, 300]).toContain(Math.round(line.now[S.x]));
    }
  });
  it('neither stops nor leaps after the page has been busy for a while, at any moment, on an uneven line', () => {
    let slowest = 3, fastest = 3;
    for (const busy of [0.16, 0.2, 0.4, 0.9, 1.6]) for (let seed = 1; seed <= 40; seed++) {
      const r = rng(seed), line = new Timeline(), post: { at: number; t: number }[] = [], when = 2 + r() * 2;
      let free = 0, was = 0, before = 0, held = false;
      for (let n = 0; n < 300; n++) { free = Math.max(free, n / 30 + 0.075 + r() * 0.06); post.push({ at: free, t: n / 30 }); }
      for (let now = 0.1; now < 8; now += 1 / 60) {
        if (!held && now > when) { now += busy; held = true; }
        while (post.length && post[0].at <= now) { const { t } = post.shift()!, o = line.next; o.fill(0); o[S.t] = t; o[S.speed] = 3; o[S.z] = 3 * t; line.commit(now); }
        line.update(now);
        const v = (line.now[S.z] - was) / (now - before);
        was = line.now[S.z]; before = now;
        if (now > 1) { slowest = Math.min(slowest, v); fastest = Math.max(fastest, v); }
      }
    }
    expect(slowest).toBeGreaterThan(3 * 0.85); expect(fastest).toBeLessThan(3 * 1.15);
  });

  it('is the same if the page draws once before it reads what waited, and after more than half a second it eases back and never runs backward', () => {
    let slowest = 9, most = 0;
    for (const busy of [0.2, 0.4, 0.9, 1.6]) {
      const line = new Timeline(); let was = 0, before = 0, sent = 0, held = false, late = false;
      for (let now = 0; now < 7; now += 1 / 60) {
        late = false;
        if (!held && now > 3) { now += busy; held = late = true; }
        while (!late && sent / 30 + 0.05 <= now) { const o = line.next; o.fill(0); o[S.t] = sent++ / 30; o[S.speed] = 3; o[S.z] = 3 * o[S.t]; line.commit(now); }
        line.update(now);
        const v = (line.now[S.z] - was) / (now - before), far = Math.abs(line.now[S.z] - was);
        was = line.now[S.z]; before = now;
        if (now > 1 && !late) { if (busy < 0.5) slowest = Math.min(slowest, v); else expect(v).toBeGreaterThan(-1e-6); if (now < 3 || now > 4 + busy) most = Math.max(most, far); }
      }
      const behind = 7 - was / 3;
      expect(behind, `${busy} s`).toBeLessThan(0.3);
    }
    expect(slowest).toBeGreaterThan(3 * 0.85); expect(most).toBeLessThan(3 / 60 * 1.15);
  });

  it('is back in step soon after the server itself has stood still, slowing down for it and never running back', () => {
    for (const stood of [0.15, 0.3, 0.5, 0.8, 0.95]) for (const uneven of [0, 0.03]) {
      const r = rng(4), line = new Timeline(); let was = 0, older = 0, time = 0, n = 0, free = 0, starved = 0, fastest = 0;
      // Its clock loses that much for good, and then it goes on as before.
      const at = (k: number): number => k / 30 + (k > 90 ? stood : 0);
      for (let now = 0.1; now < 9; now += 1 / 60) {
        for (; (free = Math.max(free, at(n) + 0.04)) + uneven * r() <= now; n++) { const o = line.next; o.fill(0); o[S.t] = n / 30; o[S.speed] = 6; o[S.z] = n / 5; line.commit(now); }
        const before = line.starved; line.update(now);
        if (now > 1) { expect(line.time, `${stood} s`).toBeGreaterThanOrEqual(time); fastest = Math.max(fastest, (line.now[S.z] - older) * 30); }
        if (now > 3 + stood + 2) starved += line.starved - before;
        time = line.time; older = was; was = line.now[S.z];
      }
      expect(starved, `${stood} s, frames without news`).toBeLessThan(6);
      // Longer than she sails on for, and she has had to wait: then the first few steps are uneven.
      if (stood <= 0.5) expect(fastest, `${stood} s`).toBeLessThan(6 * 1.4);
    }
  });
});
