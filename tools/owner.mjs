// The owner's own wishes for loop 3, played with real keys, as Rook on the Sloop with Bo and Ember for mates: ashore and nobody follows, up to the wheel and Bo stays, F and he leaves it, steer at a raider and he mans a gun,
// F at the gun beside you, Ember's power from the ring, T twice and the gap closes, over to her, beat her crew, down into her hold, and carry something home.
//   node tools/owner.mjs http://localhost:2906 <folder for pictures> [hook]: only from the crossing on, by the hook and with no T, so nobody has told Bo to come close
//      with DM_TEST=1, for only the raider's coming is arranged
// The script turns the head and reads where things are. If a step fails it says NO, is helped over it by a test command, and goes on, so that one fault does not hide the next.
import { mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { FRAME, HELM, HELM_SAYS, LOOT, MEN, RAIDER, SLOOP, STATION, hullHalfWidth } from '../shared/src/index.ts';
const at = process.argv[2] ?? 'http://localhost:2906', dir = process.argv[3] ?? '.shots/owner', hook = process.argv[4] === 'hook', faults = [], began = Date.now(); let bad = 0;
mkdirSync(dir, { recursive: true });
const say = (ok, text) => { if (!ok) bad++; console.log(`${String(Math.round((Date.now() - began) / 1000)).padStart(4)} s  ${ok ? 'yes' : 'NO '}  ${text}`); return ok; }, note = (text) => console.log(`             ${text}`);
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await (await browser.newContext({ viewport: { width: 1120, height: 630 } })).newPage();
p.on('pageerror', (e) => faults.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') faults.push(m.text()); });
let shots = 0; const shot = (name) => p.screenshot({ path: `${dir}/${String(++shots).padStart(2, '0')}-${name}.png` }), rest = (ms) => p.waitForTimeout(ms);
const test = (m) => p.evaluate((m) => window.__dm.net().room.send('test', m), m);
const look = () => p.evaluate(() => { const d = window.__dm, n = d.net(), v = n.voyage, me = d.self(), s = v.ship, b = n.room.state.players.get('bo'), f = v.foes[0], g = d.fight().foes[0].pose, h = d.handy();
  return { mates: [0, 1, 2, 3, 4].filter((i) => n.isBot(i)).map((i) => ({ slot: i, name: n.nameOf(i), frame: n.mateAt(i)?.frame, y: n.mateAt(i)?.y })), me: { x: me.x, y: me.y, z: me.z, frame: me.frame, station: me.station, load: me.load, grounded: me.grounded }, hp: n.hp, act: h.act, prompt: document.getElementById('prompt')?.innerText.replace(/\s+/g, ' ').trim(), ember: [0, 1, 2, 3, 4].map((i) => n.mateAt(i)).filter((o) => o?.hero === 2).map((o) => ({ frame: o.frame, station: o.station, cool: o.cool }))[0], bo: b && { frame: b.frame, station: b.station, slot: b.slot, x: b.x, y: b.y, z: b.z, doing: v.doing[b.slot], item: b.item }, over: [...(f.fencers ?? [])].filter((m, i) => m.over && f.men >> i & 1).length, ship: { x: s.x, z: s.z, heading: s.heading, speed: s.speed, flood: s.flood, anchor: s.anchor }, mark: v.mark,
    foe: { is: f.is, men: f.men, far: f.ship ? Math.hypot(f.ship.x - s.x, f.ship.z - s.z) : Infinity, x: g.x, z: g.z, heading: g.heading, flood: f.ship?.flood }, loot: [...v.loot].map((l, i) => ({ i, kind: l.kind, frame: l.frame, x: l.x, y: l.y, z: l.z, by: l.by, deep: l.deep })).filter((l) => l.kind), news: window.news }; });
/** Looks until it is so, or the time is up. Gives the last look, and whether. */
const until = async (ms, so, each = 100) => { const from = Date.now(); let s = await look(); while (!so(s) && Date.now() - from < ms) { await rest(each); s = await look(); } return [so(s), s]; };
const doing = (s) => `Bo ${s.bo?.doing === HELM.SAILING ? 'sailing' : HELM_SAYS[s.bo?.doing] ?? `does ${s.bo?.doing}`}, at ${s.bo?.station === STATION.HELM ? 'the wheel' : s.bo?.station >= STATION.CANNON && s.bo?.station < STATION.DOWN ? 'a gun' : `station ${s.bo?.station}`}`;
const yaw = (y, pitch = 0) => p.evaluate(([y, pitch]) => { window.__dm.controls.yaw = y; window.__dm.controls.pitch = pitch; }, [y, pitch]);
/** On foot to a place in the space we stand in, eyes on it, W held. True once there. */
const walk = async (x, z, near = 0.35, ms = 5000) => {
  const gap = () => p.evaluate(([x, z]) => { const d = window.__dm, me = d.self(); d.controls.yaw = Math.atan2(x - me.x, z - me.z); d.controls.pitch = 0; return Math.hypot(x - me.x, z - me.z); }, [x, z]);
  let far = await gap(); await p.keyboard.down('KeyW'); const from = Date.now(); while (far > near && Date.now() - from < ms) { await rest(30); far = await gap(); } await p.keyboard.up('KeyW'); await rest(120); return far <= near + 0.3;
};
/** The head towards a place on the sea, whatever deck we stand on. */
const face = (x, z) => p.evaluate(([x, z]) => { const d = window.__dm, c = d.camera.position, me = d.self(), h = me.frame === 0 ? d.pose.heading : me.frame === 3000 ? d.fight().foes[0].pose.heading : 0; d.controls.yaw = Math.atan2(x - c.x, z - c.z) - h; d.controls.pitch = 0; }, [x, z]);
/** Where our own ship is, seen from the deck of the raider: her side of it. */
const ourSide = (s) => { const dx = s.ship.x - s.foe.x, dz = s.ship.z - s.foe.z; return Math.sign(dx * Math.cos(s.foe.heading) - dz * Math.sin(s.foe.heading)) || 1; };
const helm = SLOOP.stations.find((o) => o.id === STATION.HELM), stairs = SLOOP.stairs.x[0].reduce((a, b) => (a + b) / 2, 0);
/** Up the stairs by the side and to the wheel, stopping a step short of it. */
const toWheel = async () => { await walk(stairs, SLOOP.stairs.z1 + 0.6); await walk(stairs, SLOOP.stairs.z0 - 0.5); return walk(helm.x, helm.z, 0.45); };
const fromWheel = async () => { await walk(stairs, SLOOP.stairs.z0 - 0.5); return walk(stairs, SLOOP.stairs.z1 + 0.7); };
const atWheel = () => yaw(Math.atan2(helm.prop.x - helm.x, helm.prop.z - helm.z), -0.2);
/** Into the water beside our ship, or already in it: swims to her, takes hold and climbs. */
const climbHome = async () => { const from = Date.now(); let s = await look(); await p.keyboard.down('KeyW'); while (s.me.frame !== FRAME.SHIP && Date.now() - from < 45_000) { await face(s.ship.x, s.ship.z); if (s.act === 'climb') await p.keyboard.press('KeyF'); await rest(120); s = await look(); } await p.keyboard.up('KeyW'); return (await until(6000, (o) => o.me.frame === FRAME.SHIP && !o.me.station))[0]; };

try {
  await p.goto(`${at}/?test=1&dpr=0.75&seed=5&mates=1&hero=1&ship=4`); await p.waitForFunction(() => window.__dm?.ready(), null, { timeout: 60_000 });
  await p.evaluate(() => { const d = window.__dm, n = d.net(), was = n.onBattle; window.news = []; window.shots = 0; n.onBattle = (t, m) => { if (t === 'news') window.news.push(typeof m === 'object' ? m.id : m); if (t === 'fire') window.shots++; was(t, m); }; d.board(); n.hire([2]); });
  await rest(2500); let s = await look(), ok; say(s.bo?.frame === FRAME.SHIP && s.ship.anchor > 0.6, `aboard the Sloop at the pier. ${doing(s)}`); say(s.ember?.frame === FRAME.SHIP, 'Ember is hired and aboard');

  if (hook) { await test({ at: [220, -260, 0], anchor: 0, sail: 0.6, speed: 4 }); await until(8000, (o) => o.bo.station === STATION.HELM); s = await look(); } else {
  // 1. Ashore, and nobody follows.
  ok = false; for (const side of [1, -1]) { await walk(side * (hullHalfWidth(SLOOP, 0.9) - 0.8), 0.9, 0.3, 3000); await yaw(side * Math.PI / 2); await rest(250); if ((await look()).act === 'ashore') { ok = true; break; } }
  if (ok) await p.keyboard.press('KeyF'); [ok, s] = await until(5000, (o) => o.me.frame === FRAME.LAND && o.me.grounded);
  if (say(ok, `F stepped ashore (frame ${s.me.frame}, prompt "${s.prompt}")`)) {
    const pier = s.me, dx = s.me.x - s.ship.x, dz = s.me.z - s.ship.z, n = Math.hypot(dx, dz); await walk(s.me.x + dx / n * 9, s.me.z + dz / n * 9, 0.6, 4000);
    let left = 0; for (let i = 0; i < 40; i++) { s = await look(); if (s.bo.frame !== FRAME.SHIP || s.ember?.frame !== FRAME.SHIP) left++; await rest(400); }
    await shot('ashore'); say(!left, `16 s ashore, ${Math.hypot(s.me.x - s.ship.x, s.me.z - s.ship.z).toFixed(0)} m from her, and ${left ? `a mate had left her in ${left} looks of 40` : 'both mates stayed aboard'}. ${doing(s)}`);
    await walk(pier.x, pier.z, 0.5); if (!say(await climbHome(), 'back aboard')) await test({ place: [0.8, SLOOP.deck, 0.5] });
  }

  // 2. Under way, up to the wheel, and Bo keeps it until F.
  await rest(400); await face(0, 0); await p.keyboard.press('KeyT'); [ok, s] = await until(25_000, (o) => o.ship.speed > 3 && o.bo.station === STATION.HELM); say(ok, `T, and Bo sails: ${s.ship.speed.toFixed(1)} m/s. ${doing(s)}`);
  await toWheel(); await atWheel(); let off = 0; for (let i = 0; i < 40; i++) { s = await look(); if (s.bo.station !== STATION.HELM) off++; await rest(200); }
  await shot('by-the-wheel'); say(!off, `8 s beside him at the wheel, ${Math.hypot(s.me.x - helm.x, s.me.z - helm.z).toFixed(1)} m from it, and he ${off ? `let go of it in ${off} looks of 40` : 'kept it'}. Prompt "${s.prompt}"`);
  await atWheel(); await p.keyboard.press('KeyF'); [ok, s] = await until(3000, (o) => o.me.station === STATION.HELM && o.bo.station !== STATION.HELM); await shot('i-steer');
  if (!say(ok, `F gave me the wheel (I am at ${s.me.station}). ${doing(s)}`)) await test({ station: STATION.HELM });

  // 3. Steer at a raider, and he mans a gun by himself. Ember goes for this one, or she takes the only gun that bears.
  await p.evaluate(() => window.__dm.net().hire([])); await rest(600);
  await test({ at: [220, -260, 0], foe: { far: 130, bearing: 0.5, heading: 2 }, whole: true }); await rest(900); await p.evaluate(() => { window.shots = 0; });
  await p.keyboard.down('KeyW'); const from = Date.now(); let key = '', manned = 0; const steer = async (k) => { if (k === key) return; if (key) await p.keyboard.up(key); key = k; if (k) await p.keyboard.down(k); };
  while (Date.now() - from < 75_000) {
    s = await look(); if (s.foe.is !== 1) break;
    // At her while she is far, and side on once she is near.
    const to = Math.atan2(s.foe.x - s.ship.x, s.foe.z - s.ship.z) - s.ship.heading, side = Math.sin(to) >= 0 ? 1 : -1, off = Math.atan2(Math.sin(to - (s.foe.far > 60 ? 0 : side * 1.4)), Math.cos(to - (s.foe.far > 60 ? 0 : side * 1.4)));
    await steer(Math.abs(off) < 0.12 ? '' : off > 0 ? 'KeyA' : 'KeyD');
    if (s.bo.station >= STATION.CANNON && s.bo.station < STATION.DOWN) { if (!manned) { manned = Date.now(); note(`he went to a gun with her ${s.foe.far.toFixed(0)} m off, ${((manned - from) / 1000).toFixed(0)} s after I took the wheel`); await shot('bo-at-the-gun'); } if (Date.now() - manned > 15_000 && await p.evaluate(() => window.shots)) break; }
    await rest(120);
  }
  await shot('steering'); await steer(''); await p.keyboard.up('KeyW'); const fired = await p.evaluate(() => window.shots); say(!!manned, `I steered at her and Bo ${manned ? `manned a gun; ${fired} shots were heard from both ships since` : 'manned no gun in 75 s'}. She is ${s.foe.far.toFixed(0)} m off. ${doing(s)}`);
  await p.keyboard.press('KeyF'); [ok, s] = await until(12_000, (o) => o.me.station === STATION.NONE && o.bo.station === STATION.HELM); say(ok, `F let go of the wheel, and he took it again. ${doing(s)}`);

  // The gun beside me: at the rail within arm's reach of it, looking straight out to sea and not at it.
  await fromWheel(); s = await look(); const abeam = Math.sin(Math.atan2(s.foe.x - s.ship.x, s.foe.z - s.ship.z) - s.ship.heading) >= 0 ? 1 : -1, gun = SLOOP.stations.find((o) => o.id === STATION.CANNON + SLOOP.cannons.findIndex((c) => c.side === abeam));
  await walk(gun.x, gun.z + 0.5, 0.2); await yaw(abeam * Math.PI / 2); await rest(300); s = await look(); const offered = s.prompt; await p.keyboard.press('KeyF'); [ok, s] = await until(1500, (o) => o.me.station === gun.id); await shot('gun-beside-me');
  say(ok, `F at the gun beside me, ${Math.hypot(s.me.x - gun.x, s.me.z - gun.z).toFixed(1)} m from its place and looking past it: I am at ${s.me.station}, wanted ${gun.id}. Prompt was "${offered}"`); if (s.me.station) { await p.keyboard.press('KeyF'); await until(1500, (o) => !o.me.station); }

  // Ember's keg from the ring: hold E, choose her by number, lean the mouse to the right, let go.
  // The raider is put far off first, or Ember throws it by herself the moment she is hired. She comes near only once the ring is open.
  await test({ whole: true, holdFire: true, foe: { far: 190, bearing: 1.4, heading: 0 } }); await rest(500); await p.evaluate(() => window.__dm.net().hire([2])); await until(3000, (o) => o.ember); s = await look(); await face(s.foe.x, s.foe.z); await p.mouse.move(400, 300); await p.keyboard.down('KeyE'); await rest(600);
  const cards = await p.locator('#orders li:visible').allTextContents(), nth = cards.findIndex((t) => t.includes('Ember')) + 1; if (nth && (await p.locator('#orders p b').textContent()) !== 'Ember') await p.keyboard.press(`Digit${nth}`);
  await p.mouse.move(500, 300); await rest(250); const leaned = await p.locator('#orders .on b').first().textContent().catch(() => ''), ready = await p.locator('#orders .ready').textContent().catch(() => ''); await shot('ring'); await test({ foe: { far: 30, bearing: 1.4, heading: 0 } }); s = await look(); await face(s.foe.x, s.foe.z); const had = (await look()).ember?.cool; await p.keyboard.up('KeyE');
  [ok, s] = await until(6000, (o) => o.ember?.cool > 0); if (had) note(`she had thrown it by herself before I let go (${had}), so this proves only the words`); say(ok && !had && leaned === 'Sticky Keg', `the ring under E named "${leaned}" (${ready}), and Ember ${ok ? 'threw it' : 'did not throw it in 6 s'}. Cards: ${cards.join(' | ').replace(/\s+/g, ' ')}`);

  // One of theirs swings over to us, and I do nothing. Bo goes for him, and takes the wheel again.
  await p.evaluate(() => window.__dm.net().hire([])); await toWheel(); await test({ whole: true, holdFire: false, flood: 0, foe: { far: 30, bearing: 1.4, heading: 0 }, aces: [1, 7] }); let came = false, armed = 0, left_ = false; const watch = Date.now(); s = await look();
  while (Date.now() - watch < 60_000) { s = await look(); if (s.over && !came) { came = true; note(`one came over to us after ${((Date.now() - watch) / 1000).toFixed(0)} s`); } if (came && s.bo.item && !armed) { armed = s.bo.item; await shot('bo-the-guard'); } if (s.bo.frame !== FRAME.SHIP) left_ = true; if (came && !s.over) break; await test({ whole: true }); await rest(150); }
  say(came && !s.over && armed && !left_, came ? `Bo drew ${['nothing', 'the cutlass', 'the pistol', 'the rifle', 'the glass'][armed]}, ${left_ ? 'LEFT THE SHIP, ' : ''}and ${s.over ? 'he is still aboard us' : 'nobody of theirs is left on our deck'} after ${((Date.now() - watch) / 1000).toFixed(0)} s. ${doing(s)}` : 'nobody came over in 60 s, so nothing was seen of the guard');
  const back = Date.now(); [ok, s] = await until(35_000, (o) => o.bo.station === STATION.HELM); say(ok, `and ${ok ? `he took the wheel again after ${((Date.now() - back) / 1000).toFixed(0)} s` : 'he had not taken the wheel again in 35 s'}. ${doing(s)}`); await fromWheel();

  // 4. T twice, and the gap closes.
  s = await look(); if (s.foe.is !== 1) note(`she was no longer sailing (${s.foe.is}), so another was sent`); await test({ whole: true, flood: 0, ...(s.foe.is === 1 && s.foe.far < 200 ? {} : { foe: { far: 110, bearing: 1.2, heading: 0.3 } }) }); await rest(800);
  s = await look(); const start = s.foe.far; for (let i = 0; i < 2; i++) { s = await look(); await face(s.foe.x, s.foe.z); await rest(60); await p.keyboard.press('KeyT', { delay: 60 }); await rest(180); }
  const told = Date.now(); let least = start, trace = []; ok = false; while (Date.now() - told < 60_000 && !ok) { s = await look(); if (s.foe.is !== 1) break; least = Math.min(least, s.foe.far); if (Date.now() - told > trace.length * 5000) trace.push(`${s.foe.far.toFixed(0)} m (${HELM_SAYS[s.bo.doing] ?? s.bo.doing})`); ok = s.foe.far < 9; await rest(150); }
  await shot('gap-closed'); note(trace.join(', ')); say(ok, `T twice from ${start.toFixed(0)} m, marked ${s.mark}: least gap ${least.toFixed(0)} m between the middles of the ships after ${((Date.now() - told) / 1000).toFixed(0)} s`);

  }
  // 5. Over to her. With a small gap by a leap from the rail, and otherwise with Rook's hook. If she did not come near, she is put there.
  if (s.foe.is !== 1 || s.foe.far > 24) { note('she is put 22 m off'); await test({ foe: { far: 22, bearing: 1.5, heading: 0 }, aces: [5, 7], whole: true, flood: 0 }); await rest(1500); s = await look(); }
  await test({ whole: true }); const beam = () => p.evaluate(() => { const d = window.__dm, g = d.fight().foes[0].pose, dx = g.x - d.pose.x, dz = g.z - d.pose.z; return Math.sign(dx * Math.cos(d.pose.heading) - dz * Math.sin(d.pose.heading)) || 1; });
  let side = await beam(), how = ''; await walk(side * (hullHalfWidth(SLOOP, 0.6) - 0.6), 0.6, 0.3, 4000); s = await look();
  if (s.foe.far < 8.6) { how = 'by a leap'; await face(s.foe.x, s.foe.z); await p.keyboard.down('KeyW'); await p.keyboard.press('Space', { delay: 80 }); await rest(500); await p.keyboard.up('KeyW'); [ok, s] = await until(3000, (o) => o.me.frame === FRAME.FOE); if (!ok && s.me.frame === FRAME.WATER) { note('the leap fell short, into the sea'); await climbHome(); } } else ok = false;
  for (let tries = 0; !ok && tries < 5; tries++) { how = `with the hook, at try ${tries + 1}`; side = await beam(); await walk(side * (hullHalfWidth(SLOOP, 0.6) - 0.6), 0.6, 0.3, 3000);
    const near = await p.waitForFunction(([half, rail]) => { const d = window.__dm, { enemy } = d.parts(), eye = d.camera.position, f = d.fight().foes[0].pose, c = d.controls, s = Math.sign((d.pose.x - f.x) * Math.cos(f.heading) - (d.pose.z - f.z) * Math.sin(f.heading)) || 1, to = enemy.localToWorld(eye.clone().set(s * half, rail, 0)), dx = to.x - eye.x, dz = to.z - eye.z, far = Math.hypot(dx, dz); c.yaw = Math.atan2(dx, dz) - d.pose.heading; c.pitch = Math.atan2(to.y - eye.y, far); window.steady = far < 24 ? (window.steady ?? 0) + 1 : 0; return window.steady > 12; }, [RAIDER.beam, RAIDER.deck + RAIDER.rail], { timeout: 8_000 }).then(() => true, () => false);
    if (!near) { note('she was out of the hook\'s reach for 8 s, and is put 22 m off again'); await test({ foe: { far: 22, bearing: 1.5, heading: 0 }, aces: [5, 7], whole: true, flood: 0 }); await rest(1200); continue; }
    await p.keyboard.press('KeyQ'); [ok, s] = await until(4000, (o) => o.me.frame === FRAME.FOE && !o.me.station); }
  const gaps = []; let home = true; const spy = setInterval(() => look().then((o) => { if (home) gaps.push([o.foe.far, o.ship.speed]); }).catch(() => {}), 2000); spy.unref();
  await shot('aboard-her'); if (!say(ok, ok ? `aboard her ${how}, health ${s.hp}. ${s.bo.frame === FRAME.SHIP ? 'Bo stayed on our ship' : `BO IS IN FRAME ${s.bo.frame}`}` : `could not get aboard her (frame ${s.me.frame}, ${s.foe.far.toFixed(0)} m)`)) { await test({ foe: { far: 22, bearing: 1.5, heading: 0 }, whole: true, flood: 0 }); await rest(500); await test({ aboard: [0.3, -1.2] }); await rest(900); }

  // 6. Beat her crew with the cutlass.
  await p.keyboard.press('Digit2'); await rest(500); s = await look(); const men = (n) => { let c = 0; for (let i = 0; i < 4; i++) c += n >> i & 1; return c; }, first = men(s.foe.men & MEN.all), fight = Date.now(); let low = s.hp, falls = 0;
  while (Date.now() - fight < 100_000) {
    s = await look(); low = Math.min(low, s.hp); if (s.foe.is !== 1 || !(s.foe.men & MEN.all)) break; if (s.hp <= 0 || s.me.frame !== FRAME.FOE) { await p.keyboard.up('KeyW'); if (++falls > 3) break; await until(15_000, (o) => o.hp > 0 && !o.me.station); await test({ whole: true, aboard: [0.3, -1.2] }); await rest(700); await p.keyboard.press('Digit2'); await rest(400); continue; }
    const near = await p.evaluate(() => { const d = window.__dm, { enemy } = d.parts(), me = d.self(), men = d.net().voyage.foes[0].men; let best; for (const [i, c] of d.fight().foes[0].crew.entries()) { if (!(men >> i & 1)) continue; const e = c.group.matrixWorld.elements, l = enemy.worldToLocal(d.camera.position.clone().set(e[12], e[13], e[14])), far = Math.hypot(l.x - me.x, l.z - me.z); if (!best || far < best.far) best = { far, x: l.x, y: l.y, z: l.z }; } if (best) { d.controls.yaw = Math.atan2(best.x - me.x, best.z - me.z); d.controls.pitch = Math.max(-0.6, Math.min(0.6, Math.atan2(best.y - me.y, Math.max(1, best.far)))) - 0.1; } return best?.far ?? 99; });
    if (near > 1.7) { await p.keyboard.down('KeyW'); await rest(80); if (near < 2.4) await p.keyboard.up('KeyW'); } else { await p.keyboard.up('KeyW'); await p.evaluate(() => { for (const e of ['mousedown', 'mouseup']) window.dispatchEvent(new MouseEvent(e, { button: 0 })); }); await rest(120); }
  }
  await p.keyboard.up('KeyW'); await shot('her-crew'); s = await look(); const left = men(s.foe.men & MEN.all);
  if (!say(!left, `${first} men stood on her; ${left} are left after ${((Date.now() - fight) / 1000).toFixed(0)} s, least health ${low}. I was knocked out ${falls} times and put back aboard`)) { await until(20_000, (o) => o.hp > 0); await test({ whole: true, aboard: [0.3, -1.2], fell: true }); await rest(900); }
  [ok, s] = await until(5000, (o) => o.foe.is === 3); say(ok, `she struck her colours (${s.foe.is}). Prompt "${s.prompt}"`);

  // 7. Below, and something to carry.
  const { open, floor } = RAIDER.hold; await test({ whole: true }); await walk(1.1, open.z1 + 0.9, 0.4); await walk(0, open.z1 + 0.8, 0.3); await yaw(Math.PI, -0.3); await p.keyboard.down('KeyW'); [ok, s] = await until(5000, (o) => o.me.y < floor + 0.15, 30); await p.keyboard.up('KeyW'); await shot('her-hold');
  if (!say(ok, `down the stairs into her hold (y ${s.me.y.toFixed(1)}, floor ${floor}); there lie ${s.loot.filter((l) => l.frame === FRAME.FOE).map((l) => Object.keys(LOOT).find((k) => LOOT[k] === l.kind)).join(', ') || 'nothing'}`)) { await test({ aboard: [0, 0.6, 0, floor] }); await rest(700); s = await look(); }
  const goods = s.loot.filter((l) => l.frame === FRAME.FOE && !l.by).sort((a, b) => Math.abs(a.z) - Math.abs(b.z)); ok = false;
  for (const g of goods) { await walk(0, g.z, 0.3); await yaw(Math.atan2(g.x, 0), -0.4); await rest(250); s = await look(); if (s.act !== 'lift') continue; await p.keyboard.press('KeyF'); [ok, s] = await until(2000, (o) => o.me.load > 0); if (ok) break; }
  await shot('carrying'); say(ok, `F lifted something of hers (load ${s.me.load}, prompt "${s.prompt}")`); const load = s.me.load;

  // 8. And home with it.
  await walk(0, 0.9, 0.3); await yaw(0, 0.2); await p.keyboard.down('KeyW'); [ok, s] = await until(6000, (o) => o.me.y > RAIDER.deck - 0.1 && o.me.z > open.z1 + 0.2, 30); await p.keyboard.up('KeyW'); if (!say(ok, `up her stairs again (y ${s.me.y.toFixed(1)}), still carrying ${s.me.load}`)) { await test({ aboard: [0, open.z1 + 0.9] }); await rest(700); }
  s = await look(); home = false; clearInterval(spy); note(`while I was aboard her, every 2 s: ${gaps.map(([far, v]) => `${far.toFixed(0)} m at ${v.toFixed(1)} m/s`).join(', ')}`); say(s.foe.far < 25, `our ship lies ${s.foe.far.toFixed(0)} m off, between the middles, when I come up with the goods. ${doing(s)}`); await walk(ourSide(s) * 1.1, open.z1 + 0.6, 0.4); s = await look(); await walk(ourSide(s) * (hullHalfWidth(RAIDER, -0.6) - 0.8), -0.6, 0.35); s = await look(); await face(s.ship.x, s.ship.z);
  await yaw(ourSide(s) * Math.PI / 2); await p.keyboard.down('KeyW'); await p.keyboard.down('Space'); [ok, s] = await until(5000, (o) => o.me.frame !== FRAME.FOE, 40); await p.keyboard.up('Space'); await p.keyboard.up('KeyW'); note(`over her side, into ${s.me.frame === FRAME.SHIP ? 'our own ship' : s.me.frame === FRAME.WATER ? 'the sea' : `frame ${s.me.frame}`}, carrying ${s.me.load}`);
  if (s.me.frame !== FRAME.SHIP) await climbHome(); s = await look(); say(s.me.frame === FRAME.SHIP && s.me.load === load && !!load, `home aboard, with ${s.me.load || 'nothing'} in my arms`);
  if (s.me.load) { await walk(0.9, 1.2, 0.5, 2500); await p.keyboard.press('KeyF'); [ok, s] = await until(2500, (o) => !o.me.load && o.loot.some((l) => l.frame === FRAME.SHIP && l.kind === load)); await shot('home'); say(ok, 'and F set it down on our own deck'); }
  // E, "Loot", to all mates: somebody goes below in her for what is left, and brings it up. Only in the short play, for the long one has no time for it.
  if (hook) {
    s = await look(); const there = s.loot.filter((l) => l.frame === FRAME.FOE).length; note(`${there} things are left aboard her (${s.foe.is}), ${s.foe.far.toFixed(0)} m off`);
    await p.mouse.move(400, 300); await p.keyboard.down('KeyE'); await rest(600); await p.mouse.move(330, 370); await rest(250); const leaned = await p.locator('#orders .on b').first().textContent().catch(() => ''); await shot('loot'); await p.keyboard.up('KeyE');
    const from = Date.now(), over = new Set(), below = new Set(), took = {}; let landed;
    while (Date.now() - from < 70_000 && !landed) { s = await look();
      for (const m of s.mates) { if (m.frame === FRAME.FOE) { over.add(m.name); if (m.y < 0.5) below.add(m.name); } const l = s.loot.find((o) => o.by && o.by - 1 === m.slot); if (l && over.has(m.name)) took[m.name] ??= Object.keys(LOOT).find((k) => LOOT[k] === l.kind); if (took[m.name] && m.frame === FRAME.SHIP && !l) landed = m.name; }
      if (s.foe.is !== 3 && !Object.keys(took).length) break; await rest(150); }
    await shot('looted'); say(leaned === 'Loot' && landed, `the ring said "${leaned}"; crossed over: ${[...over].join(', ') || 'nobody'}; went below: ${[...below].join(', ') || 'nobody'}; took: ${Object.entries(took).map((o) => o.join(' ')).join(', ') || 'nothing'}; ${landed ? `${landed} brought it home` : 'nothing was brought home'} after ${((Date.now() - from) / 1000).toFixed(0)} s. ${s.loot.filter((l) => l.frame === FRAME.FOE).length} things left aboard her (${s.foe.is}). ${doing(s)}`);
  }
  note(`news: ${(await look()).news.join(', ')}`);
  say(!faults.length, `no errors on the page${faults.length ? `: ${[...new Set(faults)].join(' | ')}` : ''}`);
} catch (e) { say(false, e.message); await shot('stopped').catch(() => {}); } finally { await browser.close(); }
process.exitCode = bad ? 1 : 0;
