// Pictures of the mates at work, one after another: URL=http://localhost:<client port> PORT=<server port> node tools/mates/look.mjs [wheel|holed|dig|raid|fight|board|lair ...]
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { HOARD_AT, LAIR, SHIPS, TREASURE, berthOf, digSite, groundHeight } from '../../shared/src/index.ts';
const OUT = process.env.OUT ?? new URL('../../.shots/', import.meta.url).pathname, base = process.env.URL, port = process.env.PORT;
if (!base || !port) { console.error('Say which game to picture: URL=... PORT=...'); process.exit(1); }
mkdirSync(OUT, { recursive: true });
const beam = SHIPS[0].beam, berth = (i) => { const b = berthOf(i, beam); return [b.x, b.z, 0]; }, spot = digSite(0), v = (x, y, z) => ({ x, y, z });
const SCENES = {
  wheel: { at: [0, 0, 0], every: 700, shots: 2, wheel: true },
  holed: { at: [0, 0, 0], test: { breach: 4, flood: 0.35, anchor: 0, sail: 0.6, speed: 5 }, cam: { ship: true, from: v(0.1, 1.05, 2.4), to: v(-0.1, 0.2, -3) }, every: 2500, shots: 8 },
  deck: { at: [0, 0, 0], test: { breach: 4, flood: 0.35, anchor: 0, sail: 0.6, speed: 5 }, cam: { ship: true, from: v(-1, 5, -8.4), to: v(0.1, 1.6, 2.5) }, every: 2500, shots: 8 },
  dig: { at: berth(TREASURE), land: [spot.x + 3, spot.z], site: 0, order: 4, cam: { ship: false, from: v(spot.x + 7, groundHeight(spot.x, spot.z) + 3.4, spot.z + 6), to: v(spot.x, groundHeight(spot.x, spot.z) + 0.7, spot.z) }, every: 2500, shots: 10, wait: 6000 },
  raid: { at: [0, 0, 0], test: { anchor: 0, sail: 1, speed: 6, holdFire: false, foe: { far: 100, bearing: 1.2, heading: 0 } }, cam: { ship: true, from: v(-3, 7, -13), to: v(0.4, 1.8, 4) }, every: 4000, shots: 8 },
  fight: { at: [0, 0, 0], test: { anchor: 0, sail: 1, speed: 6, foe: { far: 75, bearing: 1.2, heading: 0 } }, every: 900, shots: 2, wheel: true, lean: [-40, 95] },
  board: { at: [0, 0, 0], test: { anchor: 0, sail: 1, speed: 6, foe: { far: 60, bearing: 1.2, heading: 0 } }, order: 6, cam: { ship: true, from: v(-9, 9, -15), to: v(1, 1.5, 1) }, wait: 6000, every: 3500, shots: 9 },
  lair: { at: berth(LAIR), land: [HOARD_AT.x - 12, HOARD_AT.z], order: 6, cam: { ship: false, from: v(HOARD_AT.x - 26, groundHeight(HOARD_AT.x - 26, HOARD_AT.z) + 6, HOARD_AT.z - 8), to: v(HOARD_AT.x - 4, groundHeight(HOARD_AT.x, HOARD_AT.z) + 1, HOARD_AT.z) }, every: 2500, shots: 9, wait: 7000 },
};
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const one = async (name) => {
  const s = SCENES[name], ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } }), p = await ctx.newPage();
  p.on('pageerror', (e) => console.log(name, 'ERROR', e.message)); p.on('console', (m) => { if (m.type() === 'error') console.log(name, m.text().slice(0, 300)); });
  await p.goto(`${base}/?test=1&dpr=1&port=${port}&seed=7&storm=0&hour=11&mates=1`);
  await p.waitForFunction(() => window.__dm?.ready(), null, { timeout: 25000 });
  await p.evaluate(([at, test, land, site]) => { const n = window.__dm.net().room; n.send('team', [1, 2, 4]); n.send('test', { at, ...test, ...(site === undefined ? {} : { site }) }); if (land) n.send('test', { land }); window.__dm.board(); }, [s.at, s.test ?? {}, s.land, s.site]);
  await p.waitForTimeout(600);
  if (s.order) await p.evaluate((order) => window.__dm.net().room.send('crew', { order, who: -1 }), s.order);
  if (s.cam) await p.evaluate((c) => window.__dm.cam(c), s.cam);
  if (s.wheel) { await p.keyboard.down('g'); await p.waitForTimeout(400); if (s.lean) { await p.evaluate((l) => window.__dm.controls.lean?.(...l), s.lean); await p.waitForTimeout(150); } }
  if (s.wait) await p.waitForTimeout(s.wait);
  for (let i = 0; i < s.shots; i++) {
    await p.screenshot({ path: `${OUT}mates-${name}-${i}.png` });
    if (s.wheel) { if (!s.lean) await p.keyboard.press('Digit1'); await p.keyboard.up('g'); }
    await p.waitForTimeout(s.every);
  }
  console.log(name, 'done'); await ctx.close();
};
const want = process.argv.slice(2);
await Promise.all((want.length ? want : Object.keys(SCENES)).map((n) => one(n).catch((e) => console.log(n, 'FAILED', e.message.slice(0, 300)))));
await browser.close();
