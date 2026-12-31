// Names in the great fog, for the eye: a friend close by and one at the other end of the ship, and a raider near and far, before the fog and in it.
//   PORT=3106 CLIENT=5706 OUT=<folder> tools/turn.sh share tools/with.sh node tools/proofs/fognames.mjs
import { HERO, LINEUP } from '../../shared/src/index.ts';
import { crew, wait } from '../crewplay.mjs';
const d = LINEUP.find((s) => s.level === 2), c = await crew([HERO.SMOKE, HERO.ROOK, HERO.JUNO], { line: 'far', query: '&ship=2', width: 1120, height: 630 }), [a, b, e] = c.ps;
const names = () => a.evaluate(() => { const n = window.__dm.net(); return [0, 1, 2, 3].map((i) => n.voyage.hp[i]); });
for (const far of [20, 45]) {
  await c.send(a, { at: [-120, 480, 0], anchor: 1, sail: 0, speed: 0, whole: true, holdFire: true, foe: { far, bearing: 1.57, heading: 0 }, place: [0, d.deck, -1], ult: 100 }); await c.send(b, { place: [0.8, d.deck, 1.8] }); await c.send(e, { place: [0, d.deck, 7] }); await wait(1500);
  for (const [k, yaw] of [['friends', 0], ['raider', 1.57]]) { await c.look(a, yaw, 0); await wait(400); await c.shot(a, `fognames-${far}-${k}-clear`); }
  await a.keyboard.press('KeyX', { delay: 60 }); await wait(3800);
  for (const [k, yaw] of [['friends', 0], ['raider', 1.57]]) { await c.look(a, yaw, 0); await wait(400); await c.shot(a, `fognames-${far}-${k}-fog`); }
  console.log(`     raider at ${far} m; works ${JSON.stringify(await c.works(a))}; health ${await names()}`); await wait(15_000);
}
console.log(c.faults.length ? `NO   faults: ${c.faults.join(' | ')}` : 'yes  no complaint from the pages'); await c.done(); process.exit(0);
