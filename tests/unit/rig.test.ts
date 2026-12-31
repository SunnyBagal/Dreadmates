import { expect, it } from 'vitest';
import { RAIDER, SHIPS, overSprit, spritTop } from '../../shared/src/index.ts';
import { rigOf, type Cut } from '../../client/src/scene/rigs.ts';
import { filled, flat } from '../../client/src/scene/sails.ts';

/** Every spot of a sail, full of wind. */
function* cloth(c: Cut): Generator<[number, number, number]> {
  for (let i = 0; i <= 20; i++) for (let j = 0; j <= 20; j++) { const p = flat(c, i / 20, j / 20), b = filled(c, i / 20, j / 20); yield [p[0] + b[0], p[1] + b[1], p[2] + b[2]]; }
}

it.each([...SHIPS, RAIDER].map((d) => [d.name, d] as const))('the %s carries more sail and still leaves the helmsman and the lookout their view', (_name, d) => {
  const { sails } = rigOf(d), M = d.mast, eye = d.quarterdeck + 1.7, helm = d.helmZ - 1.25, foot = d.sail.yard - 0.1 - d.sail.drop;
  expect(sails.length).toBeGreaterThan(3);
  // The mainsail hangs no lower than the one it replaced.
  expect(Math.min(...[...cloth(sails[0])].map((p) => p[1]))).toBeGreaterThanOrEqual(foot - 0.01);
  const low = [(foot - eye) / (M.z - helm), ...(d.fore ? [(d.fore.yard - 0.1 - d.fore.drop - eye) / (d.fore.z - helm)] : [])], lowest = Math.min(...low);
  for (const c of sails) for (const [x, y, z] of cloth(c)) {
    // Square sails above and beyond hang no lower in the helmsman's eye than the yards in `ShipDef` always have.
    if (!c.lee && c.foot[0][2] > helm) expect((y - eye) / (z - helm)).toBeGreaterThan(lowest - 0.03);
    // Nothing hangs where the lookout stands, up to the top of a hat. The yards swing right round, so ask by distance from the mast.
    if (Math.hypot(x, z - M.z) < d.nest.r) expect(y < d.nest.y || y > d.nest.y + 1.9, `${x.toFixed(1)} ${y.toFixed(1)} ${z.toFixed(1)}`).toBe(true);
    // Nor in the face of whoever walks out on the bowsprit.
    if (c.lee && overSprit(d, 0, z)) expect(y).toBeGreaterThan(spritTop(d, z) + 1.9);
    // Nor at head height over the decks.
    if (z < d.bow - 1) expect(y).toBeGreaterThan((z < d.quarterZ ? d.quarterdeck : d.deck) + 1.9);
  }
});
