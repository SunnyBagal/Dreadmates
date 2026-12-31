// Every shader the game asks for before it opens: how many there are, what each is for, and which differ only a little.
// What a first visit waits for is mostly the number of different fragment shaders: about 50 ms each for the big kind.
// Counts do not depend on how busy the machine is. URL=http://localhost:<client> PORT=<server> node tools/shaders.mjs [ship level]
import { chromium } from '@playwright/test';
const URL_ = process.env.URL, PORT = process.env.PORT, ship = Number(process.argv[2] ?? 1);
if (!PORT || !URL_) { console.error('Say which page and which server: URL=http://localhost:<port> PORT=<port> node tools/shaders.mjs'); process.exit(1); }
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await browser.newPage({ viewport: { width: 960, height: 540 } });
await p.goto(`${URL_}/?test=1&dpr=0.5&seed=5&ship=${ship}&port=${PORT}${process.env.QUERY ?? ''}`);
await p.waitForFunction(() => window.__dm?.ready(), null, { timeout: 120000 });
const r = await p.evaluate(() => {
  const { renderer } = window.__dm, g = renderer.getContext();
  // Which hero's pictures ask for it, and whether anything else does.
  const whose = new Map(), views = window.__dm.abilities.views, HEROES = ['', 'Rook', 'Ember', 'Nix', 'Tully', 'Gale', 'Silk', 'Saffron', 'Juno', 'Marlow', 'Smoke'];
  let scene = window.__dm.parts().sky; while (scene.parent) scene = scene.parent;
  scene.traverse((o) => { if (!o.material) return; let by = 'others'; for (let a = o; a; a = a.parent) for (const k in views) if (views[k].group === a) by = HEROES[k];
    for (const m of [o.material].flat()) for (const q of renderer.properties.get(m).programs?.values() ?? []) { let n = whose.get(q); if (!n) whose.set(q, (n = {})); n[by] = (n[by] ?? 0) + 1; } });
  return renderer.info.programs.map((q) => {
    const [vs, fs] = g.getAttachedShaders(q.program).map((s) => g.getShaderSource(s).length);
    return { type: q.type, name: q.name, key: q.cacheKey, used: q.usedTimes, vs, fs, whose: Object.entries(whose.get(q) ?? {}).map(([k, n]) => `${k} ${n}`).join(', ') };
  });
});
// The long key lists every switch a material can have. Show only those that differ from the commonest one of its type.
const rows = r.map((q) => ({ ...q, bits: q.key.split(',') }));
const custom = (q) => q.bits.at(-1).slice(0, 40).replace(/\s+/g, ' ');
// Being drawn many at a time (1) or on bones (32) only changes the cheap half of a shader, the part for corners.
const half = (q) => [...q.bits.slice(0, -3), q.bits.at(-3) & ~1, q.bits.at(-2) & ~32, q.bits.at(-1)].join();
console.log(`${rows.length} programs, ${new Set(rows.map(half)).size} of them different in the costly half (${new Set(rows.filter((q) => q.fs > 60000).map(half)).size} of the big kind), ${(rows.reduce((n, q) => n + q.vs + q.fs, 0) / 1e6).toFixed(2)} MB of shader text`);
const by = {}; for (const q of rows) (by[q.type] ??= []).push(q);
for (const [t, list] of Object.entries(by)) { console.log(`\n${t}: ${list.length}`); for (const q of list) console.log(`  ${(q.vs + q.fs) / 1000 | 0}k x${q.used}  ${custom(q)}  ${q.bits.slice(-6, -1).join(' ').replace(/\s+/g, ' ').slice(0, 90)}  ${q.whose}`); }
await browser.close();
