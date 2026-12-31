// Our power and a raider's in the same instant, on the screen the game is really played on: a whole window at the screen's own sharpness, sound on, and the picture easing itself off as it does for a player.
// Each scene is `ours+theirs`: a hero of ours by name and the key, and one of hers with `x` for the ultimate or `q` for the small one: smoke.x+gale.x, or `qx` for both keys. `crew.q+gale.x` calls every mate's power from the E wheel.
//   DM_STEPS=/tmp/steps.jsonl NODE_OPTIONS=--import=$PWD/tools/server/steps.mjs PORT=3120 CLIENT=5720 tools/turn.sh alone tools/with.sh node tools/together.mjs smoke.x+gale.x nix.x+ember.x
// ROUNDS=2 does each so many times on one page: what is slow only the first time was not made ready. FAR=1 plays over a line of 150 ms. DPR=1 or 2 instead of the screen's own. QUERY='&pace=0' holds full sharpness.
// WEIGH=1 asks instead what a picture costs the graphics chip at its full speed: every 0.6 s the same moment is drawn nine times and waited for. The chip slows itself down when it has time to spare, so its own clock does not tell. The frame times of such a run mean nothing.
// BESIDE=4 plays that many small voyages of their own on the same Mac meanwhile, each in a storm with a raider, as our own browser tests do: how much room is there for somebody else?
// BIG=1 adds that many at 1920x1080, as the budget is measured. BRAVE=1 plays in Brave, with a new profile. PAIR=1 brings two raiders. A hand on the mouse moves all the while.
// COLD=1 plays as on a Mac that has never seen this build: macOS keeps what it once compiled for each app, so a browser our tests have used for weeks never has to compile, and a player's does after every update. Every shader gets a number of its own that changes nothing in the picture.
// SETTLE=40 waits so many seconds before the first scene, so that what a browser does just after it starts is over.
// TRACE=<folder> keeps the browser's own record of each scene, with a mark `halt` where a frame took over 40 ms; ONLY_HALTS=1 keeps just the records that have one, and NAME goes before their names. OUT=<file> gets every number as JSON. MOST=25 makes a frame longer than that a failure.
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { loadavg } from 'node:os';
import { HERO, LINEUP } from '../shared/src/index.ts';
import { badLine } from './server/badline.mjs';
const URL_ = process.env.URL, PORT = Number(process.env.PORT), ROUNDS = Number(process.env.ROUNDS ?? 2), SHIP = Number(process.env.SHIP ?? 3), MOST = Number(process.env.MOST ?? 0), wait = (ms) => new Promise((r) => setTimeout(r, ms));
if (!URL_ || !PORT) { console.error('Say which game: URL=http://localhost:<client port> PORT=<server port>. 5173 and 2567 are the game people play on.'); process.exit(1); }
const ids = { ...Object.fromEntries(Object.entries(HERO).map(([k, v]) => [k.toLowerCase(), v])) }, scenes = process.argv.slice(2), d = LINEUP.find((s) => s.level === SHIP);
/** By the rail she lies off, with nobody between us and her. */
const AT = [d.beam - 1, d.deck, 2.5];
const line = process.env.FAR ? await badLine(PORT, { rtt: 150 }) : { port: PORT, close() {} };
const browser = await chromium.launch({ ...(process.env.BRAVE ? { executablePath: '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser' } : { channel: 'chrome' }), headless: false, args: ['--start-maximized', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--enable-precise-memory-info', '--enable-webgl-developer-extensions'] });
const ctx = await browser.newContext(process.env.DPR ? { viewport: { width: 1512, height: 860 }, deviceScaleFactor: Number(process.env.DPR) } : { viewport: null }), p = await ctx.newPage(), faults = [];
p.on('pageerror', (e) => faults.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') faults.push(m.text().slice(0, 300)); });
await p.addInitScript((cold) => {
  const L = window.L = { frames: [], long: [], marks: [], gl: {}, script: 0, words: 0, ws: 0, gpu: new Map() }, raf = window.requestAnimationFrame.bind(window), G = WebGL2RenderingContext.prototype;
  for (const k of ['linkProgram', 'texImage2D', 'texSubImage2D', 'texStorage2D', 'bufferData', 'bufferSubData', 'readPixels', 'generateMipmap', 'renderbufferStorageMultisample', 'renderbufferStorage']) { const f = G[k]; G[k] = function (...a) { L.gl[k] = (L.gl[k] ?? 0) + 1; const t = performance.now(), r = f.apply(this, a), ms = performance.now() - t; if (ms > 2) L.marks.push([+t.toFixed(1), `${k} took ${ms.toFixed(1)}`]); return r; }; }
  if (cold) { const src = G.shaderSource; G.shaderSource = function (sh, text) { const at = this.getShaderParameter(sh, this.SHADER_TYPE) === this.VERTEX_SHADER ? `gl_VertexID < -${cold}` : `gl_FragCoord.x < -${cold}.0`; return src.call(this, sh, text.replace(/void\s+main\s*\(\s*(void)?\s*\)\s*\{/, (m) => { L.cold = (L.cold ?? 0) + 1; return `${m} if (${at}) return;`; })); }; }
  // The game's own frame is timed as one, with a clock of the graphics chip round it where there is one.
  let gl, ext, open, waiting = [];
  const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, ...a) { const c = get.call(this, k, ...a); if (k === 'webgl2' && this.id === 'view') { gl = c; ext = c.getExtension('EXT_disjoint_timer_query_webgl2'); L.timer = !!ext; } return c; };
  let last = 0, was = {};
  window.requestAnimationFrame = (f) => raf((t) => {
    if (f.name !== 'frame') return f(t);
    if (ext && !open) { open = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, open); }
    const s = performance.now(); f(t); const e = performance.now(), n = L.frames.length;
    if (open) { gl.endQuery(ext.TIME_ELAPSED_EXT); waiting.push([n, open]); open = undefined; }
    while (waiting.length && gl.getQueryParameter(waiting[0][1], gl.QUERY_RESULT_AVAILABLE)) { const [k, q] = waiting.shift(); if (L.frames[k]) L.frames[k].gpu = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; gl.deleteQuery(q); }
    const d = window.__dm, made = {}; for (const k in L.gl) { const by = L.gl[k] - (was[k] ?? 0); if (by) made[k] = by; } was = { ...L.gl };
    if (last && t - last > 40) performance.mark(`halt ${(t - last).toFixed(1)}`);
    L.frames.push({ t, at: s, raw: last ? t - last : 0, script: e - s, heap: performance.memory.usedJSHeapSize, programs: d?.renderer.info.programs.length, calls: d?.stats.calls, sharp: d?.pace?.().sharp, made }); last = t;
  });
  new PerformanceObserver((l) => { for (const e of l.getEntries()) L.long.push({ at: e.startTime, ms: e.duration, render: e.renderStart, scripts: e.scripts.map((s) => `${s.invoker} ${s.sourceFunctionName} ${s.duration.toFixed(0)}`) }); }).observe({ type: 'long-animation-frame' });
  for (const k of ['decodeAudioData']) { const f = BaseAudioContext.prototype[k]; BaseAudioContext.prototype[k] = function (...a) { L.marks.push([performance.now(), 'unpacks a sound']); const r = f.apply(this, a); r.then?.(() => L.marks.push([performance.now(), 'sound unpacked'])); return r; }; }
}, process.env.COLD ? 100000 + Math.floor(Math.random() * 7e6) : 0);
await p.goto(`${URL_}/?test=1&seed=5&storm=${process.env.STORM ?? 1}&hour=${process.env.HOUR ?? 18}&ship=${SHIP}&hero=${HERO.TULLY}&port=${line.port}${process.env.QUERY ?? ''}`);
await p.waitForFunction(() => window.__dm?.ready(), null, { timeout: 90000 });
await p.evaluate(([team]) => { const D = window.__dm, n = D.net(); D.board(); n.hire(team);
  const f = n.onBattle; n.onBattle = (k, m) => { L.marks.push([performance.now(), `${k} ${m?.id ?? m?.k ?? m ?? ''}`]); const t = performance.now(), r = f(k, m), ms = performance.now() - t; if (ms > 2) L.marks.push([t, `word ${k} took ${ms.toFixed(1)}`]); return r; }; }, [[HERO.ROOK, HERO.EMBER, HERO.JUNO]]);
const small = Number(process.env.BESIDE ?? 0), large = Number(process.env.BIG ?? 0);
const others = process.env.BESIDE || process.env.BIG ? await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }) : undefined;
await Promise.all(Array.from({ length: small + large }, async (_, i) => { const q = await (await others.newContext({ viewport: i < small ? { width: 960, height: 540 } : { width: 1920, height: 1080 } })).newPage(); await q.goto(`${URL_}/?test=1&pace=0&dpr=${i < small ? 0.5 : 1}&seed=${i + 20}&storm=1&hour=11&ship=2&mates=1&hero=${1 + i % 10}&port=${PORT}`); await q.waitForFunction(() => window.__dm?.ready(), null, { timeout: 60000 });
  await q.evaluate(() => { const D = window.__dm, on = () => D.net().room.send('test', { foe: { far: 38, bearing: 1.5, heading: 0 }, at: [0, 0, 0], sail: 0.5, whole: true, flood: 0.2, hull: 1 }); D.board(); on(); setInterval(on, 20000); }); }));
await p.bringToFront(); await p.keyboard.press('ShiftLeft'); const begun = await p.evaluate(() => performance.now() + 500); await wait(4000);
const send = (m) => p.evaluate((x) => window.__dm.net().room.send('test', x), m), now = () => p.evaluate(() => performance.now()), zero = await p.evaluate(() => Date.now() - performance.now());
await p.evaluate(() => { setInterval(() => { const D = window.__dm, n = D.net(), f = n.voyage.foes[0]; n.room.send('test', { whole: true, flood: 0.3, hull: 1 }); if (f.is && f.ship) { const e = D.memory[n.slot].feet; if (D.self().frame !== 2000) { const dx = f.ship.x - e.x, dz = f.ship.z - e.z; window.toward = [dx, dz]; } } }, 200);
  const aim = () => { requestAnimationFrame(aim); if (!window.toward || window.freeLook) return; const D = window.__dm; D.controls.yaw = Math.atan2(...window.toward) - (D.self().frame === 0 ? D.pose.heading : 0); D.controls.pitch = -0.04; }; aim(); });
if (process.env.WEIGH) await p.evaluate(() => { const D = window.__dm, g = D.renderer.getContext(), px = new Uint8Array(4), once = () => { const t = performance.now(); D.draw(); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px); return performance.now() - t; };
  // In the breath of a frame, when everything stands where it was just drawn.
  window.weigh = () => requestAnimationFrame(() => { const a = []; for (let i = 0; i < 9; i++) a.push(once()); (window.weighed ??= []).push([Math.round(performance.now()), +a.sort((x, y) => x - y)[4].toFixed(2), D.net().voyage.works.filter((w) => w.kind).map((w) => w.kind).join(' '), D.renderer.info.render.calls]); }); setInterval(window.weigh, 600); });
let hand = 0; const moving = setInterval(() => { hand++; p.mouse.move(700 + Math.sin(hand / 9) * 200, 450 + Math.cos(hand / 7) * 90).catch(() => {}); }, 16);
const size = await p.evaluate(() => { const c = window.__dm.renderer.domElement; return { canvas: `${c.width}x${c.height}`, dpr: devicePixelRatio, timer: L.timer, cold: L.cold, sound: window.__dm.audio.ctx?.state }; });
if (process.env.SETTLE) await wait(Number(process.env.SETTLE) * 1000);
const poorest = (a) => { let n = Infinity; for (let i = 0, j = 0; i < a.length; i++) { while (j < a.length && a[j].t < a[i].t + 1000) j++; if (j < a.length) n = Math.min(n, j - i); } return n === Infinity ? a.length : n; };
const cut = (a, q) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * q))] ?? 0; }, f1 = (x) => +(x ?? 0).toFixed(1), rows = [], cdp = process.env.TRACE ? await browser.newBrowserCDPSession() : undefined;
console.log(JSON.stringify({ ...size, ship: d.name, load: f1(loadavg()[0]) }));
// What halted before anybody used a power: seconds since the page opened, and how long. A browser is busy with itself just after it starts.
console.log('before any power, frames over 50 ms:', JSON.stringify(await p.evaluate((from) => L.frames.filter((f) => f.t > from && f.raw > 50).map((f) => [+(f.t / 1000).toFixed(1), Math.round(f.raw)]), begun)), 'from', f1(begun / 1000), 'to', f1((await now()) / 1000), 's');
for (let round = 1; round <= ROUNDS; round++) for (const scene of scenes) {
  const [[mine, key], [hers, grand]] = scene.split('+').map((s) => s.split('.')), us = ids[mine] ?? HERO.TULLY, her = ids[hers], big = grand === 'x', rest = [HERO.NIX, HERO.JUNO, HERO.SILK, HERO.TULLY].filter((h) => h !== her);
  // The last raid and all it left is over, and it is quiet. She lies where her hero likes to be for it, hurt if he mends.
  await send({ foe: { far: 590, flood: 2 }, ...(process.env.PAIR ? { foe2: { far: 590, flood: 2 } } : {}), at: [0, 0, 0], sail: 0.5, speed: 5, anchor: 0, wheel: 0, hero: us, mates: 1, place: AT }); await wait(1800);
  await send({ foe: { far: big && her === HERO.GALE ? 62 : 36, bearing: 1.5, heading: 0 }, aces: [her], ...(process.env.PAIR ? { foe2: { far: 40, bearing: -1.5, heading: 0 }, aces2: rest.slice(0, 3) } : {}), ult: 100, holdFire: false, holed: [HERO.TULLY, HERO.SAFFRON].includes(her) ? 5 : 0, bloody: her === HERO.SAFFRON ? 60 : 0 });
  if (key === 'q' && us === HERO.NIX) await send({ swim: true });
  if (cdp) await cdp.send('Tracing.start', { transferMode: 'ReturnAsStream', traceConfig: { traceBufferSizeInKb: 800000, includedCategories: ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'blink.user_timing', 'v8', 'disabled-by-default-v8.gc', 'gpu', 'gpu.angle', 'disabled-by-default-gpu.service', 'viz', 'cc', 'blink', 'toplevel', 'sequence_manager', 'mojom', 'ipc', 'webaudio', 'audio', 'media', 'loading', 'benchmark', 'ui', 'views', 'skia'] } });
  await wait(2200); const calm = await now();
  if (process.env.WEIGH) await p.evaluate(() => { window.weighed = []; window.weigh?.(); });
  if (big) await send({ grand: true });
  // The very moment her warning begins, or her fourteenth second without one, our key goes down.
  const met = await p.evaluate(([big]) => new Promise((done) => { const from = performance.now(), go = () => { const n = window.__dm.net().voyage.foes[0].aces; if (n >> 16 & 3 && !!(n >> 20 & 1) === big) return done({ n, t: performance.now() }); if (performance.now() - from > 14000) return done({ n, t: 0 }); requestAnimationFrame(go); }; go(); }), [big]);
  if (key) { if (mine === 'crew') { await p.keyboard.down('KeyE'); await wait(350); await p.keyboard.press(key === 'x' ? 'KeyX' : 'KeyQ'); await p.keyboard.up('KeyE'); } else for (const k of key) await p.keyboard.press(k === 'x' ? 'KeyX' : 'KeyQ', { delay: 60 }); }
  const from = met.t || await now();   await wait(Number(process.env.LOOK ?? 9000)); const until = await now();
  if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${scene}-${round}.png` });
  const r = await p.evaluate(([calm]) => ({ frames: L.frames.filter((f) => f.t > calm), long: L.long.filter((f) => f.at > calm), marks: L.marks.filter(([t]) => t > calm), works: [...window.__dm.net().voyage.works].filter((w) => w.kind).map((w) => w.kind), size: window.__dm.renderer.domElement.width }), [calm]);
  if (cdp) { const end = new Promise((ok) => cdp.once('Tracing.tracingComplete', ok)); await cdp.send('Tracing.end'); const { stream } = await end; const at = `${process.env.TRACE}/${process.env.NAME ?? ''}${scene}-${round}.json`; if (process.env.ONLY_HALTS && !r.frames.some((f) => f.t >= from && f.t < until && f.raw > 40)) { await cdp.send('IO.close', { handle: stream }); } else { writeFileSync(at, ''); for (;;) { const c = await cdp.send('IO.read', { handle: stream, size: 1 << 20 }); appendFileSync(at, c.base64Encoded ? Buffer.from(c.data, 'base64') : c.data); if (c.eof) break; } } }
  r.frames = r.frames.filter((f) => f.t < until);
  const part = (a) => { const raw = a.map((f) => f.raw), g = a.filter((f) => f.gpu !== undefined).map((f) => f.gpu); return { n: a.length, p50: f1(cut(raw, 0.5)), p95: f1(cut(raw, 0.95)), max: f1(Math.max(...raw)), /** a beat missed on a screen of 120 Hz */ over12: raw.filter((x) => x > 12).length, /** pictures in the poorest whole second */ poorest: poorest(a), over25: raw.filter((x) => x > 25).length, over50: raw.filter((x) => x > 50).length, script95: f1(cut(a.map((f) => f.script), 0.95)), scriptMax: f1(Math.max(...a.map((f) => f.script))), gpu50: f1(cut(g, 0.5)), gpu95: f1(cut(g, 0.95)), gpuMax: f1(Math.max(0, ...g)) }; };
  const quiet = part(r.frames.filter((f) => f.t < from)), both = part(r.frames.filter((f) => f.t >= from));
  const steps = process.env.DM_STEPS && existsSync(process.env.DM_STEPS) ? readFileSync(process.env.DM_STEPS, 'utf8').trim().split('\n').map((l) => JSON.parse(l)).filter((s) => s.at > zero + from && s.at < zero + from + 9000) : [], server = steps.length ? { step: Math.max(...steps.map((s) => s.step)), gap: Math.max(...steps.map((s) => s.gap)), patch: Math.max(...steps.map((s) => s.patch)) } : undefined;
  const longs = r.frames.map((f, i) => ({ ...f, i })).filter((f) => f.raw > 12).sort((a, b) => b.raw - a.raw).slice(0, 6).map((f) => { const b = r.frames[f.i - 1]; return { after_ms: Math.round(f.t - from), raw: f1(f.raw), script_before: f1(b?.script), gpu_before: f1(b?.gpu), made: b?.made, programs: f.programs, freed_MB: f1(((b?.heap ?? 0) - f.heap) / 1e6), near: r.marks.filter(([t]) => t > f.t - f.raw - 60 && t < f.t + 10).map(([, m]) => m).slice(0, 6), loaf: r.long.find((l) => l.at < f.t && l.at + l.ms > f.t - f.raw)?.scripts }; });
  const row = { scene, round, met: met.t > 0, ours: r.marks.some(([, m]) => /^(ult call|able|ult on)/.test(m)), works: r.works.join(' '), /** when the powers were called and took hold, in ms after */ moments: r.marks.filter(([, m]) => /^(ult|able) /.test(m)).map(([t, m]) => `${m} ${Math.round(t - from)}`).slice(0, 8), quiet, both, sharp: [r.frames[0]?.sharp, r.frames.at(-1)?.sharp], width: r.size, programs: [r.frames[0]?.programs, r.frames.at(-1)?.programs], server, load: f1(loadavg()[0]), longs, ...(process.env.WEIGH ? { weighed: (await p.evaluate(() => window.weighed)).map(([t, ...o]) => [f1((t - from) / 1000), ...o]) } : {}) };
  rows.push(row); const { longs: _, weighed: __, quiet: q, both: b, ...o } = row;
  console.log(`\n${scene} ${round}  ${JSON.stringify(o)}\n   quiet ${JSON.stringify(q)}\n   both  ${JSON.stringify(b)}`); for (const l of longs) console.log(`     ${JSON.stringify(l)}`);
  if (process.env.WEIGH) { const w = row.weighed; console.log(`   a picture costs, in ms, by seconds after: ${w.map(([t, ms, on, calls]) => `${t}: ${ms}${on ? ` (${on}; ${calls})` : ''}`).join(', ')}`); }
}
if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT });
if (process.env.OUT) appendFileSync(process.env.OUT, `${rows.map((r) => JSON.stringify(r)).join('\n')}\n`);
if (faults.length) console.log('faults', [...new Set(faults)].slice(0, 6));
const bad = rows.filter((r) => !r.met || (MOST && r.both.max > MOST)); if (MOST) console.log(bad.length ? `TOO LONG, over ${MOST} ms, or never came: ${bad.map((r) => `${r.scene} ${r.round}: ${r.met ? r.both.max : 'no power of hers'}`).join(', ')}` : `No frame over ${MOST} ms.`);
clearInterval(moving); await browser.close(); await others?.close(); line.close(); process.exit(MOST && bad.length ? 1 : 0);
