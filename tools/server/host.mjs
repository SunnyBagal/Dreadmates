// The game's own server, in a process of its own on this machine, for tools/server/rough.mjs, line.mjs and rooms.mjs. Never by hand.
import { performance } from 'node:perf_hooks';
import { Server, matchMaker } from '../../server/node_modules/@colyseus/core/build/index.mjs';
import { WebSocketTransport } from '../../server/node_modules/@colyseus/ws-transport/build/index.mjs';
import { VoyageRoom } from '../../server/src/VoyageRoom.ts';
import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';

setFlagsFromString('--expose_gc'); const gc = runInNewContext('gc');
let rooms = 0, worst = 0, last = 0, gap = 0, faults = 0;
const made = [];
class Watched extends VoyageRoom {
  onCreate(o) { super.onCreate(o); rooms++; made.push(new WeakRef(this)); }
  // A lost player's place is kept two minutes. Tools that cannot wait that long say how many seconds instead.
  allowReconnection(c, s) { return super.allowReconnection(c, Math.min(s, Number(process.env.HOLD ?? 1e9))); }
  onDispose() { rooms--; return super.onDispose?.(); }
  onUncaughtException(e, where) { faults++; super.onUncaughtException?.(e, where); }
  step(dt) { const t = performance.now(); super.step(dt); worst = Math.max(worst, performance.now() - t); }
}
setInterval(() => { const t = performance.now(); if (last) gap = Math.max(gap, t - last); last = t; }, 5);
// A server that stands still for so many milliseconds every five seconds, as an overloaded machine would.
if (process.env.STAND) setInterval(() => { for (const end = performance.now() + Number(process.env.STAND); performance.now() < end;); }, 5000);
const server = new Server({ transport: new WebSocketTransport(), greet: false, gracefullyShutdown: false });
server.define('voyage', Watched);
await server.listen(Number(process.argv[2]), '127.0.0.1');
/** Every number the crew can see in every room is a real number. */
const sound = (o, at = '', bad = []) => {
  const meta = o?.constructor?.[Symbol.metadata];
  if (meta) for (let i = 0; meta[i]; i++) sound(o[meta[i].name], `${at}.${meta[i].name}`, bad);
  else if (typeof o?.forEach === 'function') o.forEach((v, k) => sound(v, `${at}[${k}]`, bad));
  else if (typeof o === 'number' && !Number.isFinite(o)) bad.push(at);
  return bad;
};
process.on('message', async (m) => {
  if (m === 'reset') { worst = gap = 0; process.send({ ok: 1 }); }
  if (m === 'ask') {
    // Twice, with a pause: weak references are only cleared between turns.
    for (let i = 0; i < 3; i++) { gc(); await new Promise((r) => setTimeout(r, 60)); }
    const alive = made.map((r) => r.deref()).filter(Boolean);
    process.send({ rooms, listed: (await matchMaker.query({})).length, alive: alive.length, heapMB: process.memoryUsage().heapUsed / 1e6, handles: process.getActiveResourcesInfo().reduce((n, k) => ((n[k] = (n[k] ?? 0) + 1), n), {}), worst, gap, faults, bad: alive.flatMap((r) => sound(r.state)).slice(0, 5) });
  }
  if (m === 'quit') process.exit(0);
});
process.on('disconnect', () => process.exit(0));
process.send({ port: server.transport.server.address().port });
