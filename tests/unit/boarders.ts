// Boarding fights on the real room, with people of different skill. Used by fencers.test.ts, and by `node tests/unit/boarders.ts <fights>`.
import { BTN, FRAME, HAND, HANDS, ITEM, RAIDER, REACH, STATION, rng, strokeOf, type PlayerInput } from '@dreadmates/shared';
import { TestRoom, idle } from './room.ts';

/** How often each sees a blow coming in time to raise a guard, and how fast they react, in steps. */
export const SKILL = { newcomer: { guards: 0, late: 20 }, careful: { guards: 0.65, late: 14 }, good: { guards: 0.9, late: 10 } } as const;
export type Skill = keyof typeof SKILL;

export function board(seed: number, crew: Skill[], most = 90): { won: boolean; seconds: number; hp: number[]; room: TestRoom } {
  const real = Math.random, random = rng(seed); Math.random = random;
  const room = new TestRoom({ seed }), r = room.room, ids = crew.map((_, i) => `p${i}`), players = ids.map((id) => room.join(id));
  room.cheat('p0', { at: [0, 0, 0], anchor: 1, sail: 0, speed: 0, holdFire: true, foe: { far: 30, bearing: 1.57, heading: 0 } });
  room.step();
  players.forEach((p, i) => Object.assign(p, { frame: FRAME.FOE, x: 0.5 - i, y: RAIDER.deck, z: -1.2, station: STATION.NONE, grounded: true }));
  const heads = crew.map(() => ({ seen: -1, will: false, stroke: -1 }));
  let n = 0;
  const men = r.battle.foes[0].crew.fencers.men, standing = (i: number) => (r.state.foes[0].men >> i & 1) === 1;
  for (; n < most * 60 && r.state.foes[0].is === 1 && players.some((p, i) => p.frame === FRAME.FOE && r.state.hp[p.slot] > 0 && i >= 0); n++) {
    const go: Record<string, PlayerInput> = {};
    players.forEach((p, i) => {
      const s = SKILL[crew[i]], h = heads[i], foes = men.map((m: any, k: number) => ({ m, k, far: Math.hypot(m.p.x - p.x, m.p.z - p.z) })).filter((f: any) => standing(f.k)).sort((a: any, b: any) => a.far - b.far), f = foes[0];
      if (!f || p.frame !== FRAME.FOE) return;
      const yaw = Math.atan2(f.m.p.x - p.x, f.m.p.z - p.z), heading = r.battle.foes[0].pose.heading;
      const o = idle({ item: ITEM.SWORD, yaw, aimYaw: yaw + heading, aimPitch: Math.atan2(f.m.p.y - p.y - 0.5, Math.max(0.5, f.far)), seen: Math.round(r.state.t * 60) & 0xffff });
      // Whoever is about to strike and near enough to.
      const threat = foes.find((t: any) => t.m.act > s.late && t.far < 2.7 && t.m.act < strokeOf(t.m.cut, HAND.RAIDER).wind + 9);
      if (threat) {
        const id = threat.k * 1000 + r.state.foes[0].fencers[threat.k].blows;
        if (h.seen !== id) { h.seen = id; h.will = random() < s.guards; }
        if (h.will) { const to = Math.atan2(threat.m.p.x - p.x, threat.m.p.z - p.z); o.yaw = to; o.hands = HANDS.GUARD; go[ids[i]] = o; return; }
      }
      if (f.far > 1.7) o.mz = 1; else if (f.far < 1.1) o.mz = -1;
      if (f.far < REACH && Math.abs(f.m.p.y - p.y) < 1.2 && n % 3 === 0) o.buttons = BTN.FIRE;
      go[ids[i]] = o;
    });
    room.step(go);
  }
  Math.random = real;
  return { won: r.state.foes[0].is === 3, seconds: n / 60, hp: players.map((p) => r.state.hp[p.slot]), room };
}
if (process.argv[1]?.endsWith('boarders.ts')) {
  const fights = Number(process.argv[2] ?? 40);
  for (const crew of [['newcomer'], ['careful'], ['good'], ['newcomer', 'newcomer'], ['careful', 'careful']] as Skill[][]) {
    let won = 0, s = 0, hp = 0;
    for (let i = 0; i < fights; i++) { const b = board(i + 1, crew); if (b.won) { won++; s += b.seconds; hp += b.hp.reduce((a, x) => a + x, 0) / crew.length; } }
    console.log(crew.join('+').padEnd(20), `won ${(won / fights).toFixed(2)}`, `in ${(s / Math.max(1, won)).toFixed(1)} s`, `health left ${(hp / Math.max(1, won)).toFixed(0)}`);
  }
  process.exit(0);
}
