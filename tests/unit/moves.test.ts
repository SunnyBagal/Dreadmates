import { describe, expect, test } from 'vitest';
import { CHOIR, FRAME, HANDS, HERO, HOOK, LINES, MAW, OAK, RAIDER, SHIPS, STATION, WORK, hullHalfWidth, railTop, shipToWorld, worldToShip, wrapAngle } from '@dreadmates/shared';
import { LEFT, Q, board, look, sea } from './play.ts';
import { idle } from './room.ts';
import { steer as helm } from '../../server/src/pilot.ts';

describe('Sticky Keg', () => {
  /** On to the middle of her deck. */
  const lob = (w: ReturnType<typeof sea>) => { w.r.cheat('a', { place: [2, 3, 0] }); w.r.step({ a: idle({ buttons: Q, ...look(w, w.p, w.f.x, 2.8, w.f.z) }) }); };
  test('sticks, and her men get away from it while one goes to heave it over', () => {
    const w = sea([HERO.EMBER], 14); lob(w);
    expect(w.told('lob').length).toBe(1);
    for (let i = 0; i < 120 && !w.work(WORK.KEG); i++) w.r.step();
    expect(w.work(WORK.KEG).frame).toBe(FRAME.FOE);
    // Whoever it caught tears it off himself.
    for (let i = 0; i < 100 && !w.crew.fencers.chores.length; i++) w.r.step();
    expect(w.crew.fencers.chores.length).toBe(1);
    // How long they shrink from it is chance, and tests/unit/keg.test.ts sees to that. This one finds the heart for it at once.
    w.crew.fencers.chores[0].nerve = 0;
    const was = w.f.flood; w.r.run(5);
    // Nobody hindered him, so it is over the side.
    expect(w.told('heave').length).toBe(1);
    expect(w.f.flood - was).toBeLessThan(0.05);
  });
  test('shot at, it goes up at once: men flung, a hole in her side', () => {
    const w = sea([HERO.EMBER], 14); lob(w);
    for (let i = 0; i < 120 && !w.work(WORK.KEG); i++) w.r.step();
    const k = w.work(WORK.KEG), at = shipToWorld(w.f.pose, k.x, k.y, k.z, { x: 0, y: 0, z: 0 }), was = w.f.flood, keg = w.r.room.ables.parts[HERO.EMBER], hit = keg.sweep({ ...at, y: at.y + 3 }, { ...at, y: at.y - 3 }, 0.1);
    keg.strike(hit.id, 20, 0, 0, 0, true); w.r.run(0.2);
    expect(w.work(WORK.KEG)).toBeUndefined();
    expect(w.f.flood - was).toBeGreaterThan(0.15);
    expect([0, 1, 2].some((i) => w.crew.health(i) < 1)).toBe(true);
  });
  test('burns down in six seconds, and does not spare whoever threw it', () => {
    const w = sea([HERO.EMBER], 0); w.r.cheat('a', { place: [0, 3, 0] });
    w.r.step({ a: idle({ buttons: Q, aimPitch: -1.5 }) }); w.r.run(5);
    expect(w.st.hp[w.p.slot]).toBe(100);
    w.r.run(2);
    expect(w.st.hp[w.p.slot]).toBeLessThan(85);
    expect(w.st.hp[w.p.slot]).toBeGreaterThan(40);
    expect(w.st.holes.some((h: any) => h.open)).toBe(true);
  });
});

describe('mates', () => {
  test('run from a keg of ours that is burning on the deck', () => {
    const w = sea([HERO.EMBER], 0), m = [...w.st.players.values()].find((p: any) => p.bot) as any;
    w.r.cheat('a', { place: [0, 3, 0] }); Object.assign(m, { x: 0.8, y: 1.5, z: 1, station: 0, frame: FRAME.SHIP, grounded: true });
    w.r.step({ a: idle({ buttons: Q, aimPitch: -1.5 }) }); w.r.run(1.2);
    const k = w.work(WORK.KEG); expect(k).toBeDefined(); Object.assign(w.p, { z: 6 });
    w.r.run(4.2);
    expect(Math.hypot(m.x - k.x, m.z - k.z)).toBeGreaterThan(3.4);
    w.r.run(1); expect(w.st.hp[m.slot]).toBeGreaterThan(75);
  });
});

describe("Hell's Choir", () => {
  test('plays every gun on the side she looks to, and sets the raider alight', () => {
    const w = sea([HERO.EMBER], 40); w.ult('a');
    const was = w.f.flood; w.r.run(8, { a: idle({ aimYaw: LEFT, yaw: LEFT }) });
    const hot = w.told('hot');
    expect(hot.length).toBeGreaterThanOrEqual(8);
    expect(w.f.flood - was).toBeGreaterThan(0.12);
    expect(w.f.flood).toBeLessThan(0.9);
  });
  test('goes where she looks now, not where she looked when she called it', () => {
    const w = sea([HERO.EMBER], 40), { battle } = w.r.room, laid: number[] = [], sing = battle.sing.bind(battle);
    battle.sing = (...a: any[]) => { laid.push(a[1]); return sing(...a); };
    Object.defineProperty(w.f, 'boardable', { value: false }); // Nobody to lay on: the balls go straight along her look.
    w.ult('a'); w.r.run(2, { a: idle({ aimYaw: LEFT }) }); const before = laid.length;
    w.r.run(3, { a: idle({ aimYaw: LEFT + 0.5 }) });
    const mean = (l: number[]) => l.reduce((s, v) => s + v, 0) / l.length;
    expect(before).toBeGreaterThan(0);
    expect(Math.abs(mean(laid.slice(before)) - mean(laid.slice(0, before)))).toBeGreaterThan(0.3);
  });
  test('stops when she is felled', () => {
    const w = sea([HERO.EMBER], 40); w.ult('a'); w.r.run(1);
    w.r.cheat('a', { hurt: 100 }); w.r.run(0.2); const n = w.told('hot').length; w.r.run(3);
    expect(w.told('hot').length).toBe(n);
    expect(w.st.calling.hero).toBe(0);
  });
  test('twice as fast behind the bulwark', () => {
    const w = sea([HERO.EMBER, HERO.TULLY], 40); w.ult('a');
    w.r.step({ a: idle({ aimYaw: LEFT }), b: idle({ buttons: Q, aimYaw: LEFT }) });
    const n = w.told('hot').length; w.r.run(4, { a: idle({ aimYaw: LEFT }) });
    expect(w.told('hot').length - n).toBeGreaterThanOrEqual(Math.floor(4 / CHOIR.beat * 2) - 2);
    expect(w.pairs()).toContain('oak');
  });
});

describe('Bulwark', () => {
  const up = (w: ReturnType<typeof sea>, aimYaw = LEFT) => w.r.step({ a: idle({ buttons: Q, aimYaw }) });
  test('takes seven balls from its own side, and none from the other', () => {
    for (const level of [1, 2, 3]) {
      const w = sea([HERO.TULLY], 30, level), { battle } = w.r.room; up(w);
      expect(w.work(WORK.BULWARK).yaw).toBe(1);
      const shot = (vx: number) => battle.shield({ vx, vy: 0, vz: 0 }, { x: 1, y: 1, z: 0 });
      expect(shot(50)).toBe(false);
      for (let i = 0; i < OAK.balls; i++) expect(shot(-50)).toBe(true);
      expect(shot(-50)).toBe(false);
      expect(w.told('split').length).toBe(1);
    }
  });
  test('her real broadsides do not reach us through it', () => {
    const holes = (wall: boolean) => { const w = sea([HERO.TULLY], 25); if (wall) up(w); w.r.cheat('a', { holdFire: false }); w.f.guns.fill(0.5); w.f.volleys = 20; w.r.run(4); return w.st.holes.filter((h: any) => h.open).length; };
    expect(holes(false)).toBeGreaterThan(0);
    expect(holes(true)).toBe(0);
  });
  test('stops a musket ball, and the water behind it', () => {
    const w = sea([HERO.TULLY], 25); up(w); w.r.room.battle.breach(1, 0); w.r.room.battle.breach(-1, 0);
    const { timbers } = w.r.room.battle, one = timbers.leaking; timbers.shut = 0;
    expect(timbers.leaking).toBeGreaterThan(one * 1.5);
    const from = { x: 25, y: 3, z: 0 }, to = { x: 0, y: 2.4, z: 0 };
    expect(w.crew.cover(from, to)).toBeLessThan(1);
    expect(w.crew.cover(to, from)).toBe(2);
  });
});

describe('Not Today!', () => {
  test('brings a sinking ship up again, and half the holes she was spared open later', () => {
    const w = sea([HERO.TULLY, HERO.ROOK], 0); w.r.cheat('a', { flood: 1.2 }); w.r.cheat('b', { hurt: 100 });
    expect(w.st.hp[w.ps[1].slot]).toBe(0);
    w.ult('a'); w.r.run(1);
    expect(w.st.hp[w.ps[1].slot]).toBeGreaterThan(0);
    for (let i = 0; i < 4; i++) w.r.room.battle.breach(1, i);
    w.r.cheat('a', { hurt: 99 }); w.r.cheat('a', { hurt: 99 });
    expect(w.st.hp[w.p.slot]).toBe(1);
    w.r.run(5);
    expect(w.sim.flood).toBeLessThan(0.5);
    expect(w.st.holes.filter((h: any) => h.open).length).toBe(0);
    w.r.run(3);
    expect(w.st.holes.filter((h: any) => h.open).length).toBe(2);
    expect(w.r.sent.some((m) => m.m?.id === 'new-ship')).toBe(false);
  });
});

describe('Grapple', () => {
  test('takes a man by the belt, and one already hurt comes over the rail', () => {
    const w = sea([HERO.ROOK], 12); w.r.cheat('a', { place: [2.2, 3, 0] }); w.r.run(0.3);
    const throwAt = () => { let at: any; w.crew.each((i: number, o: any) => { if (i === 1) at = { ...o }; }); w.r.step({ a: idle({ buttons: Q, ...look(w, w.p, at.x, at.y, at.z) }) }); };
    throwAt();
    expect(w.r.sent.filter((m) => m.type === 'hook').at(-1)!.m.man).toBe(1);
    w.r.run(1.2); expect(w.crew.health(1)).toBeLessThan(0.7); expect(w.crew.up(1)).toBe(true);
    throwAt(); w.r.run(1);
    expect(w.crew.up(1)).toBe(false);
    expect(w.told('overboard').length).toBe(1);
  });
  test('pointed at a man by the rail, it takes the man and not the rail', () => {
    const w = sea([HERO.ROOK], 12); w.r.cheat('a', { place: [2.2, 3, 0] }); w.r.run(0.3);
    let at: any; w.crew.each((i: number, o: any) => { if (i === 1) at = { ...o }; });
    // Half a metre wide of the middle of him, as a hand on a rolling deck is.
    w.r.step({ a: idle({ buttons: Q, ...look(w, w.p, at.x, at.y, at.z + 0.5) }) });
    expect(w.r.sent.filter((m) => m.type === 'hook').at(-1)!.m.man).toBe(1);
  });
  test('pointed at the rail beside a man, it takes the rail', () => {
    const w = sea([HERO.ROOK], 12); w.r.cheat('a', { place: [2.2, 3, 0] }); w.r.run(0.3);
    let at: any; w.crew.each((i: number, o: any) => { if (i === 1) at = { ...o }; });
    // On her rail, wherever that is nearest to us, and a metre and a half along from him.
    const inHer = worldToShip(w.f.pose, at.x, at.y, at.z, { x: 0, y: 0, z: 0 }), z = inHer.z + 1.5, side = worldToShip(w.f.pose, w.r.room.sim.x, 0, w.r.room.sim.z, { x: 0, y: 0, z: 0 }).x < 0 ? -1 : 1, rail = shipToWorld(w.f.pose, side * hullHalfWidth(RAIDER, z), railTop(RAIDER, z) + 0.2, z, { x: 0, y: 0, z: 0 });
    w.r.step({ a: idle({ buttons: Q, ...look(w, w.p, rail.x, rail.y, rail.z) }) });
    const hook = w.r.sent.filter((m) => m.type === 'hook').at(-1)!.m;
    expect([hook.man, hook.hook]).toEqual([-1, HOOK.HAUL]);
  });
  test('takes the man who was under the crosshair, though she has sailed on since', () => {
    const w = sea([HERO.ROOK], 12); w.r.cheat('a', { place: [2.2, 3, 0] }); Object.assign(w.f, { anchor: 0, sail: 1, speed: 6 }); w.r.run(0.5);
    const where = () => { let at: any; w.crew.each((i: number, o: any) => { if (i === 1) at = { ...o }; }); return at; };
    const saw = where(), seen = Math.round(w.st.t * 60) & 0xffff;
    w.r.run(0.35);
    expect(Math.hypot(where().x - saw.x, where().z - saw.z)).toBeGreaterThan(1);
    w.r.step({ a: idle({ buttons: Q, ...look(w, w.p, saw.x, saw.y, saw.z), seen }) });
    expect(w.r.sent.filter((m) => m.type === 'hook').at(-1)!.m.man).toBe(1);
  });
  test('boots first, and it hurts', () => {
    const w = sea([HERO.ROOK], 12), m = w.crew.fencers.men[1].p;
    board(w, w.p, m.x * 0.5, m.z); w.p.y += 0.05; Object.assign(w.p, { hook: HOOK.FLUNG, grounded: false });
    w.r.room.ables.parts[HERO.ROOK].hauled.set(w.p.slot, 0); w.r.run(0.3);
    expect(w.told('boots').length).toBe(1);
    expect(w.crew.health(1)).toBeLessThanOrEqual(0.5);
  });
  test('a man beside the hook cuts the line', () => {
    const w = sea([HERO.ROOK], 12), m = w.crew.fencers.men[1];
    Object.assign(w.p, { frame: FRAME.FOE, x: 9, y: 1.5, z: m.p.z, station: STATION.ROPE, hook: HOOK.HAUL, ax: m.p.x, ay: 60, az: m.p.z, knack: 0 });
    m.armed = 4; w.r.run(1);
    expect(w.told('cut').length).toBe(1);
    expect(w.p.station).not.toBe(STATION.ROPE);
  });
});

describe('All Aboard!', () => {
  test('hauls her alongside, whichever ship is ours, and her men cut her free', () => {
    for (const level of [1, 2, 3]) {
      const w = sea([HERO.ROOK], 60, level); w.ult('a'); w.r.run(4.5);
      expect(w.told('crunch').length).toBe(1);
      expect(Math.hypot(w.f.x - w.sim.x, w.f.z - w.sim.z)).toBeLessThan(w.r.room.ship.beam + RAIDER.beam + LINES.gap + 1);
      w.r.run(9);
      expect(w.told('chopped').length).toBeGreaterThanOrEqual(2);
      expect(w.work(WORK.LINES)).toBeUndefined();
      expect(w.crew.fencers.chores.length).toBe(0);
    }
  });
  test('one of her men at a time is at the lines, and only by cutting do they get the next', () => {
    const w = sea([HERO.ROOK], 40); w.ult('a'); let most = 0, cut = 0;
    for (let i = 0; i < 600 && w.work(WORK.LINES); i++) {
      w.r.step(); const { chores } = w.crew.fencers; most = Math.max(most, chores.length);
      const n = w.told('chopped').length; if (n > cut) { cut = n; expect(chores.length).toBe(n < 3 ? 1 : 0); }
    }
    expect(most).toBe(1); expect(cut).toBeGreaterThan(0);
  });
  test('the bulwark falls across', () => {
    const w = sea([HERO.ROOK, HERO.TULLY], 40); w.ult('a'); w.r.run(3);
    w.r.step({ b: idle({ buttons: Q, aimYaw: LEFT }) }); w.r.run(0.2);
    expect(w.pairs()).toContain('gangway');
    expect(w.crew.health(1)).toBeLessThan(0.5);
  });
});

describe('Slipstream', () => {
  test('carries the ship faster than she can sail', () => {
    const w = sea([HERO.NIX], 0), { flows } = w.st, part = w.r.room.ables.parts[HERO.NIX], top = w.r.room.ship.handling.top;
    Object.assign(w.sim, { anchor: 0, sail: 1, speed: top * 0.6, pace: 1, heading: 0, x: 0, z: 0 });
    for (let i = 0; i < 40; i++) { Object.assign(flows[i], { on: 1, x: 0, y: -1, z: i * 1.6, dx: 0, dy: 0, dz: 1 }); part.life[i] = 14; }
    w.r.cheat('a', { pace: 1 }); w.r.run(4);
    expect(w.sim.speed).toBeGreaterThan(top * 1.15);
  });
  test('out of the water and on to her deck, bowling men over', () => {
    const w = sea([HERO.NIX], 30); w.r.run(0.2);
    const m = w.crew.fencers.men[1].p, at = shipToWorld(w.f.pose, m.x - 1.5, 2.6, m.z, { x: 0, y: 0, z: 0 });
    Object.assign(w.p, { frame: FRAME.WATER, station: 0, x: at.x, y: at.y, z: at.z, vx: 0, vy: 2, vz: 0, knack: 100, grounded: false }); w.r.run(1);
    expect(w.p.frame).toBe(FRAME.FOE);
    expect(w.told('splash').length).toBe(1);
    expect(w.crew.health(1)).toBeLessThan(1);
  });
  test('a real burst from the deep clears her rail', () => {
    const w = sea([HERO.NIX], 40), side = shipToWorld(w.f.pose, -(RAIDER.beam + 5.5), 0, 0, { x: 0, y: 0, z: 0 }), yaw = LEFT;
    w.r.cheat('a', { water: [side.x, -8, side.z] });
    w.r.step({ a: idle({ buttons: Q, yaw, pitch: 1.05 }) });
    for (let i = 0; i < 180 && w.p.frame !== FRAME.FOE; i++) w.r.step({ a: idle({ mz: 1, yaw, pitch: 1.05 }) });
    expect(w.p.frame).toBe(FRAME.FOE);
    expect(w.p.station).toBe(STATION.NONE);
  });
});

describe('The Maw', () => {
  /** A raider under way beside us, and the whirlpool called on her. `steer` is for one who puts his helm over at once; the other does nothing about it. */
  const meet = (speed: number, steer = true, heading = 0) => { const w = sea([HERO.NIX], 45); Object.assign(w.f, { heading, anchor: 0, sail: speed / 9, speed, pace: speed / 9 }); w.f.captain.step = steer ? () => { w.f.pace = w.f.sail = 1; if (w.st.maw.from) helm(w.f, Math.atan2(w.f.x - w.st.maw.x, w.f.z - w.st.maw.z), 1 / 60); } : () => { w.f.pace = speed / 9; }; w.ult('a'); return w; };
  const off = (w: ReturnType<typeof sea>) => Math.hypot(w.f.x - w.st.maw.x, w.f.z - w.st.maw.z);
  test('takes a slow raider round and in, lets water into her, hushes her guns, and spits her out with new holes', () => {
    const w = meet(2, false), was = w.f.flood, turned = { by: 0, last: Math.atan2(w.f.x - w.st.maw.x, w.f.z - w.st.maw.z) }; let near = 99;
    for (let i = 0; i < 8 * 60; i++) { w.r.step(); near = Math.min(near, off(w)); const a = Math.atan2(w.f.x - w.st.maw.x, w.f.z - w.st.maw.z); turned.by += Math.abs(wrapAngle(a - turned.last)); turned.last = a; }
    expect(near).toBeLessThan(13); expect(turned.by).toBeGreaterThan(Math.PI * 1.5); expect(w.f.pose.y).toBeLessThan(-3);
    expect(w.f.gag).toBeGreaterThan(0); expect(w.f.spun).toBe(true); expect(w.work(WORK.MAW).n).toBe(1);
    const open = w.f.hurts.open; w.r.run(MAW.lasts - 7);
    expect(w.told('spat').map((m: any) => m.ship)).toEqual([1]);
    expect(w.f.hurts.open).toBeGreaterThan(open); expect(w.f.flood - was).toBeGreaterThan(0.25); expect(w.f.flood).toBeLessThan(1);
    expect(off(w)).toBeGreaterThan(18); expect(w.f.spun).toBe(false); expect(w.st.maw.from).toBe(0); expect(w.st.calling.hero).toBe(0);
  });
  test('one with way on her who puts her helm over at once skirts the rim, and one who does not is taken', () => {
    const run = (steer: boolean, heading: number) => { const w = meet(8.5, steer, heading); let had = false; for (let i = 0; i < 9 * 60; i++) { w.r.step(); had ||= w.f.spun; } return had; };
    // Whichever way she heads: across, towards us, or away.
    for (const heading of [0, 1.05, 2.1, 3.14, -1.05, -2.1]) expect([heading, run(true, heading), run(false, heading)]).toEqual([heading, false, true]);
  });
  test('a raider captain is quick enough for it some of the time, and not most of the time', () => {
    const w = sea([HERO.NIX], 45), part = w.r.room.ables.parts[HERO.NIX]; let had = 0;
    for (let n = 0; n < 24; n++) {
      Object.assign(w.f, { x: w.sim.x - 45, z: w.sim.z + (n % 5) * 5 - 10, heading: n * 0.7, wheel: 0, anchor: 0, sail: 0.7, speed: 4 + (n % 3) * 2, pace: 0.7, flood: 0, spun: false });
      const old = part.whirl?.work; if (old) w.r.room.ables.kit.clear(old); w.st.maw.from = 0; part.ult(w.p);
      for (let i = 0; i < 300; i++) { w.r.step(); if (w.f.spun) { had++; break; } }
    }
    expect(had).toBeGreaterThan(14); expect(had).toBeLessThan(23);
  });
  test('called on a raider under her own captain it takes most of them, from far off too, and some get away', () => {
    let near = 0, far = 0; const n = 12;
    for (const off of [35, 75]) for (let k = 0; k < n; k++) {
      const w = sea([HERO.NIX], off); Object.assign(w.f, { anchor: 0, sail: 0.8, speed: 6, heading: k * 0.7 }); w.r.run(2 + k * 0.37);
      const yaw = Math.atan2(w.f.x - w.sim.x, w.f.z - w.sim.z); w.ult('a', { yaw, aimYaw: yaw }); w.r.run(13);
      if (w.told('spat').some((m: any) => m.ship === 1)) { if (off < 50) near++; else far++; }
    }
    expect(near).toBeGreaterThan(n / 2); expect(far).toBeGreaterThan(n / 2); expect(near + far).toBeLessThan(n * 2);
  });
  test('takes our own ship too if we lie too near, but never founders her', () => {
    const w = sea([HERO.NIX], 12); Object.assign(w.sim, { anchor: 0, flood: 0.9 }); w.ult('a'); Object.assign(w.sim, { x: w.st.maw.x + 14, z: w.st.maw.z }); let near = 99;
    for (let i = 0; i < 11 * 60; i++) { w.r.step(); w.sim.flood = Math.max(w.sim.flood, 0.9); near = Math.min(near, Math.hypot(w.sim.x - w.st.maw.x, w.sim.z - w.st.maw.z)); }
    expect(near).toBeLessThan(20); expect(w.sim.flood).toBeLessThan(1); expect(w.told('spat').some((m: any) => m.ship === 0)).toBe(true);
  });
  test('a full ride leaves a sound ship of ours a fifth full, pumps and all, the smallest and the largest alike', () => {
    for (const def of [...SHIPS].sort((a, b) => a.roomy - b.roomy).filter((_, i, all) => i === 0 || i === all.length - 1)) {
      const w = sea([HERO.NIX], 12, def.level); expect(w.r.room.ship.name).toBe(def.name); Object.assign(w.sim, { anchor: 0, flood: 0 }); w.ult('a'); Object.assign(w.sim, { x: w.st.maw.x + 14, z: w.st.maw.z });
      let most = 0; for (let i = 0; i < 12 * 60 && !w.told('spat').some((m: any) => m.ship === 0); i++) { w.r.step(); most = Math.max(most, w.sim.flood); }
      expect(w.told('spat').some((m: any) => m.ship === 0)).toBe(true);
      expect(most).toBeGreaterThan(0.16); expect(most).toBeLessThan(0.25);
      // Once it lets her go and somebody has seen to the hole, the pumps have her dry again.
      w.r.room.battle.patchAll(); w.r.run(2); expect(w.sim.flood).toBeLessThan(most);
    }
  });
  test('Bo steers clear of it by himself', () => {
    const w = sea([HERO.NIX], 24); Object.assign(w.sim, { anchor: 0, sail: 1, speed: 6 }); w.ult('a'); let last = 0;
    for (let i = 0; i < 6 * 60; i++) { w.r.step(); last = Math.hypot(w.sim.x - w.st.maw.x, w.sim.z - w.st.maw.z); }
    expect(last).toBeGreaterThan(MAW.wide);
  });
  test('whatever floats goes round in it: a swimmer, who can dive out under it, and loose cargo', () => {
    for (const deep of [false, true]) {
      const w = meet(2), { maw } = w.st; w.r.cheat('a', { water: [maw.x + 16, deep ? -9 : -0.8, maw.z] });
      const loot = w.st.loot[w.st.loot.length - 1]; Object.assign(loot, { kind: 2, by: 0, deep: false, frame: FRAME.WATER, x: maw.x - 18, y: 0, z: maw.z });
      const from = { x: w.p.x, z: w.p.z }, was = { x: loot.x, z: loot.z }; w.r.run(3);
      if (deep) expect(Math.hypot(w.p.x - from.x, w.p.z - from.z)).toBeLessThan(2); else expect(Math.hypot(w.p.x - from.x, w.p.z - from.z)).toBeGreaterThan(8);
      expect(Math.hypot(loot.x - was.x, loot.z - was.z)).toBeGreaterThan(6);
    }
  });
  test('needs a raider and deep water', () => {
    const w = sea([HERO.NIX], 0); w.r.cheat('a', { ult: 100 }); w.r.step({ a: idle({ hands: HANDS.ULT }) }); w.r.run(2);
    expect(w.st.maw.from).toBe(0); expect(w.st.ults[w.p.slot]).toBeGreaterThanOrEqual(100);
  });
  test('nobody can mend while she goes round', () => {
    const w = sea([HERO.NIX], 60); for (const z of [-3, 0, 3]) w.f.hurts.strike(-RAIDER.beam, z, 1);
    w.f.flood = 0.3; w.ult('a'); w.r.run(3); expect(w.f.spun).toBe(true);
    for (let i = 0; i < 240; i++) { w.r.step(); if (w.f.spun) expect(w.crew.fencers.men.some((m: any) => m.work)).toBe(false); }
  });
  test('her men cannot cut the rope while it has her: X and then Q bring off the pair', () => {
    for (const caught of [true, false]) {
      const w = sea([HERO.ROOK, HERO.NIX], 13, 1), d = w.r.room.ship; w.r.cheat('a', { place: [d.beam - 0.9, d.deck, 0.4] }); w.r.run(0.3);
      if (caught) { w.ult('b'); for (let i = 0; i < 300 && !w.f.spun; i++) w.r.step(); } else w.r.run(1.75);
      expect(w.f.spun).toBe(caught);
      // Her men have seen Rook and drawn, before she comes up the side on her line.
      const one = w.crew.fencers.men[1]; Object.assign(one, { armed: 600, reel: 0 });
      const z = one.p.z - 1.2;
      Object.assign(w.p, { frame: FRAME.FOE, station: STATION.ROPE, hook: HOOK.HAUL, knack: 0, x: -RAIDER.beam - 18, y: 0.6, z, ax: one.p.x - 0.8, az: z });
      w.r.run(2);
      expect(w.told('cut')).toHaveLength(caught ? 0 : 1);
    }
  });
  test('boots on a ship in the whirlpool send men overboard, and a keg goes down the hatch', () => {
    const w = sea([HERO.NIX, HERO.ROOK, HERO.EMBER], 30); w.ult('a'); for (let i = 0; i < 300 && !w.f.spun; i++) w.r.step();
    const m = w.crew.fencers.men[1].p, b = w.ps[1];
    board(w, b, m.x * 0.5, m.z); b.y += 0.05; Object.assign(b, { hook: HOOK.FLUNG, grounded: false }); w.r.room.ables.parts[HERO.ROOK].hauled.set(b.slot, 0); w.r.run(0.3);
    expect(w.pairs()).toContain('sinker'); expect(w.told('overboard').length).toBeGreaterThan(0);
    const e = w.ps[2], was = w.f.flood; board(w, e, 0, 0); w.r.step({ c: idle({ buttons: Q, aimPitch: -1.5 }) }); w.r.run(0.5); w.crew.fencers.chores.length = 0;
    const k = w.work(WORK.KEG); expect(k).toBeDefined();
    const keg = w.r.room.ables.parts[HERO.EMBER]; keg.kegs[0].fuse = 0; w.r.run(0.1);
    expect(w.pairs()).toContain('hatch'); expect(w.f.flood - was).toBeGreaterThan(0.35);
  });
});
