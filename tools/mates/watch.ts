// What the mates do, second by second: `[TEAM=1,2] node tools/mates/watch.ts [scene] [seed] [seconds] [every]`. The owner does nothing.
// Scenes: raid, overboard, holed, adrift (overboard in a storm), dig, lair, trip. `every` also prints where they are, every so many seconds.
import { FRAME, HOARD_AT, ORDER, TREASURE, berthOf, digSite, rng, LAIR } from '@dreadmates/shared';
import { TestRoom } from '../../tests/unit/room.ts';
const scene = process.argv[2] ?? 'raid', seed = Number(process.argv[3] ?? 1), limit = Number(process.argv[4] ?? 60), every = Number(process.argv[5] ?? 0);
Math.random = rng(seed * 13 + 1);
const r = new TestRoom({ seed, mates: 1, storm: scene === 'adrift' ? 1 : 0 }), room = r.room, d = room.ship, a = r.join('a', { hero: 3, team: (process.env.TEAM ?? '').split(',').filter(Boolean).map(Number) });
const sail = { at: [0, 0, seed], anchor: 0, sail: 1, speed: 6 }, tell = (o: number) => { r.step(); room.brains.order(a, o, -1); };
if (scene === 'raid') r.cheat('a', { ...sail, foe: { far: 190, bearing: (seed % 5 - 2) * 0.7, heading: Math.PI } });
if (scene === 'overboard' || scene === 'adrift') { r.cheat('a', sail); r.cheat('a', { swim: 1 }); }
if (scene === 'holed') r.cheat('a', { ...sail, breach: 4, flood: 0.3 });
if (scene === 'dig') { const b = berthOf(TREASURE, d.beam); r.cheat('a', { at: [b.x, b.z, b.heading], anchor: 1, sail: 0, speed: 0 }); const s = digSite(room.state.site); r.cheat('a', { land: [s.x + 3, s.z] }); }
if (scene === 'lair') { const b = berthOf(LAIR, d.beam); r.cheat('a', { at: [b.x, b.z, b.heading], anchor: 1, sail: 0, speed: 0, land: [HOARD_AT.x - 12, HOARD_AT.z] }); tell(ORDER.FIGHT); }
if (scene === 'trip') tell(ORDER.LOOT);
let was = '', last = 0, shots = 0;
for (let i = 0; i < limit * 60; i++) {
  r.step();
  const s = room.sim, f = room.battle.foes[0], b = room.brains, raid = room.state.foes[0].is === 1;
  while (last < r.sent.length) { const o = r.sent[last++]; if (o.type === 'fire' && !o.m.ship) shots++; if (o.type === 'say') console.log('        says', o.m.text); if (o.type === 'news') console.log('        news', o.m.id); if (o.type === 'sold') console.log('        sold', o.m.n ?? o.m.kind, o.m.gold); }
  const now = b.minds.map((m: any) => `${m.p.name || m.p.slot} ${m.job?.name ?? '-'} ${m.at} @${m.p.station}`).join(' | ');
  if (now === was && !(every && i % (every * 60) === 0)) continue;
  was = now;
  const to = Math.atan2(f.x - s.x, f.z - s.z) - s.heading, m = b.minds[0];
  console.log((i / 60).toFixed(1).padStart(6), now.padEnd(30), `hp ${room.state.hp[4]} fr ${m.p.frame / 1000} ${m.p.x.toFixed(1)},${m.p.y.toFixed(1)},${m.p.z.toFixed(1)} load ${m.p.load} lost ${m.body.lost.toFixed(1)} | ship ${s.x.toFixed(0)},${s.z.toFixed(0)} v ${s.speed.toFixed(1)} anchor ${s.anchor.toFixed(1)} flood ${s.flood.toFixed(2)} holes ${b.holes} told ${room.bo.told} errand ${room.bo.errand?.doing ?? '-'}`,
    raid ? `foe ${Math.hypot(f.x - s.x, f.z - s.z).toFixed(0)} off ${Math.round(Math.atan2(Math.sin(to), Math.cos(to)) * 57)} turn ${s.turn.toFixed(2)} ${f.flood.toFixed(2)} shots ${shots}` : `you ${a.frame / 1000} ${Math.hypot((a.frame === FRAME.SHIP ? s.x : a.x) - s.x, (a.frame === FRAME.SHIP ? s.z : a.z) - s.z).toFixed(0)} m off`);
}
process.exit(0);
