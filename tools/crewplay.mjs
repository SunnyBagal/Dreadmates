// Friends at sea together, played with real keys over lines we spoil, for whoever tests a crew. Import it from a script of your own:
//   const c = await crew([HERO.ROOK, HERO.TULLY], { line: 'far' }); await c.ps[0].keyboard.press('q'); await c.done();
// Each page has a line of its own to our own server. `far` is 150 ms, `rough` 150 ms and uneven with some loss.
// URL=http://localhost:<client> PORT=<server> OUT=<folder for pictures> node <script>
import { mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { badLine } from './server/badline.mjs';

const URL_ = process.env.URL, PORT = Number(process.env.PORT);
if (!URL_ || !PORT) { console.error('Say which page and which server: URL=http://localhost:<port> PORT=<port>'); process.exit(1); }
export const OUT = process.env.OUT ?? new URL('../.shots/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
export const LINES = { good: {}, far: { rtt: 150 }, rough: { rtt: 150, uneven: 60, loss: 0.02 } };
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let browser;
export const close = async () => { await browser?.close(); };

export async function crew(heroes, { line = 'far', seed = 5, /** 0 switches off all that Bo and the mates do unasked, for a script that needs a still ship. Players always have the whole of it. */ mates = 1, hour = 11, query = '', view = '', width = 960, height = 540, dpr = 0.5 } = {}) {
  browser ??= await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
  const ps = [], lines = [], faults = [], kinds = [line].flat(), ctxs = [];
  let room = '';
  const add = async (hero) => {
    const i = ps.length, l = await badLine(PORT, LINES[kinds[i] ?? kinds.at(-1)]), ctx = await browser.newContext({ viewport: { width, height } }), p = await ctx.newPage();
    lines.push(l); ctxs.push(ctx);
    p.on('pageerror', (e) => faults.push(`${i}: ${e.message}`)); p.on('console', (m) => { if (m.type() === 'error') faults.push(`${i}: ${m.text().slice(0, 300)}`); });
    const t = Date.now();
    await p.goto(`${URL_}/?test=1&dpr=${dpr}&seed=${seed}&storm=0&hour=${hour}&mates=${mates}&hero=${hero}&port=${l.port}${room && `&room=${room}`}${query}`);
    await p.waitForFunction(() => window.__dm?.ready(), null, { timeout: 45000 });
    p.took = Date.now() - t;
    await p.evaluate(() => {
      window.heard = [];
      const word = (id) => new MutationObserver(() => { const e = document.getElementById(id); if (e?.classList.contains('on') && e.textContent && window.heard.at(-1)?.[1] !== e.textContent) window.heard.push([id, e.textContent]); }).observe(document.getElementById(id), { attributes: true, childList: true, subtree: true });
      word('pair'); word('shout');
      window.__dm.board();
    });
    if (view === '3') await p.evaluate(() => window.__dm.thirdPerson(true));
    room ||= await p.evaluate(() => window.__dm.net().room.roomId);
    p.slot = await p.evaluate(() => window.__dm.net().slot);
    ps.push(p);
    return p;
  };
  for (const h of heroes) await add(h);
  const send = (p, m) => p.evaluate((x) => window.__dm.net().room.send('test', x), m);
  return {
    ps, lines, faults, add, send, room,
    self: (p) => p.evaluate(() => window.__dm.self()),
    look: (p, yaw, pitch = 0) => p.evaluate(([y, q]) => { const c = window.__dm.controls; c.yaw = y; c.pitch = q; }, [yaw, pitch]),
    /** Turns the head to a place on the first raider, or on our ship, in her own space, and keeps it there for so long. */
    track: (p, [x, y, z], ms = 0, what = 'enemy') => p.evaluate(([x, y, z, ms, what]) => new Promise((done) => {
      const dm = window.__dm, end = performance.now() + ms;
      const go = () => {
        const g = what === 'world' ? undefined : dm.parts()[what], eye = dm.camera.position, to = eye.clone().set(x, y, z); if (g) g.localToWorld(to);
        const dx = to.x - eye.x, dz = to.z - eye.z, f = dm.self().frame, h = f === 0 ? dm.pose.heading : f === 3000 ? dm.net().voyage.foes[0].ship?.heading ?? 0 : 0;
        dm.controls.yaw = Math.atan2(dx, dz) - h; dm.controls.pitch = Math.atan2(to.y - eye.y, Math.hypot(dx, dz));
        performance.now() < end ? requestAnimationFrame(go) : done();
      }; go();
    }), [x, y, z, ms, what]),
    works: (p) => p.evaluate(() => [...window.__dm.net().voyage.works].filter((w) => w.kind).map((w) => [w.kind, w.n])),
    heard: (p) => p.evaluate(() => window.heard.map(([, t]) => t)),
    pairs: (p) => p.evaluate(() => window.heard.filter(([k]) => k === 'pair').map(([, t]) => t)),
    foe: (p) => p.evaluate(() => { const f = window.__dm.net().voyage.foes[0]; return { is: f.is, men: f.men, hull: f.hull, x: f.ship?.x, z: f.ship?.z, flood: +(f.ship?.flood ?? 0).toFixed(2), speed: +(f.ship?.speed ?? 0).toFixed(1) }; }),
    shot: (p, name) => p.screenshot({ path: `${OUT}${name}.png` }),
    done: async () => { for (const c of ctxs) await c.close(); for (const l of lines) l.close(); },
  };
}
