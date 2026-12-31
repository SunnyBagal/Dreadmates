// Where a frame goes: time on the graphics chip pass by pass, and our own script on a quick and on a slow processor.
//   URL=http://localhost:<client> PORT=<server> tools/turn.sh alone node tools/frame.mjs [scene ...]
// SIZE=2560x1440 for a larger picture (1920x1080 unless told). SLOW=1,4,6 for the script on slower processors, SLOW= to leave it out.
// B=http://localhost:<another client> measures a second build beside the first, taking turns, so both meet the same Mac. QUERY='&x=1' and QUERYB add to the address.
// The chip is timed by drawing a still frame and waiting until it is finished, the parts left out in turn and every round mixed, so a
// busy moment falls on all alike. What a part costs is what the frame saves without it. `corners` is the whole frame into one single dot:
// what is left is shadows and corners, so `all` less `corners` is what the pixels cost. The wait itself is taken off (`empty`).
import { chromium } from '@playwright/test';
import { loadavg } from 'node:os';
import { ISLANDS, SHIPS, berthOf } from '../shared/src/index.ts';
const { URL: A, B, PORT } = process.env, [W, H] = (process.env.SIZE ?? '1920x1080').split('x').map(Number), slows = (process.env.SLOW ?? '1,4').split(',').filter(Boolean).map(Number), ROUNDS = Number(process.env.ROUNDS ?? 15);
if (!A || !PORT) { console.error('Say which game: URL=http://localhost:<client port> PORT=<server port>'); process.exit(1); }
const berth = (i) => { const b = berthOf(ISLANDS[i], SHIPS[0].beam); return [b.x, b.z, b.heading]; }, land = (i) => [ISLANDS[i].x + ISLANDS[i].side * 25, ISLANDS[i].z], fight = { at: [0, 0, 0], sail: 1, anchor: 0, speed: 8, pace: 1, foe: { far: 38, bearing: 0.7, heading: 0 }, flood: 0.2, holdFire: true };
const SCENES = {
  fight: { hour: 18, storm: 1, ...fight }, pair: { hour: 18, storm: 1, ...fight, foe2: { far: 45, bearing: 1.3, heading: 0 } }, chase: { hour: 12, storm: 0, ...fight, third: true, station: 1 }, harbour: { hour: 17, storm: 0, at: berth(0), anchor: 1, yaw: 0.9 },
  ashore: { hour: 12, storm: 0, at: berth(0), anchor: 1, land: land(0), yaw: 1.5 }, trader: { hour: 22, storm: 0, at: berth(2), anchor: 1, land: land(2), yaw: -1.5 }, night: { hour: 1, storm: 0, ...fight }, dive: { hour: 12, storm: 0, ...fight, foe: undefined, sail: 0, speed: 0, anchor: 1, flood: 0, water: [14, -5, 4] },
};
const names = process.argv.length > 2 ? process.argv.slice(2) : ['fight', 'chase', 'harbour', 'night'], sides = B ? { A, B } : { A };
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const rows = {}, script = {};
for (const name of names) {
  const s = SCENES[name], pages = {};
  for (const [k, url] of Object.entries(sides)) {
    const p = pages[k] = await browser.newPage({ viewport: { width: W, height: H } });
    p.on('pageerror', (e) => console.error(k, e.message));
    await p.goto(`${url}/?test=1&dpr=1&pace=0&seed=5&port=${PORT}${process.env.QUERY ?? ''}${k === 'B' ? process.env.QUERYB ?? '' : ''}`);
    await p.waitForFunction(() => window.__dm?.ready(), null, { timeout: 90000 });
    await p.evaluate((s) => { const d = window.__dm, { third, yaw, ...m } = s; d.board(); d.net().room.send('test', m); d.thirdPerson(!!third); d.controls.yaw = yaw ?? 0.5; d.controls.pitch = -0.08; }, s);
  }
  await pages.A.waitForTimeout(3000);
  // A part at a time, both builds in turn.
  const got = { A: {}, B: {} };
  for (let turn = 0; turn < 3; turn++) for (const [k, p] of Object.entries(pages)) {
    await p.bringToFront();
    const r = await p.evaluate((rounds) => {
      const d = window.__dm, r = d.renderer, g = r.getContext(), px = new Uint8Array(4), parts = d.parts(), sun = d.env.sun;
      let scene = parts.sky; while (scene.parent) scene = scene.parent;
      const hide = (...l) => { const was = l.filter(Boolean).map((o) => [o, o.visible]); for (const [o] of was) o.visible = false; return () => { for (const [o, v] of was) o.visible = v; }; };
      const WAYS = {
        all: () => () => {}, empty: () => { const kids = scene.children.slice(); const back = hide(...kids); return back; },
        corners: () => { r.setScissorTest(true); r.setScissor(0, 0, 1, 1); return () => r.setScissorTest(false); },
        shadows: () => { const v = sun.shadow.autoUpdate; sun.shadow.autoUpdate = false; return () => { sun.shadow.autoUpdate = v; }; },
        sea: () => hide(parts.ocean), sky: () => hide(parts.sky, parts.stars), ship: () => hide(parts.ship), raiders: () => hide(parts.enemy, parts.enemy2), islands: () => hide(parts.islands, parts.rocks), crew: () => hide(...d.crew.map((c) => c.group)), effects: () => hide(parts.effects), below: () => hide(parts.below),
      };
      const out = {}, time = (way) => { const back = way(), t = performance.now(); d.draw(); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px); const took = performance.now() - t; back(); return took; };
      const until = performance.now() + 250; while (performance.now() < until) time(WAYS.all);
      for (let i = 0; i < rounds; i++) for (const [k, way] of Object.entries(WAYS)) { time(way); (out[k] ??= []).push(time(way)); }
      return out;
    }, ROUNDS);
    for (const [part, l] of Object.entries(r)) (got[k][part] ??= []).push(...l);
  }
  for (const k of Object.keys(pages)) {
    const mid = Object.fromEntries(Object.entries(got[k]).map(([n, l]) => [n, l.sort((a, b) => a - b)[l.length >> 1]])), f = (n) => +n.toFixed(2);
    rows[`${name}${B ? ` ${k}` : ''}`] = { all: f(mid.all - mid.empty), corners: f(mid.corners - mid.empty), pixels: f(mid.all - mid.corners), ...Object.fromEntries(Object.entries(mid).filter(([n]) => !['all', 'empty', 'corners'].includes(n)).map(([n, v]) => [n, f(mid.all - v)])), wait: f(mid.empty) };
  }
  for (const slow of slows) for (const [k, p] of Object.entries(pages)) {
    await p.bringToFront();
    const cdp = await p.context().newCDPSession(p);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: slow });
    const v = await p.evaluate(() => new Promise((done) => { const d = window.__dm, was = d.stats.frame, l = [], from = d.controls.yaw; d.stats.frame = function (raw, cpu) { l.push(cpu); return was.call(this, raw, cpu); };
      const go = () => { d.controls.yaw = from + l.length / 120 * 6.283; if (l.length < 120) requestAnimationFrame(go); else { d.stats.frame = was; d.controls.yaw = from; l.sort((a, b) => a - b); done([l[60], l[114]]); } }; go(); }));
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 }); await cdp.detach();
    (script[`${name}${B ? ` ${k}` : ''}`] ??= {})[`x${slow} mid`] = +v[0].toFixed(1); script[`${name}${B ? ` ${k}` : ''}`][`x${slow} p95`] = +v[1].toFixed(1);
  }
  for (const p of Object.values(pages)) await p.close();
}
console.log(`${W}x${H}, load ${loadavg()[0].toFixed(1)}\ngraphics chip, ms`); console.table(rows);
if (slows.length) { console.log('script, ms a frame, looking all the way round'); console.table(script); }
await browser.close();
