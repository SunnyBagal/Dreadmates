// Takes screenshots of a running dev game: node tools/shoot.mjs [shot ...]
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
const OUT = new URL('../.shots/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const ship = (from, to) => ({ ship: true, from: { x: from[0], y: from[1], z: from[2] }, to: { x: to[0], y: to[1], z: to[2] } });
const SHOTS = {
  menu: { storm: 0 },
  side: { storm: 0, sail: 1, wait: 5000, cam: ship([-24, 5, 14], [0, 5, 0]) },
  stern: { storm: 0, sail: 1, wait: 5000, cam: ship([13, 7, -30], [0, 5, 4]) },
  above: { storm: 0, sail: 1, wait: 5000, cam: ship([22, 40, -42], [0, 0, -12]) },
  deck: { storm: 0, sail: 0.8, wait: 5000, cam: ship([-1.6, 6.2, -10.4], [0.4, 3.2, 6]) },
  bow: { storm: 0, sail: 1, wait: 5000, cam: ship([1.4, 4.6, 9.8], [-0.4, 3.6, -6]) },
  cannon: { storm: 0, wait: 1500, cam: ship([0.2, 4.4, -0.6], [2.7, 2.8, 2.8]) },
  helm: { storm: 0, sail: 1, wait: 4000, station: 1 },
  crew: { storm: 0, wait: 1500, crew: 3, cam: ship([0.2, 4.1, -4.6], [0, 3.1, 0.2]) },
  storm: { storm: 1, sail: 0.7, wait: 5000, cam: ship([-27, 7, 13], [0, 5, 0]) },
  stormhelm: { storm: 1, sail: 0.7, wait: 5000, station: 1 },
  stormdeck: { storm: 1, sail: 0.7, wait: 4000, cam: ship([1.6, 6, -9.8], [-0.4, 3.4, 6]) },
  third: { storm: 0, sail: 1, wait: 4000, station: 1, third: true },
  swim: { storm: 0, wait: 2500, swim: true },
};
const want = process.argv.slice(2);
const base = process.env.URL ?? 'http://localhost:5173';
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const bad = [];
async function one(name) {
  const s = SHOTS[name];
  const pages = [];
  const open = async (q) => {
    const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 } });
    const p = await ctx.newPage();
    p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) bad.push(`${name}: ${m.text().slice(0, 600)}`); });
    p.on('pageerror', (e) => bad.push(`${name}: ${e.message}`));
    p.on('requestfailed', (r) => bad.push(`${name}: ${r.url()}`));
    await p.goto(`${base}/?test=1&dpr=1&${q}`);
    await p.waitForFunction(() => window.__dm?.ready(), null, { timeout: 25000 });
    pages.push(p);
    return p;
  };
  const p = await open(`seed=7&storm=${s.storm}`);
  const room = new URL(p.url()).searchParams.get('room');
  for (let i = 0; i < (s.crew ?? 0); i++) await open(`room=${room}`);
  if (name !== 'menu') await p.evaluate(() => { window.__dm.board(); window.__dm.stats.toggle(); });
  if (s.sail !== undefined || s.station) await p.evaluate(([sail, station]) => window.__dm.net().room.send('test', { sail, anchor: 0, trim: 0.25, speed: sail ? 7 : 0, station }), [s.sail ?? 0, s.station ?? 0]);
  if (s.swim) await p.evaluate(() => window.__dm.net().room.send('test', { swim: true }));
  if (s.third) await p.evaluate(() => { window.__dm.thirdPerson(true); window.__dm.controls.yaw = 0.35; window.__dm.controls.pitch = -0.12; });
  if (s.cam) await p.evaluate((c) => window.__dm.cam(c), s.cam);
  await p.waitForTimeout(s.wait ?? 1000);
  await p.screenshot({ path: `${OUT}${name}.png` });
  const info = await p.evaluate(() => { const d = window.__dm; return `calls ${d.stats.calls} tris ${d.stats.triangles} load ${Math.round(d.loadMs())} ms speed ${d.net().timeline.now[5].toFixed(1)} err ${d.renderer.getContext().getError()}`; });
  console.log(name, info);
  for (const q of pages) await q.context().close();
}
const list = want.length ? want : Object.keys(SHOTS);
for (let i = 0; i < list.length; i += 3) await Promise.all(list.slice(i, i + 3).map((n) => one(n).catch((e) => console.log(n, 'FAILED', e.message.slice(0, 300)))));
await browser.close();
if (bad.length) console.log([...new Set(bad)].slice(0, 12).join('\n'));
