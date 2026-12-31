// Does the game mistake a page the browser holds to 30 pictures a second for a weak graphics chip, and blur it for nothing?
// Plays each build a while on a held page, once as a newcomer and once as somebody whose picture was blurred on an earlier visit.
// Needs `node tools/builds.mjs 5505 before=<dir> after=<dir>` and a server: PORT=<port> node tools/held.mjs [seconds] [names]
import { chromium } from '@playwright/test';
const PORT = process.env.PORT, secs = Number(process.argv[2] ?? 16), names = (process.argv[3] ?? 'before,after').split(',');
if (!PORT) { console.error('Say which server: PORT=<port> node tools/held.mjs'); process.exit(1); }
const rows = [];
for (const name of names) for (const kept of ['', '20']) {
  const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
  const p = await (await b.newContext({ viewport: { width: 1600, height: 900 } })).newPage(), faults = [];
  p.on('pageerror', (e) => faults.push(e.message));
  await p.addInitScript((kept) => {
    if (kept) localStorage.setItem('dm-pace', kept);
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (f) => raf(() => raf(f));
  }, kept);
  await p.goto(`http://${name}.localhost:${process.env.CLIENT ?? 5505}/?test=1&seed=5&port=${PORT}`);
  await p.waitForFunction(() => window.__dm?.ready(), null, { timeout: 60000 });
  await p.evaluate(() => window.__dm.board());
  const frames = await p.evaluate((ms) => new Promise((done) => { let n = 0; const from = performance.now(), f = () => { n++; if (performance.now() - from < ms) requestAnimationFrame(f); else done(n); }; f(); }), secs * 1000);
  rows.push({ name, began: kept || 'new', 'pictures a second': +(frames / secs).toFixed(1), ...await p.evaluate(() => ({ sharp: window.__dm.pace().sharp, wide: window.__dm.renderer.domElement.width, kept: localStorage.getItem('dm-pace') })), ...(faults.length ? { faults: faults.join() } : {}) });
  await b.close();
}
console.table(rows);
