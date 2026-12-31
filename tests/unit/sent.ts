// T on a raider, however things stand: does Bo close with her? She is held where she lies, for a raider who comes to us would hide whatever he does. `node tests/unit/sent.ts` prints every case, with how long it took and how far off she got meanwhile.
import { HOME, ORDER, STATION, TRADER, berthOf, rng } from '@dreadmates/shared';
import { TestRoom, idle } from './room.ts';

export interface Case { name: string; seed?: number; far?: number; bearing?: number; /** Which way she heads, against ours. */ heading?: number; cheat?: object; /** What was said before T. */ before?: (r: TestRoom) => void; /** T again, this many seconds after the first. */ again?: number; /** Hands of the person aboard. */ gun?: number; /** Where she lies, instead of so far off. */ lies?: number[]; limit?: number; storm?: number; level?: number }
export interface Sent { /** Seconds until she was within reach of the guns, or -1. */ caught: number; /** The furthest off she got after T. */ most: number; hunt: boolean; said: string[]; doing: number; gave: boolean; /** We sank of it. */ lost: boolean; /** Bo has the wheel at the end. */ steers: boolean }
export function sent(c: Case): Sent {
  const real = Math.random, seed = c.seed ?? 4; Math.random = rng(seed * 13 + 1);
  try {
    const r = new TestRoom({ seed, mates: 1, storm: c.storm ?? 0, level: c.level ?? 1 }), { room } = r, a = r.join('a', { hero: 3 });
    r.cheat('a', { at: [0, 0, 0], anchor: 0, sail: 1, speed: 7, holdFire: true, foe: { far: c.far ?? 250, bearing: c.bearing ?? 0, heading: c.heading ?? 0 }, ...c.cheat });
    if (c.gun === undefined) Object.assign(a, { x: 0, y: room.ship.deck, z: 0, station: STATION.NONE }); else r.cheat('a', { station: STATION.CANNON + c.gun });
        const o: Sent = { caught: -1, most: 0, hunt: false, said: [], doing: 0, gave: false, lost: false, steers: false }, f = room.battle.foes[Math.max(0, room.battle.foes.findIndex((e: any) => e.sailing))], n = r.sent.length;
    if (c.lies) { f.x = c.lies[0]; f.z = c.lies[1]; }
    const lies = { x: f.x, z: f.z, heading: f.heading, speed: 0 }, step = (): void => { for (const e of room.battle.foes) if (e === f) Object.assign(e, lies); else if (e.sailing) e.speed = 0; r.step({ a: idle() }); };
    c.before?.(r); for (let i = 0; i < 120; i++) step();
    const press = () => room.brains.mark(f.id), start = Math.hypot(f.x - room.sim.x, f.z - room.sim.z);
    press();
    for (let i = 1; i <= (c.limit ?? 90) * 60; i++) {
      if (c.again && i === Math.round(c.again * 60)) press();
      step();
      const far = Math.hypot(f.x - room.sim.x, f.z - room.sim.z); o.most = Math.max(o.most, far - start);
      if (!room.bo.hunt && f.sailing) o.gave = true;
      if (room.sim.flood >= 1) { o.lost = true; break; }
      if (far < 80 || !f.sailing) { o.caught = i / 60; break; }
    }
    o.hunt = room.bo.hunt; o.steers = r.player('bo').station === STATION.HELM; o.doing = room.state.mate; o.said = r.sent.slice(n).filter((s) => s.type === 'say').map((s) => s.m.text);
    return o;
  } finally { Math.random = real; }
}
const tell = (order: number, who = -1) => (r: TestRoom): void => r.room.brains.order(r.player('a'), order, who), harbour = berthOf(TRADER, 3), out = (i: { x: number; z: number; r: number }, by: number): number[] => [i.x, i.z - i.r - by, 0];
export const FIT: Case[] = [
  ...[110, 200, 320, 420].flatMap((far) => [0, 1.57, Math.PI, -2.4].map((bearing) => ({ name: `${far} m off, bearing ${bearing.toFixed(1)}`, far, bearing }))),
  { name: 'lying still, sail in', cheat: { sail: 0, speed: 0 } },
  { name: 'told to stop', before: (r) => { r.room.bo.stop(); r.room.brains.sailed('stop'); } },
  { name: 'at anchor', cheat: { sail: 0, speed: 0, anchor: 1 } },
  { name: 'told to sail away from her', bearing: Math.PI, before: (r) => r.room.order(r.player('a'), 0) },
  { name: 'bound for the trader', before: (r) => { r.room.bo.go(TRADER, true); r.room.brains.sailed('sail'); } },
  ...([['follow', ORDER.FOLLOW], ['hold', ORDER.HOLD], ['guns', ORDER.GUNS], ['bail', ORDER.BAIL], ['mend', ORDER.MEND], ['loot', ORDER.LOOT], ['board her', ORDER.FIGHT], ['fetch', ORDER.FETCH]] as const).flatMap(([name, order]) => [140, 250].map((far) => ({ name: `told to ${name}, by name, ${far} m`, far, before: tell(order, 4), cheat: { flood: 0.1, breach: 1 } }))),
  { name: 'two holes, a third full', cheat: { breach: 2, flood: 0.35 } },
  { name: 'one hole, half full', far: 140, cheat: { breach: 1, flood: 0.5 } },
  { name: 'half full, astern', far: 140, bearing: Math.PI, cheat: { breach: 2, flood: 0.5 } },
  { name: 'timbers a third left', cheat: { hull: 0.33 } },
  { name: 'a person at a gun and a hole', far: 160, gun: 0, cheat: { breach: 1 } },
  { name: 'a person at a gun and two holes, astern', far: 140, bearing: Math.PI, gun: 1, cheat: { breach: 2, flood: 0.2 } },
  { name: 'storm', storm: 1, far: 140 },
  { name: 'an island between', cheat: { at: out(TRADER, 70) }, lies: [TRADER.x, TRADER.z + TRADER.r + 75], limit: 150 },
  { name: 'an island beside her', cheat: { at: [TRADER.x + TRADER.r + 75, TRADER.z - 180, 0] }, far: 300, limit: 120 },
  { name: 'two of them, the further', far: 220, bearing: 1.2, cheat: { foe2: { far: 100, bearing: -1.5, heading: 0 } } },
  { name: 'tied up in harbour, she stands off', cheat: { at: [harbour.x, harbour.z, 0], anchor: 1, sail: 0, speed: 0 }, lies: [harbour.x + Math.sign(harbour.x - TRADER.x) * 40, harbour.z + 190], limit: 120 },
  { name: 'she turns from a harbour', cheat: { at: out(HOME, 20) }, lies: [HOME.x, HOME.z - HOME.r - 190], limit: 120 },
  { name: 'the Galleon', level: 3 }, { name: 'the Sloop, astern', level: 4, bearing: Math.PI },
];
/** In no state to fight: he says so and asks, and goes in when he is told again. */
export const UNFIT: Case[] = [
  { name: 'five holes and more than half full', far: 200, bearing: 1.6, cheat: { breach: 4, flood: 0.52 } },
  { name: 'nearly under', far: 200, bearing: 1.6, cheat: { breach: 1, flood: 0.84 } },
  { name: 'hardly a sound timber', far: 200, bearing: 1.6, cheat: { hull: 0.12 } },
];
if (process.argv[1]?.endsWith('sent.ts')) {
  for (const c of [...FIT, ...UNFIT, ...UNFIT.map((u) => ({ ...u, name: `${u.name}, T twice`, again: 3 }))]) { const o = sent(c); console.log(o.caught < 0 ? 'NO ' : 'yes', c.name.padEnd(48), `${o.caught.toFixed(0).padStart(4)} s, +${o.most.toFixed(0)} m${o.gave ? ', gave her up' : ''}${o.lost ? ', we sank' : ''}`, o.said.join(' / ')); }
  process.exit(0);
}
