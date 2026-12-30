// Tries sung files in the real game, any that cut.mjs made: node tools/shanties/try.mjs <client port> <server port> <folder of parts> <outdir>
// Two crewmates with the files, one more who joins halfway, one whose files do not come for 14 seconds and one who has none. The dev client must be running.
import { chromium } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { loadavg } from 'node:os';
import { RATE } from '../../client/src/music/synth.ts';
import { wav } from '../music.mjs';
import { aboard, apart, faults, shiftOf, tapeOf } from '../tape.mjs';
const [web, port, folder, out, only = 'pair,crew'] = process.argv.slice(2), wait = (s) => new Promise((r) => setTimeout(r, s * 1000));
mkdirSync(out, { recursive: true });
/** `how`: 'here', 'late', when nothing comes for 14 seconds,, or 'gone'. The song is marked as sung on its way to the page, so that nothing in the game need change to try it. */
const files = (how) => async (p) => {
  await p.route('**/shared/src/music.ts*', async (r) => { const a = await r.fetch(), body = (await a.text()).replace(/(name:\s*["']Drunken Sailor["'])(?![^}]*sung)/, "$1, sung: 'drunken-sailor'"); if (!body.includes("sung: 'drunken-sailor'")) faults.push('could not mark the song'); await r.fulfill({ response: a, body }); });
  await p.route('**/songs/*.mp3', async (r) => { if (how === 'gone') return r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html>' }); if (how === 'late') { p.since ??= Date.now(); await wait(Math.max(0, 14 - (Date.now() - p.since) / 1000)); } await r.fulfill({ contentType: 'audio/mpeg', body: readFileSync(`${folder}/${r.request().url().split('/').pop().split('?')[0]}`) }).catch(() => {}); });
  await p.addInitScript(() => { window.unpacked = []; const was = BaseAudioContext.prototype.decodeAudioData; BaseAudioContext.prototype.decodeAudioData = async function (b, ...a) { const t = performance.now(), size = b.byteLength, x = await was.call(this, b, ...a); window.unpacked.push([+this.currentTime.toFixed(2), Math.round(performance.now() - t), size]); return x; }; });
};
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const tell = (name, t, extra) => { const f = t.frames.slice().sort((p, q) => p - q), near = t.long.filter(([at]) => extra.some(([when, took]) => at > when - took / 1000 - 0.05 && at < when + 0.05)); console.log(`${name}: tally ${JSON.stringify(t.tally)}; p95 ${f[Math.floor(f.length * 0.95)].toFixed(1)}, p99 ${f[Math.floor(f.length * 0.99)].toFixed(1)}, worst ${f.at(-1).toFixed(1)} ms, over 20 ms ${t.long.length} of ${f.length}, of those while unpacking ${near.length}; unpacked [when, ms, bytes] ${JSON.stringify(extra)}`); };
const get = async (p) => [await tapeOf(p), await p.evaluate(() => window.unpacked)];
const level = (t, from, secs) => { const a = Math.round((from - t.at) * RATE); let s = 0, n = 0; for (let i = a; i < a + secs * RATE; i++) if (i >= 0 && i < t.l.length) { s += t.l[i] ** 2; n++; } return (10 * Math.log10(s / Math.max(1, n) + 1e-12)).toFixed(0); };
const levels = (t) => Array.from({ length: Math.floor(t.l.length / RATE / 2) }, (_, i) => level(t, t.at + i * 2, 2)).join(' ');
for (const show of only.split(',')) {
  const first = await aboard(browser, web, port, 'seed=5&hour=10', { before: files('here') }), room = await first.evaluate(() => window.__dm.net().room.roomId);
  const second = await aboard(browser, web, port, `room=${room}`, { before: files(show === 'pair' ? 'here' : 'late') });
  await first.evaluate((x) => window.__dm.net().room.send('test', x), { at: [0, 0, 0], anchor: 0, sail: 1, pace: 1, holdFire: true });
  await wait(show === 'pair' ? 26 : 16);
  const third = await aboard(browser, web, port, `room=${room}`, { before: files(show === 'pair' ? 'here' : 'gone') });
  await wait(12);
  const [[a, ua], [b, ub], [c, uc]] = [await get(first), await get(second), await get(third)];
  console.log(`\n${show}: load ${loadavg()[0].toFixed(0)}, faults: ${faults.join(' | ') || 'none'}`);
  const names = show === 'pair' ? ['first', 'second', 'joined halfway'] : ['first', 'late files', 'no files'];
  [[a, ua], [b, ub], [c, uc]].forEach(([t, u], i) => { tell(names[i], t, u); console.log(`  level each 2 s: ${levels(t)}`); writeFileSync(`${out}/${show}-${i}.wav`, wav(t.l, t.r)); });
  // Compare them three seconds at a time, each against the first.
  for (const [n, t] of [[names[1], b], [names[2], c]]) { const end = t.l.length / RATE, all = []; for (let s = 1; s + 3 < end; s += 4) if (shiftOf(a, t) + s * RATE > 0) all.push(apart(a, t, Math.round(s * RATE), 3)); console.log(`${n} against the first: ${all.join(', ')}; their shared clocks ${(t.shared - a.shared).toFixed(0)} ms apart`); }
  for (const p of [first, second, third]) await p.context().close();
}
await browser.close();
