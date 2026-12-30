// Plays each hero's ability in a real browser and pictures it: URL=... PORT=... SHOTS=<folder>/ node tools/ables.mjs [rook ember nix tully]
import { chromium } from '@playwright/test';
const base = process.env.URL, port = process.env.PORT, out = process.env.SHOTS;
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const bad = new Set();
const open = async (q) => { const c = await browser.newContext({ viewport: { width: 1280, height: 720 } }), p = await c.newPage(); p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) bad.add(m.text().slice(0, 500)); }); p.on('pageerror', (e) => bad.add(e.message + (e.stack ?? '').slice(0, 300))); await p.goto(`${base}/?test=1&dpr=1&port=${port}&${q}`); await p.waitForFunction(() => window.__dm?.ready(), null, { timeout: 40000 }); await p.evaluate(() => window.__dm.board()); return p; };
const send = (p, m) => p.evaluate((m) => window.__dm.net().room.send('test', m), m);
const me = (p) => p.evaluate(() => { const n = window.__dm.net(), s = n.self; return { x: +s.x.toFixed(2), y: +s.y.toFixed(2), z: +s.z.toFixed(2), v: +Math.hypot(s.vx, s.vy, s.vz).toFixed(1), frame: s.frame, st: s.station, cool: s.cool, knack: s.knack, hook: s.hook, corr: +n.correction.toFixed(3) }; });
const look = (p, yaw, pitch) => p.evaluate(([y, q]) => { const c = window.__dm.controls; c.yaw = y; c.pitch = q; }, [yaw, pitch]);
const shot = async (p, n) => { await p.screenshot({ path: `${out}${n}.png` }); };
const log = (...a) => console.log(...a.map((x) => typeof x === 'object' ? JSON.stringify(x) : x));
const S = {
  async rook() {
    const p = await open('seed=7&storm=0&hour=16&hero=1'); await send(p, { at: [0, 0, 0], anchor: 1 }); await p.waitForTimeout(600);
    await send(p, { place: [-1, 1.5, -1.6] }); await p.waitForTimeout(700);
    await look(p, 0.95, 1.05); await p.waitForTimeout(300); await shot(p, 'p-rook-mark');
    await p.keyboard.press('q'); for (const [n, w] of [['fly', 120], ['pull', 500], ['hang', 600]]) { await p.waitForTimeout(w); log('rook', n, await me(p)); await shot(p, `p-rook-${n}`); }
    let top = 0;
    for (let i = 0; i < 12; i++) { const m = await me(p); await p.keyboard.down('w'); await p.waitForTimeout(350); const n = await me(p); top = Math.max(top, n.v); await p.keyboard.up('w'); await p.waitForTimeout(200); if (i === 5) await p.evaluate(() => window.__dm.thirdPerson(true)); if (i === 8) await shot(p, 'p-rook-third'); }
    log('swing best speed', top, await me(p));
    await p.keyboard.press('Space'); await p.waitForTimeout(300); log('rook flung', await me(p)); await p.waitForTimeout(1500); log('rook after', await me(p)); await shot(p, 'p-rook-after');
  },
  async ember() {
    const p = await open('seed=7&storm=0&hour=16&hero=2'); await send(p, { at: [0, 0, 0], anchor: 1, foe: { far: 70, bearing: 1.57, heading: 0 }, holdFire: true }); await p.waitForTimeout(500);
    await send(p, { station: 10 }); await p.waitForTimeout(500); await look(p, 1.57, -0.05); await p.keyboard.press('q'); await p.waitForTimeout(400); log('ember', await me(p)); await shot(p, 'p-ember-ready');
    await p.evaluate(() => { window.skips = []; const n = window.__dm.net(), was = n.onBattle; n.onBattle = (t, m) => { if (t === 'skip' || t === 'hit') window.skips.push([t, m.k ?? '', +m.x.toFixed(0), +m.z.toFixed(0), +(m.t % 100).toFixed(2)]); was(t, m); }; });
    await p.mouse.move(640, 360); await p.mouse.down(); await p.waitForTimeout(60); await p.mouse.up(); for (let i = 0; i < 4; i++) { await p.waitForTimeout(280); await shot(p, `p-ember-${i}`); }
    await p.waitForTimeout(1500); log('ember', await me(p), await p.evaluate(() => window.skips));
  },
  async nix() {
    const p = await open('seed=7&storm=0&hour=16&hero=3'); const room = new URL(p.url()).searchParams.get('room');
    const b = await open(`room=${room}&hero=1`);
    await send(p, { at: [0, 0, 0], anchor: 1 }); await p.waitForTimeout(400); await send(p, { place: [1.2, 1.5, 0.1] }); await p.waitForTimeout(500);
    await look(p, 1.57, -0.1); await p.waitForTimeout(100); await p.keyboard.press('q'); await p.waitForTimeout(350); log('nix leap', await me(p)); await shot(p, 'p-nix-leap'); await p.keyboard.down('w');
    await p.waitForTimeout(900); log('nix wet', await me(p)); await shot(p, 'p-nix-burst'); await p.evaluate(() => window.__dm.thirdPerson(true)); await p.waitForTimeout(500); await shot(p, 'p-nix-third'); await p.waitForTimeout(1500); await p.keyboard.up('w'); const e = await me(p); log('nix end', e);
    const f = await p.evaluate(() => { const f = [...window.__dm.net().voyage.flows].filter((f) => f.on); return f.map((o) => [o.x, o.y, o.z]).slice(0, 3); }); log('flows', f);
    if (f[0]) { await send(b, { water: f[0] }); await b.waitForTimeout(100); await look(b, 1.57, -0.05); await b.keyboard.down('w'); await b.waitForTimeout(700); log('friend rides', await me(b)); await shot(b, 'p-nix-ride'); await b.waitForTimeout(900); log('friend rides', await me(b)); }
  },
  async tully() {
    const p = await open('seed=7&storm=0&hour=16&hero=4'); await send(p, { at: [0, 0, 0], anchor: 1, breach: 2 }); await p.waitForTimeout(400);
    await send(p, { place: [0, -0.45, 2.6] }); await look(p, Math.PI, 0); await p.waitForTimeout(600); await p.keyboard.press('q'); await p.waitForTimeout(170); await shot(p, 'p-tully-throw'); await p.waitForTimeout(500); log('tully', await me(p), 'open', await p.evaluate(() => [...window.__dm.net().holes].filter((h) => h.open).length)); await shot(p, 'p-tully-done');
  },
};
await Promise.all((process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(S)).map((n) => S[n]().catch((e) => log(n, 'FAILED', e.message.slice(0, 300)))));
await browser.close(); if (bad.size) console.log([...bad].slice(0, 8).join('\n'));
