// Whole raids fought by people who play their heroes, to see what a crew is worth: `node tests/unit/crews.ts [seeds] [charge at the start] [alone|pairs]`.
// As it stands: Bo aboard to sail, patch and work a gun, the raider of the second chest, four minutes and twenty seconds, and hands that have done this before.
// BO=0, VOYAGE=0, LIMIT=150 and RAW=1 (hands on their first evening) change that. HEROES=1,4 takes only those, and the pairs they are in. TRICK=1, 2 or 3 gives her captain smoke, red-hot shot or the boarding hook.
// ACES=1 puts two heroes aboard each raider. MET=1 makes it a raid after the first of a voyage, and TWO=1 two raiders at once; both must go down then.
// Nobody here is clever. They press Q when it is plainly the moment, and call an ultimate once it is full.
import { ACE, BTN, DT, FRAME, ITEM, PLAY, aceAt, acePlay, dealAces, EYE, BOMB, FLEET, GUN, HANDS, HERO, IRON, RAIDER, STATION, SWOON, WIND, WORK, heroOf, onShip, rng } from '@dreadmates/shared';
import { RAID } from '../../server/src/battle.ts';
import { solve } from '../../server/src/mate.ts';
import { TestRoom, idle } from './room.ts';

/** `raid` is dealt as the game deals them: the first a new crew ever meets, one after that, or a pair. `aims`: they put down the gun to shoot whoever is about to use a power, and to fight those who come aboard. */
export interface Play { raid?: 'first' | 'next' | 'pair'; aims?: boolean }
/** How a practised hand shoots: seconds before they see what is up, and how far wide, in radians. */
const HAND = { sees: 0.7, boards: 0.9, wide: 0.014, near: 11, far: 45 } as const;
export interface Fight { /** Shots fired at men, powers of theirs seen beginning, and those stopped. */ aimed: number; begun: number; stopped: number; /** Seconds any of theirs stood on our deck. */ aboard: number; /** Why it is neither won nor lost: `time`, `haven` near an island, `spared` by her, who had us beaten, `fled` with her cargo thrown over to us, or `gone` for no reason known. */ why: string; won: boolean; lost: boolean; seconds: number; hurt: number; ults: number; qs: number; pairs: number }
/** `heroes` may name one twice, which the game itself does not allow. */
export function fight(heroes: readonly number[], seed: number, charge = 0, limit = Number(process.env.LIMIT ?? 260), play: Play = {}): Fight {
  const real = Math.random; Math.random = rng(seed * 13 + 1);
  try {
    const r = new TestRoom({ seed, mates: process.env.BO === '0' ? 0 : 1 }), { room } = r, d = room.ship, hand = rng(seed + 99), shake = () => hand() + hand() + hand() - 1.5;
    const ids = heroes.map((_, i) => 'abcd'[i]), ps = ids.map((id, i) => { const p = r.join(id, { hero: heroes[i] }); p.hero = heroes[i]; return p; });
    room.state.voyage = play.raid === 'first' ? 0 : Number(process.env.VOYAGE ?? 2);
    const raw = !!process.env.RAW, wide = raw ? 0.4 : 0.2, high = raw ? 0.14 : 0.075, again = raw ? 2.4 : 1.8;
    r.cheat('a', { at: [...(play.raid ? OPEN : [0, 0]), seed], anchor: 0, sail: 1, speed: 6, ...(play.raid ? {} : { foe: { far: 170, bearing: (seed % 5 - 2) * 0.7, heading: Math.PI, trick: Number(process.env.TRICK ?? 0) } }) });
    ids.forEach((id) => r.cheat(id, { ult: charge }));
    const { battle } = room, { foes } = battle, two = play.raid ? play.raid === 'pair' : !!process.env.TWO;
    if (play.raid) deals(battle, room.sim, play.raid);
    else if (two) r.cheat('a', { foe2: { far: 190, bearing: (seed % 5 - 2) * 0.7 + 0.7, heading: Math.PI } });
    if (!play.raid && (two || process.env.MET)) for (const o of foes) o.hard = room.battle.hardness(room.state.voyage, false) * (two ? RAID.each : 1);
    if (process.env.ACES) { const deal = rng(seed + 7); let taken: number[] = []; for (const o of foes) if (o.is) o.aces.deal(taken = dealAces(heroes, taken, deal)); }
    let f = foes[0]; const lay = { traverse: 0, lift: 0, range: 0 }, wait = ids.map(() => 1), at = ids.map(() => -1), o: Fight = { aimed: 0, begun: 0, stopped: 0, aboard: 0, why: 'time', won: false, lost: false, seconds: 0, hurt: 0, ults: 0, qs: 0, pairs: 0 };
    let n = 0; const seen = foes.map(() => 0), sunk = foes.map((q: any) => !q.is), boards = { for: 0 }, met = foes.map((q: any) => !!q.is), a3 = { x: 0, y: 0, z: 0 };
    for (let i = 0; i < limit * 60; i++) {
      // Whichever of them is nearest and still fights.
      if (two && i % 60 === 0) f = room.battle.nearest(room.sim, (o: any) => o.sailing) ?? f;
      // They see things as they are, and say so: without it the room takes them for people on a very slow line.
      const now = Math.round(room.state.t * 60) & 0xffff, s = room.sim, far = Math.hypot(f.x - s.x, f.z - s.z), go: Record<string, ReturnType<typeof idle>> = {}, taken = new Set<number>();
      if (play.aims) {
        const over = foes.some((q: any) => q.crew?.aboard); boards.for = over ? boards.for + DT : 0; if (over) o.aboard += DT;
        foes.forEach((q: any, j: number) => { const was = seen[j]; seen[j] = q.sailing && acePlay(room.state.foes[j].aces) === PLAY.WARNING ? was + DT : 0; if (seen[j] && !was) o.begun++; });
      }
      ids.forEach((id, k) => {
        // One goes for whoever is about to use a power, everybody for those who are aboard us.
        if (play.aims && room.state.hp[ps[k].slot] > 0 && ps[k].frame === FRAME.SHIP) {
          const p = ps[k], eye = room.ables.kit.where(p, a3), ex = eye.x, ey = eye.y + EYE, ez = eye.z; let at3: any, item: number = ITEM.PISTOL, near: number = HAND.near;
          if (boards.for > HAND.boards) for (const q of foes) q.crew?.each((m: number, b: any) => { if (!q.crew.fencers.men[m].over) return; const off = Math.hypot(b.x - ex, b.z - ez); if (off < near) { near = off; at3 = { ...b }; } });
          if (!at3 && k === 0) foes.forEach((q: any, j: number) => { if (seen[j] < HAND.sees || Math.hypot(q.x - s.x, q.z - s.z) > HAND.far) return; const w = { x: 0, y: 0, z: 0 }; if (q.crew.stands(ACE.men[aceAt(room.state.foes[j].aces)], w)) { at3 = { x: w.x, y: w.y + 1, z: w.z }; item = ITEM.RIFLE; } });
          if (at3) {
            if (p.station !== STATION.NONE) { p.station = STATION.NONE; p.grounded = true; }
            at[k] = -1;
            const dx = at3.x - ex, dz = at3.z - ez, dy = at3.y - ey, yaw = Math.atan2(dx, dz) + shake() * HAND.wide, fire = i % 14 === 0;
            if (fire && p[item === ITEM.PISTOL ? 'pistol' : 'rifle'] > 0 && p.wait === 0) o.aimed++;
            go[id] = idle({ seen: now, item, yaw: yaw - s.heading, aimYaw: yaw, aimPitch: Math.atan2(dy, Math.hypot(dx, dz)) + shake() * HAND.wide, buttons: fire ? BTN.FIRE : 0 });
            return;
          }
        }
        const p = ps[k], input = idle({ seen: now }), hero = heroes[k], full = room.state.ults[p.slot] >= 100 && !room.state.calling.hero;
        // Each to a gun of their own, whichever bears best.
        let best = -1, off = 9;
        d.cannons.forEach((_c: unknown, g: number) => { if (taken.has(g)) return; solve(d, room.pose, g, s.speed, f.x, f.z, f.pose.y + 1.1, Math.sin(f.heading) * f.speed, Math.cos(f.heading) * f.speed, lay); if (Math.abs(lay.traverse) < off) { off = Math.abs(lay.traverse); best = g; } });
        taken.add(best); solve(d, room.pose, best, s.speed, f.x, f.z, f.pose.y + 1.1, Math.sin(f.heading) * f.speed, Math.cos(f.heading) * f.speed, lay);
        if (room.state.hp[p.slot] > 0 && onShip(p.frame) && (best !== at[k] || p.station !== STATION.CANNON + best)) { if (best !== at[k]) wait[k] = 2.5; at[k] = best; r.cheat(id, { station: STATION.CANNON + best }); }
        const side = d.cannons[best].side, yaw = Math.atan2(f.x - s.x, f.z - s.z); wait[k] -= DT;
        input.yaw = side * Math.PI / 2 + lay.traverse; input.pitch = lay.lift; input.aimYaw = yaw; input.aimPitch = far < 30 ? 0.05 : -0.01;
        if (wait[k] <= 0 && lay.range < 90 && Math.abs(lay.traverse) < GUN.traverse) { input.yaw += shake() * wide; input.pitch += shake() * high; input.buttons = BTN.FIRE; wait[k] = room.state.works.some((w: any) => w.kind === WORK.FLEET) ? FLEET.shown + 0.2 : again; }
        const near = f.boardable && far < 85;
        // With Ember or Rook aboard and half ready or more, Tully keeps the oak for their ultimate.
        const friend = heroes.some((h, j) => (h === HERO.EMBER || h === HERO.ROOK) && room.state.ults[ps[j].slot] > 40);
        if ((hero === HERO.EMBER && far < 24 && far > 8 || hero === HERO.TULLY && near && !room.state.works.some((w: any) => w.kind === WORK.BULWARK) && (!friend || room.state.works.some((w: any) => w.kind === WORK.CHOIR || w.kind === WORK.LINES))) && f.boardable && p.cool <= 0 && i % 20 === 0) { input.buttons |= BTN.ABILITY; o.qs++; }
        // The other four. Saffron and Silk step back from the gun for theirs, Silk only when their muskets have told; Gale looks out over the side at the raider, and Juno at one of her men.
        const works = (kind: number) => room.state.works.some((w: any) => w.kind === kind);
        if (p.cool <= 0 && near && i % 20 === 0) {
          if (hero === HERO.GALE && !works(WORK.WIND) && Math.abs(Math.sin(input.yaw)) > Math.sin(WIND.bow)) { input.buttons |= BTN.ABILITY; o.qs++; }
          if ((hero === HERO.SAFFRON && !works(WORK.POT) || hero === HERO.SILK && room.state.hp[p.slot] < 60 && !works(WORK.STRAW)) && p.station >= STATION.CANNON) { p.station = STATION.NONE; p.grounded = true; at[k] = -1; input.buttons = BTN.ABILITY; o.qs++; }
          if (hero === HERO.JUNO && far < 42) { input.aimPitch = Math.atan2(f.pose.y + RAIDER.deck + 1.2 - (room.pose.y + p.y + EYE), far); input.buttons |= BTN.ABILITY; o.qs++; }
          // Marlow puts a cask on her, and Smoke a bomb among her gunners, both over the drop.
          if (hero === HERO.MARLOW && far < 40) { input.aimPitch = Math.atan2(f.pose.y + RAIDER.deck - 0.6 - (room.pose.y + p.y + EYE), far) + IRON.gravity * far / (2 * IRON.speed ** 2) - IRON.up; input.buttons |= BTN.ABILITY; o.qs++; }
          if (hero === HERO.SMOKE && far < 27) { input.aimPitch = Math.atan2(f.pose.y + RAIDER.deck + 1 - (room.pose.y + p.y + EYE), far) + BOMB.gravity * far / (2 * BOMB.speed ** 2) - BOMB.up; input.buttons |= BTN.ABILITY; o.qs++; }
        }
        // Gale looks astern for it, so the wave meets us bow on, and she must not be lying the same way. Riding it carries us out of the fight.
        if (hero === HERO.GALE && full) input.aimYaw = s.heading + Math.PI;
        const when = hero === HERO.TULLY ? s.flood > 0.6 : hero === HERO.ROOK ? far < 60 : hero === HERO.GALE ? near && Math.cos(f.heading - s.heading) < 0.3 : hero === HERO.JUNO ? far < SWOON.reach - 5 : hero === HERO.SAFFRON ? far < 20 : hero === HERO.SILK || hero === HERO.SMOKE ? far < 85 : hero === HERO.MARLOW ? far < 80 && far > 20 : near && off < 0.8;
        if (full && when && f.boardable && i % 20 === 0) { input.hands = HANDS.ULT; o.ults++; }
        go[id] = input;
      });
      r.step(go);
      if (s.flood >= 1.5) { o.lost = true; o.why = ''; break; }
      // She had us, and lets us go. It ends there, and not when she is out of sight.
      if (room.battle.done) { o.why = 'spared'; break; }
      foes.forEach((q: any, j: number) => { if (q.is >= 2) sunk[j] = true; });
      // She runs for good, and leaves us her cargo. It counts by itself, neither as won nor as lost.
      if (r.sent.some((q) => q.type === 'news' && String(q.m?.id ?? q.m).startsWith('foe-robs'))) { o.lost = true; o.why = ''; break; }
      if (foes.some((q: any) => q.fled)) { /* A win for us only with her cargo in the water. */ o.why = r.sent.some((q) => q.type === 'news' && (q.m?.id ?? q.m) === 'foe-flees') ? 'fled' : 'gone'; break; }
      if (foes.every((q: any) => q.is !== 1)) { o.won = foes.every((_q: any, j: number) => !met[j] || sunk[j]); o.why = o.won ? '' : r.sent.some((q) => q.type === 'news' && (q.m?.id ?? q.m) === 'foe-spares') ? 'spared' : r.sent.some((q) => q.type === 'news' && (q.m?.id ?? q.m) === 'foe-leaves') ? 'haven' : 'gone'; if (process.env.TELL && !o.won) console.log(`  seed ${seed} ${o.why} after ${(n / 60).toFixed(0)} s: hull ${room.state.hull.toFixed(2)}, she lies ${far.toFixed(0)} m off, flood ${f.flood.toFixed(2)}, we are at ${s.x.toFixed(0)},${s.z.toFixed(0)}`); break; }
      if (n || far < 130) n++;
      if (process.env.TRACE && n % 1200 === 1) console.log(`  ${(n / 60).toFixed(0)} s: fought ${f.fought.toFixed(0)}${f.boarded ? ' BOARDED' : ''}${f.crew.aboard ? ' ABOARD US' : ''}${f.adrift ? ' adrift' : ''} helm ${f.crew.steered}, ${far.toFixed(0)} m, mood ${f.captain.mood}, she ${f.speed.toFixed(1)} m/s flood ${f.flood.toFixed(2)} holes ${f.hurts.open} men ${[0, 1, 2, 3].filter((m) => f.crew.up(m)).length}, we ${s.speed.toFixed(1)} m/s sail ${s.sail.toFixed(1)} flood ${s.flood.toFixed(2)} hull ${room.state.hull.toFixed(2)} hp ${ps.map((p: any) => room.state.hp[p.slot].toFixed(0))} at ${ps.map((p: any) => `${p.frame}/${p.station}`)} holed ${r.sent.filter((q) => q.type === 'hit' && q.m.k === 'ship').map((q) => q.m.ship).reduce((c, w) => (w ? [c[0] + 1, c[1]] : [c[0], c[1] + 1]), [0, 0])}`);
    }
    for (const { type, m } of r.sent) { if (type === 'hit' && m.k === 'ship' && !m.ship) o.hurt++; if (type === 'pair') o.pairs++; if (type === 'news' && (m?.id ?? m) === 'trick-spoilt') o.stopped++; }
    o.seconds = n / 60;
    return o;
  } finally { Math.random = real; }
}
/** A raid as the battle itself begins one, with whether it is a pair already settled. */
function deals(battle: any, sim: any, kind: 'first' | 'next' | 'pair'): void {
  battle.voyage = battle.st.voyage; battle.met = kind === 'first' ? 0 : 1;
  Object.defineProperty(battle, 'pairs', { value: kind === 'pair' });
  const { random } = battle; let first = kind === 'pair';
  battle.random = () => (first ? (first = false, 0) : random());
  battle.raid(sim); battle.random = random;
}
/** The widest water there is: a raid here is not cut short by an island. */
const OPEN = [520, -380];
/** Many of them, and what they come to on average. */
export function many(heroes: readonly number[], seeds: number, charge = 0): { won: number; lost: number; seconds: number; hurt: number; ults: number; qs: number; pairs: number } {
  const all = Array.from({ length: seeds }, (_, i) => fight(heroes, i + 1, charge)), mean = (g: (f: Fight) => number) => +(all.reduce((n, f) => n + g(f), 0) / seeds).toFixed(2);
  return { won: mean((f) => +f.won), lost: mean((f) => +f.lost), seconds: mean((f) => f.seconds), hurt: mean((f) => f.hurt), ults: mean((f) => f.ults), qs: mean((f) => f.qs), pairs: mean((f) => f.pairs) };
}

if (process.argv[1]?.endsWith('crews.ts')) {
  const seeds = Number(process.argv[2] ?? 6), charge = Number(process.argv[3] ?? 0), all = (process.env.HEROES?.split(',').map(Number) ?? [HERO.ROOK, HERO.EMBER, HERO.NIX, HERO.TULLY, HERO.GALE, HERO.SAFFRON, HERO.SILK, HERO.JUNO, HERO.MARLOW, HERO.SMOKE]);
  const say = (h: number[]) => { const m = many(h, seeds, charge); console.log(h.map((x) => heroOf(x)?.name ?? 'nobody').join(' + ').padEnd(16), JSON.stringify(m)); };
  // The two parts can run at the same time.
  const part = process.argv[4];
  if (part !== 'pairs') { say([0]); for (const a of all) say([a]); }
  if (part === 'alone') process.exit(0);
  say([0, 0]);
  for (const a of all) say([a, a]);
  // With HEROES, only the pairs that have one of them in it.
  const every = [HERO.ROOK, HERO.EMBER, HERO.NIX, HERO.TULLY, HERO.GALE, HERO.SAFFRON, HERO.SILK, HERO.JUNO, HERO.MARLOW, HERO.SMOKE];
  for (const a of all) for (const b of every) if (a !== b && !(all.includes(b) && b < a)) say([a, b]);
  process.exit(0);
}
