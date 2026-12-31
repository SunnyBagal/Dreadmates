// One queue for everything heavy on this Mac, over every worktree. First come, first served, by weight.
//   node tools/turn.mjs share|unit|alone <command>     node tools/turn.mjs status
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const DIR = process.env.DM_QUEUE ?? '/tmp/dreadmates-queue', LOCK = `${DIR}/lock`;
/** What fits at once: two browsers, or a browser and two unit runs, or three unit runs. `alone` takes the whole Mac. */
const ROOM = 10, WEIGHT = { share: 4, unit: 3, alone: ROOM };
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
/**
 * Who may start, in order. A unit run may use room that is too small for the browser waiting before it, for that one gets its room when the next browser ends.
 * Nobody passes one who waits for the whole Mac, or that would never end; and a landing is passed only by its own other half.
 */
export function next(list) {
  let left = ROOM - list.reduce((n, t) => n + (t.running ? WEIGHT[t.how] : 0), 0), landing = false;
  const go = [];
  for (const t of list) {
    if (t.running || (landing && !lands(t))) continue;
    if (WEIGHT[t.how] <= left) { left -= WEIGHT[t.how]; go.push(t.id); continue; }
    if (t.how !== 'share') break;
    landing ||= lands(t);
  }
  return go;
}
/** Waits for a place. `slot` keeps the ports of two browser runs apart. `free` gives the place back; so does dying. */
export async function take(how, what = '') {
  // Places go by name, and a landing goes before everything else that waits: DM_FIRST=1.
  const id = `${process.env.DM_FIRST ? '0' : ''}${Date.now()}-${String(process.pid).padStart(6, '0')}`, t = { id, how, pid: process.pid, what: what.slice(0, 120), at: process.cwd(), since: Date.now(), running: false, slot: 0 };
  await locked(() => write(t));
  for (let told = 0; ; ) {
    const ok = await locked(() => {
      const list = read();
      if (!next(list).includes(id)) return false;
      const used = new Set(list.filter((o) => o.running && o.how === 'share').map((o) => o.slot));
      while (how === 'share' && used.has(t.slot)) t.slot++;
      t.running = true; t.since = Date.now(); write(t); return true;
    });
    if (ok) return { slot: t.slot, free: () => rmSync(`${DIR}/${id}.json`, { force: true }) };
    if (Date.now() - told > 60_000) { told = Date.now(); console.error(`Waiting for a turn (${how}).`); }
    await nap(400);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [how, ...command] = process.argv.slice(2);
  if (how === 'status') {
    mkdirSync(DIR, { recursive: true });
    for (const t of await locked(read)) console.log(`${t.running ? 'runs ' : 'waits'} ${t.how.padEnd(5)} ${String(Math.round((Date.now() - t.since) / 1000)).padStart(5)} s  ${t.at.split('/').pop()}  ${t.what}`);
  } else if (!WEIGHT[how] || !command.length) { console.error('Say share, unit or alone, and a command: tools/turn.sh share <command>'); process.exit(2); }
  else {
    const place = await take(how, command.join(' '));
    // Inside a turn, `vitest` must not queue again behind its own parent.
    const run = spawn(command[0], command.slice(1), { stdio: 'inherit', env: { ...process.env, DM_SLOT: String(place.slot), DM_TURN: how } });
    for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => run.kill(s));
    run.on('error', (e) => { console.error(e.message); place.free(); process.exit(127); });
    run.on('exit', (code, signal) => { place.free(); process.exit(code ?? (signal ? 1 : 0)); });
  }
}
