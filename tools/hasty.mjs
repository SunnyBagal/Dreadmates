// Somebody new and in a hurry: presses the button the moment it opens, turns through every pirate and both pages while the rest is still
// being made, and goes on deck as soon as they may. Prints every long frame on the way. Shaders are new to the page, as in tools/cold.mjs.
// SLOW=4 makes the processor four times slower, LONG=50 is the least that counts in ms, GUEST=1 joins a running game by its link.
// URL=http://localhost:<client> PORT=<server> node tools/hasty.mjs [rounds]
import { chromium } from '@playwright/test';
const URL_ = process.env.URL, PORT = process.env.PORT, slow = Number(process.env.SLOW ?? 1), LONG = Number(process.env.LONG ?? 50);
if (!PORT || !URL_) { console.error('Say which page and which server: URL=http://localhost:<port> PORT=<port> node tools/hasty.mjs'); process.exit(1); }
const page = `${URL_}/?test=1&choose=1&check=0&dpr=1&seed=5&port=${PORT}`;
for (let r = 0; r < Number(process.argv[2] ?? 2); r++) {
  const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
  let room = '';
  if (process.env.GUEST) { const h = await (await b.newContext({ viewport: { width: 320, height: 200 } })).newPage(); await h.goto(page); await h.waitForFunction(() => window.__dm?.ready(), null, { timeout: 120000 }); room = `&room=${new URL(h.url()).searchParams.get('room')}`; }
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 } }), p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('FAULT', e.message)); p.on('console', (m) => { if (m.type() === 'error') console.log('FAULT', m.text()); });
  await p.addInitScript((n) => {
    const G = WebGL2RenderingContext.prototype, { shaderSource, linkProgram } = G, beats = window.beats = []; window.links = []; window.does = [];
    G.shaderSource = function (s, text) {
      const at = text.lastIndexOf('}'), out = /gl_Position/.test(text) ? 'gl_Position.x' : /out\s+(?:highp\s+)?vec4\s+pc_fragColor/.test(text) ? 'pc_fragColor.r' : '';
      return shaderSource.call(this, s, out && at > 0 ? `${text.slice(0, at)}\nif (${out} == ${n}) ${out} = ${(n / 3).toFixed(4)};\n}` : text);
    };
    G.linkProgram = function (q) { window.links.push(performance.now()); return linkProgram.call(this, q); };
    // What the page waits for the graphics side with, frame by frame.
    window.waits = []; for (const k of ['getProgramParameter', 'getProgramInfoLog', 'getActiveUniform', 'getActiveAttrib', 'getUniformLocation', 'getAttribLocation', 'readPixels']) { const f = G[k]; G[k] = function (...a) { const t = performance.now(), v = f.apply(this, a), d = performance.now() - t; if (d > 1) window.waits.push([t, d, k]); return v; }; }
    let step = 0, next = 0, board, go; const press = (e, what) => { window.does.push([performance.now(), what]); e.click(); };
    const beat = () => {
      const now = performance.now(); beats.push(now); requestAnimationFrame(beat);
      board ??= document.getElementById('board'); go ??= document.querySelector('.choose-bar .main');
      if (!board || !go || now < next || step < 0) return;
      if (!step) { if (!board.disabled) { step = 1; next = now + 120; press(board, 'board'); } return; }
      if (!go.disabled) { step = -1; return press(go, 'deck'); }
      const cards = [...document.querySelectorAll('.pirates .card')], k = step++ % 14; next = now + 120;
      if (k < 10) { window.does.push([now, `turn ${k}`]); cards[k].dispatchEvent(new PointerEvent('pointerenter')); }
      else if (k === 10) press(document.querySelector('[data-page=ships]'), 'ships'); else if (k === 13) press(document.querySelector('[data-page=heroes]'), 'pirates');
    };
    requestAnimationFrame(beat);
  }, 1000 + Math.random() * 1e6);
  if (slow > 1) await (await ctx.newCDPSession(p)).send('Emulation.setCPUThrottlingRate', { rate: slow });
  await p.goto(page + room);
  await p.waitForFunction(() => window.does.some(([, w]) => w === 'deck'), null, { timeout: 180000 });
  await p.waitForTimeout(3000);
  const { at, beats, links, does, waits } = await p.evaluate(() => ({ at: Object.fromEntries(['shown', 'open', 'drawn'].map((s) => [s, performance.getEntriesByName(`dm:${s}`)[0].startTime])), beats: window.beats, links: window.links, does: window.does, waits: window.waits }));
  const deck = does.at(-1)[0], frames = beats.slice(1).map((t, i) => [beats[i], t - beats[i]]);
  const part = (name, from, to) => {
    const f = frames.filter(([t]) => t >= from && t < to), d = f.map(([, x]) => x).sort((x, y) => x - y), long = f.filter(([, x]) => x >= LONG);
    console.log(`  ${name.padEnd(9)} ${Math.round(to - from)} ms, ${f.length} frames, middle ${Math.round(d[d.length >> 1] ?? 0)}, longest ${Math.round(d.at(-1) ?? 0)}; over ${LONG}: ${long.map(([t, x]) => `${Math.round(x)} at +${Math.round(t - from)} [${waits.filter(([w]) => w >= t && w < t + x).map(([, d, k]) => `${k.replace('getProgram', '').replace('getActive', '')} ${Math.round(d)}`).join(' ')}] (${does.filter(([w]) => w <= t + x).at(-1)?.[1] ?? ''})`).join(', ') || 'none'}`);
  };
  console.log(`round ${r + 1}: shown ${Math.round(at.shown)}, open ${Math.round(at.open)}, all ready ${Math.round(at.drawn)}, on deck ${Math.round(deck)}; shaders made after that ${links.filter((t) => t > at.drawn).length}`);
  part('title', at.shown + 1, at.open); part('choosing', at.open, deck); part('on deck', deck, beats.at(-1));
  await b.close();
}
