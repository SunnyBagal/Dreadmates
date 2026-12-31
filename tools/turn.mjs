// One queue for everything heavy on this Mac, over every worktree. The worktrees take turns, by weight.
//   node tools/turn.mjs share|unit|model|alone <command>     node tools/turn.mjs status|stats
import { execFileSync, spawn } from 'node:child_process';
import { appendFileSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { loadavg } from 'node:os';
import { pathToFileURL } from 'node:url';

const DIR = process.env.DM_QUEUE ?? '/tmp/dreadmates-queue', LOCK = `${DIR}/lock`;
/** What fits at once: two browsers, or a browser and two unit runs, or three unit runs, or a voice model (about 6 GB of memory) and one unit run. `alone` takes the whole Mac. */
const ROOM = 10, WEIGHT = { share: 4, unit: 3, model: 7, alone: ROOM };
/** Minutes before a turn is taken away, so one stuck browser cannot hold up everybody. DM_LONG=<minutes> asks for more. */
const LIMIT = { share: 8, unit: 12, model: 6, alone: 8 };
/** Beside other work nothing new starts with less of the memory free than this, in hundredths: a Mac that swaps slows everybody. */
const SPARE = 12;
/** While the last minute's load is below this and this much memory is free, one unit run more may work beside a browser or a voice model. */
const QUIET = { load: 60, spare: 25 };
const nap = (ms) => new Promise((r) => setTimeout(r, ms));
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };

/** One at a time looks at the queue and changes it. A holder that died is swept away after five seconds. */
async function locked(work) {
  mkdirSync(DIR, { recursive: true });
  for (;;) {
    try { mkdirSync(LOCK); break; } catch { try { if (Date.now() - statSync(LOCK).mtimeMs > 5000) rmSync(LOCK, { recursive: true, force: true }); } catch { /* Just gone. */ } await nap(15); }
  }
  try { return work(); } finally { rmSync(LOCK, { recursive: true, force: true }); }
}
const write = (t) => { writeFileSync(`${DIR}/.${t.id}`, JSON.stringify(t)); renameSync(`${DIR}/.${t.id}`, `${DIR}/${t.id}.json`); };
const read = () => readdirSync(DIR).filter((f) => f.endsWith('.json')).sort().flatMap((f) => {
  try { const t = JSON.parse(readFileSync(`${DIR}/${f}`, 'utf8')); if (alive(t.pid)) return [t]; } catch { /* Half gone. */ }
  rmSync(`${DIR}/${f}`, { force: true }); return [];
});
/** A landing: its place is named to come before all others. */
const lands = (t) => t.id.startsWith('0');
/** Whose job it is. A thread with several worktrees (r7-world, r7-world-stage, one in its scratch folder) still counts as one. */
const whose = (t) => (t.at ? /\br\d+-(?!merge)[a-z]+/.exec(t.at)?.[0] ?? t.at : t.id);
/** Who is next: landings, then the first job of each thread, then the second of each, and so on. So one with five jobs waiting does not hold up one with a single job. */
function fair(list) {
  const seen = new Map(), rank = new Map();
  for (const t of [...list].sort((a, b) => Number(b.running) - Number(a.running) || (a.id < b.id ? -1 : 1))) { const at = whose(t), n = seen.get(at) ?? 0; seen.set(at, n + 1); rank.set(t, lands(t) ? -1 : n); }
  return [...list].sort((a, b) => rank.get(a) - rank.get(b) || (a.id < b.id ? -1 : 1));
}
/** Hundredths of the memory still free, as the Mac itself counts it, or all of it where nobody can say. */
function spare() {
  if (process.platform !== 'darwin') return 100;
  try { return Number(/(\d+)%/.exec(execFileSync('memory_pressure', ['-Q'], { encoding: 'utf8' }))?.[1] ?? 100); } catch { return 100; }
}
/** A command and all it started: a browser test leaves servers and pages behind if only its parent is told to stop. */
function family(pid) {
  try { return [...execFileSync('pgrep', ['-P', String(pid)], { encoding: 'utf8' }).trim().split('\n').filter(Boolean).flatMap((c) => family(Number(c))), pid]; } catch { return [pid]; }
}
/**
 * Who may start, in order. A unit run may use room that is too small for the browser waiting before it, for that one gets its room when the next browser ends.
 * Nobody passes one who waits for the whole Mac or for a model's share of it, or that would never end; and a landing is passed only by its own other half.
 * On a `quiet` Mac one unit run may go over the brim, but only beside a browser or a model: so it never keeps the next browser waiting for long.
 */
export function next(list, quiet = false) {
  const runs = list.filter((t) => t.running), big = runs.some((t) => t.how === 'share' || t.how === 'model');
  let left = ROOM - runs.reduce((n, t) => n + WEIGHT[t.how], 0), landing = false, extra = quiet && big && left >= 0;
  const go = [];
  for (const t of fair(list)) {
    if (t.running || (landing && !lands(t))) continue;
    if (WEIGHT[t.how] <= left) { left -= WEIGHT[t.how]; go.push(t.id); continue; }
    if (extra && t.how === 'unit') { extra = false; left -= WEIGHT.unit; go.push(t.id); continue; }
    if (t.how !== 'share') break;
    landing ||= lands(t);
  }
  return go;
}
/** Waits for a place. `slot` keeps the ports of two browser runs apart. `free` gives the place back; so does dying. */
export async function take(how, what = '') {
  // Places go by name, and a landing goes before everything else that waits: DM_FIRST=1.
  const id = `${process.env.DM_FIRST ? '0' : ''}${Date.now()}-${String(process.pid).padStart(6, '0')}`, t = { id, how, pid: process.pid, what: what.slice(0, 120), at: process.cwd(), since: Date.now(), asked: Date.now(), running: false, slot: 0 };
  await locked(() => write(t));
  for (let told = 0; ; ) {
    const ok = await locked(() => {
      const list = read();
      if (!next(list, true).includes(id)) return false;
      const free = spare();
      if (list.some((o) => o.running) && free < SPARE) return false;
      if (!next(list).includes(id) && (loadavg()[0] > QUIET.load || free < QUIET.spare)) return false;
      const used = new Set(list.filter((o) => o.running && o.how === 'share').map((o) => o.slot));
      while (how === 'share' && used.has(t.slot)) t.slot++;
      t.running = true; t.since = Date.now(); write(t); return true;
    });
    if (ok) return { slot: t.slot, free: () => {
      try { appendFileSync(`${DIR}/log.jsonl`, `${JSON.stringify({ at: t.at.split('/').pop(), how, what: t.what, waited: Math.round((t.since - t.asked) / 1000), ran: Math.round((Date.now() - t.since) / 1000), end: Date.now() })}\n`); } catch { /* Only a record. */ }
      rmSync(`${DIR}/${id}.json`, { force: true });
    } };
    if (Date.now() - told > 60_000) { told = Date.now(); console.error(`Waiting for a turn (${how}).`); }
    await nap(400);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [how, ...command] = process.argv.slice(2);
  if (how === 'status') {
    mkdirSync(DIR, { recursive: true });
    for (const t of await locked(read)) console.log(`${t.running ? 'runs ' : 'waits'} ${t.how.padEnd(5)} ${String(Math.round((Date.now() - t.since) / 1000)).padStart(5)} s  ${t.at.split('/').pop()}  ${t.what}`);
  } else if (how === 'stats') {
    // Where the last hours went (12, or as many as asked for), for each worktree and kind.
    let log = []; try { log = readFileSync(`${DIR}/log.jsonl`, 'utf8').trim().split('\n').map((l) => JSON.parse(l)); } catch { /* Nothing yet. */ }
    const sum = new Map(), from = Date.now() - Number(command[0] ?? 12) * 3600_000;
    for (const t of log) if (t.end > from) { const k = `${t.at.replace(/-[0-9a-f]{16}$/, '').padEnd(14)} ${t.how.padEnd(5)}`, s = sum.get(k) ?? { n: 0, waited: 0, ran: 0, worst: 0 }; s.n++; s.waited += t.waited; s.ran += t.ran; s.worst = Math.max(s.worst, t.waited); sum.set(k, s); }
    for (const [k, s] of [...sum].sort((a, b) => b[1].ran - a[1].ran)) console.log(`${k} ${String(s.n).padStart(4)} turns  ran ${String(Math.round(s.ran / 60)).padStart(4)} min  waited ${String(Math.round(s.waited / 60)).padStart(4)} min, ${s.worst} s at worst`);
    console.log(`Memory free: ${spare()}%`);
  } else if (!WEIGHT[how] || !command.length) { console.error('Say share, unit, model or alone, and a command: tools/turn.sh share <command>'); process.exit(2); }
  else {
    const place = await take(how, command.join(' '));
    // Inside a turn, `vitest` must not queue again behind its own parent.
    const run = spawn(command[0], command.slice(1), { stdio: 'inherit', env: { ...process.env, DM_SLOT: String(place.slot), DM_TURN: how } });
    for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => run.kill(s));
    const most = Number(process.env.DM_LONG) || LIMIT[how];
    setTimeout(() => {
      console.error(`Stopped: ${most} minutes are up. Split the work, or ask for more with DM_LONG=<minutes>.`);
      const all = family(run.pid), tell = (s) => { for (const p of all) try { process.kill(p, s); } catch { /* Gone. */ } };
      tell('SIGTERM'); setTimeout(() => { tell('SIGKILL'); place.free(); process.exit(124); }, 5000);
    }, most * 60_000).unref();
    run.on('error', (e) => { console.error(e.message); place.free(); process.exit(127); });
    run.on('exit', (code, signal) => { place.free(); process.exit(code ?? (signal ? 1 : 0)); });
  }
}
