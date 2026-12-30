import { describe, expect, it } from 'vitest';
import { joinFor } from '../../client/src/join.ts';

const ship = (id: string | null) => ({ id, left: 0, async leave() { this.left++; } });
const no = (code?: number) => Object.assign(new Error('no'), { code });
const at = async () => {};

describe('joining over a bad line', () => {
  it('keeps trying the same voyage until the server answers, and says so', async () => {
    const asked: (string | null)[] = [], said: string[] = [];
    const { net, fresh } = await joinFor('mates', async (id) => { asked.push(id); if (asked.length < 6) throw no(asked.length % 2 ? undefined : 1006); return ship(id); }, (w) => said.push(w), at);
    expect(asked).toEqual(Array(6).fill('mates'));
    expect(fresh).toBe(false); expect(net.id).toBe('mates');
    expect(said[0]).toBe('Could not reach the ship. Trying again in 1…');
    expect(said[1]).toBe('Calling the ship again (try 2)…');
    expect(said.at(-1)).toBe('Calling the ship again (try 6)…');
  });
  it('gives a fresh ship only when the server says that voyage is over or full', async () => {
    const asked: (string | null)[] = [];
    const { net, fresh } = await joinFor('gone', async (id) => { asked.push(id); if (id) throw no(522); return ship(id); }, () => {}, at);
    expect(asked).toEqual(['gone', null]); expect(fresh).toBe(true); expect(net.id).toBe(null);
  });
  it('gives up on a try that never answers, and steps off if it gets through later', async () => {
    const slow = ship('mates'); let through = (_: typeof slow) => {}, n = 0;
    const { net } = await joinFor('mates', (id) => (n++ ? Promise.resolve(ship(id)) : new Promise<ReturnType<typeof ship>>((r) => { through = r; })), () => {}, at, 0.02);
    expect(net).not.toBe(slow);
    through(slow); await new Promise((r) => setTimeout(r, 5));
    expect(slow.left).toBe(1); expect(net.left).toBe(0);
  });
});
