// How long a cold start takes, and where the time goes. Each page gets a browser of its own with nothing cached, as a new player would.
// The Mac keeps every shader it has ever compiled, for all browsers and pages, so a second run is quick whatever we do. FRESH=1 makes
// each page's shaders new to it, which is what a player's first visit is like, or the first run after a shader has changed.
// BUSY=4 keeps that many more pages playing meanwhile, and SLOW=6 makes each page's processor six times slower.
// HZ=30 holds the page to 30 pictures a second, as a browser does to save the battery. `middle` is the middle time between two of its pictures.
// `shown` is when the title first has a picture, `open` when its button can be pressed, and `ready` when you can go on deck. A test goes
// straight on deck, so its button waits for everything. QUERY='&choose=1&check=0' is what a new player gets: a pirate to choose meanwhile.
// URL=http://localhost:5209 PORT=2609 node tools/cold.mjs [pages at once] [rounds] [one browser for all: 1]
import { chromium } from '@playwright/test';
import { loadavg } from 'node:os';
import { hold } from './hold.mjs';
const pages = Number(process.argv[2] ?? 1), rounds = Number(process.argv[3] ?? 3), shared = process.argv[4] === '1';
const HZ = Number(process.env.HZ ?? 0), URL_ = process.env.URL, PORT = process.env.PORT;
if (!PORT || !URL_) { console.error('Say which page and which server: URL=http://localhost:<port> PORT=<port> node tools/cold.mjs'); process.exit(1); }
const launch = () => chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', ...(process.env.ARGS ?? '').split(' ').filter(Boolean)] });
const STEPS = ['code', 'files', 'joined', 'ship', 'islands', 'built', 'shown', 'open', 'drawn'];
const busy = Number(process.env.BUSY ?? 0), others = await Promise.all(Array.from({ length: busy }, async () => {
  const b = await launch(), p = await b.newPage();
  await p.goto(`${URL_}/?test=1&dpr=0.5&port=${PORT}`);
  await p.waitForFunction(() => window.__dm?.ready(), null, { timeout: 120000 });
  await p.evaluate(() => window.__dm.board());
  return b;
}));
for (let r = 0; r < rounds; r++) {
  const load = loadavg()[0].toFixed(0), browsers = await Promise.all(Array.from({ length: shared ? 1 : pages }, launch));
  const all = await Promise.all(Array.from({ length: pages }, async (_, i) => {
    const ctx = await browsers[shared ? 0 : i].newContext({ viewport: { width: 960, height: 540 } }), p = await ctx.newPage(), faults = [];
    p.on('pageerror', (e) => faults.push(e.message));
    p.on('console', (m) => { if (m.type() === 'error') faults.push(m.text()); });
    // A number of its own in every shader, in a branch that is never taken but cannot be left out.
    if (process.env.FRESH) await p.addInitScript((n) => {
      const real = WebGL2RenderingContext.prototype.shaderSource;
      window.shaders = 0;
      WebGL2RenderingContext.prototype.shaderSource = function (s, text) {
        const at = text.lastIndexOf('}'), out = /gl_Position/.test(text) ? 'gl_Position.x' : /out\s+(?:highp\s+)?vec4\s+pc_fragColor/.test(text) ? 'pc_fragColor.r' : '';
        if (out && at > 0) { text = `${text.slice(0, at)}\nif (${out} == ${n}) ${out} = ${(n / 3).toFixed(4)};\n}`; window.shaders++; }
        return real.call(this, s, text);
      };
    }, 1000 + Math.random() * 1e6);
    if (HZ) await p.addInitScript(hold, HZ);
    if (process.env.SLOW) await (await ctx.newCDPSession(p)).send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.SLOW) });
    const t0 = Date.now();
    await p.goto(`${URL_}/?test=1&dpr=0.5&seed=5&port=${PORT}${process.env.QUERY ?? ''}`);
    const opened = Date.now() - t0;
    await p.waitForFunction(() => window.__dm?.ready(), null, { timeout: 120000 }).catch((e) => faults.push(e.message.split('\n')[0]));
    if (faults.length) faults.push(await p.locator('#status').textContent());
    const ready = Date.now() - t0;
    const at = await p.evaluate((steps) => Object.fromEntries(steps.map((s) => [s, Math.round(performance.getEntriesByName(`dm:${s}`)[0]?.startTime ?? -1)])), STEPS);
    const middle = HZ ? await p.evaluate(() => { const b = window.beats, d = b.slice(1).map((t, i) => t - b[i]).sort((x, y) => x - y); return +d[d.length >> 1].toFixed(1); }) : 0;
    return { page: i, opened, ...at, ready, ...(HZ ? { middle } : {}), ...(process.env.FRESH ? { shaders: await p.evaluate(() => window.shaders) } : {}), ...(faults.length ? { faults } : {}) };
  }));
  console.log(`round ${r + 1}, ${pages} at once, load ${load} to ${loadavg()[0].toFixed(0)}`);
  console.table(all);
  await Promise.all(browsers.map((b) => b.close()));
}
await Promise.all(others.map((b) => b.close()));
