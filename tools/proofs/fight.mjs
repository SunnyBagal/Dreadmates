// An ordinary raid from the first sight of her to its end, by two friends and two mates with real keys: does a gunner take a fallen captain's wheel, does it end, and is what the screen says true when it says it?
//   PORT=3106 CLIENT=5706 OUT=<folder> DM_LONG=12 tools/turn.sh share tools/with.sh node tools/proofs/fight.mjs [good|far] [chests sold before] [long | guns: a friend alone with three mates, who shoots at nobody and has the cannon manned]
import { FRAME, HERO, LINEUP, RAIDER, RAIDER_POSTS } from '../../shared/src/index.ts';
import { FOE } from '../../server/src/foe.ts';
import { crew, wait } from '../crewplay.mjs';
const line = process.argv[2] ?? 'good', sold = Number(process.argv[3] ?? 1), /** `long`: only her captain is shot at, and the mates' cannon do the rest. */ long = process.argv[4] === 'long', /** Only one of us, and the mates at the cannon. */ guns = process.argv[4] === 'guns', wheel = RAIDER_POSTS(RAIDER)[0], tag = `${line}-${sold}${long ? '-long' : guns ? '-guns' : ''}`; let bad = 0;
const say = (ok, t) => { if (!ok) bad++; console.log(`${ok ? 'yes' : 'NO '}  ${tag}: ${t}`); return ok; }, f1 = (n) => (n ?? NaN).toFixed(1);
const c = await crew(guns ? [HERO.ROOK] : [HERO.ROOK, HERO.JUNO], { line, query: '&ship=2', width: 1120, height: 630 }), [a, b] = c.ps, d = LINEUP.find((s) => s.level === 2);
await a.evaluate(() => { window.news = []; window.said = []; const box = document.getElementById('news'); new MutationObserver(() => { const t = box.textContent; if (t && t !== window.said.at(-1)?.text) window.said.push({ at: performance.now(), text: t }); }).observe(box, { childList: true, characterData: true, subtree: true }); const n = window.__dm.net(), f = n.onBattle; n.onBattle = (k, m) => { const r = f(k, m); if (k === 'news') window.news.push({ id: m.id, at: performance.now() }); return r; }; });
// Both keep their sights on a man of hers: the captain first, then whoever stands.
for (const p of c.ps) await p.evaluate(() => { const D = window.__dm, n = D.net(); D.sway(0); window.hold = false; window.tracking = setInterval(() => { const v = n.voyage, f = v.foes[0]; if (!f?.fencers || D.self().frame !== 0) return; let i = 0; while (i < 4 && !(f.men >> i & 1)) i++; if (i > 3) return; window.target = i;
  const g = D.fight().foes[0].crew[i].group.matrixWorld.elements, e = D.memory[n.slot].feet, dx = g[12] - e.x, dy = g[13] + 1.05 - e.y - 1.54, dz = g[14] - e.z; D.controls.yaw = Math.atan2(dx, dz) - D.pose.heading; D.controls.pitch = Math.atan2(dy, Math.hypot(dx, dz)); }, 8); });
const look = () => a.evaluate(() => { const D = window.__dm, n = D.net(), v = n.voyage, f = v.foes[0], s = v.ship; return { t: v.t, is: f.is, men: f.men & 15, foe: f.ship && { x: f.ship.x, z: f.ship.z, flood: f.ship.flood, speed: f.ship.speed }, far: f.ship ? Math.hypot(f.ship.x - s.x, f.ship.z - s.z) : NaN, hers: f.hull, at: f.fencers && [...f.fencers].map((m) => ({ x: m.x, z: m.z, over: m.over })), hull: v.hull, flood: s.flood, hp: [...v.hp], aces: f.aces, afloat: [...v.loot].filter((l) => l.kind && l.frame === 1000).length, news: window.news.filter((e) => performance.now() - e.at > 700).map((e) => { window.news.splice(window.news.indexOf(e), 1); const t = window.said.find((w) => w.at >= e.at - 5 && w.at < e.at + 700); return { id: e.id, said: t?.text ?? '(nothing new on the screen)' }; }) }; });
await c.send(a, { at: [-120, 480, 0], anchor: 0, sail: 1, speed: 6, voyage: sold, place: [1, d.deck, 0], loaded: true }); if (guns) { await a.evaluate((t) => window.__dm.net().hire(t), [HERO.JUNO, HERO.EMBER, HERO.TULLY]); await wait(1500); console.log(`     aboard: ${await a.evaluate(() => [...window.__dm.net().voyage.players.values()].map((p) => `${p.name || p.hero}${p.bot ? ' (mate)' : ''}`).join(', '))}`); } else await c.send(b, { place: [-1, d.deck, 0], loaded: true }); await wait(800); await c.send(a, { next: 1 });
let s = await look(); const start = Date.now(); while (!s.is && Date.now() - start < 60_000) { await wait(300); s = await look(); }
if (!say(!!s.is, 'a raider comes by herself')) process.exit(1);
const t0 = s.t, log = (t) => console.log(`     ${(s.t - t0).toFixed(0).padStart(4)} s  ${t}`), all = [...s.news.map((n) => n.id)];
for (const p of c.ps) await p.keyboard.press('Digit4');
// "Man the cannons" by a tap of E, and three times T on her: rail to rail.
await a.keyboard.press('KeyE', { delay: 60 }); for (let i = 0; i < (guns ? 0 : 2); i++) { await a.keyboard.press('KeyT', { delay: 60 }); await wait(600); }
let fell = 0, took = 0, lined = false, wrong = [], taken, end = ''; const boarders = (o) => (o.at ?? []).some((m, i) => m.over && o.men >> i & 1);
const fire = async (p) => { const me = await p.evaluate(() => ({ r: window.__dm.self().rifle, f: window.__dm.self().frame, i: window.target })); if (me.f !== FRAME.SHIP) return; if (me.r > 0) { await p.mouse.down(); await p.mouse.up(); } else await p.keyboard.press('KeyR'); };
let next = 0, was = s;
while (Date.now() - start < 480_000) {
  await wait(200); was = s; s = await look();
  for (const n of s.news) { all.push(n.id); log(`"${n.said}"  (${n.id}; ${f1(s.far)} m, her men ${s.men.toString(2).replace(/0/g, '').length}, her hull ${f1(s.hers * 100)}%, water ${f1((s.foe?.flood ?? 0) * 100)}%; our hull ${f1(s.hull * 100)}%, water ${f1(s.flood * 100)}%)`);
    const no = (ok, why) => { if (!ok) wrong.push(`${n.id} at ${(s.t - t0).toFixed(0)} s: ${why}`); };
    if (n.id === 'foe-sunk') no((s.foe?.flood ?? 1) > 0.98, 'her water is not over the rail'); if (n.id === 'foe-empty') { no(!s.men, 'men are left in her'); taken = { t: s.t, says: Number(n.said.match(/(\d+) seconds/)?.[1]) }; } if (n.id === 'foe-taken') taken = { t: s.t, says: Number(n.said.match(/(\d+) seconds/)?.[1]) };
    if (n.id === 'boarders') { await wait(1500); const o = await look(); s.news.push(...o.news); no(boarders(o) || boarders(s), 'nobody of hers is on our deck 1.5 s after'); } if (n.id === 'foe-flees') { const x = s.far; await wait(12_000); const o = await look(); s.news.push(...o.news); no(o.far > x, `she is nearer 12 s after: ${f1(x)} to ${f1(o.far)} m`); no(o.afloat > 0, 'nothing of hers is afloat'); }
    if (n.id === 'sunk') no(s.flood >= 0.98, 'our water is not over the rail'); }
  if (!lined && s.far < 32 && s.men & 1) { lined = true; await c.shot(a, `${tag}-1-men`); }
  if (!fell && !(s.men & 1) && s.men) { fell = s.t; log('her captain is down'); await c.shot(a, `${tag}-2-captain-down`); }
  if (fell && !took && s.men && s.at) { const i = s.at.findIndex((m, k) => k && s.men >> k & 1 && !m.over && Math.hypot(m.x - wheel.x, m.z - wheel.z) < 1.1); if (i > 0) { took = s.t; log(`man ${i} is at her wheel, ${f1(took - fell)} s after`); await c.shot(a, `${tag}-3-the-wheel`); } }
  if (taken && s.is !== FOE.TAKEN && !taken.done) { taken.done = true; say(Math.abs(s.t - taken.t - taken.says) < 12, `she was to float ${taken.says} s, and floated ${f1(s.t - taken.t)} s`); }
  if (s.is === FOE.NONE) { end = 'she is gone'; break; } if (all.includes('new-ship')) { end = 'we lost our ship'; break; }
  // The rest of them are left alone until one has the wheel, or 25 s have gone.
  if (guns && Date.now() > next) { next = Date.now() + 20_000; await a.keyboard.press('KeyE', { delay: 60 }); log(`E tapped; ${await a.evaluate(() => document.getElementById('tap').textContent)}; at the cannon ${await a.evaluate(() => [...window.__dm.net().voyage.players.values()].filter((p) => p.bot && p.station >= 10 && p.station < 50).length)}, her hull ${f1(s.hers * 100)}%, water ${f1((s.foe?.flood ?? 0) * 100)}%, ${f1(s.far)} m`); }
  if (!guns && Date.now() > next && s.far < 48 && !(long && fell) && !(fell && !took && s.t - fell < 25)) { next = Date.now() + 450; await Promise.all(c.ps.map(fire)); }
}
say(!!end, `it ends: ${end || `not within ${((Date.now() - start) / 1000).toFixed(0)} s`}, ${f1(s.t - t0)} s after she was sighted; our hull ${f1(s.hull * 100)}%`);
if (fell) say(took > 0, `a gunner takes the fallen captain's wheel${took ? `, ${f1(took - fell)} s after` : ''}`); else console.log('?    her captain never fell in this one'); say(!wrong.length, `every message was true when it was said ${wrong.join(' | ')}`); await c.shot(a, `${tag}-4-end`);
say(!c.faults.length, `no complaint from the pages ${c.faults.join(' | ')}`); await c.done(); console.log(bad ? `${bad} faults` : 'Nothing wrong but what the pictures show.'); process.exit(bad ? 1 : 0);
