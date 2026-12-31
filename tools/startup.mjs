// What our own script does before the game opens, by function: where a slow computer spends the wait. Longest first.
//   URL=http://localhost:<client> PORT=<server> node tools/startup.mjs     SLOW=4 for a slower processor, UP=name to see who calls it
// Build with readable names first: pnpm --filter @dreadmates/client exec vite build --minify false --outDir <new folder>
import { chromium } from '@playwright/test';
const { URL: URL_, PORT, UP } = process.env;
if (!URL_ || !PORT) { console.error('Say which game: URL=http://localhost:<client port> PORT=<server port>'); process.exit(1); }
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await browser.newPage({ viewport: { width: 960, height: 540 } }), cdp = await p.context().newCDPSession(p);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.SLOW ?? 1) });
await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 250 }); await cdp.send('Profiler.start');
await p.goto(`${URL_}/?test=1&dpr=0.5&seed=5&port=${PORT}`);
await p.waitForFunction(() => window.__dm?.ready(), null, { timeout: 120000 });
const { profile } = await cdp.send('Profiler.stop');
const by = new Map(profile.nodes.map((n) => [n.id, n])), up = new Map(), self = {}, total = {}, callers = {};
for (const n of profile.nodes) for (const c of n.children ?? []) up.set(c, n.id);
const name = (f) => `${f.functionName || '(anonymous)'}:${f.lineNumber}`;
let all = 0;
profile.samples.forEach((id, i) => { const ms = profile.timeDeltas[i] / 1000, met = new Set(), f = by.get(id).callFrame; if (/^\((root|idle|program)/.test(f.functionName)) return; all += ms; self[name(f)] = (self[name(f)] ?? 0) + ms;
  if (UP && f.functionName === UP) { const o = by.get(up.get(id)).callFrame; callers[name(o)] = (callers[name(o)] ?? 0) + ms; }
  for (let k = id; k !== undefined; k = up.get(k)) { const q = name(by.get(k).callFrame); if (!met.has(q)) { met.add(q); total[q] = (total[q] ?? 0) + ms; } } });
const list = (o, n) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${v.toFixed(0).padStart(6)} ms  ${k}`).join('\n');
console.log(`script before play: ${all.toFixed(0)} ms\n-- by themselves\n${list(self, 24)}\n-- with all they call\n${list(total, 60)}${UP ? `\n-- who calls ${UP}\n${list(callers, 8)}` : ''}`);
await browser.close();
