// Four real browsers on one ship, played by random hands, against a server and a page of our own.
//   node tools/server/soak.mjs [--seconds 100] [--calm] [--page http://localhost:5312]     hold /tmp/dreadmates.lock while it runs
// Now and then somebody is thrown overboard, wounded or sunk, and set down elsewhere, which counts as being put right. --calm leaves that out.
// Reports errors in any page, whether all four stay aboard and agree with the server, how far anyone was put right, and what memory does.
import { parseArgs } from 'node:util';
import { loadavg } from 'node:os';
import { chromium } from '@playwright/test';
import { ownServer, wait } from './own.mjs';

const { values: a } = parseArgs({ options: { seconds: { type: 'string', default: '100' }, calm: { type: 'boolean', default: false }, page: { type: 'string', default: 'http://localhost:5312' } } });
const PORT = 2712;
let server; const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--js-flags=--expose-gc'] });
const faults = [], pages = [];
const open = async (n, query) => {
  const p = await (await browser.newContext({ viewport: { width: 640, height: 360 } })).newPage();
  p.on('console', (m) => { if (m.type() === 'error') faults.push(`page ${n}: ${m.text()}`); }); p.on('pageerror', (e) => faults.push(`page ${n}: ${e.message}`));
  await p.goto(`${a.page}/?test=1&dpr=0.4&port=${PORT}&${query}`); await p.waitForFunction(() => window.__dm?.ready(), null, { timeout: 60000 });
  await p.evaluate(() => {
    const dm = window.__dm; dm.board(); const net = dm.net(), s = (window.__soak = { worst: 0, moved: 0, frames: 0, lost: false }), lost = net.onLost;
    net.onLost = () => { s.lost = true; lost(); };
    // Taking the wheel, a gun or a ladder, and coming aboard, are the server's to grant, and it sets you in place. That is not a mistake put right.
    let was = '', calm = 0;
    const keep = () => { const p = net.self, now = `${p.station} ${p.frame} ${p.load}`; if (now !== was) { was = now; calm = performance.now() + 700; }
      if (performance.now() < calm) { s.moved = Math.max(s.moved, net.correction); net.correction = 0; } else s.worst = Math.max(s.worst, net.correction); s.frames++; requestAnimationFrame(keep); }; keep();
  });
  pages[n] = p; return p;
};
// The first page opens before there is any server. It must say so, keep trying, and get aboard by itself once there is one.
const early = open(0, 'seed=5&storm=0.5&ship=2'); early.catch(() => {});
await wait(6000); const told = await browser.contexts()[0].pages()[0].evaluate(() => document.getElementById('status').textContent);
faults.length = 0; const up = performance.now(); server = await ownServer(PORT);
const first = await early; console.log(`with no server the page said "${told}", and got aboard ${((performance.now() - up) / 1000).toFixed(1)} s after there was one`);
const refusals = faults.filter((t) => t.includes('ERR_CONNECTION_REFUSED')).length; if (refusals === faults.length) faults.length = 0;
const room = await first.evaluate(() => new URLSearchParams(location.search).get('room'));
await Promise.all([1, 2, 3].map((n) => open(n, `room=${room}`)));
const heap = () => Promise.all(pages.map((p) => p.evaluate(() => { window.gc?.(); return performance.memory.usedJSHeapSize / 1e6; })));
const pick = (l) => l[Math.floor(Math.random() * l.length)], KEYS = ['w', 'w', 'a', 's', 'd', ' ', 'f', 'f', 'e', 'r', 'q', '1', '2', '3'];
const SCENES = [{ at: [0, 0, 0], anchor: 0, sail: 1 }, { foe: { far: 60, bearing: 1.5, heading: 0 } }, { breach: 3 }, { flood: 0.4 }, { swim: true, over: 4 }, { hurt: 100 }, { guards: 'wake' }];
await first.evaluate(() => window.__dm.net().room.send('test', { at: [0, 0, 0], anchor: 0, sail: 1 }));
await wait(5000); const heap0 = await heap();
for (const p of pages) await p.evaluate(() => { window.__soak.worst = window.__soak.moved = 0; window.__soak.frames = 0; });
const until = performance.now() + Number(a.seconds) * 1000, began = performance.now();
await Promise.all(pages.map(async (p, n) => {
  while (performance.now() < until) {
    const k = pick(KEYS); await p.keyboard.down(k); await p.evaluate((y) => { window.__dm.controls.yaw = y; }, Math.random() * 6.28); await wait(100 + Math.random() * 900); await p.keyboard.up(k);
    if (!a.calm && Math.random() < 0.05) await p.evaluate((m) => window.__dm.net().room.send('test', m), pick(SCENES));
    if (n === 0 && Math.random() < 0.02) await p.mouse.click(300, 180);
  }
}));
const spent = (performance.now() - began) / 1000; await wait(800);
const heap1 = await heap(), said = await server.ask();
const views = await Promise.all(pages.map((p) => p.evaluate(() => { const v = window.__dm.net().voyage; return { crew: [...v.players.keys()].filter((k) => k !== 'bo').length, gold: v.gold, level: v.level, ...window.__soak }; })));
views.forEach((v, n) => console.log(`page ${n}   ${v.lost ? 'LOST THE LINE' : 'still aboard'}   crew ${v.crew}   gold ${v.gold}   put right at most ${(v.worst * 100).toFixed(1)} cm (set in place ${(v.moved * 100).toFixed(0)})   ${(v.frames / spent).toFixed(0)} frames/s   memory ${heap0[n].toFixed(0)} -> ${heap1[n].toFixed(0)} MB`));
console.log(`load ${loadavg()[0].toFixed(0)}; server faults ${said.faults}, bad numbers ${said.bad.length}`);
const kinds = [...new Set(faults)]; console.log(kinds.length ? `${faults.length} errors in the pages:\n${kinds.slice(0, 8).join('\n')}` : 'No errors in the pages');
await browser.close(); server.stop();
process.exit(kinds.length || said.faults || said.bad.length || views.some((v) => v.lost || v.crew !== 4 || v.gold !== views[0].gold) ? 1 : 0);
