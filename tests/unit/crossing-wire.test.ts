import { describe, expect, it } from 'vitest';
import { Wire } from './wire.ts';

describe('a raider’s man between two ships that lie apart', () => {
  it('is seen where he is, however far off, and not cut to the rail', () => {
    const w = new Wire({ seed: 4 }), a = w.join('a'); w.cheat('a', { at: [0, 0, 0], anchor: 0, foe: { far: 60, bearing: 1, heading: 0 } }); w.run(1);
    expect(a.slot).toBeGreaterThanOrEqual(0);
    const his = w.room.state.foes[0].fencers[1], seen = () => w.ears.get('a')!.state.foes[0].fencers[1];
    for (const at of [{ x: 2, y: 1.5, z: -9 }, { x: -44, y: -11, z: 61 }, { x: 69, y: 9, z: -70 }]) {
      Object.assign(his, { loose: true, over: true, ...at }); w.room.broadcastPatch();
      for (const k of ['x', 'y', 'z'] as const) expect(Math.abs(seen()[k] - at[k])).toBeLessThan(0.004);
    }
  });
});
