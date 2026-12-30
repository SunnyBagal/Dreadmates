// Plays each hero's Q and ultimate in a real browser and pictures them: URL=... PORT=... SHOTS=<folder>/ node tools/ables.mjs [keg choir oak ...]
import { chromium } from '@playwright/test';
import { digSite } from '../shared/src/index.ts';
const TREASURE = digSite(0);
const base = process.env.URL, port = process.env.PORT, out = process.env.SHOTS;
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const bad = new Set();
const open = async (q) => { const c = await browser.newContext({ viewport: { width: 1280, height: 720 } }), p = await c.newPage(); p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) bad.add(m.text().slice(0, 500)); }); p.on('pageerror', (e) => bad.add(e.message + (e.stack ?? '').slice(0, 300))); await p.goto(`${base}/?test=1&dpr=1&port=${port}&${q}`); await p.waitForFunction(() => window.__dm?.ready(), null, { timeout: 40000 }); await p.evaluate(() => window.__dm.board()); return p; };
const send = (p, m) => p.evaluate((m) => window.__dm.net().room.send('test', m), m);
const me = (p) => p.evaluate(() => { const n = window.__dm.net(), s = n.self; return { x: +s.x.toFixed(2), y: +s.y.toFixed(2), z: +s.z.toFixed(2), v: +Math.hypot(s.vx, s.vy, s.vz).toFixed(1), frame: s.frame, st: s.station, cool: s.cool, knack: s.knack, hook: s.hook, corr: +n.correction.toFixed(3) }; });
const look = (p, yaw, pitch) => p.evaluate(([y, q]) => { const c = window.__dm.controls; c.yaw = y; c.pitch = q; }, [yaw, pitch]);
const shot = async (p, n) => { await p.screenshot({ path: `${out}${n}.png` }); };
const log = (...a) => console.log(...a.map((x) => typeof x === 'object' ? JSON.stringify(x) : x));
/** A camera in the ship's own space, and back to our own eyes. */
const cam = (p, from, to, ship = true) => p.evaluate((c) => window.__dm.cam(c), from && { ship, from: { x: from[0], y: from[1], z: from[2] }, to: { x: to[0], y: to[1], z: to[2] } });
const wait = (p, ms) => p.waitForTimeout(ms);
/** Out at sea with a raider lying off our left side. */
const sea = async (hero, far = 24, q = '') => { const p = await open(`seed=7&storm=0&hour=11&hero=${hero}&${q}`); await send(p, { at: [0, 0, 0], anchor: 1, holdFire: true, ...(far ? { foe: { far, bearing: 1.57, heading: 0 } } : {}) }); await wait(p, 700); return p; };
const works = (p) => p.evaluate(() => [...window.__dm.net().voyage.works].filter((w) => w.kind).map((w) => ({ kind: w.kind, frame: w.frame, x: +w.x.toFixed(2), y: +w.y.toFixed(2), z: +w.z.toFixed(2), yaw: w.yaw, n: w.n })));
const S = {
  async keg() {
    const p = await sea(2, 22); await send(p, { place: [1.2, 1.5, 0.6] }); await look(p, 1.57, 0.02); await wait(p, 600);
    await p.keyboard.press('q'); await wait(p, 260); await shot(p, 'keg-fly'); await wait(p, 900); log('keg', await works(p)); await shot(p, 'keg-stuck');
    await cam(p, [14, 6, -7], [22, 1.8, 0]); await wait(p, 500); await shot(p, 'keg-her'); await cam(p); 
    const q = await sea(2, 0); await send(q, { place: [0, 1.5, 1] }); await look(q, 0.1, -0.75); await wait(q, 500); await q.keyboard.press('q'); await wait(q, 1100); log('keg at home', await works(q)); await shot(q, 'keg-home');
    await q.evaluate(() => window.__dm.thirdPerson(true)); await cam(q, [-9, 6, 9], [0, 1.6, 1]); await wait(q, 4650); await shot(q, 'keg-bang'); await wait(q, 250); await shot(q, 'keg-after');
  },
  async choir() {
    const p = await sea(2, 60); await send(p, { place: [0.4, 1.5, 1], ult: 100 }); await look(p, 1.57, 0); await wait(p, 600); await p.keyboard.press('x'); await wait(p, 700); await shot(p, 'choir-call');
    await wait(p, 1700); await shot(p, 'choir-eyes'); await cam(p, [-9, 9, -16], [12, 2, 4]); for (let i = 0; i < 4; i++) { await wait(p, 350); await shot(p, `choir-${i}`); } log('choir', await works(p));
  },
  async oak() {
    for (const level of [1, 2, 3]) {
      const p = await sea(4, 0, `level=${level}`), deck = [0, 1.5, 2.2, 2.5][level], big = [0, 1, 1.6, 2][level];
      await send(p, { place: [0.9, deck, 0.6] }); await look(p, 1.57, 0); await wait(p, 600); await p.keyboard.press('q'); await wait(p, 130); if (level === 1) await shot(p, 'oak-rise');
      await wait(p, 700); log('oak', level, await works(p)); await shot(p, `oak-${level}-eyes`);
      await cam(p, [13 * big, 5 * big, 9 * big], [0, 2 * big, 0]); await wait(p, 300); await shot(p, `oak-${level}-out`);
      await cam(p, [-2.5 * big, deck + 5 * big, -9 * big], [1, deck, 1]); await wait(p, 300); await shot(p, `oak-${level}-in`); await p.context().close();
    }
    const p = await sea(4, 0); await send(p, { land: [TREASURE.x, TREASURE.z] }); await look(p, 0.4, -0.1); await wait(p, 900); await p.keyboard.press('q'); await wait(p, 700); log('ashore', await works(p)); await p.evaluate(() => window.__dm.thirdPerson(true)); await wait(p, 300); await shot(p, 'oak-ashore');
  },
};
await Promise.all((process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(S)).map((n) => S[n]().catch((e) => log(n, 'FAILED', e.message.slice(0, 300)))));
await browser.close(); if (bad.size) console.log([...bad].slice(0, 8).join('\n'));
