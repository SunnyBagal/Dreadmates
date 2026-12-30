// A bad connection on demand: sits between a player and our own server on this machine and spoils the line, both ways.
import { connect, createServer } from 'node:net';

/**
 * `rtt` is the round trip added, `uneven` how much later than that a parcel may be, both in ms, and `loss` the share of parcels lost.
 * The game speaks over TCP, so nothing is ever missing: a lost parcel is sent again a while later, and all behind it waits. That is what this does.
 */
export async function badLine(to, { rtt = 0, uneven = 0, loss = 0 } = {}) {
  const how = { rtt, uneven, loss, held: false }, pairs = new Set();
  const pass = (from, out) => {
    const queue = []; let last = 0, timer;
    const flush = () => {
      clearTimeout(timer); timer = undefined;
      if (how.held) return;
      const now = performance.now();
      while (queue.length && queue[0].at <= now) { const q = queue.shift(); if (q.end) out.end(); else if (!out.destroyed) out.write(q.d); }
      if (queue.length) timer = setTimeout(flush, Math.max(1, queue[0].at - now));
    };
    const add = (q) => { const late = Math.random() < how.loss ? Math.max(200, how.rtt * 1.5) : 0; last = Math.max(last, performance.now() + how.rtt / 2 + Math.random() * how.uneven + late); queue.push({ ...q, at: last }); if (!timer) flush(); };
    from.on('data', (d) => add({ d })); from.on('end', () => add({ end: true })); from.on('error', () => out.destroy()); from.on('close', () => setTimeout(() => out.destroy(), 1000));
    return flush;
  };
  const server = createServer((a) => { const b = connect(to, '127.0.0.1'); a.setNoDelay(); b.setNoDelay(); const p = { a, b, flush: [pass(a, b), pass(b, a)] }; pairs.add(p); a.on('close', () => pairs.delete(p)); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return {
    port: server.address().port, how,
    /** Nothing gets through for a while. Then all of it does, at once. */
    hold() { how.held = true; }, release() { how.held = false; for (const p of pairs) p.flush.forEach((f) => f()); },
    /** The line is cut without a goodbye. */
    cut() { for (const p of pairs) { p.a.destroy(); p.b.destroy(); } },
    close() { server.close(); for (const p of pairs) { p.a.destroy(); p.b.destroy(); } },
  };
}
