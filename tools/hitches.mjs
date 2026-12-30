// Every frame that took too long, and what the page was busy with at that moment. Four players, in a visible window.
// Each act is done twice: what is slow only the first time was not made ready, and what is slow twice is dear.
//   lockf -k /tmp/dreadmates.lock env URL=http://localhost:<client> PORT=<server> node tools/hitches.mjs [act ...]
// LONG=20 is the least that counts, in ms. SLOW=4 makes the processor four times slower. Build with readable names: vite build --minify false
import { chromium } from '@playwright/test';
import { loadavg } from 'node:os';
import { ISLANDS, SHIPS, berthOf } from '../shared/src/index.ts';
const URL_ = process.env.URL, PORT = process.env.PORT, LONG = Number(process.env.LONG ?? 20), slow = Number(process.env.SLOW ?? 1);
if (!URL_ || !PORT) { console.error('Say which game: URL=http://localhost:<client port> PORT=<server port>'); process.exit(1); }
const berth = (i) => { const b = berthOf(ISLANDS[i], SHIPS[0].beam); return [b.x, b.z, b.heading]; }, land = (i) => [ISLANDS[i].x + ISLANDS[i].side * 25, ISLANDS[i].z];
const sea = { foe: undefined, at: [0, 0, 0], sail: 1, anchor: 0, speed: 8, flood: 0, place: [1, SHIPS[0].deck, 2] };
// `test` goes to the server, `call` is one of the page's own test calls. `ms` is how long to watch.
const ACTS = {
  sail: { test: { hour: 12, storm: 0, ...sea }, ms: 3000 }, storm: { test: { hour: 18, storm: 1 }, ms: 3000 }, night: { test: { hour: 23, storm: 1 }, ms: 3000 },
  raider: { test: { hour: 18, storm: 1, ...sea, pace: 1, foe: { far: 38, bearing: 1.5, heading: 0 }, flood: 0.3 }, ms: 7000 }, sinkhim: { test: { foe: { far: 34, bearing: 1.5, heading: 0, flood: 0.97 }, mine: true }, ms: 7000 },
  shore: { test: { hour: 18, storm: 0, foe: undefined, at: berth(0), anchor: 1, land: land(0) }, ms: 3500 }, trader: { test: { at: berth(2), anchor: 1, land: land(2) }, ms: 3000 }, lair: { test: { at: berth(3), anchor: 1, land: land(3), guards: 'wake' }, ms: 5000 },
  foedeck: { test: { ...sea, holdFire: true, hour: 11, foe: { far: 26, bearing: 1.57, heading: 0 } }, then: { aboard: [0.3, -1.2] }, item: 1, ms: 5000 },
  glass: { test: { ...sea, holdFire: true, hour: 18, foe: { far: 200, bearing: 1.5, heading: 0 } }, item: 4, zoom: 2, ms: 4500 },
  swim: { test: { ...sea, foe: undefined, hour: 12, storm: 0, anchor: 1, sail: 0, speed: 0, place: undefined, swim: true }, item: 0, ms: 3000 },
  // Each hero in turn uses what only they can do.
  able: { test: { ...sea, breach: 2 }, heroes: [1, 2, 3, 4], ms: 6000 },
  dive: { test: { ...sea, anchor: 1, sail: 0, speed: 0, place: undefined, water: [14, -5, 4] }, ms: 4000 }, choose: { call: 'choose', ms: 2500 }, board: { call: 'board', ms: 1500 },
  brig: { ship: 2, ms: 3000 }, sloop: { ship: 1, ms: 3000 }, sink: { test: { ...sea, hour: 12, storm: 0.5, flood: 0.98 }, ms: 9000 },
};
const names = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(ACTS);
const args = ['--use-angle=metal', '--window-size=1920,1200', '--window-position=0,0', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding'];
const browser = await chromium.launch({ channel: 'chrome', headless: false, args }), extra = await chromium.launch({ channel: 'chrome', args: args.slice(0, 1) });
const p = await (await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 })).newPage(), cdp = await p.context().newCDPSession(p), faults = [];
p.on('pageerror', (e) => faults.push(e.message));
await p.addInitScript(() => {
  const G = WebGL2RenderingContext.prototype; window.gl_ = {};
  for (const k of ['linkProgram', 'texImage2D', 'texStorage2D', 'bufferData', 'readPixels', 'generateMipmap']) { const f = G[k]; G[k] = function (...a) { gl_[k] = (gl_[k] ?? 0) + 1; return f.apply(this, a); }; }
});
await p.goto(`${URL_}/?test=1&dpr=1&pace=0&seed=5&port=${PORT}`);
await p.waitForFunction(() => window.__dm?.ready(), null, { timeout: 60000 });
const room = new URL(p.url()).searchParams.get('room');
await Promise.all([0, 1, 2].map(async (n) => { const q = await (await extra.newContext({ viewport: { width: 64, height: 64 } })).newPage(); await q.goto(`${URL_}/?test=1&dpr=1&room=${room}&port=${PORT}`); await q.waitForFunction(() => window.__dm?.ready(), null, { timeout: 60000 }); await q.evaluate((n) => { const d = window.__dm; d.board(); d.renderer.render = () => {}; d.net().room.send('test', { station: 10 + n }); d.controls.yaw = n % 2 ? -1.57 : 1.57; window.dispatchEvent(new MouseEvent('mousedown', { button: 0 })); }, n); }));
if (slow > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: slow });
await p.evaluate(() => { window.__dm.board(); });
await p.waitForTimeout(1500);
await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 });
let all = 0, long = 0; const load = loadavg()[0];
for (const round of [1, 2]) for (const name of names) {
  const act = ACTS[name];
  await cdp.send('Profiler.start');
  const r = await p.evaluate(async ([act, LONG]) => {
    const d = window.__dm, info = d.renderer.info, now = () => performance.now(), out = [];
    // A known burst of work, so the profile's clock can be laid over the page's.
    const at = now(); (function dmClockMark() { while (now() - at < 12); })();
    await new Promise((f) => requestAnimationFrame(() => requestAnimationFrame(f)));
    const snap = () => ({ ...gl_, programs: info.programs.length, shapes: info.memory.geometries, heap: performance.memory.usedJSHeapSize / 1e6 });
    const began = now(), from = d.controls.yaw;
    if (act.test) d.net().room.send('test', { foe: undefined, ...act.test });
    if (act.ship) d.net().pickShip?.(act.ship);
    if (act.call) d[act.call]();
    if (act.item !== undefined) d.controls.item = act.item;
    if (act.then) setTimeout(() => d.net().room.send('test', act.then), 900);
    if (act.zoom) { const up = setInterval(() => { if (d.controls.zooming) { d.controls.zoomed = act.zoom; clearInterval(up); } }, 50); }
    (act.heroes ?? []).forEach((h, i) => setTimeout(() => { d.net().pickHero(h); setTimeout(() => { for (const k of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(k, { code: 'KeyQ' })); }, 500); }, i * 1400));
    let was = now(), before = snap(), frames = 0;
    while (now() - began < act.ms) {
      const t = await new Promise(requestAnimationFrame), after = snap();
      frames++;
      if (t - was > LONG) { const made = {}; for (const k in after) if (k !== 'heap' && after[k] !== (before[k] ?? 0)) made[k] = after[k] - (before[k] ?? 0); if (before.heap - after.heap > 2) made.collected_MB = Math.round(before.heap - after.heap); out.push({ from: was, to: t, after: Math.round(t - began), made }); }
      was = t; before = after;
      d.controls.yaw = from + ((now() - began) / act.ms) * 6.283;
    }
    return { at, out, frames };
  }, [act, LONG]);
  const { profile } = await cdp.send('Profiler.stop'), by = new Map(profile.nodes.map((n) => [n.id, n])), up = new Map();
  for (const n of profile.nodes) for (const c of n.children ?? []) up.set(c, n.id);
  const label = (id) => { const f = by.get(id).callFrame; return `${f.functionName || '(anonymous)'}:${f.lineNumber}`; };
  let t = profile.startTime / 1000, zero; const samples = profile.samples.map((id, i) => { t += profile.timeDeltas[i] / 1000; if (zero === undefined && label(id).startsWith('dmClockMark')) zero = t - r.at; return [t, id, profile.timeDeltas[i] / 1000]; });
  all += r.frames; long += r.out.length;
  for (const h of r.out) {
    const self = {}, total = {}; let busy = 0;
    for (const [t, id, ms] of samples) if (t - zero > h.from - 2 && t - zero <= h.to + 2) { const me = label(id); if (/^\((idle|program|root)/.test(me)) continue; busy += ms; self[me] = (self[me] ?? 0) + ms; const met = new Set(); for (let k = id; k !== undefined; k = up.get(k)) { const q = label(k); if (!met.has(q) && !q.startsWith('(root')) { met.add(q); total[q] = (total[q] ?? 0) + ms; } } }
    const top = (o, n) => Object.entries(o).filter(([, v]) => v > 1).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${k} ${v.toFixed(0)}`).join(', ');
    console.log(`${name} ${round === 1 ? 'first' : 'again'}, ${h.after} ms in: a frame of ${(h.to - h.from).toFixed(0)} ms, script ${busy.toFixed(0)}  ${JSON.stringify(h.made)}\n    itself: ${top(self, 5)}\n    within: ${top(total, 9)}`);
  }
}
console.log(`${long} of ${all} frames took over ${LONG} ms. Load ${load.toFixed(0)} to ${loadavg()[0].toFixed(0)}${slow > 1 ? `, processor ${slow} times slower` : ''}.`, faults.length ? faults : '');
await browser.close(); await extra.close();
