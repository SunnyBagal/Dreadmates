// Where the triangles and draw calls go: everything drawn in one frame, biggest first, in a few views.
// node tools/triangles.mjs [view ...]   URL, PORT and HOUR (0 to 24) come from the environment. FULL=1 lists every mesh.
import { chromium } from '@playwright/test';
import { ISLANDS, SHIPS, berthOf } from '../shared/src/index.ts';
const URL_ = process.env.URL, PORT = process.env.PORT, HOUR = process.env.HOUR;
if (!URL_ || !PORT) { console.error('Say which game: URL=http://localhost:<client port> PORT=<server port>. 5173 and 2567 are the game people play on.'); process.exit(1); }
const isle = (i, back, up) => { const k = ISLANDS[i], b = berthOf(k, SHIPS[0].beam); return { at: [b.x, b.z, b.heading], from: { x: b.x + k.side * back, y: up, z: b.z + 14 }, to: { x: k.x, y: 3, z: k.z } }; };
const VIEWS = {
  berth: { at: isle(0, 0, 0).at }, home: isle(0, 34, 9), treasure: isle(1, 34, 9), trader: isle(2, 34, 9), lair: isle(3, 60, 9),
  // From behind the island, looking back over it at the ship, the rocks and the open sea.
  homeback: { ...isle(0, 0, 0), from: { x: -105, y: 14, z: -418 }, to: { x: 0, y: 2, z: -390 } },
  sea: { at: [0, 0, 0] }, helm: { at: [0, 0, 0], third: true },
  fight: { at: [0, 0, 0], foe: { far: 38, bearing: 0.7, heading: 0 }, from: { x: -14, y: 6, z: -16 }, to: { x: 12, y: 2, z: 14 } },
  // Two raiders, one off each bow, and both in the picture.
  pair: { at: [0, 0, 0], foe: { far: 38, bearing: 0.5, heading: 0 }, foe2: { far: 46, bearing: -0.3, heading: 0.4 }, from: { x: -4, y: 9, z: -22 }, to: { x: 4, y: 2, z: 20 } },
};
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
async function one(name) {
  const v = VIEWS[name], p = await (await browser.newContext({ viewport: { width: 1600, height: 900 } })).newPage();
  await p.goto(`${URL_}/?test=1&seed=7&storm=0&dpr=1&port=${PORT}${HOUR ? `&hour=${HOUR}` : ''}`);
  await p.waitForFunction(() => window.__dm?.ready(), null, { timeout: 30000 });
  await p.evaluate((v) => { const d = window.__dm; d.board(); d.net().room.send('test', { at: v.at, holdFire: true, ...(v.foe ? { foe: v.foe } : {}), ...(v.foe2 ? { foe2: v.foe2 } : {}), ...(v.third ? { station: 1 } : {}) }); if (v.third) d.thirdPerson(true); if (v.from) d.cam({ ship: false, from: v.from, to: v.to }); }, v);
  await p.waitForTimeout(3000);
  const r = await p.evaluate(() => {
    const d = window.__dm, r = d.renderer, parts = Object.entries(d.parts()), was = r.renderBufferDirect, out = {}, at = {};
    r.renderBufferDirect = (cam, scene, geo, mat, obj, group) => {
      const t = r.info.render.triangles, c = r.info.render.calls;
      was(cam, scene, geo, mat, obj, group);
      let o = obj, part = 'other';
      for (let q = obj; q; q = q.parent) { const hit = parts.find(([, x]) => x === q); if (hit) { part = hit[0]; break; } o = q; }
      const n = r.info.render.triangles - t, k = `${part}/${obj.name || o.name || (obj.isSkinnedMesh ? 'crew' : '?')}${scene ? '' : ' (shadow)'}`;
      (out[k] ??= [0, 0]); out[k][0] += n; out[k][1] += r.info.render.calls - c;
      const g = `${part}${scene ? '' : ' (shadow)'}`; (at[g] ??= [0, 0]); at[g][0] += n; at[g][1] += r.info.render.calls - c;
    };
    r.info.reset(); d.draw();
    r.renderBufferDirect = was;
    return { total: [r.info.render.triangles, r.info.render.calls], at, out };
  });
  const line = (o, min) => Object.entries(o).filter(([, a]) => a[0] >= min).sort((a, b) => b[1][0] - a[1][0]).map(([k, a]) => `${k} ${(a[0] / 1000).toFixed(1)}k/${a[1]}`).join(', ');
  console.log(`${name}: ${(r.total[0] / 1000).toFixed(0)}k triangles, ${r.total[1]} calls\n   ${line(r.at, 100)}${process.env.FULL ? `\n   ${line(r.out, 500)}` : ''}`);
  await p.context().close();
}
const list = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(VIEWS);
for (let i = 0; i < list.length; i += 3) await Promise.all(list.slice(i, i + 3).map(one));
await browser.close();
