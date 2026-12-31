// Two friends aboard one raider at once, swords out, against all four of hers. Test commands put them there; the script turns the head, and the keys and the mouse do the rest. Do they win or fall, does each see the other where he is, does nobody jump, and what is said when she is taken?
//   PORT=3106 CLIENT=5706 OUT=<folder> DM_LONG=10 tools/turn.sh share tools/with.sh node tools/proofs/boarded.mjs [good|far] [chests sold] [seed]
import { HERO, LINEUP, onFoe } from '../../shared/src/index.ts';
import { FOE } from '../../server/src/foe.ts';
import { crew, wait } from '../crewplay.mjs';
const [line = 'far', sold = '1', seed = '5'] = process.argv.slice(2), tag = `boarded-${line}-${seed}`, d = LINEUP.find((s) => s.level === 2); let bad = 0;
const say = (ok, t) => { if (!ok) bad++; console.log(`${ok ? 'yes' : 'NO '}  ${tag}: ${t}`); return ok; }, f1 = (x) => (x ?? NaN).toFixed(1);
const c = await crew([HERO.ROOK, HERO.JUNO], { line, seed: Number(seed), query: '&ship=2', width: 1120, height: 630 }), [a, b] = c.ps;
await c.send(a, { at: [-120, 480, 0], anchor: 0, sail: 0.3, speed: 2, voyage: Number(sold), place: [1, d.deck, 0], foe: { far: 14, bearing: 1.57, heading: 0 } }); await wait(900);
for (const [i, p] of c.ps.entries()) await p.evaluate(([mate]) => {
  const D = window.__dm, n = D.net(); D.sway(0); window.said = []; window.far = 9; window.jerk = 0; window.leaps = []; window.where = [];
  const box = document.getElementById('news'); new MutationObserver(() => { const t = box.textContent; if (t && t !== window.said.at(-1)) window.said.push(t); }).observe(box, { childList: true, characterData: true, subtree: true });
  let last, was = 0; const f = (t) => { requestAnimationFrame(f); const g = D.memory[mate]?.feet, me = D.memory[n.slot]?.feet; window.jerk = Math.max(window.jerk, n.correction ?? 0);
    if (g && last && t - was < 60) { const leap = Math.hypot(g.x - last.x, g.z - last.z); if (leap > 1.2) window.leaps.push(+leap.toFixed(1)); } if (g) last = { x: g.x, z: g.z }; was = t;
    window.where.push([Date.now(), me?.x, me?.z, g?.x, g?.z]); if (window.where.length > 900) window.where.shift(); }; requestAnimationFrame(f);
  setInterval(() => { const me = D.self(), v = n.voyage, o = v.foes[0]; window.far = 99; if (!o?.fencers || me.frame < 3000) return; const e = D.memory[n.slot].feet; let to; for (let i = 0; i < 4; i++) if (o.men >> i & 1 && !D.fight().foes[0].men.over[i]) { const g = D.fight().foes[0].crew[i].group.matrixWorld.elements, far = Math.hypot(g[12] - e.x, g[14] - e.z); if (far < window.far) { window.far = far; to = g; } } if (to) { D.controls.yaw = Math.atan2(to[12] - e.x, to[14] - e.z) - o.ship.heading; D.controls.pitch = -0.05; } }, 16);
}, [i ? a.slot : b.slot]);
await c.send(a, { aboard: [0.4, -1.5] }); await c.send(b, { aboard: [-0.4, 1.5] }); for (const p of c.ps) await p.keyboard.press('Digit1'); await wait(700); for (const p of c.ps) await p.evaluate(() => { window.leaps.length = 0; window.jerk = 0; });
const look = (p) => p.evaluate(() => { const D = window.__dm, n = D.net(), v = n.voyage, o = v.foes[0], me = D.self(); return { t: v.t, is: o.is, men: o.men & 15, hp: v.hp[n.slot], frame: me.frame, far: window.far, act: D.handy().act, said: window.said.splice(0), load: me.load }; });
let s = [await look(a), await look(b)]; const t0 = s[0].t, log = (t) => console.log(`     ${f1(s[0].t - t0).padStart(5)} s  ${t}`); say(s.every((x) => onFoe(x.frame)), 'both are aboard her'); let end = 'time is up', men = 4, tick = 0; const falls = [0, 0], hang = [0, 0];
const play = async (p, i) => { const m = s[i]; if (!onFoe(m.frame) || m.hp <= 0) return p.keyboard.up('KeyW'); await p.keyboard[m.far > 1.5 && m.far < 90 ? 'down' : 'up']('KeyW'); if (m.far < 2.3 && ++hang[i] % 2) { await p.mouse.down(); await p.mouse.up(); } };
while (s[0].t - t0 < 150) {
  await wait(110); const was = s; s = await Promise.all(c.ps.map(look)); for (const t of s[0].said) log(`"${t}"`); const n = s[0].men.toString(2).replace(/0/g, '').length;
  if (n !== men) { log(`${n} of hers stand; we have ${s.map((x) => f1(x.hp)).join(' and ')}`); men = n; await c.shot(a, `${tag}-${n}-a`); await c.shot(b, `${tag}-${n}-b`); }
  for (const i of [0, 1]) if (s[i].hp <= 0 && was[i].hp > 0) { falls[i]++; log(`${i ? 'Juno' : 'Rook'} is down`); }
  if (Date.now() > tick) { tick = Date.now() + 10_000; log(`hers ${n}; we have ${s.map((x) => f1(x.hp)).join(' and ')}, frames ${s.map((x) => x.frame).join(' ')}`); }
  if (!s[0].men || s[0].is !== FOE.SAILING) { end = 'she is ours'; break; } if (s.every((x) => !onFoe(x.frame))) { end = 'both of us are off her'; break; }
  await Promise.all(c.ps.map(play));
}
for (const p of c.ps) await p.keyboard.up('KeyW'); await wait(2500); s = await Promise.all(c.ps.map(look)); for (const t of s[0].said) log(`"${t}"`); await c.shot(a, `${tag}-end-a`); await c.shot(b, `${tag}-end-b`);
say(end !== 'time is up', `${end} after ${f1(s[0].t - t0)} s, ${falls.join(' and ')} times knocked out; what F does now: "${s[0].act}", "${s[1].act}"`);
// The same moment on both pages: a friend's body lags by what the line costs, no more.
const [pa, pb] = await Promise.all(c.ps.map((p) => p.evaluate(() => ({ where: window.where, leaps: window.leaps, jerk: window.jerk })))), off = [];
for (const w of pa.where) { const q = pb.where.reduce((x, y) => (Math.abs(y[0] - w[0]) < Math.abs(x[0] - w[0]) ? y : x)); if (Math.abs(q[0] - w[0]) < 20 && w[3] !== undefined) off.push(Math.hypot(w[3] - q[1], w[4] - q[2])); } off.sort((x, y) => x - y);
console.log(`     Juno as Rook sees them is ${f1(off[off.length >> 1])} m from where they are on their own page in the middle, 95% under ${f1(off[Math.floor(off.length * 0.95)])} m`);
say(!pa.leaps.length && !pb.leaps.length, `no friend leaps from one frame to the next ${[...pa.leaps, ...pb.leaps].slice(0, 9).join(' ')}`); console.log(`     largest correction ${pa.jerk.toFixed(2)} and ${pb.jerk.toFixed(2)} m`);
say(!c.faults.length, `no complaint from the pages ${c.faults.join(' | ')}`); await c.done(); console.log(bad ? `${bad} faults` : 'Nothing wrong but what the pictures show.'); process.exit(bad ? 1 : 0);
