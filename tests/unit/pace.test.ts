import { describe, expect, it } from 'vitest';
import { Pace } from '../../client/src/pace.ts';

/** Runs a pretend machine for a while. `cost` gives a frame's length and our own share of it, from what the pace asks for. */
const run = (p: Pace, seconds: number, cost: (p: Pace) => [number, number]): number => {
  let t = 0, changes = 0;
  while (t < seconds * 1000) { const [raw, script] = cost(p); t += raw; if (p.frame(raw, script)) changes++; }
  return changes;
};
/** A 60 Hz screen: a frame that is not ready in time waits for the next beat. */
const beat = (ms: number): number => Math.max(1, Math.ceil(ms / 16.67)) * 16.67;

describe('keeping pace on a weak machine', () => {
  it('leaves a fast machine alone', () => {
    const p = new Pace();
    expect(run(p, 60, () => [16.67, 4])).toBe(0);
    expect(p.sharp).toBe(1);
  });
  it('is not fooled by a hitch or a hidden tab', () => {
    const p = new Pace();
    let n = 0;
    expect(run(p, 60, () => (++n % 200 === 0 ? [90, 5] : n % 500 === 0 ? [4000, 5] : [16.67, 5]))).toBe(0);
  });
  it('gives up sharpness when the picture is the brake, until it runs smoothly', () => {
    const p = new Pace();
    run(p, 30, (q) => [beat(26 * q.sharp ** 2), 4]);
    expect(beat(26 * p.sharp ** 2)).toBeCloseTo(16.67);
    expect(p.shadows).toBe(1);
  });
  it('takes a machine that is far off there at once, and not further than it needs', () => {
    const p = new Pace(), cost = (q: Pace): [number, number] => [beat(48 * q.sharp ** 2), 4];
    run(p, 5, cost);
    expect(beat(48 * p.sharp ** 2)).toBeLessThan(34);
    expect(p.sharp).toBeGreaterThanOrEqual(0.6);
  });
  it('begins where it ended last time, and takes no nonsense', () => {
    const p = new Pace();
    run(p, 30, (q) => [beat(26 * q.sharp ** 2), 4]);
    expect(new Pace(p.kept).sharp).toBe(p.sharp);
    for (const odd of ['', '9', '73', 'xx', '000']) expect(new Pace(odd).sharp).toBe(1);
  });
  /** A machine whose chip takes `ms` at full sharpness, on a page that shows a picture every `hold` ms at best. */
  const weighed = (p: Pace, seconds: number, ms: number, hold: number): number => {
    let changes = 0;
    for (let t = 0; t < seconds * 1000;) {
      const chip = ms * p.sharp ** 2 + 1, raw = Math.max(hold, beat(chip));
      t += raw;
      if (p.frame(raw, 4, p.asks ? chip : undefined)) changes++;
    }
    return changes;
  };
  it('keeps the picture sharp on a page that is only held to 30 a second', () => {
    const p = new Pace();
    expect(weighed(p, 120, 5, 33.33)).toBe(0);
    expect(p.sharp).toBe(1);
  });
  it('gives sharpness back that was lost while the page was held', () => {
    const p = new Pace('40');
    weighed(p, 90, 5, 33.33);
    expect(p.kept).toBe('00');
  });
  it('still eases off for a weak chip, held or not', () => {
    for (const hold of [16.67, 33.33]) for (const ms of [26, 48]) {
      const p = new Pace();
      weighed(p, 30, ms, hold);
      expect(p.sharp, `${ms} ms, held to ${hold}`).toBeLessThan(1);
    }
  });
  it('comes to the aid of a machine with no graphics chip, whose every frame is as long as a stall', () => {
    for (const ms of [260, 333, 700]) {
      const p = new Pace();
      run(p, 15, () => [ms, 6]);
      expect(p.sharp, `${ms} ms a frame`).toBe(0.5);
    }
    // Now on one side of a quarter second, now on the other.
    const p = new Pace(); let n = 0;
    run(p, 15, () => [++n % 2 ? 230 : 280, 6]);
    expect(p.sharp).toBe(0.5);
  });
  it('still lets a stall or two pass, and a tab hidden again and again', () => {
    const p = new Pace(); let n = 0;
    expect(run(p, 60, () => [++n % 60 < 2 ? 400 : 16.67, 5])).toBe(0);
    for (let i = 0; i < 20; i++) expect(p.frame(5000, 5)).toBe(false);
    expect(p.sharp).toBe(1);
  });
  it('asks for no timing while frames are short', () => {
    const p = new Pace();
    let asked = 0;
    run(p, 60, (q) => { if (q.asks) asked++; return [16.67, 4]; });
    expect(asked).toBe(0);
  });
  it('draws shadows less often when our own code is the brake', () => {
    const p = new Pace();
    run(p, 30, (q) => { const s = 15 + 6 / q.shadows; return [beat(s), s]; });
    expect(p.shadows).toBeGreaterThan(1);
    expect(p.sharp).toBe(1);
  });
  it('gives it back when there is time, and stops trying what never lasts', () => {
    const p = new Pace();
    run(p, 20, () => [40, 5]);
    expect(p.sharp).toBeLessThan(1);
    run(p, 120, () => [16.67, 5]);
    expect(p.sharp).toBe(1);
    // On the very edge: a step up is always one too many. Ten minutes of it should not mean endless flicker.
    const q = new Pace();
    expect(run(q, 600, (o) => [beat(18 * o.sharp ** 2), 4])).toBeLessThan(14);
  });
});
