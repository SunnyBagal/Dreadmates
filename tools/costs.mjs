// Where each frame's time and garbage go, by function, in a few scenes. Longest first.
//   URL=http://localhost:<client> PORT=<server> node tools/costs.mjs [fight|harbour|lair|night ...]     SLOW=4 for a slower processor
// Build with readable names first: pnpm --filter @dreadmates/client exec vite build --minify false
import { chromium } from '@playwright/test';
import { loadavg } from 'node:os';
import { ISLANDS, SHIPS, berthOf } from '../shared/src/index.ts';
const URL_ = process.env.URL, PORT = process.env.PORT, slow = Number(process.env.SLOW ?? 1), FRAMES = 360;
if (!URL_ || !PORT) { console.error('Say which game: URL=http://localhost:<client port> PORT=<server port>'); process.exit(1); }
const berth = (i) => { const b = berthOf(ISLANDS[i], SHIPS[0].beam); return [b.x, b.z, b.heading]; }, land = (i) => [ISLANDS[i].x + ISLANDS[i].side * 25, ISLANDS[i].z], fight = { at: [0, 0, 0], sail: 1, anchor: 0, speed: 8, pace: 1, foe: { far: 38, bearing: 1.5, heading: 0 }, flood: 0.3 };
const SCENES = { fight: { hour: 18, storm: 1, ...fight }, harbour: { hour: 18, storm: 0, at: berth(0), anchor: 1 }, lair: { hour: 18, storm: 0, at: berth(3), anchor: 1, land: land(3), guards: 'wake' }, night: { hour: 23, storm: 1, ...fight } };
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await browser.newPage({ viewport: { width: 1920, height: 1080 } }), cdp = await p.context().newCDPSession(p);
await p.goto(`${URL_}/?test=1&dpr=1&pace=0&seed=5&port=${PORT}`);
await p.waitForFunction(() => window.__dm?.ready(), null, { timeout: 60000 });
if (slow > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: slow });
await p.evaluate(() => window.__dm.board());
await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 200 });
const name = (f) => `${f.functionName || '(anonymous)'}:${f.lineNumber}`, list = (o, n, unit) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${v.toFixed(v < 10 ? 3 : 1).padStart(8)} ${unit}  ${k}`).join('\n');
for (const s of process.argv.length > 2 ? process.argv.slice(2) : Object.keys(SCENES)) {
  await p.evaluate((m) => window.__dm.net().room.send('test', { foe: undefined, ...m }), SCENES[s]);
  await p.waitForTimeout(2500);
  const run = () => p.evaluate((n) => new Promise((done) => { let k = 0; const from = window.__dm.controls.yaw, tick = () => { window.__dm.controls.yaw = from + (k / n) * 6.283; if (++k < n) requestAnimationFrame(tick); else done(window.__dm.stats.cpu); }; requestAnimationFrame(tick); }), FRAMES);
  await cdp.send('Profiler.start');
  const cpu = await run(), { profile } = await cdp.send('Profiler.stop');
  await cdp.send('HeapProfiler.startSampling', { samplingInterval: 512, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
  await run();
  const { profile: heap } = await cdp.send('HeapProfiler.stopSampling');
  const by = new Map(profile.nodes.map((n) => [n.id, n])), up = new Map(), self = {}, total = {}, made = {};
  for (const n of profile.nodes) for (const c of n.children ?? []) up.set(c, n.id);
  profile.samples.forEach((id, i) => { const ms = profile.timeDeltas[i] / 1000 / FRAMES, met = new Set(), f = by.get(id).callFrame; if (/^\((root|idle|program)/.test(f.functionName)) return; self[name(f)] = (self[name(f)] ?? 0) + ms; for (let k = id; k !== undefined; k = up.get(k)) { const q = name(by.get(k).callFrame); if (!met.has(q)) { met.add(q); total[q] = (total[q] ?? 0) + ms; } } });
  const walk = (n) => { made[name(n.callFrame)] = (made[name(n.callFrame)] ?? 0) + n.selfSize / 1024 / FRAMES; n.children.forEach(walk); }; walk(heap.head);
  console.log(`\n=== ${s}: load ${loadavg()[0].toFixed(0)}, script ${cpu.toFixed(1)} ms a frame, garbage ${Object.values(made).reduce((a, b) => a + b, 0).toFixed(1)} KB a frame\n-- time, with all they call\n${list(total, 32, 'ms')}\n-- time, by themselves\n${list(self, 18, 'ms')}\n-- garbage\n${list(made, 22, 'KB')}`);
}
await browser.close();
