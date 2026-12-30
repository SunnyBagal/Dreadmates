// What our own code does while the game starts, longest first. Best against a build with readable names:
// pnpm --filter @dreadmates/client exec vite build --minify false
// URL=http://localhost:<client> PORT=<server> node tools/start.mjs [cpuSlowdown]
import { chromium } from '@playwright/test';
import { loadavg } from 'node:os';
const URL_ = process.env.URL, PORT = process.env.PORT, slow = Number(process.argv[2] ?? 1);
if (!PORT || !URL_) { console.error('Say which page and which server: URL=http://localhost:<port> PORT=<port> node tools/start.mjs'); process.exit(1); }
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await browser.newPage({ viewport: { width: 960, height: 540 } }), cdp = await p.context().newCDPSession(p);
if (slow > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: slow });
await p.addInitScript(() => { window.stalls = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.stalls.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ entryTypes: ['longtask'] }); });
await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 250 }); await cdp.send('Profiler.start');
await p.goto(`${URL_}/?test=1&dpr=0.5&seed=5&port=${PORT}${process.env.QUERY ?? ''}`);
await p.waitForFunction(() => window.__dm?.ready(), null, { timeout: 60000 });
const { profile } = await cdp.send('Profiler.stop');
const steps = await p.evaluate(() => ({ stalls: window.stalls, at: Object.fromEntries(performance.getEntriesByType('mark').filter((m) => m.name.startsWith('dm:')).map((m) => [m.name.slice(3), Math.round(m.startTime)])) }));
const by = new Map(profile.nodes.map((n) => [n.id, n])), up = new Map(); for (const n of profile.nodes) for (const c of n.children ?? []) up.set(c, n.id);
const self = {}, total = {}, name = (n) => `${n.callFrame.functionName || '(anonymous)'}:${n.callFrame.lineNumber}`;
profile.samples.forEach((id, i) => {
  const ms = profile.timeDeltas[i] / 1000, met = new Set(); self[name(by.get(id))] = (self[name(by.get(id))] ?? 0) + ms;
  for (let k = id; k !== undefined; k = up.get(k)) { const s = name(by.get(k)); if (!met.has(s)) { met.add(s); total[s] = (total[s] ?? 0) + ms; } }
});
const top = (o, n) => Object.entries(o).filter(([k]) => !/^\((root|idle|program)/.test(k)).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${v.toFixed(0).padStart(5)} ms  ${k}`).join('\n');
console.log(`load ${loadavg()[0].toFixed(0)}, ${slow}x slower\nsteps ${JSON.stringify(steps.at)}\nstalls (start, length) ${JSON.stringify(steps.stalls)}\n\nWith all they call:\n${top(total, 45)}\n\nBy themselves:\n${top(self, 25)}`);
await browser.close();
