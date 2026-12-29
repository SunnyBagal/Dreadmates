// One view at many hours, and one rock from many distances, for catching anything that jumps.
// node tools/sweep.mjs hours 19 19.5 20 ...   |   node tools/sweep.mjs rock 60 100 140 ...   Pictures go to .shots/sweep-*.png
import { chromium } from '@playwright/test';
const OUT = process.env.OUT ?? new URL('../.shots/', import.meta.url).pathname, URL_ = process.env.URL, PORT = process.env.PORT;
if (!URL_ || !PORT) { console.error('Say which game: URL=http://localhost:<client port> PORT=<server port>. 5173 and 2567 are the game people play on.'); process.exit(1); }
const [what, ...list] = process.argv.slice(2), values = list.map(Number), LANES = 4;
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
await Promise.all(Array.from({ length: LANES }, async (_, lane) => {
  const p = await (await browser.newContext({ viewport: { width: 960, height: 540 } })).newPage();
  await p.goto(`${URL_}/?test=1&seed=7&storm=${process.env.STORM ?? 0}&hour=23&dpr=1&port=${PORT}`);
  await p.waitForFunction(() => window.__dm?.ready(), null, { timeout: 60000 });
  await p.evaluate(() => { const d = window.__dm; d.board(); d.stats.toggle(); document.getElementById('hud').style.visibility = 'hidden'; d.net().room.send('test', { at: [0, 0, 0] }); });
  for (let i = lane; i < values.length; i += LANES) {
    const v = values[i];
    await p.evaluate(([what, v]) => { const d = window.__dm;
      if (what === 'hours') { d.net().room.send('test', { hour: v }); d.cam({ ship: true, from: { x: -11, y: 5, z: -13 }, to: { x: 3, y: 5, z: 4 } }); }
      else d.cam({ ship: false, from: { x: 250, y: 5, z: 20 - 15 - v }, to: { x: 250, y: 9, z: 20 } });
    }, [what, v]);
    await p.waitForTimeout(900);
    const n = String(i).padStart(2, '0');
    await p.screenshot({ path: `${OUT}sweep-${what}-${n}.png` });
    console.log(n, v, await p.evaluate(() => { const d = window.__dm; return `calls ${d.stats.calls} tris ${d.stats.triangles} rocks drawn ${d.parts().rocks.children.filter((o) => o.visible).length}`; }));
  }
}));
await browser.close();
