// W4, W5 and W6: Tollwater's tide, Cinderhorn's rocks and opal, and storms. Real keys do the walking, lifting and steering; test commands only put people and the ship where it begins.
//   PORT=3106 CLIENT=5706 OUT=<folder> tools/turn.sh share tools/with.sh node tools/proofs/isles.mjs toll|cinder|storm|alone [good|far]
// `alone` waits for a storm nobody asked for, up to eight minutes: DM_LONG=11.
import { CINDERHORN as FIREISLE, FIRE, FRAME, HERO, LINEUP, LOOT, OPAL_AT, ORDER, SOUND, STATION, STORM, TIDE, TIDEWATER as TOLL, aground, groundHeight, islandAt, keepAfloat, stationById } from '../../shared/src/index.ts';
import { crew, wait } from '../crewplay.mjs';
const what = process.argv[2], line = process.argv[3] ?? 'good'; let bad = 0;
const say = (ok, t) => { if (!ok) bad++; console.log(`${ok ? 'yes' : 'NO '}  ${line} ${what}: ${t}`); return ok; }, f1 = (n) => (n ?? NaN).toFixed(1);
/** Writes down, picture by picture, whatever happens on a page: words on the screen, frames, health, rocks, bolts and sounds, each with the voyage's clock. */
const watch = (p) => p.evaluate(() => {
  const D = window.__dm, n = D.net(), L = (window.log = []), v = n.voyage, was = {}, put = (k, o) => L.push({ k, t: n.timeline.now[0], st: v.t, ...o });
  const wrap = (o, name, k, of) => { const f = o[name]; o[name] = function (...a) { put(k, of(a)); return f.apply(this, a); }; };
  wrap(D.audio, 'toll', 'toll', ([far]) => ({ far })); wrap(D.audio, 'thunder', 'thunder', ([far]) => ({ far, heard: 1 / (1 + (far / 420) ** 2) >= 0.02 && D.audio.ctx?.state === 'running' }));
  wrap(D.volcano, 'receive', 'rock', ([type, m]) => ({ type, id: m.id, at: m.t, x: m.x, z: m.z })); wrap(D.weather, 'receive', 'bolt', ([type, m]) => ({ type, id: m.id, at: m.t, x: m.x, z: m.z, mast: m.mast }));
  const f = () => {
    const news = document.getElementById('news').textContent; if (news !== was.news) { was.news = news; if (news) put('news', { news }); }
    for (const q of n.room.state.players.values()) { const hp = v.hp[q.slot], w = (was[q.slot] ??= {}); if (w.frame !== q.frame) put('frame', { slot: q.slot, frame: q.frame, x: q.x, z: q.z }); if (hp < w.hp) put('hurt', { slot: q.slot, by: w.hp - hp, x: q.x, z: q.z }); w.frame = q.frame; w.hp = hp; }
    const marks = D.volcano.marks; if (marks) { const c = marks.visible ? marks.count : 0; if (c !== was.marks) { was.marks = c; put('marks', { n: c }); } }
    requestAnimationFrame(f);
  }; f();
});
const now = (p) => p.evaluate(() => window.__dm.net().voyage.t), log = (p) => p.evaluate(() => window.log);
const until = async (p, so, ms) => { const end = Date.now() + ms; let l; do { l = await log(p); const e = l.find(so); if (e) return e; await wait(150); } while (Date.now() < end); return undefined; };
const till = async (p, t) => { while (await now(p) < t) await wait(200); };
/** W held toward a place on land until near it, looking there afresh ten times a second. Says whether the feet stayed on the ground. */
const walk = async (c, p, x, z, near = 1.5, ms = 40_000) => {
  const end = Date.now() + ms; let me = await c.self(p), dry = true; await p.keyboard.down('KeyW'); await p.keyboard.down('Shift');
  while (Math.hypot(me.x - x, me.z - z) > near && Date.now() < end) { await c.look(p, Math.atan2(x - me.x, z - me.z), -0.15); await wait(100); me = await c.self(p); if (me.frame !== FRAME.LAND) dry = false; }
  await p.keyboard.up('KeyW'); await p.keyboard.up('Shift'); return { there: Math.hypot(me.x - x, me.z - z) <= near, dry, me };
};

if (what === 'toll') {
  const d = LINEUP.find((s) => s.level === 4), X = (x) => TOLL.x + x, Z = (z) => TOLL.z + z;
  // Water she may lie in at high tide and not at low, out on the far side from the sand.
  let spot; for (let g = 0; g < 6.28 && !spot; g += 0.05) for (let r = 38; r < 95; r += 1) { const s = { x: X(Math.sin(g) * r), z: Z(Math.cos(g) * r), heading: g + Math.PI / 2 }, q = { ...s }; if (s.x < X(0) && s.z < Z(0) && islandAt(s.x, s.z) && !keepAfloat(d, q) && aground(d, s, TIDE.high + TIDE.fall + 50)) { spot = s; break; } }
  say(!!spot, spot ? `there is water off the shore that ${d.name} can lie in at high tide and not at low, ${f1(Math.hypot(spot.x - TOLL.x, spot.z - TOLL.z))} m out` : 'no water where a ship could go aground');
  const c = await crew([HERO.ROOK, HERO.GALE, HERO.TULLY], { line, hour: '', query: '&ship=4&clock=1', width: 1120, height: 630 }), [a, b, s] = c.ps;
  for (const p of c.ps) await watch(p);
  await c.send(a, { at: [X(-75), Z(-60), 0], anchor: 1, speed: 0, sail: 0 }); await wait(300);
  await c.send(a, { land: [X(5), Z(27)] }); await c.look(a, 0, -0.2); await c.send(b, { land: [X(6), Z(48)] });
  console.log(`     everyone in place at ${f1(await now(a))} s; the sea begins to fall at ${TIDE.high}`);
  await till(a, 112); await c.shot(a, `${line}-toll-1-high`);
  const word = await until(a, (e) => e.k === 'news' && /^The sand of Tollwater lies bare/.test(e.news) && e.st < TIDE.high + TIDE.fall, 60_000); say(!!word, `at ${f1(word?.st)} s it says "${word?.news}"`);
  const bare = await until(b, (e) => e.k === 'frame' && e.slot === b.slot && e.frame === FRAME.LAND && e.st > TIDE.high, 60_000);
  say(bare && word && word.st - bare.st > -1.5 && word.st - bare.st < 20, `a friend floating over the sand finds it under their feet at ${f1(bare?.st)} s; the words come ${f1(word?.st - bare?.st)} s after that`);
  await till(a, TIDE.high + TIDE.fall); await c.shot(a, `${line}-toll-2-low`);
  // The ship, on the bottom, while the first one walks.
  const helm = stationById(d, STATION.HELM);
  const ship = (async () => {
    if (!spot) return; const wheel = Math.atan2(helm.prop.x - helm.x, helm.prop.z - helm.z), v = () => s.evaluate(() => { const o = window.__dm.net().voyage.ship; return { speed: o.speed, x: o.x, z: o.z, anchor: o.anchor, station: window.__dm.self().station }; });
    await c.send(s, { at: [spot.x, spot.z, spot.heading], anchor: 0, speed: 6, sail: 0, place: [helm.x, helm.y, helm.z] }); await wait(900); await c.look(s, wheel, -0.2); await wait(300); await s.keyboard.press('KeyF'); await wait(900);
    const slowed = await v(); await s.keyboard.down('KeyW'); await wait(2500); const stuck = await v(); await c.shot(s, `${line}-toll-ship-aground`); await s.keyboard.up('KeyW');
    say(stuck.station === STATION.HELM && Math.abs(stuck.speed) < 1.3, `${d.name} came on at 6 m/s, has ${f1(slowed.speed)} two seconds on, and with W held for 2.5 s makes ${f1(stuck.speed)} m/s: aground`);
    await s.keyboard.down('KeyS'); await wait(3000); await s.keyboard.up('KeyS'); await c.send(s, { at: [spot.x, spot.z, spot.heading], anchor: 0, speed: 0, sail: 0 });
    await till(s, TIDE.high + TIDE.fall + TIDE.low + TIDE.rise + 2); await s.keyboard.down('KeyW'); await wait(9000); await s.keyboard.up('KeyW'); const free = await v(); say(free.speed > 2, `${d.name} at high water again: W, 9 s, ${f1(free.speed)} m/s: free`);
  })();
  const out = await walk(c, a, X(5), Z(33)), far = await walk(c, a, X(7), Z(60)); say(out.there && far.there && far.dry && out.dry, `walked out over the sand to the wreck dry-shod, there at ${f1(await now(a))} s`); await c.shot(a, `${line}-toll-3-wreck`);
  const bell = await until(a, (e) => e.k === 'toll' && e.st > 200, 90_000), warn = await until(a, (e) => e.k === 'news' && /bell/i.test(e.news), 5000), turn = TIDE.high + TIDE.fall + TIDE.low;
  say(bell && Math.abs(turn - bell.st - TIDE.bell) < 2.5, `the bell rings first at ${f1(bell?.st)} s, ${f1(turn - bell?.st)} s before the sea turns; the words "${warn?.news}" at ${f1(warn?.st)} s`);
  const back = await walk(c, a, X(5), Z(27)); say(back.there && back.dry, `at the bell from the wreck back to the island, dry, there at ${f1(await now(a))} s`);
  const wet = await until(b, (e) => e.k === 'frame' && e.slot === b.slot && e.frame === FRAME.WATER && e.st > turn - 60, 80_000);
  say(wet && bare && wet.st - bell?.st >= 20, `the sand floats people off again at ${f1(wet?.st)} s, ${f1(wet?.st - bell?.st)} s after the bell: walkable for ${f1(wet?.st - bare?.st)} s in all`);
  await ship; say(!c.faults.length, `no complaint from the pages ${c.faults.join(' | ')}`); await c.done();
}

if (what === 'cinder') {
  const c = await crew([HERO.ROOK, HERO.GALE], { line, mates: 1, query: '&ship=4', width: 1120, height: 630 }), [a, b] = c.ps, I = FIREISLE;
  for (const p of c.ps) await watch(p);
  await c.send(a, { at: [I.quay.x + I.side * 5, I.z, 0], anchor: 1, speed: 0, sail: 0 }); await wait(500);
  const flat = { x: I.x - 18, z: I.z + 2 }; await c.send(a, { land: [flat.x, flat.z], whole: true }); await c.send(b, { land: [I.x - 30, I.z + 16], whole: true }); await wait(800);
  // Mates ashore, told to follow. Whoever is on neither page is one of them.
  await a.evaluate(() => window.__dm.net().hire([2, 4])); await wait(1200);
  await a.evaluate((o) => window.__dm.net().tell(o, -1, 0, 0), ORDER.FOLLOW);
  const rocks = (l) => l.filter((e) => e.k === 'rock' && e.type === 'rock'), mine = c.ps.map((p) => p.slot);
  // First: stand still. Every hurt must be a rock whose mark was there first.
  for (let k = 0; k < 3; k++) { await c.send(a, { volcano: 1, whole: true }); if (k === 0) { await until(a, (e) => e.k === 'marks' && e.n >= 3, 9000); const m = (await log(a)).filter((e) => e.k === 'rock' && e.type === 'rock').at(-1); if (m) { const me = await c.self(a); await c.look(a, Math.atan2(m.x - me.x, m.z - me.z), -0.35); await wait(150); await c.shot(a, `${line}-cinder-1-marks`); } } await wait(k ? 11_000 : 8000); if (k === 0) await c.shot(b, `${line}-cinder-1b-friend`); }
  let l = await log(a); const r1 = rocks(l), lead = r1.map((r) => r.at + FIRE.flight - r.t), hurts = l.filter((e) => e.k === 'hurt' && e.slot === a.slot);
  say(r1.length >= 8 && Math.min(...lead) > 2.4, `${r1.length} rocks; each mark is on the page ${f1(Math.min(...lead))} to ${f1(Math.max(...lead))} s before the rock lands`);
  const drawn = l.filter((e) => e.k === 'marks' && e.n > 0).length; say(drawn > 0, `marks are drawn on the ground (${Math.max(0, ...l.filter((e) => e.k === 'marks').map((e) => e.n))} at once)`);
  const cause = (h, list) => list.some((r) => Math.abs(h.st - r.at - FIRE.flight) < 0.6 && Math.hypot(r.x - h.x, r.z - h.z) < FIRE.reach + 0.8);
  say(hurts.length > 0 && hurts.every((h) => cause(h, r1)), `standing still I was hurt ${hurts.length} times (${hurts.map((h) => h.by.toFixed(0)).join(', ')}), every time by a rock that landed on a mark`);
  // Then: run off every mark with W.
  await c.send(a, { land: [flat.x, flat.z], whole: true }); await wait(400); const from = await now(a);
  const runner = a.evaluate(({ ms, reach, flight }) => new Promise((done) => { const D = window.__dm, end = performance.now() + ms; let on = false; const key = (go) => { if (go !== on) { on = go; window.dispatchEvent(new KeyboardEvent(go ? 'keydown' : 'keyup', { code: 'KeyW', key: 'w', bubbles: true })); } };
    const f = () => { const me = D.self(), t = D.net().timeline.now[0], near = window.log.filter((e) => e.k === 'rock' && e.type === 'rock' && t < e.at + flight && Math.hypot(e.x - me.x, e.z - me.z) < reach + 0.9).sort((p, q) => p.at - q.at)[0]; if (near) D.controls.yaw = Math.atan2(me.x - near.x, me.z - near.z); key(!!near); performance.now() < end ? requestAnimationFrame(f) : (key(false), done()); }; f(); }), { ms: 33_000, reach: FIRE.reach, flight: FIRE.flight });
  for (let k = 0; k < 3; k++) { await c.send(a, { volcano: 1 }); await wait(11_000); } await runner;
  l = await log(a); const aimed = rocks(l).filter((r) => r.st > from), hit = l.filter((e) => e.k === 'hurt' && e.slot === a.slot && e.st > from); say(aimed.length > 7 && hit.length <= 1, `running off the marks with W: ${aimed.length} rocks, hurt ${hit.length} times`);
  // The opal.
  const lift = async (p) => { await p.keyboard.press('KeyF'); await wait(500); return (await c.self(p)).load; };
  await c.send(a, { land: [OPAL_AT.x + 1.2, OPAL_AT.z], whole: true }); await c.send(b, { land: [OPAL_AT.x + 3.5, OPAL_AT.z + 1.5], whole: true }); await wait(700); await c.look(a, -Math.PI / 2, -0.7); await wait(300); await c.shot(a, `${line}-cinder-2-opal`);
  const prompt = await a.evaluate(() => document.getElementById('prompt')?.textContent); const had = await lift(a), t0 = (await now(a)) - 0.5; say(had === LOOT.OPAL, `F on the opal ("${prompt}") puts it in my hands`);
  // Rocks fall too, so burning is told by its size.
  const burn = (l, p, since) => l.filter((e) => e.k === 'hurt' && e.slot === p.slot && e.st > since && e.by > 2 && e.by < 6);
  const keep = setInterval(() => { c.send(a, { whole: true }).catch(() => {}); c.send(b, { whole: true }).catch(() => {}); }, 2600);
  await wait(16_000); l = await log(a); const b1 = burn(l, a, t0); await c.shot(a, `${line}-cinder-3-burning`); say(b1.length > 0 && Math.abs(b1[0].st - t0 - FIRE.hold) < 1.5, `it burns after ${f1(b1[0]?.st - t0)} s in my hands (${b1.length} bites of ${f1(b1[0]?.by)})`);
  const woke = l.find((e) => e.k === 'rock' && e.id === 'fire-wakes'); say(!!woke, 'the mountain wakes when it is lifted');
  await c.look(a, 0, -0.6); await a.keyboard.press('KeyF'); await wait(700); const free = !(await c.self(a)).load, spot = await a.evaluate((k) => { const o = [...window.__dm.net().voyage.loot].find((q) => q.kind === k); return o && { x: o.x, z: o.z, by: o.by }; }, LOOT.OPAL), t1 = await now(a);
  if (spot && free) {
    await c.send(b, { land: [spot.x, spot.z - 1.3], whole: true }); await wait(900); await c.look(b, 0, -0.7); await wait(300); const got = await lift(b), t2 = await now(b); await wait(9500); l = await log(a);
    say(got === LOOT.OPAL, `set down with F, and a friend lifts it ${f1(t2 - t1)} s later`); say(burn(l, a, t1 + 0.6).length === 0, 'it no longer burns me'); const his = burn(l, b, t2); say(his.length > 0 && his[0].st - t2 > FIRE.fresh - 1, `the friend is burnt after ${f1(his[0]?.st - t2)} s, and should have ${FIRE.fresh}`);
  } else say(false, 'the opal could not be set down');
  clearInterval(keep);
  // The mates, in the thick of it.
  await wait(22_000); l = await log(a); const bots = await a.evaluate((m) => [...window.__dm.net().room.state.players.values()].map((q) => q.slot).filter((k) => !m.includes(k)), mine), all = rocks(l), shots = l.filter((e) => e.k === 'hurt' && bots.includes(e.slot) && cause(e, all)), ashore = l.filter((e) => e.k === 'frame' && bots.includes(e.slot) && e.frame === FRAME.LAND).length;
  say(ashore > 0, `${ashore} times a mate stepped ashore after me`); say(shots.filter((e) => e.by > 25).length <= 2, `${all.length} rocks in all; mates hit full ${shots.filter((e) => e.by > 25).length} times, singed ${shots.filter((e) => e.by <= 25).length}`);
  say(!c.faults.length, `no complaint from the pages ${c.faults.join(' | ')}`); await c.done();
}

if (what === 'storm') {
  const d = LINEUP.find((s) => s.level === 4), c = await crew([HERO.ROOK], { line, query: '&ship=4', width: 1120, height: 630 }), p = c.ps[0];
  await p.mouse.click(500, 300); await watch(p); await c.send(p, { at: [0, 0, 0], anchor: 0, speed: 3, sail: 0.5, front: 45 }); const t0 = await now(p); await wait(4000);
  await p.evaluate(() => { const v = window.__dm.net().voyage; window.__dm.controls.yaw = v.front.dir - window.__dm.pose.heading; }); await wait(400); await c.shot(p, `${line}-storm-1-bank`);
  await till(p, t0 + 45 + STORM.build + 12); await c.shot(p, `${line}-storm-2-over`); const blows = await p.evaluate(() => window.__dm.net().voyage.storm); say(blows > 0.9, `it blows ${f1(blows)} of 1 a minute and a half after it came`);
  await c.send(p, { bolt: 1, whole: true, place: [d.mast.x + 1, d.deck, d.mast.z + 1.2] }); const hum = await until(p, (e) => e.k === 'bolt' && e.id === 'mast-hums', 6000); await c.look(p, 0, 1.1); await wait(2500); await c.shot(p, `${line}-storm-3-hum`);
  const mast = await until(p, (e) => e.k === 'bolt' && e.type === 'bolt' && e.mast, 9000); await wait(900); let l = await log(p); const burnt = l.find((e) => e.k === 'hurt' && e.st > (hum?.st ?? 0));
  say(hum && mast && Math.abs(mast.at - hum.st - STORM.hums) < 1, `the mast hums ${f1(mast?.at - hum?.st)} s, then it is struck`); say(!!burnt, `standing at its foot cost ${f1(burnt?.by)}`);
  await wait(35_000); l = await log(p); const bolts = l.filter((e) => e.k === 'bolt' && e.type === 'bolt'), claps = l.filter((e) => e.k === 'thunder');
  const pairs = claps.map((e) => ({ e, b: bolts.filter((o) => o.at <= e.t).at(-1) })).filter((q) => q.b), late = pairs.map(({ e, b }) => e.t - b.at - e.far / SOUND);
  say(bolts.length > 3 && claps.length >= bolts.length - 1, `${bolts.length} bolts, ${claps.length} claps of thunder`); say(late.every((x) => x > -0.05 && x < 0.25), `each clap comes ${f1(Math.min(...late))} to ${f1(Math.max(...late))} s off what its distance (${f1(Math.min(...claps.map((e) => e.far)))} to ${f1(Math.max(...claps.map((e) => e.far)))} m) asks`);
  say(claps.every((e) => e.heard), `${claps.filter((e) => e.heard).length} of ${claps.length} were loud enough to sound`); for (const e of l.filter((q) => q.k === 'news')) console.log(`     ${f1(e.st - t0)} s  "${e.news}"`);
  say(!c.faults.length, `no complaint from the page ${c.faults.join(' | ')}`); await c.done();
}

if (what === 'alone') {
  // As every real voyage has it: `tempest` is what the server assumes for them. Nothing else is asked for.
  const { chromium } = await import('@playwright/test'), br = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }), p = await br.newPage({ viewport: { width: 960, height: 540 } }); let asked = 0;
  await p.route('**/matchmake/**', (r) => { const q = r.request(); if (q.method() !== 'POST') return r.continue(); asked++; return r.continue({ postData: JSON.stringify({ ...JSON.parse(q.postData() || '{}'), tempest: 1 }) }); });
  await p.goto(`${process.env.URL}/?test=1&dpr=0.5&port=${process.env.PORT}`); await p.waitForFunction(() => window.__dm?.ready(), null, { timeout: 45_000 }); await p.evaluate(() => window.__dm.board()); await watch(p);
  const t0 = await now(p), e = await until(p, (q) => q.k === 'news' && /storm is on its way/i.test(q.news), 500_000); say(asked > 0 && e && e.st > STORM.first - STORM.seen - 5, `"${e?.news}" by itself ${f1(e?.st)} s into the voyage (watched from ${f1(t0)})`); await p.screenshot({ path: `${process.env.OUT}alone.png` });
  const came = e && await until(p, (q) => q.k === 'news' && /storm is on us/i.test(q.news), 145_000); say(!!came, `"${came?.news}" ${f1(came?.st - e?.st)} s later`); await br.close();
}
console.log(bad ? `${bad} faults` : 'Nothing wrong but what the pictures show.'); process.exit(bad ? 1 : 0);
