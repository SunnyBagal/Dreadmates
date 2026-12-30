// Does the game stay as it was after a long time? Four players sail, fight and go down with the ship, over and over.
// Every line is one round of that, measured after a full clearing of memory: anything that keeps growing is a leak.
// `page_MB` is the page's whole process, with the sound and music that `heap_MB` leaves out. `graphics_MB` is the browser's drawing process.
//   URL=http://localhost:<client> PORT=<server> node tools/soak.mjs [seconds: 600]
// HEADLESS=1 opens no window, so nobody can close it halfway. Memory means the same; frame times then do not wait for the screen.
import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { loadavg } from 'node:os';
import { SHIPS } from '../shared/src/index.ts';
const URL_ = process.env.URL, PORT = process.env.PORT, seconds = Number(process.argv[2] ?? 600);
if (!URL_ || !PORT) { console.error('Say which game: URL=http://localhost:<client port> PORT=<server port>'); process.exit(1); }
const args = ['--use-angle=metal', '--window-size=1920,1200', '--window-position=0,0', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding'];
const browser = await chromium.launch({ channel: 'chrome', headless: !!process.env.HEADLESS, args }), extra = await chromium.launch({ channel: 'chrome', args: args.slice(0, 1) });
const p = await (await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 })).newPage(), cdp = await p.context().newCDPSession(p), faults = new Set();
p.on('pageerror', (e) => faults.add(e.message)); p.on('console', (m) => { if (m.type() === 'error') faults.add(m.text()); });
await p.goto(`${URL_}/?test=1&dpr=1&pace=0&seed=5&port=${PORT}`);
await p.waitForFunction(() => window.__dm?.ready(), null, { timeout: 60000 });
const room = new URL(p.url()).searchParams.get('room');
await Promise.all([0, 1, 2].map(async (n) => { const q = await (await extra.newContext({ viewport: { width: 64, height: 64 } })).newPage(); await q.goto(`${URL_}/?test=1&dpr=1&room=${room}&port=${PORT}`); await q.waitForFunction(() => window.__dm?.ready(), null, { timeout: 60000 }); await q.evaluate((n) => { const d = window.__dm; d.board(); d.renderer.render = () => {}; setInterval(() => d.net().room.send('test', { station: 10 + n }), 5000); d.controls.yaw = n % 2 ? -1.57 : 1.57; window.dispatchEvent(new MouseEvent('mousedown', { button: 0 })); }, n); }));
await p.evaluate(() => window.__dm.board());
// A real key, so that the sound plays as it does for a player.
await p.keyboard.press('Shift');
const whole = await browser.newBrowserCDPSession(), size = async (type) => { const ids = (await whole.send('SystemInfo.getProcessInfo')).processInfo.filter((q) => q.type === type).map((q) => q.id); return ids.length ? Math.round(execFileSync('ps', ['-o', 'rss=', '-p', ids.join()]).toString().trim().split(/\s+/).reduce((n, k) => n + Number(k), 0) / 1024) : 0; };
await cdp.send('HeapProfiler.enable'); await cdp.send('Performance.enable');
const rows = [], began = Date.now(), deck = [1, SHIPS[0].deck, 2], send = (m) => p.evaluate((m) => window.__dm.net().room.send('test', m), m), wait = (ms) => p.waitForTimeout(ms);
do {
  await send({ at: [0, 0, 0], sail: 1, anchor: 0, speed: 8, pace: 1, flood: 0, hour: [12, 18, 23][rows.length % 3], storm: rows.length % 2, place: deck });
  await p.evaluate(() => window.__dm.stats.reset());
  await wait(3000);
  await send({ foe: { far: 38, bearing: 1.5, heading: 0 }, flood: 0.3, breach: 3 }); await wait(7000);
  await send({ mine: true }); await wait(5000);
  const t = await p.evaluate(() => window.__dm.stats.summary());
  await send({ flood: 0.98 }); await wait(8000);
  await cdp.send('HeapProfiler.collectGarbage');
  const m = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((x) => [x.name, x.value]));
  rows.push({ second: Math.round((Date.now() - began) / 1000), heap_MB: +(m.JSHeapUsedSize / 1e6).toFixed(1), page_MB: await size('renderer'), graphics_MB: await size('GPU'), ...(await p.evaluate(() => { const i = window.__dm.renderer.info; return { shapes: i.memory.geometries, textures: i.memory.textures, shaders: i.programs.length }; })), page_parts: m.Nodes, listeners: m.JSEventListeners, p95_ms: +t.p95.toFixed(1), p99_ms: +t.p99.toFixed(1), worst_ms: +t.max.toFixed(1), load: Math.round(loadavg()[0]) });
  console.log(JSON.stringify(rows.at(-1))); // As it goes, so a run cut short still tells something.
} while (Date.now() - began < seconds * 1000);
console.table(rows); console.log('Sound was', await p.evaluate(() => window.__dm.audio.ctx?.state)); if (faults.size) console.log('The page complained:', [...faults]);
await browser.close(); await extra.close();
