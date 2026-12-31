// Lost to the tornado with a friend: what the compass leads to, Bo coming with the next ship, F held to wake aboard, and swimming to her instead. And once a raider taken by it.
//   PORT=3106 CLIENT=5706 OUT=<folder> tools/turn.sh share tools/with.sh node tools/proofs/lifted.mjs [good|far] [raider]
import { FRAME, HERO, LINEUP, LOOT, TORNADO } from '../../shared/src/index.ts';
import { crew, wait } from '../crewplay.mjs';
const line = process.argv[2] ?? 'good', raider = process.argv[3] === 'raider', d = LINEUP.find((s) => s.level === 4); let bad = 0;
const say = (ok, t) => { if (!ok) bad++; console.log(`${ok ? 'yes' : 'NO '}  ${line}: ${t}`); return ok; }, f1 = (n) => (n ?? NaN).toFixed(1);
const c = await crew([HERO.ROOK, HERO.GALE], { line, query: '&ship=4', width: 1120, height: 630 }), [a, b] = c.ps;
for (const p of c.ps) await p.evaluate(() => { window.news = []; const n = window.__dm.net(), f = n.onBattle; n.onBattle = (k, m) => { if (k === 'news') window.news.push(m.id); return f(k, m); }; });
const look = (p) => p.evaluate(() => { const D = window.__dm, n = D.net(), v = n.voyage, s = v.ship, me = D.self(), f = D.memory[n.slot].feet, w = v.tornado, foe = v.foes[0]; return { frame: me.frame, station: me.station, hp: n.hp, far: Math.hypot(s.x - f.x, s.z - f.z), yaw: Math.atan2(s.x - f.x, s.z - f.z), ship: { x: s.x, z: s.z, speed: s.speed, flood: s.flood, anchor: s.anchor }, hull: v.hull, held: w.held, news: window.news.slice(), foe: foe.is, text: document.body.innerText.replace(/\s+/g, ' '),
  loot: [...v.loot].filter((l) => l.kind && l.frame === 1000 && !l.by).map((l) => ({ kind: l.kind, deep: l.deep, far: Math.hypot(l.x - w.x, l.z - w.z) })) }; });
const until = async (p, so, ms) => { const end = Date.now() + ms; let s = await look(p); while (!so(s) && Date.now() < end) { await wait(150); s = await look(p); } return [so(s), s]; };
if (raider) {
  await c.send(a, { at: [-120, 480, 0], anchor: 1, sail: 0, speed: 0, storm: 1, holdFire: true }); await wait(1200);
  await c.send(a, { place: [0.8, d.deck, 0] }); await c.send(a, { tornado: 130 }); await c.send(a, { foe: { far: 100, bearing: 0, heading: 0 } }); await wait(300); await c.look(a, 0, 0.15);
  let [ok, s] = await until(a, (o) => o.held === 2, 40_000); say(ok, `the tornado takes a raider 30 m from it (held ${s.held})`); await wait(5000); await c.shot(a, `${line}-raider-1-held`);
  [ok, s] = await until(a, (o) => o.news.includes('tornado-broke-foe'), 15_000); say(ok, 'and breaks her in the air'); await wait(400); await c.shot(a, `${line}-raider-2-broken`); await wait(6000); s = await look(a);
  say(s.loot.length > 0, `her cargo is in the sea: ${s.loot.map((l) => `${l.kind}${l.deep ? ' sunk' : ''} at ${l.far.toFixed(0)} m`).join(', ')}`); [ok, s] = await until(a, (o) => !o.foe, 60_000); say(ok, 'and she is gone'); say(s.hull === 1 && s.ship.flood < 0.05 && s.frame === FRAME.SHIP, `our own ship at anchor is whole (hull ${s.hull}, water ${f1(s.ship.flood * 100)}%)`);
} else {
  await c.send(a, { at: [-120, 480, 0], anchor: 0, sail: 0, speed: 0, storm: 1 }); await wait(1200);
  await c.send(a, { place: [1, 1.5, -2], stow: [LOOT.CHEST, LOOT.SILVER, LOOT.RUM, LOOT.SPICE] }); await c.send(b, { place: [-1, 1.5, 1] }); await wait(1000); await c.send(a, { tornado: 55 });
  let [ok, s] = await until(a, (o) => o.held === 1, 60_000); say(ok, 'it takes our ship');
  [ok, s] = await until(a, (o) => o.frame === FRAME.WATER, 20_000); say(ok, 'and throws us into the sea'); await wait(4500);
  const at = Date.now(); let cargo, sb; [s, sb] = [await look(a), await look(b)];
  // A few keys, or whoever does nothing for 4 s wakes aboard by himself.
  await b.keyboard.down('KeyW'); cargo = s.text.match(/(Sunken|Floating) [a-z ]+\d+ m/i)?.[0]; say(!!cargo, `the compass leads to: ${cargo}`); say(s.hp > 0 && sb.hp > 0, `both alive, ${s.hp} and ${sb.hp} of 100`);
  const panel = await a.evaluate(() => document.body.textContent.replace(/\s+/g, ' ').match(/The next ship is here.{0,95}/)?.[0]); say(!!panel, `the panel: ${panel}`); console.log(`     cargo: ${s.loot.map((l) => `${l.kind}${l.deep ? ' sunk' : ''} ${l.far.toFixed(0)} m`).join(', ')} from the tornado (ring ${TORNADO.ring.from} to ${TORNADO.ring.to}); the ship ${f1(s.far)} m off`); await c.shot(a, `${line}-1-in-the-sea`);
  await a.keyboard.down('KeyF'); [ok, s] = await until(a, (o) => o.frame === FRAME.SHIP, 5000); await a.keyboard.up('KeyF'); say(ok && s.hp > 0, `F held wakes me aboard, ${s.hp} of 100`); await wait(700); await c.shot(a, `${line}-2-aboard`);
  const trail = []; let least = Infinity; const first = (await look(b)).far; console.log(`     the friend is ${f1(first)} m from her`);
  for (const end = Date.now() + 100_000; Date.now() < end;) { sb = await look(b); least = Math.min(least, sb.far); const bo = sb.text.match(/Bo ([a-z][a-z ]+?)(?= E )/)?.[1]; if (!trail.length || bo !== trail.at(-1).bo || Date.now() - trail.at(-1).at > 5000) trail.push({ at: Date.now(), bo, far: sb.far, speed: sb.ship.speed }); if (sb.frame !== FRAME.WATER || /Climb aboard/.test(sb.text) && sb.far < 25) break; await c.look(b, sb.yaw, 0); await wait(200); }
  console.log(`     what Bo did: ${trail.map((o) => `${((o.at - at) / 1000).toFixed(0)} s ${o.bo} ${o.far.toFixed(0)} m off at ${f1(o.speed)}`).join('; ')}`);
  say(least < 25, `Bo brings her to the friend who swims: from ${f1(first)} to ${f1(least)} m, ${((Date.now() - at) / 1000).toFixed(0)} s after the throw`); await c.shot(b, `${line}-3-she-comes`); await b.keyboard.up('KeyW');
  if (sb.frame === FRAME.WATER) { await b.keyboard.press('KeyF', { delay: 60 }); [ok, sb] = await until(b, (o) => o.frame === FRAME.SHIP, 9000); } say(sb.frame === FRAME.SHIP, `the friend is aboard (${/Climb aboard/.test(sb.text) ? 'at her ladder' : `station ${sb.station}`})`);
  console.log(`     news: ${(await look(a)).news.join(' ')}`);
}
say(!c.faults.length, `no complaint from the pages ${c.faults.join(' | ')}`); await c.done();
console.log(bad ? `${bad} faults` : 'Nothing wrong but what the pictures show.'); process.exit(bad ? 1 : 0);
