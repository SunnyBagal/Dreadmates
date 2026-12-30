import { describe, expect, it } from 'vitest';
import { BTN, CUTTER, FRAME, STATION, holdHalfWidth } from '@dreadmates/shared';
import { TestRoom, idle } from './room.ts';

/** A room whose players' inputs arrive just as we say: any number of them in any step, or none. */
class Line extends TestRoom {
  private wait: any[] = [];
  constructor() { super(); this.room.inputs = { get: () => { const w = this.wait; return { *[Symbol.iterator]() { while (w.length) yield w.shift(); }, size: w.length }; } }; }
  /** One step, with these inputs arriving just before it. */
  tick(n: number, hand = idle()): void { for (let i = 0; i < n; i++) this.wait.push(hand); while (this.wait.length > 64) this.wait.shift(); this.room.step(1 / 60); }
  /** The server does nothing for so many seconds. */
  stand(seconds: number): void { this.lost += seconds * 1000; }
  get backlog(): number { return this.wait.length; }
}
const ashore = (): [Line, any] => { const w = new Line(); const p = w.join('a'); w.cheat('a', { at: [0, 0, 0] }); return [w, p]; };
const run = idle({ mz: 1 });

describe('hands on a bad line', () => {
  it('nobody goes faster by sending more', () => {
    const walked = (each: number): number => {
      const [w, p] = ashore(); w.cheat('a', { swim: 1 });
      for (let i = 0; i < 120; i++) w.tick(1);
      const { x, z } = p; for (let i = 0; i < 600; i++) w.tick(each, run); return Math.hypot(p.x - x, p.z - z);
    };
    const honest = walked(1);
    expect(honest).toBeGreaterThan(20);
    // A second saved up, and a clock's slack. It used to be four times as far.
    expect(walked(4) / honest).toBeLessThan(1.16);
    expect(walked(20) / honest).toBeLessThan(1.16);
  });

  it('uneven arrival loses nothing: every input is used, and soon', () => {
    const [w, p] = ashore(); w.cheat('a', { swim: 1 }); const [v, q] = ashore(); v.cheat('a', { swim: 1 });
    // The same ten seconds of input, once evenly and once in bunches of up to a quarter of a second.
    for (let i = 0; i < 600; i++) v.tick(1, run);
    let owed = 0;
    for (let i = 0; i < 600; i++) { owed++; const now = i % 15 === 14 || i === 599; w.tick(now ? owed : 0, run); if (now) owed = 0; }
    for (let i = 0; i < 12; i++) w.tick(0);
    expect(w.backlog).toBe(0);
    expect(Math.hypot(p.x - q.x, p.z - q.z)).toBeLessThan(0.01);
  });

  it('after a second of silence the rest catches up within half a second, and what is left waiting is soon used up', () => {
    const [w] = ashore();
    for (let i = 0; i < 120; i++) w.tick(1);
    for (let i = 0; i < 60; i++) w.tick(0);
    w.tick(60);
    for (let i = 0; i < 30; i++) w.tick(1);
    expect(w.backlog).toBeLessThanOrEqual(8);
    for (let i = 0; i < 660; i++) w.tick(1);
    expect(w.backlog).toBeLessThanOrEqual(1);
  });

  it('someone who goes quiet in mid-jump comes down, and one at the wheel lets it go straight and then leaves it to Bo', () => {
    const [w, p] = ashore();
    w.tick(1); w.tick(1, idle({ buttons: BTN.JUMP })); for (let i = 0; i < 8; i++) w.tick(1);
    expect(p.grounded).toBe(false);
    for (let i = 0; i < 180; i++) w.tick(0);
    expect(p.grounded).toBe(true); expect(p.y).toBeCloseTo(CUTTER.deck, 1);
    w.cheat('a', { station: STATION.HELM, anchor: 0, speed: 5 });
    for (let i = 0; i < 120; i++) w.tick(1, idle({ mx: 1, mz: 1 }));
    expect(w.room.sim.wheel).toBe(1);
    for (let i = 0; i < 120; i++) w.tick(0);
    expect(w.room.sim.wheel).toBe(0); expect(p.station).toBe(STATION.HELM);
    for (let i = 0; i < 600; i++) w.tick(0);
    expect(p.station).toBe(STATION.NONE); expect(p.frame).toBe(FRAME.SHIP);
  });
});

describe('an uneven walk', () => {
  it('looks even to the others: never more than two steps at once once a few inputs are waiting', () => {
    const [w, p] = ashore(); w.cheat('a', { swim: 1 });
    let owed = 0, most = 0, x = p.x, z = p.z;
    for (let i = 0; i < 900; i++) {
      owed++; const now = i % 5 === 4; w.tick(now ? owed : 0, run); if (now) owed = 0;
      if (i > 120) most = Math.max(most, Math.hypot(p.x - x, p.z - z));
      x = p.x; z = p.z;
    }
    expect(most).toBeLessThan(3.4 / 60 * 2.1);
  });

  it('a third of a second held up is made up at no more than twice the pace', () => {
    const [w, p] = ashore(); w.cheat('a', { swim: 1 });
    for (let i = 0; i < 120; i++) w.tick(1, run);
    let most = 0, x = p.x, z = p.z;
    for (let i = 0; i < 90; i++) { w.tick(i < 20 ? 0 : i === 20 ? 21 : 1, run); most = Math.max(most, Math.hypot(p.x - x, p.z - z)); x = p.x; z = p.z; }
    expect(most).toBeLessThan(3.4 / 60 * 2.1); expect(w.backlog).toBeLessThanOrEqual(8);
  });
});

describe('someone cut off', () => {
  it('who never comes back, or was not quite aboard yet, does not stop the server', async () => {
    const loose: unknown[] = [], hear = (e: unknown) => { loose.push(e); };
    process.on('unhandledRejection', hear);
    // In the test room that promise always fails.
    const w = new TestRoom(); w.join('a'); w.drop('a'); w.drop('stranger');
    await new Promise((r) => setTimeout(r, 20));
    process.off('unhandledRejection', hear);
    expect(loose).toEqual([]);
  });
});

it('someone who stops walking is soon quite still, so there is nothing more to send', () => {
  const w = new TestRoom(), p = w.join('a');
  w.run(1, { a: idle({ mz: 1, yaw: 0.4 }) }); w.run(2);
  expect([p.vx, p.vz]).toEqual([0, 0]);
});

describe('holding a button on a bad line', () => {
  const holdF = idle({ buttons: BTN.USE }), mend = idle({ buttons: BTN.MEND });
  /** Down in the hold, up against her side, where planks go. */
  const below = (w: Line): void => { const d = w.room.ship, y = d.hold.floor; w.cheat('a', { place: [holdHalfWidth(d, 0, y + 0.25) - 0.4, y, 0] }); };
  /** Someone left behind in the open sea, with F just pressed. */
  const adrift = (): [Line, any] => { const [w, p] = ashore(); w.cheat('a', { water: [120, -1, 0] }); for (let i = 0; i < 30; i++) w.tick(1); w.tick(1, holdF); return [w, p]; };
  it('gives up after two seconds of F, and sending more hardly hurries it', () => {
    const steps = (each: number): number => { const [w, p] = adrift(); let n = 0; while (p.frame !== FRAME.SHIP && n < 600) { w.tick(each, holdF); n++; } return n; };
    const honest = steps(1);
    expect(honest).toBeGreaterThan(110); expect(honest).toBeLessThan(130);
    expect(steps(4)).toBeGreaterThan(honest * 0.8);
  });
  it('a line that dies with F held gives nobody up', () => {
    const [w, p] = adrift();
    for (let i = 0; i < 30; i++) w.tick(1, holdF);
    for (let i = 0; i < 420; i++) w.tick(0);
    expect(p.frame).toBe(FRAME.WATER);
    for (let i = 0; i < 5; i++) w.tick(1);
    expect(p.frame).toBe(FRAME.WATER);
  });
  it('planks go on no faster for sending more, and never below none', () => {
    const planked = (each: number): number => {
      const [w] = ashore(), st = w.room.state; st.hull = 0.05; st.planks = 9; below(w);
      for (let i = 0; i < 1500; i++) { w.tick(each, mend); if (st.hull > 0.5) st.hull = 0.05; }
      return 9 - st.planks + st.repair;
    };
    const honest = planked(1);
    expect(honest).toBeGreaterThan(1);
    expect(planked(4) / honest).toBeLessThan(1.16);
    const [w] = ashore(), st = w.room.state; st.hull = 0.05; st.planks = 1; below(w);
    for (let i = 0; i < 2400; i++) { w.tick(4, mend); expect(st.planks).toBeLessThanOrEqual(1); }
    expect(st.planks).toBe(0);
  });
});

it('an input with its numbers missing spoils nothing for the crew', () => {
  for (const station of [STATION.HELM, STATION.SAIL, STATION.CAPSTAN, STATION.CANNON, STATION.NONE]) for (const k of ['mx', 'mz', 'yaw', 'pitch', 'buttons', 'item', 'hands', 'aimYaw', 'aimPitch', 'seen']) {
    const w = new TestRoom(), p = w.join('a'); w.cheat('a', { station, anchor: 0.5 }); w.run(0.1);
    w.run(0.2, { a: { ...idle({ mz: 1, buttons: BTN.FIRE }), [k]: undefined } }); w.run(0.2);
    for (const v of [...Object.values(w.room.sim), p.x, p.y, p.z, p.yaw, p.pitch, p.ctl, p.ctl2]) if (typeof v === 'number') expect(Number.isFinite(v), `${k} at ${station}`).toBe(true);
  }
});

it('when the server itself stands still, everyone soon catches up, also just after coming aboard', () => {
  const [w] = ashore(); w.cheat('a', { swim: 1 });
  for (let i = 0; i < 90; i++) w.tick(1, run);
  // A second in which nothing runs, while the players' own clocks go on. The framework makes up five steps and drops the rest.
  w.stand(1); w.tick(60, run);
  for (let i = 0; i < 60; i++) w.tick(1, run);
  // It used to be 52, and 36 of them still there ten seconds on: that much later than they were made, everything they did.
  expect(w.backlog).toBeLessThan(9);
});
