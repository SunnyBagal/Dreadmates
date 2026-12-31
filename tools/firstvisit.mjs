// Where a first visit goes: every shader the page builds, when it was asked for, when it was ready, and what each frame behind the
// title cost. Each page's shaders are new to it, as in tools/cold.mjs with FRESH=1.
// URL=http://localhost:<client> PORT=<server> node tools/firstvisit.mjs [rounds] [list: 1]
import { chromium } from '@playwright/test';
const PORT = process.env.PORT, URL_ = process.env.URL, rounds = Number(process.argv[2] ?? 2), list = process.argv[3] === '1';
if (!PORT || !URL_) { console.error('Say which page and which server: URL=http://localhost:<port> PORT=<port> node tools/firstvisit.mjs'); process.exit(1); }
const STEPS = ['code', 'files', 'joined', 'ship', 'islands', 'built', 'shown', 'drawn'];
for (let r = 0; r < rounds; r++) {
  const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
  const p = await (await b.newContext({ viewport: { width: 960, height: 540 } })).newPage();
  p.on('pageerror', (e) => console.log('fault', e.message));
  await p.addInitScript((n) => {
    const G = WebGL2RenderingContext.prototype, now = () => performance.now(), { shaderSource, linkProgram, attachShader, getProgramParameter, readPixels } = G;
    const made = window.made = [], of = new Map(), DONE = 0x91B1; window.peeps = [];
    G.shaderSource = function (s, text) {
      s.name_ = /#define SHADER_TYPE (\S+)/.exec(text)?.[1] ?? "own"; s.size_ = text.length;
      const at = text.lastIndexOf('}'), out = /gl_Position/.test(text) ? 'gl_Position.x' : /out\s+(?:highp\s+)?vec4\s+pc_fragColor/.test(text) ? 'pc_fragColor.r' : '';
      if (out && at > 0) text = `${text.slice(0, at)}\nif (${out} == ${n}) ${out} = ${(n / 3).toFixed(4)};\n}`;
      return shaderSource.call(this, s, text);
    };
    G.attachShader = function (p, s) { (p.parts_ ??= []).push(s); return attachShader.call(this, p, s); };
    G.linkProgram = function (p) {
      const e = { name: p.parts_.map((s) => s.name_).pop(), size: p.parts_.reduce((a, s) => a + s.size_, 0), asked: now(), ready: 0 };
      made.push(e); of.set(p, e); this.getExtension('KHR_parallel_shader_compile');
      linkProgram.call(this, p);
      const look = () => { if (getProgramParameter.call(this, p, DONE)) e.ready = now(); else setTimeout(look, 4); };
      setTimeout(look, 0);
    };
    G.readPixels = function (...a) { const t = now(); readPixels.apply(this, a); window.peeps.push([t, now() - t]); };
  }, 1000 + Math.random() * 1e6);
  await p.goto(`${URL_}/?test=1&dpr=0.5&seed=5&port=${PORT}`);
  await p.waitForFunction(() => window.__dm?.ready(), null, { timeout: 120000 });
  const { at, made, peeps } = await p.evaluate((steps) => ({ at: Object.fromEntries(steps.map((s) => [s, Math.round(performance.getEntriesByName(`dm:${s}`)[0]?.startTime ?? -1)])), made: window.made, peeps: window.peeps }), STEPS);
  console.log(`round ${r + 1}`, JSON.stringify(at), `${made.length} programs`);
  const wait = peeps.filter(([t]) => t >= at.shown && t <= at.drawn);
  console.log(`behind the title: ${wait.length} frames, waiting for the chip ${Math.round(wait.reduce((a, [, d]) => a + d, 0))} ms of ${at.drawn - at.shown}; longest ${wait.map(([, d]) => Math.round(d)).sort((a, b) => b - a).slice(0, 12)}`);
  console.log(`ready by "shown" ${made.filter((m) => m.ready && m.ready <= at.shown).length}, last ready ${Math.round(Math.max(...made.map((m) => m.ready)))}`);
  if (list) for (const m of made.sort((a, b) => a.ready - b.ready)) console.log(`${String(Math.round(m.asked)).padStart(6)} ${String(Math.round(m.ready)).padStart(6)} ${String(m.size).padStart(7)}  ${m.name}`);
  await b.close();
}
