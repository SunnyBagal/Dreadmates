// A whole voyage as a crew plays it, from wherever it begins to the chest sold: T to the island on the map, ashore, dig, carry, T to the trader, sell, and whatever comes in between, raiders too. Real keys. Nothing is helped, but a test server has to be told to let raiders come as they do for players. The weather stays fair unless the last word is `weather`. The script reads where things are and turns the head.
//   PORT=3106 CLIENT=5706 OUT=<folder> DM_LONG=28 tools/turn.sh share tools/with.sh node tools/proofs/voyage.mjs [good|far] [people: 1 to 4] [ship level] [seed] [mates of a lone player: 0 to 3] [minutes at most] [voyages in a row] [weather: storms and tornadoes come by themselves too]
// FRONT=1 with `weather` calls each storm as soon as the sky is clear, so that a tornado has more chances in the same time: whether one comes is still left to the dice.
import { FRAME, HEROES, HERO, ISLANDS, LINEUP, STATION, TRADER, TRADER_AT, digSite, inHaven } from '../../shared/src/index.ts';
import { FOE } from '../../server/src/foe.ts';
import { RAID } from '../../server/src/battle.ts';
import { crew, wait } from '../crewplay.mjs';
const [line = 'far', people = '1', level = '4', seed = '1', hired = '0', most = '24', trips = '1', sky = ''] = process.argv.slice(2), n = Number(people), tag = `${line}-${n}p-ship${level}-${seed}`; let bad = 0;
const say = (ok, t) => { if (!ok) bad++; console.log(`${ok ? 'yes' : 'NO '}  ${tag}: ${t}`); return ok; }, f0 = (x) => (x ?? NaN).toFixed(0), who = [HERO.ROOK, HERO.JUNO, HERO.TULLY, HERO.EMBER].slice(0, n);
const c = await crew(who, { line, seed: Number(seed), query: `&ship=${level}&drawn=1${sky === 'weather' ? '&tempest=1' : ''}`, width: 1120, height: 630 }), [a, ...rest] = c.ps, began = Date.now(), log = (t) => console.log(`     ${f0((Date.now() - began) / 1000).padStart(5)} s  ${t}`);
if (n === 1 && Number(hired)) await a.evaluate((t) => window.__dm.net().hire(t), [HERO.JUNO, HERO.TULLY, HERO.EMBER].slice(0, Number(hired)));
await c.send(a, { next: RAID.wait });
for (const p of c.ps) await p.evaluate(() => {
  const D = window.__dm, n = D.net(); window.frames = []; window.slow = []; window.t0 = performance.now(); window.aim = undefined; window.jerk = 0; let last = 0, was0 = 0, had = 0, mem = 0; const box = document.getElementById('news'), info = D.renderer.info, made = () => info.programs.length * 1e6 + info.memory.textures * 1e3 + info.memory.geometries, heap = () => (performance.memory?.usedJSHeapSize ?? 0) / 1e6;
  // How long our own scripts were busy: whatever ran between one frame's end and the next one's.
  window.busy = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.busy.push([e.startTime, e.duration, (e.scripts ?? []).map((x) => `${x.sourceFunctionName || x.invoker} ${x.duration.toFixed(0)}`).join(' + '), e.blockingDuration]); }).observe({ type: 'long-animation-frame', buffered: false });
  const f = (t) => { const now = performance.now(); if (last) { window.frames.push(t - last); if (t - last > 60) window.slow.push([t, t - last, now - was0, made() - had, heap() - mem, box?.textContent ?? '']); } last = t; was0 = now; had = made(); mem = heap(); window.jerk = Math.max(window.jerk, n.correction ?? 0); requestAnimationFrame(f); }; requestAnimationFrame(f);
  // Every tune made, unpacked or begun, every voice fetched and every word from the server, to lay beside a long frame.
  window.sounds = []; const note = (t) => window.sounds.push([performance.now(), t]), wrap = (o, k, t) => { const f = o[k]; o[k] = function (...a) { const said = t(this, a); if (said) note(said); return f.apply(this, a); }; };
  wrap(BaseAudioContext.prototype, 'decodeAudioData', (_, [b]) => `unpacks ${(b.byteLength / 1e3).toFixed(0)} KB`); wrap(BaseAudioContext.prototype, 'createBuffer', (_, [ch, n]) => n > 2e5 && `room for ${(n * ch * 4 / 1e6).toFixed(0)} MB of sound`);
  wrap(AudioBufferSourceNode.prototype, 'start', (o) => o.buffer?.duration > 4 && `begins ${o.buffer.duration.toFixed(0)} s of sound`); wrap(window, 'fetch', (_, [u]) => `fetches ${String(u.url ?? u).split('/').at(-1)}`); wrap(Worker.prototype, 'postMessage', () => 'asks a worker');
  { const f = n.onBattle; n.onBattle = (k, m) => { note(`${k}${m?.id !== undefined ? ` ${m.id}` : ''}`); return f(k, m); }; }
  window.said = []; new MutationObserver(() => { const t = box.textContent; if (t && t !== window.said.at(-1)) window.said.push(t); }).observe(box, { childList: true, characterData: true, subtree: true });
  // The head turns to a place in the world, or to a man of hers, before every step of ours.
  setInterval(() => { const me = D.self(), e = D.memory[n.slot].feet, foe = n.voyage.foes[0]; let to = window.aim, low = 0;
    if (window.shoots && me.frame === 0 && foe?.fencers) for (let i = 0; i < 4; i++) if (foe.men >> i & 1) { const g = D.fight().foes[0].crew[i].group.matrixWorld.elements; to = { x: g[12], z: g[14] }; low = Math.atan2(g[13] + 1.05 - e.y - 1.54, Math.hypot(g[12] - e.x, g[14] - e.z)); break; }
    if (to) { D.controls.yaw = Math.atan2(to.x - e.x, to.z - e.z) - (me.frame === 0 ? D.pose.heading : 0); D.controls.pitch = low; } }, 16);
});
const look = (p) => p.evaluate(() => { const D = window.__dm, n = D.net(), v = n.voyage, me = D.self(), e = D.memory[n.slot].feet, o = v.loot[0], f = v.foes[0], h = D.handy(); return { frame: me.frame, load: me.load, station: me.station, act: h.act, item: h.item, x: e.x, y: e.y, z: e.z, lx: me.x, lz: me.z, rifle: me.rifle, hp: v.hp[n.slot] ?? 100, slot: n.slot, site: v.site, chest: { by: o.by, frame: o.frame, deep: o.deep, x: o.x, z: o.z, kind: o.kind }, foe: f?.is ? { is: f.is, men: f.men & 15, hull: f.hull, far: f.ship ? Math.hypot(f.ship.x - v.ship.x, f.ship.z - v.ship.z) : NaN } : undefined, gold: v.gold, trip: v.voyage, sx: D.pose.x, sz: D.pose.z, speed: v.ship.speed, anchor: v.ship.anchor, flood: v.ship.flood, hull: v.hull, storm: v.storm, front: v.front?.from ?? 0, sail: v.ship.sail, prompt: document.getElementById('prompt')?.textContent ?? '', wind: v.tornado?.from ? Math.hypot(v.tornado.x - v.ship.x, v.tornado.z - v.ship.z) : undefined, bo: document.getElementById('bo')?.textContent ?? '', said: window.said.splice(0) }; });
let keys = new Set(); const hold = async (k, on) => { if (on === keys.has(k)) return; on ? keys.add(k) : keys.delete(k); await a.keyboard[on ? 'down' : 'up'](k); }, still = async () => { for (const k of [...keys]) await hold(k, false); }, aim = (to) => a.evaluate((t) => { window.aim = t; }, to), press = async (k) => { await a.keyboard.press(k, { delay: 60 }); await wait(line === 'far' ? 450 : 250); };
let s = await look(a), ordered = 0, target = '', mark = { x: s.x, z: s.z, t: Date.now() }, dodge = 0, told = 0, phase = '', raids = 0, lost = 0, foe = false, storm = false, twist = false, sold = 0, open = 0, tick = began, called = 0, lies = 0, wheel = 0, stuck = 0, tries = new Map();
const to = (t) => { if (t !== phase) { phase = t; log(t); } }, gold = s.gold, trip = s.trip;
/** On foot or swimming towards a place. One who gets nowhere tries a jump and a step aside, as anybody would. */
const go = async (x, z, swim = false) => {
  await aim({ x, z }); const now = Date.now(); if (now > dodge) { await hold('KeyA', false); await hold('KeyD', false); if (!swim) await hold('Space', false); }
  await hold('KeyW', true); if (swim) await hold('Space', true);
  if (Math.hypot(s.x - mark.x, s.z - mark.z) > 0.8) mark = { x: s.x, z: s.z, t: now }; else if (now - mark.t > 1800 && now > dodge) { stuck++; dodge = now + 900 + stuck % 3 * 400; await hold(stuck % 2 ? 'KeyA' : 'KeyD', true); await hold('Space', true); mark.t = now; if (stuck % 15 === 0) { log(`held up ${stuck} times by now, at ${f0(s.x)} ${f0(s.z)}, frame ${s.frame}, "${s.act}"`); await c.shot(a, `${tag}-stuck-${stuck}`); } }
};
/** To a place on our own deck, in her space. Whoever is down in the hold goes up the stairs first: to their foot, which is at `z0`, and then over the top step. */
const def = LINEUP.find((o) => o.level === Number(level)), deckward = async (x, z) => {
  const { open } = def.hold; if (s.y < def.deck - 0.4) { const foot = s.lz < open.z0 + 0.3 && Math.abs(s.lx) < 0.5 || Math.abs(s.lx) < open.x && s.y > def.hold.floor + 0.3; z = foot ? open.z1 + 1.2 : open.z0 - 0.7; x = !foot && s.lz > open.z0 && Math.abs(s.lx) > 0.5 ? s.lx : 0; }
  const w = await a.evaluate(([x, z]) => { const q = window.__dm.pose, k = Math.sin(q.heading), o = Math.cos(q.heading); return { x: q.x + x * o + z * k, z: q.z - x * k + z * o }; }, [x, z]); await go(w.x, w.z);
};
const near = (i) => Math.hypot(s.sx - i.x, s.sz - i.z) < i.r + 45 && Math.abs(s.speed) < 0.7;
/** From our deck: look at the island, T, and wait for Bo. From every berth to every island the look at its middle is enough. */
const sail = async (i) => {
  await still(); to(`T to ${i.name}`); if (target === i.name && Date.now() < ordered + 45_000) return;
  if (s.station !== STATION.NONE) await press('KeyF'); await aim({ x: i.x, z: i.z }); await wait(250); await press('KeyT'); target = i.name; ordered = Date.now(); await wait(300); s = { ...await look(a), said: [] }; log(`Bo: ${s.bo}`);
  if (!s.foe && !near(i)) { await wait(900); s = { ...await look(a), said: [] }; /* Already mooring there, or fetching what the look fell upon on the way: both are his to do first. */ if (!s.bo.includes(i.name) && !/alongside|loot/.test(s.bo)) say(false, `T at ${i.name} from ${f0(s.sx)} ${f0(s.sz)}: Bo says "${s.bo}"`); }
};
const isle = () => { const d = digSite(s.site), i = ISLANDS.reduce((p, q) => (Math.hypot(q.x - d.x, q.z - d.z) < Math.hypot(p.x - d.x, p.z - d.z) ? q : p)); return { d, i }; };
const stop = Date.now() + Number(most) * 60_000; let end = 'time is up'; log(`begins at ${f0(s.sx)} ${f0(s.sz)}; the chest lies on ${isle().i.name}`); await c.shot(a, `${tag}-start`);
for (const p of c.ps) await p.keyboard.press('Digit4');
while (Date.now() < stop) {
  await wait(140); s = await look(a); for (const t of s.said) log(`"${t}"  (hull ${f0(s.hull * 100)}%, water ${f0(s.flood * 100)}%${s.foe ? `, she ${f0(s.foe.far)} m, hull ${f0(s.foe.hull * 100)}%, men ${s.foe.men.toString(2).replace(/0/g, '').length}` : ''})`);
  if (s.said.some((t) => t.startsWith('A new ship'))) { lost++; target = ''; }
  // Seconds of open sea, which is what brings a raider: 75 of them. Not in a fight, at anchor, or in an island's own waters.
  { const now = Date.now(); if (!s.foe && s.anchor < 0.6 && !inHaven(s.sx, s.sz)) open += (now - tick) / 1000; tick = now; }
  if (s.trip - trip > sold) { sold = s.trip - trip; target = ''; log(`chest ${sold} sold; so far ${raids} raids, ${lost} ships lost, ${f0(open)} s of open sea; the next lies on ${isle().i.name}`); if (sold >= Number(trips)) { end = 'sold'; break; } }
  if (process.env.FRONT && sky === 'weather' && !s.front && Date.now() > called) { called = Date.now() + 10_000; log('a storm is called'); await c.send(a, { front: 1 }); }
  // Nobody is told to take the wheel while Bo is busy at it. Two looks in a row: the two texts need not change in the same picture.
  if (s.anchor < 0.6 && s.sail < 0.05 && s.speed < 0.5 && s.bo && !s.bo.includes('waiting for orders')) { lies++; wheel = s.prompt.includes('Take the wheel') ? wheel + 1 : 0; if (wheel === 2) { say(false, `told "${s.prompt}" while Bo is "${s.bo}"`); await c.shot(a, `${tag}-wheel`); } } else wheel = 0;
  if (s.storm > 0.6 && !storm) { storm = true; log(process.env.FRONT ? 'the storm is on her' : 'a storm came by itself'); await c.shot(a, `${tag}-storm`); } if (s.storm < 0.1 && storm) { storm = false; log('the storm is over'); }
  if ((s.wind !== undefined) !== twist) { twist = !twist; log(twist ? `a tornado came by itself, ${f0(s.wind)} m from her` : 'the tornado is gone'); if (twist) await c.shot(a, `${tag}-tornado`); }
  if (!!s.foe !== foe) { foe = !!s.foe; if (foe) { raids++; log(`raid ${raids}`); } else { log(`she is gone, our hull ${f0(s.hull * 100)}%, water ${f0(s.flood * 100)}%`); target = ''; } }
  if (s.hp <= 0 || s.station === STATION.DOWN) { await still(); if (s.act && Date.now() > told) { told = Date.now() + 5000; } continue; }
  const fighting = s.foe?.is === FOE.SAILING && s.foe.far < 160;
  for (const p of c.ps) { const m = p === a ? s : undefined; await p.evaluate((on) => { window.shoots = on; }, fighting && (!m || m.frame === FRAME.SHIP) && !(m?.load)); }
  if (fighting && s.frame === FRAME.SHIP) {
    await still(); to('fighting'); if (s.load) { await press('KeyF'); continue; } if (Date.now() > told) { told = Date.now() + 15_000; await press('KeyE'); }
    if (s.foe.far < 50) await Promise.all(c.ps.map(async (p) => { const m = await p.evaluate(() => window.__dm.self()); if (m.frame !== FRAME.SHIP) return; if (m.rifle > 0) { await p.mouse.down(); await p.mouse.up(); } else await p.keyboard.press('KeyR'); })); await wait(250); continue;
  }
  const mine = s.chest.by === s.slot + 1, aboard = s.chest.frame === FRAME.SHIP && !s.chest.by, { d, i } = isle();
  // Up her side only when the deck is where we mean to be: the end of a pier offers it too.
  // Wake aboard only when there is no shore to make for: it is offered to every swimmer far from her.
  if (s.act === 'rescue' && !(near(i) && !aboard && !mine) && !near(TRADER)) { await still(); to('holding F to wake aboard'); await a.keyboard.down('KeyF'); await wait(4000); await a.keyboard.up('KeyF'); await wait(1500); continue; }
  if (s.act === 'climb' && (aboard ? !near(TRADER) || s.frame === FRAME.WATER : mine ? !near(TRADER) : !near(i))) { await still(); await press('KeyF'); await wait(600); continue; }
  if (s.frame === FRAME.WATER && !(s.chest.by === s.slot + 1) && !near(isle().i)) { to('swimming to the ship'); await go(s.sx, s.sz, true); continue; }
  if (aboard) {
    if (!near(TRADER)) { if (s.frame !== FRAME.SHIP) { to('back to the ship'); await go(s.sx, s.sz, s.frame === FRAME.WATER); continue; } await sail(TRADER); continue; }
    to('lifting the chest on deck'); if (s.act === 'lift' && s.item === 0) { await still(); await press('KeyF'); continue; }
    await deckward(s.chest.x, s.chest.z); continue;
  }
  if (mine && near(TRADER)) {
    if (s.act === 'sell') { await still(); await press('KeyF'); await wait(700); continue; } if (s.act === 'ashore') { await press('KeyF'); await wait(500); continue; }
    to('carrying the chest to the stall'); await go(TRADER_AT.x, s.frame === FRAME.SHIP ? s.z : TRADER_AT.z, s.frame === FRAME.WATER); continue;
  }
  if (mine) {
    if (s.frame === FRAME.SHIP) { await still(); to('setting it down on deck'); if (s.act === 'drop') { await press('KeyF'); await c.shot(a, `${tag}-aboard`); } else await go(s.sx, s.sz); continue; }
    to('carrying the chest to the ship'); await go(s.sx, s.sz, s.frame === FRAME.WATER); continue;
  }
  if (s.chest.by) { await still(); to('a mate has the chest'); continue; }
  if (!near(i)) { if (s.frame === FRAME.SHIP) await sail(i); else { await hold('KeyF', false); to('back to the ship'); await go(s.sx, s.sz, s.frame === FRAME.WATER); } continue; }
  // With a barrel in our arms no spade is offered, nor the chest: F on the way takes up whatever lies about.
  if (s.load && !mine && s.act === 'drop') { await still(); to('putting down what is not the chest'); await press('KeyF'); await wait(600); continue; }
  if (s.chest.deep) { if (s.act === 'dig') { await hold('KeyW', false); await hold('Space', false); to('digging'); await hold('KeyF', true); await wait(500); continue; } await hold('KeyF', false); to(`ashore on ${i.name}, to the X`); if (s.act === 'ashore') { await press('KeyF'); continue; } await go(d.x, d.z, s.frame !== FRAME.LAND); continue; }
  await hold('KeyF', false); if (s.act === 'lift' && s.item === 0) { await still(); await press('KeyF'); await c.shot(a, `${tag}-chest`); continue; } to('to the chest'); await go(s.chest.x, s.chest.z, s.frame === FRAME.WATER);
}
console.log(`     looks at her lying still with Bo busy at the wheel: ${lies}`);
await still(); s = await look(a); await c.shot(a, `${tag}-end`); const took = (Date.now() - began) / 60_000;
say(end === 'sold', `the voyage ends: ${end} after ${took.toFixed(1)} min, ${s.gold - gold} gold, ${sold} chests, ${raids} raids, ${lost} ships lost, ${f0(open)} s of open sea, last at "${phase}"`);
for (const [k, p] of c.ps.entries()) { const w = await p.evaluate(() => ({ f: window.frames.sort((x, y) => x - y), jerk: window.jerk, slow: window.slow.map(([t, d, , m, h, said]) => { const b = window.busy.find((x) => x[0] < t + 20 && x[0] + x[1] > t - d - 20); return `${d.toFixed(0)} ms at ${((t - window.t0) / 1000).toFixed(0)} s (${b ? `our scripts: ${b[2] || 'none'} of ${b[1].toFixed(0)}` : 'not ours'}; made ready ${Math.round(m)}; heap ${h.toFixed(1)} MB; "${said.slice(0, 40)}"; within 1.5 s: ${window.sounds.filter(([x]) => x > t - d - 1500 && x < t + 500).map(([x, w]) => `${w} ${(x - t + d).toFixed(0)}`).slice(-14).join(', ') || 'no sound or word'})`; }).slice(0, 12), slot: window.__dm.net().slot })), q = (x) => w.f[Math.floor(w.f.length * x)].toFixed(1); console.log(`     page ${k + 1} (${HEROES.find((h) => h.id === who[k]).name}): ${w.f.length} frames, 95% under ${q(0.95)} ms, 99% under ${q(0.99)}, longest ${w.f.at(-1).toFixed(0)}; largest correction ${w.jerk.toFixed(2)} m${w.slow.length ? `; over 60 ms: ${w.slow.join(', ')}` : ''}`); }
say(!c.faults.length, `no complaint from the pages ${c.faults.join(' | ')}`); await c.done(); console.log(bad ? `${bad} faults` : 'Nothing wrong but what the pictures show.'); process.exit(bad ? 1 : 0);
