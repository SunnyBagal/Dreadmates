import { describe, expect, it } from 'vitest';
import { ORDER } from '@dreadmates/shared';
import { TestRoom } from './room.ts';
import { LINES } from '../../server/src/brain/talk.ts';

/** An order the way a page sends it, and what the mates are then told. */
const send = (order: number) => {
  const r = new TestRoom({ seed: 4, mates: 1 }), a = r.join('a', { hero: 3 }), told: number[] = []; r.run(1);
  const real = r.room.brains.order.bind(r.room.brains);
  r.room.brains.order = (from: unknown, o: number, ...rest: unknown[]) => { told.push(o); real(from, o, ...rest); };
  r.room.onMessageEvents.emit('crew', { sessionId: 'a' }, { order, who: -1, yaw: 0, pitch: 0 });
  return { told, mind: r.room.brains.mindOf(r.player('bo').slot), a };
};
describe('an order from the ring, by way of the message', () => {
  it.each(Object.entries(ORDER))('%s reaches the mates as itself', (_name, id) => { expect(send(id).told).toEqual([id]); });
  it('"Carry and follow" is what he then does', () => { const { mind, a } = send(ORDER.CARRY); expect(mind.order).toBe(ORDER.CARRY); expect(mind.saving).toBe(false); expect(mind.by).toBe(a.slot); });
  it('an order that does not exist changes nothing', () => { for (const odd of [98, 1e9, -3, NaN]) expect(send(odd).mind.order).toBe(ORDER.NONE); });
});
describe('what Bo says of the keys', () => {
  it('sends nobody to T for an order from the ring, for T held stops the ship', () => {
    for (const lines of Object.values(LINES)) for (const l of lines) expect(l).not.toMatch(/hold T\b/i);
  });
});
