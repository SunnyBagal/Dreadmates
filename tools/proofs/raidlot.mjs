// How raids end for a crew, one line of JSON each, for tools/voyages.mjs to draw from: the raids are tests/unit/crews.ts's, fought in the game's own room, with nothing about their end supposed.
//   tools/turn.sh unit node tools/proofs/raidlot.mjs <first|next|pair> <people: 1 to 4> <first seed> <how many> >> <file>
import { rng } from '../../shared/src/index.ts';
import { TestRoom } from '../../tests/unit/room.ts';
import { fight } from '../../tests/unit/crews.ts';
const [kind = 'next', people = '1', from = '1', many = '10'] = process.argv.slice(2), n = Number(people);
let room; const step = TestRoom.prototype.step; TestRoom.prototype.step = function (...a) { room = this; return step.apply(this, a); };
for (let seed = Number(from); seed < Number(from) + Number(many); seed++) {
  // Whoever they like to play, no hero twice.
  const deal = rng(seed + 4242), all = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], heroes = Array.from({ length: n }, () => all.splice(Math.floor(deal() * all.length), 1)[0]), t = Date.now();
  // Longer than the 340 s after which every raid is over.
  const o = fight(heroes, seed, 0, 420, { raid: kind, aims: true }), r = room.room, told = (id) => room.sent.some((m) => m.type === 'news' && String(m.m?.id ?? m.m).startsWith(id));
  const end = r.sim.flood >= 1 ? 'our ship lost' : told('foe-robs') ? 'robbed' : o.won ? (r.battle.foes.some((f) => f.is === 3) ? 'taken' : 'sunk') : o.why || 'time';
  console.log(JSON.stringify({ kind, people: n, seed, heroes, end, seconds: Math.round(o.seconds), hull: +r.state.hull.toFixed(3), planks: r.state.planks, food: r.state.food, sank: r.battle.foes.filter((f) => f.is === 2).length, took: r.battle.foes.filter((f) => f.is === 3).length, ms: Date.now() - t }));
}
process.exit(0);
