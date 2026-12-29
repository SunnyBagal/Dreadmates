// How long a cold start takes, and where the time goes. Each page gets a browser of its own with nothing cached, as a new player would.
// URL=http://localhost:5209 PORT=2609 node tools/cold.mjs [pages at once] [rounds] [one browser for all: 1]
import { chromium } from '@playwright/test';
import { loadavg } from 'node:os';
const pages = Number(process.argv[2] ?? 1), rounds = Number(process.argv[3] ?? 3), shared = process.argv[4] === '1';
const URL_ = process.env.URL, PORT = process.env.PORT;
if (!PORT || !URL_) { console.error('Say which page and which server: URL=http://localhost:<port> PORT=<port> node tools/cold.mjs'); process.exit(1); }
const launch = () => chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', ...(process.env.ARGS ?? '').split(' ').filter(Boolean)] });
const STEPS = ['code', 'files', 'joined', 'ship', 'islands', 'built', 'compiled', 'drawn'];
for (let r = 0; r < rounds; r++) {
  const load = loadavg()[0].toFixed(0), browsers = await Promise.all(Array.from({ length: shared ? 1 : pages }, launch));
  const all = await Promise.all(Array.from({ length: pages }, async (_, i) => {
    const ctx = await browsers[shared ? 0 : i].newContext({ viewport: { width: 960, height: 540 } }), p = await ctx.newPage(), faults = [];
    p.on('pageerror', (e) => faults.push(e.message));
    p.on('console', (m) => { if (m.type() === 'error') faults.push(m.text()); });
    const t0 = Date.now();
    await p.goto(`${URL_}/?test=1&dpr=0.5&seed=5&port=${PORT}${process.env.QUERY ?? ''}`);
    const opened = Date.now() - t0;
    await p.waitForFunction(() => window.__dm?.ready(), null, { timeout: 120000 }).catch((e) => faults.push(e.message.split('\n')[0]));
    const ready = Date.now() - t0;
    const at = await p.evaluate((steps) => Object.fromEntries(steps.map((s) => [s, Math.round(performance.getEntriesByName(`dm:${s}`)[0]?.startTime ?? -1)])), STEPS);
    if (process.env.PLAY) { await p.evaluate(() => window.__dm.board()); await p.waitForTimeout(Number(process.env.PLAY) * 1000); }
    return { page: i, opened, ...at, ready, ...(faults.length ? { faults } : {}) };
  }));
  console.log(`round ${r + 1}, ${pages} at once, load ${load} to ${loadavg()[0].toFixed(0)}`);
  console.table(all);
  await Promise.all(browsers.map((b) => b.close()));
}
