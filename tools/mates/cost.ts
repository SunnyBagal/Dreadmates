// What the mates' heads cost: `node tools/mates/cost.ts [seconds]`. Milliseconds a step for a full crew of Bo and three heroes, in a raid, on a dig and in the lair.
import { DT, HOARD_AT, LAIR, ORDER, TREASURE, berthOf, digSite, rng } from '@dreadmates/shared';
import { TestRoom } from '../../tests/unit/room.ts';
const seconds = Number(process.argv[2] ?? 40);
for (const scene of ['raid', 'dig', 'lair']) {
  // The same voyage three times over: the least each step took leaves out whatever else the machine was doing.
  let least: number[] = [];
  for (let go = 0; go < 3; go++) {
  Math.random = rng(7);
  const r = new TestRoom({ seed: 3, mates: 1 }), room = r.room, a = r.join('a', { hero: 3, team: [1, 2, 4] }), b = room.brains, d = room.ship;
  if (scene === 'raid') r.cheat('a', { at: [0, 0, 0.4], anchor: 0, sail: 1, speed: 6, foe: { far: 120, bearing: 1, heading: 3 } });
  else { const isle = scene === 'dig' ? TREASURE : LAIR, o = berthOf(isle, d.beam), s = scene === 'dig' ? digSite(room.state.site) : { x: HOARD_AT.x - 12, z: HOARD_AT.z }; r.cheat('a', { at: [o.x, o.z, 0], anchor: 1, sail: 0, speed: 0, land: [s.x + 2, s.z] }); r.step(); b.order(a, scene === 'dig' ? ORDER.LOOT : ORDER.FIGHT, -1); }
  let spent = 0; const each: number[] = [], begin = b.begin.bind(b), hands = b.hands.bind(b), timed = (f: (...x: any[]) => unknown) => (...x: any[]) => { const t = performance.now(), v = f(...x); spent += performance.now() - t; return v; };
  b.begin = timed(begin); b.hands = timed(hands);
  for (let i = 0; i < seconds / DT; i++) { spent = 0; r.step(); each.push(spent); }
  least = go ? least.map((x, i) => Math.min(x, each[i])) : each;
  }
  const late = least.slice(300).sort((x, y) => x - y), q = (k: number): string => late[Math.floor(late.length * k)].toFixed(3);
  console.log(scene.padEnd(5), 'mean', (late.reduce((n, x) => n + x, 0) / late.length).toFixed(3), 'p50', q(0.5), 'p95', q(0.95), 'p99', q(0.99), 'worst', late.at(-1)!.toFixed(3), 'ms a step');
}
process.exit(0);
