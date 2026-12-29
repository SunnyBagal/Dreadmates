// Contact sheet of the held and carried models, each from three sides: node tools/models.mjs [name ...]. Needs only the client running.
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
const OUT = new URL('../.shots/', import.meta.url).pathname, base = process.env.URL ?? 'http://localhost:5173';
mkdirSync(OUT, { recursive: true });
const want = process.argv.slice(2), names = want.length ? want : ['cutlass', 'pistol', 'rifle', 'forearm', 'barrel', 'powderKeg', 'bucket', 'helmCompass'];
const VIEWS = { helmCompass: [[Math.PI, 0.25], [2.5, 0.35], [0.7, 0.2]], bucket: [[0.5, 0.2], [0.8, 0.8], [0, 0.05]] };
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 620, height: 560 } });
page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) console.log(m.text().slice(0, 400)); });
page.on('pageerror', (e) => console.log(e.message));
for (const n of names) {
  const shots = [];
  for (const [yaw, pitch] of VIEWS[n] ?? [[-1.571, 0.1], [1.0, 0.35], [-2.6, 0.5]]) {
    await page.goto(`${base}/models.html?m=${n}&yaw=${yaw}&pitch=${pitch}&full=1&heading=0.5`);
    await page.waitForFunction(() => window.bench);
    shots.push((await page.screenshot()).toString('base64'));
  }
  const box = await page.evaluate(() => window.bench.box);
  if (n === names[0]) console.log(await page.evaluate(() => window.bench.triangles));
  console.log(n, JSON.stringify(box));
  await page.setViewportSize({ width: 1860, height: 560 });
  await page.setContent(`<body style="margin:0;display:flex">${shots.map((s) => `<img src="data:image/png;base64,${s}">`).join('')}`);
  await page.screenshot({ path: `${OUT}model-${n}.png` });
  await page.setViewportSize({ width: 620, height: 560 });
}
await browser.close();
