// The same still scenes, drawn exactly alike each time, to compare before and after a change that should alter nothing.
// URL=... PORT=... node tools/looks.mjs <folder>      then: node tools/looks.mjs <folder> <other folder>   to compare
import { chromium } from '@playwright/test';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { ISLANDS, SHIPS, berthOf } from '../shared/src/index.ts';
const [dir, other] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
if (other) {
  const p = await browser.newPage();
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.png'))) {
    const [a, b] = [dir, other].map((d) => `data:image/png;base64,${readFileSync(`${d}/${f}`).toString('base64')}`);
    const r = await p.evaluate(async ([a, b]) => { const get = async (u) => { const i = new Image(); i.src = u; await i.decode(); const c = new OffscreenCanvas(i.width, i.height), g = c.getContext('2d'); g.drawImage(i, 0, 0); return g.getImageData(0, 0, i.width, i.height).data; }; const [x, y] = [await get(a), await get(b)]; let sum = 0, off = 0; for (let i = 0; i < x.length; i += 4) { const d = Math.max(Math.abs(x[i] - y[i]), Math.abs(x[i + 1] - y[i + 1]), Math.abs(x[i + 2] - y[i + 2])); sum += d; if (d > 12) off++; } return { mean: +(sum / (x.length / 4)).toFixed(2), changed: `${(off / (x.length / 4) * 100).toFixed(2)}%` }; }, [a, b]);
    console.log(f, JSON.stringify(r));
  }
} else {
  mkdirSync(dir, { recursive: true });
  const URL_ = process.env.URL, PORT = process.env.PORT;
  for (const hour of [18, 23]) {
    const p = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    // Nothing random.
    await p.addInitScript(() => { let s = 1; Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647; });
    await p.goto(`${URL_}/?test=1&seed=5&storm=0&dpr=1&pace=0&hour=${hour}&port=${PORT}`);
    await p.waitForFunction(() => window.__dm?.ready(), null, { timeout: 60000 });
    const shot = async (name, set, cam) => {
      await p.evaluate(([set, cam]) => { const d = window.__dm; d.board(); d.net().room.send('test', set); d.cam(cam); document.querySelectorAll('body > *:not(canvas)').forEach((e) => { e.style.visibility = 'hidden'; }); }, [set, cam]);
      await p.waitForTimeout(1500);
      // Stop the shared clock at one moment, with the ships at rest in one place, and let everything settle there.
      const url = await p.evaluate(async () => {
        const d = window.__dm, tl = d.net().timeline, T = tl.now;
        T[0] = Math.floor(T[0] / 30) * 30 + 15; T[1] = 0; T[2] = T[3] = T[4] = T[5] = 0; T[7] = T[8] = T[9] = 0; T[10] = 1;
        if (T[12]) { T[13] = 24; T[14] = 0; T[15] = 0; T[16] = 0; T[17] = 0; T[18] = 0; T[19] = 1; T[20] = 0; }
        tl.update = () => {};
        await new Promise((r) => setTimeout(r, 2500));
        d.draw();
        const u = d.renderer.domElement.toDataURL('image/png');
        delete tl.update;
        return u;
      });
      writeFileSync(`${dir}/${name}-${hour}.png`, Buffer.from(url.split(',')[1], 'base64'));
    };
    await shot('deck', { at: [0, 0, 0], holdFire: true, sail: 0, anchor: 1, speed: 0 }, { ship: true, from: { x: 1.5, y: 5.2, z: -7.5 }, to: { x: 0, y: 2, z: 6 } });
    await shot('hold', { flood: 0.25 }, { ship: true, from: { x: 0.6, y: 0.9, z: 3.5 }, to: { x: 0, y: 0, z: -4 } });
    await shot('side', { flood: 0 }, { ship: true, from: { x: 13, y: 3, z: 5 }, to: { x: 0, y: 1.5, z: 0 } });
    await shot('keel', { flood: 0 }, { ship: true, from: { x: 9, y: -7, z: 6 }, to: { x: 0, y: 0, z: 0 } });
    await shot('foe', { foe: { far: 24, bearing: 1.5, heading: 0 }, holdFire: true }, { ship: true, from: { x: 5, y: 5, z: -4 }, to: { x: 24, y: 2, z: 2 } });
    // The ship lies off to one side here, so what moves her a little does not show.
    for (const [name, i] of [['harbour', 0], ['lair', 3]]) { const l = ISLANDS[i], b = berthOf(l, SHIPS[0].beam); await shot(name, { foe: undefined, at: [b.x, b.z, b.heading], anchor: 1 }, { ship: false, from: { x: l.x + l.side * 48, y: 11, z: l.z + 22 }, to: { x: l.x, y: 3, z: l.z } }); }
    await shot('below', {}, { ship: true, from: { x: 9, y: -4.5, z: 6 }, to: { x: 0, y: -2, z: 0 } });
    await p.close();
  }
}
await browser.close();
