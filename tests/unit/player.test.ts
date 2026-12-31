import { readdirSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TUNE, TUNES, partOf, type TuneDef } from '@dreadmates/shared';
import { LEAD } from '../../client/src/music/band.ts';
import { Player } from '../../client/src/music/player.ts';

/** Just enough of a sound card to see what the player sets going, when, and from where. */
interface Laid { sung: boolean; at: number; from: number }
let given: Float32Array[] = [], laid: Laid[] = [], orders: { part: number }[] = [], n = 0;
const param = () => ({ value: 0, setTargetAtTime() {}, cancelScheduledValues() {}, cancelAndHoldAtTime() {}, setValueAtTime() {}, linearRampToValueAtTime() {} });
const node = () => ({ gain: param(), connect(x: unknown) { return x; }, disconnect() {} });
class Card {
  currentTime = 100; state = 'running';
  createGain = node;
  createBuffer = () => ({ sung: false, copyToChannel() {} });
  decodeAudioData = async () => ({ sung: true });
  createBufferSource() { const s = { buffer: { sung: false }, playbackRate: param(), connect: (x: unknown) => x, stop() {}, start(at: number, from: number) { laid.push({ sung: s.buffer.sung, at, from }); } }; return s; }
}
class Bench { onmessage: ((e: unknown) => void) | undefined; postMessage(o: { id: number; part: number }) { orders.push(o); const l = new Float32Array(2), r = new Float32Array(2); given.push(l, r); queueMicrotask(() => this.onmessage?.({ data: { id: o.id, layer: 0, layers: 1, l, r } })); } }
const song = TUNES[TUNE.DRUNKEN] as TuneDef, was = song.sung, long = partOf(TUNE.DRUNKEN);
/** Files come `after` seconds after they are asked for, by the sound card's clock, or never. */
let card: Card, after = 0, there = true;
async function play(seconds: number, from: number, tuneAt: number, take = 0): Promise<Player> {
  const p = new Player(card as unknown as AudioContext, node() as unknown as AudioNode), zero = card.currentTime;
  for (let i = 0; i <= seconds * 20; i++) { card.currentTime = zero + i / 20; p.update(from + i / 20, TUNE.DRUNKEN, tuneAt, take, 0); await new Promise((r) => setImmediate(r)); }
  return p;
}
beforeEach(() => {
  card = new Card(); given = []; laid = []; orders = []; after = 0; there = true; song.sung = [`a-song-${++n}`, `another-${n}`];
  vi.stubGlobal('Worker', Bench);
  vi.stubGlobal('fetch', async () => { const due = card.currentTime + after; while (card.currentTime < due) await new Promise((r) => setImmediate(r)); if (!there) throw new Error('gone'); return { ok: true, headers: new Headers({ 'content-type': 'audio/mpeg' }), arrayBuffer: async () => new ArrayBuffer(8) }; });
});
afterEach(() => { song.sung = was; vi.unstubAllGlobals(); });

describe('sung songs', () => {
  it('has a file for every part of every singing, and no others', () => {
    song.sung = was;
    const want = TUNES.flatMap((d) => (d.sung ?? []).flatMap((s) => Array.from({ length: d.parts }, (_, k) => `${s}-${k}.mp3`)));
    expect(readdirSync(new URL('../../client/public/songs', import.meta.url)).sort()).toEqual(want.sort());
  });
  it('plays the files on the beat, and the band is not heard', async () => {
    await play(long + 2, 50, 51);
    expect(laid.map((x) => x.sung)).toEqual([true, true]); // Told only a second ahead, the band gets the first part ready in case. For the rest it is not asked.
    expect(orders.map((o) => o.part)).toEqual([0]);
    expect(laid[0].at).toBeCloseTo(101 - LEAD, 3); expect(laid[1].at).toBeCloseTo(101 + long - LEAD, 3);
  });
  it('lets the band play alone when there are no files', async () => {
    there = false; const p = await play(long + 2, 50, 51);
    expect(laid.map((x) => x.sung)).toEqual([false, false]); expect(laid[0].at).toBeCloseTo(101 - LEAD, 3); expect(p.tally.sung).toBe(0);
  });
  it('lets go of what the band sent as soon as it has a copy', async () => {
    there = false; let copied = 0; card.createBuffer = () => ({ sung: false, copyToChannel(x?: Float32Array) { copied += x!.length; } });
    await play(2, 50, 51);
    expect(given.length).toBeGreaterThan(0); expect(copied).toBe(given.length * 2); expect(given.map((x) => x.length)).toEqual(given.map(() => 0));
  });
  it('lets the band begin when a file is late, and the singers come in with the next part', async () => {
    after = 4; await play(long + 2, 50, 51);
    expect(laid.map((x) => x.sung)).toEqual([false, true]); expect(laid[0].at).toBeCloseTo(101 - LEAD, 3);
  });
  it('sings the take the server named', async () => {
    const asked: string[] = [], bring = globalThis.fetch; vi.stubGlobal('fetch', (u: string) => { asked.push(u); return bring(u); });
    // Among the first two asked for: the other is the shelf being stocked, one file at a time.
    await play(1, 50, 51, 3); expect(asked.slice(0, 2)).toContain(`/songs/another-${n}-0.mp3`); expect(laid.length).toBe(1);
  });
  it('comes in at the right place in the file when joining halfway', async () => {
    await play(3, 50, 50 - long - 5);
    expect(laid[0].sung).toBe(true); expect(laid[0].from - (laid[0].at - 100)).toBeCloseTo(5 + LEAD, 3);
  });
});
