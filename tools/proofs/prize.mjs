// A raider has struck: does Bo stay by her until she sinks, so that her cargo can be fetched? In the game's own room, many seeds, with nothing told to anybody but the T presses at the start.
//   tools/turn.sh unit node tools/proofs/prize.mjs [seeds: 8] [ship levels: 2,4]
import { HELM_SAYS, HP, rng } from '../../shared/src/index.ts';
import { FOE } from '../../server/src/foe.ts';
import { TestRoom } from '../../tests/unit/room.ts';
const seeds = Number(process.argv[2] ?? 8), levels = (process.argv[3] ?? '2,4').split(',').map(Number), REACH = 25;
for (const level of levels) for (const presses of [0, 1, 2, 3]) {
  const rows = [];
  for (let seed = 1; seed <= seeds; seed++) {
    const real = Math.random; Math.random = rng(seed * 13 + 1);
    try {
      const r = new TestRoom({ seed, mates: 1, level }), { room } = r, a = r.join('a', { hero: 1, team: [2, 4] }), f = room.battle.foes[0], s = room.sim, far = () => Math.hypot(f.x - s.x, f.z - s.z);
      // Far from any land. Nobody is hurt or holed: there is no good reason to leave her.
      r.cheat('a', { at: [-120, 480, seed], anchor: 0, sail: 1, speed: 6, holdFire: true, foe: { far: 90, bearing: (seed % 5 - 2) * 0.6, heading: seed } }); room.battle.fire = () => false; r.run(1);
      for (let i = 0; i < presses; i++) { room.brains.mark(0); r.run(0.5); }
      r.run(25); r.cheat('a', { fell: true }); for (let i = 0; i < 40 * 60 && f.is === FOE.SAILING; i++) r.step();
      if (f.is !== FOE.TAKEN) { rows.push({ seed, note: `never struck, is ${f.is}` }); continue; }
      const t0 = room.state.t, from = far(), trail = [], said = new Map(); let near = 0, n = 0, least = from;
      while (f.is === FOE.TAKEN && f.flood < 1 && room.state.t - t0 < 200) { room.state.hp[a.slot] = HP.full; if (n % 600 === 0) trail.push(Math.round(far())); r.step(); n++; const d = far(); least = Math.min(least, d); if (d <= REACH) near++; const w = HELM_SAYS[room.state.mate] ?? room.state.mate; said.set(w, (said.get(w) ?? 0) + 1 / 60); }
      rows.push({ seed, from, end: far(), near: near / n, least, trail, floats: n / 60, hull: room.state.hull, water: s.flood, second: room.battle.foes[1].is, says: [...said].map(([w, t]) => `${w} ${t.toFixed(0)} s`).join(', ') });
    } finally { Math.random = real; }
  }
  const good = rows.filter((o) => o.near !== undefined && o.end <= REACH * 1.6).length;
  console.log(`\nship ${level}, T ${presses} times: at the end within 40 m of her ${good} of ${rows.length}`);
  for (const o of rows) console.log(o.note ? `  seed ${o.seed}: ${o.note}` : `  seed ${o.seed}: struck at ${o.from.toFixed(0)} m, sank at ${o.end.toFixed(0)} m after ${o.floats.toFixed(0)} s (within ${REACH} m for ${(o.near * 100).toFixed(0)}%, nearest ${o.least.toFixed(0)}); every 10 s: ${o.trail.join(' ')}; hull ${(o.hull * 100).toFixed(0)}%, water ${(o.water * 100).toFixed(0)}%, second raider ${o.second}; Bo: ${o.says}`);
}
process.exit(0); // The room keeps a clock of its own running, and would hold the turn.
