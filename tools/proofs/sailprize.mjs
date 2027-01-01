// A beaten raider sailed as our own, with real keys and the mouse: her wheel, her anchor, her guns, over the side and home with F, and home again when she sinks.
//   PORT=3106 CLIENT=5706 OUT=<folder> DM_LONG=10 tools/turn.sh share tools/with.sh node tools/proofs/sailprize.mjs [good|far]
import { FRAME, HERO, RAIDER, STATION, stationById } from '../../shared/src/index.ts';
import { crew, wait } from '../crewplay.mjs';
const line = process.argv[2] ?? 'good', c = await crew([HERO.ROOK, HERO.GALE], { line, width: 1120, height: 630 }), [a, b] = c.ps; let bad = 0;
const say = (ok, t) => { if (!ok) bad++; console.log(`${ok ? 'yes' : 'NO '}  ${line}: ${t}`); return ok; }, f1 = (n) => (n ?? NaN).toFixed(1);
for (const p of c.ps) await p.evaluate(() => { const D = window.__dm, n = D.net(); D.sway(0); window.jerk = 0; window.shots = []; window.hits = []; const f = n.onBattle; n.onBattle = (k, m) => { if (k === 'fire') window.shots.push(m.ship); if (k === 'hit') window.hits.push([m.k, m.ship]); return f(k, m); }; const g = () => { requestAnimationFrame(g); window.jerk = Math.max(window.jerk, n.correction ?? 0); }; g(); });
const look = (p) => p.evaluate(() => { const D = window.__dm, n = D.net(), v = n.voyage, me = D.self(), f = v.foes[0], e = v.foes[1]; return { frame: me.frame, station: me.station, hp: n.hp, act: D.handy().act, is: f.is, ours: f.ours, ship: { x: v.ship.x, z: v.ship.z, anchor: v.ship.anchor, hull: v.hull }, her: f.ship && { x: f.ship.x, z: f.ship.z, heading: f.ship.heading, speed: f.ship.speed, anchor: f.ship.anchor, flood: f.ship.flood }, other: e.is && e.ship && { flood: e.ship.flood }, prompt: document.getElementById('prompt').textContent, knots: document.getElementById('ship-speed').textContent, news: document.getElementById('news').textContent, jerk: window.jerk, shots: window.shots, hits: window.hits }; });
const until = async (p, so, ms) => { const end = Date.now() + ms; let s = await look(p); while (!so(s) && Date.now() < end) { await wait(60); s = await look(p); } return [so(s), s]; };
const stand = async (p, id) => { const s = stationById(RAIDER, id); await c.send(p, { aboard: [s.x, s.z, 0, s.y] }); await wait(500); await c.look(p, Math.atan2(s.prop.x - s.x, s.prop.z - s.z), -0.1); await wait(300); };

await c.send(a, { at: [-120, 480, 0], anchor: 1, sail: 0, speed: 0, foe: { far: 60, bearing: 1.2, heading: 0 }, holdFire: true }); await wait(600);
await c.send(a, { fell: true }); await stand(a, STATION.HELM); await wait(1200);
let [ok, s] = await until(a, (o) => o.is === 3, 4000); say(ok, `her crew is down and she has struck: "${s.news}"`); say(/make her yours/.test(s.prompt), `at her wheel it says "${s.prompt}"`); await c.shot(a, `sailprize-${line}-1-offer`);
await a.keyboard.press('KeyF'); [ok, s] = await until(a, (o) => o.ours && o.station === STATION.HELM, 3000); await wait(500); s = await look(a); say(ok && /yours to sail!/.test(s.news), `F takes her wheel: "${s.news}"`);
const from = s.her, ours = s.ship; await a.keyboard.down('KeyW'); await wait(7000); await a.keyboard.down('KeyD'); await wait(3500); await a.keyboard.up('KeyD'); s = await look(a); await c.shot(a, `sailprize-${line}-2-sailing`);
say(Math.hypot(s.her.x - from.x, s.her.z - from.z) > 25, `W and D sail her: ${f1(Math.hypot(s.her.x - from.x, s.her.z - from.z))} m, at ${f1(s.her.speed)} m/s, turned by ${f1(s.her.heading - from.heading)}`);
say(Math.hypot(s.ship.x - ours.x, s.ship.z - ours.z) < 3 && s.ship.anchor === 1, 'and our own ship stays at anchor'); say(parseInt(s.knots) > 5, `the dial shows her speed: ${s.knots}`);
await a.evaluate(() => window.__dm.thirdPerson(true)); await wait(1800); await c.shot(a, `sailprize-${line}-3-behind`); await a.evaluate(() => window.__dm.thirdPerson(false));
await a.keyboard.up('KeyW'); await a.keyboard.press('KeyC'); [ok, s] = await until(a, (o) => o.her.anchor > 0.9, 3000); say(ok && s.ship.anchor === 1, `C drops her anchor: "${s.prompt}"`); await wait(3000);
// The friend at one of her guns, another raider before it.
const g = RAIDER.cannons.findIndex((k) => k.side > 0), yaw = RAIDER.cannons[g].side * Math.PI / 2; await stand(b, STATION.CANNON + g); await c.look(b, yaw, 0); await wait(300); await b.keyboard.press('KeyF'); [ok, s] = await until(b, (o) => o.station === STATION.CANNON + g, 3000); say(ok, 'a friend takes one of her guns');
await c.look(b, yaw, 0.05); await wait(700); await c.shot(b, `sailprize-${line}-4-gun`); await b.evaluate(() => { window.shots.length = 0; window.hits.length = 0; }); await b.mouse.click(560, 300); await wait(3500); s = await look(b);
say(s.shots.length === 1 && s.shots[0] === 1, `one click is one shot from her (${s.shots}), and it lands: ${JSON.stringify(s.hits)}`); say(s.ship.hull === 1, 'nothing of it in our own ship'); await c.shot(b, `sailprize-${line}-5-fired`);
await b.keyboard.press('KeyF'); await wait(400);
// Over the side, and F.
s = await look(a); await a.keyboard.press('KeyF'); await wait(300); await c.send(a, { water: [s.her.x + 9, -1.22, s.her.z] }); [ok, s] = await until(a, (o) => o.frame === FRAME.WATER && /Return/.test(o.prompt), 3000); say(ok, `in the water: "${s.prompt}"`); await c.shot(a, `sailprize-${line}-6-water`);
const t = Date.now(); await a.keyboard.press('KeyF'); [ok, s] = await until(a, (o) => o.frame === FRAME.SHIP, 3000); say(ok, `one F and aboard our own ship, after ${Date.now() - t} ms`); await wait(500); await c.shot(a, `sailprize-${line}-7-home`);
// The friend is still aboard her. She goes down.
s = await look(b); say(s.ours && s.is === 3, 'she is still kept by the friend aboard'); await c.send(b, { aboard: [0, 0], sinkPrize: true }); [ok, s] = await until(b, (o) => o.frame === FRAME.SHIP, 8000); await wait(600); s = await look(b); say(ok && /back aboard/.test(s.news), `she sinks, and the friend is aboard our own: "${s.news}"`); await wait(400); await c.shot(b, `sailprize-${line}-8-sunk`);
for (const p of c.ps) { const o = await look(p); console.log(`     largest correction ${f1(o.jerk * 100)} cm`); }
say(!c.faults.length, `no complaint from the pages ${c.faults.join(' | ')}`); await c.done(); console.log(bad ? `${bad} faults` : 'Nothing wrong but what the pictures show.'); process.exit(bad ? 1 : 0);
