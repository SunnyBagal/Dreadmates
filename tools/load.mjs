// Can the server keep up? Fills it with players who have real connections and real inputs, and times both ends.
//   node tools/load.mjs --players 100                                   today's game: 25 rooms of four
//   node tools/load.mjs --players 100 --room world --mode near          the throwaway shared sea (tools/load/world.mjs)
// --seconds 30  --warm 6  --port 2608  --mode all|near|near1  --layout spread|crowd  --procs n (how many processes share the players)
// Prints one JSON object. The server, and the players in batches, each run in a process of their own.
// For numbers worth keeping: lockf -k /tmp/dreadmates.lock node tools/load.mjs ... and look at `others` and `load` in the answer.
import { fork } from 'node:child_process';
import { cpus, loadavg } from 'node:os';
import { parseArgs } from 'node:util';
import { Hist } from './load/hist.mjs';

const { values: a } = parseArgs({ options: { players: { type: 'string', default: '100' }, room: { type: 'string', default: 'voyage' }, mode: { type: 'string', default: 'all' }, layout: { type: 'string', default: 'spread' }, seconds: { type: 'string', default: '30' }, warm: { type: 'string', default: '6' }, port: { type: 'string', default: '2608' }, procs: { type: 'string' } } });
const players = Number(a.players), seconds = Number(a.seconds), port = Number(a.port), crews = Math.ceil(players / 4);
const procs = Math.min(crews, Number(a.procs ?? Math.min(7, Math.ceil(players / 20))));
const kids = [];
const wait = (s) => new Promise((r) => setTimeout(r, s * 1000));
const heard = (k, what) => new Promise((ok, no) => {
  const on = (m) => { if (what === 'ready' ? m === 'ready' : m.stats) { k.off('message', on); k.off('exit', out); ok(m.stats); } }, out = (c) => no(new Error(`A process stopped early (${c})`));
  k.on('message', on); k.on('exit', out);
});
const start = (file, o) => { const k = fork(new URL(file, import.meta.url), [JSON.stringify(o)], { env: { ...process.env, DM_TEST: '1', NODE_ENV: 'production' }, stdio: ['ignore', 'inherit', 'inherit', 'ipc'] }); kids.push(k); return k; };
const bail = () => { for (const k of kids) k.kill(); };
process.on('SIGINT', () => { bail(); process.exit(1); });
/** Processor time used on the whole Mac so far, in seconds. */
const machine = () => cpus().reduce((s, c) => s + (c.times.user + c.times.sys + c.times.nice) / 1000, 0);

try {
  const server = start('./load/server.mjs', { port, players, room: a.room, mode: a.mode, layout: a.layout });
  await heard(server, 'ready');
  const bots = [];
  for (let n = 0; n < procs; n++) bots.push(start('./load/bots.mjs', { port, room: a.room, crews: Array.from({ length: crews }, (_, i) => i).filter((i) => i % procs === n) }));
  await Promise.all(bots.map((k) => heard(k, 'ready')));
  await wait(Number(a.warm));
  const load = loadavg()[0], used = machine();
  for (const k of [server, ...bots]) k.send('start');
  await wait(seconds);
  const spent = (machine() - used) / seconds;
  const all = [server, ...bots].map((k) => { const p = heard(k, 'stats'); k.send('stop'); return p; });
  const [s, ...b] = await Promise.all(all);
  for (const k of kids) k.send('quit');

  const step = Hist.merge([s.step]), patch = Hist.merge([s.patch]), between = Hist.merge([s.gap]), gap = Hist.merge(b.map((x) => x.gap)), rtt = Hist.merge(b.map((x) => x.rtt)), size = Hist.merge(b.map((x) => x.size));
  const every = b.flatMap((x) => x.bots), mean = (f) => every.reduce((n, x) => n + f(x), 0) / every.length, r = (v, d = 1) => +v.toFixed(d), seen = {};
  for (const x of b) for (const [k, n] of Object.entries(x.seen)) seen[k] = (seen[k] ?? 0) + n;
  const ours = s.cpu + b.reduce((n, x) => n + x.cpu, 0);
  console.log(JSON.stringify({
    room: a.room, ...(a.room === 'world' ? { mode: a.mode, layout: a.layout } : {}), players: every.length, rooms: s.rooms, seconds: r(s.seconds),
    server: {
      step_ms: step.summary(3), late_steps_pct: r(s.late * 100, 2), steps_per_second: r(step.n / s.seconds / s.rooms, 2), step_gap_ms: between.summary(1),
      update_ms: patch.summary(3),
      // One thread does everything, so this is what runs out first. 100 is full. `busy` counts waiting for a core on a crowded Mac, `cpu` does not.
      thread_busy_pct: r(s.busy * 100), thread_cpu_pct: r(s.thread * 100), of_which: { steps: r(step.sum / s.seconds / 10), updates: r(patch.sum / s.seconds / 10) },
      cpu_cores: r(s.cpu, 2), rss_MB: r(s.rssMB, 0), heap_MB: r(s.heapMB, 0), faults: s.broken,
    },
    player: {
      update_gap_ms: gap.summary(1), over_70ms_pct: r(gap.over(70) * 100, 3), round_trip_ms: rtt.summary(1),
      down_KBps: r(mean((x) => x.down) / 1024, 2), down_most_KBps: r(Math.max(...every.map((x) => x.down)) / 1024, 2), up_KBps: r(mean((x) => x.up) / 1024, 2),
      update_bytes: size.summary(0), updates_KBps: r(size.sum / s.seconds / every.length / 1024, 2),
      inputs_per_second: r(mean((x) => x.inputs)), lost: b.reduce((n, x) => n + x.gone, 0),
    },
    did: { ...seen, metres_walked_each: [0, 1, 2, 3].map((k) => r(every.filter((x) => x.slot === k).reduce((n, x) => n + x.metres, 0) / crews, 0)) },
    ...(s.world ? { world: Object.fromEntries(Object.entries(s.world).map(([k, v]) => [k, r(v)])) } : {}),
    // If these are high the numbers above are about the Mac, not the server.
    check: { bot_processes: procs, bot_busy_pct_most: r(Math.max(...b.map((x) => x.busy)) * 100), bot_stalls: b.reduce((n, x) => n + x.skipped, 0), load: r(load), load_after: r(loadavg()[0]), others_cores: r(spent - ours, 1) },
  }, null, 1));
  await wait(0.3);
} catch (e) { console.error(e); process.exitCode = 1; } finally { bail(); }
