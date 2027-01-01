// Juno with real keys and the mouse: her heart thrown at a raider's man, what he does to his mates, and every one of them fighting over her.
//   PORT=3106 CLIENT=5706 OUT=<folder> tools/turn.sh share tools/with.sh node tools/proofs/hearts.mjs [good|far]
import { HEART, HERO, PLIGHT, RAIDER, RAIDER_POSTS } from '../../shared/src/index.ts';
import { crew, wait } from '../crewplay.mjs';
const line = process.argv[2] ?? 'good', c = await crew([HERO.JUNO, HERO.ROOK], { line, mates: 0, width: 1120, height: 630, dpr: 1 }), [a, b] = c.ps; let bad = 0;
const say = (ok, t) => { if (!ok) bad++; console.log(`${ok ? 'yes' : 'NO '}  ${line}: ${t}`); return ok; };
for (const p of c.ps) await p.evaluate(() => { const D = window.__dm, n = D.net(), f = n.onBattle; D.sway?.(0); window.ev = []; n.onBattle = (type, m) => { if (type === 'able' || type === 'shot') window.ev.push({ at: performance.now(), type, ...m }); return f(type, m); }; addEventListener('keydown', () => { window.down = performance.now(); }, true); });
const see = (p) => p.evaluate(() => { const n = window.__dm.net(), f = n.voyage.foes[0]; return { men: f.men, is: f.is, hp: n.hp, cool: n.self.cool, plights: [...(f.fencers ?? [])].map((o) => o.plight), calls: document.getElementById('shout')?.textContent, ev: window.ev.map((e) => ({ k: e.k, type: e.type, on: e.on, man: e.man, slot: e.slot, late: e.at - window.down })) }; });
const until = async (p, so, ms) => { const end = Date.now() + ms; let s = await see(p); while (!so(s) && Date.now() < end) { await wait(40); s = await see(p); } return [so(s), s]; };
const clear = () => Promise.all(c.ps.map((p) => p.evaluate(() => { window.ev.length = 0; }))), charmed = (s) => s.plights.filter((n) => n & PLIGHT.CHARMED).length;
const lay = async (far) => { await c.send(a, { at: [-120, 480, 0], anchor: 1, sail: 0, speed: 0, whole: true, holdFire: true, foe: { far, bearing: 1.57, heading: 0 } }); await c.send(a, { place: [1, 1.5, 0.6] }); await c.send(b, { place: [1, 1.5, -2.4] }); await wait(900); };

/** A camera that goes along with the raider, or our own eyes again. */
const beside = (x, y, z) => a.evaluate(([x, y, z]) => { clearInterval(window.along); const D = window.__dm; if (x === null) return D.cam(); window.along = setInterval(() => { const f = D.net().voyage.foes[0].ship; if (!f) return; const s = Math.sin(f.heading), k = Math.cos(f.heading), at = (l, u, w) => ({ x: f.x + k * l + s * w, y: u, z: f.z - s * l + k * w }); D.cam({ ship: false, from: at(x, y, z), to: at(0, 2.4, 0) }); }, 15); }, [x ?? null, y, z]);

await lay(16);
// Ahead of a man, for his ship carries him along while it flies, until the words by the key say that it would hit. Then the key, as a player would.
const posts = RAIDER_POSTS(RAIDER).map((q) => [q.crosses ? -Math.abs(q.x) : q.x, q.y || RAIDER.deck, q.z]), says = () => a.evaluate(() => document.querySelector('.tip')?.textContent ?? '');
const aims = []; for (const q of posts.slice(1)) { const f = await c.foe(a), at = [q[0], q[1] + 1.3, q[2] + f.speed * 16 / HEART.speed]; await c.track(a, q, 200); aims.push([at, await says(), f.speed]); await c.track(a, at, 200); aims.at(-1)[1] = await says(); }
console.log(`     she makes ${aims[0][2]} m/s; aimed ahead of each man it says ${aims.map((o) => `"${o[1]}"`).join(' ')}`); const best = aims.findLast((o) => o[1]) ?? aims[2]; let s;
await lay(16); await clear(); await c.track(a, best[0], 350); a.keyboard.press('KeyQ', { delay: 60 }); await c.track(a, best[0], 130); await c.shot(a, `hearts-${line}-1-flight`);
[, s] = await until(a, (o) => o.ev.some((e) => e.k === 'kiss'), 3000); const kiss = s.ev.find((e) => e.k === 'kiss'), hit = kiss?.on === 'flesh'; console.log(`     it says "${best[1]}", and ends in ${kiss?.on}, ${Math.round(kiss?.late)} ms after the key; her wait is ${(s.cool / 60).toFixed(0)} s`);
say(hit, 'Q and a heart meets one of her men');
await wait(350); s = await see(a); say(charmed(s) === 1, `one of them is charmed (${s.plights})`); say(charmed(await see(b)) === 1, 'and my friend sees it too'); await c.shot(a, `hearts-${line}-2-charmed`);
await beside(-4.5, 4.6, -6.5);
for (let i = 0; i < 4; i++) { await wait(600); await c.shot(a, `hearts-${line}-3-turned-${i}`); }
[, s] = await until(a, (o) => o.ev.some((e) => e.k === 'turned'), 4000); say(s.ev.some((e) => e.k === 'turned'), `he strikes his own: ${s.ev.filter((e) => e.k === 'turned').length} blows`);
let ok; [ok, s] = await until(a, (o) => !charmed(o), 9000); say(ok, 'and comes to himself'); await beside();

await lay(22); await c.send(b, { place: [0, 1.5, -3] }); await c.send(a, { ult: 100 }); await clear(); await c.track(a, [0, RAIDER.deck + 1, 0], 400); await a.keyboard.press('KeyX', { delay: 60 });
[ok, s] = await until(a, (o) => charmed(o) >= 4, 5000); say(ok, `X turns all four (${s.plights}), after "${(await c.heard(a)).at(-1)}"`); await c.shot(a, `hearts-${line}-4-ult`);
const hp = s.hp; await beside(-5, 5.6, -7);
for (let i = 0; i < 5; i++) { await wait(900); await c.shot(a, `hearts-${line}-5-brawl-${i}`); }
await beside(); [ok, s] = await until(a, (o) => !charmed(o), 9000); const dead = [1, 2, 4, 8].filter((n) => !(s.men & n)).length;
say(s.ev.filter((e) => e.k === 'turned').length > 3, `${s.ev.filter((e) => e.k === 'turned').length} blows at each other, ${dead} dead`); say(s.hp >= hp, 'and not a scratch on me'); say(ok, 'then it is over');
say(!c.faults.length, `no complaint from the pages ${c.faults.join(' | ')}`); await c.done(); console.log(bad ? `${bad} faults` : 'Nothing wrong but what the pictures show.'); process.exit(bad ? 1 : 0);
