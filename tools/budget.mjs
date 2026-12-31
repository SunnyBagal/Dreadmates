// Is the game still within its budget? One minute, four players, a scene for each heavy thing, looking all the way round in each. Exits with 1 if not.
//   lockf -k /tmp/dreadmates.lock env URL=http://localhost:<client> PORT=<server> node tools/budget.mjs [scene ...]
// Counts are the same however busy the Mac is, so they are always judged. Times are only judged in a visible window (the default; HEADLESS=1 hides it) and when the load is below 12.
// SHIP=2 sails the Brig. SHOTS=<folder> keeps a picture of each scene. Build first (`pnpm build`, then `vite preview`): the dev server's pages are slower to start.
import { chromium } from '@playwright/test';
import { loadavg } from 'node:os';
import * as rules from '../shared/src/index.ts';
const { ISLANDS, SHIPS, berthOf } = rules;
const URL_ = process.env.URL, PORT = process.env.PORT, SHIP = Number(process.env.SHIP ?? 1), QUIET = 12;
if (!URL_ || !PORT) { console.error('Say which game: URL=http://localhost:<client port> PORT=<server port>. 5173 and 2567 are the game people play on.'); process.exit(1); }
/** The most each may be. `judge` marks those that only mean something on a quiet machine. */
const MOST = {
  calls: 150, triangles_k: 500,
  /** Kilobytes of garbage our page makes in a frame: about 80 in a silent fight, most of it in Three.js, and 125 with the guns heard. It costs 0.02 ms a frame to clear away. This catches a leap: `leap_KB` is the most that came in one frame, so it tells one large thing from a little too much all the time. A hidden window draws half as many frames, so there a leap weighs double. */
  garbage_KB: 150,
  /** Times a frame Three.js looks a material's shader up again: one material on two kinds of mesh, or `needsUpdate` in a loop. See scene/settle.ts. */
  lookups: 0.5,
};
const TIMES = { script_ms: 7, p95_ms: 17.5, p99_ms: 33.4 };
/** For the whole visit. `costly` counts shaders whose expensive half is their own: each is 0.05 to 0.1 s of a first visit. */
const VISIT = { costly: 24, programs: 70, download_MB: 15, late_shaders: 0 };

const berth = (i) => { const b = berthOf(ISLANDS[i], SHIPS[SHIP - 1].beam); return [b.x, b.z, b.heading]; }, land = (i) => [ISLANDS[i].x + ISLANDS[i].side * 25, ISLANDS[i].z], fight = { at: [0, 0, 0], sail: 1, anchor: 0, speed: 8, pace: 1, foe: { far: 38, bearing: 1.5, heading: 0 }, flood: 0.3 }, DECK = [1, SHIPS[SHIP - 1].deck, 2];
/** Open sea between the newest island and the one nearest to it, with both ashore in sight if the weather lets us, and far enough off that raiders do not turn away. */
const between = () => { const a = ISLANDS.at(-1), [b] = ISLANDS.slice(0, -1).sort((p, q) => Math.hypot(p.x - a.x, p.z - a.z) - Math.hypot(q.x - a.x, q.z - a.z)), way = Math.atan2(b.x - a.x, b.z - a.z), far = a.r + 130; return [a.x + Math.sin(way) * far, a.z + Math.cos(way) * far, way]; };
/**
 * Everything round 7 adds, all at once. Pirates go by number and the storm by the test commands, so the scene grows by itself as the pieces land: whatever Nix's or Smoke's ultimate is by then, this calls it.
 * `tornado` is so many metres off our bow; the server passes over what it does not know. `afloat` keeps our ship from sinking under it. What is not in the game yet is listed under the table.
 */
const feared = { hour: 19, storm: 1, ...fight, at: between(), sail: 0.6, place: DECK, foe2: { far: 38, bearing: -1.5, heading: 0 }, holdFire: false, whole: true, afloat: true, aces: [1, 2, 4], aces2: [5, 6, 7], tornado: 120, settle: 2500, look: 14000 };
const SCENES = {
  harbour: { hour: 18, storm: 0, at: berth(0), anchor: 1 },
  fight: { hour: 18, storm: 1, ...fight },
  chase: { hour: 12, storm: 0, ...fight, third: true, station: 1 },
  trader: { hour: 22, storm: 0, foe: undefined, at: berth(2), anchor: 1, land: land(2) },
  night: { hour: 23, storm: 1, ...fight, place: DECK },
  // On the raider's deck with a cutlass, where her crew may well knock you out, and at the longest reach of the spyglass.
  boarded: { mauled: true, hour: 11, storm: 0.3, ...fight, foe: { far: 26, bearing: 1.57, heading: 0 }, holdFire: true, hands: { item: 1 }, then: { aboard: [0.3, -1.2] } },
  glass: { hour: 18, storm: 1, ...fight, foe: { far: 200, bearing: 1.5, heading: 0 }, holdFire: true, place: DECK, hands: { item: 4, zoom: 2 } },
  // Everybody's move at once: a keg on her, the oak up, water running under us, and Rook's lines or the guns singing.
  moves: { hour: 18, storm: 1, ...fight, acts: [[2, 'q'], [4, 'q'], [3, 'q'], [1, 'x']] },
  choir: { hour: 18, storm: 1, ...fight, acts: [[1, 'q'], [4, 'q'], [3, 'q'], [2, 'x']] },
  // Gale's great wave going under us beside a raider, and Silk's two false ships drawing off from ours.
  wave: { hour: 18, storm: 0, ...fight, holdFire: true, swell: 0 },
  fleet: { hour: 12, storm: 0, ...fight, holdFire: true, acts: [[1, 'x', 6]] },
  // Two doubles on deck, and Silk a few steps off: from inside one it is not drawn.
  doubles: { hour: 18, storm: 1, ...fight, holdFire: true, acts: [[1, 'q', 6]], again: [1, 'q'] },
  // Marlow's harpoon and Smoke's bomb together, then her whale, then his great fog, from the middle of it. Nix's whirlpool beside a raider.
  newcomers: { hour: 18, storm: 1, ...fight, holdFire: true, acts: [[1, 'q', 9], [2, 'q', 10]] },
  whale: { hour: 18, storm: 1, ...fight, holdFire: true, acts: [[1, 'x', 9]] },
  fog: { hour: 18, storm: 1, ...fight, holdFire: true, acts: [[2, 'x', 10]] },
  maw: { hour: 18, storm: 1, ...fight, foe: { far: 45, bearing: 1.5, heading: 0 }, holdFire: true, acts: [[1, 'x', 3]] },
  dive: { hour: 12, storm: 0, ...fight, foe: undefined, sail: 0, speed: 0, anchor: 1, flood: 0, water: [14, -5, 4] },
  // The guardians would knock you out in the middle of it, so you are kept `whole`. The two raiders come late, because once here they stay. Last the sinking, for there is no ship after it.
  lair: { hour: 18, storm: 0, at: berth(3), anchor: 1, land: land(3), guards: 'wake', whole: true },
  // The two new islands with our ship alongside: Tollwater, and Cinderhorn throwing rock, each from the deck and from the shore. `rocks` in the table is how many were in the air at once.
  tollwater: { hour: 18, storm: 0, foe: undefined, at: berth(4), anchor: 1, place: DECK },
  tollshore: { hour: 18, storm: 0, foe: undefined, at: berth(4), anchor: 1, land: land(4) },
  cinderhorn: { hour: 22, storm: 0, foe: undefined, at: berth(5), anchor: 1, place: DECK, volcano: 1, settle: 6200 },
  cindershore: { hour: 22, storm: 0, foe: undefined, at: berth(5), anchor: 1, land: land(5), volcano: 1, whole: true, settle: 6200 },
  // Four of the remade pirates on our deck in a fight, all four in the picture.
  remade: { hour: 18, storm: 1, ...fight, holdFire: true, third: true, acts: [[1, '', 1], [2, '', 5], [3, '', 6], [4, '', 9]] },
  // Two raiders with four men each, one on either side, and then the same with the sea chart open over it. In `pair` two of each four are heroes, and we look until all four have been at it. Ember goes last, for her turn is the longest, and Rook first of his ship: he swings over from 42 m at most, and she soon lies further off.
  pair: { hour: 18, storm: 1, ...fight, place: DECK, foe2: { far: 38, bearing: -1.5, heading: 0 }, holdFire: false, whole: true, afloat: true, aces: [6, 2], aces2: [1, 5], settle: 6000, look: 20000, plays: 4 },
  chart: { hour: 18, storm: 1, ...fight, place: DECK, foe2: { far: 45, bearing: -1.5, heading: 0 }, holdFire: true, key: 'm' },
  // Nix's ultimate with Smoke's and Marlow's Q, seen by Rook. Then Smoke's ultimate instead: a crew has one at a time, and a fog may hide the rest.
  feared: { ...feared, acts: [[1, '', 1], [2, 'q', 10], [4, 'q', 9], [3, 'x', 3]] },
  shrouded: { ...feared, acts: [[1, '', 1], [4, 'q', 9], [2, 'x', 10]] },
  sinking: { hour: 18, storm: 1, ...fight, foe: undefined, place: DECK, flood: 0.985 },
};
const HIDDEN = !!process.env.HEADLESS, names = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(SCENES);
const browser = await chromium.launch({ channel: 'chrome', headless: HIDDEN, args: ['--window-size=1920,1200', '--window-position=0,0', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-precise-memory-info', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding'] });
// The other three are never seen.
const extra = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal'] });
const faults = [], open = async (query, size, where = extra) => {
  const p = await (await where.newContext({ viewport: size, deviceScaleFactor: 1 })).newPage();
  p.on('pageerror', (e) => faults.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') faults.push(m.text()); });
  await p.addInitScript(() => { const G = WebGL2RenderingContext.prototype, link = G.linkProgram; window.links = 0; G.linkProgram = function (q) { window.links++; return link.call(this, q); }; });
  await p.goto(`${URL_}/?test=1&dpr=1&pace=0&port=${PORT}${query}`);
  await p.waitForFunction(() => window.__dm?.ready(), null, { timeout: 60000 });
  return p;
};
const page = await open(`&seed=5&hero=1&ship=${SHIP}`, { width: 1920, height: 1080 }, browser), room = new URL(page.url()).searchParams.get('room');
const start = await page.evaluate(() => {
  const d = window.__dm, list = d.renderer.info.programs.map((q) => ({ big: q.type.includes('Standard') || q.type.includes('Physical'), k: q.cacheKey.split(',') }));
  const half = ({ k }) => [...k.slice(0, -3), k.at(-3) & ~1, k.at(-2) & ~32, k.at(-1)].join();
  // Count every look-up of a shader, for whatever is in the scene now or later.
  let scene = d.parts().sky; while (scene.parent) scene = scene.parent;
  const seen = new WeakSet(), wrap = (m) => { if (!m || seen.has(m)) return; seen.add(m); const real = m.customProgramCacheKey; m.customProgramCacheKey = function () { window.lookups++; return real.call(this); }; };
  window.lookups = 0; window.watch = () => scene.traverse((o) => { for (const m of [o.material].flat()) wrap(m); wrap(o.customDepthMaterial); });
  return { costly: new Set(list.filter((q) => q.big).map(half)).size, programs: list.length, download_MB: +(performance.getEntriesByType('resource').reduce((n, e) => n + e.encodedBodySize, 0) / 1e6).toFixed(2), ready_ms: Math.round(d.loadMs()) };
});
// Three more aboard, with drawing switched off: friends would be on machines of their own.
const crew = [page, ...await Promise.all([0, 1, 2].map(async (n) => { const p = await open(`&room=${room}&hero=${n + 2}`, { width: 64, height: 64 }); await p.evaluate((n) => { const d = window.__dm; d.board(); d.renderer.render = () => {}; d.net().room.send('test', { station: 10 + n }); d.controls.yaw = n % 2 ? -1.57 : 1.57; window.dispatchEvent(new MouseEvent('mousedown', { button: 0 })); }, n); return p; }))];
await page.evaluate(() => window.__dm.board());
const links = await page.evaluate(() => window.links), rows = {}, bad = [];
for (const name of names) {
  const s = SCENES[name], load = loadavg()[0];
  await page.waitForFunction(() => window.__dm.net().hp > 0, null, { timeout: 30000 });
  await page.evaluate((s) => { const d = window.__dm, { third, hands, then, mauled, acts, again, key, whole, afloat, settle, look, plays, ...m } = s; d.net().room.send('test', { foe: undefined, ...m }); d.thirdPerson(!!third);
    d.controls.zoomed = 0; d.controls.item = hands?.item ?? 0;
    setTimeout(() => { if (then) d.net().room.send('test', then); if (hands?.zoom) { const up = setInterval(() => { if (d.controls.zooming) { d.controls.zoomed = hands.zoom; clearInterval(up); } }, 50); } }, 900); }, s);
  // Out from behind the guns, eyes on the raider, and each calls their own.
  if (s.acts) {
    for (const [who, , hero] of s.acts) if (hero) await crew[who - 1].evaluate((hero) => window.__dm.net().room.send('test', { hero }), hero);
    await Promise.all(crew.map((p, n) => p.evaluate(([n, y]) => { const d = window.__dm; d.net().room.send('test', { ult: 100, place: [0.6, y, 2.4 - n * 1.3] }); d.controls.yaw = 1.5; d.controls.pitch = 0.12; }, [n, DECK[1]])));
    await page.waitForTimeout(700);
    for (const [who, key] of s.acts) if (key) await crew[who - 1].keyboard.press(key);
    if (s.again) { await page.waitForTimeout(700); await crew[s.again[0] - 1].keyboard.press(s.again[1]); await page.waitForTimeout(300); await page.evaluate((m) => window.__dm.net().room.send('test', m), { place: [0.6, DECK[1], -3] }); }
  }
  if (s.whole) await page.evaluate((flood) => { window.keep = setInterval(() => window.__dm.net().room.send('test', { whole: true, ...flood }), 200); }, s.afloat ? { flood: 0.3, hull: 1 } : {});
  if (s.key) await page.keyboard.press(s.key);
  // Who is at it, from half a second on, when the last scene's raiders are gone: a hero may have had his turn before the counting begins.
  await page.evaluate(() => { clearInterval(window.eye); const aces = window.aces = new Set(), from = performance.now() + 500; window.eye = setInterval(() => { if (performance.now() > from) for (const [i, f] of [...window.__dm.net().voyage.foes].entries()) aces.add(`${i}:${f.aces}`); }, 100); });
  await page.waitForTimeout(s.settle ?? 2200);
  const r = await page.evaluate(async (ms) => {
    const d = window.__dm, out = { calls: 0, triangles_k: 0 }; window.watch(); window.lookups = 0; d.stats.reset();
    const seen = new Set();
    let frames = 0, made = 0, leap = 0, rocks = 0, last = 0, long = 0, at = 0, was = performance.memory.usedJSHeapSize; const began = performance.now(), from = d.controls.yaw;
    await new Promise((done) => { const tick = () => {
      const k = (performance.now() - began) / ms, now = performance.memory.usedJSHeapSize;
      if (d.volcano.marks.visible) rocks = Math.max(rocks, d.volcano.marks.count);
      for (const w of d.net().voyage.works) if (w.kind) seen.add(w.kind);
      const t = performance.now(); if (last && t - last > long) { long = t - last; at = t - began; } last = t; frames++; if (now > was) { made += now - was; leap = Math.max(leap, now - was); } was = now;
      out.calls = Math.max(out.calls, d.stats.calls); out.triangles_k = Math.max(out.triangles_k, Math.round(d.stats.triangles / 1000));
      d.controls.yaw = from + k * Math.PI * 2; d.controls.pitch = -0.08;
      if (k < 1) requestAnimationFrame(tick); else done(); }; requestAnimationFrame(tick); });
    const t = d.stats.summary(), a = (n) => +n.toFixed(1);
    return { ...out, works: [...seen].sort().join(' '), aces: [...window.aces], rocks, garbage_KB: a(made / frames / 1024), leap_KB: Math.round(leap / 1024), lookups: a(window.lookups / frames), script_ms: a(d.stats.cpu), p95_ms: a(t.p95), p99_ms: a(t.p99), worst_ms: a(t.max), worst_at_s: a(at / 1000) };
  }, s.look ?? 4000);
  // Read by the rules' own readers: the page only hands over the numbers, so this cannot go stale when they are packed another way.
  r.heroes = [...new Set(r.aces.map((k) => k.split(':').map(Number)).filter(([, n]) => rules.acePlay(n)).map(([i, n]) => `${i}:${rules.aceOf(n, rules.aceAt(n))}`))].join(' '); delete r.aces;
  if (s.plays && r.heroes.split(' ').filter(Boolean).length < s.plays) bad.push(`${name}: only ${r.heroes || 'none'} of the raiders' heroes were at it, so this was not the full scene`);
  if (s.volcano && !r.rocks) bad.push(`${name}: no rock was in the air, so this was not the full scene`);
  await page.evaluate(() => clearInterval(window.keep));
  if (!s.mauled && await page.evaluate(() => window.__dm.net().hp <= 0)) bad.push(`${name}: knocked out before the end, so this was not a fair look`);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` });
  if (s.key) await page.keyboard.press(s.key);
  const quiet = !HIDDEN && Math.max(load, loadavg()[0]) < QUIET;
  for (const [k, most] of Object.entries({ ...MOST, ...(quiet ? TIMES : {}) })) if (r[k] > most) bad.push(`${name}: ${k} is ${r[k]}, and may be ${most}`);
  rows[name] = { ...r, load: Math.round(load), times: quiet ? 'judged' : HIDDEN ? 'hidden, not judged' : 'too busy to judge' };
}
start.late_shaders = await page.evaluate((n) => window.links - n, links);
for (const [k, most] of Object.entries(VISIT)) if (start[k] > most) bad.push(`${k} is ${start[k]}, and may be ${most}${k === 'late_shaders' ? ' (made during play, which halts a frame)' : ''}`);
console.table(rows); console.log(start); for (const f of new Set(faults)) bad.push(`the page complained: ${f}`);
// A feared scene without all its parts proves nothing about them, so it says which it had to do without.
if (names.some((n) => SCENES[n].tornado)) {
  const has = { 'six islands': ISLANDS.length >= 6, 'the whirlpool': !rules.WORK.CHAIN, 'Smoke': !!rules.HERO.SMOKE, 'all ten heroes among the raiders': Object.keys(rules.ACES).length >= 10, 'a tornado': await page.evaluate(() => 'tornado' in window.__dm.net().voyage) }, not = Object.keys(has).filter((k) => !has[k]);
  if (not.length) console.log(`Not in the game yet, so not in the feared scene either: ${not.join(', ')}.`);
}
console.log(bad.length ? `OVER BUDGET\n  ${bad.join('\n  ')}` : 'Within budget.');
await browser.close(); await extra.close();
process.exit(bad.length ? 1 : 0);
