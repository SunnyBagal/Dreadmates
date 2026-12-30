import { describe, expect, it } from 'vitest';
import { S, Timeline } from '../../client/src/timeline.ts';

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
    line.update(now, 1 / 60);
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
      line.update(now, 1 / 120);
      if (now > 0.5) expect([10, 300]).toContain(Math.round(line.now[S.x]));
    }
  });
});
