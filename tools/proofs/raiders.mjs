// A later raid of a voyage as crews meet it: by one, two or four people, against one raider or a pair. Nothing is helped once she is sighted. Does the second of a pair hang back from a lone player, does Bo say so once, how fast are we hurt in each half minute, and is each ship drawn where she is until she is under?
//   PORT=3106 CLIENT=5706 OUT=<folder> DM_LONG=14 tools/turn.sh share tools/with.sh node tools/proofs/raiders.mjs [good|far] [people: 1, 2 or 4; a lone player hires three mates] [ships: 1 or 2] [chests sold] [seed]
import { FRAME, HERO, LINEUP } from '../../shared/src/index.ts';
import { CAPTAIN } from '../../server/src/captain.ts';
import { FOE } from '../../server/src/foe.ts';
import { crew, wait } from '../crewplay.mjs';
const [line = 'far', people = '1', ships = '2', sold = '2', seed = '5'] = process.argv.slice(2), n = Number(people), want = Number(ships), tag = `${line}-${n}p-${want}ships-${seed}`, d = LINEUP.find((s) => s.level === 2); let bad = 0;
const say = (ok, t) => { if (!ok) bad++; console.log(`${ok ? 'yes' : 'NO '}  ${tag}: ${t}`); return ok; }, f0 = (x) => (x ?? NaN).toFixed(0), pc = (x) => `${f0((x ?? NaN) * 100)}%`;
const c = await crew([HERO.ROOK, HERO.JUNO, HERO.TULLY, HERO.EMBER].slice(0, n), { line, seed: Number(seed), query: '&ship=2', width: 1120, height: 630 }), [a] = c.ps;
if (n === 1) { await a.evaluate((t) => window.__dm.net().hire(t), [HERO.JUNO, HERO.TULLY, HERO.EMBER]); await wait(1500); }
await c.send(a, { at: [-120, 480, 0], anchor: 0, sail: 1, speed: 6, voyage: Number(sold) }); for (const [i, p] of c.ps.entries()) await c.send(p, { place: [i % 2 ? -1 : 1, d.deck, i > 1 ? 3 : 0], loaded: true });
const kinds = () => a.evaluate(() => window.__dm.net().voyage.foes.map((f) => f.is)); let calls = 0, is = [0, 0];
// The first of a voyage always comes alone. Raiders that are not the kind we want go down over the horizon, and the next is called.
do { await c.send(a, { foe: { far: 590, flood: 2 }, ...(is[1] ? { foe2: { far: 590, flood: 2 } } : {}) }); await wait(700); await c.send(a, { next: 0.05 }); await wait(900); is = await kinds(); } while (is.filter((x) => x === FOE.SAILING).length !== want && ++calls < 80);
if (!say(is.filter((x) => x === FOE.SAILING).length === want, `${want} of them come${calls ? `, the ${calls + 1}th raid called` : ''}`)) process.exit(1);
for (const p of c.ps) await p.evaluate(() => {
  const D = window.__dm, n = D.net(); D.sway(0); window.heard.length = 0; window.target = undefined; window.off = [0, 0]; window.unseen = [0, 0]; window.frames = []; window.said = []; window.drops = [];
  const box = document.getElementById('news'); new MutationObserver(() => { const t = box.textContent; if (t && t !== window.said.at(-1)) window.said.push(t); }).observe(box, { childList: true, characterData: true, subtree: true });
  // Every word anywhere on the screen that speaks of one who hangs back, and how long it stood there.
  window.shy = []; setInterval(() => { const t = document.body.innerText.match(/[^\n]*(hangs back|keeps her distance)[^\n]*/)?.[0], w = window.shy.at(-1), now = performance.now(); if (t) { if (w && w.t === t && now - w.to < 400) w.to = now; else window.shy.push({ t, at: now, to: now }); } }, 100);
  let last = 0; const born = performance.now(); const f = (t) => { requestAnimationFrame(f); if (t < born + 4000) return; if (last) window.frames.push(t - last); last = t; for (const [i, o] of n.voyage.foes.entries()) if (o.is && o.ship) { const g = D.fight().foes[i].ship.group; window.off[i] = Math.max(window.off[i], Math.hypot(g.position.x - o.ship.x, g.position.z - o.ship.z)); if (!g.visible && o.is === 1) window.unseen[i]++; } }; requestAnimationFrame(f);
  // Sights on a man of the nearest ship, one on our own deck before all others.
  setInterval(() => { window.target = undefined; const me = D.self(); if (me.frame !== 0) return; const e = D.memory[n.slot].feet; let best = 60; for (const [k, o] of n.voyage.foes.entries()) if (o.is && o.fencers) for (let i = 0; i < 4; i++) if (o.men >> i & 1) { const g = D.fight().foes[k].crew[i].group.matrixWorld.elements, far = Math.hypot(g[12] - e.x, g[14] - e.z); if (far < best) { best = far; window.target = [g[12], g[13] + 1.05, g[14]]; } }
    // Nobody left to shoot at: the eye is on a ship that sinks.
    if (!window.target) { const o = n.voyage.foes.find((f) => f.is === 2 && f.ship); if (o) { D.controls.yaw = Math.atan2(o.ship.x - e.x, o.ship.z - e.z) - D.pose.heading; D.controls.pitch = 0; } }
    if (window.target) { const [x, y, z] = window.target; D.controls.yaw = Math.atan2(x - e.x, z - e.z) - D.pose.heading; D.controls.pitch = Math.atan2(y - e.y - 1.54, best); } }, 16);
});
const look = () => a.evaluate(() => { const D = window.__dm, n = D.net(), v = n.voyage, s = v.ship; return { t: v.t, hull: v.hull, flood: s.flood, x: s.x, z: s.z, hp: [...v.hp], said: window.said.splice(0), foes: v.foes.map((f, i) => ({ is: f.is, men: f.men & 15, hull: f.hull, flood: f.ship?.flood ?? 0, y: D.fight().foes[i].ship.group.matrixWorld.elements[13], far: f.ship ? Math.hypot(f.ship.x - s.x, f.ship.z - s.z) : NaN })) }; });
for (const p of c.ps) await p.keyboard.press('Digit4'); await a.keyboard.press('KeyE', { delay: 60 });
let s = await look(), end = 'time is up', tick = 0, next = 0, orders = Date.now() + 20_000, near = 0, low = Infinity, waiting = want === 2, half = { t: 0, hurt: 0 }, was = s; const t0 = s.t, start = Date.now(), log = (t) => console.log(`     ${f0(s.t - t0).padStart(4)} s  ${t}`), hurts = [], sank = [0, 0], deepest = [9, 9];
const state = () => `our hull ${pc(s.hull)}, water ${pc(s.flood)}${s.foes.map((f, i) => (f.is ? `; ${want > 1 ? `${i ? 'second' : 'first'} ` : 'she '}${f0(f.far)} m, hull ${pc(f.hull)}, water ${pc(f.flood)}, men ${f.men.toString(2).replace(/0/g, '').length}` : '')).join('')}`;
await c.shot(a, `${tag}-0-sighted`);
while (Date.now() - start < 520_000) {
  await wait(150); was = s; s = await look(); const now = s.t - t0, [one, two] = s.foes;
  for (const t of s.said) log(`"${t}"  (${state()})`);
  half.hurt += Math.max(0, was.hull - s.hull); if (now - half.t >= 30) { hurts.push(half.hurt); half = { t: now, hurt: 0 }; }
  if (!near && one.is === FOE.SAILING && one.far < 110) { near = now; log(`the first is at 110 m, ${want > 1 ? `the second at ${f0(two.far)}` : ''}`); }
  if (waiting && near) { if (one.is !== FOE.SAILING || /* counted from 230 m, which is where they turn up */ now > CAPTAIN.waits - 4 || two.is !== FOE.SAILING) { waiting = false; log(`until now the second came no nearer than ${f0(low)} m; ${state()}`); await c.shot(a, `${tag}-1-until-now`); } else low = Math.min(low, two.far); }
  for (const [i, f] of s.foes.entries()) { if (f.is === FOE.SINKING) { deepest[i] = Math.min(deepest[i], f.y); if (!sank[i]) { sank[i] = 1; log(`${i ? 'second' : 'first'} is sinking`); await c.shot(a, `${tag}-sinking-${i + 1}`); setTimeout(() => c.shot(a, `${tag}-sinking-${i + 1}-later`).catch(() => {}), 5000); } } }
  if (Date.now() > tick) { tick = Date.now() + 15_000; log(state()); } if (near && one.is && two.is && one.far < 50 && !s.pic) { if (!deepest.pic) { deepest.pic = true; await c.shot(a, `${tag}-both`); } }
  if (s.said.some((t) => t.startsWith('A new ship'))) { end = 'we lost our ship'; break; } if (!one.is && !two.is) { end = 'they are gone'; break; }
  if (Date.now() > orders) { orders = Date.now() + 20_000; await a.keyboard.press('KeyE', { delay: 60 }); }
  if (Date.now() > next) { next = Date.now() + 400; await Promise.all(c.ps.map(async (p) => { const m = await p.evaluate(() => ({ r: window.__dm.self().rifle, f: window.__dm.self().frame, hp: window.__dm.net().hp, on: !!window.target })); if (m.f !== FRAME.SHIP || m.hp <= 0) return; if (!(m.r > 0)) await p.keyboard.press('KeyR'); else if (m.on) { await p.mouse.down(); await p.mouse.up(); } })); }
}
await wait(1500); await c.shot(a, `${tag}-9-end`); console.log(`     it ends after ${f0(s.t - t0)} s: ${end}; ${state()}; hull lost in each half minute: ${[...hurts, half.hurt].map(pc).join(' ')}`); say(end !== 'time is up', 'it comes to an end');
if (n === 1 && want === 2) say(low > 70, `the second hangs back: never nearer than ${f0(low)} m until the first is beaten or ${CAPTAIN.waits} s are gone`);
for (const [i, p] of c.ps.entries()) { const w = await p.evaluate(() => ({ off: window.off, unseen: window.unseen, f: window.frames.sort((x, y) => x - y), shy: window.shy.map((x) => [x.t, x.to - x.at]) })), q = w.f[Math.floor(w.f.length * 0.95)];
  console.log(`     page ${i + 1}: 95% of frames under ${q.toFixed(1)} ms, longest ${w.f.at(-1).toFixed(0)}; ships drawn at most ${w.off.map((x) => x.toFixed(1)).join(' and ')} m from the newest word of them, not drawn in ${w.unseen.join(' and ')} frames`); say(!w.unseen[0] && !w.unseen[1], `page ${i + 1} draws them all the while`);
  if (n === 1 && want === 2) say(w.shy.length === 1, `"hangs back" is shown once: ${w.shy.map(([t, ms]) => `"${t}" for ${(ms / 1000).toFixed(1)} s`).join(', ') || 'never'}`); }
for (const i of [0, 1]) if (sank[i]) say(deepest[i] < -3, `the ${i ? 'second' : 'first'} goes under: ${deepest[i].toFixed(1)} m`);
say(!c.faults.length, `no complaint from the pages ${c.faults.join(' | ')}`); await c.done(); console.log(bad ? `${bad} faults` : 'Nothing wrong but what the pictures show.'); process.exit(bad ? 1 : 0);
