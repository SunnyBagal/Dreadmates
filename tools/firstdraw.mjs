// What each shader costs the first time it is drawn, on a machine that has never seen it. `compileAsync` does not cover this part:
// the graphics chip's own compiler only runs when a shader first meets the thing it draws.
// URL=http://localhost:<client> PORT=<server> node tools/firstdraw.mjs [ship level]
import { chromium } from '@playwright/test';
import { loadavg } from 'node:os';
const URL_ = process.env.URL, PORT = process.env.PORT, ship = Number(process.argv[2] ?? 1);
if (!PORT || !URL_) { console.error('Say which page and which server: URL=http://localhost:<port> PORT=<port> node tools/firstdraw.mjs'); process.exit(1); }
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await browser.newPage({ viewport: { width: 960, height: 540 } });
await p.addInitScript((n) => {
  const G = WebGL2RenderingContext.prototype, source = G.shaderSource, use = G.useProgram, link = G.linkProgram, px = new Uint8Array(4), seen = new Map(), at = new Map();
  let now;
  window.first = seen; window.linked = at;
  G.shaderSource = function (s, text) {
    const end = text.lastIndexOf('}'), out = /gl_Position/.test(text) ? 'gl_Position.x' : /out\s+(?:highp\s+)?vec4\s+pc_fragColor/.test(text) ? 'pc_fragColor.r' : '';
    return source.call(this, s, out && end > 0 ? `${text.slice(0, end)}\nif (${out} == ${n}) ${out} = ${(n / 3).toFixed(4)};\n}` : text);
  };
  G.linkProgram = function (q) { at.set(q, performance.now()); return link.call(this, q); };
  G.useProgram = function (q) { now = q; return use.call(this, q); };
  for (const k of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']) {
    const real = G[k];
    G[k] = function (...a) {
      if (!now || seen.has(now)) return real.apply(this, a);
      const sync = () => this.getError();
      sync(); const t = performance.now(); real.apply(this, a); sync(); seen.set(now, performance.now() - t);
    };
  }
}, 1000 + Math.random() * 1e6);
await p.goto(`${URL_}/?test=1&dpr=0.5&seed=5&ship=${ship}&port=${PORT}${process.env.QUERY ?? ''}`);
await p.waitForFunction(() => window.__dm?.ready(), null, { timeout: 60000 });
const r = await p.evaluate(() => {
  const d = window.__dm, r = d.renderer, who = new Map(), own = new Set(r.info.programs.map((q) => q.program));
  let scene = d.parts().sky; while (scene.parent) scene = scene.parent;
  scene.traverse((o) => { for (const m of [o.material, o.customDepthMaterial].flat()) if (m) for (const q of r.properties.get(m).programs?.values() ?? []) {
    const path = []; for (let x = o; x && x !== scene; x = x.parent) path.unshift(x.name || (x.isSkinnedMesh ? 'crew' : x.type));
    const part = Object.entries(d.parts()).find(([, g]) => { for (let x = o; x; x = x.parent) if (x === g) return true; })?.[0] ?? '';
    (who.get(q.program) ?? who.set(q.program, new Set()).get(q.program)).add(`${part}:${path.slice(-2).join('/')}${o.isInstancedMesh ? '*' : ''}`);
  } });
  return { rows: r.info.programs.map((q) => ({ type: q.type.replace('Mesh', '').replace('Material', ''), key: q.cacheKey.split(',').slice(-1)[0].replace(/\s+/g, ' ').slice(0, 24), ms: Math.round(window.first.get(q.program) ?? -1), who: [...(who.get(q.program) ?? [])].slice(0, 6).join(' ') })), steps: ['built', 'shown', 'drawn'].map((s) => Math.round(performance.getEntriesByName(`dm:${s}`)[0].startTime)), gone: [...window.first.keys()].filter((q) => !own.has(q)).length };
});
const total = r.rows.reduce((n, q) => n + Math.max(0, q.ms), 0);
console.log(`load ${loadavg()[0].toFixed(0)}: ${r.rows.length} programs, first draws take ${total} ms in all; built, shown, drawn at ${r.steps.join(', ')} ms; never drawn: ${r.rows.filter((q) => q.ms < 0).length}`);
for (const q of r.rows.sort((a, b) => b.ms - a.ms)) console.log(`${String(q.ms).padStart(5)} ms  ${q.type.padEnd(9)} ${q.key.padEnd(25)} ${q.who}`);
await browser.close();
