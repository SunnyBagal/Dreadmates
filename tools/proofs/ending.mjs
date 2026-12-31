// A whole raid over a far line, in which our two friends shoot at nobody but her boarders, so that it lasts: does a hurt boarder go home and is he drawn doing so without a jump, is one of hers always at her guns, how does it end, and is the line about her booty true?
//   PORT=3106 CLIENT=5706 OUT=<folder> DM_LONG=12 tools/turn.sh share tools/with.sh node tools/proofs/ending.mjs [good|far] [chests sold before: 0 is the first raid of all] [T presses] [seed] [hull: hold ours at this much until 345 s, 0 to 1; without it nothing is helped] [apart: metres to which our ship is put off from hers, by a test command, each time one of them stands on our deck, so that he goes home from there]
import { FRAME, HERO, LINEUP, LOOT, RAIDER, RAIDER_POSTS } from '../../shared/src/index.ts';
import { robbed } from '../../client/src/goods.ts';
import { crew, wait } from '../crewplay.mjs';
const line = process.argv[2] ?? 'far', sold = Number(process.argv[3] ?? 1), presses = Number(process.argv[4] ?? 3), seed = Number(process.argv[5] ?? 5), keep = process.argv[6] === undefined ? undefined : Number(process.argv[6]), apart = Number(process.argv[7] ?? 0), first = !sold, tag = `${first ? 'first' : `raid-${sold}`}-T${presses}-${seed}${keep === undefined ? '' : `-held-${keep}`}${apart ? `-apart-${apart}` : ''}`; let bad = 0;
const say = (ok, t) => { if (!ok) bad++; console.log(`${ok ? 'yes' : 'NO '}  ${tag}: ${t}`); return ok; }, f1 = (n) => (n ?? NaN).toFixed(1), pc = (n) => `${((n ?? NaN) * 100).toFixed(0)}%`;
const c = await crew([HERO.ROOK, HERO.JUNO], { line, seed, query: '&ship=2', width: 1120, height: 630 }), [a, b] = c.ps, d = LINEUP.find((s) => s.level === 2);
// Every frame the first page draws: where each man of hers is seen, and by how much he moved since the frame before, over and above what his ship did.
await a.evaluate((posts) => {
  const D = window.__dm, n = D.net(), box = document.getElementById('news'); window.said = []; window.news = []; window.frames = []; window.trips = []; window.jumps = []; window.guns = { all: 0, aboard: 0, post: 0, none: [] };
  new MutationObserver(() => { const t = box.textContent; if (t && t !== window.said.at(-1)?.text) window.said.push({ at: performance.now(), text: t }); }).observe(box, { childList: true, characterData: true, subtree: true });
  const f = n.onBattle; n.onBattle = (k, m) => { const r = f(k, m); if (k === 'news') window.news.push({ id: m.id, at: performance.now() }); return r; };
  const was = []; let last = 0, since = 0;
  const step = (now) => {
    requestAnimationFrame(step); const dt = now - last; last = now; const v = n.voyage, foe = v.foes[0], view = D.fight().foes[0]; if (!foe.is || !foe.fencers) { was.length = 0; since = v.t; return; } window.frames.push(dt); const S = v.ship, F = foe.ship;
    let aboard = 0, post = 0, alive = 0;
    for (let i = 1; i < 4; i++) {
      const g = view.crew[i].group, e = g.matrixWorld.elements, up = !!(foe.men >> i & 1), over = view.men.over[i], p = view.men.place(i), w = was[i], o = { x: e[12], y: e[13], z: e[14], lx: p.x, ly: p.y, lz: p.z, over, up, seen: g.visible, hp: foe.fencers[i].hp, t: v.t };
      if (up) { alive++; if (!over) { aboard++; if (Math.abs(p.z - posts[i].z) < 1.6) post++; } }
      if (w && w.up && up && dt < 60 && v.t - since > 1.5 && now - (window.moved ?? -1e9) > 1500) {
        const far = Math.hypot(o.x - w.x, o.y - w.y, o.z - w.z); if (far > 1.1) window.jumps.push({ i, t: v.t, far, dt, over, was: w.over, hp: o.hp, from: [w.lx, w.ly, w.lz], to: [o.lx, o.ly, o.lz], world: [o.x - w.x, o.y - w.y, o.z - w.z], ours: [S.speed, D.pose.x - S.x, D.pose.z - S.z], hers: [F.speed, D.fight().foes[0].ship.group.position.x - F.x, D.fight().foes[0].ship.group.position.z - F.z], heading: S.heading });
        if (w.seen && !o.seen) window.jumps.push({ i, t: v.t, far: 0, gone: true, dt, over, was: w.over, hp: o.hp });
      }
      if (w && w.over !== over) window.trips.push({ i, t: v.t, home: !over, up, hp: o.hp, path: [], ship: Math.hypot(foe.ship.x - v.ship.x, foe.ship.z - v.ship.z) });
      for (const q of window.trips) if (q.i === i && v.t - q.t < 5 && (!q.path.length || v.t - q.path.at(-1)[0] - q.t >= 0.19)) q.path.push([v.t - q.t, o.x, o.y, o.z, up ? 1 : 0, o.seen ? 1 : 0]);
      was[i] = o;
    }
    if (foe.is === 1 && alive) { window.guns.all++; if (aboard) window.guns.aboard++; if (post) window.guns.post++; if (!aboard && window.guns.none.length < 400) window.guns.none.push(v.t); }
  }; requestAnimationFrame(step);
}, RAIDER_POSTS(RAIDER));
// Both keep their sights on a boarder who is still whole enough to stay.
for (const p of c.ps) await p.evaluate(() => { const D = window.__dm, n = D.net(); D.sway(0); setInterval(() => { const f = n.voyage.foes[0], view = D.fight().foes[0]; window.target = -1; if (!f?.fencers || D.self().frame !== 0) return; const e = D.memory[n.slot].feet; let best = 99;
  for (let i = 1; i < 4; i++) { if (!(f.men >> i & 1) || !view.men.over[i] || f.fencers[i].hp < 50) continue; const g = view.crew[i].group.matrixWorld.elements, far = Math.hypot(g[12] - e.x, g[14] - e.z); if (far < best) { best = far; window.target = i; D.controls.yaw = Math.atan2(g[12] - e.x, g[14] - e.z) - D.pose.heading; D.controls.pitch = Math.atan2(g[13] + 1.05 - e.y - 1.54, far); } } }, 8); });
const look = () => a.evaluate(() => { const D = window.__dm, n = D.net(), v = n.voyage, f = v.foes[0], s = v.ship, view = D.fight().foes[0]; return { t: v.t, is: f.is, men: f.men, two: v.foes[1]?.is ?? 0, foe: f.ship && { flood: f.ship.flood, speed: f.ship.speed }, x: s.x, z: s.z, heading: s.heading, hx: f.ship?.x, hz: f.ship?.z, far: f.ship ? Math.hypot(f.ship.x - s.x, f.ship.z - s.z) : NaN, hers: f.hull, over: [1, 2, 3].filter((i) => f.men >> i & 1 && view.men.over[i]), at: [1, 2, 3].map((i) => f.fencers?.[i]?.hp ?? -1), hull: v.hull, flood: s.flood, hp: [...v.hp], afloat: [...v.loot].filter((l) => l.kind && l.frame === 1000 && Math.hypot(l.x - s.x, l.z - s.z) < 200).map((l) => l.kind), hold: [...v.loot].filter((l) => l.kind && l.frame === 0).map((l) => l.kind), trips: window.trips.length, news: window.news.filter((e) => performance.now() - e.at > 700).map((e) => { window.news.splice(window.news.indexOf(e), 1); const t = window.said.find((w) => w.at >= e.at - 5 && w.at < e.at + 700); return { id: e.id, said: t?.text ?? '(nothing new on the screen)' }; }) }; });
const goods = [LOOT.BARREL, LOOT.BARREL, LOOT.RUM, LOOT.SPICE, LOOT.CHEST];
await c.send(a, { at: [-120, 480, 0], anchor: 0, sail: 1, speed: 6, voyage: sold, stow: goods, place: [1, d.deck, 0], loaded: true }); await c.send(b, { place: [-1, d.deck, 0], loaded: true }); await wait(800); await c.send(a, { next: 1 });
let s = await look(); const start = Date.now(); while (!s.is && Date.now() - start < 60_000) { await wait(300); s = await look(); }
if (!say(!!s.is, 'a raider comes by herself')) process.exit(1);
const t0 = s.t, log = (t) => console.log(`     ${(s.t - t0).toFixed(0).padStart(4)} s  ${t}`), state = () => `${f1(s.far)} m, her men ${s.men & 15 ? (s.men & 15).toString(2).replace(/0/g, '').length : 0}, her hull ${pc(s.hers)}, water ${pc(s.foe?.flood)}; our hull ${pc(s.hull)}, water ${pc(s.flood)}`, all = [];
for (const p of c.ps) await p.keyboard.press('Digit4');
for (let i = 0; i < presses; i++) { await c.track(a, [0, 4, 0], 300); await a.keyboard.press('KeyT', { delay: 60 }); await wait(600); }
const fire = async (p) => { const me = await p.evaluate(() => ({ r: window.__dm.self().rifle, f: window.__dm.self().frame, i: window.target })); if (me.f !== FRAME.SHIP) return; if (me.r > 0) { if (me.i > 0) { await p.mouse.down(); await p.mouse.up(); } } else await p.keyboard.press('KeyR'); };
let holed = false, moves = 0, calm = 0, next = 0, hold = s.hold, end = '', shots = 0, tick = 0, pics = 0;
while (Date.now() - start < 560_000) {
  await wait(120); hold = s.hold; s = await look();
  for (const n of s.news) { all.push(n.id); if (n.id === 'foe-sighted' && keep === undefined) { await b.keyboard.press('KeyE', { delay: 60 }); await wait(500); log(`told by E: ${(await c.heard(b)).at(-1) ?? 'nothing'}`); } log(`"${n.said}"  (${n.id}; ${state()})`);
    if (n.id.startsWith('foe-robs')) { const kinds = n.id.split(':').slice(1).map(Number); say(n.said === robbed(kinds), `the line names what she took: ${kinds.join(' ') || 'nothing'}; in our hold now ${s.hold.join(' ') || 'nothing'}`); } if (/foe-(last|robs|flees|slips)/.test(n.id)) await c.shot(a, `${tag}-${n.id.split(':')[0]}`); }
  if (s.news.some((n) => n.id === 'foe-flees')) { const far = s.far, was = s.hull; await wait(1500); const o = await look(); await wait(12_000); const e = await look(); s.news = []; s.trips = e.trips; say(o.afloat.length > 0, `she runs and her cargo floats: ${o.afloat.join(' ')}`); say(!e.is || e.far > far, `she is further off 13 s later: ${f1(far)} to ${f1(e.far)} m`); all.push(...o.news.map((n) => n.id), ...e.news.map((n) => n.id)); await c.shot(a, `${tag}-cargo`); }
  const gone = hold.filter((k) => { const i = s.hold.indexOf(k); if (i >= 0) s.hold.splice(i, 1); return i < 0; }); if (gone.length) log(`out of our hold: ${gone.join(' ')}`);
  if (hold.length !== gone.length) s.hold = (await look()).hold;
  // HOLED=1: shortly before it is asked who is worse off, she is, so that she runs.
  if (process.env.HOLED && !holed && s.t - t0 > 262) { holed = true; await c.send(a, { holed: 6 }); log('six holes are put in her side'); }
  if (keep !== undefined && s.t - t0 < 345 && (s.flood > 0.3 || Math.abs(s.hull - keep) > 0.05)) await c.send(a, { hull: keep, flood: 0 });
  if (apart && s.over.length && s.far < 15 && moves < 6 && Date.now() > calm) {
    moves++; calm = Date.now() + 12_000; next = Date.now() + 2000; const k = (apart + (moves % 3 - 1) * 8) / s.far; await a.evaluate(() => { window.moved = performance.now(); });
    await c.send(a, { at: [s.hx + (s.x - s.hx) * k, s.hz + (s.z - s.hz) * k, s.heading] }); log(`our ship is put ${f1(k * s.far)} m from hers, with man ${s.over.join(' and ')} of hers on our deck`);
  }
  if (s.trips > shots) { shots = s.trips; if (pics++ < 8) for (let k = 0; k < 4; k++) { await c.shot(a, `${tag}-trip${pics}-${k}`); await wait(250); } }
  if (Date.now() > tick) { tick = Date.now() + 30_000; log(state()); }
  if (!s.is) { end = 'she is gone'; break; } if (all.includes('new-ship')) { end = 'we lost our ship'; break; }
  if (Date.now() > next) { next = Date.now() + 400; await Promise.all(c.ps.map(fire)); }
}
s = { ...s, ...(await look()) };
say(!!end, `it ends: ${end || 'not yet'}, ${f1(s.t - t0)} s after she was sighted; our hull ${pc(s.hull)}`);
const w = await a.evaluate(() => ({ trips: window.trips, jumps: window.jumps, guns: window.guns, frames: window.frames.sort((x, y) => x - y) }));
for (const q of w.trips) console.log(`     man ${q.i} ${q.home ? 'goes home' : 'comes over'} at ${f1(q.t - t0)} s, hp ${q.hp}, ${q.up ? 'on his feet' : 'fallen'}, ships ${f1(q.ship)} m apart; height ${q.path.map((o) => `${o[2].toFixed(1)}${o[5] ? '' : 'unseen'}`).join(' ')}`);
const home = w.trips.filter((q) => q.home && q.up), hurt = home.filter((q) => q.hp < 50); console.log(`     ${w.trips.length - home.length} other crossings, ${home.length} on their feet went home, ${hurt.length} of them hurt`);
if (first) say(!hurt.length, 'new hands stay to the end: none goes home hurt'); else if (hurt.length) say(true, `${hurt.length} hurt boarders went home`); else console.log(`?    ${tag}: no hurt boarder went home in this one`);
say(!w.jumps.length, `no man of hers jumps or vanishes from one frame to the next ${w.jumps.slice(0, 8).map((j) => `man ${j.i} at ${f1(j.t - t0)} s ${j.gone ? 'vanished' : `${f1(j.far)} m in ${f1(j.dt)} ms`}, over ${j.was}>${j.over}, hp ${j.hp}, own space ${j.from?.map(f1)} to ${j.to?.map(f1)}, world ${j.world?.map(f1)}, our speed and lead ${j.ours?.map(f1)}, hers ${j.hers?.map(f1)}`).join(' | ')} (${w.jumps.length})`);
console.log(`     while any gunner of hers stood: one aboard her ${pc(w.guns.aboard / w.guns.all)}, at his post ${pc(w.guns.post / w.guns.all)}; nobody aboard from ${w.guns.none.length ? `${f1(w.guns.none[0] - t0)} to ${f1(w.guns.none.at(-1) - t0)} s` : 'never'}`);
const q = (k) => f1(w.frames[Math.floor(w.frames.length * k)]); console.log(`     frames: ${w.frames.length}, half under ${q(0.5)} ms, 95% under ${q(0.95)}, 99% under ${q(0.99)}, longest ${f1(w.frames.at(-1))}`);
await c.shot(a, `${tag}-end`); say(!c.faults.length, `no complaint from the pages ${c.faults.join(' | ')}`); await c.done(); console.log(bad ? `${bad} faults` : 'Nothing wrong but what the pictures show.'); process.exit(bad ? 1 : 0);
