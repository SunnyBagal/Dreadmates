// The picture's clock (client/src/timeline.ts) on made-up bad lines, slow pages and a server that stands still. No browser and no network, one process.
//   node tools/server/clock.mjs [--seeds 60] [--only word] [another timeline.ts to compare ...]
// For each case, over many seeds, with one hold-up of the server where the case names one:
//   leap      the furthest the ship was ever drawn to move in one frame, beyond her speed for that frame (cm)
//   guess     seconds drawn by guesswork in the ten after the hold-up (or in any ten, without one)
//   off       how far the picture's clock still is from where it should be, five seconds after (ms)
//   for nothing   how often a minute the clock was slowed or cut although the server never stood still
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';
import { rng } from '@dreadmates/shared';

const { values: a, positionals } = parseArgs({ allowPositionals: true, options: { seeds: { type: 'string', default: '60' }, only: { type: 'string', default: '' } } });
const files = [...positionals, new URL('../../client/src/timeline.ts', import.meta.url).pathname], SPEED = 6, HOLD_AT = 8, END = 24;
const uneven = { uneven: 0.06 }, stalls = { stall: 0.25 }, slow = { frame: 0.2 }, crowded = { crowded: true };
const LINES = { 'steady 150 ms': {}, 'uneven 0-60 ms': uneven, 'line stalls 250 ms': stalls, 'frames of 200 ms': slow, 'uneven, stalls': { ...uneven, ...stalls }, 'uneven, 200 ms frames': { ...uneven, ...slow }, 'stalls, 200 ms frames': { ...stalls, ...slow }, 'slow, erratic page': crowded, 'slow page, uneven, stalls': { ...crowded, ...uneven, ...stalls }, 'stuttering server': { stutter: 0.08 }, 'stutters, slow page': { stutter: 0.08, ...crowded }, 'stutters, uneven, stalls': { stutter: 0.08, ...uneven, ...stalls }, 'losing a little, often': { stutter: 0.14, ...uneven }, 'page reads its news late': { ...crowded, choked: 0.3 }, 'line 90 ms slower at once': { slower: 0.09, ...uneven } };

function run(Timeline, S, how, held, seed) {
  const r = rng(seed), post = [], end = END + r(), stands = HOLD_AT + r();
  // The server: thirty updates a second. After standing still it makes up five steps, and the rest of that time is lost for good.
  let lost = 0, free = 0, stop = 1 + r(), trip = 1 + r(), late = 0, stood = false;
  for (let n = 0; ; n++) {
    let at = n / 30 + lost;
    if (held && !stood && at > stands) { stood = true; lost += Math.max(0, held - 5 / 60); at = n / 30 + lost; }
    // An overworked one stops for a moment about twice a second. Up to five steps of that it makes up at once; what is beyond is lost.
    if (how.stutter) { late = Math.max(0, late - 1 / 30); if (at > trip) { late = how.stutter * (0.5 + r() * 0.5); if (late > 5 / 60) { lost += late - 5 / 60; at = n / 30 + lost; late = 5 / 60; } trip = at + 0.2 + r() * 0.6; } }
    if (at > end) break;
    let there = at + late + (how.slower && at > 6 ? how.slower : 0) + 0.075 + (how.uneven ?? 0) * r();
    if (how.stall && there > stop) { there += how.stall; stop = there + 0.65; }
    // Now and then for two seconds, a page with too much to do does not even get round to its messages.
    if (how.choked && at % 5 > 3) there += how.choked;
    // A connection never delivers out of order.
    post.push({ at: (free = Math.max(free, there)), t: n / 30 });
  }
  const line = new Timeline(), o = { leap: 0, guess: 0, off: 0, fired: 0 };
  let k = 0, was = 0, slowing = false, hitch = 2 + r();
  for (let now = 0.2, dt = 0; now < end; now += dt) {
    for (; k < post.length && post[k].at <= now; k++) { const s = line.next; s.fill(0); s[S.t] = post[k].t; s[S.speed] = SPEED; s[S.z] = SPEED * post[k].t; line.commit(now); }
    const starved = line.starved, time = line.time; line.update(now);
    if (now > 3) {
      o.leap = Math.max(o.leap, Math.abs(line.now[S.z] - was) - SPEED * dt);
      if (now > stands && now < stands + 10) o.guess += (line.starved - starved) * dt;
      if ((line.slowing && !slowing) || (!line.slowing && line.time < time - 1e-6)) o.fired++;
      if (now > stands + held + 5 && now < stands + held + 6) o.off = Math.max(o.off, Math.abs(line.due - (now - lost - 0.075 - line.delay)));
    }
    slowing = !!line.slowing; was = line.now[S.z];
    dt = how.choked && now % 5 > 3 ? 0.2 + r() * 0.15 : how.crowded ? 0.03 + r() * r() * 0.3 : (1 + (r() - 0.5) * 0.2) / 60;
    if (how.frame && now > hitch) { dt = how.frame; hitch = now + 1 + r() * 2; }
  }
  return o;
}

const seeds = Number(a.seeds), cm = (x) => (x * 100).toFixed(0).padStart(5);
for (const held of [0, 0.3, 0.5, 1]) {
  console.log(held ? `\nThe server stands still for ${held} s` : 'Nothing wrong with the server');
  for (const [name, how] of Object.entries(LINES)) {
    if (!name.includes(a.only)) continue;
    const cells = [];
    for (const f of files) {
      const { S, Timeline } = await import(pathToFileURL(f).href), all = Array.from({ length: seeds }, (_, i) => run(Timeline, S, how, held, i + 1));
      const most = (k) => Math.max(...all.map((o) => o[k])), mean = (k) => all.reduce((s, o) => s + o[k], 0) / seeds;
      cells.push(`leap ${cm(most('leap'))}  guess ${mean('guess').toFixed(2)}  off ${(mean('off') * 1000).toFixed(0).padStart(4)}` + (held ? '' : `  for nothing ${(mean('fired') * 60 / (END - 3)).toFixed(2)}`));
    }
    console.log(name.padEnd(26), cells.join('  |  '));
  }
}
