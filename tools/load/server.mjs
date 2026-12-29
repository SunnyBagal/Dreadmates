// The server under test, in a process of its own. Started by tools/load.mjs, never by hand.
// It runs the game's own VoyageRoom, untouched, with a stopwatch round each step and each state update,
// or the throwaway shared world from world.mjs with the same stopwatch.
import { performance } from 'node:perf_hooks';
// From the server's own copy, so there is only one of it in the process.
import { Server, matchMaker } from '../../server/node_modules/@colyseus/core/build/index.mjs';
import { WebSocketTransport } from '../../server/node_modules/@colyseus/ws-transport/build/index.mjs';
import { VoyageRoom } from '../../server/src/VoyageRoom.ts';
import { worldRoom } from './world.mjs';
import { Hist } from './hist.mjs';

const o = JSON.parse(process.argv[2]);
/** A step is late when it starts over 40 ms after the one before: more than one whole step went missing. */
const LATE = 40;
const step = new Hist(0.002, 50000), patch = new Hist(0.002, 50000), gap = new Hist(0.05);
let rooms = 0, broken = 0;
/** The same room, timed. */
const timed = (Base) => class extends Base {
  last = 0;
  onCreate(options) { rooms++; super.onCreate(options); }
  onDispose() { rooms--; }
  step(dt) {
    const t = performance.now();
    if (this.last) gap.add(t - this.last);
    this.last = t;
    try { super.step(dt); } catch (e) { if (!broken++) console.error(e); }
    step.add(performance.now() - t);
  }
  broadcastPatch() { const t = performance.now(), r = super.broadcastPatch(); patch.add(performance.now() - t); return r; }
};

const server = new Server({ transport: new WebSocketTransport(), greet: false, gracefullyShutdown: false });
server.define('voyage', timed(VoyageRoom));
const World = timed(worldRoom(o));
server.define('world', World);
await server.listen(o.port);
if (o.room === 'world') await matchMaker.createRoom('world', {});

/** Processor seconds this thread has really used, not counting time spent waiting for a core. */
const thread = () => { const c = process.threadCpuUsage(); return (c.user + c.system) / 1e6; };
let t0 = 0, cpu0, elu0, thread0;
process.on('message', (m) => {
  if (m === 'start') {
    step.reset(); patch.reset(); gap.reset(); broken = 0;
    World.tally.reset();
    t0 = performance.now(); cpu0 = process.cpuUsage(); thread0 = thread(); elu0 = performance.eventLoopUtilization();
  }
  if (m === 'stop') {
    const s = (performance.now() - t0) / 1000, cpu = process.cpuUsage(cpu0), mem = process.memoryUsage();
    process.send({ stats: {
      seconds: s, rooms, broken, late: gap.over(LATE), step: step.pack(), patch: patch.pack(), gap: gap.pack(),
      cpu: (cpu.user + cpu.system) / 1e6 / s, thread: (thread() - thread0) / s, busy: performance.eventLoopUtilization(elu0).utilization,
      rssMB: mem.rss / 1e6, heapMB: mem.heapUsed / 1e6, world: o.room === 'world' ? World.tally.read() : undefined,
    } });
  }
  if (m === 'quit') process.exit(0);
});
process.on('disconnect', () => process.exit(0));
process.send('ready');
