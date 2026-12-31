// Wish 14: mates told to loot stow what floats in rows below, from the middle, off the stairs and in nobody's way; and what I drop on one spot lies side by side.
//   PORT=3106 CLIENT=5706 OUT=<folder> tools/turn.sh share tools/with.sh node tools/proofs/hold.mjs [ship levels]
import { FRAME, HERO, LINEUP, LOOT, ORDER, RING, TREASURE } from '../../shared/src/index.ts';
import { girth } from '../../server/src/stowage.ts';
import { crew } from '../crewplay.mjs';
let bad = 0; const say = (ok, t) => { if (!ok) bad++; console.log(`${ok ? 'yes' : 'NO '}  ${t}`); };
for (const level of (process.argv[2] ?? '3,4').split(',').map(Number)) {
  const d = LINEUP.find((s) => s.level === level), c = await crew([HERO.GALE], { line: 'far', mates: 1, query: `&ship=${level}`, width: 1120, height: 630, dpr: 0.75 }), p = c.ps[0], rest = (ms) => p.waitForTimeout(ms);
  const lying = (frame) => p.evaluate((f) => [...window.__dm.net().voyage.loot].filter((l) => l.kind && !l.by && l.frame === f && !l.deep).map((l) => ({ kind: l.kind, x: l.x, y: l.y, z: l.z })), frame);
  const least = (all) => { let n = Infinity; for (const a of all) for (const b of all) if (a !== b && Math.abs(a.y - b.y) < 0.8) n = Math.min(n, Math.hypot(a.x - b.x, a.z - b.z) / ((girth(a.kind) + girth(b.kind)) / 2)); return n; };
  await p.evaluate(() => window.__dm.net().hire([1, 2, 3])); await rest(800);
  await c.send(p, { at: [0, 0, 0], anchor: 1, sail: 0, speed: 0, storm: 0.2 }); await rest(500);
  const n = level === 3 ? 14 : 9; for (let i = 0; i < n; i++) await c.send(p, { afloat: [LOOT.BARREL, Math.cos(i * 2.4) * (d.beam + 3), Math.sin(i * 2.4) * d.bow * 0.8] });
  // E held, the mouse leant to "Loot", E let go.
  const g = RING.findIndex((o) => o.id === ORDER.LOOT) / RING.length * Math.PI * 2; await p.keyboard.down('KeyE'); await rest(500); await p.mouse.move(500, 300); await p.mouse.move(500 + Math.sin(g) * 110, 300 - Math.cos(g) * 110); await rest(200);
  const leant = await p.locator('#orders .on b').first().textContent().catch(() => ''); await c.shot(p, `${d.name}-1-ring`); await p.keyboard.up('KeyE');
  const from = Date.now(); let all = [], close = Infinity; while (Date.now() - from < 100_000 && all.length < n) { await rest(500); all = await lying(FRAME.SHIP); close = Math.min(close, least(all)); }
  const o = d.hold.open, below = all.filter((l) => l.y < d.deck - 0.5), steps = all.filter((l) => l.y < d.deck - 0.5 && Math.abs(l.x) < o.x + 0.2 && l.z > o.z0 - 0.3 && l.z < o.z1 + 0.3);
  const before = all.filter((l) => d.cannons.some((k) => k.kind !== 'mortar' && Math.abs(k.y - l.y) < 0.8 && Math.abs(k.z - l.z) < 0.7 && l.x * k.side > 0.3));
  say(all.length === n, `${d.name}: "${leant}" ordered, ${all.length} of ${n} barrels aboard in ${((Date.now() - from) / 1000).toFixed(0)} s, ${below.length} of them below`);
  say(close >= 0.98, `${d.name}: the nearest two ever lay at ${close.toFixed(2)} of the room they need`); say(!steps.length, `${d.name}: ${steps.length} on the stairs`); say(!before.length, `${d.name}: ${before.length} before a gun`);
  console.log(`     the hold runs from ${d.hold.z0} to ${d.hold.z1}, the stairs from ${o.z0.toFixed(1)}; barrels at z ${below.map((l) => l.z.toFixed(1)).sort((a, b) => a - b).join(' ')}`);
  await c.send(p, { place: [0, d.hold.floor, o.z0 - 0.7] }); await rest(700); for (const [name, yaw] of [['aft', Math.PI], ['forward', 0]]) { await c.look(p, yaw, -0.3); await rest(300); await c.shot(p, `${d.name}-2-hold-${name}`); }
  // Six different things, let go of on one spot.
  const spot = async (where, frame, put, want) => {
    const had = await lying(frame); for (const kind of [LOOT.BARREL, LOOT.COFFER, LOOT.PLANKS, LOOT.RUM, LOOT.SILVER, LOOT.RELIC]) { await put(); await c.send(p, { hands: kind }); await rest(450); await c.look(p, 0, -0.4); await rest(100); await p.keyboard.press('KeyF'); await rest(500); }
    const now = await lying(frame); say(now.length - had.length === want && least(now) >= 0.98, `${d.name}: ${now.length - had.length} of six dropped on one spot ${where} lie there${want === 5 ? ' (planks go to the ship\'s stores)' : ''}, nearest ${least(now).toFixed(2)}`); await c.shot(p, `${d.name}-3-${where.replaceAll(' ', '-')}`);
  };
  await spot('on deck', FRAME.SHIP, () => c.send(p, { place: [0.3, d.deck, 0.6] }), 5);
  await spot('ashore', FRAME.LAND, () => c.send(p, { land: [TREASURE.x + 14, TREASURE.z + 1] }), 6);
  say(!c.faults.length, `${d.name}: no complaint ${c.faults.join(' | ')}`); await c.done();
}
process.exit(bad ? 1 : 0);
