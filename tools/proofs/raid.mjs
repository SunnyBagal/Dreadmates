// T with real keys: once, twice, three and four times on a raider in open water, with a Q that must reach her at the second; T on what floats and on what lies ashore; "Carry and follow" from the ring; and the names over the raiders' heads.
//   PORT=3106 CLIENT=5706 OUT=<folder> tools/turn.sh share tools/with.sh node tools/proofs/raid.mjs near|bring [good|far]
import { FRAME, HERO, ISLANDS, LINEUP, LOOT, NIGH, NIGH_SAYS, ORDER, RAIDER, ROCKS, STATION, TRADER, WORK } from '../../shared/src/index.ts';
import { crew, wait } from '../crewplay.mjs';
const what = process.argv[2] ?? 'near', line = process.argv[3] ?? 'good', d = LINEUP.find((s) => s.level === 4); let bad = 0;
const say = (ok, t) => { if (!ok) bad++; console.log(`${ok ? 'yes' : 'NO '}  ${line} ${what}: ${t}`); return ok; }, f1 = (n) => (n ?? NaN).toFixed(1);
// The widest water there is.
let sea = { x: 0, z: 0, clear: 0 }; for (let x = -600; x <= 600; x += 25) for (let z = -600; z <= 600; z += 25) { const clear = Math.min(...ROCKS.map((r) => Math.hypot(r.x - x, r.z - z) - r.r), ...ISLANDS.map((i) => Math.hypot(i.x - x, i.z - z) - i.r)); if (clear > sea.clear) sea = { x, z, clear }; }
const state = (p) => p.evaluate(() => { const D = window.__dm, n = D.net(), v = n.voyage, f = v.foes[0], s = v.ship, me = D.self(), marked = document.getElementById('hud').innerText; return { t: v.t, mark: v.mark, nigh: v.nigh, said: v.called, far: f.ship ? Math.hypot(f.ship.x - s.x, f.ship.z - s.z) : 999, is: f.is, foe: f.ship && { x: f.ship.x, z: f.ship.z, heading: f.ship.heading, speed: f.ship.speed }, men: f.men, frame: me.frame, station: me.station, loot: [...v.loot].map((l, i) => ({ i, kind: l.kind, by: l.by, frame: l.frame })).filter((l) => l.kind), text: marked.replace(/\s+/g, ' ') }; });
const until = async (p, so, ms) => { const end = Date.now() + ms; let s = await state(p); while (!so(s) && Date.now() < end) { await wait(200); s = await state(p); } return [so(s), s]; };

if (what === 'near') {
  console.log(`     in open water ${f1(sea.clear)} m from any rock`);
  for (const [name, hero] of [['Rook', HERO.ROOK], ['Marlow', HERO.MARLOW], ['Gale', HERO.GALE]]) {
    const c = await crew([hero], { line, mates: 1, query: '&ship=4', width: 1120, height: 630 }), p = c.ps[0];
    await p.evaluate(() => { window.able = []; const n = window.__dm.net(), f = n.onBattle; n.onBattle = (type, m) => { if (type === 'able' || type === 'hook') window.able.push(type === 'able' ? `${m.k} ${m.on ?? ''}`.trim() : type); return f(type, m); }; });
    await c.send(p, { at: [sea.x, sea.z, 0], anchor: 0, speed: 5, sail: 1, holdFire: true, foe: { far: 130, bearing: 1.2, heading: 0 }, place: [0.8, d.deck, 0] }); await wait(1800);
    const tap = async () => { await c.track(p, [0, 4, 0], 350); await p.keyboard.press('KeyT', { delay: 60 }); await wait(line === 'far' ? 700 : 400); return state(p); };
    for (const n of [NIGH.GUNS, NIGH.BESIDE, NIGH.RAIL, NIGH.GUNS]) {
      let s = await tap(); say(s.mark && s.nigh === n && s.text.includes(NIGH_SAYS[n]), `${name}: T gives "${NIGH_SAYS[s.nigh]}", and the screen says so${s.text.includes(NIGH_SAYS[n]) ? '' : ` (not: mark ${s.mark}, ${f1(s.far)} m off, frame ${s.frame}, screen: ${s.text})`}`); if (!s.text.includes(NIGH_SAYS[n])) await c.shot(p, `${line}-${name}-unsaid-${n}`);
      if (n === NIGH.GUNS && name !== 'Rook') continue;
      const reach = n === NIGH.GUNS ? 75 : n === NIGH.BESIDE ? 24 : 13; let ok; [ok, s] = await until(p, (o) => o.far < reach || o.station === STATION.ROPE, 55_000);
      if (n !== NIGH.GUNS) say(ok, `${name}: "${NIGH_SAYS[n]}" brings the middles of the two ships to ${f1(s.far)} m`); else { await wait(8000); s = await state(p); console.log(`     ${name}: at "${NIGH_SAYS[n]}" ${f1(s.far)} m`); }
      await c.shot(p, `${line}-${name}-T-${NIGH_SAYS[n].replaceAll(' ', '-')}`);
      if (n === NIGH.BESIDE) {
        // The far rail of her for nobody: her mast, her side and her men are what one would aim at.
        const was = await state(p); await p.evaluate(() => { window.able.length = 0; }); await c.track(p, name === 'Rook' ? [0, 9, 0] : [0, RAIDER.deck + 1, 0], 500); await p.keyboard.press('KeyQ', { delay: 80 }); await wait(name === 'Gale' ? 2500 : 1500); const now = await state(p), sent = await p.evaluate(() => window.able);
        const windy = (await c.works(p)).some(([k]) => k === WORK.WIND), reached = name === 'Gale' ? windy : name === 'Rook' ? now.station === STATION.ROPE || now.frame !== FRAME.SHIP : sent.some((k) => /^bit (hull|wood|flesh)/.test(k)) || was.foe.speed - now.foe.speed > 1;
        say(reached, `${name}: Q from ${f1(was.far)} m reaches her (station ${was.station} to ${now.station}, frame ${was.frame} to ${now.frame}, her way ${f1(was.foe.speed)} to ${f1(now.foe.speed)}, word: ${[...new Set(sent)].join(' ')})`); await c.shot(p, `${line}-${name}-Q`);
        await c.send(p, { place: [0.8, d.deck, 0], whole: true }); await wait(600);
      }
      if (n === NIGH.RAIL && name === 'Rook') { const eye = await p.evaluate(() => { const f = window.__dm.net().voyage.foes[0]; return f.called; }); await c.track(p, [0, RAIDER.deck + 1.6, 0], 500); await c.shot(p, `${line}-names`); say(!!eye?.trim(), `the raiders have names: ${eye}`);
        // One ball in their captain, for the bar under his name.
        await p.keyboard.press('Digit4'); await c.send(p, { loaded: true }); await p.evaluate(() => { const D = window.__dm, n = D.net(); D.sway(0); window.tracking = setInterval(() => { const g = D.fight().foes[0].crew[0].group.matrixWorld.elements, f = D.memory[n.slot].feet, dx = g[12] - f.x, dy = g[13] + 1.05 - f.y - 1.54, dz = g[14] - f.z; D.controls.yaw = Math.atan2(dx, dz) - D.pose.heading; D.controls.pitch = Math.atan2(dy, Math.hypot(dx, dz)); }, 4); }); await wait(900);
        await p.mouse.down(); await p.mouse.up(); await wait(900); const hp = await p.evaluate(() => { clearInterval(window.tracking); return window.__dm.net().voyage.foes[0].fencers?.[0]?.hp; }); await c.shot(p, `${line}-names-hurt`); say(hp > 0 && hp < 100, `a ball in their captain leaves him ${hp} of 100, for the bar under his name`); await p.keyboard.press('Digit1'); }
      await c.send(p, { whole: true });
    }
    say(!c.faults.length, `${name}: no complaint from the page ${c.faults.join(' | ')}`); await c.done();
  }
} else {
  const c = await crew([HERO.ROOK], { line, mates: 1, query: '&ship=4', width: 1120, height: 630 }), p = c.ps[0];
  await p.evaluate(() => window.__dm.net().hire([2, 4])); await wait(1000);
  // Something afloat, 12 m off, from the deck of a ship that lies still.
  await c.send(p, { at: [sea.x, sea.z, 0], anchor: 1, speed: 0, sail: 0, place: [1.2, d.deck, 0] }); await wait(500);
  await c.send(p, { afloat: [LOOT.SPICE, sea.x + 12, sea.z] }); await wait(350); await p.evaluate((k) => { const D = window.__dm, n = D.net(); window.tracking = setInterval(() => { const l = [...n.voyage.loot].find((o) => o.kind === k); if (!l) return; const e = D.camera.position, dx = l.x - e.x, dz = l.z - e.z; D.controls.yaw = Math.atan2(dx, dz) - D.pose.heading; D.controls.pitch = Math.atan2(D.sea.height(l.x, l.z) + 0.1 - e.y, Math.hypot(dx, dz)); }, 8); }, LOOT.SPICE); await wait(500); let s = await state(p); await c.shot(p, `${line}-point-afloat`);
  say(/brought aboard|gathered/.test(s.text), `looking at what floats, the screen offers "${s.text.match(/T\s*(Have [^.]*?(aboard|gathered))/)?.[1]}"`); const had = s.loot.find((l) => l.kind === LOOT.SPICE)?.i; await p.keyboard.press('KeyT', { delay: 60 }); await p.evaluate(() => clearInterval(window.tracking));
  let [ok] = await until(p, (o) => o.loot.some((l) => l.kind === LOOT.SPICE && l.frame === FRAME.SHIP && !l.by), 90_000); say(had !== undefined && ok, 'T: a mate brings it aboard and sets it down');
  // Something ashore, from the ground beside it.
  const q = TRADER.quay, side = TRADER.side; await c.send(p, { at: [q.x + side * (d.beam + q.gap), q.z, 0], anchor: 1, speed: 0, sail: 0 }); await wait(500); await c.send(p, { land: [q.x - side * 16, q.z - 1], hands: LOOT.SILVER }); await wait(800); await c.look(p, side > 0 ? Math.PI / 2 : -Math.PI / 2, -0.6); await p.keyboard.press('KeyF'); await wait(700);
  const lies = await p.evaluate((k) => { const l = [...window.__dm.net().voyage.loot].map((o, i) => ({ i, kind: o.kind, by: o.by, x: o.x, y: o.y, z: o.z })).find((o) => o.kind === k && !o.by); return l; }, LOOT.SILVER);
  if (say(!!lies, 'silver lies ashore')) { const gold = await p.evaluate(() => window.__dm.net().voyage.gold); await p.keyboard.down('KeyS'); await wait(900); await p.keyboard.up('KeyS'); await c.track(p, [lies.x, lies.y + 0.35, lies.z], 500, 'world'); s = await state(p); await c.shot(p, `${line}-point-ashore`); await p.keyboard.press('KeyT', { delay: 60 });
    [ok] = await until(p, (o) => o.loot.some((l) => l.i === lies.i && l.kind === LOOT.SILVER && l.frame === FRAME.SHIP) || !o.loot.some((l) => l.i === lies.i && l.kind === LOOT.SILVER), 90_000); const then = await p.evaluate(() => window.__dm.net().voyage.gold); say(ok, `T ashore ("${s.text.match(/T\s*(Have [^.]*?(aboard|gathered))/)?.[1]}"): a mate takes it to the ship${then > gold ? `, or sold it, ${then - gold} gold` : ''}`); }
  // The ring: E held, leaned to "Carry and follow", let go.
  await c.send(p, { land: [q.x - side * 14, q.z] }); await wait(500); await p.keyboard.down('KeyE'); await wait(700); await c.shot(p, `${line}-ring`);
  const spot = await p.evaluate(() => { const e = [...document.querySelectorAll('b')].find((o) => o.textContent === 'Carry and follow'), r = e?.getBoundingClientRect(); return r && { x: r.x + r.width / 2 - innerWidth / 2, y: r.y + r.height / 2 - innerHeight / 2 }; });
  if (say(!!spot, 'the ring offers "Carry and follow"')) { const k = 160 / Math.hypot(spot.x, spot.y); await p.evaluate(([x, y]) => { for (let i = 0; i < 8; i++) window.dispatchEvent(Object.assign(new MouseEvent('mousemove', { movementX: x / 8, movementY: y / 8, bubbles: true }))); }, [spot.x * k, spot.y * k]); await wait(250); await c.shot(p, `${line}-ring-leaned`); await p.keyboard.up('KeyE'); await wait(6000);
    await c.send(p, { hands: LOOT.RUM }); await wait(600); await p.keyboard.press('KeyF'); [ok] = await until(p, (o) => o.loot.some((l) => l.kind === LOOT.RUM && l.by && l.by !== p.slot + 1), 30_000); say(ok, 'after it, a mate lifts what I put down by my feet'); await c.shot(p, `${line}-carried-along`);
    // I go aboard, and whoever carries it comes after me and sets it down there.
    await c.send(p, { place: [0.8, d.deck, 0] }); [ok] = await until(p, (o) => o.loot.some((l) => l.kind === LOOT.RUM && l.frame === FRAME.SHIP && !l.by), 60_000); say(ok, 'when I am aboard, he brings it aboard and sets it down'); await c.shot(p, `${line}-carried-aboard`);
    // The same word given on deck, and then I go ashore.
    await p.evaluate((o) => window.__dm.net().tell(o), ORDER.FREE); await wait(1500); await p.keyboard.down('KeyE'); await wait(700); await p.evaluate(([x, y]) => { for (let i = 0; i < 8; i++) window.dispatchEvent(Object.assign(new MouseEvent('mousemove', { movementX: x / 8, movementY: y / 8, bubbles: true }))); }, [spot.x * k, spot.y * k]); await wait(250); await c.shot(p, `${line}-ring-aboard`); await p.keyboard.up('KeyE'); await wait(1500);
    await c.send(p, { land: [q.x - side * 14, q.z + 2] }); await wait(1500); await c.send(p, { hands: LOOT.SPICE }); await wait(600); await p.keyboard.press('KeyF'); [ok] = await until(p, (o) => o.loot.some((l) => l.kind === LOOT.SPICE && l.by && l.by !== p.slot + 1), 45_000); say(ok, 'said on deck: they follow me ashore, and one lifts what I put down'); }
  say(!c.faults.length, `no complaint from the page ${c.faults.join(' | ')}`); await c.done();
}
console.log(bad ? `${bad} faults` : 'Nothing wrong but what the pictures show.'); process.exit(bad ? 1 : 0);
