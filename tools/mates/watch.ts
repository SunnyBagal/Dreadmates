// What the mates do, second by second: `node tools/mates/watch.ts [seed] [seconds]`. A raid with an idle owner.
import { rng } from '@dreadmates/shared';
import { TestRoom } from '../../tests/unit/room.ts';
const seed = Number(process.argv[2] ?? 1), limit = Number(process.argv[3] ?? 60);
Math.random = rng(seed * 13 + 1);
const r = new TestRoom({ seed, mates: 1 }), room = r.room;
r.join('a');
r.cheat('a', { at: [0, 0, seed], anchor: 0, sail: 1, speed: 6, foe: { far: 190, bearing: (seed % 5 - 2) * 0.7, heading: Math.PI } });
let was = '', last = 0, shots = 0;
for (let i = 0; i < limit * 60; i++) {
  r.step();
  const s = room.sim, f = room.battle.foe, b = room.brains;
  while (last < r.sent.length) { const o = r.sent[last++]; if (o.type === 'fire' && !o.m.ship) shots++; if (o.type === 'say') console.log('        says', o.m.text); if (o.type === 'news') console.log('        news', o.m.id); }
  const now = b.minds.map((m: any) => `${m.p.name} ${m.job?.name ?? '-'} ${m.at} @${m.p.station}`).join(' | ');
  if (now === was) continue;
  was = now;
  const to = Math.atan2(f.x - s.x, f.z - s.z) - s.heading;
  console.log((i / 60).toFixed(1).padStart(6), now.padEnd(30), `far ${Math.hypot(f.x - s.x, f.z - s.z).toFixed(0)} off ${(((to % 6.283) + 6.283) % 6.283 * 57.3).toFixed(0)} turn ${s.turn.toFixed(2)} flood ${s.flood.toFixed(2)} holes ${b.holes} foe ${f.flood.toFixed(2)} shots ${shots} hp ${room.state.hp[4]}`);
}
process.exit(0);
