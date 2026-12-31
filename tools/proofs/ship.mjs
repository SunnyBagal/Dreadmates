// Wishes 19 and 20: the anchor beside the wheel, which stays up, and the bowsprit one can walk on. One ship after another, with real keys.
//   PORT=3106 CLIENT=5706 OUT=<folder> tools/turn.sh share tools/with.sh node tools/proofs/ship.mjs anchor|sprit [good|far] [ship levels]
// A test command sets the ship and the player in place and, for the anchor's long watch, brings a raider and holes her. The keys do the rest.
import { FRAME, HERO, LINEUP, STATION, deckHeight, spritTop, stationById } from '../../shared/src/index.ts';
import { crew } from '../crewplay.mjs';
const what = process.argv[2] ?? 'anchor', line = process.argv[3] ?? 'good', levels = (process.argv[4] ?? '4,1,2,3').split(',').map(Number); let bad = 0;
const say = (ok, t) => { if (!ok) bad++; console.log(`${ok ? 'yes' : 'NO '}  ${line} ${t}`); return ok; };
for (const level of levels) {
  const d = LINEUP.find((s) => s.level === level), c = await crew([HERO.ROOK], { line, mates: 1, query: `&ship=${level}`, width: 1120, height: 630, dpr: 0.75 }), p = c.ps[0], rest = (ms) => p.waitForTimeout(ms), at = (m) => c.send(p, m);
  const look = () => p.evaluate(() => { const D = window.__dm, n = D.net(), s = n.voyage.ship, me = D.self(), f = n.voyage.foes[0]; return { x: me.x, y: me.y, z: me.z, frame: me.frame, station: me.station, grounded: me.grounded, anchor: s.anchor, speed: s.speed, foe: f.is, men: f.men, act: D.handy().act, prompt: document.getElementById('prompt')?.innerText.replace(/\s+/g, ' ').trim(), jerk: window.jerk, jerkAt: window.jerkAt, down: window.down }; });
  const until = async (ms, so) => { const t = Date.now(); let s = await look(); while (!so(s) && Date.now() - t < ms) { await rest(40); s = await look(); } return [so(s), s, Date.now() - t]; };
  await p.evaluate(() => {
    const D = window.__dm, n = D.net(); window.jerk = 0; window.down = 0; let was, vel;
    // How far the eyes leap in a picture beyond what their speed explains, in metres, on our own ship. And whether the anchor was ever down while it should be up.
    const f = (now) => { const me = D.self(), q = { x: me.x, y: me.y, z: me.z, frame: me.frame, now }; if (was && was.frame === q.frame && window.watch) { const dt = Math.max((q.now - was.now) / 1000, 1 / 60), by = Math.hypot(q.x - was.x, q.y - was.y, q.z - was.z) - Math.max(Math.hypot(me.vx, me.vy, me.vz), vel) * dt * 1.5; if (by > window.jerk) { window.jerk = by; window.jerkAt = [me.x, me.y, me.z].map((v) => +v.toFixed(1)).join(' '); } } was = q; vel = Math.hypot(me.vx, me.vy, me.vz); if (window.up && n.voyage.ship.anchor > 0.01) window.down++; requestAnimationFrame(f); }; f(performance.now());
  });
  if (what === 'anchor') {
    const h = stationById(d, STATION.HELM), wheel = Math.atan2(h.prop.x - h.x, h.prop.z - h.z), lever = stationById(d, STATION.CAPSTAN);
    await p.evaluate(() => window.__dm.net().hire([2, 4])); await rest(800);
    await at({ at: [0, 0, 0], anchor: 1, speed: 0, sail: 0, place: [h.x, h.y, h.z] }); await rest(900); await c.look(p, wheel, -0.2); await rest(300);
    await p.keyboard.press('KeyF'); let [ok, s, ms] = await until(3000, (o) => o.station === STATION.HELM); say(ok, `${d.name}: F takes the wheel, prompt "${s.prompt}"`);
    await c.shot(p, `${line}-${d.name}-1-wheel-anchor-down`);
    await p.keyboard.press('KeyC'); [ok, s, ms] = await until(3000, (o) => o.anchor < 0.01); say(ok && s.station === STATION.HELM, `${d.name}: C raises it in ${ms} ms, still at the wheel`);
    await p.keyboard.press('KeyC'); [ok, s, ms] = await until(3000, (o) => o.anchor > 0.99); say(ok && s.station === STATION.HELM, `${d.name}: C drops it in ${ms} ms`);
    // The lever itself: let go of the wheel, turn, F, turn back, F.
    const began = Date.now(); await p.keyboard.press('KeyF'); await until(2000, (o) => !o.station); await c.look(p, Math.atan2(lever.prop.x - h.x, lever.prop.z - h.z), -0.5); await rest(150); s = await look(); await c.shot(p, `${line}-${d.name}-2-lever`); const word = s.prompt;
    await p.keyboard.press('KeyF'); [ok] = await until(2000, (o) => o.anchor < 0.5); await c.look(p, wheel, -0.2); await rest(150); await p.keyboard.press('KeyF'); const [back] = await until(2500, (o) => o.station === STATION.HELM); say(ok && back, `${d.name}: by hand from the wheel to the lever ("${word}") and back in ${Date.now() - began} ms, picture and all`);
    if (level === levels[0]) {
      await until(3000, (o) => o.anchor < 0.01); await p.evaluate(() => { window.up = true; window.down = 0; });
      await p.keyboard.down('KeyW'); await rest(6000); s = await look(); say(s.speed > 2, `${d.name}: W sails, ${s.speed.toFixed(1)} m/s`); await p.keyboard.up('KeyW');
      await p.keyboard.down('KeyS'); await rest(6000); await p.keyboard.up('KeyS'); await rest(5000); s = await look(); say(!s.down, `${d.name}: stopped at sea by me (${s.speed.toFixed(1)} m/s), anchor up`);
      await p.keyboard.press('KeyF'); await rest(500); await c.look(p, 1, 0); await p.keyboard.down('KeyT'); await rest(900); await p.keyboard.up('KeyT'); await rest(20_000); s = await look(); say(!s.down, `${d.name}: T held, Bo stops her (${s.speed.toFixed(1)} m/s) and 20 s later the anchor is ${s.down ? 'DOWN' : 'up'}`);
      await at({ foe: { far: 90, bearing: 1.2, heading: 1 }, whole: true }); await rest(35_000); s = await look(); say(!s.down, `${d.name}: 35 s of a real fight with Bo and two mates, anchor ${s.down ? 'DOWN' : 'up'}`); await c.shot(p, `${line}-${d.name}-3-fight`);
      await at({ holed: 9, fell: 1, whole: true }); await rest(25_000); s = await look(); say(!s.down, `${d.name}: raider beaten (state ${s.foe}), 25 s after, anchor ${s.down ? 'DOWN' : 'up'}`);
      await p.evaluate(() => { window.up = false; });
      await at({ place: [h.x, h.y, h.z] }); await rest(600); await c.look(p, wheel, -0.2); await rest(200); await p.keyboard.press('KeyF'); await until(3000, (o) => o.station === STATION.HELM); await p.keyboard.press('KeyC'); [ok, s] = await until(3000, (o) => o.anchor > 0.99); say(ok, `${d.name}: and a person lowers it with C`);
    }
  } else {
    // Out in a swell and under way, as one would really try it.
    const z = d.bow - 1.8, tip = d.bow + d.sprit.out;
    const bows = async () => { await at({ at: [0, 0, 0], anchor: 0, sail: 1, speed: 6, storm: 0.6, place: [0, deckHeight(d, z), z] }); await rest(900); await until(4000, (o) => o.frame === FRAME.SHIP && o.grounded); await c.look(p, 0, -0.1); await rest(200); };
    /** W, with Space to get over the rail, until so far along the spar. */
    const out = async (share) => { await p.keyboard.down('KeyW'); await p.keyboard.down('Space'); await rest(450); await p.keyboard.up('Space'); const r = await until(12_000, (o) => o.z > d.bow + d.sprit.out * share || o.frame !== FRAME.SHIP); await p.keyboard.up('KeyW'); return r; };
    await bows(); await p.evaluate(() => { window.watch = true; window.jerk = 0; window.__dm.net().correction = 0; });
    let [ok, s, ms] = await out(0.88); await rest(1500); s = await look();
    say(ok && s.frame === FRAME.SHIP && s.grounded && Math.abs(s.y - spritTop(d, s.z)) < 0.25, `${d.name}: walked out to ${(tip - s.z).toFixed(1)} m from the tip in ${(ms / 1000).toFixed(1)} s and stands there`);
    await c.look(p, 0, -0.25); await rest(200); await c.shot(p, `${line}-${d.name}-1-tip`); await c.look(p, Math.PI, -0.1); await rest(200); await c.shot(p, `${line}-${d.name}-2-looking-back`);
    await rest(4000); s = await look(); say(s.frame === FRAME.SHIP, `${d.name}: 6 s standing out there in the swell`);
    await p.keyboard.down('KeyW'); [ok, s] = await until(12_000, (o) => o.z < d.bow - 1 || o.frame !== FRAME.SHIP); await p.keyboard.up('KeyW'); await rest(500); s = await look(); say(s.frame === FRAME.SHIP && s.z < d.bow - 0.4, `${d.name}: and back in on to the deck`);
    let cm = await p.evaluate(() => [window.jerk * 100, window.jerkAt, window.__dm.net().correction * 100]); say(cm[0] < 10, `${d.name}: largest leap beyond walking ${cm[0].toFixed(0)} cm at ${cm[1]}, correction ${cm[2].toFixed(1)} cm`);
    for (const [name, yaw] of [['left', Math.PI / 2], ['right', -Math.PI / 2]]) { await p.evaluate(() => { window.watch = false; }); await bows(); await p.evaluate(() => { window.watch = true; window.jerk = 0; window.__dm.net().correction = 0; }); await out(0.5); await rest(400); s = await look(); const stood = s.frame === FRAME.SHIP; if (!stood) { console.log(`     ${d.name}: fell off on the way out, now at ${s.x.toFixed(2)} ${s.y.toFixed(2)} ${s.z.toFixed(2)}, frame ${s.frame}`); await c.shot(p, `${line}-${d.name}-fell-${name}`); } await c.look(p, yaw, -0.2); await p.keyboard.down('KeyW'); [ok, s, ms] = await until(6000, (o) => o.frame === FRAME.WATER); await p.keyboard.up('KeyW'); cm = await p.evaluate(() => window.jerk * 100); say(stood && ok && cm < 10, `${d.name}: turned ${name} and walked off into the sea in ${ms} ms, leap ${cm.toFixed(0)} cm`); }
    await p.evaluate(() => { window.watch = false; }); await bows(); await out(0.9); await rest(300); await p.keyboard.down('KeyW'); await p.keyboard.press('Space', { delay: 150 }); [ok, s, ms] = await until(6000, (o) => o.frame === FRAME.WATER); await p.keyboard.up('KeyW'); say(ok, `${d.name}: jumped from its end into the sea in ${ms} ms`); await rest(300); await c.shot(p, `${line}-${d.name}-3-in-the-sea`);
  }
  say(!c.faults.length, `${d.name}: no complaint from the page ${c.faults.join(' | ')}`);
  await c.done();
}
console.log(bad ? `${bad} faults` : 'Nothing wrong.'); process.exit(bad ? 1 : 0);
