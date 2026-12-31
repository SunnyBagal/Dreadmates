// Every long frame while a hero's ultimate plays, and what the page was at: URL=... PORT=... node tools/hitch-whale.mjs [hero] [times]
import { chromium } from '@playwright/test';
const [hero = '9', times = '3'] = process.argv.slice(2), b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
for (let k = 0; k < Number(times); k++) {
  const p = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  await p.goto(`${process.env.URL}/?test=1&seed=7&storm=0&hour=11&hero=${hero}&port=${process.env.PORT}`); await p.waitForFunction(() => window.__dm?.ready(), null, { timeout: 60000 }); await p.evaluate(() => window.__dm.board());
  await p.evaluate(() => window.__dm.net().room.send('test', { at: [0, 0, 0], anchor: 1, holdFire: true, foe: { far: 42, bearing: 1.57, heading: 0 } })); await p.waitForTimeout(700);
  await p.evaluate(() => window.__dm.net().room.send('test', { place: [1.2, 1.5, 0.6], ult: 100 })); await p.waitForTimeout(2000);
  await p.evaluate(() => {
    const d = window.__dm, a = d.abilities, out = window.out = { frames: [], told: [] }, real = a.told.bind(a), draw = d.renderer.render.bind(d.renderer); let gpu = 0, was = performance.now();
    a.told = (t, m) => { const s = performance.now(); real(t, m); out.told.push([Math.round(s), t, m.k, +(performance.now() - s).toFixed(1)]); };
    d.renderer.render = (...x) => { const s = performance.now(); draw(...x); gpu += performance.now() - s; };
    new PerformanceObserver((l) => { for (const e of l.getEntries()) out.told.push([Math.round(e.startTime), 'long task', e.name, Math.round(e.duration)]); }).observe({ entryTypes: ['longtask'] });
    new PerformanceObserver((l) => { for (const e of l.getEntries()) if (e.duration > 60) out.told.push([Math.round(e.startTime), 'slow frame', Math.round(e.duration), `render from ${Math.round(e.renderStart - e.startTime)}`, ...e.scripts.map((x) => `${x.invoker} ${x.sourceFunctionName} ${Math.round(x.duration)}`)]); }).observe({ type: 'long-animation-frame' });
    const f = () => { const n = performance.now(); if (n - was > 25) out.frames.push([Math.round(n), `${Math.round(n - was)} ms`, `render ${gpu.toFixed(1)}`, `programs ${d.renderer.info.programs.length}`, `geometries ${d.renderer.info.memory.geometries}`]); gpu = 0; was = n; requestAnimationFrame(f); }; f();
    const f0 = d.fight().foes[0].pose, e = d.camera.position; d.controls.yaw = Math.atan2(f0.x - e.x, f0.z - e.z); d.controls.pitch = 0;
  });
  await p.waitForTimeout(3000); await p.evaluate(() => window.out.told.push([Math.round(performance.now()), 'pressed'])); await p.keyboard.press('x'); await p.waitForTimeout(3000); console.log(k, 'standing', JSON.stringify(await p.evaluate(() => { const v = window.__dm.net().voyage; return [v.calling.hero, [...v.ults], [...v.works].map((w) => w.kind).filter((x) => x)]; })));
  await p.waitForTimeout(6000); console.log(k, JSON.stringify(await p.evaluate(() => window.out))); await p.context().close();
}
await b.close();
