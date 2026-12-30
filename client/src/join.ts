/** The server's own answers that mean this voyage cannot be joined, however often we ask: gone, full, or its place given away. Anything else may pass. */
const REFUSED = [521, 522, 524];
/** Seconds to wait before each new try, and how long one try may take before we call it dead. */
const PAUSE = [1, 2, 3, 5], PATIENCE = 12;
export const refused = (e: unknown): boolean => REFUSED.includes((e as { code?: number } | null)?.code ?? 0);

const sleep = (s: number): Promise<void> => new Promise((r) => { setTimeout(r, s * 1000); });

/**
 * Join, and keep trying for as long as the page is open. A trip over a bad line never swaps your mates' voyage for a fresh one: only the
 * server saying that theirs is over or full does. `say` is told what we are doing, once a second.
 */
export async function joinFor<N extends { leave(): Promise<void> }>(roomId: string | null, join: (roomId: string | null) => Promise<N>, say: (what: string) => void, wait = sleep, patience = PATIENCE): Promise<{ net: N; fresh: boolean }> {
  let room = roomId;
  for (let tries = 0; ; tries++) {
    if (tries) say(`Calling the ship again (try ${tries + 1})…`);
    let late = false, timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const going = join(room);
      // One that gets through after we stopped waiting would sail as a second, idle player.
      going.then((n) => { if (late) n.leave().catch(() => {}); }, () => {});
      const net = await Promise.race([going, new Promise<never>((_, no) => { timer = setTimeout(() => { late = true; no(new Error('No answer')); }, patience * 1000); })]);
      return { net, fresh: room !== roomId };
    } catch (e) {
      if (room && refused(e)) { room = null; tries = -1; continue; }
      console.warn('Could not join:', e);
    } finally { clearTimeout(timer); }
    for (let s = PAUSE[Math.min(tries, PAUSE.length - 1)]; s > 0; s--) { say(`Could not reach the ship. Trying again in ${s}…`); await wait(1); }
  }
}
