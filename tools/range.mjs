// Can you see them, and can you hit them, at rifle range?  URL=http://localhost:<client> PORT=<server> node tools/range.mjs [see] [hit]
// `see` puts one sheet of pictures in .shots/range.png: 20, 40, 60, 80 and 120 metres across; noon, dusk, night and storm down.
// `swim` does the same for a mate in the water, at noon and by night, in .shots/swim.png.
// `hit` aims the rifle at each of the raider's crew where he is drawn, at each distance, and counts what the server says, then at his drawn edge on both sides, then just clear of him.
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
const OUT = process.env.OUT ?? new URL('../.shots/', import.meta.url).pathname, base = process.env.URL, port = process.env.PORT, tag = process.env.TAG ?? '';
if (!base || !port) { console.error('Say which game: URL=http://localhost:<client port> PORT=<server port>'); process.exit(1); }
mkdirSync(OUT, { recursive: true });
const want = process.argv.slice(2), FAR = [20, 40, 60, 80, 120], LIGHT = [['noon', 11, 0], ['dusk', 20.6, 0], ['night', 1, 0], ['storm', 15, 1]];
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const aboard = async (query, item) => {
  const p = await (await browser.newContext({ viewport: { width: 1600, height: 900 } })).newPage();
  p.on('pageerror', (e) => console.log('FAULT', e.message));
  await p.goto(`${base}/?test=1&dpr=1&port=${port}&seed=7&${query}`);
  await p.waitForFunction(() => window.__dm?.ready(), null, { timeout: 25000 });
  await p.evaluate((n) => {
    const d = window.__dm; d.board(); d.stats.toggle(); d.sway(0); d.controls.item = n;
    window.say = (m) => d.net().room.send('test', m);
    // Eyes on one of them as he is drawn, `up` metres above his feet and `side` metres off his middle.
    window.mark = { i: 0, up: 1.1, side: 0 };
    setInterval(() => { const o = window.swimmer?.(), g = o ? [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, o.x, o.y, o.z] : d.fight().foes[0].crew[window.mark.i].group.matrixWorld.elements, f = d.memory[d.net().slot].feet, dx = g[12] - f.x, dy = g[13] + window.mark.up - f.y - 1.54, dz = g[14] - f.z; d.controls.yaw = Math.atan2(dx, dz) - d.pose.heading + Math.atan2(window.mark.side, Math.hypot(dx, dz)); d.controls.pitch = Math.atan2(dy, Math.hypot(dx, dz)); }, 4);
    window.say({ at: [0, 0, 0], anchor: 1, sail: 0, speed: 0, holdFire: true });
  }, item);
  await p.waitForTimeout(500);
  await p.evaluate(() => window.say({ place: [1.3, 1.5, -0.4] }));
  return p;
};
const put = (p, far) => p.evaluate((f) => window.say({ holdFire: true, loaded: true, foe: { far: f, bearing: 1.5, heading: 0 } }), far);
async function see([name, hour, storm]) {
  const p = await aboard(`storm=${storm}&hour=${hour}`, 0), shots = [];
  for (const far of FAR) {
    await put(p, far);
    await p.waitForTimeout(1100);
    shots.push((await p.screenshot({ clip: { x: 600, y: 325, width: 400, height: 250 } })).toString('base64'));
  }
  await p.context().close();
  return [name, shots];
}
/** One of our own in the water, that far out on the raider's side. */
async function swim([name, hour, storm]) {
  const p = await aboard(`storm=${storm}&hour=${hour}`, 0), shots = [];
  const q = await (await browser.newContext({ viewport: { width: 320, height: 180 } })).newPage();
  await q.goto(`${base}/?test=1&dpr=1&port=${port}&room=${await p.evaluate(() => window.__dm.net().room.roomId)}`);
  await q.waitForFunction(() => window.__dm?.ready(), null, { timeout: 25000 });
  await q.evaluate(() => window.__dm.board());
  await p.evaluate(() => { window.swimmer = () => { const n = window.__dm.net(); for (const s of n.voyage.players.values()) if (!s.bot && s.slot !== n.slot) return window.__dm.memory[s.slot].feet; }; });
  for (const far of FAR) {
    await q.evaluate((f) => window.__dm.net().room.send('test', { water: [f, -1, 0] }), far);
    await p.waitForTimeout(1100);
    shots.push((await p.screenshot({ clip: { x: 600, y: 325, width: 400, height: 250 } })).toString('base64'));
  }
  await Promise.all([p, q].map((o) => o.context().close()));
  return [name, shots];
}
/** How wide he is drawn between his knees and his neck, as far to the side of his middle as nineteen in twenty of his corners go, and how high his hat stands. Stouter far off, as the shader has it: see `surface()`. */
const drawn = (p) => p.evaluate(() => {
  const d = window.__dm, c = d.fight().foes[0].crew[window.mark.i], m = c.mesh, g = m.geometry, pos = g.attributes.position, nor = g.attributes.normal, o = c.group.matrixWorld.elements, eye = d.memory[d.net().slot].feet;
  const dx = o[12] - eye.x, dz = o[14] - eye.z, far = Math.hypot(dx, dz), t = Math.min(1, Math.max(0, (far - 20) / 90)), stout = 0.12 * t * t * (3 - 2 * t), wide = [], v = c.group.position.clone(), w = v.clone(), n = v.clone();
  let top = 0;
  m.updateMatrixWorld(true);
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i); m.applyBoneTransform(i, v);
    w.fromBufferAttribute(pos, i).addScaledVector(n.fromBufferAttribute(nor, i), 0.01); m.applyBoneTransform(i, w); w.sub(v).multiplyScalar(100);
    const r = Math.min(1, Math.max(0, (Math.hypot(v.x, v.z) - 0.28) / 0.18)), swell = stout * (1 - r * r * (3 - 2 * r));
    v.x += w.x * swell; v.z += w.z * swell; v.applyMatrix4(m.matrixWorld);
    const up = v.y - o[13]; top = Math.max(top, up);
    if (up > 0.45 && up < 1.2) wide.push(Math.abs((v.x - o[12]) * dz - (v.z - o[14]) * dx) / far);
  }
  wide.sort((a, b) => a - b);
  return [wide[Math.floor(wide.length * 0.95)], top];
});
/** Six shots at each distance, aimed `side` metres off his middle: 0 and his edge should strike him, and clear of him should not. */
async function hit(up, side) {
  const p = await aboard('storm=0&hour=11', 3), rows = [];
  await p.evaluate((o) => { Object.assign(window.mark, o); const n = window.__dm.net(), on = n.onBattle; n.onBattle = (k, m) => { on(k, m); if (k === 'shot' && m.slot === n.slot) window.last = m; }; }, { up, side });
  for (const far of FAR) {
    const got = [], size = [];
    for (let n = 0; n < 2; n++) for (let i = 0; i < 3; i++) {
      // A new raider for every round of three, and time for her men to cross to our side: until then they are not yet where they are drawn.
      if (!i) { await put(p, far); await p.waitForTimeout(2000); }
      await p.evaluate((i) => { window.mark.i = i; window.last = undefined; window.say({ loaded: true }); }, i);
      await p.waitForTimeout(500);
      size.push(await drawn(p));
      await p.evaluate(() => { dispatchEvent(new MouseEvent('mousedown', { button: 0 })); dispatchEvent(new MouseEvent('mouseup', { button: 0 })); });
      await p.waitForFunction(() => window.last, null, { timeout: 2000 }).catch(() => {});
      got.push(await p.evaluate(() => window.last ? window.last.k + (window.last.head ? '!' : '') : 'no shot'));
    }
    rows.push(`${far} m: ${got.join(' ')}   drawn ${Math.max(...size.map((x) => x[0])).toFixed(2)} m to the side, ${Math.max(...size.map((x) => x[1])).toFixed(2)} m tall`);
  }
  await p.context().close();
  return `aimed ${up} m up, ${side} m to the side\n  ${rows.join('\n  ')}`;
}
const both = !want.length;
async function sheet(name, rows) {
  const p = await browser.newPage({ viewport: { width: 2000, height: rows.length * 250 } });
  await p.setContent(`<style>body{margin:0;display:grid;grid-template-columns:repeat(5,400px)}div{position:relative;height:250px}b{position:absolute;left:6px;top:4px;color:#fff;font:14px sans-serif;text-shadow:0 0 3px #000}</style>${rows.map(([n, s]) => s.map((x, i) => `<div><img src="data:image/png;base64,${x}"><b>${n} ${FAR[i]} m</b></div>`).join('')).join('')}`);
  writeFileSync(`${OUT}${tag}${name}.png`, await p.screenshot());
  console.log(`${OUT}${tag}${name}.png`);
}
if (both || want.includes('see')) await sheet('range', await Promise.all(LIGHT.map(see)));
if (both || want.includes('swim')) await sheet('swim', await Promise.all([LIGHT[0], LIGHT[2]].map(swim)));
if (both || want.includes('hit')) for (const text of await Promise.all([0, 0.4, -0.4, 0.75].map((side) => hit(1.1, side)))) console.log(text);
await browser.close();
