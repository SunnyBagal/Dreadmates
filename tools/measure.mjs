// Frame rate in a visible Chrome window on the real GPU, at 1920x1080 with four players in a storm,
// three of them firing the cannons at a raider who fires back.
// node tools/measure.mjs [seconds] [cpuSlowdown] [ship level] [place] [hour] [storm]
// place: sea (the default) is that fight, out in the open. home, treasure and trader walk about ashore instead.
// lair does too, with every guardian up and hunting.
// reef, wreck and deep are under water, off Gullbone, at a wreck and out in the open. reeftop, wrecktop and deeptop are the same spots seen from just above the surface.
// hour: 0 to 24, 18 (the golden evening) unless told. 23 is deep night. storm: 0 to 1, 1 unless told.
// PAIR=1 sends two raiders, the first hidden in her captain's smoke for as much of the time as it lasts.
// Only believe it on a quiet machine: the load average is printed with the result. QUERY='&pace=0' holds full quality on a slow machine. PROFILE=1 adds where the script time goes.
import { chromium } from '@playwright/test';
import { loadavg } from 'node:os';
import { ISLANDS, SHIPS, WRECKS, berthOf } from '../shared/src/index.ts';
const seconds = Number(process.argv[2] ?? 25), slow = Number(process.argv[3] ?? 1), ship = Number(process.argv[4] ?? 1), place = process.argv[5] ?? 'sea', hour = Number(process.argv[6] ?? 18), storm = Number(process.argv[7] ?? 1);
const URL_ = process.env.URL ?? 'http://localhost:4173', PORT = process.env.PORT;
const quiet = loadavg()[0];
if (!PORT) { console.error('Say which server: PORT=<port> node tools/measure.mjs. 2567 is the game people play on.'); process.exit(1); }
const browser = await chromium.launch({ channel: 'chrome', headless: false, args: ['--window-size=1920,1200', '--window-position=0,0', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding'] });
const page = await (await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 })).newPage();
const faults = [];
page.on('console', (m) => { if (m.type() === 'error') faults.push(m.text()); });
page.on('pageerror', (e) => faults.push(e.message));
let bytes = 0;
const cdp = await page.context().newCDPSession(page);
await cdp.send('Network.enable');
cdp.on('Network.loadingFinished', (e) => { bytes += e.encodedDataLength; });
let wsBytes = 0;
cdp.on('Network.webSocketFrameReceived', (e) => { wsBytes += e.response.payloadData.length * (e.response.opcode === 2 ? 0.75 : 1); });
const t0 = Date.now();
await page.goto(`${URL_}/?test=1&seed=5&hour=${hour}&storm=${storm}&ship=${ship}&port=${PORT}${process.env.QUERY ?? ''}`);
await page.waitForFunction(() => window.__dm?.ready(), null, { timeout: 60000 });
const ready = Date.now() - t0, loaded = bytes;
const room = new URL(page.url()).searchParams.get('room');
// Three more crew from a headless browser with tiny windows, and with drawing switched off:
// real friends would be on other computers.
const extra = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal'] });
for (let i = 0; i < 3; i++) {
  const p = await (await extra.newContext({ viewport: { width: 64, height: 64 } })).newPage();
  await p.goto(`${URL_}/?test=1&dpr=1&room=${room}&port=${PORT}`);
  await p.waitForFunction(() => window.__dm?.ready(), null, { timeout: 60000 });
  await p.evaluate((n) => { const d = window.__dm; d.board(); d.renderer.render = () => {}; d.net().room.send('test', { station: 10 + n }); d.controls.pitch = 0.05; d.controls.yaw = n % 2 ? -1.57 : 1.57; window.dispatchEvent(new MouseEvent('mousedown', { button: 0 })); }, i);
}
const isle = ISLANDS[['home', 'treasure', 'trader', 'lair'].indexOf(place)];
const spots = { reef: [ISLANDS[1].x + 60, -7, ISLANDS[1].z + 30], wreck: [WRECKS[0].x + 9, WRECKS[0].y + 3, WRECKS[0].z - 9], deep: [60, -14, 60] }, spot = spots[place.replace('top', '')], top = place.endsWith('top');
if (spot) await page.evaluate(([water, top]) => { const d = window.__dm; d.board(); window.seen = { fire: 0, hit: 0 };
  const go = () => d.net().room.send('test', { shark: false, water: [water[0], top ? -1.2 : water[1], water[2]] }); go(); setInterval(go, 12000);
  setInterval(() => { d.controls.yaw = performance.now() / 1600; d.controls.pitch = Math.sin(performance.now() / 1300) * 0.35; }, 16); }, [spot, top]);
else if (isle) await page.evaluate(([at, land, x, z, lair]) => { const d = window.__dm; d.board(); d.net().room.send('test', { at, land }); window.seen = { fire: 0, hit: 0 };
  // Walk a ring round the middle, looking across the island.
  let g = 0; setInterval(() => { const s = d.self(); g = Math.atan2(s.x - x, s.z - z); d.controls.yaw = g + Math.PI / 2 + 0.5 + Math.sin(performance.now() / 2500) * 1.2; d.controls.pitch = -0.08; }, 30);
  if (lair) setInterval(() => d.net().room.send('test', { guards: 'wake', land }), 4000);
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' })); }, [Object.values(berthOf(isle, SHIPS[ship - 1].beam)).concat(0), [isle.x + isle.side * 25, isle.z], isle.x, isle.z, place === 'lair']);
else await page.evaluate((pair) => { const d = window.__dm, s = d.def(), two = pair ? { foe2: { far: 46, bearing: 0.7, heading: 0.3 } } : {}; d.board(); d.net().room.send('test', { at: [0, 0, 0], sail: 1, anchor: 0, speed: 9, wheel: 0.1, pace: 1, ...two, ...(pair ? { trick: 1 } : {}), foe: { far: 38, bearing: 1.5, heading: 0 }, place: [1.2, s.quarterdeck, s.stern + 1] }); d.controls.yaw = 0.05; d.controls.pitch = -0.08;
  // Our own hands are busy too: each weapon in turn, used as fast as it goes.
  let n = 0; setInterval(() => { d.controls.item = 1 + (n >> 4) % 3; window.dispatchEvent(new MouseEvent(n++ % 2 ? 'mouseup' : 'mousedown', { button: 0 })); }, 250);
  // Keep the fight going: no sinking, and a new raider if one is lost.
  setInterval(() => { const n = d.net(); if (pair) { const [a, b] = n.voyage.foes; n.room.send('test', { ...(b.is === 1 ? {} : two), ...(a.trick >> 2 & 3 ? {} : { trick: 1 }) }); } n.room.send('test', n.timeline.now[12] === 1 ? { flood: 0.3 } : { flood: 0.3, foe: { far: 38, bearing: 1.5, heading: 0 } }); }, 3000);
  window.seen = { fire: 0, hit: 0 }; const on = d.net().onBattle; d.net().onBattle = (k, m) => { on(k, m); if (k in window.seen) window.seen[k]++; };
  // What was in front of us: how many raiders on average, how often her smoke was up, and the most it all cost to draw.
  const w = window.view = { looks: 0, raiders: 0, smoke: 0, calls: 0, triangles: 0 };
  setInterval(() => {
    const n = d.net(), T = n.timeline.now; let x = 0, z = 0, k = 0;
    for (const f of d.fight().foes) if (f.seen) { const dx = f.pose.x - d.pose.x, dz = f.pose.z - d.pose.z, far = Math.hypot(dx, dz); x += dx / far; z += dz / far; k++; if (Math.cos(Math.atan2(dx, dz) - d.pose.heading - d.controls.yaw) > 0.62) w.raiders++; }
    // With two of them we look between them.
    if (pair && k) d.controls.yaw = Math.atan2(x, z) - d.pose.heading;
    w.looks++; if ((n.voyage.foes[0].trick & 15) === 9) w.smoke++;
    w.calls = Math.max(w.calls, d.stats.calls); w.triangles = Math.max(w.triangles, d.stats.triangles);
  }, 100); }, process.env.PAIR === '1');
if (slow > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: slow });
await page.waitForTimeout(3000);
const mem = () => page.evaluate(() => ({ heapMB: Math.round(performance.memory.usedJSHeapSize / 1e6), meshes: window.__dm.renderer.info.memory.geometries, textures: window.__dm.renderer.info.memory.textures }));
const before = await mem();
// GPU cost: time a frame drawn and fully finished, with parts switched off in turn.
const gpu = await page.evaluate(() => {
  const d = window.__dm, r = d.renderer, g = r.getContext(), px = new Uint8Array(4), out = {};
  const time = () => { const a = []; for (let i = 0; i < 25; i++) { const t = performance.now(); d.draw(); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px); a.push(performance.now() - t); } return +a.sort((x, y) => x - y)[12].toFixed(1); };
  out.all = time();
  for (const [k, o] of Object.entries(d.parts())) { o.visible = false; out['without_' + k] = time(); o.visible = true; }
  r.shadowMap.autoUpdate = false; out.without_shadow_pass = time(); r.shadowMap.autoUpdate = true;
  return out;
});
await page.waitForTimeout(500);
await page.evaluate(() => { window.__dm.stats.reset(); window.seen.fire = window.seen.hit = 0; });
const ws0 = wsBytes;
if (process.env.PROFILE) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.start'); }
await page.waitForTimeout(seconds * 1000);
let profile;
if (process.env.PROFILE) {
  const { profile: p } = await cdp.send('Profiler.stop'), self = {}, by = new Map(p.nodes.map((n) => [n.id, n]));
  p.samples.forEach((id, i) => { const f = by.get(id).callFrame, k = `${f.functionName || '?'} ${f.url.split('/').pop().split('?')[0]}:${f.lineNumber}`; self[k] = (self[k] ?? 0) + p.timeDeltas[i]; });
  const all = p.samples.length && Object.values(self).reduce((a, b) => a + b);
  profile = Object.fromEntries(Object.entries(self).sort((a, b) => b[1] - a[1]).slice(0, 28).map(([k, v]) => [k, `${(v / all * 100).toFixed(1)}%`]));
}
const r = await page.evaluate(() => { const d = window.__dm, s = d.stats; const g = d.renderer.getContext(), x = g.getExtension('WEBGL_debug_renderer_info'); const w = window.view; return { ...s.summary(), ...(w ? { in_view: { raiders: +(w.raiders / w.looks).toFixed(2), smoke: +(w.smoke / w.looks).toFixed(2), calls: w.calls, triangles: w.triangles } } : {}), script: s.cpu, calls: s.calls, triangles: s.triangles, eased: d.pace?.(), canvas: d.renderer.domElement.width + 'x' + d.renderer.domElement.height, gpu: x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : '?', players: d.net().room.state.players.size, correction: d.net().correction, battle: window.seen, raider_m: Math.round(Math.hypot(d.fight().foes[0].pose.x - d.pose.x, d.fight().foes[0].pose.z - d.pose.z)) }; });
console.log(JSON.stringify({ ship, place, hour, storm, load_average: +quiet.toFixed(1), slowdown: slow, seconds, ready_ms: ready, loaded_MB: +(loaded / 1e6).toFixed(2), down_KBps: +((wsBytes - ws0) / 1024 / seconds).toFixed(1), gpu_ms: gpu, ...r, before, after: await mem(), profile, faults }, null, 1));
await browser.close(); await extra.close();
