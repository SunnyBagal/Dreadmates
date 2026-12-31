// Four friends on four pages, thrown into the thick of it: the whale and the false beacon, four of Ember's kegs, a fight with a pair of raiders, or a lost ship.
//   node tools/four.mjs http://localhost:2906 <folder for pictures> powers|keg|pair|pair-t|loss
//   pair: everybody at the guns, nobody steers and nobody calls. pair-t: as pair, but Marlow marks a raider with T, and the next when that one is done with
// The raiders are set down near by and the ultimates are filled, so the server must run with DM_TEST=1. From there on it is real keys, real guns and the server's own rules. The script does the aiming.
import { mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { FRAME, WORK } from '../shared/src/index.ts';
const at = process.argv[2] ?? 'http://localhost:2906', dir = process.argv[3] ?? '.shots/four', what = process.argv[4] ?? 'powers', faults = [], began = Date.now(); let bad = 0;
mkdirSync(dir, { recursive: true });
const say = (ok, text) => { if (!ok) bad++; console.log(`${String(Math.round((Date.now() - began) / 1000)).padStart(4)} s  ${ok ? 'yes' : 'NO '}  ${text}`); };
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const WHO = [['Marlow', 9], ['Smoke', 10], ['Rook', 1], ['Tully', 4]];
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
    foes: [...v.foes].map((f, i) => ({ is: f.is, men: f.men, x: f.ship?.x, z: f.ship?.z, flood: f.ship?.flood, y: d.fight().foes[i].pose.y, far: f.ship ? Math.hypot(f.ship.x - s.x, f.ship.z - s.z) : Infinity })), works: [...v.works].filter((w) => w.kind).map((w) => ({ kind: w.kind, slot: w.slot, frame: w.frame, x: w.x, y: w.y, z: w.z, n: w.n })) }; });
/** Being set down somewhere by a test command is not a correction. */
const calm = () => Promise.all(browser.contexts().map((c) => c.pages()[0].evaluate(() => { window.jump = window.__dm.net().correction = 0; })));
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
  const [marlow, smoke] = crew; let s = await look(marlow);
  say(s.crew === 4, `four are aboard (${s.crew})`);
  await test(marlow, { at: [220, -260, 0], anchor: 0, sail: 0.5, speed: 4, hour: 14, storm: 0.2, voyage: 3 });
  await marlow.waitForTimeout(1500); await calm();
  if (what === 'powers') {
    for (const [i, p] of [marlow, smoke].entries()) await test(p, { place: [0.6, await p.evaluate(() => window.__dm.net().ship.deck), 1 - i * 2] });
    await marlow.waitForTimeout(400); await marlow.keyboard.press('KeyX'); await marlow.waitForTimeout(400);
    say(!(await look(marlow)).calling, 'an empty ultimate is not called by X');
    await test(marlow, { ult: 100 }); await marlow.waitForTimeout(400); await marlow.keyboard.press('KeyX'); await marlow.waitForTimeout(600);
    s = await look(marlow); say(!s.calling && s.ult === 100, `with no raider near the whale does not come, and nothing is lost (${s.ult})`); await shot(marlow, 'refused');
    await test(marlow, { foe: { far: 70, bearing: 1.2, heading: 0.2 } }); await marlow.waitForTimeout(700);
    s = await look(marlow); const flood = s.foes[0].flood, y = s.foes[0].y; await face(marlow, s.foes[0].x, s.foes[0].z); await face(smoke, s.foes[0].x, s.foes[0].z); await marlow.waitForTimeout(150); await marlow.keyboard.press('KeyX');
    s = await wait(marlow, 6000, (o) => o.works.some((w) => w.kind === WORK.WHALE)); say(s.works.some((w) => w.kind === WORK.WHALE), 'X called the whale'); await shot(marlow, 'whale-called');
    let high = -9; for (let i = 0; i < 22; i++) { s = await look(marlow); high = Math.max(high, s.foes[0].y); if (i === 9) await Promise.all([shot(marlow, 'whale-Marlow'), shot(smoke, 'whale-Smoke')]); await marlow.waitForTimeout(120); }
    await marlow.waitForTimeout(2500); s = await look(marlow);
    say(high - y > 1, `it threw her ${(high - y).toFixed(1)} m up (3.4 if struck in full), and her water went from ${flood.toFixed(2)} to ${s.foes[0].flood?.toFixed(2)}`);
    s = await wait(marlow, 5000, (o) => !o.calling); say(!s.calling && !s.works.some((w) => w.kind === WORK.WHALE), 'and it was over, with nothing left lying about');
    // The beacon, thirty to forty metres off, with her on the far side of it.
    await test(smoke, { ult: 100, foe: { far: 120, bearing: 1.4, heading: -1.7 }, hour: 22 }); await smoke.waitForTimeout(900);
    s = await look(smoke); const f0 = s.foes[0]; await face(smoke, f0.x, f0.z, 0.1); await face(marlow, f0.x, f0.z); await smoke.waitForTimeout(150); await smoke.keyboard.press('KeyX');
    s = await wait(smoke, 6000, (o) => o.works.some((w) => w.kind === WORK.BEACON)); let w = s.works.find((o) => o.kind === WORK.BEACON);
    say(!!w, w ? `X lit the beacon ${Math.hypot(w.x - s.ship.x, w.z - s.ship.z).toFixed(0)} m from us` : 'no beacon was lit');
    if (w) {
      const gap = (o) => Math.hypot(o.foes[0].x - w.x, o.foes[0].z - w.z), first = gap(s), wet = s.foes[0].flood; let least = first, shown = false, most = wet;
      for (let i = 0; i < 110 && s.calling; i++) { await smoke.waitForTimeout(120); s = await look(smoke); if (s.foes[0].x === undefined) break; least = Math.min(least, gap(s)); most = Math.max(most, s.foes[0].flood); if (!shown && i > 18) { shown = true; await Promise.all([shot(smoke, 'beacon-Smoke'), shot(marlow, 'beacon-Marlow')]); } }
      await shot(smoke, 'beacon-end'); say(least < first - 10, `she went for it: from ${first.toFixed(0)} to ${least.toFixed(0)} m off it, and her water from ${wet.toFixed(2)} to ${most.toFixed(2)}`);
    }
    const told = (await news(crew[2])).filter((n) => n.type === 'ult').map((n) => `${n.hero} ${n.k}`); say(['9 call', '9 on', '9 over', '10 call', '10 on', '10 over'].every((k) => told.includes(k)), `Rook, who did nothing, was told of both: ${told.join(', ')}`);
  }
  if (what === 'keg') {
    // Nobody can choose a hero who is taken, so a test command makes all four Ember. Each lobs a keg at another man of hers, where their own page shows him and will show him when it lands.
    await test(marlow, { anchor: 1, sail: 0, speed: 0, storm: 0, mates: false, holdFire: true, foe: { far: 24, bearing: 1.5, heading: 0 }, aces: [1, 6] });
    await Promise.all(crew.map(async (p, i) => test(p, { hero: 2, place: [1.2, await p.evaluate(() => window.__dm.net().ship.deck), 3 - i * 2] })));
    await marlow.waitForTimeout(1500); await calm(); console.log(`        the line is ${(await marlow.evaluate(() => window.__dm.net().ping)).toFixed(0)} ms, and she lies ${(await look(marlow)).foes[0].far.toFixed(0)} m off`);
    for (const [i, p] of crew.entries()) {
      // Within a fair throw: past 30 m it is in the air for two seconds, and she turns meanwhile.
      s = await wait(p, 40_000, (o) => o.foes[0].far < 28);
      const mine = async () => (await news(p)).filter((n) => n.type === 'able' && n.k === 'lob' && n.slot === s.me.slot), had = (await mine()).length;
      const aim = await p.evaluate((i) => new Promise((done) => {
        const d = window.__dm, turn = (v) => Math.atan2(Math.sin(v), Math.cos(v)), man = () => { const g = d.fight().foes[0].crew[i].group; g.updateWorldMatrix(true, false); const e = g.matrixWorld.elements; return { x: e[12], y: e[13] + 1.1, z: e[14], t: performance.now() }; };
        const { G, SPEED, UP, DROP } = { G: 15, SPEED: 25, UP: 0.16, DROP: 0.15 }, path = []; let n = 0;
        const f = () => {
          const m = man(), c = d.camera.matrixWorld.elements, eye = { x: c[12], y: c[13] - DROP, z: c[14] }; path.push(m); if (path.length > 30) path.shift();
          const o = path[0], dt = (m.t - o.t) / 1000 || 1, vx = (m.x - o.x) / dt, vy = (m.y - o.y) / dt, vz = (m.z - o.z) / dt;
          let time = 1, up = 0, yaw = 0;
          for (let k = 0; k < 8; k++) { const x = m.x + vx * time - eye.x, y = m.y + vy * time * 0 - eye.y, z = m.z + vz * time - eye.z, far = Math.hypot(x, z), s2 = SPEED * SPEED, root = Math.sqrt(Math.max(0, s2 * s2 - G * (G * far * far + 2 * y * s2))); up = Math.atan((s2 - root) / (G * far)); time = far / (SPEED * Math.cos(up)); yaw = Math.atan2(x, z); }
          up -= UP;
          // Where the eye really looks, with the ship's roll in it, against where it should.
          const X = -c[8], Y = -c[9], Z = -c[10], offYaw = turn(yaw - Math.atan2(X, Z)), offUp = up - Math.asin(Y);
          if (++n > 45 && Math.abs(offYaw) < 0.006 && Math.abs(offUp) < 0.006 || n > 240) { for (const e of ['keydown', 'keyup']) setTimeout(() => window.dispatchEvent(new KeyboardEvent(e, { code: 'KeyQ', key: 'q', bubbles: true })), e === 'keyup' ? 80 : 0); return done({ far: Math.hypot(m.x - eye.x, m.z - eye.z), speed: Math.hypot(vx, vz), off: Math.hypot(offYaw, offUp) }); }
          d.controls.yaw += offYaw * 0.6; d.controls.pitch += offUp * 0.6; requestAnimationFrame(f);
        }; f();
      }), i);
      await p.waitForTimeout(700); if (i === 1) await shot(p, 'flying'); await p.waitForTimeout(900);
      const lob = (await mine())[had], at = lob && (await look(p)).works.find((w) => w.kind === WORK.KEG && w.slot === lob.slot);
      say(at && (at.frame === FRAME.FOE), `keg ${i + 1}, at a man ${aim.far.toFixed(0)} m off going ${aim.speed.toFixed(1)} m/s, aimed within ${(aim.off * 57.3).toFixed(1)} degrees: ${!lob ? 'was never thrown' : !at ? 'has gone' : at.frame === FRAME.FOE ? `sticks aboard her at ${at.x.toFixed(1)}, ${at.y.toFixed(1)}, ${at.z.toFixed(1)}` : at.frame === FRAME.WATER ? 'fell in the sea' : `is in frame ${at.frame}`}`);
      await shot(p, `keg-${i + 1}`);
    }
    await marlow.waitForTimeout(6000); s = await look(marlow); await shot(marlow, 'after');
    const told = (await news(marlow)).filter((n) => n.type === 'able' || n.type === 'blast'); console.log(`        told: ${told.map((n) => `${n.k ?? n.type}${n.slot ?? ''}`).join(', ')}; her water ${s.foes[0].flood?.toFixed(2)}, men ${s.foes[0].men.toString(2)}`);
  }
  if (what.startsWith('pair')) {
    await Promise.all(crew.map((p, i) => test(p, { station: 10 + i })));
    await test(marlow, { foe: { far: 100, bearing: 1.1, heading: 0 }, foe2: { far: 110, bearing: -1.2, heading: 0 }, aces: [2, 7], aces2: [5, 6] }); await marlow.waitForTimeout(1000);
    s = await look(marlow); say(s.foes.every((f) => f.is === 1), `two raiders, at ${s.foes.map((f) => f.far.toFixed(0)).join(' and ')} m`);
    await calm(); await Promise.all(crew.map(gunner)); await marlow.waitForTimeout(6000); await Promise.all(crew.map((p, i) => shot(p, `fight-${WHO[i][0]}`)));
    const from = Date.now(), log = [], down = [0, 0, 0, 0], was = [100, 100, 100, 100], took = [0, 0, 0, 0]; let low = 100, wet = 0, both, called = -1, back = 0; while (Date.now() - from < 145_000) { const all = await Promise.all(crew.map(look));
      all.forEach((o, i) => { if (o.hp < was[i]) took[i] += was[i] - o.hp; if (o.hp <= 0 && was[i] > 0) down[i]++; was[i] = o.hp; });
      // Whoever was knocked out goes back to the gun, as anybody would.
      for (const [i, o] of all.entries()) if (o.hp > 0 && o.me.station === 0) { back++; await test(crew[i], { station: 10 + i }); }
      const prey = all[0].foes.map((f, i) => [f.is === 1 ? f.far : Infinity, i]).sort((a, b) => a[0] - b[0])[0];
      if (what === 'pair-t' && prey[0] < 400 && (called < 0 || all[0].foes[called].is !== 1)) { const f = all[0].foes[prey[1]]; await face(marlow, f.x, f.z); await marlow.waitForTimeout(50); await marlow.keyboard.press('KeyT', { delay: 60 }); await marlow.waitForTimeout(400); if ((await look(marlow)).mark) called = prey[1]; } low = Math.min(low, ...all.map((o) => o.hp)); wet = Math.max(wet, all[0].ship.flood); if (Date.now() - from > log.length * 8000) { const o = all[0]; log.push(`        ${String(Math.round((Date.now() - from) / 1000) + 6).padStart(4)} s  ours ${(o.ship.flood * 100).toFixed(0)}%  ${o.foes.map((f) => (f.is === 1 ? `${f.far.toFixed(0)} m ${((f.flood ?? 0) * 100).toFixed(0)}%` : ['gone', '', 'sinking', 'taken'][f.is])).join('  ')}  health ${all.map((x) => x.hp).join(' ')}  men ${o.foes.map((f) => [0, 1, 2, 3].filter((k) => f.men >> k & 1).length).join('+')}  ${await marlow.evaluate(() => [...document.querySelectorAll('*')].filter((e) => !e.children.length && /^Bo$/.test(e.textContent)).map((e) => e.parentElement.textContent)[0] ?? '')}`); } if (all[0].foes.every((f) => f.is !== 1) || all[0].ship.flood >= 1) { both = true; break; } await marlow.waitForTimeout(400); }
    await Promise.all(crew.map((p, i) => shot(p, `end-${WHO[i][0]}`))); s = await look(marlow);
    const all = await news(marlow), hits = all.filter((n) => n.type === 'hit' && n.k === 'ship');
    say(both, `${both ? 'the fight ended' : 'no end'} after ${((Date.now() - from) / 1000 + 6).toFixed(0)} s: raiders ${s.foes.map((f) => ['gone', 'sailing', 'sinking', 'taken'][f.is]).join(' and ')}. We hit ${hits.filter((n) => n.ship).length} times, they hit ${hits.filter((n) => !n.ship).length}, most water ${wet.toFixed(2)}, least health ${low}`); console.log(`        knocked out ${WHO.map(([w], i) => `${w} ${down[i]}`).join(', ')}; health lost ${took.join(', ')}; put back to the guns ${back} times`);
    console.log(log.join('\n')); console.log(`        news: ${all.filter((n) => n.type === 'news').map((n) => n.id).join(', ')}`);
  }
  if (what === 'loss') {
    // Holed and half full already, against a hard pair. Nobody lifts a hand but Tully, who jumps.
    await test(marlow, { voyage: 8, hull: 0.3, flood: 0.55, breach: 6, foe: { far: 45, bearing: 1.4, heading: 0 }, foe2: { far: 50, bearing: -1.4, heading: 0 }, aces: [2, 6], aces2: [5, 7] });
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
