import { play } from './pieces.ts';

/** One stretch of music to make: which tune, which playing of it, and which part. */
export interface Order { id: number; tune: number; take: number; part: number }
export interface Made { id: number; layer: number; layers: number; l: Float32Array<ArrayBuffer>; r: Float32Array<ArrayBuffer> }

const here = self as unknown as { onmessage: (e: MessageEvent<Order>) => void; postMessage(m: Made, give: Transferable[]): void };
here.onmessage = (e: MessageEvent<Order>) => {
  const { id, tune, take, part } = e.data, stems = play(tune, part, take);
  // One layer to a message, so the page never has much to copy at once.
  stems.forEach((s, layer) => { const l = s.l as Float32Array<ArrayBuffer>, r = s.r as Float32Array<ArrayBuffer>; here.postMessage({ id, layer, layers: stems.length, l, r } satisfies Made, [l.buffer, r.buffer]); });
};
