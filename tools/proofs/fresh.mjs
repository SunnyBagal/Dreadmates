// Wish 21: every voyage begins elsewhere and every island holds something else, and the page is not told before one of us has been there. Then what each sells for, by F at the stall.
//   PORT=3106 CLIENT=5706 OUT=<folder> tools/turn.sh share tools/with.sh node tools/proofs/fresh.mjs [voyages]
import { COUNTER_AT, HERO, HOME, ISLANDS, LAIR, LOOT, RICHES, TRADER, TREASURE, richLeft, richOf, worth } from '../../shared/src/index.ts';
import { crew } from '../crewplay.mjs';
let bad = 0; const say = (ok, t) => { if (!ok) bad++; console.log(`${ok ? 'yes' : 'NO '}  ${t}`); return ok; }, seen = [];
const RICH = new Set(RICHES.map((r) => r.kind)), n = Number(process.argv[2] ?? 4);
for (let v = 0; v < n; v++) {
  const c = await crew([HERO.GALE], { line: 'good', seed: '', query: '&drawn=1' }), p = c.ps[0], rest = (ms) => p.waitForTimeout(ms);
  const look = () => p.evaluate(() => { const o = window.__dm.net().voyage; return { x: o.ship.x, z: o.ship.z, riches: [...o.riches], site: o.site, loot: [...o.loot].filter((l) => l.kind).map((l) => ({ kind: l.kind, x: l.x, z: l.z, deep: l.deep })) }; });
  await rest(1200); let s = await look(); await c.shot(p, `voyage-${v + 1}-start`);
  const told = s.riches.some(Boolean) || s.loot.some((l) => RICH.has(l.kind)), far = Math.hypot(s.x - LAIR.x, s.z - LAIR.z), near = ISLANDS.map((i) => [i.name, Math.hypot(s.x - i.x, s.z - i.z)]).sort((a, b) => a[1] - b[1])[0];
  say(!told, `voyage ${v + 1}: begins ${near[0]} ${near[1].toFixed(0)} m off, the black island ${far.toFixed(0)} m; the page knows of no riches yet`);
  const found = [];
  for (const i of [HOME, TREASURE, TRADER]) { await c.send(p, { land: [i.x + i.side * i.r * 0.6, i.z] }); await rest(1600); s = await look(); const o = richOf(s.riches[i.id]); found.push(`${i.name}: ${o ? `${richLeft(s.riches[i.id])} ${o.name}` : 'NOTHING TOLD'}`); if (!o) bad++; }
  console.log(`     ${found.join(', ')}; the chest's place ${s.site}`); seen.push({ start: `${Math.round(s.x)} ${Math.round(s.z)}`, held: found.join(', ') });
  if (v === 0) {
    await p.keyboard.press('KeyM'); await rest(900); await c.shot(p, 'chart'); await p.keyboard.press('KeyM'); await rest(300);
    for (const r of RICHES) {
      await c.send(p, { land: [COUNTER_AT.x, COUNTER_AT.z], hands: r.kind }); await rest(600); await c.look(p, TRADER.side > 0 ? -Math.PI / 2 : Math.PI / 2, 0); await rest(200); const was = await p.evaluate(() => window.__dm.net().voyage.gold), word = await p.locator('#prompt').innerText().catch(() => '');
      await p.keyboard.press('KeyF'); await rest(700); const now = await p.evaluate(() => window.__dm.net().voyage.gold); say(now - was === worth(r.kind, 0), `${r.name}: "${word.replace(/\s+/g, ' ').trim()}", sold for ${now - was}, meant ${worth(r.kind, 0)}`);
    }
    // Let go of in the sea: what floats, what sinks, what spoils.
    for (const r of RICHES) { await c.send(p, { at: [0, 0, 0], anchor: 1, speed: 0, hands: r.kind }); await rest(200); await c.send(p, { swim: true }); await rest(300); const load = () => p.evaluate(() => window.__dm.self().load); const had = await load(); if (r.kind === LOOT.SPICE) { await rest(13_500); say(had === r.kind && !(await load()), `spice carried in the sea for 14 s is ${await load() ? 'STILL GOOD' : 'spoiled'}`); } }
  }
  say(!c.faults.length, `voyage ${v + 1}: no complaint ${c.faults.join(' | ')}`); await c.done();
}
say(new Set(seen.map((s) => s.start)).size > 1, `${new Set(seen.map((s) => s.start)).size} different starts in ${n} voyages`); say(new Set(seen.map((s) => s.held)).size === n, `${new Set(seen.map((s) => s.held)).size} different deals in ${n} voyages`);
process.exit(bad ? 1 : 0);
