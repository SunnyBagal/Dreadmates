// Four friends on four pages, thrown into the thick of it: the whale and the false beacon, a fight with a pair of raiders, or a lost ship.
//   node tools/four.mjs http://localhost:2906 <folder for pictures> powers|pair|loss
// The raiders are set down near by and the ultimates are filled, so the server must run with DM_TEST=1. From there on it is real keys, real guns and the server's own rules. The script does the aiming.
import { mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { FRAME, WORK } from '@dreadmates/shared';
const at = process.argv[2] ?? 'http://localhost:2906', dir = process.argv[3] ?? '.shots/four', what = process.argv[4] ?? 'powers', faults = [], began = Date.now(); let bad = 0;
mkdirSync(dir, { recursive: true });
const say = (ok, text) => { if (!ok) bad++; console.log(`${String(Math.round((Date.now() - began) / 1000)).padStart(4)} s  ${ok ? 'yes' : 'NO '}  ${text}`); };
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const WHO = [['Marlow', 9], ['Wick', 10], ['Rook', 1], ['Tully', 4]];
async function page([who, hero], room) {
  const p = await (await browser.newContext({ viewport: { width: 960, height: 540 } })).newPage();
  p.on('pageerror', (e) => faults.push(`${who}: ${e.message}`)); p.on('console', (m) => { if (m.type() === 'error') faults.push(`${who}: ${m.text()}`); });
  await p.goto(`${at}/?test=1&dpr=0.6&mates=1&seed=5&hero=${hero}&ship=3${room ? `&room=${room}` : ''}`);
  await p.waitForFunction(() => window.__dm?.ready(), null, { timeout: 60_000 });
  await p.evaluate(() => { const d = window.__dm, n = d.net(), was = n.onBattle; window.news = []; n.onBattle = (t, m) => { window.news.push({ type: t, t: n.voyage.t, ...(typeof m === 'object' ? m : { id: m }) }); was(t, m); }; d.board();
    window.frames = 0; window.since = performance.now(); window.jump = 0; const f = () => { window.frames++; window.jump = Math.max(window.jump, n.correction); requestAnimationFrame(f); }; f(); });
  return p;
}
const shot = (p, name) => p.screenshot({ path: `${dir}/${what}-${name}.png` });
const test = (p, m) => p.evaluate((m) => window.__dm.net().room.send('test', m), m);
const look = (p) => p.evaluate(() => { const d = window.__dm, n = d.net(), v = n.voyage, me = d.self(), s = v.ship;
  return { t: v.t, me: { x: me.x, y: me.y, z: me.z, frame: me.frame, station: me.station, slot: n.slot }, hp: n.hp, ult: v.ults[n.slot], ship: { x: s.x, z: s.z, flood: s.flood, heading: s.heading }, crew: n.crewSize, calling: v.calling.hero, mark: v.mark,
    foes: [...v.foes].map((f, i) => ({ is: f.is, men: f.men, x: f.ship?.x, z: f.ship?.z, flood: f.ship?.flood, y: d.fight().foes[i].pose.y, far: f.ship ? Math.hypot(f.ship.x - s.x, f.ship.z - s.z) : Infinity })), works: [...v.works].filter((w) => w.kind).map((w) => ({ kind: w.kind, x: w.x, z: w.z, n: w.n })) }; });
const news = (p) => p.evaluate(() => window.news);
/** Turns the head towards a place on the sea, `down` below level. */
const face = (p, x, z, down = 0) => p.evaluate(([x, z, down]) => { const d = window.__dm, s = d.net().voyage.ship, me = d.self(), on = me.frame === 0, c = Math.cos(s.heading), k = Math.sin(s.heading), X = on ? s.x + me.x * c + me.z * k : me.x, Z = on ? s.z - me.x * k + me.z * c : me.z; d.controls.yaw = Math.atan2(x - X, z - Z) - (on ? s.heading : 0); d.controls.pitch = -down; }, [x, z, down]);
/** As in tools/friends.mjs, but at whichever raider this gun bears on. */
const gunner = (p) => p.evaluate(() => {
  const d = window.__dm, turn = (v) => Math.atan2(Math.sin(v), Math.cos(v)); let ex = 0, ey = 0, next = 0, down = false;
  setInterval(() => {
    const n = d.net(), v = n.voyage, me = n.self, gun = n.ship.cannons[me.station - 10], now = performance.now(), press = (to) => { if (to !== down) { down = to; window.dispatchEvent(new MouseEvent(to ? 'mousedown' : 'mouseup', { button: 0 })); } };
    if (!gun) return press(false);
    if (now > next) { next = now + 300 + Math.random() * 500; ex = (Math.random() - 0.5) * 0.09; ey = (Math.random() - 0.5) * 0.04; }
    let best;
    for (const [i, f] of [...v.foes].entries()) {
      if (f.is !== 1 || !f.ship) continue;
      const foe = d.fight().foes[i].pose; let dx = foe.x - d.pose.x, dz = foe.z - d.pose.z; const time = Math.hypot(dx, dz) / 75;
      dx += (Math.sin(f.ship.heading) * f.ship.speed - Math.sin(v.ship.heading) * v.ship.speed) * time; dz += (Math.cos(f.ship.heading) * f.ship.speed - Math.cos(v.ship.heading) * v.ship.speed) * time;
      const far = Math.max(4, Math.hypot(dx, dz) - 2.4), yaw = turn(Math.atan2(dx, dz) - d.pose.heading);
      if (far < 110 && Math.abs(turn(yaw - gun.side * Math.PI / 2)) < 0.6 && (!best || far < best.far)) best = { far, yaw, y: foe.y };
    }
    if (best) { d.controls.yaw = best.yaw + ex; d.controls.pitch = Math.atan((best.y + 1.2 - (d.pose.y + 2.1) + 10 * (best.far / 75) ** 2) / best.far) + ey; }
    press(!!best);
  }, 40);
});
const wait = async (p, ms, until) => { const from = Date.now(); let s = await look(p); while (!until(s) && Date.now() - from < ms) { await p.waitForTimeout(150); s = await look(p); } return s; };
try {
  const crew = [await page(WHO[0])], room = await crew[0].evaluate(() => window.__dm.net().room.roomId);
  crew.push(...await Promise.all(WHO.slice(1).map((w) => page(w, room))));
  const [marlow, wick] = crew; let s = await look(marlow);
  say(s.crew === 4, `four are aboard (${s.crew})`);
  await test(marlow, { at: [220, -260, 0], anchor: 0, sail: 0.5, speed: 4, hour: 14, storm: 0.2, voyage: 3 });
  await marlow.waitForTimeout(800);
  if (what === 'powers') {
    for (const [i, p] of [marlow, wick].entries()) await test(p, { place: [0.6, await p.evaluate(() => window.__dm.net().ship.deck), 1 - i * 2] });
    await marlow.waitForTimeout(400); await marlow.keyboard.press('KeyX'); await marlow.waitForTimeout(400);
    say(!(await look(marlow)).calling, 'an empty ultimate is not called by X');
    await test(marlow, { ult: 100 }); await marlow.waitForTimeout(400); await marlow.keyboard.press('KeyX'); await marlow.waitForTimeout(600);
    s = await look(marlow); say(!s.calling && s.ult === 100, `with no raider near the whale does not come, and nothing is lost (${s.ult})`); await shot(marlow, 'refused');
    await test(marlow, { foe: { far: 70, bearing: 1.2, heading: 0.2 } }); await marlow.waitForTimeout(700);
    s = await look(marlow); const flood = s.foes[0].flood, y = s.foes[0].y; await face(marlow, s.foes[0].x, s.foes[0].z); await face(wick, s.foes[0].x, s.foes[0].z); await marlow.waitForTimeout(150); await marlow.keyboard.press('KeyX');
    s = await wait(marlow, 6000, (o) => o.works.some((w) => w.kind === WORK.WHALE)); say(s.works.some((w) => w.kind === WORK.WHALE), 'X called the whale'); await shot(marlow, 'whale-called');
    let high = -9; for (let i = 0; i < 16; i++) { s = await look(marlow); high = Math.max(high, s.foes[0].y); if (i === 5) await Promise.all([shot(marlow, 'whale-Marlow'), shot(wick, 'whale-Wick')]); await marlow.waitForTimeout(120); }
    await marlow.waitForTimeout(2500); s = await look(marlow);
    say(high - y > 1.2, `it threw her ${(high - y).toFixed(1)} m up (3.4 if struck in full), and her water went from ${flood.toFixed(2)} to ${s.foes[0].flood?.toFixed(2)}`);
    s = await wait(marlow, 5000, (o) => !o.calling); say(!s.calling && !s.works.some((w) => w.kind === WORK.WHALE), 'and it was over, with nothing left lying about');
    // The beacon, thirty to forty metres off, with her on the far side of it.
    await test(wick, { ult: 100, foe: { far: 120, bearing: 1.4, heading: -1.7 }, hour: 22 }); await wick.waitForTimeout(900);
    s = await look(wick); const f0 = s.foes[0]; await face(wick, f0.x, f0.z, 0.1); await face(marlow, f0.x, f0.z); await wick.waitForTimeout(150); await wick.keyboard.press('KeyX');
    s = await wait(wick, 6000, (o) => o.works.some((w) => w.kind === WORK.BEACON)); let w = s.works.find((o) => o.kind === WORK.BEACON);
    say(!!w, w ? `X lit the beacon ${Math.hypot(w.x - s.ship.x, w.z - s.ship.z).toFixed(0)} m from us` : 'no beacon was lit');
    if (w) {
      const gap = (o) => Math.hypot(o.foes[0].x - w.x, o.foes[0].z - w.z), first = gap(s), wet = s.foes[0].flood; let least = first, shown = false, most = wet;
      for (let i = 0; i < 110 && s.calling; i++) { await wick.waitForTimeout(120); s = await look(wick); if (s.foes[0].x === undefined) break; least = Math.min(least, gap(s)); most = Math.max(most, s.foes[0].flood); if (!shown && i > 18) { shown = true; await Promise.all([shot(wick, 'beacon-Wick'), shot(marlow, 'beacon-Marlow')]); } }
      await shot(wick, 'beacon-end'); say(least < first - 10, `she went for it: from ${first.toFixed(0)} to ${least.toFixed(0)} m off it, and her water from ${wet.toFixed(2)} to ${most.toFixed(2)}`);
    }
    const told = (await news(crew[2])).filter((n) => n.type === 'ult').map((n) => `${n.hero} ${n.k}`); say(['9 call', '9 on', '9 over', '10 call', '10 on', '10 over'].every((k) => told.includes(k)), `Rook, who did nothing, was told of both: ${told.join(', ')}`);
  }
  if (what === 'pair') {
    await Promise.all(crew.map((p, i) => test(p, { station: 10 + i })));
    await test(marlow, { foe: { far: 100, bearing: 1.1, heading: 0 }, foe2: { far: 110, bearing: -1.2, heading: 0 } }); await marlow.waitForTimeout(1000);
    s = await look(marlow); say(s.foes.every((f) => f.is === 1), `two raiders, at ${s.foes.map((f) => f.far.toFixed(0)).join(' and ')} m`);
    await Promise.all(crew.map(gunner)); await marlow.waitForTimeout(6000); await Promise.all(crew.map((p, i) => shot(p, `fight-${WHO[i][0]}`)));
    const from = Date.now(); let low = 100, wet = 0, both; while (Date.now() - from < 105_000) { const all = await Promise.all(crew.map(look)); low = Math.min(low, ...all.map((o) => o.hp)); wet = Math.max(wet, all[0].ship.flood); if (all[0].foes.every((f) => f.is !== 1) || all[0].ship.flood >= 1) { both = true; break; } await marlow.waitForTimeout(400); }
    await Promise.all(crew.map((p, i) => shot(p, `end-${WHO[i][0]}`))); s = await look(marlow);
    const all = await news(marlow), hits = all.filter((n) => n.type === 'hit' && n.k === 'ship');
    say(both, `${both ? 'the fight ended' : 'no end'} after ${((Date.now() - from) / 1000 + 6).toFixed(0)} s: raiders ${s.foes.map((f) => ['gone', 'sailing', 'sinking', 'taken'][f.is]).join(' and ')}. We hit ${hits.filter((n) => n.ship).length} times, they hit ${hits.filter((n) => !n.ship).length}, most water ${wet.toFixed(2)}, least health ${low}`);
    console.log(`        news: ${all.filter((n) => n.type === 'news').map((n) => n.id).join(', ')}`);
  }
  if (what === 'loss') {
    // Holed and half full already, against a hard pair. Nobody lifts a hand but Tully, who jumps.
    await test(marlow, { voyage: 8, hull: 0.3, flood: 0.55, breach: 6, foe: { far: 45, bearing: 1.4, heading: 0 }, foe2: { far: 50, bearing: -1.4, heading: 0 } });
    s = await wait(marlow, 100_000, (o) => o.ship.flood >= 1); say(s.ship.flood >= 1, `she filled up in the fight (water ${s.ship.flood.toFixed(2)}), raiders ${s.foes.map((f) => f.is).join(' ')}`);
    await marlow.waitForTimeout(1200); await shot(marlow, 'sinking'); const tully = crew[3];
    for (let i = 0; i < 12 && (await look(tully)).me.frame !== FRAME.WATER; i++) { await tully.keyboard.press('Space'); await tully.waitForTimeout(400); }
    say((await look(tully)).me.frame === FRAME.WATER, 'Tully swam out of her'); await tully.keyboard.down('KeyW'); await shot(tully, 'swimming');
    const down = Date.now(); let all = []; while (Date.now() - down < 60_000) { all = await news(marlow); if (all.some((n) => n.id === 'new-ship')) break; await marlow.waitForTimeout(300); }
    say(all.some((n) => n.id === 'new-ship'), `a new ship came: ${all.filter((n) => n.type === 'news').map((n) => n.id).join(', ')}`); await marlow.waitForTimeout(1500);
    const now = await Promise.all(crew.map(look)); await shot(marlow, 'new-ship'); await shot(tully, 'left-behind');
    for (const [i, o] of now.entries()) say(o.hp > 0 && (i === 3 ? o.me.frame === FRAME.WATER : o.me.frame === FRAME.SHIP), `${WHO[i][0]} ${o.me.frame === FRAME.SHIP ? 'woke aboard' : o.me.frame === FRAME.WATER ? 'swims' : `is in frame ${o.me.frame}`}, health ${o.hp}, water aboard ${o.ship.flood.toFixed(2)}`);
    await marlow.evaluate(() => { window.__dm.controls.yaw = 0; }); await marlow.keyboard.down('KeyW'); await marlow.waitForTimeout(700); await marlow.keyboard.up('KeyW'); s = await look(marlow); say(Math.hypot(s.me.x - now[0].me.x, s.me.z - now[0].me.z) > 0.5, 'Marlow can walk the new deck');
    await tully.keyboard.up('KeyW'); const till = Date.now(); s = await wait(tully, 60_000, (o) => o.me.frame === FRAME.SHIP); await shot(tully, 'after');
    say(s.me.frame === FRAME.SHIP, `Tully ${s.me.frame === FRAME.SHIP ? `was aboard again after ${((Date.now() - till) / 1000).toFixed(0)} s` : 'was not aboard again within 60 s'}`);
  }
  const how = await Promise.all(crew.map((p) => p.evaluate(() => ({ fps: window.frames / (performance.now() - window.since) * 1000, jump: window.jump, ping: window.__dm.net().ping }))));
  console.log(`        four pages at ${how.map((h) => h.fps.toFixed(0)).join(', ')} frames a second, largest corrections ${how.map((h) => (h.jump * 100).toFixed(1)).join(', ')} cm, line ${how[0].ping.toFixed(0)} ms`);
  say(!faults.length, `no errors on any page${faults.length ? `: ${[...new Set(faults)].join(' | ')}` : ''}`);
} catch (e) { say(false, e.message); } finally { await browser.close(); }
process.exitCode = bad ? 1 : 0;
