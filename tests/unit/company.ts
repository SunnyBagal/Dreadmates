import { FRAME, ORDER, TRADER, berthOf, onShip, rng } from '@dreadmates/shared';
import { TestRoom, idle } from './room.ts';

/** Four mates follow somebody from the ship along the pier and about the beach at Penny Cay. How much of that time any two of them stood in one another, and how far behind they were on average. */
export function walkabout(seed = 1, seconds = 45): { tangled: number; far: number; wet: number; end: number } {
  const real = Math.random; Math.random = rng(seed);
  try {
    const r = new TestRoom({ seed, mates: 1 }), { room } = r, st = room.state, a = r.join('a', { hero: 3, team: [1, 2, 4] }), b = berthOf(TRADER, room.ship.beam), inland = Math.sign(TRADER.x - TRADER.quay.x);
    r.cheat('a', { at: [b.x, b.z, 0], anchor: 1, sail: 0, speed: 0, land: [TRADER.quay.x + inland * 2, TRADER.quay.z] });
    r.step(); room.brains.order(a, ORDER.FOLLOW, -1);
    // They come across first.
    for (let i = 0; i < 60 * 14; i++) r.step();
    const bots = [...st.players.values()].filter((p: any) => p.bot) as any[], x0 = a.x, z0 = a.z;
    const way = [[x0 + inland * 11, z0], [x0 + inland * 13, z0 + 9], [x0 + inland * 13, z0 - 9], [x0 + inland * 11, z0], [x0, z0]];
    let at = 0, wait = 0, leg = 0, tangled = 0, pairs = 0, far = 0, wet = 0, n = 0;
    for (; n < seconds * 60; n++) {
      const [x, z] = way[at % way.length], dx = x - a.x, dz = z - a.z, there = Math.hypot(dx, dz) < 0.8;
      // Something solid may stand in the way of so simple a walker.
      if ((leg += 1 / 60) > 7 || (there && (wait += 1 / 60) > 1.5)) { wait = leg = 0; at++; }
      r.step({ a: idle({ mz: there ? 0 : 1, yaw: Math.atan2(dx, dz) }) });
      for (let i = 0; i < bots.length; i++) {
        far += Math.hypot(bots[i].x - a.x, bots[i].z - a.z) / bots.length; if (bots[i].frame === FRAME.WATER) wet++;
        for (let k = 0; k < i; k++) if (bots[i].frame === bots[k].frame && !onShip(bots[i].frame)) { pairs++; if (Math.hypot(bots[i].x - bots[k].x, bots[i].z - bots[k].z) < 0.6) tangled++; }
      }
    }
    return { tangled: tangled / Math.max(1, pairs), far: far / n, wet: wet / n, end: at };
  } finally { Math.random = real; }
}
if (process.argv[1]?.endsWith('company.ts')) { for (const s of [1, 2, 3]) console.log(s, JSON.stringify(walkabout(s))); process.exit(0); }
