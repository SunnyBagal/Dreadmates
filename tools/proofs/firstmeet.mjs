// A first visit played on: how long the page stands still when the storm, lightning, the tornado, the volcano and the great fog are met for the first time. Every shader is new to the page, as in tools/cold.mjs.
// `hurry` presses each button the moment it opens, `leisure` looks about for 25 s first.
//   PORT=3106 CLIENT=5706 OUT=<folder> DM_LONG=12 tools/turn.sh alone tools/with.sh node tools/proofs/firstmeet.mjs [hurry|leisure]
import { chromium } from '@playwright/test';
import { CINDERHORN as FIREISLE, HERO, HEROES } from '../../shared/src/index.ts';
const PORT = process.env.PORT, URL_ = process.env.URL, LONG = 34, wait = (ms) => new Promise((r) => setTimeout(r, ms)); let bad = 0;
const smoke = HEROES.find((h) => h.id === HERO.SMOKE).name;
for (const how of process.argv[2] ? [process.argv[2]] : ['hurry', 'leisure']) {
  const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }), p = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage(), faults = [];
  p.on('pageerror', (e) => faults.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') faults.push(m.text().slice(0, 300)); });
  await p.addInitScript((n) => {
    const G = WebGL2RenderingContext.prototype, { shaderSource, linkProgram } = G; window.beats = []; window.links = [];
    G.shaderSource = function (s, text) { const at = text.lastIndexOf('}'), out = /gl_Position/.test(text) ? 'gl_Position.x' : /out\s+(?:highp\s+)?vec4\s+pc_fragColor/.test(text) ? 'pc_fragColor.r' : ''; return shaderSource.call(this, s, out && at > 0 ? `${text.slice(0, at)}\nif (${out} == ${n}) ${out} = ${(n / 3).toFixed(4)};\n}` : text); };
    G.linkProgram = function (q) { window.links.push(performance.now()); return linkProgram.call(this, q); };
    const beat = () => { window.beats.push(performance.now()); requestAnimationFrame(beat); }; requestAnimationFrame(beat);
  }, 1000 + Math.random() * 1e6);
  await p.goto(`${URL_}/?test=1&choose=1&check=0&dpr=1&seed=5&storm=0&mates=0&ship=4&hour=11&port=${PORT}`);
  const now = () => p.evaluate(() => performance.now()), deck = p.locator('.choose-bar .main');
  await p.waitForFunction(() => { const e = document.getElementById('board'); return e && !e.disabled; }, null, { timeout: 120000 }); if (how === 'leisure') await wait(5000); await p.locator('#board').click(); const opened = await now();
  await p.locator(`.take[aria-label="Play as ${smoke}"]`).click(); const grey = await deck.isDisabled(); if (how === 'leisure') await wait(20_000);
  await p.waitForFunction(() => !document.querySelector('.choose-bar .main').disabled, null, { timeout: 120000 }); await p.screenshot({ path: `${process.env.OUT}first-${how}-choosing.png` }); await deck.click(); const on = await now();
  console.log(`${how}: the button pressed at ${Math.round(opened)} ms, "Go aboard" ${grey ? 'grey at first, ' : ''}pressed at ${Math.round(on)} ms`);
  const part = async (name, from) => { const r = await p.evaluate((from) => { const f = window.beats.slice(1).map((t, i) => [window.beats[i], t - window.beats[i]]).filter(([t]) => t >= from); return { n: f.length, long: f.filter(([, d]) => d > 34).map(([t, d]) => `${Math.round(d)} at +${Math.round(t - from)}`), worst: Math.max(...f.map(([, d]) => d)), links: window.links.filter((t) => t >= from).length }; }, from); const ok = r.worst < 50; if (!ok) bad++; console.log(`${ok ? 'yes' : 'NO '}  ${how}, ${name}: longest frame ${Math.round(r.worst)} ms of ${r.n}, over ${LONG} ms: ${r.long.join(', ') || 'none'}; shaders built meanwhile ${r.links}`); };
  await part('first steps on deck', (await wait(4000), on));
  const send = (m) => p.evaluate((m) => window.__dm.net().room.send('test', m), m), look = (yaw, pitch = 0) => p.evaluate(([y, q]) => { window.__dm.controls.yaw = y; window.__dm.controls.pitch = q; }, [yaw, pitch]);
  const meet = async (name, set, then, ms) => { if (set) { await set(); await wait(3500); } const from = await now(); await then(); await wait(ms); await p.screenshot({ path: `${process.env.OUT}first-${how}-${name}.png` }); await part(name, from); };
  await meet('raider', () => send({ at: [-120, 480, 0], anchor: 1, sail: 0, speed: 0, holdFire: true }), async () => { await send({ foe: { far: 45, bearing: 1.57, heading: 0 } }); await look(1.57); }, 5000);
  await meet('great fog', () => send({ ult: 100, whole: true }), () => p.keyboard.press('KeyX', { delay: 60 }), 6000);
  await meet('storm', async () => { await wait(12_000); await look(0, 0.1); }, () => send({ storm: 1 }), 7000);
  await meet('lightning', async () => {}, () => send({ bolt: 1 }), 11_000);
  await meet('tornado', async () => {}, () => send({ tornado: 130 }), 8000);
  await meet('volcano', async () => { await send({ storm: 0, at: [FIREISLE.x - FIREISLE.r - 16, FIREISLE.z, Math.PI / 2], anchor: 1, sail: 0, speed: 0 }); await look(0, 0.2); await p.evaluate(() => { const n = window.__dm.net(), f = n.onBattle; window.rocks = 0; n.onBattle = (k, m) => { if (k === 'rock') window.rocks++; return f(k, m); }; }); }, () => send({ volcano: 1 }), 14_000);
  const rocks = await p.evaluate(() => window.rocks); if (!rocks) bad++; console.log(`${rocks ? 'yes' : 'NO '}  ${how}: ${rocks} rocks thrown by the volcano meanwhile`);
  if (faults.length) { bad++; console.log(`NO   ${how}: ${faults.join(' | ')}`); } await b.close();
}
console.log(bad ? `${bad} faults` : 'Nothing wrong but what the pictures show.'); process.exit(bad ? 1 : 0);
