// Pictures of the choosing screen and the flag maker in every size that matters, from a game of its own:
// tools/turn.sh share node tools/screens.mjs <server port> <client port> <outdir> [name ...]
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { setTimeout as rest } from 'node:timers/promises';
const [server, client, out, ...only] = process.argv.slice(2), root = new URL('..', import.meta.url).pathname;
mkdirSync(out, { recursive: true });
const up = [spawn('node', ['server/src/main.ts'], { cwd: root, env: { ...process.env, DM_TEST: '1', PORT: server }, stdio: 'ignore' }), spawn('npx', ['vite', '--port', client, '--strictPort'], { cwd: `${root}client`, stdio: 'ignore' })];
const stop = () => up.forEach((c) => c.kill()); process.on('exit', stop); process.on('SIGTERM', () => process.exit(1));
for (let i = 0; i < 60; i++) { try { await fetch(`http://localhost:${client}/`); await fetch(`http://localhost:${server}/`); break; } catch { await rest(500); } }
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu'] });
const wants = (n) => !only.length || only.some((o) => n.startsWith(o));
async function page(query, hero, name = 'John Wick') {
  const p = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  p.on('pageerror', (e) => console.log('fault', e.message));
  await p.addInitScript((n) => { try { localStorage.setItem('dm-name', n); } catch { /* No matter. */ } }, name);
  await p.goto(`http://localhost:${client}/?test=1&seed=5&port=${server}&choose=1&${query}`);
  await p.waitForFunction(() => window.__dm?.ready(), null, { timeout: 90000 });
  await p.evaluate(() => { window.__dm.board(); window.__dm.stats.toggle(); });
  if (wants('bars')) { await rest(600); await p.locator('#vitals').screenshot({ path: `${out}/bars.png` }); }
  await p.evaluate(() => window.__dm.choose());
  await p.getByRole('button', { name: `Play as ${hero}`, exact: true }).click(); await rest(400);
  return p;
}
const shot = async (p, name, size) => { if (!wants(name)) return; await p.setViewportSize({ width: size[0], height: size[1] }); await p.bringToFront(); await rest(700); await p.screenshot({ path: `${out}/${name}.png` }); };
const SIZES = { small: [1280, 720], laptop: [1440, 900], full: [1920, 1080], narrow: [700, 900], tiny: [960, 540] };
const a = await page('ship=2', 'Ember'), code = new URL(a.url()).searchParams.get('room');
await shot(a, 'choose-1-small', SIZES.small); await shot(a, 'choose-1-full', SIZES.full);
const add = (n) => a.getByRole('button', { name: `Add ${n} to crew` }).click();
await a.setViewportSize({ width: 1280, height: 720 });
await add('Tully'); await rest(400); await shot(a, 'choose-2-laptop', SIZES.laptop);
if (wants('choose-friend') || wants('choose-3') || wants('choose-4')) {
  const b = await page(`room=${code}`, 'Tempest', 'Wilhelmina Straw'); await rest(400);
  await shot(b, 'choose-friend-laptop', SIZES.laptop); await shot(b, 'choose-friend-narrow', SIZES.narrow);
  await shot(a, 'choose-3-small', SIZES.small);
  await a.setViewportSize({ width: 1280, height: 720 }); await add('Rook'); await rest(400);
  for (const [k, s] of Object.entries(SIZES)) await shot(a, `choose-4-${k}`, s);
  await b.context().close();
}
await a.evaluate(() => window.__dm.flagMaker.show());
for (const [k, s] of Object.entries(SIZES)) await shot(a, `flag-${k}`, s);
await browser.close(); stop(); process.exit(0);
