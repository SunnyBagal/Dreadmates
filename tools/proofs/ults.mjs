// Powers' four ultimates with real keys: Nix's whirlpool, Smoke's bomb and great fog, Tempest's wave that takes men off the rail, and Harrow's whale with ourselves aboard the raider.
//   PORT=3106 CLIENT=5706 OUT=<folder> tools/turn.sh share tools/with.sh node tools/proofs/ults.mjs nix|smoke|tempest|harrow [good|far]
import { BOMB, DAZE, DEVIL, FOG, FRAME, HERO, ISLANDS, LINEUP, MAW, RAIDER, ROCKS, STATION, WORK, called } from '../../shared/src/index.ts';
import { crew, wait } from '../crewplay.mjs';
const what = process.argv[2], line = process.argv[3] ?? 'good', /** The wave is met on the Brig: on the two small ships the wheel itself stands within reach of the stern rail. */ level = what === 'tempest' ? 2 : 4, d = LINEUP.find((s) => s.level === level); let bad = 0;
const say = (ok, t) => { if (!ok) bad++; console.log(`${ok ? 'yes' : 'NO '}  ${line} ${what}: ${t}`); return ok; }, f1 = (n) => (n ?? NaN).toFixed(1);
let sea = { x: 0, z: 0, clear: 0 }; for (let x = -600; x <= 600; x += 25) for (let z = -600; z <= 600; z += 25) { const clear = Math.min(...ROCKS.map((r) => Math.hypot(r.x - x, r.z - z) - r.r), ...ISLANDS.map((i) => Math.hypot(i.x - x, i.z - z) - i.r)); if (clear > sea.clear) sea = { x, z, clear }; }
const watch = (p) => p.evaluate(() => { const D = window.__dm, n = D.net(), f = n.onBattle; window.ev = []; n.onBattle = (type, m) => { if (type === 'able' || type === 'fire') { const s = n.voyage.ship; window.ev.push({ type, st: n.voyage.t, sx: s.x, sz: s.z, ...m }); } return f(type, m); }; });
const state = (p) => p.evaluate(() => { const D = window.__dm, n = D.net(), v = n.voyage, f = v.foes[0], s = v.ship, me = D.self(), g = document.querySelectorAll('canvas'); return { t: v.t, maw: v.maw && { from: v.maw.from, x: v.maw.x, z: v.maw.z }, ship: { x: s.x, z: s.z, heading: s.heading, speed: s.speed, flood: s.flood }, foe: f.ship && { x: f.ship.x, z: f.ship.z, speed: f.ship.speed, flood: f.ship.flood }, is: f.is, plights: [...(f.fencers ?? [])].map((o) => o.plight), frame: me.frame, station: me.station, x: me.x, y: me.y, z: me.z, daze: me.daze ?? 0, hp: v.hp[n.slot], ghosts: [...g].filter((c) => c !== D.renderer.domElement && c.style.position === 'fixed' && !c.hidden).map((c) => +c.style.opacity), folk: [...n.room.state.players.values()].map((q) => ({ slot: q.slot, frame: q.frame })) }; });
const until = async (p, so, ms) => { const end = Date.now() + ms; let s = await state(p); while (!so(s) && Date.now() < end) { await wait(100); s = await state(p); } return [so(s), s]; };
const start = async (heroes) => { const c = await crew(heroes, { line, mates: 0, query: `&ship=${level}`, width: 1120, height: 630 }); for (const p of c.ps) await watch(p); return c; };
const events = (p) => p.evaluate(() => window.ev), clear = (p) => p.evaluate(() => { window.ev.length = 0; }), end = async (c) => { say(!c.faults.length, `no complaint from the pages ${c.faults.join(' | ')}`); await c.done(); };
const open = { anchor: 0, speed: 5, sail: 0.7, holdFire: true, whole: true, ult: 100, flood: 0, hull: 1 };

if (what === 'nix') {
  const c = await start([HERO.NIX]), p = c.ps[0];
  await c.send(p, { ...open, at: [sea.x, sea.z, 0], foe: { far: 55, bearing: 1.57, heading: 0 }, place: [0.8, d.deck, 0] }); await wait(700); await c.track(p, [0, 4, 0], 300);
  const was = await state(p); await p.keyboard.press('KeyX', { delay: 60 }); let [ok, s] = await until(p, (o) => o.maw?.from > 0, 6000); say(ok, `X on a raider ${f1(Math.hypot(was.foe.x - was.ship.x, was.foe.z - was.ship.z))} m off opens the sea ${f1(Math.hypot(s.maw.x - s.foe.x, s.maw.z - s.foe.z))} m from her`);
  const from = s.maw.from; await until(p, (o) => o.t > from + 6, 9000); await c.track(p, [0, 2, 0], 150); await c.shot(p, `${line}-nix-1-raider`); s = await state(p); const held = Math.hypot(s.maw.x - s.foe.x, s.maw.z - s.foe.z);
  await until(p, (o) => o.t > from + MAW.lasts + 0.5, 12_000); s = await state(p); let ev = await events(p); say(held < DEVIL.grip && s.foe.flood > was.foe.flood && ev.some((e) => e.k === 'spat' && e.ship === 1), `it has her ${f1(held)} m from the eye, she takes ${((s.foe.flood - was.foe.flood) * 100).toFixed(0)}% water and is thrown out at the end`);
  say(!ev.some((e) => e.k === 'spat' && e.ship === 0) && s.ship.flood < 0.05, `our own ship, ${f1(Math.hypot(was.foe.x - was.ship.x, was.foe.z - was.ship.z) + DEVIL.off)} m from it, is left alone`);
  // And again with our own ship in reach of it.
  await clear(p); await c.send(p, { ...open, at: [sea.x, sea.z, 0], foe: { far: 24, bearing: 1.57, heading: 0 }, place: [0.8, d.deck, 0] }); await wait(1300); await c.track(p, [0, 4, 0], 300); await p.keyboard.press('KeyX', { delay: 60 }); [ok, s] = await until(p, (o) => o.maw?.from > 0, 6000); say(ok, 'X on a raider close by opens it too');
  if (ok) { const m = s.maw; await c.send(p, { at: [m.x - 11, m.z, 0], speed: 3 }); const seen = []; for (let k = 0; k < 60; k++) { s = await state(p); if (s.t > m.from + MAW.lasts + 0.6) break; seen.push([Math.hypot(s.ship.x - m.x, s.ship.z - m.z), s.ship.heading, s.ship.flood]); if (k === 22) await c.shot(p, `${line}-nix-2-our-ship`); await wait(180); }
    const turned = seen.slice(1).reduce((n, o, i) => n + Math.abs(Math.atan2(Math.sin(o[1] - seen[i][1]), Math.cos(o[1] - seen[i][1]))), 0), most = Math.max(...seen.map((o) => o[2])); ev = await events(p);
    say(turned > 1 && most > 0.05 && most <= DEVIL.most, `it takes us as well: we swing through ${(turned * 57.3).toFixed(0)} degrees and take ${(most * 100).toFixed(0)}% water`); s = await state(p); say(ev.some((e) => e.k === 'spat' && e.ship === 0) && s.ship.flood < 1 && s.frame === FRAME.SHIP, `thrown out at ${f1(s.ship.speed)} m/s, still afloat and still aboard`); }
  await end(c);
}

if (what === 'smoke') {
  const c = await start([HERO.SMOKE]), p = c.ps[0];
  await c.send(p, { ...open, at: [sea.x, sea.z, 0], foe: { far: 30, bearing: 1.57, heading: 0 } }); await wait(900); await c.send(p, { aboard: [0.3, -1.2] }); await wait(900); await c.look(p, 0, -0.5); await wait(200); await p.keyboard.press('KeyQ', { delay: 60 });
  await wait(1100); let s = await state(p), works = await c.works(p); await c.shot(p, `${line}-smoke-1-on-her-deck`); say(works.some(([k]) => k === WORK.BOMB), 'Q at my feet on her deck: the smoke stands there'); say(s.plights.some((n) => n & 2), `her men in it are blind (plights ${s.plights.join(' ')})`); await wait(BOMB.lasts * 1000); works = await c.works(p); say(!works.some(([k]) => k === WORK.BOMB), 'and it is gone after its time');
  // Thrown from our own deck at hers, near and far.
  for (const far of [12, 20, 30, 38]) {
    // His next bomb takes 22 s.
    await wait(20_500);
    await c.send(p, { ...open, at: [sea.x, sea.z, 0], foe: { far, bearing: 1.57, heading: 0 }, place: [d.beam - 0.5, d.deck, 0], holdFire: true, loaded: true, hero: HERO.SMOKE }); await wait(1300);
    await c.track(p, [0, RAIDER.deck + 0.9, -1], 400); s = await state(p); const from = s.foe ? Math.hypot(s.foe.x - s.ship.x, s.foe.z - s.ship.z) : NaN; await p.keyboard.press('KeyQ', { delay: 60 }); let hit; for (let k = 0; k < 30 && !hit; k++) { await wait(100); hit = await p.evaluate((kind) => { const w = [...window.__dm.net().voyage.works].find((o) => o.kind === kind); return w && { frame: w.frame, x: w.x, z: w.z }; }, WORK.BOMB); }
    await wait(600); s = await state(p); await c.shot(p, `${line}-smoke-thrown-${far}`); say(hit?.frame === FRAME.FOE && s.plights.some((n) => n & 2), `thrown from ${f1(from)} m at the middle of her deck: ${hit ? hit.frame === FRAME.FOE ? `it lands on her deck, ${f1(Math.hypot(hit.x, hit.z + 1))} m from there` : `it lands off her, in frame ${hit.frame}` : 'no smoke at all'}, ${s.plights.filter((n) => n & 2).length} of her men blind`);
  }
  // The great fog, and where she fires.
  const shots = []; for (let r = 0; r < 3 && shots.length < 3; r++) {
    await c.send(p, { ...open, at: [sea.x, sea.z, 0], foe: { far: 48, bearing: 1.57, heading: 0 }, place: [0.8, d.deck, 0], holdFire: false }); await wait(1500); await c.look(p, 1.57, 0); await clear(p); await p.keyboard.press('KeyX', { delay: 60 });
    let up = false; for (let k = 0; k < 40 && !up; k++) { await wait(100); up = (await c.works(p)).some(([w]) => w === WORK.FOG); } if (r === 0) say(up, 'X raises the great fog'); if (!up) break;
    s = await state(p); const at = s.t, there = s.ship; await wait(2500); if (r === 0) await c.shot(p, `${line}-smoke-2-fog`);
    // Off somewhere else, as the words advise.
    await c.send(p, { speed: 8, sail: 1 }); await wait(FOG.lasts * 1000 - 4500); const ev = await events(p), fired = ev.filter((e) => e.type === 'fire' && e.st > at + FOG.roll + 1 && Math.hypot(e.x - e.sx, e.z - e.sz) > FOG.sees);
    for (const e of fired) { const way = Math.atan2(e.vx, e.vz), off = (x, z) => Math.abs(Math.atan2(Math.sin(Math.atan2(x - e.x, z - e.z) - way), Math.cos(Math.atan2(x - e.x, z - e.z) - way))) * 57.3; shots.push({ old: off(there.x, there.z), us: off(e.sx, e.sz), gone: Math.hypot(e.sx - there.x, e.sz - there.z) }); }
    console.log(`     round ${r + 1}: ${fired.length} shots of hers in the fog, ${ev.filter((e) => e.type === 'fire').length} in all`); await wait(3500);
  }
  const wide = shots.filter((e) => e.gone > 15); if (wide.length) say(wide.filter((e) => e.old < e.us).length >= wide.length * 0.7, `${wide.length} shots after we had left: ${wide.map((e) => `${f1(e.old)} degrees off where we were, ${f1(e.us)} off us`).join('; ')}`); else say(false, `she fired ${shots.length} times in the fog and never after we were well away, so where she aims is not shown`);
  await end(c);
}

if (what === 'tempest') {
  const c = await start([HERO.GALE, HERO.ROOK, HERO.TULLY]), [a, b, w] = c.ps, rail = d.beam - 0.35, hold = d.hold;
  // Our ship lies side-on to it each time, which is what one should not do, and somebody holds the wheel, or Bo would turn her to meet it. He is aboard too.
  for (const [name, pa, pb] of [['one at the rail', [rail, d.deck, 0.6], [0, d.deck, -0.8]], ['nobody at the rail', [0.5, d.deck, 0.4], [-0.1, d.deck, -1]], ['one of us below', [0, d.deck, 0.4], [0, hold.floor, (hold.open.z0 + hold.open.z1) / 2]]]) {
    // Not before the last wave has gone: she cannot call another until then.
    await a.waitForFunction(() => !(window.__dm.net().voyage.swell?.from > 0), null, { timeout: 25_000 });
    await c.send(a, { ...open, at: [sea.x, sea.z, 0], sail: 0, speed: 1, foe: { far: 40, bearing: 1.57, heading: 0 }, place: pa }); await c.send(b, { place: pb, whole: true }); await c.send(w, { place: [0, d.quarterdeck, d.helmZ - 1.25], whole: true }); await c.send(w, { station: STATION.HELM }); await wait(900); await clear(a); await c.look(a, Math.PI / 2, 0); await wait(200); await a.keyboard.press('KeyX', { delay: 60 });
    const wet = new Set(); let rolled = false; for (let k = 0; k < 110; k++) { const s = await state(a); for (const q of s.folk) if (q.frame === FRAME.WATER) wet.add(q.slot); await wait(100); if (!rolled && (await events(a)).some((e) => e.k === 'rolled')) { rolled = true; await wait(250); await c.shot(a, `${line}-tempest-${name.replaceAll(' ', '-')}`); } }
    const ev = await events(a), men = ev.filter((e) => e.k === 'overboard').length, us = ev.some((e) => e.k === 'rolled' && e.ship === 0), her = ev.some((e) => e.k === 'rolled' && e.ship === 1); say(us, `${name}: the wave rolls us side-on${her ? ', and the raider after us' : ''}`); if (her) say(men > 0, `${name}: ${men} of her men go overboard`);
    const washed = [...wet]; if (name === 'one at the rail') say(washed.includes(a.slot) && !washed.includes(b.slot), `${name}: whoever stood there is in the sea and the one amidships is not (overboard: ${washed.join(' ') || 'nobody'}; rail ${a.slot}, amidships ${b.slot})`);
    else if (name === 'nobody at the rail') say(washed.length === 1, `${name}: it takes just the one nearest to it (overboard: ${washed.join(' ') || 'nobody'})`); else say(!washed.includes(b.slot), `${name}: the one below stays aboard (overboard: ${washed.join(' ') || 'nobody'}; below ${b.slot})`);
  }
  await end(c);
}

if (what === 'harrow') {
  const c = await start([HERO.MARLOW]), p = c.ps[0];
  const nudge = () => p.evaluate(() => { const c = window.__dm.controls, was = c.yaw; Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: () => document.body }); window.dispatchEvent(new MouseEvent('mousemove', { movementX: 120, movementY: 0, bubbles: true })); delete document.pointerLockElement; return c.yaw - was; });
  for (const calm of [false, true]) {
    await p.emulateMedia({ reducedMotion: calm ? 'reduce' : 'no-preference' }); const name = calm ? 'less motion asked for' : 'as it comes';
    await c.send(p, { ...open, at: [sea.x, sea.z, 0], foe: { far: 45, bearing: 1.57, heading: 0 } }); await wait(900); await c.send(p, { aboard: [0.3, -1.2], ult: 100 }); await wait(800); const sober = await nudge(); await c.look(p, 0, -0.1); await p.keyboard.press('KeyX', { delay: 60 });
    const alive = setInterval(() => c.send(p, { whole: true }).catch(() => {}), 200); const [ok, s] = await until(p, (o) => o.daze > 60, 9000); say(ok, `${name}: aboard her when ${called(HERO.MARLOW)}'s whale strikes, my head rings (${s.daze} of ${DAZE.steps} steps), health ${s.hp}`); await wait(250); const g = (await state(p)).ghosts, drunk = await nudge(); await c.shot(p, `${line}-harrow-${calm ? 'calm' : 'dizzy'}`);
    say(calm ? !g.length : g.some((o) => o > 0.05), `${name}: ${g.length ? `the second picture lies over the first at ${g[0]}` : 'no second picture'}`); say(sober !== 0 && Math.abs(drunk - sober) < Math.abs(sober) * 0.02, `${name}: the mouse turns the head as far as before (${drunk.toFixed(4)} and ${sober.toFixed(4)})`);
    const [over] = await until(p, (o) => o.daze === 0, 8000); clearInterval(alive); say(over && !(await state(p)).ghosts.length, `${name}: it passes off, and the picture with it`); await wait(2500);
  }
  await end(c);
}
console.log(bad ? `${bad} faults` : 'Nothing wrong but what the pictures show.'); process.exit(bad ? 1 : 0);
