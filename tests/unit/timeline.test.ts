import { describe, expect, it } from 'vitest';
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
    tl.update(now, 1 / 60);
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
  it('waits after a quarter of a second with no word, and is right again soon after a long gap', () => {
    const v = voyage([[3, 5]], 8), at = (t: number) => v.drawn[Math.round(t * 60)];
    expect(at(4.9).time - at(4).time).toBeLessThan(0.01);
    expect(v.back).toBe(0);
    const d = at(6.5), w = v.truth(d.time);
    expect(Math.hypot(d.x - w.x, d.z - w.z)).toBeLessThan(0.05);
  });
});
