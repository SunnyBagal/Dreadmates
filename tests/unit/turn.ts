// @ts-expect-error A plain script, shared with the tools.
import { take } from '../../tools/turn.mjs';

/** Every `vitest run` waits its turn here, however it was started: see tools/turn.mjs. */
export default async function turn(): Promise<(() => void) | void> {
  if (process.env.CI || process.env.DM_TURN) return;
  const place = await take('unit', 'vitest') as { free: () => void };
  return place.free;
}
